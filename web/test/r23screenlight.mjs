// Round 23 (polish): a city's big screens light the street itself, not only the cars. The fault was in render/citynight.js
// offer(): the distances of the nearest screens were kept in a 32-bit array, the nearest one's was often rounded down, and
// that screen then failed its own "is it among the nearest" test and was never given to the extra lights; and screens side by
// side at one distance were all given (three lights, three times as bright).
//
//   NH_HTML=<built file> [NH_CITY=newyork|lasvegas] node web/test/r23screenlight.mjs [--quality high] [--shots 1]
//
// At night, the camera on the street in front of the first screen, looking down the road under it. The screen is held to
// one strong colour (magenta) for the test. Three pictures: the screen's light off; round 22's code (the 32-bit array); now.
// Also: over 60 places along the streets by the city's screens, how often a screen is offered with the old and the new code.
// Measured on the lower half of the picture (road and pavement): how far
// its colour moves from the "off" picture, and towards the screen's colour (more red and blue than green). Passes when
// the light moves the ground by at least 6 levels of 255 on average, towards magenta, and a screen is offered at every one
// of the 60 places; no shader program is compiled by it; the frame cost with and without the screen's light is
// printed (software drawing: a guide only). --shots 1: the three pictures into web/test/shots/r23/polish/.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CITY } from './lib/city.mjs';
import { openAt } from './lib/r22.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const SHOTS = !!arg('shots', ''), QUALITY = arg('quality', 'high'), out = path.join(here, 'shots', 'r23', 'polish');
fs.mkdirSync(out, { recursive: true });
let fails = 0, o = null;
const check = (ok, msg) => { console.log(`[r23screen] ${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) fails++; };
const log = (s) => console.log(`[r23screen] ${s}`);
try {
    o = await openAt(CITY, { quality: QUALITY, width: 960, height: 540, resScale: 0.7, doy: '200' });
    const page = o.page;
    const v = await page.evaluate(() => {
        const g = window.__NH, w = g.world, cn = g.cityNight;
        w.weather.setting = 'clear'; w.weather.set('clear', true); g.hour = 22.5;
        const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden';
        const e = cn && cn.emitters[0];
        if (!e) return null;
        // (the screen held to one colour, magenta, for the measurement)
        cn.colorOf = (em, t, c) => { c[0] = 1; c[1] = 0.12; c[2] = 0.85; return c; };
        // the round-22 light, for the comparison: the screens' entries of the list rewritten as they were then
        const offer = cn.offer.bind(cn);
        window.__mode = 'now';
        cn.offer = (C, D, S, n, cam, night, cap) => {
            const n0 = n;
            if (window.__mode === 'off') return n;
            // (round 22 as it was: the nearest screens' distances kept in a 32-bit array)
            const keep = cn.near;
            if (window.__mode === 'r22') cn.near = new Float32Array(8).fill(1e18);
            n = offer(C, D, S, n, cam, night, cap);
            cn.near = keep;
            return n;
        };
        // the road under the screen: its nearest road point, the camera 16 m along the road and 7 m up, looking at it
        const nr = w.plan.nearestRoad(e.x, e.z, 120);
        const rx = nr ? nr.x : e.x, rz = nr ? nr.z : e.z;
        let ax = 1, az = 0;
        if (nr) { const A = w.plan.nodes[nr.edge.a], B = w.plan.nodes[nr.edge.b], l = Math.hypot(B.x - A.x, B.z - A.z) || 1; ax = (B.x - A.x) / l; az = (B.z - A.z) / l; }
        // (looking at the ground half way between the road point and the screen's foot: the street the screen faces)
        const fx = (rx + e.x) / 2, fz = (rz + e.z) / 2;
        const cx = rx - ax * 16, cz = rz - az * 16, gy = w.groundAt(fx, fz), cy = w.groundAt(cx, cz) + 7, dd = Math.hypot(fx - cx, fz - cz);
        g.debugCam = { x: cx, y: cy, z: cz, yaw: Math.atan2(fx - cx, fz - cz), pitch: Math.atan2(gy - cy, dd) };
        if (w.focus) w.focus(rx, rz);
        return { e: { x: +e.x.toFixed(0), y: +e.y.toFixed(0), z: +e.z.toFixed(0), reach: e.reach }, road: [+rx.toFixed(0), +rz.toFixed(0)], dist: +Math.hypot(e.x - rx, e.y - gy, e.z - rz).toFixed(1), emitters: cn.emitters.length };
    });
    check(!!v, `${CITY} has a screen (${v ? v.emitters : 0} screen lights)`);
    if (!v) throw new Error('no screen');
    log(`screen at ${JSON.stringify(v.e)}, road point ${v.road}, ${v.dist} m from the screen's light`);
    await page.waitForTimeout(6000);
    await page.evaluate(() => { window.__NH.hour = 22.5; });
    await page.waitForTimeout(8000);
    const grab = async (mode) => {
        await page.evaluate((m) => { const g = window.__NH; window.__mode = m; g.hour = 22.5; g.post.xl.t = 0; }, mode);
        await page.waitForTimeout(3000);
        const st = await page.evaluate(() => { const g = window.__NH, xl = g.post.xl, cn = g.cityNight; g.hour = 22.5; let s = 0; for (let i = 0; i < xl.n; i++) if (xl.src[i] >= 0) s++; return { screens: s, n: xl.n, max: xl.max, fade: +xl.fade.toFixed(2), dusk: +g.world.sky.dusk.toFixed(2), on: !!(cn && cn.on), hour: +g.hour.toFixed(1) }; });
        log(`${mode}: ${JSON.stringify(st)}`);
        if (mode === 'now') log('probe ' + await page.evaluate(() => { const g = window.__NH, cn = g.cityNight, xl = g.post.xl, C = new Float32Array(160 * 13), D = new Float32Array(160), S = new Int16Array(160).fill(-1); const cam = g.camera.position; const n = cn.offer(C, D, S, 0, cam, 1, 160); const e = cn.emitters.map((q) => Math.round(Math.hypot(q.x - cam.x, q.z - cam.z))); return JSON.stringify({ n, cam: [Math.round(cam.x), Math.round(cam.y), Math.round(cam.z)], e, on: cn.on, most: cn.most, mode: window.__mode, same: xl.city === cn }); }));
        const buf = await page.screenshot({ type: 'jpeg', quality: 90 });
        if (SHOTS) fs.writeFileSync(path.join(out, `screenlight_${CITY}_${mode}.jpg`), buf);
        // frame cost: 20 frames drawn, the time of each
        const ms = await page.evaluate(async () => { const g = window.__NH, r = []; for (let i = 0; i < 20; i++) { const t = performance.now(); g.renderer.render(g.scene, g.camera); r.push(performance.now() - t); await new Promise((q) => setTimeout(q, 10)); } r.sort((a, b) => a - b); return r[10]; });
        return { buf, st, ms };
    };
    // (the programs are counted from after a first round of the three: what streams into view meanwhile is not the screens')
    await grab('now'); await grab('r22');
    const programs0 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
    const off = await grab('off'), old = await grab('r22'), now = await grab('now');
    check(off.st.screens === 0 && now.st.screens > 0, `the screen is among the extra lights when on (off ${off.st.screens}, round 22 ${old.st.screens}, now ${now.st.screens})`);
    // the lower half of each picture against the "off" one: mean colour move, and its direction
    const cmp = await page.evaluate(async ([a, b, c]) => {
        const load = (s) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.src = 'data:image/jpeg;base64,' + s; });
        const W = 320, H = 180, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d', { willReadFrequently: true });
        const px = async (s) => { x.drawImage(await load(s), 0, 0, W, H); return x.getImageData(0, H / 2, W, H / 2).data; };
        const A = await px(a), B = await px(b), C = await px(c);
        const m = (P, Q) => { let d = 0, dr = 0, dg = 0, db = 0; const n = P.length / 4; for (let i = 0; i < P.length; i += 4) { const r = Q[i] - P[i], gg = Q[i + 1] - P[i + 1], bb = Q[i + 2] - P[i + 2]; d += (Math.abs(r) + Math.abs(gg) + Math.abs(bb)) / 3; dr += r; dg += gg; db += bb; } return { mean: +(d / n).toFixed(2), r: +(dr / n).toFixed(2), g: +(dg / n).toFixed(2), b: +(db / n).toFixed(2) }; };
        let lum = 0; for (let i = 0; i < A.length; i += 4) lum += (A[i] + A[i + 1] + A[i + 2]) / 3;
        return { r22: m(A, B), now: m(A, C), offLum: +(lum / (A.length / 4)).toFixed(1) };
    }, [off.buf.toString('base64'), old.buf.toString('base64'), now.buf.toString('base64')]);
    log(`the ground (lower half), against no screen light: round 22 moves it ${cmp.r22.mean} (r ${cmp.r22.r}, g ${cmp.r22.g}, b ${cmp.r22.b}); now ${cmp.now.mean} (r ${cmp.now.r}, g ${cmp.now.g}, b ${cmp.now.b}); its brightness without ${cmp.offLum} of 255`);
    check(cmp.now.mean >= 6, `the road and pavement take the screen's light: ${cmp.now.mean} levels (round 22's code here: ${cmp.r22.mean})`);
    check(cmp.now.r > cmp.now.g + 1 && cmp.now.b > cmp.now.g + 1, `and its colour (magenta: red and blue up more than green): r ${cmp.now.r}, g ${cmp.now.g}, b ${cmp.now.b}`);
    const sweep = await page.evaluate(() => {
        const g = window.__NH, cn = g.cityNight, plan = g.world.plan, C = new Float32Array(160 * 13), D = new Float32Array(160), S = new Int16Array(160);
        const keep = cn.near, mode = window.__mode; window.__mode = 'now';
        let places = 0, oldN = 0, newN = 0, most = 0;
        for (let k = 0; k < 60; k++) {
            const e = cn.emitters[k % cn.emitters.length], a = k * 2.39996, r = 6 + (k * 7) % 60;
            const nr = plan.nearestRoad(e.x + Math.cos(a) * r, e.z + Math.sin(a) * r, 80);
            if (!nr) continue;
            const cam = { x: nr.x, y: 2, z: nr.z };
            places++;
            S.fill(-1); cn.near = new Float32Array(8).fill(1e18); const o = cn.offer(C, D, S, 0, cam, 1, 160); if (o > 0) oldN++;
            S.fill(-1); cn.near = new Float64Array(8).fill(1e18); const n = cn.offer(C, D, S, 0, cam, 1, 160); if (n > 0) newN++; if (n > most) most = n;
        }
        cn.near = keep; window.__mode = mode;
        return { places, oldN, newN, most, want: cn.most || 4 };
    });
    log(`${sweep.places} places on the streets by the screens: a screen given to the lights at ${sweep.oldN} with round 22's code, at ${sweep.newN} now (at most ${sweep.most} at once; the level allows ${sweep.want})`);
    check(sweep.newN === sweep.places && sweep.most <= sweep.want, `a screen is lit at every place by one, never more than the level allows (${sweep.newN} of ${sweep.places}; round 22: ${sweep.oldN})`);
    const programs1 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
    check(programs1 === programs0, `no shader program compiled by it (${programs0}, then ${programs1})`);
    log(`frame (median of 20, software drawing): no screen light ${off.ms.toFixed(1)} ms, round 22 ${old.ms.toFixed(1)} ms, now ${now.ms.toFixed(1)} ms (${((now.ms / off.ms - 1) * 100).toFixed(1)} % over none, ${((now.ms / old.ms - 1) * 100).toFixed(1)} % over round 22)`);
    if (o.errors && o.errors.length) check(false, `page errors: ${o.errors.slice(0, 3).join(' | ')}`);
} catch (e) { console.log('[r23screen] failed:', e.message); fails++; } finally { if (o && o.browser) await o.browser.close(); }
console.log(fails ? `[r23screen] FAILED (${fails})` : '[r23screen] passed');
process.exit(fails ? 1 : 0);
