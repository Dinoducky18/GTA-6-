// (round 25) "Pick the best settings for this computer" (core/bestpick.js) with simulated machines: no browser.
//
//   node web/test/bestpick.test.mjs
//
// A machine: a graphics chip whose time for a frame is a fixed part plus a part that follows the drawn pixels, scaled by a
// TRUE cost per level that differs from the picker's own table (so its prediction is never exactly right), a processor time
// per frame, a little noise, a screen (size, pixel ratio, refresh). The picker gets one measurement at the chip name's guess,
// then measures each choice it makes (runPick). Checked, for every machine:
//   - the choice it keeps, measured on the simulated machine, fits its frame time (never one that misses its target)
//   - 60 is chosen where a choice worth having holds 60; else the screen's even rate near 45; else near 30
//   - the chip's name caps the level (a weak chip never gets Ultra; strong integrated graphics no Ultra at 60)
//   - the words say what was chosen and why
//   - the laptop preset and the 1440p output cap (core/settings.js outputDpr, LAPTOP_TRIM)
import { CANDIDATES, choose, runPick, drawnSize, describe, maxLevelFor, ratesOf, settingsOf, laptopPreset, VERIFY, levelIndex } from '../src/core/bestpick.js';
import { QUALITY, PASSES, UPSCALE_SHARE, outputDpr, OUTPUT_PX, LAPTOP_TRIM, qualityOf, DEFAULTS } from '../src/core/settings.js';
import { Pacing } from '../src/render/pacing.js';

let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.error('FAIL ' + msg); } else console.log('ok   ' + msg); };
let seed = 11;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const tables = { QUALITY, PASSES, UPSCALE_SHARE };
// the TRUE cost per level of the simulated chips (the picker's own table is core/bestpick.js LEVEL_COST)
const TRUE = { verylow: 0.33, low: 0.5, medium: 0.8, high: 1, ultra: 1.42, hd: 1.9 };
const ladderFor = (hz) => { const p = new Pacing(); p.period = 1000 / hz; p.measured = true; return p.ladder(); };

// ms of a frame at a choice on a machine: { fixed, perMP (ms per drawn million pixels at High), cpu, noise }
function frame(m, cand, screen) {
    const d = drawnSize(cand, screen, tables);
    const gpu = TRUE[cand.quality] * (m.fixed + m.perMP * d.px / 1e6);
    const cpu = m.cpu * (1 + 0.05 * (levelIndex(cand.quality) - 3));
    return cpu + gpu;
}
function measure(m, cand, screen) {
    const a = [];
    for (let i = 0; i < 60; i++) a.push(frame(m, cand, screen) * (1 + (rnd() - 0.5) * (m.noise ?? 0.1)) + (rnd() < 0.03 ? 3 : 0));
    a.sort((x, y) => x - y);
    return { ms: a[30], p95: a[57], cpu: m.cpu };
}

const MACHINES = [
    // name, chip tier, ceiling, screen, refresh, chip model; expect: { cls, maxLevel, minLevel }
    { name: 'software renderer (this test machine)', tier: 0, ceiling: 0, screen: { w: 1280, h: 720, dpr: 1 }, hz: 60, m: { fixed: 120, perMP: 900, cpu: 25 }, expect: { cls: 30, max: 'low' } },
    { name: 'Intel UHD 620 laptop, 1080p 60 Hz', tier: 1, ceiling: 4, screen: { w: 1920, h: 1080, dpr: 1 }, hz: 60, m: { fixed: 9, perMP: 26, cpu: 6 }, expect: { cls: 30, max: 'medium' } },
    { name: 'Iris Xe laptop, 1080p 60 Hz', tier: 2, ceiling: 4, screen: { w: 1536, h: 864, dpr: 1.25 }, hz: 60, m: { fixed: 4.5, perMP: 10, cpu: 4 }, expect: { max: 'high' } },
    { name: 'Arc 140V laptop, 2880 x 1800 at 200 %, 120 Hz', tier: 3, ceiling: 4, screen: { w: 1440, h: 900, dpr: 2 }, hz: 120, m: { fixed: 3.2, perMP: 7.5, cpu: 3.5 }, expect: { max: 'ultra' } },
    { name: 'Arc 140V laptop on battery-like slow clocks, 60 Hz', tier: 3, ceiling: 4, screen: { w: 1440, h: 900, dpr: 2 }, hz: 60, m: { fixed: 6, perMP: 14, cpu: 5 }, expect: { max: 'ultra' } },
    { name: 'GTX 1660 desktop, 1440p 144 Hz', tier: 4, ceiling: 4, screen: { w: 2560, h: 1440, dpr: 1 }, hz: 144, m: { fixed: 1.6, perMP: 3.2, cpu: 3 }, expect: { cls: 60, max: 'ultra' } },
    { name: 'RTX 4070 desktop, 4K 60 Hz', tier: 5, ceiling: 5, screen: { w: 2560, h: 1440, dpr: 1.5 }, hz: 60, m: { fixed: 0.8, perMP: 1.2, cpu: 2.5 }, expect: { cls: 60, min: 'ultra' } },
    { name: 'a busy processor (15.5 ms a frame), fast card, 60 Hz', tier: 5, ceiling: 5, screen: { w: 1920, h: 1080, dpr: 1 }, hz: 60, m: { fixed: 0.8, perMP: 1.2, cpu: 15.5 }, expect: { cls: 30 } },
    { name: 'a busy processor (15.5 ms a frame), fast card, 120 Hz', tier: 5, ceiling: 5, screen: { w: 1920, h: 1080, dpr: 1 }, hz: 120, m: { fixed: 0.8, perMP: 1.2, cpu: 15.5 }, expect: { cls: 45 } },
];

for (const M of MACHINES) {
    const ladder = ladderFor(M.hz);
    // the first measurement at the name's guess (core/device.js tiers: Very low, Low, Medium, High, High, Ultra)
    const guessQ = ['verylow', 'low', 'medium', 'high', 'high', 'ultra'][M.tier];
    const guess = CANDIDATES.find((c) => c.quality === guessQ);
    const ref = { cand: guess, ...measure(M.m, guess, M.screen) };
    const tried = [];
    const pick = await runPick({ ref, screen: M.screen, tables, tier: M.tier, ceiling: M.ceiling, hd: false, ladder }, async (p, noMeasure) => { tried.push(p.cand); return noMeasure ? null : measure(M.m, p.cand, M.screen); });
    const truth = measure(M.m, pick.cand, M.screen);
    const d = drawnSize(pick.cand, M.screen, tables);
    console.log(`   ${M.name}: ${pick.cand.quality} / ${pick.cand.upscaling} at ${Math.round(pick.rate)} a second (scene ${d.w} x ${d.h}); measured ${truth.p95.toFixed(1)} ms of ${(1000 / pick.rate).toFixed(1)}; ${tried.length} measured, ${pick.steps.length} dropped`);
    const text = describe(pick, M.screen, tables, M.name);
    console.log(`     "${text}"`);
    if (M.tier > 0) check(truth.p95 <= (1000 / pick.rate) * VERIFY * 1.05, `${M.name}: the choice kept fits its frame time (${truth.p95.toFixed(1)} of ${(1000 / pick.rate).toFixed(1)} ms)`);
    else {
        check(pick.cand.quality === 'verylow' || pick.cand.quality === 'low', `${M.name}: the lightest choices (${pick.cand.quality})`);
        check(pick.measured && /Why: /.test(text) && /did not hold its rate/.test(text), `${M.name}: nothing holds its rate: the lightest is measured too and the words say it missed`);
    }
    if (M.expect.cls) check(pick.cls === M.expect.cls, `${M.name}: rate class ${M.expect.cls} (got ${pick.cls}, ${Math.round(pick.rate)} a second)`);
    if (M.expect.max) check(levelIndex(pick.cand.quality) <= levelIndex(M.expect.max), `${M.name}: no higher than ${M.expect.max} (got ${pick.cand.quality})`);
    if (M.expect.min) check(levelIndex(pick.cand.quality) >= levelIndex(M.expect.min), `${M.name}: at least ${M.expect.min} (got ${pick.cand.quality})`);
    check(/^Chosen: .* capped at \d+ frames a second/.test(text) && (pick.measured ? /Why: /.test(text) : true), `${M.name}: the words say what and why`);
    // (a choice one step better than the kept one, at the same rate, either was measured and missed or is above the level cap)
    for (const st of pick.steps) check(st.p95 > st.budget * VERIFY, `${M.name}: a dropped choice really missed (${st.cand.quality}/${st.cand.upscaling} ${st.p95.toFixed(1)} of ${st.budget.toFixed(1)} ms)`);
    // 45 is only offered where the screen shows it evenly
    if (M.hz === 60) check(pick.cls !== 45, `${M.name}: on a 60 Hz screen no 45 (it cannot be even there)`);
    const w = settingsOf(pick, tables);
    check(w.fpsCap === pick.target && QUALITY[w.quality] && w.frameFloor === 'gentle', `${M.name}: writes quality ${w.quality}, cap ${w.fpsCap}, upscaling ${w.upscaling}`);
}

// ---- the chip's name caps the level
check(maxLevelFor(60, 3, 4) === 'high' && maxLevelFor(45, 3, 4) === 'ultra', 'strong integrated graphics: High at 60, Ultra below 60');
check(maxLevelFor(30, 1, 4) === 'medium' && maxLevelFor(30, 0, 0) === 'low', 'weak integrated: Medium at most; software: Low at most');
check(maxLevelFor(60, 5, 5, true) === 'hd' && maxLevelFor(60, 4, 4, false) === 'ultra', 'HD only where offered');
check(JSON.stringify(ratesOf(ladderFor(120)).map((r) => Math.round(r.rate))) === '[60,40,30]', `120 Hz: 60, 40, 30 (${JSON.stringify(ratesOf(ladderFor(120)).map((r) => Math.round(r.rate)))})`);
check(JSON.stringify(ratesOf(ladderFor(60)).map((r) => Math.round(r.rate))) === '[60,30]', '60 Hz: 60, 30');
check(ratesOf(ladderFor(90)).some((r) => r.cls === 45 && Math.round(r.rate) === 45), `90 Hz: an even 45 (${JSON.stringify(ratesOf(ladderFor(90)).map((r) => [r.cls, Math.round(r.rate)]))})`);

// ---- a prediction that is far too kind is caught by the measurement
{
    const M = { fixed: 6, perMP: 14, cpu: 3 }, screen = { w: 1440, h: 900, dpr: 2 }, ladder = ladderFor(120);
    const guess = CANDIDATES.find((c) => c.quality === 'medium');
    const ref = { cand: guess, ms: 4, p95: 4.4, cpu: 1 };            // a flattering first measurement (an empty street)
    const pick = await runPick({ ref, screen, tables, tier: 3, ceiling: 4, hd: false, ladder }, async (p, noMeasure) => (noMeasure ? null : measure(M, p.cand, screen)));
    const truth = measure(M, pick.cand, screen);
    check(pick.steps.length >= 1, `a flattering first measurement: the first choice was measured and dropped (${pick.steps.length} dropped)`);
    check(pick.unchecked || truth.p95 <= (1000 / pick.rate) * VERIFY * 1.05, `... and what is kept fits (${truth.p95.toFixed(1)} of ${(1000 / pick.rate).toFixed(1)} ms${pick.unchecked ? ', unchecked' : ''})`);
}

// ---- the laptop preset and the output cap
{
    const L = laptopPreset(false), H = laptopPreset(true);
    check(L.quality === 'ultra' && H.quality === 'hd' && L.upscaling === 'hq' && L.fpsCap === 45 && L.dynRes === 'on' && L.outputRes === '1440' && L.sharpness > 0.5, 'the laptop preset: Ultra (HD in the HD edition), Temporal HQ, 45, dynamic resolution on, 1440p output, more sharpness');
    const dpr = outputDpr({ outputRes: '1440' }, 1440, 900, 2, 1.5);
    const cw = Math.round(1440 * dpr), ch = Math.round(900 * dpr);
    check(cw === 2560 && ch === 1600, `2880 x 1800 at 200 %: the canvas at ${cw} x ${ch} (1440p class)`);
    check(outputDpr({ outputRes: '1440' }, 2560, 1440, 1, 1) === 1 && outputDpr({ outputRes: 'auto' }, 1440, 900, 2, 1.5) === 1.5, 'a 1440p monitor stays as it is; Automatic keeps the level\'s cap');
    check(cw * ch <= OUTPUT_PX['1440'] + 1, 'never more than 2560 x 1600 pixels');
    const st = { ...DEFAULTS, ...L, resScale: 1, shadows: true, drawDistance: 1650 };
    const q = qualityOf(st), fx = q.fx;
    check(fx.taa === 0.67 && fx.taaHQ && fx.shadowSize[0] === 2048 && fx.reflEvery === 2 && fx.pixels === 2000000, `Ultra with the laptop trims: Temporal HQ 67 %, near shadow map 2048, mirror every 2nd frame, 2.0 million pixels at most (${JSON.stringify({ taa: fx.taa, sh: fx.shadowSize, r: fx.reflEvery, px: fx.pixels })})`);
    const fxPlain = qualityOf({ ...st, preset: '' }).fx;
    check(fxPlain.shadowSize[0] === 4096 && fxPlain.reflEvery === 1, 'without the preset Ultra is as before');
    const drawn = Math.round(cw * 0.67) * Math.round(ch * 0.67);
    console.log(`   laptop preset at 2880 x 1800 (200 %): output ${cw} x ${ch} = ${(cw * ch / 1e6).toFixed(2)} MP, the scene drawn at ${Math.round(cw * 0.67)} x ${Math.round(ch * 0.67)} = ${(drawn / 1e6).toFixed(2)} MP; dynamic resolution's lowest (78 %): ${Math.round(cw * 0.67 * 0.78)} x ${Math.round(ch * 0.67 * 0.78)}`);
    check(drawn <= LAPTOP_TRIM.ultra.pixels, 'the drawn pixels are inside the trim\'s budget');
}

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
