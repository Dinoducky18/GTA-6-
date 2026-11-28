// The game's falling bodies, together (people.js keeps one of these as people.rags).
//
//   - a pool of ten ragdolls (game/ragdoll.js), each with its behaviour (game/ragbehave.js)
//   - a body that has come to rest goes to sleep (no work at all) and, when the pool runs short,
//     gives its ragdoll back and keeps only its sixteen points (a "frozen" body, drawn from them);
//     a shot, a blast, a car or another body falling on it wakes it again
//   - by distance from the camera: full detail to 25 m; past it fewer passes and no bone middles
//     (simplified); past 45 m stepped every other frame (time-sliced); the canned poses beyond that
//     are people.js's (a figure past level of detail 1 never takes a ragdoll)
//   - bodies push each other apart (they pile up, not through each other)
//   - the world for them: the ground, the colliders round each body (walls, props), the water,
//     the cars near the camera with their side profiles (carBox)
//   - hooks: a bullet in a ragdoll pushes the point it struck (weapons.personHit), a blast pushes
//     every body by distance and cover (destruction.blast); a body killed by a shot or a blast
//     starts with that push where it was hit
//   - the get-up: from the back or the front by how the body lies (CLIPS.getUp reads fig.lieFront),
//     the figure placed so the clip's first pose lies where the body lies
//
// Cost (measured by web/test/ragdoll_real.mjs and ragdoll_phys.test.mjs, see the README): about
// 0.05 ms a frame for an awake body near the camera on the build machine, nothing for one asleep.

import * as THREE from 'three';
import { Ragdoll, RagdollPool, RP } from './ragdoll.js';
import { RagBrain } from './ragbehave.js';
import { CLIPS } from './poses.js';
import { P, BODY } from './figure.js';

const _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _mt = new THREE.Matrix4();
const PROF = 9;

// A car as ragdolls see it: its body frame (M, inv), half width and length, its side profile
// (heights along it from the back to the front, from the model's shape), its velocity.
export function carBox(v, c) {
    c = c || { M: new THREE.Matrix4(), inv: new THREE.Matrix4(), hw: 1, hl: 2, top: 1.45, bonnet: 0.9, vel: null, prof: null, car: null };
    const g = v.group;
    c.M.compose(g.position, g.quaternion, _one);
    if (v.type === 'car') c.M.multiply(_mt.makeTranslation(0, -(v.cg || 0), 0));
    c.inv.copy(c.M).invert();
    const m = v.model;
    c.hw = v.hw || 0.9; c.hl = v.hl || 2.2; c.vel = v.vel; c.car = v;
    const S = m && m.shape;
    if (S && m.xMid !== undefined && S.top) {
        if (!c.prof || c.profOf !== m) {
            // (once per model: heights at nine places from the back to the front)
            c.prof = c.prof || new Float32Array(PROF);
            const L = S.L || (m.profile && m.profile.L) || c.hl * 2;
            for (let i = 0; i < PROF; i++) {
                const z = -c.hl + 2 * c.hl * i / (PROF - 1);
                const x = Math.max(0, Math.min(L, m.xMid - z));
                const t = S.top(x);
                c.prof[i] = Number.isFinite(t) ? t : 1.2;
            }
            c.profOf = m;
        }
        c.top = S.top(m.xMid); c.bonnet = c.prof[PROF - 2];
    } else { c.prof = null; c.top = 1.45; c.bonnet = c.top * 0.66; }
    return c;
}

export class Ragdolls {
    constructor(game, n = 10) {
        this.game = game;
        this.pool = new RagdollPool(n);
        for (const r of this.pool.all) r.brain = new RagBrain();
        this.free = this.pool.free;          // (people.js reads .free.length)
        this.awake = [];                     // the ragdolls stepped this frame (for pushing apart)
        this.lastBlast = null; this.lastShot = null;
        this.cols = [];
        this.stats = { active: 0, asleep: 0, frozen: 0, simplified: 0, sliced: 0 };
        this.frame = 0;
    }
    take(fig, vx, vy, vz, tone, opts) { return this.pool.take(fig, vx, vy, vz, tone, opts); }
    give(r) { this.pool.give(r); }

    // ------------------------------------------------------------------ one body, one frame
    // e: people.js's record (e.rag is a Ragdoll, or a frozen { p, frozen }); returns the points
    step(e, fig, dt, ground, cars) {
        const r = e.rag;
        if (r.frozen) { fig.solvePoints(r.p); return r.p; }
        const g = this.game, cam = g.camera.position;
        const d2 = (r.p[0] - cam.x) ** 2 + (r.p[2] - cam.z) ** 2;
        // (more than five awake at once, as after a blast: those past 10 m are simplified too)
        const lod = d2 > 45 * 45 ? 2 : d2 > 25 * 25 || (this.busy > 5 && d2 > 100) ? 1 : 0;
        // a car near a body asleep wakes it (it may be about to be hit)
        if (r.sleeping && cars) for (const c of cars) if (c.vel && c.vel.lengthSq() > 1 && this.near(r, c)) { r.wake(); break; }
        if (!r.sleeping) {
            if (lod === 2 && (this.frame + (e.slice || (e.slice = 1 + (Math.random() * 2 | 0)))) % 2) { r.pendingDt = (r.pendingDt || 0) + dt; }
            else {
                const env = this.env || (this.env = { cols: null, water: null, lod: 0 });
                env.lod = lod; env.cols = this.collidersNear(r); env.water = this.waterFor(r, ground);
                r.step(Math.min((r.pendingDt || 0) + dt, 0.1), ground, cars, env);
                r.pendingDt = 0;
                this.awake.push(r);
            }
            this.stats.active++;
            if (lod) this.stats[lod === 1 ? 'simplified' : 'sliced']++;
        } else this.stats.asleep++;
        fig.solvePoints(r.p);
        // asleep and the pool is short: keep the points, give the ragdoll back
        if (r.sleeping && r.still > 1 && this.pool.free.length < 3) {
            e.rag = { p: Float32Array.from(r.p), frozen: true, sleeping: true, still: 99, faceUp: r.faceUp(), alive: r.alive };
            this.pool.give(r);
            this.stats.frozen++;
        }
        return e.rag.p;
    }
    // water under this body this frame (the sea level is everywhere, the sea only where the land is below it)
    waterFor(r, ground) {
        const w = this.game.world;
        if (!w || !w.waterLevelAt) return null;
        const wl = w.waterLevelAt(r.p[0], r.p[2]);
        if (ground(r.p[0], r.p[2], r.p[1] + 0.5) > wl - 0.2) return null;
        r.wl = wl;
        return r.waterFn || (r.waterFn = () => r.wl);
    }
    near(r, c) {
        _v.set(r.p[0], r.p[1], r.p[2]).applyMatrix4(c.inv);
        return Math.abs(_v.x) < c.hw + 1.5 && Math.abs(_v.z) < c.hl + 2.5 && _v.y < 3;
    }
    // A frozen body taken up again (it is hit): a ragdoll from the pool, started from its points.
    // Returns the ragdoll, or null (none free: it stays as it is).
    wake(e) {
        const f = e.rag;
        if (!f) return null;
        if (!f.frozen) { f.wake(); return f; }
        const r = this.pool.free.pop();
        if (!r) return null;
        r.fig = e.fig || null;
        r.startFrom(f.p, 0, 0, 0, 0, { cause: 'limp', alive: f.alive });
        e.rag = r;
        return r;
    }
    // walls, props, parked cars round a body (copied: the grid's array is reused)
    collidersNear(r) {
        const C = this.game.world && this.game.world.colliders, out = r.cols || (r.cols = []);
        out.length = 0;
        if (!C || !C.query) return out;
        const list = C.query(r.p[0], r.p[2], 2.5);
        for (let i = 0; i < list.length; i++) { const c = list[i]; if (c.alive !== false && !c.ghost) out.push(c); }
        return out;
    }

    // ------------------------------------------------------------------ every frame (people.js calls first)
    begin() {
        this.frame++;
        // bodies stepped last frame pushed out of each other (and the sleeping ones they land on woken)
        const A = this.awake;
        this.busy = A.length;
        if (A.length) this.collide(A);
        A.length = 0;
        const s = this.stats; s.active = 0; s.asleep = 0; s.simplified = 0; s.sliced = 0;
    }
    collide(A) {
        const all = this.pool.all;
        for (let i = 0; i < A.length; i++) {
            const a = A[i];
            for (let j = 0; j < all.length; j++) {
                const b = all[j];
                if (b === a || !b.fig || (A.indexOf(b) >= 0 && A.indexOf(b) < i)) continue;
                const dx = a.p[0] - b.p[0], dz = a.p[2] - b.p[2];
                if (dx * dx + dz * dz > 2.2 * 2.2 || Math.abs(a.p[1] - b.p[1]) > 2) continue;
                const d = pairOut(a, b);
                if (d > 0.005) { a.sticks(); a.sticks(); a.floor(); if (!b.sleeping) { b.sticks(); b.sticks(); b.floor(); } }
                if (d > 0.02 && b.sleeping) b.wake();
            }
        }
    }

    // ------------------------------------------------------------------ pushes
    // A blast at (x, y, z): every awake or sleeping ragdoll within reach is thrown; frozen ones woken first.
    blast(x, y, z, energy, radius, records) {
        const power = Math.min(60, 12 * Math.sqrt(Math.max(1, energy) / 100));
        this.lastBlast = { x, y, z, power, radius, t: this.game.realTime || 0 };
        for (const e of records) {
            if (!e.rag) continue;
            const p = e.rag.p, d = Math.hypot(p[0] - x, p[1] - y, p[2] - z);
            if (d > radius * 1.4) continue;
            const r = this.wake(e);
            if (r) r.blast(x, y, z, power, this.cover(x, y, z, p[3], p[4], p[5]));
        }
    }
    // how much of a blast reaches a body: 1 in the open, a quarter behind a wall
    cover(x, y, z, bx, by, bz) {
        const C = this.game.world && this.game.world.colliders;
        if (!C || !C.raycast) return 1;
        return C.raycast(x, y + 0.3, z, bx, by, bz, 0.4) < 0.95 ? 0.25 : 1;
    }
    // momentum of a bullet by weapon (N s, the game's scale: a pistol small, a shotgun or a minigun larger)
    impulse(st) {
        if (!st) return 25;
        const cls = st.cls || '';
        const base = cls === 'shotgun' ? 75 : cls === 'sniper' ? 70 : cls === 'lmg' || cls === 'minigun' || /mini/i.test(st.name || '') ? 45 : cls === 'rifle' ? 38 : cls === 'smg' ? 22 : 25;
        // (a shotgun's figure is for the whole shot: each pellet arrives as its own hit)
        return base / Math.max(1, st.pellets || 1);
    }
}

// two bodies' points pushed apart (mass shares); returns the deepest overlap
const RR = [0.12, 0.1, 0.1, 0.07, 0.05, 0.045, 0.07, 0.05, 0.045, 0.09, 0.06, 0.055, 0.09, 0.06, 0.055, 0.12];
function pairOut(a, b) {
    const p = a.p, q = b.p;
    let deep = 0;
    const wa = b.sleeping ? 0.85 : 0.5;
    for (let i = 0; i < 16; i++) {
        const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
        for (let j = 0; j < 16; j++) {
            const dx = x - q[j * 3], dy = y - q[j * 3 + 1], dz = z - q[j * 3 + 2], r = RR[i] + RR[j];
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 >= r * r) continue;
            const d = Math.sqrt(d2) || 1e-4, pen = r - d, nx = dx / d, ny = dy / d, nz = dz / d;
            if (pen > deep) deep = pen;
            // (moved out without being given speed by it: the speeds are dealt with below)
            const o = a.o, ob = b.o;
            for (let c = 0; c < 3; c++) { const n = c === 0 ? nx : c === 1 ? ny : nz; p[i * 3 + c] += n * pen * wa; o[i * 3 + c] += n * pen * wa; }
            if (!b.sleeping) for (let c = 0; c < 3; c++) { const n = c === 0 ? nx : c === 1 ? ny : nz; q[j * 3 + c] -= n * pen * (1 - wa); ob[j * 3 + c] -= n * pen * (1 - wa); }
            // (their speeds along the line between them are shared: no bounce)
            const va = (p[i * 3] - o[i * 3]) * nx + (p[i * 3 + 1] - o[i * 3 + 1]) * ny + (p[i * 3 + 2] - o[i * 3 + 2]) * nz;
            const vb = b.sleeping ? 0 : (q[j * 3] - ob[j * 3]) * nx + (q[j * 3 + 1] - ob[j * 3 + 1]) * ny + (q[j * 3 + 2] - ob[j * 3 + 2]) * nz;
            if (va < vb) {
                const m = (va + vb) / 2, dva = m - va;
                o[i * 3] -= nx * dva; o[i * 3 + 1] -= ny * dva; o[i * 3 + 2] -= nz * dva;
                if (!b.sleeping) { const dvb = m - vb; ob[j * 3] -= nx * dvb; ob[j * 3 + 1] -= ny * dvb; ob[j * 3 + 2] -= nz * dvb; }
            }
        }
    }
    return deep;
}
export { pairOut };

// ------------------------------------------------------------------ getting up
// From face down: up on the hands, a knee brought under, kneeling, then standing (a.u 0..1).
function getUpFront(o, t, f, a) {
    const u = Math.min(1, Math.max(0, a.u)), H = BODY.hip * f.look.height;
    const ss = (v) => { const x = Math.min(1, Math.max(0, v)); return x * x * (3 - 2 * x); };
    const mix = (x, y, k) => x + (y - x) * k;
    o.fill(0);
    const k1 = ss(u / 0.32), k2 = ss((u - 0.28) / 0.34), k3 = ss((u - 0.6) / 0.4);
    // the trunk: flat on the front (pitched forward) -> on hands and knees -> kneeling up -> standing
    o[P.PITCH] = mix(mix(1.5, 1.1, k1), 0.35, k2) * (1 - k3);
    o[P.Y] = mix(mix(-(H - 0.11), -(H - 0.32), k1), mix(-(H - 0.45), -0.01, k3), k2);
    o[P.Z] = mix(0.3, 0.05, k1) * (1 - k2);
    o[P.SP] = (0.1 * k1 + 0.35 * k2) * (1 - k3);
    // arms: from by the head to straight under the shoulders (pressing up), then let go
    o[P.LSP] = mix(mix(2.2, 1.45, k1), 0.6, k2) * (1 - k3); o[P.RSP] = mix(mix(0.4, 1.45, k1), 0.9, k2) * (1 - k3);
    o[P.LSR] = mix(0.7, 0.2, k1) * (1 - k3) + 0.09; o[P.RSR] = mix(0.3, 0.2, k1) * (1 - k3) + 0.09;
    o[P.LE] = mix(1.2, 0.15, k1) * (1 - k2) + 0.4 * k2 * (1 - k3) + 0.16; o[P.RE] = mix(0.4, 0.15, k1) * (1 - k2) + 0.3 * k2 * (1 - k3) + 0.16;
    // legs: the knees come under the hips (kneeling), the right foot forward, then up
    o[P.LHP] = mix(0.05, 1.3, k2) * (1 - k3) + 0.05; o[P.RHP] = mix(0.35, 1.9, k2) * (1 - k3) + 0.05;
    o[P.LK] = mix(mix(0.15, 0.6, k1), 1.9, k2) * (1 - k3) + 0.06; o[P.RK] = mix(mix(0.9, 1.1, k1), 1.7, k2) * (1 - k3) + 0.06;
    o[P.LA] = 0.5 * (1 - k3); o[P.RA] = -0.3 * k2 * (1 - k3);
    o[P.HP] = mix(-0.2, -0.6, k1) * (1 - k2) - 0.3 * k2 * (1 - k3);
    o[P.MOUTH] = 0.3 * (1 - k3); o[P.BROW] = 0.4 * (1 - k3);
}
// (installed once: the getting-up clip by how the body lies; the back is the old one)
let installed = false;
export function installGetUp() {
    if (installed || !CLIPS.getUp) return;
    installed = true;
    const back = CLIPS.getUp;
    CLIPS.getUpFront = getUpFront;
    CLIPS.getUp = (o, t, f, a) => {
        if (f.lieFront) { getUpFront(o, t, f, a); if (a && a.u >= 0.999) f.lieFront = false; return; }
        back(o, t, f, a);
    };
}

const _pose = new Float32Array(P.N);
// Where the figure goes so that the getting-up clip's first pose lies where the body lies:
// facing (up or down) by the body, turned so the clip's spine lies along the body's, moved so the
// clip's hips are on the body's hips. Sets fig.lieFront, fig.yaw, fig.pos.
export function placeForGetUp(fig, pts, ground, faceUp) {
    installGetUp();
    fig.lieFront = !faceUp;
    // the body: hips and the direction of its spine along the ground
    const hx = pts[0], hz = pts[2], sx = pts[3] - pts[0], sz = pts[5] - pts[2];
    const spineYaw = Math.atan2(sx, sz);
    // the clip at its start, standing at the origin facing +z: where are its hips and its spine?
    const keep = fig.pose.slice(), pos = fig.pos.clone(), yaw = fig.yaw, ik = { ...fig.ik };
    (faceUp ? CLIPS.getUp : CLIPS.getUp)(_pose, 0, fig, { u: 0 });
    fig.pose.set(_pose); fig.pos.set(0, 0, 0); fig.yaw = 0; fig.ik.handL = fig.ik.handR = fig.ik.footL = fig.ik.footR = null;
    const par = fig.parent; fig.parent = null;
    fig.solve();
    const F = fig.f, cx = F.pelvis.p.x, cz = F.pelvis.p.z, csx = F.neck.p.x - cx, csz = F.neck.p.z - cz;
    fig.pose.set(keep); Object.assign(fig.ik, ik); fig.parent = par; fig.pos.copy(pos); fig.yaw = yaw;
    const clipYaw = Math.atan2(csx, csz);
    const Y = spineYaw - clipYaw;
    const c = Math.cos(Y), s = Math.sin(Y);
    // (the clip's hips, turned by Y, onto the body's hips)
    fig.yaw = Y;
    fig.pos.set(hx - (cx * c + cz * s), ground(hx, hz, pts[1] + 0.5), hz - (-cx * s + cz * c));
    return fig;
}
void RP;
