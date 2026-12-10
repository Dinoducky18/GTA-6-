// (round 25) "Pick the best settings for this computer": the rules, with no browser in this file (web/test/bestpick.test.mjs
// drives them with made-up machines; core/autotune.js measures the frames and applies the answer).
//
// What it chooses: the quality level, the upscaling (and so the share of the picture the scene is drawn at), the resolution
// scale where a level has no upscaler, and the frame cap: the best look that holds a steady rate, 60 a second where it can,
// the screen's even rate near 45 (45 on 90 Hz, 40 on 120 Hz, 48 on 144 Hz) or near 30 otherwise.
//
// How:
//   1. a first guess by the graphics chip's name (core/device.js tiers): it sets the highest level allowed at each rate
//      (a weak chip is never offered Ultra, whatever a short measurement says) and the settings the first measurement runs at
//   2. one short measurement at that guess (core/autotune.js: real frames of the city behind the title screen, each frame
//      waited for until the chip has finished it, so a frame's time is its real cost): the median and the slowest 5 %
//   3. a cost model carries that measurement to every other choice: the chip's time follows the drawn pixels (with a fixed
//      share that does not) and the level (LEVEL_COST); the processor's share grows a little with the level
//   4. for each rate, best first, the first choice whose predicted slowest 5 % fits HEADROOM of that rate's frame time; the
//      highest rate with a fitting choice at or above its lowest acceptable level (MIN_LEVEL) wins
//   5. the choice is applied and measured again (verify): it must fit VERIFY of the frame time, or the next choice down is
//      taken and measured, up to MAX_VERIFY times; if nothing measured fits, the cheapest choice at 30 is kept and the words
//      say so. A choice that missed its target is never kept while a cheaper one is left to try.
//
// Nothing here allocates per frame; it runs once, on a button or the first start.

export const PICK_VERSION = 1;
export const LEVELS = ['verylow', 'low', 'medium', 'high', 'ultra', 'hd'];
// the chip's relative cost per drawn pixel (and of its fixed part) at each level, High = 1: the passes each level adds
// (shadow cascades and their sizes, occlusion, reflections, shafts) measured in rounds 19 to 22 as shares of a frame
export const LEVEL_COST = { verylow: 0.38, low: 0.52, medium: 0.74, high: 1, ultra: 1.32, hd: 1.78 };
export const FIXED = 0.22;              // the share of the chip's time that does not follow the pixels (shadow maps, the probe)
export const CPU_STEP = 0.08;           // the processor's time a frame grows by this share per level up (more draw calls)
export const HEADROOM = 0.8;            // a prediction must leave a fifth of the frame free (traffic, people and physics in play)
export const VERIFY = 0.9;              // a measured choice must fit this share of the frame (its slowest 5 %)
export const MAX_VERIFY = 3;
// the lowest level worth holding each rate for: below it a lower rate with a better picture is chosen
export const MIN_LEVEL = { 60: 'medium', 45: 'low', 30: 'verylow' };
// the choices, best first. up: Settings, Upscaling (render/taa.js; 'off' where the level has none); res: the resolution
// scale (only where there is no upscaler: with one the upscaler's share sets the drawn size)
export const CANDIDATES = [
    { quality: 'hd', upscaling: 'quality', res: 1 },
    { quality: 'hd', upscaling: 'hq', res: 1 },
    { quality: 'ultra', upscaling: 'quality', res: 1 },
    { quality: 'ultra', upscaling: 'hq', res: 1 },
    { quality: 'high', upscaling: 'quality', res: 1 },
    { quality: 'high', upscaling: 'hq', res: 1 },
    { quality: 'high', upscaling: 'performance', res: 1 },
    { quality: 'medium', upscaling: 'balanced', res: 0.8 },
    { quality: 'medium', upscaling: 'performance', res: 0.8 },
    { quality: 'low', upscaling: 'off', res: 1 },
    { quality: 'low', upscaling: 'off', res: 0.8 },
    { quality: 'verylow', upscaling: 'off', res: 0.7 },
    { quality: 'verylow', upscaling: 'off', res: 0.55 },
];
const LEVEL_WORD = { verylow: 'Very low', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra', hd: 'HD' };
const UP_WORD = { quality: 'Temporal Quality', hq: 'Temporal HQ', balanced: 'Temporal Balanced', performance: 'Temporal Performance', ultraperf: 'Temporal Ultra Performance', native: 'Temporal Native', off: 'no upscaler' };

export const levelIndex = (q) => Math.max(0, LEVELS.indexOf(q));
export const candKey = (c) => `${c.quality}/${c.upscaling}/${c.res}`;

// The highest level the chip's name allows at a rate. tier: core/device.js (0 software .. 5 fast card); ceiling: its
// tierCeiling (memory, processor threads, phone); hd: the HD level is offered (HD edition, hdEligible).
export function maxLevelFor(rate, tier, ceiling = 5, hd = false) {
    const t = Math.min(tier, ceiling);
    let top;
    if (t <= 0) top = 'low';
    else if (t === 1) top = 'medium';
    else if (t === 2) top = 'high';
    else if (t === 3) top = rate > 50 ? 'high' : 'ultra';          // strong integrated (Arc 140V, Radeon 780M/890M, Apple M): Ultra below 60
    else if (t === 4) top = 'ultra';
    else top = 'ultra';
    if (hd && t >= 4 && top === 'ultra') top = 'hd';
    return top;
}

// The drawn size of a choice on this screen. screen: { w, h, dpr } (CSS pixels of the window and the device's pixel ratio);
// tables: { QUALITY, PASSES, UPSCALE_SHARE } of core/settings.js (passed in: this file imports nothing).
export function drawnSize(c, screen, tables) {
    const Q = tables.QUALITY[c.quality] || tables.QUALITY.high, P = tables.PASSES[c.quality] || tables.PASSES.high;
    const dpr = Math.min(screen.dpr || 1, Q.dprCap || 1);
    const cw = Math.max(1, Math.round((screen.w || 1280) * dpr)), ch = Math.max(1, Math.round((screen.h || 720) * dpr));
    // with an upscaler its share sets the size (a resolution scale under the level's own lowers it in proportion); without,
    // the level's own render scale times the resolution scale (main.js resize)
    const up = tables.UPSCALE_SHARE[c.upscaling] > 0 ? tables.UPSCALE_SHARE[c.upscaling] : c.upscaling === 'auto' && P.taa > 0 ? P.taa : 0;
    const share = up > 0 ? up * Math.min(1, (c.res || 1) / (Q.resScale || 1)) : (P.renderScale || 1) * (c.res || 1);
    const cap = P.pixels ? Math.sqrt(P.pixels / (cw * ch)) : 1;
    const s = Math.min(1, share, cap);
    const w = Math.round(cw * s), h = Math.round(ch * s);
    return { canvasW: cw, canvasH: ch, share: s, w, h, px: w * h };
}

// A measurement carried to another choice. ref: { cand, ms, p95, cpu } (the median frame, its slowest 5 %, the processor's
// median share of a frame, all ms) measured at ref.cand. Returns { ms, p95 } predicted for c.
export function predict(c, ref, screen, tables) {
    const a = drawnSize(ref.cand, screen, tables), b = drawnSize(c, screen, tables);
    const cpu0 = Math.max(0, Math.min(ref.cpu || 0, ref.ms * 0.95));
    const gpu0 = Math.max(0.1, ref.ms - cpu0);
    const lv = LEVEL_COST[c.quality] / LEVEL_COST[ref.cand.quality];
    const gpu = gpu0 * lv * (FIXED + (1 - FIXED) * b.px / Math.max(1, a.px));
    const cpu = cpu0 * Math.max(0.6, 1 + CPU_STEP * (levelIndex(c.quality) - levelIndex(ref.cand.quality)));
    const ms = cpu + gpu, spread = ref.p95 > 0 && ref.ms > 0 ? Math.max(1, ref.p95 / ref.ms) : 1.15;
    return { ms, p95: ms * spread };
}

// The rates to try, highest first: the screen's even rates near 60, 45 and 30 (render/pacing.js ladder(); { target, rate }).
// Without a measured screen: 60, 45 and 30.
export function ratesOf(ladder) {
    const out = [];
    for (const r of ladder && ladder.length ? ladder : [{ target: 60, rate: 60 }, { target: 45, rate: 45 }, { target: 30, rate: 30 }]) {
        // (by the rate the screen really shows: on 90 Hz a cap of 60 comes to an even 45, which is the 45 class)
        const cls = r.rate >= 55 ? 60 : r.rate >= 38 ? 45 : 30;
        if (!out.some((o) => o.cls === cls)) out.push({ cls, target: r.target, rate: r.rate });
    }
    if (!out.some((o) => o.cls === 30)) out.push({ cls: 30, target: 30, rate: 30 });
    return out;
}

// The best choice by prediction. o: { ref, screen, tables, tier, ceiling, hd, ladder, skip (keys already measured and
// failed), allowed (the candidates this edition has) }. Returns { cand, rate, target, cls, predicted, budget, why } or null.
export function choose(o) {
    const rates = ratesOf(o.ladder), skip = o.skip || new Set();
    const list = (o.allowed || CANDIDATES).filter((c) => o.tables.QUALITY[c.quality] && !skip.has(candKey(c)));
    const tries = [];
    for (const r of rates) {
        const budget = 1000 / r.rate, top = levelIndex(maxLevelFor(r.cls, o.tier, o.ceiling, o.hd)), bottom = levelIndex(MIN_LEVEL[r.cls]);
        for (const c of list) {
            const li = levelIndex(c.quality);
            if (li > top || li < bottom) continue;
            const p = predict(c, o.ref, o.screen, o.tables);
            if (p.p95 <= budget * HEADROOM) return { cand: c, rate: r.rate, target: r.target, cls: r.cls, predicted: p, budget, tries };
            tries.push({ cls: r.cls, cand: c, p95: p.p95, budget });
        }
    }
    // nothing fits by prediction: the cheapest choice at the lowest rate (the words say it may not hold)
    const r = rates[rates.length - 1], c = list[list.length - 1] || CANDIDATES[CANDIDATES.length - 1];
    return { cand: c, rate: r.rate, target: r.target, cls: r.cls, predicted: predict(c, o.ref, o.screen, o.tables), budget: 1000 / r.rate, tries, none: true };
}

// The whole decision with its checks. o: as choose() (o.ref the first measurement); tryIt(pick): applies a choice and
// resolves with its measurement { ms, p95, cpu } (or null: nothing measured, e.g. a hidden tab). A choice whose slowest 5 %
// is over VERIFY of its frame time is dropped and the next one down is measured, the newest measurement becoming the
// reference; after MAX_VERIFY misses the next choice down is kept unmeasured (pick.unchecked). Resolves with the pick,
// .measured and .steps set (null when the first try measured nothing).
export async function runPick(o, tryIt) {
    const skip = new Set(o.skip || []), steps = [];
    let ref = o.ref, pick = null, measured = null;
    for (let i = 0; i < MAX_VERIFY; i++) {
        pick = choose({ ...o, ref, skip });
        const st = await tryIt(pick);
        if (!st) { if (i === 0) return null; break; }
        measured = st;
        if (st.p95 <= pick.budget * VERIFY) { pick.none = false; break; }
        steps.push({ cand: pick.cand, cls: pick.cls, p95: st.p95, budget: pick.budget });
        skip.add(candKey(pick.cand));
        ref = { ...st, cand: pick.cand };
        if (i === MAX_VERIFY - 1) {
            // every check missed: the cheapest choice there is, at the lowest rate, measured too (so the words can say what it took)
            const rates = ratesOf(o.ladder), r = rates[rates.length - 1];
            const list = (o.allowed || CANDIDATES).filter((c) => o.tables.QUALITY[c.quality]);
            const c = list[list.length - 1];
            if (candKey(c) !== candKey(pick.cand) || pick.rate !== r.rate) {
                pick = { cand: c, rate: r.rate, target: r.target, cls: r.cls, predicted: predict(c, ref, o.screen, o.tables), budget: 1000 / r.rate, tries: [], none: true };
                const st2 = await tryIt(pick);
                measured = st2 || null; if (!st2) pick.unchecked = true;
            }
        }
    }
    pick.measured = measured; pick.steps = steps;
    // (measured and still over its frame time: nothing cheaper was left to try; the words say so)
    pick.missed = !!(measured && measured.p95 > pick.budget * VERIFY);
    return pick;
}

// The settings a choice writes (the Settings keys of core/settings.js).
export function settingsOf(pick, tables) {
    const c = pick.cand, Q = tables.QUALITY[c.quality] || tables.QUALITY.high;
    return {
        quality: c.quality, resScale: c.upscaling === 'off' ? Math.min(Q.resScale, c.res) : Q.resScale, shadows: Q.shadows, drawDistance: Q.drawDistance,
        upscaling: c.upscaling === 'off' ? 'auto' : c.upscaling, fpsCap: pick.target, dynRes: 'auto', frameFloor: 'gentle',
        sharpness: c.upscaling === 'performance' ? 0.6 : c.upscaling === 'hq' ? 0.55 : 0.5,
    };
}

// The choice in plain words, with the reason. pick: what choose() gave, with .measured ({ ms, p95 } at the choice) and
// .steps (choices measured and dropped: [{ cand, p95, budget }]); screen and tables as above; chip: the graphics chip's name.
export function describe(pick, screen, tables, chip = '') {
    const c = pick.cand, d = drawnSize(c, screen, tables);
    const rate = Math.round(pick.rate);
    let s = `Chosen: ${LEVEL_WORD[c.quality]} picture, ${c.upscaling === 'off' ? `${Math.round(d.share * 100)} % of the window's pixels each way` : `${UP_WORD[c.upscaling]} upscaling`} (the scene drawn at ${d.w} x ${d.h}, shown at ${d.canvasW} x ${d.canvasH}), capped at ${rate} frames a second, dynamic resolution standing by for heavy moments.`;
    const m = pick.measured;
    const ms = (x) => (x < 10 ? x.toFixed(1) : String(Math.round(x)));
    if (m) s += ` Why: on ${chip || 'this graphics chip'} the slowest frames took ${ms(m.p95)} ms there, and ${rate} a second allows ${ms(1000 / pick.rate)} ms.`;
    const higher = (pick.steps || []).filter((x) => x.cls > pick.cls || levelIndex(x.cand.quality) > levelIndex(c.quality));
    if (higher.length) {
        const h = higher[0];
        s += ` ${LEVEL_WORD[h.cand.quality]} at ${Math.round(1000 / h.budget)} a second was tried and missed (${ms(h.p95)} ms of ${ms(h.budget)} ms allowed).`;
    } else if (pick.cls < 60) s += m && m.cpu > (1000 / 60) * 0.7 ? ` 60 a second would need a faster processor: the game's own work takes ${ms(m.cpu)} ms of every frame here.` : ' 60 a second would need a faster graphics chip at a picture worth having.';
    if (pick.missed || (pick.none && !m)) s += ' Even this, the lightest choice, did not hold its rate in the measurement: expect slow frames; the frame floor will lower the picture further in play.';
    return s;
}

// The Settings, "Laptop: 1440p at 45" preset (round 25, for modern integrated graphics such as Intel Arc 140V or Radeon 890M
// on a 2880 x 1800 screen). The level's own look with Temporal HQ upscaling, the picture shown at 1440p class (core/settings.js
// OUTPUT_PX: at most 2560 x 1600 pixels), dynamic resolution holding 45 a second (or the screen's even rate near it), the
// frame cap 45, a touch more sharpness for the 1.125 times enlargement to the panel. The trims of core/settings.js LAPTOP_TRIM
// apply while it is on.
export function laptopPreset(hasHd) {
    return { quality: hasHd ? 'hd' : 'ultra', upscaling: 'hq', outputRes: '1440', fpsCap: 45, dynRes: 'on', frameFloor: 'gentle', sharpness: 0.62, supersample: 1, preset: 'laptop1440', autoRes: true };
}
