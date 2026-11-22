// What counts as a jump in the sky's numbers, frame to frame (web/test/skyflash.mjs in the
// browser and web/test/skyflash.test.mjs in node share it).
//
// rows: one object a frame with t (seconds of game time), hour, flash and the quantities
// below. A jump is a change in one frame larger than JUMP of the quantity's range over a
// whole day and weather (KEY), or for the picture's brightness (top, pic: 0..255) more
// than PIC, that the frames on either side do not continue (a step or a spike; a fast but
// smooth fade passes). flick (the mean change of each sky pixel since the last frame) is
// judged by its value. Lightning may flash the light quantities for a moment, but no strike
// may come within MIN_GAP seconds of the last (a second rise within 0.3 s is the same
// strike's return stroke).

export const JUMP = 0.06, PIC = 6, FLICK = 10, MIN_GAP = 2;
export const KEY = { zen: 1.2, hor: 1.2, sunC: 1, cLit: 1.2, cDark: 0.8, oc: 1, cloud: 1, fogR: 1, fogG: 1, fogB: 1, fogD: 6, sunI: 3.5, sunR: 1, sunG: 1, sunB: 1, dirStep: 30, hemiI: 1.2, hemiL: 1, hemiG: 0.4, env: 0.8, exp: 1.2, simple: 1, gpuExp: 1.5, bg: 1, top: 255, pic: 255, flick: 255 };
const LIGHT = new Set(['sunI', 'hemiI', 'top', 'pic', 'gpuExp', 'zen', 'hor', 'cLit', 'cDark', 'fogR', 'fogG', 'fogB', 'flick', 'env']);

export function analyse(rows) {
    const jumps = [], worst = [];
    const strike = new Uint8Array(rows.length);
    for (let i = 1; i < rows.length; i++) if (rows[i].flash > rows[i - 1].flash + 0.02) for (let j = i; j < Math.min(rows.length, i + 40); j++) strike[j] = 1;
    // (a change of resolution moves every pixel a little without changing the brightness: not a flicker)
    for (let i = 2; i < rows.length; i++) if (!strike[i] && rows[i].flick >= 0 && rows[i].flick > FLICK && rows[i].scale === rows[i - 1].scale) jumps.push({ i, hour: rows[i].hour, k: 'flick', a: rows[i - 1].flick, b: rows[i].flick, why: 'the sky\'s pixels flicker' });
    for (const k of Object.keys(KEY)) {
        if (!rows.length || rows[0][k] === undefined) continue;
        if (k === 'flick') { if (rows[0].flick < 0) continue; let m = 0; for (let i = 2; i < rows.length; i++) if (!strike[i]) m = Math.max(m, rows[i].flick); worst.push({ k, d: m }); continue; }
        if (rows[0][k] < 0 && (k === 'bg' || k === 'top' || k === 'pic')) continue;
        let wmax = 0;
        for (let i = 1; i < rows.length; i++) {
            const a = rows[i - 1][k], b = rows[i][k];
            if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
            if (strike[i] && LIGHT.has(k)) continue;
            const d = Math.abs(b - a);
            const lim = k === 'top' || k === 'pic' ? PIC : KEY[k] * JUMP;
            if (d > wmax) wmax = d;
            if (d <= lim) continue;
            // a smooth fast change has neighbours that change the same way; a step or spike does not
            const pa = i > 1 ? Math.abs(rows[i - 1][k] - rows[i - 2][k]) : 0, pb = i + 1 < rows.length ? Math.abs(rows[i + 1][k] - b) : 0;
            const why = d > 3 * Math.max(pa, pb, lim * 0.2) ? 'step or spike' : 'fast change';
            if (why === 'fast change' && d < lim * 2) continue;
            jumps.push({ i, hour: rows[i].hour, k, a, b, why });
        }
        worst.push({ k, d: wmax });
    }
    // lightning: how often, and never within MIN_GAP seconds of the last strike
    let last = -1e9, strikes = 0, close = 0;
    for (let i = 1; i < rows.length; i++) {
        if (rows[i].flash > rows[i - 1].flash + 0.05 && rows[i - 1].flash < 0.05) {
            if (rows[i].t - last < 0.3) continue;       // (the return stroke of the same strike)
            strikes++;
            if (rows[i].t - last < MIN_GAP) { close++; if (close <= 20) jumps.push({ i, hour: rows[i].hour, k: 'flash', a: rows[i - 1].flash, b: rows[i].flash, why: `lightning ${(rows[i].t - last).toFixed(2)} s after the last` }); }
            last = rows[i].t;
        }
    }
    worst.sort((a, b) => b.d / (KEY[b.k] || 1) - a.d / (KEY[a.k] || 1));
    const secs = rows.length > 1 ? rows[rows.length - 1].t - rows[0].t : 0;
    return { jumps, worst: worst.slice(0, 5), strikes, close, perMinute: secs > 0 ? strikes / secs * 60 : 0 };
}
