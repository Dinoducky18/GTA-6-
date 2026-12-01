// Round 18: the same views before and after: round tanks in the Rustbelt (Medley), open ground by
// the buildings of Downtown (Coral Gables) and a car blown up (the flash a moment after). Full or
// Light build, drawn by software at 640 x 360, High quality, 13:00.
//   NH_HTML=<file> NH_SHOTS=<dir> NH_TAG=before|after timeout 2400 node web/test/r18_shots.mjs
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator.html'));
const dir = path.resolve(process.env.NH_SHOTS || path.join(here, 'shots', 'r18')), tag = process.env.NH_TAG || 'after';
fs.mkdirSync(dir, { recursive: true });
const log = (...a) => console.log('[r18shots]', ...a);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    page.on('pageerror', (e) => { log('page error', e.message); code = 1; });
    await page.addInitScript(() => { try { localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'high', resScale: 1, autoRes: false, manual: { quality: true, resScale: true }, weather: 'clear', traffic: 0.3, people: 0.3, slowmo: 'off' })); } catch (e) { /* */ } });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await page.waitForFunction(() => window.__NH.state === 'playing' && window.__NH.vehicle, null, { timeout: 300000 });
    const ev = (fn, a) => page.evaluate(fn, a);
    const wait = (ms) => page.waitForTimeout(ms);
    const goTo = (x, z, yaw) => ev(([x, z, yaw]) => { const g = window.__NH, v = g.vehicle; g.hour = 13; if (g.timeScale !== undefined) g.timeScale = 1; v.place(x, g.world.groundAt(x, z, 1e9) + 0.6, z, yaw); v.vel && v.vel.set && v.vel.set(0, 0, 0); g.input.poll = () => { const s = g.input.state; s.throttle = 0; s.brake = 1; s.steer = 0; }; }, [x, z, yaw]);
    // 1. tanks: find the nearest big cylinder round the Rustbelt
    await goTo(977, 475, 0);
    await wait(45000);
    const tank = await ev(() => {
        const g = window.__NH, P = g.vehicle.pos, m = new (g.camera.matrix.constructor)(), out = [];
        g.scene.traverse((o) => {
            if (!o.isInstancedMesh || !o.geometry || o.geometry.type !== 'CylinderGeometry') return;
            for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); const e = m.elements, r = Math.hypot(e[0], e[1], e[2]); if (r >= 4) out.push({ x: e[12], y: e[13], z: e[14], r, d: Math.hypot(e[12] - P.x, e[14] - P.z) }); }
        });
        out.sort((a, b) => a.d - b.d);
        return out[0] || null;
    });
    log('tank', JSON.stringify(tank));
    if (tank) {
        const d = tank.r * 2.2 + 14, a = 0.6, x = tank.x - Math.sin(a) * d, z = tank.z - Math.cos(a) * d;
        await goTo(x, z, a);
        await wait(25000);
        await page.screenshot({ path: path.join(dir, `tank_${tag}.png`) });
        // the factory roofs round about, from higher up
    }
    // 2. open ground by the buildings of Downtown (Coral Gables)
    await goTo(60, 560, 2.2);
    await wait(40000);
    await page.screenshot({ path: path.join(dir, `lot_${tag}.png`) });
    await goTo(985, 430, 1.2);
    await wait(30000);
    await page.screenshot({ path: path.join(dir, `industry_${tag}.png`) });
    // 3. a car blown up 14 m ahead
    const blast = await ev(() => { const g = window.__NH, v = g.vehicle, f = v.forward ? v.forward(new v.pos.constructor()) : { x: Math.sin(v.yaw), z: Math.cos(v.yaw) }; return { x: v.pos.x + f.x * 14, z: v.pos.z + f.z * 14 }; });
    await ev(([x, z]) => { const g = window.__NH; g.ordnance.boom(x, g.world.groundAt(x, z, 1e9) + 0.5, z, 'c4'); }, [blast.x, blast.z]);
    await wait(250);
    await page.screenshot({ path: path.join(dir, `blast_${tag}.png`) });
    await wait(1500);
    await page.screenshot({ path: path.join(dir, `blast2_${tag}.png`) });
} catch (e) { log('failed', e.message); code = 1; }
finally { await browser.close(); }
process.exit(code);
