// Getting into a car, out of it, and taking one from its driver, as people really do it:
// walk to the door, reach for the handle, the door swings open on its hinge, sit down,
// pull the door shut. Stealing an occupied car: fling the door open, haul the driver out
// (he lands on the road, gets up, shakes a fist or runs), get in, shut the door.
//
// A sequence is a list of steps run by a Runner for one person (the player, a police
// officer, a taxi passenger). The player can walk away from the door until it is open.
// What counts as a crime, and when, is exactly as it was: the same calls to the police
// at the moment the car is taken.

import { MINI } from '../core/edition.js';
import * as THREE from 'three';
import { setPartOpen } from '../vehicles/carparts.js';
import { hasDoors } from '../vehicles/carbody.js';
import { wrapAngle } from '../core/rng.js';
import { CAR_MOVES } from './poses.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _yAx = new THREE.Vector3(0, 1, 0);
const _one = new THREE.Vector3(1, 1, 1), _mt = new THREE.Matrix4();
// The frame of a vehicle's body in the world (for a car: the road under it, between the axles).
export function bodyMatrix(v, out) {
    const g = v.group;
    out.compose(g.position, g.quaternion, _one);
    if (v.type === 'car') out.multiply(_mt.makeTranslation(0, -v.cg, 0));
    return out;
}
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ss = (v) => { const t = v < 0 ? 0 : v > 1 ? 1 : v; return t * t * (3 - 2 * t); };
const lerpAngle = (a, b, t) => a + wrapAngle(b - a) * t;
// (round 10) how much of poses.js CAR_MOVES a door asks for: a low roof (a sports car) and a tall sill (an SUV, a truck)
const lowOf = (d) => c01(((d.duck ?? 1) - 1.0) / 0.25), highOf = (d) => c01(((d.sillY || 0) - 0.42) / 0.2);
// the grab handle on the door pillar of a tall vehicle, in the car's frame (into out)
const grabOf = (d, out) => out.set(d.s * (Math.abs(d.seat.x) + 0.28), Math.min(d.roofY - 0.12, d.seat.y + 0.85), d.seat.z + 0.5);

// How a door is: 'ok', 'jammed' (it will not open: the other side, or the window) or 'off'
// (torn away: nothing to open or shut). Read from car.partState when the vehicle code
// provides it, from the part itself otherwise.
export function doorState(car, name) {
    const part = car.parts && car.parts[name], ps = car.partState ? car.partState[name] : null;
    const is = (k) => ps === k || (ps && typeof ps === 'object' && (ps.state === k || ps[k] === true));
    // (a soft body's door that the solver has broken loose or torn off is not a door to open and shut)
    if ((part && (part.gone || part.softState >= 0.5)) || is('off') || is('gone')) return 'off';
    if ((part && part.jammed) || is('jammed')) return 'jammed';
    return 'ok';
}
// Everything about one door of a car, in the car's body frame. The handle, the hinge, the
// sill, the seats and the roof are taken from car.model.points where the vehicle code
// gives them (points.doors.fl/fr/rl/rr { handle, hinge, sill }, seats, sillY, roofY:
// vehicles/carbody.js and carcabin.js), from the door part and the model's seats otherwise.
const DOOR_KEY = { doorFL: 'fl', doorFR: 'fr', doorRL: 'rl', doorRR: 'rr' };
const xyz = (p) => (p ? [p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]] : null);
function doorOf(car, name) {
    const part = car.parts && car.parts[name];
    if (!part || !part.def.handle || (car.glb && !car.glbRig)) return null;      // (round 29: a model's doors open too: carglb.js hangPieces)
    const m = car.model, pts = m.points || {}, s = name.endsWith('L') ? 1 : -1;
    const pd = pts.doors && pts.doors[DOOR_KEY[name]];
    const h = xyz(pd && pd.handle) || part.def.handle, hinge = xyz(pd && pd.hinge) || part.def.hinge;
    const front = name[4] === 'F', seats = pts.seats || m.seats;
    const seat = front ? seats[s > 0 ? 0 : 1] : seats[s > 0 ? 2 : 3] || { x: s * Math.abs(seats[0].x), y: seats[0].y, z: seats[0].z - 0.9 };
    const rearZ = h[2] - 0.2;
    const sill = pd && typeof pd.sill === 'number' ? pd.sill : pts.sillY, sillY = typeof sill === 'number' ? sill : Math.max(0.1, seat.y - 0.34);
    const roof = typeof pts.roofY === 'number' ? pts.roofY : m.shape && m.xMid !== undefined ? m.shape.top(m.xMid - seat.z) : 1.4;
    return {
        name, part, s, seat, handle: new THREE.Vector3(h[0], h[1], h[2]), hinge: new THREE.Vector3(hinge[0], hinge[1], hinge[2]),
        A0: new THREE.Vector3(s * (Math.abs(h[0]) + 0.5), 0, rearZ - 0.3),
        S1: new THREE.Vector3(s * (Math.abs(h[0]) + 0.27), 0, seat.z + 0.06),
        yawS1: -s * 0.4, state: doorState(car, name), sillY,
        // how far to duck under the roof: a low car a lot, a van hardly
        duck: Math.max(0.2, Math.min(1.25, (1.62 - roof) / 0.3 + 0.75)), roofY: roof,
    };
}

// One person going through a list of steps.
class Runner {
    constructor(seq, who, car, door, steps, done) {
        this.seq = seq; this.game = seq.game; this.who = who; this.car = car; this.door = door;
        this.steps = steps; this.i = -1; this.t = 0; this.done = done; this.over = false;
        this.M = new THREE.Matrix4();
        this.fig = who.fig; this.anim = who.anim;
        this.pos = who.pos; this.yaw = who.yaw;      // in the world while on foot
        this.local = new THREE.Vector3(); this.localYaw = 0; this.inCar = false;
        this.from = new THREE.Vector3(); this.fromYaw = 0;
        bodyMatrix(car, this.M);
        this.next();
    }
    next() {
        this.i++; this.t = 0;
        if (this.i >= this.steps.length) { this.finish(); return; }
        this.from.copy(this.inCar ? this.local : this.pos); this.fromYaw = this.inCar ? this.localYaw : this.yaw;
        const st = this.steps[this.i];
        if (st.swap) this.door = st.swap;      // (from here on the sequence works on another door)
        if (st.enter) st.enter(this);
    }
    finish(cancelled = false) {
        if (this.over) return;
        this.over = true;
        const f = this.fig;
        f.setIK('handL', null); f.setIK('handR', null); f.setIK('footL', null); f.setIK('footR', null);
        this.anim.playUpperBody(null);
        if (this.done) this.done(this, cancelled);
    }
    // points in the car's frame, to the world
    world(local, out) { return out.copy(local).applyMatrix4(this.M); }
    carYaw() { return this.car.yaw; }
    // where the door's handle is now (the door may be swinging)
    handleNow(out, inset = 0) {
        const d = this.door, a = d.part.angle * d.part.def.sign;
        out.copy(d.handle).sub(d.hinge);
        out.x -= d.s * inset;
        out.applyAxisAngle(_yAx, a).add(d.hinge);
        return out.applyMatrix4(this.M);
    }
    toCar() { if (this.inCar) return; this.inCar = true; _v.copy(this.pos).applyMatrix4(_m2.copy(this.M).invert()); this.local.copy(_v); this.localYaw = wrapAngle(this.yaw - this.carYaw()); this.from.copy(this.local); this.fromYaw = this.localYaw; }
    toWorld() { if (!this.inCar) return; this.inCar = false; this.world(this.local, this.pos); this.pos.y = this.game.world.groundAt(this.pos.x, this.pos.z, this.pos.y + 1); this.yaw = wrapAngle(this.localYaw + this.carYaw()); }
    update(dt) {
        if (MINI) dt *= 12;      // (round 15: getting in and out is all but instant in the Mini edition: no door animation to watch)
        if (this.over) return;
        if (!this.game.vehicles.includes(this.car)) { this.finish(true); return; }
        // the car stands still while someone is at its door (a held brake would find reverse)
        const c = this.car;
        if (c.type === 'car' && c !== this.game.vehicle) {
            c.controls.throttle = 0; c.controls.handbrake = 1; c.controls.brake = c.speed > 1.5 ? 1 : 0;
            if (c.speed < 1.5) { c.vel.x = 0; c.vel.z = 0; c.angVel.set(0, 0, 0); if (c.gear < 0) c.gear = 1; }
        }
        bodyMatrix(this.car, this.M);
        const st = this.steps[this.i];
        this.t += dt;
        const u = st.dur ? Math.min(1, this.t / st.dur) : 0;
        const end = st.tick ? st.tick(this, u, dt) : false;
        if (this.over) return;
        // place the figure
        const f = this.fig;
        if (this.inCar) { f.parent = this.M; f.pos.copy(this.local); f.yaw = this.localYaw; this.world(this.local, this.pos); }
        else { f.parent = null; f.pos.copy(this.pos); f.yaw = this.yaw; }
        this.anim.update(dt);
        if (st.post) st.post(this, u);
        f.visible = true;
        f.solve(); f.draw();
        if (end === true || (st.dur && u >= 1)) { if (st.exit) st.exit(this); this.next(); }
    }
}
const _m2 = new THREE.Matrix4();

// ------------------------------------------------------------------ the steps
const walkTo = (target, opts = {}) => ({
    walk: true,
    tick(r, u, dt) {
        const T = typeof target === 'function' ? target(r, _v2) : r.world(target, _v2);
        const dx = T.x - r.pos.x, dz = T.z - r.pos.z, d = Math.hypot(dx, dz);
        if (d < 0.14 || r.t > (opts.patience ?? 6)) { r.pos.x = T.x; r.pos.z = T.z; return true; }
        const sp = Math.min(d > 3 ? 4.6 : 2.5, d / dt);
        r.yaw = lerpAngle(r.yaw, Math.atan2(dx, dz), Math.min(1, dt * 12));
        r.pos.x += dx / d * sp * dt; r.pos.z += dz / d * sp * dt;
        r.pos.y = r.game.world.groundAt(r.pos.x, r.pos.z, r.pos.y + 0.6);
        r.anim.move(sp, dt);
        return opts.cancel ? opts.cancel(r) : false;
    },
});
// Walk to a point beside a vehicle without walking through it: round the nearer end if
// the straight line would cross the body.
function approach(car, from, target, opts = {}) {
    bodyMatrix(car, _m2);
    const p = _v.copy(from).applyMatrix4(_m3.copy(_m2).invert());
    const hw = (car.hw || 0.5) + 0.55, hl = (car.hl || 1) + 0.6;
    let crosses = false;
    for (let i = 1; i < 10 && !crosses; i++) {
        const x = p.x + (target.x - p.x) * i / 10, z = p.z + (target.z - p.z) * i / 10;
        if (Math.abs(x) < hw - 0.3 && Math.abs(z) < hl - 0.3) crosses = true;
    }
    const steps = [];
    if (crosses) {
        const e = (p.z + target.z > 0 ? 1 : -1) * hl;
        if (Math.abs(p.z) < hl && Math.abs(p.x) >= hw - 0.3) steps.push(walkTo(new THREE.Vector3(Math.sign(p.x) * hw, 0, e), opts));
        if (Math.sign(p.x) !== Math.sign(target.x) || Math.abs(p.x) < hw - 0.3) steps.push(walkTo(new THREE.Vector3(Math.sign(target.x) * hw, 0, e), opts));
    }
    steps.push(walkTo(target, opts));
    return steps;
}
const _m3 = new THREE.Matrix4();
const face = (dur = 0.18) => ({
    dur,
    tick(r, u, dt) { r.handleNow(_v); r.yaw = lerpAngle(r.fromYaw, Math.atan2(_v.x - r.pos.x, _v.z - r.pos.z), ss(u)); r.anim.move(0, dt); },
});
const reach = (dur = 0.28, hand = 'handR') => ({
    dur,
    enter(r) { r.anim.playUpperBody('reach'); },
    tick(r, u) { r.fig.setIK(hand, r.handleNow(_v), ss(u)); },
});
// a locked door: try it, rattle it, force it
const jiggle = (dur = 0.5) => ({
    dur,
    tick(r, u) {
        const sh = Math.sin(u * 40) * 0.012 * (1 - u * 0.3);
        r.door.part.target = Math.max(0, sh * 2 + (u > 0.8 ? 0.03 : 0));
        r.fig.setIK('handR', r.handleNow(_v).add(_v2.set(0, sh, 0)), 1);
    },
    post(r, u) { r.fig.pose[7] += Math.sin(u * 40) * 0.05; r.fig.pose[30] = -0.8; },
});
const openDoor = (dur = 0.42, hand = 'handR', inset = 0) => ({
    dur,
    enter(r) { setPartOpen(r.car, r.door.name, 1); if (r.onOpen) { r.onOpen(r); r.onOpen = null; } },
    tick(r, u) { r.fig.setIK(hand, r.handleNow(_v, inset), 1 - ss((u - 0.45) / 0.5)); },
    exit(r) { r.anim.playUpperBody(null); r.fig.setIK(hand, null); },
});
const stepTo = (key, dur = 0.4, yawKey = null) => ({
    dur,
    tick(r, u, dt) {
        r.toWorld();
        const T = r.world(r.door[key], _v2), k = ss(u);
        r.pos.x = r.from.x + (T.x - r.from.x) * k; r.pos.z = r.from.z + (T.z - r.from.z) * k;
        r.pos.y = r.game.world.groundAt(r.pos.x, r.pos.z, r.pos.y + 0.6);
        if (yawKey !== null) r.yaw = lerpAngle(r.fromYaw, r.carYaw() + (yawKey === 'handle' ? 0 : r.door[yawKey]), k);
        if (yawKey === 'handle') { r.handleNow(_v); r.yaw = lerpAngle(r.fromYaw, Math.atan2(_v.x - r.pos.x, _v.z - r.pos.z), k); }
        r.anim.move(Math.hypot(T.x - r.from.x, T.z - r.from.z) / dur * (u < 0.9 ? 1 : 0.2), dt);
    },
});
// from standing at the sill to sitting in the seat: hips in first, the outer leg follows
const sitDown = (dur = 0.75, clip = 'drive') => ({
    dur,
    enter(r) { r.toCar(); r.anim.play(clip, { recline: 0.3 }, dur * 0.8); },
    tick(r, u) {
        const k = ss(u), s = r.door.seat, d = r.door;
        r.local.x = r.from.x + (s.x - r.from.x) * ss(u * 1.15);
        r.local.z = r.from.z + (s.z - r.from.z) * k;
        r.local.y = r.from.y + (s.y - r.from.y) * ss((u - 0.1) / 0.7) + Math.sin(k * Math.PI) * 0.03;
        r.localYaw = lerpAngle(r.fromYaw, 0, ss(u * 1.3));
        // the outside foot stays on the road until the hips are in
        const w = 1 - ss((u - 0.45) / 0.3);
        _v.copy(r.from); _v.x += d.s * 0.12; _v.y = 0.08; _v.z -= 0.05;
        r.fig.setIK(d.s > 0 ? 'footL' : 'footR', r.world(_v, _v), w);
        // a high sill (a truck, a van): the inside foot steps up onto it first
        if (d.sillY > 0.3) { _v.set(s.x + d.s * 0.28, d.sillY + 0.07, s.z + 0.25); r.fig.setIK(d.s > 0 ? 'footR' : 'footL', r.world(_v, _v), Math.sin(Math.min(1, u * 1.6) * Math.PI)); }
        // (round 10) a tall vehicle: the outer hand up to the grab handle on the pillar while stepping up
        const hi = highOf(d);
        if (hi > 0) r.fig.setIK(d.s > 0 ? 'handL' : 'handR', r.world(grabOf(d, _v), _v), hi * (1 - ss((u - 0.55) / 0.35)));
        // a hand on the wheel (or the dash) to pull oneself in
        const st = r.car.model && r.car.model.steer;
        if (st && clip === 'drive' && d.s > 0) { _v.set(st.x - 0.12, st.y + 0.1, st.z - 0.02); r.fig.setIK('handR', r.world(_v, _v), ss((u - 0.15) / 0.4)); }
    },
    // duck under the roof on the way in: as far as this roof asks
    post(r, u) {
        const b = Math.sin(ss(u) * Math.PI) * (r.door.duck ?? 1); r.fig.pose[6] += b * 0.45; r.fig.pose[9] += b * 0.3; r.fig.pose[8] -= r.door.s * b * 0.3;
        // (round 10) deeper under a sports car's roof, or the step up into a tall one (poses.js CAR_MOVES)
        const lo = lowOf(r.door), hi = highOf(r.door);
        if (lo > 0) CAR_MOVES.inLow(r.fig.pose, u, r.door.s, lo);
        if (hi > 0) CAR_MOVES.inHigh(r.fig.pose, u, r.door.s, hi);
    },
    exit(r) { r.fig.setIK('footL', null); r.fig.setIK('footR', null); r.fig.setIK('handL', null); r.fig.setIK('handR', null); },
});
const standUp = (dur = 0.7) => ({
    dur,
    enter(r) { r.toCar(); r.anim.play('stand', {}, dur * 0.75); },
    tick(r, u) {
        const k = ss(u), d = r.door, T = d.S1;
        r.local.x = r.from.x + (T.x - r.from.x) * ss((u - 0.1) / 0.8);
        r.local.z = r.from.z + (T.z - r.from.z) * k;
        r.local.y = r.from.y + (0 - r.from.y) * ss(u / 0.75);
        r.localYaw = lerpAngle(r.fromYaw, d.s * 0.9, ss((u - 0.2) / 0.8));
        const w = ss((u - 0.1) / 0.25) * (1 - ss((u - 0.75) / 0.25));
        _v.copy(T); _v.x += d.s * 0.1; _v.y = 0.08;
        r.fig.setIK(d.s > 0 ? 'footL' : 'footR', r.world(_v, _v), w);
        // a high sill (a truck, a van): the other foot comes down by way of it
        if (d.sillY > 0.3) { const s0 = d.seat; _v.set(s0.x + d.s * 0.3, d.sillY + 0.07, s0.z + 0.2); r.fig.setIK(d.s > 0 ? 'footR' : 'footL', r.world(_v, _v), Math.sin(c01((u - 0.25) / 0.6) * Math.PI)); }
        // a hand on the door frame to get out from under a low roof
        if (d.duck > 0.8) r.fig.setIK(d.s > 0 ? 'handL' : 'handR', r.world(_v.set(d.s * (Math.abs(d.seat.x) + 0.35), Math.min(d.roofY - 0.05, d.seat.y + 0.75), d.seat.z + 0.1), _v), Math.sin(c01(u / 0.8) * Math.PI) * 0.8);
        // (round 10) down from a tall vehicle: a hand on the pillar's grab handle until the foot is on the road
        else if (highOf(d) > 0) r.fig.setIK(d.s > 0 ? 'handL' : 'handR', r.world(grabOf(d, _v), _v), highOf(d) * (1 - ss((u - 0.5) / 0.35)));
    },
    post(r, u) {
        const b = Math.sin(ss(u) * Math.PI) * (r.door.duck ?? 1); r.fig.pose[6] += b * 0.5; r.fig.pose[9] += b * 0.25;
        // (round 10) head first out of a sports car, or the hand on the handle down from a tall one (poses.js CAR_MOVES)
        const lo = lowOf(r.door), hi = highOf(r.door);
        if (lo > 0) CAR_MOVES.outLow(r.fig.pose, u, r.door.s, lo);
        if (hi > 0) CAR_MOVES.outHigh(r.fig.pose, u, r.door.s, hi);
    },
    exit(r) { r.fig.setIK('footL', null); r.fig.setIK('footR', null); r.fig.setIK('handL', null); r.fig.setIK('handR', null); r.toWorld(); },
});
// across the car from one front seat to the other (the driver's door will not open)
const slideTo = (seat, dur = 0.7) => ({
    dur,
    enter(r) { r.anim.play('drive', { recline: 0.3 }, 0.3); },
    tick(r, u) { const k = ss(u); r.local.x = r.from.x + (seat.x - r.from.x) * k; r.local.z = r.from.z + (seat.z - r.from.z) * k; r.local.y = seat.y + Math.sin(k * Math.PI) * 0.06; },
    post(r, u) { const b = Math.sin(ss(u) * Math.PI); r.fig.pose[8] += Math.sign(seat.x - r.from.x) * b * 0.35; r.fig.pose[6] += b * 0.2; },
});
// in through the window: head and arms first, the legs follow (both doors jammed)
const climbIn = (dur = 1.3) => ({
    dur,
    enter(r) { r.toCar(); r.anim.play('drive', { recline: 0.3 }, dur * 0.9); r.anim.playUpperBody('reach'); },
    tick(r, u) {
        const k = ss(u), s = r.door.seat, sill = s.y + 0.42;
        r.local.x = r.from.x + (s.x - r.from.x) * ss((u - 0.15) / 0.7);
        r.local.z = r.from.z + (s.z - r.from.z) * k;
        r.local.y = u < 0.5 ? r.from.y + (sill - r.from.y) * ss(u / 0.5) : sill + (s.y - sill) * ss((u - 0.5) / 0.5);
        r.localYaw = lerpAngle(r.fromYaw, -r.door.s * 1.2 * (1 - ss((u - 0.5) / 0.5)), ss(u * 2));
        _v.set(s.x * 0.2, s.y + 0.35, s.z + 0.3);
        r.fig.setIK('handR', r.world(_v, _v), Math.sin(Math.min(1, u * 1.3) * Math.PI));
    },
    post(r, u) { const b = Math.sin(ss(u) * Math.PI); r.fig.pose[3] += b * 1.1; r.fig.pose[6] += b * 0.3; r.fig.pose[20] -= b * 0.9; r.fig.pose[25] -= b * 0.9; r.fig.pose[23] -= b * 0.6; r.fig.pose[28] -= b * 0.6; },
    exit(r) { r.fig.setIK('handR', null); r.anim.playUpperBody(null); },
});
// pull (from inside) or push (from outside) the door shut
const closeDoor = (dur = 0.42, hand = 'handL', inset = 0.1) => ({
    dur,
    enter(r) { setPartOpen(r.car, r.door.name, 0); if (inset === 0) r.anim.playUpperBody('reach'); },
    tick(r, u) { r.fig.setIK(hand, r.handleNow(_v, inset), Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 0.5); },
    exit(r) { r.fig.setIK(hand, null); r.anim.playUpperBody(null); },
});
const wait = (dur, enter) => ({ dur, enter, tick(r, u, dt) { if (!r.inCar) r.anim.move(0, dt); } });

export class CarSeq {
    constructor(game, people) {
        this.game = game; this.people = people;
        this.player = null;          // the player's runner while a sequence runs
        this.others = new Set();
        this.car = null;
        this.who = { fig: people.playerFig, anim: people.playerAnim, pos: game.player.pos, yaw: 0 };
        this.cancelWanted = false;
        this.log = [];               // what happened, for the tests: 'enter', 'steal', 'exit' ...
    }
    get active() { return !!this.player; }

    hasDoors(kind) { return hasDoors(kind); }

    // F was pressed. Returns true if a sequence took it; false leaves it to the game.
    onKey() {
        const g = this.game;
        if (this.player) return true;                       // busy: the key does nothing
        if (g.mode === 'drive') return this.exit();
        const n = g.nearestEnterable();
        if (!n) return true;
        if (n.vehicle) {
            const v = n.vehicle;
            if (v.type === 'bike') return this.mount(v);
            if (v.type === 'car' && v.hasDriver) {
                // someone at the wheel: hauled out by the driver's door when it opens; with no
                // door there (a bus, a tractor, a door torn off) pulled from the seat; with
                // the door jammed shut, not at all
                const d = doorOf(v, 'doorFL');
                if (d && d.state === 'ok') return this.steal(v, () => { g.police.crime('carjack', g.player.pos); if (g.peds) g.peds.scare(g.player.pos, 20); });
                if (d && d.state === 'jammed') { if (g.ui) g.ui.message("The driver's door is jammed: he is not getting out that way", 2.5); return true; }
                return this.pullOut(v);
            }
            if (v.type !== 'car' || !doorOf(v, 'doorFL')) return false;
            return this.enter(v, v.owned || v.rental ? null : () => g.police.crime('theft', g.player.pos), false);
        }
        if (n.traffic) {
            if (!this.hasDoors(n.traffic.kind)) return false;
            const car = g.traffic.toPhysics(n.traffic, g);
            car.controls.handbrake = 1; car.npcBrake = false;
            return this.steal(car, () => { g.police.crime('carjack', g.player.pos); if (g.peds) g.peds.scare(g.player.pos, 20); });
        }
        if (n.parked) {
            if (!this.hasDoors(n.parked.kind)) return false;
            const car = g.parked.takeOver(n.parked, g);
            return this.enter(car, () => g.police.crime('theft', g.player.pos), true);
        }
        return false;
    }

    start(kind, car, door, steps, done) {
        const g = this.game, pl = g.player;
        this.who.yaw = pl.yaw;
        this.car = car;
        this.cancelWanted = false;
        pl.vel.set(0, 0, 0);
        this.log.push(kind);
        this.kind = kind;
        if (kind !== 'exit' && kind !== 'dismount') {
            // from on foot: the arms leave the gun, which is put away for the sequence (weapons.js armed())
            const f = this.people.playerFig;
            f.setIK('handL', null); f.setIK('handR', null);
            this.people.playerAnim.playUpperBody(null);
        }
        this.player = new Runner(this, this.who, car, door, steps, (r, cancelled) => {
            this.player = null; this.car = null;
            pl.yaw = r.yaw; pl.vel.set(0, 0, 0);
            this.people.playerFig.parent = null;
            done(r, cancelled);
            this.log.push(cancelled ? kind + ':cancelled' : kind + ':done');
        });
        g.ui.hint('');
        return true;
    }

    // walking up to the door, the player may still change his mind
    cancelCheck() { return (r) => { if (this.cancelWanted) { r.finish(true); } return false; }; }

    // The steps that put someone into the driver's seat, whatever state the doors are in:
    // through the driver's door; with that door torn off, straight in; with it jammed,
    // through the passenger's door and across; with both jammed, through the window.
    wayIn(car, from, opts, locked) {
        const door = doorOf(car, 'doorFL');
        if (!door) return null;
        if (door.state === 'ok') {
            const steps = [...approach(car, from, door.A0, opts), face(), reach()];
            if (locked) steps.push(jiggle());
            steps.push(openDoor(), stepTo('S1', 0.4, 'yawS1'), sitDown(), closeDoor());
            return { door, steps, kind: locked ? 'breakin' : 'enter' };
        }
        if (door.state === 'off') return { door, steps: [...approach(car, from, door.A0, opts), stepTo('S1', 0.4, 'yawS1'), sitDown()], kind: 'enter' };
        const other = doorOf(car, 'doorFR');
        if (other && other.state !== 'jammed') {
            const steps = [...approach(car, from, door.A0, opts), face(), reach(), jiggle(0.6), ...approach(car, door.A0, other.A0, opts).map((s) => ({ ...s, swap: other }))];
            if (other.state === 'ok') steps.push({ ...face(), swap: other }, reach(0.28, 'handL'), openDoor(0.42, 'handL'));
            steps.push(stepTo('S1', 0.4, 'yawS1'), sitDown(0.75, 'sit'));
            if (other.state === 'ok') steps.push(closeDoor(0.42, 'handR', 0.1));
            steps.push(slideTo(door.seat));
            return { door, other, steps, kind: 'enter' };
        }
        return { door, steps: [...approach(car, from, door.A0, opts), face(), reach(), jiggle(0.6), stepTo('S1', 0.3, 'yawS1'), climbIn()], kind: 'enter' };
    }

    enter(car, crime, locked) {
        const g = this.game;
        const way = this.wayIn(car, g.player.pos, { cancel: this.cancelCheck() }, locked);
        if (!way) return false;
        const { door, other } = way;
        return this.start(way.kind, car, door, way.steps, (r, cancelled) => {
            if (door.state === 'ok') setPartOpen(car, door.name, 0);
            if (other && other.state === 'ok') setPartOpen(car, other.name, 0);
            if (cancelled) return;
            g.enterVehicle(car);
        });
    }

    // A car with its driver in it and no door between them: he is pulled off the seat and
    // runs (the same person who was at the wheel), the player takes the wheel, and it is a
    // carjacking.
    pullOut(car) {
        const g = this.game, yaw = car.yaw, P = car.group.position;
        car.hasDriver = false;
        if (g.peds) {
            const p = g.peds.spawnFleeing(P.x + Math.cos(yaw) * 1.6, P.z - Math.sin(yaw) * 1.6, yaw);
            if (p && car.driverLook) p.look = car.driverLook;
        }
        g.enterVehicle(car);
        if (g.police) g.police.crime('carjack', g.player.pos);
        if (g.peds) g.peds.scare(g.player.pos, 20);
        this.log.push('pullout');
        return true;
    }

    steal(car, crime) {
        const door = doorOf(car, 'doorFL');
        if (!door || door.state !== 'ok') return false;
        const g = this.game, people = this.people;
        let victim = null;
        const D = new THREE.Vector3(), from = new THREE.Vector3();
        const grab = {
            dur: 0.3,
            enter(r) {
                victim = people.takeDriver(car);
                victim.fig.parent = r.M;
                victim.fig.setIK('handL', null); victim.fig.setIK('handR', null);
                victim.anim.playUpperBody('panic');
                r.anim.playUpperBody('drag');
            },
            tick(r, u, dt) {
                // lean in: both hands on the driver's shoulder
                const T = r.world(door.S1, _v2), k = ss(u);
                r.pos.x = r.from.x + (T.x - r.from.x) * k * 0.8; r.pos.z = r.from.z + (T.z - r.from.z) * k * 0.8;
                r.anim.move(0, dt);
                victim.fig.solve();
                victim.fig.handPos('L', _v); _v.y += 0.25;
                r.fig.setIK('handR', _v, k); _v.y -= 0.12;
                r.fig.setIK('handL', _v, k);
                r.yaw = lerpAngle(r.fromYaw, r.carYaw() - door.s * 1.3, k);
            },
        };
        const pull = {
            dur: 0.7,
            enter(r) {
                const f = victim.fig;
                // out of the car's frame, into the world
                from.copy(f.pos).applyMatrix4(r.M);
                f.parent = null; f.setIK('handL', null); f.setIK('handR', null);
                f.yaw = r.carYaw();
                r.world(_v.copy(door.S1).add(_v2.set(door.s * 1.25, 0, -0.75)), D);
                D.y = g.world.groundAt(D.x, D.z, D.y + 1);
                victim.effort = 1;
                r.anim.playUpperBody('drag');
            },
            tick(r, u, dt) {
                const f = victim.fig, k = ss(u);
                f.pos.lerpVectors(from, D, k);
                f.pos.y = from.y + (D.y - from.y) * ss(u * 1.6) + Math.sin(k * Math.PI) * 0.12;
                f.yaw = r.carYaw() + door.s * k * 1.9;
                if (u < 0.4) victim.anim.play('stand', {}, 0.2); else victim.anim.play('down', { k: (u - 0.4) / 0.6, side: door.s * 0.5, spin: 1.5 }, 0.1);
                // the thief swings round with him and lets go
                r.yaw = r.carYaw() - door.s * 1.3 + door.s * Math.sin(Math.min(1, u * 1.4) * Math.PI) * 1.5;
                const w = 1 - ss((u - 0.4) / 0.2);
                f.solve(); f.handPos('L', _v); _v.y += 0.2;
                r.fig.setIK('handR', _v, w); r.fig.setIK('handL', _v, w * 0.9);
                r.anim.move(0, dt);
            },
            exit(r) {
                r.fig.setIK('handL', null); r.fig.setIK('handR', null); r.anim.playUpperBody(null);
                people.thrownOut(victim, D, car);
            },
        };
        const steps = [...approach(car, g.player.pos, door.A0, { cancel: this.cancelCheck(), patience: 7 }), face(0.14), reach(0.2), openDoor(0.3), grab, pull, stepTo('S1', 0.36, 'yawS1'), sitDown(), closeDoor()];
        const ok = this.start('steal', car, door, steps, (r, cancelled) => {
            if (cancelled) {
                setPartOpen(car, door.name, 0);
                // called off with the driver half out: he is back in his seat
                if (victim && !victim.update) { people.release(victim); car.hasDriver = true; }
                return;
            }
            car.npcBrake = false;
            g.enterVehicle(car);
        });
        if (ok) this.player.onOpen = crime;
        return ok;
    }

    exit() {
        const g = this.game, v = g.vehicle;
        if (!v) return true;
        const bike = v.type === 'bike';
        const door = bike ? null : v.type === 'car' ? doorOf(v, 'doorFL') : null;
        if (!bike && !door) return false;
        g.exitVehicle();
        if (g.vehicle === v) return true;            // too fast: the game has said so
        const pl = g.player, who = this.who;
        // start from the seat
        const info = this.people.seatOf(v);
        bodyMatrix(v, _m2);
        pl.pos.set(info.seat.x, info.seat.y, info.seat.z).applyMatrix4(_m2);
        pl.yaw = v.yaw;
        if (bike) return this.dismount(v, info);
        // (a door that is off needs no opening or shutting; a jammed one is forced from inside)
        const off = door.state === 'off';
        const steps = [
            { dur: door.state === 'jammed' ? 0.9 : 0.36, enter(r) { r.toCar(); r.local.copy(door.seat); r.localYaw = 0; r.from.copy(r.local); if (!off) setPartOpen(v, door.name, 1); }, tick(r, u) { if (!off) r.fig.setIK('handL', r.handleNow(_v, 0.1), Math.sin(u * Math.PI)); }, post(r, u) { if (door.state === 'jammed') r.fig.pose[8] += Math.sin(u * 30) * 0.06 * (1 - u); } },
            standUp(), stepTo('A0', 0.36, 'handle'),
        ];
        if (!off) steps.push(closeDoor(0.4, 'handR', 0));
        void who;
        return this.start('exit', v, door, steps, (r) => { if (!off) setPartOpen(v, door.name, 0); pl.pos.copy(r.pos); pl.yaw = r.yaw; g.rig.yaw = v.yaw; });
    }

    // ------------------------------------------------------------------ motorbikes
    mount(v) {
        const g = this.game, info = this.people.seatOf(v);
        const side = new THREE.Vector3(0.6, 0, info.seat.z + 0.05);
        const door = { seat: info.seat, s: 1 };
        const steps = [
            ...approach(v, g.player.pos, side, { cancel: this.cancelCheck() }),
            { dur: 0.2, tick(r, u, dt) { r.yaw = lerpAngle(r.fromYaw, r.carYaw(), ss(u)); r.anim.move(0, dt); } },
            {
                dur: 0.6,
                enter(r) { r.toCar(); r.anim.play('ride', { footDown: 1 }, 0.5); },
                tick(r, u) {
                    const k = ss(u);
                    r.local.lerpVectors(r.from, _v.set(info.seat.x, info.seat.y, info.seat.z), k);
                    r.local.y += Math.sin(k * Math.PI) * 0.12;
                },
                post(r, u) { const b = Math.sin(ss(u) * Math.PI); r.fig.pose[26] += b * 1.2; r.fig.pose[25] -= b * 0.4; },      // the right leg swings over
            },
        ];
        return this.start('mount', v, door, steps, (r, cancelled) => { if (!cancelled) { g.enterVehicle(v); if (!v.owned && !v.rental && g.police) g.police.crime('theft', g.player.pos); } });
    }
    dismount(v, info) {
        const g = this.game, pl = g.player;
        const door = { seat: info.seat, s: 1 };
        const side = new THREE.Vector3(0.62, 0, info.seat.z + 0.05);
        const steps = [{
            dur: 0.55,
            enter(r) { r.toCar(); r.local.set(info.seat.x, info.seat.y, info.seat.z); r.localYaw = 0; r.from.copy(r.local); r.anim.play('stand', {}, 0.45); },
            tick(r, u) { const k = ss(u); r.local.lerpVectors(r.from, side, k); r.local.y += Math.sin(k * Math.PI) * 0.1; },
            exit(r) { r.toWorld(); },
        }];
        return this.start('dismount', v, door, steps, (r) => { pl.pos.copy(r.pos); pl.yaw = r.yaw; });
    }

    // ------------------------------------------------------------------ other people
    // An officer gets out of a patrol car, has a word, and gets back in.
    copOut(car) {
        const door = doorOf(car, 'doorFL');
        if (!door || door.state !== 'ok') return;
        const people = this.people;
        const a = people.takeDriver(car);
        a.fig.parent = null;
        const who = { fig: a.fig, anim: a.anim, pos: new THREE.Vector3(), yaw: car.yaw };
        bodyMatrix(car, _m2);
        who.pos.copy(door.seat).applyMatrix4(_m2);
        const P = this.game.player.pos;
        const steps = [
            { dur: 0.36, enter(r) { r.toCar(); r.local.copy(door.seat); r.localYaw = 0; r.from.copy(r.local); setPartOpen(car, door.name, 1); }, tick(r, u) { r.fig.setIK('handL', r.handleNow(_v, 0.1), Math.sin(u * Math.PI)); } },
            standUp(), stepTo('A0', 0.36, 'handle'),
            { dur: 4.5, enter(r) { r.anim.playUpperBody('talk'); }, tick(r, u, dt) { r.yaw = lerpAngle(r.yaw, Math.atan2(P.x - r.pos.x, P.z - r.pos.z), Math.min(1, dt * 5)); r.anim.move(0, dt); }, exit(r) { r.anim.playUpperBody(null); } },
            stepTo('S1', 0.4, 'yawS1'), sitDown(), closeDoor(),
        ];
        this.npc(who, a, car, door, steps, () => { car.hasDriver = true; car.driverLook = a.fig.look; });
    }

    npc(who, actor, car, door, steps, done) {
        const r = new Runner(this, who, car, door, steps, () => { this.others.delete(r); setPartOpen(car, door.name, 0); this.people.release(actor); if (done) done(); });
        actor.update = null; actor.skip = true;
        this.others.add(r);
        return r;
    }

    // A fare gets in at the kerb (front passenger door), or out and walks off.
    fare(car, getIn, fromPos, look) {
        const door = car.parts ? doorOf(car, 'doorFR') : null;
        if (!door || door.state !== 'ok') return;
        const people = this.people;
        if (getIn) {
            const a = people.actor(look || {});
            a.fig.look.height = Math.min(a.fig.look.height, 0.98);
            const who = { fig: a.fig, anim: a.anim, pos: new THREE.Vector3(fromPos.x, fromPos.y, fromPos.z), yaw: 0 };
            const hurry = { cancel: (r) => { if (r.car.speed > 2.5) { r.toCar(); r.local.copy(door.seat); r.localYaw = 0; r.anim.play('sit', {}, 0.1); r.i = r.steps.length - 2; return true; } return false; }, patience: 9 };
            const steps = [...approach(car, who.pos, door.A0, hurry), face(), reach(), openDoor(), stepTo('S1', 0.4, 'yawS1'), sitDown(0.75, 'sit'), closeDoor(0.42, 'handR', 0.1)];
            const r = new Runner(this, who, car, door, steps, () => {
                this.others.delete(r); setPartOpen(car, door.name, 0);
                // stays in the seat until the ride is over
                a.update = () => { a.fig.parent = bodyMatrix(car, r.M); a.fig.pos.copy(door.seat); a.fig.yaw = 0; a.anim.play('sit', { recline: 0.25, knee: 1.1, hip: 1.25 }); if (!this.game.vehicles.includes(car)) { people.release(a); this.passenger = null; } };
                a.skip = false;
            });
            a.skip = true;
            a.runner = r;      // (for whoever ends the ride early: activities.js)
            this.others.add(r);
            this.passenger = a;
        } else if (this.passenger) {
            const a = this.passenger; this.passenger = null;
            a.update = null;
            const who = { fig: a.fig, anim: a.anim, pos: new THREE.Vector3(), yaw: car.yaw };
            bodyMatrix(car, _m2);
            who.pos.copy(door.seat).applyMatrix4(_m2);
            const away = new THREE.Vector3(door.s * 4.5, 0, door.seat.z + 5);
            const steps = [
                { dur: 0.36, enter(r) { r.toCar(); r.local.copy(door.seat); r.localYaw = 0; r.from.copy(r.local); setPartOpen(car, door.name, 1); }, tick(r, u) { r.fig.setIK('handR', r.handleNow(_v, 0.1), Math.sin(u * Math.PI)); } },
                standUp(), stepTo('A0', 0.36, 'handle'), closeDoor(0.4, 'handL', 0),
                { dur: 0.9, enter(r) { r.anim.playUpperBody('wave', 0.9); }, tick(r, u, dt) { r.anim.move(0, dt); } },
                walkTo((r, out) => out.copy(away).applyMatrix4(r.M), { patience: 4 }),
            ];
            this.npc(who, a, car, door, steps);
        }
    }

    // ------------------------------------------------------------------ every frame
    // called instead of the player's own update while a sequence has him
    updatePlayer(dt, input, camYaw) {
        const s = input.state, r = this.player;
        if (!r) return;
        // walking away from the car before the door is open calls it off
        if (r.steps[r.i] && r.steps[r.i].walk && Math.hypot(s.moveX, s.moveY) > 0.5 && r.t > 0.25) {
            const a = camYaw + Math.atan2(-s.moveX, s.moveY);
            const cp = r.car.group.position, pl = this.game.player.pos;
            const dx = cp.x - pl.x, dz = cp.z - pl.z, d = Math.hypot(dx, dz) || 1;
            if ((Math.sin(a) * dx + Math.cos(a) * dz) / d < 0.2) this.cancelWanted = true;
        }
    }

    update(dt) {
        if (this.player) {
            this.player.update(dt);
            if (this.player) { this.who.yaw = this.player.yaw; this.game.player.yaw = this.player.yaw; this.game.player.speed = 0; }
        }
        for (const r of this.others) r.update(dt);
    }
}

void _q;
