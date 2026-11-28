// Round 11 sound test: better engines, places, crowds, the mix and its cost, measured with no
// speakers (there are none on the build machine): every sound is rendered to samples and
// measured, and short clips are saved for listening.
//
//   node web/build.mjs --lite && node web/test/sound_r11.mjs        (NH_HTML=<file> for another build)
//
// 1. In node: each engine class (the engine voice of web/src/audio/dsp.js) renders, is clean,
//    and differs from every other class (third-octave spectrum and centroid).
// 2. In Chromium, with the game's own audio graph (web/src/audio/r11_scenes.js, rendered by the
//    sound test): engines in the game, inside against outside, tunnel / garage / big room reverb
//    against the open, the ambience of each place, the crowd's murmur against the number of
//    people, the panic, the police radio, heavy traffic within the voice limit, three big
//    explosions without clipping, dialogue ducking, the faders, slow motion.
// Clips (mono, 22 kHz, a few seconds) go to web/test/audio/r11-sound/, the numbers to
// web/test/audio/r11-sound/report.md and report.json. The test fails when a measurement is out
// of its range, on a page error or on a network request.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { engineDSP, ENGINES } from '../src/audio/dsp.js';
import { R11_ENGINES } from '../src/audio/r11_scenes.js';
import { writeWav, levels, spectrum, bandPower, centroid } from './lib/audiotools.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : [path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'), path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator.html')].find((f) => fs.existsSync(f));
const outDir = path.join(here, 'audio', 'r11-sound');
fs.mkdirSync(outDir, { recursive: true });
if (!html || !fs.existsSync(html)) { console.error('missing the build: run node web/build.mjs --lite first'); process.exit(2); }

const rows = [], problems = [];
const log = (...a) => console.log('[sound_r11]', ...a);
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : String(x));
function note(group, what, value, expected, ok = true) {
    rows.push([group, what, value, expected, ok]);
    if (!ok) problems.push(`${group}: ${what} = ${value} (expected ${expected})`);
}
const db = (p) => 10 * Math.log10(p + 1e-20);
const SR = 44100;
const seg = (x, sr, t0, t1) => x.subarray(Math.floor(t0 * sr), Math.min(x.length, Math.floor(t1 * sr)));
const rms = (x) => { let e = 0; for (let i = 0; i < x.length; i++) e += x[i] * x[i]; return db(e / Math.max(1, x.length)); };
const peak = (x) => { let p = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > p) p = a; } return p; };
const band = (x, sr, f0, f1x) => db(bandPower(spectrum(x, sr, 8192), f0, f1x));
function thirds(sp) { const out = []; for (let f = 63; f < 8000; f *= 1.26) out.push(db(bandPower(sp, f, f * 1.26))); const m = out.reduce((a, b) => a + b, 0) / out.length; return out.map((v) => v - m); }

// ============================================================ 1. engine classes, in node
function enginesInNode() {
    const Voice = engineDSP(), shapes = {};
    for (const name of R11_ENGINES) {
        const c = ENGINES[name], v = new Voice(SR, c, 3), buf = new Float32Array(SR * 2);
        const t0 = performance.now();
        v.process(buf, 0, buf.length, c.redline * 0.6, 0.8, 2);
        const ms = performance.now() - t0;
        const x = buf.subarray(SR * 0.6), L = levels(x), sp = spectrum(x, SR, 8192);
        shapes[name] = { t: thirds(sp), cen: centroid(sp) };
        note('engine (node)', `${name}: level, peak, centroid, speed`, `${f1(L.rmsDb)} dBFS, ${f1(L.peakDb)} dBFS, ${Math.round(shapes[name].cen)} Hz, ${Math.round(2000 / ms)}x real time`, 'sounding (rms above -40), peak below -1 dBFS, no DC, faster than 20x real time',
            L.rmsDb > -40 && L.peakDb < -1 && Math.abs(L.dc) < 2e-3 && 2000 / ms > 20);
    }
    // every pair differs: the mean difference of their third-octave shapes
    let worst = { d: 1e9 };
    const names = Object.keys(shapes);
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
        const a = shapes[names[i]].t, b = shapes[names[j]].t;
        let d = 0; for (let k = 0; k < a.length; k++) d += Math.abs(a[k] - b[k]);
        d /= a.length;
        if (d < worst.d) worst = { d, a: names[i], b: names[j] };
    }
    note('engine (node)', 'the two most alike classes (mean third-octave difference)', `${worst.a} / ${worst.b}: ${f1(worst.d)} dB`, '1.5 dB or more apart: every class has its own spectrum', worst.d >= 1.5);
    return shapes;
}

// ============================================================ 2. in Chromium
const require = createRequire(import.meta.url);
const playwright = require('playwright');
const dec = (s) => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
// a clip to keep: mono, 22 050 Hz, 16 bit, the 2.5 s that say the most (start time per scene)
function saveClip(name, l, r, sr, from) {
    const a = Math.floor(from * sr), n = Math.min(Math.floor((l.length - a) / 2), Math.floor(2.5 * sr / 2)), m = new Float32Array(n);
    for (let i = 0; i < n; i++) { const j = a + 2 * i; m[i] = 0.25 * (l[j] + l[j + 1] + r[j] + r[j + 1]); }
    writeWav(path.join(outDir, `${name}.wav`), [m], sr / 2);
}
const KEEP = { r11_engine_v8: 1.4, r11_engine_v8flat: 1.4, r11_engine_electric: 1.4, r11_engine_airboat: 1.4, r11_engine_heli: 1.8, r11_engine_dieselhd: 1.4,
    r11_view_in: 0.8, r11_space_tunnel: 0.4, r11_space_garage: 0.4, r11_place_swamp_day: 3, r11_place_swamp_night: 3, r11_place_keys_day: 3, r11_place_miami_night: 3,
    r11_place_beach_day: 3, r11_crowd_30: 2, r11_panic: 1.4, r11_heavy: 1.5, r11_blast: 0.6, r11_radio: 0.4 };

const shapes = enginesInNode();
const browser = await playwright.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const deadline = setTimeout(() => { console.error('[sound_r11] timed out'); process.exit(3); }, 14 * 60 * 1000);
const R = {};
try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('request', (rq) => { if (!/^(file|data|blob):/i.test(rq.url())) problems.push(`network request: ${rq.url()}`); });
    await page.goto(pathToFileURL(html).href + '#soundtest');
    await page.waitForFunction(() => window.__NH_audio, null, { timeout: 90000 });
    const only = process.env.NH_R11_ONLY ? new RegExp(process.env.NH_R11_ONLY) : null;
    const scenes = (await page.evaluate(() => window.__NH_audio.extra)).filter((n) => n.startsWith('r11_') && (!only || only.test(n)));
    for (const name of scenes) {
        const t0 = Date.now();
        const r = await page.evaluate((n) => window.__NH_audio.render(n), name);
        const ms = Date.now() - t0;
        const l = dec(r.left), rr = dec(r.right), m = new Float32Array(l.length);
        for (let i = 0; i < l.length; i++) m[i] = 0.5 * (l[i] + rr[i]);
        R[name] = { l, r: rr, m, sr: r.sampleRate, info: r.info, ms, seconds: r.seconds };
        if (KEEP[name] !== undefined) saveClip(name.replace(/^r11_/, ''), l, rr, r.sampleRate, KEEP[name]);
        const pk = Math.max(peak(l), peak(rr));
        note('clean', `${name}: peak, NaN`, `${f1(db(pk * pk))} dBFS, ${l.some((v) => Number.isNaN(v)) ? 'NaN' : 'none'}`, 'below -1 dBFS, none', pk < 0.891 && !l.some((v) => Number.isNaN(v)));
        log(`${name}: ${r.seconds} s in ${ms} ms`);
    }
    // ---- the main thread: what the game's audio update costs a frame, in the old city scene and in heavy traffic
    if (!only) {
        // (a fresh page: after some forty renders the first one holds a lot of memory)
        await page.close();
        const p2 = await browser.newPage({ viewport: { width: 960, height: 540 } });
        p2.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
        await p2.goto(pathToFileURL(html).href + '#soundtest');
        await p2.waitForFunction(() => window.__NH_audio, null, { timeout: 90000 });
        await p2.evaluate(() => window.__NH_audio.render('horn'));
        R.updateCost = await p2.evaluate(async () => {
            const A0 = window.__NH_audio.last(), GA = A0.constructor, orig = GA.prototype.update, out = {};
            for (const scene of ['city', 'r11_heavy', 'r11_place_miami_night']) {
                const times = [];
                GA.prototype.update = function (dt, game) { const t0 = performance.now(); orig.call(this, dt, game); times.push(performance.now() - t0); };
                await window.__NH_audio.render(scene);
                GA.prototype.update = orig;
                const tail = times.slice(30).sort((a, b) => a - b);
                out[scene] = { frames: times.length, median: tail[tail.length >> 1], p99: tail[Math.floor(tail.length * 0.99)], max: tail[tail.length - 1] };
            }
            return out;
        });
    }
} finally { clearTimeout(deadline); await browser.close(); }
if (R.updateCost) for (const [scene, c] of Object.entries(R.updateCost)) {
    note('cost', `main thread: the audio update a frame in ${scene} (median / 99th percentile / worst)`, `${c.median.toFixed(3)} / ${c.p99.toFixed(3)} / ${c.max.toFixed(2)} ms over ${c.frames} frames`, 'median under 0.5 ms, 99 % under 2 ms', c.median < 0.5 && c.p99 < 2);
}

const has = (n) => !!R[n];
// ---- engines in the game: all sound, and the game's render of each keeps its own spectrum
for (const name of R11_ENGINES) {
    const s = R[`r11_engine_${name}`];
    if (!s) continue;
    const full = seg(s.m, s.sr, 2.4, 3.3), idle = seg(s.m, s.sr, 0.8, 1.5);
    const cen = centroid(spectrum(full, s.sr, 8192));
    note('engine (game)', `${name}: idle / full throttle level, centroid`, `${f1(rms(idle))} / ${f1(rms(full))} dBFS, ${Math.round(cen)} Hz`, 'full throttle above -35 dBFS and above idle', rms(full) > -35 && rms(full) > rms(idle));
}
// a turbo's whistle and blow-off, pops on lift-off: the lift-off is louder in the highs on a sporty engine than on a diesel
if (has('r11_engine_v8flat') && has('r11_engine_dieselhd')) {
    // (pops are sharp: the crest factor of the sound's slope, which stresses the highs, after the lift)
    const crest = (s, t0, t1) => { const x = seg(s.m, s.sr, t0, t1); let p = 0, e = 0; for (let i = 1; i < x.length; i++) { const d = x[i] - x[i - 1]; e += d * d; if (Math.abs(d) > p) p = Math.abs(d); } return db(p * p / (e / x.length)); };
    const a = crest(R.r11_engine_v8flat, 3.45, 4.2), b = crest(R.r11_engine_dieselhd, 3.45, 4.2);
    const pa = R.r11_engine_v8flat.info.pops, pb = R.r11_engine_dieselhd.info.pops;
    note('engine (game)', 'lift-off pops: cracks, crest factor of the slope after the lift: flat-plane V8 / diesel lorry', `${pa} / ${pb}, ${f1(a)} / ${f1(b)} dB`, 'the V8 pops, the diesel does not; the V8 3 dB or more sharper', pa > 0 && pb === 0 && a - b >= 3);
}
// ---- inside against outside
if (has('r11_view_out') && has('r11_view_in')) {
    const o = R.r11_view_out, i = R.r11_view_in;
    const lo = (s) => band(seg(s.m, s.sr, 2, 3.4), s.sr, 40, 200) - band(seg(s.m, s.sr, 2, 3.4), s.sr, 200, 8000);
    const hi = (s) => band(seg(s.m, s.sr, 2, 3.4), s.sr, 5000, 12000) - band(seg(s.m, s.sr, 2, 3.4), s.sr, 200, 5000);
    note('perspective', 'highs (5-12 kHz against 0.2-5 kHz): outside / from the seat', `${f1(hi(o))} / ${f1(hi(i))} dB`, 'the cabin keeps 2 dB or more of the highs out', hi(o) - hi(i) >= 2);
    note('perspective', 'low end (40-200 Hz against the rest): outside / from the seat', `${f1(lo(o))} / ${f1(lo(i))} dB`, 'different by 1 dB or more', Math.abs(lo(o) - lo(i)) >= 1);
}
// ---- spaces: the tail after each clap, against the clap itself
function tail(s) {
    let sum = 0;
    for (const t of [1.6, 2.6, 3.6]) sum += rms(seg(s.m, s.sr, t + 0.2, t + 0.8)) - rms(seg(s.m, s.sr, t, t + 0.05));
    return sum / 3;
}
if (has('r11_space_open')) {
    const o = tail(R.r11_space_open);
    for (const sp of ['tunnel', 'garage', 'hall']) {
        const s = R[`r11_space_${sp}`];
        if (!s) continue;
        const t = tail(s);
        const want = sp === 'hall' ? /^room:/ : new RegExp(`^${sp}$`);
        note('spaces', `${sp}: reverb picked, tail after a clap (0.2-0.8 s, against the clap) vs the open`, `${s.info && s.info.space}, ${f1(t)} vs ${f1(o)} dB`, `${sp === 'hall' ? 'a room' : sp}, 6 dB or more above the open`, want.test(s.info && s.info.space) && t - o >= 6);
    }
    const ot = R.r11_space_open, tt = R.r11_space_tunnel;
    if (tt) {
        const boom = band(seg(tt.m, tt.sr, 0.5, 0.95), tt.sr, 40, 120) - band(seg(ot.m, ot.sr, 0.5, 0.95), ot.sr, 40, 120);
        const all = rms(seg(tt.m, tt.sr, 0.5, 0.95)) - rms(seg(ot.m, ot.sr, 0.5, 0.95));
        note('spaces', 'tunnel: engine boom (40-120 Hz) and the idling engine\'s overall level against the open', `+${f1(boom)} dB, +${f1(all)} dB`, 'boom 3 dB or more, overall not more than 10 dB louder', boom >= 3 && all <= 10);
    }
}
// ---- places
const P = (n) => R[`r11_place_${n}`];
if (P('city_noon') && P('swamp_day')) {
    const b = (n, f0, f1x) => { const s = P(n); return band(seg(s.m, s.sr, 2, 7), s.sr, f0, f1x); };
    for (const n of ['city_noon', 'beach_day', 'swamp_day', 'swamp_dawn', 'swamp_night', 'keys_day', 'miami_night']) {
        const s = P(n); if (!s) continue;
        note('places', `${n}: kind, level, bands 60-250 / 250-800 / 1.5-3.5 k / 4-7 k`, `${s.info.place}, ${f1(rms(seg(s.m, s.sr, 2, 7)))} dBFS, ${f1(b(n, 60, 250))} / ${f1(b(n, 250, 800))} / ${f1(b(n, 1500, 3500))} / ${f1(b(n, 4000, 7000))} dB`, 'measured', s.info && !!s.info.place);
    }
    note('places', 'swamp by day: insects (4-7 kHz) against the city at noon', `${f1(b('swamp_day', 4000, 7000) - b('city_noon', 4000, 7000))} dB`, '6 dB or more', b('swamp_day', 4000, 7000) - b('city_noon', 4000, 7000) >= 6);
    note('places', 'city at noon: the roar (60-250 Hz) against the swamp by day', `${f1(b('city_noon', 60, 250) - b('swamp_day', 60, 250))} dB`, '6 dB or more', b('city_noon', 60, 250) - b('swamp_day', 60, 250) >= 6);
    if (P('swamp_night')) {
        note('places', 'swamp at night: frogs (250-800 Hz) against the swamp by day', `${f1(b('swamp_night', 250, 800) - b('swamp_day', 250, 800))} dB`, '3 dB or more', b('swamp_night', 250, 800) - b('swamp_day', 250, 800) >= 3);
        note('places', 'swamp at night: the cicadas of the day (5.5-7.5 kHz, above the crickets) gone', `${f1(b('swamp_day', 5500, 7500) - b('swamp_night', 5500, 7500))} dB less`, '6 dB or more less', b('swamp_day', 5500, 7500) - b('swamp_night', 5500, 7500) >= 6);
    }
    if (P('swamp_dawn')) note('places', 'swamp at dawn: birds (1.5-3.5 kHz) against midday', `${f1(b('swamp_dawn', 1500, 3500) - b('swamp_day', 1500, 3500))} dB`, '1 dB or more (the dawn chorus)', b('swamp_dawn', 1500, 3500) - b('swamp_day', 1500, 3500) >= 1);
    if (P('beach_day')) note('places', 'beach: the kind, and the surf (0.7-1.5 kHz) against the swamp by day', `${P('beach_day').info.place}, ${f1(b('beach_day', 700, 1500) - b('swamp_day', 700, 1500))} dB`, 'beach, 3 dB or more', P('beach_day').info.place === 'beach' && b('beach_day', 700, 1500) - b('swamp_day', 700, 1500) >= 3);
    if (P('keys_day')) note('places', 'the Keys: the kind, a boat going by offshore', `${P('keys_day').info.place}, boat ${P('keys_day').info.boat ? 'yes' : 'no'}`, 'key, yes', P('keys_day').info.place === 'key' && P('keys_day').info.boat);
    if (P('miami_night')) note('places', 'Miami quarter at night: bars playing near, music in the mix', `${P('miami_night').info.bars} bars, music ${f1(P('miami_night').info.mix.music)}`, '1 or more, music 0.5 or more', P('miami_night').info.bars >= 1 && P('miami_night').info.mix.music >= 0.5);
}
// ---- crowds
const crowd = [0, 3, 12, 30].map((n) => R[`r11_crowd_${n}`]);
if (crowd.every(Boolean)) {
    const lv = crowd.map((s) => band(seg(s.m, s.sr, 2, 5), s.sr, 200, 3000));
    note('crowd', 'people counted (0 / 3 / 12 / 30 placed)', crowd.map((s) => s.info.people).join(' / '), '0 / 3 / 12 / 30', crowd.map((s) => s.info.people).join() === '0,3,12,30');
    note('crowd', 'murmur (200-3000 Hz) with 0 / 3 / 12 / 30 people', lv.map(f1).join(' / ') + ' dB', 'rising with every step, 10 dB or more from none to 30', lv[1] > lv[0] && lv[2] > lv[1] && lv[3] > lv[2] && lv[3] - lv[0] >= 10);
}
if (R.r11_panic) note('crowd', 'panic: screams while 20 people flee, panic level', `${R.r11_panic.info.screams} screams, ${f1(R.r11_panic.info.panic)}`, '2 or more, panic above 0.5', R.r11_panic.info.screams >= 2 && R.r11_panic.info.panic > 0.5);
if (R.r11_radio) {
    const s = R.r11_radio, b = band(seg(s.m, s.sr, 0.5, 9), s.sr, 420, 2900) - band(seg(s.m, s.sr, 0.5, 9), s.sr, 60, 300);
    note('crowd', 'police radio: calls from a patrol car 10 m away in 9 s, the radio band (0.42-2.9 kHz against 60-300 Hz)', `${s.info.calls} calls, ${f1(b)} dB`, '1 or more, band 0 dB or more', s.info.calls >= 1 && b >= 0);
}
// ---- cost: the voice budget in heavy traffic, the time it takes
if (R.r11_heavy) {
    const s = R.r11_heavy, c = s.info.census;
    note('cost', 'heavy traffic: most voices busy at once / the pool', `${s.info.maxVoices} / ${c.limit}`, 'never above the pool', s.info.maxVoices <= c.limit);
    note('cost', 'heavy traffic: cars with a voice of their own, cars in the far stream, one-shots dropped by priority', `${c.cars}, ${c.farCars}, ${c.dropped}`, 'at most 8 near, the rest in the stream', c.cars <= 8 && c.farCars > 0);
    note('cost', 'heavy traffic: render time against the sound\'s length (the game loop and the audio graph, software only)', `${(s.ms / 1000).toFixed(2)} s for ${s.seconds} s (${(s.ms / 10 / s.seconds).toFixed(0)} %)`, 'faster than real time', s.ms < s.seconds * 1000);
}
// ---- the mix
if (R.r11_blast) {
    const s = R.r11_blast, pk = Math.max(peak(s.l), peak(s.r));
    let over = 0; for (let i = 0; i < s.l.length; i++) if (Math.abs(s.l[i]) > 0.89 || Math.abs(s.r[i]) > 0.89) over++;
    note('mix', 'three big explosions close by over an engine: peak, samples above -1 dBFS', `${f1(db(pk * pk))} dBFS, ${over}`, 'below -1 dBFS, none', pk < 0.891 && over === 0);
}
if (R.r11_duck && R.r11_duck_ref) {
    // (against the same street with no line: the seeds are the same, only the ducking differs)
    const d = (t0, t1) => rms(seg(R.r11_duck_ref.m, SR, t0, t1)) - rms(seg(R.r11_duck.m, SR, t0, t1));
    const before = d(1.2, 2.4), during = d(3.0, 4.4), after = d(5.4, 6);
    note('mix', 'dialogue ducking: the place lower than without the line, before / during / after it', `${f1(before)} / ${f1(during)} / ${f1(after)} dB`, 'about 0 before, 2.5 dB or more during, back within 1 dB after', Math.abs(before) < 0.5 && during >= 2.5 && Math.abs(after) < 1);
}
if (R.r11_fader) {
    const s = R.r11_fader, a = rms(seg(s.m, s.sr, 1, 1.9)), b = rms(seg(s.m, s.sr, 3, 3.9)), c = rms(seg(s.m, s.sr, 5, 5.9));
    note('mix', 'faders: everything / ambience at zero / effects at zero too', `${f1(a)} / ${f1(b)} / ${f1(c)} dBFS`, 'each step lower, silent at the end (below -60)', a > b && b > c && c < -60);
}
if (R.r11_slowmo) {
    const s = R.r11_slowmo, c0 = centroid(spectrum(seg(s.m, s.sr, 1, 2), s.sr, 8192)), c1 = centroid(spectrum(seg(s.m, s.sr, 3, 4), s.sr, 8192));
    note('mix', 'slow motion hook: centroid before / at a quarter speed', `${Math.round(c0)} / ${Math.round(c1)} Hz`, 'down by a quarter or more', c1 < c0 * 0.75);
}

// ---- the report
const ok = problems.length === 0;
const md = ['# Round 11 sound: measurements', '', `Build: ${path.basename(html)}. ${rows.length} measurements, ${rows.filter((r) => !r[4]).length} out of range.`, '',
    '| Group | What | Value | Expected | OK |', '|---|---|---|---|---|', ...rows.map((r) => `| ${r.slice(0, 4).join(' | ')} | ${r[4] ? 'yes' : '**NO**'} |`), ''];
fs.writeFileSync(path.join(outDir, 'report.md'), md.join('\n'));
fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify({ ok, rows, problems, engines: Object.fromEntries(Object.entries(shapes).map(([k, v]) => [k, Math.round(v.cen)])) }, null, 1));
log(`${rows.length} measurements; clips and report in ${path.relative(process.cwd(), outDir)}`);
if (!ok) { console.log('[sound_r11] FAILED'); for (const p of problems) console.log('  - ' + p); process.exit(1); }
console.log('[sound_r11] PASSED');
