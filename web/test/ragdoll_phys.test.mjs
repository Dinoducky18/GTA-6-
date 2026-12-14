// The ragdoll's physics alone, in node (game/ragdoll.js, ragbehave.js, ragdolls.js): no browser,
// no figure, a body of sixteen points standing as standPoints() puts it, stepped at 60 frames a second.
//
//   node --import ./web/test/lib/three-node.mjs web/test/ragdoll_phys.test.mjs
//
// Checked, case by case (flat ground, a flight of stairs, a 25 degree slope, a kerb, a wall, deep
// water, a car's side profile at 30 and 70 km/h and a van at 50, a body on a bonnet when the car
// brakes, two bodies on each other, a shove, a shot in the leg), at every frame: no point below the
// ground, none inside a wall, bones keep their length, knees and elbows inside their hinges; then:
// the body comes to rest and stays still, how far it slid after it first lay down, how far a car
// throws it, and that a leg shot gives a stagger (steps) before the fall at least sometimes.
// Also: forty random throws never gain energy (the solver is passive), a body asleep costs nothing,
// and the script time of one awake body per frame and of ten together. Exit code 1 on a failure.

import * as THREE from 'three';
import { Ragdoll, standPoints, MASS } from '../src/game/ragdoll.js';
import { RagBrain } from '../src/game/ragbehave.js';
import { pairOut } from '../src/game/ragdolls.js';

const fails = [];
const check = (ok, text) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) fails.push(text); return ok; };
const DT = 1 / 60;

function body(x, y, z, yaw, opts = {}) {
    const r = new Ragdoll();
    r.brain = new RagBrain(); r.brain.seed = opts.seed || 0;
    r.startFrom(standPoints(new Float32Array(48), x, y, z, yaw), opts.v ? opts.v[0] : 0, opts.v ? opts.v[1] : 0, opts.v ? opts.v[2] : 0, opts.tone ?? 0, opts);
    return r;
}
function carBox(prof, speed, x0, yaw = Math.PI / 2) {
    const M = new THREE.Matrix4(), inv = new THREE.Matrix4();
    const c = { M, inv, hw: 0.9, hl: 2.3, top: Math.max(...prof), bonnet: prof[prof.length - 2], prof: Float32Array.from(prof), vel: new THREE.Vector3(Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed), x: x0, yaw };
    c.place = () => { M.makeRotationY(c.yaw).setPosition(c.x, 0, 0); inv.copy(M).invert(); };
    c.place();
    return c;
}
const SALOON = [1.0, 1.05, 1.38, 1.44, 1.42, 1.2, 0.95, 0.9, 0.75];      // back .. front
const VAN = [1.1, 1.95, 2.0, 2.0, 2.0, 2.0, 2.0, 1.9, 1.15];

// run a case; returns the numbers
function run(r, secs, ground, opts = {}) {
    const cols = opts.cols || [], cars = opts.cars || [], water = opts.water || null;
    const len0 = Float32Array.from(r.len);
    let worstBone = '', trunk = 0, low = 9, wall = 0, stretch = 0, kneeBad = 0, elbowBad = 0, rest = -1, contact = -1, slide = 0, jitter = 0, prev = null;
    const hip0 = [r.p[0], r.p[2]];
    let t = 0;
    for (let f = 0; f < secs * 60; f++) {
        for (const c of cars) { if (c.brakeAt !== undefined && t >= c.brakeAt) { const s = c.vel.length(); if (s > 0) c.vel.multiplyScalar(Math.max(0, s - (c.decel || 8) * DT) / s); } c.x += c.vel.x * DT; c.place(); }
        const q = Float32Array.from(r.p);
        r.step(DT, ground, cars, { cols, water });
        if (opts.also) opts.also(t);
        t += DT;
        let vmax = 0;
        for (let i = 0; i < 16; i++) {
            const x = r.p[i * 3], y = r.p[i * 3 + 1], z = r.p[i * 3 + 2];
            low = Math.min(low, y - ground(x, z, y + 0.3));
            for (const c of cols) if (y > c.y0 && y < c.y1) { const dx = c.hx - Math.abs(x - c.x), dz = c.hz - Math.abs(z - c.z); if (dx > 0 && dz > 0) wall = Math.max(wall, Math.min(dx, dz)); }
            vmax = Math.max(vmax, Math.hypot(x - q[i * 3], y - q[i * 3 + 1], z - q[i * 3 + 2]) / DT);
        }
        // bones: the limbs and the two trunk blocks (the spine bends at its middle, so pelvis-to-neck may change)
        for (let k = 0; k < r.len.length; k++) {
            const a = [1, 1, 3, 3, 6, 1, 0, 0, 9, 15, 15, 0, 1, 3, 4, 6, 7, 9, 10, 12, 13][k], b = [3, 6, 6, 15, 15, 15, 9, 12, 12, 9, 12, 15, 2, 4, 5, 7, 8, 10, 11, 13, 14][k];
            const l = Math.hypot(r.p[a * 3] - r.p[b * 3], r.p[a * 3 + 1] - r.p[b * 3 + 1], r.p[a * 3 + 2] - r.p[b * 3 + 2]);
            // (limbs and neck by their length; the trunk's two blocks, of short braces, in centimetres)
            if (k >= 12) { const e = Math.abs(l / len0[k] - 1); if (e > stretch) { stretch = e; worstBone = `${a}-${b}`; } }
            else trunk = Math.max(trunk, Math.abs(l - len0[k]));
        }
        if (r.limb[0] < -0.21 || r.limb[1] < -0.21 || r.limb[0] > 2.9 || r.limb[1] > 2.9) kneeBad++;
        if (r.limb[2] < -0.21 || r.limb[3] < -0.21 || r.limb[2] > 2.9 || r.limb[3] > 2.9) elbowBad++;
        const hipG = r.p[1] - ground(r.p[0], r.p[2], r.p[1] + 0.3);
        if (contact < 0 && hipG < 0.32) contact = t;
        if (contact >= 0 && prev && f > 0) slide += Math.hypot(r.p[0] - prev[0], r.p[2] - prev[1]);
        prev = [r.p[0], r.p[2]];
        if (rest < 0 && r.sleeping) rest = t;
        if (rest >= 0 && t > rest + 0.3) jitter = Math.max(jitter, vmax);
    }
    return { worstBone, trunk, low, wall, stretch, kneeBad, elbowBad, rest, slide, jitter, thrown: Math.hypot(r.p[0] - hip0[0], r.p[2] - hip0[1]), hipY: r.p[1], r };
}
function bars(name, s, o = {}) {
    check(s.low > -0.01, `${name}: no point below the ground (lowest ${s.low.toFixed(3)} m)`);
    if (o.wall) check(s.wall < 0.03, `${name}: no point inside the wall (deepest ${s.wall.toFixed(3)} m)`);
    check(s.stretch < 0.05, `${name}: limbs keep their length (worst ${(s.stretch * 100).toFixed(1)} %, ${s.worstBone})`);
    check(s.trunk < 0.045, `${name}: the trunk keeps its shape (worst ${(s.trunk * 100).toFixed(1)} cm)`);
    check(s.kneeBad < 3 && s.elbowBad < 3, `${name}: knees and elbows within their hinges (bad frames ${s.kneeBad}, ${s.elbowBad})`);
    check(s.rest >= 0 && s.rest < (o.restBy || 5), `${name}: comes to rest (asleep at ${s.rest.toFixed(2)} s)`);
    check(s.jitter < 0.02, `${name}: still once at rest (${s.jitter.toFixed(3)} m/s)`);
    if (o.slide !== undefined) check(s.slide < o.slide, `${name}: little sliding once down (${s.slide.toFixed(2)} m after first lying down, bar ${o.slide})`);
}

console.log('cases');
const flat = () => 0;
{
    const s = run(body(0, 0, 0, Math.PI / 2, { v: [2.5, 0.2, 0] }), 6, flat);
    bars('pushed over, dead', s, { slide: 1.0 });
}
{
    const H = 1.7, g = (x) => (x < 0 ? H : x < 3 ? H - 0.17 * (Math.floor(x / 0.3) + 1) : 0);
    // (alive: it writhes for a few seconds first, then its legs may slide down a step or two)
    const s = run(body(-0.3, H, 0, Math.PI / 2, { v: [2.4, 0.3, 0], tone: 1, alive: true, cause: 'shove' }), 11, g);
    bars('down a flight of stairs', s, { restBy: 10 });
}
{
    const tn = Math.tan(25 * Math.PI / 180), g = (x) => (x < -8 ? 8 * tn : x < 0 ? -x * tn : 0);
    const s = run(body(-5, 5 * tn, 0, Math.PI / 2, { v: [3, 0.3, 0] }), 7, g);
    bars('down a 25 degree slope', s, { restBy: 6.5 });
}
{
    // a kerb 14 cm high: thrown at it from the road
    const g = (x) => (x > 1.0 ? 0.14 : 0);
    const s = run(body(0, 0, 0, Math.PI / 2, { v: [4, 0.5, 0] }), 6, g);
    bars('over a kerb', s);
}
{
    const cols = [{ type: 0, x: 2.2, z: 0, hx: 0.5, hz: 3, y0: 0, y1: 3, alive: true }];
    const r = body(0, 0, 0, Math.PI / 2, { cause: 'explosion' });
    r.blast(-2.5, 0.3, 0, 52);
    const s = run(r, 7, flat, { cols });
    bars('blast into a wall', s, { wall: true, restBy: 6.5 });
    // a thin wall (a fence, 6 cm) at speed
    const thin = [{ type: 0, x: 1.6, z: 0, hx: 0.03, hz: 3, y0: 0, y1: 2.2, alive: true }];
    const r2 = body(0, 0, 0, Math.PI / 2, { v: [12, 2, 0] });
    const s2 = run(r2, 5, flat, { cols: thin });
    check(s2.wall < 0.03 && r2.p[0] < 1.6, `thrown at a thin fence at 12 m/s: stays on its side (hips at x ${r2.p[0].toFixed(2)}, fence at 1.6, deepest ${s2.wall.toFixed(3)})`);
}
{
    const g = (x) => (x > 0.5 && x < 8 ? -3 : 0), water = (x) => (x > 0.5 && x < 8 ? -0.3 : -100);
    const r = body(0, 0, 0, Math.PI / 2, { v: [3, 1.5, 0] });
    let depth = -9;
    const s = run(r, 9, g, { water, also: () => { depth = Math.max(depth, -r.p[1]); } });
    check(s.low > -0.01, `water: no point below the bottom (${s.low.toFixed(3)})`);
    check(r.p[1] > -1.2 && r.p[1] < 0.1, `water: floats near the surface at the end (hips ${r.p[1].toFixed(2)} m, surface -0.30)`);
    check(depth < 2.2, `water: sank no deeper than ${depth.toFixed(2)} m before coming up (slowly, held by drag)`);
}
// (round 28) bounds from accident reconstruction (Searle's formula, friction 0.66: 30 km/h 5.4-7.7 m, 50 km/h 14.9-21.4 m,
// 70 km/h 29.2-42 m).
// (round 30) Those figures are for a car braking from the moment of impact at about 0.7 g (the condition of the staged
// tests and case data behind them), so the first three cases brake so and are held to Searle's bounds exactly. The
// round 28 cases drove on for half a second at full speed before braking at 0.82 g: the body rode the bonnet 4-7 m
// further, which read as "too long at 30 and 50 km/h". They are kept as "late braking", with the upper bound raised by
// the half second's travel.
const searle = (kmh) => { const v = kmh / 3.6, s = v * v / (2 * 0.66 * 9.81); return [s, s * (1 + 0.66 * 0.66)]; };
for (const [name, prof, kmh, brakeAt, decel, lo, hi] of [
    ['car 30 km/h, braking at impact', SALOON, 30, 0, 6.9, ...searle(30)], ['car 50 km/h, braking at impact', SALOON, 50, 0, 6.9, ...searle(50)], ['car 70 km/h, braking at impact', SALOON, 70, 0, 6.9, ...searle(70)],
    ['car 30 km/h, braking late', SALOON, 30, 0.5, 8, searle(30)[0], searle(30)[1] + 0.5 * 30 / 3.6], ['car 50 km/h, braking late', SALOON, 50, 0.5, 8, searle(50)[0], searle(50)[1] + 0.5 * 50 / 3.6],
    ['car 70 km/h, braking late', SALOON, 70, 0.5, 8, searle(70)[0], searle(70)[1] + 0.5 * 70 / 3.6], ['van 50 km/h', VAN, 50, 0.5, 8, 10, 28]]) {
    const v = kmh / 3.6, c = carBox(prof, v, -2.3 - 0.3);
    c.brakeAt = brakeAt; c.decel = decel;
    const r = body(0, 0, 0, 0, { hitBy: c, cause: kmh > 50 ? 'car' : 'down', alive: kmh < 50, tone: kmh < 50 ? 1 : 0.1 });
    let onCar = false;
    const s = run(r, 8, flat, { cars: [c], also: () => { if (r.onCar !== undefined && r.onCar > 0.05) onCar = true; } });
    bars(name, s, { restBy: 7.5 });
    check(s.thrown > lo && s.thrown < hi, `${name}: thrown ${s.thrown.toFixed(1)} m (sensible: ${lo.toFixed(1)}-${hi.toFixed(1)} m)`);
    if (prof === SALOON && kmh > 50) check(onCar, `${name}: goes over the bonnet (touches the car after the bumper)`);
}
{
    // carried on a bonnet at 25 km/h, then the car brakes hard: the body slides off the front
    const c = carBox(SALOON, 25 / 3.6, 0);
    c.brakeAt = 1.2; c.decel = 9;
    const r = new Ragdoll(); r.brain = new RagBrain();
    // lying across the bonnet (a standing body turned onto its back, put down on it)
    const pts = standPoints(new Float32Array(48), 0, 0, 0, 0);
    for (let i = 0; i < 16; i++) { const y = pts[i * 3 + 1], z = pts[i * 3 + 2]; pts[i * 3 + 1] = 1.05 - z * 0.2; pts[i * 3 + 2] = -(y - 1.0) * 0.9; }
    for (let i = 0; i < 16; i++) { const x = pts[i * 3], z = pts[i * 3 + 2]; pts[i * 3] = c.x + 1.4 + z; pts[i * 3 + 2] = x; }
    r.startFrom(pts, c.vel.x, 0, 0, 0, {}, standPoints(new Float32Array(48), 0, 0, 0, 0));
    const s = run(r, 6, flat, { cars: [c] });
    check(s.low > -0.01, `bonnet: no point below the ground (${s.low.toFixed(3)})`);
    check(r.p[1] < 0.4 && r.p[0] > c.x + c.hl - 0.3, `bonnet: slid off the front onto the road when the car braked (hips ${r.p[1].toFixed(2)} m up, ${(r.p[0] - c.x - c.hl).toFixed(2)} m ahead of the bumper)`);
}
{
    // two bodies falling onto each other
    const a = body(-0.45, 0, 0, Math.PI / 2, { v: [2.4, 0.4, 0] }), b = body(0.45, 0, 0.1, -Math.PI / 2, { v: [-2.4, 0.4, 0] });
    let deep = 0;
    for (let f = 0; f < 360; f++) { a.step(DT, flat, [], {}); b.step(DT, flat, [], {}); const d = pairOut(a, b); if (d > 0.02 && b.sleeping) b.wake(); if (f > 30) deep = Math.max(deep, d); }
    // (pushed apart every frame: what is left inside each other just before)
    let worst = 0;
    for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) worst = Math.max(worst, 0.12 - Math.hypot(a.p[i * 3] - b.p[j * 3], a.p[i * 3 + 1] - b.p[j * 3 + 1], a.p[i * 3 + 2] - b.p[j * 3 + 2]));
    check(deep < 0.12 && worst < 0.08, `two bodies pile, not through each other (deepest overlap ${deep.toFixed(3)} m, at the end ${worst.toFixed(3)})`);
    check(a.sleeping && b.sleeping, 'two bodies: both come to rest');
}
{
    // a shove: steps before the fall; a leg shot: a stagger before the fall at least sometimes
    let stag = 0, shoveSteps = 0, legsDown = 0;
    for (let k = 0; k < 8; k++) {
        const s = body(0, 0, 0, Math.PI / 2, { v: [2.2, 0.1, 0], tone: 1, alive: true, cause: 'shove', seed: k * 3.1 });
        for (let f = 0; f < 120; f++) s.step(DT, flat, [], {});
        shoveSteps += s.brain.steps > 0 ? 1 : 0;
        const l = body(0, 0, 0, Math.PI / 2, { tone: 1, alive: false, cause: 'legs', seed: k * 1.7 });
        l.hit(0.05, 0.55, -0.1, 1, 0, 0, 25);
        let fellAt = -1;
        for (let f = 0; f < 300; f++) { l.step(DT, flat, [], {}); if (fellAt < 0 && l.p[1] < 0.5) fellAt = f * DT; }
        if (l.brain.steps > 0 && fellAt > 0.4) stag++;
        if (fellAt > 0) legsDown++;
    }
    check(shoveSteps >= 5, `shoved: steps to catch the fall (${shoveSteps} of 8)`);
    check(stag >= 3 && stag < 8, `shot in the leg: a stagger before the fall sometimes (${stag} of 8; never always)`);
    check(legsDown === 8, `shot in the leg: falls in the end (${legsDown} of 8)`);
}

console.log('the solver');
{
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let bad = 0, worst = 0;
    for (let k = 0; k < 40; k++) {
        const r = body(0, 0, 0, rnd() * 6.28, { v: [(rnd() - 0.3) * 12, rnd() * 5, (rnd() - 0.5) * 8] });
        for (let i = 0; i < 48; i++) r.o[i] += (rnd() - 0.5) * 0.04;
        const cols = rnd() < 0.5 ? [{ type: 0, x: 2.2, z: 0, hx: 0.5, hz: 3, y0: 0, y1: 3, alive: true }] : [];
        const E = () => { let e = 0; for (let i = 0; i < 16; i++) e += 0.5 * MASS[i] * (((r.p[i * 3] - r.o[i * 3]) ** 2 + (r.p[i * 3 + 1] - r.o[i * 3 + 1]) ** 2 + (r.p[i * 3 + 2] - r.o[i * 3 + 2]) ** 2) * 14400) + MASS[i] * 9.8 * r.p[i * 3 + 1]; return e; };
        r.step(DT, flat, [], { cols });
        const e0 = E(); let gain = 0;
        for (let f = 0; f < 420; f++) { r.step(DT, flat, [], { cols }); gain = Math.max(gain, E() - e0); }
        worst = Math.max(worst, gain);
        if (gain > 60 || !r.sleeping) bad++;
    }
    check(bad === 0, `forty random throws: none gains energy, all come to rest (${bad} bad, worst gain ${worst.toFixed(0)} J)`);
}
console.log('cost');
{
    const bodies = [];
    for (let k = 0; k < 10; k++) bodies.push(body(k * 1.5, 0, 0, k, { v: [1 + k * 0.3, 2, 0.5] }));
    const ground = (x, z) => 0.02 * Math.sin(x * 0.7) + 0.02 * Math.cos(z * 0.9);      // (not quite flat: the ground is asked for)
    // warm up, then measure 30 frames while all ten are still falling and tumbling
    for (let f = 0; f < 20; f++) for (const b of bodies) b.step(DT, ground, [], {});
    const t0 = performance.now();
    for (let f = 0; f < 30; f++) for (const b of bodies) b.step(DT, ground, [], {});
    const per = (performance.now() - t0) / 30 / 10;
    const one = bodies[0];
    for (let f = 0; f < 600; f++) one.step(DT, ground, [], {});
    const t1 = performance.now();
    for (let f = 0; f < 1000; f++) one.step(DT, ground, [], {});
    const asleep = (performance.now() - t1) / 1000;
    console.log(`  awake body: ${per.toFixed(3)} ms a frame (ten together ${(per * 10).toFixed(2)} ms); asleep: ${(asleep * 1000).toFixed(2)} us (asleep ${one.sleeping})`);
    check(per < 0.25, `one awake body under 0.25 ms a frame on this machine (${per.toFixed(3)} ms)`);
    check(one.sleeping && asleep < 0.002, `a body asleep costs nothing (${(asleep * 1000).toFixed(2)} us)`);
}

if (fails.length) { console.log(`\n${fails.length} failure(s)`); process.exit(1); }
console.log('\nall ragdoll physics checks passed');
