// sbs-hd-vehicles: the small plane (vehicles/plane.js, the Cessna) on the Airfield's runway. The game
// is stepped by its own frame() with a fixed clock (1/30 s) and nothing drawn; the keys go into the
// input as if pressed.
//
//   node web/build.mjs --lite && node web/test/plane.mjs            (NH_HTML=<file> for another build)
//
// Checks: it waits on the apron; getting in; W opens the throttle and it rolls; take-off from the
// runway (rotate with the down arrow); the stall warning when it is pulled up with the power off; a
// landing on the runway flown by a simple autopilot on the keys, then the brakes; saving on the ground in
// it and beside it; a dive into the ground is a crash and the aircraft is back on the apron; the police
// helicopter follows it from two stars. Exit code 1 on any failed check or page error.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
const log = (...a) => console.log('[plane]', ...a);
const problems = [];
const check = (ok, what) => { if (!ok) { problems.push(what); log('FAIL', what); } else log('ok  ', what); return ok; };
const deadline = setTimeout(() => { console.error('[plane] timed out'); process.exit(3); }, 38 * 60 * 1000);

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    await page.addInitScript(() => {
        try { localStorage.removeItem('sbs.save.v1'); localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'low', resScale: 0.6, shadows: false, drawDistance: 400, autoRes: false, weather: 'clear', traffic: 0.3, people: 0.4 })); } catch (e) { /* ignore */ }
    });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message} ${(e.stack || '').split('\n').slice(0, 3).join(' | ')}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/WebGL|GPU stall|Failed to load resource/.test(m.text())) problems.push(`console error: ${m.text().slice(0, 300)}`); });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    const ev = (fn, a) => page.evaluate(fn, a);
    await ev(() => {
        const g = window.__NH;
        g.noDraw = true; g.clock.getDelta = () => 1 / 30;
        g.settings.weather = 'clear';
        window.__run = (n, each) => { for (let i = 0; i < n; i++) { if (each && each(i) === true) return i; g.frame(); } return n; };
        window.__keys = (list) => { const K = g.input.keys; K.clear(); for (const k of list) K.add(k); };
        // the nose's attitude (negative: nose up) and a pilot that holds a pitch with the arrow keys
        const E = new (g.camera.rotation.constructor)();
        window.__pitch = (v) => E.setFromQuaternion(v.quat, 'YXZ').x;
        window.__hold = (v, want, keys) => { const p = window.__pitch(v); if (p > want + 0.012) keys.push('ArrowDown'); else if (p < want - 0.012) keys.push('ArrowUp'); return keys; };
        window.__st = () => { const v = window.__p; return { x: Math.round(v.pos.x), y: +v.pos.y.toFixed(1), alt: Math.round(v.pos.y - g.world.groundAt(v.pos.x, v.pos.z, v.pos.y + 2)), vy: +v.vel.y.toFixed(2), speed: +v.speed.toFixed(1), thr: +v.throttle.toFixed(2), onGround: v.onGround, stalling: v.stalling, warn: !!v.stallWarn, crashed: v.crashed > 0, mode: g.mode }; };
    });
    check(await ev(() => !!window.__NH.airsea), 'the air-and-sea piece is installed');

    // ---------------------------------------------------------------- the Cessna on the apron
    let st = await ev(() => {
        const g = window.__NH;
        if (g.mode === 'drive') g.exitVehicle(true);
        const sl = g.fleet.slots.find((s) => s.kind === 'plane' && /Cessna/.test(s.name) && Math.hypot(s.x - 1150, s.z + 600) < 700);
        g.player.place(sl.x - 8, g.world.groundAt(sl.x - 8, sl.z), sl.z, 0);
        if (!sl.vehicle) g.fleet.spawn(sl);
        window.__run(10);
        const v = window.__p = sl.vehicle;
        g.player.place(v.group.position.x - 4, g.world.groundAt(v.group.position.x - 4, v.group.position.z), v.group.position.z, 0);
        window.__run(3);
        const n = g.nearestEnterable();
        g.tryEnter(); window.__run(3);
        return { name: v.name, near: !!(n && n.vehicle === v), mode: g.mode, isIt: g.vehicle === v };
    });
    check(st.near && st.isIt && st.mode === 'drive', `the ${st.name} waits on the apron and F gets the player in`);

    // ---------------------------------------------------------------- the runway: roll, rotate, climb
    st = await ev(() => {
        const g = window.__NH, v = window.__p;
        // the west end of the runway, facing east along it
        v.place(700, 0, -560, Math.PI / 2);
        window.__keys(['KeyW']);
        window.__run(60);
        const roll = window.__st();
        // rotate past 26 m/s
        // rotate past 33 m/s to about 7 degrees nose up, and climb at that
        const i = window.__run(1500, () => { window.__keys(window.__hold(v, v.speed > 33 ? -0.12 : 0, ['KeyW'])); return !v.onGround && window.__st().alt > 25; });
        window.__keys(['KeyW']);
        window.__run(30);
        return { roll, i, s: window.__st() };
    });
    log('take-off:', JSON.stringify(st));
    check(st.roll.thr > 0.5 && st.roll.speed > 3 && st.roll.onGround, `W opens the throttle and it rolls down the runway (${st.roll.speed} m/s)`);
    check(!st.s.onGround && st.s.alt > 20 && !st.s.crashed && st.s.x < 1660, `take-off from the runway (${st.s.alt} m up after ${(st.i / 30).toFixed(0)} s, at x ${st.s.x})`);

    // ---------------------------------------------------------------- the stall warning
    st = await ev(() => {
        const g = window.__NH, v = window.__p, s0 = g.airsea.stats.stalls;
        // climb to a safe height, then power off and pull
        v.pos.y += 250; v.prevPos.copy(v.pos);
        window.__keys(['ArrowDown', 'KeyS']);
        let warn = false, stall = false;
        window.__run(450, () => { const s = window.__st(); warn = warn || s.warn || s.stalling; stall = stall || s.stalling; return stall && g.airsea.stats.stalls > s0; });
        const extra = v.hud().extra;
        window.__keys(['KeyW', 'ArrowUp']);
        window.__run(150);
        window.__keys(['KeyW']);
        window.__run(60);
        return { warn, stall, told: g.airsea.stats.stalls - s0, extra, s: window.__st() };
    });
    log('stall:', JSON.stringify(st));
    check(st.warn && st.told > 0, `pulled up with the power off the stall warning sounds (${st.told} warnings; HUD "${st.extra}")`);
    check(!st.s.crashed && !st.s.onGround, 'nose down and power: it flies again');

    // ---------------------------------------------------------------- the landing
    st = await ev(() => {
        const g = window.__NH, v = window.__p;
        const gy = g.world.groundAt(760, -560);
        // on the approach: 30 m up, 40 m/s, level, lined up with the runway
        v.place(700, 0, -560, Math.PI / 2);
        v.pos.set(640, gy + 30, -560); v.prevPos.copy(v.pos); v.vel.set(40, 0, 0); v.onGround = false; v.throttle = 0.35; v.airborneFor = 5;
        // a simple autopilot on the keys: sink at about 2 m/s, keep the speed
        let touched = -1, maxSink = 0;
        const i = window.__run(1800, (k) => {
            const keys = [];
            if (v.onGround) { if (touched < 0) { touched = k; maxSink = -v.vel.y; } keys.push('KeyS'); window.__keys(keys); return v.speed < 2; }
            const vy = v.vel.y, alt = v.pos.y - gy;
            const want = alt > 6 ? -2 : -0.8;
            // the nose's attitude from the sink rate wanted (a little nose up), the power for about 36 m/s
            const pw = Math.max(-0.2, Math.min(0.08, -0.06 - (want - vy) * 0.04));
            window.__hold(v, pw, keys);
            if (v.speed < 34) keys.push('KeyW'); else if (v.speed > 40) keys.push('KeyS');
            window.__keys(keys);
            return false;
        });
        window.__keys([]);
        window.__run(10);
        return { i, touched, s: window.__st() };
    });
    log('landing:', JSON.stringify(st));
    check(st.touched > 0 && st.s.onGround && !st.s.crashed && st.s.speed < 3 && st.s.x > 640 && st.s.x < 1660, `a landing on the runway and the brakes bring it to a stop (x ${st.s.x}, ${st.s.speed} m/s)`);

    // ---------------------------------------------------------------- saving in it and beside it
    st = await ev(() => {
        const g = window.__NH;
        const safe = g.safeToSave(), inIt = g.save('auto', true);
        g.exitVehicle(); window.__run(10);
        const out = g.mode === 'foot', beside = g.save('auto', true);
        return { safe, inIt, out, beside };
    });
    check(st.safe && st.inIt && st.out && st.beside, 'saving in the plane on the ground and beside it after getting out');

    // ---------------------------------------------------------------- the police follow it
    st = await ev(() => {
        const g = window.__NH, v = window.__p;
        g.enterVehicle(v);
        v.pos.set(900, g.world.groundAt(900, -560) + 120, -560); v.prevPos.copy(v.pos); v.vel.set(40, 0, 0); v.onGround = false; v.throttle = 0.6;
        g.police.wanted = 2;
        const i = window.__run(300, () => !!g.crimes.response.heli);
        const R = g.crimes.response;
        const out = { came: !!R.heli, air: R.chasingAir, i };
        g.police.wanted = 0; R.setHelicopter('auto');
        return out;
    });
    check(st.came && st.air, `from two stars in the air the police helicopter is sent after the plane (after ${(st.i / 30).toFixed(1)} s)`);

    // ---------------------------------------------------------------- a crash
    st = await ev(() => {
        const g = window.__NH, v = window.__p;
        v.pos.set(1000, g.world.groundAt(1000, -600) + 60, -600); v.prevPos.copy(v.pos); v.vel.set(30, -40, 0); v.onGround = false;
        window.__keys([]);
        const i = window.__run(200, () => v.crashed > 0);
        const crashed = v.crashed > 0;
        window.__run(150);
        const back = Math.hypot(v.pos.x - v.home.x, v.pos.z - v.home.z);
        return { i, crashed, back: Math.round(back), mode: g.mode };
    });
    check(st.crashed && st.back < 3, `a dive into the ground is a crash, and the aircraft is back on the apron (${st.back} m from its place)`);
} catch (e) {
    problems.push(`test error: ${e.stack || e.message}`);
}
clearTimeout(deadline);
for (const p of problems) log('PROBLEM', p);
code = problems.length ? 1 : 0;
log(code ? `FAILED (${problems.length})` : 'all checks passed');
await browser.close();
process.exit(code);
