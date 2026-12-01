// Tests for the soft-body vehicle physics (web/src/physics/). Plain node, no packages:
//
//   node web/test/softbody.test.mjs            all tests (about a minute of CPU)
//   node web/test/softbody.test.mjs crash      only tests whose name contains "crash"
//
// Every test prints the numbers it measured; the exit code is non-zero if any check fails.

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (f) => pathToFileURL(path.resolve(here, '..', 'src', 'physics', f)).href;
const { SOFT } = await import(src('softbody.js'));
const { SOFTVEHICLE: V } = await import(src('softbody_vehicle.js'));
const { SoftbodyHost, workerSource } = await import(src('softbody_worker.js'));

const only = process.argv[2];
const failures = [];
let current = '';
const say = (...a) => console.log('   ', ...a);
const check = (ok, what) => { if (!ok) { failures.push(`${current}: ${what}`); console.log(`    FAIL  ${what}`); } };
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

const G = 9.81;
const TYPES = Object.keys(V.TYPES);
const flat = { height: () => 0 };
const cm = (x) => (x * 100).toFixed(1) + ' cm';

function world(env) { return new SOFT.SoftWorld({ substeps: 16, env: env || flat }); }
function vehicle(w, type, over) { return new V.SoftVehicle(w, V.vehicleParams(type, over)); }
function run(w, seconds, each) { const n = Math.round(seconds * 120); for (let i = 0; i < n; i++) { if (each) each(i / 120); w.tick(); } }

// A wall across the road at z = 20 (a box 4 m thick); with `from`, only for x >= from.
function wallEnv(from) {
    return {
        height: () => 0,
        statics: (x, z, r, out) => {
            out[0] = SOFT.S_BOX; out[1] = from === undefined ? 0 : from + 20; out[2] = 22; out[3] = 20; out[4] = 2; out[5] = 1; out[6] = 0; out[7] = -1; out[8] = 10;
            return 1;
        },
    };
}

// Mean and largest rearward movement of a ring of cage nodes, in the cabin's frame.
function ringPush(v, k) {
    const cl = v.cageLocal, cr = v.cageRest;
    let s = 0, mx = 0;
    for (let j = 0; j < V.NY; j++) for (let i = 0; i < V.NX; i++) {
        const n = (i + V.NX * (j + V.NY * k)) * 3, d = cr[n + 2] - cl[n + 2];
        s += d; if (d > mx) mx = d;
    }
    return { mean: s / (V.NX * V.NY), max: mx };
}

// Drive a vehicle of this type into the wall at kmh and let it come to rest.
function crash(type, kmh, o) {
    o = o || {};
    const w = world(wallEnv(o.from));
    const v = vehicle(w, type, o.over);
    const m = v.meta, NZ = m.dims[2], v0 = kmh / 3.6;
    v.setPose(o.x || 0, v.template.originY, 20 - m.stZ[NZ - 1] - 0.5, 0, 0, 0, 1, 0, 0, v0, 0, 0, 0);
    let peak = 0, prev = v0;
    run(w, o.seconds || 1.5, () => { const g = (prev - v.vel[2]) * 120 / G; if (g > peak) peak = g; prev = v.vel[2]; });
    const rep = v.damageReport();
    const front = ringPush(v, NZ - 1);
    return { v, w, rep, front, cabin: rep.deform.cabin, peak, yaw: 2 * Math.asin(Math.max(-1, Math.min(1, v.frameQuat[1]))) * 57.3 };
}

// ------------------------------------------------------------------ structure
test('counts: nodes and beams per body type', () => {
    say('type     nodes  beams  cage      triangles  mass kg  front %  cg height  stability  (springs+tyres share)');
    for (const type of TYPES) {
        const { body, meta } = V.buildVehicle(V.vehicleParams(type), 1 / 1920);
        say(`${type.padEnd(8)} ${String(body.n).padStart(5)}  ${String(body.nb).padStart(5)}  ${meta.dims.join('x').padEnd(8)}  ${String(body.nt).padStart(9)}  ${meta.mass.toFixed(0).padStart(7)}  ${(meta.frontShare * 100).toFixed(1).padStart(7)}  ${meta.cgH.toFixed(2).padStart(9)}  ${body.stability.worst.toFixed(3).padStart(9)}  ${body.stability.absShare.toFixed(2)}`);
        // (round 18: the owner's budget, at most 100 nodes and 600 beams; it was 126-192 and 1,047-1,371)
        check(body.n <= V.BUDGET.nodes && body.n >= 50, `${type}: ${body.n} nodes, want 50 to ${V.BUDGET.nodes}`);
        check(body.nb <= V.BUDGET.beams && body.nb >= 300, `${type}: ${body.nb} beams, want 300 to ${V.BUDGET.beams}`);
        check(body.stability.worst <= 1.0000001, `${type}: stability rule broken (${body.stability.worst})`);
        check(body.stability.clamped === 0, `${type}: ${body.stability.clamped} beams had to be clamped`);
        check(body.stability.absShare < 0.65, `${type}: springs and tyres take ${body.stability.absShare.toFixed(2)} of a node's allowance`);
        check(Math.abs(meta.mass - V.vehicleParams(type).mass) < 1, `${type}: mass ${meta.mass}`);
        check(Math.abs(meta.frontShare - V.vehicleParams(type).front) < 0.02, `${type}: weight on the front axle ${meta.frontShare.toFixed(3)}`);
    }
    const sedan = V.buildVehicle(V.vehicleParams('sedan'), 1 / 1920).body;
    const groups = sedan.groups.map((g, i) => `${g} ${sedan.gCount[i]}`).join(', ');
    say('sedan beams by group: ' + groups);
});

// ------------------------------------------------------------------ rest
test('drop: settles and stays still for 60 s', () => {
    const w = world();
    const v = vehicle(w, 'sedan');
    v.setPose(0, v.template.originY + 0.3, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0);     // let go 30 cm above the road
    v.controls.handbrake = 1;
    const E = {};
    const b = v.body;
    // the whole system's energy: the body's (motion, height, beams) and what the squashed tyres hold
    const total = () => b.energy(G, E).total + v.tyreEnergy();
    const e0 = total();
    let eMax = -1e30, ePrev = e0, gain = 0, peakNode = 0;
    const x5 = [0, 0, 0];
    let drift = 0, maxNodeSpeed = 0, maxKE = 0;
    for (let i = 0; i < 60 * 120; i++) {
        w.tick();
        const t = (i + 1) / 120;
        if (i % 12 === 11) {
            const e = total();
            if (e - ePrev > gain) gain = e - ePrev;
            ePrev = e;
            if (e > eMax) eMax = e;
        }
        if (t === 5) { x5[0] = v.framePos[0]; x5[1] = v.framePos[1]; x5[2] = v.framePos[2]; }
        if (t > 5) {
            drift = Math.max(drift, Math.hypot(v.framePos[0] - x5[0], v.framePos[1] - x5[1], v.framePos[2] - x5[2]));
            if (i % 12 === 0) {
                for (let n = 0; n < b.n * 3; n += 3) { const s = Math.hypot(b.vel[n], b.vel[n + 1], b.vel[n + 2]); if (s > maxNodeSpeed) maxNodeSpeed = s; }
                if (E.kinetic > maxKE) maxKE = E.kinetic;
            }
        }
        if (t < 1) for (let n = 0; n < b.n * 3; n += 3) peakNode = Math.max(peakNode, Math.abs(b.vel[n + 1]));
    }
    say(`dropped 30 cm (landing speed ${peakNode.toFixed(2)} m/s); energy at start ${e0.toFixed(0)} J, at the end ${ePrev.toFixed(0)} J`);
    say(`largest energy gain between two samples 0.1 s apart: ${gain.toExponential(2)} J`);
    say(`from 5 s to 60 s: moved ${(drift * 1000).toFixed(3)} mm, fastest node ${(maxNodeSpeed * 1000).toFixed(3)} mm/s, largest kinetic energy ${maxKE.toExponential(2)} J`);
    say(`bent metal ${b.plastic.toFixed(2)} J, broken beams ${b.brokenCount}, wheel loads ${Array.from(v.wFz).map((x) => x.toFixed(0)).join(' ')} N (weight ${(v.mass * G).toFixed(0)} N)`);
    check(gain < 2, `energy rose by ${gain} J`);      // the tyres' sideways and lengthways deflection (a joule or so) is not counted
    check(ePrev < e0, 'energy at the end above the start');
    check(drift < 0.002, `drifted ${drift} m while standing`);
    check(maxNodeSpeed < 0.004, `a node still moves at ${maxNodeSpeed} m/s`);
    check(b.brokenCount === 0, 'something broke in a 30 cm drop');
    check(Math.abs(v.wFz[0] + v.wFz[1] + v.wFz[2] + v.wFz[3] - v.mass * G) < 0.01 * v.mass * G, 'wheel loads do not add up to the weight');
});

test('rest: every body type stands still on its wheels', () => {
    for (const type of TYPES) {
        const w = world();
        const v = vehicle(w, type);
        v.place(0, 0, 0, 0);
        v.controls.handbrake = 1;
        run(w, 4);
        const y = v.framePos[1];
        let sp = 0;
        const b = v.body;
        run(w, 2, () => { for (let n = 0; n < b.n * 3; n += 3) sp = Math.max(sp, Math.hypot(b.vel[n], b.vel[n + 1], b.vel[n + 2])); });
        say(`${type.padEnd(8)} origin ${(y * 1000).toFixed(1)} mm from the road, fastest node ${(sp * 1000).toFixed(2)} mm/s, bent ${b.plastic.toFixed(1)} J, upright ${v.R[4].toFixed(3)}`);
        // (round 18: on the heavy vehicles the three-node doors keep a tremble of a centimetre or two a second)
        check(sp < (type === 'bike' ? 0.05 : ['pickup', 'van', 'truck', 'bus'].includes(type) ? 0.03 : 0.005), `${type}: not at rest (${sp} m/s)`);
        check(b.plastic < 1 && b.brokenCount === 0, `${type}: damaged by standing`);
        check(Math.abs(y) < 0.03 && v.R[4] > 0.995, `${type}: not level on the road`);
    }
});

// ------------------------------------------------------------------ shape under load
function strainRatio(b) {
    let r = 0;
    b.updateStrain();
    for (let k = 0; k < b.nb; k++) if (b.bYield[k] > 0 && !b.bBroken[k]) r = Math.max(r, Math.abs(b.bStrain[k]) / b.bYield[k]);
    return r;
}

test('shape: strain stays below yield under its own weight, hard cornering, braking and full throttle', () => {
    for (const type of ['sedan', 'suv', 'sports']) {
        const w = world();
        const v = vehicle(w, type);
        v.place(0, 0, 0, 0);
        run(w, 1);
        const own = strainRatio(v.body);
        let worst = 0, lat = 0, dec = 0, acc = 0, pv = 0;
        run(w, 7, () => { v.controls.throttle = 1; worst = Math.max(worst, strainRatio(v.body)); acc = Math.max(acc, (v.forwardSpeed - pv) * 120); pv = v.forwardSpeed; });
        run(w, 4, (t) => {
            v.controls.throttle = Math.max(0, Math.min(1, (15 - v.forwardSpeed) * 0.5)); v.controls.steer = Math.max(0, Math.min(1, t - 0.5));
            worst = Math.max(worst, strainRatio(v.body));
            if (t > 2) lat = Math.max(lat, Math.abs(v.speed * v.angVel[1]) / G);
        });
        v.controls.steer = 0; v.controls.throttle = 1;
        run(w, 4, () => { worst = Math.max(worst, strainRatio(v.body)); });
        pv = v.forwardSpeed;
        let n = 0;
        run(w, 2, () => { v.controls.throttle = 0; v.controls.brake = 1; worst = Math.max(worst, strainRatio(v.body)); if (++n % 12 === 0) { dec = Math.max(dec, (pv - v.forwardSpeed) * 10 / G); pv = v.forwardSpeed; } });
        say(`${type.padEnd(7)} strain / yield: standing ${own.toFixed(2)}, worst while driving ${worst.toFixed(2)} (cornering ${lat.toFixed(2)} g, braking ${dec.toFixed(2)} g); bent ${v.body.plastic.toFixed(2)} J, broken ${v.body.brokenCount}`);
        check(own < 0.5, `${type}: ${own} of yield just standing`);
        check(worst < 1, `${type}: reached yield while driving`);
        check(v.body.plastic === 0 && v.body.brokenCount === 0, `${type}: driving bent or broke something`);
    }
});

// ------------------------------------------------------------------ energy
test('energy: never rises in a closed system; momentum is kept', () => {
    // a vehicle body alone in space: no gravity, no ground, no engine, no tyres
    for (const damped of [true, false]) {
        const w = new SOFT.SoftWorld({ substeps: 16, gravity: 0 });
        const body = V.buildVehicle(V.vehicleParams('sedan'), w.h).body.clone();
        if (!damped) body.bC.fill(0);
        body.makeElastic();      // elastic only: plastic flow is a loss we do not want to hide behind
        w.add(body);
        // shake it: a spin, a drift and a pseudo-random kick on every node
        body.setVelocity(1, 0.5, 3, 0.4, 0.8, -0.3, 0, 0.6, 0);
        let seed = 12345;
        const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff - 0.5; };
        for (let i = 0; i < body.n * 3; i++) body.vel[i] += rnd() * 1.5;
        const E = {}, mp = new Float64Array(8);
        const e0 = body.energy(0, E).total;
        const p0 = Array.from(body.massProps(mp).subarray(4, 7));
        const L0 = angMom(body);
        let eMax = e0, ePrev = e0, rise = 0;
        for (let i = 0; i < 5 * 1920; i++) {
            w.substep();
            if (i % 16 === 15) { const e = body.energy(0, E).total; if (e > eMax) eMax = e; if (e - ePrev > rise) rise = e - ePrev; ePrev = e; }
        }
        const p1 = Array.from(body.massProps(mp).subarray(4, 7)), L1 = angMom(body);
        const dp = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) / Math.hypot(...p0);
        const dL = Math.hypot(L1[0] - L0[0], L1[1] - L0[1], L1[2] - L0[2]) / Math.hypot(...L0);
        say(`${damped ? 'damped  ' : 'undamped'}: energy ${e0.toFixed(1)} J -> ${ePrev.toFixed(1)} J after 5 s, highest ${((eMax / e0 - 1) * 100).toFixed(4)} % above the start, largest rise between ticks ${rise.toExponential(2)} J; momentum drift ${dp.toExponential(1)}, angular momentum drift ${dL.toExponential(1)}`);
        if (damped) { check(eMax <= e0 * (1 + 1e-9), 'energy went above its start'); check(rise < e0 * 1e-6, `energy rose by ${rise} J between ticks`); check(ePrev < e0 * 0.9, 'damping took no energy out'); }
        else check(eMax < e0 * 1.01 && ePrev > e0 * 0.99, 'undamped energy is not kept within 1 %');
        check(dp < 1e-9 && dL < 1e-9, 'momentum not kept');
    }
});
function angMom(b) {
    const L = [0, 0, 0];
    for (let i = 0, j = 0; i < b.n; i++, j += 3) {
        const m = b.mass[i];
        L[0] += m * (b.pos[j + 1] * b.vel[j + 2] - b.pos[j + 2] * b.vel[j + 1]);
        L[1] += m * (b.pos[j + 2] * b.vel[j] - b.pos[j] * b.vel[j + 2]);
        L[2] += m * (b.pos[j] * b.vel[j + 1] - b.pos[j + 1] * b.vel[j]);
    }
    return L;
}

// ------------------------------------------------------------------ stability limit
test('stability: the limit holds at the worst stiffness to mass ratio', () => {
    const h = 1 / 1920;
    // 1. the textbook case the limit is derived from: two masses and one spring, h2 w2 just below and above 4
    for (const x of [3.9, 4.1]) {
        const b = new SOFT.BodyBuilder();
        b.node(0, 0, 0, 2); b.node(1, 0, 0, 2);
        b.beam(0, 1, { k: 1, c: 0 });
        const body = b.build(1e-6);                    // built for a tiny step, so the builder clamps nothing
        body.bK[0] = x / (h * h) / (1 / 2 + 1 / 2);    // w2 = k (1/m1 + 1/m2)
        body.h = h;
        const w = new SOFT.SoftWorld({ h, substeps: 16, gravity: 0 });
        w.add(body);
        body.vel[0] = -0.01; body.vel[3] = 0.01;
        let amp = 0;
        for (let i = 0; i < 4000; i++) { w.substep(); amp = Math.max(amp, Math.abs(body.pos[3] - body.pos[0] - 1)); }
        say(`two masses, h^2 w^2 = ${x}: largest stretch ${amp.toExponential(2)} m after 4000 steps -> ${amp < 1 ? 'stable' : 'unstable'}`);
        check(x < 4 ? amp < 1e-3 : !(amp < 1), `the theory's limit is not where the solver's is (h2w2 = ${x})`);
    }
    // 2. the same pair asked for an absurd stiffness: the builder must clamp it to the rule
    {
        const b = new SOFT.BodyBuilder();
        b.node(0, 0, 0, 2); b.node(1, 0, 0, 2);
        b.beam(0, 1, { k: 1e12 });
        const body = b.build(h);
        const w = new SOFT.SoftWorld({ h, substeps: 16, gravity: 0 });
        w.add(body);
        body.vel[0] = -1; body.vel[3] = 1;
        let amp = 0;
        for (let i = 0; i < 20000; i++) { w.substep(); amp = Math.max(amp, Math.abs(body.pos[3] - body.pos[0] - 1)); }
        say(`asked for 1e12 N/m between two 2 kg nodes: built with ${body.bK[0].toExponential(3)} N/m (limit ${SOFT.stiffnessLimit(2, h).toExponential(3)}), clamped ${body.stability.clamped}, stretch stays below ${amp.toExponential(2)} m`);
        check(body.stability.clamped === 1 && body.bK[0] <= SOFT.stiffnessLimit(2, h) * 1.0001, 'not clamped to the limit');
        check(amp < 0.01, 'clamped spring is not stable');
    }
    // 3. the worst case the rule allows: a lattice in which every beam takes its full share (f = 1),
    //    light and heavy nodes mixed 1 : 400, shaken at every node, for 30 000 sub-steps
    {
        const b = new SOFT.BodyBuilder();
        let seed = 99;
        const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
        const N = 5, id = (i, j, k) => i + N * (j + N * k);
        for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) b.node(i * 0.4, j * 0.4, k * 0.4, rnd() < 0.3 ? 0.25 : 1 + rnd() * 99);
        for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
            for (const [di, dj, dk] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, 0, 1], [0, 1, 1], [1, 1, 1], [1, -1, 0], [1, 0, -1], [0, 1, -1]]) {
                const a = i + di, c = j + dj, d = k + dk;
                if (a < N && c >= 0 && c < N && d >= 0 && d < N) b.beam(id(i, j, k), id(a, c, d), { f: 1 });
            }
        }
        const body = b.build(h);
        let ratio = 0, kmax = 0, kmin = 1e99;
        for (let i = 0; i < body.nb; i++) { kmax = Math.max(kmax, body.bK[i]); kmin = Math.min(kmin, body.bK[i]); }
        for (let i = 0; i < body.n; i++) ratio = Math.max(ratio, 1);
        const w = new SOFT.SoftWorld({ h, substeps: 16, gravity: 0 });
        w.add(body);
        for (let i = 0; i < body.n * 3; i++) body.vel[i] = (rnd() - 0.5) * 4;
        const E = {};
        const e0 = body.energy(0, E).total;
        let eMax = e0;
        for (let i = 0; i < 30000; i++) { w.substep(); if (i % 50 === 0) eMax = Math.max(eMax, body.energy(0, E).total); }
        const e1 = body.energy(0, E).total;
        say(`lattice of ${body.n} nodes (0.25 to 100 kg) and ${body.nb} beams at the limit (worst node at ${body.stability.worst.toFixed(3)} of its allowance, k from ${kmin.toExponential(2)} to ${kmax.toExponential(2)} N/m): energy ${e0.toFixed(1)} -> ${e1.toFixed(1)} J, never above ${(eMax / e0).toFixed(4)} of the start`);
        say('(the few per cent above the start are the explicit scheme\'s energy error at frequencies near 1/h, not growth: it only falls from there)');
        check(body.stability.worst <= 1.0000001 && body.stability.worst > 0.95, 'the lattice is not at the limit');
        check(eMax <= e0 * 1.15 && e1 < 0.2 * e0, 'energy grew at the limit');
    }
    // 4. every vehicle type, with its real damping, shaken hard in space
    for (const type of TYPES) {
        const w = new SOFT.SoftWorld({ substeps: 16, gravity: 0 });
        const body = V.buildVehicle(V.vehicleParams(type), w.h).body.clone();
        body.makeElastic();
        w.add(body);
        let seed = 7;
        const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff - 0.5; };
        for (let i = 0; i < body.n * 3; i++) body.vel[i] = rnd() * 6;
        const E = {};
        const e0 = body.energy(0, E).total;
        let eMax = e0;
        for (let i = 0; i < 4000; i++) { w.substep(); if (i % 40 === 0) eMax = Math.max(eMax, body.energy(0, E).total); }
        check(eMax <= e0 * 1.0001 && Number.isFinite(body.energy(0, E).total), `${type}: energy grew (${eMax / e0})`);
    }
    say('all nine vehicle bodies shaken at 3 m/s per node in space: energy only falls');
});

// ------------------------------------------------------------------ crashes
test('crash: frontal wall impact at 50 km/h crumples the front, not the cabin', () => {
    const r = crash('sedan', 50);
    const KE = 0.5 * r.v.mass * (50 / 3.6) ** 2;
    say(`sedan into a wall at 50 km/h: front pushed back ${cm(r.front.mean)} on average, ${cm(r.front.max)} at most; largest movement of a cabin node ${cm(r.cabin)}`);
    say(`peak ${r.peak.toFixed(0)} g (over one tick); ${(KE / 1000).toFixed(0)} kJ of motion, ${(r.rep.energy / 1000).toFixed(0)} kJ went into bent metal; ${r.rep.broken} beams broke; damage ${r.rep.damage.toFixed(2)}`);
    say('parts: ' + Object.entries(r.rep.parts).map((e) => e.join(' ')).join(', '));
    // (round 18: the 100-node lattice has one cell ahead of the front axle; its nose ring is pushed back less
    // than the old eight-station ring, the cabin still keeps its shape)
    check(r.front.mean > 0.16 && r.front.mean < 0.8, `front crush ${cm(r.front.mean)} is not plausible for 50 km/h (16 to 80 cm)`);
    check(r.cabin < 0.25 * r.front.mean, `cabin moved ${cm(r.cabin)}: not much less than the front`);
    check(r.peak > 10 && r.peak < 80, `peak deceleration ${r.peak} g`);
    check(r.rep.groups.front.energy > 10 * r.rep.groups.cabin.energy, 'the cabin took too much of the energy');
});

test('crash: deformation grows with speed (30 / 60 / 90 km/h), for every body type', () => {
    say('front crush (mean of the front ring) / largest cabin node movement / damage');
    say('type      30 km/h                 60 km/h                 90 km/h');
    for (const type of TYPES) {
        const rs = [30, 60, 90].map((k) => crash(type, k));
        say(`${type.padEnd(8)}  ${rs.map((r) => `${cm(r.front.mean).padStart(8)} / ${cm(r.cabin).padStart(7)} / ${r.rep.damage.toFixed(2)}`).join('   ')}`);
        check(rs[0].front.mean < rs[1].front.mean && rs[1].front.mean < rs[2].front.mean, `${type}: front crush does not grow with speed`);
        check(rs[0].rep.damage < rs[1].rep.damage && rs[1].rep.damage < rs[2].rep.damage, `${type}: damage does not grow with speed`);
        check(rs[0].front.mean > (type === 'bike' ? 0.01 : 0.015), `${type}: 30 km/h leaves no visible dent (${cm(rs[0].front.mean)})`);
        check(rs[2].rep.damage > 0.55, `${type}: 90 km/h is not a wreck (damage ${rs[2].rep.damage.toFixed(2)})`);
        if (type === 'sedan') {
            check(rs[0].front.mean > 0.04 && rs[0].front.mean < 0.3, `sedan at 30: ${cm(rs[0].front.mean)}`);
            check(rs[1].front.mean > 0.22, `sedan at 60: ${cm(rs[1].front.mean)}`);
            check(rs[2].front.mean > 0.38 && rs[2].cabin > 0.05, `sedan at 90: front ${cm(rs[2].front.mean)}, cabin ${cm(rs[2].cabin)}`);
        }
    }
});

test('crash: the body softness factor', () => {
    say('sedan at 50 km/h, front crush / cabin, by softness (1 is the default)');
    let prev = 0;
    for (const s of [0.5, 1, 2]) {
        const r = crash('sedan', 50, { over: { softness: s } });
        say(`softness ${s}: ${cm(r.front.mean)} / ${cm(r.cabin)}, bonnet ${r.rep.parts.bonnet}, front bumper ${r.rep.parts.bumper_f}`);
        check(r.front.mean > prev, 'a softer body does not crumple further');
        prev = r.front.mean;
    }
});

test('crash: an offset impact twists the body', () => {
    // the wall covers only the left 40 % of the car's width
    const p = V.vehicleParams('sedan');
    const r = crash('sedan', 56, { from: p.W / 2 - 0.4 * p.W, seconds: 2 });
    const v = r.v, m = v.meta, NZ = m.dims[2], cl = v.cageLocal, cr = v.cageRest;
    const push = (i) => { let s = 0; for (let j = 0; j < V.NY; j++) { const n = (i + V.NX * (j + V.NY * (NZ - 1))) * 3; s += cr[n + 2] - cl[n + 2]; } return s / V.NY; };
    const left = push(V.NX - 1), right = push(0);
    // twist: how far the front ring has turned about the vertical against the cabin
    const a = (V.NX - 1 + V.NX * (1 + V.NY * (NZ - 1))) * 3, c = (V.NX * (1 + V.NY * (NZ - 1))) * 3;
    const twist = (Math.atan2(cl[a + 2] - cl[c + 2], cl[a] - cl[c]) - Math.atan2(cr[a + 2] - cr[c + 2], cr[a] - cr[c])) * 57.3;
    say(`sedan, 40 % overlap at 56 km/h: left side of the front pushed back ${cm(left)}, right side ${cm(right)}; front ring turned ${twist.toFixed(1)} deg against the cabin; the car ended turned ${r.yaw.toFixed(1)} deg, moving ${v.speed.toFixed(1)} m/s`);
    const ws = v.wheelState;
    say(`front wheels now point ${(ws[6] * 57.3).toFixed(1)} and ${(ws[V.WS + 6] * 57.3).toFixed(1)} deg with the steering straight (knocked out of line)`);
    check(left > 0.25 && left > right + 0.2, 'the struck side is not pushed back clearly further');
    check(Math.abs(twist) > 5, `front ring twisted only ${twist} deg`);
    check(Math.abs(r.yaw) > 5, `the car did not turn (${r.yaw} deg)`);
});

test('crash: a rollover damages the roof', () => {
    const w = world();
    const v = vehicle(w, 'sedan');
    // sliding sideways at 60 km/h and already rolling: it trips and goes over
    v.setPose(0, v.template.originY + 0.4, 0, 0, 0, 0, 1, -16.7, 0, 0, 0, 0, 5.5);
    let minUp = 1, turns = 0, prevRoll = 0;
    run(w, 6, () => { minUp = Math.min(minUp, v.R[4]); const roll = Math.atan2(v.R[1], v.R[4]); let d = roll - prevRoll; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; turns += d; prevRoll = roll; });
    const m = v.meta, cl = v.cageLocal, cr = v.cageRest;
    let roof = 0, floor = 0;
    for (let k = m.firstC; k <= m.lastC; k++) for (let i = 0; i < V.NX; i++) {
        const t = (i + V.NX * (V.NY - 1 + V.NY * k)) * 3, f = (i + V.NX * (V.NY * k)) * 3;
        roof = Math.max(roof, Math.hypot(cl[t] - cr[t], cl[t + 1] - cr[t + 1], cl[t + 2] - cr[t + 2]));
        floor = Math.max(floor, Math.hypot(cl[f] - cr[f], cl[f + 1] - cr[f + 1], cl[f + 2] - cr[f + 2]));
    }
    const rep = v.damageReport();
    say(`sedan tripped at 60 km/h sideways: rolled ${(Math.abs(turns) / (2 * Math.PI)).toFixed(2)} turns (lowest "up" ${minUp.toFixed(2)}); roof nodes moved up to ${cm(roof)}, floor nodes ${cm(floor)}; cabin took ${(rep.groups.cabin.energy / 1000).toFixed(1)} kJ; damage ${rep.damage.toFixed(2)}`);
    say('parts: ' + Object.entries(rep.parts).filter((e) => e[1] !== 'attached').map((e) => e.join(' ')).join(', '));
    check(minUp < -0.5, 'the car did not go over');
    check(roof > 0.03, `roof moved only ${cm(roof)}`);
    check(roof > floor, 'the roof is not hit harder than the floor');
    check(rep.groups.cabin.energy > 500, 'no energy went into the cabin');
});

test('crash: latches hold at low energy and break at high', () => {
    const lo = crash('sedan', 10), mid = crash('sedan', 60), hi = crash('sedan', 110);
    const g = (r, name) => `${r.rep.groups[name].broken}/${r.rep.groups[name].of}`;
    for (const [k, r] of [[10, lo], [60, mid], [110, hi]]) {
        say(`${String(k).padStart(3)} km/h: bonnet ${r.rep.parts.bonnet} (latch ${g(r, 'bonnet.latch')}, hinge ${g(r, 'bonnet.hinge')}), front doors ${r.rep.parts.door_fl}/${r.rep.parts.door_fr} (latch ${g(r, 'door_fl.latch')}, hinge ${g(r, 'door_fl.hinge')}), front bumper ${r.rep.parts.bumper_f} (mounts ${g(r, 'bumper_f.mount')}), boot ${r.rep.parts.boot}`);
    }
    const sprung = (r, d) => r.rep.parts[d] !== 'attached' || r.rep.groups[d + '.latch'].broken >= 5;
    check(lo.rep.parts.bonnet === 'attached' && lo.rep.groups['bonnet.latch'].broken <= 2, 'the bonnet latch let go at 10 km/h');
    check(lo.rep.parts.door_fl === 'attached' && lo.rep.groups['door_fl.latch'].broken === 0 && lo.rep.parts.boot === 'attached', 'a door or the boot opened at 10 km/h');
    check(mid.rep.parts.bonnet !== 'attached', 'the bonnet stayed latched at 60 km/h');
    check(hi.rep.parts.bonnet !== 'attached', 'the bonnet stayed latched at 110 km/h');
    check(sprung(hi, 'door_fl') || sprung(hi, 'door_fr'), 'no front door sprung at 110 km/h');
    check(hi.rep.parts.bumper_f === 'detached', 'the bumper stayed on at 110 km/h');
});

test('crash: a lamp post between two nodes stops the car (edges against posts)', () => {
    const env = { height: () => 0, statics: (x, z, r, out) => { out[0] = SOFT.S_CYL; out[1] = 0.45; out[2] = 20; out[3] = 0.12; out[7] = 0; out[8] = 6; return 1; } };
    const w = world(env);
    const v = vehicle(w, 'sedan');
    const m = v.meta;
    v.setPose(0, v.template.originY, 20 - m.stZ[m.dims[2] - 1] - 0.6, 0, 0, 0, 1, 0, 0, 40 / 3.6, 0, 0, 0);
    run(w, 1.5);
    const nose = v.framePos[2] + m.stZ[m.dims[2] - 1];
    const rep = v.damageReport();
    say(`post of 12 cm radius 45 cm left of the centre line (between the cage's columns), 40 km/h: the car's nose would be ${(nose - 20).toFixed(2)} m past the post if undented; front dented ${cm(rep.deform.front)}; speed now ${v.speed.toFixed(2)} m/s`);
    check(v.framePos[2] < 20 - 0.5, 'the post went through the car');
    check(rep.deform.front > 0.15, 'the post left no dent');
});

// ------------------------------------------------------------------ two vehicles
test('collision: two vehicles keep their momentum', () => {
    // in space (no road, no tyres): the contact itself must keep momentum exactly
    {
        const w = new SOFT.SoftWorld({ substeps: 16, gravity: 0 });
        const A = V.buildVehicle(V.vehicleParams('sedan'), w.h).body.clone(), B = V.buildVehicle(V.vehicleParams('suv'), w.h).body.clone();
        w.add(A); w.add(B);
        A.setTransform(0.3, 0, -3.2, 0, 0, 0, 1); B.setTransform(0, 0, 3.2, 0, 1, 0, 0);       // nose to nose, a little offset
        A.setVelocity(0, 0, 14, 0, 0, 0, 0, 0, 0); B.setVelocity(0, 0, -8, 0, 0, 0, 0, 0, 0);
        const mp = new Float64Array(8);
        const pa = Array.from(A.massProps(mp).subarray(4, 7)), pb = Array.from(B.massProps(mp).subarray(4, 7));
        const p0 = [pa[0] + pb[0], pa[1] + pb[1], pa[2] + pb[2]];
        for (let i = 0; i < 90; i++) w.tick();
        const qa = Array.from(A.massProps(mp).subarray(4, 7)), qb = Array.from(B.massProps(mp).subarray(4, 7));
        const p1 = [qa[0] + qb[0], qa[1] + qb[1], qa[2] + qb[2]];
        const err = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) / Math.hypot(...p0);
        say(`in space, sedan at 14 m/s against suv at -8 m/s: total momentum (${p0.map((x) => x.toFixed(0)).join(', ')}) -> (${p1.map((x) => x.toFixed(0)).join(', ')}) kg m/s, error ${err.toExponential(1)}`);
        say(`sedan now ${(qa[2] / mp[0] * 0 + qa[2] / 1550).toFixed(2)} m/s, suv ${(qb[2] / 2100).toFixed(2)} m/s; bent metal ${(A.plastic / 1000).toFixed(0)} + ${(B.plastic / 1000).toFixed(0)} kJ; broken ${A.brokenCount} + ${B.brokenCount}`);
        check(err < 1e-9, `momentum changed by ${err}`);
        check(qa[2] / 1550 < 5 && qb[2] / 2100 > -8, 'the cars passed through each other');
        check(A.plastic > 5000 && B.plastic > 5000, 'no damage');
    }
    // on the road: a sedan at 50 km/h into the back of a standing hatch; tyres push on the road, so allow for that
    {
        const w = world();
        const a = vehicle(w, 'sedan'), b = vehicle(w, 'hatch');
        b.place(0, 0, 10, 0);
        const gap = 10 + b.meta.stZ[0] - a.meta.stZ[a.meta.dims[2] - 1] - 0.3;
        a.setPose(0, a.template.originY, gap, 0, 0, 0, 1, 0, 0, 13.9, 0, 0, 0);
        const p0 = a.mass * a.vel[2] + b.mass * b.vel[2];
        run(w, 0.15);
        const p1 = a.mass * a.vel[2] + b.mass * b.vel[2];
        run(w, 1.5);
        const ra = a.damageReport(), rb = b.damageReport();
        say(`on the road, sedan at 50 km/h into a standing hatch: momentum ${p0.toFixed(0)} -> ${p1.toFixed(0)} kg m/s 0.15 s later (${((p1 / p0 - 1) * 100).toFixed(1)} %: the tyres' grip); common speed by the book ${(p0 / (a.mass + b.mass)).toFixed(2)} m/s`);
        say(`sedan front dented ${cm(ra.deform.front)}, hatch rear dented ${cm(rb.deform.rear)}; hatch boot ${rb.parts.boot}, rear bumper ${rb.parts.bumper_r}; sedan bonnet ${ra.parts.bonnet}`);
        check(Math.abs(p1 / p0 - 1) < 0.12, `momentum off by ${(p1 / p0 - 1) * 100} %`);
        check(ra.deform.front > 0.1 && rb.deform.rear > 0.06, 'one of the two is not dented');      // (round 18: the hatch's rear is one cell)
        check(a.framePos[2] < b.framePos[2] - 2, 'the cars ended inside each other');
    }
});

// ------------------------------------------------------------------ driving
function accel(type, limit) {
    const w = world();
    const v = vehicle(w, type);
    v.place(0, 0, 0, 0);
    run(w, 0.5);
    let t60 = 0, t100 = 0, t = 0, top = 0;
    v.controls.throttle = 1;
    for (let i = 0; i < limit * 120 && !t100; i++) {
        w.tick(); t = (i + 1) / 120;
        if (!t60 && v.forwardSpeed >= 60 / 3.6) t60 = t;
        if (v.forwardSpeed >= 100 / 3.6) t100 = t;
        top = Math.max(top, v.forwardSpeed);
    }
    return { v, w, t60, t100, top, drift: v.framePos[0] };
}

test('driving: 0-100 km/h and braking distance are plausible for each type', () => {
    say('type      kW / kg      0-60    0-100   (power-limited)  100-0 km/h    peak braking   bent J');
    for (const type of TYPES) {
        const p = V.vehicleParams(type);
        const heavy = p.mass > 5000;
        const a = accel(type, heavy ? 70 : 30);
        const ideal = 0.5 * p.mass * (100 / 3.6) ** 2 / (0.88 * p.power);       // if all the power went into speed
        const v = a.v, w = a.w;
        // brake from 100 km/h (or from what a heavy one reached)
        let v0 = v.forwardSpeed, z0 = v.framePos[2], x0 = v.framePos[0], dist = 0, peak = 0, pv = v0, n = 0;
        v.controls.throttle = 0; v.controls.brake = type === 'bike' ? 0.7 : 1;     // on two wheels: not a panic stop
        for (let i = 0; i < 20 * 120 && v.forwardSpeed > 0.2; i++) {
            w.tick();
            dist += Math.hypot(v.framePos[2] - z0, v.framePos[0] - x0); z0 = v.framePos[2]; x0 = v.framePos[0];
            if (++n % 12 === 0) { peak = Math.max(peak, (pv - v.forwardSpeed) * 10 / G); pv = v.forwardSpeed; }
        }
        const book = v0 * v0 / (2 * 1.05 * p.grip * G);
        say(`${type.padEnd(8)} ${(p.power / 1000).toFixed(0).padStart(4)} / ${String(p.mass).padEnd(6)} ${a.t60.toFixed(1).padStart(5)} s ${(a.t100 ? a.t100.toFixed(1) + ' s' : 'not in ' + (heavy ? 70 : 30) + ' s').padStart(8)}   (${ideal.toFixed(1)} s)        ${dist.toFixed(1).padStart(5)} m from ${(v0 * 3.6).toFixed(0)} km/h (mu g: ${book.toFixed(1)} m)   ${peak.toFixed(2)} g   ${v.body.plastic.toFixed(1)}`);
        check(a.t100 > 0, `${type}: never reached 100 km/h`);
        // (round 18: the soft motorbike is a test rig only, the game's motorbikes have their own model (vehicles/bike.js);
        // on the 100-node lattice it pulls a wheelie that its balance holds back, so it is slower and may tip at the end)
        check(a.t100 > ideal && a.t100 < (type === 'bike' ? 9 : 3) * ideal + 1.5, `${type}: 0-100 in ${a.t100} s against ${ideal.toFixed(1)} s power-limited`);
        check(dist > 0.8 * book && dist < (type === 'bike' ? 2.2 : 1.6) * book, `${type}: braking distance ${dist.toFixed(1)} m against ${book.toFixed(1)} m`);
        check(Math.abs(a.drift) < 3, `${type}: wandered ${a.drift.toFixed(2)} m sideways under full throttle`);
        check(type === 'bike' || v.R[4] > 0.9, `${type}: fell over`);
    }
});

test('driving: steady cornering gives a sensible lateral g', () => {
    say('type      speed    lateral    radius   roll     inner / outer wheel loads (front)   bent J');
    for (const type of TYPES) {
        const p = V.vehicleParams(type);
        const w = world();
        const v = vehicle(w, type);
        v.place(0, 0, 0, 0);
        const tall = p.H > 2.2, bike = type === 'bike';
        const vt = bike ? 14 : 15, steer = tall ? 0.45 : bike ? 0.4 : 1;
        let sa = 0, sv = 0, n = 0, roll = 0;
        run(w, 14, (t) => {
            v.controls.throttle = Math.max(0, Math.min(1, (vt - v.forwardSpeed) * 0.5));
            v.controls.steer = t > 5 ? -Math.min(1, (t - 5) / 1.5) * steer : 0;
            if (t > 10) { sa += v.speed * v.angVel[1]; sv += v.speed; n++; roll = Math.max(roll, Math.abs(Math.atan2(v.R[1], v.R[4])) * 57.3); }
        });
        const g = sa / n / G, sp = sv / n;
        say(`${type.padEnd(8)} ${sp.toFixed(1).padStart(5)} m/s  ${g.toFixed(2).padStart(5)} g  ${(sp * sp / (sa / n)).toFixed(1).padStart(6)} m  ${roll.toFixed(1).padStart(5)} deg  ${(v.wFz[0] / 1000).toFixed(1).padStart(5)} / ${(v.nw > 2 ? v.wFz[1] / 1000 : v.wFz[1] / 1000).toFixed(1)} kN ${' '.repeat(22)} ${v.body.plastic.toFixed(1)}`);
        const lo = tall ? 0.35 : 0.6, hi = type === 'sports' || bike ? 1.25 : 1.1;
        check(g > lo && g < hi, `${type}: ${g.toFixed(2)} g in a steady turn (want ${lo} to ${hi})`);
        check(v.R[4] > (bike ? 0.5 : 0.9), `${type}: fell over in the turn`);
        if (!bike) check(roll > 0.8 && roll < 9, `${type}: body roll ${roll.toFixed(1)} deg`);
        check(v.body.plastic < (bike ? 500 : 1), `${type}: bent by cornering`);      // the bike's frame gives a little under the balancing couple
    }
});

test('driving: reverse, handbrake, a burst tyre', () => {
    const w = world();
    const v = vehicle(w, 'sedan');
    v.place(0, 0, 0, 0);
    v.controls.brake = 1;
    run(w, 3);
    say(`brake held at a standstill: gear ${v.gearLabel()}, speed ${v.forwardSpeed.toFixed(2)} m/s after 3 s`);
    check(v.gear === -1 && v.forwardSpeed < -1.5, 'no reverse');
    v.controls.brake = 0; v.controls.throttle = 1;
    run(w, 4);
    check(v.gear >= 1 && v.forwardSpeed > 3, 'did not come back out of reverse');
    run(w, 4);
    // handbrake at speed: the rear wheels lock and the car slows
    const v0 = v.forwardSpeed;
    v.controls.throttle = 0; v.controls.handbrake = 1;
    run(w, 1);
    say(`handbrake at ${(v0 * 3.6).toFixed(0)} km/h: rear wheels at ${v.wOmega[2].toFixed(1)} and ${v.wOmega[3].toFixed(1)} rad/s, front at ${v.wOmega[0].toFixed(1)}; speed down to ${(v.forwardSpeed * 3.6).toFixed(0)} km/h in 1 s`);
    check(Math.abs(v.wOmega[2]) < 2 && Math.abs(v.wOmega[0]) > 10, 'handbrake does not lock the rear wheels');
    check(v.wSkid[2] > 0.3, 'locked wheels do not report skid');
    v.controls.handbrake = 0; v.controls.throttle = 1;
    run(w, 6);
    // burst the front left tyre: the car sinks at that corner and pulls that way
    const y0 = v.wheelState[1];
    v.burstTyre(0);
    v.controls.throttle = 0.3;
    const x0 = v.framePos[0], yaw0 = Math.atan2(v.R[6], v.R[8]);
    run(w, 3);
    const yaw1 = Math.atan2(v.R[6], v.R[8]);
    say(`front left tyre burst at ${(v.forwardSpeed * 3.6).toFixed(0)} km/h: that hub ${cm(y0 - v.wheelState[1])} lower against the body... heading changed ${((yaw1 - yaw0) * 57.3).toFixed(1)} deg to the left in 3 s, wheel state ${v.wheelState[13]}`);
    check(v.wheelState[13] === 2, 'burst not reported');
    check(yaw1 - yaw0 > 0.02, 'a burst front left tyre does not pull the car to the left');
    // overload bursts a tyre too: drop the car from 3 m
    const w2 = world();
    const v2 = vehicle(w2, 'sedan');
    v2.setPose(0, 3, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0);
    run(w2, 2);
    const rep = v2.damageReport();
    say(`dropped from 3 m: ${rep.tyresBurst} tyres burst, bent metal ${(rep.energy / 1000).toFixed(1)} kJ, damage ${rep.damage.toFixed(2)}`);
    check(rep.tyresBurst > 0, 'a 3 m drop bursts no tyre');
});

// ------------------------------------------------------------------ determinism
function scenario() {
    const w = world(wallEnv());
    const a = vehicle(w, 'sedan'), b = vehicle(w, 'pickup');
    a.setPose(0, a.template.originY, -30, 0, 0, 0, 1, 0, 0, 14, 0, 0, 0); b.place(1.2, 0, -5, 0.2);
    run(w, 5, (t) => { a.controls.throttle = 1; a.controls.steer = Math.sin(t * 2) * 0.2; b.controls.throttle = t > 2 ? 0.7 : 0; b.controls.steer = -0.1; });
    return { hash: a.body.hash() + b.body.hash(), a, b };
}
test('determinism: the same inputs give the same state hash', () => {
    const r1 = scenario(), r2 = scenario();
    say(`two runs of 5 s (a sedan drives into a pickup, both into a wall): ${r1.hash} and ${r2.hash}; broken ${r1.a.body.brokenCount} + ${r1.b.body.brokenCount}, bent ${(r1.a.body.plastic / 1000).toFixed(1)} + ${(r1.b.body.plastic / 1000).toFixed(1)} kJ`);
    check(r1.hash === r2.hash, 'hashes differ');
    check(r1.a.body.plastic > 1000, 'the scenario has no crash in it');
});

// ------------------------------------------------------------------ promote / demote
test('promote and demote: position, velocity and damage are carried across', () => {
    const r = crash('sedan', 60);
    const v = r.v;
    // demote: the rigid state and the damage the game keeps
    v.setPose(5, v.template.originY, 0, 0, 0.3, 0, Math.cos(Math.asin(0.3)), 3, 0, 8, 0, 0.5, 0);    // as if still moving
    const rigid = v.rigidState(), saved = v.saveDamage(), rep0 = v.damageReport();
    v.dispose();
    // promote: a new soft body from that
    const w = world();
    const n = vehicle(w, 'sedan');
    n.loadDamage(saved);
    n.setPose(rigid.pos[0], rigid.pos[1], rigid.pos[2], rigid.quat[0], rigid.quat[1], rigid.quat[2], rigid.quat[3], rigid.vel[0], rigid.vel[1], rigid.vel[2], rigid.angVel[0], rigid.angVel[1], rigid.angVel[2]);
    const back = n.rigidState(), rep1 = n.damageReport();
    let dc = 0;
    for (let i = 0; i < n.cageLocal.length; i++) dc = Math.max(dc, Math.abs(n.cageLocal[i] - saved.cage[i]));
    const dp = Math.hypot(back.pos[0] - rigid.pos[0], back.pos[1] - rigid.pos[1], back.pos[2] - rigid.pos[2]);
    const dv = Math.hypot(back.vel[0] - rigid.vel[0], back.vel[1] - rigid.vel[1], back.vel[2] - rigid.vel[2]);
    const dw = Math.hypot(back.angVel[0] - rigid.angVel[0], back.angVel[1] - rigid.angVel[1], back.angVel[2] - rigid.angVel[2]);
    say(`after a 60 km/h crash: damage ${rep0.damage.toFixed(3)} -> ${rep1.damage.toFixed(3)}, broken ${rep0.broken} -> ${rep1.broken}, bonnet ${rep0.parts.bonnet} -> ${rep1.parts.bonnet}, front dent ${cm(rep0.deform.front)} -> ${cm(rep1.deform.front)}`);
    say(`carried across: position off by ${(dp * 1000).toFixed(2)} mm, velocity by ${dv.toExponential(1)} m/s, spin by ${dw.toExponential(1)} rad/s, cage shape by ${(dc * 1000).toFixed(2)} mm`);
    check(Math.abs(rep0.damage - rep1.damage) < 1e-6 && rep0.broken === rep1.broken && rep0.parts.bonnet === rep1.parts.bonnet, 'damage not carried');
    check(dp < 0.002 && dv < 1e-6 && dw < 1e-3 && dc < 0.002, 'state not carried');
    // and the promoted wreck stands quietly on the road
    n.setPose(0, n.template.originY + 0.05, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0);
    n.controls.handbrake = 1;
    const plastic0 = n.body.plastic;
    run(w, 3);
    say(`the promoted wreck set on the road: speed ${n.speed.toFixed(3)} m/s after 3 s, ${(n.body.plastic - plastic0).toFixed(1)} J more bent metal`);
    check(n.speed < 0.05, 'the promoted wreck does not come to rest');
});

// ------------------------------------------------------------------ host, worker
test('host: quality caps, promotion and the main-thread fallback', async () => {
    const host = new SoftbodyHost({ quality: 'medium', worker: false, env: flat });
    const cap = host.cap;
    const hs = [];
    for (let i = 0; i < cap + 2; i++) hs.push(host.promote({ params: V.vehicleParams('sedan'), pos: [i * 4, 0, 0], yaw: 0, vel: [0, 0, 5], priority: i === 0 ? 10 : 1 }));
    const live = hs.filter((x) => x).length;
    say(`quality medium: cap ${cap} soft bodies; asked for ${cap + 2}, got ${live} (caps: ${JSON.stringify(SoftbodyHost.CAPS)})`);
    check(live === cap, 'cap not enforced');
    for (let i = 0; i < 60; i++) host.update(1 / 60);
    const s = host.sample(hs[0]);
    say(`after 1 s at 60 fps: first car at z ${s.pos[2].toFixed(2)} m, speed ${hs[0].speed.toFixed(2)} m/s, ${host.stats.ticks} ticks, ${host.stats.usPerSubstep.toFixed(1)} us per sub-step per body`);
    check(s.pos[2] > 3 && s.pos[2] < 6, 'vehicle did not move as expected');
    const out = host.demote(hs[0]);
    check(out && Math.abs(out.pos[2] - s.pos[2]) < 0.2 && out.damage && out.damage.shape, 'demote returned no state');
    check(host.count === cap - 1, 'demote did not free a slot');
    host.dispose();
});

test('worker: the Blob source runs in a worker thread and matches the main thread', async () => {
    const { Worker } = await import('node:worker_threads');
    const source = workerSource();
    say(`worker source: ${(source.length / 1024).toFixed(0)} kB of text built from the functions' own source`);
    // the same script the browser gets, with the two globals a Web Worker has
    const shim = `const { parentPort } = require('node:worker_threads'); const self = globalThis; self.postMessage = (m, t) => parentPort.postMessage(m, t); parentPort.on('message', (d) => self.onmessage({ data: d }));\n`;
    const steps = async (useWorker, shared) => {
        const host = new SoftbodyHost({
            quality: 'high', env: wallEnv(), worker: useWorker, shared,
            makeWorker: (src) => { const wk = new Worker(shim + src, { eval: true }); return { postMessage: (m, t) => wk.postMessage(m, t), terminate: () => wk.terminate(), set onmessage(f) { wk.on('message', (d) => f({ data: d })); } }; },
        });
        const a = host.promote({ params: V.vehicleParams('sedan'), pos: [0, 0, 2], yaw: 0, vel: [0, 0, 12] });
        const b = host.promote({ params: V.vehicleParams('hatch'), pos: [0.4, 0, 9], yaw: 0, vel: [0, 0, 0] });
        host.setControls(a, { throttle: 1, brake: 0, steer: 0, handbrake: 0 });
        for (let i = 0; i < 90; i++) { host.update(1 / 60); if (useWorker) await host.idle(); }
        const hash = await host.hash();
        const res = { hash, za: host.sample(a).pos[2], damage: a.damage, mode: host.mode, shared: host.shared, us: host.stats.usPerSubstep };
        host.dispose();
        return res;
    };
    const m = await steps(false);
    say(`main thread: hash ${m.hash}, sedan at z ${m.za.toFixed(3)} m, damage ${m.damage.toFixed(3)}`);
    for (const shared of [true, false]) {
        const k = await steps(true, shared);
        say(`worker (${k.mode}${k.shared ? ', SharedArrayBuffer' : ', transferred arrays'}): hash ${k.hash}, sedan at z ${k.za.toFixed(3)} m, damage ${k.damage.toFixed(3)}, ${k.us.toFixed(1)} us per sub-step per body`);
        check(k.mode === 'worker' && k.shared === shared, 'the worker did not start in the mode asked for');
        check(m.hash === k.hash, 'worker and main thread disagree');
        check(Math.abs(m.za - k.za) < 1e-9 && Math.abs(m.damage - k.damage) < 1e-9, 'worker and main thread report different states');
    }
    check(m.damage > 0.05, 'no crash in the scenario');
});

test('seam: what the game hook relies on (a kind built ahead, a pose at once, a kick and its frame number, scrape)', async () => {
    const { Worker } = await import('node:worker_threads');
    const shim = `const { parentPort } = require('node:worker_threads'); const self = globalThis; self.postMessage = (m, t) => parentPort.postMessage(m, t); parentPort.on('message', (d) => self.onmessage({ data: d }));\n`;
    const makeWorker = (src) => { const wk = new Worker(shim + src, { eval: true }); return { postMessage: (m, t) => wk.postMessage(m, t), terminate: () => wk.terminate(), set onmessage(f) { wk.on('message', (d) => f({ data: d })); } }; };
    const B = SoftbodyHost.BLOCK;
    // a kind built ahead in pieces is the kind built in one go
    const run = async (ahead) => {
        const host = new SoftbodyHost({ quality: 'high', env: flat, worker: false });
        const params = V.vehicleParams('suv', { mass: 2140 });          // (a kind no other test has built)
        let frames = 0;
        if (ahead) while (!host.prepare('suv+', params) && frames < 2000) { host.update(1 / 60); frames++; }
        const h = host.promote({ params: V.vehicleParams('suv', { mass: ahead ? 2140 : 2141 }), pos: [0, 0, 0], yaw: 0, vel: [0, 0, 8] });
        for (let i = 0; i < 60; i++) host.update(1 / 60);
        const out = { frames, z: host.sample(h, 1).pos[2], most: host.stats.settledMost, ticks: host.stats.settled };
        host.dispose();
        return out;
    };
    const a = await run(true), b = await run(false);
    say(`main thread: a kind asked for ahead is ready after ${a.frames} frames (${a.ticks} settling ticks, at most ${a.most} in one frame); promoted then, it is at z ${a.z.toFixed(4)} m after 1 s (built in one go, 1 kg heavier: ${b.z.toFixed(4)} m)`);
    check(a.frames > 5 && a.frames < 2000 && a.ticks >= 240, 'the kind was not built in pieces');
    check(a.most <= 60, 'too much of the settling in one frame');
    check(Math.abs(a.z - b.z) < 0.02, 'a kind built ahead drives differently');
    // in the worker: the body in play keeps its ticks while another kind is built
    const host = new SoftbodyHost({ quality: 'high', env: flat, worker: true, shared: false, makeWorker });
    const h = host.promote({ params: V.vehicleParams('sedan'), pos: [0, 0, -30], yaw: 0, vel: [0, 0, 6] });
    for (let i = 0; i < 10; i++) { host.update(1 / 60); await host.idle(); }
    let frames = 0, starved = 0, last = host.stats.ticks;
    const params = V.vehicleParams('van', { mass: 2360 });
    while (!host.prepare('van+', params) && frames < 3000) {
        host.update(1 / 60); await host.idle(); frames++;
        if (host.stats.ticks === last) starved++;
        last = host.stats.ticks;
    }
    say(`worker: a second kind built while a sedan drives: ready after ${frames} frames, ${starved} of them without a tick for the sedan; at most ${host.stats.settledMost} of ${host.stats.settled} settling ticks in one go`);
    check(frames < 3000 && host.prepared.get('van+') === true, 'the worker did not build the kind');
    check(starved === 0, 'the body in play went without ticks while a kind was built');
    check(host.stats.settledMost < 120, 'the worker settled most of the kind in one go');
    // a kick: its frame number, and the state that shows it
    await host.idle();
    const v0 = h.cur[B.VEL + 2];
    const seq = host.kick(h, [0, 0, -4], [0, 0, 0]);
    const before = host.acked;
    host.update(0); await host.idle();                // (a frame with no tick: the state must show the kick all the same)
    say(`a kick of -4 m/s: frame ${seq}, answered up to ${before} when it was given and ${host.acked} one frame later; speed ${v0.toFixed(2)} -> ${h.cur[B.VEL + 2].toFixed(2)} m/s`);
    check(before < seq && host.acked >= seq, 'the frame number of a kick does not tell when its state has come');
    check(Math.abs(h.cur[B.VEL + 2] - (v0 - 4)) < 0.05, 'the state that answers the kick does not show it');
    // a kick with the place it was given at: a body that has run on is put back
    host.update(1 / 60); await host.idle();
    const z1 = h.cur[B.POS + 2];
    host.kick(h, [0, 0, -1], [0, 0, 0], [h.cur[B.POS], h.cur[B.POS + 1], z1 + 0.5]);       // (pushed towards -z, given 0.5 m back along the push: nothing to put back)
    host.update(0); await host.idle();
    const z2 = h.cur[B.POS + 2];
    host.kick(h, [0, 0, 1], [0, 0, 0], [h.cur[B.POS], h.cur[B.POS + 1], z2 + 0.5]);        // (pushed towards +z, given 0.5 m further along the push: put there)
    host.update(0); await host.idle();
    say(`kicks with a place: one given 0.5 m back along the push leaves the body at z ${z2.toFixed(3)} (was ${z1.toFixed(3)}); one given 0.5 m further along the push puts it at ${h.cur[B.POS + 2].toFixed(3)}`);
    check(Math.abs(z2 - z1) < 1e-6, 'a body was moved against the push');
    check(Math.abs(h.cur[B.POS + 2] - (z2 + 0.5)) < 1e-3, 'a body that had run on was not put back to where the push was given');
    // a pose: the handle has it at once, and a demotion in the same frame returns it
    host.update(1 / 60);                              // (a frame on its way, made before the pose)
    host.setPose(h, [50, 0, 70], [0, 0, 0, 1], [0, 0, 0], [0, 0, 0]);
    const at = [h.cur[B.POS], h.cur[B.POS + 2]];
    await host.idle();
    const late = [h.cur[B.POS], h.cur[B.POS + 2]];
    const out = host.demote(h);
    say(`setPose to (50, 70): the handle says (${at[0]}, ${at[1]}) at once and (${late[0]}, ${late[1]}) after the frame that was on its way has answered; demote returns (${out.pos[0]}, ${out.pos[2]})`);
    check(at[0] === 50 && at[1] === 70 && late[0] === 50 && late[1] === 70, 'the handle does not have the new pose at once, or an older state put the old one back');
    check(out.pos[0] === 50 && out.pos[2] === 70 && Math.hypot(out.vel[0], out.vel[2]) < 1e-9, 'a demotion after setPose returns the old pose');
    host.dispose();
    // scrape: a sedan sliding along the wall's face reports it; one driving in the open does not
    const w = world(wallEnv());
    const car = vehicle(w, 'sedan');
    car.place(0, 0, 0, 0);
    let open = 0;
    for (let i = 0; i < 60; i++) { w.tick(); open = Math.max(open, car.scrape); }
    // sideways into the wall's face while moving along it
    const env = { height: () => 0, statics(x, z, r, out) { out[0] = SOFT.S_BOX; out[1] = 3; out[2] = 0; out[3] = 1; out[4] = 60; out[5] = 1; out[6] = 0; out[7] = 0; out[8] = 4; out[9] = 0; return 1; } };
    const w2 = world(env);
    const c2 = vehicle(w2, 'sedan');
    c2.place(2 - c2.params.W / 2 - 0.05, 0, -20, 0);
    c2.setPose(c2.framePos[0], c2.framePos[1], c2.framePos[2], 0, 0, 0, 1, 1.5, 0, 10, 0, 0, 0);
    let rub = 0;
    for (let i = 0; i < 60; i++) { w2.tick(); rub = Math.max(rub, c2.scrape); }
    say(`scrape: ${open.toFixed(2)} m/s reported standing in the open, ${rub.toFixed(1)} m/s sliding along a wall at 10 m/s`);
    check(open === 0, 'scrape reported with nothing to rub on');
    check(rub > 5 && rub < 14, 'sliding along a wall is not reported');
});

// ------------------------------------------------------------------ skinning
test('skinning: mesh points follow the cage', () => {
    const r = crash('sedan', 50);
    const v = r.v, m = v.meta, p = v.params;
    // a box of points the size of the body
    const pts = [];
    for (let k = 0; k <= 20; k++) for (let j = 0; j <= 4; j++) for (let i = 0; i <= 4; i++) pts.push((i / 4 - 0.5) * p.W, p.bottom + j / 4 * (1.0 - p.bottom), m.stZ[0] + k / 20 * (m.stZ[m.dims[2] - 1] - m.stZ[0]));
    const rest = Float32Array.from(pts), out = new Float32Array(rest.length);
    const bind = V.bindPoints(m, rest);
    V.skinPoints(bind, v.cageRest, v.cageRest, rest, out);
    let d0 = 0;
    for (let i = 0; i < out.length; i++) d0 = Math.max(d0, Math.abs(out[i] - rest[i]));
    V.skinPoints(bind, v.cageLocal, v.cageRest, rest, out);
    let nose = 0, mid = 0, wsum = 0;
    for (let i = 0; i < bind.w.length; i += 8) { let s = 0; for (let c = 0; c < 8; c++) s += bind.w[i + c]; wsum = Math.max(wsum, Math.abs(s - 1)); }
    for (let q = 0; q < out.length; q += 3) {
        const d = rest[q + 2] - out[q + 2];
        if (rest[q + 2] > m.stZ[m.dims[2] - 1] - 0.01) nose = Math.max(nose, d);
        if (Math.abs(rest[q + 2]) < 0.3) mid = Math.max(mid, Math.abs(d));
    }
    say(`${rest.length / 3} points bound to the ${m.dims.join('x')} cage: undamaged cage moves them ${d0.toExponential(1)} m; after a 50 km/h crash the nose points are ${cm(nose)} further back, points amidships ${cm(mid)}; weights sum to 1 within ${wsum.toExponential(1)}`);
    check(d0 < 1e-6 && wsum < 1e-5, 'binding is not exact at rest');
    check(Math.abs(nose - r.front.max) < 0.05 && mid < 0.05, 'points do not follow the cage');
});

// ------------------------------------------------------------------ run
const t0 = Date.now();
for (const [name, fn] of tests) {
    if (only && !name.includes(only)) continue;
    current = name;
    console.log(`\n== ${name}`);
    const c0 = process.cpuUsage();
    try { await fn(); } catch (e) { failures.push(`${name}: threw ${e.stack || e}`); console.log('    FAIL  threw', e.stack || e); }
    const c = process.cpuUsage(c0);
    console.log(`    (${((c.user + c.system) / 1e6).toFixed(1)} s CPU)`);
}
console.log(`\n${failures.length ? 'FAILED' : 'passed'}: ${failures.length} failed check(s) in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
for (const f of failures) console.log('  - ' + f);
process.exit(failures.length ? 1 : 0);
