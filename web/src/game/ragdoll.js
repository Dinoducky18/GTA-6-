// An active ragdoll: fifteen points (pelvis, chest, head, shoulders, elbows, hands, hips,
// knees, ankles) held together by sticks, moved by their own momentum and gravity,
// kept out of the ground (whatever its shape: steps, kerbs, slopes) and out of cars
// (a bonnet to roll over, a roof), with joints that only bend the way joints do. It is
// "active" in that muscles still act on it for a moment: the hands go out towards where
// the body is falling, and the knees and the neck hold a little before they give.
//
// A figure that is knocked down is handed to one of these (people.js), drawn from its
// points (Figure.solvePoints), and blended back into the getting-up clip when it has
// come to rest and may get up. Far away, the canned poses do instead.
//
//   const r = pool.take(fig, vx, vy, vz)     start from the figure's pose with a velocity (m/s)
//   r.step(dt, ground, cars)                 ground(x, z, yNear) -> y; cars: [{ M inverse 4x4, hw, hl, top, bonnet, vel }]
//   fig.solvePoints(r.p)                     the figure follows the points
//   r.still                                  seconds it has lain still

import * as THREE from 'three';

const N = 15, H = 1 / 120;
export const RP = { pelvis: 0, chest: 1, head: 2, shL: 3, elL: 4, haL: 5, shR: 6, elR: 7, haR: 8, hipL: 9, knL: 10, anL: 11, hipR: 12, knR: 13, anR: 14 };
const RADIUS = [0.11, 0.12, 0.1, 0.07, 0.045, 0.04, 0.07, 0.045, 0.04, 0.09, 0.055, 0.05, 0.09, 0.055, 0.05];
const MASS = [9, 12, 5, 3, 2, 1, 3, 2, 1, 5, 4, 2, 5, 4, 2];
// sticks: bones, and braces that keep the trunk a trunk (stiffness 1 rigid .. 0.2 loose)
const STICKS = [
    [0, 1, 1], [1, 2, 1], [1, 3, 1], [1, 6, 1], [3, 6, 1], [0, 9, 1], [0, 12, 1], [9, 12, 1], [3, 9, 0.8], [6, 12, 0.8], [3, 12, 0.8], [6, 9, 0.8], [1, 9, 0.9], [1, 12, 0.9],
    [2, 3, 0.5], [2, 6, 0.5], [3, 4, 1], [4, 5, 1], [6, 7, 1], [7, 8, 1], [9, 10, 1], [10, 11, 1], [12, 13, 1], [13, 14, 1],
];
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _f = new THREE.Vector3();

export class Ragdoll {
    constructor() {
        this.p = new Float32Array(N * 3); this.o = new Float32Array(N * 3); this.len = new Float32Array(STICKS.length);
        this.fig = null; this.t = 0; this.still = 0; this.fall = new THREE.Vector3(); this.tone = 1;
    }
    // Take over a figure as it is posed now. v: its velocity; the body also gets a little spin from where it was hit.
    start(fig, vx, vy, vz, tone = 1) {
        const f = fig.f, p = this.p, set = (i, v) => { p[i * 3] = v.x; p[i * 3 + 1] = v.y; p[i * 3 + 2] = v.z; };
        this.fig = fig; this.t = 0; this.still = 0; this.tone = tone;
        // the sticks' lengths come from the figure standing straight
        const pose = fig.pose.slice(), ik = { ...fig.ik };
        fig.pose.fill(0); fig.ik.handL = fig.ik.handR = fig.ik.footL = fig.ik.footR = null;
        fig.solve(); this.read(fig);
        for (let s = 0; s < STICKS.length; s++) { const [a, b] = STICKS[s]; this.len[s] = Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]); }
        fig.pose.set(pose); Object.assign(fig.ik, ik);
        fig.solve(); this.read(fig);
        void set; void f;
        const dt = H;
        this.acc = 0;
        for (let i = 0; i < N; i++) {
            // the top of the body is thrown a little harder than the feet: it goes over
            const k = 0.75 + 0.5 * (p[i * 3 + 1] - fig.f.base.p.y) / 1.7;
            this.o[i * 3] = p[i * 3] - vx * dt * k; this.o[i * 3 + 1] = p[i * 3 + 1] - vy * dt; this.o[i * 3 + 2] = p[i * 3 + 2] - vz * dt * k;
        }
        this.fall.set(vx, 0, vz);
        if (this.fall.lengthSq() < 0.01) this.fall.set(0, 0, 1).applyQuaternion(fig.f.pelvis.q);
        this.fall.normalize();
        return this;
    }
    read(fig) {
        const f = fig.f, p = this.p, set = (i, v, dy = 0) => { p[i * 3] = v.x; p[i * 3 + 1] = v.y + dy; p[i * 3 + 2] = v.z; };
        set(0, f.pelvis.p); set(1, f.neck.p); _v.set(0, fig.dims.headTop * 0.55, 0).applyQuaternion(f.head.q).add(f.head.p); set(2, _v);
        set(3, f.uaL.p); set(4, f.faL.p); set(5, f.hL.p); set(6, f.uaR.p); set(7, f.faR.p); set(8, f.hR.p);
        set(9, f.thL.p); set(10, f.shL.p); set(11, f.ftL.p); set(12, f.thR.p); set(13, f.shR.p); set(14, f.ftR.p);
    }

    step(dt, ground, cars) {
        // fixed steps of 1/120 s, as many as the frame's time holds (at most six)
        const p = this.p, o = this.o, h = H;
        this.acc = Math.min(this.acc + dt, 6 * h);
        const n = Math.floor(this.acc / h);
        this.acc -= n * h;
        let moved = 0;
        this.t += dt;
        const act = Math.max(0, 1 - this.t / 0.7) * this.tone;        // what is left of the muscles' say
        const vmax = 14 * h;
        for (let s = 0; s < n; s++) {
            for (let i = 0; i < N; i++) {
                const a = i * 3;
                let vx = (p[a] - o[a]) * 0.994, vy = (p[a + 1] - o[a + 1]) * 0.994, vz = (p[a + 2] - o[a + 2]) * 0.994;
                const v = Math.hypot(vx, vy, vz);
                if (v > vmax) { vx *= vmax / v; vy *= vmax / v; vz *= vmax / v; }
                o[a] = p[a]; o[a + 1] = p[a + 1]; o[a + 2] = p[a + 2];
                p[a] += vx; p[a + 1] += vy - 9.8 * h * h; p[a + 2] += vz;
            }
            if (act > 0) {
                // hands out towards the fall, a little below the shoulders (a spring: an acceleration, not a jump)
                for (const [sh, ha] of [[3, 5], [6, 8]]) for (let c = 0; c < 3; c++) { const want = p[sh * 3 + c] + (c === 1 ? -0.18 : this.fall.getComponent(c) * 0.5); p[ha * 3 + c] += (want - p[ha * 3 + c]) * act * 260 * h * h; }
                // the neck still holds the head up a little
                p[2 * 3 + 1] += act * 4 * h * h;
            }
            for (let it = 0; it < 3; it++) {
                for (let k = 0; k < STICKS.length; k++) {
                    const [a, b, st] = STICKS[k], ia = a * 3, ib = b * 3;
                    const dx = p[ib] - p[ia], dy = p[ib + 1] - p[ia + 1], dz = p[ib + 2] - p[ia + 2], l = Math.hypot(dx, dy, dz) || 1e-6;
                    const d = (l - this.len[k]) / l * st, wa = MASS[b] / (MASS[a] + MASS[b]), wb = 1 - wa;
                    p[ia] += dx * d * wa; p[ia + 1] += dy * d * wa; p[ia + 2] += dz * d * wa;
                    p[ib] -= dx * d * wb; p[ib + 1] -= dy * d * wb; p[ib + 2] -= dz * d * wb;
                }
                this.joints();
            }
            // the ground, with friction; cars
            for (let i = 0; i < N; i++) {
                const a = i * 3, gy = ground(p[a], p[a + 2], p[a + 1] + 0.5) + RADIUS[i];
                if (p[a + 1] < gy) {
                    p[a + 1] = gy;
                    const fr = 0.45;      // (what is left of the slide each step)
                    o[a] = p[a] - (p[a] - o[a]) * fr; o[a + 2] = p[a + 2] - (p[a + 2] - o[a + 2]) * fr;
                    if (p[a + 1] - o[a + 1] < 0) o[a + 1] = p[a + 1] + (p[a + 1] - o[a + 1]) * 0.15;
                }
                if (cars) for (const c of cars) this.car(i, c, h);
            }
        }
        if (n) { for (let i = 0; i < N * 3; i++) moved = Math.max(moved, Math.abs(p[i] - o[i])); this.still = moved / h < 0.25 ? this.still + dt : 0; }
    }

    // knees and elbows bend one way only; the head stays off the pelvis
    joints() {
        const p = this.p;
        const get = (i, out) => out.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
        // forward of the body: across the hips and up the spine
        _a.set(p[27] - p[36], p[28] - p[37], p[29] - p[38]); _b.set(p[3] - p[0], p[4] - p[1], p[5] - p[2]);
        _f.crossVectors(_a, _b).normalize();
        for (const [hip, kn, an, sg] of [[9, 10, 11, 1], [12, 13, 14, 1], [3, 4, 5, -1], [6, 7, 8, -1]]) {
            // the knee must not be behind the line from hip to ankle (the elbow not in front of shoulder to hand)
            get(hip, _a); get(an, _b); get(kn, _v);
            _b.sub(_a); const l2 = _b.lengthSq() || 1e-6, t = Math.max(0, Math.min(1, _v.clone().sub(_a).dot(_b) / l2));
            _a.addScaledVector(_b, t);
            const d = _v.sub(_a).dot(_f) * sg;
            if (d < 0.015) { const k = (0.015 - d) * sg * 0.5; p[kn * 3] += _f.x * k; p[kn * 3 + 1] += _f.y * k; p[kn * 3 + 2] += _f.z * k; }
        }
        const dx = p[6] - p[0], dy = p[7] - p[1], dz = p[8] - p[2], l = Math.hypot(dx, dy, dz) || 1e-6, min = this.len[0] + this.len[1] * 0.75;
        if (l < min) { const k = (min - l) / l; p[6] += dx * k; p[7] += dy * k; p[8] += dz * k; }
    }

    // out of a car's body (a box up to the bonnet over its whole length, a higher one over the cabin)
    car(i, c, h) {
        const p = this.p, o = this.o, a = i * 3, r = RADIUS[i];
        _v.set(p[a], p[a + 1], p[a + 2]).applyMatrix4(c.inv);
        const cabin = Math.abs(_v.z + c.hl * 0.1) < c.hl * 0.5, top = cabin ? c.top : c.bonnet;
        const px = c.hw + r - Math.abs(_v.x), pz = c.hl + r - Math.abs(_v.z), py = top + r - _v.y;
        if (px <= 0 || pz <= 0 || py <= 0 || _v.y < -0.2) return;
        // out by the nearest way: usually up onto it
        if (py < px && py < pz) _v.y += py; else if (px < pz) _v.x += px * Math.sign(_v.x || 1); else _v.z += pz * Math.sign(_v.z || 1);
        _v.applyMatrix4(c.M);
        p[a] = _v.x; p[a + 1] = _v.y; p[a + 2] = _v.z;
        // carried along by the car
        if (c.vel) { o[a] += (p[a] - c.vel.x * h - o[a]) * 0.25; o[a + 2] += (p[a + 2] - c.vel.z * h - o[a + 2]) * 0.25; }
    }
}

// A few ragdolls, made once: someone knocked down takes one and gives it back.
export class RagdollPool {
    constructor(n = 10) { this.free = []; for (let i = 0; i < n; i++) this.free.push(new Ragdoll()); }
    take(fig, vx, vy, vz, tone) { const r = this.free.pop(); return r ? r.start(fig, vx, vy, vz, tone) : null; }
    give(r) { if (r && !this.free.includes(r)) { r.fig = null; this.free.push(r); } }
}
