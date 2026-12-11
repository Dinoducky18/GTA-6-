// Checks for defects found where separately built parts of the game meet: guns against
// the animated figures and the car sequences; game state, saving, the hospital, the range
// and the title screen; keyboard, mouse, gamepad and sound; quality settings.
//
//   node web/build.mjs --lite
//   node web/test/seams.mjs                 every check
//   node web/test/seams.mjs aimEnds range   only the checks whose names contain one of these
//   NH_HTML=some/other.html node web/test/seams.mjs
//   node web/build.mjs && NH_FULL=web/dist/NeonHarbor.html node web/test/seams.mjs modelTextures pbrFallback
//                                           the two checks of the embedded assets (the full build;
//                                           each opens a page of its own, a few minutes in software rendering)
//
// One named check per defect; each fails on the build before its fix. The game is driven
// through window.__NH. Most checks do not need a picture, so the game is stepped by its
// own frame() at a fixed sixtieth of a second with drawing off (software rendering gives
// a few frames a second, and two of the defects only show at a normal frame rate). Where a
// defect is only visible, a picture goes to web/test/shots/seams_*.png as well. The window
// is small (480 x 270) and one page serves every check, so that the whole run is short.
// The page is never reloaded, so seeding the settings in a start-up script is safe here
// (see "Saved progress and reloads" in web/README.md).
//
// Exit code 1 if a check fails, or on a page error or console error.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'NeonHarbor-lite.html');
const shots = process.env.NH_SHOTS ? path.resolve(process.env.NH_SHOTS) : path.join(here, 'shots');
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
fs.mkdirSync(shots, { recursive: true });
const want = process.argv.slice(2);
const log = (...a) => console.log('[seams]', ...a);
const deadline = setTimeout(() => { console.error('[seams] timed out'); process.exit(3); }, 25 * 60 * 1000);

const full = process.env.NH_FULL ? path.resolve(process.env.NH_FULL) : null;
if (full && !fs.existsSync(full)) { console.error(`missing ${full}: run node web/build.mjs first`); process.exit(2); }
const checks = [], fullChecks = [];
const check = (name, what, run) => checks.push({ name, what, run });
const fullCheck = (name, what, run) => fullChecks.push({ name, what, run });
const wanted = (c) => !want.length || want.some((w) => c.name.toLowerCase().includes(w.toLowerCase()));
const errors = [];
const results = [];

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const newPage = async () => {
    const pg = await browser.newPage({ viewport: { width: 480, height: 270 } });
    await pg.addInitScript(() => {
        try {
            localStorage.removeItem('sbs.save.v1');
            localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'low', resScale: 0.7, shadows: false, drawDistance: 500, autoRes: false, weather: 'clear', traffic: 1, people: 1 }));
        } catch (e) { /* ignore */ }
    });
    pg.on('console', (m) => { if (m.type() === 'error') { errors.push(`console error: ${m.text().slice(0, 400)}`); } });
    pg.on('pageerror', (e) => { errors.push(`page error: ${e.message} ${(e.stack || '').split('\n').slice(0, 4).join(' | ')}`); });
    return pg;
};
const page = await newPage();
const ev = (fn, arg) => page.evaluate(fn, arg);

// ---------------------------------------------------------------------- helpers
// Run the game's own frame n times at a sixtieth of a second each, nothing drawn.
const step = (n = 1) => ev((n) => { const g = window.__NH; for (let i = 0; i < n; i++) g.frame(); }, n);
// Step until fn() is true in the page (at most max frames); returns the frames it took, or -1.
const stepUntil = (fn, max = 1200) => ev(({ src, max }) => {
    const g = window.__NH, f = (0, eval)(`(${src})`);
    for (let i = 0; i < max; i++) { if (f(g)) return i; g.frame(); }
    return f(g) ? max : -1;
}, { src: fn.toString(), max });
// A new game, standing in the car with nothing else going on.
const fresh = async () => {
    await ev(() => {
        const g = window.__NH;
        if (g.state !== 'playing' && g.state !== 'title') { if (g.state === 'gunshop') g.gunshop.close(); else if (g.state === 'garage') g.garage.close(); else g.resume(); }
        g.debugCam = null; g.__target = null;
        g.startGame(false);
        g.input.wantLock = false; g.input.clearButtons(); g.input.keys.clear(); g.input.edges.clear();
        g.hour = 13; g.police.wanted = 0;
        const v = g.vehicle; v.vel.set(0, 0, 0); v.controls.handbrake = 1;
    });
    await step(3);
};
// On foot beside the own car (no animation), the pistol in hand.
const onFoot = async () => {
    await ev(() => { const g = window.__NH; if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); } });
    await step(3);
};
// An occupied car stopped ahead of the own car, the player on foot at its left: F takes it.
const occupiedCar = async () => {
    await ev(() => {
        const g = window.__NH, own = g.ownCar, p = own.group.position, yaw = own.yaw;
        if (g.mode === 'drive') g.exitVehicle();
        const fx = Math.sin(yaw), fz = Math.cos(yaw), lx = Math.cos(yaw), lz = -Math.sin(yaw);
        const x = p.x + fx * 14, z = p.z + fz * 14;
        g.parked.clearAround(x, z, 8);
        const car = g.spawnCar('saloon', x, z, yaw, { paint: 0xd8dade });
        car.hasDriver = true; car.npc = true; car.controls.handbrake = 1; car.controls.brake = 1; car.npcBrake = true; car.wokeAt = g.realTime;
        g.__target = car;
        g.player.place(x + lx * 3.2 - fx * 2.5, g.world.groundAt(x + lx * 3.2, z + lz * 3.2), z + lz * 3.2 - fz * 2.5, yaw);
        g.police.wanted = 0;
    });
    await step(5);
};
// Where the player is: on foot or not, and how far from the nearest hospital.
const where = () => ev(() => {
    const g = window.__NH, P = g.playerPos();
    let d = 1e9;
    for (const h of g.world.content.spots.hospitals || []) d = Math.min(d, Math.hypot(h.x - P.x, h.z - P.z));
    return { mode: g.mode, hospital: Math.round(d), seq: g.people.seq.active, down: g.weapons.down, knock: +g.player.knock.toFixed(2), health: Math.round(g.weapons.health), money: g.money };
});
// A picture (web/test/shots/seams_<name>.png): a few real, drawn frames with the game all
// but standing still and the HUD out of the way (it fills this small window).
const shot = async (name) => {
    await ev(() => { const g = window.__NH; g.noDraw = false; g.timeScale = 0.001; g.ui.message('', 0.01); g.ui.big('', 0.01); g.ui.hint(''); g.ui.showHud(false); });
    const f0 = await ev(() => window.__NH.stats.frames);
    await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + 3, { timeout: 240000 });
    await page.screenshot({ path: path.join(shots, `seams_${name}.png`), timeout: 240000 });
    await ev(() => { const g = window.__NH; g.noDraw = true; g.timeScale = 0; g.ui.showHud(true); });
};
// The camera at the front left of a car, looking at its driver's door (as web/test/anim.mjs does).
const watchDoor = (dist = 5.2) => ev((dist) => {
    const g = window.__NH, c = g.__target || g.ownCar, p = c.group.position, yaw = c.yaw;
    const lx = Math.cos(yaw), lz = -Math.sin(yaw), fx = Math.sin(yaw), fz = Math.cos(yaw);
    const x = p.x + lx * dist + fx * 2.6, z = p.z + lz * dist + fz * 2.6, y = p.y + 1.3;
    const tx = p.x + lx - fx * 0.2, tz = p.z + lz - fz * 0.2;
    g.debugCam = { x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: -0.2 };
    g.hour = 13.5;
}, dist);

// ---------------------------------------------------------------------- the checks
check('aimEnds', 'an upper-body clip ends at a normal frame rate (the aim stance after the gun is put away, a push, a shot)', async () => {
    await onFoot();
    await step(40);
    const bad = [];
    const up = await ev(() => { const a = window.__NH.people.playerAnim; return { name: a.upper && a.upper.name, w: a.upperW }; });
    if (up.name !== 'aim' || up.w < 0.9) return `with the pistol in hand the stance is ${JSON.stringify(up)}, not aim`;
    // a shot: the kick plays and hands back to the aim without the arms dropping
    const fired = await ev(() => {
        const g = window.__NH, a = g.people.playerAnim;
        g.input.buttons = 1; g.frame(); g.frame(); g.input.buttons = 0;
        let low = 1, sawFire = false;
        for (let i = 0; i < 60; i++) { g.frame(); low = Math.min(low, a.upperW); if (a.upper && a.upper.name === 'fire') sawFire = true; }
        return { shots: g.weapons.shots, name: a.upper && a.upper.name, low, sawFire };
    });
    if (!fired.sawFire) bad.push(`the shot did not play its kick (${JSON.stringify(fired)})`);
    if (fired.name !== 'aim' || fired.low < 0.9) bad.push(`a second after a shot the stance is ${JSON.stringify(fired)}: it should be back at aim with the arms up throughout`);
    // put the gun away: the arms come down
    const away = await ev(() => {
        const g = window.__NH, a = g.people.playerAnim;
        g.weapons.equip(null, true);
        for (let i = 0; i < 90; i++) g.frame();
        return { name: a.upper && a.upper.name, w: a.upperW };
    });
    if (away.name) bad.push(`1.5 s after the gun was put away the arms are still in '${away.name}' at weight ${away.w.toFixed(2)}`);
    // E: a push that ends
    const push = await ev(() => {
        const g = window.__NH, a = g.people.playerAnim;
        a.upper = null; a.upperW = 0;
        g.input.keys.add('KeyE'); g.frame(); g.frame(); g.input.keys.delete('KeyE');
        const started = a.upper && a.upper.name;
        for (let i = 0; i < 120; i++) g.frame();
        return { started, name: a.upper && a.upper.name, w: a.upperW };
    });
    if (push.started !== 'push') bad.push(`E did not start a push (${JSON.stringify(push)})`);
    if (push.name) bad.push(`2 s after a push the arms are still in '${push.name}' at weight ${push.w.toFixed(2)}`);
    return bad.join('; ') || null;
});

check('gunSeq', 'the gun is put away for a car sequence: not drawn, not fired, the arms off it', async () => {
    await onFoot();
    await step(40);
    const r = await ev(() => {
        const g = window.__NH, w = g.weapons, a = g.people.playerAnim, f = g.people.playerFig, seq = g.people.seq;
        const out = { armedBefore: w.armed(), drawnBefore: w.gun.visible, stance: a.upper && a.upper.name };
        // F, then the trigger held all the way through getting in
        g.input.edges.add('enter'); g.frame();
        out.kind = seq.kind; out.started = seq.active;
        const run = () => {
            const o = { frames: 0, drawn: 0, armed: 0, aim: 0, staleHands: 0, shots: -w.shots };
            while (seq.active && o.frames < 1200) {
                g.frame(); o.frames++;
                if (!seq.active) break;
                if (w.gun.visible) o.drawn++;
                if (w.armed()) o.armed++;
                if (o.frames > 25 && a.upper && a.upper.name === 'aim' && a.upperW > 0.3) o.aim++;
                const st = seq.player.steps[seq.player.i];
                if (st && st.walk && (f.ik.handL || f.ik.handR)) o.staleHands++;
            }
            o.shots += w.shots;
            return o;
        };
        g.input.buttons = 1;
        out.getIn = run(); out.modeIn = g.mode;
        g.input.buttons = 0; g.frame(); g.frame();
        // and out again, the trigger pulled during the sequence
        g.input.edges.add('enter'); g.frame();
        out.kindOut = seq.kind; out.startedOut = seq.active;
        g.input.buttons = 1;
        out.getOut = run(); out.modeOut = g.mode;
        g.input.buttons = 0;
        for (let i = 0; i < 30; i++) g.frame();
        out.armedAfter = w.armed(); out.drawnAfter = w.gun.visible;
        return out;
    });
    const bad = [];
    if (!r.armedBefore || !r.drawnBefore || r.stance !== 'aim') return `the pistol is not in hand on foot (${JSON.stringify(r)})`;
    if (!r.started || r.kind !== 'enter' || r.modeIn !== 'drive') return `F did not play the get-in sequence to the end (${JSON.stringify(r)})`;
    if (!r.startedOut || r.modeOut !== 'foot') return `F did not play the get-out sequence to the end (${JSON.stringify(r)})`;
    for (const [name, o] of [['getting in', r.getIn], ['getting out', r.getOut]]) {
        if (o.drawn) bad.push(`${name}: the gun is drawn beside the figure on ${o.drawn} of ${o.frames} frames`);
        if (o.armed) bad.push(`${name}: the gun is live on ${o.armed} frames`);
        if (o.shots) bad.push(`${name}: ${o.shots} shot(s) fired during the sequence`);
        if (o.aim) bad.push(`${name}: the arms are in the aim stance on ${o.aim} frames`);
        if (o.staleHands) bad.push(`${name}: the hands still reach for where the gun was on ${o.staleHands} frames of the walk`);
    }
    if (!r.armedAfter || !r.drawnAfter) bad.push(`the gun does not come back after getting out (${JSON.stringify({ armed: r.armedAfter, drawn: r.drawnAfter })})`);
    return bad.join('; ') || null;
});

check('hospital', 'killed during a car sequence, or F pressed while down: the player still wakes on foot at the hospital', async () => {
    const bad = [];
    // step past the 2.4 s of DOWN and five seconds more (long enough for a sequence left running to end)
    const wake = async () => { const n = await stepUntil((g) => !g.weapons.down, 400); await step(300); return n; };
    const judge = async (what) => {
        const n = await wake(), w = await where();
        if (n < 0 || w.down) bad.push(`${what}: never woke (${JSON.stringify(w)})`);
        else if (w.mode !== 'foot' || w.hospital > 15 || w.seq || w.health < 100) bad.push(`${what}: after the hospital bill the player is ${w.mode === 'drive' ? 'in a vehicle' : 'on foot'} ${w.hospital} m from the nearest hospital (${JSON.stringify(w)})`);
    };
    // 1. shot dead while walking to the door of his own car
    await onFoot();
    await ev(() => { const g = window.__NH; g.input.edges.add('enter'); g.frame(); });
    await step(20);
    let st = await ev(() => { const g = window.__NH, a = g.people.seq.active; g.weapons.damagePlayer(500); return { active: a, down: g.weapons.down }; });
    if (!st.active || !st.down) return `set-up: no sequence running or the player did not go down (${JSON.stringify(st)})`;
    await judge('killed while getting in');
    // 2. shot dead while hauling a driver out
    await fresh();
    await occupiedCar();
    await ev(() => { const g = window.__NH; g.input.edges.add('enter'); g.frame(); });
    const grabbed = await stepUntil((g) => g.__target.hasDriver === false || !g.people.seq.active, 900);
    st = await ev(() => { const g = window.__NH, s = g.people.seq; const o = { kind: s.kind, active: s.active, driverOut: g.__target.hasDriver === false }; g.weapons.damagePlayer(500); return o; });
    if (grabbed < 0 || !st.active || !st.driverOut || st.kind !== 'steal') return `set-up: the carjack did not reach the driver (${JSON.stringify(st)})`;
    await judge('killed while taking a car');
    const left = await ev(() => { const g = window.__NH; return { frozen: [...g.people.actors].filter((a) => !a.update && !a.skip).length, driver: g.__target.hasDriver, mine: g.vehicle === g.__target }; });
    if (left.frozen) bad.push(`killed while taking a car: ${left.frozen} figure(s) left frozen at the door`);
    if (left.mine) bad.push('killed while taking a car: the player has the car all the same');
    // 3. F while down beside a car
    await fresh();
    await onFoot();
    st = await ev(() => { const g = window.__NH; g.weapons.damagePlayer(500); for (let i = 0; i < 6; i++) g.frame(); g.input.edges.add('enter'); g.frame(); return { seq: g.people.seq.active, mode: g.mode, down: g.weapons.down }; });
    if (st.seq || st.mode !== 'foot') bad.push(`F while down started getting into the car (${JSON.stringify(st)})`);
    await judge('F while down');
    // 4. F while lying knocked over
    await fresh();
    await onFoot();
    st = await ev(() => { const g = window.__NH; g.player.knock = 2.2; g.frame(); g.input.edges.add('enter'); g.frame(); return { seq: g.people.seq.active, mode: g.mode, knock: g.player.knock }; });
    if (st.seq || st.mode !== 'foot') bad.push(`F while knocked over started getting into the car (${JSON.stringify(st)})`);
    // 5. whatever puts the player in a vehicle while down, he wakes on foot
    await fresh();
    await onFoot();
    await ev(() => { const g = window.__NH; g.weapons.damagePlayer(500); g.frame(); g.enterVehicle(g.ownCar, true); });
    await judge('put in a car while down');
    return bad.join('; ') || null;
});

check('seqCarries', 'a car sequence cannot carry the player off after a teleport: the shop is shut while getting out, a new game ends it', async () => {
    const bad = [];
    // 1. E at Harbor Arms while still getting out of the car
    let r = await ev(() => {
        const g = window.__NH, m = g.activities.markers.find((k) => k.type === 'gunshop');
        g.input.edges.add('enter'); g.frame();
        for (let i = 0; i < 8; i++) g.frame();
        const o = { marker: !!m, kind: g.people.seq.kind, active: g.people.seq.active };
        g.gunshop.open(m);       // (round 28: the marker is the walk-in store's door now, gunstore.js: the shop's own open())
        o.stateDuring = g.state;
        if (g.state === 'gunshop') g.gunshop.close();
        return o;
    });
    if (!r.marker || !r.active || r.kind !== 'exit') return `set-up: no gun shop marker or no get-out sequence (${JSON.stringify(r)})`;
    if (r.stateDuring !== 'playing') bad.push(`Harbor Arms opened while the player was still getting out of the car (state ${r.stateDuring})`);
    // once he is out the shop opens, and a round on the range keeps him there
    await stepUntil((g) => !g.people.seq.active, 600);
    r = await ev(() => {
        const g = window.__NH, m = g.activities.markers.find((k) => k.type === 'gunshop');
        g.gunshop.open(m);       // (round 28: the marker is the walk-in store's door now, gunstore.js: the shop's own open())
        const o = { stateAfter: g.state };
        if (g.state === 'gunshop') g.gunshop.close();
        g.range.start(m);
        for (let i = 0; i < 120; i++) g.frame();
        o.range = g.range.active;
        if (g.range.active) g.range.stop(false);
        return o;
    });
    if (r.stateAfter !== 'gunshop') bad.push(`Harbor Arms does not open once the player is out of the car (state ${r.stateAfter})`);
    if (!r.range) bad.push('a round on the range ended by itself within two seconds');
    // 2. a new game started while walking up to a dealer's motorbike (it stays for the new game)
    await fresh();
    await onFoot();
    r = await ev(() => {
        const g = window.__NH, sl = g.fleet.slots.find((s) => s.kind === 'bike' && s.vehicle && g.vehicles.includes(s.vehicle));
        if (!sl) return { bike: false };
        const b = sl.vehicle, p = b.group.position;
        g.__bike = b;
        g.player.place(p.x + 2.2, g.world.groundAt(p.x + 2.2, p.z), p.z + 1.5, 0);
        g.frame();
        g.input.edges.add('enter'); g.frame();
        const o = { bike: true, kind: g.people.seq.kind, active: g.people.seq.active };
        g.startGame(false);
        const n0 = g.people.seq.log.length;
        for (let i = 0; i < 600; i++) g.frame();
        o.onBike = g.vehicle === g.__bike; o.inOwn = g.vehicle === g.ownCar; o.mode = g.mode; o.log = g.people.seq.log.slice(n0);
        return o;
    });
    if (!r.bike || !r.active || r.kind !== 'mount') return `set-up: no dealer's motorbike to walk up to (${JSON.stringify(r)})`;
    if (!r.inOwn || r.onBike || r.log.includes('mount:done')) bad.push(`a new game started during the walk to a motorbike: ten seconds in, the player is ${r.onBike ? 'on that motorbike' : 'not in his car'} (${JSON.stringify(r)})`);
    return bad.join('; ') || null;
});

check('shotCarDriver', 'a traffic car that is shot (or taken without a sequence) has no second driver at the wheel once its driver has run', async () => {
    await onFoot();
    const near = await stepUntil((g) => g.traffic.agents.filter((a) => a.kind !== 'police' && Math.hypot(a.x - g.player.pos.x, a.z - g.player.pos.z) < 200).length >= 2, 1800);
    if (near < 0) return 'set-up: no traffic within 200 m of the player';
    const r = await ev(() => {
        const g = window.__NH, P = g.player.pos;
        const pick = () => g.traffic.agents.filter((a) => a.kind !== 'police').sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0];
        const out = {};
        // a bullet in a traffic car (what Weapons.fire does with the hit its ray found)
        let a = pick(), peds0 = g.peds.list.length, n0 = g.vehicles.length;
        const dx = a.x - P.x, dz = a.z - P.z, l = Math.hypot(dx, dz) || 1;
        g.weapons.impact({ kind: 'agent', ref: a, t: l, x: a.x, y: a.y + 0.8, z: a.z, nx: -dx / l, ny: 0, nz: -dz / l, head: false }, dx / l, 0, dz / l, 30, true);
        let car = g.vehicles[g.vehicles.length - 1];
        const ped = g.peds.list[g.peds.list.length - 1];
        out.shot = { became: g.vehicles.length === n0 + 1 && car.npc === true, ran: g.peds.list.length === peds0 + 1 && ped.mode === 'flee', hasDriver: car.hasDriver, sameLook: !car.driverLook || ped.look === car.driverLook };
        // the camera beside it, so that a driver would be drawn
        g.debugCam = { x: car.group.position.x + 6, y: car.group.position.y + 2, z: car.group.position.z + 6, yaw: -2.4, pitch: -0.2 };
        for (let i = 0; i < 5; i++) g.frame();
        out.shot.figure = g.people.drivers.has(car);
        // a car taken with no sequence (the game's path for cars without doors)
        a = pick();
        car = g.traffic.takeOver(a, g);
        g.debugCam = { x: car.group.position.x + 6, y: car.group.position.y + 2, z: car.group.position.z + 6, yaw: -2.4, pitch: -0.2 };
        for (let i = 0; i < 5; i++) g.frame();
        out.taken = { hasDriver: car.hasDriver, figure: g.people.drivers.has(car) };
        g.debugCam = null;
        return out;
    });
    const bad = [];
    if (!r.shot.became) return `set-up: the shot did not turn the traffic car into a real one (${JSON.stringify(r)})`;
    if (r.shot.ran && (r.shot.hasDriver || r.shot.figure)) bad.push(`shot car: its driver ran away and a driver still sits at the wheel (${JSON.stringify(r.shot)})`);
    if (!r.shot.ran && !r.shot.hasDriver) bad.push(`shot car: nobody ran away and the car has no driver (${JSON.stringify(r.shot)})`);
    if (r.shot.ran && !r.shot.sameLook) bad.push('shot car: the one who runs is not the one who was at the wheel');
    if (r.taken.hasDriver || r.taken.figure) bad.push(`car taken without a sequence: a driver still sits at the wheel (${JSON.stringify(r.taken)})`);
    return bad.join('; ') || null;
});

check('patrolDriver', 'a patrol car whose officers are out shooting, or dead, shows nobody at the wheel', async () => {
    const r = await ev(() => {
        const g = window.__NH, own = g.ownCar, p = own.group.position, yaw = own.yaw;
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        const unitAt = (d) => {
            const x = p.x + fx * d, z = p.z + fz * d;
            g.parked.clearAround(x, z, 8);
            const car = g.spawnCar('police', x, z, yaw + Math.PI, { paint: 0x111111, finish: 'gloss', tint: 0.6 });
            g.police.addUnit(car);
            return g.police.units[g.police.units.length - 1];
        };
        g.police.wanted = 3; g.police.gunCrime = true;
        const a = unitAt(16), b = unitAt(26);
        a.again = b.again = g.realTime + 1e6;       // (they get out when this test says so)
        const seen = (u) => g.people.drivers.has(u.car);
        const out = {};
        for (let i = 0; i < 4; i++) g.frame();
        out.crewed = [seen(a), seen(b)];
        // the two officers of the first car get out and take aim
        g.officers.deploy(a, g.playerPos());
        out.deployed = { hold: a.hold, crew: a.crew, officers: g.officers.list.filter((o) => o.unit === a).length };
        for (let i = 0; i < 4; i++) g.frame();
        out.out = [seen(a), seen(b)];
        // both are killed
        for (const o of g.officers.list.filter((q) => q.unit === a)) g.officers.shot(o, 500, 1, 0, false, false);
        out.empty = a.empty;
        for (let i = 0; i < 4; i++) g.frame();
        out.dead = [seen(a), seen(b)];
        g.police.wanted = 0; g.police.gunCrime = false; g.officers.clear();
        return out;
    });
    if (!r.crewed[0] || !r.crewed[1]) return `set-up: a patrol car in the chase shows no driver (${JSON.stringify(r)})`;
    if (!r.deployed.hold || r.deployed.officers !== 2 || !r.empty) return `set-up: the officers did not get out, or the car was not emptied (${JSON.stringify(r)})`;
    const bad = [];
    if (r.out[0]) bad.push('with its two officers out on foot the patrol car still shows a driver');
    if (r.dead[0]) bad.push('with both officers dead the patrol car still shows a driver');
    if (!r.out[1] || !r.dead[1]) bad.push('the other patrol car, still crewed, lost its driver');
    return bad.join('; ') || null;
});

check('carjackDriver', 'during a carjack the driver stays in his seat until he is hauled out of it (pictures seams_carjack_*)', async () => {
    await occupiedCar();
    await watchDoor();
    await step(6);
    const r0 = await ev(() => { const g = window.__NH; const had = g.people.drivers.has(g.__target); g.input.edges.add('enter'); g.frame(); return { had, kind: g.people.seq.kind, active: g.people.seq.active }; });
    if (!r0.had || !r0.active || r0.kind !== 'steal') return `set-up: no driver at the wheel or no carjack (${JSON.stringify(r0)})`;
    await step(12);
    await shot('carjack_1_walk');
    // up to the moment the driver is taken out of the seat
    const r = await ev(() => {
        const g = window.__NH, car = g.__target, seq = g.people.seq, drv = g.people.drivers;
        const o = { frames: 0, emptySeat: 0 };
        while (seq.active && car.hasDriver && o.frames < 900) { g.frame(); o.frames++; if (car.hasDriver && !drv.has(car)) o.emptySeat++; }
        const seat = g.people.seatOf(car).seat;
        const v = [...g.people.actors].find((a) => a.fig.parent === seq.player.M);
        o.taken = car.hasDriver === false; o.victim = !!v;
        if (v) o.fromSeat = +Math.hypot(v.fig.pos.x - seat.x, v.fig.pos.y - seat.y, v.fig.pos.z - seat.z).toFixed(2);
        return o;
    });
    await shot('carjack_2_grab');
    const end = await ev(() => {
        const g = window.__NH;
        for (let i = 0; i < 900 && g.people.seq.active; i++) g.frame();
        return { mode: g.mode, mine: g.vehicle === g.__target, log: g.people.seq.log.slice(-3) };
    });
    if (!r.taken || !r.victim) return `set-up: the driver was never taken out (${JSON.stringify(r)})`;
    const bad = [];
    if (r.emptySeat) bad.push(`the driver's seat is empty on ${r.emptySeat} of the ${r.frames} frames before the driver is grabbed`);
    if (r.fromSeat > 0.25) bad.push(`the driver who is grabbed stands ${r.fromSeat} m from the seat (through the middle of the car)`);
    if (end.mode !== 'drive' || !end.mine) bad.push(`the carjack did not end with the player at the wheel (${JSON.stringify(end)})`);
    return bad.join('; ') || null;
});

check('eyesGetIn', 'getting into a car from the through-the-eyes view leaves the player drawn at the wheel (picture seams_eyes_driver)', async () => {
    await onFoot();
    const r = await ev(() => {
        const g = window.__NH, f = g.people.playerFig, seq = g.people.seq;
        g.input.edges.add('camera'); g.frame(); g.frame();
        const o = { eyes: g.rig.mode === 1, ghostOnFoot: f.ghost };
        g.input.edges.add('enter'); g.frame();
        o.started = seq.active;
        for (let i = 0; i < 900 && seq.active; i++) g.frame();
        for (let i = 0; i < 5; i++) g.frame();
        o.mode = g.mode; o.camera = g.rig.mode; o.ghostAtWheel = f.ghost; o.visible = f.visible;
        return o;
    });
    if (!r.eyes || !r.ghostOnFoot || !r.started || r.mode !== 'drive') return `set-up: no eyes view or the player did not get in (${JSON.stringify(r)})`;
    await watchDoor(4.6);
    await step(3);
    await shot('eyes_driver');
    const bad = [];
    if (r.ghostAtWheel || !r.visible) bad.push(`after getting in from the eyes view the figure at the wheel is not drawn (${JSON.stringify(r)})`);
    // a game left on foot in the eyes view, then a new game
    const n = await ev(() => {
        const g = window.__NH, f = g.people.playerFig;
        g.debugCam = null;
        g.exitVehicle(); g.frame(); g.rig.mode = 1; g.frame(); g.frame();
        const ghost = f.ghost;
        g.startGame(false);
        for (let i = 0; i < 5; i++) g.frame();
        return { ghostOnFoot: ghost, ghostAtWheel: f.ghost, mode: g.mode };
    });
    if (!n.ghostOnFoot) return `set-up: the eyes view did not hide the figure (${JSON.stringify(n)})`;
    if (n.ghostAtWheel) bad.push('a new game started from the eyes view on foot: the figure at the wheel is not drawn');
    return bad.join('; ') || null;
});

check('titleFade', 'quitting to the title while DOWN does not leave the death fade (or the knock-down) over the title and the next game', async () => {
    await onFoot();
    const r = await ev(() => {
        const g = window.__NH, fade = document.getElementById('fade');
        const o = {};
        g.weapons.damagePlayer(500);
        for (let i = 0; i < 5; i++) g.frame();
        o.down = g.weapons.down; o.fadeDown = fade.style.opacity;
        g.pause();
        o.paused = g.state;
        document.querySelector('#pausemenu button[data-act="title"]').click();
        o.title = g.state; o.fadeTitle = fade.style.opacity;
        document.getElementById('btn-play').click();
        for (let i = 0; i < 5; i++) g.frame();
        o.playing = g.state; o.fadeGame = fade.style.opacity; o.downGame = g.weapons.down;
        g.input.wantLock = false;
        g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); g.frame();
        o.knock = +g.player.knock.toFixed(2);
        return o;
    });
    if (!r.down || r.fadeDown !== '1' || r.paused !== 'paused' || r.title !== 'title' || r.playing !== 'playing') return `set-up: ${JSON.stringify(r)}`;
    const bad = [];
    if (r.fadeTitle !== '0') bad.push(`the title screen is shown over the death fade (opacity ${r.fadeTitle})`);
    if (r.fadeGame !== '0') bad.push(`the new game runs under the death fade (opacity ${r.fadeGame})`);
    if (r.knock > 0) bad.push(`in the new game the player lies knocked down for ${r.knock} s after getting out`);
    return bad.join('; ') || null;
});

check('rangeKeepsCar', 'a round on the shooting range does not delete the car the player came in, or send a rental bike back to its dealer', async () => {
    await onFoot();
    const r = await ev(() => {
        const g = window.__NH, P = g.player.pos, own = g.ownCar, yaw = own.yaw;
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        const m = g.activities.markers.find((k) => k.type === 'gunshop');
        // a car that is not the player's, parked just behind his own, and a dealer's bike left beside it
        const x = own.group.position.x - fx * 9, z = own.group.position.z - fz * 9;
        g.parked.clearAround(x, z, 8);
        const car = g.spawnCar('saloon', x, z, yaw, { paint: 0x2f6f4f });
        car.npcBrake = true; car.controls.handbrake = 1; car.wokeAt = g.realTime;
        const sl = g.fleet.slots.filter((s) => s.kind === 'bike' && s.vehicle && g.vehicles.includes(s.vehicle)).sort((a, b) => Math.hypot(b.x - P.x, b.z - P.z) - Math.hypot(a.x - P.x, a.z - P.z))[0];
        if (!sl || !m) return { setup: false };
        const bike = sl.vehicle, bx = x - fx * 5, bz = z - fz * 5;
        bike.place(bx, g.world.groundAt(bx, bz), bz, yaw);
        const o = { setup: true, dealer: Math.round(Math.hypot(sl.x - P.x, sl.z - P.z)) };
        for (let i = 0; i < 150; i++) g.frame();
        o.before = { car: g.vehicles.includes(car), bike: g.vehicles.includes(bike) && sl.vehicle === bike };
        g.range.start(m);
        o.hall = Math.round(Math.hypot(g.player.pos.x - x, g.player.pos.z - z));
        for (let i = 0; i < 400; i++) g.frame();
        o.active = g.range.active;
        o.during = { car: g.vehicles.includes(car), bike: g.vehicles.includes(bike) && sl.vehicle === bike };
        if (g.range.active) g.range.stop(false);
        for (let i = 0; i < 150; i++) g.frame();
        o.after = { car: g.vehicles.includes(car), bike: g.vehicles.includes(bike) && sl.vehicle === bike, back: Math.round(Math.hypot(g.player.pos.x - x, g.player.pos.z - z)) };
        return o;
    });
    if (!r.setup || !r.before.car || !r.before.bike || !r.active || r.dealer < 240 || r.hall < 400) return `set-up: ${JSON.stringify(r)}`;
    const bad = [];
    if (!r.during.car || !r.after.car) bad.push('the car the player came in (not his own) was deleted during the round');
    if (!r.during.bike || !r.after.bike) bad.push("the dealer's motorbike he left outside was sent back to its dealer during the round");
    return bad.join('; ') || null;
});

check('quitSaveFailed', '"Back to title" offers Continue only when there is a save to continue, and says when saving failed', async () => {
    const r = await ev(() => {
        const g = window.__NH, KEY = 'sbs.save.v1';
        const quit = () => {
            g.pause();
            document.querySelector('#pausemenu button[data-act="title"]').click();
            return { state: g.state, cont: !document.getElementById('btn-continue').classList.contains('hidden'), play: document.getElementById('btn-play').textContent, note: document.getElementById('titlenote').textContent, saveOk: !!g.saveOk };
        };
        const play = () => { document.getElementById('btn-play').click(); g.input.wantLock = false; for (let i = 0; i < 3; i++) g.frame(); };
        const real = Storage.prototype.setItem;
        // (the autosave and the three save slots: Continue is offered for any of them)
        const wipe = () => { for (const k of Object.keys(localStorage)) if (k.startsWith(KEY)) localStorage.removeItem(k); };
        const o = {};
        try {
            // 1. storage refuses the write and there is no older save
            wipe();
            Storage.prototype.setItem = function () { throw new Error('QuotaExceededError (test)'); };
            g.money = 4321;
            o.none = quit();
            // 2. storage refuses the write, an older save exists
            Storage.prototype.setItem = real;
            play(); g.money = 777; g.save(); o.saved = !!g.saveOk && !!localStorage.getItem(KEY);
            Storage.prototype.setItem = function () { throw new Error('QuotaExceededError (test)'); };
            o.older = quit();
            // 3. storage works again
            Storage.prototype.setItem = real;
            play();
            o.works = quit();
        } finally {
            Storage.prototype.setItem = real;
            wipe();
        }
        return o;
    });
    if (r.none.state !== 'title' || r.none.saveOk || !r.saved || r.older.saveOk || !r.works.saveOk) return `set-up: ${JSON.stringify(r)}`;
    const bad = [];
    if (r.none.cont || r.none.play !== 'Play') bad.push(`the save failed and there is no older one, yet the title offers Continue (${JSON.stringify(r.none)})`);
    if (!/could not be saved/.test(r.none.note)) bad.push(`the title does not say that the game could not be saved ("${r.none.note}")`);
    if (!r.older.cont) bad.push('the save failed but an older save exists: Continue should be offered');
    if (!/could not be saved/.test(r.older.note)) bad.push(`with an older save the title does not say that this one failed ("${r.older.note}")`);
    if (!r.works.cont || /could not be saved/.test(r.works.note)) bad.push(`with storage working again: ${JSON.stringify(r.works)}`);
    return bad.join('; ') || null;
});

check('taxiPassenger', 'ending a taxi shift with a fare on board lets him out: nobody is left sitting in the car', async () => {
    // start a shift and stop at the fare: he walks to the door
    const pickup = () => ev(() => {
        const g = window.__NH, A = g.activities, v = g.vehicle;
        A.startTaxi();
        const c = A.current;
        if (!c || !c.pick || !c.passenger) return { ok: false };
        const s = c.pick;
        // on the road beside the kerb spot, facing along it
        const plan = g.world.plan, nr = plan.nearestRoad(s.x, s.z, 60), A0 = plan.nodes[nr.edge.a], B0 = plan.nodes[nr.edge.b];
        const ls = { x: nr.x + (s.x - nr.x) * 0.45, z: nr.z + (s.z - nr.z) * 0.45, yaw: Math.atan2(B0.x - A0.x, B0.z - A0.z) };
        g.parked.clearAround(ls.x, ls.z, 9);
        for (const t of g.traffic.agents.slice()) if (Math.hypot(t.x - ls.x, t.z - ls.z) < 30) g.traffic.remove(t);
        v.place(ls.x, g.world.groundAt(ls.x, ls.z), ls.z, ls.yaw);
        for (let i = 0; i < 60 && A.current && A.current.stage === 'pickup'; i++) { v.vel.set(0, 0, 0); v.angVel.set(0, 0, 0); g.frame(); }
        const p = v.group.position;
        return { ok: true, stage: A.current && A.current.stage, fare: !!g.people.seq.passenger, d: +Math.hypot(p.x - s.x, p.z - s.z).toFixed(1), speed: +v.speed.toFixed(1) };
    });
    const state = () => ev(() => {
        const g = window.__NH, sq = g.people.seq;
        return { shift: !!g.activities.current, passenger: !!sq.passenger, figures: g.people.actors.size, walking: sq.others.size, door: +(g.ownCar.parts.doorFR.angle || 0).toFixed(2) };
    });
    const bad = [];
    // 1. E with the fare in the seat
    const base = (await state()).figures;
    let p = await pickup();
    if (!p.ok || p.stage !== 'drop' || !p.fare) return `set-up: the fare was not picked up (${JSON.stringify(p)})`;
    const seated = await stepUntil((g) => g.people.seq.passenger && g.people.seq.passenger.skip === false, 1500);
    if (seated < 0) return 'set-up: the fare never sat down';
    await ev(() => { const g = window.__NH; g.input.edges.add('start'); g.frame(); });
    let s = await state();
    if (s.shift) return `set-up: E did not end the shift (${JSON.stringify(s)})`;
    await step(900);
    s = await state();
    if (s.passenger || s.figures > base || s.walking) bad.push(`fifteen seconds after the shift was ended with a fare in the seat he is still there (${JSON.stringify(s)})`);
    if (s.door > 0.05) bad.push(`the passenger door was left open (${s.door})`);
    // 2. E while the next fare is still walking to the door
    await fresh();
    p = await pickup();
    if (!p.ok || !p.fare) return `set-up: the second fare was not picked up (${JSON.stringify(p)})`;
    await step(20);
    await ev(() => { const g = window.__NH; g.input.edges.add('start'); g.frame(); g.frame(); });
    s = await state();
    if (s.passenger || s.figures > base || s.walking) bad.push(`the shift was ended while the fare walked to the door and he is still about (${JSON.stringify(s)})`);
    await step(120);
    s = await state();
    if (s.door > 0.05) bad.push(`after that the passenger door was left open (${s.door})`);
    return bad.join('; ') || null;
});

check('rangeSave', 'a save during a range round keeps the real time of day, and a settings change there does not bring the weather indoors', async () => {
    await onFoot();
    const r = await ev(() => {
        const g = window.__NH, m = g.activities.markers.find((k) => k.type === 'gunshop'), KEY = 'sbs.save.v1';
        const o = {};
        g.hour = 22.25;
        g.range.start(m);
        for (let i = 0; i < 5; i++) g.frame();
        o.active = g.range.active; o.shown = g.hour;
        g.save();
        o.saved = JSON.parse(localStorage.getItem(KEY)).hour;
        // any settings change during the round (here: the weather itself, set to rain)
        const was = g.settings.weather;
        g.settings.weather = 'rain'; g.applySettings();
        for (let i = 0; i < 5; i++) g.frame();
        o.indoors = { setting: g.world.weather.setting, mode: g.world.weather.mode };
        g.range.stop(false);
        o.outside = g.world.weather.setting; o.hourBack = g.hour;
        g.settings.weather = was; g.applySettings(); g.world.weather.set('clear', true);
        localStorage.removeItem(KEY);
        return o;
    });
    if (!r.active || Math.abs(r.shown - 12.5) > 0.1) return `set-up: the round did not start (${JSON.stringify(r)})`;
    const bad = [];
    if (Math.abs(r.saved - 22.25) > 0.2) bad.push(`a save during the round stored ${r.saved.toFixed(2)} as the time of day (it was 22.25 outside)`);
    if (r.indoors.setting !== 'clear' || r.indoors.mode !== 'clear') bad.push(`a settings change during the round set the weather in the hall to ${JSON.stringify(r.indoors)}`);
    if (r.outside !== 'rain') bad.push(`after the round the weather setting is '${r.outside}', not the one chosen during it`);
    if (Math.abs(r.hourBack - 22.25) > 0.3) bad.push(`after the round the clock reads ${r.hourBack.toFixed(2)}`);
    return bad.join('; ') || null;
});

check('chaseTimer', 'the police chase timer starts again with each chase (a first offence stays at one star)', async () => {
    const r = await ev(() => {
        const g = window.__NH, pol = g.police, own = g.ownCar, p = own.group.position, yaw = own.yaw;
        const o = {};
        // a chase: the timer runs
        pol.wanted = 3;
        for (let i = 0; i < 30; i++) g.frame();
        o.ran = pol.chaseTime > 0.3;
        // ... for four minutes at three stars, where nothing resets it; then it is over
        pol.chaseTime = 240;
        pol.wanted = 0;
        for (let i = 0; i < 5; i++) g.frame();
        o.afterChase = pol.chaseTime;
        for (const u of pol.units.slice()) g.removeVehicle(u.car);
        pol.units.length = 0;
        // later: one offence, and a patrol car that sees the player
        const x = p.x + Math.sin(yaw) * 18, z = p.z + Math.cos(yaw) * 18;
        g.parked.clearAround(x, z, 8);
        pol.crime('ped', g.playerPos());
        o.first = pol.wanted;
        pol.addUnit(g.spawnCar('police', x, z, yaw + Math.PI, { paint: 0x111111, finish: 'gloss', tint: 0.6 }));
        let seen = 0;
        for (let i = 0; i < 40; i++) { g.frame(); if (pol.seen) seen++; }
        o.seenFrames = seen; o.wanted = pol.wanted;
        // the same with a crime that arrives before the police have had a frame at zero stars
        pol.chaseTime = 240; pol.wanted = 0;
        pol.crime('ped', g.playerPos());
        for (let i = 0; i < 20; i++) g.frame();
        o.wanted2 = pol.wanted;
        pol.wanted = 0; pol.gunCrime = false;
        return o;
    });
    if (!r.ran || r.first !== 1 || !r.seenFrames) return `set-up: ${JSON.stringify(r)}`;
    const bad = [];
    if (r.afterChase !== 0) bad.push(`the chase timer still reads ${r.afterChase.toFixed(1)} s after the chase ended`);
    if (r.wanted !== 1) bad.push(`one offence after an earlier long chase: ${r.wanted} stars within a second of being seen`);
    if (r.wanted2 !== 1) bad.push(`a new offence straight after a chase: ${r.wanted2} stars at once`);
    return bad.join('; ') || null;
});

check('lockRefused', 'one refused pointer lock does not switch off "the click that captures the mouse does not fire"', async () => {
    const r = await ev(async () => {
        const g = window.__NH, inp = g.input, canvas = g.canvas;
        const tick = () => new Promise((res) => setTimeout(res, 0));
        const down = () => canvas.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true, cancelable: true }));
        const up = () => window.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true }));
        const fire = () => { inp.poll(); return inp.state.fire; };
        const lockTo = (el) => { Object.defineProperty(document, 'pointerLockElement', { get: () => el, configurable: true }); inp.releasing = true; document.dispatchEvent(new Event('pointerlockchange')); };
        const o = {};
        const lost = inp.onLockLost;
        inp.onLockLost = null;
        try {
            inp.clearButtons(); inp.lockFailed = false; inp.locked = false; inp.wantLock = true;
            // 1. the browser refuses the capture (Chrome does, about a second after Esc)
            canvas.requestPointerLock = () => Promise.reject(new Error('The user has exited the lock before this request was completed.'));
            down(); await tick(); await tick();
            o.refusedClickFires = fire(); o.failed = inp.lockFailed;
            up();
            // 2. the next click captures the mouse: the lock works again
            canvas.requestPointerLock = () => new Promise(() => {});
            down(); lockTo(canvas);
            o.locked = inp.locked; o.failedAfterLock = inp.lockFailed;
            up();
            // 3. after a pause (the capture is released), the click that captures it again
            lockTo(null);
            o.unlocked = !inp.locked;
            down(); await tick();
            o.captureClickFires = fire();
            up();
            // and with the mouse captured a click fires as ever
            lockTo(canvas); down();
            o.lockedClickFires = fire();
            up();
        } finally {
            delete canvas.requestPointerLock; delete document.pointerLockElement;
            inp.locked = false; inp.releasing = false; inp.lockFailed = false; inp.wantLock = false; inp.onLockLost = lost; inp.clearButtons(); inp.edges.clear();
        }
        return o;
    });
    if (!r.failed || !r.locked || !r.unlocked || !r.lockedClickFires) return `set-up: ${JSON.stringify(r)}`;
    const bad = [];
    if (r.refusedClickFires) bad.push('the click whose capture was refused fired a shot');
    if (r.failedAfterLock) bad.push('the refusal is still remembered after the mouse was captured');
    if (r.captureClickFires) bad.push('after one refusal, every later click that captures the mouse fires a shot');
    return bad.join('; ') || null;
});

check('dpadRadio', "on foot the d-pad's left and right (and , .) change the gun only; the radio station changes in a car, and not with the weapon wheel open", async () => {
    const r = await ev(() => {
        const g = window.__NH, inp = g.input, au = g.audio, L = g.loadouts[g.who], real = navigator.getGamepads;
        const btn = (v) => ({ pressed: v > 0.5, value: v });
        const buttons = Array.from({ length: 17 }, () => btn(0));
        const fake = { connected: true, axes: [0, 0, 0, 0], buttons };
        const tap = (i) => { buttons[i] = btn(1); g.frame(); buttons[i] = btn(0); g.frame(); };
        const o = { audio: au.ok };
        Object.defineProperty(navigator, 'getGamepads', { value: () => [fake], configurable: true });
        try {
            // in the car: d-pad right is the next station
            au.station = 0; g.frame();
            tap(15);
            o.car = au.station;
            // in the car with the weapon wheel held open (LB): the d-pad steps through the class
            au.station = 0;
            buttons[4] = btn(1); g.frame(); g.frame();
            o.wheelOpen = !!g.weapons.wheelOpen;
            tap(15);
            o.carWheel = au.station;
            buttons[4] = btn(0); g.frame(); g.frame();
            // on foot: the next gun, the station left alone
            g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); g.frame();
            au.station = 0;
            const gun0 = L.current;
            tap(15);
            o.footGunChanged = L.current !== gun0; o.foot = au.station;
            tap(14);
            o.footBack = L.current === gun0; o.foot2 = au.station;
            // the keyboard's , and . on foot
            inp.edges.add('radioNext'); g.frame();
            o.footKey = au.station;
        } finally {
            Object.defineProperty(navigator, 'getGamepads', { value: real || (() => []), configurable: true });
            inp.edges.clear(); inp.lastDevice = 'keyboard'; inp.gpPrev = [];
            au.station = 0; au.radioText = '';
        }
        return o;
    });
    if (!r.audio) return 'set-up: the sound is not running in this browser, so the radio cannot be checked';
    if (r.car !== 1 || !r.wheelOpen || !r.footGunChanged || !r.footBack) return `set-up: ${JSON.stringify(r)}`;
    const bad = [];
    if (r.foot !== 0 || r.foot2 !== 0) bad.push(`on foot the d-pad changed the gun and the radio station as well (station ${r.foot}, then ${r.foot2})`);
    if (r.footKey !== 0) bad.push(`on foot the . key changed the radio station (${r.footKey})`);
    if (r.carWheel !== 0) bad.push(`with the weapon wheel open in the car the d-pad changed the station (${r.carWheel})`);
    return bad.join('; ') || null;
});

check('soundTestRadio', "the sound test leaves the game's radio as it was (station and its name on the HUD)", async () => {
    const r = await ev(() => {
        const g = window.__NH, au = g.audio, st = window.__NH_soundtest;
        const o = { audio: au.ok };
        if (!au.ok || !st) return o;
        au.station = 0; au.radioText = '';
        g.frame();
        o.text0 = au.radioText;
        const visit = (radio) => {
            g.pause();
            st.show();
            const open = st.open;
            st.v.radio = radio;
            st.frame(0.016); st.frame(0.016);
            const during = au.station;
            st.v.radio = -1;
            st.hide(); g.ui.pop();
            g.resume(); g.input.wantLock = false;
            g.frame(); g.frame();
            return { open, during, station: au.station, text: au.radioText, shown: document.getElementById('radio') ? document.getElementById('radio').textContent : null };
        };
        o.untouched = visit(-1);     // opened and closed, nothing tried
        o.tried = visit(2);          // a station tried there
        au.station = 0; au.radioText = '';
        return o;
    });
    if (!r.audio) return 'set-up: the sound is not running in this browser, so the radio cannot be checked';
    if (!r.untouched.open || r.untouched.during !== -1 || r.tried.during !== 2 || !/^Radio: /.test(r.text0)) return `set-up: ${JSON.stringify(r)}`;
    const bad = [];
    if (r.untouched.station !== 0 || r.untouched.text !== r.text0) bad.push(`after opening and closing the sound test the game's radio is on station ${r.untouched.station} ("${r.untouched.text}"), it was on 0 ("${r.text0}")`);
    if (r.tried.station !== 0 || r.tried.text !== r.text0) bad.push(`after trying a station in the sound test the game's radio is on station ${r.tried.station} ("${r.tried.text}")`);
    return bad.join('; ') || null;
});

check('heldFireExit', 'a fire input held since the car does not make an automatic gun shoot by itself on getting out', async () => {
    const r = await ev(() => {
        const g = window.__NH, w = g.weapons, L = g.loadouts[g.who], seq = g.people.seq;
        const o = {};
        L.give('m4a1', 6); w.equip('m4a1', true);
        for (let i = 0; i < 30; i++) g.frame();
        o.auto = !!w.stats.auto; o.inCar = g.mode === 'drive';
        // the trigger held in the car (on a gamepad RT is throttle and fire), F to get out, still held
        g.vehicle.vel.set(0, 0, 0); g.vehicle.controls.handbrake = 1;
        g.input.buttons = 1;
        for (let i = 0; i < 5; i++) g.frame();
        const shots0 = w.shots;
        g.input.edges.add('enter'); g.frame();
        o.seq = seq.active;
        for (let i = 0; i < 900 && seq.active; i++) g.frame();
        for (let i = 0; i < 90; i++) g.frame();
        o.mode = g.mode; o.armed = w.armed(); o.byItself = w.shots - shots0;
        // let go and pull again: automatic fire as ever
        g.input.buttons = 0; g.frame(); g.frame();
        const shots1 = w.shots;
        g.input.buttons = 1;
        for (let i = 0; i < 30; i++) g.frame();
        g.input.buttons = 0; g.frame();
        o.pulled = w.shots - shots1;
        // thrown out with the trigger held (no sequence)
        g.enterVehicle(g.ownCar, true);
        g.input.buttons = 1;
        for (let i = 0; i < 5; i++) g.frame();
        const shots2 = w.shots;
        g.exitVehicle(true); g.player.knock = 0.2;
        for (let i = 0; i < 90; i++) g.frame();
        o.thrown = w.shots - shots2;
        g.input.buttons = 0; g.frame();
        return o;
    });
    if (!r.auto || !r.inCar || !r.seq || r.mode !== 'foot' || !r.armed) return `set-up: ${JSON.stringify(r)}`;
    const bad = [];
    if (r.byItself) bad.push(`the automatic rifle fired ${r.byItself} round(s) by itself after getting out with the trigger held since the car`);
    if (r.thrown) bad.push(`thrown out of the car with the trigger held, it fired ${r.thrown} round(s) by itself`);
    if (r.pulled < 3) bad.push(`a fresh pull of the trigger fired ${r.pulled} round(s) in half a second (automatic fire is broken)`);
    return bad.join('; ') || null;
});

check('wheelScroll', 'a mouse-wheel notch is one weapon step; a trackpad swipe is a few steps, not one per event; sideways scrolling is none', async () => {
    const r = await ev(() => {
        const g = window.__NH, inp = g.input, canvas = g.canvas, realNow = performance.now;
        let t = 5e6;
        performance.now = () => t;
        const o = {};
        // events: [deltaY, deltaMode, deltaX], `gap` ms apart; returns the steps they made
        const play = (events, gap) => {
            let next = 0, prev = 0;
            for (const [dy, mode = 0, dx = 0] of events) {
                t += gap;
                inp.edges.clear();
                canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, deltaX: dx, deltaMode: mode, bubbles: true, cancelable: true }));
                if (inp.edges.has('weaponNext')) next++;
                if (inp.edges.has('weaponPrev')) prev++;
            }
            inp.edges.clear();
            t += 1000;       // the gesture is over
            return { next, prev };
        };
        try {
            o.notch = play([[100]], 16);                                     // one notch of an ordinary wheel
            o.notchLines = play([[3, 1]], 16);                               // the same, reported in lines
            o.notchSmall = play([[4]], 16);                                  // a system that reports small deltas
            o.notchUp = play([[-100]], 16);
            o.threeNotches = play([[100], [100], [100]], 300);               // three deliberate notches
            o.swipe = play(Array.from({ length: 60 }, () => [8]), 16.7);     // a trackpad swipe with its inertia: 480 px in a second
            o.flick = play(Array.from({ length: 90 }, (_, i) => [Math.max(1, 60 - i)]), 16.7);    // a free-spinning wheel, 1.5 s
            o.sideways = play(Array.from({ length: 30 }, () => [0, 0, 12]), 16.7);
            o.backAndForth = play([[100], [-100]], 50);
        } finally { performance.now = realNow; inp.edges.clear(); }
        return o;
    });
    const bad = [];
    const one = (k, dir) => { const v = r[k]; if (v[dir] !== 1 || v[dir === 'next' ? 'prev' : 'next'] !== 0) bad.push(`${k}: ${JSON.stringify(v)} (one step ${dir} expected)`); };
    one('notch', 'next'); one('notchLines', 'next'); one('notchSmall', 'next'); one('notchUp', 'prev');
    if (r.threeNotches.next !== 3) bad.push(`three notches 0.3 s apart made ${r.threeNotches.next} steps`);
    if (r.swipe.next < 2 || r.swipe.next > 6 || r.swipe.prev) bad.push(`a trackpad swipe of 480 px in 60 events made ${r.swipe.next} steps (2 to 6 expected)`);
    if (r.flick.next < 2 || r.flick.next > 11 || r.flick.prev) bad.push(`a free-spinning wheel (90 events in 1.5 s) made ${r.flick.next} steps (at most one every 150 ms expected)`);
    if (r.sideways.next || r.sideways.prev) bad.push(`sideways scrolling made ${r.sideways.next + r.sideways.prev} steps`);
    if (r.backAndForth.next !== 1 || r.backAndForth.prev !== 1) bad.push(`a notch down and a notch up made ${JSON.stringify(r.backAndForth)}`);
    return bad.join('; ') || null;
});

check('shadowsOn', 'Shadows turned on in a game built without them: buildings, trees and street furniture cast them too (picture seams_shadows_on)', async () => {
    const r = await ev(() => {
        const g = window.__NH, city = g.world.city, sky = g.world.sky;
        const casting = () => ({ pass: g.renderer.shadowMap.enabled, sun: sky.sun.castShadow, buildings: city.buildings.castShadow, fields: city.fields.filter((f) => f.mesh && f.mesh.castShadow).length, of: city.fields.filter((f) => f.mesh).length });
        const o = { builtWith: g.builtQuality.shadows, off: casting() };
        g.settings.shadows = true; g.applySettings();
        o.on = casting(); o.restartOffered = g.needsRestart();
        // late afternoon, looking along the street from above the car
        const p = g.ownCar.group.position, yaw = g.ownCar.yaw;
        g.hour = 16.6;
        g.debugCam = { x: p.x - Math.sin(yaw) * 16, y: p.y + 20, z: p.z - Math.cos(yaw) * 16, yaw, pitch: -0.62 };
        return o;
    });
    // (round 28: the shadow pass stays enabled for the cascades with Shadows off; what says "off" is the sun not casting)
    if (r.builtWith !== false || r.off.sun) return `set-up: the island was not built with shadows off (${JSON.stringify(r)})`;
    // (a level that was built without them offers a restart to build them, Settings: that is an answer too)
    if (r.restartOffered && !r.on.sun) { await ev(() => { const g = window.__NH; g.debugCam = null; g.settings.shadows = false; g.applySettings(); g.hour = 13; }); return null; }
    await step(5);
    await shot('shadows_on');
    await ev(() => { const g = window.__NH; g.debugCam = null; g.settings.shadows = false; g.applySettings(); g.hour = 13; });
    const bad = [];
    if (!r.on.pass || !r.on.sun) bad.push(`Shadows: On did not switch the shadow pass on (${JSON.stringify(r.on)})`);
    if (!r.on.buildings) bad.push('with Shadows: On the buildings cast no shadow (the flag was fixed when the island was built) and no restart is offered');
    if (r.on.fields < r.on.of * 0.5) bad.push(`with Shadows: On only ${r.on.fields} of the ${r.on.of} kinds of street furniture, trees and sheds cast a shadow`);
    return bad.join('; ') || null;
});

// (the two post-processing checks draw a few frames at Medium by hand: the lite build at Low draws straight to the screen)
const atMedium = (fn) => ev(({ src }) => {
    const g = window.__NH, post = g.post, f = (0, eval)(`(${src})`);
    const o = { noFloatTargets: post.failed };
    if (post.failed) return o;
    const draw = () => post.render(g.scene, g.camera, 0);
    const quality = (q) => { g.settings.quality = q; g.applySettings(); };
    try { quality('medium'); f(g, post, draw, quality, o); } catch (e) { o.error = String(e && e.message || e); } finally { quality('low'); g.resize(); try { draw(); } catch (e) { o.error = o.error || String(e.message); } }
    return o;
}, { src: fn.toString() });

// (round 28: rewritten for the round-19 pipeline, render/pipeline.js: its targets stay allocated when a level drops, by
// design (a pass switched off costs nothing and switching back needs no new allocation), so the check is that dropping
// to Low builds nothing more, draws, and Medium afterwards needs no more than it had)
check('postFreed', 'dropping to Low in play builds no new post-processing targets, and back at Medium nothing more is built', async () => {
    const r = await atMedium((g, post, draw, quality, o) => {
        const n = () => post.pipeline.targets().length;
        draw();
        o.medium = n();
        quality('low'); draw();
        o.low = n();
        quality('medium'); draw();
        o.again = n();
    });
    if (r.noFloatTargets) return 'set-up: this browser has no floating-point render targets, so there is no post-processing to check';
    if (r.error || !(r.medium > 0)) return `set-up: ${JSON.stringify(r)}`;
    const bad = [];
    if (r.low > r.medium) bad.push(`at Low ${r.low} targets, at Medium ${r.medium}`);
    if (r.again > r.medium) bad.push(`back at Medium ${r.again} targets, ${r.medium} before`);
    return bad.join('; ') || null;
});

check('postTiny', 'a drawing buffer under 18 pixels does not stop the game at Medium or above', async () => {
    const r = await atMedium((g, post, draw, quality, o) => {
        draw();
        o.sizes = {};
        for (const [w, h] of [[300, 12], [12, 300], [16, 16], [300, 0], [2, 2]]) {
            g.renderer.setPixelRatio(1); g.renderer.setSize(w, h, false);
            try { draw(); o.sizes[`${w}x${h}`] = `ok (${post.pipeline.targets().length} targets)`; } catch (e) { o.sizes[`${w}x${h}`] = `threw ${e.message}`; }
        }
        g.resize(); draw();
        o.backToSize = post.pipeline.targets().length;
    });
    if (r.noFloatTargets) return 'set-up: this browser has no floating-point render targets, so there is no post-processing to check';
    if (r.error || !r.sizes) return `set-up: ${JSON.stringify(r)}`;
    const threw = Object.entries(r.sizes).filter(([, v]) => !v.startsWith('ok'));
    const bad = [];
    if (threw.length) bad.push(`drawing threw (the game would stop with the fatal-error screen) at ${threw.map(([k, v]) => `${k}: ${v}`).join('; ')}`);
    if (!(r.backToSize >= 2)) bad.push(`back at the window's size the pipeline has ${r.backToSize} targets`);
    return bad.join('; ') || null;
});

check('smokeSize', 'engine smoke puffs keep their size on screen when the resolution scale changes (pictures seams_smoke_res*)', async () => {
    const at = (scale) => ev((scale) => {
        const g = window.__NH, fx = g.carFx, cam = g.camera;
        g.resScale = scale; g.resize();
        for (let i = 0; i < 40; i++) g.frame();
        const u = fx.mat.uniforms && fx.mat.uniforms.uScale, bufH = g.canvas.height, P11 = cam.projectionMatrix.elements[5];
        // gl_PointSize of a puff one metre across, ten metres from the camera, as a share of the picture's height
        const px = u ? 1 * u.value * P11 / 10 : 1 * 420 / 10;
        return { live: fx.points.visible, uniform: u ? u.value : null, bufH, share: +(px / bufH).toFixed(4), shader: /uScale\s*\*\s*projectionMatrix\[1\]\[1\]/.test(fx.mat.vertexShader) };
    }, scale);
    await ev(() => {
        const g = window.__NH, own = g.ownCar, p = own.group.position, yaw = own.yaw;
        own.damage = 1.4;       // the engine has had enough: it smokes
        // the camera ahead of the car and to its left, looking back at the bonnet
        const x = p.x + Math.sin(yaw) * 6.5 + Math.cos(yaw) * 3, z = p.z + Math.cos(yaw) * 6.5 - Math.sin(yaw) * 3, tx = p.x + Math.sin(yaw) * 1.5, tz = p.z + Math.cos(yaw) * 1.5;
        g.debugCam = { x, y: p.y + 1.7, z, yaw: Math.atan2(tx - x, tz - z), pitch: -0.08 };
    });
    const a = await at(1);
    await shot('smoke_res100');
    const b = await at(0.4);
    await shot('smoke_res40');
    await ev(() => { const g = window.__NH; g.debugCam = null; g.ownCar.repair(); g.resScale = g.settings.resScale; g.resize(); });
    if (!a.live || !b.live || !(a.bufH > b.bufH * 1.5)) return `set-up: no smoke, or the drawing buffer did not change (${JSON.stringify({ a, b })})`;
    const bad = [];
    if (Math.abs(a.share - b.share) > 0.002) bad.push(`a puff 1 m across at 10 m covers ${(a.share * 100).toFixed(1)} % of the picture's height at 100 % resolution (${a.bufH} px) and ${(b.share * 100).toFixed(1)} % at 40 % (${b.bufH} px)`);
    if (a.uniform === null || Math.abs(a.uniform - a.bufH / 2) > 1 || Math.abs(b.uniform - b.bufH / 2) > 1) bad.push(`the puff shader is not given half the drawing-buffer height (${a.uniform} at ${a.bufH} px, ${b.uniform} at ${b.bufH} px)`);
    return bad.join('; ') || null;
});

// ---------------------------------------------------------------------- checks that need the full build
// (the embedded assets; each opens its own page: NH_FULL=web/dist/NeonHarbor.html node web/test/seams.mjs models pbr)
fullCheck('modelTextures', 'props whose materials share a texture inside one .glb keep a usable image on every material', async (open) => {
    const p = await open(null);
    if (p.fatal) return `the game did not start: ${p.fatal}`;
    const r = await p.page.evaluate(() => {
        const P = window.__NH_PBR;
        if (!P || !P.ready) return { ready: false };
        const o = { ready: true, models: 0, materials: 0, shared: 0, closed: [] };
        const size = (t) => { const im = t && t.image; return im ? (im.width || im.videoWidth || 0) : -1; };
        for (const [id, m] of Object.entries(P.models)) {
            o.models++;
            const mats = new Set(), maps = new Map();
            for (const l of m.lods) for (const mat of [].concat(l.material)) mats.add(mat);
            for (const mat of mats) {
                o.materials++;
                for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap']) {
                    const t = mat[k];
                    if (!t) continue;
                    maps.set(t, (maps.get(t) || 0) + (k === 'map' ? 1 : 0));
                    if (size(t) === 0) o.closed.push(`${id}.${k}`);
                }
            }
            for (const n of maps.values()) if (n > 1) o.shared++;
        }
        o.closed = [...new Set(o.closed)];
        return o;
    });
    if (!r.ready || !r.models) return `set-up: the embedded props were not loaded (${JSON.stringify(r)})`;
    if (r.closed.length) return `${r.closed.length} texture slots of the props hold a closed (0 x 0) image and would draw black: ${r.closed.slice(0, 12).join(', ')}`;
    if (!r.shared) return `set-up: no prop in this build has two materials on one colour texture (${JSON.stringify(r)})`;
    return null;
});

fullCheck('pbrFallback', 'one embedded asset that cannot be decoded does not end the start: the game falls back to the painted look', async (open) => {
    // the first prop model is replaced by bytes that are no .glb, before the game reads it
    const p = await open(() => {
        document.addEventListener('DOMContentLoaded', () => {
            try {
                const ix = JSON.parse(document.getElementById('nh-assets').textContent);
                const f = ix.files.find((q) => q.name === `${ix.models[0].id}.glb`);
                document.getElementById(f.id).textContent = btoa('this is not a model');
                window.__spoiled = f.name;
            } catch (e) { window.__spoiled = `failed: ${e.message}`; }
        });
    });
    const r = await p.page.evaluate(() => ({ spoiled: window.__spoiled, started: !!window.__NH_started && !!window.__NH, pbr: !!(window.__NH_PBR && window.__NH_PBR.ready), state: window.__NH && window.__NH.state, painted: !!(window.__NH && window.__NH.world.city.tex && window.__NH.world.city.tex.facade), blocks: document.querySelectorAll('script[type="application/octet-stream"]').length }));
    if (!r.spoiled || /^failed/.test(r.spoiled)) return `set-up: the asset could not be replaced (${JSON.stringify(r)})`;
    const bad = [];
    if (p.fatal) bad.push(`the start ended with the error screen: ${p.fatal.slice(0, 200)}`);
    else {
        if (!r.started || r.state !== 'title') bad.push(`the game did not reach the title screen (${JSON.stringify(r)})`);
        if (r.pbr) bad.push('the photographic materials are marked ready although a model could not be read');
        if (!r.painted) bad.push('the painted facades were not built');
        if (r.blocks) bad.push(`${r.blocks} asset blocks were left in the page`);
    }
    return bad.join('; ') || null;
});


// ---------------------------------------------------------------------- run
try {
    if (!checks.some(wanted)) throw null;      // (only checks of the full build were asked for)
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
    const fatal = await ev(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal.slice(0, 1500)}`);
    // the first start measures a few frames behind the title screen and chooses settings:
    // let it finish, then set the ones this test wants (so nothing changes in mid-check)
    await page.waitForFunction(() => !window.__NH.tuner || !window.__NH.tuner.bench, null, { timeout: 120000 });
    // (other tests may be loading the machine: from here on nothing waits for the browser to draw)
    await ev(() => {
        const g = window.__NH;
        // (softBody off: the soft-body solver answers from a worker, which cannot be heard
        // inside a run of frames made in one go, so a soft car would stand still in step())
        Object.assign(g.settings, { quality: 'low', resScale: 0.7, shadows: false, drawDistance: 500, autoRes: false, weather: 'clear', traffic: 1, people: 1, softBody: false });
        g.applySettings();
        g.noDraw = true; g.clock.getDelta = () => 1 / 60;
        document.getElementById('btn-play').click();
    });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    for (const c of checks) {
        if (!wanted(c)) continue;
        const t0 = Date.now();
        let fail = null;
        try {
            await fresh();
            fail = await c.run();
        } catch (e) { fail = `the check itself failed: ${e.message.split('\n')[0]}`; }
        const fatalNow = await ev(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText.slice(0, 300))).catch(() => 'the page is gone');
        if (fatalNow && !fail) fail = `the game stopped: ${fatalNow}`;
        results.push({ name: c.name, fail });
        log(`${fail ? 'FAIL' : 'ok  '} ${c.name}: ${c.what}${fail ? `\n         ${fail}` : ''} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
        if (fatalNow) break;
    }
} catch (e) {
    if (e) errors.push(`the test itself failed: ${e.message.split('\n')[0]}`);
}
// the checks of the full build, each on a page of its own
try {
    await page.close();
    for (const c of fullChecks) {
        if (!wanted(c)) continue;
        if (!full) { log(`skip ${c.name}: ${c.what} (needs the full build: NH_FULL=web/dist/NeonHarbor.html)`); continue; }
        const t0 = Date.now();
        let pg = null, fail = null;
        // open(init): the full build on a new page, `init` run before the page's own scripts; resolves once the game has started or stopped
        const open = async (init) => {
            pg = await newPage();
            if (init) await pg.addInitScript(init);
            await pg.goto(pathToFileURL(full).href);
            await pg.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 600000 });
            const fatal = await pg.evaluate(() => { if (window.__NH) window.__NH.noDraw = true; return document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText; });
            return { page: pg, fatal };
        };
        try { fail = await c.run(open); } catch (e) { fail = `the check itself failed: ${e.message.split('\n')[0]}`; }
        if (pg) await pg.close();
        results.push({ name: c.name, fail });
        log(`${fail ? 'FAIL' : 'ok  '} ${c.name}: ${c.what}${fail ? `\n         ${fail}` : ''} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    }
} catch (e) {
    errors.push(`the test itself failed: ${e.message.split('\n')[0]}`);
} finally {
    await browser.close();
    clearTimeout(deadline);
}
const failed = results.filter((r) => r.fail);
log(`${results.length - failed.length} of ${results.length} checks passed`);
if (errors.length) { console.error('[seams] errors:'); for (const e of [...new Set(errors)].slice(0, 15)) console.error('  - ' + e); }
if (failed.length || errors.length) { console.error('[seams] FAILED' + (failed.length ? ': ' + failed.map((r) => r.name).join(', ') : '')); process.exit(1); }
log('passed');
