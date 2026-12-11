// Round 18: is the sound steady? The real game (lite build by default) drives itself with
// the radio on through four phases of `secs` seconds each, nothing drawn:
//   drive    a plain drive, the radio on
//   heavy    the same with a scripted heavy scene: police after the player (sirens), gunfire,
//            glass, screams, horns and an explosion every few seconds, forty sounds at once now and then
//   long     heavy, and every two seconds one frame of 300 ms (a shader, a save, a garbage collection)
//   slow     heavy, and every frame 40 ms longer (about 20 frames a second, a weak laptop)
// Measured per phase:
//   underruns      the browser's own count of audio the output device asked for and did not get
//                  in time (AudioContext.playbackStats: events and milliseconds), where the browser has it
//   threadGapMs    the longest wall-clock gap between two blocks of the audio thread (a tap at the end of the chain)
//   musicHoles     stretches of more than 120 ms where the radio's bus went silent while a station was on
//                  (a note scheduled too late, a song restarted, the sequencer starved by a long frame)
//   lateStarts     sources started at a time already past
//   clickMax       the largest jump between two samples at the output (a crackle shows as a big one)
//   playingMax / voicesMax   short-lived sources playing / spatial voices busy (against the pool's size)
//   audioMs        main-thread time of the sound's per-frame update (average, worst)
//   nodesPerSecond nodes made a second
//
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 2400 node web/test/audio_stability.mjs [secs=25]
//
// Writes web/test/audio/stability.json. Exits 1 on a page error, or when, in any phase, the
// radio has a hole longer than 250 ms, sources start more than 60 ms late, the spatial pool
// goes above its size, short-lived sources pass 400 at once, or the sound's update takes
// more than 12 ms on average.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const secs = +process.argv[2] || 25;
const log = (...a) => console.log('[stability]', ...a);
const problems = [];
const result = { html: path.basename(html), secs, phases: {} };

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const deadline = setTimeout(() => { console.error('[stability] timed out'); process.exit(3); }, (secs * 4 + 900) * 1000);
try {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    await page.addInitScript(() => {
        try { localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'low', resScale: 0.4, autoRes: false, softBody: false, traffic: 0.8, people: 0.6, manual: { quality: true, resScale: true }, weather: 'clear', volume: 0.8, music: 0.7 })); } catch (e) { /* the game copes */ }
        const C = window.__st = { starts: 0, late: 0, lateMax: 0 };
        const S = AudioScheduledSourceNode.prototype, st = S.start;
        S.start = function (when = 0, ...rest) {
            C.starts++;
            const ctx = this.context;
            if (when > 0 && ctx && !(ctx instanceof OfflineAudioContext) && when < ctx.currentTime - 0.003) { C.late++; C.lateMax = Math.max(C.lateMax, ctx.currentTime - when); if (ctx.currentTime - when > 0.5 && (C.stacks = C.stacks || []).length < 4) C.stacks.push(new Error().stack.split('\n').slice(2, 7).join(' <- ')); }
            return st.call(this, when, ...rest);
        };
    });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000 });
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: 120000 }); await page.evaluate(() => document.getElementById('btn-play').click());      // (round 28: a small window cuts the title screen)
    await page.waitForFunction(() => window.__NH.state === 'playing' && window.__NH.vehicle, null, { timeout: 180000 });
    result.context = await page.evaluate(async () => {
        const g = window.__NH, A = g.audio;
        g.noDraw = true;
        A.resume(); A.setMuted(false);
        A.setQuality('high');
        if (A.station < 0) A.station = 0;
        // drive along the road, steering at a point 25 m ahead
        const poll = g.input.poll.bind(g.input);
        g.input.poll = () => {
            poll();
            const v = g.vehicle; if (!v || g.state !== 'playing' || !v.pos) return;
            const s = g.input.state, f = v.forward ? v.forward(new v.pos.constructor()) : null;
            const near = g.world.plan.nearestRoad(v.pos.x, v.pos.z, 200);
            let steer = 0;
            if (near && f) {
                const e = near.edge, P = g.world.plan.nodes[e.a], Q = g.world.plan.nodes[e.b];
                let dx = Q.x - P.x, dz = Q.z - P.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
                if (dx * f.x + dz * f.z < 0) { dx = -dx; dz = -dz; }
                const t = ((v.pos.x - P.x) * (Q.x - P.x) + (v.pos.z - P.z) * (Q.z - P.z)) / (l * l);
                const px = P.x + (Q.x - P.x) * t + dx * 25, pz = P.z + (Q.z - P.z) * t + dz * 25;
                steer = Math.max(-1, Math.min(1, -(f.x * (pz - v.pos.z) - f.z * (px - v.pos.x)) * 0.08));
            }
            s.throttle = v.speed < 18 ? 1 : 0.3; s.brake = 0; s.steer = steer; s.handbrake = 0;
        };
        // two taps: the end of the chain (gaps of the audio thread, clicks) and the radio's bus (holes)
        const code = `class Tap extends AudioWorkletProcessor {
            constructor(o) { super(); this.music = o.processorOptions.music; this.wall = 0; this.maxGap = 0; this.prev = 0; this.maxStep = 0; this.silent = 0; this.holes = 0; this.holeMax = 0; this.armed = false;
                this.port.onmessage = (e) => { if (e.data === 'arm') { this.armed = true; this.silent = 0; return; } if (e.data === 'disarm') { this.armed = false; this.silent = 0; return; }
                    this.port.postMessage({ maxGap: this.maxGap, maxStep: this.maxStep, holes: this.holes, holeMax: this.holeMax }); this.maxGap = 0; this.maxStep = 0; this.holes = 0; this.holeMax = 0; }; }
            process(inputs) {
                const x = inputs[0] && inputs[0][0], now = Date.now();
                if (this.wall) { const gap = now - this.wall; if (gap > this.maxGap) this.maxGap = gap; }
                this.wall = now;
                if (!x) return true;
                if (this.music) {
                    let peak = 0; for (let i = 0; i < x.length; i++) { const a = x[i] < 0 ? -x[i] : x[i]; if (a > peak) peak = a; }
                    if (this.armed && peak < 1e-4) this.silent += x.length;
                    else { if (this.silent > 0.12 * sampleRate) { this.holes++; const ms = 1000 * this.silent / sampleRate; if (ms > this.holeMax) this.holeMax = ms; } this.silent = 0; }
                } else { let p = this.prev; for (let i = 0; i < x.length; i++) { const d = Math.abs(x[i] - p); if (d > this.maxStep) this.maxStep = d; p = x[i]; } this.prev = p; }
                return true;
            }
        }
        registerProcessor('nh-stab-tap', Tap);`;
        await A.ctx.audioWorklet.addModule('data:text/javascript,' + encodeURIComponent(code));
        const mk = (music) => new AudioWorkletNode(A.ctx, 'nh-stab-tap', { numberOfInputs: 1, numberOfOutputs: 0, processorOptions: { music } });
        const outTap = mk(false), musTap = mk(true);
        A.clip.connect(outTap); A.music.connect(musTap);
        const ask = (t) => new Promise((res) => { t.port.onmessage = (e) => res(e.data); t.port.postMessage('read'); });
        window.__read = async () => { const a = await ask(outTap), b = await ask(musTap); return { ...a, holes: b.holes, holeMax: b.holeMax }; };
        window.__arm = (on) => musTap.port.postMessage(on ? 'arm' : 'disarm');
        // main-thread time of the sound's update
        const W = window.__W = { mode: 'drive', heavy: false, next: 0, frames: 0, audioMs: 0, audioMax: 0, playingMax: 0, voicesMax: 0, long: 0 };
        const upd = A.update.bind(A);
        A.update = (dt, game) => { const t = performance.now(); upd(dt, game); const ms = performance.now() - t; W.audioMs += ms; if (ms > W.audioMax) W.audioMax = ms; };
        const busy = (ms) => { const t = performance.now(); while (performance.now() - t < ms) { /* busy */ } };
        const frame = g.frame.bind(g);
        g.frame = (stamp) => {
            frame(stamp);
            W.frames++;
            if (A.playing > W.playingMax) W.playingMax = A.playing; if ((A.placedPlaying || 0) > (W.placedMax || 0)) W.placedMax = A.placedPlaying;
            const c = A.space.census(); if (c.shots + c.emitters > W.voicesMax) W.voicesMax = c.shots + c.emitters;
            const now = performance.now();
            if (W.mode === 'slow') busy(40);
            else if (W.mode === 'long' && now > W.next) { if (W.next) { busy(300); W.long++; } W.next = performance.now() + 2000; }
        };
        // the heavy scene
        const Wp = g.weapons, P = () => g.playerPos();
        const around = (r0, r1) => { const p = P(), a = Math.random() * 6.283, r = r0 + Math.random() * (r1 - r0); return { x: p.x + Math.cos(a) * r, y: p.y + 1.4, z: p.z + Math.sin(a) * r }; };
        let k = 0;
        setInterval(() => {
            if (!W.heavy || g.state !== 'playing') return;
            k++;
            if (g.police && g.police.wanted < 3 && k % 20 === 1) g.police.crime('shootcop', P());
            if (Wp && Wp.sound) W.shots = (W.shots || 0) + 1, Wp.sound.at(around(15, 120)).shot(k % 3 ? 'pistol' : 'rifle', false, 1);
            if (k % 3 === 1) A.at(around(10, 60)).glass(1);
            if (k % 8 === 4) A.at(around(30, 140)).explosion(1);
            if (k % 4 === 2) A.voice('scream', ...Object.values(around(10, 50)));
            if (k % 3 === 0 && g.traffic) { const p = around(10, 80); g.traffic.honks.push({ x: p.x, z: p.z }); }
            if (k % 20 === 10) for (let i = 0; i < 40; i++) {
                const p = around(5, 150), w = i % 4;
                if (w === 0 && Wp && Wp.sound) Wp.sound.at(p).shot('pistol', false, 1); else if (w === 1) A.at(p).impact(14, false); else if (w === 2) A.at(p).glass(0.8); else A.at(p).knock(60);
            }
        }, 400);
        const pb = A.ctx.playbackStats;
        return { sampleRate: A.ctx.sampleRate, baseLatencyMs: Math.round((A.ctx.baseLatency || 0) * 1000), latencyHint: A.latencyHint || 'interactive (default)', playbackStats: !!pb, engine: A.vehicle && A.vehicle.engine ? A.vehicle.engine.mode : '?' };
    });
    log('context', JSON.stringify(result.context));
    // a few seconds for the radio and the engine to start
    await page.waitForTimeout(6000);
    for (const mode of ['drive', 'heavy', 'long', 'slow']) {
        await page.evaluate(async (m) => {
            const W = window.__W, A = window.__NH.audio, C = window.__st;
            W.mode = m; W.heavy = m !== 'drive'; W.next = 0; W.frames = 0; W.audioMs = 0; W.audioMax = 0; W.playingMax = 0; W.placedMax = 0; W.voicesMax = 0; W.long = 0;
            W.t0 = performance.now(); W.c0 = { ...C }; C.lateMax = 0; W.n0 = A.stats.created;
            const pb = A.ctx.playbackStats; W.pb0 = pb ? { e: pb.underrunEvents, d: pb.underrunDuration, t: pb.totalDuration } : null;
            if (A.station < 0) A.station = 0;
            await window.__read();
            window.__arm(true);
        }, mode);
        await page.waitForTimeout(secs * 1000);
        const r = await page.evaluate(async () => {
            const W = window.__W, A = window.__NH.audio, C = window.__st, g = window.__NH, s = (performance.now() - W.t0) / 1000;
            window.__arm(false);
            const tap = await window.__read();
            const pb = A.ctx.playbackStats;
            return {
                seconds: Math.round(s), frames: W.frames, longFrames: W.long,
                underrunEvents: pb && W.pb0 ? pb.underrunEvents - W.pb0.e : null,
                underrunMs: pb && W.pb0 ? Math.round((pb.underrunDuration - W.pb0.d) * 1000) : null,
                threadGapMs: tap.maxGap, clickMax: Math.round(tap.maxStep * 1000) / 1000,
                musicHoles: tap.holes, musicHoleMaxMs: Math.round(tap.holeMax),
                lateStarts: C.late - W.c0.late, lateMaxMs: Math.round(C.lateMax * 1000), starts: C.starts - W.c0.starts,
                playingMax: W.playingMax, placedMax: W.placedMax || 0, capped: A.space.stats.capped || 0, strain: A.strain || 0, voicesMax: W.voicesMax, voicesSize: A.space.size,
                audioMsAvg: Math.round(W.audioMs / Math.max(1, W.frames) * 100) / 100, audioMsMax: Math.round(W.audioMax * 10) / 10,
                lateStacks: (C.stacks || []).splice(0), nodesPerSecond: Math.round((A.stats.created - W.n0) / s), station: A.station, state: A.ctx.state, wanted: g.police ? g.police.wanted : 0,
            };
        });
        result.phases[mode] = r;
        log(mode, JSON.stringify(r));
    }
} catch (e) {
    problems.push(`test step failed: ${e.message}`);
} finally {
    await browser.close();
    clearTimeout(deadline);
}
fs.mkdirSync(path.join(here, 'audio'), { recursive: true });
fs.writeFileSync(path.join(here, 'audio', process.env.NH_OUT || 'stability.json'), JSON.stringify(result, null, 1));
for (const [m, r] of Object.entries(result.phases)) {
    if (r.state !== 'running') problems.push(`${m}: the audio context is ${r.state}`);
    if (r.musicHoleMaxMs > 250) problems.push(`${m}: the radio went silent for ${r.musicHoleMaxMs} ms (${r.musicHoles} holes over 120 ms)`);
    if (r.lateMaxMs > 60) problems.push(`${m}: sources started up to ${r.lateMaxMs} ms late (${r.lateStarts})`);
    if (r.voicesMax > r.voicesSize) problems.push(`${m}: ${r.voicesMax} spatial voices busy, above the pool's ${r.voicesSize}`);
    if (r.playingMax > 400) problems.push(`${m}: ${r.playingMax} short-lived sources at once`);
    if (r.audioMsAvg > 12) problems.push(`${m}: the sound's update takes ${r.audioMsAvg} ms a frame`);
}
if (!Object.keys(result.phases).length) problems.push('no phase measured');
if (problems.length && !process.env.NH_NO_FAIL) { console.error('[stability] FAILED'); for (const p of problems) console.error('  - ' + p); process.exit(1); }
if (problems.length) { console.error('[stability] problems (not failing, NH_NO_FAIL)'); for (const p of problems) console.error('  - ' + p); }
log('done');
