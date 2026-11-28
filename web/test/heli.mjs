// The police helicopter can be shot down. At five stars it comes in and circles; bullets (the real weapon code: a ray against its
// body and tail), blasts and the minigun's stream take its health down; smoke from half health, black smoke and flames near the end;
// at nought it blows up in the air, falls turning and burning and explodes on the ground; the wreck lies smoking and goes; another
// helicopter is sent later if the player is still at five stars.
//
//   node web/build.mjs --lite && node web/test/heli.mjs        (NH_SHOTS=dir for pictures)

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
const shots = process.env.NH_SHOTS ? path.resolve(process.env.NH_SHOTS) : '';
if (shots) fs.mkdirSync(shots, { recursive: true });
const log = (...a) => console.log('[heli]', ...a);
const problems = [];
const check = (ok, what) => { if (!ok) { problems.push(what); log('FAIL', what); } else log('ok  ', what); };
const deadline = setTimeout(() => { console.error('[heli] timed out'); process.exit(3); }, 40 * 60 * 1000);

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    const ev = (fn, a) => page.evaluate(fn, a);
    const frames = (n) => ev((n) => new Promise((r) => { const g = window.__NH, f0 = g.stats.frames, w = () => (g.stats.frames >= f0 + n ? r(true) : setTimeout(w, 30)); w(); setTimeout(() => r(false), 180000); }), n);
    await page.waitForFunction(() => window.__NH.weapons.armed(), null, { timeout: 180000 }).catch(() => {});
    const pic = async (name) => { if (!shots) return; await ev(() => { window.__NH.noDraw = false; }); await frames(3); await page.screenshot({ path: path.join(shots, `${name}.png`) }); };

    // on the open ground of the airfield (nothing between the player and the sky), the way a street's buildings would be in the way
    await ev(() => { const g = window.__NH; if (g.mode !== 'foot') g.exitVehicle && g.exitVehicle(true); });
    await ev(() => { const g = window.__NH; g.player.place(1150, g.world.groundAt(1150, -600, 1e9), -600, 0); });
    await frames(30);
    // the helicopter, at five stars
    await ev(() => { const g = window.__NH; g.police.wanted = 5; g.crimes.response.setHelicopter('on'); g.weapons.equip('minigun', true); });
    await page.waitForFunction(() => !!window.__NH.crimes.response.heli, null, { timeout: 120000 });
    await frames(10);
    let st = await ev(() => { const R = window.__NH.crimes.response, h = R.heli; return { hp: h.hp, dead: h.dead, vis: R.heliMesh.visible }; });
    log(JSON.stringify(st));
    check(st.hp === 1500 && !st.dead && st.vis, `a helicopter comes with its full health (${st.hp})`);

    await ev(() => {
        const g = window.__NH, R = g.crimes.response;
        window.__place = () => { const h = R.heli; if (!h || h.dead) return; const c = g.camera, f = c.getWorldDirection(new c.position.constructor()); if (window.__exact) { h.x = c.position.x + f.x * 45; h.y = c.position.y + f.y * 45; h.z = c.position.z + f.z * 45; R.heliMesh.position.set(h.x, h.y, h.z); R.heliMesh.updateMatrixWorld(true); return; } const fl = Math.hypot(f.x, f.z) || 1; h.x = c.position.x + f.x / fl * 45; h.z = c.position.z + f.z / fl * 45; h.y = Math.max(c.position.y + 4, g.world.groundAt(h.x, h.z, 1e9) + 14); R.heliMesh.position.set(h.x, h.y, h.z); R.heliMesh.updateMatrixWorld(true); };
        window.__hold = setInterval(window.__place, 8);
    });
    // 1. the ray: a shot from the player towards it hits it (the weapon code's own cast)
    const r1 = await ev(() => {
        const g = window.__NH, R = g.crimes.response, h = R.heli, P = g.camera.position;
        window.__place();
        const dx = h.x - P.x, dy = h.y - P.y, dz = h.z - P.z, d = Math.hypot(dx, dy, dz), H = { kind: null };
        g.weapons.cast(P.x, P.y, P.z, dx / d, dy / d, dz / d, 600, H);
        const miss = { kind: null }; g.weapons.cast(P.x, P.y, P.z, -dx / d, 0, -dz / d, 600, miss);
        return { kind: H.kind, ref: H.ref === R, t: H.t, d, miss: miss.kind };
    });
    log(JSON.stringify(r1));
    check(r1.kind === 'heli' && r1.ref, 'a ray towards the helicopter hits it (the real weapon code)');
    check(r1.miss !== 'heli', 'and a ray the other way does not');

    // 2. hits take its health: rounds through the weapon code's own impact
    const r2 = await ev(() => {
        const g = window.__NH, R = g.crimes.response, h = R.heli, P = g.camera.position, W = g.weapons;
        window.__place();
        const dx = h.x - P.x, dy = h.y - P.y, dz = h.z - P.z, d = Math.hypot(dx, dy, dz), H = { kind: null };
        W.cast(P.x, P.y, P.z, dx / d, dy / d, dz / d, 600, H);
        const hp0 = h.hp; W.impact(H, dx / d, dy / d, dz / d, 45, true);
        return { hp0, hp1: h.hp };
    });
    log(JSON.stringify(r2));
    check(r2.hp1 < r2.hp0 && r2.hp0 - r2.hp1 >= 40 && r2.hp0 - r2.hp1 <= 70, `a hit takes its health down (${r2.hp0} -> ${r2.hp1})`);

    await ev(() => { window.__exact = true; });      // (for the real fire the helicopter is held exactly on the line of the sight)
    // 3. real fire: the minigun held down, the helicopter put in front of the camera each frame so that the aim is on it
    await ev(() => { window.__NH.timeScale = 0.15; });
    await page.mouse.move(480, 270); await page.mouse.down(); await page.mouse.up();      // (the click that captures the mouse does not fire)
    await pic('heli_flying');
    const hpBefore = await ev(() => window.__NH.crimes.response.heli.hp);
    await page.mouse.down();
    await page.waitForFunction(() => { const h = window.__NH.crimes.response.heli; return !h || h.hp < 800; }, null, { timeout: 400000 });
    const smoking = await ev(() => { const h = window.__NH.crimes.response.heli; return h ? { hp: h.hp, hurt: 1 - h.hp / 1500 } : null; });
    await pic('heli_hit');
    await page.waitForFunction(() => { const h = window.__NH.crimes.response.heli; return !h || h.dead; }, null, { timeout: 400000 });
    await page.mouse.up();
    await ev(() => { clearInterval(window.__hold); });
    const dead = await ev(() => { const R = window.__NH.crimes.response, h = R.heli; return { dead: !!(h && h.dead), hp: h && h.hp, wait: R.heliWait, y: h && h.y, beam: R.beam.visible }; });
    log(JSON.stringify({ hpBefore, smoking, dead }));
    check(dead.dead && dead.hp === 0, 'real minigun fire shoots it down');
    check(!dead.beam && dead.wait > 60, 'the searchlight goes out and the next one is sent after a wait');
    await pic('heli_down');

    // 4. it falls and explodes on the ground
    await ev(() => { window.__NH.timeScale = 0; });
    await page.waitForFunction(() => { const h = window.__NH.crimes.response.heli; return !h || h.landed; }, null, { timeout: 400000 });
    const crash = await ev(() => { const g = window.__NH, R = g.crimes.response, h = R.heli; return { landed: !!(h && h.landed), y: h && h.y, ground: h && g.world.groundAt(h.x, h.z, h.y + 5), mesh: R.heliMesh.visible, rotor: R.rotor.visible }; });
    log(JSON.stringify(crash));
    check(crash.landed && Math.abs(crash.y - crash.ground - 1.1) < 0.2, 'it falls and lands on the ground');
    check(crash.mesh && !crash.rotor, 'the wreck stays, its rotor gone');
    await pic('heli_wreck');
    // 5. a blast near a fresh one
    await ev(() => { const R = window.__NH.crimes.response; R.heli = null; R.heliMesh.visible = false; R.heliWait = 0; R.rotor.visible = R.rotor2.visible = R.tail.visible = true; });
    await page.waitForFunction(() => !!window.__NH.crimes.response.heli && !window.__NH.crimes.response.heli.dead, null, { timeout: 120000 });
    await frames(5);
    const blast = await ev(() => { const g = window.__NH, R = g.crimes.response, h = R.heli, hp0 = h.hp; g.destruction.blast(h.x + 3, h.y, h.z, 900, 12, { byPlayer: true, noFire: true }); return { hp0, hp1: h.hp, dead: h.dead }; });
    log(JSON.stringify(blast));
    check(blast.hp1 < blast.hp0 - 300, `a blast near it hurts it badly (${blast.hp0} -> ${Math.round(blast.hp1)})`);
    // 6. and the wanted level is untouched, the game is still running
    const end = await ev(() => { const g = window.__NH; return { state: g.state, wanted: g.police.wanted, errs: g.errorLog.length }; });
    check(end.state === 'playing' && end.errs === 0, `the game is running and had no errors (${JSON.stringify(end)})`);
    if (problems.length) { console.error('[heli] FAILED\n  - ' + problems.join('\n  - ')); code = 1; } else log('passed');
} catch (e) { console.error('[heli] the test itself failed:', e.message); code = 1; }
finally { clearTimeout(deadline); await browser.close(); }
process.exit(code);
