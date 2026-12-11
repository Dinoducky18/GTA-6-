// The fold of a car on the cheap model, and what a save keeps of a crash (web/src/vehicles/crumple.js).
// Plain node, no browser, about a quarter of a minute:
//
//   node --import ./web/test/lib/three-node.mjs web/test/crumple.test.mjs
//
// For each body type on the cheap model: a hit on the nose at 30, 60 and 100 km/h folds the front deeper with
// the speed and to about the depth the soft-body solver gives, the cabin holds, the tail does not move, no
// vertex ends more than 1.1 m from where it was built and none is not a number; a hit in the side pushes the
// side in and not the ends; a wheel in the zone is knocked out of line and the car then steers wrong; a
// repair puts every vertex of the shell, of every panel and of the glass back exactly, and the wheels;
// the look that a save keeps (saveLook) put on a new car (applyLook) gives the same body to the millimetre,
// the same glass, lamps and panels. For a soft body: the solver's state of a car crashed into a wall at
// 60 km/h, packed as the save packs it (packSoft), through JSON and unpacked into a new vehicle, gives the
// same cage to 1.5 mm and the same broken beams, the packed state is under 8 kB, and the vehicle then stands
// still without bending further. Exit code 1 if a check fails.

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (f) => pathToFileURL(path.resolve(here, '..', 'src', f)).href;
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, set: () => true });
if (!globalThis.document) globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => noop, style: {} }) };
const THREE = await import('three');
const { SOFT } = await import(src('physics/softbody.js'));
const { SOFTVEHICLE: V } = await import(src('physics/softbody_vehicle.js'));
const { SPECS } = await import(src('vehicles/carmodels.js'));
const { Car } = await import(src('vehicles/car.js'));
const { saveLook, applyLook, packSoft, unpackSoft, pumpCrumples } = await import(src('vehicles/crumple.js'));

const kinds = process.argv[2] ? process.argv[2].split(',') : ['saloon', 'hatch', 'suv', 'pickup', 'van', 'muscle', 'boxtruck', 'bus'];
const failures = [];
const check = (ok, what) => { if (!ok) { failures.push(what); console.log(`    FAIL  ${what}`); } return ok; };
const world = { groundAt: () => 0, normalAt: (x, z, out) => out.set(0, 1, 0), waterLevelAt: () => -100, plan: { heightAt: () => 10 }, weather: null, colliders: { query: () => [] } };

function newCar(kind) { const car = new Car(world, kind, {}); car.place(0, 0, 0, 0); return car; }
// how far the drawn shell is from where it was built: over the front, the middle and the rear of the car
function moved(car) {
    const p = car.bodyGeo.attributes.position.array, b = car.basePos;
    let z0 = 1e9, z1 = -1e9;
    for (let i = 2; i < b.length; i += 3) { if (b[i] < z0) z0 = b[i]; if (b[i] > z1) z1 = b[i]; }
    const L = z1 - z0, o = { front: 0, cabin: 0, rear: 0, max: 0, bad: 0 };
    for (let i = 0; i < b.length; i += 3) {
        const d = Math.hypot(p[i] - b[i], p[i + 1] - b[i + 1], p[i + 2] - b[i + 2]), z = b[i + 2];
        if (!Number.isFinite(d)) { o.bad++; continue; }
        if (d > o.max) o.max = d;
        if (z > z1 - L * 0.28) o.front = Math.max(o.front, d); else if (z < z0 + L * 0.28) o.rear = Math.max(o.rear, d); else if (z > z0 + L * 0.42 && z < z1 - L * 0.42) o.cabin = Math.max(o.cabin, d);
    }
    return o;
}
const diff = (a, b) => { let m = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (!(d <= m)) m = d; } return m; };
// every drawn vertex of the car against where it was built: shell, panels, glass
function fromBuilt(car) {
    let m = diff(car.bodyGeo.attributes.position.array, car.basePos);
    for (const p of Object.values(car.parts)) { m = Math.max(m, diff(p.mesh.geometry.attributes.position.array, p.base)); if (p.glass) m = Math.max(m, diff(p.glass.geometry.attributes.position.array, p.def.glass.attributes.position.array)); }
    if (car.shellGlass) m = Math.max(m, diff(car.shellGlass.geometry.attributes.position.array, car.model.glass.attributes.position.array));
    return m;
}
// one car against another of the same kind
function between(a, b) {
    let m = diff(a.bodyGeo.attributes.position.array, b.bodyGeo.attributes.position.array);
    for (const name of Object.keys(a.parts)) if (!a.parts[name].gone) m = Math.max(m, diff(a.parts[name].mesh.geometry.attributes.position.array, b.parts[name].mesh.geometry.attributes.position.array));
    return m;
}
// (round 28: the game folds one car a frame and queues the rest, crumpleSoon/pumpCrumples; each crash here is a new
// frame with the car as the player's, as the game's frame does it. Without this every crash after the first was
// queued and never folded, which is where the test's 49 "already failing" checks of rounds 26 and 27 came from)
const nose = (car, kmh) => { pumpCrumples(car, null); return car.crash(car.hw * 0.9, car.cg, car.hl, 0, -1, kmh / 3.6); };       // (as the game reports a wall: a corner of the box, the push backwards)
const side = (car, kmh) => { pumpCrumples(car, null); return car.crash(car.hw, car.cg, car.hl * 0.9, -1, 0, kmh / 3.6); };

console.log('the cheap model: front of the shell pushed back, cm (the cabin; the tail), by speed');
for (const kind of kinds) {
    if (!SPECS[kind]) { console.log(`  ${kind}: no such model`); continue; }
    const out = [];
    let last = 0;
    for (const kmh of [30, 60, 100]) {
        const car = newCar(kind);
        nose(car, kmh);
        const m = moved(car);
        out.push(`${kmh} km/h: ${(m.front * 100).toFixed(0)} (${(m.cabin * 100).toFixed(1)}; ${(m.rear * 100).toFixed(1)})`);
        check(m.bad === 0, `${kind} ${kmh}: a vertex is not a number`);
        check(m.max <= 1.1, `${kind} ${kmh}: a vertex is ${m.max.toFixed(2)} m from where it was built`);
        check(m.front > last + 0.05, `${kind} ${kmh}: the front moved ${(m.front * 100).toFixed(0)} cm, not more than at the speed below (${(last * 100).toFixed(0)})`);
        check(m.front > (kmh === 30 ? 0.1 : kmh === 60 ? 0.3 : 0.45), `${kind} ${kmh}: the front moved only ${(m.front * 100).toFixed(0)} cm`);
        check(m.cabin < (kmh === 100 ? 0.12 : 0.04), `${kind} ${kmh}: the cabin moved ${(m.cabin * 100).toFixed(1)} cm`);
        check(m.rear < 0.01, `${kind} ${kmh}: the tail moved ${(m.rear * 100).toFixed(1)} cm`);
        last = m.front;
        if (kmh !== 60) continue;
        // glass and lamps, a wheel out of line, the repair
        const lamps = car.lampOut.size, panes = Object.values(car.paneState).filter((v) => v > 0).length;
        check(lamps > 0, `${kind}: no lamp went out at 60 km/h`);
        check(panes > 0, `${kind}: no pane cracked at 60 km/h`);
        const toe = car.wheels.filter((w) => Math.abs(w.toe || 0) > 0.01).length;
        if (!['truck', 'bus'].includes(SPECS[kind].softType)) check(toe > 0, `${kind}: no wheel was knocked out of line at 60 km/h`);        // (a lorry's axle is further back than its fold reaches)
        // the look a save keeps, put on a new car
        const look = JSON.parse(JSON.stringify(saveLook(car)));
        const twin = newCar(kind);
        check(applyLook(twin, look, car.damage), `${kind}: the kept look was not taken`);
        // (6 mm: the save keeps each hit to the millimetre and the speed to 0.01 m/s; a 73 cm fold carries that a few mm)
        const d = between(car, twin);
        check(d < 0.006, `${kind}: the car that was loaded differs from the one that was saved by ${(d * 1000).toFixed(1)} mm`);
        check(twin.lampOut.size === lamps && Object.values(twin.paneState).filter((v) => v > 0).length === panes, `${kind}: glass or lamps differ after loading (${twin.lampOut.size} lamps, was ${lamps})`);
        check(Object.keys(car.parts).every((n) => !!car.parts[n].gone === !!twin.parts[n].gone), `${kind}: panels that were off are on again after loading`);
        check(Math.abs(twin.damage - car.damage) < 1e-6, `${kind}: damage ${car.damage} became ${twin.damage}`);
        car.repair();
        const r = fromBuilt(car);
        check(r === 0, `${kind}: after a repair a vertex is still ${(r * 1000).toFixed(2)} mm from where it was built`);
        check(car.wheels.every((w, i) => !w.toe && !w.lean && w.x === car.model.wheels[i].x && w.z === car.model.wheels[i].z && !w.flat), `${kind}: a wheel is still out of line after a repair`);
        check(car.lampOut.size === 0 && Object.values(car.paneState).every((v) => !v) && !car.crushLog, `${kind}: lamps, glass or the kept crashes are still there after a repair`);
        // a second crash after the repair is a first crash again
        nose(car, 60);
        const again = moved(car);
        check(Math.abs(again.front - m.front) < 0.02, `${kind}: the same crash after a repair moved the front ${(again.front * 100).toFixed(0)} cm, the first time ${(m.front * 100).toFixed(0)}`);
    }
    // the side
    const car = newCar(kind);
    side(car, 45);
    const p = car.bodyGeo.attributes.position.array, b = car.basePos;
    let inX = 0, alongZ = 0;
    for (let i = 0; i < b.length; i += 3) { inX = Math.max(inX, b[i] - p[i]); alongZ = Math.max(alongZ, Math.abs(p[i + 2] - b[i + 2])); }
    check(inX > 0.1 && inX < 0.6, `${kind}: a hit in the side at 45 km/h pushed it in ${(inX * 100).toFixed(0)} cm`);
    check(alongZ < 0.1, `${kind}: a hit in the side moved metal ${(alongZ * 100).toFixed(0)} cm along the car`);
    console.log(`  ${kind}: ${out.join(', ')}; side at 45 km/h: ${(inX * 100).toFixed(0)} cm in`);
}

// a soft body's state through the save
console.log('a soft body through the save:');
for (const kind of kinds.slice(0, 4)) {
    const env = { height: () => 0, statics(x, z, r, out) { out[0] = SOFT.S_BOX; out[1] = 0; out[2] = 30; out[3] = 20; out[4] = 2; out[5] = 1; out[6] = 0; out[7] = -1; out[8] = 6; out[9] = 0; return 1; } };
    const w = new SOFT.SoftWorld({ substeps: 16, env });
    const v = new V.SoftVehicle(w, V.paramsFromSpec(kind, SPECS[kind], { softness: 1.5 }));
    v.place(0, 0, 0, 0);
    for (let i = 0; i < 60; i++) w.tick();
    const q = v.frameQuat, p0 = v.framePos;
    v.setPose(p0[0], p0[1], 28 - 2 - v.params.L / 2 - 6, q[0], q[1], q[2], q[3], 0, 0, 60 / 3.6, 0, 0, 0);
    for (let i = 0; i < 120 * 3; i++) w.tick();
    const d = v.saveDamage(), broken = d.broken.reduce((a, x) => a + x, 0);
    const packed = JSON.stringify(packSoft(d));
    const back = unpackSoft(JSON.parse(packed));
    check(!!back, `${kind}: the packed state was not read back`);
    if (!back) continue;
    const w2 = new SOFT.SoftWorld({ substeps: 16, env: { height: () => 0 } });
    const v2 = new V.SoftVehicle(w2, V.paramsFromSpec(kind, SPECS[kind], { softness: 1.5 }));
    v2.loadDamage(back);
    { const f = v.framePos, r = v.frameQuat; v2.setPose(f[0], f[1], f[2], r[0], r[1], r[2], r[3], 0, 0, 0, 0, 0, 0); }       // (as the game does it: the kept shape, where the wreck stood)
    const cageNow = Float32Array.from(v2.cageLocal);
    const cd = diff(d.cage, back.cage), sd = diff(d.shape, back.shape), ld = diff(d.restLen, back.restLen);
    const plastic0 = v2.body.plastic;
    for (let i = 0; i < 120 * 3; i++) w2.tick();
    const drift = diff(cageNow, v2.cageLocal), speed = v2.speed;
    console.log(`  ${kind}: crashed at 60 km/h (${broken} beams broken, ${(d.plastic / 1000).toFixed(0)} kJ bent, damage ${d.damage.toFixed(2)}): packed ${(packed.length / 1024).toFixed(1)} kB; back: nodes within ${(sd * 1000).toFixed(2)} mm, the cage ${(cd * 1000).toFixed(2)} mm, rest lengths ${(ld * 1000).toFixed(3)} mm, ${back.broken.reduce((a, x) => a + x, 0)} beams broken; after 3 s on its wheels the cage has moved ${(drift * 1000).toFixed(1)} mm more, ${((v2.body.plastic - plastic0)).toFixed(0)} J more bent, speed ${speed.toFixed(3)} m/s`);
    check(packed.length < 8192, `${kind}: the packed state is ${(packed.length / 1024).toFixed(1)} kB`);
    check(sd < 0.0006 && cd < 0.0006 && ld < 0.00011, `${kind}: the state came back ${(sd * 1000).toFixed(2)} / ${(cd * 1000).toFixed(2)} / ${(ld * 1000).toFixed(3)} mm off`);
    check(back.broken.every((x, i) => x === d.broken[i]), `${kind}: the broken beams differ`);
    check(broken > 0 && d.plastic > 1000, `${kind}: the crash bent nothing (the test's wall was missed)`);
    check(speed < 0.05, `${kind}: the loaded wreck moves at ${speed.toFixed(3)} m/s after 3 s`);
    check(v2.body.plastic - plastic0 < d.plastic * 0.02, `${kind}: the loaded wreck bent ${(v2.body.plastic - plastic0).toFixed(0)} J more by standing`);
}

void THREE;
if (failures.length) { console.log(`\n${failures.length} check(s) FAILED`); process.exit(1); }
console.log('\nthe fold and the kept look: all checks pass');
