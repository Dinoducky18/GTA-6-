// An active ragdoll: sixteen points (pelvis, chest, head, shoulders, elbows, hands, hips,
// knees, ankles and the middle of the spine) with the masses of the body's parts (a
// 75 kg person split as the textbooks split it), held together by rigid bones, moved by
// their own momentum and gravity in fixed steps of 1/120 s. Each bone is a capsule for
// collisions (the middle of a thigh lying over a kerb's edge counts, not only its ends).
//
// Joints bend only as joints do: hinges for the knees (0-150 deg, backwards) and elbows
// (0-150 deg, forwards) with a little twist allowed (the hip's and the upper arm's turn),
// a box of angles for each hip (flexion 120, extension 20, out 45, in 20 deg), a wide cone
// for each shoulder, the spine bending forward 55 deg, back 25, sideways 30 and twisting
// 35 deg, the neck likewise. The limits are soft (a part of the excess taken out per pass)
// and damped where they hold, so limbs neither flop like rope nor lock stiff.
//
// What it touches: the ground of any shape (steps and kerbs are faces it runs into, not
// ramps it pops up), with friction (it tumbles and rolls, then stops: no ice) and little
// bounce; walls and props (world colliders: boxes, turned boxes and circles); cars, by
// their real side profile (bumper, bonnet, windscreen, roof, boot), which carry what lies on
// them by friction and push what is in front of them; water (it sinks slowly, floats with
// the lungs up and is held back by drag); and other ragdolls (ragdolls.js).
//
// It is "active": muscles act on it while it has tone (ragbehave.js decides what they do:
// stagger and step to catch the fall, hands out towards where it falls, brace for a car,
// clutch a wound, writhe a little on the ground, or nothing when dead).
//
//   const r = pool.take(fig, vx, vy, vz, tone, opts)   start from the figure's pose with a velocity (m/s)
//   r.step(dt, ground, cars, env)      ground(x, z, yNear) -> y; cars: [carBox()]; env: { cols, water(x, z), lod }
//   r.hit(x, y, z, dx, dy, dz, imp)    a bullet (imp in N s) at that point, along that direction
//   r.blast(x, y, z, power, cover)     a blast: power is the push in m/s at 1 m
//   fig.solvePoints(r.p)               the figure follows the points
//   r.still                            seconds it has lain still; r.sleeping once it rests

import * as THREE from 'three';

const N = 16, H = 1 / 120, G = 9.8;
export const RP = { pelvis: 0, chest: 1, head: 2, shL: 3, elL: 4, haL: 5, shR: 6, elR: 7, haR: 8, hipL: 9, knL: 10, anL: 11, hipR: 12, knR: 13, anR: 14, belly: 15 };
// collision radius of each point (m)
const RADIUS = [0.12, 0.1, 0.1, 0.07, 0.05, 0.045, 0.07, 0.05, 0.045, 0.09, 0.06, 0.055, 0.09, 0.06, 0.055, 0.12];
// masses (kg) of a 75 kg body: head 4.9, the trunk's three blocks and the limbs by the textbook fractions
export const MASS = [5.3, 9.3, 4.9, 5.1, 1.65, 1.05, 5.1, 1.65, 1.05, 6.4, 5.5, 2.8, 6.4, 5.5, 2.8, 10.4];
const IM = MASS.map((m) => 1 / m);
// bones (rigid): the upper trunk (neck base, shoulders, mid-spine) and the lower trunk
// (mid-spine, hips, pelvis) are each a rigid block; they meet at the mid-spine, where the
// spine's limits hold them
const STICKS = [
    [1, 3], [1, 6], [3, 6], [3, 15], [6, 15], [1, 15],
    [0, 9], [0, 12], [9, 12], [15, 9], [15, 12], [0, 15],
    [1, 2], [3, 4], [4, 5], [6, 7], [7, 8], [9, 10], [10, 11], [12, 13], [13, 14],
];
const NS = STICKS.length;
// the coordinates of the trunk's points (pelvis, neck, head, mid-spine): what "the body has stopped" is judged by
const TRUNK3 = new Uint8Array(N * 3); for (const i of [0, 1, 2, 15]) TRUNK3[i * 3] = TRUNK3[i * 3 + 1] = TRUNK3[i * 3 + 2] = 1;
const UPPER = [1, 3, 6, 2], LOWER = [0, 9, 12], SHOULDERS = [3, 6, 1], HIPS = [9, 12, 0];
const SA = new Uint8Array(STICKS.map((s) => s[0])), SB = new Uint8Array(STICKS.map((s) => s[1]));
// capsules whose middles are also kept out of things: thighs, shins, upper arms, forearms, the two halves of the trunk
const CAPS = [[9, 10, 0.075], [10, 11, 0.055], [12, 13, 0.075], [13, 14, 0.055], [3, 4, 0.05], [4, 5, 0.045], [6, 7, 0.05], [7, 8, 0.045], [0, 15, 0.12], [15, 1, 0.11]];
// pairs that must not pass through each other (the body itself): knees, ankles, hands against the trunk
const SELF = [[10, 13, 0.13], [11, 14, 0.12], [10, 14, 0.11], [13, 11, 0.11], [5, 15, 0.16], [8, 15, 0.16], [5, 0, 0.15], [8, 0, 0.15], [5, 1, 0.14], [8, 1, 0.14], [4, 15, 0.16], [7, 15, 0.16], [2, 5, 0.13], [2, 8, 0.13],
    // (a knee or an elbow folds until the calf meets the thigh, the forearm the upper arm)
    [11, 9, 0.2], [14, 12, 0.2], [5, 3, 0.11], [8, 6, 0.11]];
// how much each point floats (the lungs most)
const FLOAT = [1.0, 1.12, 0.95, 1.0, 0.9, 0.9, 1.0, 0.9, 0.9, 0.97, 0.93, 0.9, 0.97, 0.93, 0.9, 1.08];
const DEG = Math.PI / 180;
// (round 28) MU_CAR 0.5 -> 0.7: a body struck at speed is caught by the bonnet and the windscreen (the glass cracks and
// pockets it) instead of sliding up over the roof; thrown distances now follow accident reconstruction (Searle's
// range): 70 km/h 29.5 m (29-42), 50 km/h 22.6 m (15-21), 30 km/h 10.4 m (5-8); web/test/ragdoll_phys.test.mjs
const MU_GROUND = 0.75, MU_CAR = 0.7, BOUNCE = 0.08, REST = G * H * H;

const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const _Lp = new THREE.Vector3(), _Up = new THREE.Vector3(), _Fp = new THREE.Vector3(), _Lc = new THREE.Vector3(), _Uc = new THREE.Vector3(), _Fc = new THREE.Vector3();
const _C = new THREE.Vector3(), _S1 = new THREE.Vector3(), _S2 = new THREE.Vector3();
const _col = { nx: 0, nz: 0, depth: 0 };
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// an angle (-pi..pi) into [lo, hi], by the nearer end round the circle
const wrap = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
const clampA = (a, lo, hi) => (a >= lo && a <= hi ? a : Math.abs(wrap(lo - a)) < Math.abs(wrap(a - hi)) ? lo : hi);

// Push a circle out of a world collider (game/world/collision.js's shapes). Same as collision.js circleVs.
function circleOut(c, x, z, r, out) {
    if (c.type === 1) {
        const dx = x - c.x, dz = z - c.z, d2 = dx * dx + dz * dz, rr = r + c.r;
        if (d2 >= rr * rr) return false;
        const d = Math.sqrt(d2) || 1e-4;
        out.nx = dx / d; out.nz = dz / d; out.depth = rr - d;
        return true;
    }
    let lx = x - c.x, lz = z - c.z, cs = 1, sn = 0;
    if (c.type === 2) { cs = c.cos; sn = c.sin; const a = lx * cs + lz * sn, b = -lx * sn + lz * cs; lx = a; lz = b; }
    const qx = clamp(lx, -c.hx, c.hx), qz = clamp(lz, -c.hz, c.hz);
    let nx = lx - qx, nz = lz - qz, depth;
    const d2 = nx * nx + nz * nz;
    if (d2 > 1e-10) { const d = Math.sqrt(d2); if (d >= r) return false; nx /= d; nz /= d; depth = r - d; }
    else { const ex = c.hx - Math.abs(lx), ez = c.hz - Math.abs(lz); if (ex < ez) { nx = Math.sign(lx) || 1; nz = 0; depth = ex + r; } else { nx = 0; nz = Math.sign(lz) || 1; depth = ez + r; } }
    out.nx = nx * cs - nz * sn; out.nz = nx * sn + nz * cs; out.depth = depth;
    return true;
}

export class Ragdoll {
    constructor() {
        this.p = new Float32Array(N * 3); this.o = new Float32Array(N * 3); this.len = new Float32Array(NS);
        this.gy = new Float32Array(N + CAPS.length); this.gx = new Float32Array(N + CAPS.length).fill(1e9); this.gz = new Float32Array(N + CAPS.length); this.gyy = new Float32Array(N + CAPS.length);
        this.touch = new Uint8Array(N); this.push = new Float32Array(N); this.pf = new Float32Array(N * 3);        // touching something this step (for the behaviour layer)
        this.fig = null; this.t = 0; this.still = 0; this.fall = new THREE.Vector3(); this.tone = 1; this.acc = 0;
        this.sleeping = false; this.calm = 0; this.settle = 0; this.lod = 0; this.skip = 0;
        this.brain = null; this.wound = -1; this.alive = false; this.cause = ''; this.limb = new Float32Array(4);
        this.thigh = 0.45; this.shin = 0.45;
        this.ax = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(1, 0, 0)];      // the elbows' hinge axes
    }
    // Take over a figure as it is posed now. v: its velocity; tone: what the muscles have (0 dead .. 1);
    // opts: { cause, alive, hitBy: carBox(), speed, wound: point }.
    start(fig, vx, vy, vz, tone = 1, opts = {}) {
        const p = this.p;
        this.fig = fig;
        // the bones' lengths come from the figure standing straight
        const pose = fig.pose.slice(), ik = { ...fig.ik };
        fig.pose.fill(0); fig.ik.handL = fig.ik.handR = fig.ik.footL = fig.ik.footR = null;
        fig.solve(); this.read(fig);
        this.lengths();
        fig.pose.set(pose); Object.assign(fig.ik, ik);
        fig.solve(); this.read(fig);
        return this.begin(vx, vy, vz, tone, opts, fig.f.base.p.y);
    }
    // Start from sixteen points (a body that was asleep, a test): the lengths from `rest` if given.
    startFrom(pts, vx, vy, vz, tone = 0, opts = {}, rest = null) {
        if (rest) { this.p.set(rest); this.lengths(); }
        this.p.set(pts.subarray ? pts.subarray(0, N * 3) : pts);
        if (!rest && !(this.len[0] > 0)) this.lengths();
        return this.begin(vx, vy, vz, tone, opts, Math.min(this.p[34], this.p[43]) - 0.06);
    }
    lengths() {
        const p = this.p;
        for (let s = 0; s < NS; s++) { const a = SA[s] * 3, b = SB[s] * 3; this.len[s] = Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]); }
        this.thigh = (this.len[17] + this.len[19]) / 2; this.shin = (this.len[18] + this.len[20]) / 2;
        this.upper = (this.len[13] + this.len[15]) / 2; this.fore = (this.len[14] + this.len[16]) / 2;
        this.restLen = Float32Array.from(this.len);
    }
    begin(vx, vy, vz, tone, opts, baseY) {
        const p = this.p, o = this.o;
        this.t = 0; this.still = 0; this.tone = tone; this.acc = 0; this.sleeping = false; this.calm = 0; this.settle = 0; this.skip = 0; this.trunkCalm = 0; this.slack = 0;
        this.gx.fill(1e9);
        this.cause = opts.cause || ''; this.alive = opts.alive !== undefined ? !!opts.alive : tone > 0.5;
        this.wound = opts.wound !== undefined ? opts.wound : -1;
        this.hitBy = opts.hitBy || null;
        this.frames(); this.ax[0].copy(_Lc); this.ax[1].copy(_Lc);
        const h = H;
        for (let i = 0; i < N; i++) {
            // the top of the body is thrown a little harder than the feet: it goes over
            const k = this.hitBy ? 1 : 0.75 + 0.5 * (p[i * 3 + 1] - baseY) / 1.7;
            o[i * 3] = p[i * 3] - vx * h * k; o[i * 3 + 1] = p[i * 3 + 1] - vy * h; o[i * 3 + 2] = p[i * 3 + 2] - vz * h * k;
        }
        // struck by a car: what is below the bonnet is swept along at the car's speed, what is above it
        // stays where it was a moment longer (so the body turns over onto the bonnet, or, in front of a
        // tall front, is thrown ahead of it)
        const c = this.hitBy;
        if (c && c.vel) {
            for (let i = 0; i < N; i++) {
                _v.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]).applyMatrix4(c.inv);
                const front = c.prof ? c.prof[c.prof.length - 1] : c.bonnet;
                const k = c01(1.15 - (_v.y - front) / 0.35);
                o[i * 3] -= c.vel.x * h * k; o[i * 3 + 1] -= Math.max(0, c.vel.y) * h * k; o[i * 3 + 2] -= c.vel.z * h * k;
            }
        }
        this.fall.set(p[0] - o[0], 0, p[2] - o[2]);
        if (this.fall.lengthSq() < 1e-8) { _a.set(p[27] - p[36], 0, p[29] - p[38]); this.fall.set(-_a.z, 0, _a.x); if (this.fall.lengthSq() < 1e-8) this.fall.set(0, 0, 1); }
        this.fall.normalize();
        this.pf.set(p);
        if (this.brain) this.brain.start(this, opts);
        return this;
    }
    read(fig) {
        const f = fig.f, p = this.p, set = (i, v) => { p[i * 3] = v.x; p[i * 3 + 1] = v.y; p[i * 3 + 2] = v.z; };
        set(0, f.pelvis.p); set(1, f.neck.p); _v.set(0, fig.dims.headTop * 0.55, 0).applyQuaternion(f.head.q).add(f.head.p); set(2, _v);
        set(3, f.uaL.p); set(4, f.faL.p); set(5, f.hL.p); set(6, f.uaR.p); set(7, f.faR.p); set(8, f.hR.p);
        set(9, f.thL.p); set(10, f.shL.p); set(11, f.ftL.p); set(12, f.thR.p); set(13, f.shR.p); set(14, f.ftR.p);
        set(15, f.sp2.p);
    }

    // ------------------------------------------------------------------ pushes from outside
    // velocity added to point i (m/s along d)
    kick(i, dx, dy, dz, dv) { const o = this.o, h = H; o[i * 3] -= dx * dv * h; o[i * 3 + 1] -= dy * dv * h; o[i * 3 + 2] -= dz * dv * h; }
    // A bullet: the momentum `imp` (N s) given at the point of the body nearest (x, y, z), shared between
    // the two ends of the bone it struck by where along it. Returns the point struck (nearest end).
    hit(x, y, z, dx, dy, dz, imp) {
        const p = this.p;
        let best = 1e9, bi = 0, bj = -1, bt = 0;
        for (let i = 0; i < N; i++) { const d = (p[i * 3] - x) ** 2 + (p[i * 3 + 1] - y) ** 2 + (p[i * 3 + 2] - z) ** 2; if (d < best) { best = d; bi = i; bj = -1; } }
        for (const [a, b] of CAPS) {
            _a.set(p[a * 3], p[a * 3 + 1], p[a * 3 + 2]); _b.set(p[b * 3] - _a.x, p[b * 3 + 1] - _a.y, p[b * 3 + 2] - _a.z);
            const t = c01(((x - _a.x) * _b.x + (y - _a.y) * _b.y + (z - _a.z) * _b.z) / (_b.lengthSq() || 1));
            const d = (_a.x + _b.x * t - x) ** 2 + (_a.y + _b.y * t - y) ** 2 + (_a.z + _b.z * t - z) ** 2;
            if (d < best - 1e-6) { best = d; bi = a; bj = b; bt = t; }
        }
        const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
        // three quarters at the point struck (shared by the bone's two ends by where along it), the rest
        // through the joints into the whole body
        const loc = imp * 0.75;
        if (bj < 0) this.kick(bi, dx, dy, dz, loc * IM[bi]);
        else { this.kick(bi, dx, dy, dz, loc * (1 - bt) * IM[bi]); this.kick(bj, dx, dy, dz, loc * bt * IM[bj]); }
        const share = imp * 0.25 / 75;
        for (let i = 0; i < N; i++) this.kick(i, dx, dy, dz, share);
        const at = bj >= 0 && bt > 0.5 ? bj : bi;
        if (this.brain) this.brain.hurt(this, at, dx, dz);
        this.wake();
        return at;
    }
    // A blast at (x, y, z): each point pushed away from it by power / distance^2 (m/s), lighter parts more,
    // with a lift off the ground; cover (0..1) is how much of it reaches the body.
    blast(x, y, z, power, cover = 1) {
        const p = this.p;
        for (let i = 0; i < N; i++) {
            let dx = p[i * 3] - x, dy = p[i * 3 + 1] - y, dz = p[i * 3 + 2] - z;
            const d2 = Math.max(0.8, dx * dx + dy * dy + dz * dz), d = Math.sqrt(d2);
            dx /= d; dy = dy / d + 0.45; dz /= d;
            const l = Math.hypot(dx, dy, dz);
            const dv = Math.min(28, power * cover / d2 * clamp(Math.sqrt(5 / MASS[i]), 0.75, 1.35));
            this.kick(i, dx / l, dy / l, dz / l, dv);
        }
        this.tone = Math.min(this.tone, 0.1);
        this.wake();
    }
    wake() { this.pf.set(this.p); this.sleeping = false; this.calm = 0; this.trunkCalm = 0; this.slack = 0; this.settle = 0; this.still = 0; this.acc = 0; }
    // the centre of mass (into out)
    com(out) {
        const p = this.p; let x = 0, y = 0, z = 0;
        for (let i = 0; i < N; i++) { x += p[i * 3] * MASS[i]; y += p[i * 3 + 1] * MASS[i]; z += p[i * 3 + 2] * MASS[i]; }
        return out.set(x / 75, y / 75, z / 75);
    }
    // lying face up (true) or face down: the chest's forward against the sky
    faceUp() {
        const p = this.p;
        _Lc.set(p[9] - p[18], p[10] - p[19], p[11] - p[20]);
        _Uc.set(p[3] - p[45], p[4] - p[46], p[5] - p[47]);
        _Fc.crossVectors(_Lc, _Uc);
        _Lp.set(p[27] - p[36], p[28] - p[37], p[29] - p[38]);
        _Up.set(p[45] - p[0], p[46] - p[1], p[47] - p[2]);
        _Fp.crossVectors(_Lp, _Up);
        return _Fc.normalize().y + _Fp.normalize().y >= 0;
    }

    // ------------------------------------------------------------------ the step
    step(dt, ground, cars, env) {
        if (this.sleeping) { this.still += dt; return; }
        const p = this.p, o = this.o, h = H;
        const lod = env && env.lod ? env.lod : 0;
        this.acc = Math.min(this.acc + dt, (lod > 1 ? 8 : 6) * h);
        let n = Math.floor(this.acc / h);
        this.acc -= n * h;
        this.t += dt;
        const its = lod ? 2 : 4;
        const cols = env && env.cols, water = env && env.water;
        // muscles: what is left of their say (a dead body loses it at once, the living keep it)
        if (!this.alive && !(this.brain && this.brain.mode === 'stagger')) this.tone = Math.max(0, this.tone - dt * 2.5);
        const vmax = 40 * h;
        for (let s = 0; s < n; s++) {
            // gravity, air, water
            for (let i = 0; i < N; i++) {
                const a = i * 3;
                let vx = (p[a] - o[a]) * 0.999, vy = (p[a + 1] - o[a + 1]) * 0.999, vz = (p[a + 2] - o[a + 2]) * 0.999;
                let gy = -G;
                if (water) {
                    const wl = water(p[a], p[a + 2]);
                    if (p[a + 1] < wl + RADIUS[i]) {
                        const sub = c01((wl + RADIUS[i] - p[a + 1]) / (2 * RADIUS[i]));
                        gy += G * FLOAT[i] * 1.02 * sub;
                        const k = 1 - sub * 5 * h;
                        vx *= k; vy *= 1 - sub * 9 * h; vz *= k;
                    }
                }
                const v = Math.hypot(vx, vy, vz);
                if (v > vmax) { vx *= vmax / v; vy *= vmax / v; vz *= vmax / v; }
                o[a] = p[a]; o[a + 1] = p[a + 1]; o[a + 2] = p[a + 2];
                p[a] += vx; p[a + 1] += vy + gy * h * h; p[a + 2] += vz;
            }
            this.damp(0.015 + 0.06 * this.tone);
            // slow for a while and nothing in it trying to move: it settles (the last creep and rocking go)
            if (this.settle > 0.3) { const k = Math.min(0.25, (this.settle - 0.3) * 0.2); for (let i = 0; i < N * 3; i++) o[i] += (p[i] - o[i]) * k; }
            // lying slack (down, the muscles let go, the trunk no longer tumbling): flesh and clothes soak
            // the motion up within a second or two. On uneven ground (stairs) the joints' limits pressing a
            // limb against a step's edge, and a point caught by the next step's edge, kept feeding small
            // kicks into a body lying slack, which then never came to rest; this takes them out
            else if (this.slack > 0.4) { const k = Math.min(0.2, (this.slack - 0.4) * 0.15); for (let i = 0; i < N * 3; i++) o[i] += (p[i] - o[i]) * k; }
            // in the water up to the hips: floating, not standing or writhing
            this.inWater = !!water && p[1] < water(p[0], p[2]);
            if (this.brain && this.tone > 0.01) this.brain.act(this, h, ground);
            this.push.fill(0);
            for (let it = 0; it < its; it++) {
                this.sticks();
                // (a limb jammed where a limit and a wall or the ground disagree: after a second of settling the
                // limit gives way rather than fight the contact for ever)
                this.joints((it === its - 1 ? 0.6 : 0.4) * (Math.max(this.settle, this.slack - 0.5) > 1 ? Math.max(0.1, 2 - Math.max(this.settle, this.slack - 0.5)) : 1));
                if (!lod) this.self();
                if (this.brain && this.tone > 0.01) this.brain.hold(this);
                this.floor();
            }
            this.contacts(ground, cars, cols, lod);
            // (what the contacts pushed apart, the bones pull together again, still above the ground)
            this.sticks(); this.floor(); this.sticks(); this.floor();
        }
        if (n) {
            // the frame ends with every point above the ground as it really is there (the steps used heights
            // kept from a few millimetres away, which at a step's edge can be a step out)
            let lifted = false;
            for (let i = 0; i < N; i++) {
                const a = i * 3, m = this.under(ground, p[a], p[a + 2], p[a + 1], RADIUS[i]) + RADIUS[i];
                this.gx[i] = p[a]; this.gz[i] = p[a + 2]; this.gyy[i] = p[a + 1]; this.gy[i] = m - RADIUS[i];
                if (p[a + 1] < m) { if (m - p[a + 1] > 0.01) lifted = true; o[a + 1] += m - p[a + 1]; p[a + 1] = m; }
            }
            // (lifted onto a step's edge: the bones it pulled are drawn after it; and always a few rounds of
            // bones and floor together: a point lifted onto a step's edge or pushed by a muscle pulls its
            // bones out of length, and two rounds left up to 17 % stretch on stairs for a frame, six bring
            // every limb back within about 2 %. These corrections move the points without giving them
            // speed (the old positions move with them): fed back as speed, they threw a body lying across
            // steps about at several metres a second, so that it never came to rest)
            const q0 = this.q0 || (this.q0 = new Float32Array(N * 3));
            q0.set(p);
            for (let q = 0; q < (lifted ? 8 : 6); q++) { if (q === 1 || q === 4) this.joints(0.6); this.sticks(); this.floor(); }
            for (let i = 0; i < N * 3; i++) o[i] += p[i] - q0[i];
            // (how far it really moved since the last frame: the steps' own velocities carry the passes'
            // small corrections, which are not motion anyone sees)
            let moved = 0;
            const pf = this.pf;
            let movedT = 0;
            for (let i = 0; i < N * 3; i++) { const d = Math.abs(p[i] - pf[i]); if (d > moved) moved = d; if (TRUNK3[i]) { if (d > movedT) movedT = d; } pf[i] = p[i]; }
            const sp = moved / Math.max(dt, h), spT = movedT / Math.max(dt, h);
            this.still = sp < 0.25 ? this.still + dt : 0;
            // asleep once everything has been slow for half a second (and nothing in it is trying to move)
            const quiet = this.tone < 0.05 || !this.brain || this.brain.quiet(this);
            this.settle = sp < 0.9 && quiet ? this.settle + dt : 0;
            // (slow already for over a second: a creep this slow is let stop)
            // (and slow for three seconds, creeping down steps a step at a time: it stops there)
            this.calm = (sp < 0.1 || (sp < 0.3 && this.settle > 1) || this.settle > 3) && quiet ? this.calm + dt : 0;
            // (lying slack for a second and a half, it is let rest where it lies, whatever small kicks the
            // steps' edges still give it.)
            // (the trunk itself still for over a second while nothing is trying to move: asleep, even if a hand
            // or an ankle resting on a step's edge still flickers between the step and the one below; that
            // flicker otherwise kept a body on stairs awake for ever)
            this.trunkCalm = spT < 0.2 && quiet && this.t > 1 ? (this.trunkCalm || 0) + dt : 0;
            // (slack: quiet, the hips within 35 cm of the ground under them, the trunk slower than 1.5 m/s;
            // it builds while that holds and falls away twice as fast when not)
            const down = p[1] - this.gy[0] < 0.35;
            this.slack = quiet && down && spT < 1.5 && this.t > 1 ? (this.slack || 0) + dt : Math.max(0, (this.slack || 0) - dt * 2);
            if (this.calm > 0.5 || this.trunkCalm > 1 || this.slack > 1.5) { this.sleeping = true; for (let i = 0; i < N * 3; i++) o[i] = p[i]; }
        }
    }

    // the joints' own friction (and the muscles' while they have tone): each bone's far end loses part of
    // its speed relative to the near end
    damp(kd) {
        const p = this.p, o = this.o;
        for (let k = 12; k < NS; k++) {
            const ia = SA[k] * 3, ib = SB[k] * 3, wa = IM[SA[k]] / (IM[SA[k]] + IM[SB[k]]), wb = 1 - wa;
            for (let q = 0; q < 3; q++) {
                const rel = ((p[ib + q] - o[ib + q]) - (p[ia + q] - o[ia + q])) * kd;
                o[ib + q] += rel * wb; o[ia + q] -= rel * wa;
            }
        }
    }
    // where the ground is under every point and every capsule's middle (asked again only when it has moved)
    heights(ground) {
        const p = this.p, gx = this.gx, gz = this.gz, gy = this.gy, gyy = this.gyy;
        for (let k = 0; k < N + CAPS.length; k++) {
            let x, y, z;
            if (k < N) { x = p[k * 3]; y = p[k * 3 + 1]; z = p[k * 3 + 2]; } else { const [a, b] = CAPS[k - N]; x = (p[a * 3] + p[b * 3]) / 2; y = (p[a * 3 + 1] + p[b * 3 + 1]) / 2; z = (p[a * 3 + 2] + p[b * 3 + 2]) / 2; }
            if (Math.abs(x - gx[k]) + Math.abs(z - gz[k]) < 0.004 && Math.abs(y - gyy[k]) < 0.1) continue;
            gx[k] = x; gz[k] = z; gyy[k] = y;
            gy[k] = this.under(ground, x, z, y, k < N ? RADIUS[k] : CAPS[k - N][2]);
        }
    }
    // The ground under a ball of radius r at (x, y, z), as the height its centre must keep above minus
    // r: on flat ground the ground itself; by a step's edge the edge is a rounded corner the ball rests
    // on. (Asked only at the ball's centre, the ground jumps a whole step as the centre crosses the
    // edge by a millimetre: a hip or an ankle lying there was thrown up and dropped again every few
    // frames, and a body across the steps never came to rest.) Balls well off the ground ask once.
    under(ground, x, z, y, r) {
        const g0 = ground(x, z, y + 0.5);
        if (y - g0 > r + 0.3) return g0;
        const d = r * 0.7, lift = r * 0.714 - r;          // (a corner 0.7 r away holds the centre sqrt(1 - 0.49) r above it)
        let m = g0;
        for (let q = 0; q < 4; q++) {
            const gs = ground(x + (q === 0 ? d : q === 1 ? -d : 0), z + (q === 2 ? d : q === 3 ? -d : 0), y + 0.5) + lift;
            if (gs > m) m = gs;
        }
        return m;
    }
    // keep everything above the ground during the passes (positions only; contacts() does velocities)
    floor() {
        // (how much each point was pushed up is kept: it is the weight it carries, for friction)
        const p = this.p, gy = this.gy, push = this.push;
        for (let i = 0; i < N; i++) { const m = gy[i] + RADIUS[i]; if (p[i * 3 + 1] < m) { push[i] += m - p[i * 3 + 1]; p[i * 3 + 1] = m; } }
        for (let k = 0; k < CAPS.length; k++) {
            const [a, b, r] = CAPS[k], m = gy[N + k] + r, y = (p[a * 3 + 1] + p[b * 3 + 1]) / 2;
            if (y < m) { const d = m - y; p[a * 3 + 1] += d; p[b * 3 + 1] += d; push[a] += d; push[b] += d; }
        }
    }
    sticks() {
        const p = this.p, len = this.len;
        // (the trunk's two blocks first, twice over: they are meant to be rigid; then all the bones)
        for (let k = 0; k < 12; k++) this.stick(k);
        for (let k = 0; k < 12; k++) this.stick(k);
        for (let k = 0; k < NS; k++) this.stick(k);
    }
    stick(k) {
        const p = this.p, len = this.len;
        {
            const ia = SA[k] * 3, ib = SB[k] * 3;
            const dx = p[ib] - p[ia], dy = p[ib + 1] - p[ia + 1], dz = p[ib + 2] - p[ia + 2], l = Math.hypot(dx, dy, dz) || 1e-6;
            const wa = IM[SA[k]], wb = IM[SB[k]], d = (l - len[k]) / l / (wa + wb);
            p[ia] += dx * d * wa; p[ia + 1] += dy * d * wa; p[ia + 2] += dz * d * wa;
            p[ib] -= dx * d * wb; p[ib + 1] -= dy * d * wb; p[ib + 2] -= dz * d * wb;
        }
    }
    // the body against itself: knees, ankles, hands and the trunk do not pass through each other
    self() {
        const p = this.p;
        for (let k = 0; k < SELF.length; k++) {
            const [a, b, r] = SELF[k], ia = a * 3, ib = b * 3;
            const dx = p[ib] - p[ia], dy = p[ib + 1] - p[ia + 1], dz = p[ib + 2] - p[ia + 2], d2 = dx * dx + dy * dy + dz * dz;
            if (d2 >= r * r) continue;
            const l = Math.sqrt(d2) || 1e-4, wa = IM[a], wb = IM[b], d = (l - r) / l / (wa + wb) * 0.5;
            p[ia] += dx * d * wa; p[ia + 1] += dy * d * wa; p[ia + 2] += dz * d * wa;
            p[ib] -= dx * d * wb; p[ib + 1] -= dy * d * wb; p[ib + 2] -= dz * d * wb;
        }
    }

    // move point c so that the bone from point a points along unit vector (ux, uy, uz) (keeping its
    // length), k of the way; a gives way by its share of the masses; returns the move (for damping)
    aim(a, c, ux, uy, uz, k, cap = 0.006) {
        const p = this.p, ia = a * 3, ic = c * 3;
        const dx = p[ic] - p[ia], dy = p[ic + 1] - p[ia + 1], dz = p[ic + 2] - p[ia + 2], l = Math.hypot(dx, dy, dz);
        let ex = (ux * l - dx) * k, ey = (uy * l - dy) * k, ez = (uz * l - dz) * k;
        // (a large error is taken out over several passes, not in one jump that would throw the limb)
        const e = Math.hypot(ex, ey, ez);
        if (e > cap) { ex *= cap / e; ey *= cap / e; ez *= cap / e; }
        const wa = IM[a], wc = IM[c], sa = wa / (wa + wc), sc = 1 - sa;
        p[ic] += ex * sc; p[ic + 1] += ey * sc; p[ic + 2] += ez * sc;
        p[ia] -= ex * sa; p[ia + 1] -= ey * sa; p[ia + 2] -= ez * sa;
        // where it holds, the joint is damped: the child loses part of its speed relative to the parent
        // (both ends, by their masses: the pair's momentum is kept, only their relative speed is lost)
        const o = this.o, kd = 0.12;
        for (let q = 0; q < 3; q++) { const rel = ((p[ic + q] - o[ic + q]) - (p[ia + q] - o[ia + q])) * kd; o[ic + q] += rel * sc; o[ia + q] -= rel * sa; }
    }
    // the trunk's two frames: pelvis (L across the hips to the left, U up the lower spine, F forward), chest
    frames() {
        const p = this.p;
        _Lp.set(p[27] - p[36], p[28] - p[37], p[29] - p[38]).normalize();
        _Up.set(p[45] - p[0], p[46] - p[1], p[47] - p[2]); _Up.addScaledVector(_Lp, -_Up.dot(_Lp)).normalize();
        _Fp.crossVectors(_Lp, _Up);
        _Lc.set(p[9] - p[18], p[10] - p[19], p[11] - p[20]).normalize();
        _Uc.set(p[3] - p[45], p[4] - p[46], p[5] - p[47]); _Uc.addScaledVector(_Lc, -_Uc.dot(_Lc)).normalize();
        _Fc.crossVectors(_Lc, _Uc);
    }
    // An elliptical cone: the bone from a to c must lie within th1 (towards s1) and th2 (towards s2)
    // of the centre direction C (all unit vectors; s1, s2 square to C). Singular only straight
    // opposite the centre, far outside any joint's range. Moves c (and a by its mass share), or, for
    // the trunk's blocks, `move` (UPPER) against LOWER.
    cone(a, c, C, s1, s2, th1a, th1b, th2a, th2b, k, block = false) {
        const p = this.p;
        _a.set(p[c * 3] - p[a * 3], p[c * 3 + 1] - p[a * 3 + 1], p[c * 3 + 2] - p[a * 3 + 2]);
        const l = _a.length(); _a.divideScalar(l);
        const cc = clamp(_a.dot(C), -1, 1), x1 = _a.dot(s1), x2 = _a.dot(s2);
        const th = Math.acos(cc), phi = Math.atan2(x2, x1);
        const cp = Math.cos(phi), sp = Math.sin(phi);
        const t1 = cp >= 0 ? th1a : th1b, t2 = sp >= 0 ? th2a : th2b;
        const tmax = 1 / Math.sqrt((cp * cp) / (t1 * t1) + (sp * sp) / (t2 * t2));
        if (th <= tmax) return false;
        const st = Math.sin(tmax);
        _b.copy(C).multiplyScalar(Math.cos(tmax)).addScaledVector(s1, cp * st).addScaledVector(s2, sp * st);
        if (!block) { this.aim(a, c, _b.x, _b.y, _b.z, k); return true; }
        // the two blocks turn about the mid-spine, in opposite senses, the lighter more (24.4 kg above, 18.1 below)
        _d.crossVectors(_a, _b); const sl = _d.length();
        if (sl < 1e-6) return false;
        _d.divideScalar(sl);
        // (at most 0.03 rad a pass: a large error is taken out over several, no jump against the ground)
        const ang = Math.min(Math.atan2(sl, _a.dot(_b)) * k, 0.03);
        this.bend2(UPPER, LOWER, a, _d, ang * 0.31, -ang * 0.69);
        this.blockDamp(0.12);
        return true;
    }
    joints(k) {
        const p = this.p;
        this.frames();
        const L = this.limb;
        // --- the spine, at its middle: the upper block in the pelvis's frame (forward 55, back 25, sideways 30)
        // the cone's centre is tilted 15 deg forward, so: forward 40 / back 40 from it
        _C.copy(_Up).multiplyScalar(0.966).addScaledVector(_Fp, 0.259); _S1.copy(_Fp).multiplyScalar(0.966).addScaledVector(_Up, -0.259);
        this.cone(15, 1, _C, _S1, _Lp, 40 * DEG, 40 * DEG, 30 * DEG, 30 * DEG, k, true);
        // twist: the shoulders' line against the hips' line, about the spine (35 deg)
        {
            this.frames();
            _a.set(p[3] - p[45], p[4] - p[46], p[5] - p[47]).normalize();
            _c.copy(_Lc).addScaledVector(_a, -_Lc.dot(_a)); _d.copy(_Lp).addScaledVector(_a, -_Lp.dot(_a));
            const tw = Math.atan2(_v.crossVectors(_d, _c).dot(_a), _d.dot(_c)), lim = 35 * DEG;
            if (Math.abs(tw) > lim) {
                const ang = Math.max(-0.03, Math.min(0.03, -(tw - Math.sign(tw) * lim) * k));
                // (about the spine the shoulders, being wider, turn the less)
                this.bend2(SHOULDERS, HIPS, 15, _a, ang * 0.4, -ang * 0.6);
                this.blockDamp(0.12);
            }
        }
        this.frames();
        // --- neck: forward 60, back 40, sideways 40 (centre 10 deg forward)
        _C.copy(_Uc).multiplyScalar(0.985).addScaledVector(_Fc, 0.174); _S1.copy(_Fc).multiplyScalar(0.985).addScaledVector(_Uc, -0.174);
        this.cone(1, 2, _C, _S1, _Lc, 50 * DEG, 50 * DEG, 40 * DEG, 40 * DEG, k);
        for (let side = 0; side < 2; side++) {
            const sg = side ? -1 : 1;           // left +1, right -1
            // --- hip: the thigh about down-and-forward (50 deg forward of straight down, 12 out):
            // flexion to 120, extension to 20, out 45, in 20
            const hip = side ? 12 : 9, kn = hip + 1, an = hip + 2;
            _S2.copy(_Lp).multiplyScalar(sg);
            _C.copy(_Up).multiplyScalar(-0.643).addScaledVector(_Fp, 0.766);
            _C.multiplyScalar(0.978).addScaledVector(_S2, 0.208);
            _S1.copy(_Up).multiplyScalar(0.766).addScaledVector(_Fp, 0.643);
            _S2.addScaledVector(_C, -_S2.dot(_C)).normalize();
            this.cone(hip, kn, _C, _S1, _S2, 70 * DEG, 70 * DEG, 33 * DEG, 32 * DEG, k);
            // --- knee: a hinge about the hips' axis square to the thigh, bending backwards 0-150 deg; the hip's turn +-35
            _a.set(p[kn * 3] - p[hip * 3], p[kn * 3 + 1] - p[hip * 3 + 1], p[kn * 3 + 2] - p[hip * 3 + 2]).normalize();
            _b.copy(_Lp).addScaledVector(_a, -_Lp.dot(_a));
            if (_b.lengthSq() < 0.05) _b.crossVectors(_Fp, _a);
            L[side] = this.hinge(hip, kn, an, _b.normalize(), -1, 150, 35, k);
            // --- shoulder: a wide cone about out-and-forward (not behind the back, not into the chest)
            const sh = side ? 6 : 3, el = sh + 1, ha = sh + 2;
            _C.copy(_Lc).multiplyScalar(0.7 * sg).addScaledVector(_Fc, 0.7).normalize();
            _S1.copy(_Uc); _S2.crossVectors(_C, _S1);
            this.cone(sh, el, _C, _S1, _S2, 118 * DEG, 118 * DEG, 118 * DEG, 118 * DEG, k);
            // --- elbow: a hinge bending forwards 0-150 deg. Its axis turns with the upper arm (followed
            // from step to step), within 70 deg of where the arm's turn in the shoulder puts it
            _a.set(p[el * 3] - p[sh * 3], p[el * 3 + 1] - p[sh * 3 + 1], p[el * 3 + 2] - p[sh * 3 + 2]).normalize();
            const ax = this.ax[side];
            ax.addScaledVector(_a, -ax.dot(_a));
            _c.crossVectors(_Fc, _a);
            if (ax.lengthSq() < 0.01) ax.copy(_c.lengthSq() > 0.01 ? _c : _Lc).addScaledVector(_a, -ax.dot(_a));
            ax.normalize();
            if (_c.lengthSq() > 0.09) {
                _c.normalize();
                const d = ax.dot(_c), lim = Math.cos(70 * DEG);
                // (turned towards the allowed range a little each pass, so the elbow never jumps)
                if (d < lim) { _d.copy(_c).addScaledVector(ax, -d); if (_d.lengthSq() < 1e-6) _d.crossVectors(_a, ax); _d.normalize(); const st = Math.min(0.05, Math.acos(clamp(d, -1, 1)) - 70 * DEG); ax.multiplyScalar(Math.cos(st)).addScaledVector(_d, Math.sin(st)).normalize(); }
            }
            L[2 + side] = this.hinge(sh, el, ha, ax, 1, 150, 15, k);
        }
    }
    // the two trunk blocks lose part of their relative speed (where the spine's limit holds)
    blockDamp(kd) {
        const p = this.p, o = this.o;
        for (let q = 0; q < 3; q++) {
            let vu = 0, vl = 0;
            for (const i of UPPER) vu += (p[i * 3 + q] - o[i * 3 + q]) * MASS[i];
            for (const i of LOWER) vl += (p[i * 3 + q] - o[i * 3 + q]) * MASS[i];
            const rel = (vu / 24.4 - vl / 18.1) * kd;
            for (const i of UPPER) o[i * 3 + q] += rel * 0.426;
            for (const i of LOWER) o[i * 3 + q] -= rel * 0.574;
        }
    }
    // Turn block A by angA and block B by angB about point c and axis ax, then shift both blocks and c
    // back together so that their centre of mass has not moved (a joint bending pushes nothing).
    bend2(A, B, c, ax, angA, angB) {
        const p = this.p;
        let mx = 0, my = 0, mz = 0, m = MASS[c];
        for (const i of A) { mx -= p[i * 3] * MASS[i]; my -= p[i * 3 + 1] * MASS[i]; mz -= p[i * 3 + 2] * MASS[i]; m += MASS[i]; }
        for (const i of B) { mx -= p[i * 3] * MASS[i]; my -= p[i * 3 + 1] * MASS[i]; mz -= p[i * 3 + 2] * MASS[i]; m += MASS[i]; }
        this.turn(A, c, ax, angA); this.turn(B, c, ax, angB);
        for (const i of A) { mx += p[i * 3] * MASS[i]; my += p[i * 3 + 1] * MASS[i]; mz += p[i * 3 + 2] * MASS[i]; }
        for (const i of B) { mx += p[i * 3] * MASS[i]; my += p[i * 3 + 1] * MASS[i]; mz += p[i * 3 + 2] * MASS[i]; }
        mx /= m; my /= m; mz /= m;
        for (const i of A) { p[i * 3] -= mx; p[i * 3 + 1] -= my; p[i * 3 + 2] -= mz; }
        for (const i of B) { p[i * 3] -= mx; p[i * 3 + 1] -= my; p[i * 3 + 2] -= mz; }
        p[c * 3] -= mx; p[c * 3 + 1] -= my; p[c * 3 + 2] -= mz;
    }
    // turn points `list` about point c and unit axis ax by angle
    turn(list, c, ax, ang) {
        const p = this.p, cs = Math.cos(ang), sn = Math.sin(ang), cx = p[c * 3], cy = p[c * 3 + 1], cz = p[c * 3 + 2];
        for (const i of list) {
            _v.set(p[i * 3] - cx, p[i * 3 + 1] - cy, p[i * 3 + 2] - cz);
            _c.crossVectors(ax, _v); const d = ax.dot(_v);
            const x = _v.x * cs + _c.x * sn + ax.x * d * (1 - cs), y = _v.y * cs + _c.y * sn + ax.y * d * (1 - cs), z = _v.z * cs + _c.z * sn + ax.z * d * (1 - cs);
            p[i * 3] = cx + x; p[i * 3 + 1] = cy + y; p[i * 3 + 2] = cz + z;
        }
    }
    // A hinge at b (upper bone a-b, lower bone b-c) about unit axis `axis` (square to the upper bone):
    // the lower bone may bend towards dir * (upper x axis) from 0 to max degrees and lean out of the
    // plane by twist degrees. Returns the bend (radians).
    hinge(a, b, c, axis, dir, max, twist, k) {
        const p = this.p;
        _a.set(p[b * 3] - p[a * 3], p[b * 3 + 1] - p[a * 3 + 1], p[b * 3 + 2] - p[a * 3 + 2]).normalize();          // upper
        _c.crossVectors(_a, axis);              // the side of the upper bone the joint's front is on
        _d.set(p[c * 3] - p[b * 3], p[c * 3 + 1] - p[b * 3 + 1], p[c * 3 + 2] - p[b * 3 + 2]).normalize();        // lower
        const st = _d.dot(_a), sf = _d.dot(_c) * dir, sa = _d.dot(axis);
        const bend = Math.atan2(sf, st), lean = Math.asin(clamp(sa, -1, 1));
        // (a bend past the straight the wrong way goes back to straight, not round to the far limit)
        const bend2 = bend < -2 * DEG ? (bend > -120 * DEG ? -2 * DEG : max * DEG) : Math.min(bend, max * DEG), lean2 = clamp(lean, -twist * DEG, twist * DEG);
        if (bend2 !== bend || lean2 !== lean) {
            const cl = Math.cos(lean2);
            _v.copy(_a).multiplyScalar(Math.cos(bend2) * cl).addScaledVector(_c, Math.sin(bend2) * cl * dir).addScaledVector(axis, Math.sin(lean2));
            // (folded past its range: back quickly, there is no far side to flip to)
            this.aim(b, c, _v.x, _v.y, _v.z, k, bend > (max + 8) * DEG || bend < -10 * DEG ? 0.025 : 0.006);
        }
        return bend2;
    }

    // ------------------------------------------------------------------ contacts (positions and velocities)
    // The velocity of a point after it touched a surface of normal n: what went into the surface comes
    // back at BOUNCE of it, and along the surface it loses up to mu times what the surface took
    // (Coulomb: a slow slide stops, a fast one is slowed). vs: the surface's own displacement this step.
    // (bx, by, bz): how far the point was just pushed out (its speed before that is what counts);
    // (sx, sy, sz): the surface's own displacement this step; rest: a point lying on the surface presses
    // into it with its weight each step even when the push-out hid it.
    respond(i, nx, ny, nz, mu, bx = 0, by = 0, bz = 0, sx = 0, sy = 0, sz = 0, rest = 0) {
        const p = this.p, o = this.o, a = i * 3;
        let vx = p[a] - bx - o[a] - sx, vy = p[a + 1] - by - o[a + 1] - sy, vz = p[a + 2] - bz - o[a + 2] - sz;
        let vn = vx * nx + vy * ny + vz * nz;
        if (rest) vn = Math.min(vn, -rest);
        else if (vn >= 0) return;
        const vn0 = Math.min(0, vx * nx + vy * ny + vz * nz);
        let tx = vx - vn0 * nx, ty = vy - vn0 * ny, tz = vz - vn0 * nz;
        const t = Math.hypot(tx, ty, tz), lose = mu * (1 + BOUNCE) * -vn;
        const k = t > lose ? (t - lose) / t : 0;
        tx *= k; ty *= k; tz *= k;
        const nv = -vn0 * BOUNCE;
        o[a] = p[a] - (tx + nx * nv + sx); o[a + 1] = p[a + 1] - (ty + ny * nv + sy); o[a + 2] = p[a + 2] - (tz + nz * nv + sz);
        this.touch[i] = 1;
    }
    contacts(ground, cars, cols, lod) {
        const p = this.p, o = this.o, gy = this.gy, h = H;
        this.touch.fill(0);
        // (a riser counts as a wall only for a point moving at some speed: once the muscles have let go,
        // only for one tumbling fast. A body lying slack across the steps otherwise had a hand or a foot
        // at a riser's foot sent back and forth by it, every step, and it never came to rest)
        const riser = this.tone < 0.1 && this.t > 1.5 ? 0.02 : 0.004;
        // the ground under each point and each bone's middle where they are now (the passes used the last step's)
        this.heights(ground);
        for (let i = 0; i < N; i++) {
            const a = i * 3, r = RADIUS[i];
            let m = gy[i] + r;
            if (p[a + 1] < m + 0.004) {
                // a step's riser or a kerb's face: came in from the side, below the new level -> a wall, not a ramp
                // (a point creeping slowly onto a step's edge just rolls up onto it)
                const sl = Math.abs(p[a] - o[a]) + Math.abs(p[a + 2] - o[a + 2]);
                if (sl > riser && m - r - o[a + 1] > 0.07 && Math.abs(this.under(ground, o[a], o[a + 2], o[a + 1], r) - (m - r)) > 0.07) {
                    const bx = o[a] - p[a], bz = o[a + 2] - p[a + 2], l = Math.hypot(bx, bz) || 1;
                    p[a] = o[a]; p[a + 2] = o[a + 2];
                    this.respond(i, bx / l, 0, bz / l, 0.4, bx, 0, bz);
                    this.gx[i] = 1e9; m = this.under(ground, p[a], p[a + 2], p[a + 1], r) + r; gy[i] = m - r;
                }
                if (p[a + 1] < m + 0.004) {
                    let by = 0;
                    if (p[a + 1] < m) { by = m - p[a + 1]; p[a + 1] = m; }
                    this.respond(i, 0, 1, 0, MU_GROUND, 0, by, 0, 0, 0, 0, Math.max(REST, this.push[i]));
                    // lying on it and slow: cloth and flesh soak the rest up (no rocking, no creeping)
                    const vx = p[a] - o[a], vy = p[a + 1] - o[a + 1], vz = p[a + 2] - o[a + 2];
                    if (vx * vx + vy * vy + vz * vz < 0.0025 * 0.0025) { o[a] += vx * 0.15; o[a + 1] += vy * 0.15; o[a + 2] += vz * 0.15; }
                }
            }
        }
        // capsules' middles: both ends lose speed when the middle drags
        if (!lod) for (let k = 0; k < CAPS.length; k++) {
            const [ia, ib, r] = CAPS[k], m = gy[N + k] + r;
            const y = (p[ia * 3 + 1] + p[ib * 3 + 1]) / 2;
            if (y < m + 0.004) { this.respond(ia, 0, 1, 0, MU_GROUND * 0.5, 0, 0, 0, 0, 0, 0, REST * 0.5); this.respond(ib, 0, 1, 0, MU_GROUND * 0.5, 0, 0, 0, 0, 0, 0, REST * 0.5); }
        }
        // walls and props
        if (cols && cols.length) for (let i = 0; i < N + (lod ? 0 : CAPS.length); i++) this.wall(i, cols);
        // cars
        if (cars) for (let ci = 0; ci < cars.length; ci++) { const c = cars[ci]; for (let i = 0; i < N; i++) this.car(i, c, h); }
        void o;
    }
    // point i (or capsule i - N) out of the world's colliders
    wall(i, cols) {
        const p = this.p, o = this.o;
        let a, b = -1, r;
        if (i < N) { a = i; r = RADIUS[i]; } else { const C = CAPS[i - N]; a = C[0]; b = C[1]; r = C[2]; }
        const x = b < 0 ? p[a * 3] : (p[a * 3] + p[b * 3]) / 2, y = b < 0 ? p[a * 3 + 1] : (p[a * 3 + 1] + p[b * 3 + 1]) / 2, z = b < 0 ? p[a * 3 + 2] : (p[a * 3 + 2] + p[b * 3 + 2]) / 2;
        for (let k = 0; k < cols.length; k++) {
            const c = cols[k];
            if (c.alive === false || y + r < c.y0 || y - r > c.y1) continue;
            if (!circleOut(c, x, z, r, _col)) continue;
            // on top of it rather than in it: stand on it
            if (y - r > c.y1 - 0.25 && _col.depth > 0.04) {
                const up = c.y1 + r - y;
                if (up > 0) { this.shift(a, b, 0, up, 0); this.respondAB(a, b, 0, 1, 0, MU_GROUND, 0, up, 0, REST); }
                continue;
            }
            // came through from outside in one step (a thin wall): back out on the side it came from
            let nx = _col.nx, nz = _col.nz, depth = _col.depth;
            const ox = b < 0 ? o[a * 3] : (o[a * 3] + o[b * 3]) / 2, oz = b < 0 ? o[a * 3 + 2] : (o[a * 3 + 2] + o[b * 3 + 2]) / 2;
            if ((x - ox) * nx + (z - oz) * nz > 0 && !circleOut(c, ox, oz, r * 0.5, _col)) {
                // the way in was against the normal it would leave by: go back towards where it came from
                let lo = 0, hi = 1;
                for (let s = 0; s < 6; s++) { const t = (lo + hi) / 2; if (circleOut(c, ox + (x - ox) * t, oz + (z - oz) * t, r, _col)) hi = t; else lo = t; }
                const t = lo;
                const dx = ox + (x - ox) * t - x, dz = oz + (z - oz) * t - z, l = Math.hypot(dx, dz) || 1;
                nx = dx / l; nz = dz / l; depth = l;
            }
            this.shift(a, b, nx * depth, 0, nz * depth);
            this.respondAB(a, b, nx, 0, nz, 0.5, nx * depth, 0, nz * depth, Math.min(depth, 0.01));
        }
    }
    shift(a, b, dx, dy, dz) {
        const p = this.p;
        p[a * 3] += dx; p[a * 3 + 1] += dy; p[a * 3 + 2] += dz;
        if (b >= 0) { p[b * 3] += dx; p[b * 3 + 1] += dy; p[b * 3 + 2] += dz; }
    }
    respondAB(a, b, nx, ny, nz, mu, bx, by, bz, rest) { this.respond(a, nx, ny, nz, mu, bx, by, bz, 0, 0, 0, rest); if (b >= 0) this.respond(b, nx, ny, nz, mu, bx, by, bz, 0, 0, 0, rest); }

    // out of a car's body, by its side profile (bumper, bonnet, windscreen, roof, boot) or, without one, two boxes
    car(i, c, h) {
        const p = this.p, a = i * 3, r = RADIUS[i];
        _v.set(p[a], p[a + 1], p[a + 2]).applyMatrix4(c.inv);
        if (Math.abs(_v.x) > c.hw + r || Math.abs(_v.z) > c.hl + r || _v.y < 0.12 - r) return;
        let top, slope = 0;
        const pr = c.prof;
        if (pr) {
            const n = pr.length - 1, u = clamp((_v.z + c.hl) / (2 * c.hl), 0, 1) * n, j = Math.min(n - 1, Math.floor(u)), f = u - j;
            top = pr[j] + (pr[j + 1] - pr[j]) * f;
            slope = (pr[j + 1] - pr[j]) / (2 * c.hl / n);
        } else top = Math.abs(_v.z + c.hl * 0.1) < c.hl * 0.5 ? c.top : c.bonnet;
        const py = top + r - _v.y;
        if (py <= 0) return;
        const px = c.hw + r - Math.abs(_v.x), pz = c.hl + r - Math.abs(_v.z);
        const x0 = p[a], y0 = p[a + 1], z0 = p[a + 2];
        // out by the nearest way: up onto it (square to the surface there), off a side, off an end
        const ny = 1 / Math.hypot(1, slope);
        if (py * ny < px && py * ny < pz) { _d.set(0, ny, -slope * ny); _v.addScaledVector(_d, py * ny); }
        else if (px < pz) { _d.set(Math.sign(_v.x || 1), 0, 0); _v.x += px * _d.x; }
        else { _d.set(0, 0, Math.sign(_v.z || 1)); _v.z += pz * _d.z; }
        _v.applyMatrix4(c.M);
        p[a] = _v.x; p[a + 1] = _v.y; p[a + 2] = _v.z;
        _d.transformDirection(c.M);
        // the car's own motion at that point carries the body (by friction) and pushes it (along the normal)
        const vx = c.vel ? c.vel.x * h : 0, vy = c.vel ? c.vel.y * h : 0, vz = c.vel ? c.vel.z * h : 0;
        this.respond(i, _d.x, _d.y, _d.z, MU_CAR, p[a] - x0, p[a + 1] - y0, p[a + 2] - z0, vx, vy, vz, _d.y > 0.5 ? REST * _d.y : 0);
        this.onCar = this.t;
    }
}

// A few ragdolls, made once: someone knocked down takes one and gives it back.
export class RagdollPool {
    constructor(n = 10) { this.all = []; this.free = []; for (let i = 0; i < n; i++) { const r = new Ragdoll(); this.all.push(r); this.free.push(r); } }
    take(fig, vx, vy, vz, tone, opts) { const r = this.free.pop(); return r ? r.start(fig, vx, vy, vz, tone, opts) : null; }
    give(r) { if (r && r instanceof Ragdoll && !this.free.includes(r)) { r.fig = null; this.free.push(r); } }
}

// Sixteen points of someone standing at (x, y, z) facing yaw, height h (a body without a figure:
// the tests, the lite build's falls if it ever wants them).
export function standPoints(out, x, y, z, yaw = 0, h = 1.75) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw), lx = Math.cos(yaw), lz = -Math.sin(yaw);
    const P = [[0, 0.55, 0], [0, 0.83, 0], [0, 0.935, 0.01], [0.105, 0.81, 0], [0.12, 0.63, -0.005], [0.125, 0.485, 0.01], [-0.105, 0.81, 0], [-0.12, 0.63, -0.005], [-0.125, 0.485, 0.01],
        [0.052, 0.52, 0], [0.055, 0.285, 0.012], [0.056, 0.045, 0], [-0.052, 0.52, 0], [-0.055, 0.285, 0.012], [-0.056, 0.045, 0], [0, 0.67, 0]];
    for (let i = 0; i < N; i++) { const [a, b, c] = P[i]; out[i * 3] = x + (lx * a + fx * c) * h; out[i * 3 + 1] = y + b * h; out[i * 3 + 2] = z + (lz * a + fz * c) * h; }
    return out;
}
