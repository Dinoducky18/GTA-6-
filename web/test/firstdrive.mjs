// Round 18: the first minute of driving ("the game is not smooth when you first load in and drive
// the car"). From the click on Play, the game drives itself along the road with the radio on for
// `secs` seconds of game time, drawn at a small size; then the same again once everything is warm.
// For each phase: frames, the heaviest frames' script time and the parts that made them
// (core/perf.js), parts over 12 ms, frames over 50 ms of script, and new shader programs.
//
//   NH_HTML=<file> timeout 2400 node web/test/firstdrive.mjs [secs=60] [--quality low]
//
// Writes web/test/audio/../firstdrive.json (web/test/firstdrive.json). Exits 1 on a page error.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';
import { lows, lowsText } from './lib/lows.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const secs = +(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 60);
const quality = arg('quality', 'low');
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
const out = { html: path.basename(html), secs, quality, phases: {} };
try {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    page.on('pageerror', (e) => { console.error('[firstdrive] page error', e.message); code = 1; });
    await page.addInitScript(SEED, seedFor(quality, { resScale: 0.4 }));
    await page.goto(process.env.NH_URL || pathToFileURL(html).href);      // (round 26: NH_URL, the HD edition served over http with its files and a pack: web/test/r26pack_perf.mjs)
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    // the frames from the click on: their script time, by the game's own clock
    await page.evaluate(() => {
        const g = window.__NH, F = window.__fd = { list: [] };
        const frame = g.frame.bind(g);
        g.frame = (stamp) => { const t = performance.now(); frame(stamp); if (g.state === 'playing') F.list.push(performance.now() - t); };
    });
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: 120000 }); await page.evaluate(() => document.getElementById('btn-play').click());     // (round 23: the title screen is taller than this small window)
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    const ev = (fn, a) => page.evaluate(fn, a);
    await ev(() => {
        const g = window.__NH, A = g.audio;
        g.perf.reset(); window.__p0 = g.renderer.info.programs ? g.renderer.info.programs.length : 0;
        if (A) { A.resume(); A.setMuted(false); if (A.station < 0) A.station = 0; }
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
            s.throttle = v.speed < 20 ? 1 : 0.3; s.brake = 0; s.steer = steer; s.handbrake = 0;
        };
    });
    const gameWait = (s) => ev((s) => new Promise((res) => { const g = window.__NH, t0 = g.realTime; const iv = setInterval(() => { if (g.realTime - t0 >= s) { clearInterval(iv); res(); } }, 100); }), s);
    for (const name of ['first drive', 'warm drive']) {
        if (name !== 'first drive') await ev(() => { const g = window.__NH; g.perf.reset(); window.__fd.list.length = 0; window.__p0 = g.renderer.info.programs ? g.renderer.info.programs.length : 0; });
        await gameWait(secs);
        const r = await ev(() => {
            const g = window.__NH, s = g.perf.summary(), L = window.__fd.list.slice().sort((a, b) => b - a);
            return {
                frames: window.__fd.list.length, programs: (g.renderer.info.programs ? g.renderer.info.programs.length : 0) - window.__p0,
                over50: L.filter((x) => x > 50).length, over100: L.filter((x) => x > 100).length, worst: L.slice(0, 5).map((x) => Math.round(x)),
                median: Math.round(L[L.length >> 1] || 0),
                heavy: s.heavy.slice(0, 6).map((h) => `${h.script.toFixed(0)} ms: ${h.parts.map((p) => `${p[0]} ${p[1].toFixed(0)}`).join(', ')}${h.note ? ' | ' + h.note : ''}`),
                over12: s.parts.filter((p) => p.over12 > 0).map((p) => `${p.name} x${p.over12} (worst ${p.max.toFixed(0)})`).join(', '),
                speed: g.vehicle ? Math.round(g.vehicle.speed) : 0, list: window.__fd.list.slice(),
            };
        });
        // (round 25) average, 1 % and 0.1 % lows of the frame's time on the main thread
        r.lows = lows(r.list); delete r.list;
        out.phases[name] = r;
        console.log(`[firstdrive] ${name} lows: ${lowsText(r.lows)}`);
        console.log(`[firstdrive] ${name}: ${r.frames} frames, median ${r.median} ms, over 50 ms ${r.over50}, over 100 ms ${r.over100}, worst ${r.worst.join(' ')}, ${r.programs} new shader programs`);
        console.log(`  parts over 12 ms: ${r.over12 || 'none'}`);
        for (const h of r.heavy) console.log(`  ${h}`);
    }
    // (round 26) the HD edition's streamer and graphics memory, when the page has them
    out.hd = await page.evaluate(() => { const g = window.__NH; let gpu = null; try { gpu = g.gpuMem && g.gpuMem.report ? g.gpuMem.report() : null; } catch (e) { gpu = null; } return { hd: window.__NH_HD_report ? window.__NH_HD_report() : null, pack: window.__NH_HDPACK ? { on: !!window.__NH_HDPACK.on, version: window.__NH_HDPACK.version, sets: window.__NH_HDPACK.sets, read: window.__NH_HDPACK.read } : null, gpuMB: gpu && gpu.total ? Math.round(gpu.total / 1048576) : null, textures: g.renderer.info.memory.textures }; }).catch(() => null);
    if (out.hd && out.hd.hd) console.log(`[r26] HD streamer: ${JSON.stringify({ resident: out.hd.hd.resident, loads: out.hd.hd.loads, slotGpuMB: out.hd.hd.slotGpuMB, maxStepMs: out.hd.hd.maxStepMs, maxUploadMs: out.hd.hd.maxUploadMs, packEncodes: out.hd.hd.packEncodes, packEncodeMs: out.hd.hd.packEncodeMs, held: out.hd.hd.heldUploads, gpuMB: out.hd.gpuMB })}`);
} catch (e) { console.error('[firstdrive] failed', e.message); code = 1; }
finally { await browser.close(); }
fs.writeFileSync(path.join(here, process.env.NH_OUT || 'firstdrive.json'), JSON.stringify(out, null, 1));
process.exit(code);
