// Explosives and launchers (game/ordnance.js): every item bought at Harbor Arms; C-4 placed on a car (it rides
// with the car) and on a wall, set off with the remote (the I key); a proximity mine set off by a passing car; a
// grenade cooked until it goes off in the hand (the N key held); a smoke cloud blocking a line of sight; a rocket
// that brings the police helicopter down (the heli.mjs set-up at the airfield); a homing lock on a car (the right
// mouse button held on it) and the rocket that follows. The frame cost of five C-4 charges at once in a busy street,
// a rocket into the helicopter and smoke in a crowd: the game's own script time per frame, before and during.
//
//   node web/build.mjs --lite && node web/test/explosives.mjs        (NH_SHOTS=dir for pictures; NH_QUALITY=low|high)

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
const quality = process.env.NH_QUALITY || '';
const log = (...a) => console.log('[explosives]', ...a);
const problems = [];
const check = (ok, what) => { if (!ok) { problems.push(what); log('FAIL', what); } else log('ok  ', what); };
const deadline = setTimeout(() => { console.error('[explosives] timed out'); process.exit(3); }, 50 * 60 * 1000);

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
    await page.evaluate((q) => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } if (q && g.settings) { Object.assign(g.settings, { quality: q, shadows: q !== 'low', autoRes: false }); g.ui.changed('all'); } }, quality);
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    const ev = (fn, a) => page.evaluate(fn, a);
    const frames = (n) => ev((n) => new Promise((r) => { const g = window.__NH, f0 = g.stats.frames, w = () => (g.stats.frames >= f0 + n ? r(true) : setTimeout(w, 30)); w(); setTimeout(() => r(false), 180000); }), n);
    // game seconds (the game's own clock, whatever the frame rate)
    const secs = (s) => ev((s) => new Promise((r) => { const g = window.__NH, t0 = g.realTime, w = () => (g.realTime >= t0 + s ? r(true) : setTimeout(w, 30)); w(); setTimeout(() => r(false), 240000); }), s);
    await page.waitForFunction(() => window.__NH.weapons.armed(), null, { timeout: 180000 }).catch(() => {});
    const pic = async (name) => { if (!shots) return; await frames(3); await page.screenshot({ path: path.join(shots, `${name}.png`) }); };
    // script time per frame, recorded from the game's own measure (core/perf.js)
    await ev(() => { const g = window.__NH, P = g.perf, f = P.frame.bind(P); window.__script = []; P.frame = (i, s, r, pl) => { if (window.__script.length < 20000) window.__script.push(s); return f(i, s, r, pl); }; });
    const cost = async (fn, a, settle = 2) => {
        await ev(() => { window.__script.length = 0; });
        await secs(1.2);
        const base = await ev(() => window.__script.slice());
        await ev(() => { window.__script.length = 0; window.__NH.perf.reset(); });
        const out = await ev(fn, a);
        await secs(settle);
        const during = await ev(() => window.__script.slice());
        const st = (a) => { const s = a.slice().sort((x, y) => x - y); return { n: s.length, p50: +(s[Math.floor(s.length * 0.5)] || 0).toFixed(2), p99: +(s[Math.min(s.length - 1, Math.floor(s.length * 0.99))] || 0).toFixed(2), max: +(s[s.length - 1] || 0).toFixed(2) }; };
        return { base: st(base), during: st(during), out };
    };
    const foot = () => ev(() => { const g = window.__NH; if (g.mode !== 'foot' && g.exitVehicle) g.exitVehicle(true); });
    const clearWanted = () => ev(() => { const g = window.__NH; if (g.crimes && g.crimes.clearWanted) g.crimes.clearWanted('test'); g.police.wanted = 0; });
    await foot();

    // 1. Harbor Arms sells every item (the shop's own buttons, money paid)
    const shop = await ev(() => {
        const g = window.__NH, S = g.gunshop, L = g.weapons.L, out = { bought: {}, money0: 0, money1: 0 };
        g.money = 200000; out.money0 = g.money;
        const m = S.markers[0];
        g.player.place(m.x, g.world.groundAt(m.x, m.z, 1e9), m.z, 0);
        S.open(m);
        out.open = g.state;
        for (const id of ['m67', 'pipebomb', 'm18', 'm84', 'teargas', 'c4', 'sticky', 'proxmine', 'satchel']) { S.act({ do: 'sel', v: id }); S.act({ do: 'exbuy', v: `${id}|0` }); out.bought[id] = L.ammo[{ m67: 'frag', pipebomb: 'pipe', m18: 'smoke', m84: 'stun', teargas: 'gas', c4: 'c4', sticky: 'sticky', proxmine: 'mine', satchel: 'satchel' }[id]] || 0; }
        // the launchers: given with the catalogue, their rounds bought here
        for (const id of ['rpg7', 'homing', 'm32']) { if (!L.has(id)) S.act({ do: 'buy', v: id }); const gun = g.weapons.item(id) ? id : null; out.bought[id] = gun ? 1 : 0; }
        for (const cal of ['pg7', 'hrocket', '40mm']) { S.act({ do: 'ammo', v: `${cal}|0` }); out.bought[cal] = L.ammo[cal]; }
        S.act({ do: 'tab', v: 'guns' }); S.act({ do: 'cls', v: 'explosive' });
        out.page = document.getElementById('shopbody').textContent.includes('C-4');
        out.money1 = g.money;
        S.close();
        return out;
    });
    log(JSON.stringify(shop));
    check(shop.open === 'gunshop', 'the gun shop opens');
    check(Object.entries(shop.bought).every(([, n]) => n > 0), 'every explosive, launcher and round can be bought');
    check(shop.money1 < shop.money0, `and it costs money (${shop.money0} -> ${shop.money1})`);
    check(shop.page, 'the shop has an Explosives page');

    // the street in front of the shop, at noon
    await ev(() => { const g = window.__NH; g.hour = 13; if (g.world.setHour) try { g.world.setHour(13); } catch (e) { /* the clock moves itself */ } });
    await frames(10);

    let crowd = null, five = null;
    if (process.env.NH_ONLY !== 'heli') {
    // 2. C-4 on a car: it rides with the car, the remote sets it off, the car is a burning wreck, three stars
    const car1 = await ev(() => {
        const g = window.__NH, O = g.ordnance, P = g.player.pos, yaw = g.rig.yaw;
        const x = P.x + Math.sin(yaw) * 12, z = P.z + Math.cos(yaw) * 12;
        const car = g.spawnCar('saloon', x, z, yaw + Math.PI / 2, {});
        car.place(x, g.world.groundAt(x, z, P.y + 2), z, yaw + Math.PI / 2);
        window.__car = car;
        const H = { kind: null }; const top = car.group.position;
        g.weapons.cast(top.x, top.y + 4, top.z, 0, -1, 0, 8, H);
        const it = O.placeAt('c4', H);
        return { kind: H.kind, onCar: it && it.stuck.type, p0: [it.pos.x, it.pos.z] };
    });
    log(JSON.stringify(car1));
    check(car1.kind === 'vehicle' && car1.onCar === 'vehicle', 'C-4 sticks to a car');
    await ev(() => { const c = window.__car; c.awake = true; c.vel.set(Math.sin(c.yaw) * 6, 0, Math.cos(c.yaw) * 6); });
    await secs(0.6);
    const car2 = await ev(() => { const g = window.__NH, O = g.ordnance, c = window.__car, it = O.pool.find((i) => i.live && i.ex === 'c4'); return { moved: Math.hypot(it.pos.x - c.group.position.x, it.pos.z - c.group.position.z), carMoved: true, at: [it.pos.x, it.pos.z] }; });
    log(JSON.stringify(car2));
    check(car2.moved < 3 && (Math.abs(car2.at[0] - car1.p0[0]) + Math.abs(car2.at[1] - car1.p0[1])) > 0.5, 'it goes where the car goes');
    await page.keyboard.press('i');
    await secs(0.8);
    const car3 = await ev(() => { const g = window.__NH, c = window.__car; return { wreck: !!c.wreck, fire: !!c.fire, booms: g.ordnance.stats.booms, wanted: g.police.wanted, left: g.ordnance.placed('c4') }; });
    log(JSON.stringify(car3));
    check(car3.booms >= 1 && car3.left === 0, 'the I key sets it off');
    check(car3.wreck && car3.fire, 'the car is a burning wreck');
    check(car3.wanted >= 3, `an explosion is three stars (${car3.wanted})`);
    await pic('c4_car_day');
    await clearWanted();

    // 3. C-4 on a wall: the building takes the blast
    const wall = await ev(() => {
        const g = window.__NH, O = g.ordnance, P = g.player.pos, H = { kind: null };
        let best = null;
        for (let k = 0; k < 16; k++) {
            const a = k / 16 * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
            g.weapons.cast(P.x, P.y + 1.2, P.z, dx, 0, dz, 40, H);
            if (H.kind === 'static' && !H.ref.parked && !H.ref.prop && Math.abs(H.ny) < 0.3 && g.interiors.buildingAt(H.x - H.nx * 0.5, H.z - H.nz * 0.5) >= 0 && (!best || H.t < best.t)) best = { ...H };
        }
        if (!best) return { none: true };
        g.player.place(best.x + best.nx * 3, g.world.groundAt(best.x + best.nx * 3, best.z + best.nz * 3, P.y + 2), best.z + best.nz * 3, 0);
        const id = g.interiors.buildingAt(best.x - best.nx * 0.5, best.z - best.nz * 0.5);
        window.__bid = id;
        window.__dmg = [];
        g.destruction.onDamage.push((e) => window.__dmg.push(e));
        const it = O.placeAt('c4', best);
        return { id, type: it.stuck.type, s0: g.destruction.stateOf(id) };
    });
    log(JSON.stringify(wall));
    check(!wall.none && wall.type === 'static', 'C-4 sticks to a wall');
    await frames(5);
    await pic('c4_wall_before');
    if (!wall.none) {
        await ev(() => window.__NH.ordnance.detonate(true));
        await secs(1);
        const wall2 = await ev(() => { const g = window.__NH, s = g.destruction.stateOf(window.__bid); return { s, ev: window.__dmg.length, sections: window.__dmg.reduce((a, e) => a + (e.sections || 0), 0), panes: window.__dmg.reduce((a, e) => a + (e.panes || 0), 0) }; });
        log(JSON.stringify(wall2));
        check(wall2.ev > 0 && (wall2.sections > 0 || wall2.panes > 0), `the wall takes the blast (${wall2.sections} sections, ${wall2.panes} panes)`);
        await pic('c4_wall_after');
    }
    await clearWanted();

    // 4. a proximity mine: arms after two seconds, a passing car sets it off (the player standing on it does not)
    const mine = await ev(() => {
        const g = window.__NH, O = g.ordnance, P = g.player.pos;
        const nr = g.world.plan.nearestRoad(P.x, P.z, 200);
        const e = nr.edge, A = g.world.plan.nodes[e.a], B = g.world.plan.nodes[e.b];
        const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, t = Math.min(e.len - 20, Math.max(20, nr.t * e.len));
        const x = A.x + dx * t, z = A.z + dz * t, y = g.weapons.surfaceY(x, z, g.world.groundAt(x, z, 1e9) + 1);
        g.player.place(x + dz * 22, g.world.groundAt(x + dz * 22, z - dx * 22, 1e9), z - dx * 22, 0);
        // (only the test's car may set it off: the traffic and the people near are cleared, and kept away)
        window.__clear = () => { if (g.traffic) for (const a of g.traffic.agents.slice()) if (Math.hypot(a.x - x, a.z - z) < 60) g.traffic.remove(a); if (g.peds) for (let i = g.peds.list.length - 1; i >= 0; i--) { const p = g.peds.list[i]; if (Math.hypot(p.x - x, p.z - z) < 12) g.peds.remove(i); } for (const v of g.vehicles) if (v !== g.vehicle && v !== window.__car2 && Math.hypot(v.group.position.x - x, v.group.position.z - z) < 8) v.group.position.x += 30; };
        window.__clear(); window.__clearT = setInterval(window.__clear, 50);
        const it = O.placeAt('mine', { kind: 'ground', ref: null, x, y, z, nx: 0, ny: 1, nz: 0 });
        window.__mine = { x, z, dx, dz };
        return { placed: !!it, x, z };
    });
    check(mine.placed, 'a mine is put down');
    await secs(2.4);
    const armed = await ev(() => { const O = window.__NH.ordnance, it = O.pool.find((i) => i.live && i.ex === 'mine'); return { armed: !!(it && it.armed) && O.stats.armed > 0, booms: O.stats.booms }; });
    check(armed.armed, 'it arms after two seconds');
    await pic('mine_armed');
    await ev(() => {
        const g = window.__NH, m = window.__mine, yaw = Math.atan2(m.dx, m.dz);
        const car = g.spawnCar('saloon', m.x - m.dx * 22, m.z - m.dz * 22, yaw, {});
        car.place(m.x - m.dx * 22, g.world.groundAt(m.x - m.dx * 22, m.z - m.dz * 22, 1e9), m.z - m.dz * 22, yaw);
        car.awake = true; car.npc = true; car.vel.set(m.dx * 12, 0, m.dz * 12);
        car.controls.throttle = 0.6; car.controls.brake = 0; car.controls.steer = 0;
        window.__car2 = car;
        clearInterval(window.__clearT);
        window.__clearT = setInterval(() => { if (g.traffic) for (const a of g.traffic.agents.slice()) if (Math.hypot(a.x - m.x, a.z - m.z) < 30) g.traffic.remove(a); }, 50);
    });
    await page.waitForFunction((b) => window.__NH.ordnance.stats.booms > b, armed.booms, { timeout: 200000 }).catch(() => {});
    await ev(() => clearInterval(window.__clearT));
    log('after the mine: player', JSON.stringify(await ev(() => { const g = window.__NH; return { hp: g.weapons.health, down: g.weapons.down, state: g.state }; })));
    const mine2 = await ev(() => { const g = window.__NH, O = g.ordnance, c = window.__car2; return { booms: O.stats.booms, left: O.placed('mine'), d: Math.hypot(c.group.position.x - window.__mine.x, c.group.position.z - window.__mine.z), wreck: !!c.wreck }; });
    log(JSON.stringify(mine2));
    check(mine2.booms > armed.booms && mine2.left === 0, 'a passing car sets the mine off');
    check(mine2.wreck, 'and is blown up');
    await secs(0.3);
    await pic('mine_boom');
    await clearWanted();

    // 5. a grenade cooked until it goes off in the hand (N held)
    const cook0 = await ev(() => { const g = window.__NH, L = g.weapons.L; if (g.weapons.down) g.weapons.wake(); if (!L.has('m67')) L.give('m67', 0); L.ammo.frag = 12; g.weapons.equip('m67', true); g.weapons.L.armour = 100; g.weapons.health = 100; return { n: g.ordnance.count('frag'), inHand: g.ordnance.stats.inHand, hp: g.weapons.health }; });
    await page.mouse.move(400, 225);
    await page.keyboard.down('n');
    await secs(1.0);
    const cooking = await ev(() => { const g = window.__NH, O = g.ordnance; return { cook: !!O.cook, sub: document.getElementById('wsub').textContent, arc: O.arc.visible }; });
    log(JSON.stringify(cooking));
    check(cooking.cook && /FUSE/.test(cooking.sub), `holding N cooks it and the HUD counts the fuse ("${cooking.sub}")`);
    check(cooking.arc, 'the throw arc shows while it is held');
    await pic('cook_arc');
    await page.waitForFunction((n) => window.__NH.ordnance.stats.inHand > n, cook0.inHand, { timeout: 200000 }).catch(() => {});
    await page.keyboard.up('n');
    const cook1 = await ev(() => { const g = window.__NH; return { n: g.ordnance.count('frag'), inHand: g.ordnance.stats.inHand, hp: g.weapons.health + g.weapons.L.armour, down: g.weapons.down }; });
    log(JSON.stringify({ cook0, cook1 }));
    check(cook1.inHand === cook0.inHand + 1 && cook1.n === cook0.n - 1, 'held too long it goes off in the hand');
    check(cook1.hp < 200 || cook1.down, 'and hurts the player');
    await ev(() => { const g = window.__NH; if (g.weapons.down) g.weapons.wake(); g.weapons.health = 100; });
    await clearWanted();
    await secs(1);

    // 6. a thrown grenade bounces and rolls, then goes off (a real throw: N tapped)
    const thr0 = await ev(() => window.__NH.ordnance.stats.booms);
    await page.keyboard.press('n');
    await secs(0.5);
    const fly = await ev(() => { const it = window.__NH.ordnance.pool.find((i) => i.live && i.ex === 'frag'); return it ? { y: it.pos.y, v: it.vel.length() } : null; });
    check(!!fly, 'a tap of N throws one');
    await page.waitForFunction((b) => window.__NH.ordnance.stats.booms > b, thr0, { timeout: 200000 }).catch(() => {});
    check(await ev((b) => window.__NH.ordnance.stats.booms > b, thr0), 'and it goes off on its fuse');
    await clearWanted();

    // 7. smoke blocks a line of sight (the police's and the witnesses' check: crimes.los)
    const smoke = await ev(() => {
        const g = window.__NH, O = g.ordnance, P = g.player.pos;
        // an open line to a point 18 m off
        let a = 0, ok = false, ex = 0, ez = 0;
        for (let k = 0; k < 16 && !ok; k++) { a = k / 16 * 6.283; ex = P.x + Math.sin(a) * 18; ez = P.z + Math.cos(a) * 18; ok = g.crimes.los(ex, P.y + 1.5, ez, P.x, P.y + 1.0, P.z); }
        window.__eye = { x: ex, y: P.y + 1.5, z: ez };
        const before = g.crimes.los(ex, P.y + 1.5, ez, P.x, P.y + 1.0, P.z);
        const mx = P.x + Math.sin(a) * 7, mz = P.z + Math.cos(a) * 7;
        O.throwOne('smoke', 0.5, true, new P.constructor(mx, P.y + 1, mz), new P.constructor(0, 0, 0));
        return { before, open: ok };
    });
    await secs(3.5);
    const smoke2 = await ev(() => { const g = window.__NH, P = g.player.pos, e = window.__eye; return { after: g.crimes.los(e.x, e.y, e.z, P.x, P.y + 1.0, P.z), clouds: g.ordnance.clouds.length, cards: g.ordnance.cards.mesh.geometry.instanceCount }; });
    log(JSON.stringify({ smoke, smoke2 }));
    check(smoke.before && smoke2.clouds === 1 && !smoke2.after, 'a smoke cloud blocks a line of sight that was open');
    // an officer on foot does not fire through it
    await pic('smoke_day');
    const nearSmoke = await ev(() => { const g = window.__NH, c = g.ordnance.clouds[0]; return { r: c.r, life: c.life }; });
    check(nearSmoke.r > 5 && nearSmoke.life === 25, `it is thick and lasts 25 s (radius ${nearSmoke.r.toFixed(1)} m)`);

    // 8. the frame cost: smoke in a crowd, five C-4 charges at once in a busy street
    crowd = await cost(() => {
        const g = window.__NH, O = g.ordnance, P = g.player.pos;
        for (let k = 0; k < 3; k++) O.throwOne('smoke', 0.2, true, new P.constructor(P.x + 6 + k * 4, P.y + 1, P.z + 3), new P.constructor(0, 0, 0));
        return { peds: g.peds.list.length, cars: g.vehicles.length + (g.traffic ? g.traffic.agents.length : 0) };
    }, null, 4);
    log('smoke in a crowd:', JSON.stringify(crowd));
    five = await cost(() => {
        const g = window.__NH, O = g.ordnance, P = g.player.pos, yaw = g.rig.yaw;
        g.weapons.health = 100; g.weapons.L.armour = 100;
        for (let k = 0; k < 5; k++) {
            const x = P.x + Math.sin(yaw) * (16 + k * 3) + Math.cos(yaw) * (k - 2) * 3, z = P.z + Math.cos(yaw) * (16 + k * 3) - Math.sin(yaw) * (k - 2) * 3;
            O.placeAt('c4', { kind: 'ground', ref: null, x, y: g.weapons.surfaceY(x, z, g.world.groundAt(x, z, 1e9) + 1), z, nx: 0, ny: 1, nz: 0 });
        }
        const n = O.detonate(true);
        return { n, peds: g.peds.list.length, cars: g.vehicles.length + (g.traffic ? g.traffic.agents.length : 0) };
    }, null, 3);
    log('five C-4 at once:', JSON.stringify(five));
    log('heaviest frames:', JSON.stringify(await ev(() => window.__NH.perf.summary().heavy.slice(0, 3).map((h) => ({ script: +h.script.toFixed(1), parts: h.parts.map((p) => `${p[0]} ${p[1].toFixed(1)}`) })))), JSON.stringify(await ev(() => window.__NH.ordnance.stats)));
    check(five.out.n === 5, 'five charges go off with one press');
    await pic('five_c4');
    await ev(() => { const g = window.__NH; if (g.weapons.down) g.weapons.wake(); g.weapons.health = 100; });
    await clearWanted();

    // 9. a homing lock on a car: the sights held on it for a second (right mouse), the rocket follows it
    const hom = await ev(() => {
        const g = window.__NH, P = g.player.pos;
        const nr = g.world.plan.nearestRoad(P.x, P.z, 200);
        const e = nr.edge, A = g.world.plan.nodes[e.a], B = g.world.plan.nodes[e.b];
        const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, t = Math.min(e.len - 10, Math.max(10, nr.t * e.len));
        const x = A.x + dx * t, z = A.z + dz * t;
        g.player.place(x - dx * 32, g.world.groundAt(x - dx * 32, z - dz * 32, 1e9), z - dz * 32, Math.atan2(dx, dz));
        const car = g.spawnCar('saloon', x, z, Math.atan2(dz, -dx), {});
        car.place(x, g.world.groundAt(x, z, 1e9), z, Math.atan2(dz, -dx));
        window.__car3 = car;
        if (!g.weapons.L.has('homing')) g.weapons.L.give('homing', 2);
        g.weapons.equip('homing', true);
        const it = g.weapons.item(); it.mag = 1;
        window.__aim = setInterval(() => { const c = window.__car3, cam = g.camera; const tx = c.group.position.x - cam.position.x, ty = c.group.position.y + 0.6 - cam.position.y, tz = c.group.position.z - cam.position.z; g.rig.yaw = Math.atan2(tx, tz); g.rig.pitch = Math.atan2(ty, Math.hypot(tx, tz)); }, 8);
        return { ok: true };
    });
    await page.mouse.move(400, 225); await page.mouse.down(); await page.mouse.up();      // (the click that captures the mouse does not fire)
    await ev(() => { const g = window.__NH; g.weapons.equip('homing', true); });
    await page.mouse.down({ button: 'right' });
    await page.waitForFunction(() => window.__NH.ordnance.lock.locked, null, { timeout: 120000 }).catch(() => {});
    const lock = await ev(() => { const L = window.__NH.ordnance.lock; return { locked: L.locked, t: L.t, kind: L.target && L.target.kind, sub: document.getElementById('wsub').textContent }; });
    log(JSON.stringify(lock));
    check(lock.locked && lock.kind === 'vehicle', `the homing launcher locks on to a car (${lock.sub})`);
    await pic('homing_lock');
    const b0 = await ev(() => window.__NH.ordnance.stats.booms);
    await page.mouse.down(); await secs(0.2); await page.mouse.up();
    await ev(() => { const c = window.__car3; c.awake = true; c.vel.set(Math.sin(c.yaw) * 8, 0, Math.cos(c.yaw) * 8); clearInterval(window.__aim); });
    await page.mouse.up({ button: 'right' });
    await page.waitForFunction((b) => window.__NH.ordnance.stats.booms > b, b0, { timeout: 200000 }).catch(() => {});
    const hom2 = await ev(() => { const g = window.__NH, c = window.__car3, B = g.ordnance.lastBoom; return { wreck: !!c.wreck, d: B ? Math.hypot(B.x - c.group.position.x, B.z - c.group.position.z) : -1, kind: B && B.kind }; });
    log(JSON.stringify(hom2));
    check(hom2.kind === 'homing' && hom2.d >= 0 && hom2.d < 5 && hom2.wreck, 'the rocket follows the car and blows it up');
    await clearWanted();

    }
    // 10. a rocket brings the police helicopter down (the heli.mjs set-up: the open airfield)
    await foot();
    await ev(() => { const g = window.__NH; if (g.weapons.down) g.weapons.wake(); g.player.knock = 0; g.player.place(1150, g.world.groundAt(1150, -600, 1e9), -600, 0); g.rig.yaw = 0; });
    await frames(20);
    log('at the airfield', JSON.stringify(await ev(() => { const g = window.__NH, P = g.player.pos, c = g.camera.position; return { P: [P.x, P.z].map(Math.round), cam: [c.x, c.z].map(Math.round), mode: g.mode, down: g.weapons.down, live: g.ordnance.pool.filter((i) => i.live).map((i) => i.kind) }; })));
    await ev(() => { const g = window.__NH; g.police.wanted = 5; g.crimes.response.setHelicopter('on'); window.__dp = g.weapons.damagePlayer; g.weapons.damagePlayer = () => {}; window.__bust = g.police.bust; g.police.bust = () => {}; if (!g.weapons.L.has('rpg7')) g.weapons.L.give('rpg7', 2); g.weapons.equip('rpg7', true); const it = g.weapons.item(); it.mag = 1; g.weapons.L.ammo.pg7 = 5; });
    await page.waitForFunction(() => !!window.__NH.crimes.response.heli, null, { timeout: 120000 });
    await frames(5);
    // the helicopter held still 48 m ahead and 26 m up; the view turned onto it each moment (as a player's aim would be)
    await ev(() => {
        const g = window.__NH, R = g.crimes.response, P = g.player.pos;
        const at = { x: P.x + 8, y: P.y + 26, z: P.z + 48 };
        window.__steady = true;
        // (and the helicopter's own flying, each frame, puts it back there too)
        const fly = R.updateHeli.bind(R);
        R.updateHeli = (dt, game, Pp) => { fly(dt, game, Pp); const h = R.heli; if (h && !h.dead && window.__steady !== null) { h.x = at.x; h.y = at.y; h.z = at.z; R.heliMesh.position.set(h.x, h.y, h.z); R.heliMesh.updateMatrixWorld(true); } };
        window.__unfly = () => { R.updateHeli = fly; };
        window.__hold = setInterval(() => {
            const h = R.heli; if (!h || h.dead) return;
            h.x = at.x; h.y = at.y; h.z = at.z; R.heliMesh.position.set(h.x, h.y, h.z); R.heliMesh.updateMatrixWorld(true);
            if (window.__steady) { const c = g.camera.position, tx = at.x - c.x, ty = at.y - c.y, tz = at.z - c.z; g.rig.yaw = Math.atan2(tx, tz); g.rig.pitch = Math.atan2(ty, Math.hypot(tx, tz)); }
        }, 4);
    });
    await page.mouse.down({ button: 'right' });
    await secs(0.6);
    await pic('rpg_aim');
    const heli = await cost(() => new Promise((r) => { const g = window.__NH; r({ hp: g.crimes.response.heli.hp }); }), null, 0.1);
    // (held still where the sights are at the shot: the kick lifts the view after it, and the helicopter would fly on)
    await ev(() => { const g = window.__NH, O = g.ordnance; window.__rk = []; window.__rkT = setInterval(() => { const it = O.pool.find((i) => i.live && i.kind === 'rocket'); if (it && window.__rk.length < 40) window.__rk.push([+it.pos.x.toFixed(1), +it.pos.y.toFixed(1), +it.pos.z.toFixed(1)]); }, 50); });
    await ev(() => { window.__NH.ordnance.copOdds = 0; });
    // the shot: the weapon code's own fire(), the camera pointed at the helicopter in the same moment (the real mouse
    // button fires the homing launcher above; here the view must not drift between aim and shot at two frames a second)
    await ev(() => { const g = window.__NH, R = g.crimes.response, h = R.heli, c = g.camera; window.__steady = false; c.lookAt(h.x, h.y, h.z); c.updateMatrixWorld(true); g.weapons.raise = 1; g.weapons.place(true); g.weapons.fire(); });
    await page.waitForFunction(() => { const h = window.__NH.crimes.response.heli; return !h || h.dead; }, null, { timeout: 200000 }).catch(() => {});
    await ev(() => { clearInterval(window.__hold); window.__unfly(); const g = window.__NH; g.weapons.damagePlayer = window.__dp; g.police.bust = window.__bust; });      // (the player was kept from harm and arrest at five stars while the shot was set up)
    log('rocket path', JSON.stringify(await ev(() => { clearInterval(window.__rkT); const h = window.__NH.crimes.response.heli, c = window.__NH.camera.position; return { path: window.__rk.slice(0, 12), heli: h && [h.x, h.y, h.z].map((v) => +v.toFixed(1)), cam: [c.x, c.y, c.z].map((v) => +v.toFixed(1)) }; })));
    await ev(() => { window.__script.length = 0; });
    await secs(2);
    const heliCost = await ev(() => { const s = window.__script.slice().sort((a, b) => a - b); return { n: s.length, p50: s[Math.floor(s.length / 2)], p99: s[Math.min(s.length - 1, Math.floor(s.length * 0.99))], max: s[s.length - 1] }; });
    const heli2 = await ev(() => { const g = window.__NH, R = g.crimes.response, h = R.heli, B = g.ordnance.lastBoom; return { dead: !!(h && h.dead), launched: g.ordnance.stats.launched, kind: B && B.kind, boomToHeli: h && B ? Math.hypot(B.x - h.x, B.y - h.y, B.z - h.z) : -1 }; });
    await page.mouse.up({ button: 'right' });
    log(JSON.stringify({ heli, heli2, heliCost }));
    log('heaviest frames:', JSON.stringify(await ev(() => window.__NH.perf.summary().heavy.slice(0, 3).map((h) => ({ script: +h.script.toFixed(1), parts: h.parts.map((p) => `${p[0]} ${p[1].toFixed(1)}`) })))));
    check(heli2.dead && heli2.kind === 'rocket', 'one RPG-7 rocket brings the helicopter down');
    await pic('rpg_heli');

    // 11. a stun grenade seen: the screen goes white
    await ev(() => { const g = window.__NH, O = g.ordnance, P = g.player.pos, c = g.camera, f = c.getWorldDirection(new P.constructor()); O.throwOne('flash', 0.3, true, new P.constructor(P.x + f.x * 5, P.y + 1, P.z + f.z * 5), new P.constructor(0, 0, 0)); });
    await secs(0.6);
    const flash = await ev(() => { const g = window.__NH; return { white: +document.getElementById('flashwhite').style.opacity, blinded: g.ordnance.stats.blinded }; });
    log(JSON.stringify(flash));
    check(flash.white > 0.5, 'a stun grenade in front whites the screen out');
    await pic('stun_white');

    const report = { crowd, five, heli: heliCost };
    log('frame cost (script ms per frame):', JSON.stringify(report));
    const end = await ev(() => { const g = window.__NH; return { state: g.state, errs: g.errorLog.length, last: g.errorLog.slice(-3).map((e) => String(e.message || e.msg || e).slice(0, 200)) }; });
    check(end.errs === 0, `no errors in the game (${JSON.stringify(end)})`);
    if (problems.length) { console.error('[explosives] FAILED\n  - ' + problems.join('\n  - ')); code = 1; } else log('passed');
} catch (e) { console.error('[explosives] the test itself failed:', e.message); code = 1; }
finally { clearTimeout(deadline); await browser.close(); }
process.exit(code);
