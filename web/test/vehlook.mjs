// Pictures of the vehicles modelled in Blender (web/models/cars/*.glb: the police
// helicopter, the light aircraft, the centre-console boat) in the studio: close, at the
// distance of each level of detail, by day and by night; and a row of cars with the
// shading baked in Blender (carao.js). Prints the triangles of every level.
//
//   node web/build.mjs --lite && node web/test/vehlook.mjs      (pictures in web/test/shots/vehlook/; NH_HTML, NH_W)
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
const shots = process.env.NH_SHOTS ? path.resolve(process.env.NH_SHOTS) : path.join(here, 'shots', 'vehlook');
fs.mkdirSync(shots, { recursive: true });
const VW = +(process.env.NH_W || 800), VH = Math.round(VW * 9 / 16);
const problems = [];
const deadline = setTimeout(() => { console.error('[vehlook] timed out'); process.exit(3); }, 40 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
    const page = await browser.newPage({ viewport: { width: VW, height: VH } });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    await page.goto(pathToFileURL(html).href + '#studio-manual');
    await page.waitForFunction(() => window.__NH_STUDIO, null, { timeout: 120000 });
    const settle = async () => { const f0 = await page.evaluate(() => { window.__NH_STUDIO.need = 3; return window.__NH_STUDIO.frames; }); await page.waitForFunction((f) => window.__NH_STUDIO.frames >= f, f0 + 2, { timeout: 180000 }); };
    const shot = async (name) => { await settle(); await page.screenshot({ path: path.join(shots, name + '.png') }); console.log('[vehlook]', name + '.png'); };
    const stats = await page.evaluate(() => window.__NH_STUDIO.modelStats());
    console.log('[vehlook] triangles per level:', JSON.stringify(stats));
    if (!stats.heli || !stats.lightplane || !stats.boat) problems.push('a modelled vehicle is missing from the build');
    const V = (a) => page.evaluate((a) => window.__NH_STUDIO.view(...a), a);
    const sets = [
        ['heli', { paint: 0x16224a, y: 1.4 }, [[6.5, 2.6, 8.5, 0, 1.2, 0, 34], [-8, 3.5, -7, 0, 1.4, -1.5, 34], [40, 14, 70, 0, 1.4, 0, 30], [120, 40, 220, 0, 1.4, 0, 30]]],
        ['lightplane', { paint: 0xf2f2f2 }, [[7, 2.8, 9, 0, 1.6, 0.5, 36], [-9, 3.5, -8, 0, 1.6, -1, 36], [45, 15, 80, 0, 1.6, 0, 30], [140, 45, 250, 0, 1.6, 0, 30]]],
        ['boat', { paint: 0xf4f4f4, y: 0.6 }, [[7, 3.2, 8, 0, 1.0, 0, 36], [-7.5, 4, -8, 0, 1.0, -1, 36], [40, 14, 70, 0, 1.0, 0, 30], [120, 40, 210, 0, 1.0, 0, 30]]],
    ];
    for (const [name, opt, views] of sets) {
        for (const night of [false, true]) {
            await page.evaluate(({ name, opt, night }) => { const s = window.__NH_STUDIO; s.clear(); s.paused = true; s.night(night); s.addModel(name, 0, 0, 0.5, { ...opt, night }); }, { name, opt, night });
            const vs = night ? views.slice(0, 1) : views;
            for (let i = 0; i < vs.length; i++) { await V(vs[i]); await shot(`${name}_${night ? 'night' : 'day'}_${['front34', 'rear34', 'mid', 'far'][i]}`); }
        }
    }
    await page.evaluate(() => { const s = window.__NH_STUDIO; s.night(false); });
    // a row of cars with the baked shading
    await page.evaluate(() => window.__NH_STUDIO.grid(['saloon', 'hatch', 'suv', 'pickup', 'van', 'muscle', 'super', 'police'], 0.65, [0xb0121a, 0x1c3f8f, 0xd8dade, 0x1b1d20, 0xe0b020, 0x2c6a3c, 0xe06a18, 0x7a8590]));
    await shot('cars_row');
} catch (e) { problems.push(String(e && e.stack || e)); }
await browser.close();
clearTimeout(deadline);
if (problems.length) { console.log('[vehlook] FAIL\n  ' + problems.join('\n  ')); process.exit(1); }
console.log('[vehlook] done');
