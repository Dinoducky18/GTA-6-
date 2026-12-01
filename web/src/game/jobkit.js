// The working parts the jobs and the street encounters share (jobs.js, encounters.js):
//
//   Hitch      a tow truck's wheel lift: the car is hooked by one axle, lifted, and follows
//              the truck as a trailer does (the axle on the ground is pulled towards the
//              hook; nothing is integrated over time, so nothing can shake). The towed car
//              is moved by hand and has no mass while it hangs, so it cannot drag the truck;
//              what it meets on the way (other cars, walls) dents it.
//   WaterJet   a fire engine's cannon: particles of the gun effects' pool thrown along the
//              camera's line, and where the water lands
//   Driver     someone at the wheel of a real car, by the roads: fleeing (away from whoever
//              is after him), drunk (slow, weaving) or just driving
//   Patrols    patrol cars after such a car: the police AI's own driving (police.driveUnit)
//              with the fleeing car as its quarry
//   Hostiles   people who come at the player: fists, bats, or a pistol
//   Marks      a small arrow over the head of whoever (or whatever) a job is about
//
// Nothing here allocates in a frame: every vector is kept, the lists are refilled.

import * as THREE from 'three';
import { clamp, wrapAngle } from '../core/rng.js';
import { ROAD_BY_ID } from '../world/plan.js';
import { boxBox } from './collide.js';

const _f = new THREE.Vector3(), _v = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _c = new THREE.Color(), _qi = new THREE.Quaternion();
const BA = { x: 0, z: 0, fx: 0, fz: 1, hl: 2.2, hw: 0.9 }, BB = { x: 0, z: 0, fx: 0, fz: 1, hl: 2.2, hw: 0.9 }, CONTACT = { nx: 0, nz: 0, depth: 0, px: 0, pz: 0 };
function boxOf(v, out) {
    _f.set(0, 0, 1).applyQuaternion(v.quat || v.group.quaternion);
    const l = Math.hypot(_f.x, _f.z) || 1, p = v.pos || v.group.position;
    out.x = p.x; out.z = p.z; out.fx = _f.x / l; out.fz = _f.z / l; out.hl = v.hl || 2.2; out.hw = v.hw || 0.9;
    return out;
}
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// ---------------------------------------------------------------------------------- the hitch
const LIFT = 0.62, MAX_ANGLE = 1.05;
export class Hitch {
    constructor(game) {
        this.game = game;
        this.truck = null; this.car = null; this.end = 'front';
        this.R = { x: 0, z: 0 };
        this.from = new THREE.Vector3(); this.fromQ = new THREE.Quaternion();
        this.t = 0; this.scrapeT = 0; this.maxGapErr = 0; this.angle = 0;
        // the wheel lift: an arm from under the truck's tail and a cross bar under the lifted
        // axle (two small meshes of the ramps' steel, shown while a car hangs on them)
        const act = game.activities;
        const steel = (act && act.rampMats && act.rampMats[0]) || new THREE.MeshStandardMaterial({ color: 0x8a8f96, metalness: 0.7, roughness: 0.4 });
        this.arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 1).translate(0, 0, 0.5), steel);
        this.bar = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 0.18), steel);
        this.arm.visible = false; this.bar.visible = false;
        this.arm.name = 'jobs: tow arm'; this.bar.name = 'jobs: tow bar';
        game.scene.add(this.arm); game.scene.add(this.bar);
    }
    // Which end of the car the truck has backed up to ('front' or 'rear'), or null.
    canHook(truck, car) {
        if (!truck || !car || this.car || car.fire || truck.speed > 3.5) return null;
        const tp = truck.group.position, cp = car.group.position;
        _f.set(0, 0, 1).applyQuaternion(truck.group.quaternion);
        const fx = _f.x, fz = _f.z;
        if ((cp.x - tp.x) * fx + (cp.z - tp.z) * fz > 0) return null;          // the car is in front of the truck
        const tx = tp.x - fx * truck.hl, tz = tp.z - fz * truck.hl;
        _f.set(0, 0, 1).applyQuaternion(car.group.quaternion);
        const dF = Math.hypot(cp.x + _f.x * car.hl - tx, cp.z + _f.z * car.hl - tz), dR = Math.hypot(cp.x - _f.x * car.hl - tx, cp.z - _f.z * car.hl - tz);
        const d = Math.min(dF, dR);
        if (d > 3 || Math.abs(cp.y - tp.y) > 2) return null;
        return dF <= dR ? 'front' : 'rear';
    }
    attach(truck, car, end = 'front') {
        if (this.car) this.detach();
        this.truck = truck; this.car = car; this.end = end; this.free = false;
        let zF = -1e9, zR = 1e9;
        for (const w of car.wheels) { if (w.z > zF) zF = w.z; if (w.z < zR) zR = w.z; w.grounded = false; }
        this.axUp = end === 'front' ? zF : zR; this.axDown = end === 'front' ? zR : zF;
        this.wb = Math.abs(zF - zR);
        const oh = car.hl - Math.abs(this.axUp);
        // far enough behind the tail that the car's nose clears it at any angle
        this.gap = Math.hypot(oh, car.hw) + 0.3;
        this.mass0 = car.mass; car.mass = 0;          // (no mass: collide.js leaves it alone, it cannot push the truck)
        car.awake = false; car.towed = true; car.npcBrake = false;
        car.controls.throttle = 0; car.controls.brake = 0; car.controls.handbrake = 0;
        _f.set(0, 0, 1).applyQuaternion(car.group.quaternion);
        this.R.x = car.group.position.x + _f.x * this.axDown; this.R.z = car.group.position.z + _f.z * this.axDown;
        this.from.copy(car.group.position); this.fromQ.copy(car.group.quaternion);
        this.t = 0; this.scrapeT = 0; this.maxGapErr = 0;
        this.bar.scale.set(Math.max(1.5, car.hw * 2 + 0.1), 1, 1);
        this.arm.visible = true; this.bar.visible = true;
        this.update(0);
    }
    // Let go: the car stands on its wheels where it is.
    detach() {
        const car = this.car, g = this.game;
        this.arm.visible = false; this.bar.visible = false;
        this.car = null; this.truck = null;
        if (!car) return;
        car.mass = this.mass0 || car.spec.mass;
        car.towed = false;
        if (!g.vehicles.includes(car)) return;
        _f.set(0, 0, 1).applyQuaternion(car.group.quaternion);
        const x = car.group.position.x, z = car.group.position.z;
        car.place(x, g.world.groundAt(x, z, car.group.position.y + 1), z, Math.atan2(_f.x, _f.z));
        car.awake = true; car.npcBrake = true; car.wokeAt = g.realTime;
        car.controls.handbrake = 1;
    }
    // Every frame, after the vehicles' own visuals: the towed car where the hook has it.
    update(dt) {
        const car = this.car, tr = this.truck, g = this.game;
        if (!car) return;
        if (!g.vehicles.includes(tr) || !g.vehicles.includes(car) || car.fire || g.vehicle === car || car.driver) { this.detach(); return; }
        const world = g.world, tp = tr.group.position;
        _f.set(0, 0, 1).applyQuaternion(tr.group.quaternion);
        let fx = _f.x, fz = _f.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
        const hx = tp.x - fx * (tr.hl + this.gap), hz = tp.z - fz * (tr.hl + this.gap);
        // the axle on the ground is pulled towards the hook, as a trailer's is
        let dx = hx - this.R.x, dz = hz - this.R.z; const len = Math.hypot(dx, dz);
        if (len < 0.05) { dx = fx; dz = fz; } else { dx /= len; dz /= len; }
        // (it cannot fold round against the truck: the angle is held)
        const ty = Math.atan2(fx, fz);
        let a = wrapAngle(Math.atan2(dx, dz) - ty);
        if (a > MAX_ANGLE || a < -MAX_ANGLE) { a = a > 0 ? MAX_ANGLE : -MAX_ANGLE; dx = Math.sin(ty + a); dz = Math.cos(ty + a); }
        this.angle = a;
        this.R.x = hx - dx * this.wb; this.R.z = hz - dz * this.wb;
        this.t = Math.min(1, this.t + dt / 0.9);
        const k = smooth(this.t), wr = car.spec.wr || 0.33;
        const yRoad = tp.y - (tr.cg || 0.6);
        const yH = Math.max(world.groundAt(hx, hz, tp.y + 2), yRoad - 0.6) + wr + LIFT * k;
        const yR = world.groundAt(this.R.x, this.R.z, tp.y + 2) + wr;
        // the car's own forward: from the axle on the ground to the lifted one (or the other way)
        const sgn = this.end === 'front' ? 1 : -1;
        let cx = dx * this.wb * sgn, cy = (yH - yR) * sgn, cz = dz * this.wb * sgn;
        const cl = Math.hypot(cx, cy, cz) || 1; cx /= cl; cy /= cl; cz /= cl;
        _e.set(-Math.asin(clamp(cy, -1, 1)), Math.atan2(cx, cz), 0, 'YXZ');
        _q.setFromEuler(_e);
        // the body's origin from the axle on the ground (body frame: y up from the road, z from between the axles)
        _p.set(0, (car.cg || 0.5) - wr, -this.axDown).applyQuaternion(_q);
        _p.x += this.R.x; _p.y += yR; _p.z += this.R.z;
        if (k < 1) { _p.lerpVectors(this.from, _p, k); _q.slerpQuaternions(this.fromQ, _q, k); }
        car.pos.copy(_p); car.quat.copy(_q); car.prevPos.copy(_p); car.prevQuat.copy(_q);
        car.vel.copy(tr.vel); car.angVel.set(0, 0, 0);
        car.group.position.copy(_p); car.group.quaternion.copy(_q);
        if (car.groundBody) car.groundBody();       // (the hanging car is never lower than the ground it passes over: Car.groundBody)
        // (how far the hook is from where the car's lifted axle is: the tests read it)
        _v.set(0, wr - (car.cg || 0.5), this.axUp).applyQuaternion(_q).add(_p);
        if (k >= 1) this.maxGapErr = Math.max(this.maxGapErr, Math.hypot(_v.x - hx, _v.z - hz));
        // the lift
        const ax = tp.x - fx * (tr.hl - 0.3), az = tp.z - fz * (tr.hl - 0.3), ay = yRoad + 0.55;
        this.arm.position.set(ax, ay, az);
        _v.set(hx, yH - wr * 0.55, hz);
        this.arm.lookAt(_v);
        this.arm.scale.set(1, 1, Math.max(0.2, Math.hypot(hx - ax, _v.y - ay, hz - az)));
        this.bar.position.copy(_v);
        this.bar.rotation.set(0, Math.atan2(dx, dz), 0);
        if (dt > 0) this.meet(dt, hx, hz, yR);
    }
    // What the hanging car meets: another car is pushed off and both are dented; a wall scrapes it.
    meet(dt, hx, hz, yR) {
        const g = this.game, car = this.car, tr = this.truck;
        boxOf(car, BA);
        for (let i = 0; i < g.vehicles.length; i++) {
            const v = g.vehicles[i];
            if (v === car || v === tr || !v.mass || !v.pos || v.type === 'plane' || v.type === 'heli') continue;
            const ddx = v.pos.x - car.pos.x, ddz = v.pos.z - car.pos.z, r = car.hl + (v.hl || 2.3);
            if (ddx * ddx + ddz * ddz > r * r || Math.abs(v.pos.y - car.pos.y) > 2.5) continue;
            const c = boxBox(BA, boxOf(v, BB), CONTACT);
            if (!c) continue;
            // (n points from the other car to the towed one)
            v.pos.x -= c.nx * c.depth; v.pos.z -= c.nz * c.depth;
            const rel = (v.vel.x - car.vel.x) * c.nx + (v.vel.z - car.vel.z) * c.nz;
            if (rel > 0) {
                v.vel.x -= c.nx * rel * 1.3; v.vel.z -= c.nz * rel * 1.3;
                if (rel > 2 && (car.collisionCooldown || 0) <= 0) {
                    car.collisionCooldown = 0.3;
                    car.crash(c.px, car.pos.y, c.pz, c.nx, c.nz, rel);
                    if (v.crash) v.crash(c.px, v.pos.y, c.pz, -c.nx, -c.nz, rel);
                }
            }
            v.awake = true;
        }
        car.collisionCooldown = Math.max(0, (car.collisionCooldown || 0) - dt);
        this.scrapeT -= dt;
        if (this.scrapeT <= 0 && tr.speed > 2.5 && g.world.colliders) {
            const y = yR + 0.3, t = g.world.colliders.raycast(hx, y, hz, this.R.x, y, this.R.z, 0.85);
            if (t < 1) {
                this.scrapeT = 0.5;
                const px = hx + (this.R.x - hx) * t, pz = hz + (this.R.z - hz) * t;
                car.crash(px, y, pz, hx - this.R.x, hz - this.R.z, Math.min(9, 2.5 + tr.speed * 0.5));
            }
        }
    }
}

// ---------------------------------------------------------------------------------- the water
const JET_SPEED = 25, JET_RATE = 120;          // (the gun effects have 256 particles in all: a jet keeps about 160 in the air)
export class WaterJet {
    constructor(game) {
        this.game = game;
        this.hit = new THREE.Vector3(); this.has = false;
        this.acc = 0; this.puffT = 0; this.hissT = 0; this.on = 0;
    }
    // A jet from (ox, oy, oz) along the unit direction d for this frame. Sets this.hit
    // (where the water lands) and this.has.
    spray(dt, ox, oy, oz, dx, dy, dz) {
        const g = this.game, fx = g.weapons && g.weapons.fx, world = g.world;
        this.on = 0.15;
        if (fx) {
            this.acc += dt * JET_RATE;
            const n = Math.min(12, Math.floor(this.acc));
            if (n > 0) { this.acc -= n; fx.burst(ox, oy, oz, dx, dy - 0.2, dz, n, 0xd8f0ff, JET_SPEED, 0.11, 9.8, 1.35, 0.04, 2.6, 0); }
        }
        // where it comes down: the middle of the jet followed in steps
        let x = ox, y = oy, z = oz, vx = dx * JET_SPEED * 0.8, vy = dy * JET_SPEED * 0.8 + JET_SPEED * 0.05, vz = dz * JET_SPEED * 0.8;
        this.has = false;
        const cols = world.colliders, h = 0.11;
        for (let k = 0; k < 20; k++) {
            const nx = x + vx * h, ny = y + vy * h, nz = z + vz * h;
            vy -= 9.8 * h;
            if (cols && k > 0) {
                const t = cols.raycast(x, y, z, nx, ny, nz, 0.15);
                if (t < 1) { this.hit.set(x + (nx - x) * t, y + (ny - y) * t, z + (nz - z) * t); this.has = true; break; }
            }
            x = nx; y = ny; z = nz;
            const gy = world.groundAt(x, z, y + 2);
            if (y <= gy + 0.05) { this.hit.set(x, gy, z); this.has = true; break; }
        }
        if (!this.has) { this.hit.set(x, y, z); }
        // spray where it lands, and the hiss of the hose
        this.puffT -= dt;
        if (this.puffT <= 0 && fx && this.has) { this.puffT = 0.06; fx.puff(this.hit.x + (Math.random() - 0.5) * 0.8, this.hit.y + 0.3, this.hit.z + (Math.random() - 0.5) * 0.8, 0xf0f8ff, 0.6, 0.7, 0.4, 2.8, 1.1); }
        this.hissT -= dt;
        if (this.hissT <= 0 && g.audio && g.audio.ok && g.audio.at) { this.hissT = 0.09; try { g.audio.at(ox, oy, oz).burst(0.12, 2600 + Math.random() * 1800, 0.035, 'bandpass', 0.8, 0, 'fire'); } catch (e) { /* no sound */ } }
        return this.has;
    }
    update(dt) { this.on = Math.max(0, this.on - dt); if (this.on <= 0) this.acc = 0; }
}

// ---------------------------------------------------------------------------------- at the wheel
// A driver for a real car (vehicles/car.js) that keeps to the roads. o: { mode: 'flee' |
// 'drunk' | 'cruise', vmax, threat: () => a position to get away from (or null) }
export class Driver {
    constructor(game, car, o = {}) {
        this.game = game; this.car = car;
        this.plan = game.world.plan;
        this.mode = o.mode || 'cruise';
        this.vmax = o.vmax || 22;
        this.threat = o.threat || null;
        this.t = Math.random() * 10;
        this.stuck = 0; this.reverse = 0; this.stopped = false; this.swerve = 0; this.swerveT = 0;
        this.from = -1; this.to = -1; this.next = -1; this.turn = 0;
        this.pick();
    }
    // the road the car is on: the end of it ahead of the car is where it goes first
    pick() {
        const car = this.car, p = car.group.position, plan = this.plan;
        const nr = plan.nearestRoad(p.x, p.z, 200);
        if (!nr) { this.to = -1; return; }
        const e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b];
        _f.set(0, 0, 1).applyQuaternion(car.group.quaternion);
        const along = (B.x - A.x) * _f.x + (B.z - A.z) * _f.z;
        this.from = along >= 0 ? e.a : e.b; this.to = along >= 0 ? e.b : e.a;
        this.cls = e.cls;
        this.choose();
    }
    // the road after the next junction: away from the threat for one who flees, mostly
    // straight on otherwise; never back the way he came unless the road ends
    choose() {
        const plan = this.plan, n = plan.nodes[this.to], prev = plan.nodes[this.from];
        if (!n) { this.next = -1; return; }
        const hx = n.x - prev.x, hz = n.z - prev.z, hl = Math.hypot(hx, hz) || 1;
        const th = this.threat ? this.threat() : null;
        let ax = 0, az = 0;
        if (th) { ax = n.x - th.x; az = n.z - th.z; const al = Math.hypot(ax, az) || 1; ax /= al; az /= al; }
        let best = -1, bs = -1e9, bturn = 0, bcls = 0;
        for (let i = 0; i < n.edges.length; i++) {
            const e = plan.edges[n.edges[i]], o = e.a === this.to ? e.b : e.a;
            if (o === this.from && n.edges.length > 1) continue;
            const O = plan.nodes[o], dx = (O.x - n.x) / e.len, dz = (O.z - n.z) / e.len;
            const straight = (dx * hx + dz * hz) / hl;
            const cls = ROAD_BY_ID[e.cls];
            let s = straight * (this.mode === 'flee' ? 0.8 : 1.4) + Math.random() * 0.6;
            if (th) s += (dx * ax + dz * az) * 1.6;
            if (!cls || cls.walk === undefined) s -= 0.2;
            if (cls && cls.width < 7) s -= 0.5;          // lanes and tracks last
            if (s > bs) { bs = s; best = o; bturn = Math.acos(clamp(straight, -1, 1)); bcls = e.cls; }
        }
        this.next = best; this.turn = bturn; this.nextCls = bcls;
    }
    update(dt) {
        const car = this.car, g = this.game, plan = this.plan, ctl = car.controls;
        this.t += dt;
        if (this.stopped || this.to < 0) { ctl.throttle = 0; ctl.brake = car.speed > 0.6 ? 1 : 0; ctl.handbrake = car.speed > 0.6 ? 0 : 1; ctl.steer = 0; return; }
        const p = car.group.position, A = plan.nodes[this.from], B = plan.nodes[this.to];
        const ex = B.x - A.x, ez = B.z - A.z, el = Math.hypot(ex, ez) || 1, ux = ex / el, uz = ez / el;
        const s = (p.x - A.x) * ux + (p.z - A.z) * uz, left = el - s;
        const sp = car.speed;
        // on to the next road when the junction is reached
        if (left < 7 + sp * 0.35) {
            if (this.next < 0) { this.stopped = true; return; }
            this.from = this.to; this.to = this.next; this.cls = this.nextCls;
            this.choose();
            return;
        }
        // aim: a point ahead on the road, in the right-hand lane
        const cls = ROAD_BY_ID[this.cls] || ROAD_BY_ID[0];
        const off = cls.lanes === 2 ? cls.laneW * 1.5 : cls.laneW * 0.5;
        const look = Math.min(left, 9 + sp * 0.75), sa = s + look;
        const gx = A.x + ux * sa - uz * off, gz = A.z + uz * sa + ux * off;
        _f.set(0, 0, 1).applyQuaternion(car.group.quaternion);
        const yaw = Math.atan2(_f.x, _f.z);
        let err = wrapAngle(Math.atan2(gx - p.x, gz - p.z) - yaw);
        if (this.mode === 'drunk') err += 0.34 * Math.sin(this.t * 0.9) + 0.16 * Math.sin(this.t * 2.3 + 1);
        // what is in the way: a wall (the police's own probe), a car
        const cols = g.world.colliders, reach = 9 + sp * 0.55;
        this.swerveT -= dt;
        if (this.swerveT <= 0) {
            this.swerveT = 0.12; this.swerve = 0;
            if (cols && this.probe(cols, p, yaw, 0, reach) < 1) this.swerve = this.probe(cols, p, yaw, 0.45, reach) > this.probe(cols, p, yaw, -0.45, reach) ? 0.6 : -0.6;
            else {
                const fx = _f.x, fz = _f.z;
                for (let i = 0; i < g.vehicles.length; i++) {
                    const v = g.vehicles[i];
                    if (v === car || !v.pos) continue;
                    const dx = v.pos.x - p.x, dz = v.pos.z - p.z, ahead = dx * fx + dz * fz;
                    if (ahead < 1 || ahead > reach) continue;
                    const lat = dx * fz - dz * fx;          // (to the left of the car's line when positive)
                    if (Math.abs(lat) < (v.hw || 1) + (car.hw || 1) + 0.5) { this.swerve = lat > 0 ? -0.45 : 0.45; break; }
                }
            }
        }
        err += this.swerve;
        if (this.reverse > 0) {
            this.reverse -= dt;
            ctl.throttle = 0; ctl.brake = 1; ctl.handbrake = 0; ctl.steer = clamp(err * 1.5, -1, 1);
            return;
        }
        // how fast: the car's limit, slower for the bend ahead and for the turn at the junction
        let vmax = this.vmax;
        let flats = 0; for (let i = 0; i < car.wheels.length; i++) if (car.wheels[i].flat) flats++;
        if (flats === 1) vmax *= 0.62; else if (flats >= 2) vmax = 0;          // (on two rims he gives up)
        if (car.damage > 0.8) vmax *= 0.7;
        if (this.mode === 'drunk') vmax *= 0.8 + 0.2 * Math.sin(this.t * 0.37);
        let vDes = vmax > 0 ? vmax * (1 - Math.min(Math.abs(err), 1.3) / 1.7) + 4 : 0;
        const vTurn = 7 + (vmax - 7) * Math.max(0, 1 - this.turn / 1.3);
        const brakeDist = Math.max(0, (sp * sp - vTurn * vTurn) / 12);
        if (left < brakeDist + 12) vDes = Math.min(vDes, vTurn);
        const v = car.forwardSpeed();
        ctl.steer = clamp(-err * 2.2, -1, 1);
        ctl.throttle = v < vDes ? 1 : 0;
        ctl.brake = v > vDes + 2.5 ? clamp((v - vDes) / 6, 0, 1) : 0;
        ctl.handbrake = Math.abs(err) > 1.3 && sp > 12 ? 1 : 0;
        // stuck against something: back off, then on
        if (sp < 1 && ctl.throttle > 0) { this.stuck += dt; if (this.stuck > 1.8) { this.stuck = 0; this.reverse = 1.1; } } else this.stuck = Math.max(0, this.stuck - dt * 0.5);
    }
    probe(cols, p, yaw, ang, reach) { return cols.raycast(p.x, p.y + 0.6, p.z, p.x + Math.sin(yaw + ang) * reach, p.y + 0.6, p.z + Math.cos(yaw + ang) * reach, 1.0); }
    stop() { this.stopped = true; }
}

// Patrol cars after a car (not after the player): each is driven by the police AI's own
// driveUnit with the quarry as its target.
export class Patrols {
    constructor(game) { this.game = game; this.units = []; this.quarry = null; this.cruise = []; }
    // n patrol cars on the road behind the quarry (fewer if no body is ready or no road is found)
    send(quarry, n = 1) {
        const g = this.game, plan = g.world.plan;
        this.quarry = quarry;
        const qp = quarry.group.position;
        _f.set(0, 0, 1).applyQuaternion(quarry.group.quaternion);
        for (let k = 0; k < n; k++) {
            const bx = qp.x - _f.x * (38 + k * 16), bz = qp.z - _f.z * (38 + k * 16);
            const nr = plan.nearestRoad(bx, bz, 60);
            if (!nr) continue;
            const s = g.laneSpot(nr.edge, nr.t);
            let yaw = s.yaw;
            if (Math.abs(wrapAngle(Math.atan2(qp.x - s.x, qp.z - s.z) - yaw)) > Math.PI / 2) yaw = wrapAngle(yaw + Math.PI);
            if (g.traffic && g.traffic.blockedAt && g.traffic.blockedAt(s.x, s.z, 5)) continue;
            const car = g.spawnCar('police', s.x, s.z, yaw, { paint: 0x111111, finish: 'gloss', tint: 0.6 });
            car.siren = true; car.lightsOn = true; car.npc = true; car.policeCar = true; car.hasDriver = true; car.mission = true; car.wokeAt = g.realTime;
            this.units.push({ car, path: null, pathTimer: 0, wp: 0, stuck: 0, reverse: 0, sees: true, hold: false, empty: false, crew: 0, again: 0 });
        }
        return this.units.length;
    }
    update(dt) {
        const g = this.game, q = this.quarry;
        if (!q || !g.police) return;
        const qp = q.group.position;
        for (let i = this.units.length - 1; i >= 0; i--) {
            const u = this.units[i];
            if (!g.vehicles.includes(u.car) || g.vehicle === u.car) { this.units.splice(i, 1); continue; }
            u.sees = true;
            g.police.driveUnit(u, dt, qp, q.vel);
        }
    }
    // The chase is over: sirens off; they stay where they are and are cleared away like
    // any car nobody drives (or join the police's own chase if the player is wanted).
    release(toPolice = false) {
        const g = this.game;
        for (const u of this.units) {
            const car = u.car;
            if (!g.vehicles.includes(car)) continue;
            car.mission = false;
            if (toPolice && g.police && g.police.wanted > 0) { g.police.addUnit(car); continue; }
            car.siren = false; car.npcBrake = true; car.wokeAt = g.realTime;
            car.controls.throttle = 0; car.controls.brake = 1;
        }
        this.units.length = 0; this.quarry = null;
    }
}

// ---------------------------------------------------------------------------------- hostile people
// People of ai/peds.js who come at the player. kind: 'fist' (or 'bat': harder blows), 'gun'.
export class Hostiles {
    constructor(game) {
        this.game = game; this.list = [];
        this.guns = [];
    }
    gunMesh() {
        // (pistols as crime/street.js's armed citizens hold them: its geometry and material)
        for (const m of this.guns) if (!m.used) { m.used = true; return m; }
        const st = this.game.crimes && this.game.crimes.street, src = st && st.guns && st.guns[0];
        if (!src || this.guns.length >= 4) return null;
        const mesh = new THREE.Mesh(src.geometry, src.material);
        mesh.visible = false; mesh.frustumCulled = false; mesh.used = true;
        this.game.scene.add(mesh); this.guns.push(mesh);
        return mesh;
    }
    add(p, kind = 'fist') {
        if (!p) return null;
        p.cross = null; p.mode = 'idle'; p.idle = 1e9; p.fighting = true; p.fair = true; p.mission = true; p.wave = 0;
        const h = { p, kind, t: 0, hit: 0.6 + Math.random() * 0.5, fire: 1.2 + Math.random(), mesh: kind === 'gun' ? this.gunMesh() : null, hold: 0 };
        this.list.push(h);
        return h;
    }
    has(p) { for (const h of this.list) if (h.p === p) return true; return false; }
    remove(p) {
        for (let i = this.list.length - 1; i >= 0; i--) if (this.list[i].p === p) { this.drop(this.list[i]); this.list.splice(i, 1); }
    }
    drop(h) {
        const g = this.game, p = h.p;
        p.fighting = false; p.mission = false;
        if (h.mesh) { h.mesh.visible = false; h.mesh.used = false; if (g.people && g.people.carry) g.people.carry(p, null); }
    }
    // Everyone stops: those still standing run off.
    clear(run = true) {
        const g = this.game, P = g.playerPos();
        for (const h of this.list) {
            this.drop(h);
            const p = h.p;
            p.fair = false;
            if (run && g.peds && g.peds.list.includes(p) && p.mode === 'idle') { p.idle = 0; g.peds.flee(p, P.x, P.z, 10); }
        }
        this.list.length = 0;
    }
    isDown(p) { return p.mode === 'dead' || p.mode === 'down' || p.mode === 'stagger' || (p.hp !== undefined && p.hp <= 0); }
    update(dt) {
        const g = this.game, peds = g.peds, W = g.weapons;
        if (!this.list.length || !peds) return;
        const P = g.playerPos(), foot = g.mode === 'foot', pdown = W && (W.down || W.health <= 0);
        for (let i = this.list.length - 1; i >= 0; i--) {
            const h = this.list[i], p = h.p;
            if (!peds.list.includes(p) || p.mode === 'dead') { this.drop(h); this.list.splice(i, 1); continue; }
            h.t += dt;
            // knocked over or hit: up again, and at it again
            if (p.mode !== 'idle') { if (p.mode === 'walk' || p.mode === 'flee' || p.mode === 'wait' || p.mode === 'cross' || p.mode === 'return') { p.mode = 'idle'; p.idle = 1e9; p.cross = null; } else continue; }
            p.idle = 1e9;
            const dx = P.x - p.x, dz = P.z - p.z, d = Math.hypot(dx, dz) || 1;
            p.yaw = Math.atan2(dx, dz);
            if (pdown || h.hold > 0) { h.hold -= dt; p.cur = 0; continue; }
            if (h.kind === 'gun') {
                const sees = d < 45 && g.crimes ? g.crimes.los(p.x, p.y + 1.5, p.z, P.x, P.y + 1.1, P.z) : d < 45;
                if (d > 22 || !sees) { const sp = 3.6; p.x += dx / d * sp * dt; p.z += dz / d * sp * dt; p.cur = sp; p.phase += dt * 9; peds.collide(p); peds.ground(p); } else p.cur = 0;
                if (g.people) { g.people.gesture(p, 'aim', 0.5); if (h.mesh && h.t > 0.5) h.mesh.visible = g.people.carry(p, h.mesh); }
                h.fire -= dt;
                if (h.fire <= 0 && sees && h.t > 1 && W) {
                    h.fire = 1 + Math.random() * 1.1;
                    const mx = p.x + Math.sin(p.yaw) * 0.6, my = p.y + 1.4 * ((p.look && p.look.height) || 1), mz = p.z + Math.cos(p.yaw) * 0.6;
                    const ty = P.y + (foot ? 1.15 : 0.5);
                    let ax = P.x - mx, ay = ty - my, az = P.z - mz; const l = Math.hypot(ax, ay, az) || 1; ax /= l; ay /= l; az /= l;
                    W.fx.flash(mx, my, mz, ax, ay, az, 0.26);
                    try { _v.set(mx, my, mz); W.sound.at(_v).shot('pistol', false, 1); } catch (e) { /* no sound */ }
                    const pv = foot ? g.player.speed : g.vehicle ? g.vehicle.speed : 0;
                    let chance = Math.max(0.05, Math.min(0.28, 0.38 - d / 80));
                    if (pv > 4) chance *= 0.5;
                    if (Math.random() < chance) { W.fx.tracer(mx, my, mz, P.x, ty, P.z, 0.03, 0.07); W.damagePlayer(7 + Math.random() * 6, p.x, p.z); }
                    else { W.fx.tracer(mx, my, mz, mx + ax * 60 + (Math.random() - 0.5) * 6, my + ay * 60 + Math.random() * 3, mz + az * 60 + (Math.random() - 0.5) * 6, 0.03, 0.07); if (W.sound.whizz) W.sound.whizz(); }
                }
                continue;
            }
            const reach = foot ? 1.2 : 3.2;
            if (d > reach) {
                const sp = h.kind === 'bat' ? 3.9 : 3.5;
                p.x += dx / d * sp * dt; p.z += dz / d * sp * dt; p.cur = sp; p.phase += dt * 9;
                peds.collide(p); peds.ground(p);
            } else {
                p.cur = 0;
                h.hit -= dt;
                if (h.hit <= 0 && foot && W) {
                    h.hit = 0.85 + Math.random() * 0.45;
                    if (g.people) g.people.gesture(p, h.kind === 'bat' ? 'swing' : 'jab', 0.4);
                    if (W.sound && W.sound.punch) W.sound.punch();
                    W.damagePlayer(h.kind === 'bat' ? 9 + Math.random() * 6 : 5 + Math.random() * 4, p.x, p.z);
                    if (g.rig && g.rig.addShake) g.rig.addShake(0.25);
                }
            }
        }
    }
}

// ---------------------------------------------------------------------------------- marks
// A small arrow over what a job is about: begin(), add(x, y, z, colour) for each, end().
const MAXMARK = 24;
export class Marks {
    constructor(game) {
        this.game = game;
        const geo = new THREE.ConeGeometry(0.28, 0.6, 4).rotateX(Math.PI);
        this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), MAXMARK);
        this.mesh.name = 'jobs: marks';
        this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.visible = false;
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        for (let i = 0; i < MAXMARK; i++) this.mesh.setColorAt(i, _c.set(0xffffff));
        game.scene.add(this.mesh);
        this.n = 0;
    }
    begin() { this.n = 0; }
    add(x, y, z, hex = 0xff3d3d) {
        if (this.n >= MAXMARK) return;
        const t = this.game.realTime;
        _e.set(0, t * 2.5, 0, 'YXZ'); _qi.setFromEuler(_e);
        _m.compose(_p.set(x, y + 0.12 * Math.sin(t * 4 + x), z), _qi, _s.set(1, 1, 1));
        this.mesh.setMatrixAt(this.n, _m); this.mesh.setColorAt(this.n, _c.setHex(hex));
        this.n++;
    }
    end() {
        this.mesh.count = this.n; this.mesh.visible = this.n > 0;
        if (this.n) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; }
    }
}

// ---------------------------------------------------------------------------------- a car to stop
// A real car with someone at the wheel who will not stop by himself (he flees, or he is
// drunk). It is stopped by ramming it until it gives out, by boxing it in (held still
// with the player beside it) or by shooting two of its tyres. update() returns 'run',
// 'stopped' or 'lost'.
export class Pursuit {
    constructor(game, car, o = {}) {
        this.game = game; this.car = car;
        this.lose = o.lose || 480;
        this.hold = o.hold || 3;
        this.driver = new Driver(game, car, { mode: o.mode || 'flee', vmax: o.vmax || 24, threat: o.threat === undefined ? () => game.playerPos() : o.threat });
        this.slow = 0; this.t = 0; this.state = 'run'; this.how = '';
        this.dmg0 = car.damage || 0;
        car.hasDriver = true; car.npc = true; car.mission = true; car.fair = true; car.wokeAt = game.realTime;
        car.awake = true;
    }
    flats() { let n = 0; const w = this.car.wheels; for (let i = 0; i < w.length; i++) if (w[i].flat) n++; return n; }
    update(dt) {
        const g = this.game, car = this.car;
        if (this.state !== 'run') return this.state;
        if (!g.vehicles.includes(car)) { this.state = 'lost'; return this.state; }
        this.t += dt;
        car.wokeAt = g.realTime;
        this.driver.update(dt);
        const P = g.playerPos(), cp = car.group.position, d = Math.hypot(P.x - cp.x, P.z - cp.z);
        this.dist = d;
        const flats = this.flats();
        if (car.speed < 2.2 && d < 16 && this.t > 2) this.slow += dt; else this.slow = Math.max(0, this.slow - dt * 0.6);
        if (car.fire || car.wreck) { this.state = 'stopped'; this.how = 'wrecked'; }
        else if (car.damage - this.dmg0 > 1.1) { this.state = 'stopped'; this.how = 'rammed'; }
        else if (flats >= 2 && car.speed < 5) { this.state = 'stopped'; this.how = 'tyres'; }
        else if (this.slow > this.hold) { this.state = 'stopped'; this.how = 'boxed'; }
        else if (d > this.lose) this.state = 'lost';
        if (this.state === 'stopped') this.driver.stop();
        return this.state;
    }
    // The driver gets out (a person of ai/peds.js beside the door), with his hands up or running.
    bail(run = false) {
        const g = this.game, car = this.car, peds = g.peds;
        car.hasDriver = false; car.npcBrake = true; car.mission = false; car.fair = false;
        car.controls.throttle = 0; car.controls.brake = 1; car.controls.handbrake = 1;
        if (!peds) return null;
        const cp = car.group.position;
        _f.set(1, 0, 0).applyQuaternion(car.group.quaternion);
        const x = cp.x + _f.x * ((car.hw || 1) + 0.9), z = cp.z + _f.z * ((car.hw || 1) + 0.9);
        const nr = g.world.plan.nearestRoad(x, z, 80);
        if (!nr) return null;
        if (!peds.free.length) return null;
        const p = peds.spawnAt(nr.edge, 1, nr.t * nr.edge.len, 1);
        if (!p) return null;
        p.x = x; p.z = z; p.y = g.world.groundAt(x, z, cp.y + 1);
        if (run) peds.flee(p, g.playerPos().x, g.playerPos().z, 12);
        else { p.mode = 'idle'; p.idle = 14; p.cower = true; p.yaw = Math.atan2(g.playerPos().x - x, g.playerPos().z - z); }
        return p;
    }
    // Called when the job lets go of a car that was not stopped: it drives on and is cleared away.
    release() {
        const car = this.car;
        car.mission = false; car.fair = false; car.npcBrake = true; car.hasDriver = false;
        this.driver.stop();
    }
}
