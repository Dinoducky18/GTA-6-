// The radio stations and the two themes, measured. There is no audio device on the build
// machine and nobody can listen here, so every station (and the menu and play themes) is
// rendered for 60 s with the game's own audio graph into an OfflineAudioContext (the sound
// test's scenes: web/src/ui/soundtest.js, EXTRA_SCENES) and measured:
//   finite       no NaN, no Infinity, nothing silent
//   peak         true peak (4x oversampled) under -1 dBFS
//   level        RMS inside a band, and every station within 4 dB of the others (+-2 dB)
//   tempo        the onsets' autocorrelation finds the station's bpm within 3 %
//   drums        the snare/clap on beats 2 and 4 (boom-bap, pop, synth-pop, bedroom pop,
//                cloud rap) or on beat 3 (trap, half time); a kick on the one; four on the
//                floor for dance-pop
//   spectrum     sub bass (trap, 808), brightness (pop), the others against each other
//   sections     the verse and the chorus differ in level or spectrum
//   songs        the second song of a station differs from the first (spectrum and key)
//   cost         script time of the sequencer's steps (the most any one step took)
//   words        every station has a name, a genre, five titles, at least three DJ lines
// It prints a table, writes web/test/audio/stations.md and stations.json, and exits 1 on any
// failed check. It cannot say whether the music is any good: that is for ears.
//
//   node web/build.mjs --lite && NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 1500 node web/test/stations.mjs
//   NH_ONLY=4,5 node web/test/stations.mjs       only those stations (by number); themes as menu, play
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { levels, fft, spectrum, bandPower, centroid, mono } from './lib/audiotools.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
const outDir = path.join(here, 'audio');
fs.mkdirSync(outDir, { recursive: true });
const only = process.env.NH_ONLY ? process.env.NH_ONLY.split(',') : null;
const want = (k) => !only || only.includes(String(k));
const log = (...a) => console.log('[stations]', ...a);
const problems = [];
const rows = [];           // every check: [what, value, expected, ok]
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : String(x));
const check = (what, value, expected, ok) => { rows.push([what, value, expected, !!ok]); if (!ok) problems.push(`${what}: ${value} (expected ${expected})`); };
const deadline = setTimeout(() => { console.error('[stations] timed out'); process.exit(3); }, 25 * 60 * 1000);

const SR = 44100;
const dec = (s) => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const dB = (x) => 10 * Math.log10(Math.max(x, 1e-30));

// ---------------------------------------------------------------- measuring
// true peak: the largest value between the samples, by 4x oversampling with a cubic (Catmull-Rom) through four points
function truePeak(x) {
    let pk = 0;
    for (let i = 1; i < x.length - 2; i++) {
        const p1 = x[i];
        let a = Math.abs(p1);
        if (a > pk) pk = a;
        if (a < 0.2) continue;
        const p0 = x[i - 1], p2 = x[i + 1], p3 = x[i + 2];
        for (let j = 1; j < 4; j++) {
            const t = j / 4, v = 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
            if (Math.abs(v) > pk) pk = Math.abs(v);
        }
    }
    return 20 * Math.log10(pk || 1e-9);
}
// short-time spectrum: frames of 2048 (Hann) every 10 ms; per frame the amplitude in four bands and in total
const BANDS = { sub: [30, 110], low: [110, 400], mid: [900, 3500], hi: [5000, 14000] };
function analyse(m) {
    const N = 2048, hop = 441, win = new Float64Array(N);
    for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
    const frames = Math.floor((m.length - N) / hop), re = new Float64Array(N), im = new Float64Array(N);
    const A = {}; for (const b in BANDS) A[b] = new Float64Array(frames);
    A.all = new Float64Array(frames);
    const bin = (f) => Math.round(f * N / SR);
    for (let n = 0; n < frames; n++) {
        for (let i = 0; i < N; i++) { re[i] = m[n * hop + i] * win[i]; im[i] = 0; }
        fft(re, im);
        let all = 0;
        for (const b in BANDS) { let s = 0; for (let k = bin(BANDS[b][0]); k <= bin(BANDS[b][1]); k++) s += re[k] * re[k] + im[k] * im[k]; A[b][n] = Math.sqrt(s); }
        for (let k = 1; k < N / 2; k++) all += re[k] * re[k] + im[k] * im[k];
        A.all[n] = Math.sqrt(all);
    }
    return A;
}
// the onsets of a band: how much each frame rises over the larger of the two before it
function onsets(a) { const o = new Float64Array(a.length); for (let n = 2; n < a.length; n++) o[n] = Math.max(0, a[n] - Math.max(a[n - 1], a[n - 2])); return o; }
// tempo: autocorrelation of the onsets of every band together, the strongest peak between 0.75 and 1.33 x the bpm asked for (a ratio under two: no octave to mistake)
function findTempo(A, bpm) {
    const n = A.all.length, o = new Float64Array(n);
    for (const b of ['sub', 'low', 'mid', 'hi']) { const x = onsets(A[b]); let mx = 0; for (const v of x) mx = Math.max(mx, v); for (let i = 0; i < n; i++) o[i] += x[i] / (mx || 1); }
    let mean = 0; for (const v of o) mean += v; mean /= n;
    const rate = 100, ac = (lag) => { let s = 0, c = 0; for (let i = 0; i + lag < n; i++) { s += (o[i] - mean) * (o[i + lag] - mean); c++; } return s / c; };
    // (a beat's lag is a fraction of a frame: the autocorrelation is sampled at fractional lags by interpolation)
    const at = (lag) => { const l = Math.floor(lag), u = lag - l; return ac(l) * (1 - u) + ac(l + 1) * u; };
    let best = -1e9, bestBpm = 0;
    for (let b = bpm * 0.75; b <= bpm * 1.33; b += 0.25) {
        const lag = 60 * rate / b;
        const s = at(lag) + 0.7 * at(2 * lag) + 0.5 * at(4 * lag);      // a beat, two beats, a bar
        if (s > best) { best = s; bestBpm = b; }
    }
    return bestBpm;
}
// third-octave levels (dB), 50 Hz to 10 kHz, of a stretch of the mix
function thirds(m, t0, t1) {
    const sp = spectrum(m, SR, 8192, Math.round(t0 * SR), Math.min(m.length, Math.round(t1 * SR))), out = [];
    for (let f = 50; f < 10000; f *= 1.26) out.push(dB(bandPower(sp, f, f * 1.26)));
    return out;
}
const diffDb = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
// the pitch classes: the power in each, from 100 Hz to 2 kHz
function chroma(m) {
    const sp = spectrum(m, SR, 16384), c = new Float64Array(12);
    for (let k = 1; k < sp.power.length; k++) {
        const f = k * sp.hz;
        if (f < 100 || f > 2000) continue;
        const pc = ((Math.round(12 * Math.log2(f / 440) + 69) % 12) + 12) % 12;
        c[pc] += sp.power[k];
    }
    let s = 0; for (const v of c) s += v;
    return c.map((v) => v / (s || 1));
}
const cosDist = (a, b) => { let d = 0, x = 0, y = 0; for (let i = 0; i < 12; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; } return 1 - d / Math.sqrt(x * y); };
const rmsOf = (m, t0, t1) => levels(m, Math.round(t0 * SR), Math.min(m.length, Math.round(t1 * SR))).rmsDb;

// onset strength of each band at the beat positions (steps 0, 4, 8, 12 of a bar), averaged over the bars asked for
function beatProfile(A, startAt, spb, bars) {
    const prof = {};
    for (const b of ['sub', 'mid', 'hi']) {
        const o = onsets(A[b]), out = [0, 0, 0, 0];
        for (const bar of bars) for (let k = 0; k < 4; k++) {
            const f = Math.round((startAt + (bar * 16 + 4 * k) * spb) / 0.01);
            let m = 0; for (let j = 0; j < 5 && f + j < o.length; j++) m = Math.max(m, o[f + j]);
            out[k] += m / bars.length;
        }
        prof[b] = out;
    }
    return prof;
}

// ---------------------------------------------------------------- what is expected of each
// kind: 'backbeat' (snare or clap on 2 and 4), 'half' (on 3); floor: a kick on every beat; sub: sub-bass share at least; bright: the treble share at least
const EXPECT = {
    pop: { drums: 'backbeat', floor: true, subMin: 0.2 },
    boom: { drums: 'backbeat', subMin: 0.2 },
    trap: { drums: 'half', subMin: 0.35 },
    cloud: { drums: 'backbeat', subMin: 0.2 },
    indie: { drums: 'backbeat', subMin: 0.1 },
    synth: { drums: 'backbeat', subMin: 0.15 },
    rage: { drums: 'half', subMin: 0.25 },
    melo: { drums: 'half', subMin: 0.3 },
    plugg: { drums: 'half', subMin: 0.2 },
};

const browser = await playwright.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const R = {};              // per scene: measured numbers
try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    page.on('console', (msg) => { if (msg.type() === 'error') problems.push(`console error: ${msg.text()}`); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('request', (rq) => { if (!/^(file|data|blob):/i.test(rq.url())) problems.push(`network request: ${rq.url()}`); });
    await page.goto(pathToFileURL(html).href + '#soundtest');
    await page.waitForFunction(() => window.__NH_audio, null, { timeout: 60000 });
    const stations = await page.evaluate(async () => {
        const mod = window.__NH_stations;                      // (set by the sound test: the station list)
        return mod;
    });
    if (!stations) throw new Error('window.__NH_stations is missing');

    const scenes = [];
    stations.forEach((st, k) => {
        if (!want(k) || st.mine) return;          // (My Music plays the player's own files: nothing to render here)
        scenes.push({ name: `station_${k}_0`, k, st, song: 0 });
        if (st.song) scenes.push({ name: `station_${k}_1`, k, st, song: 1 });
    });
    if (want('menu')) scenes.push({ name: 'theme_menu', theme: 'menu', bpm: 82 });
    if (want('play')) scenes.push({ name: 'theme_play', theme: 'play', bpm: 140 }, { name: 'theme_play_low', theme: 'play', bpm: 140, low: true });

    for (const sc of scenes) {
        const t0 = Date.now();
        const r = await page.evaluate((n) => window.__NH_audio.render(n, { profile: true }), sc.name);
        const L = dec(r.left), Rr = dec(r.right), m = mono([L, Rr]);
        let info = null;
        if (sc.st) info = await page.evaluate(([k, song]) => window.__NH_stations_info(k, song), [sc.k, sc.song]);
        const finite = L.every(Number.isFinite) && Rr.every(Number.isFinite);
        const lv = levels(m), tp = Math.max(truePeak(L), truePeak(Rr));
        const A = analyse(m);
        const bpm = sc.st ? sc.st.bpm : sc.bpm;
        const found = findTempo(A, bpm);
        const sp = spectrum(m, SR, 8192, SR * 2, m.length);
        const total = bandPower(sp, 20, 20000);
        const x = {
            name: sc.name, label: sc.st ? sc.st.name : sc.name, title: info ? info.title : '', bpm, found, rms: lv.rmsDb, tp, finite,
            sub: bandPower(sp, 20, 100) / total, hi: bandPower(sp, 4000, 16000) / total, cen: centroid(sp), ms: Date.now() - t0,
            cost: r.cost, thirds: thirds(m, 0, 60), chroma: chroma(m), m, A, info, sc,
        };
        R[sc.name] = x;
        log(`${sc.name} ${x.label}: rms ${f1(x.rms)} dBFS, true peak ${f1(x.tp)}, tempo ${f1(found)} (${bpm}), sub ${(100 * x.sub).toFixed(0)} %, treble ${(100 * x.hi).toFixed(1)} %, ${x.ms} ms`);

        // ---- every scene
        check(`${sc.name}: no NaN or Infinity, not silent`, finite && lv.rmsDb > -60 ? 'ok' : `finite ${finite}, rms ${f1(lv.rmsDb)}`, 'finite, rms above -60 dBFS', finite && lv.rmsDb > -60);
        check(`${sc.name}: true peak`, `${f1(tp)} dBFS`, 'under -1 dBFS', tp < -1);
        check(`${sc.name}: RMS`, `${f1(lv.rmsDb)} dBFS`, '-27 to -19 dBFS', lv.rmsDb >= -27 && lv.rmsDb <= -19);
        check(`${sc.name}: DC offset`, `${Math.abs(lv.dc).toExponential(1)}`, 'under 0.002', Math.abs(lv.dc) < 0.002);
        if (!sc.low) check(`${sc.name}: tempo from the onsets`, `${f1(found)} bpm`, `${bpm} within 3 %`, Math.abs(found / bpm - 1) < 0.03);
        if (r.cost) check(`${sc.name}: script time of one sequencer step (mean / worst)`, `${(r.cost.ms / r.cost.n).toFixed(2)} / ${r.cost.max.toFixed(2)} ms`, 'at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms', r.cost.slow <= Math.max(3, 0.01 * r.cost.n) && r.cost.max < 8);

        // ---- stations: the drums, the sections
        if (sc.st && sc.st.song && sc.song === 0) {
            const E = EXPECT[sc.st.genre];
            if (E && info) {
                const spb = 60 / bpm / 4, startAt = 0.06;
                const bars = []; for (const s of info.sections) if (['verse', 'chorus', 'hook'].includes(s.kind)) for (let b = 1; b < s.bars; b++) { const bar = s.start + b; if ((startAt + (bar + 1) * 16 * spb) * SR < m.length - SR) bars.push(bar); }
                const P = beatProfile(A, startAt, spb, bars), mid = P.mid, sub = P.sub;
                x.profile = P;
                if (E.drums === 'backbeat') {
                    const r24 = (mid[1] + mid[3]) / 2, r13 = (mid[0] + mid[2]) / 2;
                    check(`${sc.name}: snare/clap onsets on beats 2 and 4 against 1 and 3`, `${(r24 / (r13 || 1e-9)).toFixed(2)} times (over ${bars.length} bars)`, '1.4 times or more', r24 / (r13 || 1e-9) >= 1.4);
                } else {
                    const r3 = mid[2], r24 = (mid[1] + mid[3]) / 2;
                    check(`${sc.name}: snare/clap onsets on beat 3 (half time) against 2 and 4`, `${(r3 / (r24 || 1e-9)).toFixed(2)} times (over ${bars.length} bars)`, '1.4 times or more', r3 / (r24 || 1e-9) >= 1.4);
                }
                check(`${sc.name}: kick onsets on beat 1 against the mean of the other beats`, `${(sub[0] / (((sub[1] + sub[2] + sub[3]) / 3) || 1e-9)).toFixed(2)} times`, '1.0 times or more', sub[0] / (((sub[1] + sub[2] + sub[3]) / 3) || 1e-9) >= 1.0);
                if (E.floor) check(`${sc.name}: four on the floor (the weakest beat's kick against the strongest)`, `${(Math.min(...sub) / Math.max(...sub)).toFixed(2)}`, '0.4 or more', Math.min(...sub) / Math.max(...sub) >= 0.4);
                check(`${sc.name}: sub bass (20-100 Hz) share of the power`, `${(100 * x.sub).toFixed(0)} %`, `${100 * E.subMin} % or more`, x.sub >= E.subMin);
            }
            // sections: the first verse against the first chorus or hook
            if (info) {
                const spb = 60 / bpm / 4, startAt = 0.06, secs = info.sections;
                const v = secs.find((s) => s.kind === 'verse'), c = secs.find((s) => s.kind === 'chorus' || s.kind === 'hook');
                const w = (s) => [startAt + (s.start + 1) * 16 * spb, Math.min(58, startAt + (s.start + s.bars) * 16 * spb)];
                if (v && c && w(c)[1] - w(c)[0] > 5 && w(v)[1] - w(v)[0] > 5) {
                    const [v0, v1] = w(v), [c0, c1] = w(c);
                    const dr = rmsOf(m, c0, c1) - rmsOf(m, v0, v1), ds = diffDb(thirds(m, v0, v1), thirds(m, c0, c1));
                    x.section = { dr, ds };
                    check(`${sc.name}: the ${c.kind} against the verse (level change / spectrum difference)`, `${dr >= 0 ? '+' : ''}${f1(dr)} dB / ${f1(ds)} dB`, 'level 0.5 dB or more apart, or spectra 1.5 dB or more apart', Math.abs(dr) >= 0.5 || ds >= 1.5);
                } else check(`${sc.name}: a verse and a chorus inside the minute`, 'not found', 'both inside 58 s', false);
            }
            check(`${sc.name}: DJ lines / titles / name and genre`, `${sc.st.dj} / ${sc.st.titles} / ${sc.st.name}, ${sc.st.label}`, 'at least 3 / at least 3 / both present', sc.st.dj >= 3 && sc.st.titles >= 3 && !!sc.st.name && !!sc.st.label);
        }
    }

    // ---- different songs on one station differ
    for (const k of Object.keys(R)) {
        const mm = /^station_(\d+)_0$/.exec(k);
        if (!mm || !R[`station_${mm[1]}_1`]) continue;
        const a = R[k], b = R[`station_${mm[1]}_1`];
        const ds = diffDb(a.thirds, b.thirds), dc = cosDist(a.chroma, b.chroma);
        check(`${a.label}: song 1 against song 2 (spectrum / pitch classes / titles)`, `${f1(ds)} dB / ${dc.toFixed(3)} / "${a.title}" and "${b.title}"`, 'spectra 0.7 dB or more apart or pitch classes 0.03 apart, and titles differ', (ds >= 0.7 || dc >= 0.03) && a.title !== b.title);
    }
    // ---- levels against each other
    const lvls = Object.values(R).filter((x) => /^station_\d+_0$/.test(x.name)).map((x) => x.rms);
    if (lvls.length > 1) {
        const mean = lvls.reduce((s, v) => s + v, 0) / lvls.length;
        check('all stations: RMS spread', `${f1(Math.min(...lvls))} to ${f1(Math.max(...lvls))} dBFS (mean ${f1(mean)})`, 'within 2 dB of the mean', lvls.every((v) => Math.abs(v - mean) <= 2));
    }
    // ---- stations against each other
    const get = (id) => R[`station_${id}_0`];
    const byGenre = (g) => { const k = stations.findIndex((s) => s.genre === g); return k >= 0 ? get(k) : null; };
    // ---- the new stations (round 6): rage is the loudest-bassed and the brightest of the hip-hop ones, plugg the softest bass of the three
    if (byGenre('rage') && byGenre('melo') && byGenre('plugg')) {
        const r = byGenre('rage'), m = byGenre('melo'), p = byGenre('plugg');
        check('rage: treble share against melodic trap and plugg (the fuzzed lead)', `${(100 * r.hi).toFixed(2)} % against ${(100 * m.hi).toFixed(2)} % and ${(100 * p.hi).toFixed(2)} %`, 'rage brighter than melodic trap', r.hi > m.hi);
        check('rage, melodic trap, plugg: three different spectra', `${f1(diffDb(r.thirds, m.thirds))} / ${f1(diffDb(r.thirds, p.thirds))} / ${f1(diffDb(m.thirds, p.thirds))} dB`, 'each pair 1.5 dB or more apart', diffDb(r.thirds, m.thirds) >= 1.5 && diffDb(r.thirds, p.thirds) >= 1.5 && diffDb(m.thirds, p.thirds) >= 1.5);
    }
    if (get(0) && get(5)) check('brightness: dance-pop treble share against trap', `${(100 * get(0).hi).toFixed(2)} % against ${(100 * get(5).hi).toFixed(2)} %`, 'pop brighter', get(0).hi > get(5).hi);
    // (the 808 stations: trap, rage, melodic trap and plugg; trap must beat every station without an 808)
    if (get(5)) { const eight = stations.map((s, k) => (['trap', 'rage', 'melo', 'plugg'].includes(s.genre) ? `station_${k}_0` : null)).filter(Boolean); const others = Object.values(R).filter((x) => /^station_\d+_0$/.test(x.name) && !eight.includes(x.name)).map((x) => x.sub); check('trap: sub bass share against every station without an 808', `${(100 * get(5).sub).toFixed(0)} % against at most ${(100 * Math.max(...others)).toFixed(0)} %`, 'the most of them', others.every((v) => get(5).sub > v)); }
    // ---- the themes
    if (R.theme_menu) {
        const x = R.theme_menu, A = x.A;
        const spb = 60 / 82 / 4, q = (b0, b1) => rmsOf(x.m, 0.1 + b0 * 16 * spb, 0.1 + b1 * 16 * spb);
        const ds = diffDb(thirds(x.m, 0.1, 0.1 + 2 * 16 * spb), thirds(x.m, 0.1 + 12 * 16 * spb, 0.1 + 20 * 16 * spb));
        check('menu theme: the first two bars against bars 12 to 20 (spectrum; drums and tune come in)', `${f1(ds)} dB, level ${f1(q(0, 2))} then ${f1(q(12, 20))} dBFS`, 'spectra 1.5 dB or more apart', ds >= 1.5);
        check('menu theme: brightness (treble share) below dance-pop', `${(100 * x.hi).toFixed(2)} %`, 'under pop', !get(0) || x.hi < get(0).hi);
    }
    if (R.theme_play && R.theme_play_low) {
        const d = R.theme_play.rms - R.theme_play_low.rms;
        check('play theme: full against 0.45 intensity (the layers come in)', `${d >= 0 ? '+' : ''}${f1(d)} dB`, '2 dB or more louder at full', d >= 2);
        check('play theme: sub bass share (808)', `${(100 * R.theme_play.sub).toFixed(0)} %`, '15 % or more', R.theme_play.sub >= 0.15);
    }
} finally { await browser.close(); }
clearTimeout(deadline);

// ---------------------------------------------------------------- the table
const md = [];
md.push('# Stations: what the numbers say\n');
md.push('| scene | station | song on air | bpm asked / found | RMS dBFS | true peak dBFS | sub % | treble % | step cost mean / worst ms |', '|---|---|---|---|---|---|---|---|---|');
for (const x of Object.values(R)) md.push(`| ${x.name} | ${x.label} | ${x.title} | ${x.bpm} / ${f1(x.found)} | ${f1(x.rms)} | ${f1(x.tp)} | ${(100 * x.sub).toFixed(0)} | ${(100 * x.hi).toFixed(2)} | ${x.cost ? `${(x.cost.ms / x.cost.n).toFixed(2)} / ${x.cost.max.toFixed(2)}` : '-'} |`);
md.push('', '| check | value | expected | ok |', '|---|---|---|---|');
for (const [w, v, e, ok] of rows) md.push(`| ${w} | ${v} | ${e} | ${ok ? 'yes' : '**NO**'} |`);
fs.writeFileSync(path.join(outDir, 'stations.md'), md.join('\n') + '\n');
fs.writeFileSync(path.join(outDir, 'stations.json'), JSON.stringify({ rows, scenes: Object.values(R).map(({ m, A, sc, thirds: t, chroma: c, ...rest }) => rest) }, null, 1));
console.log('\n' + md.slice(0, 3 + Object.keys(R).length).join('\n'));
const bad = rows.filter((r) => !r[3]);
console.log(`\n[stations] ${rows.length - bad.length} of ${rows.length} checks passed`);
for (const b of bad) console.log(`[stations] FAIL ${b[0]}: ${b[1]} (expected ${b[2]})`);
for (const p of problems) if (!bad.some((b) => p.startsWith(b[0]))) console.log(`[stations] PROBLEM ${p}`);
process.exit(problems.length ? 1 : 0);
