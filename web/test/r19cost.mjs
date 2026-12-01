// Round 19 (surfaces): what each new surface feature costs, in one page, from one fixed view (no run-to-run noise
// between the numbers compared: each feature is switched off and on again in turn, twice).
//
//   NH_HTML=<file> node web/test/r19cost.mjs [--quality high] [--view x,y,z,yaw,pitch] [--secs 6]
//
// Prints the frame time (software drawing) with everything on, then with one feature off at a time:
//   hexGround  hex-tiling of the natural ground (uAntiRep.x)      hexRoad   hex-tiling of the asphalt (uAntiRep.y)
//   roadEdge   wear at the roads' edges (uAntiRep.z)              walls     wall and roof weathering, rain on walls (uWallAge)
//   decals     the near decals (the whole ring)                    grass     the grass patch
// A negative number means the frame got longer with the feature off: the noise of this machine.
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-Light.html'));
const quality = arg('quality', 'high'), secs = Number(arg('secs', 6)), view = arg('view', '-60,6,640,2.2,-0.05');
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    page.on('pageerror', (e) => { console.error('[r19cost] page error', e.message); code = 1; });
    await page.addInitScript(SEED, seedFor(quality, { resScale: 0.5 }));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    await page.evaluate((v) => { const g = window.__NH, a = v.split(',').map(Number); g.debugCam = { x: a[0], y: a[1], z: a[2], yaw: a[3], pitch: a[4] }; g.timeScale = 0.0001; }, view);
    await page.waitForTimeout(8000);
    const measure = () => page.evaluate((ms) => new Promise((res) => { const g = window.__NH, f0 = g.stats.frames, t0 = performance.now(); setTimeout(() => res((performance.now() - t0) / Math.max(1, g.stats.frames - f0)), ms); }), secs * 1000);
    const ok = await page.evaluate(() => !!window.__NH_SURFQ);
    if (!ok) { console.log('[r19cost] this build has no window.__NH_SURFQ (not a round-19 build)'); await browser.close(); process.exit(0); }
    // feature switches: off(), on()
    await page.evaluate(() => {
        const g = window.__NH, U = window.__NH_SURFQ.uniforms, keep = {};
        const vec = (u, k) => ({ off: () => { keep[k] = u.value.clone(); u.value.set(0, 0, 0, 0); }, on: () => u.value.copy(keep[k]) });
        const comp = (u, c, k) => ({ off: () => { keep[k] = u.value[c]; u.value[c] = 0; }, on: () => { u.value[c] = keep[k]; } });
        const vis = (getObj, k) => ({ off: () => { const o = getObj(); if (o) { keep[k] = o.visible; o.visible = false; o.__r19off = true; } }, on: () => { const o = getObj(); if (o) { o.visible = keep[k]; o.__r19off = false; } } });
        window.__F = {
            hexGround: comp(U.uAntiRep, 'x', 'hg'), hexRoad: comp(U.uAntiRep, 'y', 'hr'), roadEdge: comp(U.uAntiRep, 'z', 're'),
            walls: vec(U.uWallAge, 'wa'),
            decals: vis(() => g.post && g.post.decals && g.post.decals.mesh, 'de'),
            grass: vis(() => g.world.city.pbrGrass && g.world.city.pbrGrass.mesh, 'gr'),
        };
    });
    await measure();
    const base = [];
    const rows = {};
    for (const round of [0, 1]) {
        base.push(await measure());
        for (const f of ['hexGround', 'hexRoad', 'roadEdge', 'walls', 'decals', 'grass']) {
            await page.evaluate((f) => window.__F[f].off(), f);
            const t = await measure();
            await page.evaluate((f) => window.__F[f].on(), f);
            const b = await measure();
            (rows[f] = rows[f] || []).push(b - t);
        }
    }
    const st = await page.evaluate(() => { const U = window.__NH_SURFQ.uniforms; return { antiRep: U.uAntiRep.value.toArray(), wallAge: U.uWallAge.value.toArray() }; });
    console.log(`[r19cost] ${path.basename(html)} ${quality}: ${base.map((b) => b.toFixed(0)).join(' / ')} ms a frame with everything on; settings ${JSON.stringify(st)}`);
    for (const [f, v] of Object.entries(rows)) console.log(`  ${f} off: frame shorter by ${v.map((x) => x.toFixed(1)).join(' / ')} ms (mean ${(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)})`);
} catch (e) { console.error('[r19cost] failed', e); code = 1; }
await browser.close();
process.exit(code);
