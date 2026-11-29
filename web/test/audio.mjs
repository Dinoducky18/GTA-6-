// Sound test without ears. There is no audio device on the build machine, so the sounds
// are rendered to files and measured.
//
//   node web/test/audio.mjs            (after node web/build.mjs; Chromium, no WebGL needed)
//
// 1. In node: the engine voice (web/src/audio/dsp.js) for every engine type: is the
//    firing frequency where the cylinders and the revs put it, does it move with the
//    revs, are the levels sane.
// 2. In Chromium: web/dist/SBS-SandboxSimulator.html#soundtest renders each scene of the sound test
//    with the game's own audio graph into an OfflineAudioContext (engine in its
//    AudioWorklet, reverb, limiter and all). Each is saved as web/test/audio/<scene>.wav
//    and measured: no clipping, no DC offset, no clicks, a sensible level, and a spectrum
//    that matches what the sound is meant to be.
// The numbers go to web/test/audio/report.md and report.json. The test fails if a
// measurement is outside its range, on any console error and on any network request.
// It cannot say whether the result is pleasant: nobody has listened to these files.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { engineDSP, ENGINES, firingHz } from '../src/audio/dsp.js';
import { roomOf } from '../src/audio/spaces.js';
import { dB, writeWav, mono, levels, spectrum, bandPower, centroid, peakHz, bandSpread, pitchTrack, envelope, tempo } from './lib/audiotools.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
// (the sound is the same in both builds: the lite one will do when the full one is not built)
const full = path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator.html');
const html = fs.existsSync(full) ? full : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
const outDir = path.join(here, 'audio');
fs.mkdirSync(outDir, { recursive: true });
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs first`); process.exit(2); }

const problems = [];
const rows = [];              // [scene, what, value, expected]
const log = (...a) => console.log('[audio]', ...a);
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : String(x));
const f0 = (x) => (Number.isFinite(x) ? x.toFixed(0) : String(x));
// record a measurement; ok false makes the test fail
function note(scene, what, value, expected, ok = true) {
    rows.push([scene, what, value, expected, ok]);
    if (!ok) problems.push(`${scene}: ${what} = ${value} (expected ${expected})`);
}
const within = (x, lo, hi) => x >= lo && x <= hi;
const median = (arr) => { const a = Array.from(arr).sort((x, y) => x - y); return a[a.length >> 1]; };
const rmsDb = (x, sr, t0, t1) => levels(x, Math.round(t0 * sr), Math.min(x.length, Math.round(t1 * sr))).rmsDb;
const spec = (x, sr, t0, t1, size = 8192) => spectrum(x, sr, size, Math.round(t0 * sr), Math.min(x.length, Math.round(t1 * sr)));
// how far a peak near f stands above the typical level around it, in dB
function prominence(sp, f, tol = 0.06) {
    const p = peakHz(sp, f * (1 - tol), f * (1 + tol));
    const k0 = Math.max(1, Math.round(f * 0.55 / sp.hz)), k1 = Math.min(sp.power.length - 1, Math.round(f * 1.45 / sp.hz));
    const med = median(sp.power.subarray(k0, k1 + 1));
    return { hz: p.hz, db: 10 * Math.log10(p.power / (med || 1e-30)) };
}
// third-octave band levels in dB, 50 Hz to 8 kHz
function thirdOctaves(sp) {
    const out = [];
    for (let f = 50; f < 8000; f *= 1.26) out.push(10 * Math.log10(bandPower(sp, f, f * 1.26) + 1e-20));
    return out;
}
// power on the multiples of the cycle frequency that are not multiples of the firing frequency
function halfOrderShare(sp, F, cyl) {
    let half = 0;
    const w = sp.hz * 1.5;
    for (let j = 1; j * F / cyl < 4.2 * F; j++) if (j % cyl) half += bandPower(sp, j * F / cyl - w, j * F / cyl + w);
    return half / (bandPower(sp, 20, 4.2 * F) || 1e-30);
}

// ============================================================ 1. the engine voice, in node
const SR = 44100;
function engineInNode() {
    const Voice = engineDSP();
    for (const name of Object.keys(ENGINES)) {
        const c = ENGINES[name], cyl = c.cyl;
        if (c.rotor) continue;        // (round 11: a helicopter has no firing frequency; web/test/sound_r11.mjs measures it)
        const rpmA = Math.round(c.redline * 0.35), rpmB = rpmA * 2;
        const got = [];
        for (const rpm of [rpmA, rpmB]) {
            const v = new Voice(SR, c, 3), buf = new Float32Array(SR * 2);
            v.process(buf, 0, buf.length, rpm, 0.7, 2);
            const L = levels(buf, SR * 0.4), sp = spectrum(buf, SR, 16384, SR * 0.4);
            const F = firingHz(rpm, name), p = prominence(sp, F, 0.04);
            got.push({ rpm, F, hz: p.hz, db: p.db, L, half: halfOrderShare(sp, F, cyl), cen: centroid(sp) });
        }
        const [a, b] = got;
        const okF = Math.abs(a.hz / a.F - 1) < 0.015 && Math.abs(b.hz / b.F - 1) < 0.015;
        note(`dsp ${name}`, `firing peak at ${a.rpm} / ${b.rpm} rpm`, `${f1(a.hz)} / ${f1(b.hz)} Hz, ${f0(a.db)} / ${f0(b.db)} dB above its surroundings`, `${f1(a.F)} / ${f1(b.F)} Hz (rpm / 120 x ${cyl}), 10 dB or more`, okF && a.db >= 10 && b.db >= 10);
        note(`dsp ${name}`, 'level at 70 % load (rms / peak)', `${f1(b.L.rmsDb)} / ${f1(b.L.peakDb)} dBFS`, 'peak below -3 dBFS, no DC', b.L.peakDb < -3 && Math.abs(b.L.dc) < 1e-3 && Math.abs(a.L.dc) < 1e-3);
    }
    // the same seed gives the same samples: a test can be repeated
    const one = () => { const v = new Voice(SR, ENGINES.v8, 5), b = new Float32Array(4096); v.process(b, 0, b.length, 3000, 0.5, 2); return b; };
    const x = one(), y = one();
    let same = true;
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) same = false;
    note('dsp', 'same seed, same samples', same ? 'yes' : 'no', 'yes', same);
    // the starter: ignition 1 from standstill cranks before it fires
    const v = new Voice(SR, ENGINES.i4, 2), buf = new Float32Array(SR * 2);
    v.process(buf, 0, buf.length, 800, 0, 1);
    const crank = spectrum(buf, SR, 4096, 0.08 * SR, 0.5 * SR), run = spectrum(buf, SR, 4096, 1.4 * SR, 1.9 * SR);
    const whine = bandPower(crank, 900, 1800) / (bandPower(run, 900, 1800) || 1e-30);
    note('dsp i4', 'starter whine (900-1800 Hz) while cranking against idling', `${f1(10 * Math.log10(whine))} dB`, '10 dB or more', 10 * Math.log10(whine) >= 10);
}

// ============================================================ 2. the scenes, in Chromium
const dec = (s) => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

function common(name, m, sr, r) {
    const L = levels(m);
    let over = 0;
    for (let i = 0; i < m.length; i++) if (Math.abs(m[i]) > 0.7) over++;
    const steady = /^(steady_|tyres_road|wind|rain|city|jet|siren)/.test(name);
    const ok = L.peakDb < -0.5 && Math.abs(L.dc) < 2e-3 && L.jump < 0.4 && (!steady || L.jumpRatio < 16) && L.rmsDb > -50 && L.rmsDb < -12;
    note(name, 'peak / rms / DC / largest step', `${f1(L.peakDb)} dBFS / ${f1(L.rmsDb)} dBFS / ${L.dc.toExponential(1)} / ${L.jump.toFixed(3)} (${f0(L.jumpRatio)} x the typical step)`,
        `peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4${steady ? ' and < 16 x typical' : ''}`, ok);
    if (over) note(name, 'samples in the soft clip (above 0.7)', `${over} of ${m.length}`, 'under 0.5 %', over / m.length < 0.005);
    return L;
}

const CYL = { steady_i4: ['i4', 4], steady_v8: ['v8', 8], steady_v12: ['v12', 12], steady_diesel: ['diesel4', 4] };
const bands = {}, radioData = {};
const checks = {
    steady(name, m, sr, r) {
        const [eng, cyl] = CYL[name], rpm = r.rpm;
        const A = spec(m, sr, 0.55, 1.5, 16384), B = spec(m, sr, 2.15, 3.15, 16384);
        const FA = rpm / 120 * cyl, FB = 2 * FA;
        const a = prominence(A, FA, 0.04), b = prominence(B, FB, 0.04);
        note(name, `firing frequency at ${rpm} / ${rpm * 2} rpm`, `${f1(a.hz)} / ${f1(b.hz)} Hz (${f0(a.db)} / ${f0(b.db)} dB above the surroundings)`, `${f1(FA)} / ${f1(FB)} Hz within 1.5 %, 10 dB or more`,
            Math.abs(a.hz / FA - 1) < 0.015 && Math.abs(b.hz / FB - 1) < 0.015 && a.db >= 10 && b.db >= 10);
        let found = 0;
        const list = [];
        for (let k = 2; k <= 5; k++) { const p = prominence(A, k * FA, 0.03); if (p.db >= 8 && Math.abs(p.hz / (k * FA) - 1) < 0.015) found++; list.push(f0(p.hz)); }
        note(name, 'harmonics 2 to 5 of the firing frequency', `${found} of 4 found (${list.join(', ')} Hz)`, '3 or more', found >= 3);
        note(name, 'moves with the revs (ratio of the two peaks)', (b.hz / a.hz).toFixed(3), '2.00 within 1.5 %', Math.abs(b.hz / a.hz - 2) < 0.03);
        note(name, 'half orders / centroid / level', `${f0(100 * halfOrderShare(A, FA, cyl))} % / ${f0(centroid(A))} Hz / ${f1(rmsDb(m, sr, 0.55, 1.5))} dBFS`, 'reported');
        bands[eng] = thirdOctaves(A);
    },
    engine(name, m, sr) {
        const idle = rmsDb(m, sr, 1.7, 2.15), full = rmsDb(m, sr, 4.0, 4.55), off = rmsDb(m, sr, 5.1, 5.9), start = rmsDb(m, sr, 0.15, 0.6);
        note(name, 'starter / idle / full throttle near the red line / off the throttle', `${f1(start)} / ${f1(idle)} / ${f1(full)} / ${f1(off)} dBFS`, 'full throttle 8 dB or more above idle, lift-off 5 dB or more below full', full - idle >= 8 && full - off >= 5 && start > -60);
        const c0 = centroid(spec(m, sr, 1.7, 2.15)), c1 = centroid(spec(m, sr, 4.0, 4.55));
        note(name, 'brightness (centroid) idle / full throttle', `${f0(c0)} / ${f0(c1)} Hz`, 'brighter under load', c1 > c0 * 1.3);
    },
    tyres_road(name, m, sr) {
        const slow = rmsDb(m, sr, 0.5, 1.1), fast = rmsDb(m, sr, 3.1, 3.9);
        note(name, 'level at about 30 km/h / 150 km/h', `${f1(slow)} / ${f1(fast)} dBFS`, 'rises 12 dB or more', fast - slow >= 12);
        const sp = spec(m, sr, 3.0, 3.9, 2048);
        let mx = 0;
        const k0 = Math.round(200 / sp.hz), k1 = Math.round(5000 / sp.hz);
        for (let k = k0; k <= k1; k++) mx = Math.max(mx, sp.power[k]);
        const tone = 10 * Math.log10(mx / median(sp.power.subarray(k0, k1)));
        note(name, 'broadband: spread of third-octave bands 150 Hz - 6 kHz / strongest bin above the median', `${f1(bandSpread(sp, 150, 6000))} dB / ${f1(tone)} dB`, 'spread < 30 dB, no bin 18 dB above the median (no tone)', bandSpread(sp, 150, 6000) < 30 && tone < 18);
        this.roadCV = cv(envelope(m.subarray(Math.round(3.0 * sr), Math.round(3.9 * sr)), sr, 0.005));
    },
    tyres_squeal(name, m, sr) {
        const sp = spec(m, sr, 1.2, 2.8, 4096), p = peakHz(sp, 600, 2200);
        const share = bandPower(sp, p.hz * 0.9, p.hz * 1.1) / bandPower(sp, 200, 8000);
        note(name, 'a narrow band: peak / share of the power within 10 % of it', `${f0(p.hz)} Hz / ${f0(share * 100)} %`, 'peak 700-2000 Hz, share 35 % or more', within(p.hz, 700, 2000) && share >= 0.35);
        const tr = pitchTrack(m.subarray(Math.round(1.2 * sr), Math.round(2.8 * sr)), sr, 600, 2200, 2048, 512).map((q) => q.hz);
        const mean = tr.reduce((a, b) => a + b, 0) / tr.length, sd = Math.sqrt(tr.reduce((a, b) => a + (b - mean) * (b - mean), 0) / tr.length);
        note(name, 'the pitch wavers (standard deviation of the tracked peak)', `${f0(sd)} Hz round ${f0(mean)} Hz`, '8 to 250 Hz', within(sd, 8, 250));
        // in the squeal's own band (the tyres still roll before and after)
        const bandDb = (t0, t1) => 10 * Math.log10(bandPower(spec(m, sr, t0, t1, 2048), 900, 1800) + 1e-20);
        const before = bandDb(0.2, 0.7), during = bandDb(1.2, 2.8), after = bandDb(3.5, 3.95);
        note(name, 'onset and offset: 900-1800 Hz before / during / after the slide', `${f1(before)} / ${f1(during)} / ${f1(after)} dB`, 'during 15 dB or more above before and after', during - before >= 15 && during - after >= 15);
        note(name, 'level rolling / sliding', `${f1(rmsDb(m, sr, 0.2, 0.7))} / ${f1(rmsDb(m, sr, 1.2, 2.8))} dBFS`, 'the slide 5 dB or more louder', rmsDb(m, sr, 1.2, 2.8) - rmsDb(m, sr, 0.2, 0.7) >= 5);
    },
    tyres_gravel(name, m, sr) {
        const g = cv(envelope(m.subarray(Math.round(0.6 * sr), Math.round(1.7 * sr)), sr, 0.005));
        note(name, 'grainy: variation of the level in 5 ms steps, gravel / smooth road', `${g.toFixed(2)} / ${(checks.roadCV || 0).toFixed(2)}`, 'gravel 1.5 times the road or more', g >= 1.5 * (checks.roadCV || 0.1));
        note(name, 'level rolling / sliding', `${f1(rmsDb(m, sr, 0.6, 1.7))} / ${f1(rmsDb(m, sr, 2.0, 2.5))} dBFS`, 'louder in the slide', rmsDb(m, sr, 2.0, 2.5) > rmsDb(m, sr, 0.6, 1.7));
    },
    wind(name, m, sr) {
        const a = rmsDb(m, sr, 0.5, 1.1), b = rmsDb(m, sr, 3.1, 3.9);
        const ca = centroid(spec(m, sr, 0.5, 1.3, 2048)), cb = centroid(spec(m, sr, 3.0, 3.9, 2048));
        note(name, 'level and centroid at about 60 km/h / 320 km/h', `${f1(a)} / ${f1(b)} dBFS, ${f0(ca)} / ${f0(cb)} Hz`, 'rises 12 dB or more and gets brighter', b - a >= 12 && cb > ca);
    },
    rain(name, m, sr) {
        const sp = spec(m, sr, 1, 3.9, 2048);
        note(name, 'broadband: spread of third-octave bands 400 Hz - 9 kHz', `${f1(bandSpread(sp, 400, 9000))} dB`, '< 25 dB', bandSpread(sp, 400, 9000) < 25);
        // single drops stand out of the hiss: count 2 ms frames far above the typical level
        const env = envelope(highpass(m, sr, 2500).subarray(sr, Math.round(3.9 * sr)), sr, 0.002), med = median(env);
        let ticks = 0;
        for (let i = 1; i < env.length - 1; i++) if (env[i] > 2.2 * med && env[i] >= env[i - 1] && env[i] > env[i + 1]) ticks++;
        note(name, 'single drops: 2 ms frames standing 2.2 times above the hiss', `${f1(ticks / 2.9)} a second`, '3 a second or more', ticks / 2.9 >= 3);
    },
    thunder(name, m, sr) {
        const env = envelope(m, sr, 0.01);
        let floor = 0;
        for (let i = 2; i < 18; i++) floor = Math.max(floor, env[i]);
        let at = -1;
        for (let i = 20; i < env.length; i++) if (env[i] > Math.max(8 * floor, 0.003)) { at = i * 0.01; break; }
        const want = 0.2 + 300 / 343;
        note(name, 'the first strike (300 m) is heard after', `${at.toFixed(2)} s`, `${want.toFixed(2)} s within 0.1 s (0.2 s + 300 m at 343 m/s)`, Math.abs(at - want) < 0.1);
        const crack = centroid(spec(m, sr, at, at + 0.12, 2048)), tail = centroid(spec(m, sr, at + 2.2, at + 3.2, 4096));
        note(name, 'centroid of the crack / of the rumble two seconds later', `${f0(crack)} / ${f0(tail)} Hz`, 'crack above 400 Hz, rumble below 250 Hz', crack > 400 && tail < 250);
        const w2 = 0.7 + 1400 / 343;
        note(name, 'the second strike (1.4 km): level just before / after it arrives', `${f1(rmsDb(m, sr, w2 - 0.5, w2 - 0.05))} / ${f1(rmsDb(m, sr, w2 + 0.05, w2 + 0.8))} dBFS at ${w2.toFixed(2)} s`, 'rises', rmsDb(m, sr, w2 + 0.05, w2 + 0.8) > rmsDb(m, sr, w2 - 0.5, w2 - 0.05) + 2);
        note(name, 'length of the first roll (time above a tenth of its peak)', `${f1(env.filter((e, i) => i * 0.01 > at && i * 0.01 < w2 && e > 0.1 * Math.max(...env.slice(Math.round(at * 100), Math.round(w2 * 100)))).length * 0.01)} s`, '1 s or more', true);
    },
    city(name, m, sr) {
        const e = envelope(m.subarray(Math.round(0.5 * sr)), sr, 0.5);
        note(name, 'never a constant hum: variation of the level in half-second steps', cv(e).toFixed(2), '0.08 or more', cv(e) >= 0.08);
        const sp = spec(m, sr, 0.5, 7.9, 4096);
        note(name, 'share of the power below 300 Hz / 300 Hz - 2 kHz / above', `${f0(100 * bandPower(sp, 20, 300) / bandPower(sp, 20, 20000))} / ${f0(100 * bandPower(sp, 300, 2000) / bandPower(sp, 20, 20000))} / ${f0(100 * bandPower(sp, 2000, 20000) / bandPower(sp, 20, 20000))} %`, 'reported');
    },
    impacts(name, m, sr) {
        const pk = (t0, t1) => levels(m, Math.round(t0 * sr), Math.round(t1 * sr)).peakDb;
        const p = [pk(0.2, 0.6), pk(1.2, 1.6), pk(2.3, 2.9)];
        note(name, 'peak of the tap / the knock / the heavy crash', `${f1(p[0])} / ${f1(p[1])} / ${f1(p[2])} dBFS`, 'each louder than the last', p[0] < p[1] && p[1] < p[2]);
        const hf = (t0, t1) => 10 * Math.log10(bandPower(spec(m, sr, t0, t1, 2048), 3000, 12000) + 1e-20);
        note(name, 'glass: power above 3 kHz in the heavy crash against the knock', `${f1(hf(2.3, 2.9) - hf(1.2, 1.8))} dB more`, '6 dB or more', hf(2.3, 2.9) - hf(1.2, 1.8) >= 6);
        const low = 10 * Math.log10(bandPower(spec(m, sr, 2.3, 2.7, 4096), 30, 120) / bandPower(spec(m, sr, 2.3, 2.7, 4096), 30, 12000));
        note(name, 'the thump: share of the heavy crash below 120 Hz', `${f1(low)} dB of the total`, '-12 dB or more', low >= -12);
        note(name, 'it dies away: level 0.8 s after the knock', `${f1(rmsDb(m, sr, 2.0, 2.25))} dBFS`, 'below -45 dBFS', rmsDb(m, sr, 2.0, 2.25) < -45);
    },
    horn(name, m, sr) {
        const sp = spec(m, sr, 0.6, 1.35, 8192);
        const a = prominence(sp, 420, 0.03), b = prominence(sp, 516, 0.03);
        note(name, 'two reeds', `${f1(a.hz)} and ${f1(b.hz)} Hz (${f0(a.db)} and ${f0(b.db)} dB above the surroundings)`, '420 and 516 Hz within 2 %, 10 dB or more', Math.abs(a.hz / 420 - 1) < 0.02 && Math.abs(b.hz / 516 - 1) < 0.02 && a.db >= 10 && b.db >= 10);
        const up = bandPower(sp, 1500, 4000) / bandPower(sp, 300, 1500);
        note(name, 'bite: power 1.5 - 4 kHz against 300 Hz - 1.5 kHz', `${f1(10 * Math.log10(up))} dB`, '-12 dB or more', 10 * Math.log10(up) >= -12);
        const env = envelope(m, sr, 0.002), top = median(env.subarray(Math.round(0.7 / 0.002), Math.round(1.3 / 0.002)));
        let t10 = 0, t90 = 0;
        for (let i = Math.round(0.405 / 0.002); i < env.length; i++) { if (!t10 && env[i] > 0.1 * top) t10 = i; if (env[i] > 0.9 * top) { t90 = i; break; } }
        note(name, 'attack (10 % to 90 % of the level)', `${f0((t90 - t10) * 2)} ms`, '4 to 90 ms', within((t90 - t10) * 2, 4, 90));
    },
    siren(name, m, sr) {
        const tr = pitchTrack(m.subarray(Math.round(0.4 * sr), Math.round(4.9 * sr)), sr, 450, 1900, 2048, 256).map((q) => q.hz).sort((a, b) => a - b);
        const lo = tr[Math.round(tr.length * 0.02)], hi = tr[Math.round(tr.length * 0.98)];
        note(name, 'the wail sweeps between', `${f0(lo)} and ${f0(hi)} Hz`, '650 and 1540 Hz within 6 %', Math.abs(lo / 650 - 1) < 0.06 && Math.abs(hi / 1540 - 1) < 0.06);
        const rate = (t0, t1) => {
            const q = pitchTrack(m.subarray(Math.round(t0 * sr), Math.round(t1 * sr)), sr, 450, 1900, 1024, 128).map((x) => x.hz);
            // crossings of 1 kHz, with a little hysteresis (the head-related filter of the panner
            // puts notches in the spectrum that make the tracked peak flicker near the line)
            let n = 0, hi = q[0] > 1000;
            for (let i = 1; i < q.length; i++) { if (hi && q[i] < 950) { hi = false; n++; } else if (!hi && q[i] > 1050) { hi = true; n++; } }
            return n / 2 / (t1 - t0 - 1024 / sr);
        };
        note(name, 'sweeps a second: wail / yelp', `${rate(0.4, 4.9).toFixed(2)} / ${rate(5.6, 6.95).toFixed(2)}`, '0.24 and 3.3 within 25 %', Math.abs(rate(0.4, 4.9) / 0.24 - 1) < 0.25 && Math.abs(rate(5.6, 6.95) / 3.3 - 1) < 0.25);
        note(name, 'level at 80 m / 30 m', `${f1(rmsDb(m, sr, 1, 4.8))} / ${f1(rmsDb(m, sr, 5.6, 6.9))} dBFS`, 'louder when near', rmsDb(m, sr, 5.6, 6.9) > rmsDb(m, sr, 1, 4.8) + 3);
    },
    passby(name, m, sr, r, L, R) {
        // a head-related panner: the difference between the ears grows with frequency
        const bal = (t0, t1) => ild(L, R, sr, t0, t1);
        const ea = bal(0.8, 2.0), eb = bal(4.0, 5.2);
        note(name, 'left minus right, all / above 1.5 kHz: approaching; leaving', `${f1(ea.all)} / ${f1(ea.high)} dB; ${f1(eb.all)} / ${f1(eb.high)} dB`, "left by 3 / 9 dB or more, then right by as much", ea.all >= 3 && ea.high >= 9 && eb.all <= -3 && eb.high <= -9);
        const env = envelope(m, sr, 0.25);
        let best = 0;
        for (let i = 0; i < env.length; i++) if (env[i] > env[best]) best = i;
        note(name, 'loudest at', `${((best + 0.5) * 0.25).toFixed(2)} s (${f1(dB(env[best]))} dBFS)`, 'about 2.97 s, when the car is level with the listener', Math.abs((best + 0.5) * 0.25 - 2.97) < 0.6);
        // Doppler: the same low harmonic before and after
        const a = spec(m, sr, 1.0, 2.2, 16384), b = spec(m, sr, 3.9, 5.1, 16384);
        const pa = peakHz(a, 70, 400), pb = peakHz(b, pa.hz * 0.8, pa.hz * 0.98);
        note(name, 'Doppler: a harmonic approaching / leaving', `${f1(pa.hz)} / ${f1(pb.hz)} Hz, ratio ${(pa.hz / pb.hz).toFixed(3)}`, 'ratio 1.06 to 1.14 (63 km/h past a listener: 1.10)', within(pa.hz / pb.hz, 1.06, 1.14));
    },
    cabin(name, m, sr) {
        const env = envelope(highpass(m, sr, 900), sr, 0.004);
        const on = [];
        const thr = 6 * median(env.subarray(Math.round(1.0 / 0.004), Math.round(2.6 / 0.004)));
        for (let i = Math.round(1.0 / 0.004); i < Math.round(2.6 / 0.004); i++) if (env[i] > thr && env[i] > env[i - 1] && (!on.length || i - on[on.length - 1] > 30)) on.push(i);
        const gaps = on.slice(1).map((x, i) => (x - on[i]) * 0.004);
        note(name, 'indicator: ticks and the time between them', `${on.length} ticks, ${gaps.map((g) => g.toFixed(2)).join(' ')} s`, '0.31 s apart (the lamp blinks 1.6 times a second), 4 or more', on.length >= 4 && gaps.every((g) => Math.abs(g - 0.3125) < 0.05));
        note(name, 'menu and race sounds: peak', `${f1(levels(m, Math.round(3.4 * sr)).peakDb)} dBFS`, '-30 to -3 dBFS', within(levels(m, Math.round(3.4 * sr)).peakDb, -30, -3));
    },
    jet(name, m, sr) {
        const a = rmsDb(m, sr, 0.1, 0.5), b = rmsDb(m, sr, 3.2, 3.9);
        note(name, 'level at idle / full power with afterburner', `${f1(a)} / ${f1(b)} dBFS`, 'rises 6 dB or more', b - a >= 6);
        note(name, 'broadband: spread of third-octave bands 100 Hz - 6 kHz', `${f1(bandSpread(spec(m, sr, 3.0, 3.9, 2048), 100, 6000))} dB`, '< 35 dB', bandSpread(spec(m, sr, 3.0, 3.9, 2048), 100, 6000) < 35);
    },
    radio(name, m, sr) {
        const bpm = { radio_neon: 124, radio_lounge: 88, radio_rust: 126 }[name];
        const env = envelope(m, sr, 0.005);
        // onsets: how much the level rises from one frame to the next
        const flux = new Float64Array(env.length);
        for (let i = 1; i < env.length; i++) flux[i] = Math.max(0, env[i] - env[i - 1]);
        const t = tempo(flux, 200, bpm * 0.7, bpm * 1.4);
        note(name, 'tempo found in the onsets', `${f1(t)} beats a minute`, `${bpm} within 3 %`, Math.abs(t / bpm - 1) < 0.03);
        const sp = spec(m, sr, 0.5, 5.9, 8192);
        note(name, 'centroid / bass below 150 Hz / treble above 4 kHz / level', `${f0(centroid(sp))} Hz / ${f0(100 * bandPower(sp, 20, 150) / bandPower(sp, 20, 20000))} % / ${f1(100 * bandPower(sp, 4000, 20000) / bandPower(sp, 20, 20000))} % / ${f1(levels(m).rmsDb)} dBFS`, 'bass and treble both present', bandPower(sp, 20, 150) / bandPower(sp, 20, 20000) > 0.05 && bandPower(sp, 4000, 20000) / bandPower(sp, 20, 20000) > 0.0005);
        radioData[name] = { t, cen: centroid(sp), bands: thirdOctaves(sp), rms: levels(m).rmsDb };
    },
    // ---- places
    siren_pass(name, m, sr, r, L, R) {
        // the yelp (within 45 m) while it comes (x -40 .. -10 m) and goes (10 .. 40 m), 8 m in front, at 25 m/s
        const mid = (t0, t1) => {
            const q = pitchTrack(m.subarray(Math.round(t0 * sr), Math.round(t1 * sr)), sr, 500, 2000, 1024, 128).map((x) => x.hz).sort((a, b) => a - b);
            return Math.sqrt(q[Math.round(q.length * 0.1)] * q[Math.round(q.length * 0.9)]);
        };
        const want = (t0, t1) => { let s = 0, n = 0; for (let t = t0; t <= t1; t += 0.01) { const x = -100 + 25 * t, d = Math.hypot(x, 8); s += 343 / (343 + 25 * x / d); n++; } return s / n; };
        const a = mid(2.4, 3.6), b = mid(4.4, 5.6), exp = want(2.4, 3.6) / want(4.4, 5.6);
        note(name, 'Doppler: middle of the yelp coming / going', `${f0(a)} / ${f0(b)} Hz, ratio ${(a / b).toFixed(3)}`, `${exp.toFixed(3)} within 4 % (25 m/s past at 8 m)`, Math.abs(a / b / exp - 1) < 0.04);
        const ca = ild(L, R, sr, 1.5, 3.4), cb = ild(L, R, sr, 4.6, 6.5);
        note(name, 'left minus right above 1.5 kHz: coming / going', `${f1(ca.high)} / ${f1(cb.high)} dB`, 'left, then right, by 6 dB or more', ca.high >= 6 && cb.high <= -6);
        const env = envelope(m, sr, 0.25);
        let best = 0;
        for (let i = 0; i < env.length; i++) if (env[i] > env[best]) best = i;
        note(name, 'loudest at', `${((best + 0.5) * 0.25).toFixed(2)} s`, 'about 4 s, when it is level with the listener', Math.abs((best + 0.5) * 0.25 - 4) < 0.6);
        note(name, 'level at 100 m / 8 m', `${f1(rmsDb(m, sr, 0.1, 0.6))} / ${f1(rmsDb(m, sr, 3.8, 4.2))} dBFS`, '15 dB or more louder close by', rmsDb(m, sr, 3.8, 4.2) - rmsDb(m, sr, 0.1, 0.6) >= 15);
    },
    gun_wall(name, m, sr) {
        const open = rmsDb(m, sr, 0.3, 0.8), wall = rmsDb(m, sr, 2.3, 2.8);
        const po = levels(m, Math.round(0.3 * sr), Math.round(0.8 * sr)).peakDb, pw = levels(m, Math.round(2.3 * sr), Math.round(2.8 * sr)).peakDb;
        note(name, 'level in the open / behind the building (rms; peak)', `${f1(open)} / ${f1(wall)} dBFS; ${f1(po)} / ${f1(pw)} dBFS`, 'the building takes 6 dB or more off', open - wall >= 6 && po - pw >= 6);
        // (the quiet just before each shot taken off: the country's trees hiss above 2 kHz)
        const tilt = (t0, t1) => {
            const s = spec(m, sr, t0, t1, 4096), b = spec(m, sr, t0 - 0.29, t0 - 0.01, 4096);
            const hi = Math.max(1e-20, bandPower(s, 2000, 8000) - bandPower(b, 2000, 8000)), lo = Math.max(1e-20, bandPower(s, 100, 1000) - bandPower(b, 100, 1000));
            return 10 * Math.log10(hi / lo);
        };
        const to = tilt(0.3, 0.6), tw = tilt(2.3, 2.6);
        note(name, 'treble over bass (2-8 kHz / 100 Hz-1 kHz), open / behind', `${f1(to)} / ${f1(tw)} dB`, 'darker behind the building by 6 dB or more', to - tw >= 6);
    },
    indoor(name, m, sr) {
        // the reverberation time from the slope of the tail: the level in 10 ms steps from 60 ms
        // after the clap (past the direct sound) until it is within 6 dB of the quiet before it,
        // a straight line through it in dB, and the time that line takes to fall 60 dB
        const rt = (t0) => {
            const floor = median(envelope(m.subarray(Math.round((t0 - 0.5) * sr), Math.round((t0 - 0.05) * sr)), sr, 0.01));
            const env = envelope(m.subarray(Math.round(t0 * sr), Math.round((t0 + 2.4) * sr)), sr, 0.01);
            let pk = 0;
            for (let i = 0; i < 20; i++) if (env[i] > env[pk]) pk = i;
            const xs = [], ys = [];
            for (let i = pk + 6; i < env.length && env[i] > floor * 2; i++) { xs.push(i * 0.01); ys.push(20 * Math.log10(env[i])); }
            if (xs.length < 3) return { rt: xs.length * 0.01 * 3, n: xs.length };
            const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
            let sxy = 0, sxx = 0;
            for (let i = 0; i < xs.length; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
            return { rt: -60 / (sxy / sxx), n: xs.length, tail: ys[0] - 20 * Math.log10(env[pk]) };
        };
        const out = rt(1.0), inn = rt(4.2), want = roomOf(300, 0.3).rt60;
        note(name, 'reverberation time from the slope of the tail: outdoors / in the room', `${out.rt.toFixed(2)} s (${out.n * 10} ms of tail) / ${inn.rt.toFixed(2)} s (${inn.n * 10} ms)`, `outdoors under 0.6 s; the room ${want.toFixed(2)} s (Sabine) within 35 %`, out.rt < 0.6 && Math.abs(inn.rt / want - 1) < 0.35);
        note(name, 'the tail 60 ms after the clap, below the clap: outdoors / in the room', `${f1(-(out.tail || -99))} / ${f1(-(inn.tail || -99))} dB`, 'the room 6 dB or more nearer the clap', (inn.tail || -99) - (out.tail || -99) >= 6);
    },
    walls(name, m, sr) {
        const hf = (t0, t1) => 10 * Math.log10(bandPower(spec(m, sr, t0, t1, 4096), 800, 8000) + 1e-20);
        const lf = (t0, t1) => 10 * Math.log10(bandPower(spec(m, sr, t0, t1, 4096), 30, 300) + 1e-20);
        note(name, 'the city 800 Hz-8 kHz / 30-300 Hz: outside / inside', `${f1(hf(1, 3) - hf(4.5, 6.8))} / ${f1(lf(1, 3) - lf(4.5, 6.8))} dB less inside`, 'treble 12 dB or more less, bass less', hf(1, 3) - hf(4.5, 6.8) >= 12 && lf(1, 3) - lf(4.5, 6.8) > 3);
    },
    radio_dj(name, m, sr) {
        // the jingle (Neon Daydream FM, A-flat major: a sparkle of plucks, then a sung chord from 0.5 s after it starts): A-flat, C, E-flat
        const sp = spec(m, sr, 1.0, 1.7, 16384), want = [415.3, 523.25, 622.25];
        const found = want.map((f) => prominence(sp, f, 0.02));
        note(name, 'the sting\'s chord A-flat4, C5, E-flat5', found.map((p) => `${f1(p.hz)} Hz (${f0(p.db)} dB)`).join(', '), 'each within 2 %, 6 dB above the surroundings', found.every((p, i) => Math.abs(p.hz / want[i] - 1) < 0.02 && p.db >= 6));
        const before = rmsDb(m, sr, 0.8, 1.45), after = rmsDb(m, sr, 3.9, 4.5);
        note(name, 'the band before the jingle / after it (it ducks under the sting and comes back)', `${f1(before)} / ${f1(after)} dBFS`, 'both playing, within 6 dB of each other', before > -45 && after > -45 && Math.abs(after - before) < 6);
    },
    radio_nearby(name, m, sr) {
        // the car idles beside the listener; at 3 s its radio comes on, heard through its glass
        const band = (t0, t1) => 10 * Math.log10(bandPower(spec(m, sr, t0, t1, 4096), 60, 1600) + 1e-20);
        note(name, 'level 60 Hz-1.6 kHz with the radio on, over off', `${f1(band(3.6, 5.9) - band(0.8, 2.9))} dB more`, '3 dB or more', band(3.6, 5.9) - band(0.8, 2.9) >= 3);
        // its beat: the onsets of the band (in 5 ms steps) stand out of the steady engine
        const flux = (t0, t1) => { const e = envelope(highpass(m, sr, 150).subarray(Math.round(t0 * sr), Math.round(t1 * sr)), sr, 0.005); let s = 0; for (let i = 1; i < e.length; i++) s += Math.max(0, e[i] - e[i - 1]); return s / (t1 - t0); };
        note(name, 'onsets a second (sum of the rises of the level), radio on / off', `${(flux(3.6, 5.9) / flux(0.8, 2.9)).toFixed(2)} times`, '1.3 times or more', flux(3.6, 5.9) / flux(0.8, 2.9) >= 1.3);
        const lvl = rmsDb(m, sr, 3.6, 5.9);
        note(name, 'level beside the car / in your own car (radio_lounge)', `${f1(lvl)} / ${radioData.radio_lounge ? f1(radioData.radio_lounge.rms) : '?'} dBFS`, 'faint: 10 dB or more below', !radioData.radio_lounge || radioData.radio_lounge.rms - lvl >= 10);
    },
};
// difference between the ears in dB, over everything and above 1.5 kHz
function ild(L, R, sr, t0, t1) {
    const a = spec(L, sr, t0, t1, 4096), b = spec(R, sr, t0, t1, 4096);
    return { all: 10 * Math.log10(bandPower(a, 20, 20000) / bandPower(b, 20, 20000)), high: 10 * Math.log10(bandPower(a, 1500, 8000) / bandPower(b, 1500, 8000)) };
}
function cv(arr) { let s = 0, q = 0; for (const v of arr) { s += v; q += v * v; } const mean = s / arr.length; return Math.sqrt(Math.max(0, q / arr.length - mean * mean)) / (mean || 1); }
function highpass(x, sr, fc) {
    const out = new Float32Array(x.length), a = Math.exp(-2 * Math.PI * fc / sr);
    let lp = 0;
    for (let i = 0; i < x.length; i++) { lp = a * lp + (1 - a) * x[i]; out[i] = x[i] - lp; }
    return out;
}
const bandDiff = (a, b) => { let s = 0; const ma = a.reduce((x, y) => x + y, 0) / a.length, mb = b.reduce((x, y) => x + y, 0) / b.length; for (let i = 0; i < a.length; i++) s += Math.abs((a[i] - ma) - (b[i] - mb)); return s / a.length; };

log('engine voice in node');
engineInNode();

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const deadline = setTimeout(() => { console.error('[audio] timed out'); process.exit(3); }, 10 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const files = [];
try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    page.on('console', (msg) => { if (msg.type() === 'error') problems.push(`console error: ${msg.text()}`); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('request', (rq) => { if (!/^(file|data|blob):/i.test(rq.url())) problems.push(`network request: ${rq.url()}`); });
    await page.goto(pathToFileURL(html).href + '#soundtest');
    await page.waitForFunction(() => window.__NH_audio, null, { timeout: 60000 });
    const shown = await page.evaluate(() => !document.getElementById('soundtest').classList.contains('hidden') && document.querySelectorAll('#soundtest button').length);
    note('sound test', 'the screen opens on its own (#soundtest) with its buttons', `${shown} buttons`, '20 or more', shown >= 20);
    // NH_AUDIO_ONLY=regex renders only the scenes it matches (for working on one sound;
    // the comparisons and the fallback are then left out)
    const only = process.env.NH_AUDIO_ONLY ? new RegExp(process.env.NH_AUDIO_ONLY) : null;
    const scenes = (await page.evaluate(() => window.__NH_audio.scenes)).filter((n) => !only || only.test(n));
    for (const name of scenes) {
        const t0 = Date.now();
        const r = await page.evaluate((n) => window.__NH_audio.render(n), name);
        const L = dec(r.left), R = dec(r.right), m = mono([L, R]);
        writeWav(path.join(outDir, `${name}.wav`), r.stereo ? [L, R] : [m], r.sampleRate);
        files.push([name, r.title, r.seconds, r.stereo]);
        if (r.engine !== 'worklet') problems.push(`${name}: the engine ran as "${r.engine}", not in the AudioWorklet`);
        common(name, m, r.sampleRate, r);
        const fn = checks[name] || checks[name.split('_')[0]];
        if (fn) fn.call(checks, name, m, r.sampleRate, r, L, R);
        log(`${name}: ${r.seconds} s rendered and measured in ${Date.now() - t0} ms`);
    }
    // different engines are measurably different
    const names = Object.keys(bands);
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
        const d = bandDiff(bands[names[i]], bands[names[j]]);
        note('engines', `${names[i]} against ${names[j]}: mean difference of the third-octave spectra at the same revs`, `${f1(d)} dB`, '3 dB or more', d >= 3);
    }
    const rd = radioData;
    const rn = Object.keys(rd);
    for (let i = 0; i < rn.length; i++) for (let j = i + 1; j < rn.length; j++) {
        const d = bandDiff(rd[rn[i]].bands, rd[rn[j]].bands);
        note('radio', `${rn[i]} against ${rn[j]}: spectra / tempo`, `${f1(d)} dB / ${f1(rd[rn[i]].t)} and ${f1(rd[rn[j]].t)} bpm`, 'spectra 3 dB or more apart', d >= 3);
    }
    if (only) throw new Error('only some scenes (NH_AUDIO_ONLY): the rest is left out');
    // the fallback: the same engine on the main thread (no AudioWorklet)
    const fb = await page.evaluate(() => window.__NH_audio.render('steady_i4', { noWorklet: true }));
    const fm = mono([dec(fb.left), dec(fb.right)]);
    const wk = levels(mono([dec((await page.evaluate(() => window.__NH_audio.render('steady_i4'))).left)]), Math.round(0.55 * 44100), Math.round(1.5 * 44100));
    const sl = levels(fm, Math.round(0.55 * fb.sampleRate), Math.round(1.5 * fb.sampleRate));
    const fp = prominence(spec(fm, fb.sampleRate, 0.55, 1.5, 16384), 2500 / 120 * 4, 0.04);
    note('fallback', 'engine without AudioWorklet (ScriptProcessor): mode / firing peak / level against the worklet', `${fb.engine} / ${f1(fp.hz)} Hz / ${f1(sl.rmsDb - wk.rmsDb)} dB`, 'script, 83.3 Hz within 1.5 %, within 2 dB', fb.engine === 'script' && Math.abs(fp.hz / 83.33 - 1) < 0.015 && Math.abs(sl.rmsDb - wk.rmsDb) < 2);
    // a click in the sound test makes sound in the live context (it runs; nobody hears it)
    const live = await page.evaluate(async () => {
        document.getElementById('st-tap').click();
        await new Promise((res) => setTimeout(res, 300));
        const b = document.getElementById('st-engine'); b.click();
        await new Promise((res) => setTimeout(res, 600));
        const st = window.__NH_soundtest;
        return { ok: st.audio.ok, state: st.audio.ctx.state, engine: st.audio.vehicle.engine.mode, time: st.audio.ctx.currentTime };
    });
    note('sound test', 'live context after clicking Tap and Engine', `${live.state}, engine ${live.engine}, clock ${live.time.toFixed(2)} s`, 'running, worklet, clock moving', live.ok && live.state === 'running' && live.engine === 'worklet' && live.time > 0.2);
} catch (e) {
    problems.push(`test step failed: ${e.message}`);
} finally {
    await browser.close();
    clearTimeout(deadline);
}

// ---------------------------------------------------------------- the report
const total = files.reduce((s, f) => s + f[2], 0);
let md = '| Scene | Measurement | Result | Expected |\n| --- | --- | --- | --- |\n';
for (const [scene, what, value, expected, ok] of rows) md += `| ${scene} | ${what} | ${value}${ok ? '' : ' **FAILED**'} | ${expected} |\n`;
let list = '| File | Seconds | What it is |\n| --- | --- | --- |\n';
for (const [name, title, seconds, stereo] of files) list += `| ${name}.wav | ${seconds}${stereo ? ' (stereo)' : ''} | ${title} |\n`;
fs.writeFileSync(path.join(outDir, 'report.md'), `# Sound measurements\n\nWritten by \`node web/test/audio.mjs\`. ${files.length} scenes, ${total.toFixed(1)} seconds, 44.1 kHz, 16 bit. Nobody has listened to these files: the numbers say that the sounds are built as intended, not that they are pleasant.\n\n${list}\n${md}`);
fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify({ files, rows }, null, 1));
log(`${rows.length} measurements, ${files.length} files in ${path.relative(process.cwd(), outDir)}`);
if (problems.length) {
    console.error('[audio] FAILED');
    for (const p of problems) console.error('  - ' + p);
    process.exit(1);
}
log('passed');
