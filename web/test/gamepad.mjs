// The controller and the keys, the core (core/input.js, ui/padui.js, ui/ui.js):
//   node web/build.mjs --lite && NH_HTML=web/dist/SBS-SandboxSimulator-lite.html node web/test/gamepad.mjs [folder for pictures]
// A fake standard pad (web/test/lib/pad.mjs) plays the game with nothing else:
//   the title menu to Play; on foot (walk, look, run, jump, aim and fire, reload, the weapon wheel,
//   next weapon, into a car); the car (throttle, steering, handbrake, horn, camera, radio, lights,
//   look back, back onto the road, out); every button that does one thing on a tap and another
//   when held; pause, Settings, a select and a slider changed, back; the phone (out, between the
//   apps, one opened, back, away); the map (open, the pointer moved, zoom, a waypoint set and
//   cleared, a switch of the legend, closed); the pause menu's More actions; photo mode;
//   the prompts (key caps or Xbox or PlayStation buttons by the device last touched, at once, and
//   the key or button an action is on now); the binding screen worked with the pad alone and with
//   the keyboard alone (a button and a key moved by pressing them, the swap told, B and Esc cancel,
//   keys that cannot be given, pause never lost, the three resets with their question), a binding
//   kept over a reload of the page.
// The rest (boats, aircraft, the venue games, the casino of Las Vegas, shops) is in gamepad_more.mjs.
// A table of the checks is printed at the end. Exit code 1 on any failure or page error.
//   --only foot,car     just these sections (after the title menu): foot, taphold, car, settings, phone, map, more,
//                       photo, prompts, bindpad, bindkeys, reset, reload
//   --skip map          all but these
// (a browser killed for want of memory on a crowded machine ends the run with a failure: run the rest with --only)
import { openPad, B, PS, XBOX, wrap } from './lib/pad.mjs';

const args = process.argv.slice(2), opt = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? (args[i + 1] || '').split(',') : null; };
const only = opt('only'), skip = opt('skip') || [];
const T = await openPad({ name: 'gamepad', out: args[0] && !args[0].startsWith('--') ? args[0] : null });
const { page, check, read, until, btn, axis, tap, mtap, ptap, waitFrames, part } = T;
const state = () => read(() => window.__NH.state);
let e0 = {}, tabOk = false, hh = '', mm = '';
const html = (id) => read((id) => document.getElementById(id).innerHTML, id);
// (the game clears the prompt line every frame when nothing is on offer: a notice that stays is read instead, and the line set and read at once)
const hintNow = (t) => read((t) => { const ui = window.__NH.ui; ui.hintKey = null; ui.hint(t); return document.getElementById('hint').innerHTML; }, t);
const more = async (id) => {
    await tap(B.START);
    if (!(await until(() => window.__NH.ui.current === 'pause', 15000))) return false;
    if (!(await T.padTo(B.DOWN, '#pausemenu button', '^More actions$', 14))) return false;
    await mtap(B.A);
    if (!(await until(() => window.__NH.ui.current === 'padactions', 8000))) return false;
    if (!(await T.padTo(B.DOWN, `#padactlist button[data-pa="${id}"]`, '', 14))) return false;
    await mtap(B.A);
    return true;
};
// A section of the test: --only foot,car runs just those (after the title menu), --skip map leaves some out. Each starts
// from play, on foot, nothing held, the pad in use; one that throws is a failure and the next goes on.
const section = async (key, name, fn) => {
    if ((only && !only.includes(key)) || skip.includes(key)) return;
    part(name);
    try {
        await T.release();
        await page.evaluate(() => {
            const g = window.__NH;
            if (g.photo && g.photo.on) g.photo.exit();
            if (g.phone && g.phone.isOpen) g.phone.hide();
            if (g.state !== 'playing') { g.ui.stack.length = 0; if (g.panel && g.panel.isOpen) g.panel.close(); g.resume(); }
            if (g.mode === 'drive') { if (g.vehicle) g.vehicle.vel.set(0, 0, 0); g.exitVehicle(true); }
            if (g.police) g.police.wanted = 0;
            g.input.wantLock = false;
        });
        await until(() => window.__NH.state === 'playing' && window.__NH.mode === 'foot', 60000);
        await axis(2, 0.5); await waitFrames(2); await axis(2, 0); await waitFrames(2);
        await fn();
    } catch (e) {
        const m = String(e && e.message).split('\n')[0];
        check(false, `the section "${name}" ran to its end (${m.slice(0, 160)})`);
        if (/crashed|closed/i.test(m)) { console.log('the page is gone (on a machine short of memory the browser is killed): run the rest with --only'); await T.done(); }
    }
};

await T.boot();

// ---------------------------------------------------------------- the title menu
part('title menu');
await page.evaluate(() => { const b = document.getElementById('btn-play'); if (b) b.focus(); });
await T.hook();
await mtap(B.DOWN);
const f1 = await T.focusText();
check(!!f1 && f1 !== 'Play', `the d-pad moves the focus on the title menu (to "${f1}")`);
await mtap(B.UP);
const f2 = await T.focusText();
check(f2 === 'Play' || /continue/i.test(f2), `and back up (to "${f2}")`);
check(await T.playFromTitle(), 'A on Play starts the game');
check(await read(() => window.__NH.input.lastDevice) === 'gamepad', 'the game knows the pad is in use');
check(await read(() => window.__NH.input.layout) === 'xbox', 'an Xbox pad is taken for an Xbox pad');

// ---------------------------------------------------------------- on foot
await section('foot', 'on foot', async () => {
if (await read(() => window.__NH.mode === 'drive')) { await page.evaluate(() => window.__NH.exitVehicle(true)); await until(() => window.__NH.mode === 'foot', 60000); }
const where = () => read(() => { const g = window.__NH, p = g.player.pos, d = g.camera.getWorldDirection(new g.camera.position.constructor()); return { x: p.x, z: p.z, cam: Math.atan2(d.x, d.z) }; });
const a0 = await where();
await axis(1, -0.8); await until(() => { const g = window.__NH; if (!window.__w0) window.__w0 = { x: g.player.pos.x, z: g.player.pos.z }; return Math.hypot(g.player.pos.x - window.__w0.x, g.player.pos.z - window.__w0.z) > 1.2; }, 30000); await axis(1, 0); await waitFrames(2);
const a1 = await where();
check(Math.hypot(a1.x - a0.x, a1.z - a0.z) > 1, `the left stick walks (${Math.hypot(a1.x - a0.x, a1.z - a0.z).toFixed(2)} m)`);
await axis(2, 1); await waitFrames(10); await axis(2, 0); await waitFrames(2);
const a2 = await where();
check(Math.abs(wrap(a2.cam - a1.cam)) > 0.2, `the right stick turns the view (${a1.cam.toFixed(2)} to ${a2.cam.toFixed(2)})`);
await btn(B.A, 1);
const jumped = await until(() => { const g = window.__NH; return !g.player.onGround || g.player.vel.y > 0.5; }, 8000);
await btn(B.A, 0);
check(jumped, 'A jumps');
await btn(B.LS, 1); await waitFrames(2);
check(await read(() => window.__NH.input.state.run > 0), 'L3 runs');
await btn(B.LS, 0); await waitFrames(2);
// guns: LT aims, RT fires, d-pad down reloads, LB holds the wheel, d-pad right is the next gun
await page.evaluate(() => { const W = window.__NH.weapons; W.L.give('glock17', 4); W.L.give('mp5', 4); W.equip('glock17'); });
await until(() => { const W = window.__NH.weapons, it = W.item(); return !!it && W.switchT <= 0; }, 20000);
await waitFrames(4);
await btn(B.LT, 1); await waitFrames(4);
check(await read(() => window.__NH.input.state.aim > 0.5), 'LT aims');
const m0 = await read(() => window.__NH.weapons.item().mag), r0 = await read(() => window.__rumbles.length);
await btn(B.RT, 1);
const fired = await until((m) => window.__NH.weapons.item().mag < m, 15000, m0);
await btn(B.RT, 0); await waitFrames(2);
const m1 = await read(() => window.__NH.weapons.item().mag);
check(fired, `RT fires (${m0} -> ${m1} in the magazine)`);
check(await read((n) => window.__rumbles.length > n, r0), 'a shot buzzes the pad');
await btn(B.LT, 0); await waitFrames(2);
e0 = await T.edges();
await tap(B.DOWN);
check(await T.edge('reset', e0) > 0 && await until((m) => window.__NH.weapons.item().mag > m, 30000, m1), 'd-pad down reloads (the magazine fills again)');
const gun0 = await read(() => window.__NH.weapons.L.current);
await tap(B.RIGHT);
const gun1 = await until((g0) => window.__NH.weapons.L.current !== g0, 10000, gun0) ? await read(() => window.__NH.weapons.L.current) : gun0;
check(gun1 !== gun0, `d-pad right (a tap) is the next weapon (${gun0} -> ${gun1})`);
await tap(B.LEFT);
check(await until((g1) => window.__NH.weapons.L.current !== g1, 10000, gun1), 'd-pad left (a tap) is the one before');
await btn(B.LB, 1);
const wheelOpen = await until(() => window.__NH.weapons.wheelOpen === true, 10000);
await axis(2, 0.9); await axis(3, -0.3); await waitFrames(4); await axis(2, 0); await axis(3, 0);
await btn(B.LB, 0);
check(wheelOpen && await until(() => !window.__NH.weapons.wheelOpen, 10000), 'LB held opens the weapon wheel, the right stick points, letting go closes it');
await waitFrames(3);
e0 = await T.edges();
await tap(B.X); await tap(B.RB);
check(await T.edge('start', e0) > 0 && await T.edge('act2', e0) > 0, 'X is "use" and RB the second action');
await page.evaluate(() => { const g = window.__NH; if (g.police) g.police.wanted = 0; });      // (nobody is after the player: the hands stay down)
e0 = await T.edges();
await btn(B.LS, 1); await btn(B.RS, 1); await waitFrames(3); await btn(B.LS, 0); await btn(B.RS, 0); await waitFrames(2);
check(await T.edge('surrender', e0) > 0, 'both sticks pressed: hands up');
await page.evaluate(() => { const g = window.__NH; if (g.police) g.police.wanted = 0; if (g.crimes && g.crimes.response && g.crimes.response.cancel) g.crimes.response.cancel(); });
});

// ---------------------------------------------------------------- one button, a tap and a hold
await section('taphold', 'tap and hold', async () => {
// d-pad up: a tap is the fire mode (the lights in a car), held it is the phone
e0 = await T.edges();
await tap(B.UP);
check(await T.edge('fireMode', e0) > 0 && await T.edge('phone', e0) === 0 && !(await read(() => window.__NH.phone.isOpen)), 'd-pad up, a tap: the fire mode, not the phone');
e0 = await T.edges();
check(await T.holdUntil(B.UP, () => window.__NH.phone.isOpen, 15000) && await T.edge('fireMode', e0) === 0, 'd-pad up held: the phone, and the fire mode stays');
for (let k = 0; k < 4 && await read(() => window.__NH.phone.isOpen); k++) await ptap(B.B);
check(await until(() => !window.__NH.phone.isOpen, 8000), 'B puts the phone away');
// B: a tap is the camera, held it gives up
const cam0 = await read(() => window.__NH.rig.mode);
e0 = await T.edges();
await tap(B.B);
check(await read((c) => window.__NH.rig.mode !== c, cam0) && await T.edge('cancel', e0) === 0, 'B, a tap: the camera changes');
const cam1 = await read(() => window.__NH.rig.mode);
e0 = await T.edges();
await T.holdUntil(B.B, () => (window.__edges.cancel || 0) > 0 && window.__NH.input.hold.b && window.__NH.input.hold.b.long, 15000);
check(await T.edge('cancel', e0) > 0 && await read((c) => window.__NH.rig.mode === c, cam1), 'B held: give up, and the camera stays');
// d-pad left: a tap is the weapon before, held the grenade; right held: the minimap's zoom
e0 = await T.edges();
await T.holdUntil(B.LEFT, () => window.__NH.input.hold.left && window.__NH.input.hold.left.long, 15000);
check(await T.edge('throw', e0) > 0 && await T.edge('weaponPrev', e0) === 0, 'd-pad left held: the grenade, not the weapon before');
const z0 = await read(() => window.__NH.mapZoom);
await page.evaluate(() => { const g = window.__NH; if (g.progress) g.progress.grenades = 0; });
e0 = await T.edges();
await T.holdUntil(B.RIGHT, (z) => window.__NH.mapZoom !== z, 15000, z0);
const z1 = await read(() => window.__NH.mapZoom);
check(z1 !== z0 && await T.edge('weaponNext', e0) === 0, `d-pad right held: the minimap zooms (${z0} -> ${z1}), the weapon stays (${await T.edge('mapZoom', e0)} zoom, ${await T.edge('weaponNext', e0)} weapon)`);
// d-pad down held: the remote
e0 = await T.edges();
await T.holdUntil(B.DOWN, () => window.__NH.input.hold.down && window.__NH.input.hold.down.long, 15000);
check(await T.edge('detonate', e0) > 0, 'd-pad down held: the remote (detonate)');
// Back: a tap is the map, held the character wheel
await btn(B.BACK, 1);
const cw = await until(() => window.__NH.roster && window.__NH.roster.wheel.open, 15000);
const st1 = await state();
await page.evaluate(() => { const w = window.__NH.roster.wheel; w.hot = -1; });
await btn(B.BACK, 0); await waitFrames(3);
check(cw && st1 === 'playing', 'Back held: the character wheel, not the map');
await page.evaluate(() => { const w = window.__NH.roster && window.__NH.roster.wheel; if (w && w.open) w.reset(); });
});

// ---------------------------------------------------------------- into a car, and the car
await section('car', 'car', async () => {
const car = () => read(() => { const g = window.__NH, v = g.vehicle; if (!v) return null; const q = v.group.quaternion; const fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y); return { head: Math.atan2(fx, fz), fwd: v.vel.x * fx + v.vel.z * fz, type: v.type || 'car', lights: !!v.lightsOn, horn: !!v.horn, hb: v.controls.handbrake }; });
// (the player is stood beside the nearest parked car of the game's own: Y gets in)
const stood = await page.evaluate(() => {
    const g = window.__NH, P = g.playerPos(); let best = null, bd = 1e9;
    for (const v of g.vehicles) { if (v.type && v.type !== 'car') continue; const d = Math.hypot(v.group.position.x - P.x, v.group.position.z - P.z); if (d < bd) { bd = d; best = v; } }
    if (!best) return false;
    const p = best.group.position, q = best.group.quaternion, rx = 1 - 2 * (q.y * q.y + q.z * q.z), rz = 2 * (q.x * q.z - q.w * q.y);
    const x = p.x - rx * ((best.hw || 1) + 0.9), z = p.z - rz * ((best.hw || 1) + 0.9);
    g.player.place(x, g.world.groundAt(x, z, 500) + 0.05, z, 0); g.player.vel.set(0, 0, 0); best.owned = true; window.__car = best;
    return true;
});
await waitFrames(4);
await tap(B.Y);
const inCar = stood && await until(() => window.__NH.mode === 'drive' && !(window.__NH.people && window.__NH.people.seq && window.__NH.people.seq.active), 300000);
check(inCar, 'Y gets into the car beside the player');
if (!inCar) console.log('   (debug)', JSON.stringify(await read(() => { const g = window.__NH, p = g.player.pos, c = window.__car && window.__car.group.position, s = g.people && g.people.seq; return { stood: !!window.__car, mode: g.mode, state: g.state, seq: s && s.active, d: c ? Math.hypot(c.x - p.x, c.z - p.z) : -1, down: g.weapons.down, knock: g.player.knock, near: (() => { const n = g.nearestEnterable(); return n ? Object.keys(n) : null; })(), edges: window.__edges.enter }; })));
if (!inCar) { await page.evaluate(() => { const g = window.__NH; g.enterVehicle(window.__car, true); }); await until(() => window.__NH.mode === 'drive', 30000); }
await page.evaluate(() => { const g = window.__NH; if (g.police) g.police.wanted = 0; });
await waitFrames(4);
await btn(B.LS, 1); await waitFrames(3);
const lb = await read(() => ({ rig: !!window.__NH.rig.lookBack, key: window.__NH.input.down('KeyB') }));
await btn(B.LS, 0); await waitFrames(2);
check(lb.rig && lb.key, 'L3 in a car looks back');
await btn(B.RS, 1); await waitFrames(3);
check((await car()).horn, 'R3 sounds the horn');
await btn(B.RS, 0); await waitFrames(2);
const l0 = (await car()).lights;
e0 = await T.edges();
await tap(B.UP);
check(await until((l) => !!window.__NH.vehicle.lightsOn !== l, 8000, l0), 'd-pad up (a tap) switches the lights');
const camA = await read(() => window.__NH.rig.mode);
await tap(B.B);
check(await read((c) => window.__NH.rig.mode !== c, camA), 'B changes the camera in the car');
const st0 = await read(() => window.__NH.audio.station);
await tap(B.RIGHT);
const stA = await read(() => window.__NH.audio.station);
await tap(B.LEFT);
const stB = await read(() => window.__NH.audio.station);
check(stA !== st0 && stB === st0, `d-pad right and left: the radio's next station and the one before (${st0} -> ${stA} -> ${stB})`);
await btn(B.RT, 1);
const moved = await until(() => { const v = window.__NH.vehicle; return v && v.vel.length() > 3; }, 60000);
const c1 = await car();
check(moved && c1.fwd > 2, `RT accelerates (${c1 && c1.fwd.toFixed(1)} m/s)`);
await btn(B.RT, 0.5); await axis(0, -0.8);
const turned = await until((h) => { const v = window.__NH.vehicle, q = v.group.quaternion; const hd = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)); let d = hd - h; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return Math.abs(d) > 0.05; }, 30000, c1.head);
await axis(0, 0); await btn(B.RT, 0);
check(turned, 'the left stick steers');
await btn(B.A, 1); await waitFrames(3);
check((await car()).hb > 0.5, 'A is the handbrake');
await btn(B.A, 0);
await btn(B.RB, 1); await waitFrames(3);
check((await car()).hb > 0.5, 'and so is RB');
await btn(B.RB, 0);
await btn(B.LT, 1); await until(() => { const v = window.__NH.vehicle; return !v || v.vel.length() < 0.8; }, 60000); await btn(B.LT, 0);
check(await read(() => window.__NH.input.state.brake === 0) && (await car()).fwd < 1.5, 'LT brakes to a stop');
// d-pad down: a tap puts the car back on the road when let go; held it is the remote and the car stays
e0 = await T.edges();
await T.holdUntil(B.DOWN, () => window.__NH.input.hold.down && window.__NH.input.hold.down.long, 15000);
check(await T.edge('detonate', e0) > 0 && await T.edge('reset', e0) === 0, 'd-pad down held in a car: the remote, and the car is not put back on the road');
e0 = await T.edges();
await tap(B.DOWN); await waitFrames(2);
check(await T.edge('reset', e0) > 0, 'd-pad down (a tap) puts the car back on the road');
const rum0 = await read(() => window.__rumbles.length);
await page.evaluate(() => window.__NH.rig.addShake(0.9));
await waitFrames(2);
check(await read((n) => window.__rumbles.slice(n).some((r) => r.strongMagnitude > 0.5), rum0), 'a hard crash makes the pad rumble');
await page.evaluate(() => { const v = window.__NH.vehicle; if (v) v.vel.set(0, 0, 0); });
await tap(B.Y);
check(await until(() => { const g = window.__NH; return g.mode === 'foot' && !(g.people && g.people.seq && g.people.seq.active); }, 120000), 'Y gets out of the car');
await waitFrames(4);
});

// ---------------------------------------------------------------- pause, settings
await section('settings', 'pause and settings', async () => {
await tap(B.START);
check(await until(() => window.__NH.state === 'paused' && window.__NH.ui.current === 'pause', 15000), 'Start pauses');
check(await T.padTo(B.DOWN, '#pausemenu button', '^Settings$', 14), 'the d-pad reaches Settings in the pause menu');
await mtap(B.A);
check(await until(() => window.__NH.ui.current === 'settings', 8000), 'A opens it');
tabOk = false;
for (let k = 0; k < 14 && !tabOk; k++) { tabOk = await read(() => window.__NH.ui.tab === 'Controller'); if (!tabOk) await mtap(B.RB); }
check(tabOk, 'RB goes through the tabs to Controller');
check(await T.padTo(B.DOWN, 'select[data-pad="padLayout"]', '', 6), 'the d-pad goes down into the form (the first choice)');
await mtap(B.RIGHT);
check(await read(() => window.__NH.settings.padLayout) === 'xbox', 'd-pad right changes a choice (button icons: Xbox)');
check(await T.padTo(B.DOWN, 'input[data-pad="rumbleStrength"]', '', 8), 'further down: a slider');
await mtap(B.LEFT);
const rs = await read(() => window.__NH.settings.rumbleStrength);
check(Math.abs(rs - 0.9) < 1e-6, `d-pad left moves the slider (vibration strength ${rs})`);
check(await read(() => { const s = JSON.parse(localStorage.getItem('sbs.settings.v1') || localStorage.getItem('neonharbor.settings.v1') || '{}'); return s.padLayout === 'xbox' && Math.abs(s.rumbleStrength - 0.9) < 1e-6; }), 'both are saved with the settings');
await mtap(B.RIGHT); await mtap(B.B);
check(await until(() => window.__NH.ui.current === 'pause', 8000), 'B goes back to the pause menu');
await page.evaluate(() => { const g = window.__NH; g.settings.padLayout = 'auto'; g.ui.changed('padLayout'); g.ui.buildSettings(); });
await mtap(B.B);
check(await until(() => window.__NH.state === 'playing', 8000), 'and B resumes');
await waitFrames(4);
});

// ---------------------------------------------------------------- the phone
await section('phone', 'phone', async () => {
check(await T.holdUntil(B.UP, () => window.__NH.phone.isOpen, 15000), 'd-pad up held takes the phone out');
await waitFrames(3);
const sel0 = await read(() => window.__NH.phone.view.sel);
await ptap(B.RIGHT); await ptap(B.DOWN);
const sel1 = await read(() => window.__NH.phone.view.sel);
check(sel1 !== sel0, `the d-pad moves between the apps (${sel0} -> ${sel1})`);
await ptap(B.A);
check(await until(() => window.__NH.phone.stack.length > 1, 8000), `A opens the app ("${await read(() => window.__NH.phone.view.title || '')}")`);
const foot = await read(() => document.getElementById('ph-keys').innerHTML);
check(/padg/.test(foot) && !/Backspace/.test(foot.replace(/<[^>]+>/g, '')), `the phone's line names the pad's buttons (${foot.replace(/<[^>]+>/g, '').slice(0, 50)})`);
await ptap(B.B);
check(await until(() => window.__NH.phone.isOpen && window.__NH.phone.stack.length === 1, 8000), 'B goes back to the home screen');
await ptap(B.B);
check(await until(() => !window.__NH.phone.isOpen, 8000), 'and B again puts the phone away');
await waitFrames(4);
});

// ---------------------------------------------------------------- the map
await section('map', 'map', async () => {
await tap(B.BACK);
check(await until(() => window.__NH.state === 'paused' && window.__NH.mapOnly, 15000), 'Back (a tap) opens the map');
check(await read(() => document.activeElement && document.activeElement.id === 'bigmap'), 'the map has the focus');
const mp0 = await read(() => { const m = window.__NH.ui.maps; return { c: m.cursor ? { ...m.cursor } : null, k: m.view.k, cx: m.view.cx, cz: m.view.cz }; });
await axis(0, 0.9); await axis(1, 0.5);
await until((p) => { const m = window.__NH.ui.maps, c = m.cursor; return !!c && (!p.c || Math.hypot((c.x ?? c[0]) - (p.c.x ?? p.c[0]), (c.y ?? c[1]) - (p.c.y ?? p.c[1])) > 40 || Math.hypot(m.view.cx - p.cx, m.view.cz - p.cz) > 20); }, 20000, mp0);
await axis(0, 0); await axis(1, 0); await waitFrames(2);
const mp1 = await read(() => { const m = window.__NH.ui.maps; return { c: m.cursor ? { ...m.cursor } : null, k: m.view.k, cx: m.view.cx, cz: m.view.cz }; });
check(JSON.stringify(mp1.c) !== JSON.stringify(mp0.c) || mp1.cx !== mp0.cx, `the left stick moves the map's pointer (${JSON.stringify(mp0.c)} -> ${JSON.stringify(mp1.c)})`);
await btn(B.RT, 1); await until((k) => window.__NH.ui.maps.view.k > k * 1.15, 20000, mp1.k); await btn(B.RT, 0);
const k1 = await read(() => window.__NH.ui.maps.view.k);
await btn(B.LT, 1); await until((k) => window.__NH.ui.maps.view.k < k * 0.95, 20000, k1); await btn(B.LT, 0);
const k2 = await read(() => window.__NH.ui.maps.view.k);
check(k1 > mp1.k && k2 < k1, `RT zooms in and LT out (${mp1.k.toFixed(2)} -> ${k1.toFixed(2)} -> ${k2.toFixed(2)})`);
await page.evaluate(() => window.__NH.nav.clear('player'));
await mtap(B.A);
const wp = await until(() => !!window.__NH.nav.waypoint, 20000);
check(wp, `A sets a waypoint at the pointer (${JSON.stringify(await read(() => { const w = window.__NH.nav.waypoint; return w ? [Math.round(w.x), Math.round(w.z)] : null; }))})`);
await mtap(B.A);
check(await until(() => !window.__NH.nav.waypoint, 20000), 'A on it again clears it');
// a switch of the legend with the d-pad and A
const leg = await T.padTo(B.DOWN, '#maplegend button', '', 6) || await T.padTo(B.RIGHT, '#maplegend button', '', 6) || await T.padTo(B.UP, '#maplegend button', '', 6);
if (leg) {
    const off0 = await read(() => document.activeElement.getAttribute('aria-pressed'));
    await mtap(B.A); await waitFrames(2);
    const off1 = await read(() => { const a = document.activeElement; return a && a.getAttribute ? a.getAttribute('aria-pressed') : null; });
    check(off1 !== null && off1 !== off0, `the d-pad reaches the legend and A switches a kind of place off (${off0} -> ${off1})`);
    await mtap(B.A);
} else check(false, 'the d-pad reaches the legend of the map');
await mtap(B.B); await waitFrames(3);
if (await state() !== 'playing') await tap(B.START);
check(await until(() => window.__NH.state === 'playing', 10000), 'B closes the map');
await waitFrames(4);
});

// ---------------------------------------------------------------- the pause menu's More actions
await section('more', 'more actions', async () => {
const h0 = await read(() => Math.floor(window.__NH.hour));
e0 = await T.edges();
check(await more('later') && await until(() => window.__NH.state === 'playing', 8000) && await until((h) => Math.floor(window.__NH.hour) === (h + 1) % 24, 15000, h0), `Start, More actions, "An hour later": the game goes on an hour later (${h0} h -> ${await read(() => Math.floor(window.__NH.hour))} h)`);
check(await more('missions') && await until(() => window.__NH.ui.current === 'missions', 15000), 'More actions, "Mission list" opens the mission list');
for (let k = 0; k < 4 && await state() !== 'playing'; k++) { await mtap(B.B); await waitFrames(2); }
check(await until(() => window.__NH.state === 'playing', 8000), 'B leaves it, back to the game');
e0 = await T.edges();
check(await more('greet') && await until(() => (window.__edges.greet || 0) > 0, 15000) && await T.edge('greet', e0) === 1, 'More actions, "Say hello": the greeting is asked for once, in play');
});

// ---------------------------------------------------------------- photo mode
await section('photo', 'photo mode', async () => {
check(await more('photo') && await until(() => window.__NH.photo && window.__NH.photo.on, 15000), 'More actions, "Photo mode" enters photo mode');
if (await read(() => window.__NH.photo.on)) {
    await axis(2, 0.5); await waitFrames(2); await axis(2, 0);        // (the pad is in use)
    const p0 = await read(() => { const p = window.__NH.photo; return { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, roll: p.roll, look: p.opts.look, fov: p.fov }; });
    await axis(1, -0.9); await btn(B.RT, 1);
    await until((p) => { const q = window.__NH.photo; return Math.hypot(q.pos.x - p.x, q.pos.z - p.z) > 0.3 && q.pos.y > p.y + 0.1; }, 20000, p0);
    await axis(1, 0); await btn(B.RT, 0);
    await axis(2, 0.9); await until((p) => Math.abs(window.__NH.photo.yaw - p.yaw) > 0.1, 20000, p0); await axis(2, 0);
    await btn(B.RB, 1); await until((p) => Math.abs(window.__NH.photo.roll - p.roll) > 0.03, 20000, p0); await btn(B.RB, 0);
    await btn(B.UP, 1); await until((p) => Math.abs(window.__NH.photo.fov - p.fov) > 0.5, 20000, p0); await btn(B.UP, 0);
    await waitFrames(2);
    await btn(B.RIGHT, 1); await until((p) => window.__NH.photo.opts.look !== p.look, 10000, p0); await btn(B.RIGHT, 0);
    const p1 = await read(() => { const p = window.__NH.photo; return { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, roll: p.roll, look: p.opts.look, fov: p.fov }; });
    check(Math.hypot(p1.x - p0.x, p1.z - p0.z) > 0.3 && p1.y > p0.y, `photo mode: the left stick flies and RT rises (${Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(2)} m, ${(p1.y - p0.y).toFixed(2)} m up)`);
    check(Math.abs(p1.yaw - p0.yaw) > 0.1 && Math.abs(p1.roll - p0.roll) > 0.03, 'photo mode: the right stick looks round, RB tilts the horizon');
    check(p1.fov < p0.fov && p1.look !== p0.look, `photo mode: d-pad up narrows the lens (${p0.fov.toFixed(0)} -> ${p1.fov.toFixed(0)}), d-pad right is the next look (${p0.look} -> ${p1.look})`);
    const line = await read(() => { const e = document.querySelector('.pm-keys'); return e ? e.innerHTML : ''; });
    check(/padg/.test(line) && !/WASD/.test(line.replace(/<[^>]+>/g, '')), `photo mode's line of controls names the pad's buttons (${line.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 60)})`);
    await btn(B.B, 1);
    check(await until(() => !window.__NH.photo.on && window.__NH.state === 'playing', 15000), 'photo mode: B goes back to the game');
    await btn(B.B, 0); await waitFrames(4);
}
});

// ---------------------------------------------------------------- prompts follow the device, at once
await section('prompts', 'prompts', async () => {
await axis(2, 0.5); await waitFrames(2); await axis(2, 0); await waitFrames(1);
hh = await hintNow('E: open the door · G: force it');
check(/padg[^"]*x-x/.test(hh) && /bump/.test(hh) && !/<kbd>/.test(hh), `with the pad the prompt shows X and RB (${hh.replace(/<[^>]+>/g, '|').slice(0, 60)})`);
await page.evaluate(() => window.__NH.ui.message('Get into the van parked here (F), then press E. Hold Tab for the weapon wheel; right mouse aims.', 600));
mm = await html('msg');
check(/x-y/.test(mm) && /x-x/.test(mm) && /LB/.test(mm) && /LT/.test(mm) && !/<kbd>/.test(mm), `a notice's "(F)", "press E", "Hold Tab", "right mouse" are the pad's Y, X, LB and LT (${mm.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|').slice(0, 110)})`);
await T.shot('prompt-xbox');
await page.keyboard.press('KeyK');
await waitFrames(1);
mm = await html('msg');
check(/<kbd>F<\/kbd>/.test(mm) && /<kbd>E<\/kbd>/.test(mm) && /<kbd>Tab<\/kbd>/.test(mm) && /right mouse/.test(mm) && !/padg/.test(mm), `a key pressed: the same notice, not drawn again by the game, shows the key caps at once (${mm.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|').slice(0, 110)})`);
hh = await hintNow('E: open the door · G: force it');
check(/<kbd>E<\/kbd>/.test(hh) && /<kbd>G<\/kbd>/.test(hh), 'and the prompt line shows E and G');
check(await read(() => !document.body.classList.contains('pad-active')), 'the page knows the keyboard is in use');
await T.shot('prompt-keyboard');
await page.evaluate((id) => { window.__pad.id = id; }, PS);
await axis(2, 0.6); await waitFrames(3); await axis(2, 0); await waitFrames(2);
mm = await html('msg');
check(await read(() => window.__NH.input.layout) === 'ps' && /p-triangle/.test(mm) && /p-square/.test(mm) && /L1/.test(mm) && /L2/.test(mm), `a PlayStation pad touched: triangle, square, L1, L2, at once (${mm.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|').slice(0, 110)})`);
await T.shot('prompt-playstation');
await page.evaluate((id) => { window.__pad.id = id; }, XBOX);
await axis(2, 0.6); await waitFrames(3); await axis(2, 0); await waitFrames(2);
mm = await html('msg');
check(/x-y/.test(mm) && /LB/.test(mm), 'and an Xbox pad again: Y and LB');
const tt = await read(() => { const ui = window.__NH.ui; const t = ui.toast('Respect 40. G: challenge someone to a drag race', { key: 'padtest', secs: 2 }); return t.el.innerHTML; });
check(/bump/.test(tt), 'a notification\'s "G: ..." is RB');
const ms = await read(() => { const ui = window.__NH.ui; ui.mission('<b>Taxi shift</b> <span>earned $20 &middot; E to end the shift</span>'); const h = document.getElementById('mission').innerHTML; ui.mission(null); return h; });
check(/x-x/.test(ms) && /<b>Taxi shift<\/b>/.test(ms), 'a mission panel\'s "E to end" is X, its own HTML kept');
const plain = await read(() => { const P = window.__NH.padUi; return [P.keysHTML('Plan B: go to Terminal C and wait'), P.keysHTML('I am here. A man waits'), P.keysHTML('Vitamin C for all')]; });
check(plain.every((x) => x === null), 'texts that only look like keys ("Plan B: ...", "Terminal C", "I am", "A man") are left alone');
await page.evaluate(() => window.__NH.ui.message('', 0.01));
});

// ---------------------------------------------------------------- the binding screen, with the pad alone
await section('bindpad', 'binding screen (pad)', async () => {
await tap(B.START);
await until(() => window.__NH.ui.current === 'pause', 15000);
await T.padTo(B.DOWN, '#pausemenu button', '^Settings$', 14);
await mtap(B.A);
await until(() => window.__NH.ui.current === 'settings', 8000);
tabOk = false;
for (let k = 0; k < 14 && !tabOk; k++) { tabOk = await read(() => window.__NH.ui.tab === 'Keys and buttons'); if (!tabOk) await mtap(B.RB); }
check(tabOk, 'RB reaches the tab "Keys and buttons"');
const rowsN = await read(() => ({ pad: document.querySelectorAll('[data-bind-pad]').length, keys: document.querySelectorAll('[data-bind-key]').length, heads: [...document.querySelectorAll('label.bindhead')].map((x) => x.textContent), fixed: document.querySelectorAll('.bindpair .bindfix').length }));
check(rowsN.pad >= 28 && rowsN.keys >= 40 && rowsN.heads.join('|') === 'On foot|Vehicles|Aircraft and boats|Menus and phone', `the tab lists every action in four groups: ${rowsN.keys} keys and ${rowsN.pad} buttons to move, ${rowsN.fixed} shown as fixed (${rowsN.heads.join(', ')})`);
// down the list to "Run", across to its button, A, then Y: run and "get in or out" change places
check(await T.padTo(B.DOWN, '[data-bind-key="run"], [data-bind-pad="run"]', '', 14), 'the d-pad goes down the rows to "Run"');
if (await T.focusIs('[data-bind-pad="run"]')) await mtap(B.LEFT);
check(await T.focusIs('[data-bind-key="run"]'), 'on the row, the d-pad goes across to its key');
await mtap(B.RIGHT);
check(await T.focusIs('[data-bind-pad="run"]'), 'and to the controller\'s button of the row');
await mtap(B.A);
check(await until(() => /press a controller button/.test(document.getElementById('bindstatus').textContent), 8000), 'A on it asks for a button ("press a controller button...")');
await T.shot('bind-wait');
await btn(B.Y, 1);
const bound = await until(() => window.__NH.input.padPerm[10] === 3, 10000);
await btn(B.Y, 0); await waitFrames(3);
const st = await read(() => ({ perm: window.__NH.input.padPerm.slice(0, 11), text: document.getElementById('bindstatus').textContent, changed: [...document.querySelectorAll('.bindbtn.changed')].map((b) => b.dataset.bindPad), focus: document.activeElement && document.activeElement.dataset.bindPad, cur: window.__NH.ui.current }));
check(bound && st.perm[3] === 10, `pressing Y puts Run on Y, and what was on Y on the left stick's press (a swap: ${st.perm.join(',')})`);
check(/Run is now on/.test(st.text) && /Get in or out/.test(st.text) && /Look back/.test(st.text), `the line says what moved: "${st.text.slice(0, 140)}"`);
check(st.changed.includes('run') && st.changed.includes('enter') && st.changed.includes('exit') && st.changed.includes('lookBack'), `the rows that changed are marked (${st.changed.join(', ')})`);
check(st.focus === 'run' && st.cur === 'settings', 'the focus is still on the row, the screen still open');
await T.shot('bind-done');
// a tap of B cancels; the triggers are refused; B held is B
await mtap(B.A);
await until(() => /press a controller button/.test(document.getElementById('bindstatus').textContent), 8000);
await btn(B.RT, 1); await until(() => /triggers/.test(document.getElementById('bindstatus').textContent), 8000); await btn(B.RT, 0);
check(await read(() => /triggers/.test(document.getElementById('bindstatus').textContent) && window.__NH.input.padPerm[10] === 3), 'a trigger is not taken (it says why) and the wait goes on');
await T.rtap(B.B);
check(await until(() => /Nothing changed/.test(document.getElementById('bindstatus').textContent), 8000) && await read(() => window.__NH.input.padPerm[10] === 3 && window.__NH.ui.current === 'settings'), 'a tap of B cancels: nothing changed, and the screen is still open');
await waitFrames(3);
await mtap(B.A);
await until(() => /press a controller button/.test(document.getElementById('bindstatus').textContent), 8000);
await btn(B.B, 1);
const onB = await until(() => window.__NH.input.padPerm[10] === 1, 15000);
await btn(B.B, 0); await waitFrames(3);
check(onB && await read(() => window.__NH.ui.current === 'settings'), 'B held for a second is chosen (Run on B)');
// in play the moved button works, and the menus still take A and B
await page.evaluate(() => { const g = window.__NH; g.ui.stack.length = 0; g.resume(); });
await until(() => window.__NH.state === 'playing', 8000); await waitFrames(4);
await btn(B.B, 1); await waitFrames(3);
const runB = await read(() => window.__NH.input.state.run > 0);
await btn(B.B, 0); await waitFrames(2);
e0 = await T.edges();
await tap(B.Y);
check(runB && await T.edge('camera', e0) > 0 && await T.edge('enter', e0) === 0, 'in play B now runs, and Y (where Run was) is the camera that B had');
hh = await hintNow('C: camera · Shift: run');
check(/x-y[^>]*>Y<\/span><\/span>: camera/.test(hh) && /x-b[^>]*>B<\/span><\/span>: run/.test(hh), `the prompts show the moved buttons (${hh.replace(/<[^>]+>/g, '|').slice(0, 60)})`);
// pause can be moved but never lost: Start and the stick's press change places, the new one pauses, the menus keep A and B
await page.evaluate(() => { const g = window.__NH; g.input.resetBinds('pad'); g.ui.changed('padBinds'); g.input.bindPad('pause', 11); g.ui.changed('padBinds'); });
await tap(B.RS);
check(await until(() => window.__NH.state === 'paused', 10000), 'the pause menu moved to R3: R3 pauses');
await mtap(B.B);
check(await until(() => window.__NH.state === 'playing', 10000), 'and B in the menu still resumes');
await page.keyboard.press('Escape');
check(await until(() => window.__NH.state === 'paused', 10000), 'Esc always pauses');
await page.evaluate(() => { const g = window.__NH; g.input.resetBinds('pad'); g.ui.changed('padBinds'); });
await waitFrames(3);
});

// ---------------------------------------------------------------- the binding screen, with the keyboard alone
await section('bindkeys', 'binding screen (keyboard)', async () => {
await page.evaluate(() => { const g = window.__NH; g.input.resetBinds(); g.ui.changed('padBinds'); g.pause(); g.ui.push('settings'); g.ui.settingsTab('Keys and buttons'); const t = document.querySelector('#settingstabs button.on'); if (t) t.focus(); });
await waitFrames(3);
// (round 30: the settings' tabs stand in a column down the left; the right arrow goes from the tab into its section)
await page.keyboard.press('ArrowRight'); await waitFrames(1);
check(await T.padTo(B.DOWN, '[data-bind-key="run"], [data-bind-pad="run"]', '', 14, true), 'the arrow keys go down the rows to "Run"');
if (await T.focusIs('[data-bind-pad="run"]')) { await page.keyboard.press('ArrowLeft'); await waitFrames(1); }
check(await T.focusIs('[data-bind-key="run"]'), 'and across to its key');
await page.keyboard.press('Enter');
check(await until(() => /press a key/.test(document.getElementById('bindstatus').textContent), 8000), 'Enter on it asks for a key ("press a key...")');
await page.keyboard.press('KeyF');
await waitFrames(2);
const kb = await read(() => ({ run: window.__NH.input.keyOf('ShiftLeft'), enter: window.__NH.input.keyOf('KeyF'), text: document.getElementById('bindstatus').textContent, changed: [...document.querySelectorAll('.bindbtn.changed')].map((b) => b.dataset.bindKey), focus: document.activeElement && document.activeElement.dataset.bindKey, label: document.querySelector('[data-bind-key="enter"]').textContent, cur: window.__NH.ui.current }));
check(kb.run === 'KeyF' && kb.enter === 'ShiftLeft', `pressing F puts Run on F and "Get in or out" on Shift (a swap: ${kb.run}, ${kb.enter})`);
check(/Run is now on/.test(kb.text) && /Get in or out/.test(kb.text) && kb.changed.includes('run') && kb.changed.includes('enter') && kb.label === 'Shift', `the line says so and the rows show it ("${kb.text.slice(0, 110)}")`);
check(kb.focus === 'run' && kb.cur === 'settings', 'the focus is still on the row');
// Esc cancels and does not leave the screen; a key of the browser is refused
await page.keyboard.press('Enter');
await until(() => /press a key/.test(document.getElementById('bindstatus').textContent), 8000);
await page.keyboard.press('F12');
check(await until(() => /cannot be used/.test(document.getElementById('bindstatus').textContent), 8000) && await read(() => window.__NH.input.keyOf('ShiftLeft') === 'KeyF'), 'F12 is refused (it says why), the wait goes on');
await page.keyboard.press('Escape');
await waitFrames(3);
check(await read(() => /Nothing changed/.test(document.getElementById('bindstatus').textContent) && window.__NH.ui.current === 'settings' && window.__NH.state === 'paused' && window.__NH.input.keyOf('ShiftLeft') === 'KeyF'), 'Esc cancels: nothing changed, the screen is still open');
check(await read(() => { const I = window.__NH.input; return I.bindKey('run', 'Escape') === false && I.keyOf('Escape') === 'Escape'; }), 'Esc itself can never be given away');
// a pad row with the keyboard: Right, Enter, then a pad button; Esc would cancel
await page.keyboard.press('ArrowRight'); await waitFrames(1);
check(await T.focusIs('[data-bind-pad="run"]'), 'the Right arrow goes across to the controller\'s button');
await page.keyboard.press('Enter');
await until(() => /press a controller button/.test(document.getElementById('bindstatus').textContent), 8000);
await page.keyboard.press('Escape'); await waitFrames(2);
check(await read(() => /Nothing changed/.test(document.getElementById('bindstatus').textContent) && window.__NH.ui.current === 'settings'), 'there Esc cancels too');
// the prompts and the Controls screen show the moved key
await page.evaluate(() => window.__NH.input.setDevice('keyboard'));
hh = await hintNow('F: get in · Shift: run');
check(/<kbd>Shift<\/kbd><\/span>: get in/.test(hh) && /<kbd>F<\/kbd><\/span>: run/.test(hh), `the prompts show the moved keys (${hh.replace(/<[^>]+>/g, '|').slice(0, 60)})`);
const ctl = await read(() => { const r = (id) => { const tr = document.querySelector(`#padctl tr[data-act="${id}"]`); return tr ? [...tr.children].map((td) => td.textContent.trim()) : null; }; return { run: r('run'), enter: r('enter'), n: document.querySelectorAll('#padctl tr[data-act]').length, old: [...document.querySelectorAll('#controls .cols td:first-child')].find((td) => /Get into a vehicle/.test(td.nextElementSibling.textContent)).textContent.trim() }; });
check(ctl.run && ctl.run[1] === 'F' && ctl.enter[1] === 'Shift' && ctl.n >= 55, `the Controls screen lists ${ctl.n} actions with the key and the button each is on now (Run: ${ctl.run && ctl.run.slice(1).join(' / ')})`);
check(ctl.old === 'Shift', `and its older tables follow too ("Get into a vehicle": ${ctl.old})`);
// in play the moved key works
await page.evaluate(() => { const g = window.__NH; g.ui.stack.length = 0; g.resume(); });
await until(() => window.__NH.state === 'playing', 8000); await waitFrames(4);
await page.keyboard.down('KeyF'); await waitFrames(3);
const runF = await read(() => window.__NH.input.state.run > 0);
await page.keyboard.up('KeyF'); await waitFrames(2);
check(runF, 'in play F now runs');
});

// ---------------------------------------------------------------- reset to the standard layout (asked first), with the pad
await section('reset', 'reset', async () => {
await page.evaluate(() => { const g = window.__NH; g.input.resetBinds(); g.input.bindKey('run', 'KeyF'); g.input.bindPad('camera', 4); g.ui.changed('padBinds'); });
await axis(2, 0.5); await waitFrames(2); await axis(2, 0);
await tap(B.START);
await until(() => window.__NH.ui.current === 'pause', 15000);
await page.evaluate(() => { const g = window.__NH; g.ui.push('settings'); g.ui.settingsTab('Keys and buttons'); const b = document.querySelector('[data-bind-reset="keys"]'); b.scrollIntoView(); b.focus(); });
await waitFrames(3);
await mtap(B.A);
check(await T.focusIs('.acts button', '^No$'), 'A on "Reset the keys" asks first (the focus is on No)');
await mtap(B.A);
check(await read(() => window.__NH.input.keyOf('ShiftLeft') === 'KeyF') && await T.focusIs('[data-bind-reset="keys"]'), 'No: nothing is reset');
await mtap(B.A); await mtap(B.LEFT);
check(await T.focusIs('.acts button', '^Yes$'), 'again, and d-pad left goes to Yes');
await mtap(B.A); await waitFrames(2);
check(await read(() => { const g = window.__NH; return Object.keys(g.settings.keyBinds).length === 0 && g.input.keyOf('ShiftLeft') === 'ShiftLeft' && g.input.padPerm[1] === 4; }), 'Yes: the keys are back, the controller\'s buttons untouched');
await page.evaluate(() => { const g = window.__NH; g.input.bindKey('jump', 'KeyY'); g.ui.changed('keyBinds'); const b = document.querySelector('[data-bind-reset="pad"]'); b.focus(); });
await mtap(B.A); await mtap(B.LEFT); await mtap(B.A); await waitFrames(2);
check(await read(() => { const g = window.__NH; return g.input.padPerm.every((p, i) => p === i) && g.input.keyOf('Space') === 'KeyY'; }), '"Reset the controller buttons" resets the pad and leaves the keys');
await page.evaluate(() => { const g = window.__NH; g.input.bindPad('camera', 4); g.ui.changed('padBinds'); const b = document.querySelector('[data-bind-reset="all"]'); b.focus(); });
await mtap(B.A); await mtap(B.LEFT); await mtap(B.A); await waitFrames(2);
check(await read(() => { const g = window.__NH; return g.input.padPerm.every((p, i) => p === i) && Object.keys(g.settings.keyBinds).length === 0 && Object.keys(g.settings.padBinds).length === 0; }), '"Reset both" resets both');
check(await read(() => { const s = JSON.parse(localStorage.getItem('sbs.settings.v1') || localStorage.getItem('neonharbor.settings.v1') || '{}'); return Object.keys(s.keyBinds || {}).length === 0 && Object.keys(s.padBinds || {}).length === 0; }), 'and the reset is saved');
await T.shot('settings-keys-and-buttons');
});

// ---------------------------------------------------------------- kept after a reload
await section('reload', 'reload', async () => {
await page.evaluate(() => { const g = window.__NH; g.input.bindPad('camera', 4); g.input.bindKey('start', 'KeyY'); g.settings.padSwap = true; g.ui.changed('padBinds'); });
await page.reload();
await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { polling: 300, timeout: 900000 });
await waitFrames(5);
const kept = await read(() => { const g = window.__NH; g.input.setDevice('keyboard'); g.ui.hintKey = null; g.ui.hint('E: open'); return { cam: g.input.padPerm[1], use: g.input.keyOf('KeyE'), swap: g.settings.padSwap, hint: document.getElementById('hint').innerHTML, row: document.querySelector('[data-bind-key="start"]').textContent }; });
check(kept.cam === 4 && kept.use === 'KeyY' && kept.swap === true, `the bindings and the swapped sticks are kept after a reload (camera on button ${kept.cam}, use on ${kept.use})`);
check(/<kbd>Y<\/kbd>/.test(kept.hint) && kept.row === 'Y', 'and the prompts and the binding screen show them');
await page.evaluate(() => { const g = window.__NH; g.input.resetBinds(); g.settings.padSwap = false; g.settings.rumbleStrength = 1; g.ui.changed('padBinds'); });
});

await T.done();
