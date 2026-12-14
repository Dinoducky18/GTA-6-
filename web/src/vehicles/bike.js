// Motorbikes: a bicycle model. Steering sets a turn radius; the bike leans into the
// turn by the angle the centripetal force asks for, and the tyres' grip caps how hard it
// can turn. Throttle can lift the front wheel, the brakes can lift the back. Hit
// something hard and the rider comes off.

import * as THREE from 'three';
import { part, merge, box, cyl, hintedMaterial } from '../core/geom.js';
import { buildWheelGeometry } from './carmodels.js';
import { carMaterial, setFinish } from './carmaterial.js';
import { circleVs } from '../world/collision.js';
import { clamp, wrapAngle } from '../core/rng.js';
import { makeCrowd, setLook, lookDirty } from '../game/characters.js';
import { buildBike, bikeSpec, BIKE_LIST } from './bikemodel.js';
import { bikeGlb } from './carglb.js';
import { metaOf } from './vehiclemeta.js';

const BIKES = {
    'Ducati Panigale V4': { paint: 0xc8102e, accent: 0xffffff, power: 160000, mass: 270, top: 82, grip: 1.15 },
    'Kawasaki Ninja H2': { paint: 0x1a1a1a, accent: 0x36d14a, power: 170000, mass: 290, top: 85, grip: 1.1 },
    'BMW S 1000 RR': { paint: 0xf2f2f2, accent: 0x1d4fd8, power: 155000, mass: 275, top: 83, grip: 1.12 },
};
// every motorbike in the catalogue (bikemodel.js)
for (const n of Object.keys(BIKE_LIST)) { const s = bikeSpec(n); BIKES[n] = { paint: s.paint, accent: s.accent, power: s.power, mass: s.mass, top: s.top, grip: s.grip }; }
export const BIKE_NAMES = Object.keys(BIKES);

const hit = { nx: 0, nz: 0, depth: 0 };
const _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');

function bikeGeometry(paint, accent) {
    const P = [1, 0.25, 0.5, 0], T = [0, 0.6, 0.3, 0], C = [0, 0.15, 1, 0];
    const p = [];
    // frame, tank, seat, fairing, tail
    p.push(box(0.12, 0.12, 1.0, 0x333333, 0, 0.62, 0.0, C, -0.35));
    p.push(box(0.34, 0.26, 0.55, paint, 0, 0.88, 0.12, P));
    p.push(box(0.28, 0.1, 0.5, 0x111111, 0, 0.86, -0.32, T));
    p.push(box(0.36, 0.4, 0.42, paint, 0, 0.86, 0.55, P, 0.35));
    p.push(box(0.3, 0.18, 0.1, 0x3a5060, 0, 1.1, 0.68, [0, 0.05, 0.6, 7], 0.6));
    p.push(box(0.26, 0.2, 0.5, paint, 0, 0.88, -0.62, P, -0.2));
    p.push(box(0.4, 0.06, 0.3, accent, 0, 0.75, 0.5, [0, 0.4, 0.2, 0]));
    p.push(box(0.2, 0.08, 0.06, 0xfff4e0, 0, 0.92, 0.78, [0, 0.1, 0.5, 1]));
    p.push(box(0.16, 0.06, 0.04, 0xff2010, 0, 0.88, -0.88, [0, 0.2, 0.2, 2]));
    // engine block and exhaust
    p.push(box(0.3, 0.3, 0.42, 0x2a2a2a, 0, 0.5, 0.05, T));
    p.push(cyl(0.05, 0.5, 0xb0b0b0, 0.12, 0.42, -0.45, C, 8, Math.PI / 2 - 0.15, 0, 0));
    // forks and swingarm
    p.push(cyl(0.025, 0.7, 0xd0d0d0, 0.09, 0.62, 0.66, C, 6, -0.42, 0, 0));
    p.push(cyl(0.025, 0.7, 0xd0d0d0, -0.09, 0.62, 0.66, C, 6, -0.42, 0, 0));
    p.push(box(0.06, 0.06, 0.62, 0x444444, 0.12, 0.38, -0.42, C, 0.15));
    // handlebar
    p.push(box(0.62, 0.03, 0.03, 0x222222, 0, 1.0, 0.5, T));
    return merge(p);
}

export class Bike {
    constructor(world, name = BIKE_NAMES[0], opts = {}) {
        this.world = world;
        this.type = 'bike';
        this.name = name;
        this.meta = metaOf(this.name);       // year, manufacturer, tier, securityLevel (vehiclemeta.js)
        const B = BIKES[name] || BIKES[BIKE_NAMES[0]];
        this.B = B;
        this.mass = B.mass + 80;
        this.inertia = new THREE.Vector3(1, this.mass * 0.8, 1);
        this.group = new THREE.Group();
        this.material = carMaterial({});
        setFinish(this.material, 'gloss', B.paint);
        this.bodyGroup = new THREE.Group();
        this.group.add(this.bodyGroup);
        const model = buildBike(name);      // frame, tank, forks, engine... (bikemodel.js)
        this.seatInfo = model;
        const body = new THREE.Mesh(model.geometry, this.material);
        body.castShadow = true;
        this.bodyGroup.add(body);
        const wg = buildWheelGeometry(0.31, 0.16, 'split', 0x222222);
        this.wheelF = new THREE.Mesh(wg, this.material); this.wheelR = new THREE.Mesh(wg, this.material);
        this.wheelF.position.set(0, 0.31, 0.72); this.wheelR.position.set(0, 0.31, -0.68);
        this.wheelF.rotation.y = 0; this.wheelR.rotation.y = 0;      // (the wheels' axle is already across the bike)
        this.wheelF.rotation.order = 'YXZ'; this.wheelR.rotation.order = 'YXZ';
        this.wheelF.castShadow = this.wheelR.castShadow = true;
        this.wheelF.geometry = buildWheelGeometry(model.front.r, model.front.w, model.rim, model.rimColor); this.wheelF.position.set(0, model.front.r, model.front.z);
        this.wheelR.geometry = buildWheelGeometry(model.rear.r, model.rear.w, model.rim, model.rimColor); this.wheelR.position.set(0, model.rear.r, model.rear.z);
        this.bodyGroup.add(this.wheelF, this.wheelR);
        // (round 29) a model from a file (web/assets/cars/bike_<id>.glb, vehicles/carglb.js): its body in place of the
        // generated one, its wheels on the bike's own (they spin and steer as before); the bike's material, so its paint
        // and lamps work as on the generated one
        const glb = bikeGlb(name);
        if (glb) {
            body.visible = false;
            const inst = glb.root.clone(true);
            inst.traverse((o) => { if (o.isMesh && !o.userData.glbGlass) { o.material = this.material; o.castShadow = true; } });
            this.bodyGroup.add(inst);
            this.wheelF.geometry = glb.front; this.wheelR.geometry = glb.rear;
            this.wheelF.scale.setScalar(glb.k); this.wheelR.scale.setScalar(glb.k);
            this.glb = inst;
        }
        // a rider who leans with the bike
        this.rider = makeCrowd(1);
        this.rider.count = 1;
        setLook(this.rider, 0, { skin: 0xc68c64, shirt: 0x00abeb, pants: 0x1d2a44, hair: 0x111111 });
        lookDirty(this.rider);
        this.rider.setMatrixAt(0, new THREE.Matrix4().compose(new THREE.Vector3(0, 0.55, -0.18), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.55, 0, 0)), new THREE.Vector3(1, 0.82, 1)));
        this.rider.geometry.attributes.aAnim.setXYZW(0, 0, 0, 0, 0);
        this.rider.visible = false;
        this.bodyGroup.add(this.rider);
        this.pos = new THREE.Vector3(); this.prevPos = new THREE.Vector3();
        this.vel = new THREE.Vector3();
        this.angVel = new THREE.Vector3();
        this.quat = new THREE.Quaternion(); this.prevQuat = new THREE.Quaternion();
        this.yaw = 0; this.lean = 0; this.pitch = 0; this.speedF = 0; this.vy = 0;
        this.gp = 0;            // the ground's slope under the two wheels, as a pitch (a bike on a hill is not level)
        this.steer = 0;
        this.controls = { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
        this.hl = 1.05; this.hw = 0.4; this.cg = 0.0;
        this.spec = { H: 1.2, redline: 12000 };
        this.rpm = 1500; this.gear = 1;
        this.groundedCount = 4; this.airTime = 0;
        this.camDist = 4.6; this.camHeight = 1.6;
        this.camSeat = { x: 0, y: 1.25, z: 0.1 };
        this.rental = true;
        this.wheelSpin = 0;
        this.skidAmount = 0;
    }

    place(x, y, z, yaw) {
        this.pos.set(x, y, z);
        this.yaw = yaw; this.speedF = 0; this.vy = 0; this.lean = 0; this.pitch = 0;
        this.gp = this.groundPitch();
        this.vel.set(0, 0, 0);
        this.prevPos.copy(this.pos);
        this.updateQuat(); this.prevQuat.copy(this.quat);
        this.syncVisual(1);
    }
    get speed() { return Math.hypot(this.speedF, this.vy); }
    forwardSpeed() { return this.speedF; }
    gearLabel() { return String(this.gear); }
    // the pitch that puts both wheels on the ground (under the front and the rear axle of this model)
    groundPitch() {
        const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), w = this.world, m = this.seatInfo;
        const zf = m && m.front ? m.front.z : 0.72, zr = m && m.rear ? m.rear.z : -0.68;
        const hf = w.groundAt(this.pos.x + fx * zf, this.pos.z + fz * zf, this.pos.y + 0.8), hr = w.groundAt(this.pos.x + fx * zr, this.pos.z + fz * zr, this.pos.y + 0.8);
        return clamp(-Math.atan((hf - hr) / (zf - zr)), -0.7, 0.7);
    }
    updateQuat() { _e.set(this.pitch + this.gp, this.yaw, -this.lean); this.quat.setFromEuler(_e); }

    step(dt) {
        const c = this.controls, B = this.B, world = this.world;
        this.prevPos.copy(this.pos); this.prevQuat.copy(this.quat);
        const gy = world.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.5);
        const onGround = this.pos.y <= gy + 0.05;
        // engine and brakes
        const v = this.speedF;
        let F = 0;
        if (onGround) {
            if (c.throttle > 0) F += Math.min(B.power / Math.max(4, Math.abs(v)), this.mass * 9.81 * B.grip * 0.95) * c.throttle;
            if (c.brake > 0) { if (v > 0.5) F -= this.mass * 9.81 * 1.05 * c.brake; else F -= 1800 * c.brake; }
            if (c.handbrake > 0.5 && Math.abs(v) > 0.5) F -= Math.sign(v) * this.mass * 4;
            F -= v * Math.abs(v) * (B.power / (B.top * B.top * B.top)) * Math.abs(v) / Math.max(1, Math.abs(v));
            F -= v * 15;
            // gravity along the slope
            const ahead = world.groundAt(this.pos.x + Math.sin(this.yaw) * 1.2, this.pos.z + Math.cos(this.yaw) * 1.2, this.pos.y + 1.5);
            const slope = (ahead - gy) / 1.2;
            F -= this.mass * 9.81 * slope / Math.sqrt(1 + slope * slope);
        }
        this.speedF += (F / this.mass) * dt;
        if (Math.abs(this.speedF) < 0.05 && c.throttle === 0) this.speedF = 0;
        this.speedF = Math.max(-4, this.speedF);
        // steering: radius from the bars, capped by grip
        const lock = 0.55 / (1 + Math.abs(v) / 8);
        this.steer += clamp(-c.steer * lock - this.steer, -4 * dt, 4 * dt);
        let yawRate = (v * Math.tan(this.steer)) / 1.4;
        const maxLat = 9.81 * B.grip * (onGround ? 1 : 0.1);
        const lat = Math.abs(v * yawRate);
        this.skidAmount = 0;
        if (lat > maxLat) { yawRate *= maxLat / lat; this.skidAmount = Math.min(1, (lat - maxLat) / maxLat); }
        this.yaw = wrapAngle(this.yaw + yawRate * dt);
        const wantLean = Math.atan2(v * yawRate, 9.81);
        this.lean += (clamp(wantLean, -0.95, 0.95) - this.lean) * Math.min(1, dt * 8);
        // wheelies and stoppies for show
        const wantPitch = onGround ? clamp(-c.throttle * (v < 18 && v > 2 ? 0.25 : 0) + c.brake * (v > 8 ? 0.08 : 0), -0.35, 0.12) : this.pitch;
        this.pitch += (wantPitch - this.pitch) * Math.min(1, dt * 3);
        const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
        this.pos.x += fx * this.speedF * dt;
        this.pos.z += fz * this.speedF * dt;
        // vertical
        if (onGround && this.vy <= 0) {
            const ng = world.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.6);
            if (ng < this.pos.y - 0.4 && this.speedF > 8) { this.vy = (this.pos.y - ng) * 0; this.airTime = 0; }
            else { this.pos.y = ng; this.vy = 0; }
            // leaving a ramp: keep the climb as upward speed
            if (this.lastGy !== undefined) {
                const climb = (ng - this.lastGy) / Math.max(dt, 1e-4);
                this.climb = climb;
            }
            this.lastGy = ng;
        } else {
            this.vy -= 9.81 * dt;
            this.pos.y += this.vy * dt;
            const ng = world.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.6);
            if (this.pos.y <= ng) { this.pos.y = ng; this.vy = 0; this.lastGy = ng; }
            this.airTime += dt;
        }
        if (onGround && this.climb > 2 && world.groundAt(this.pos.x + fx * 0.5, this.pos.z + fz * 0.5, this.pos.y + 0.5) < this.pos.y - 0.2) {
            this.vy = this.climb; this.climb = 0; this.pos.y += 0.05;
        }
        this.groundedCount = this.pos.y <= world.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.5) + 0.06 ? 4 : 0;
        if (this.groundedCount) this.airTime = 0;
        // walls
        const cols = world.colliders.query(this.pos.x, this.pos.z, 2);
        for (const col of cols) {
            if (col.y1 < this.pos.y + 0.3 || col.y0 > this.pos.y + 1.4) continue;
            for (const o of [0.7, -0.6]) {
                const px = this.pos.x + fx * o, pz = this.pos.z + fz * o;
                if (!circleVs(col, px, pz, 0.35, hit)) continue;
                if (col.breakable && this.speed > col.phys.breakSpeed * 0.8) { if (this.onProp) this.onProp(col, this.speed, this); continue; }
                this.pos.x += hit.nx * hit.depth; this.pos.z += hit.nz * hit.depth;
                const vn = (fx * hit.nx + fz * hit.nz) * this.speedF;
                if (vn < -7 && this.onCrash) this.onCrash(this, -vn, px, this.pos.y + 0.6, pz);
                if (vn < 0) this.speedF *= 0.3;
            }
        }
        // water: the bike stops and sinks a little
        const wl = world.waterLevelAt(this.pos.x, this.pos.z);
        if (this.pos.y < wl - 0.4) { this.speedF *= 0.9; this.pos.y = Math.max(this.pos.y, wl - 0.9); }
        this.vel.set(fx * this.speedF, this.vy, fz * this.speedF);
        this.angVel.set(0, yawRate, 0);
        if (this.groundedCount) this.gp += (this.groundPitch() - this.gp) * Math.min(1, dt * 12);
        this.updateQuat();
        // engine note
        const ratio = [2.6, 1.9, 1.5, 1.25, 1.08, 0.96][this.gear - 1];
        this.rpm = clamp(1500 + Math.abs(this.speedF) / 0.31 * ratio * 2.6 * 9.55, 1500, 12500);
        if (this.rpm > 11500 && this.gear < 6) this.gear++;
        else if (this.rpm < 6000 && this.gear > 1) this.gear--;
        this.wheelSpin += this.speedF / 0.31 * dt;
    }

    // after a crash the rider comes off: the game puts the player on foot
    crash() { }

    syncVisual(alpha) {
        this.group.position.lerpVectors(this.prevPos, this.pos, alpha);
        this.group.quaternion.slerpQuaternions(this.prevQuat, this.quat, alpha);
        this.wheelF.rotation.x = this.wheelSpin; this.wheelR.rotation.x = this.wheelSpin;
        this.wheelF.rotation.y = this.steer * 0.6;
        this.rider.visible = this.driver === 'player' && !this.figureRider;
        this.material.userData.uState.value.set(this.lightsOn ? 1 : 0, this.controls.brake > 0.1 ? 1 : 0, 0, 0);
    }
    hud() { return { name: this.name, speed: this.speed, rpm: this.rpm, redline: 12000, gear: this.gearLabel(), maxDial: 340 }; }
    reset() {
        const nr = this.world.plan.nearestRoad(this.pos.x, this.pos.z, 500);
        if (nr) this.place(nr.x, this.world.groundAt(nr.x, nr.z), nr.z, this.yaw);
    }
}

void part; void hintedMaterial;
