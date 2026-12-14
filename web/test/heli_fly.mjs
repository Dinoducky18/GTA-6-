// sbs-hd-vehicles: the flyable helicopters (vehicles/heli.js, game/airsea/). The game is stepped by
// its own frame() with a fixed clock (1/30 s) and nothing drawn; the keys go into the input as if
// pressed, the gamepad is a stand-in given to navigator.getGamepads.
//
//   node web/build.mjs --lite && node web/test/heli_fly.mjs            (NH_HTML=<file> for another build)
//
// Checks: the helicopters wait at the Airfield (and the table's other places); getting in; the rotor
// spools up and W lifts it off (take-off); let go it hovers (hover assist); the arrow keys fly it forward,
// A and D turn it; the gamepad's stick and triggers fly it; the assist off leaves the lever where it is;
// S lands it on open ground; it lands on a roof and the player walks out onto the roof; the HUD shows
// altitude and speed; saving in it and beside it, and continuing the save; the police helicopter follows
// an aircraft from two stars; a crash into the ground (falls, burns, the player is thrown clear) and the
// wreck goes back to its pad; the final heist's helicopter getaway (board, roof pick-up, lose the police).
// Exit code 1 on any failed check or page error.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
const log = (...a) => console.log('[heli_fly]', ...a);
const problems = [];
const check = (ok, what) => { if (!ok) { problems.push(what); log('FAIL', what); } else log('ok  ', what); return ok; };
const deadline = setTimeout(() => { console.error('[heli_fly] timed out'); process.exit(3); }, 38 * 60 * 1000);

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    await page.addInitScript(() => {
        try { localStorage.removeItem('sbs.save.v1'); localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'low', resScale: 0.6, shadows: false, drawDistance: 400, autoRes: false, weather: 'clear', traffic: 0.3, people: 0.4 })); } catch (e) { /* ignore */ }
        // a stand-in gamepad the test moves (window.__pad.axes / .buttons)
        const btn = () => ({ pressed: false, value: 0 });
        window.__pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', index: 0, connected: false, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, btn), vibrationActuator: null };
        navigator.getGamepads = () => [window.__pad.connected ? window.__pad : null];
    });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message} ${(e.stack || '').split('\n').slice(0, 3).join(' | ')}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/WebGL|GPU stall|Failed to load resource/.test(m.text())) problems.push(`console error: ${m.text().slice(0, 300)}`); });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    const ev = (fn, a) => page.evaluate(fn, a);
    // the fixed clock, nothing drawn, and a helper that runs n frames
    await ev(() => {
        const g = window.__NH;
        g.noDraw = true; g.clock.getDelta = () => 1 / 30;
        window.__run = (n, each) => { for (let i = 0; i < n; i++) { g.frame(); if (each && each(i) === true) return i; } return n; };
        window.__keys = (list) => { const K = g.input.keys; K.clear(); for (const k of list) K.add(k); };
        window.__heli = () => (g.vehicle && g.vehicle.type === 'heli' ? g.vehicle : null);
        window.__st = () => { const v = window.__heli() || window.__last; if (!v) return null; return { y: +v.pos.y.toFixed(2), alt: +v.alt.toFixed(2), vy: +v.vel.y.toFixed(2), speed: +v.speed.toFixed(2), fwd: +v.forwardSpeed().toFixed(2), yaw: +v.yaw.toFixed(3), rpm: +v.rpm01.toFixed(2), col: +v.col.toFixed(3), onGround: v.onGround, surface: v.surface, hp: Math.round(v.hp), crashed: v.crashed > 0, wreck: v.wreck, assist: v.assist, mode: g.mode }; };
    });
    check(await ev(() => !!window.__NH.airsea && !!window.__NH.heliGetaway), 'the air-and-sea piece is installed (game.airsea, game.heliGetaway)');

    // ---------------------------------------------------------------- 1. waiting at the Airfield
    const slot = await ev(() => {
        const g = window.__NH, sl = g.airsea.slots.find((s) => s.row.id === 'airfield-heli-1');
        g.player.place(sl.row.x - 12, g.world.groundAt(sl.row.x - 12, sl.row.z), sl.row.z, 0);
        if (g.mode === 'drive') g.exitVehicle(true);
        g.player.place(sl.row.x - 12, g.world.groundAt(sl.row.x - 12, sl.row.z), sl.row.z, 0);
        window.__run(90, () => !!sl.vehicle);
        const table = g.airsea.slots.map((s) => `${s.row.id}:${s.kind}`);
        return { table, pending: sl.pending, has: !!sl.vehicle, x: sl.x, z: sl.z, name: sl.vehicle && sl.vehicle.name, type: sl.vehicle && sl.vehicle.type };
    });
    log(JSON.stringify(slot));
    check(slot.table.filter((s) => s.endsWith(':heli')).length >= 4 && slot.table.some((s) => s.endsWith(':boat')), `the spawn table puts helicopters and boats in the fleet (${slot.table.length} rows)`);
    check(slot.has && slot.type === 'heli', `a helicopter waits on the Airfield's apron (${slot.name})`);

    // ---------------------------------------------------------------- 2. in, spool, take off
    let st = await ev(() => {
        const g = window.__NH, sl = g.airsea.slots.find((s) => s.row.id === 'airfield-heli-1'), v = sl.vehicle;
        const p = v.group.position;
        g.player.place(p.x - 3, g.world.groundAt(p.x - 3, p.z), p.z, 0);
        window.__run(3);
        const n = g.nearestEnterable();
        const near = !!(n && n.vehicle === v);
        g.tryEnter();
        window.__run(4);
        window.__last = v;
        return { near, mode: g.mode, isIt: g.vehicle === v, s: window.__st() };
    });
    log(JSON.stringify(st));
    check(st.near && st.mode === 'drive' && st.isIt, 'F at the helicopter gets the player in');
    st = await ev(() => { window.__keys(['KeyW']); window.__run(150); return window.__st(); });
    log('after 5 s of W:', JSON.stringify(st));
    check(st.rpm > 0.9 && !st.onGround && st.alt > 4 && st.vy > 1, `take-off: the rotor spooled up and W lifted it off (alt ${st.alt} m, climbing ${st.vy} m/s)`);
    const hud = await ev(() => { const g = window.__NH, h = g.vehicle.hud(); return { extra: h.extra, speed: h.speed, gear: h.gear, same: g.vehicle.hud() === h }; });
    check(/alt \d+ m/.test(hud.extra) && hud.same, `the HUD shows altitude and climb ("${hud.extra}", gear ${hud.gear}; one object reused)`);
    st = await ev(() => { window.__keys([]); window.__run(120); return window.__st(); });
    log('let go 4 s:', JSON.stringify(st));
    check(Math.abs(st.vy) < 1.2 && st.speed < 3 && !st.onGround, `hover assist: let go, it holds its height (vy ${st.vy} m/s, speed ${st.speed} m/s)`);
    const alt0 = st.alt;
    st = await ev(() => { window.__keys(['ArrowUp']); window.__run(120); return window.__st(); });
    log('nose down 4 s:', JSON.stringify(st));
    check(st.fwd > 10 && st.alt > alt0 - 6, `the cyclic forward (up arrow) flies it forward (${st.fwd} m/s) without losing much height`);
    const yaw0 = st.yaw;
    st = await ev(() => { window.__keys(['KeyD']); window.__run(45); return window.__st(); });
    const dyaw = Math.abs(Math.atan2(Math.sin(st.yaw - yaw0), Math.cos(st.yaw - yaw0)));
    check(dyaw > 0.5, `D turns it (pedals: ${dyaw.toFixed(2)} rad in 1.5 s)`);
    st = await ev(() => { window.__keys([]); window.__run(240); return window.__st(); });
    check(st.speed < 6, `let go, the assist brings it back to a hover (${st.speed} m/s)`);

    // ---------------------------------------------------------------- 3. the gamepad
    st = await ev(() => {
        const g = window.__NH, P = window.__pad;
        // (round 30: a pad's input counts once it has been seen at rest, so the pad is connected at rest for a frame first)
        P.connected = true; window.__run(1); P.axes[1] = -1; P.buttons[7] = { pressed: true, value: 1 };
        const s0 = window.__st();
        window.__run(90);
        const s1 = window.__st();
        P.axes[1] = 0; P.buttons[7] = { pressed: false, value: 0 }; P.buttons[5] = { pressed: true, value: 1 };
        window.__run(30);
        const s2 = window.__st();
        P.buttons[5] = { pressed: false, value: 0 }; P.connected = false;
        g.input.lastDevice = 'keyboard';
        window.__run(60);
        return { s0, s1, s2, dev: g.input.lastDevice };
    });
    log('gamepad:', JSON.stringify(st));
    check(st.s1.fwd > st.s0.fwd + 5 && st.s1.y > st.s0.y + 3, `the gamepad flies it: stick forward speeds it up, RT climbs (fwd ${st.s0.fwd} -> ${st.s1.fwd}, y ${st.s0.y} -> ${st.s1.y})`);
    const dpad = Math.abs(Math.atan2(Math.sin(st.s2.yaw - st.s1.yaw), Math.cos(st.s2.yaw - st.s1.yaw)));
    check(dpad > 0.3, `RB turns it (${dpad.toFixed(2)} rad)`);

    // ---------------------------------------------------------------- 4. assist off: the lever stays
    st = await ev(() => {
        const g = window.__NH; g.settings.heliHover = false;
        window.__keys(['KeyW']); window.__run(20);
        window.__keys([]); window.__run(2);
        const a = window.__st(); window.__run(30); const b = window.__st();
        g.settings.heliHover = true; window.__run(60);
        return { a, b, back: window.__st().assist };
    });
    log('assist off:', JSON.stringify(st));
    check(!st.a.assist && Math.abs(st.a.col - st.b.col) < 0.01 && st.back, `with the assist off the collective stays where it was put (${st.a.col} / ${st.b.col}) and the setting switches it back`);

    // ---------------------------------------------------------------- 5. landing on open ground
    st = await ev(() => {
        const g = window.__NH, v = g.vehicle;
        // over the apron again, 30 m up
        const o = g.airsea.findOpen(1250, -650, 120, 10);
        v.pos.set(o.x, o.y + 30, o.z); v.vel.set(0, 0, 0); v.prevPos.copy(v.pos);
        window.__keys([]); window.__run(30);
        window.__keys(['KeyS']);
        const i = window.__run(600, () => g.vehicle.onGround);
        window.__keys([]); window.__run(20);
        return { i, s: window.__st() };
    });
    log('landing:', JSON.stringify(st));
    check(st.s.onGround && !st.s.crashed && st.s.hp > 900 && st.s.surface === 'ground', `S brings it down to a landing on open ground in ${(st.i / 30).toFixed(1)} s (hp ${st.s.hp})`);
    // saving in it and beside it
    st = await ev(() => {
        const g = window.__NH;
        const inIt = g.save('auto', true);
        const safe = g.safeToSave();
        g.exitVehicle();
        window.__run(10);
        const out = g.mode === 'foot';
        const beside = g.save('auto', true);
        return { inIt, safe, out, beside };
    });
    check(st.inIt && st.safe && st.out && st.beside, `saving in the landed helicopter (safe: ${st.safe}) and beside it after getting out`);
    st = await ev(() => { window.__NH.startGame(true); return true; }).then(() => page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 })).then(() => ev(() => { const g = window.__NH; g.noDraw = true; g.clock.getDelta = () => 1 / 30; window.__run(30); return { state: g.state, mode: g.mode, slots: g.airsea.slots.length }; }));
    check(st.state === 'playing' && st.slots > 0, `the save continues (${JSON.stringify(st)})`);

    // ---------------------------------------------------------------- 6. a roof
    st = await ev(() => {
        const g = window.__NH;
        const sl = g.airsea.slots.find((s) => s.row.id === 'airfield-heli-1');
        const roof = g.airsea.findRoof(-60, 560, 400, 14, 140, 12);
        if (!roof) return { roof: null };
        if (g.mode === 'drive') g.exitVehicle(true);
        // a helicopter of the table over the roof (made if the fleet dropped it)
        let v = sl.vehicle;
        if (!v || !g.vehicles.includes(v)) { g.fleet.spawn(sl); v = sl.vehicle; }
        v.reset();
        g.enterVehicle(v); window.__last = v; v.rpm01 = 1;
        v.pos.set(roof.x, roof.y + v.skid + 12, roof.z); v.vel.set(0, 0, 0); v.prevPos.copy(v.pos);
        window.__keys([]); window.__run(20);
        window.__keys(['KeyS']);
        const i = window.__run(400, () => v.onGround);
        window.__keys([]); window.__run(20);
        const s = window.__st();
        g.exitVehicle();
        window.__run(30);
        const py = g.player.pos.y;
        return { roof: { x: roof.x, z: roof.z, y: roof.y }, i, s, out: g.mode, py: +py.toFixed(2), plat: g.world.platforms.some((p) => p.roof && Math.abs(p.y0 - roof.y) < 0.1) };
    });
    log('roof:', JSON.stringify(st));
    if (check(!!st.roof, 'a flat roof is found in Downtown')) {
        check(st.s.onGround && st.s.surface === 'roof' && !st.s.crashed && Math.abs(st.s.y - (st.roof.y + 1.27)) < 0.6, `it lands on the roof (${st.roof.y.toFixed(1)} m; skids at ${(st.s.y - 1.27).toFixed(1)} m)`);
        check(st.out === 'foot' && Math.abs(st.py - st.roof.y) < 1.2, `the player gets out onto the roof (stands at ${st.py} m)`);
    }

    // ---------------------------------------------------------------- 7. the police follow an aircraft
    st = await ev(() => {
        const g = window.__NH, v = window.__last;
        if (g.mode === 'drive') g.exitVehicle(true);
        v.reset(); g.enterVehicle(v); v.rpm01 = 1;
        window.__keys(['KeyW']); window.__run(90);
        window.__keys([]);
        g.police.wanted = 2; g.police.seenTimer = 0;
        const i = window.__run(400, () => !!g.crimes.response.heli);
        window.__run(200);
        const R = g.crimes.response, h = R.heli, P = v.pos;
        return { came: !!h, i, chasing: R.chasingAir, d: h ? Math.round(Math.hypot(h.x - P.x, h.y - P.y, h.z - P.z)) : -1, alt: h ? Math.round(h.y - P.y) : 0, blocks: R.blocks.length };
    });
    log('police:', JSON.stringify(st));
    check(st.came && st.chasing && st.d < 200 && st.blocks === 0, `at two stars in the air the police helicopter comes and follows (${st.d} m away, ${st.alt} m above; no road blocks)`);
    await ev(() => { const g = window.__NH; g.police.wanted = 0; g.crimes.response.setHelicopter('auto'); window.__run(60); });

    // ---------------------------------------------------------------- 8. a crash
    st = await ev(() => {
        const g = window.__NH, v = window.__last;
        if (g.mode === 'drive') g.exitVehicle(true);
        v.reset(); g.enterVehicle(v); v.rpm01 = 1;
        const o = g.airsea.findOpen(1300, -680, 160, 10);
        v.pos.set(o.x, o.y + 40, o.z); v.prevPos.copy(v.pos); v.vel.set(12, -28, 0);
        const before = g.weapons.health;
        window.__keys([]);
        const i = window.__run(200, () => v.wreck);
        window.__run(30);
        const s = window.__st();
        return { i, s, mode: g.mode, hurt: before - g.weapons.health, stats: { ...g.airsea.stats } };
    });
    log('crash:', JSON.stringify(st));
    check(st.s.crashed && st.s.wreck && st.mode === 'foot' && st.hurt > 0 && st.stats.crashes > 0, `a dive into the ground breaks it: it burns, the player is thrown clear and hurt (${st.hurt})`);
    st = await ev(() => {
        const g = window.__NH, v = window.__last;
        g.player.place(v.home.x + 300, g.world.groundAt(v.home.x + 300, v.home.z), v.home.z, 0);
        window.__run(900, () => !v.wreck);
        return { wreck: v.wreck, hp: v.hp, d: Math.round(Math.hypot(v.pos.x - v.home.x, v.pos.z - v.home.z)) };
    });
    check(!st.wreck && st.hp > 0 && st.d < 2, `the wreck goes and a new helicopter stands on its pad (${st.d} m from it)`);
    // the wall: flown into a hangar at speed it is hurt
    st = await ev(() => {
        const g = window.__NH, v = window.__last;
        if (g.mode === 'drive') g.exitVehicle(true);
        v.reset(); g.enterVehicle(v); v.rpm01 = 1;
        const z = -688 + 0, x = 640 + 140;      // a hangar on the Airfield's north side (RUNWAY.x0 + 140, z - 128)
        v.pos.set(x, g.world.groundAt(x, z + 40) + 6, z + 40); v.prevPos.copy(v.pos);
        v.quat.setFromAxisAngle(new v.pos.constructor(0, 1, 0), Math.PI); v.vel.set(0, 0, -30);
        const hp0 = v.hp;
        window.__run(60, () => v.hp < hp0);
        window.__run(10);
        return { hp0, hp: Math.round(v.hp), crashed: v.crashed > 0 };
    });
    check(st.hp < st.hp0, `flown into a hangar's wall it is damaged (${st.hp0} -> ${st.hp}${st.crashed ? ', broken' : ''})`);
    await ev(() => { const g = window.__NH; if (g.mode === 'drive') g.exitVehicle(true); window.__run(10); const v = window.__last; v.reset(); window.__run(10); });

    // ---------------------------------------------------------------- 9. the getaway
    st = await ev(() => {
        const g = window.__NH, H = g.heliGetaway;
        if (g.mode === 'drive') g.exitVehicle(true);
        g.player.place(1000, g.world.groundAt(1000, -620), -620, 0);
        window.__run(10);
        let result = null;
        const ok = H.start({ from: { x: 1000, z: -620 }, done: (r) => { result = r; } });
        const h = H.heli;
        const p1 = H.phase;
        g.enterVehicle(h); window.__last = h;
        window.__run(5);
        const p2 = H.phase, R = H.roof;
        // over the crew and down
        h.rpm01 = 1; h.pos.set(R.x + 2, R.y + h.skid + 10, R.z); h.vel.set(0, 0, 0); h.prevPos.copy(h.pos);
        window.__keys(['KeyS']);
        window.__run(500, () => H.phase !== 'pickup');
        window.__keys([]);
        const p3 = H.phase, stars = g.police.wanted;
        // up and away, far from the police helicopter
        window.__keys(['KeyW']); window.__run(60);
        window.__keys([]);
        const pol = () => g.crimes.response.heli;
        window.__run(200, () => !!pol());
        h.pos.set(h.pos.x + 2500, h.pos.y + 60, h.pos.z - 800); h.prevPos.copy(h.pos); h.vel.set(0, 0, 0);
        window.__run(1200, () => result !== null);
        return { ok, p1, p2, p3, stars, result, phase: H.phase, stats: { ...H.stats }, onRoof: R.onRoof };
    });
    log('getaway:', JSON.stringify(st));
    check(st.ok && st.p1 === 'board' && st.p2 === 'pickup', 'the getaway starts: a helicopter by the vault, then the crew on a roof');
    check(st.p3 === 'escape' && st.stars >= 4, `landing by the crew picks them up (${st.onRoof ? 'on a roof' : 'on open ground'}) and the police come (${st.stars} stars)`);
    check(st.result === true && st.phase === 'off', 'losing the police helicopter ends the getaway: done(true)');
    check(await ev(() => window.__NH.finale && window.__NH.finale.options().escapes.find((e) => e.id === 'heli').open), 'the finale\'s board offers "By helicopter"');
} catch (e) {
    problems.push(`test error: ${e.stack || e.message}`);
}
clearTimeout(deadline);
for (const p of problems) log('PROBLEM', p);
code = problems.length ? 1 : 0;
log(code ? `FAILED (${problems.length})` : 'all checks passed');
await browser.close();
process.exit(code);
