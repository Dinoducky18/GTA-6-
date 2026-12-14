// Round 29: pictures of the five cars whose bodies come from CC-BY models (web/assets/cars, web/tools/carglb_slim.mjs):
// in the studio from the front and rear three-quarters and the side, by day, with the left front door and the bonnet open, dented at the front left corner, and at night with the lamps on (brake
// lamps lit); then in the city, the five parked along the road by the player. Run once on a build without the
// models (the generated bodies: --tag old) and once with them (--tag new) for side-by-side pictures. No pass or fail
// on the look; exit 1 on a page error or a console error.
//   node web/build.mjs --lite --no-car-models && cp web/dist/SBS-SandboxSimulator-lite.html /tmp/old.html
//   NH_HTML=/tmp/old.html timeout 1500 node web/test/r29cars.mjs --tag old
//   node web/build.mjs --lite && NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 1500 node web/test/r29cars.mjs --tag new
//   (--only studio|city, --out folder: web/test/shots/r29cars by default)
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED } from './lib/frames.mjs';
const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const tag = arg('tag', 'new'), only = arg('only', ''), out = path.resolve(arg('out', path.join(here, 'shots', 'r29cars')));
fs.mkdirSync(out, { recursive: true });
const CARS = [['muscle', 0xc8102e], ['mustang', 0xd4501a], ['challenger', 0x3a1f6e], ['corvette', 0xb8b8bc], ['policecharger', 0x101010]];
const problems = [];
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const watch = (page) => {
    page.on('console', (m) => { if (m.type() === 'error' || /car model/.test(m.text())) { if (m.type() === 'error') problems.push(m.text()); console.log('[console]', m.text().slice(0, 300)); } });
    page.on('pageerror', (e) => { problems.push(e.message); console.log('[pageerror]', e.message); });
};
const info = {};
if (!only || only === 'studio') {
    const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
    watch(page);
    await page.goto(pathToFileURL(html).href + '#studio-manual');
    await page.waitForFunction(() => window.__NH_STUDIO, null, { timeout: 300000 });
    const settle = async (n = 2) => { await page.evaluate((k) => { window.__NH_STUDIO.need = k + 1; }, n); const f0 = await page.evaluate(() => window.__NH_STUDIO.frames); await page.waitForFunction((f) => window.__NH_STUDIO.frames >= f, f0 + n, { timeout: 300000 }); };
    const shot = async (name) => { await settle(2); await page.screenshot({ path: path.join(out, `${name}_${tag}.png`), timeout: 300000 }); console.log('shot', name, tag); };
    for (const [id, paint] of CARS) {
        info[id] = await page.evaluate(([id, paint]) => {
            const S = window.__NH_STUDIO;
            S.clear(); S.night(false);
            const car = S.add(id, 0, 0, 0, { paint });
            S.__car = car;
            const t = S.tris();
            return { glb: !!car.glb, L: car.spec.L, H: car.spec.H, tris: t.tris, calls: t.calls };
        }, [id, paint]);
        const { L, H } = info[id], d = L * 1.15 + 1.2;
        await page.evaluate(([d, h]) => window.__NH_STUDIO.view(d * 0.62, h * 1.05, d * 0.78, 0, h * 0.42, 0, 30), [d, H]);
        await shot(`${id}_front34`);
        await page.evaluate(([d, h]) => window.__NH_STUDIO.view(-d * 0.62, h * 1.15, -d * 0.8, 0, h * 0.42, 0, 30), [d, H]);
        await shot(`${id}_rear34`);
        await page.evaluate(([d, h]) => window.__NH_STUDIO.view(d * 1.05, h * 0.75, 0.05, 0, h * 0.45, 0, 30), [d, H]);
        await shot(`${id}_side`);
        // the left front door and the bonnet open (round 29: the model's own panels on the generated hinges), then shut
        await page.evaluate(() => { const S = window.__NH_STUDIO; S.open('doorFL', 1); S.open('bonnet', 1); });
        await page.evaluate(([d, h]) => window.__NH_STUDIO.view(d * 0.62, h * 1.25, d * 0.78, 0, h * 0.42, 0, 30), [d, H]);
        await shot(`${id}_open`);
        await page.evaluate(() => { const S = window.__NH_STUDIO; S.open('doorFL', 0); S.open('bonnet', 0); });
        // a blow to the front left corner (the cheap crash model's dent: on a body from a model file, carglb.js dentGlb)
        await page.evaluate(([L, H]) => {
            const c = window.__NH_STUDIO.__car, V = c.pos.constructor;
            for (let i = 0; i < 3; i++) c.dent(new V(0.75, H * 0.45, L / 2 - 0.25), new V(-0.45, 0, -0.9).normalize(), 0.28);
        }, [L, H]);
        await page.evaluate(([d, h]) => window.__NH_STUDIO.view(d * 0.62, h * 1.05, d * 0.78, 0, h * 0.42, 0, 30), [d, H]);
        await shot(`${id}_dent`);
        // night: lamps on, the brake held (the brake lamps), the siren on (the police car)
        await page.evaluate(() => {
            const S = window.__NH_STUDIO, c = S.__car;
            S.night(true);
            c.lightsOn = true; c.controls.brake = 1; c.gear = Math.max(c.gear || 0, 1); c.siren = true;
            c.syncVisual(1, 0);
            const u = c.material.userData.uState.value; u.y = Math.max(u.y, 1); u.z = 1;
        });
        await page.evaluate(([d, h]) => window.__NH_STUDIO.view(d * 0.62, h * 1.05, d * 0.78, 0, h * 0.42, 0, 30), [d, H]);
        await shot(`${id}_night_front`);
        await page.evaluate(() => { const c = window.__NH_STUDIO.__car, u = c.material.userData.uState.value; u.y = Math.max(u.y, 1); });
        await page.evaluate(([d, h]) => window.__NH_STUDIO.view(-d * 0.62, h * 1.15, -d * 0.8, 0, h * 0.42, 0, 30), [d, H]);
        await shot(`${id}_night_rear`);
    }
    await page.close();
}
if (!only || only === 'city') {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    watch(page);
    await page.addInitScript(SEED, { quality: 'medium', manual: { quality: true }, autoRes: false, resScale: 1 });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => window.__NH.startGame(false));
    await page.waitForFunction(() => window.__NH.state === 'playing' && window.__NH.vehicle, null, { timeout: 600000 });
    await page.evaluate(() => { window.__NH.hour = 16; });
    await page.waitForTimeout(4000);
    // the five parked in a row at the side of the road ahead; then photo mode (the world stands still) with the camera
    // across the road, looking at the row
    const placed = await page.evaluate((cars) => {
        const g = window.__NH, v = g.vehicle, f = v.forward(new v.pos.constructor());
        const yaw = Math.atan2(f.x, f.z), side = { x: -f.z, z: f.x };      // (side: the right of the road ahead)
        const made = [];
        cars.forEach(([id, paint], i) => {
            const x = v.pos.x + f.x * (10 + i * 6.2) + side.x * 3.4, z = v.pos.z + f.z * (10 + i * 6.2) + side.z * 3.4;
            const c = g.spawnCar(id, x, z, yaw, { paint });
            made.push({ id, glb: !!c.glb });
        });
        window.__row = { cx: v.pos.x + f.x * 22.4 + side.x * 3.4, cz: v.pos.z + f.z * 22.4 + side.z * 3.4, ex: v.pos.x - f.x * 2 - side.x * 5.5, ez: v.pos.z - f.z * 2 - side.z * 5.5, y: v.pos.y };
        return made;
    }, CARS);
    console.log('[r29cars] city:', JSON.stringify(placed));
    await page.waitForTimeout(5000);
    const frameRow = () => page.evaluate(() => {
        const g = window.__NH, R = window.__row, P = g.photo;
        if (!P.on) P.enter('key');
        if (!P.panelHidden) P.togglePanel();
        P.pos.set(R.ex, R.y + 3.2, R.ez);
        const dx = R.cx - R.ex, dz = R.cz - R.ez;
        P.yaw = Math.atan2(dx, dz); P.pitch = Math.atan2(-2.8, Math.hypot(dx, dz)); P.roll = 0; P.fov = 38;
        P.apply(g.camera);
    });
    await frameRow();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: path.join(out, `city_row_${tag}.png`) });
    console.log('shot city_row', tag);
    // the same at night: out of photo mode for the clock to move, the lamps on, back in
    await page.evaluate(() => { const g = window.__NH; g.photo.exit(); g.hour = 21.5; });
    await page.waitForTimeout(5000);
    await page.evaluate(() => { for (const c of window.__NH.vehicles) c.lightsOn = true; });
    await frameRow();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: path.join(out, `city_row_night_${tag}.png`) });
    console.log('shot city_row_night', tag);
    await page.close();
}
if (Object.keys(info).length) fs.writeFileSync(path.join(out, `info_${tag}.json`), JSON.stringify({ html: path.basename(html), info, problems }, null, 1));      // (the studio's triangles and draw calls)
await browser.close();
console.log(problems.length ? `[r29cars] ${problems.length} problems` : '[r29cars] no problems');
process.exit(problems.length ? 1 : 0);
