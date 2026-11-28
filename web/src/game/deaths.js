// Dying, by what killed you. A person who is killed plays a death that reads from the
// third-person camera, then, close to the camera (and with the people pack), the body is
// handed to the active ragdoll (ragdoll.js) in the pose the clip has reached and with the
// speed it was falling at, and settles on whatever is under it; far away, or without the
// pack, the clip itself ends lying on the ground.
//
//   head       the head snaps back, the knees go at once: dropped where they stood
//   chest      a jolt back, a hand to the chest, a step or two back, the knees give, over backwards
//   legs       the leg folds, down onto a knee with the hands out, then forwards onto the face
//   car        swept off the feet, thrown with the car's speed, arms and legs everywhere
//   explosion  lifted and spread out, thrown away from the blast
//   fall       from a height: the legs fold on landing and the body goes over
//   fire       arms up to the face, a turn and a stagger, then down
//   melee      a blow: turned by it and down sideways
//
// The cause is worked out from the hit (game/weapons.js personHit: the height of the bullet on
// the body; crime/crimes.js hurtPed: how) and kept on the person as p.death = { cause, dx, dz, speed }.
// Hooks: people.js asks deaths.ped(), deaths.officer() and deaths.player() first for anyone dead.
// The clip is CLIPS.death (arg { cause, side }); DEATH_CAUSES lists the causes and their timing.
// Also here: people taking cover from gunfire (they flinch, duck and run bent over, or crouch
// behind something) and the clips for it (crouch, crouchRun, duck).

import { P, BODY } from './figure.js';
import { CLIPS, UPPER_CLIPS, ONE_SHOT, CLIP_EVENTS } from './poses.js';

const sin = Math.sin, cos = Math.cos, PI = Math.PI;
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ss = (v) => { const t = c01(v); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// how long each death takes to reach the ground (s), and when a ragdoll takes over near the camera
export const DEATH_CAUSES = {
    head: { len: 0.95, rag: 0.22, tone: 0.0, back: 0.6, up: 0.2 },
    chest: { len: 1.5, rag: 0.75, tone: 0.25, back: 1.3, up: 0.3 },
    legs: { len: 1.6, rag: 0.95, tone: 0.45, back: -0.7, up: 0.1 },
    car: { len: 0.9, rag: 0, tone: 0.1, back: 0, up: 2.2 },
    explosion: { len: 1.4, rag: 0.1, tone: 0.0, back: 6, up: 4.5 },
    fall: { len: 0.8, rag: 0.12, tone: 0.2, back: 0.4, up: 0 },
    fire: { len: 2.6, rag: 1.9, tone: 0.5, back: 0.4, up: 0.2 },
    melee: { len: 1.2, rag: 0.4, tone: 0.3, back: 1.2, up: 0.3 },
};

const _a = new Float32Array(P.N), _b = new Float32Array(P.N);

// lying on the back (face up) or on the front (face down), arms and legs as they fell
function lying(o, f, front, side, seed) {
    o.fill(0);
    const H = BODY.hip * f.look.height;
    o[P.Y] = -(H - (front ? 0.11 : 0.13));
    o[P.Z] = front ? 0.3 : -0.35;
    o[P.PITCH] = front ? 1.5 : -1.52;
    o[P.ROLL] = side * 0.35;
    const s = seed % 2 ? 1 : -1;
    if (front) {
        o[P.LSP] = 2.2 + 0.4 * s; o[P.RSP] = 0.4 - 0.3 * s; o[P.LSR] = 0.7; o[P.RSR] = 0.3; o[P.LE] = 1.2; o[P.RE] = 0.4;
        o[P.LHP] = 0.05; o[P.RHP] = 0.35; o[P.LK] = 0.15; o[P.RK] = 0.9; o[P.LHR] = 0.1; o[P.RHR] = 0.2; o[P.LA] = 0.6; o[P.RA] = 0.5;
        o[P.HY] = 1.0 * s; o[P.HP] = -0.2; o[P.SR] = 0.1 * s;
    } else {
        o[P.LSR] = 1.0; o[P.RSR] = 0.6; o[P.LSP] = 0.2 + 0.2 * s; o[P.RSP] = -0.1; o[P.LE] = 0.6; o[P.RE] = 1.0;
        o[P.LHP] = 0.3; o[P.RHP] = 0.05; o[P.LK] = 0.7; o[P.RK] = 0.12; o[P.LHR] = 0.25; o[P.RHR] = 0.15;
        o[P.HP] = -0.15; o[P.HY] = 0.5 * s;
    }
    o[P.BLINK] = 1; o[P.MOUTH] = 0.25;
}
const blend = (o, a, k) => { for (let i = 0; i < P.N; i++) o[i] += (a[i] - o[i]) * k; };

// CLIPS.death: a.cause, a.side (-1..1: which way it turns), a.front (end face down)
function death(o, t, f, a = {}) {
    const cause = a.cause || 'chest', side = a.side ?? (f.seed % 2 ? 0.6 : -0.6), H = BODY.hip * f.look.height;
    o.fill(0);
    const end = DEATH_CAUSES[cause] ? DEATH_CAUSES[cause].len : 1.4;
    let front = false, k = 0;      // k: how far into lying down
    if (cause === 'head') {
        // the snap: head back, arms jerk up a little, then everything lets go and drops
        const snap = ss(t / 0.08) * (1 - ss((t - 0.12) / 0.3)), drop = ss((t - 0.06) / 0.45);
        o[P.HP] = -0.75 * snap + 0.4 * drop; o[P.SP] = -0.2 * snap + 0.5 * drop * (1 - ss((t - 0.45) / 0.3));
        o[P.LSR] = 0.45 * snap + 0.25; o[P.RSR] = 0.5 * snap + 0.25; o[P.LE] = 0.4 + 0.5 * snap; o[P.RE] = 0.5 + 0.4 * snap;
        o[P.LK] = 2.0 * drop; o[P.RK] = 1.8 * drop; o[P.LHP] = 1.1 * drop; o[P.RHP] = 1.0 * drop; o[P.LA] = -0.6 * drop; o[P.RA] = -0.5 * drop;
        o[P.Y] = -0.5 * drop * H;
        o[P.PITCH] = 0.25 * drop;
        o[P.BLINK] = c01(t * 20); o[P.MOUTH] = 0.5;
        k = ss((t - 0.42) / 0.5);
    } else if (cause === 'chest' || cause === 'melee') {
        // the jolt: shoulders and head thrown back, a hand to the chest
        const j = ss(t / 0.07) * (1 - 0.6 * ss((t - 0.12) / 0.3));
        const turn = cause === 'melee' ? side : side * 0.4;
        o[P.SP] = -0.35 * j + 0.35 * ss((t - 0.5) / 0.3); o[P.PITCH] = -0.15 * j; o[P.HP] = -0.4 * j + 0.3 * ss((t - 0.3) / 0.3);
        o[P.SY] = 0.35 * turn * j; o[P.YAW] = 0.3 * turn * ss(t / 0.3); o[P.SR] = 0.25 * turn * ss(t / 0.4);
        o[P.RSP] = 1.0; o[P.RE] = 2.05; o[P.RSR] = -0.35; o[P.RST] = -0.6;               // the hand pressed to it
        o[P.LSR] = 0.5 + 0.4 * j; o[P.LSP] = -0.3 * j + 0.4 * ss((t - 0.5) / 0.3); o[P.LE] = 0.5;
        // two steps back, the knees going
        const st = c01(t / 0.6), ph = st * 2 * PI;
        o[P.LHP] = -0.35 * sin(ph) * (1 - st) + 0.5 * ss((t - 0.5) / 0.4); o[P.RHP] = 0.35 * sin(ph) * (1 - st) + 0.3 * ss((t - 0.5) / 0.4);
        o[P.LK] = 0.3 * Math.max(0, sin(ph)) + 1.4 * ss((t - 0.45) / 0.4); o[P.RK] = 0.3 * Math.max(0, -sin(ph)) + 1.2 * ss((t - 0.45) / 0.4);
        o[P.Z] = -0.35 * ss(t / 0.6); o[P.Y] = -0.1 * ss(t / 0.5) - 0.3 * ss((t - 0.45) / 0.4) * H;
        o[P.PAIN] = 1; o[P.MOUTH] = 0.6; o[P.BROW] = -0.7; o[P.BLINK] = 0.5 * ss((t - 0.5) / 0.3);
        k = ss((t - 0.75) / 0.7);
    } else if (cause === 'legs') {
        // the left leg goes; down onto that knee, the hands out, then forward onto the face
        const g = ss(t / 0.2), kn = ss((t - 0.15) / 0.4), over = ss((t - 0.8) / 0.6);
        o[P.LK] = 1.5 * g + 0.7 * kn; o[P.LHP] = 0.5 * g + 0.4 * kn; o[P.LA] = -0.5 * g;
        o[P.RK] = 0.4 * g + 1.0 * kn; o[P.RHP] = 0.2 * g + 0.9 * kn; o[P.RA] = -0.3;
        o[P.ROLL] = 0.15 * g * (1 - kn); o[P.SR] = -0.2 * g;
        o[P.Y] = -(0.12 * g + 0.38 * kn) * H / 0.92;
        o[P.PITCH] = 0.25 * kn + 0.5 * over; o[P.SP] = 0.3 * kn;
        o[P.LSP] = 0.4 * g + 0.9 * kn; o[P.RSP] = 0.6 * g + 0.8 * kn; o[P.LE] = 0.4; o[P.RE] = 0.4; o[P.LSR] = 0.3; o[P.RSR] = 0.3;     // hands out to the ground
        o[P.HP] = -0.2 * kn; o[P.PAIN] = 1; o[P.MOUTH] = 0.8; o[P.BROW] = -0.8;
        front = true; k = ss((t - 0.95) / 0.6);
    } else if (cause === 'car') {
        // the legs swept forward, the body thrown back and turned, arms out
        const s = ss(t / 0.12), spin = ss(t / 0.5);
        o[P.LHP] = 1.4 * s; o[P.RHP] = 1.0 * s; o[P.LK] = 0.5 * s; o[P.RK] = 0.9 * s;
        o[P.PITCH] = -1.1 * spin; o[P.ROLL] = side * 0.9 * spin; o[P.YAW] = side * 0.8 * spin;
        o[P.LSR] = 1.6 * s; o[P.RSR] = 1.4 * s; o[P.LSP] = 1.0 * s; o[P.RSP] = -0.4 * s; o[P.LE] = 0.4; o[P.RE] = 0.9;
        o[P.Y] = 0.25 * sin(c01(t / 0.5) * PI) - 0.3 * spin * H;
        o[P.HP] = 0.5 * s; o[P.MOUTH] = 1; o[P.BLINK] = 1;
        k = ss((t - 0.35) / 0.5);
    } else if (cause === 'explosion') {
        // lifted, spread out, turned over backwards
        const s = ss(t / 0.1), air = sin(c01(t / 0.7) * PI);
        o[P.LSR] = 2.0 * s; o[P.RSR] = 1.9 * s; o[P.LSP] = 0.5; o[P.RSP] = 0.3; o[P.LE] = 0.3; o[P.RE] = 0.3;
        o[P.LHR] = 0.6 * s; o[P.RHR] = 0.5 * s; o[P.LHP] = 0.6 * s; o[P.RHP] = 0.2 * s; o[P.LK] = 0.6 * s; o[P.RK] = 0.3 * s;
        o[P.PITCH] = -1.3 * ss(t / 0.6); o[P.ROLL] = side * 0.6 * ss(t / 0.6);
        o[P.Y] = 0.6 * air; o[P.HP] = 0.6 * s; o[P.MOUTH] = 1; o[P.BLINK] = 1;
        k = ss((t - 0.6) / 0.6);
    } else if (cause === 'fall') {
        // the legs fold under the landing; over to one side
        const s = ss(t / 0.12);
        o[P.LK] = 2.1 * s; o[P.RK] = 1.9 * s; o[P.LHP] = 1.3 * s; o[P.RHP] = 1.1 * s; o[P.LA] = -0.7 * s; o[P.RA] = -0.6 * s;
        o[P.Y] = -0.55 * s * H; o[P.SP] = 0.7 * s; o[P.PITCH] = 0.3 * s; o[P.ROLL] = side * 0.4 * ss((t - 0.1) / 0.4);
        o[P.LSP] = 1.2 * s; o[P.RSP] = 1.0 * s; o[P.LE] = 0.5; o[P.RE] = 0.6; o[P.BLINK] = 1; o[P.PAIN] = 1;
        k = ss((t - 0.25) / 0.5);
    } else if (cause === 'fire') {
        // arms up to the face, a turn, a stagger, then down
        const w = sin(t * 9 + f.seed), u = ss(t / 0.3), drop = ss((t - 1.5) / 0.6);
        o[P.LSP] = 2.0 * u + 0.2 * w; o[P.RSP] = 1.9 * u - 0.2 * w; o[P.LE] = 2.0; o[P.RE] = 2.1; o[P.LSR] = 0.3; o[P.RSR] = 0.3;
        o[P.SP] = 0.45 * u + 0.1 * w; o[P.SR] = 0.25 * w; o[P.YAW] = 0.6 * sin(t * 2.3); o[P.HP] = 0.4;
        const ph = t * 8;
        o[P.LHP] = 0.3 * sin(ph) * (1 - drop) + 1.2 * drop; o[P.RHP] = -0.3 * sin(ph) * (1 - drop) + 1.0 * drop;
        o[P.LK] = 0.3 + 0.3 * Math.max(0, sin(ph)) + 1.5 * drop; o[P.RK] = 0.3 + 0.3 * Math.max(0, -sin(ph)) + 1.4 * drop;
        o[P.Y] = -0.08 - 0.45 * drop * H; o[P.PAIN] = 1; o[P.MOUTH] = 0.9 + 0.1 * w; o[P.BROW] = -1;
        front = side > 0; k = ss((t - 1.9) / 0.6);
    }
    if (k > 0) { lying(_a, f, front, side, f.seed | 0); blend(o, _a, k); }
    void end;
}
// down behind cover: on the haunches, head low, hands over it at first
function crouch(o, t, f, a = {}) {
    o.fill(0);
    const H = BODY.hip * f.look.height, br = sin(t * 2 + f.seed);
    o[P.Y] = -0.42 * H / 0.92; o[P.PITCH] = 0.25; o[P.SP] = 0.55 + br * 0.02; o[P.HP] = -0.25;
    o[P.LHP] = 1.6; o[P.RHP] = 1.35; o[P.LK] = 2.2; o[P.RK] = 1.9; o[P.LA] = -0.75; o[P.RA] = -0.55; o[P.LHR] = 0.18; o[P.RHR] = 0.22;
    o[P.LSP] = 0.6; o[P.RSP] = 0.6; o[P.LE] = 1.4; o[P.RE] = 1.4; o[P.LSR] = 0.15; o[P.RSR] = 0.15;
    o[P.BROW] = a.scared ? 0.9 : 0; o[P.HY] = sin(t * 0.8 + f.seed) * 0.4;      // looking round for where it comes from
}
// running bent double (a.phase, a.speed as the gait wants them)
function crouchRun(o, t, f, a = {}) {
    CLIPS.gait(o, t, f, { ...a, run: Math.min(1, a.run ?? 0.7) });
    o[P.SP] += 0.55; o[P.PITCH] += 0.2; o[P.HP] -= 0.45; o[P.Y] -= 0.12; o[P.LK] += 0.25; o[P.RK] += 0.25; o[P.LHP] += 0.25; o[P.RHP] += 0.25;
    o[P.LSP] = 1.9; o[P.RSP] = 1.8; o[P.LE] = 2.1; o[P.RE] = 2.0; o[P.LSR] = 0.5; o[P.RSR] = 0.5;      // hands over the head
    o[P.BROW] = 1; o[P.MOUTH] = 0.6;
}
// a duck at a shot: down and the hands up over the head, then up again (an upper-body one-shot)
function duck(o, t) {
    const k = sin(c01(t / 0.9) * PI);
    o[P.SP] = 0.6 * k; o[P.HP] = 0.4 * k; o[P.LSP] = 2.2 * k; o[P.RSP] = 2.1 * k; o[P.LE] = 2.1 * k + 0.2; o[P.RE] = 2.0 * k + 0.2; o[P.LSR] = 0.5 * k; o[P.RSR] = 0.5 * k;
    o[P.BLINK] = k; o[P.BROW] = 1; o[P.MOUTH] = 0.5 * k;
}
Object.assign(CLIPS, { death, crouch, crouchRun });
Object.assign(UPPER_CLIPS, { duck });
Object.assign(ONE_SHOT, { duck: 0.9 });
CLIP_EVENTS.death = [[0, 'death']];

// the cause from where a bullet struck: its height up the body
export function causeOfShot(hitY, footY, height, head) {
    if (head) return 'head';
    const up = (hitY - footY) / (1.8 * (height || 1));
    return up < 0.47 ? 'legs' : 'chest';
}

export class Deaths {
    constructor(game) {
        this.game = game;
        this.people = game.people;
        this.pending = null;        // what a hurtPed() call says it was, for the shot() it makes
        this.lastHit = null;        // where the last bullet struck a person (weapons.personHit)
        this.alarm = [];            // shots fired: where and when (people take cover)
    }

    // the cause for a person just killed
    note(p, dx, dz, head, how, dmg) {
        const lh = this.lastHit && this.lastHit.ref === p && this.game.realTime - this.lastHit.t < 0.5 ? this.lastHit : null;
        let cause = 'chest';
        const pend = this.pending && this.pending.p === p ? this.pending : null;
        if (pend && pend.how) cause = { car: 'car', explosion: 'explosion', fire: 'fire', melee: 'melee', knife: 'melee' }[pend.how] || 'chest';
        else if (pend && pend.dmg >= 150) cause = 'explosion';          // (a blast nobody in particular set off)
        else if (pend && pend.dmg === 16) cause = 'fire';               // (fire.js burns people 16 at a time)
        else if (lh) cause = causeOfShot(lh.y, p.y, p.look ? p.look.height : 1, head || lh.head);
        else if (head) cause = 'head';
        else if (p.vy !== undefined && p.vy < -10) cause = 'fall';
        const speed = pend && pend.speed !== undefined ? pend.speed : 0;
        p.death = { cause, dx, dz, speed, at: this.game.realTime };
        return cause;
    }

    // ------------------------------------------------------------------ the dead (people.js asks first)
    // A dead townsperson (e: people.js's record of the figure). Returns true: done here, drawn.
    ped(e, p, fig, an, dt) { return this.body(e, p, fig, an, dt, p.death); }
    officer(e, o, fig, an, dt) { return this.body(e, o, fig, an, dt, o.death); }

    body(e, p, fig, an, dt, d) {
        const pp = this.people, game = this.game;
        if (!d) d = p.death = { cause: 'chest', dx: -Math.sin(p.yaw || 0), dz: -Math.cos(p.yaw || 0), speed: 0, at: game.realTime };
        if (!e.dying || e.dying.d !== d) { e.dying = { d, t: 0, side: (fig.seed % 2 ? 1 : -1) * (0.5 + 0.5 * ((fig.seed * 7.3) % 1)) }; if (!e.rag) e.ragTried = false; }
        const D = e.dying, C = DEATH_CAUSES[d.cause] || DEATH_CAUSES.chest;
        D.t += dt;
        if (e.rag) {
            const r = pp.ragStep(e, fig, dt);
            p.x = r[0]; p.z = r[2]; p.vx = 0; p.vz = 0;
            an.playUpperBody(null);
            fig.draw();
            return true;
        }
        // the ragdoll takes the body over from the clip, close by
        if (D.t >= C.rag && !e.ragTried && fig.lod <= 1) {
            e.ragTried = true;
            fig.solve();
            const l = Math.hypot(d.dx, d.dz) || 1, push = d.cause === 'car' ? Math.max(3, d.speed * 0.7) : C.back;
            const vx = d.dx / l * push, vz = d.dz / l * push;
            if (pp.ragStart(e, fig, vx, C.up + (d.cause === 'car' ? d.speed * 0.12 : 0), vz, C.tone, { cause: d.cause, alive: false })) { fig.draw(); return true; }
        }
        // the clip (far away, before the hand-over, or with no ragdoll to be had)
        an.playUpperBody(null);
        an.play('death', { cause: d.cause, side: D.side }, D.t < 0.05 ? 0.08 : 0.2);
        an.update(dt);
        pp.sweat(fig, dt, 0.4);
        fig.solve(); pp.ragBlend(e, fig, dt); fig.draw();
        return true;
    }

    // The player down (weapons.down): the death by its cause, then the ragdoll. Returns true when done here.
    player(pr, pl, fig, an, dt) {
        const W = this.game.weapons;
        if (!W || !W.down) { this.playerDeath = null; return false; }
        if (!this.playerDeath) {
            const lc = this.playerCause && this.game.realTime - this.playerCause.at < 1 ? this.playerCause : null;
            const cause = lc ? lc.cause : pl.vel && pl.vel.y < -10 ? 'fall' : 'chest';
            this.playerDeath = { cause, dx: lc ? lc.dx : -Math.sin(pl.yaw), dz: lc ? lc.dz : -Math.cos(pl.yaw), speed: lc ? lc.speed || 0 : 0, at: this.game.realTime };
        }
        const p = { x: pl.pos.x, y: pl.pos.y, z: pl.pos.z, vx: 0, vz: 0, yaw: pl.yaw };
        fig.pos.copy(pl.pos); fig.yaw = pl.yaw;
        this.body(pr, p, fig, an, dt, this.playerDeath);
        if (pr.rag) { pl.pos.x = p.x; pl.pos.z = p.z; }
        return true;
    }

    // ------------------------------------------------------------------ gunfire: people take cover
    // A shot at (x, z): people near it flinch at once; those close duck and run bent over, a few crouch where they are.
    shotsFired(x, z, loud) {
        const pp = this.people, peds = this.game.peds, now = this.game.realTime;
        if (!pp || !peds) return;
        const r = Math.min(45, 12 + loud * 0.3);
        for (const p of peds.list) {
            if (p.mode === 'dead' || p.mode === 'down' || p.mode === 'stagger') continue;
            const d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
            if (d2 > r * r) continue;
            const e = pp.pedFigs.get(p);
            if (!e) continue;
            if (!e.cover || now - e.cover.at > 2) {
                const h = (p.slot * 0.618) % 1, kind = d2 < 15 * 15 ? (h < 0.25 ? 'crouch' : 'run') : 'flinch';
                const until = now + (kind === 'crouch' ? 5 + h * 12 : kind === 'run' ? 3.5 : 1);
                e.cover = { at: now, kind, until };
                e.anim.playUpperBody(kind === 'flinch' ? 'flinch' : 'duck');
                e.lookAt = pp.time + 1;
                if (kind === 'crouch') {
                    // down where they are, arms over the head (the cower people.js already plays), until it is quiet
                    p.cower = true; p.coverCower = true; p.mode = 'idle'; p.idle = until - now + 1; p.vx = 0; p.vz = 0;
                } else if (kind === 'run') {
                    // away bent double: laid over the run (an animator plays one whole-body clip at a time)
                    e.anim.addMotion((o, t) => {
                        const k = Math.min(1, t * 5);
                        o[P.SP] += 0.5 * k; o[P.PITCH] += 0.18 * k; o[P.HP] -= 0.4 * k; o[P.Y] -= 0.1 * k; o[P.LK] += 0.25 * k; o[P.RK] += 0.25 * k; o[P.LHP] += 0.2 * k; o[P.RHP] += 0.2 * k;
                        o[P.LSP] += 0.9 * k; o[P.RSP] += 0.9 * k; o[P.LE] += 0.7 * k; o[P.RE] += 0.7 * k;
                    }, until - now);
                }
            }
        }
    }
    // after people.js has animated a townsperson: someone taking cover keeps low (called for each ped)
    cover(e, p, an) {
        const c = e.cover;
        if (!c) return;
        const now = this.game.realTime;
        if (now > c.until || p.mode === 'dead' || p.mode === 'down') {
            e.cover = null;
            if (p.coverCower) { p.cower = false; p.coverCower = false; if (p.mode === 'idle' && this.game.peds) this.game.peds.flee(p, this.game.player.pos.x, this.game.player.pos.z, 6); }
        }
        void an;
    }
}

// ------------------------------------------------------------------ hooks into the game
export function installDeaths(game) {
    const deaths = new Deaths(game);
    game.deaths = deaths;
    const pp = game.people;
    if (pp) pp.deaths = deaths;
    const W = game.weapons, peds = game.peds, off = game.officers;
    // where a bullet struck a person
    if (W && W.personHit) {
        const ph = W.personHit.bind(W);
        W.personHit = (H, ...rest) => { deaths.lastHit = { ref: H.ref, y: H.y, head: H.head, t: game.realTime }; return ph(H, ...rest); };
    }
    // what a hurtPed() says it was (a car, a blast, fire, a blow)
    const C = game.crimes;
    if (C && C.hurtPed) {
        const hp = C.hurtPed.bind(C);
        C.hurtPed = (p, dmg, dx, dz, how, pos) => {
            deaths.pending = { p, how, dmg, speed: how === 'car' ? Math.hypot(dx, dz) : 0 };
            try { return hp(p, dmg, dx, dz, how, pos); } finally { deaths.pending = null; }
        };
    }
    if (peds) {
        const shot = peds.shot.bind(peds);
        peds.shot = (p, dmg, dx, dz, head) => {
            const was = p.mode;
            const r = shot(p, dmg, dx, dz, head);
            if (p.mode === 'dead' && was !== 'dead') deaths.note(p, dx, dz, head, null, dmg);
            return r;
        };
    }
    if (off) {
        const shot = off.shot.bind(off);
        off.shot = (o, dmg, dx, dz, head, shove) => {
            const was = o.mode;
            const r = shot(o, dmg, dx, dz, head, shove);
            if (o.mode === 'dead' && was !== 'dead') deaths.note(o, dx, dz, head, null, dmg);
            return r;
        };
    }
    // the player: what hurt him last
    if (W && W.damagePlayer) {
        const dp = W.damagePlayer.bind(W);
        W.damagePlayer = (n, fromX, fromZ, how) => {
            const P = game.playerPos();
            if (fromX !== undefined) {
                const r = Math.random();
                deaths.playerCause = { cause: how || (r < 0.22 ? 'head' : r < 0.82 ? 'chest' : 'legs'), dx: P.x - fromX, dz: P.z - fromZ, at: game.realTime };
            } else if (how) deaths.playerCause = { cause: how, dx: -Math.sin(game.player.yaw), dz: -Math.cos(game.player.yaw), at: game.realTime };
            return dp(n, fromX, fromZ, how);
        };
    }
    // a new death for the player each time he goes down
    if (W && W.knockOut) { const ko = W.knockOut.bind(W); W.knockOut = (...a) => { deaths.playerDeath = null; return ko(...a); }; }
    // shots: people take cover
    if (W && W.noise) {
        const noise = W.noise.bind(W);
        W.noise = (st) => { noise(st); if (!W.safe) deaths.shotsFired(game.player.pos.x, game.player.pos.z, st.noise || 40); };
    }
    return deaths;
}
