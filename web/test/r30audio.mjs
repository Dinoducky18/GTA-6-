// Round 30 sound test: engines through the gears and on the limiter, tyres on five kinds of ground,
// street furniture of five materials, crashes by energy, a car scraping a wall, the inside of a shop and
// a restaurant, and the voice budget of the edition. There are no speakers on the build machine: every
// sound is rendered with the game's own audio graph into an OfflineAudioContext (the sound test,
// web/src/audio/r30_scenes.js) and measured; a clip of each is kept for listening.
//
//   node web/build.mjs --lite && NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 900 node web/test/r30audio.mjs
//   (NH_HTML=web/dist/SBS-SandboxSimulator-Mini.html for the Mini edition's budget; NH_R30_ONLY=<regex> for some scenes)
//
// Clips (mono, 22 kHz, 16 bit) go to web/test/shots/r30audio/, the numbers to web/test/shots/r30audio/report.md
// and report.json. The test fails when a measurement is out of its range, on a page error or on a network request.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { R30_ENGINES, R30_SLIDES, R30_MATS, R30_CRASH } from '../src/audio/r30_scenes.js';
import { writeWav, spectrum, bandPower, centroid } from './lib/audiotools.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : [path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'), path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator.html')].find((f) => fs.existsSync(f));
if (!html || !fs.existsSync(html)) { console.error('missing the build: run node web/build.mjs --lite first'); process.exit(2); }
const isMini = /Mini/i.test(path.basename(html));
const outDir = path.join(here, 'shots', 'r30audio');
fs.mkdirSync(outDir, { recursive: true });

const rows = [], problems = [];
const log = (...a) => console.log('[r30audio]', ...a);
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : String(x));
function note(group, what, value, expected, ok = true) {
    rows.push([group, what, value, expected, ok]);
    if (!ok) problems.push(`${group}: ${what} = ${value} (expected ${expected})`);
}
const db = (p) => 10 * Math.log10(p + 1e-20);
const seg = (x, sr, t0, t1) => x.subarray(Math.floor(t0 * sr), Math.min(x.length, Math.floor(t1 * sr)));
const rms = (x) => { let e = 0; for (let i = 0; i < x.length; i++) e += x[i] * x[i]; return db(e / Math.max(1, x.length)); };
const peak = (x) => { let p = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > p) p = a; } return p; };
const sp8 = (x, sr) => spectrum(x, sr, 8192);
const band = (x, sr, a, b) => db(bandPower(sp8(x, sr), a, b));
// the shape of a sound: third-octave levels from 63 Hz to 8 kHz, less their mean
function thirds(x, sr) { const sp = sp8(x, sr), out = []; for (let f = 63; f < 8000; f *= 1.26) out.push(db(bandPower(sp, f, f * 1.26))); const m = out.reduce((a, b) => a + b, 0) / out.length; return out.map((v) => v - m); }
const shapeDiff = (a, b) => { let d = 0; for (let k = 0; k < a.length; k++) d += Math.abs(a[k] - b[k]); return d / a.length; };
// how unsteady the level is: the spread (dB) of 10 ms levels over a stretch
function flutter(x, sr) {
    const n = Math.floor(sr * 0.01), lv = [];
    for (let i = 0; i + n <= x.length; i += n) lv.push(rms(x.subarray(i, i + n)));
    const m = lv.reduce((a, b) => a + b, 0) / lv.length;
    return Math.sqrt(lv.reduce((a, b) => a + (b - m) * (b - m), 0) / lv.length);
}

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const dec = (s) => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
// a clip to keep: mono, half the rate, 16 bit, from..from+len seconds
function saveClip(name, m, sr, from, len) {
    const a = Math.floor(from * sr), n = Math.min(Math.floor((m.length - a) / 2), Math.floor(len * sr / 2)), out = new Float32Array(n);
    for (let i = 0; i < n; i++) { const j = a + 2 * i; out[i] = 0.5 * (m[j] + m[j + 1]); }
    writeWav(path.join(outDir, `${name}.wav`), [out], sr / 2);
}
const CLIP = (name) => name.startsWith('r30_drive_') || name.startsWith('r30_view_') ? [0, 6.5] : name.startsWith('r30_store_') ? [0.3, 6.5] : name.startsWith('r30_knock_') ? [0.4, 2.0] : [0, 4];

const browser = await playwright.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const deadline = setTimeout(() => { console.error('[r30audio] timed out'); process.exit(3); }, 14 * 60 * 1000);
const R = {};
let budget = null, cost = null;
try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('request', (rq) => { if (!/^(file|data|blob):/i.test(rq.url())) problems.push(`network request: ${rq.url()}`); });
    await page.goto(pathToFileURL(html).href + '#soundtest');
    await page.waitForFunction(() => window.__NH_audio, null, { timeout: 120000 });
    const only = process.env.NH_R30_ONLY ? new RegExp(process.env.NH_R30_ONLY) : null;
    const scenes = (await page.evaluate(() => window.__NH_audio.extra)).filter((n) => n.startsWith('r30_') && (!only || only.test(n)));
    for (const name of scenes) {
        const t0 = Date.now();
        const r = await page.evaluate((n) => window.__NH_audio.render(n), name);
        const l = dec(r.left), rr = dec(r.right), m = new Float32Array(l.length);
        for (let i = 0; i < l.length; i++) m[i] = 0.5 * (l[i] + rr[i]);
        R[name] = { m, sr: r.sampleRate, info: r.info };
        const [from, len] = CLIP(name);
        saveClip(name.replace(/^r30_/, ''), m, r.sampleRate, from, len);
        const pk = Math.max(peak(l), peak(rr)), nan = l.some((v) => Number.isNaN(v)) || rr.some((v) => Number.isNaN(v));
        note('clean', `${name}: peak, NaN`, `${f1(db(pk * pk))} dBFS, ${nan ? 'NaN' : 'none'}`, 'below -1 dBFS, none', pk < 0.891 && !nan);
        log(`${name}: ${Date.now() - t0} ms`);
    }
    // ---- the edition's voice budget (the Mini edition: its own small one)
    budget = await page.evaluate(() => { const A = window.__NH_audio.last(); return A ? { tier: A.space.tier, built: A.space.voices.length, size: A.space.size, cap: A.space.sourceCap(), cars: A.ambience.voices.length } : null; });
    // ---- the main thread: the audio update a frame while driving and in a shop
    if (!only) {
        cost = await page.evaluate(async () => {
            const A0 = window.__NH_audio.last(), GA = A0.constructor, orig = GA.prototype.update, out = {};
            for (const scene of ['r30_drive_v8', 'r30_store_shop', 'r30_slide_grass']) {
                const times = [];
                GA.prototype.update = function (dt, game) { const t0 = performance.now(); orig.call(this, dt, game); times.push(performance.now() - t0); };
                await window.__NH_audio.render(scene);
                GA.prototype.update = orig;
                const tail = times.slice(30).sort((a, b) => a - b);
                out[scene] = { frames: times.length, median: tail[tail.length >> 1], p99: tail[Math.floor(tail.length * 0.99)] };
            }
            return out;
        });
    }
} finally { clearTimeout(deadline); await browser.close(); }

const has = (n) => !!R[n];
// ============================================================ engines
for (const name of R30_ENGINES) {
    const s = R[`r30_drive_${name}`];
    if (!s) continue;
    const I = s.info, ev = name === 'electric';
    const lim = flutter(seg(s.m, s.sr, 4.15, 4.95), s.sr), pull = flutter(seg(s.m, s.sr, 3.0, 3.6), s.sr);
    note('engine', `${name}: limiter cuts, shift cuts, level flutter on the limiter / in the pull`, `${I.limits}, ${I.shifts}, ${f1(lim)} / ${f1(pull)} dB`,
        ev ? 'no limiter on an electric motor; two gear changes' : 'ten or more cuts in the second on the limiter, two gear changes, the limiter 1 dB or more less steady than the pull',
        ev ? I.limits === 0 && I.shifts >= 2 : I.limits >= 10 && I.shifts >= 2 && lim - pull >= 1);
    const full = rms(seg(s.m, s.sr, 2.5, 3.8)), idle = rms(seg(s.m, s.sr, 0.3, 0.85));
    note('engine', `${name}: idle / full throttle`, `${f1(idle)} / ${f1(full)} dBFS`, 'full throttle above -35 dBFS and louder than idle', full > -35 && full > idle);
}
if (has('r30_drive_i4sport')) note('engine', 'turbo four: blow-off valve on the lift', `${R.r30_drive_i4sport.info.blowoffs}`, 'one or more', R.r30_drive_i4sport.info.blowoffs >= 1);
if (has('r30_drive_v8') && has('r30_drive_diesel4')) note('engine', 'pops on the lift: V8 / diesel van', `${R.r30_drive_v8.info.pops} / ${R.r30_drive_diesel4.info.pops}`, 'the V8 crackles, the diesel does not', R.r30_drive_v8.info.pops > 0 && R.r30_drive_diesel4.info.pops === 0);
{
    const names = R30_ENGINES.filter((n) => has(`r30_drive_${n}`)), sh = {};
    for (const n of names) sh[n] = thirds(seg(R[`r30_drive_${n}`].m, R[`r30_drive_${n}`].sr, 2.5, 3.8), 44100);
    let worst = { d: 1e9 };
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) { const d = shapeDiff(sh[names[i]], sh[names[j]]); if (d < worst.d) worst = { d, a: names[i], b: names[j] }; }
    if (names.length > 1) note('engine', 'the two most alike engines in the pull (mean third-octave difference)', `${worst.a} / ${worst.b}: ${f1(worst.d)} dB`, '1.5 dB or more: each engine type has its own character', worst.d >= 1.5);
}
if (has('r30_view_out') && has('r30_view_in')) {
    const hi = (s) => band(seg(s.m, s.sr, 2.5, 3.8), s.sr, 5000, 12000) - band(seg(s.m, s.sr, 2.5, 3.8), s.sr, 200, 5000);
    note('perspective', 'highs (5-12 kHz against 0.2-5 kHz): outside / from the seat', `${f1(hi(R.r30_view_out))} / ${f1(hi(R.r30_view_in))} dB`, 'the cabin keeps 2 dB or more of the highs out', hi(R.r30_view_out) - hi(R.r30_view_in) >= 2);
}
// ============================================================ tyres
{
    const sh = {};
    for (const g of R30_SLIDES) {
        const s = R[`r30_slide_${g}`];
        if (!s) continue;
        const slide = seg(s.m, s.sr, 1.2, 2.8), before = seg(s.m, s.sr, 0.2, 0.75);
        sh[g] = thirds(slide, s.sr);
        const cen = centroid(sp8(slide, s.sr));
        note('tyres', `${g}: slide against rolling, centroid of the slide`, `${f1(rms(slide) - rms(before))} dB, ${Math.round(cen)} Hz`, 'the slide 3 dB or more above the rolling', rms(slide) - rms(before) >= 3);
    }
    const names = Object.keys(sh);
    let worst = { d: 1e9 };
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) { const d = shapeDiff(sh[names[i]], sh[names[j]]); if (d < worst.d) worst = { d, a: names[i], b: names[j] }; }
    if (names.length > 1) note('tyres', 'the two most alike grounds in a slide (mean third-octave difference)', `${worst.a} / ${worst.b}: ${f1(worst.d)} dB`, '1.5 dB or more: every ground sounds its own', worst.d >= 1.5);
    if (has('r30_slide_dry') && has('r30_slide_wet')) {
        // the squeal is a narrow band near 1 kHz: how far it stands above its neighbours
        const tone = (s) => { const x = seg(s.m, s.sr, 1.2, 2.8); return band(x, s.sr, 900, 1400) - 0.5 * (band(x, s.sr, 500, 750) + band(x, s.sr, 1700, 2600)); };
        note('tyres', 'squeal band above its neighbours: dry / wet road', `${f1(tone(R.r30_slide_dry))} / ${f1(tone(R.r30_slide_wet))} dB`, 'the dry road sings 3 dB or more more than the wet one', tone(R.r30_slide_dry) - tone(R.r30_slide_wet) >= 3);
    }
    if (has('r30_slide_grass') && has('r30_slide_dirt')) {
        const lowShare = (s) => { const x = seg(s.m, s.sr, 1.2, 2.8); return band(x, s.sr, 60, 900) - band(x, s.sr, 900, 8000); };
        note('tyres', 'low share of the slide (60-900 Hz against 0.9-8 kHz): grass / dirt', `${f1(lowShare(R.r30_slide_grass))} / ${f1(lowShare(R.r30_slide_dirt))} dB`, 'grass is the duller by 3 dB or more', lowShare(R.r30_slide_grass) - lowShare(R.r30_slide_dirt) >= 3);
    }
}
if (has('r30_scrub')) {
    const s = R.r30_scrub, sc = rms(seg(s.m, s.sr, 1.0, 2.3)), roll = rms(seg(s.m, s.sr, 0.1, 0.45)), sq = rms(seg(s.m, s.sr, 2.7, 3.3));
    note('tyres', 'scrub at the edge of grip against rolling; the squeal after it', `${f1(sc - roll)} dB, ${f1(sq - sc)} dB`, 'the scrub 2 dB or more above rolling, the squeal above the scrub', sc - roll >= 2 && sq > sc);
}
if (has('r30_scrape')) {
    const s = R.r30_scrape;
    note('crash', 'scrape along a wall against rolling', `${f1(rms(seg(s.m, s.sr, 0.8, 2.2)) - rms(seg(s.m, s.sr, 2.8, 3.0)))} dB`, '6 dB or more', rms(seg(s.m, s.sr, 0.8, 2.2)) - rms(seg(s.m, s.sr, 2.8, 3.0)) >= 6);
}
// ============================================================ knocks and crashes
{
    const K = {};
    for (const mat of Object.keys(R30_MATS)) {
        const s = R[`r30_knock_${mat}`];
        if (!s) continue;
        // (against the quiet before the hit: the stand-in car's faint wind is the floor)
        const floor = seg(s.m, s.sr, 0.35, 0.55), hit = seg(s.m, s.sr, 0.6, 0.85), ring = seg(s.m, s.sr, 1.4, 2.2);
        K[mat] = { tail: rms(ring) - rms(floor), hi: band(hit, s.sr, 5000, 12000) - band(hit, s.sr, 100, 5000), sh: thirds(seg(s.m, s.sr, 0.6, 1.0), s.sr), level: rms(hit) };
        note('knock', `${mat}: level of the hit, ring 0.8-1.6 s after it above the quiet before, highs of the hit`, `${f1(K[mat].level)} dBFS, ${f1(K[mat].tail)} dB, ${f1(K[mat].hi)} dB`, 'heard (above -50 dBFS)', K[mat].level > -50);
    }
    if (K.metal && K.plastic) note('knock', 'ring a second after the hit, above the quiet before it: metal / plastic', `${f1(K.metal.tail)} / ${f1(K.plastic.tail)} dB`, 'metal still rings (6 dB or more), plastic has stopped (under 3 dB)', K.metal.tail >= 6 && K.plastic.tail < 3);
    if (K.glass && K.stone) note('knock', 'highs of the hit: glass / stone', `${f1(K.glass.hi)} / ${f1(K.stone.hi)} dB`, 'glass 6 dB or brighter', K.glass.hi - K.stone.hi >= 6);
    const names = Object.keys(K);
    let worst = { d: 1e9 };
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) { const d = shapeDiff(K[names[i]].sh, K[names[j]].sh); if (d < worst.d) worst = { d, a: names[i], b: names[j] }; }
    if (names.length > 1) note('knock', 'the two most alike materials (mean third-octave difference)', `${worst.a} / ${worst.b}: ${f1(worst.d)} dB`, '2 dB or more: every material sounds its own', worst.d >= 2);
}
{
    const C = R30_CRASH.filter((v) => has(`r30_crash_${v}`)).map((v) => { const s = R[`r30_crash_${v}`], x = seg(s.m, s.sr, 0.6, 1.2), y = seg(s.m, s.sr, 0.6, 0.85); return { v, level: rms(x), cen: band(y, s.sr, 2000, 8000) - band(y, s.sr, 40, 400) }; });
    if (C.length === 3) {
        note('crash', `level by closing speed ${C.map((c) => c.v).join(' / ')} m/s`, C.map((c) => f1(c.level)).join(' / ') + ' dBFS', 'each harder crash 3 dB or more louder', C[1].level - C[0].level >= 3 && C[2].level - C[1].level >= 3);
        note('crash', 'brightness (2-8 kHz against 40-400 Hz) by closing speed', C.map((c) => f1(c.cen)).join(' / ') + ' dB', 'the hardest crash the brightest', C[2].cen > C[1].cen && C[1].cen > C[0].cen);
    }
}
// ============================================================ shops
for (const use of ['shop', 'restaurant']) {
    const s = R[`r30_store_${use}`];
    if (!s) continue;
    const inside = seg(s.m, s.sr, 2.5, 5.0), outside = seg(s.m, s.sr, 6.2, 6.9);
    const hum = (x) => band(x, s.sr, 100, 140) - band(x, s.sr, 300, 3000);
    note('shop', `${use}: door chimes (in, out)`, `${s.info.chimes}`, 'two', s.info.chimes === 2);
    if (use === 'shop') note('shop', 'shop: the fridges\' 120 Hz hum against the mids, inside / back outside', `${f1(hum(inside))} / ${f1(hum(outside))} dB`, '6 dB or more stronger inside', hum(inside) - hum(outside) >= 6);
    else if (R.r30_store_shop) { const sh = seg(R.r30_store_shop.m, s.sr, 2.5, 5.0); note('shop', 'restaurant against shop, the same room: the kitchen fan band (250-600 Hz)', `${f1(band(inside, s.sr, 250, 600))} / ${f1(band(sh, s.sr, 250, 600))} dB`, '3 dB or more louder in the restaurant', band(inside, s.sr, 250, 600) - band(sh, s.sr, 250, 600) >= 3); }
    // the chime: its first note (1319 Hz) stands out just after the door
    const ch = seg(s.m, s.sr, 1.03, 1.4);
    note('shop', `${use}: the chime's first note (1.25-1.4 kHz against 0.6-1.0 kHz) as the door opens`, `${f1(band(ch, s.sr, 1250, 1400) - band(ch, s.sr, 600, 1000))} dB`, '10 dB or more', band(ch, s.sr, 1250, 1400) - band(ch, s.sr, 600, 1000) >= 10);
}
// ============================================================ budget and cost
if (budget) {
    note('budget', `voice budget of this build (${path.basename(html)})`, `tier ${budget.tier}, ${budget.size} voices (${budget.built} built), ${budget.cap} short sounds at once, ${budget.cars} passing-car voices built`,
        isMini ? 'Mini: tier mini, 10 voices built, 40 short sounds, 2 car voices' : 'unchanged: the quality tier (High in the sound test), 32 voices built',
        isMini ? budget.tier === 'mini' && budget.built === 10 && budget.cap <= 40 && budget.cars === 2 : budget.built === 32);
}
if (cost) for (const [scene, c] of Object.entries(cost)) {
    note('cost', `main thread: the audio update a frame in ${scene} (median / 99th percentile)`, `${c.median.toFixed(3)} / ${c.p99.toFixed(3)} ms over ${c.frames} frames`, 'median under 0.5 ms, 99 % under 2 ms', c.median < 0.5 && c.p99 < 2);
}

// ============================================================ report
const md = ['# Round 30 sound test', '', `Build: ${path.basename(html)}`, '', '| Group | What | Measured | Expected | OK |', '|---|---|---|---|---|',
    ...rows.map(([g, w, v, e, ok]) => `| ${g} | ${w} | ${v} | ${e} | ${ok ? 'yes' : '**NO**'} |`), '', problems.length ? `**${problems.length} problem(s)**` : 'All measurements in range.'];
const tag = isMini ? '-mini' : '';
fs.writeFileSync(path.join(outDir, `report${tag}.md`), md.join('\n') + '\n');
fs.writeFileSync(path.join(outDir, `report${tag}.json`), JSON.stringify({ build: path.basename(html), rows, problems }, null, 1));
for (const r of rows) log(`${r[4] ? 'ok ' : 'NO '} ${r[0]}: ${r[1]} = ${r[2]}`);
if (problems.length) { console.error('[r30audio] FAILED:\n  ' + problems.join('\n  ')); process.exit(1); }
log('passed');
