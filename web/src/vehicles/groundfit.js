// How a car stands on the ground, worked out the same way everywhere (parked cars, traffic, a car put
// down by spawn or teleport): the ground is read under the four wheels (not under one point at the
// middle), a plane is fitted through them, the car is tilted to that plane (pitch along it, roll across)
// and set at the height at which no tyre is under the ground.
//
//   const fit = newFit();
//   fitGround(world, hl, hw, x, z, yaw, yHint, fit, smooth)
//   fit.y                    where the origin of the car (on the ground, midway between the axles) goes
//   fit.sp, fit.sr           the slope under the car, along it (+ rises forwards) and across (+ rises to the left)
//   fit.qx .. fit.qw         the car's orientation: yaw, then pitch and roll to the plane
//   footprintOf(kind)        { hl, hw }: half the wheelbase and half the track of a model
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
    f = { hl, hw };
    feet.set(kind, f);
    return f;
}

export function newFit() { return { y: 0, sp: 0, sr: 0, qx: 0, qy: 0, qz: 0, qw: 1, ready: false, x: 1e9, z: 1e9, yaw: 0 }; }

export function fitGround(world, hl, hw, x, z, yaw, yHint, out, smooth = 1) {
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
    out.y = y;
    _e.set(-Math.atan(sp), yaw, Math.atan(sr));
    _q.setFromEuler(_e);
    out.qx = _q.x; out.qy = _q.y; out.qz = _q.z; out.qw = _q.w;
    out.x = x; out.z = z; out.yaw = yaw;
    out.ready = true;
    return out;
}
