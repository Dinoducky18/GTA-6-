// Round 15 (polish): one measurement of a fixed drive, the same way for every edition.
//
//   NH_HTML=<file> node web/test/r15probe.mjs [--quality high] [--secs 20] [--after 8] [--shot out.png] [--json out.json] [--draw 0]
//
// Starts the game with the self-driving car, waits `after` seconds, then for `secs` seconds
// draws every frame and reports: the game's own perf summary (script ms by part, long
// frames), the bytes allocated per frame and how many garbage collections ran (drops of the
// heap), what the scene graph holds (objects, how many have their matrix recomputed every
// frame, meshes, instanced meshes), the cost of the scene graph's matrix pass and of
// three.js's own render call, draw calls, triangles and shader programs. A Mini file keeps
// its own settings (the game forces them).
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AUTOPILOT, SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const quality = arg('quality', 'high'), secs = Number(arg('secs', 20)), after = Number(arg('after', 8));
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    page.on('pageerror', (e) => { console.error('[r15probe] page error', e.message); code = 1; });
    await page.addInitScript(SEED, seedFor(quality, { resScale: 0.5 }));
    const t0 = Date.now();
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    const titleS = (Date.now() - t0) / 1000;
    await page.evaluate(AUTOPILOT);
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    await page.waitForTimeout(after * 1000);
    if (arg('draw', '1') === '0') await page.evaluate(() => { window.__noDraw = true; });
    await page.evaluate(() => {
        const g = window.__NH, R = window.__P = { allocs: [], gcs: 0, frames: 0, mw: 0, mwN: 0 };
        if (window.__noDraw) g.noDraw = true;
        const heap = () => performance.memory.usedJSHeapSize;
        const frame = g.frame.bind(g);
        g.frame = (stamp) => {
            const f0 = g.stats.frames, hb = heap();
            frame(stamp);
            if (g.stats.frames === f0) return;
            const d = heap() - hb;
            if (d < 0) R.gcs++; else R.allocs.push(d);
            R.frames++;
        };
        g.perf.reset();
    });
    await page.waitForTimeout(secs * 1000);
    const r = await page.evaluate(() => {
        const g = window.__NH, R = window.__P, s = g.perf.summary(), info = g.renderer.info;
        // the scene graph
        let objects = 0, auto = 0, meshes = 0, inst = 0, skinned = 0, visible = 0, lights = 0;
        g.scene.traverse((o) => { objects++; if (o.matrixAutoUpdate) auto++; if (o.visible) visible++; if (o.isMesh) meshes++; if (o.isInstancedMesh) inst++; if (o.isSkinnedMesh) skinned++; if (o.isLight) lights++; });
        // the matrix pass alone, and three.js's render call alone (10 times each)
        let t = performance.now();
        for (let i = 0; i < 10; i++) g.scene.updateMatrixWorld();
        const mw = (performance.now() - t) / 10;
        const allocs = R.allocs.slice().sort((a, b) => a - b), mean = allocs.reduce((a, b) => a + b, 0) / Math.max(1, allocs.length);
        return {
            edition: window.__NH_EDITION || 'full/light', quality: g.settings.quality, frames: R.frames, gcs: R.gcs, kbPerFrame: mean / 1024,
            objects, auto, visible, meshes, inst, skinned, lights, matrixMs: mw,
            calls: info.render.calls, tris: info.render.triangles, programs: info.programs ? info.programs.length : 0, textures: info.memory.textures, geometries: info.memory.geometries,
            p50: s.p50, p95: s.p95, worst: s.worst,
            parts: s.parts.slice(0, 18).map((p) => [p.name, +p.avg.toFixed(2), +p.max.toFixed(1)]),
            // (round 16: the parts the animation level of detail touches, whatever their rank, the sum of every part, and
            // the animation schedule's updates and waits by tier, core/animlod.js)
            named: ['People', 'Peds', 'Traffic', 'traffic visuals', 'vehicle visuals', 'draw'].map((n) => { const p = s.parts.find((q) => q.name === n); return [n, p ? +p.avg.toFixed(3) : 0, p ? +p.max.toFixed(1) : 0]; }),
            scriptSum: s.parts.reduce((a, p) => a + p.avg, 0),
            lod: g.animLod ? { upd: Array.from(g.animLod.tot.subarray(0, 4)), skip: Array.from(g.animLod.tot.subarray(4, 8)) } : null,
            hitches: s.hitches.slice(0, 10).map((h) => [Math.round(h.interval), Math.round(h.script), h.parts.map((p) => `${p[0]} ${p[1].toFixed(0)}`).join(', '), h.note || '', h.newPrograms || 0]),
            passes: g.post && g.post.report ? g.post.report().passes.filter((p) => p.ran).map((p) => `${p.name} ${p.cpuMs.toFixed(1)}/${p.calls}`).join(', ') : '',
        };
    });
    r.titleS = titleS;
    console.log(`[r15probe] ${path.basename(html)} (${r.edition}, ${r.quality}): title in ${titleS.toFixed(1)} s; ${r.frames} frames measured`);
    console.log(`  frame p50 ${r.p50.toFixed(0)} ms, p95 ${r.p95.toFixed(0)}, worst ${r.worst.toFixed(0)} (software drawing: compare script ms, not these)`);
    console.log(`  garbage: ${r.kbPerFrame.toFixed(0)} KB a frame, ${r.gcs} collections seen in ${r.frames} frames`);
    console.log(`  scene graph: ${r.objects} objects (${r.auto} recompute their matrix every frame, ${r.visible} visible), ${r.meshes} meshes, ${r.inst} instanced, ${r.skinned} skinned, ${r.lights} lights; matrix pass ${r.matrixMs.toFixed(2)} ms`);
    console.log(`  renderer: ${r.calls} draw calls, ${Math.round(r.tris / 1000)}k triangles, ${r.programs} programs, ${r.textures} textures, ${r.geometries} geometries`);
    console.log(`  passes (cpu ms/calls): ${r.passes}`);
    console.log('  script by part (avg ms, worst):');
    for (const p of r.parts) console.log(`    ${p[0]}: ${p[1]} (${p[2]})`);
    console.log(`  (round 16) named parts (avg ms, worst): ${r.named.map((p) => `${p[0]} ${p[1]} (${p[2]})`).join(', ')}; sum of every part ${r.scriptSum.toFixed(2)} ms`);
    if (r.lod) console.log(`  (round 16) animation schedule since the start, updates / waits by tier: ${r.lod.upd.map((u, i) => `${i}: ${u} / ${r.lod.skip[i]}`).join(', ')}`);
    console.log('  long frames (interval, script, parts, note, new programs):');
    for (const h of r.hitches) console.log(`    ${h[0]} / ${h[1]}: ${h[2]} ${h[3] ? '| ' + h[3] : ''} ${h[4] ? '| ' + h[4] + ' new programs' : ''}`);
    if (arg('shot')) await page.screenshot({ path: arg('shot') });
    if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify(r, null, 1));
} catch (e) { console.error('[r15probe] failed:', e.stack || e.message); code = 1; } finally { await browser.close(); }
process.exit(code);
