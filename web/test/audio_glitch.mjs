// Why the sound glitches when frames are slow: the real game (lite build) drives with the
// radio on while the main thread is made slow on purpose, and the sound's own work is
// counted. Three phases of `secs` seconds each:
//   normal   the game as fast as it goes (nothing drawn)
//   slow     every frame takes about 45 ms more (about 20 frames a second, like the owner's laptop)
//   stalls   every two to five seconds one frame stalls for 250-900 ms (a shader, a save, a GC)
// Counted per phase: AudioParam automation calls a frame, sources started in the past
// (a note that should have played already: it plays late, on top of the next), how often
// the radio's song jumped back to its start, nodes made a second, short-lived sources
// playing, suspend/resume calls, and from a tap at the very end of the chain (an
// AudioWorklet) the largest step between two samples and the longest silence-free gap
// the audio thread itself took between two blocks.
//
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 900 node web/test/audio_glitch.mjs [secs=30]
//
// Writes web/test/audio/glitch.json. Exits 1 on a page error, or (NH_STRICT=1) when a
// phase has late notes, radio restarts or automation piling up.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const secs = +process.argv[2] || 30;
const log = (...a) => console.log('[glitch]', ...a);
const problems = [];

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const deadline = setTimeout(() => { console.error('[glitch] timed out'); process.exit(3); }, (secs * 3 + 600) * 1000);
const result = {};
try {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    await page.addInitScript(() => {
        // (no reload in this test: settings may be put in the store before the game reads them)
        try { localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'low', resScale: 0.4, autoRes: false, softBody: false, traffic: 0.6, people: 0.5, manual: { quality: true, resScale: true }, weather: 'clear', volume: 0.8, music: 0.6 })); } catch (e) { /* the game copes */ }
        // count what the sound does to its AudioParams and sources
        const C = window.__gl = { auto: 0, starts: 0, late: 0, lateMax: 0, suspend: 0, resume: 0 };
        const P = AudioParam.prototype;
        for (const k of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'setValueCurveAtTime', 'cancelScheduledValues', 'cancelAndHoldAtTime']) {
            const f = P[k]; if (typeof f !== 'function') continue;
            P[k] = function (...a) { C.auto++; return f.apply(this, a); };
        }
        const S = AudioScheduledSourceNode.prototype, st = S.start;
        S.start = function (when = 0, ...rest) {
            C.starts++;
            const ctx = this.context;
            if (when > 0 && ctx && !(ctx instanceof OfflineAudioContext) && when < ctx.currentTime - 0.003) { C.late++; C.lateMax = Math.max(C.lateMax, ctx.currentTime - when); }
            return st.call(this, when, ...rest);
        };
        const AC = AudioContext.prototype, su = AC.suspend, re = AC.resume;
        AC.suspend = function () { C.suspend++; return su.call(this); };
        AC.resume = function () { if (this.state !== 'running') C.resume++; return re.call(this); };
    });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 600000 });
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: 120000 }); await page.evaluate(() => document.getElementById('btn-play').click());      // (round 28: a small window cuts the title screen)
    await page.waitForFunction(() => window.__NH.state === 'playing' && window.__NH.vehicle, null, { timeout: 120000 });
    await page.evaluate(async () => {
        const g = window.__NH, A = g.audio;
        g.noDraw = true;
        A.resume(); A.setMuted(false);
        if (A.station < 0) A.station = 0;
        // drive slowly ahead, so the engine and tyres are heard
        const poll = g.input.poll.bind(g.input);
        g.input.poll = () => { poll(); if (g.vehicle && g.state === 'playing') { const s = g.input.state; s.throttle = Math.abs(g.vehicle.speed) < 8 ? 0.6 : 0; s.brake = 0; s.steer = 0.15; } };
        // the tap at the end of the chain
        const code = `class Tap extends AudioWorkletProcessor {
            constructor() { super(); this.last = 0; this.prev = 0; this.maxStep = 0; this.wall = 0; this.maxGap = 0; this.gaps = 0; this.blocks = 0; this.port.onmessage = () => { this.port.postMessage({ maxStep: this.maxStep, maxGap: this.maxGap, gaps: this.gaps, blocks: this.blocks }); this.maxStep = 0; this.maxGap = 0; this.gaps = 0; this.blocks = 0; }; }
            process(inputs) {
                const x = inputs[0] && inputs[0][0];
                const now = Date.now();
                if (this.wall) { const gap = now - this.wall; if (gap > this.maxGap) this.maxGap = gap; if (gap > 40) this.gaps++; }
                this.wall = now; this.blocks++;
                if (x) { let p = this.prev; for (let i = 0; i < x.length; i++) { const d = Math.abs(x[i] - p); if (d > this.maxStep) this.maxStep = d; p = x[i]; } this.prev = p; }
                return true;
            }
        }
        registerProcessor('nh-tap', Tap);`;
        await A.ctx.audioWorklet.addModule('data:text/javascript,' + encodeURIComponent(code));
        const tap = new AudioWorkletNode(A.ctx, 'nh-tap', { numberOfInputs: 1, numberOfOutputs: 0 });
        A.clip.connect(tap);
        window.__tap = (fn) => new Promise((res) => { tap.port.onmessage = (e) => res(e.data); tap.port.postMessage(1); });
        // a slow main thread on demand
        window.__slow = { mode: 'normal', next: 0, stalls: 0 };
        const busy = (ms) => { const t = performance.now(); while (performance.now() - t < ms) { /* busy */ } };
        const frame = g.frame.bind(g);
        const W = window.__slow, C = window.__gl;
        W.frames = 0; W.autoMax = 0; W.restarts = 0; W.lastBeat = 0;
        g.frame = (stamp) => {
            const a0 = C.auto;
            frame(stamp);
            const per = C.auto - a0;
            W.frames++; if (per > W.autoMax) W.autoMax = per;
            const beat = A.beat;
            if (A.station >= 0 && beat < W.lastBeat - 1) W.restarts++;
            W.lastBeat = beat;
            const now = performance.now();
            if (W.mode === 'slow') busy(45);
            else if (W.mode === 'stalls' && now > W.next) { if (W.next) { busy(250 + Math.random() * 650); W.stalls++; } W.next = performance.now() + 2000 + Math.random() * 3000; }
        };
    });
    for (const mode of process.env.NH_ONLY_OFFLINE ? [] : ['normal', 'slow', 'stalls']) {
        await page.evaluate((m) => { const W = window.__slow, C = window.__gl, A = window.__NH.audio; W.mode = m; W.next = 0; W.frames = 0; W.autoMax = 0; W.restarts = 0; W.stalls = 0; W.t0 = performance.now(); W.c0 = { ...C }; W.n0 = A.stats.created; W.cv0 = A.stats.byType.createConvolver || 0; W.p = []; return window.__tap(); }, mode);
        const t0 = Date.now();
        while (Date.now() - t0 < secs * 1000) {
            await page.waitForTimeout(2000);
            await page.evaluate(() => window.__slow.p.push(window.__NH.audio.playing));
        }
        const r = await page.evaluate(async () => {
            const W = window.__slow, C = window.__gl, A = window.__NH.audio, s = (performance.now() - W.t0) / 1000;
            const tap = await window.__tap();
            return {
                seconds: Math.round(s), fps: Math.round(W.frames / s * 10) / 10,
                automationPerFrame: Math.round((C.auto - W.c0.auto) / Math.max(1, W.frames)), automationMaxFrame: W.autoMax,
                starts: C.starts - W.c0.starts, lateStarts: C.late - W.c0.late, lateMaxMs: Math.round(C.lateMax * 1000),
                radioRestarts: W.restarts, stalls: W.stalls, nodesPerSecond: Math.round((A.stats.created - W.n0) / s),
                playingMax: Math.max(...W.p), playingEnd: W.p[W.p.length - 1],
                suspend: C.suspend - W.c0.suspend, resume: C.resume - W.c0.resume, state: A.ctx.state,
                tapMaxStep: Math.round(tap.maxStep * 1000) / 1000, audioThreadMaxGapMs: tap.maxGap, audioThreadGapsOver40ms: tap.gaps,
                station: A.station, inCar: !!window.__NH.vehicle, convolversMade: (A.stats.byType.createConvolver || 0) - W.cv0,
            };
        });
        await page.evaluate(() => { window.__gl.lateMax = 0; });
        result[mode] = r;
        log(mode, JSON.stringify(r));
    }
    // ---- offline: the steps a parameter set once a frame makes at 17 frames a second.
    // The same scenes rendered with the game's frames at 17 a second, with the time
    // constants as they were (adaptive: false) and as they are now; measured is how much
    // of the level's movement is at the frame rate and its harmonics (17, 34, 51 Hz)
    // against all of it between 3 and 90 Hz. A smooth change has little there; a staircase
    // of 17 steps a second has a lot.
    if (!process.env.NH_NO_OFFLINE) {
        const p2 = await browser.newPage({ viewport: { width: 480, height: 270 } });
        p2.on('pageerror', (e) => problems.push(`page error (sound test): ${e.message}`));
        await p2.goto(pathToFileURL(html).href + '#soundtest');
        await p2.waitForFunction(() => window.__NH_audio, null, { timeout: 120000 });
        const dec = (b64) => { const b = Buffer.from(b64, 'base64'); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4); };
        result.offline = {};
        const fps = +process.env.NH_OFFLINE_FPS || 17;
        for (const name of ['tyres_road', 'passby', 'wind', 'engine_i4', 'siren_pass']) {
            const row = {};
            for (const adaptive of [false, true]) {
                const r = await p2.evaluate(([n, a, f]) => window.__NH_audio.render(n, { fps: f, adaptive: a }), [name, adaptive, fps]);
                row[adaptive ? 'now' : 'before'] = frameSteps(dec(r.left), dec(r.right), r.sampleRate, fps);
            }
            result.offline[name] = { fps, ...row };
            log(`offline ${name} at ${fps} fps: share of the level's movement at the frame rate, before ${row.before} %, now ${row.now} %`);
        }
        await p2.close();
    }
} catch (e) {
    problems.push(`test step failed: ${e.message}`);
} finally {
    await browser.close();
    clearTimeout(deadline);
}
// The level in 2 ms steps (both channels), its spectrum by a plain DFT between 3 and 90 Hz,
// and the share (in per cent) within 1 Hz of fps, 2 fps and 3 fps.
function frameSteps(L, R, sr, fps) {
    const hop = Math.round(sr * 0.002), n = Math.floor(L.length / hop), env = new Float64Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let k = i * hop; k < (i + 1) * hop; k++) s += L[k] * L[k] + R[k] * R[k]; env[i] = Math.sqrt(s / hop); }
    const er = sr / hop, a = Math.floor(n * 0.1), b = Math.floor(n * 0.95), m = b - a;
    let mean = 0; for (let i = a; i < b; i++) mean += env[i]; mean /= m;
    let tot = 0, at = 0;
    for (let f = 3; f <= 90; f += 0.25) {
        let re = 0, im = 0;
        for (let i = a; i < b; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * (i - a) / m), v = (env[i] - mean) * w, ph = 2 * Math.PI * f * i / er; re += v * Math.cos(ph); im -= v * Math.sin(ph); }
        const p = re * re + im * im;
        tot += p;
        if (Math.abs(f - fps) <= 1 || Math.abs(f - 2 * fps) <= 1 || Math.abs(f - 3 * fps) <= 1) at += p;
    }
    return Math.round(1000 * at / (tot || 1)) / 10;
}
fs.mkdirSync(path.join(here, 'audio'), { recursive: true });
fs.writeFileSync(path.join(here, 'audio', 'glitch.json'), JSON.stringify(result, null, 1));
if (process.env.NH_STRICT) {
    for (const [m, r] of Object.entries(result)) {
        if (r.lateStarts > 0) problems.push(`${m}: ${r.lateStarts} sources started late (up to ${r.lateMaxMs} ms)`);
        if (r.radioRestarts > 0) problems.push(`${m}: the radio's song jumped back to its start ${r.radioRestarts} times`);
        if (r.automationMaxFrame > 400) problems.push(`${m}: ${r.automationMaxFrame} automation calls in one frame`);
    }
}
if (problems.length) { console.error('[glitch] FAILED'); for (const p of problems) console.error('  - ' + p); process.exit(1); }
log('done');
