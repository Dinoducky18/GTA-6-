// Pictures of body shop work in the studio (no island): three cars with kits, wraps and
// paint, from the front and the rear three-quarters, one at night with its neon, and a
// gun with three finishes (not part of the smoke test).
//   node web/test/bodylook.mjs [folder]          (NH_HTML picks the build; the lite one is enough)
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
const out = process.argv[2] || path.join(here, 'shots');
fs.mkdirSync(out, { recursive: true });
const VW = +(process.env.NH_W || 960), VH = +(process.env.NH_H || 540);
const only = (process.env.NH_ONLY || '').split(',').filter(Boolean);
const problems = [];
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: VW, height: VH } });
page.on('console', (m) => { if (m.type() === 'error') { problems.push(m.text()); console.log('[console]', m.text().slice(0, 300)); } });
page.on('pageerror', (e) => { problems.push(e.message); console.log('[pageerror]', e.message); });
await page.goto(pathToFileURL(html).href + '#studio-manual');
await page.waitForFunction(() => window.__NH_STUDIO && window.__NH_LOOK, null, { timeout: 120000 });
const settle = async (n = 2) => { await page.evaluate((k) => { window.__NH_STUDIO.need = k + 1; }, n); const f0 = await page.evaluate(() => window.__NH_STUDIO.frames); await page.waitForFunction((f) => window.__NH_STUDIO.frames >= f, f0 + n, { timeout: 180000 }); };
const shot = async (name) => { await settle(2); await page.screenshot({ path: path.join(out, name + '.png'), timeout: 300000 }); console.log('shot', name); };
const CARS = [
    ['muscle', { paint: 0x1e5bd8, finish: 'pearl', look: { livery: 'flames', livA: 0xff8a1a, livB: 0xffc837, stripes: 'none', kit: { front: 'splitter', skirts: 'skirts', rear: 'diffuser', spoiler: 'wing', bonnet: 'scoop', flares: 'none', roof: 'none', exhaust: 'quad' }, ride: -1, wheel: 1, plate: 'SBS2026', grille: 'black', headTint: 'smoked', neon: 0xff4fa3 } }],
    ['hatch', { paint: 0xf4f4f4, finish: 'gloss', look: { livery: 'number', livA: 0xffffff, livB: 0x111111, livNum: 44, stripes: 'racing', stripeCol: 0xc8102e, twoTone: 'roof', paint2: 0x111111, kit: { front: 'lip', skirts: 'aero', rear: 'race', spoiler: 'wing', bonnet: 'vented', flares: 'flares', roof: 'none', exhaust: 'single' }, mirrors: 0xc8102e, ride: -2, plate: 'HOTHATCH' } }],
    ['suv', { paint: 0x4f5a3a, finish: 'matte', look: { livery: 'woodland', livA: 0x2b2d31, livB: 0x8b5a2b, kit: { front: 'bull', rear: 'race', spoiler: 'lip', bonnet: 'carbon', flares: 'flares', roof: 'rack', exhaust: 'side' }, ride: 2, wheel: -1, headTint: 'yellow', tailTint: 'smoked', plate: 'MUDDY' } }],
    ['super', { paint: 0x111111, finish: 'carbon', look: { livery: 'shards', livA: 0x14b8a6, livB: 0xff4fa3, kit: { front: 'splitter', skirts: 'aero', rear: 'race', spoiler: 'bigwing', bonnet: 'none', roof: 'scoop', exhaust: 'twin' } } }],
];
for (const [id, st] of CARS) {
    if (only.length && !only.includes(id)) continue;
    await page.evaluate(([id, st]) => {
        const S = window.__NH_STUDIO, K = window.__NH_LOOK;
        S.clear(); S.night(false);
        const car = S.add(id, 0, 0, 0, { paint: st.paint, finish: st.finish });
        K.setFinish(car.material, st.finish, st.paint);
        K.dressLook(car, { ...K.LOOK0, ...st.look, kit: { ...K.LOOK0.kit, ...st.look.kit } }, { renderer: S.renderer, night: () => (S.isNight ? 1 : 0) });
        S.__car = car;
    }, [id, st]);
    await page.waitForFunction(() => window.__NH_LOOK.kitsWaiting() === 0 && (window.__NH_STUDIO.__car.kitMeshes || []).length > 0, null, { timeout: 60000 }).catch(() => console.log('kit did not arrive for', id));
    const dims = await page.evaluate(() => { const c = window.__NH_STUDIO.__car; return { L: c.spec.L, H: c.spec.H }; });
    const d = dims.L * 1.15 + 1.2, h = dims.H;
    await page.evaluate(([d, h]) => window.__NH_STUDIO.view(d * 0.62, h * 1.05, d * 0.78, 0, h * 0.42, 0, 30), [d, h]);
    await shot(`look_${id}_front34`);
    await page.evaluate(([d, h]) => window.__NH_STUDIO.view(-d * 0.62, h * 1.15, -d * 0.8, 0, h * 0.42, 0, 30), [d, h]);
    await shot(`look_${id}_rear34`);
    await page.evaluate(([d, h]) => window.__NH_STUDIO.view(d * 1.05, h * 0.75, 0.05, 0, h * 0.45, 0, 30), [d, h]);
    await shot(`look_${id}_side`);
}
if (!only.length || only.includes('night')) {
    await page.evaluate(() => { const S = window.__NH_STUDIO; S.night(true); S.isNight = true; for (const c of S.cars) { c.lightsOn = true; c.syncVisual(1, 0); } });
    await shot('look_night');
}
await browser.close();
console.log(problems.length ? `${problems.length} problems` : 'no problems');
process.exit(problems.length ? 1 : 0);
