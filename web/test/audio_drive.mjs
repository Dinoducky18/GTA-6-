// The sound's node budget over a busy drive: the game drives itself through the city
// with the police after it (sirens), traffic about, and every few seconds gunfire,
// glass, an explosion, a scream, horns, as many as forty sounds started in one frame now
// and then. Every ten seconds it reads the audio's own counters (audio.stats: nodes made,
// short-lived sources playing; audio.space: voices busy, dropped, taken) and at the end
// says whether anything grew without bound.
//
//   node web/test/audio_drive.mjs [seconds=300] [quality=high]
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html node web/test/audio_drive.mjs 60
//
// Nothing is drawn (the game's noDraw); what is measured is the audio graph, which runs
// in real time in the browser's audio thread (nobody hears it). Writes
// web/test/audio/drive.json. Fails on a page error, a context that is not running, a
// voice pool above its size, or short-lived sources that pile up.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const full = path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator.html');
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : fs.existsSync(full) ? full : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs first`); process.exit(2); }
const seconds = +process.argv[2] || 300, quality = process.argv[3] || 'high';
const log = (...a) => console.log('[drive]', ...a);
const problems = [];

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const deadline = setTimeout(() => { console.error('[drive] timed out'); process.exit(3); }, (seconds + 600) * 1000);
let out = null;
try {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    await page.addInitScript((q) => {
        window.__tier = q;
        try { localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: q, resScale: 0.4, autoRes: false, softBody: false, traffic: 1, people: 1, manual: { quality: true, resScale: true }, weather: 'clear', volume: 0.8, music: 0.5 })); } catch (e) { /* the game copes */ }
    }, quality);
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 600000 });
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: 120000 }); await page.evaluate(() => document.getElementById('btn-play').click());      // (round 28: a small window cuts the title screen)
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    await page.evaluate(() => {
        const g = window.__NH;
        g.noDraw = true;
        g.audio.resume(); g.audio.setMuted(false);
        // (the voice pool's tier by name: this machine draws on Low, the sound need not)
        g.audio.setQuality(window.__tier);
        if (g.audio.station < 0) g.audio.station = 0;
        // the game drives itself: along the road, steering at a point 25 m ahead on it
        const poll = g.input.poll.bind(g.input);
        g.input.poll = () => {
            poll();
            const v = g.vehicle; if (!v || g.state !== 'playing' || !v.pos) return;
            const st = g.input.state, f = v.forward ? v.forward(new v.pos.constructor()) : null;
            const near = g.world.plan.nearestRoad(v.pos.x, v.pos.z, 200);
            let steer = 0;
            if (near && f) {
                const e = near.edge, A = g.world.plan.nodes[e.a], B = g.world.plan.nodes[e.b];
                let dx = B.x - A.x, dz = B.z - A.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
                if (dx * f.x + dz * f.z < 0) { dx = -dx; dz = -dz; }
                const t = ((v.pos.x - A.x) * (B.x - A.x) + (v.pos.z - A.z) * (B.z - A.z)) / (l * l);
                const px = A.x + (B.x - A.x) * t + dx * 25, pz = A.z + (B.z - A.z) * t + dz * 25;
                const cross = f.x * (pz - v.pos.z) - f.z * (px - v.pos.x);
                steer = Math.max(-1, Math.min(1, -cross * 0.08));
            }
            // stuck (against a wall, boxed in by the police): back off for a moment
            const now = performance.now();
            if (Math.abs(v.speed) > 1.5 || g.__backUntil > now) g.__still = now;
            if (now - (g.__still || now) > 5000) {
                g.__backUntil = now + 1800; g.__still = now; g.__stuck = (g.__stuck || 0) + 1;
                // stuck again and again: set it down on the road 30 m on
                if (g.__stuck % 3 === 0 && near) {
                    const e = near.edge, A = g.world.plan.nodes[e.a], B = g.world.plan.nodes[e.b];
                    const l = Math.hypot(B.x - A.x, B.z - A.z) || 1, ux = (B.x - A.x) / l, uz = (B.z - A.z) / l;
                    const t = Math.max(0, Math.min(l, (v.pos.x - A.x) * ux + (v.pos.z - A.z) * uz + 30));
                    const x = A.x + ux * t, z = A.z + uz * t;
                    v.place(x, g.world.groundAt(x, z, 500) + 0.6, z, Math.atan2(ux, uz));
                    g.__backUntil = 0; g.__teleports = (g.__teleports || 0) + 1;
                }
            }
            if (g.__backUntil > now) { st.throttle = 0; st.brake = 1; st.steer = -steer; st.handbrake = 0; return; }
            st.throttle = v.speed < 22 ? 1 : 0.3; st.brake = 0; st.steer = steer; st.handbrake = 0;
        };
        // busy: the police after the player, and things happening round about
        const W = g.weapons, A = g.audio, P = () => g.playerPos();
        const around = (r0, r1) => { const p = P(), a = Math.random() * 6.283, r = r0 + Math.random() * (r1 - r0); return { x: p.x + Math.cos(a) * r, y: p.y + 1.4, z: p.z + Math.sin(a) * r }; };
        window.__busy = { samples: [], storms: [], t0: performance.now() };
        const B = window.__busy;
        let k = 0;
        B.timer = setInterval(() => {
            if (g.state !== 'playing') return;
            k++;
            if (g.police && g.police.wanted < 2 && k % 40 === 1) g.police.crime('shootcop', P());
            if (k % 4 === 0 && W) W.sound.at(around(20, 120)).shot(Math.random() < 0.5 ? 'pistol' : 'rifle', false, 1);
            if (k % 10 === 3) A.at(around(10, 60)).glass(1);
            if (k % 25 === 7) A.at(around(40, 160)).explosion(1);
            if (k % 12 === 5) A.voice('scream', ...Object.values(around(10, 50)));
            if (k % 6 === 2 && g.traffic) { const p = around(10, 80); g.traffic.honks.push({ x: p.x, z: p.z }); }
            if (k % 60 === 30) {
                // forty sounds at once: how long the main thread is busy starting them
                const t = performance.now();
                for (let i = 0; i < 40; i++) {
                    const p = around(5, 150), w = i % 4;
                    if (w === 0) W.sound.at(p).shot('pistol', false, 1); else if (w === 1) A.at(p).impact(14, false); else if (w === 2) A.at(p).glass(0.8); else A.at(p).knock(60);
                }
                B.storms.push({ ms: performance.now() - t, playing: A.playing });
            }
        }, 500);
        B.sample = () => {
            const s = A.stats, sp = A.space, c = sp.census();
            B.samples.push({ t: Math.round((performance.now() - B.t0) / 1000), created: s.created, playing: A.playing, peakPlaying: s.peakPlaying, busy: c.shots + c.emitters, shots: c.shots, emitters: c.emitters, hrtf: c.hrtf, size: c.size, maxBusy: sp.stats.maxBusy, dropped: sp.stats.dropped, stolen: sp.stats.stolen, shared: sp.stats.shared, asked: sp.stats.shots, state: A.ctx.state, clock: A.ctx.currentTime, wanted: g.police ? g.police.wanted : 0, speed: g.vehicle ? Math.round(g.vehicle.speed) : 0, space: A.spaces.name, frames: g.stats.frames, teleports: g.__teleports || 0, byType: { ...s.byType } });
        };
    });
    const t0 = Date.now();
    while (Date.now() - t0 < seconds * 1000) {
        await page.waitForTimeout(10000);
        await page.evaluate(() => window.__busy.sample());
        const last = await page.evaluate(() => window.__busy.samples[window.__busy.samples.length - 1]);
        log(`${last.t} s: ${last.created} nodes made, ${last.playing} short-lived sources playing, voices ${last.busy}/${last.size} (${last.hrtf} HRTF, ${last.emitters} emitters), dropped ${last.dropped}, taken ${last.stolen}, police ${last.wanted}, ${last.speed} m/s, ${last.space}, ${last.state}`);
    }
    out = await page.evaluate(() => { clearInterval(window.__busy.timer); return { samples: window.__busy.samples, storms: window.__busy.storms }; });
} catch (e) {
    problems.push(`test step failed: ${e.message}`);
} finally {
    await browser.close();
    clearTimeout(deadline);
}

if (out && out.samples.length) {
    const S = out.samples, first = S[0], last = S[S.length - 1];
    const maxPlaying = Math.max(...S.map((s) => s.playing)), maxBusy = Math.max(...S.map((s) => s.maxBusy));
    const half = S.slice(Math.floor(S.length / 2));
    const early = S.slice(0, Math.ceil(S.length / 2));
    const avg = (a) => a.reduce((x, s) => x + s.playing, 0) / a.length;
    const rate = (last.created - first.created) / Math.max(1, last.t - first.t);
    const storm = out.storms.length ? Math.max(...out.storms.map((s) => s.ms)) : 0;
    const summary = {
        seconds: last.t, quality, samples: S.length,
        nodesMadeTotal: last.created, nodesMadePerSecond: Math.round(rate),
        shortLivedPlaying: { max: maxPlaying, end: last.playing, avgFirstHalf: Math.round(avg(early)), avgSecondHalf: Math.round(avg(half)) },
        voices: { size: last.size, maxBusy, hrtfAtEnd: last.hrtf, asked: last.asked, dropped: last.dropped, stolen: last.stolen, shared: last.shared },
        fortyAtOnce: { times: out.storms.length, medianMs: out.storms.length ? Math.round(out.storms.map((s) => s.ms).sort((a, b) => a - b)[out.storms.length >> 1] * 10) / 10 : 0, worstMs: Math.round(storm * 10) / 10 },
        drive: { movingShare: Math.round(100 * S.filter((s) => Math.abs(s.speed) > 2).length / S.length) + " %", setDownOnTheRoad: last.teleports, gameFrames: last.frames },
        context: last.state,
    };
    fs.mkdirSync(path.join(here, 'audio'), { recursive: true });
    fs.writeFileSync(path.join(here, 'audio', 'drive.json'), JSON.stringify({ summary, samples: S, storms: out.storms }, null, 1));
    log('summary', JSON.stringify(summary));
    if (last.state !== 'running') problems.push(`the audio context is ${last.state}`);
    if (maxBusy > last.size) problems.push(`voices busy ${maxBusy} above the pool's ${last.size}`);
    // short-lived sources come and go: what plays at the end is about what played early on
    if (avg(half) > 2 * avg(early) + 50 || maxPlaying > 1500) problems.push(`short-lived sources pile up: ${Math.round(avg(early))} then ${Math.round(avg(half))}, at most ${maxPlaying}`);
} else problems.push('no samples');
if (problems.length) { console.error('[drive] FAILED'); for (const p of problems) console.error('  - ' + p); process.exit(1); }
log('passed');
