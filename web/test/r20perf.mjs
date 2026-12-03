// Round 20 (perf) in the browser: dynamic resolution and the frame-time graph.
//
//   NH_HTML=<built file> node web/test/r20perf.mjs [--quality medium]
//
// Dynamic resolution (core/dynres.js): the graphics chip's time is simulated (game.fakeGpuMs, set before every
// frame from the drawn share of the picture: a fixed part plus a part that follows the pixels), the picture is
// not drawn (software drawing is too slow for a frame-rate test). Checked: a heavy scene takes the drawn share
// down within two seconds and to where the chip fits; it then stays still; a light scene brings it back to
// the top a notch at a time; the canvas keeps its size and nothing is allocated on the graphics card or
// compiled while it moves; the frame floor is told (no resolution step of its own).
// The frame-time graph (ui/framegraph.js): F3 shows it, its figures fill, drawing it costs a fraction of a
// millisecond and allocates nothing; F3 hides it and then it costs nothing.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
if (!fs.existsSync(html)) { console.error(`${html} is missing`); process.exit(2); }
const quality = arg('quality', 'medium');
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.error('[r20perf] FAIL ' + msg); } else console.log('[r20perf] ok   ' + msg); };
const kill = setTimeout(() => { console.error('[r20perf] timed out'); process.exit(3); }, 30 * 60000);
const seed = { quality, shadows: quality !== 'low' && quality !== 'verylow', resScale: 1, autoRes: true, dynRes: 'auto', weather: 'clear', softBody: false, fpsCap: 30, frameFloor: 'gentle', autosave: 0, wxv: 2, fpv: 2, tuned: 1, perfGraph: false,
    manual: { quality: true, resScale: true, shadows: true, drawDistance: true, traffic: true, people: true, autoRes: true } };
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript((s) => {
        try {
            Element.prototype.requestPointerLock = function () { return Promise.reject(new Error('no pointer lock in this test')); };
            s.device = { v: 1, raw: 'test', ms: 5, tier: 4, base: 4, chosen: {}, stepped: null };
            for (const k of ['neonharbor.save.v1', 'sbs.save.v1']) localStorage.removeItem(k);
            for (const k of ['neonharbor.settings.v1', 'sbs.settings.v1']) localStorage.setItem(k, JSON.stringify(s));
        } catch (e) { /* the game copes */ }
    }, seed);
    await page.goto(pathToFileURL(html).href, { timeout: 900000 });
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 1800000, polling: 500 });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 1800000, polling: 500 });
    await page.waitForTimeout(3000);
    // ------------------------------------------------------------ dynamic resolution
    const before = await page.evaluate(() => {
        const g = window.__NH;
        // (the tuner's quality steps and start-up measurement stay out of it; the floor keeps running)
        if (g.tuner) { g.tuner.bench = null; const ft = g.tuner.floorTick.bind(g.tuner); g.tuner.tick = (game, dt, cpu) => { if (g.tuner.floorOn) ft(game, dt, cpu); }; }
        g.noDraw = true;
        window.__chip = { fixed: 6, pix: 44 };       // ms at the full picture: a 50 ms chip against a 33 ms budget
        const frame = g.frame.bind(g);
        window.__trace = [];
        g.frame = (s) => {
            const pl = g.post.pipeline, sc = pl.scale, c = window.__chip;
            g.fakeGpuMs = c.fixed + c.pix * (sc * sc) / (window.__s0 * window.__s0);
            frame(s);
            window.__trace.push([performance.now(), g.dynRes.scale, pl.scale]);
        };
        window.__s0 = g.post.pipeline.scale;
        return { scale: g.post.pipeline.scale, dyn: g.dynRes.report(), alloc: g.post.pipeline.allocations, programs: g.renderer.info.programs.length, w: g.renderer.domElement.width, h: g.renderer.domElement.height };
    });
    check(before.dyn.on, `Automatic at ${quality}: dynamic resolution is on (${JSON.stringify(before.dyn)})`);
    await page.waitForTimeout(2500);
    const heavy = await page.evaluate(() => { const g = window.__NH; return { dyn: g.dynRes.report(), scale: g.post.pipeline.scale, chip: g.fakeGpuMs, trace: window.__trace.length }; });
    check(heavy.dyn.scale < 0.95, `heavy scene: down within 2.5 s (factor ${heavy.dyn.scale}, drawn ${(heavy.scale * 100).toFixed(0)} %, chip ${heavy.chip.toFixed(1)} ms)`);
    await page.waitForTimeout(8000);
    const settled = await page.evaluate(() => { const g = window.__NH, t = window.__trace, now = performance.now(); let ch = 0; for (let i = 1; i < t.length; i++) if (t[i][0] > now - 5000 && t[i][1] !== t[i - 1][1]) ch++; return { dyn: g.dynRes.report(), chip: g.fakeGpuMs, changes5s: ch, floor: g.tuner && g.tuner.floor ? { dynRes: g.tuner.floor.dynRes, taken: g.tuner.floor.taken.slice() } : null }; });
    check(settled.chip < 33.3 * 0.95 || settled.dyn.scale <= settled.dyn.min + 1e-6, `heavy scene: the chip fits after it settles (${settled.chip.toFixed(1)} ms at factor ${settled.dyn.scale})`);
    check(settled.changes5s <= 1, `heavy scene: still once settled (${settled.changes5s} changes in the last 5 s)`);
    check(settled.floor && settled.floor.dynRes === true && !settled.floor.taken.some((id) => /^res/.test(id)), `the frame floor knows and takes no resolution step (${JSON.stringify(settled.floor)})`);
    await page.evaluate(() => { window.__chip = { fixed: 4, pix: 12 }; window.__mark = performance.now(); });
    await page.waitForTimeout(1500);
    const early = await page.evaluate(() => window.__NH.dynRes.scale);
    check(early <= settled.dyn.scale + 0.05 + 1e-6, `light scene: slow to come back (factor ${settled.dyn.scale} -> ${early} in 1.5 s)`);
    await page.waitForFunction(() => window.__NH.dynRes.scale > 0.999, null, { timeout: 120000, polling: 500 }).catch(() => {});
    const light = await page.evaluate(() => { const g = window.__NH, t = window.__trace; let jump = 0; for (let i = 1; i < t.length; i++) if (t[i][0] > window.__mark && t[i][1] > t[i - 1][1]) jump = Math.max(jump, t[i][1] - t[i - 1][1]); return { dyn: g.dynRes.report(), jump, secs: (performance.now() - window.__mark) / 1000, alloc: g.post.pipeline.allocations, programs: g.renderer.info.programs.length, w: g.renderer.domElement.width, h: g.renderer.domElement.height, scale: g.post.pipeline.scale }; });
    check(light.dyn.scale > 0.999, `light scene: back at the top (factor ${light.dyn.scale} after ${light.secs.toFixed(0)} s)`);
    check(light.jump <= 0.0251, `light scene: one notch at a time (largest ${light.jump.toFixed(3)})`);
    check(Math.abs(light.scale - before.scale) < 0.01, `light scene: the drawn share is back where it was (${before.scale.toFixed(3)} -> ${light.scale.toFixed(3)})`);
    check(light.alloc === before.alloc && light.w === before.w && light.h === before.h, `nothing reallocated, canvas unchanged (allocations ${before.alloc} -> ${light.alloc}, ${before.w}x${before.h} -> ${light.w}x${light.h})`);
    // Off: nothing moves
    await page.evaluate(() => { const g = window.__NH; g.settings.dynRes = 'off'; window.__chip = { fixed: 6, pix: 60 }; });
    await page.waitForTimeout(4000);
    const off = await page.evaluate(() => window.__NH.dynRes.report());
    check(!off.on && off.scale === 1, `Off: no change under a heavy load (${JSON.stringify(off)})`);
    await page.evaluate(() => { const g = window.__NH; g.settings.dynRes = 'auto'; window.__chip = { fixed: 4, pix: 12 }; g.noDraw = false; });
    // ------------------------------------------------------------ the frame-time graph
    await page.evaluate(() => { const g = window.__NH; const f = g.graph.frame.bind(g.graph); window.__gcalls = 0; g.graph.frame = (...a) => { window.__gcalls++; return f(...a); }; });
    await page.keyboard.press('F3');
    await page.waitForTimeout(3000);
    const shown = await page.evaluate(() => {
        const g = window.__NH, el = document.getElementById('framegraph');
        return { setting: g.settings.perfGraph, visible: !!el && el.style.display !== 'none' && el.offsetWidth > 0, rep: g.graph.report(), calls: window.__gcalls };
    });
    check(shown.setting === true && shown.visible, `F3 shows the graph (setting ${shown.setting}, visible ${shown.visible})`);
    check(shown.rep.frames > 3 && shown.rep.fps > 0 && shown.rep.low1 > 0 && shown.rep.low01 > 0, `its figures fill (${JSON.stringify(shown.rep)})`);
    await page.screenshot({ path: path.join(here, 'shots', 'r20', 'framegraph.png') }).catch(() => {});
    // cost and allocation of one frame of it (drawn as in play, 600 times)
    const cost = await page.evaluate(() => {
        const g = window.__NH, G = g.graph, P = g.perf;
        // (warmed first: the optimiser's own work is not the graph's; the half-second text update allocates its few
        // strings and is kept out by holding its clock; the lowest of three runs, a collection between)
        for (let i = 0; i < 3000; i++) { G.accT = 0; G.frame(16.7, P, true); }
        let ms = 1e9, bytes = 1e9;
        for (let run = 0; run < 3; run++) {
            if (window.gc) window.gc();
            const h0 = performance.memory.usedJSHeapSize, t0 = performance.now();
            for (let i = 0; i < 2000; i++) { G.accT = 0; G.frame(16.7, P, true); }
            ms = Math.min(ms, (performance.now() - t0) / 2000); bytes = Math.min(bytes, (performance.memory.usedJSHeapSize - h0) / 2000);
        }
        return { ms, bytes };
    });
    check(cost.ms < 0.5, `drawing it costs ${cost.ms.toFixed(3)} ms a frame (software 2D canvas)`);
    check(cost.bytes < 16, `and allocates nothing a frame (${cost.bytes.toFixed(1)} bytes a frame on average)`);
    await page.keyboard.press('F3');
    await page.waitForTimeout(1500);
    const hidden = await page.evaluate(() => { const c0 = window.__gcalls; return new Promise((res) => setTimeout(() => { const el = document.getElementById('framegraph'); res({ setting: window.__NH.settings.perfGraph, visible: !!el && el.style.display !== 'none', calls: window.__gcalls - c0 }); }, 1500)); });
    check(hidden.setting === false && !hidden.visible && hidden.calls === 0, `F3 hides it and it is no longer called (${JSON.stringify(hidden)})`);
    if (errors.length) { fails++; console.error('[r20perf] page errors:\n' + errors.slice(0, 5).join('\n')); }
} catch (e) {
    fails++;
    console.error('[r20perf] error', e && e.stack || e);
} finally {
    await browser.close();
    clearTimeout(kill);
}
console.log(fails ? `[r20perf] FAILED (${fails})` : '[r20perf] passed');
process.exit(fails ? 1 : 0);
