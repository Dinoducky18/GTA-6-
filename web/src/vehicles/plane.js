// Aircraft: a light aircraft and fighter jets with a simple but honest flight model.
// Lift grows with the square of the airspeed and the angle of attack until the wing
// stalls; drag grows with lift; the controls bite harder the faster you go; the nose
// weathervanes into the airflow. Wheels on the ground, brakes, and a hard landing ends
// in smoke and a fresh aircraft at the field.

import * as THREE from 'three';
import { merge, box, cyl, part } from '../core/geom.js';
import { carMaterial, setFinish } from './carmaterial.js';
import { clamp } from '../core/rng.js';
import { metaOf } from './vehiclemeta.js';
import { vehLod } from './vehglb.js';

export const PLANE_TYPES = [
    { name: 'Cessna 172 Skyhawk', kind: 'light', mass: 1000, thrust: 3200, wing: 16.2, cl: 5.0, cd0: 0.03, stall: 0.28, maxRate: [1.4, 2.2, 0.8], gear: 1.3, paint: 0xf2f2f2, accent: 0x1d4fd8, vmax: 70 },
    { name: 'Lockheed Martin F-22 Raptor', kind: 'jet', mass: 20000, thrust: 310000, wing: 78, cl: 4.4, cd0: 0.022, stall: 0.42, maxRate: [2.2, 4.2, 0.9], gear: 1.9, paint: 0x7a838c, accent: 0x5a6068, vmax: 420 },
    { name: 'Sukhoi Su-57', kind: 'jet', mass: 18500, thrust: 290000, wing: 78, cl: 4.4, cd0: 0.023, stall: 0.44, maxRate: [2.3, 4.4, 1.0], gear: 1.9, paint: 0x8a9aa6, accent: 0x3e5868, vmax: 410 },
    { name: 'Mikoyan MiG-31', kind: 'jet', mass: 21000, thrust: 300000, wing: 61, cl: 4.0, cd0: 0.024, stall: 0.38, maxRate: [1.7, 3.0, 0.7], gear: 2.0, paint: 0x9aa0a6, accent: 0x6a7076, vmax: 450 },
];

const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3(), _q = new THREE.Quaternion();

function lightPlaneGeometry(paint, accent) {
    const P = [1, 0.3, 0.2, 0], T = [0, 0.6, 0.2, 0], G = [0, 0.05, 0.6, 7], C = [0, 0.2, 0.9, 0];
    const p = [];
    p.push(box(1.1, 1.2, 4.2, paint, 0, 1.5, 0.6, P));
    p.push(box(0.9, 0.9, 1.4, paint, 0, 1.45, 3.2, P));
    p.push(box(0.6, 0.6, 3.2, paint, 0, 1.75, -2.6, P, 0.08));
    p.push(box(1.05, 0.7, 1.6, 0x3a5060, 0, 2.05, 1.1, G));
    p.push(box(11, 0.14, 1.5, paint, 0, 2.45, 0.9, P));
    p.push(box(11.05, 0.15, 0.25, accent, 0, 2.45, 0.2, [0, 0.4, 0.2, 0]));
    for (const s of [-1, 1]) p.push(box(0.08, 1.0, 0.08, 0x666666, s * 1.6, 2.0, 0.9, C, 0, 0, s * 0.45));
    p.push(box(3.6, 0.1, 1.0, paint, 0, 1.9, -4.0, P));
    p.push(box(0.1, 1.4, 1.1, paint, 0, 2.55, -4.0, P));
    p.push(box(0.12, 0.6, 0.9, accent, 0, 2.9, -4.1, [0, 0.4, 0.2, 0]));
    p.push(box(1.12, 0.2, 4.0, accent, 0, 1.2, 0.6, [0, 0.4, 0.2, 0]));
    // undercarriage
    for (const s of [-1, 1]) { p.push(box(0.08, 0.9, 0.08, 0x444444, s * 1.1, 0.75, 0.6, C, 0, 0, s * 0.5)); p.push(cyl(0.3, 0.18, 0x111111, s * 1.35, 0.3, 0.6, T, 12, 0, 0, Math.PI / 2)); }
    p.push(cyl(0.25, 0.16, 0x111111, 0, 0.26, 3.4, T, 12, 0, 0, Math.PI / 2));
    p.push(box(0.06, 0.8, 0.06, 0x444444, 0, 0.7, 3.4, C));
    p.push(part(new THREE.ConeGeometry(0.35, 0.5, 12), 0xdddddd, 0, 1.45, 4.1, Math.PI / 2, 0, 0, C));
    p.push(box(0.1, 0.06, 0.1, 0xff2a2a, 5.5, 2.45, 0.9, [0, 0.2, 0, 5]));
    p.push(box(0.1, 0.06, 0.1, 0x2aff4a, -5.5, 2.45, 0.9, [0, 0.2, 0, 5]));
    return merge(p);
}

function jetGeometry(paint, accent, variant) {
    const P = [1, 0.4, 0.4, 0], T = [0, 0.6, 0.2, 0], G = [0, 0.05, 0.8, 7], C = [0, 0.2, 0.9, 0];
    const p = [];
    const L = variant === 3 ? 22 : 19;
    // fuselage: a stack of boxes tapering to the nose
    p.push(box(2.6, 1.3, L * 0.55, paint, 0, 2.2, -1.5, P));
    p.push(box(1.8, 1.15, L * 0.25, paint, 0, 2.25, L * 0.32, P));
    p.push(part(new THREE.ConeGeometry(0.75, 3.4, 12), paint, 0, 2.3, L * 0.32 + L * 0.125 + 1.7, Math.PI / 2, 0, 0, P));
    p.push(part(new THREE.SphereGeometry(0.7, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0x2a3a4a, 0, 2.8, L * 0.3, 0, 0, 0, G, 0.9, 0.7, 2.6));
    // intakes
    for (const s of [-1, 1]) p.push(box(1.0, 1.0, 4, accent, s * 1.65, 2.0, 1.5, T));
    // wings: trapezoids from boxes
    for (const s of [-1, 1]) {
        p.push(box(5.2, 0.16, 5.8, paint, s * 3.6, 2.15, -1.6, P, 0, s * -0.42, 0));
        p.push(box(2.4, 0.14, 2.6, paint, s * 2.4, 2.1, -6.6, P, 0, s * -0.35, 0));
        // tails: two canted fins (one for the MiG)
        if (variant !== 3) p.push(box(0.14, 2.6, 2.6, paint, s * 1.4, 3.6, -6.2, P, 0, 0, s * 0.45));
    }
    if (variant === 3) { p.push(box(0.16, 3.0, 3.0, paint, 0.9, 3.8, -6.2, P, 0, 0, 0.1)); p.push(box(0.16, 3.0, 3.0, paint, -0.9, 3.8, -6.2, P, 0, 0, -0.1)); }
    // nozzles with afterburner glow
    for (const s of [-1, 1]) {
        p.push(cyl(0.62, 1.4, 0x3a3a3a, s * 0.75, 2.1, -L * 0.42, C, 12, Math.PI / 2, 0, 0));
        p.push(cyl(0.45, 0.05, 0xff8a2a, s * 0.75, 2.1, -L * 0.42 - 0.72, [0, 0.3, 0, 5], 12, Math.PI / 2, 0, 0));
    }
    // landing gear (a mesh of its own: it folds away in flight)
    const g = [];
    for (const s of [-1, 1]) { g.push(box(0.15, 1.4, 0.15, 0x555555, s * 1.8, 0.9, -2, C)); g.push(cyl(0.45, 0.3, 0x111111, s * 1.8, 0.45, -2, T, 12, 0, 0, Math.PI / 2)); }
    g.push(box(0.15, 1.4, 0.15, 0x555555, 0, 0.9, L * 0.32, C));
    g.push(cyl(0.35, 0.25, 0x111111, 0, 0.36, L * 0.32, T, 12, 0, 0, Math.PI / 2));
    const body = merge(p);
    body.userData.gear = merge(g);
    return body;
}

export class Plane {
    constructor(world, typeIndex = 0) {
        this.world = world;
        this.type = 'plane';
        const T = PLANE_TYPES[typeIndex];
        this.T = T;
        this.name = T.name;
        this.meta = metaOf(this.name);       // year, manufacturer, tier, securityLevel (vehiclemeta.js)
        this.mass = T.mass;
        this.inertia = new THREE.Vector3(1, T.mass * 20, 1);
        this.group = new THREE.Group();
        this.material = carMaterial({});
        setFinish(this.material, T.kind === 'jet' ? 'matte' : 'gloss', T.paint);
        const geo = T.kind === 'light' ? lightPlaneGeometry(0xffffff, T.accent) : jetGeometry(0xffffff, T.accent, typeIndex);
        // the light aircraft modelled in Blender, when the build has it (vehglb.js); its gear is part of the body
        const model = T.kind === 'light' ? vehLod('lightplane', 'body', this.material, [70, 200]) : null;
        this.mesh = model || new THREE.Mesh(geo, this.material);
        this.mesh.castShadow = true;
        this.group.add(this.mesh);
        if (geo.userData.gear) {
            this.gear = new THREE.Mesh(geo.userData.gear, this.material);
            this.gear.castShadow = true;
            this.group.add(this.gear);
        }
        this.airborneFor = 0;
        const prop = model ? vehLod('lightplane', 'prop', this.material, [40, 120], false) : null;
        if (prop) { this.prop = prop; this.group.add(prop); }
        else if (T.kind === 'light') {
            this.prop = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.05), new THREE.MeshStandardMaterial({ color: 0x222222 }));
            this.prop.position.set(0, 1.45, 4.38);
            this.group.add(this.prop);
        }
        this.pos = new THREE.Vector3(); this.prevPos = new THREE.Vector3();
        this.vel = new THREE.Vector3(); this.angVel = new THREE.Vector3();
        this.quat = new THREE.Quaternion(); this.prevQuat = new THREE.Quaternion();
        this.throttle = 0;
        this.controls = { throttle: 0, brake: 0, steer: 0, handbrake: 0, pitch: 0, roll: 0, yaw: 0 };
        this.hl = T.kind === 'jet' ? 9 : 4; this.hw = T.kind === 'jet' ? 6 : 5.5; this.cg = 0;
        this.spec = { H: 3 };
        this.camDist = T.kind === 'jet' ? 20 : 12; this.camHeight = T.kind === 'jet' ? 5 : 3.5;
        this.camSeat = T.kind === 'jet' ? { x: 0, y: 3.0, z: 6.0 } : { x: 0, y: 2.1, z: 1.2 };
        this.rental = true;
        this.onGround = true;
        this.groundedCount = 4;
        this.crashed = 0;
        this.rpm = 0;
        this.stalling = false;
    }

    get speed() { return this.vel.length(); }
    get yaw() { const f = _f.set(0, 0, 1).applyQuaternion(this.quat); return Math.atan2(f.x, f.z); }
    forwardSpeed() { return this.vel.dot(_f.set(0, 0, 1).applyQuaternion(this.quat)); }
    gearLabel() { return this.onGround ? 'GND' : `${Math.round(this.throttle * 100)}%`; }

    place(x, y, z, yaw) {
        this.home = this.home || { x, z, yaw };
        this.pos.set(x, this.world.groundAt(x, z), z);
        this.quat.setFromAxisAngle(_v.set(0, 1, 0), yaw);
        this.vel.set(0, 0, 0); this.angVel.set(0, 0, 0); this.throttle = 0;
        this.prevPos.copy(this.pos); this.prevQuat.copy(this.quat);
        this.onGround = true; this.crashed = 0;
    }

    setControls(s) {
        this.controls.throttle = s.up; this.controls.brake = s.down;
        this.controls.pitch = s.pitch; this.controls.roll = s.roll; this.controls.yaw = s.yaw;
        this.controls.handbrake = s.handbrake;
    }

    step(dt) {
        const T = this.T, c = this.controls, world = this.world;
        this.prevPos.copy(this.pos); this.prevQuat.copy(this.quat);
        if (this.crashed > 0) {
            this.crashed -= dt;
            this.vel.multiplyScalar(0.9);
            if (this.crashed <= 0 && this.home) this.place(this.home.x, 0, this.home.z, this.home.yaw);
            return;
        }
        // throttle lever
        // (S pulls the lever back on the ground too, and quickly: it was left where it stood
        // there, and the wheel brakes below only bite with the lever closed, so an aircraft
        // that landed or taxied with any power on could not be stopped)
        this.throttle = clamp(this.throttle + (c.throttle - c.brake * (this.onGround ? 3 : 1)) * dt * 0.6, 0, 1);
        const f = _f.set(0, 0, 1).applyQuaternion(this.quat);
        const u = _u.set(0, 1, 0).applyQuaternion(this.quat);
        const r = _r.set(1, 0, 0).applyQuaternion(this.quat);   // left wing
        const v = this.vel.length();
        const vf = this.vel.dot(f);
        // angle of attack in the plane of symmetry
        const vu = this.vel.dot(u);
        const aoa = v > 1 ? Math.atan2(-vu, Math.max(1, vf)) : 0;
        const q = 0.5 * 1.2 * v * v;
        const stallK = Math.abs(aoa) < T.stall ? 1 : Math.max(0.15, 1 - (Math.abs(aoa) - T.stall) * 4);
        this.stalling = stallK < 0.9 && !this.onGround && v > 5;
        // (sbs-hd-vehicles) the stall warning: the wing is near its stalling angle, or the speed near the stall's
        this.stallWarn = !this.stalling && !this.onGround && this.airborneFor > 1.5 && v > 5 && (Math.abs(aoa) > T.stall * 0.8 || v < T.vmax * 0.3);
        const cl = (0.25 + T.cl * aoa) * stallK;
        const lift = q * T.wing * cl;
        const drag = q * T.wing * (T.cd0 + 0.045 * cl * cl);
        const F = _v.set(0, -T.mass * 9.81, 0);
        F.addScaledVector(f, this.throttle * T.thrust * (T.kind === 'jet' && this.throttle > 0.9 ? 1.35 : 1));
        F.addScaledVector(u, lift);
        if (v > 0.1) F.addScaledVector(this.vel, -drag / v);
        // side force keeps the nose and the path together
        const vr = this.vel.dot(r);
        F.addScaledVector(r, -vr * T.mass * 0.6);
        // controls: rates scale with airflow
        const auth = clamp(v / (T.kind === 'jet' ? 90 : 35), 0, 1.2);
        const [pr, rr, yr] = T.maxRate;
        // local rates: +x noses down, +y turns left, +z rolls right
        const want = new THREE.Vector3(-c.pitch * pr * auth, -c.yaw * yr * auth, c.roll * rr * auth);
        if (this.onGround) { want.z = 0; want.y = -(c.roll + c.yaw) * Math.min(1, v / 6) * 0.6; want.x = v > T.vmax * 0.22 ? Math.min(0, want.x) : 0; }
        // the nose drifts towards the airflow
        if (!this.onGround && v > 5) { want.x += aoa * 1.2 * auth * (1 - Math.abs(c.pitch)); want.y += Math.atan2(vr, vf) * 0.8; }
        const localW = new THREE.Vector3().copy(this.angVel).applyQuaternion(_q.copy(this.quat).invert());
        localW.lerp(want, Math.min(1, dt * 4));
        this.angVel.copy(localW).applyQuaternion(this.quat);
        // integrate
        this.vel.addScaledVector(F, dt / T.mass);
        if (v > T.vmax) this.vel.multiplyScalar(T.vmax / v);
        this.pos.addScaledVector(this.vel, dt);
        const wl = this.angVel.length();
        if (wl > 1e-6) { _q.setFromAxisAngle(_v.copy(this.angVel).divideScalar(wl), wl * dt); this.quat.premultiply(_q).normalize(); }
        // ground
        const gy = world.groundAt(this.pos.x, this.pos.z, this.pos.y + 2);
        const wy = world.waterLevelAt(this.pos.x, this.pos.z);
        const floor = Math.max(gy, wy - 0.5);
        if (this.pos.y <= floor + 0.02) {
            const vy = this.vel.y;
            const upY = u.y;
            if ((vy < -6 || upY < 0.75 || gy < wy - 0.3) && v > 8) { this.crash(); return; }
            this.pos.y = floor;
            // (sbs-hd-vehicles: what lift gives beyond the weight is kept, so that the wheels can leave the ground; it
            // was zeroed every step, and a plane could not take off from a level runway)
            const vyKeep = Math.max(0, this.vel.y);
            this.onGround = true;
            // wheels: rolling friction and brakes along the heading (level: gravity does not pull along a raised nose), no sideways sliding
            const fl = Math.hypot(f.x, f.z) || 1, fhx = f.x / fl, fhz = f.z / fl;
            const fwdS = this.vel.x * fhx + this.vel.z * fhz;
            const brake = (c.brake > 0.3 && this.throttle < 0.05 ? 0.6 : 0.02) * 9.81 * dt;
            const nf = Math.sign(fwdS) * Math.max(0, Math.abs(fwdS) - brake * (c.brake > 0.3 ? 4 : 1));
            this.vel.set(fhx * nf, vyKeep, fhz * nf);
            // level the wings and keep the nose from digging in
            const e = new THREE.Euler().setFromQuaternion(this.quat, 'YXZ');
            e.z *= 0.85;
            e.x = fwdS < T.vmax * 0.22 ? e.x * 0.85 : Math.min(e.x, 0) * 0.995;
            this.quat.setFromEuler(e);
        } else this.onGround = this.pos.y < floor + 0.3;
        this.groundedCount = this.onGround ? 4 : 0;
        // buildings and hills
        const cols = world.colliders.query(this.pos.x, this.pos.z, this.hl);
        for (const col of cols) {
            if (this.pos.y > col.y1 + 1 || this.pos.y + 3 < col.y0) continue;
            const dx = this.pos.x - Math.max(col.x - col.hx, Math.min(col.x + col.hx, this.pos.x));
            const dz = this.pos.z - Math.max(col.z - col.hz, Math.min(col.z + col.hz, this.pos.z));
            if (dx * dx + dz * dz < (this.hw * 0.5) ** 2 && v > 10) { this.crash(); return; }
        }
        this.rpm = 900 + this.throttle * 2000;
        if (this.prop) this.prop.rotation.z += (this.throttle * 60 + 8) * dt;
    }

    crash() {
        if (this.crashed > 0) return;
        this.crashed = 3;
        this.vel.set(0, 0, 0);
        if (this.onCrash) this.onCrash(this, 30, this.pos.x, this.pos.y, this.pos.z);
    }

    syncVisual(alpha, dt = 0) {
        this.airborneFor = this.onGround ? 0 : this.airborneFor + dt;
        if (this.gear) {
            // fold up after a couple of seconds aloft, down again low over the ground
            const alt = this.pos.y - this.world.groundAt(this.pos.x, this.pos.z, this.pos.y + 2);
            const up = this.airborneFor > 2 && alt > 25;
            const k = this.gear.scale.y + ((up ? 0.05 : 1) - this.gear.scale.y) * Math.min(1, dt * 2);
            this.gear.scale.set(1, k, 1);
            this.gear.position.y = (1 - k) * 1.4;
            this.gear.visible = k > 0.08;
        }
        this.group.position.lerpVectors(this.prevPos, this.pos, alpha);
        this.group.quaternion.slerpQuaternions(this.prevQuat, this.quat, alpha);
        this.material.userData.uState.value.set(this.lightsOn ? 1 : 0, 0, 0, 0);
        this.material.userData.uNight.value = this.world.sky.dusk + (this.throttle > 0.9 ? 1 : 0);
    }
    hud() {
        const alt = this.pos.y - Math.max(0, this.world.plan.heightAt(this.pos.x, this.pos.z));
        return { name: this.name, speed: this.speed, rpm: this.throttle * 100, redline: 100, gear: this.gearLabel(), extra: `${this.stalling ? 'STALL  ' : this.stallWarn ? 'SLOW  ' : ''}alt ${Math.round(alt)} m`, maxDial: this.T.kind === 'jet' ? 1600 : 340 };
    }
    reset() { if (this.home) this.place(this.home.x, 0, this.home.z, this.home.yaw); }
}
