// A car driven straight on a flat road stays level and on its line ("whenever I drive, the
// car leans to one side"): for the starting car and the other body types, as a soft body
// (the solver, physics/softbody_vehicle.js, built from the car's own spec as the game builds
// it) and on the cheap rigid model (vehicles/car.js). Plain node, no browser:
//
//   node --import ./web/test/lib/three-node.mjs web/test/straight.test.mjs [kind,kind ...]
//
// Each car settles for 3 s, then drives 200 m at 15 m/s with the steering held straight.
// Checked: roll stays under 0.5 degrees, the car ends less than 0.3 m to the side of its
// line, the two wheels of each axle carry the same load (within 2 %), and the body is not
// bent. Then each soft body pulls away from a standstill on a road that falls 0.07 deg to one
// side: it drifts a little down the fall, the same either way, its driven wheels together. The in-game version (the player's car and four others through the soft-body hook
// and its worker) is the `straight` check of web/test/softbody_seam.mjs.

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (f) => pathToFileURL(path.resolve(here, '..', 'src', f)).href;
// (the car's parts draw a crack texture on a canvas: enough of one for that)
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, set: () => true });
if (!globalThis.document) globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => noop, style: {} }) };
const THREE = await import('three');
const { SOFT } = await import(src('physics/softbody.js'));
const { SOFTVEHICLE: V } = await import(src('physics/softbody_vehicle.js'));
const { SPECS } = await import(src('vehicles/carmodels.js'));
const { Car } = await import(src('vehicles/car.js'));

const kinds = process.argv[2] ? process.argv[2].split(',') : ['muscle', 'hatch', 'pickup', 'suv', 'van', 'saloon'];
const ROLL = 0.5, DRIFT = 0.3, DIST = 200, SPEED = 15;
const failures = [];
const check = (ok, what) => { if (!ok) { failures.push(what); console.log(`    FAIL  ${what}`); } };

function soft(kind) {
    const w = new SOFT.SoftWorld({ substeps: 16, env: { height: () => 0 } });
    const v = new V.SoftVehicle(w, V.paramsFromSpec(kind, SPECS[kind], {}));
    v.place(0, 0, 0, 0);
    let maxRoll = 0, x0 = null, z0 = 0, n = 0;
    const load = new Float64Array(v.nw);
    for (let i = 0; i < 120 * 60; i++) {
        v.controls.throttle = Math.max(0, Math.min(1, (SPEED - v.forwardSpeed) * 0.5)); v.controls.steer = 0;
        w.tick();
        if (i < 3 * 120) continue;
        if (x0 === null) { x0 = v.framePos[0]; z0 = v.framePos[2]; }
        maxRoll = Math.max(maxRoll, Math.abs(Math.atan2(v.R[1], v.R[4]) * 57.2958));
        for (let k = 0; k < v.nw; k++) load[k] += v.wFz[k];
        n++;
        if (v.framePos[2] - z0 >= DIST) break;
    }
    // wheels: 0 front left, 1 front right, 2 rear left, 3 rear right
    const axle = [Math.abs(load[0] - load[1]) / (load[0] + load[1]) * 2, Math.abs(load[2] - load[3]) / (load[2] + load[3]) * 2];
    return { roll: maxRoll, drift: Math.abs(v.framePos[0] - x0), dist: v.framePos[2] - z0, axle: Math.max(...axle), bent: v.body.plastic };
}

function rigid(kind) {
    const world = { groundAt: () => 0, normalAt: (x, z, out) => out.set(0, 1, 0), waterLevelAt: () => -100, plan: { heightAt: () => 10 }, weather: null, colliders: { query: () => [] } };
    const car = new Car(world, kind, {});
    car.place(0, 0, 0, 0);
    const left = new THREE.Vector3();
    let maxRoll = 0, x0 = null, z0 = 0;
    const load = [0, 0, 0, 0];
    for (let i = 0; i < 60 * 60; i++) {
        car.controls.throttle = Math.max(0, Math.min(1, (SPEED - car.forwardSpeed()) * 0.5));
        car.step(1 / 60);
        if (i < 3 * 60) continue;
        if (x0 === null) { x0 = car.pos.x; z0 = car.pos.z; }
        left.set(1, 0, 0).applyQuaternion(car.quat);
        maxRoll = Math.max(maxRoll, Math.abs(Math.asin(left.y) * 57.2958));
        car.wheels.forEach((w, k) => (load[k] += w.load));
        if (car.pos.z - z0 >= DIST) break;
    }
    // wheels: rear right, rear left, front right, front left
    const axle = [Math.abs(load[0] - load[1]) / (load[0] + load[1]) * 2, Math.abs(load[2] - load[3]) / (load[2] + load[3]) * 2];
    return { roll: maxRoll, drift: Math.abs(car.pos.x - x0), dist: car.pos.z - z0, axle: Math.max(...axle), bent: 0 };
}

console.log('kind      model   largest roll   to the side   over     axle loads apart   bent');
for (const kind of kinds) {
    for (const [name, fn] of [['soft', soft], ['rigid', rigid]]) {
        const r = fn(kind);
        console.log(`${kind.padEnd(9)} ${name.padEnd(6)} ${r.roll.toFixed(3).padStart(8)} deg ${r.drift.toFixed(3).padStart(10)} m ${r.dist.toFixed(0).padStart(6)} m ${(r.axle * 100).toFixed(2).padStart(10)} % ${r.bent.toFixed(1).padStart(10)} J`);
        check(r.dist >= DIST - 1, `${kind} (${name}): drove only ${r.dist.toFixed(0)} m`);
        check(r.roll < ROLL, `${kind} (${name}): rolls ${r.roll.toFixed(2)} deg driving straight (want under ${ROLL})`);
        check(r.drift < DRIFT, `${kind} (${name}): ends ${r.drift.toFixed(2)} m to the side over ${DIST} m (want under ${DRIFT})`);
        check(r.axle < 0.02, `${kind} (${name}): the wheels of an axle carry loads ${(r.axle * 100).toFixed(1)} % apart`);
        check(r.bent < 1, `${kind} (${name}): bent by driving straight (${r.bent.toFixed(1)} J)`);
    }
}
// Pulling away on a road that falls 0.07 deg to one side (the town's roads fall up to about that much
// across a lane): the car drifts a little down the fall, as a car does, and the same either way; the
// driven wheels spin up together. (Before the traction control looked after an open differential,
// one driven wheel ran away at the start and the car turned: a hatch ended 1.1 m UP the fall, a pickup
// 0.8 m, while a car with a limited-slip differential, the muscle car, did not.)
function launch(kind, slopeDeg) {
    const k = Math.tan(slopeDeg / 57.2958);
    const w = new SOFT.SoftWorld({ substeps: 16, env: { height: (x) => x * k } });
    const v = new V.SoftVehicle(w, V.paramsFromSpec(kind, SPECS[kind], {}));
    v.place(0, 0, 0, 0);
    for (let i = 0; i < 120; i++) { v.controls.handbrake = 1; w.tick(); }
    v.controls.handbrake = 0;
    const x0 = v.framePos[0], z0 = v.framePos[2];
    let spin = 0;
    for (let i = 0; i < 60 * 120 && v.framePos[2] - z0 < DIST; i++) {
        v.controls.throttle = Math.max(0, Math.min(1, (SPEED - v.forwardSpeed) * 0.5)); v.controls.steer = 0;
        w.tick();
        spin = Math.max(spin, Math.abs(v.wOmega[0] - v.wOmega[1]), Math.abs(v.wOmega[2] - v.wOmega[3]));
    }
    return { side: v.framePos[0] - x0, spin };
}
console.log('pulling away on a 0.07 deg crossfall (the road higher on the left):');
console.log('kind      to the side (+ up the fall)   the other way   driven wheels apart');
for (const kind of kinds) {
    const a = launch(kind, 0.07), b = launch(kind, -0.07);
    console.log(`${kind.padEnd(9)} ${a.side.toFixed(3).padStart(10)} m ${b.side.toFixed(3).padStart(18)} m ${Math.max(a.spin, b.spin).toFixed(2).padStart(14)} rad/s`);
    check(a.side < 0.1 && a.side > -0.5, `${kind}: pulling away on a crossfall it ends ${a.side.toFixed(2)} m across (want a little down the fall: between -0.5 and 0.1 m)`);
    check(Math.abs(a.side + b.side) < 0.05, `${kind}: not the same both ways on a crossfall (${a.side.toFixed(2)} and ${b.side.toFixed(2)} m)`);
    check(Math.max(a.spin, b.spin) < 1.5, `${kind}: one driven wheel spins away from the other (${Math.max(a.spin, b.spin).toFixed(2)} rad/s apart)`);
}
if (failures.length) { console.log(`${failures.length} check(s) failed`); process.exit(1); }
console.log('straight driving ok');
