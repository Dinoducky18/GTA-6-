// Round 19 (surfaces): the same six views, before and after, for the report.
//
//   NH_HTML=<file> node web/test/r19shots.mjs --quality medium --out <dir> [--prefix after] [--w 960 --h 540] [--views street,wall,road,car,crowd,park]
//
// Views (found from the game's own data, the same on every run of the same build):
//   street  eye height on a pavement of Downtown, a tall building beside, looking along the street
//   wall    eye height a few metres from the longest wall near Downtown, looking along it
//   road    eye height over a long straight road, looking down it at a low angle
//   car     the player's car from four metres
//   crowd   the densest group of people on foot near the street view
//   park    the edge of the central park, looking in
//   wetwall the wall view in the rain (walls soaked)
// The clock is held at 14:30 and nothing moves (time scale ~0). Exit 1 on a page or shader error.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-Light.html'));
const quality = arg('quality', 'medium'), out = arg('out', path.join(here, 'shots', 'r19')), prefix = arg('prefix', 'shot');
const views = arg('views', 'street,wall,road,car,crowd,park').split(',');
const hour = +arg('hour', 14.5);      // (round 20: --hour 18.6 for golden hour)
fs.mkdirSync(out, { recursive: true });
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: Number(arg('w', 960)), height: Number(arg('h', 540)) } });
    page.on('pageerror', (e) => { console.error('[r19shots] page error', e.message); code = 1; });
    page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' && /shader|program|webgl/i.test(t)) { console.error('[r19shots] console', t.slice(0, 1500)); code = 1; } });
    await page.addInitScript(SEED, seedFor(quality, { resScale: 1 }));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    await page.addStyleTag({ content: '#app > :not(#view) { display: none !important; }' });
    await page.evaluate((hour) => { const g = window.__NH, w = g.world.weather; g.timeScale = 0.0001; g.hour = hour; if (w && w.set) { w.setting = 'clear'; w.set('clear', true); w.wet = 0; } }, hour);
    const frames = (n, capMs) => page.evaluate(([n2, cap]) => new Promise((res) => { const g = window.__NH, f0 = g.stats.frames, t0 = performance.now(); const tick = () => (g.stats.frames - f0 >= n2 || performance.now() - t0 > cap ? res() : setTimeout(tick, 200)); tick(); }), [n, capMs]);
    await frames(6, 60000);
    for (const v of views) {
        const cam = await page.evaluate((name0) => {
            const g = window.__NH, plan = g.world.plan, city = g.world.city, w = g.world.weather;
            // (wetwall: the wall view in the rain, the walls soaked)
            const name = name0 === 'wetwall' ? 'wall' : name0;
            if (w && w.set) { if (name0 === 'wetwall') { w.setting = 'rain'; w.set('rain', true); w.wet = 1; } else if (w.setting !== 'clear') { w.setting = 'clear'; w.set('clear', true); w.wet = 0; } }
            const D = { x: -100, z: 750 };
            const H = (x, z) => plan.heightAt(x, z);
            const look = (x, y, z, tx, ty, tz) => ({ x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)) });
            const boxes = [];
            for (const ch of city.live.values()) for (const b of ch.boxes || []) if (!b.rot) boxes.push(b);
            const near = (p, r) => boxes.filter((b) => Math.hypot(b.x - p.x, b.z - p.z) < r);
            // a point on the face of box b (face f: 0 +x, 1 -x, 2 +z, 3 -z), out metres from it, at a share t along it
            const face = (b, f, out2, t) => {
                const ax = f < 2 ? (f === 0 ? 1 : -1) : 0, az = f >= 2 ? (f === 2 ? 1 : -1) : 0, len = ax ? b.d : b.w;
                return { x: b.x + ax * (b.w / 2 + out2) + (ax ? 0 : (t - 0.5) * len), z: b.z + az * (b.d / 2 + out2) + (ax ? (t - 0.5) * len : 0), ax, az, len };
            };
            // the face of b that looks towards open ground (nothing built within 8 m in front of it)
            const openFace = (b) => { for (const f of [0, 1, 2, 3]) { const p = face(b, f, 8, 0.5); if (!boxes.some((o) => o !== b && Math.abs(p.x - o.x) < o.w / 2 + 1 && Math.abs(p.z - o.z) < o.d / 2 + 1)) return f; } return 0; };
            if (name === 'street') {
                const b = near(D, 260).filter((q) => q.h > 25).sort((a, c) => Math.hypot(a.x - D.x, a.z - D.z) - Math.hypot(c.x - D.x, c.z - D.z))[0] || boxes[0];
                const f = openFace(b), p = face(b, f, 3.2, 0.15), q = face(b, f, 7, 0.95), y = H(p.x, p.z) + 1.7;
                return look(p.x, y, p.z, q.x, y + 1.2, q.z);
            }
            if (name === 'wall') {
                const b = near(D, 320).filter((q) => q.h > 6 && !(q.flags & 1)).sort((a, c) => Math.max(c.w, c.d) - Math.max(a.w, a.d))[0] || boxes[0];
                const f = b.w > b.d ? (openFace(b) >= 2 ? openFace(b) : 2) : (openFace(b) < 2 ? openFace(b) : 0);
                const p = face(b, f, 2.2, 0.05), q = face(b, f, 1.2, 0.7), y = H(p.x, p.z) + 1.7;
                return look(p.x, y, p.z, q.x, y + 0.3, q.z);
            }
            if (name === 'road') {
                // (the longest straight road within 450 m of Downtown's centre: the camera stays where the world is loaded)
                const e = plan.edges.filter((q) => !q.bridge).map((q) => ({ q, A: plan.nodes[q.a], B: plan.nodes[q.b] }))
                    .filter((o) => Math.hypot(o.A.x - D.x, o.A.z - D.z) < 450).sort((a, c) => c.q.len - a.q.len)[0];
                const dx = (e.B.x - e.A.x) / e.q.len, dz = (e.B.z - e.A.z) / e.q.len, x = e.A.x + dx * 8 - dz * 1.5, z = e.A.z + dz * 8 + dx * 1.5, y = H(x, z) + 1.5;
                return look(x, y, z, x + dx * 40 + dz * 6, y - 1.4, z + dz * 40 - dx * 6);
            }
            if (name === 'car') {
                const v = g.vehicle || (g.vehicles || [])[0];
                const p = v.group.position, yaw = v.group.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw);
                const x = p.x + fx * 3.2 + fz * 2.6, z = p.z + fz * 3.2 - fx * 2.6;
                return look(x, p.y + 1.25, z, p.x, p.y + 0.55, p.z);
            }
            if (name === 'crowd') {
                const L = (g.peds && g.peds.list || []).filter((p) => p.mode !== 'dead');
                let best = null, bn = -1;
                for (const p of L) { const n = L.filter((o) => Math.hypot(o.x - p.x, o.z - p.z) < 14).length; if (n > bn) { bn = n; best = p; } }
                if (!best) return null;
                const x = best.x + 6, z = best.z + 4, y = H(x, z) + 1.7;
                return { ...look(x, y, z, best.x, y - 0.4, best.z), n: bn };
            }
            if (name === 'park') {
                const x = -198 + 92, z = 370 + 12, y = H(x, z) + 1.7;
                return look(x, y, z, -198, y - 0.8, 370);
            }
            return null;
        }, v);
        if (!cam) { console.log(`[r19shots] ${v}: no view`); continue; }
        await page.evaluate((c) => { window.__NH.debugCam = c; }, cam);
        await frames(10, 240000);
        const file = path.join(out, `${prefix}_${quality}_${v}.jpg`);
        await page.screenshot({ path: file, type: 'jpeg', quality: 82 });
        const info = await page.evaluate(() => { const i = window.__NH.renderer.info; return { calls: i.render.calls, tris: i.render.triangles }; });
        console.log(`[r19shots] ${v} -> ${path.basename(file)} at ${cam.x.toFixed(0)},${cam.y.toFixed(0)},${cam.z.toFixed(0)}${cam.n ? ` (${cam.n} people)` : ''}: ${info.calls} draw calls, ${Math.round(info.tris / 1000)}k triangles`);
    }
} catch (e) { console.error('[r19shots] failed', e); code = 1; }
await browser.close();
process.exit(code);
