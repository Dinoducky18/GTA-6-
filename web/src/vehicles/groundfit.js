// How a car stands on the ground, worked out the same way everywhere (parked cars, traffic, a car put
// down by spawn or teleport): the ground is read under the four wheels (not under one point at the
// middle), a plane is fitted through them, the car is tilted to that plane (pitch along it, roll across)
// and set at the height at which no tyre is under the ground.
//
//   const fit = newFit();
//   fitGround(world, hl, hw, x, z, yaw, yHint, fit, smooth, clear)      (clear: the body's ground clearance, m)
//   fit.y                    where the origin of the car (on the ground, midway between the axles) goes
//   fit.sp, fit.sr           the slope under the car, along it (+ rises forwards) and across (+ rises to the left)
//   fit.qx .. fit.qw         the car's orientation: yaw, then pitch and roll to the plane
//   footprintOf(kind)        { hl, hw, clear }: half the wheelbase, half the track and the ground clearance of a model
//
// No arrays or objects are made by a call (a car that moves is fitted every frame while it is near).
// `smooth` (0..1, default 1) moves the slopes that far towards the new ones from what the fit held (a
// moving car, so that it does not jerk over a crest); the height is then worked out from the smoothed
// slopes, so that the tyres are never under the ground whatever the smoothing did.

import * as THREE from 'three';
import { PROFILES } from './carprofiles.js';
import { SPECS } from './carmodels.js';

const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion();
const H = new Float64Array(4);
const LX = new Float64Array(4), LZ = new Float64Array(4);
const feet = new Map();

export function footprintOf(kind) {
    let f = feet.get(kind);
    if (f) return f;
    const P = PROFILES[kind], S = SPECS[kind];
    let hl = 1.4, hw = 0.8;
    if (P && P.wb) { hl = P.wb / 2; hw = P.track / 2; }
    else if (S && S.axles) { hl = S.L * (S.axles[1] - S.axles[0]) / 2; hw = S.track / 2; }
    f = { hl, hw, clear: P && P.clr ? Math.max(0.1, P.clr * 0.7) : S && S.bottom ? Math.max(0.12, S.bottom * 0.75) : 0.15 };
    feet.set(kind, f);
    return f;
}

export function newFit() { return { y: 0, sp: 0, sr: 0, qx: 0, qy: 0, qz: 0, qw: 1, ready: false, x: 1e9, z: 1e9, yaw: 0 }; }

export function fitGround(world, hl, hw, x, z, yaw, yHint, out, smooth = 1, clear = 0.12) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    // the wheels: front left, front right, rear left, rear right (the car's x is its left, z forwards)
    LX[0] = hw; LZ[0] = hl; LX[1] = -hw; LZ[1] = hl; LX[2] = hw; LZ[2] = -hl; LX[3] = -hw; LZ[3] = -hl;
    for (let k = 0; k < 4; k++) H[k] = world.groundAt(x + LX[k] * c + LZ[k] * s, z - LX[k] * s + LZ[k] * c, yHint + 1);
    let sp = ((H[0] + H[1]) - (H[2] + H[3])) / (4 * hl);
    let sr = ((H[0] + H[2]) - (H[1] + H[3])) / (4 * hw);
    if (smooth < 1 && out.ready) { sp = out.sp + (sp - out.sp) * smooth; sr = out.sr + (sr - out.sr) * smooth; }
    out.sp = sp; out.sr = sr;
    // the origin sits where the highest wheel needs it: every tyre on the plane or above the ground
    let y = -1e9;
    for (let k = 0; k < 4; k++) { const d = H[k] - (sp * LZ[k] + sr * LX[k]); if (d > y) y = d; }
    // ... and the belly clears what lies between the axles (a crest's ridge under the middle of the car)
    const mid = world.groundAt(x, z, yHint + 1) - clear;
    if (mid > y) y = mid;
    out.y = y;
    _e.set(-Math.atan(sp), yaw, Math.atan(sr));
    _q.setFromEuler(_e);
    out.qx = _q.x; out.qy = _q.y; out.qz = _q.z; out.qw = _q.w;
    out.x = x; out.z = z; out.yaw = yaw;
    out.ready = true;
    return out;
}

// ---------------------------------------------------------------- a body folded below the wheel line
// A crash folds the nose and the sill, a landing on the roof pushes the roof in: the metal can end up lower than the plane the tyres
// stand on, that is, in the road. After the shape of a car has changed, no vertex of its body or its panels is left lower than 12 mm
// above that plane (the car's own ground: the origin of the model, y = 0, which the group carries up and down hills with it). A panel
// that has swung open (turned) is left alone. Cost: one pass over the vertices of the meshes, once for each change of shape (a
// crash, a pass of the soft body's skin that moved something), never in an ordinary frame.
const FLOOR = 0.012;
const _meshes = [];
const PX = 3, PZ = 5;
export function floorCar(car) {
    const g = car.group;
    if (!g) return 0;
    _meshes.length = 0;
    const skip = new Set();      // (small: made at a change of shape only)
    for (const w of car.wheelMeshes || []) { skip.add(w.pivot); if (w.sus) skip.add(w.sus); }
    for (const w of car.extraWheelMeshes || []) skip.add(w.pivot);
    const walk = (o) => {
        if (skip.has(o)) return;
        if (o.isMesh && !o.isInstancedMesh && o.geometry && o.geometry.attributes.position) _meshes.push(o);
        for (let i = 0; i < o.children.length; i++) walk(o.children[i]);
    };
    walk(g);
    const cg = car.cg, lim0 = -cg + FLOOR;
    // ... and while every vertex is at hand: the lowest one of each cell of the footprint (three across, five along), in the car's frame
    // as the body stands now: where the picture comes nearest the ground (car.groundBody reads these instead of the body as built)
    const P = car._probeNow || (car._probeNow = new Float32Array(PX * PZ * 3));
    P.fill(1e9);
    const hw = car.hw * 1.02, hl = car.hl * 1.02;
    let moved = 0;
    for (let m = 0; m < _meshes.length; m++) {
        const mesh = _meshes[m];
        // where the mesh's own origin is, in the group's frame: only for a mesh that is not turned (a closed panel)
        let ox = 0, oy = 0, oz = 0, ok = true;
        for (let n = mesh; n && n !== g; n = n.parent) {
            if (n.quaternion.w < 0.9995 || n.scale.y !== 1) { ok = false; break; }
            ox += n.position.x; oy += n.position.y; oz += n.position.z;
        }
        if (!ok) continue;
        const attr = mesh.geometry.attributes.position, a = attr.array, lim = lim0 - oy;
        let any = false;
        for (let i = 0; i < a.length; i += 3) {
            if (a[i + 1] < lim) { a[i + 1] = lim; any = true; moved++; }
            const cx = Math.floor((a[i] + ox + hw) / (2 * hw) * PX), cz = Math.floor((a[i + 2] + oz + hl) / (2 * hl) * PZ);
            const o = ((cz < 0 ? 0 : cz >= PZ ? PZ - 1 : cz) * PX + (cx < 0 ? 0 : cx >= PX ? PX - 1 : cx)) * 3;
            const y = a[i + 1] + oy + cg;       // (in the model's frame: up from the ground between the axles)
            if (y < P[o + 1]) { P[o] = a[i] + ox; P[o + 1] = y; P[o + 2] = a[i + 2] + oz; }
        }
        if (any) attr.needsUpdate = true;
    }
    _meshes.length = 0;
    return moved;
}

// ---------------------------------------------------------------- a panel that hangs or lies in the road
// A bumper held by one mount, a door on its strap, a bonnet that has come loose: the solver moves them as it moves their own few
// nodes, and the mesh round those nodes can hang below the ground (a bumper 15 to 55 cm in the road after a crash). Each loose panel
// is lifted by as much as its lowest corner is under the ground (the eight corners of its box, read once from its vertices as built).
// Called after the panel's pose was set for the frame (cage.js applySoftState); loose panels only, so a car that has lost none pays
// nothing.
const _c = new THREE.Vector3(), _qi = new THREE.Quaternion(), _up = new THREE.Vector3();
export function liftPanel(car, p) {
    const world = car.world;
    if (!world.groundAt || !p.mesh) return;
    let bb = p.liftBox;
    if (!bb) {
        const a = (p.base || p.mesh.geometry.attributes.position.array);
        bb = p.liftBox = new Float32Array([1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
        for (let i = 0; i < a.length; i += 3) for (let k = 0; k < 3; k++) { const v = a[i + k]; if (v < bb[k]) bb[k] = v; if (v > bb[k + 3]) bb[k + 3] = v; }
    }
    p.mesh.updateWorldMatrix(true, false);
    let pen = 0;
    for (let k = 0; k < 8; k++) {
        _c.set(k & 1 ? bb[3] : bb[0], k & 2 ? bb[4] : bb[1], k & 4 ? bb[5] : bb[2]).applyMatrix4(p.mesh.matrixWorld);
        const d = world.groundAt(_c.x, _c.z, _c.y + 1.2) - _c.y;
        if (d > pen) pen = d;
    }
    if (pen < 0.004) return;
    // up, in the frame the panel's pivot is placed in (the body's, under the car's group)
    _qi.copy(car.group.quaternion).invert();
    _up.set(0, Math.min(pen, 0.6), 0).applyQuaternion(_qi);
    p.pivot.position.add(_up);
}
