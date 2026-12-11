// People HD (round 25): what the realistic people cost in the real game, before and after: Miami's Downtown, on foot,
// the camera at eye height along a street with a crowd round it (the nearest within a few metres), at High and Ultra.
// Every frame is 1/60 s of game time and every frame is drawn (software drawing is slow here: compare, do not read
// the milliseconds as a graphics card's).
//
//   NH_HTML=<page> node web/test/people_crowd_perf.mjs [--quality high] [--frames 160] [--warm 240] [--crowd 40] [--tag name] [--out file.json]
//
// The page is served over http (the HD edition's files beside it). Prints and writes: drawing time per frame (median,
// mean, 95th percentile) and the game's own script time, the graphics memory ledger (all, people's textures, People HD),
// the People HD pool (layers, who wears a 2048 px skin), how many people were drawn at each level, draw calls.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';
import { DRIVE } from './lib/drive.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator.html'));
const quality = arg('quality', 'high'), frames = +arg('frames', 160), crowd = +arg('crowd', 40), warmN = +arg('warm', 240), tag = arg('tag', path.basename(html));
const dir = path.dirname(html);
const server = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    const f = (u === '' ? [html] : [path.join(dir, 'hd', u), path.join(dir, u)]).find((c) => c.startsWith(dir) && fs.existsSync(c) && fs.statSync(c).isFile());
    if (!f) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.webp') ? 'image/webp' : 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info', '--js-flags=--max-old-space-size=4096'] });
const context = await browser.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
await context.addInitScript(SEED, seedFor(quality, { resScale: 0.6 }));
// (the same crowd every run: who is spawned, their looks and clothes come from Math.random, which is made repeatable
// here, so that a before and an after draw the same people; NH_SEED=0 leaves it as it is)
if (process.env.NH_SEED !== '0') await context.addInitScript((seed) => { let a = seed >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, +(process.env.NH_SEED || 2025));
const page = await context.newPage();
page.setDefaultNavigationTimeout(600000);
let code = 0;
page.on('pageerror', (e) => { console.error('[crowd] page error', e.message); code = 1; });
const out = { html: path.basename(html), tag, quality, frames, crowd };
try {
    await page.goto(url);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 250 });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 600000 });
    await page.addStyleTag({ content: '#app > :not(#view) { display: none !important; }' });
    out.ed = await page.evaluate(() => window.__NH_EDITION);
    await page.evaluate(() => { const g = window.__NH; g.timeScale = 0.0001; g.hour = 12.5; const w = g.world.weather; w.setting = 'clear'; if (w.set) w.set('clear', true); w.wet = 0; });
    // the place: a Downtown street; the camera on its pavement at eye height, looking along it; the crowd on that
    // pavement and the one across, standing about (the nearest few metres away), and whoever else the town has
    const at = await page.evaluate((n) => {
        const g = window.__NH, plan = g.world.plan, P = g.peds, nr = plan.nearestRoad(-60, 760, 2000);
        if (!nr) return null;
        const e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b], len = e.len;
        const yaw = Math.atan2(B.x - A.x, B.z - A.z), t0 = len * 0.12;
        const pv = { x: 0, y: 0, z: 0 };
        P.pave(e, 1, t0, pv);
        g.player.pos.set(pv.x, g.world.groundAt(pv.x, pv.z) + 1, pv.z);
        // (the game starts the player in a car, and the town's people are kept round the player, the car if driving:
        // the car is parked in the street beside the camera)
        const v = g.vehicle || g.ownCar;
        if (v && v.place) { const cx = A.x + (B.x - A.x) * (t0 / len), cz = A.z + (B.z - A.z) * (t0 / len); v.place(cx, g.world.groundAt(cx, cz), cz, yaw); if (v.vel) v.vel.set(0, 0, 0); }
        const y = g.world.groundAt(pv.x, pv.z) + 1.7;
        g.debugCam = { x: pv.x - Math.sin(yaw) * 0.5, y, z: pv.z - Math.cos(yaw) * 0.5, yaw, pitch: -0.06 };
        // (their looks from a sequence of their own, so that every run, before or after, has the same crowd whatever else
        // in the game draws random numbers)
        let ls = 77; P.lookRng = () => { ls = (ls * 16807) % 2147483647; return ls / 2147483647; };
        let made = 0;
        for (let i = 0; i < n; i++) {
            const t = t0 + 2.2 + i * 1.15 + (i % 3) * 0.3, side = i % 4 === 3 ? -1 : 1;
            if (t > len - 2) break;
            const p = P.spawnAt(e, side, t, i % 2 ? 1 : -1);
            if (!p) break;
            p.mode = 'idle'; p.idle = 1e6; p.speed = 0;
            made++;
        }
        return { x: Math.round(pv.x), z: Math.round(pv.z), made, len: Math.round(len) };
    }, crowd);
    out.at = at;
    if (!at) throw new Error('no street near Downtown');
    await page.evaluate(DRIVE);
    await page.evaluate(() => { const D = window.__D; D.fixedStep(60); D.record(1); D.stamps = []; D.onFrame = () => D.stamps.push(performance.now()); });
    await page.evaluate(async () => { const P = window.__NH_PBR; if (P && P.streamFinish) await P.streamFinish(); });
    // settle: People HD streamed, shaders made, the crowd in place (about 4 s of game time)
    const warm = Date.now();
    await page.waitForFunction(() => window.__NH.stats.frames > 0, null, { timeout: 60000 });
    const f0 = await page.evaluate(() => window.__NH.stats.frames);
    await page.waitForFunction(([f, n]) => window.__NH.stats.frames >= f + n, [f0, warmN], { timeout: 3600000, polling: 1000 });
    out.warmS = Math.round((Date.now() - warm) / 1000);
    await page.evaluate(() => { window.__D.rows = []; window.__D.stamps = []; window.__D.on = true; });
    await page.waitForFunction((n) => window.__D.rows.length / 5 >= n, frames, { timeout: 3600000, polling: 1000 });
    const r = await page.evaluate(() => {
        const D = window.__D, g = window.__NH; D.on = false;
        const rows = D.rows, sc = [], dr = [], iv = [];
        for (let i = 0; i < rows.length; i += 5) { sc.push(rows[i]); dr.push(rows[i + 1]); }
        // (frame to frame: the drawing finishes in the browser's graphics process, outside the frame's own call)
        for (let i = 1; i < D.stamps.length; i++) iv.push(D.stamps[i] - D.stamps[i - 1]);
        const gm = g.gpuMem && g.gpuMem.report ? g.gpuMem.report() : null, info = g.renderer.info;
        const H = g.people && g.people.pool && g.people.pool.humans, hd = H && H.hd;
        const cats = gm ? Object.fromEntries(Object.entries(gm.categories || {}).map(([k, v]) => [k, Math.round(v.bytes / 1048576 * 10) / 10])) : {};
        return { sc, dr, iv, gpuMB: gm ? gm.total / 1048576 : 0, cats, heapMB: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : 0,
            calls: info.render.calls, tris: info.render.triangles, programs: info.programs.length, peds: g.peds.list.length,
            lv: H ? [H.stats.l0, H.stats.l1, H.stats.l2] : null, hd: hd ? { size: hd.stats.size, layers: hd.stats.layers, gpuMB: +(hd.stats.gpuBytes / 1048576).toFixed(1), used: hd.stats.used, loads: hd.stats.loads, ready: hd.stats.ready, maxUpMs: +hd.stats.maxUpMs.toFixed(1), info: hd.info.toArray(), reason: hd.stats.reason } : null };
    });
    const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(1); };
    const mean = (a) => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
    Object.assign(out, { frameMs: { p50: pct(r.iv, 0.5), mean: mean(r.iv), p95: pct(r.iv, 0.95), max: +Math.max(...r.iv).toFixed(1) }, callMs: { p50: pct(r.dr.map((d, i) => d + r.sc[i]), 0.5), mean: mean(r.dr.map((d, i) => d + r.sc[i])) }, drawMs: { p50: pct(r.dr, 0.5), mean: mean(r.dr), p95: pct(r.dr, 0.95) }, scriptMs: { p50: pct(r.sc, 0.5), mean: mean(r.sc), max: +Math.max(...r.sc).toFixed(1) },
        gpuMB: Math.round(r.gpuMB), gpuCats: r.cats, heapMB: Math.round(r.heapMB), calls: r.calls, tris: r.tris, programs: r.programs, peds: r.peds, levels: r.lv, hd: r.hd, n: r.dr.length });
    console.log(`[crowd] ${tag} ${out.ed} ${quality}: frame to frame ${out.frameMs.p50} ms median (${out.frameMs.mean} mean, ${out.frameMs.p95} p95, ${out.frameMs.max} worst; script worst ${out.scriptMs.max}; in the frame's call ${out.callMs.p50}: script ${out.scriptMs.p50}, drawing ${out.drawMs.p50}), graphics memory ${out.gpuMB} MB, people at levels ${JSON.stringify(out.levels)}, ${out.peds} people, ${out.calls} draw calls, People HD ${JSON.stringify(out.hd)}`);
} catch (e) { console.error('[crowd] failed:', String(e.message).split('\n')[0]); code = 1; }
await browser.close(); server.close();
const of = arg('out', '');
if (of) fs.writeFileSync(path.resolve(of), JSON.stringify(out, null, 1));
process.exit(code);
