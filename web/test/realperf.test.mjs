// Round 28: the game's cars against the real ones. Each car of the catalogue that has published figures
// (vehicles/realperf.js REAL) is driven on a flat, dry, endless road by the game's own physics, and
// timed as a magazine would: 0-60 mph, the quarter mile, top speed, and braking from 60 mph to a stop.
//
//   node --import ./web/test/lib/three-node.mjs web/test/realperf.test.mjs            rigid model (every edition's traffic, the Mini's player car)
//   node --import ./web/test/lib/three-node.mjs web/test/realperf.test.mjs soft       the soft-body model too (the player's car on Light and up)
//   ... realperf.test.mjs [soft] id id ...                                            only those cars
//   NH_RP_JSON=out.json                                                               write the table as JSON as well
//
// The check: 0-60 within 25 percent (or 0.8 s), top speed within 6 percent, 60-0 within 15 percent, for
// at least 90 percent of the cars; the exit code is 1 otherwise. Plain node, no browser.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (f) => pathToFileURL(path.resolve(here, '..', 'src', f)).href;
// the car's body code draws a few textures on canvases: a stand-in that draws nothing
{
    const noop = () => undefined;
    const ctx = new Proxy({}, { get: (t, k) => k === 'getImageData' || k === 'createImageData' ? (x, y, w = 64, h = 64) => ({ data: new Uint8ClampedArray(4 * (w || 64) * (h || 64)), width: w, height: h })
        : k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop: noop }) : (typeof k === 'string' ? (t[k] ?? noop) : undefined), set: (t, k, v) => { t[k] = v; return true; } });
    globalThis.document = globalThis.document || { createElement: () => ({ width: 64, height: 64, style: {}, getContext: () => ctx, toDataURL: () => '' }) };
    globalThis.window = globalThis.window || globalThis;
}
const { Car } = await import(src('vehicles/car.js'));
const { SPECS } = await import(src('vehicles/carmodels.js'));
const { REAL } = await import(src('vehicles/realperf.js'));

const args = process.argv.slice(2);
const SOFT = args[0] === 'soft';
const ids = (SOFT ? args.slice(1) : args).length ? (SOFT ? args.slice(1) : args) : Object.keys(REAL).filter((k) => SPECS[k] && k !== 'taxi' && k !== 'taxicv');
const MPH60 = 26.8224, QM = 402.336, FT = 0.3048;
const flatWorld = { groundAt: () => 0, normalAt: (x, z, n) => n.set(0, 1, 0), waterLevelAt: () => -100, colliders: { query: () => [] }, plan: { heightAt: () => 10 }, weather: null };

// The rigid car (vehicles/car.js), 120 steps a second as the game runs it.
function rigidRun(id) {
    const c = new Car(flatWorld, id, { plain: true, wear: false });
    c.place(0, 0, 0, 0);
    const dt = 1 / 120;
    for (let i = 0; i < 240; i++) c.step(dt);
    const r = { z60: 0, qm: 0, qmSpeed: 0, top: 0, b60: 0, latG: 0 };
    c.controls.throttle = 1;
    let t = 0, d = 0, best = 0, flat = 0, t0 = 0;
    while (t < 150) {
        c.step(dt); t += dt;
        const v = c.forwardSpeed(); d += v * dt;
        // (times from the first foot of movement, as the American magazines quote them: "one-foot rollout")
        if (!t0 && d >= FT) t0 = t;
        if (!r.z60 && v >= MPH60) r.z60 = t - t0;
        if (!r.qm && d >= QM) { r.qm = t - t0; r.qmSpeed = v * 3.6; }
        if (v > best + 0.01) { best = v; flat = 0; } else if ((flat += dt) > 6 && r.qm) break;
    }
    r.top = best * 3.6;
    // braking: settle at 60 mph, then full brakes (a car without ABS is braked as a test driver would: as
    // hard as it goes without locking a wheel, the best of a few tries)
    r.b60 = Infinity;
    for (const level of c.spec.abs ? [1] : [1, 0.92, 0.85, 0.78, 0.72, 0.66, 0.6, 0.55]) {
        c.place(0, 0, 0, 0); for (let i = 0; i < 120; i++) c.step(dt);
        c.controls.throttle = 0; c.controls.brake = 0;
        c.vel.set(0, 0, MPH60);
        for (let i = 0; i < 60; i++) { c.step(dt); c.vel.z = MPH60; c.vel.x = 0; }
        c.controls.brake = level;
        const z0 = c.pos.z;
        for (let i = 0; i < 1200 && c.forwardSpeed() > 0.1; i++) c.step(dt);
        r.b60 = Math.min(r.b60, (c.pos.z - z0) / FT);
    }
    c.controls.brake = 0;
    // steady cornering on a 60 m circle (a skidpad): the fastest speed it holds the circle at, as side acceleration in g
    c.controls.brake = 0;
    let lat = 0;
    for (let v = 12; v < 40; v += 1) {
        c.place(0, 0, 0, 0); c.vel.set(0, 0, v);
        let si = 0, ok = true;
        for (let i = 0; i < 720; i++) {
            const fv = c.forwardSpeed(), want = fv / 60, yr = c.angVel.y;
            si += (want - yr) * dt * 6;
            c.controls.steer = Math.max(-1, Math.min(1, -si));
            c.controls.throttle = fv < v ? Math.min(1, (v - fv) * 0.8) : 0;
            c.step(dt);
        }
        const fv = c.forwardSpeed();
        if (fv < v * 0.95 || Math.abs(c.angVel.y - fv / 60) > 0.04 || Math.abs(c.controls.steer) > 0.99) ok = false;
        if (!ok) break;
        lat = fv * fv / 60 / 9.81;
    }
    r.latG = lat;
    return r;
}

// The soft-body car (physics/softbody_vehicle.js), as the game makes it for the player's car.
let softLib = null;
async function softRun(id) {
    if (!softLib) {
        const { SOFT: SB } = await import(src('physics/softbody.js'));
        const { SOFTVEHICLE } = await import(src('physics/softbody_vehicle.js'));
        softLib = { SB, V: SOFTVEHICLE };
    }
    const { SB, V } = softLib;
    const w = new SB.SoftWorld({ substeps: 16, env: { height: () => 0 } });
    const car = new V.SoftVehicle(w, V.paramsFromSpec(id, SPECS[id]));
    car.place(0, 0, 0, 0);
    const tick = w.h * w.substeps;
    for (let i = 0; i < 240; i++) w.tick();
    const fwd = () => car.forwardSpeed;
    const r = { z60: 0, qm: 0, qmSpeed: 0, top: 0, b60: 0 };
    car.controls.throttle = 1;
    let t = 0, z = car.framePos[2], best = 0, flat = 0, d = 0, t0 = 0;
    while (t < 120) {
        w.tick(); t += tick;
        const v = fwd(); d = car.framePos[2] - z;
        if (!t0 && d >= FT) t0 = t;
        if (!r.z60 && v >= MPH60) r.z60 = t - t0;
        if (!r.qm && d >= QM) { r.qm = t - t0; r.qmSpeed = v * 3.6; }
        if (v > best + 0.01) { best = v; flat = 0; } else if ((flat += tick) > 6 && r.qm) break;
    }
    r.top = best * 3.6;
    // braking from the run: back off to 60 mph, then brakes
    car.controls.throttle = 0;
    if (fwd() > MPH60) { car.controls.brake = 0.6; while (fwd() > MPH60 + 0.3) w.tick(); }
    car.controls.brake = 1;
    const z0 = car.framePos[2];
    for (let i = 0; i < 2400 && fwd() > 0.1; i++) w.tick();
    r.b60 = (car.framePos[2] - z0) / FT;
    // (round 30) a car without ABS is braked as the rigid run brakes it: the hardest stop without locking a wheel,
    // the best of a few tries, each from a steady 60 mph
    if (SPECS[id].abs === false) {
        for (const level of [0.92, 0.85, 0.78, 0.72, 0.66, 0.6, 0.55]) {
            const fp = car.framePos;
            car.controls.brake = 0; car.controls.throttle = 0;
            car.setPose(fp[0], fp[1], fp[2], car.frameQuat[0], car.frameQuat[1], car.frameQuat[2], car.frameQuat[3], car.R[6] * MPH60, car.R[7] * MPH60, car.R[8] * MPH60, 0, 0, 0);
            for (let i = 0; i < 30; i++) w.tick();
            car.controls.brake = level;
            const p0 = [fp[0], fp[2]], v1 = fwd();
            for (let i = 0; i < 2400 && fwd() > 0.1; i++) w.tick();
            // (the quarter second of settling costs a little speed: the distance is scaled to 60 mph by its square)
            r.b60 = Math.min(r.b60, Math.hypot(fp[0] - p0[0], fp[2] - p0[1]) / FT * (MPH60 / v1) ** 2);
        }
    }
    return r;
}

const rows = [];
let pass = 0, n = 0;
const pct = (g, r) => ((g - r) / r * 100);
console.log(`${SOFT ? 'soft-body' : 'rigid'} model, flat dry road`);
console.log('car            | 0-60 s real / game | 1/4 mi s real / game | top km/h real / game | 60-0 ft real / game | lat g | ok');
for (const id of ids) {
    const R = REAL[id]; if (!R || !SPECS[id]) continue;
    const g = SOFT ? await softRun(id) : rigidRun(id);
    const ok60 = Math.abs(g.z60 - R[0]) <= Math.max(0.8, R[0] * 0.25);
    const okTop = Math.abs(pct(g.top, R[2])) <= 6;
    const okB = Math.abs(pct(g.b60, R[3])) <= 15;
    const ok = ok60 && okTop && okB;
    n++; if (ok) pass++;
    rows.push({ id, real: { z60: R[0], qm: R[1], top: R[2], b60: R[3] }, game: { z60: +g.z60.toFixed(2), qm: +g.qm.toFixed(2), top: +g.top.toFixed(0), b60: +g.b60.toFixed(0), latG: g.latG ? +g.latG.toFixed(2) : undefined }, ok });
    console.log(`${id.padEnd(14)} | ${R[0].toFixed(1).padStart(5)} / ${g.z60.toFixed(1).padStart(5)}${ok60 ? ' ' : '*'} | ${R[1].toFixed(1).padStart(5)} / ${g.qm.toFixed(1).padStart(5)}      | ${String(R[2]).padStart(4)} / ${g.top.toFixed(0).padStart(4)}${okTop ? ' ' : '*'}      | ${String(R[3]).padStart(4)} / ${g.b60.toFixed(0).padStart(4)}${okB ? ' ' : '*'}     | ${g.latG ? g.latG.toFixed(2) : '  - '}  | ${ok ? 'ok' : 'OFF'}`);
}
console.log(`\n${pass} of ${n} cars within the bounds (0-60 +-25% or 0.8 s, top speed +-6%, 60-0 +-15%)`);
if (process.env.NH_RP_JSON) fs.writeFileSync(process.env.NH_RP_JSON, JSON.stringify({ model: SOFT ? 'soft' : 'rigid', rows, pass, n }, null, 1));
process.exit(n && pass / n >= 0.9 ? 0 : 1);
