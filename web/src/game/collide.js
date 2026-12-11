// Vehicle against vehicle: oriented boxes in the ground plane, pushed apart and given an
// impulse at the contact point that respects both masses and their turning inertia.
// Both cars are dented where they meet.

import * as THREE from 'three';
import { Car, flushDents, carGeometry } from '../vehicles/car.js';
import { pumpCrumples } from '../vehicles/crumple.js';
import { isBuilt } from '../vehicles/carbody.js';
import { buildWheel, buildSuspension } from '../vehicles/wheels.js';
import { PROFILES } from '../vehicles/carprofiles.js';
import { SPECS } from '../vehicles/carmodels.js';
import { skinWeld } from '../vehicles/carparts.js';
import { weldOf } from '../vehicles/carpack.js';
import { prewake } from '../vehicles/carprebuild.js';

const _f = new THREE.Vector3();
// (two boxes and one contact, filled again for every pair: contacts are resolved 120 times
// a second, and a car resting against another touches it in every step)
const BA = { x: 0, z: 0, fx: 0, fz: 1, hl: 2.2, hw: 0.9 }, BB = { x: 0, z: 0, fx: 0, fz: 1, hl: 2.2, hw: 0.9 };
const CONTACT = { nx: 0, nz: 0, depth: 0, px: 0, pz: 0 };

function boxOf(v, out = { x: 0, z: 0, fx: 0, fz: 1, hl: 2.2, hw: 0.9 }) {
    const f = _f.set(0, 0, 1).applyQuaternion(v.quat || v.group.quaternion);
    const l = Math.hypot(f.x, f.z) || 1;
    const p = v.pos || v.group.position;
    out.x = p.x; out.z = p.z; out.fx = f.x / l; out.fz = f.z / l; out.hl = v.hl || 2.2; out.hw = v.hw || 0.9;
    return out;
}

// SAT between two boxes; returns {nx, nz, depth, px, pz} with n from b to a, or null.
// (out: the object to fill; by default a new one)
// rvx, rvz, reach (optional): A's velocity against B's and how far that carries it between two looks at it.
// The normal is then the axis along which the boxes are closing fastest, among those they could have come
// in by in that time, not simply the shallowest one. A soft body is seen once a frame (its place comes from
// the solver's worker), so at 20 frames a second and 60 km/h it is suddenly most of a metre inside the car it
// hit: the shallowest axis was then often the sideways one, along which nothing is closing, and the car that
// was hit slid aside untouched while the soft body drove on through where it had stood.
const AX = new Float64Array(12);
export function boxBox(A, B, out = null, rvx = 0, rvz = 0, reach = 0) {
    const dx = A.x - B.x, dz = A.z - B.z;
    let best = 1e9, nx = 0, nz = 0;
    const fast = reach > 0;
    for (let k = 0; k < 4; k++) {
        const x = k === 0 ? A.fx : k === 1 ? -A.fz : k === 2 ? B.fx : -B.fz;
        const z = k === 0 ? A.fz : k === 1 ? A.fx : k === 2 ? B.fz : B.fx;
        const ra = A.hl * Math.abs(A.fx * x + A.fz * z) + A.hw * Math.abs(-A.fz * x + A.fx * z);
        const rb = B.hl * Math.abs(B.fx * x + B.fz * z) + B.hw * Math.abs(-B.fz * x + B.fx * z);
        const d = dx * x + dz * z;
        const o = ra + rb - Math.abs(d);
        if (o <= 0) return null;
        const s = d >= 0 ? 1 : -1;
        if (fast) { AX[k * 3] = o; AX[k * 3 + 1] = x * s; AX[k * 3 + 2] = z * s; }
        if (o < best) { best = o; nx = x * s; nz = z * s; }
    }
    if (fast) {
        const within = best + reach + 0.2;
        let vn = rvx * nx + rvz * nz;
        for (let k = 0; k < 4; k++) {
            if (AX[k * 3] > within) continue;
            const v = rvx * AX[k * 3 + 1] + rvz * AX[k * 3 + 2];
            if (v < vn - 0.5) { vn = v; best = AX[k * 3]; nx = AX[k * 3 + 1]; nz = AX[k * 3 + 2]; }
        }
    }
    // contact: the corner of either box deepest inside the other
    let px = (A.x + B.x) / 2, pz = (A.z + B.z) / 2, deepest = -1e9;
    for (let c = 0; c < 8; c++) {
        const P = c < 4 ? A : B, Q = c < 4 ? B : A, sign = c < 4 ? -1 : 1;
        const a = (c & 1) ? 1 : -1, b = (c & 2) ? 1 : -1;
        const cx = P.x + P.fx * P.hl * a - P.fz * P.hw * b, cz = P.z + P.fz * P.hl * a + P.fx * P.hw * b;
        const lx = cx - Q.x, lz = cz - Q.z;
        const lf = lx * Q.fx + lz * Q.fz, ls = -lx * Q.fz + lz * Q.fx;
        if (Math.abs(lf) <= Q.hl && Math.abs(ls) <= Q.hw) {
            const d = (cx * nx + cz * nz) * sign;
            if (d > deepest) { deepest = d; px = cx; pz = cz; }
        }
    }
    const o = out || {};
    o.nx = nx; o.nz = nz; o.depth = best; o.px = px; o.pz = pz;
    return o;
}

// (round 22: the vehicles are of many kinds (cars, bikes, boats, aircraft), so reading a place or a size from one
// inside the pair loop made a new number object every time, for every pair, 120 times a second. Each vehicle's
// numbers are now read once into typed arrays and the pair loop reads those; a pair that touches is read afresh.)
let PX = new Float64Array(96), PY = new Float64Array(96), PZ = new Float64Array(96), PR = new Float64Array(96);
export function collideVehicles(game) {
    const list = game.vehicles, n = list.length;
    if (PX.length < n) { const m = n * 2; PX = new Float64Array(m); PY = new Float64Array(m); PZ = new Float64Array(m); PR = new Float64Array(m); }
    for (let i = 0; i < n; i++) {
        const a = list[i], p = a.pos;
        if (!a.mass || !p) { PR[i] = -1; continue; }
        PX[i] = p.x; PY[i] = p.y; PZ[i] = p.z; PR[i] = a.hl || 2.3;
    }
    for (let i = 0; i < n; i++) {
        if (PR[i] < 0) continue;
        for (let j = i + 1; j < n; j++) {
            if (PR[j] < 0) continue;
            const dx = PX[i] - PX[j], dz = PZ[i] - PZ[j];
            const r = PR[i] + PR[j];
            if (dx * dx + dz * dz > r * r) continue;
            if (Math.abs(PY[i] - PY[j]) > 2.5) continue;
            const a = list[i], b = list[j];
            if (!a || !b) continue;                 // (the list changed under us: a wreck taken away)
            // (a soft body against a car on the cheap model at speed: see boxBox)
            const rvx = a.vel.x - b.vel.x, rvz = a.vel.z - b.vel.z;
            const fast = (a._soft || b._soft) && !(a._soft && b._soft) && rvx * rvx + rvz * rvz > 25;
            const c = fast ? boxBox(boxOf(a, BA), boxOf(b, BB), CONTACT, rvx, rvz, Math.sqrt(rvx * rvx + rvz * rvz) * Math.min(0.25, game.frameDt || 0.016)) : boxBox(boxOf(a, BA), boxOf(b, BB), CONTACT);
            if (!c) continue;
            resolve(a, b, c, game);
            // (the pair was pushed apart: their places as they are now, for the pairs still to come)
            PX[i] = a.pos.x; PZ[i] = a.pos.z; PX[j] = b.pos.x; PZ[j] = b.pos.z;
        }
    }
}

function resolve(a, b, c, game) {
    const ma = a.mass, mb = b.mass;
    const ia = 1 / (a.inertia ? a.inertia.y : ma), ib = 1 / (b.inertia ? b.inertia.y : mb);
    // two soft bodies (physics/softbody_game.js) collide node by node in their solver: here the pair is only
    // reported (the sound, who rammed whom), not pushed apart or given an impulse
    const both = a._soft && b._soft;
    // separate in proportion to mass
    const tot = ma + mb;
    if (!both) {
        a.pos.x += c.nx * c.depth * (mb / tot); a.pos.z += c.nz * c.depth * (mb / tot);
        b.pos.x -= c.nx * c.depth * (ma / tot); b.pos.z -= c.nz * c.depth * (ma / tot);
    }
    const rax = c.px - a.pos.x, raz = c.pz - a.pos.z, rbx = c.px - b.pos.x, rbz = c.pz - b.pos.z;
    const vax = a.vel.x + a.angVel.y * raz, vaz = a.vel.z - a.angVel.y * rax;
    const vbx = b.vel.x + b.angVel.y * rbz, vbz = b.vel.z - b.angVel.y * rbx;
    const vn = (vax - vbx) * c.nx + (vaz - vbz) * c.nz;
    if (vn >= 0) return;
    // each car's own speed along the normal, before the impulse (who hit whom)
    const vaN = a.vel.x * c.nx + a.vel.z * c.nz, vbN = b.vel.x * c.nx + b.vel.z * c.nz;
    // (round 28) how much the cars spring apart: crash tests find a fifth to a third at parking speeds (the
    // bumpers' foam and springs give it back) and a twentieth at 50 km/h and up (the metal stays bent)
    const e = Math.max(0.05, 0.32 * Math.exp(-Math.max(0, -vn) / 6));
    const rna = raz * c.nx - rax * c.nz, rnb = rbz * c.nx - rbx * c.nz;
    const j = -(1 + e) * vn / (1 / ma + 1 / mb + rna * rna * ia + rnb * rnb * ib);
    if (!both) {
        a.vel.x += (j * c.nx) / ma; a.vel.z += (j * c.nz) / ma;
        b.vel.x -= (j * c.nx) / mb; b.vel.z -= (j * c.nz) / mb;
        a.angVel.y += rna * j * ia;
        b.angVel.y -= rnb * j * ib;
        // a little friction along the contact
        const tx = -c.nz, tz = c.nx;
        const vt = (vax - vbx) * tx + (vaz - vbz) * tz;
        const jt = Math.max(-0.3 * j, Math.min(0.3 * j, -vt / (1 / ma + 1 / mb)));
        a.vel.x += (jt * tx) / ma; a.vel.z += (jt * tz) / ma;
        b.vel.x -= (jt * tx) / mb; b.vel.z -= (jt * tz) / mb;
    }
    if (a.type === 'bike') a.speedF = a.vel.x * Math.sin(a.yaw) + a.vel.z * Math.cos(a.yaw);
    if (b.type === 'bike') b.speedF = b.vel.x * Math.sin(b.yaw) + b.vel.z * Math.cos(b.yaw);
    const impact = -vn;
    if (impact > 2) {
        const y = (a.pos.y + b.pos.y) / 2;
        // (what a crash does to a vehicle goes with the mass of what hit it: a motorbike does not fold a car as a
        // car would; two of the same mass, or anything against something heavier, take the closing speed as before)
        // (round 28) How hard each car is hit, as the speed into a rigid wall that would crush it as much (its
        // "equivalent barrier speed"; a wall crash passes its own speed, Car.collideStatic, so the two agree). The
        // kinetic energy the crash takes out of the pair, 1/2 x reduced mass x closing speed^2 x (1 - e^2), goes into
        // the two crush zones like two springs pressed together: the softer takes more (stiffness grows with a car's
        // mass and falls with its crushK, vehicles/realperf.js). Two equal cars meeting at 50 km/h each are each hit
        // as a car driven into a wall at 50; a car hit by a truck takes nearly all of it, the truck little.
        const mu = ma * mb / tot, E = 0.5 * mu * impact * impact * (1 - e * e);
        const kA = ma / ((a.spec && a.spec.crushK) || 1), kB = mb / ((b.spec && b.spec.crushK) || 1);
        const ka = Math.sqrt(2 * E * (kB / (kA + kB)) / ma) / impact, kb = Math.sqrt(2 * E * (kA / (kA + kB)) / mb) / impact;
        // (each car's real change of speed, for what goes by it: the airbags, vehicles/car.js crash)
        a._dv = (1 + e) * impact * mb / tot; b._dv = (1 + e) * impact * ma / tot;
        if (a.crash && (a.collisionCooldown || 0) <= 0) { a.collisionCooldown = 0.15; a.crash(c.px, y, c.pz, c.nx, c.nz, impact * ka); }
        if (b.crash && (b.collisionCooldown || 0) <= 0) { b.collisionCooldown = 0.15; b.crash(c.px, y, c.pz, -c.nx, -c.nz, impact * kb); }
        if (game.onCarHit) game.onCarHit(a, b, impact, vaN, vbN);
    }
}

// (round 26) The first crash of a drive was one frame of 90 to 99 ms of "vehicle physics", every run, at the same moment
// (the first car met: a parked one). Its parts, from the browser's profiler: the fold of the two bodies (crumple, fold,
// smoothSkin, floorCar: 58 ms), the dent (dentGeometry, dentParts) and the normals, all of it code that had never run, so
// the script engine ran it unoptimised over tens of thousands of vertices. A car that is never shown is made here while the
// title screen shows, crashed at the front, the side and the back, and dropped: the same code then runs optimised in play.
// Nothing of it stays: it is not in the scene or the game's lists, its materials and geometry are its own, never drawn.
export function warmCrashCode(world, kinds) {
    const t0 = performance.now();
    let car = null;
    for (const k of kinds) { try { const c = new Car(world, k, {}); if (c.bodyGeo && c.basePos && !c.glb) { car = c; break; } } catch (e) { /* the next kind */ } }
    if (!car) return 0;
    car.place(0, 0, 0, 0);
    const hits = [[0, 2.4, 0, -1, 14], [1.1, 0.3, -1, 0, 11], [0, -2.4, 0, 1, 9], [-1.1, 1.2, 1, 0, 16]];
    for (let r = 0; r < 2; r++) {
        for (const [x, z, dx, dz, imp] of hits) { car.collisionCooldown = 0; car.crash(x, car.pos.y, z, dx, dz, imp); pumpCrumples(car, [car]); }
        flushDents(Infinity);
        if (car.smoothParts) car.smoothParts();
        if (car.repair) car.repair();
    }
    pumpCrumples(null, []); pumpCrumples(null, []);       // (nothing left queued that names the throwaway car)
    flushDents(Infinity);
    return performance.now() - t0;
}

// (round 26) The same first crash: the parked car that was hit became a car of the game in that step (Parked.takeOver ->
// game.spawnCar, 13 to 33 ms, most of it its wheels' and their suspension's shapes, made the first time a wheel of that size,
// rim and colour is needed) and its fold then worked out which vertices of each of its panels are one point (up to 25 ms, once
// per model). Both are kept per model once made, so they are made here ahead of need: every few frames while the player
// drives, one model of the parked cars within reach that is not ready yet (its body grown first, in the worker).
const READY = new Set();
const _steps = [];          // (round 28) what is left of readying the models, a step a function
const _cand = [], _dist = [];
let _ax = 0, _az = 0;
const _pickFn = (c) => {
    if (READY.has(c.kind)) return;
    const d = (c.x - _ax) * (c.x - _ax) + (c.z - _az) * (c.z - _az), i = _cand.indexOf(c.kind);
    if (i >= 0) { if (d < _dist[i]) _dist[i] = d; return; }
    _cand.push(c.kind); _dist.push(d);
};
export function readyParked(game) {
    const v = game.mode === 'drive' ? game.vehicle : null, P = game.parked;
    game.readyKinds = READY;          // (what is ready: the tests read it)
    const at = v && v.pos ? v.pos : game.camera && game.camera.position;       // (on foot: round the camera, which is by the player)
    if (!at || !P || !P.near) return null;
    // (nearest first to where the car will be in a second and a half)
    const vel = v && v.vel;
    _ax = at.x + (vel ? vel.x * 1.5 : 0); _az = at.z + (vel ? vel.z * 1.5 : 0);
    _cand.length = 0; _dist.length = 0;
    P.near(_ax, _az, 45 + ((v && v.speed) || 0) * 2, _pickFn);
    let did = 0;
    const t0 = performance.now();
    // (round 28: a model is readied in steps, one wheel, one suspension or one panel's welds at a time, within the
    // 3 ms; the whole of a model in one go was up to 73 ms (a Huracan) on the test machine, a frame of its own)
    while (_steps.length && performance.now() - t0 < 3) runStep(game);
    while (!_steps.length && _cand.length && performance.now() - t0 < 3) {
        let k = 0;
        for (let i = 1; i < _cand.length; i++) if (_dist[i] < _dist[k]) k = i;
        const kind = _cand[k];
        _cand.splice(k, 1); _dist.splice(k, 1);
        if (!isBuilt(kind, 0)) { prewake(kind); continue; }        // (its body first, grown in the worker)
        const tk = performance.now();
        readyKind(kind); did++;
        if (performance.now() - tk > 6 && game.perf) game.perf.note(`ready ${kind} model ${(performance.now() - tk).toFixed(0)} ms`);
        while (_steps.length && performance.now() - t0 < 3) runStep(game);
    }
    for (let i = 0; i < _cand.length; i++) if (!isBuilt(_cand[i], 0)) prewake(_cand[i]);
    _cand.length = 0; _dist.length = 0;
    if (v) readyStandby(game, v, P);
    return did;
}

// (round 26) The rest of that step was the Car itself (Parked.takeOver -> game.spawnCar -> new Car). For the one parked car
// most likely to be hit next (the nearest to where the player's car will be in a second, within a few metres of its path),
// the Car is made ahead here, kept out of the scene and out of game.vehicles, and handed over by takeStandby when that
// parked car is hit. Only a model already ready (above) is made this way, so the making is short; another car, or a car
// left behind, has its standby dropped.
const STANDBY_PAINT = (pc) => ({ paint: pc.color, finish: 'metallic', tint: 0.3 });     // (as Parked.takeOver asks)
function dropStandby(game) {
    const s = game.standby;
    game.standby = null;
    if (s && s.car.dispose) { try { s.car.dispose(); } catch (e) { /* nothing to free */ } }
}
function readyStandby(game, v, P) {
    if (!P.nearest || !v.pos || !v.vel) return;
    const sp = v.speed || 0;
    if (sp < 4) { if (game.standby) dropStandby(game); return; }
    const pc = P.nearest({ x: v.pos.x + v.vel.x, z: v.pos.z + v.vel.z }, 6 + sp * 0.25);
    const s = game.standby;
    if (s && s.pc === pc && !pc.taken) return;
    // (round 28: a standby Car is 13 to 49 ms to make, and in the city one was made, dropped and made again for parked car
    // after parked car beside the road: ten or more long frames a minute. Now only for a parked car in the car's path
    // (within 2.6 m of the line it is driving along, ahead of it within 1.4 s), and at most one every 2.5 s)
    const now = game.realTime || 0;
    if (!pc || pc.taken || !READY.has(pc.kind) || !isBuilt(pc.kind, 0) || now - (game.standbyAt || -1e9) < 2.5) return;
    const vx = v.vel.x / sp, vz = v.vel.z / sp, dx = pc.x - v.pos.x, dz = pc.z - v.pos.z;
    const along = dx * vx + dz * vz, side = Math.abs(dx * vz - dz * vx);
    if (along < 0 || along > sp * 1.4 + 4 || side > 2.6) return;
    if (s) dropStandby(game);
    const t0 = performance.now();
    game.standbyAt = now;
    try { game.standby = { pc, car: new Car(game.world, pc.kind, STANDBY_PAINT(pc)) }; } catch (e) { game.standby = null; }
    game.standbyMs = performance.now() - t0;      // (the tests read it)
    game.standbyMade = (game.standbyMade || 0) + 1;
    if (game.standbyMs > 6 && game.perf) game.perf.note(`standby ${pc.kind} ${game.standbyMs.toFixed(0)} ms`);
}
export function takeStandby(game, pc) {
    const s = game.standby;
    if (!s || s.pc !== pc || s.car.kind !== pc.kind) return null;
    game.standby = null;
    return s.car;
}
function runStep(game) {
    const f = _steps.shift(), t = performance.now();
    try { f(); } catch (e) { /* made in the crash's frame instead */ }
    const ms = performance.now() - t;
    if (ms > 6 && game.perf) game.perf.note(`ready ${f.what || 'step'} ${ms.toFixed(0)} ms`);
}
const named = (what, f) => { f.what = what; return f; };
function readyKind(kind) {
    READY.add(kind);
    let m, prof, rim, color, drive;
    try {
        m = carGeometry(kind); prof = PROFILES[kind] || null;
        // the wheels as Car.setRims makes them for a car with no rim of its own (Parked.takeOver gives none)
        rim = (prof && prof.rim) || 'five'; color = (prof && prof.rimColor) ?? 0xc8ccd0; drive = SPECS[kind] && SPECS[kind].drive;
    } catch (e) { return; }        // (made in the crash's frame instead, as before)
    // (round 28: queued as steps, run within readyParked's time a frame; each is kept per model or per wheel size, so a step
    // left for a later frame costs nothing if the crash comes first: the crash makes what is missing, as before)
    for (const w of m.wheels || []) {
        _steps.push(named(`${kind} wheel`, () => buildWheel(w.r, w.w, rim, color)));
        if (m.lod === 0) _steps.push(named(`${kind} suspension`, () => buildSuspension(w.r, w.w, { front: w.front, driven: drive === 'A' || (drive === 'F' ? w.front : !w.front), beam: !w.front && !!(prof && (prof.style === 'truck' || prof.style === 'bus' || prof.style === 'pickup' || prof.duals)), reach: Math.min(0.5, Math.abs(w.x) - 0.2) })));
    }
    for (const w of m.extraWheels || []) _steps.push(named(`${kind} wheel`, () => buildWheel(w.r, w.w, rim, color)));
    // the panels' and the shell's welds (kept with the model, shared by every car of it)
    for (const name in m.parts || {}) _steps.push(named(`${kind} ${name} welds`, () => { const g = m.parts[name].geometry; if (g && g.attributes.position) skinWeld(g, g.attributes.position.array); }));
    _steps.push(named(`${kind} shell welds`, () => { if (m.bodyVerts && (!m.bodyWeld || m.bodyWeld.length !== m.bodyVerts) && m.geometry) { const wd = weldOf(m.geometry.attributes.position.array, m.bodyVerts); m.bodyWeld = wd.weld; m.bodyWeldCount = wd.count; } }));
}
