// The Look pack (round 24): pictures from the same spots and the cost of a standard drive, with and without the pack.
// Light and Mini share Downtown's coordinates, so the spots are the same in both. Every frame is 1/60 s of game time
// (software drawing is slow here) and every frame is drawn.
//
//   NH_HTML=<Light or Mini> node web/test/lookperf.mjs [--pack <file>[,<file>]] [--quality low] [--frames 400] [--shots dir] [--tag name] [--out file.json]
//
// --pack: the pack is installed through the Settings row's file input, then the page is started again (the timing is of
// that second start). Prints and writes: time to the title screen, the pack's own start time, frame times (median, 95th
// and 99th percentile; the game's code and the drawing apart), the script heap, the graphics memory ledger, textures,
// draw calls and shader programs.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';
import { DRIVE } from './lib/drive.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-Light.html'));
const packs = arg('pack', '') ? arg('pack').split(',').map((p) => path.resolve(p)) : [];
const pack = packs.length ? packs.join(',') : null;
const quality = arg('quality', 'low'), frames = +arg('frames', 400), shots = arg('shots', '') ? path.resolve(arg('shots')) : null;
const tag = arg('tag', pack ? 'with' : 'without');
if (shots) fs.mkdirSync(shots, { recursive: true });
// the spots: a point near which the nearest street is looked for, and the camera's height
const SPOTS = [['street', -60, 760, 1.8], ['avenue', 150, 500, 1.8], ['bay', -420, 1050, 1.8], ['car', -60, 760, 1.4]];

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
const context = await browser.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
await context.addInitScript(SEED, seedFor(quality, { resScale: 0.6 }));
const page = await context.newPage();
let code = 0;
page.on('pageerror', (e) => { console.error('[lookperf] page error', e.message); code = 1; });
const title = () => page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 250 });
const out = { html: path.basename(html), pack: packs.map((p) => path.basename(p)), quality, frames };
try {
    let t0 = Date.now();
    await page.goto(pathToFileURL(html).href);
    await title();
    if (pack) {
        for (const one of packs) {
            const n0 = await page.evaluate(() => window.__NH_LOOKPACK.attempts || 0);
            await page.setInputFiles('#lookpack-file', one);
            await page.waitForFunction((n) => (window.__NH_LOOKPACK.attempts || 0) > n, n0, { timeout: 300000 });
        }
        t0 = Date.now();
        await page.reload();
        await title();
    }
    out.titleS = +((Date.now() - t0) / 1000).toFixed(1);
    out.look = await page.evaluate(() => { const L = window.__NH_LOOKPACK, C = window.__NH_CONTENTPACK; return { on: L.on, ms: L.startMs, applied: L.applied, problem: L.problem, content: C.on, contentMs: C.startMs, people: C.peopleOn }; });
    out.ed = await page.evaluate(() => window.__NH_EDITION);
    out.settings = await page.evaluate(() => { const s = window.__NH.settings; return { quality: s.quality, resScale: s.resScale, shadows: s.shadows, drawDistance: s.drawDistance }; });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    await page.addStyleTag({ content: '#app > :not(#view) { display: none !important; }' });
    await page.evaluate(() => { const g = window.__NH; g.timeScale = 0.0001; g.hour = 12.5; const w = g.world.weather; w.setting = 'clear'; if (w.set) w.set('clear', true); w.wet = 0; });
    if (shots) for (const [name, sx, sz, h] of SPOTS) {
        const at = await page.evaluate(([name, sx, sz, h]) => {
            const g = window.__NH, plan = g.world.plan, nr = plan.nearestRoad(sx, sz, 2000);
            if (!nr) return null;
            const e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b];
            const yaw = Math.atan2(B.x - A.x, B.z - A.z), x = A.x + (B.x - A.x) * 0.15, z = A.z + (B.z - A.z) * 0.15;
            // the player out of the way; for 'car' the player's car stands 7 m ahead of the camera
            g.player.pos.set(x, g.world.groundAt(x, z) + 1, z);
            if (name === 'car') {
                const v = g.ownCar || g.vehicle;
                if (v) { const cx = x + Math.sin(yaw) * 7 + Math.cos(yaw) * 1.5, cz = z + Math.cos(yaw) * 7 - Math.sin(yaw) * 1.5; v.place(cx, g.world.groundAt(cx, cz), cz, yaw + 0.9); }
            }
            const y = g.world.groundAt(x, z) + h;
            // (debugCam's yaw is the direction looked along, atan2(dx, dz): along the street)
            g.debugCam = { x, y, z, yaw, pitch: name === 'car' ? -0.12 : -0.04 };
            return { x: Math.round(x), z: Math.round(z) };
        }, [name, sx, sz, h]);
        if (!at) { console.log(`[lookperf] ${name}: no street near`); continue; }
        await page.waitForTimeout(16000);
        const file = path.join(shots, `${out.ed}-${tag}-${name}.jpg`);
        await page.screenshot({ path: file, type: 'jpeg', quality: 90 });
        console.log(`[lookperf] ${name} at ${at.x},${at.z} -> ${path.relative(process.cwd(), file)}`);
    }
    await page.evaluate(() => { window.__NH.debugCam = null; });
    // the drive: Downtown's streets, the farthest junction within 1.5 km, the autopilot at road speed
    await page.evaluate(DRIVE);
    const route = await page.evaluate(() => {
        const D = window.__D, g = window.__NH;
        D.putOnRoad(-60, 760);
        const pts = D.route((n, len) => len, 1500);
        if (!pts) return 0;
        D.fixedStep(60); D.record(1); D.follow(pts, 1);
        // (the time from one frame to the next: the drawing finishes in the browser's graphics process, outside the frame's own call)
        D.stamps = []; D.onFrame = () => D.stamps.push(performance.now());
        // (the lazily streamed props are all read first, so the drive measures play, not their arrival)
        return Math.round(pts.length_m);
    });
    out.routeM = route;
    await page.evaluate(async () => { const P = window.__NH_PBR; if (P && P.streamFinish) await P.streamFinish(); });
    await page.evaluate(() => { window.__D.on = true; });
    await page.waitForFunction((n) => window.__D.rows.length / 5 >= n, frames, { timeout: 3600000, polling: 1000 });
    const r = await page.evaluate(() => {
        const D = window.__D, g = window.__NH; D.on = false;
        const rows = D.rows, sc = [], dr = [], tot = [], iv = [];
        for (let i = 1; i < D.stamps.length; i++) iv.push(D.stamps[i] - D.stamps[i - 1]);
        for (let i = 0; i < rows.length; i += 5) { sc.push(rows[i]); dr.push(rows[i + 1]); tot.push(rows[i] + rows[i + 1]); }
        const gm = g.gpuMem && g.gpuMem.report ? g.gpuMem.report() : null, info = g.renderer.info;
        return { iv, sc, dr, tot, heapMB: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : 0, gpuMB: gm ? gm.total / 1048576 : 0,
            textures: info.memory.textures, geometries: info.memory.geometries, calls: info.render.calls, tris: info.render.triangles, programs: info.programs.length };
    });
    const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(1); };
    Object.assign(out, {
        frameMs: { p50: pct(r.iv, 0.5), p95: pct(r.iv, 0.95), p99: pct(r.iv, 0.99), mean: +(r.iv.reduce((a, b) => a + b, 0) / r.iv.length).toFixed(1) },
        callMs: { p50: pct(r.tot, 0.5), p95: pct(r.tot, 0.95) },
        scriptMs: { p50: pct(r.sc, 0.5), p95: pct(r.sc, 0.95) }, drawMs: { p50: pct(r.dr, 0.5), p95: pct(r.dr, 0.95), mean: +(r.dr.reduce((a, b) => a + b, 0) / r.dr.length).toFixed(1) },
        heapMB: Math.round(r.heapMB), gpuMB: Math.round(r.gpuMB), textures: r.textures, geometries: r.geometries, calls: r.calls, tris: r.tris, programs: r.programs, n: r.tot.length,
    });
    console.log(`[lookperf] ${out.ed} ${tag} (${out.settings.quality}): title ${out.titleS} s (look pack start ${out.look.ms} ms, content pack ${out.look.content ? `${out.look.contentMs} ms, people ${out.look.people ? 'on' : 'off'}` : 'off'}), frame to frame ${out.frameMs.p50} / ${out.frameMs.p95} / ${out.frameMs.p99} ms (median / 95 % / 99 %, mean ${out.frameMs.mean}), the frame's own call ${out.callMs.p50} ms, drawing ${out.drawMs.p50} ms median (mean ${out.drawMs.mean}), script ${out.scriptMs.p50} ms, heap ${out.heapMB} MB, graphics ${out.gpuMB} MB, ${out.textures} textures, ${out.calls} draws, ${out.programs} programs, ${out.n} frames on a ${out.routeM} m route`);
} catch (e) { console.error('[lookperf] failed:', String(e.message).split('\n')[0]); code = 1; }
await browser.close();
const of = arg('out', '');
if (of) fs.writeFileSync(path.resolve(of), JSON.stringify(out, null, 1));
process.exit(code);
