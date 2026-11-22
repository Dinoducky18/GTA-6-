// Vehicle against vehicle: oriented boxes in the ground plane, pushed apart and given an
// impulse at the contact point that respects both masses and their turning inertia.
// Both cars are dented where they meet.

import * as THREE from 'three';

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
export function boxBox(A, B, out = null) {
    const dx = A.x - B.x, dz = A.z - B.z;
    let best = 1e9, nx = 0, nz = 0;
    for (let k = 0; k < 4; k++) {
        const x = k === 0 ? A.fx : k === 1 ? -A.fz : k === 2 ? B.fx : -B.fz;
        const z = k === 0 ? A.fz : k === 1 ? A.fx : k === 2 ? B.fz : B.fx;
        const ra = A.hl * Math.abs(A.fx * x + A.fz * z) + A.hw * Math.abs(-A.fz * x + A.fx * z);
        const rb = B.hl * Math.abs(B.fx * x + B.fz * z) + B.hw * Math.abs(-B.fz * x + B.fx * z);
        const d = dx * x + dz * z;
        const o = ra + rb - Math.abs(d);
        if (o <= 0) return null;
        if (o < best) { best = o; const s = d >= 0 ? 1 : -1; nx = x * s; nz = z * s; }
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

export function collideVehicles(game) {
    const list = game.vehicles;
    for (let i = 0; i < list.length; i++) {
        const a = list[i];
        if (!a.mass) continue;
        for (let j = i + 1; j < list.length; j++) {
            const b = list[j];
            if (!b.mass) continue;
            const pa = a.pos, pb = b.pos;
            const dx = pa.x - pb.x, dz = pa.z - pb.z;
            const r = (a.hl || 2.3) + (b.hl || 2.3);
            if (dx * dx + dz * dz > r * r) continue;
            if (Math.abs(pa.y - pb.y) > 2.5) continue;
            const c = boxBox(boxOf(a, BA), boxOf(b, BB), CONTACT);
            if (!c) continue;
            resolve(a, b, c, game);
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
    const e = 0.2;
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
        if (a.crash && (a.collisionCooldown || 0) <= 0) { a.collisionCooldown = 0.15; a.crash(c.px, y, c.pz, c.nx, c.nz, impact); }
        if (b.crash && (b.collisionCooldown || 0) <= 0) { b.collisionCooldown = 0.15; b.crash(c.px, y, c.pz, -c.nx, -c.nz, impact); }
        if (game.onCarHit) game.onCarHit(a, b, impact, vaN, vbN);
    }
}
