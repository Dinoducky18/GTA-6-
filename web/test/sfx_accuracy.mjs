// Do the sound effects sound like what is on screen? Measured without ears.
//
//   node web/build.mjs --lite && NH_HTML=web/dist/SBS-SandboxSimulator-lite.html node web/test/sfx_accuracy.mjs
//
// Part 1, in node: the engine voice (web/src/audio/dsp.js) of every engine type: the firing
// frequency against rpm x cylinders / 120 at five rpm points, the pitch when the revs jump
// or fall in a gear change (never a glitch or an overshoot), idle that is steady and quiet,
// the intake roar under load, pops on the overrun, the rev limiter, a diesel's clatter, an
// electric motor's silence at a stand.
// Part 2, in Chromium: scenes of web/src/ui/soundtest_sfx.js rendered with the game's own audio
// graph into an OfflineAudioContext (the real spatial pool, reverb, limiter): every weapon class
// (crack above 2 kHz, boom below 300 Hz), the place's echo, distance (arrival time = distance /
// 343 m/s, a duller sound), full-auto streams, what a bullet meets, footsteps by surface, an
// explosion (sub-bass, rumble, ducking, ringing ears), crashes by speed and material, tyres by
// surface, squeal by slip, wind with the windows open, bumps, a siren's Doppler shift at
// 30 m/s, horns, and a worst-case mix whose true peak must stay under -1 dBFS.
// It writes web/test/audio/sfx_accuracy.md (a table of every number) and .json. Nobody has
// listened to these sounds: the numbers say that they behave as the physics says, not that
// they are pleasant. SFX_REPORT_ONLY=1 prints the numbers and never fails (for measuring
// an older build). SFX_ONLY=regex renders only the scenes it matches. SFX_WAV=1 keeps every
// scene as a WAV file in web/test/audio/ (for listening).

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { engineDSP, ENGINES, firingHz } from '../src/audio/dsp.js';
import { dB, writeWav, mono, levels, spectrum, bandPower, centroid, peakHz, pitchTrack, envelope } from './lib/audiotools.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const full = path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator.html');
const lite = path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : fs.existsSync(full) ? full : lite;
const outDir = path.join(here, 'audio');
fs.mkdirSync(outDir, { recursive: true });
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs first`); process.exit(2); }
const REPORT_ONLY = !!process.env.SFX_REPORT_ONLY;
const only = process.env.SFX_ONLY ? new RegExp(process.env.SFX_ONLY) : null;

const problems = [];
const rows = [];              // { sec, what, val, shown, expected, ok }
const log = (...a) => console.log('[sfx]', ...a);
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : String(x));
const f0 = (x) => (Number.isFinite(x) ? x.toFixed(0) : String(x));
const f2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : String(x));
const num = {};               // key -> number, for the before/after table
function note(sec, what, shown, expected, ok = true, key = null, val = null) {
    rows.push({ sec, what, shown, expected, ok, key, val });
    if (key) num[key] = val;
    if (!ok) problems.push(`${sec}: ${what} = ${shown} (expected ${expected})`);
}
const median = (arr) => { const a = Array.from(arr).sort((x, y) => x - y); return a[a.length >> 1]; };

// ---------------------------------------------------------------- small tools
function biquad(x, sr, type, fc, q = 0.7071) {
    const w = 2 * Math.PI * fc / sr, al = Math.sin(w) / (2 * q), c = Math.cos(w), a0 = 1 + al;
    let b0, b1, b2;
    if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; } else { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; }
    const a1 = -2 * c / a0, a2 = (1 - al) / a0; b0 /= a0; b1 /= a0; b2 /= a0;
    const y = new Float32Array(x.length);
    let z1 = 0, z2 = 0;
    for (let i = 0; i < x.length; i++) { const v = x[i], o = b0 * v + z1; z1 = b1 * v - a1 * o + z2; z2 = b2 * v - a2 * o; y[i] = o; }
    return y;
}
const hp4 = (x, sr, fc) => biquad(biquad(x, sr, 'hp', fc), sr, 'hp', fc);
const lp4 = (x, sr, fc) => biquad(biquad(x, sr, 'lp', fc), sr, 'lp', fc);
const peakIn = (x, sr, t0, t1) => { let m = 0; for (let i = Math.max(0, Math.round(t0 * sr)); i < Math.min(x.length, Math.round(t1 * sr)); i++) { const a = Math.abs(x[i]); if (a > m) m = a; } return dB(m); };
const rmsIn = (x, sr, t0, t1) => levels(x, Math.max(0, Math.round(t0 * sr)), Math.min(x.length, Math.round(t1 * sr))).rmsDb;
const spec = (x, sr, t0, t1, size = 4096) => spectrum(x, sr, size, Math.round(t0 * sr), Math.min(x.length, Math.round(t1 * sr)));
// How loud it is: the loudest 46 ms (2048 samples) of the sound, rms in dB re full scale (the
// short window lets a gunshot or a crash count by its burst, not by the silence after it).
function loudest(x, sr) {
    const N = 2048;
    let best = -Infinity;
    // (running sum of squares, a 46 ms window moved a few ms at a time)
    let s = 0;
    for (let i = 0; i < Math.min(N, x.length); i++) s += x[i] * x[i];
    best = s / N;
    for (let i = N; i < x.length; i++) {
        s += x[i] * x[i] - x[i - N] * x[i - N];
        if ((i & 63) === 0 && s / N > best) best = s / N;
    }
    return 10 * Math.log10(best + 1e-20);
}
// when the sound first stands out of the quiet before it: the first 1 ms frame above both 6 times
// the quiet's level (the median of 0.05 - 0.28 s) and 4 % of the sound's peak
function onsetOf(x0, sr, from = 0.1, band = 300) {
    const x = band ? lp4(x0, sr, band) : x0;
    const env = envelope(x, sr, 0.001);
    const q = Array.from(env.subarray(50, 280)).sort((a, b) => a - b), floor = q[q.length >> 1];
    let pk = 0; for (const v of env) if (v > pk) pk = v;
    const thr = Math.max(6 * floor, 0.2 * pk);
    for (let i = Math.round(from * 1000); i < env.length; i++) if (env[i] > thr) return i * 0.001;
    return -1;
}
// time from `t0` until the 10 ms level has fallen `db` below the peak (or to the scene's own
// quiet, a little over the level at its end) and stayed there
function tailLength(x, sr, t0, db) {
    const env = envelope(x.subarray(Math.round(t0 * sr)), sr, 0.01);
    let pk = 0;
    for (const v of env) if (v > pk) pk = v;
    const tailQ = Array.from(env.subarray(env.length - 30)).sort((a, b) => a - b)[15];
    const thr = Math.max(pk * 10 ** (-db / 20), tailQ * 3);
    let last = 0;
    for (let i = 0; i < env.length; i++) if (env[i] > thr) last = i;
    return (last + 1) * 0.01;
}
function bandDiff(a, b) { let s = 0; const ma = a.reduce((x, y) => x + y, 0) / a.length, mb = b.reduce((x, y) => x + y, 0) / b.length; for (let i = 0; i < a.length; i++) s += Math.abs((a[i] - ma) - (b[i] - mb)); return s / a.length; }
function thirdOctaves(sp) { const out = []; for (let f = 60; f < 12000; f *= 1.26) out.push(10 * Math.log10(bandPower(sp, f, f * 1.26) + 1e-20)); return out; }
// true peak: 4 times oversampled with a windowed sinc (what a reconstructing converter would put out)
function truePeakDb(x) {
    const T = 12, taps = [];
    for (const ph of [0.25, 0.5, 0.75]) {
        const h = new Float64Array(2 * T);
        for (let k = -T + 1; k <= T; k++) {
            const u = k - ph, s = u === 0 ? 1 : Math.sin(Math.PI * u) / (Math.PI * u), w = 0.5 + 0.5 * Math.cos(Math.PI * u / (T + 1));
            h[k + T - 1] = s * w;
        }
        taps.push(h);
    }
    let m = 0;
    for (let i = 0; i < x.length; i++) {
        const a = Math.abs(x[i]); if (a > m) m = a;
        if (Math.abs(x[i]) < 0.35) continue;      // (only the loud parts can matter)
        for (const h of taps) {
            let s = 0;
            for (let k = -T + 1; k <= T; k++) { const j = i + k; if (j >= 0 && j < x.length) s += x[j] * h[k + T - 1]; }
            if (Math.abs(s) > m) m = Math.abs(s);
        }
    }
    return dB(m);
}

// ================================================================ 1. engines, in node
const SR = 44100;
const Voice = engineDSP();
const run = (name, rpm, load, secs = 2, ign = 2, seed = 3) => { const v = new Voice(SR, ENGINES[name], seed), buf = new Float32Array(Math.round(SR * secs)); v.process(buf, 0, buf.length, rpm, load, ign); return buf; };
const rpmAt = (c, f) => Math.round(c.idle + (c.redline - c.idle) * f);

function engines() {
    const names = Object.keys(ENGINES);
    // ---- the firing frequency at five points between idle and the red line, for every type
    for (const name of names) {
        const c = ENGINES[name], errs = [];
        for (const f of [0.1, 0.3, 0.5, 0.7, 0.9]) {
            const rpm = rpmAt(c, f), buf = run(name, rpm, 0.7, 2, 2);
            const sp = spectrum(buf, SR, 16384, SR * 0.6), F = firingHz(rpm, name, c.idle);
            // a narrow search round the expected line: the strongest of the lines near the firing frequency
            const p = peakHz(sp, F * 0.93, F * 1.07);
            errs.push((p.hz / F - 1) * 100);
        }
        const worst = Math.max(...errs.map(Math.abs));
        const what = c.ev ? `whine at 12 x rpm/60 against the line found, five rpm points` : `firing frequency, rpm x ${c.cyl} / 120, five rpm points`;
        note('engine', `${name}: ${what}`, `${errs.map((e) => (e >= 0 ? '+' : '') + e.toFixed(2)).join(', ')} %`, 'every one within 3 %', worst < 3, `eng.fund.${name}`, worst);
    }
    // ---- idle: steady and quiet; the engine's loudness grows with the load
    const ice = names.filter((n) => !ENGINES[n].ev);
    for (const name of ice) {
        const c = ENGINES[name];
        const idle = run(name, c.idle, 0, 3, 2), load = run(name, rpmAt(c, 0.5), 0.9, 2, 2);
        const idleDb = levels(idle, SR).rmsDb, loadDb = levels(load, SR * 0.5).rmsDb;
        const env = envelope(idle.subarray(SR), SR, 0.1);
        let s = 0, q = 0; for (const v of env) { s += v; q += v * v; } const m = s / env.length, cv = Math.sqrt(Math.max(0, q / env.length - m * m)) / m;
        const ok = loadDb - idleDb >= 8 && cv < 0.5;
        note('engine', `${name}: idle level against 50 % revs under load / variation of the 100 ms level at idle`, `${f1(idleDb)} / ${f1(loadDb)} dBFS (${f1(loadDb - idleDb)} dB), variation ${f2(cv)}`, 'idle 8 dB or more quieter, variation under 0.5', ok, `eng.idle.${name}`, loadDb - idleDb);
    }
    // ---- intake roar: 0.4 - 2 kHz at full throttle against the same revs coasting
    for (const name of ice) {
        const c = ENGINES[name], rpm = rpmAt(c, 0.6);
        const a = spectrum(run(name, rpm, 1, 2.5), SR, 8192, SR * 0.8), b = spectrum(run(name, rpm, 0.05, 2.5), SR, 8192, SR * 0.8);
        const d = 10 * Math.log10(bandPower(a, 400, 2000) / bandPower(b, 400, 2000));
        note('engine', `${name}: 0.4 - 2 kHz at full throttle against coasting at the same revs`, `${f1(d)} dB more`, '4 dB or more', d >= 4, `eng.intake.${name}`, d);
    }
    // ---- the overrun: after a pull, lifting off: tuned engines pop and crackle (sharp cracks above 1.5 kHz
    // that the silencer does not soften). Measured as the treble the pops add: the same engine and
    // seed with its pops switched off is the reference.
    const hpE = (x, fc) => { const a = Math.exp(-2 * Math.PI * fc / SR); let l = 0, l2 = 0, e = 0; for (let i = 0; i < x.length; i++) { l = a * l + (1 - a) * x[i]; const y = x[i] - l; l2 = a * l2 + (1 - a) * y; const z = y - l2; e += z * z; } return e / x.length; };
    const overrun = (c) => { const rpm = rpmAt(c, 0.7), v = new Voice(SR, c, 5), pre = new Float32Array(SR * 3), post = new Float32Array(SR * 2); v.process(pre, 0, pre.length, rpm, 1, 2); v.process(post, 0, post.length, rpm, 0, 2); return hpE(post.subarray(Math.round(SR * 0.1), Math.round(SR * 1.6)), 1500); };
    const popDb = (name) => 10 * Math.log10(overrun(ENGINES[name]) / overrun({ ...ENGINES[name], pops: 0 }));
    const tuned = ['i4sport', 'v8', 'v12', 'bike4', 'boxer6'].filter((n) => ENGINES[n]), plain = ['i4', 'outboard', 'diesel4'];
    const tp = tuned.map((n) => [n, popDb(n)]), pp = plain.map((n) => [n, popDb(n)]);
    note('engine', 'overrun pops: the treble (above 1.5 kHz) the pops add in the second after lifting off, tuned engines', tp.map(([n, p]) => `${n} +${f1(p)}`).join(', '), 'each 1.5 dB or more, the mean 3 dB or more', tp.every(([, p]) => p >= 1.5) && tp.reduce((s, [, p]) => s + p, 0) / tp.length >= 3, 'eng.pops.tuned', tp.reduce((s, [, p]) => s + p, 0) / tp.length);
    note('engine', 'overrun pops, ordinary engines (an ordinary four, a boat, a diesel)', pp.map(([n, p]) => `${n} ${p >= 0 ? '+' : ''}${f1(p)}`).join(', '), 'each under 1 dB', pp.every(([, p]) => p < 1), 'eng.pops.plain', Math.max(...pp.map(([, p]) => p)));
    // ---- the rev limiter: at the red line on full throttle the spark is cut in bursts, 13 times a second
    for (const name of ['i4', 'v8', 'v12']) {
        const c = ENGINES[name];
        const lim = run(name, c.redline * 0.995, 1, 2.5), below = run(name, c.redline * 0.9, 1, 2.5);
        const mod = (b) => { const e = envelope(b.subarray(SR * 0.8), SR, 0.01); let s = 0, q = 0; for (const v of e) { s += v; q += v * v; } const m = s / e.length; return Math.sqrt(Math.max(0, q / e.length - m * m)) / m; };
        const a = mod(lim), z = mod(below);
        // and the modulation sits at about 13 Hz
        const e = envelope(lim.subarray(SR * 0.8), SR, 0.005), mean = e.reduce((p, q) => p + q, 0) / e.length, d = Float64Array.from(e, (v) => v - mean);
        let best = 0, bf = 0;
        for (let f = 5; f <= 30; f += 0.5) { let re = 0, im = 0; for (let i = 0; i < d.length; i++) { re += d[i] * Math.cos(2 * Math.PI * f * i * 0.005); im += d[i] * Math.sin(2 * Math.PI * f * i * 0.005); } const p = re * re + im * im; if (p > best) { best = p; bf = f; } }
        note('engine', `${name}: rev limiter: level modulation at the red line / just below, strongest rate`, `${f2(a)} / ${f2(z)}, ${f1(bf)} Hz`, 'at the line 1.5 times the modulation below, 11 - 15 Hz', a > 1.5 * z && bf >= 11 && bf <= 15, `eng.limiter.${name}`, bf);
    }
    // ---- a diesel clatters: the knock of each firing adds treble (1 - 4 kHz) to the same engine without it
    for (const name of ['diesel4', 'dieselhd'].filter((n) => ENGINES[n])) {
        const c = ENGINES[name], add = [];
        for (const f of [0.1, 0.25]) {
            const rpm = rpmAt(c, f), a = spectrum(run(name, rpm, 0.6, 2.5), SR, 8192, SR * 0.8);
            const v = new Voice(SR, { ...c, knock: 0 }, 3), buf = new Float32Array(SR * 2.5); v.process(buf, 0, buf.length, rpm, 0.6, 2);
            add.push(10 * Math.log10(bandPower(a, 1000, 4000) / bandPower(spectrum(buf, SR, 8192, SR * 0.8), 1000, 4000)));
        }
        note('engine', `${name}: 1 - 4 kHz energy the knock adds at 10 % and 25 % of the rev range`, add.map((d) => `+${f1(d)}`).join(', ') + ' dB', '4 dB or more (the clatter)', add.every((d) => d >= 4), `eng.diesel.${name}`, Math.min(...add));
    }
    // ---- an electric motor: nothing at a stand, a whine that climbs with the speed and swells with the torque
    if (ENGINES.electric) {
        const c = ENGINES.electric, still = run('electric', c.idle, 0, 1.5), moving = run('electric', rpmAt(c, 0.4), 0.8, 1.5);
        const sDb = levels(still, SR * 0.3).rmsDb, mDb = levels(moving, SR * 0.3).rmsDb;
        note('engine', 'electric: level at a stand / driving at 40 % of the range', `${f1(sDb)} / ${f1(mDb)} dBFS`, 'silent at a stand (under -70), 30 dB or more louder driving', sDb < -70 && mDb - sDb >= 30, 'eng.ev.silent', sDb);
        const lo = spectrum(run('electric', rpmAt(c, 0.3), 0.3, 2), SR, 8192, SR * 0.5), hi = spectrum(run('electric', rpmAt(c, 0.3), 1, 2), SR, 8192, SR * 0.5);
        const d = 10 * Math.log10(bandPower(hi, 300, 6000) / bandPower(lo, 300, 6000));
        note('engine', 'electric: 0.3 - 6 kHz at full torque against light torque, same speed', `${f1(d)} dB more`, '4 dB or more', d >= 4, 'eng.ev.torque', d);
        const e4 = spectrum(run('i4', 2500, 0.6, 2), SR, 8192, SR * 0.5), ev = spectrum(run('electric', rpmAt(c, 0.4), 0.6, 2), SR, 8192, SR * 0.5);
        const lowShare = (sp) => bandPower(sp, 20, 300) / bandPower(sp, 20, 8000);
        note('engine', 'electric against petrol four: share of the power below 300 Hz', `${f0(100 * lowShare(ev))} % against ${f0(100 * lowShare(e4))} %`, 'electric far less (a whine, not a throb)', lowShare(ev) < 0.5 * lowShare(e4), 'eng.ev.low', 100 * lowShare(ev));
    }
    // ---- the pitch follows the revs: a jump up, a gear change down: no overshoot, no step, no dip
    for (const name of ['i4', 'v8', 'v12', 'electric'].filter((n) => ENGINES[n])) {
        const c = ENGINES[name], a = rpmAt(c, 0.25), b = rpmAt(c, 0.65);
        const v = new Voice(SR, c, 9), buf = new Float32Array(SR * 3);
        v.process(buf, 0, SR * 1, a, 0.8, 2); v.process(buf, SR, SR * 2, b, 0.8, 2);
        const Fa = firingHz(a, name, c.idle), Fb = firingHz(b, name, c.idle);
        const tr = pitchTrack(buf.subarray(Math.round(0.4 * SR)), SR, Fa * 0.7, Fb * 1.3, 4096, 512);
        let over = 0, dip = 0, reach = -1;
        for (const p of tr) {
            const t = p.t + 0.4 - 1.0;
            if (t > 0.35) over = Math.max(over, p.hz / Fb - 1);
            if (t > 0.1 && p.hz < Fa * 0.95) dip = 1;
            if (reach < 0 && t > 0 && p.hz > 0.97 * Fb) reach = t;
        }
        note('engine', `${name}: revs jump from ${a} to ${b} rpm: overshoot / dip below the start / time to reach the new pitch`, `${f1(over * 100)} % / ${dip ? 'yes' : 'no'} / ${f2(reach)} s`, 'overshoot under 3 %, no dip, within 0.5 s (the 4096-sample window blurs it)', over < 0.03 && !dip && reach >= 0 && reach < 0.5, `eng.jump.${name}`, over * 100);
    }
    for (const name of ['i4', 'v8', 'v12']) {
        const c = ENGINES[name], hiR = rpmAt(c, 0.8), loR = rpmAt(c, 0.5);
        const v = new Voice(SR, c, 9), buf = new Float32Array(SR * 3);
        v.process(buf, 0, SR * 1, hiR, 0.9, 2);
        // a gear change: 0.25 s with the throttle lifted while the revs fall to the next gear's, then on again
        for (let i = 0; i < 25; i++) v.process(buf, SR + i * 441, 441, hiR + (loR - hiR) * (i + 1) / 25, 0.1, 2);
        v.process(buf, SR + 25 * 441, SR * 2 - 25 * 441, loR, 0.9, 2);
        // the pitch against the revs the schedule asks for (searched within 15 % of it, window 4096)
        let worst = 0, n = 0;
        for (let t = 0.5; t < 2.8; t += 0.1) {
            const rpm = t < 1 ? hiR : t < 1.25 ? hiR + (loR - hiR) * (t - 1) / 0.25 : loR, F = firingHz(rpm, name);
            const sp = spectrum(buf, SR, 4096, Math.round((t - 0.05) * SR), Math.round((t + 0.05) * SR));
            if (t > 0.9 && t < 1.45) continue;           // (inside the change itself the window averages a moving pitch)
            const p = peakHz(sp, F * 0.85, F * 1.15);
            worst = Math.max(worst, Math.abs(p.hz / F - 1)); n++;
        }
        note('engine', `${name}: gear change, ${hiR} down to ${loR} rpm: pitch before and after it against the revs asked for (${n} points)`, `worst ${f1(worst * 100)} %`, 'within 3 %', worst < 0.03, `eng.shift.${name}`, worst * 100);
    }
}

// ================================================================ 2. the scenes, in Chromium
const dec = (s) => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const R = {};           // scene -> { m, L, R, sr, info }
const loud = {};        // class -> loudest 300 ms rms, dBFS (for the balance table)
const trueP = {};

function guns() {
    const kinds = ['pistol', 'smg', 'rifle', 'heavy', 'magnum', 'shotgun', 'sniper', 'cannon', 'minigun'];
    const cr = {};
    const rowsG = [];
    for (const k of kinds) {
        const r = R[`gun_${k}`]; if (!r) return;
        const { m, sr } = r, ta = 0.3 + 20 / 343;
        const hi = hp4(m, sr, 2000), lo = lp4(m, sr, 300);
        const crack = peakIn(hi, sr, ta - 0.005, ta + 0.03), boom = peakIn(lo, sr, ta - 0.005, ta + 0.15), all = peakIn(m, sr, ta - 0.005, ta + 0.3);
        const tail = tailLength(m, sr, ta - 0.01, 50);
        cr[k] = { crack, boom, all, ratio: crack - boom, tail };
        rowsG.push(k);
        const super_ = k !== 'shotgun';
        note('guns', `${k}: crack (above 2 kHz) / boom (below 300 Hz) / whole shot peak at 20 m`, `${f1(crack)} / ${f1(boom)} / ${f1(all)} dBFS (crack ${f1(crack - boom)} dB re boom)`, super_ ? 'crack above -34, boom above -26 dBFS' : 'boom above -26 dBFS (a shotgun round is subsonic: a weaker crack)', boom > -26 && (!super_ || crack > -34) && all < -1, `gun.crack.${k}`, crack);
        note('guns', `${k}: time for the shot to fall 50 dB below its peak (20 m, open country)`, `${f2(tail)} s`, k === 'minigun' ? '0.03 s or more, under 3 s (one round of a stream)' : '0.2 s or more, under 3 s', tail >= (k === 'minigun' ? 0.03 : 0.2) && tail < 3, `gun.tail.${k}`, tail);
    }
    // the crack is a rifle's loudest feature and a shotgun's weakest
    if (cr.rifle && cr.shotgun) note('guns', 'crack against boom: rifle / shotgun', `${f1(cr.rifle.ratio)} / ${f1(cr.shotgun.ratio)} dB`, 'the rifle 6 dB or more sharper than the shotgun', cr.rifle.ratio - cr.shotgun.ratio >= 6, 'gun.sharp', cr.rifle.ratio - cr.shotgun.ratio);
    // bigger charges boom lower and longer
    if (cr.pistol && cr.sniper) {
        const cen = (k) => { const r = R[`gun_${k}`], ta = 0.3 + 20 / 343; return centroid(spec(r.m, r.sr, ta, ta + 0.25, 4096), 20, 1500); };
        note('guns', 'low-end centroid (20 Hz - 1.5 kHz, first 250 ms): pistol / rifle / sniper / cannon', `${f0(cen('pistol'))} / ${f0(cen('rifle'))} / ${f0(cen('sniper'))} / ${f0(cen('cannon'))} Hz`, 'falls with the size of the charge', cen('pistol') > cen('rifle') && cen('rifle') > cen('sniper') && cen('sniper') > cen('cannon'), 'gun.centroids', cen('sniper'));
    }
    // every class is different
    const ks = kinds.filter((k) => R[`gun_${k}`]), bands = {};
    for (const k of ks) { const r = R[`gun_${k}`], ta = 0.3 + 20 / 343; bands[k] = thirdOctaves(spec(r.m, r.sr, ta - 0.005, ta + 0.4, 4096)); }
    let minD = 99, pair = '';
    for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) { const d = bandDiff(bands[ks[i]], bands[ks[j]]); if (d < minD) { minD = d; pair = `${ks[i]}/${ks[j]}`; } }
    note('guns', 'weapon classes against each other: smallest mean difference of the third-octave spectra', `${f1(minD)} dB (${pair})`, '1.5 dB or more', minD >= 1.5, 'gun.distinct', minD);
    // the silenced one
    const rs = R.gun_silenced, rp = R.gun_pistol;
    if (rs && rp) {
        const ta = 0.3 + 20 / 343;
        const ps = peakIn(rs.m, rs.sr, ta - 0.01, ta + 0.3), pp = peakIn(rp.m, rp.sr, ta - 0.01, ta + 0.3);
        const cs = peakIn(hp4(rs.m, rs.sr, 2000), rs.sr, ta - 0.005, ta + 0.03), cp = peakIn(hp4(rp.m, rp.sr, 2000), rp.sr, ta - 0.005, ta + 0.03);
        note('guns', 'suppressed pistol against the plain one: peak / crack above 2 kHz', `${f1(ps - pp)} dB / ${f1(cs - cp)} dB`, 'peak 15 dB or more down, crack 12 dB or more down', pp - ps >= 15 && cp - cs >= 12, 'gun.silenced', ps - pp);
    }
}

function places() {
    const get = (p) => R[`gunplace_${p}`];
    if (!get('open') || !get('room')) return;
    const t = {}, e = {};
    for (const p of ['open', 'suburb', 'canyon', 'underpass', 'room']) {
        const r = get(p);
        t[p] = tailLength(r.m, r.sr, 0.5, 45);
        // the echoes: energy between 40 ms and 0.8 s after the shot against the first 40 ms
        const a = Math.pow(10, rmsIn(r.m, r.sr, 0.5, 0.54) / 10), b = Math.pow(10, rmsIn(r.m, r.sr, 0.54, 1.3) / 10);
        e[p] = 10 * Math.log10(b * 0.76 / (a * 0.04) + 1e-12);
    }
    note('places', 'the same shot: time to fall 45 dB: room / open / suburb / canyon / tunnel', ['room', 'open', 'suburb', 'canyon', 'underpass'].map((p) => f2(t[p])).join(' / ') + ' s', 'the room no longer than open country, the canyon and the tunnel longer than open country (the tunnel longest)', t.room <= t.open && t.underpass > t.canyon && t.canyon > t.open, 'place.tail', t.room);
    note('places', 'indoors short and dense: tail in a small room against between buildings / in a tunnel', `${f2(t.room)} s against ${f2(t.canyon)} / ${f2(t.underpass)} s`, 'the room less than half as long as either', t.room < 0.5 * t.canyon && t.room < 0.5 * t.underpass, 'place.room', t.room);
    note('places', 'echo energy (40 ms - 1.3 s against the first 40 ms, per second): open / suburb / canyon / tunnel', ['open', 'suburb', 'canyon', 'underpass'].map((p) => f1(e[p])).join(' / ') + ' dB', 'grows from open to canyon and tunnel', e.canyon > e.open && e.underpass > e.open, 'place.echo', e.canyon);
    // open-country slap-back: a separate, late echo of the shot
    const r = get('open'), env = envelope(r.m.subarray(Math.round(0.5 * r.sr)), r.sr, 0.01);
    let pk = 0; for (const v of env) if (v > pk) pk = v;
    let best = 0, bt = 0;
    for (let i = 20; i < 90; i++) if (env[i] > best) { best = env[i]; bt = i * 0.01; }
    note('places', 'open country: the loudest return between 0.2 and 0.9 s after the shot (the far slap)', `${f2(bt)} s, ${f1(dB(best / pk))} dB re the shot`, 'between 0.2 and 0.9 s, 12 - 45 dB below the shot (it is there, and faint)', bt >= 0.2 && bt <= 0.9 && dB(best / pk) > -45 && dB(best / pk) < -12, 'place.slap', bt);
}

function distance() {
    const D = [20, 120, 480], got = [];
    for (const d of D) { const r = R[`gundist_${d}`]; if (!r) return; got.push(r); }
    const ons = got.map((r, i) => { const o = onsetOf(r.m, r.sr, 0.1); return o - 0.3; });
    const want = D.map((d) => d / 343);
    note('distance', 'the shot is heard late: at 20 / 120 / 480 m, the delay against distance / 343 m/s', ons.map((o, i) => `${f0(o * 1000)} ms (want ${f0(want[i] * 1000)})`).join(', '), 'each within 30 ms', ons.every((o, i) => Math.abs(o - want[i]) < 0.03), 'dist.delay', Math.abs(ons[2] - want[2]) * 1000);
    const hf = got.map((r, i) => { const t0 = 0.3 + want[i]; return peakIn(hp4(r.m, r.sr, 2000), r.sr, t0 - 0.01, t0 + 0.05) - peakIn(r.m, r.sr, t0 - 0.01, t0 + 0.3); });
    note('distance', 'crack (above 2 kHz) against the whole shot, peak: 20 / 120 / 480 m', hf.map(f1).join(' / ') + ' dB', 'the treble falls away with distance', hf[2] < hf[0] - 3, 'dist.hf', hf[2] - hf[0]);
    const lv = got.map((r, i) => peakIn(r.m, r.sr, 0.3 + want[i] - 0.01, 0.3 + want[i] + 0.4));
    note('distance', 'level (peak) at 20 / 120 / 480 m', lv.map(f1).join(' / ') + ' dBFS', '20 to 120 m falls 10 - 24 dB (about 6 dB for every doubling, more for the air)', lv[0] - lv[1] >= 10 && lv[0] - lv[1] <= 24 && lv[1] > lv[2], 'dist.level', lv[0] - lv[1]);
}

function auto() {
    for (const [kind, rpm] of [['rifle', 750], ['smg', 1100], ['minigun', 3000]]) {
        const r = R[`gunauto_${kind}`]; if (!r) return;
        const { m, sr, info } = r, period = 60 / rpm;
        // each shot's crack and blast, in the band above 1.5 kHz (the echoes and the tail are low)
        const env = envelope(hp4(m, sr, 1500), sr, 0.001);
        let mx = 0; for (const v of env) if (v > mx) mx = v;
        const thr = mx * 0.2, minGap = Math.max(4, Math.round(period * 1000 * 0.6));
        let n = 0, last = -99;
        for (let i = 1; i < env.length - 1; i++) if (env[i] > thr && env[i] >= env[i - 1] && env[i] > env[i + 1] && i - last >= minGap) { n++; last = i; }
        note('auto', `${kind} at ${rpm} rounds a minute: shots fired / separate shots counted in the audio`, `${info.fired} / ${n}`, 'at least 85 % counted: a stream of shots, not a buzz', n >= 0.85 * info.fired, `auto.count.${kind}`, n / info.fired);
        const L = levels(m);
        note('auto', `${kind}: voices of the pool busy at most / shots dropped / nodes made per shot / peak (dBFS)`, `${info.maxBusy} / ${info.dropped} / ${f1(info.nodes / info.fired)} / ${f1(L.peakDb)}`, 'at most 3 voices, none dropped, under 14 nodes a shot on average, peak under -1', info.maxBusy <= 3 && info.dropped === 0 && info.nodes / info.fired < 14 && L.peakDb < -1, `auto.nodes.${kind}`, info.nodes / info.fired);
    }
}

function hits() {
    const r = R.hit_mats; if (!r) return;
    const { m, sr } = r, list = [['metal', 0.3], ['glass', 1.0], ['wall', 1.7], ['wood', 2.4], ['dirt', 3.1], ['body', 3.8], ['water', 4.4]];
    const cen = {}, bands = {};
    for (const [k, t] of list) { const t0 = t + 6 / 343 - 0.005; cen[k] = centroid(spec(m, sr, t0, t0 + 0.12, 2048), 100, 12000); bands[k] = thirdOctaves(spec(m, sr, t0, t0 + 0.15, 2048)); }
    note('hits', 'centroid of what a bullet meets (0.1 - 12 kHz): ' + list.map(([k]) => k).join(' / '), list.map(([k]) => f0(cen[k])).join(' / ') + ' Hz', 'metal and glass bright (over 3 kHz), body and dirt dull (under 1.5 kHz)', cen.metal > 3000 && cen.glass > 3000 && cen.body < 1500 && cen.dirt < 1500, 'hit.centroid', cen.body);
    let minD = 99, pair = '';
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const d = bandDiff(bands[list[i][0]], bands[list[j][0]]); if (d < minD) { minD = d; pair = `${list[i][0]}/${list[j][0]}`; } }
    note('hits', 'seven materials against each other: smallest mean difference of the third-octave spectra', `${f1(minD)} dB (${pair})`, '2 dB or more', minD >= 2, 'hit.distinct', minD);
}

function steps() {
    const r = R.steps; if (!r) return;
    const { m, sr } = r, SURF = ['asphalt', 'grass', 'sand', 'wood', 'gravel', 'metal'];
    const bands = {}, cen = {}, walkPk = {}, runPk = {}, runCen = {}, walkCen = {};
    SURF.forEach((s, i) => {
        const t0 = 0.2 + i * 2.4;
        bands[s] = thirdOctaves(spec(m, sr, t0, t0 + 2.0, 2048)); cen[s] = centroid(spec(m, sr, t0, t0 + 2.0, 2048), 80, 12000);
        walkPk[s] = peakIn(m, sr, t0, t0 + 1.4); runPk[s] = peakIn(m, sr, t0 + 1.5, t0 + 2.3);
        walkCen[s] = centroid(spec(m, sr, t0, t0 + 1.3, 2048), 80, 12000); runCen[s] = centroid(spec(m, sr, t0 + 1.55, t0 + 2.3, 2048), 80, 12000);
    });
    let minD = 99, pair = '';
    for (let i = 0; i < SURF.length; i++) for (let j = i + 1; j < SURF.length; j++) { const d = bandDiff(bands[SURF[i]], bands[SURF[j]]); if (d < minD) { minD = d; pair = `${SURF[i]}/${SURF[j]}`; } }
    note('steps', 'footsteps on six surfaces: centroid ' + SURF.join(' / '), SURF.map((s) => f0(cen[s])).join(' / ') + ' Hz', 'reported', true, 'step.centroid', cen.grass);
    note('steps', 'six surfaces against each other: smallest mean difference of the third-octave spectra', `${f1(minD)} dB (${pair})`, '2 dB or more: the spectrum differs by surface', minD >= 2, 'step.distinct', minD);
    const harder = SURF.filter((s) => runPk[s] > walkPk[s] + 1.5).length;
    note('steps', 'a run against a walk, per surface: peak / centroid', SURF.map((s) => `${s} ${f1(runPk[s] - walkPk[s])} dB, ${f2(runCen[s] / walkCen[s])}x`).join('; '), 'a run 1.5 dB or more harder on at least 5 of the 6 surfaces', harder >= 5, 'step.run', harder);
}

function explosions() {
    const n = R.explosion_near, f = R.explosion_far, c = R.explosion_close;
    if (!n || !f || !c) return;
    const sp = spec(n.m, n.sr, 0.3 + 20 / 343, 0.3 + 20 / 343 + 1.5, 8192);
    const sub = bandPower(sp, 20, 80) / bandPower(sp, 20, 20000), mid = bandPower(sp, 80, 300) / bandPower(sp, 20, 20000);
    note('explosion', 'near (20 m): share of the power below 80 Hz / 80 - 300 Hz', `${f0(100 * sub)} % / ${f0(100 * mid)} %`, 'sub-bass 25 % or more (a thump that is felt)', sub >= 0.25, 'exp.sub', 100 * sub);
    const ta = 0.3 + 20 / 343, crack = peakIn(hp4(n.m, n.sr, 2000), n.sr, ta - 0.005, ta + 0.04), sub0 = peakIn(lp4(n.m, n.sr, 80), n.sr, ta, ta + 0.3);
    note('explosion', 'near: crack above 2 kHz / thump below 80 Hz, peaks', `${f1(crack)} / ${f1(sub0)} dBFS`, 'crack above -30, thump above -14', crack > -30 && sub0 > -14, 'exp.crack', crack);
    const L = tailLength(n.m, n.sr, ta, 40);
    note('explosion', 'near: time for the rumble to fall 40 dB', `${f2(L)} s`, '1.5 s or more, under 6 s (it rolls on)', L >= 1.5 && L < 6, 'exp.rumble', L);
    const tarr = onsetOf(f.m, f.sr, 0.1) - 0.3;
    note('explosion', 'far (300 m): the boom arrives after / want distance / 343', `${f0(tarr * 1000)} ms / ${f0(300 / 343 * 1000)} ms`, 'within 40 ms', Math.abs(tarr - 300 / 343) < 0.04, 'exp.delay', tarr * 1000);
    const hs = (r, t0) => { const sp = spec(r.m, r.sr, t0, t0 + 0.5, 4096); return 10 * Math.log10(bandPower(sp, 1000, 8000) / bandPower(sp, 20, 8000)); };
    const cn = hs(n, ta), cf = hs(f, 0.3 + 300 / 343);
    note('explosion', 'power above 1 kHz against the whole, first half second: 20 m / 300 m', `${f1(cn)} / ${f1(cf)} dB`, 'far 4 dB or more duller (the air takes the treble)', cf < cn - 4, 'exp.dull', cf - cn);
    note('explosion', 'debris: energy between 1 and 3 s after the blast against the first 0.3 s', `${f1(rmsIn(n.m, n.sr, ta + 1, ta + 3) - rmsIn(n.m, n.sr, ta, ta + 0.3))} dB`, 'reported (debris and the tail: under 0 dB)', true);
    // 8 m: the ears ring, the engine ducks
    const t1 = 1.0 + 8 / 343;
    const ring = spec(c.m, c.sr, t1 + 1.0, t1 + 3.5, 16384), pk = peakHz(ring, 3800, 4600);
    const medr = median(ring.power.subarray(Math.round(3000 / ring.hz), Math.round(5500 / ring.hz)));
    note('explosion', 'close (8 m, big): a ringing tone 1 - 3.5 s afterwards: pitch / height above the surrounding spectrum', `${f0(pk.hz)} Hz / ${f1(10 * Math.log10(pk.power / medr))} dB`, '3.8 - 4.6 kHz, 15 dB or more', 10 * Math.log10(pk.power / medr) >= 15, 'exp.ring', 10 * Math.log10(pk.power / medr));
    note('explosion', 'close, with a car idling: how far the engine bus ducks (gain)', f2(c.info.minDuck), 'under 0.4 of its level', c.info.minDuck < 0.4, 'exp.duck', c.info.minDuck);
    // before the blast arrives there is nothing
    const early = rmsIn(f.m, f.sr, 0.4, 0.3 + 300 / 343 - 0.05), late = rmsIn(f.m, f.sr, 0.3 + 300 / 343 + 0.05, 0.3 + 300 / 343 + 0.4);
    note('explosion', 'far (300 m): the level before the blast arrives / just after, rms', `${f1(early)} / ${f1(late)} dBFS`, 'at least 25 dB louder after it arrives', late - early >= 25, 'exp.quiet', late - early);
}

function impacts() {
    const r = R.impact_scale; if (!r) return;
    const { m, sr } = r, T = [0.3, 1.2, 2.1, 3.0, 4.0, 5.2];
    const pk = T.map((t) => peakIn(m, sr, t, t + 0.5));
    const share = (t) => { const s = spec(m, sr, t, t + 0.3, 2048); return 10 * Math.log10(bandPower(s, 1000, 12000) / bandPower(s, 60, 12000)); };
    const sh = T.map(share), lc = T.map((t) => centroid(spec(m, sr, t, t + 0.35, 4096), 30, 300));
    note('crashes', 'car crash at 4 / 8 / 14 / 22 m/s: peak, dBFS', pk.slice(0, 4).map(f1).join(' / '), 'rises with speed, 12 dB or more from 4 to 22 m/s', pk[0] < pk[1] && pk[1] < pk[2] && pk[2] < pk[3] && pk[3] - pk[0] >= 12, 'crash.level', pk[3] - pk[0]);
    note('crashes', 'the same: treble share (power above 1 kHz against 60 Hz - 12 kHz)', sh.slice(0, 4).map(f1).join(' / ') + ' dB', 'brighter with speed: the hardest 3 dB or more brighter than the 8 and the 14 m/s ones (glass and crumpling metal; the 4 m/s tap is too near the quiet of the room to measure)', sh[3] > sh[1] + 3 && sh[3] > sh[2] + 3, 'crash.bright', sh[3] - sh[0]);
    note('crashes', 'the thump (centroid 30 - 300 Hz): the hard car crash / the car into a wall; treble share of the splash against the crash', `${f0(lc[3])} / ${f0(lc[4])} Hz; ${f1(sh[5])} against ${f1(sh[3])} dB`, 'a wall thumps lower than a car; the splash is brighter than the crash', lc[4] < lc[3] && sh[5] > sh[3], 'crash.wall', lc[3] - lc[4]);
    const a = thirdOctaves(spec(m, sr, T[3], T[3] + 0.5, 2048)), b = thirdOctaves(spec(m, sr, T[4], T[4] + 0.5, 2048)), w = thirdOctaves(spec(m, sr, T[5], T[5] + 0.5, 2048));
    note('crashes', 'car / wall / water: mean difference of the third-octave spectra (car-wall, car-water)', `${f1(bandDiff(a, b))} / ${f1(bandDiff(a, w))} dB`, 'each 2 dB or more', bandDiff(a, b) >= 2 && bandDiff(a, w) >= 2, 'crash.distinct', bandDiff(a, b));
}

function tyres() {
    const t = R.tyres_surface;
    if (t) {
        const seg = (i) => [0.4 + 1.5 * i, 1.6 + 1.5 * i];
        const cen = [], band = [], lvl = [];
        for (let i = 0; i < 4; i++) { const [a, b] = seg(i); const s = spec(t.m, t.sr, a, b, 2048); cen.push(centroid(s, 60, 12000)); band.push(thirdOctaves(s)); lvl.push(rmsIn(t.m, t.sr, a, b)); }
        let minD = 99, pair = '';
        const nm = ['dry road', 'wet road', 'grass', 'sand'];
        for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { const d = bandDiff(band[i], band[j]); if (d < minD) { minD = d; pair = `${nm[i]}/${nm[j]}`; } }
        note('tyres', 'road noise at 72 km/h: dry / wet / grass / sand: centroid and level', cen.map((c, i) => `${f0(c)} Hz ${f1(lvl[i])} dB`).join(' / '), 'reported', true, 'tyre.centroid', cen[0]);
        note('tyres', 'four surfaces against each other: smallest mean difference of the third-octave spectra', `${f1(minD)} dB (${pair})`, '2 dB or more', minD >= 2, 'tyre.distinct', minD);
        const hiB = (i) => { const [a, b] = seg(i); const s = spec(t.m, t.sr, a, b, 2048); return 10 * Math.log10(bandPower(s, 2500, 9000)); };
        note('tyres', 'wet road: power 2.5 - 9 kHz (the hiss and the spray) against the dry road', `${f1(hiB(1) - hiB(0))} dB`, '3 dB or more', hiB(1) - hiB(0) >= 3, 'tyre.wet', hiB(1) - hiB(0));
    }
    const q = R.squeal_slip;
    if (q) {
        const band = (i) => 10 * Math.log10(bandPower(spec(q.m, q.sr, 0.45 + 1.2 * i, 1.35 + 1.2 * i, 2048), 700, 2600) + 1e-20);
        const b = [0, 1, 2, 3, 4].map(band);
        note('tyres', 'squeal band (0.7 - 2.6 kHz): 30 m/s with no slip / slip 0.35 / slip 0.9 / 8 m/s with slip 0.8 / 40 m/s with none', b.map(f1).join(' / ') + ' dB', 'the slip decides: slip 0.9 and the slow slide 15 dB or more over no slip; fast and gripping 6 dB or less over no slip', b[2] - b[0] >= 15 && b[3] - b[0] >= 12 && b[1] > b[0] && b[4] - b[0] <= 6, 'tyre.squeal', b[3] - b[0]);
    }
}

function wind() {
    const w = R.wind_windows; if (!w) return;
    const band = (a, b) => 10 * Math.log10(bandPower(spec(w.m, w.sr, a, b, 2048), 100, 3000));
    const shut = band(1.0, 2.2), open = band(3.0, 4.4);
    note('wind', 'wind and road at 108 km/h, windows shut / open: power 0.1 - 3 kHz', `${f1(shut)} / ${f1(open)} dB`, 'open 4 dB or more louder', open - shut >= 4, 'wind.open', open - shut);
}

function bumps() {
    const b = R.bumps; if (!b) return;
    const base = rmsIn(lp4(b.m, b.sr, 150), b.sr, 0.3, 0.8), jolt = peakIn(lp4(b.m, b.sr, 150), b.sr, 0.9, 1.3), land = peakIn(lp4(b.m, b.sr, 150), b.sr, 2.45, 2.9);
    note('bumps', 'suspension: low end (below 150 Hz) in the quiet / the jolt / the landing, dBFS', `${f1(base)} / ${f1(jolt)} / ${f1(land)}`, 'a jolt 12 dB over the quiet, a landing 3 dB over the jolt', jolt - base >= 12 && land - jolt >= 3, 'bump.thump', jolt - base);
}

function scrape() {
    const r = R.scrape_speed; if (!r) return;
    const a = spec(r.m, r.sr, 0.7, 1.4, 2048), b = spec(r.m, r.sr, 2.2, 2.9, 2048), q = rmsIn(r.m, r.sr, 3.1, 3.4);
    const ca = centroid(a, 500, 9000), cb = centroid(b, 500, 9000), la = rmsIn(r.m, r.sr, 0.7, 1.4), lb = rmsIn(r.m, r.sr, 2.2, 2.9);
    note('crashes', 'scrape along a wall at 3 m/s / 9 m/s of sliding: centroid (0.5 - 9 kHz) and level', `${f0(ca)} / ${f0(cb)} Hz, ${f1(la)} / ${f1(lb)} dBFS (quiet after: ${f1(q)})`, 'faster is higher (by 15 % or more) and louder, and it stops when the sliding stops (slow 5 dB, fast 10 dB over the quiet after)', cb > 1.15 * ca && lb > la && la - q > 5 && lb - q > 10, 'scrape.speed', cb / ca);
}

function siren() {
    const r = R.siren_pass30; if (!r) return;
    const { m, sr } = r, v = 30, off = 8, x0 = -120;
    const mid = (t0, t1) => {
        const q = pitchTrack(m.subarray(Math.round(t0 * sr), Math.round(t1 * sr)), sr, 500, 2000, 1024, 128).map((x) => x.hz).sort((a, b) => a - b);
        return Math.sqrt(q[Math.round(q.length * 0.1)] * q[Math.round(q.length * 0.9)]);
    };
    const want = (t0, t1) => { let s = 0, n = 0; for (let t = t0; t <= t1; t += 0.01) { const x = x0 + v * t, d = Math.hypot(x, off); s += 343 / (343 + v * x / d); n++; } return s / n; };
    // (windows while it is within 45 m: where it yelps; the pass is at 4 s)
    const a = mid(2.6, 3.5), b = mid(4.5, 5.4), exp = want(2.6, 3.5) / want(4.5, 5.4);
    note('siren', 'Doppler at 30 m/s (108 km/h): the yelp coming / going', `${f0(a)} / ${f0(b)} Hz, ratio ${(a / b).toFixed(3)}`, `${exp.toFixed(3)} within 5 %`, Math.abs(a / b / exp - 1) < 0.05, 'siren.doppler', (a / b / exp - 1) * 100);
    // theory for the extremes of the pass: 343 / (343 - 30) = 1.096 up, 343 / (343 + 30) = 0.92 down
    note('siren', 'the pitch ratio expected at the far ends (approaching to receding at 30 m/s)', `${f2(343 / (343 - 30))} / ${f2(343 / (343 + 30))}`, 'reported');
}

function horns() {
    const want = { car: [420, 516], truck: [338, 418], bike: [520, 655], boat: [300, 372] };
    for (const [k, [a, b]] of Object.entries(want)) {
        const r = R[`horn_${k}`]; if (!r) return;
        const sp = spec(r.m, r.sr, 0.5, 1.2, 8192), p = peakHz(sp, a * 0.94, a * 1.06), q = peakHz(sp, b * 0.94, b * 1.06);
        note('horns', `${k}: the two reeds against ${a} and ${b} Hz`, `${f1(p.hz)} and ${f1(q.hz)} Hz`, 'each within 2.5 %', Math.abs(p.hz / a - 1) < 0.025 && Math.abs(q.hz / b - 1) < 0.025, `horn.${k}`, Math.abs(p.hz / a - 1) * 100);
    }
    const cs = ['car', 'truck', 'bike', 'boat'].map((k) => R[`horn_${k}`] && centroid(spec(R[`horn_${k}`].m, R[`horn_${k}`].sr, 0.5, 1.2, 4096), 100, 6000));
    note('horns', 'centroid: car / truck / bike / boat', cs.map(f0).join(' / ') + ' Hz', 'the boat lowest, the bike highest', cs[3] < cs[1] && cs[1] < cs[0] && cs[0] < cs[2], 'horn.order', cs[3]);
}

function rain() {
    const car = R.rain_car, out = R.rain_foot; if (!car || !out) return;
    const cc = centroid(spec(car.m, car.sr, 1, 3.8, 2048), 100, 12000), co = centroid(spec(out.m, out.sr, 1, 3.8, 2048), 100, 12000);
    note('rain', 'rain heard from inside a shut car against on foot: centroid', `${f0(cc)} / ${f0(co)} Hz`, 'in the car at least 25 % duller (a roof and glass between)', cc < 0.75 * co, 'rain.car', cc / co);
}

function mixes() {
    const w = R.mix_worst;
    if (w) {
        const tp = truePeakDb(w.m);
        const L = levels(w.m);
        note('mix', 'worst case, every class at once (5 s): true peak (4 times oversampled) / sample peak / rms', `${f1(tp)} / ${f1(L.peakDb)} / ${f1(L.rmsDb)} dBFS`, 'true peak under -1 dBFS', tp < -1, 'mix.truepeak', tp);
        const lr = [w.L, w.R].map((c) => truePeakDb(c));
        note('mix', 'worst case, left and right ears: true peak', `${f1(lr[0])} / ${f1(lr[1])} dBFS`, 'both under -1 dBFS', lr[0] < -1 && lr[1] < -1, 'mix.truepeak.lr', Math.max(...lr));
    }
    // every scene rendered: its true peak
    const worst = Object.entries(trueP).sort((a, b) => b[1] - a[1])[0];
    if (worst) note('mix', `every scene rendered (${Object.keys(trueP).length}): the highest true peak`, `${f1(worst[1])} dBFS (${worst[0]})`, 'under -1 dBFS', worst[1] < -1, 'mix.allpeaks', worst[1]);
    // the loudness of the classes, one against the other
    const rows2 = [['explosion, 20 m', loud.explosion], ['rifle shot, 20 m', loud.rifle], ['pistol shot, 20 m', loud.pistol], ['hard crash, 22 m/s', loud.crash], ['V8 at the red line (engine scene)', loud.engine], ['siren, 8 m', loud.siren], ['horn', loud.horn], ['rain', loud.rain], ['the city, downtown', loud.city], ['wind of an aircraft at 360 km/h', loud.wind], ['tyres on the road', loud.tyres], ['footsteps, 3 m', loud.steps]];
    note('mix', 'loudness of the classes: the loudest 46 ms, rms, dB re full scale', rows2.map(([n, v]) => `${n} ${f1(v)}`).join('; '), 'reported');
    if (loud.explosion !== undefined && loud.rifle !== undefined) {
        const top = Math.max(loud.explosion, loud.rifle);
        note('mix', 'order: the louder of explosion and rifle shot against a hard crash / the crash against the engine at the red line', `${f1(top - loud.crash)} / ${f1(loud.crash - loud.engine)} dB`, 'explosion and guns 2 dB or more above a crash; a crash within 3 dB of the engine or more (never much quieter)', top - loud.crash >= 2 && loud.crash - loud.engine >= -3, 'mix.order1', top - loud.crash);
        note('mix', 'order: the rifle shot against the engine, the explosion against the rifle shot', `${f1(loud.rifle - loud.engine)} / ${f1(loud.explosion - loud.rifle)} dB`, 'the rifle 2 dB or more over the engine, the explosion 0 dB or more over the rifle', loud.rifle - loud.engine >= 2 && loud.explosion - loud.rifle >= 0, 'mix.order1b', loud.rifle - loud.engine);
        note('mix', 'order: the engine against the ambience (rain, the city downtown)', `${f1(loud.engine - Math.max(loud.rain, loud.city))} dB`, 'the engine 6 dB or more above both', loud.engine - Math.max(loud.rain, loud.city) >= 6, 'mix.order2', loud.engine - Math.max(loud.rain, loud.city));
        note('mix', 'order: a footstep against the engine and the guns', `${f1(loud.engine - loud.steps)} / ${f1(loud.rifle - loud.steps)} dB`, 'both 10 dB or more', loud.engine - loud.steps >= 10 && loud.rifle - loud.steps >= 10, 'mix.order3', loud.rifle - loud.steps);
    }
}

// ================================================================ main
engines();
log('engines measured');

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const deadline = setTimeout(() => { console.error('[sfx] timed out'); process.exit(3); }, 25 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const files = [];
try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    page.on('console', (msg) => { if (msg.type() === 'error') problems.push(`console error: ${msg.text()}`); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('request', (rq) => { if (!/^(file|data|blob):/i.test(rq.url())) problems.push(`network request: ${rq.url()}`); });
    await page.goto(pathToFileURL(html).href + '#soundtest');
    await page.waitForFunction(() => window.__NH_audio, null, { timeout: 60000 });
    const hasSfx = await page.evaluate(() => !!window.__NH_audio.sfxScenes);
    if (!hasSfx) throw new Error('this build has no sfx scenes');
    let names = await page.evaluate(() => window.__NH_audio.sfxScenes);
    const extra = ['rain', 'engine_v8', 'wind', 'city', 'tyres_road', 'siren'];
    names = names.concat(extra).filter((n) => !only || only.test(n));
    for (const name of names) {
        const t0 = Date.now();
        const r = await page.evaluate((n) => window.__NH_audio.render(n), name);
        const L = dec(r.left), Rr = dec(r.right), m = mono([L, Rr]);
        const key = name === 'rain' ? 'rain_foot' : name;
        R[key] = { m, L, R: Rr, sr: r.sampleRate, info: r.info };
        if (process.env.SFX_WAV) writeWav(path.join(outDir, `sfx_${key}.wav`), [m], r.sampleRate);        // (SFX_WAV=1: keep the rendered files, for listening)
        files.push([`sfx_${key}`, r.title, r.seconds]);
        trueP[key] = truePeakDb(m);
        if (r.engine !== 'worklet') problems.push(`${name}: the engine ran as "${r.engine}", not in the AudioWorklet`);
        log(`${name}: ${r.seconds} s rendered in ${Date.now() - t0} ms`);
    }
    // the loudness of each class, from the scenes
    const g = (k) => R[k] && loudest(R[k].m, R[k].sr);
    loud.explosion = g('explosion_near'); loud.rifle = g('gun_rifle'); loud.pistol = g('gun_pistol'); loud.shotgun = g('gun_shotgun');
    if (R.impact_scale) { const r = R.impact_scale; loud.crash = loudest(r.m.subarray(Math.round(3.0 * r.sr), Math.round(3.8 * r.sr)), r.sr); }
    if (R.engine_v8) { const r = R.engine_v8; loud.engine = loudest(r.m.subarray(Math.round(3.5 * r.sr), Math.round(4.6 * r.sr)), r.sr); }
    if (R.siren) loud.siren = loudest(R.siren.m.subarray(Math.round(5.6 * R.siren.sr), Math.round(6.9 * R.siren.sr)), R.siren.sr);
    if (R.horn_car) loud.horn = loudest(R.horn_car.m.subarray(Math.round(0.5 * R.horn_car.sr), Math.round(1.2 * R.horn_car.sr)), R.horn_car.sr);
    if (R.city) loud.city = loudest(R.city.m.subarray(Math.round(1 * R.city.sr)), R.city.sr);
    if (R.rain_foot) loud.rain = loudest(R.rain_foot.m.subarray(Math.round(1 * R.rain_foot.sr), Math.round(3.9 * R.rain_foot.sr)), R.rain_foot.sr);
    if (R.wind) loud.wind = loudest(R.wind.m.subarray(Math.round(3.1 * R.wind.sr), Math.round(3.9 * R.wind.sr)), R.wind.sr);
    if (R.tyres_road) loud.tyres = loudest(R.tyres_road.m.subarray(Math.round(3.1 * R.tyres_road.sr), Math.round(3.9 * R.tyres_road.sr)), R.tyres_road.sr);
    if (R.steps) loud.steps = loudest(R.steps.m.subarray(0, Math.round(2.2 * R.steps.sr)), R.steps.sr);
    guns(); places(); distance(); auto(); hits(); steps(); explosions(); impacts(); tyres(); wind(); bumps(); scrape(); siren(); horns(); rain(); mixes();
} catch (e) {
    problems.push(`test step failed: ${e.stack || e.message}`);
} finally {
    await browser.close();
    clearTimeout(deadline);
}

// ---------------------------------------------------------------- the report
let md = '| Section | Measurement | Result | Expected |\n| --- | --- | --- | --- |\n';
for (const r of rows) md += `| ${r.sec} | ${r.what} | ${r.shown}${r.ok ? '' : ' **FAILED**'} | ${r.expected} |\n`;
fs.writeFileSync(path.join(outDir, 'sfx_accuracy.md'), `# Sound-effect accuracy measurements\n\nWritten by \`node web/test/sfx_accuracy.mjs\`. ${rows.length} measurements. Nobody has listened to these sounds: the numbers say that they behave as the physics says, not that they are pleasant.\n\n${md}`);
fs.writeFileSync(path.join(outDir, 'sfx_accuracy.json'), JSON.stringify({ rows, num, loud, trueP }, null, 1));
log(`${rows.length} measurements (${rows.filter((r) => !r.ok).length} outside their range) in ${path.relative(process.cwd(), outDir)}/sfx_accuracy.md`);
if (REPORT_ONLY) { console.log('[sfx] report only: not failing'); process.exit(0); }
if (problems.length) {
    console.error('[sfx] FAILED');
    for (const p of problems) console.error('  - ' + p);
    process.exit(1);
}
log('passed');
