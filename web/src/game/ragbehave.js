// What a ragdoll's muscles do (game/ragdoll.js asks while the body has tone). A light layer,
// not a simulation of the body: springs that pull a few points towards where a person would
// put them, and one extra rule (a straight leg carries the hips) while standing.
//
//   stagger   shot in a leg or shoved: the trunk is held up, the body tips over its standing
//             foot and steps with the other to where it is falling (the capture point), one,
//             two or three steps, then gives way and falls; a wounded leg folds when it has to
//             carry the body
//   brace     a car about to hit: the hands go out towards its bonnet
//   protect   falling: the hands go towards the ground where the body is going, the head is held
//   clutch    hurt and alive: the nearer hand presses on the wound
//   writhe    alive on the ground after a fall: the knees come up, the body rocks a little, for a
//             few seconds, then lies still (so it may sleep until it gets up)
//   limp      dead: nothing (the tone runs out in a fraction of a second)
//
// Each body is told how it fell: opts.cause ('legs', 'chest', 'head', 'car', 'explosion', 'fall',
// 'shove', 'down', 'melee', 'fire'), opts.alive, opts.hitBy (the car), opts.wound (a point).

import * as THREE from 'three';
import { MASS, RP } from './ragdoll.js';

const _c = new THREE.Vector3(), _v = new THREE.Vector3(), _t = new THREE.Vector3();
// what each point's muscles pull against (hands, elbows and head: the chest; legs and trunk: the pelvis)
const REACT = [15, 15, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0];

// a cheap repeatable number per body and purpose (0..1)
const rnd = (seed, k) => { const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };

export class RagBrain {
    constructor() { this.mode = 'limp'; this.t = 0; this.seed = 0; }
    start(r, opts) {
        this.t = 0; this.seed = (this.seed + 1.618) % 1000; this.steps = 0; this.phase = 0; this.writhe = 0; this.down = false; this.stairs = false;
        this.hitBy = opts.hitBy || null;
        const cause = opts.cause || '';
        this.cause = cause;
        const legShot = cause === 'legs' || (r.wound >= 0 && [RP.knL, RP.knR, RP.anL, RP.anR, RP.hipL, RP.hipR].includes(r.wound));
        if (legShot && r.wound < 0) r.wound = rnd(this.seed, 1) < 0.5 ? RP.knL : RP.knR;
        // a stagger first: shoved; shot in a leg (most of the time); a light blow
        const stag = (cause === 'shove' && r.alive) || (legShot && rnd(this.seed, 2) < 0.75) || cause === 'melee';
        if (stag) {
            this.mode = 'stagger';
            this.maxSteps = 1 + Math.floor(rnd(this.seed, 3) * (cause === 'shove' ? 3 : 2));
            this.stagT = 0.6 + rnd(this.seed, 4) * 0.8;
            r.tone = Math.max(r.tone, 1);
            this.pickStance(r);
        } else {
            this.mode = this.hitBy ? 'brace' : r.tone > 0.05 ? 'protect' : 'limp';
            // standing and not held up: the knees go first
            if (!this.hitBy && cause !== 'explosion') this.buckle(r, r.alive ? 0.6 : 1);
        }
        this.writheT = r.alive ? 1.6 + rnd(this.seed, 5) * 2.2 : 0;
    }
    // the foot under more of the weight stands; the other swings
    pickStance(r) {
        const p = r.p;
        r.com(_c);
        const dl = (p[RP.anL * 3] - _c.x) ** 2 + (p[RP.anL * 3 + 2] - _c.z) ** 2, dr = (p[RP.anR * 3] - _c.x) ** 2 + (p[RP.anR * 3 + 2] - _c.z) ** 2;
        this.stance = dl < dr ? RP.anL : RP.anR;
        this.phase = 0;
    }
    // the knees pushed forward (in the pelvis's frame) and the hips back: a standing body folds
    buckle(r, v) {
        const p = r.p, F = this.fwd(r);
        if (p[1] - r.gy[0] < 0.6) return;
        for (const kn of [RP.knL, RP.knR]) r.kick(kn, F.x, -0.3, F.z, v * (r.wound === kn ? 1.5 : 1));
        r.kick(RP.pelvis, -F.x, -0.5, -F.z, v * 0.4);
    }
    hurt(r, at, dx, dz) {
        if (r.alive || r.tone > 0.2) r.wound = at;
        void dx; void dz;
    }
    // nothing left to do (the body may go to sleep)
    quiet(r) { return this.mode === 'limp' || this.mode === 'rest' || r.tone < 0.05; }

    // A muscle: point i pulled towards (x, y, z) by a damped spring of strength w (1: about 14 rad/s,
    // critically damped), pushing back on the part it hangs from (REACT), so the body cannot move
    // itself along by its own muscles: only the ground can do that.
    pull(r, i, x, y, z, w) {
        if (w <= 0) return;
        const p = r.p, o = r.o, a = i * 3, j = REACT[i], b = j * 3, h = 1 / 120;
        const k = 200 * w, c = 2 * Math.sqrt(k), mr = MASS[i] / MASS[j];
        for (let q = 0; q < 3; q++) {
            const t = q === 0 ? x : q === 1 ? y : z;
            const vrel = ((p[a + q] - o[a + q]) - (p[b + q] - o[b + q])) / h;
            const dv = (k * (t - p[a + q]) - c * vrel) * h;
            o[a + q] -= dv * h; o[b + q] += dv * h * mr;
        }
    }

    act(r, h, ground) {
        const p = r.p, o = r.o;
        this.t += h;
        r.com(_c);
        // the body's speed (m/s, from the steps' positions)
        let vx = 0, vy = 0, vz = 0;
        for (let i = 0; i < 16; i++) { vx += (p[i * 3] - o[i * 3]) * MASS[i]; vy += (p[i * 3 + 1] - o[i * 3 + 1]) * MASS[i]; vz += (p[i * 3 + 2] - o[i * 3 + 2]) * MASS[i]; }
        vx /= 75 * h; vy /= 75 * h; vz /= 75 * h;
        const gy = ground(_c.x, _c.z, _c.y + 0.5), hcom = _c.y - gy;
        const tone = r.tone;
        // falling the way it moves (or the way the trunk leans)
        const sp = Math.hypot(vx, vz);
        if (sp > 0.4) r.fall.set(vx / sp, 0, vz / sp);
        const down = hcom < 0.42 && Math.abs(vy) < 0.8;
        if (down && !this.down) { this.down = true; this.downT = this.t; }
        if (this.mode === 'brace' && this.t > 0.18) this.mode = 'protect';
        // in the water: it floats (no stepping, no writhing; arms and legs let go)
        if (r.inWater && this.mode !== 'rest') { this.mode = 'rest'; r.tone = 0.04; return; }
        if (this.mode === 'stagger') {
            if (this.t > this.stagT + 0.5 || this.steps >= this.maxSteps || hcom < 0.62 || sp > 4.5) { this.why = `t${this.t.toFixed(2)} steps${this.steps}/${this.maxSteps} h${hcom.toFixed(2)} v${sp.toFixed(1)}`; this.mode = 'protect'; r.tone = r.alive ? 0.8 : 0.35; this.buckle(r, 1.2); }
            else this.stagger(r, h, ground, vx, vz, sp, hcom);
        }
        // (lying across steps the hips may stay high over the step below and never count as down: after
        // four seconds it is down wherever it lies)
        if (this.mode === 'protect' && !this.down && this.t > 4) { this.down = true; this.downT = this.t - 0.35; }
        // SBS round 12b (owner's decision): down a flight of stairs (the ground under the hips, the head and
        // the feet more than 30 cm apart) the body settles in about a second and a half, not three or four:
        // down as soon as it has slowed, hardly any writhing, at rest by 1.5 s after the fall began
        if (this.t > 0.3 && !this.stairs && r.gy) {
            const g0 = r.gy[RP.pelvis], g1 = r.gy[RP.head], g2 = r.gy[RP.anL], g3 = r.gy[RP.anR];
            if (Math.max(g0, g1, g2, g3) - Math.min(g0, g1, g2, g3) > 0.3) this.stairs = true;
        }
        if (this.stairs) {
            if (this.mode === 'protect' && !this.down && this.t > 0.7 && sp < 0.8 && Math.abs(vy) < 0.6) { this.down = true; this.downT = this.t - 0.35; }
            // (the stairs' own rule below ends the writhing, not the general one)
            if (this.down) this.writheT = 9;
            // (let go only once it has slowed: going slack while still sliding down the steps folds a knee the wrong way)
            if ((this.mode === 'writhe' || (this.mode === 'protect' && r.alive && this.down)) && ((this.t > 1.5 && sp < 0.6) || this.t > 3)) { this.mode = 'rest'; r.tone = 0.04; }
        }
        if (this.mode === 'protect' && this.down && r.alive && this.t - this.downT > 0.35) this.mode = 'writhe';
        if (this.mode === 'protect' && !r.alive && this.down && this.t - this.downT > 0.4) { this.mode = 'limp'; r.tone = 0; }
        if (this.mode === 'writhe' && (this.t - this.downT > this.writheT + 0.35)) { this.mode = 'rest'; r.tone = 0.04; }
        const P = (i, q) => p[i * 3 + q];
        // hands: towards the car, towards the ground ahead, or one on the wound
        let clutch = -1;
        if (r.wound >= 0 && (r.alive || tone > 0.2) && this.mode !== 'brace') {
            const w = r.wound;
            // the hand on the other side reaches a wound on an arm; otherwise the nearer hand
            clutch = (w >= 3 && w <= 5) ? RP.haR : (w >= 6 && w <= 8) ? RP.haL : ((P(RP.haL, 0) - P(w, 0)) ** 2 + (P(RP.haL, 2) - P(w, 2)) ** 2 < (P(RP.haR, 0) - P(w, 0)) ** 2 + (P(RP.haR, 2) - P(w, 2)) ** 2 ? RP.haL : RP.haR);
            this.pull(r, clutch, P(w, 0), P(w, 1) + 0.03, P(w, 2), 0.8 * tone);
        }
        if (this.mode === 'brace' && this.hitBy) {
            const c = this.hitBy;
            for (const ha of [RP.haL, RP.haR]) {
                _t.set(p[ha * 3], p[ha * 3 + 1], p[ha * 3 + 2]).applyMatrix4(c.inv);
                _t.set(Math.max(-c.hw, Math.min(c.hw, _t.x)), (c.prof ? c.prof[c.prof.length - 1] : c.bonnet) + 0.15, c.hl + 0.1).applyMatrix4(c.M);
                this.pull(r, ha, _t.x, _t.y, _t.z, 1.5 * tone);
            }
        } else if (this.mode === 'protect' || this.mode === 'stagger') {
            // out towards the fall, below the shoulders (the hand nearer the ground first)
            const reach = this.mode === 'stagger' ? 0.3 : 0.5;
            for (const [sh, ha] of [[RP.shL, RP.haL], [RP.shR, RP.haR]]) {
                if (ha === clutch) continue;
                const ty = Math.max(gy + 0.05, P(sh, 1) - (this.mode === 'stagger' ? 0.25 : 0.45));
                this.pull(r, ha, P(sh, 0) + r.fall.x * reach, ty, P(sh, 2) + r.fall.z * reach, 0.7 * tone);
            }
            // the neck holds the head off the ground
            if (!this.down) this.pull(r, RP.head, P(RP.chest, 0), P(RP.chest, 1) + 0.18, P(RP.chest, 2), 0.4 * tone);
        } else if (this.mode === 'writhe') {
            // the knees drawn up and let down slowly, the body rocking a little onto a side
            const u = this.t - this.downT, s = Math.sin(u * 2.3 + this.seed), k = 0.25 * tone;
            for (const [hip, kn] of [[RP.hipL, RP.knL], [RP.hipR, RP.knR]]) {
                r.frames();
                const F = this.fwd(r);
                this.pull(r, kn, P(hip, 0) + F.x * (0.22 + 0.12 * s), P(hip, 1) + 0.16 + 0.08 * s, P(hip, 2) + F.z * (0.22 + 0.12 * s), k);
            }
            _v.set(P(RP.shL, 0) - P(RP.shR, 0), 0, P(RP.shL, 2) - P(RP.shR, 2)).normalize();
            const roll = Math.sin(u * 1.3 + this.seed * 3) * 0.06;
            this.pull(r, RP.chest, P(RP.chest, 0) + _v.x * roll, P(RP.chest, 1) + 0.02 * (1 + s), P(RP.chest, 2) + _v.z * roll, 0.15 * tone);
            if (clutch < 0) this.pull(r, RP.haL, P(RP.belly, 0), P(RP.belly, 1) + 0.08, P(RP.belly, 2), 0.3 * tone);
        }
    }
    // the pelvis's forward
    fwd(r) {
        const p = r.p;
        const lx = p[27] - p[36], ly = p[28] - p[37], lz = p[29] - p[38];
        const ux = p[45] - p[0], uy = p[46] - p[1], uz = p[47] - p[2];
        return _t.set(ly * uz - lz * uy, lz * ux - lx * uz, lx * uy - ly * ux).normalize();
    }

    // standing and stepping: the trunk held over the hips, the swing foot to where the body is going
    stagger(r, h, ground, vx, vz, sp, hcom) {
        const p = r.p, P = (i, q) => p[i * 3 + q];
        const tone = r.tone;
        // the trunk upright over the pelvis
        const pel = RP.pelvis;
        this.pull(r, RP.belly, P(pel, 0), P(pel, 1) + 0.2, P(pel, 2), 1.5 * tone);
        this.pull(r, RP.chest, P(pel, 0) + vx * 0.03, P(pel, 1) + 0.5, P(pel, 2) + vz * 0.03, 2 * tone);
        this.pull(r, RP.head, P(RP.chest, 0), P(RP.chest, 1) + 0.19, P(RP.chest, 2), 1.2 * tone);
        // the swing foot: lifted, towards the capture point (where the body would stop over it)
        const sw = this.stance === RP.anL ? RP.anR : RP.anL, swK = sw - 1, swHip = sw - 2;
        r.com(_c);
        const w = Math.sqrt(Math.max(0.3, hcom) / 9.8) * 0.85;
        const side = sw === RP.anL ? 1 : -1;
        // (a little to its own side of the body's path)
        const lx = -r.fall.z * side * 0.1, lz = r.fall.x * side * 0.1;
        const tx = _c.x + vx * w + lx, tz = _c.z + vz * w + lz;
        this.phase += h / 0.3;
        const gy = ground(tx, tz, P(sw, 1) + 0.5);
        const lift = Math.sin(Math.min(1, this.phase) * Math.PI) * 0.13;
        this.pull(r, sw, tx, gy + 0.06 + lift, tz, 1.5 * tone);
        // its knee forward and up while it swings
        this.pull(r, swK, (P(swHip, 0) + tx) / 2 + r.fall.x * 0.08, (P(swHip, 1) + gy) / 2 + 0.12 + lift, (P(swHip, 2) + tz) / 2 + r.fall.z * 0.08, 0.6 * tone);
        // planted: the other foot swings next
        if ((this.phase > 0.85 && P(sw, 1) - gy < 0.13) || this.phase > 1.4) { this.steps++; this.stance = sw; this.phase = 0; }
        void sp;
    }

    // while standing, inside the passes: the standing leg is kept straight enough to carry the hips
    // (a wounded leg hardly), the ankle planted
    hold(r) {
        if (this.mode !== 'stagger') return;
        const p = r.p, an = this.stance, hip = an - 2;
        // (only a foot that is on the ground can carry anything)
        if (p[an * 3 + 1] - r.gy[an] > 0.08) return;
        const weak = r.wound === an || r.wound === an - 1 || r.wound === hip;
        const want = (r.thigh + r.shin) * (weak ? 0.8 : 0.97);
        const dx = p[hip * 3] - p[an * 3], dy = p[hip * 3 + 1] - p[an * 3 + 1], dz = p[hip * 3 + 2] - p[an * 3 + 2], l = Math.hypot(dx, dy, dz) || 1;
        if (l >= want) return;
        // (the hips go up; the ankle stays where it stands)
        // (a bent leg straightens at a leg's pace, never in a jump)
        const k = Math.min((want - l) * (weak ? 0.15 : 0.9) * r.tone, 0.003) / l;
        for (const i of [hip, RP.pelvis, hip === RP.hipL ? RP.hipR : RP.hipL]) { p[i * 3] += dx * k; p[i * 3 + 1] += dy * k; p[i * 3 + 2] += dz * k; }
    }
}
