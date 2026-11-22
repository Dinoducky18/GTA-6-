// Pictures of the player holding guns and of people who are shot (not part of the smoke test).
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator.html');
const out = process.argv[2] || path.join(here, 'shots');
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
await page.addInitScript(() => { try { localStorage.removeItem('sbs.save.v1'); localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'medium', resScale: 0.8, shadows: false, drawDistance: 500, autoRes: false, manual: { quality: true }, tuned: 1 })); } catch (e) { /* */ } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text().slice(0, 300)); console.log('[console]', m.text().slice(0, 300)); } });
page.on('pageerror', (e) => { errors.push(e.message); console.log('[pageerror]', e.message); });
await page.goto(pathToFileURL(html).href);
await page.waitForFunction(() => window.__NH_started, null, { timeout: 400000 });
await page.click('#btn-play', { force: true, timeout: 60000 });
await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 60000 });
const frames = () => page.evaluate(() => window.__NH.stats.frames);
const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 240000 }); };
const shot = async (name) => { await page.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
await waitFrames(3);
if (await page.evaluate(() => window.__NH.mode === 'drive')) { await page.keyboard.press('KeyF'); await page.waitForFunction(() => !window.__NH.people.seq.active && window.__NH.mode === 'foot', null, { timeout: 240000 }); }
// a camera at the player's front right, looking back at them
const cam = (dist, side, h) => page.evaluate(([dist, side, h]) => {
    const g = window.__NH, p = g.player, yaw = p.yaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), lx = Math.cos(yaw), lz = -Math.sin(yaw);
    const x = p.pos.x + fx * dist + lx * side, z = p.pos.z + fz * dist + lz * side, y = p.pos.y + h;
    g.debugCam = { x, y, z, yaw: Math.atan2(p.pos.x - x, p.pos.z - z), pitch: Math.atan2(p.pos.y + 1.25 - y, Math.hypot(p.pos.x - x, p.pos.z - z)) };
}, [dist, side, h]);
await page.evaluate(() => { const g = window.__NH; g.input.wantLock = false; g.input.clearButtons(); g.hour = 13; g.rig.pitch = -0.05; });
await page.mouse.move(480, 270);
await page.mouse.down({ button: 'right' });
await waitFrames(5);
await page.evaluate(() => { window.__NH.rig.pitch = -0.05; });
await waitFrames(3);
await cam(2.2, -1.6, 1.5); await waitFrames(2); await shot('gun_pistol_front');
await cam(-1.8, -1.2, 1.7); await waitFrames(2); await shot('gun_pistol_behind');
await page.evaluate(() => { const g = window.__NH, L = g.loadouts[g.who]; L.give('m4a1', 6); g.weapons.equip('m4a1', true); });
await waitFrames(5);
await cam(2.2, -1.6, 1.5); await waitFrames(2); await shot('gun_rifle_front');
await cam(0.3, -2.4, 1.4); await waitFrames(2); await shot('gun_rifle_side');
await page.mouse.down({ button: 'left' }); await waitFrames(1); await page.mouse.up({ button: 'left' }); await shot('gun_rifle_fire');
await page.keyboard.press('KeyR'); await waitFrames(1); await shot('gun_rifle_reload');
await page.mouse.up({ button: 'right' });
// someone shot dead, someone wounded
const info = await page.evaluate(() => {
    const g = window.__NH, p = g.player, peds = g.peds;
    const near = peds.list.filter((q) => q.mode !== 'dead').sort((a, b) => ((a.x - p.pos.x) ** 2 + (a.z - p.pos.z) ** 2) - ((b.x - p.pos.x) ** 2 + (b.z - p.pos.z) ** 2));
    if (near.length < 2) return { n: near.length };
    const a = near[0], b = near[1];
    peds.shot(a, 500, a.x - p.pos.x, a.z - p.pos.z, false);
    peds.shot(b, 10, b.x - p.pos.x, b.z - p.pos.z, false);
    g.__a = a; g.__b = b;
    return { n: near.length, a: a.mode, b: b.mode };
});
console.log(JSON.stringify(info));
const camAt = (key, d) => page.evaluate(([key, d]) => { const g = window.__NH, q = g[key]; g.debugCam = { x: q.x + d, y: q.y + 1.5, z: q.z + d, yaw: Math.atan2(-1, -1), pitch: -0.42 }; }, [key, d]);
if (info.n >= 2) {
    await camAt('__b', 1.8); await waitFrames(1); await shot('ped_stagger');
    await camAt('__a', 1.9); await waitFrames(3); await shot('ped_dead');
    await camAt('__b', 2.0); await waitFrames(2); await shot('ped_limp');
}
console.log(errors.length ? 'errors: ' + errors.length : 'no page errors');
await browser.close();
