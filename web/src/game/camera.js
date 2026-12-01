// Cameras: behind the vehicle on a soft spring (it looks where the car is going and
// pulls back with speed), on the bonnet, and over the shoulder or through the eyes on
// foot. All of them keep out of walls and above the ground, and shake on a crash.

import { MINI } from '../core/edition.js';
import * as THREE from 'three';
import { clamp, damp, wrapAngle } from '../core/rng.js';

const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _u = new THREE.Vector3(), _t = new THREE.Vector3(), _w = new THREE.Vector3();
const _look = new THREE.Vector3();

export class CameraRig {
    constructor(camera, world) {
        this.cam = camera;
        this.world = world;
        this.mode = 0;           // vehicle: 0 chase, 1 bonnet; foot: 0 shoulder, 1 eyes
        this.pos = new THREE.Vector3(0, 50, 0);
        this.look = new THREE.Vector3();
        this.yaw = 0; this.pitch = -0.15;
        this.orbitYaw = 0; this.orbitPitch = 0; this.orbitTimer = 0;
        this.shake = 0;
        this.fov = 62;
        this.lookBack = false;
        this.dist = 6.5;
        this.recover = 0;        // recoil still to come back down
    }

    // A shot kicks the view up (and a little sideways); most of it comes back.
    kick(up, side) {
        this.pitch = Math.min(1.25, this.pitch + up);
        this.yaw = wrapAngle(this.yaw + side);
        this.recover += up * 0.6;
    }

    addShake(a) { if (MINI) return;      // (round 15: no camera shake in the Mini edition)
        this.shake = Math.min(1.5, this.shake + a * (this.shakeScale === undefined ? 1 : this.shakeScale)); }

    // Chase camera for anything with group (position, quaternion) and vel.
    vehicle(v, dt, input, fixedFov = 62) {
        const s = input.state;
        const g = v.group;
        const fwd = _f.set(0, 0, 1).applyQuaternion(g.quaternion);
        const speed = v.vel.length();
        const air = v.type === 'plane';
        // (sbs-hd-vehicles: a helicopter has a chase camera of its own: level, behind the heading, the mouse orbits it)
        if (v.type === 'heli' && this.mode !== 1) { this.heliCam(v, dt, input, fixedFov); return; }
        const boat = v.type === 'boat';
        if (air && this.mode !== 1) {
            // aircraft: a camera fixed behind and above, rolling with the wings a little
            const up = _u.set(0, 1, 0).applyQuaternion(g.quaternion);
            const dist = v.camDist || 14, h = v.camHeight || 4;
            const back = _t.set(0, 0, -1).applyQuaternion(g.quaternion);
            const want = _v.copy(g.position).addScaledVector(back, dist).addScaledVector(up, h);
            want.y += 1.5;
            const gy = this.world.groundAt(want.x, want.z, want.y + 2) + 1;
            if (want.y < gy) want.y = gy;
            this.pos.lerp(want, 1 - Math.exp(-25 * dt));
            this.cam.position.copy(this.pos);
            this.cam.up.lerp(up, 1 - Math.exp(-10 * dt)).normalize();      // (r15 polish: the same easing at any frame rate; was 0.15 a frame)
            // (_f holds fwd: the point ahead goes in a vector of its own, or the camera looked
            // at 26 times the aircraft's position, far off to one side)
            const look = _look.copy(g.position).addScaledVector(fwd, 25).addScaledVector(up, 2);
            this.cam.lookAt(look);
            this.fov = damp(this.fov, fixedFov + Math.min(14, speed * 0.04), 3, dt);
            this.applyShake(dt);
            return;
        }
        if (this.mode === 1 && !air) {
            // bonnet / cockpit
            const S = v.camSeat || { x: 0, y: (v.spec ? v.spec.H : 1.4) * 0.82 - (v.cg || 0.5), z: (v.hl || 2) * 0.2 };
            _v.set(S.x, S.y, S.z).applyQuaternion(g.quaternion).add(g.position);
            this.cam.position.copy(_v);
            _t.copy(_v).addScaledVector(fwd, this.lookBack ? -10 : 10);
            const up = _u.set(0, 1, 0).applyQuaternion(g.quaternion);
            this.cam.up.lerp(up, 1 - Math.exp(-40 * dt)).normalize();      // (r15 polish: frame-rate independent; was 0.5 a frame)
            this.cam.lookAt(_t);
            this.pos.copy(this.cam.position);
            this.fov = damp(this.fov, fixedFov + Math.min(14, speed * 0.25), 3, dt);
        } else {
            this.cam.up.set(0, 1, 0);
            // mouse or right stick orbits; it drifts back behind after a moment
            if (Math.abs(s.lookX) + Math.abs(s.lookY) > 0.0005) {
                this.orbitYaw = wrapAngle(this.orbitYaw - s.lookX);
                this.orbitPitch = clamp(this.orbitPitch - s.lookY, -0.5, 0.9);
                this.orbitTimer = 1.6;
            } else {
                this.orbitTimer -= dt;
                if (this.orbitTimer <= 0) { this.orbitYaw = damp(this.orbitYaw, 0, 2, dt); this.orbitPitch = damp(this.orbitPitch, 0, 2, dt); }
            }
            // heading: blend of the body's facing and the direction of travel
            let hx = fwd.x, hz = fwd.z;
            if (speed > 3 && !air) {
                const vf = v.vel.dot(fwd);
                const k = clamp((speed - 3) / 10, 0, 0.6) * (vf > 0 ? 1 : 0);
                hx = hx * (1 - k) + (v.vel.x / speed) * k;
                hz = hz * (1 - k) + (v.vel.z / speed) * k;
            }
            let yaw = Math.atan2(hx, hz) + this.orbitYaw + (this.lookBack ? Math.PI : 0);
            const big = v.camDist || 6.2;
            this.distK = damp(this.distK ?? Math.min(4, speed * 0.05), Math.min(4, speed * 0.05), 2, dt);      // (r15 polish: the pull-back with speed eases in and out)
            const dist = big + this.distK + (air ? 8 : 0);
            const height = (v.camHeight || 2.0) + (air ? 2.5 : 0) + this.orbitPitch * dist * 0.8;
            this.yaw = this.yaw + wrapAngle(yaw - this.yaw) * (1 - Math.exp(-(air ? 6 : 4) * dt));      // (r15 polish: a gentler swing behind a turning car, 5 -> 4 a second)
            const tgt = _t.copy(g.position);
            tgt.y += air ? 1.5 : 1.1;
            const want = _v.set(tgt.x - Math.sin(this.yaw) * dist, tgt.y + height, tgt.z - Math.cos(this.yaw) * dist);
            if (air) {
                // follow the aircraft's attitude a little
                const up = _u.set(0, 1, 0).applyQuaternion(g.quaternion);
                want.addScaledVector(up, 1.5);
                const back = _f.set(0, 0, -1).applyQuaternion(g.quaternion);
                want.lerp(_u.copy(tgt).addScaledVector(back, dist).addScaledVector(up, 3), 0.5);
            }
            // keep out of walls
            const hit = this.world.colliders.raycast(tgt.x, tgt.y, tgt.z, want.x, want.y, want.z, 2.5);
            if (hit < 1) want.lerpVectors(tgt, want, Math.max(0.15, hit - 0.08));
            const gy = this.world.groundAt(want.x, want.z, want.y + 2) + 0.6;
            if (want.y < gy) want.y = gy;
            if (boat) want.y = Math.max(want.y, 1.2);
            this.pos.lerp(want, 1 - Math.exp(-(air ? 9 : 12) * dt));
            this.cam.position.copy(this.pos);
            this.look.copy(tgt);
            if (!air) this.look.addScaledVector(_f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), 3);
            this.cam.lookAt(this.look);
            this.fov = damp(this.fov, fixedFov + Math.min(16, speed * 0.22), 3, dt);
        }
        this.applyShake(dt);
    }

    // sbs-hd-vehicles: the helicopter's chase camera. It stays level (the horizon does not roll with
    // the cyclic), swings behind the heading, looks a little down when the helicopter is low and
    // further ahead with speed; the mouse or the right stick orbit it and it drifts back.
    heliCam(v, dt, input, fixedFov) {
        const s = input.state, g = v.group;
        this.cam.up.set(0, 1, 0);
        if (Math.abs(s.lookX) + Math.abs(s.lookY) > 0.0005 && !(s.aim > 0.5)) {
            this.orbitYaw = wrapAngle(this.orbitYaw - s.lookX);
            this.orbitPitch = clamp(this.orbitPitch - s.lookY, -0.4, 1.1);
            this.orbitTimer = 2;
        } else {
            this.orbitTimer -= dt;
            if (this.orbitTimer <= 0) { this.orbitYaw = damp(this.orbitYaw, 0, 1.5, dt); this.orbitPitch = damp(this.orbitPitch, 0, 1.5, dt); }
        }
        const fwd = _f.set(0, 0, 1).applyQuaternion(g.quaternion);
        const speed = v.vel.length();
        const yawTo = Math.atan2(fwd.x, fwd.z) + this.orbitYaw + (this.lookBack ? Math.PI : 0);
        this.yaw = this.yaw + wrapAngle(yawTo - this.yaw) * (1 - Math.exp(-3.5 * dt));
        const dist = (v.camDist || 13) + Math.min(6, speed * 0.08);
        const height = (v.camHeight || 4) + this.orbitPitch * dist * 0.8;
        const tgt = _t.copy(g.position); tgt.y += 1.2;
        const want = _v.set(tgt.x - Math.sin(this.yaw) * dist, tgt.y + height, tgt.z - Math.cos(this.yaw) * dist);
        const hit = this.world.colliders.raycast(tgt.x, tgt.y, tgt.z, want.x, want.y, want.z, 2.5);
        if (hit < 1) want.lerpVectors(tgt, want, Math.max(0.2, hit - 0.08));
        const gy = this.world.groundAt(want.x, want.z, want.y + 2) + 0.8;
        if (want.y < gy) want.y = gy;
        const wl = this.world.waterLevelAt(want.x, want.z) + 0.8;
        if (want.y < wl) want.y = wl;
        this.pos.lerp(want, 1 - Math.exp(-8 * dt));
        this.cam.position.copy(this.pos);
        this.look.copy(tgt).addScaledVector(_u.set(v.vel.x, 0, v.vel.z), 0.35);
        this.cam.lookAt(this.look);
        this.fov = damp(this.fov, fixedFov + Math.min(12, speed * 0.15), 3, dt);
        this.applyShake(dt);
    }

    // aim: { k: 0 to 1 how far the sights are up, zoom, scope: look through the optic }
    foot(p, dt, input, aim = null) {
        const s = input.state;
        this.cam.up.set(0, 1, 0);
        const k = aim ? aim.k : 0;
        const zoom = aim ? 1 + (aim.zoom - 1) * k : 1;
        this.yaw = wrapAngle(this.yaw - s.lookX / zoom);
        this.pitch = clamp(this.pitch - s.lookY / zoom, -1.2, k > 0 ? 1.25 : 0.9);
        if (this.recover > 0) {
            const d = Math.min(this.recover, dt * (0.2 + this.recover * 8));
            this.pitch -= d; this.recover -= d;
        }
        const head = _t.set(p.pos.x, p.pos.y + 1.62, p.pos.z);
        const dir = _f.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
        if (this.mode === 1 || (aim && aim.scope)) {
            this.cam.position.copy(head).addScaledVector(dir, 0.15);
            this.cam.lookAt(_v.copy(head).addScaledVector(dir, 10));
            this.pos.copy(this.cam.position);
        } else {
            const right = _u.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
            const pivot = _v.copy(head).addScaledVector(right, 0.45 + 0.2 * k);
            pivot.y += 0.15 - 0.07 * k;
            const want = _w.copy(pivot).addScaledVector(dir, -3.4 + 2.05 * k);
            const hit = this.world.colliders.raycast(pivot.x, pivot.y, pivot.z, want.x, want.y, want.z, 1.0);
            if (hit < 1) want.lerpVectors(pivot, want, Math.max(0.1, hit - 0.1));
            const gy = this.world.groundAt(want.x, want.z, want.y + 1) + 0.3;
            if (want.y < gy) want.y = gy;
            this.pos.lerp(want, 1 - Math.exp(-(20 + 20 * k) * dt));
            this.cam.position.copy(this.pos);
            this.cam.lookAt(pivot.addScaledVector(dir, 6 + 60 * k));
        }
        this.fov = damp(this.fov, zoom > 1.001 ? Math.atan(0.6009 / zoom) * 114.592 : 62, aim ? 14 : 4, dt);
        this.applyShake(dt);
    }

    applyShake(dt) {
        if (this.shake > 0.001) {
            const a = this.shake * 0.06;
            this.cam.rotation.x += (Math.random() - 0.5) * a;
            this.cam.rotation.y += (Math.random() - 0.5) * a;
            this.shake = Math.max(0, this.shake - dt * 2.5);
        }
        if (Math.abs(this.cam.fov - this.fov) > 0.05) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }
    }
}
