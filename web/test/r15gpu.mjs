// Round 15 (polish): what the picture's cost is made of, on the software renderer.
//
//   NH_HTML=<file> node web/test/r15gpu.mjs [--nohud] [--quality high] [--view x,y,z,yaw,pitch] [--secs 4] [--shot out.png] [--only shot|base|passes] [--w 640 --h 360] [--hour 22]
//
// With no graphics card, Chromium draws in software (SwiftShader) and the time a frame takes is
// mostly the time the "graphics chip" would spend: per pixel and per vertex. That makes it a rough
// stand-in for the graphics cost on a weak laptop. From a fixed view this hides one kind of
// object at a time (grouped by material kind) and one pass at a time, and prints how much
// shorter the frame got: the biggest numbers are where the picture's cost is.
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const quality = arg('quality', 'high'), secs = Number(arg('secs', 4));
const view = arg('view', '');
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: Number(arg('w', 640)), height: Number(arg('h', 360)) } });
    page.on('pageerror', (e) => { console.error('[r15gpu] page error', e.message); code = 1; });
    // (round 16) a shader that does not compile is only a console error: count it as a failure
    page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' && /shader|program|webgl/i.test(t)) { console.error('[r15gpu] console', t.slice(0, 1500)); code = 1; } });
    await page.addInitScript(SEED, seedFor(quality, { resScale: 0.5 }));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    if (process.argv.includes('--nohud')) await page.addStyleTag({ content: '#app > :not(#view) { display: none !important; }' });
    if (arg('hour')) await page.evaluate((h) => { window.__hour = h; }, Number(arg('hour')));
    await page.evaluate((v) => {
        const g = window.__NH, p = g.player && g.player.pos ? g.player.pos : g.camera.position;
        const a = v ? v.split(',').map(Number) : [p.x, p.y + 6, p.z, 0.6, -0.12];
        g.debugCam = { x: a[0], y: a[1], z: a[2], yaw: a[3], pitch: a[4] };
        g.timeScale = 0.0001;
        if (window.__hour !== undefined) g.hour = window.__hour;
    }, view);
    await page.waitForTimeout(6000);
    const measure = () => page.evaluate((ms) => new Promise((res) => {
        const g = window.__NH, f0 = g.stats.frames, t0 = performance.now();
        setTimeout(() => res((performance.now() - t0) / Math.max(1, g.stats.frames - f0)), ms);
    }), secs * 1000);
    await measure();
    const base = await measure();
    if (arg('shot')) await page.screenshot({ path: arg('shot') });
    if (arg('only') === 'shot') { await browser.close(); process.exit(0); }
    const info = await page.evaluate(() => { const g = window.__NH, i = g.renderer.info; return { calls: i.render.calls, tris: i.render.triangles, w: g.renderer.domElement.width, h: g.renderer.domElement.height, programs: i.programs ? i.programs.length : 0, textures: i.memory.textures, facade: g.world.city.buildings ? g.world.city.buildings.material.name || g.world.city.buildings.material.type : '?', mem: g.renderer.gpuMem ? g.renderer.gpuMem.total() : 0, heap: performance.memory ? performance.memory.usedJSHeapSize : 0 }; });
    console.log(`[r15gpu] ${path.basename(html)} ${quality}: ${base.toFixed(0)} ms a frame, ${info.calls} draw calls, ${Math.round(info.tris / 1000)}k triangles, ${info.programs} programs, ${info.textures} textures, canvas ${info.w} x ${info.h}, facade ${info.facade}, graphics memory ${(info.mem / 1048576).toFixed(1)} MB (ledger), heap ${(info.heap / 1048576).toFixed(0)} MB`);      // (round 19: memory)
    if (arg('only') === 'base') { await browser.close(); process.exit(0); }
    // (round 19) --only passes: the passes only, no object kinds (quicker; the before/after table of REPORT-sbs-r19-render.md)
    const passesOnly = arg('only') === 'passes';
    // the kinds of visible objects
    await page.evaluate(() => {
        // the kind of a drawn object: its material type, '+' when it changes its shader, and what it is (by its uniforms)
        window.__keyOf = (o, m, custom) => {
            const u = m.userData || {}, ck = m.customProgramCacheKey ? String(m.customProgramCacheKey()) : '';
            const what = u.uPaint ? 'car' : u.uLit ? 'building' : ck.includes('uAlbedo') ? 'terrain' : ck.includes('uRoad') ? 'road' : ck.includes('aMat') ? 'prop' : ck.includes('aUvRect') ? 'sign' : ck.slice(0, 18).replace(/\s+/g, ' ');
            return `${m.type}${custom} ${what || (m.name || o.name || '').split(/[ (:#]/)[0]}`.trim();
        };
    });
    const kinds = passesOnly ? [] : await page.evaluate(() => {
        const keyOf = window.__keyOf;
        const g = window.__NH, by = new Map();
        const DEF = Object.getPrototypeOf(Object.getPrototypeOf(new (g.scene.constructor)())).onBeforeCompile;
        g.scene.traverseVisible((o) => {
            if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material) return;
            const m = Array.isArray(o.material) ? o.material[0] : o.material;
            const custom = m.onBeforeCompile && m.onBeforeCompile.toString().length > 30 ? '+' : '';
            const k = keyOf(o, m, custom);
            if (!by.has(k)) by.set(k, 0);
            by.set(k, by.get(k) + 1);
        });
        window.__kinds = by;
        return [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24);
    });
    const rows = [];
    for (const [k, n] of kinds) {
        await page.evaluate((k) => {
            const g = window.__NH; window.__hid = [];
            g.scene.traverseVisible((o) => {
                if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material) return;
                const m = Array.isArray(o.material) ? o.material[0] : o.material;
                const custom = m.onBeforeCompile && m.onBeforeCompile.toString().length > 30 ? '+' : '';
                if (window.__keyOf(o, m, custom) === k) window.__hid.push(o);
            });
            for (const o of window.__hid) o.visible = false;
        }, k);
        const t = await measure();
        await page.evaluate(() => { for (const o of window.__hid) o.visible = true; });
        rows.push([k, n, base - t]);
    }
    rows.sort((a, b) => b[2] - a[2]);
    console.log('  hidden kind (objects): frame shorter by ms');
    for (const r of rows) console.log(`    ${r[0]} (${r[1]}): ${r[2].toFixed(1)}`);
    // (round 19: ssr, probes, volumetric (fog and light shafts), clusters (the night light budget) when the build has them)
    for (const pass of ['shadows', 'ssao', 'bloom', 'taa', 'fxaa', 'refraction', 'exposure', 'reflection', 'ssr', 'volumetric', 'probes']) {
        const ok = await page.evaluate((p) => { const pl = window.__NH.post && window.__NH.post.pipeline; if (!pl || !pl.on[p]) return false; pl.on[p] = false; if (p === 'shadows') window.__NH.renderer.shadowMap.enabled = false; return true; }, pass);
        if (!ok) continue;
        const t = await measure();
        await page.evaluate((p) => { const pl = window.__NH.post.pipeline; pl.on[p] = true; if (p === 'shadows') window.__NH.renderer.shadowMap.enabled = true; }, pass);
        console.log(`  pass ${pass} off: frame shorter by ${(base - t).toFixed(1)} ms`);
    }
} catch (e) { console.error('[r15gpu] failed:', e.stack || e.message); code = 1; } finally { await browser.close(); }
process.exit(code);
