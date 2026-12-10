// (round 25) What the longest frames of the first minute of driving are made of: for every frame of play its whole time,
// its parts (core/perf.js), whether a collection ran in it (the heap fell), and what the renderer gained in it (textures,
// geometries, programs). Prints the 15 longest frames.
//   NH_HTML=<file> timeout 2400 node web/test/r26matprobe.mjs [secs=40] [--quality high]
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const secs = +(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 40);
const quality = arg('quality', 'high');
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] });
try {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    page.on('pageerror', (e) => console.error('[hitch] page error', e.message));
    await page.addInitScript(SEED, seedFor(quality, { resScale: 0.4 }));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => {
        const g = window.__NH, P = g.perf, H = window.__h = { rows: [] };
        const pf = P.frame.bind(P);
        P.frame = (interval, script, renderer, playing) => { H.parts = []; for (let i = 0; i < P.names.length; i++) if (P.cur[i] > 2) H.parts.push([P.names[i], +P.cur[i].toFixed(1)]); return pf(interval, script, renderer, playing); };
        const frame = g.frame.bind(g);
        g.frame = (stamp) => {
            const i = g.renderer.info, m0 = performance.memory.usedJSHeapSize, tx = i.memory.textures, ge = i.memory.geometries, pr = i.programs ? i.programs.length : 0;
            H.parts = null;
            const t = performance.now(); frame(stamp); const ms = performance.now() - t;
            if (g.state !== 'playing') return;
            const m1 = performance.memory.usedJSHeapSize;
            H.rows.push({ ms: +ms.toFixed(1), gc: m1 < m0 - 262144 ? +((m0 - m1) / 1048576).toFixed(1) : 0, tex: i.memory.textures - tx, geo: i.memory.geometries - ge, prog: (i.programs ? i.programs.length : 0) - pr, parts: H.parts ? H.parts.sort((a, b) => b[1] - a[1]).slice(0, 6) : [], speed: g.vehicle ? Math.round(g.vehicle.speed) : 0 });
        };
    });
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: 120000 }); await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    await page.evaluate(() => {
        const g = window.__NH; const poll = g.input.poll.bind(g.input);
        g.input.poll = () => { poll(); const v = g.vehicle; if (!v || !v.pos) return; const s = g.input.state, f = v.forward ? v.forward(new v.pos.constructor()) : null, near = g.world.plan.nearestRoad(v.pos.x, v.pos.z, 200); let steer = 0;
            if (near && f) { const e = near.edge, P = g.world.plan.nodes[e.a], Q = g.world.plan.nodes[e.b]; let dx = Q.x - P.x, dz = Q.z - P.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; if (dx * f.x + dz * f.z < 0) { dx = -dx; dz = -dz; } const t = ((v.pos.x - P.x) * (Q.x - P.x) + (v.pos.z - P.z) * (Q.z - P.z)) / (l * l); const px = P.x + (Q.x - P.x) * t + dx * 25, pz = P.z + (Q.z - P.z) * t + dz * 25; steer = Math.max(-1, Math.min(1, -(f.x * (pz - v.pos.z) - f.z * (px - v.pos.x)) * 0.08)); }
            s.throttle = v.speed < 20 ? 1 : 0.3; s.brake = 0; s.steer = steer; s.handbrake = 0; };
    });
    await page.evaluate(() => {
        const g = window.__NH, H = window.__mp = { set: {}, lightChanges: 0, frames: 0 };
        let anyMat = null; g.scene.traverse((o) => { if (!anyMat && o.material && !Array.isArray(o.material)) anyMat = o.material; });
        let proto = Object.getPrototypeOf(anyMat); while (proto && !Object.getOwnPropertyDescriptor(proto, 'needsUpdate')) proto = Object.getPrototypeOf(proto);
        const d = Object.getOwnPropertyDescriptor(proto, 'needsUpdate');
        Object.defineProperty(proto, 'needsUpdate', { configurable: true, set(v) { if (v) { const st = (new Error().stack || '').split('\n').slice(2, 12).map((l) => l.trim().replace(/^at /, '').replace(/\(.*:(\d+):\d+\)/, ':$1')).join(' < '); const k = `${this.type}/${this.name || '-'} @ ${st}`; H.set[k] = (H.set[k] || 0) + 1; } d.set.call(this, v); } });
        let lastHash = '';
        const frame = g.frame.bind(g);
        g.frame = (stamp) => { frame(stamp); if (g.state !== 'playing') return; H.frames++; let n = 0, sh = 0; g.scene.traverseVisible((o) => { if (o.isLight) { n++; if (o.castShadow) sh++; } }); const h = n + '/' + sh; if (h !== lastHash) { H.lightChanges++; lastHash = h; } H.lastLights = h; };
    });
    await page.evaluate((s) => new Promise((res) => { const g = window.__NH, t0 = g.realTime; const iv = setInterval(() => { if (g.realTime - t0 >= s) { clearInterval(iv); res(); } }, 100); }), secs);
    const list = await page.evaluate(() => { const out = {}; window.__NH.scene.traverseVisible((o) => { const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of ms) if (m.transparent && m.side === 2) { let n = [], q = o; while (q && n.length < 4) { n.push(q.name || q.type); q = q.parent; } const k = m.type + ' ' + (m.name || '-') + ' on ' + n.join(' < ') + ' op ' + m.opacity + ' dw ' + m.depthWrite; out[k] = (out[k] || 0) + 1; } }); return out; });
    for (const [k, v] of Object.entries(list)) console.log(`  [2side] ${v}x ${k}`);
    const r = await page.evaluate(() => window.__mp);
    console.log(`[matprobe] ${r.frames} frames, light set changed ${r.lightChanges} times (last ${r.lastLights})`);
    for (const [k, v] of Object.entries(r.set).sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`  ${v}  ${k}`);
} catch (e) { console.error('[matprobe] failed', e.message); }
await browser.close();
