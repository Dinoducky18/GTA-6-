// The player on foot: walks and runs relative to the camera, jumps, climbs kerbs, is
// stopped by walls and pushed by cars.

import * as THREE from 'three';
import { makeCrowd, setLook, lookDirty } from './characters.js';
import { circleVs } from '../world/collision.js';
import { clamp, wrapAngle } from '../core/rng.js';

const hit = { nx: 0, nz: 0, depth: 0 };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _y = new THREE.Vector3(0, 1, 0);

export class Player {
    constructor(scene, world) {
        this.world = world;
        this.mesh = makeCrowd(1);
        this.mesh.count = 1;
        setLook(this.mesh, 0, { skin: 0xc68c64, shirt: 0x00abeb, pants: 0x1d2a44, hair: 0x1a1410 });
        lookDirty(this.mesh);
        scene.add(this.mesh);
        this.pos = new THREE.Vector3();
        this.vel = new THREE.Vector3();
        this.yaw = 0;
        this.phase = 0;
        this.speed = 0;
        this.onGround = true;
        this.visible = true;
        this.radius = 0.32;
        this.knock = 0;
        this.health = 100;
        this.faceYaw = null;     // set while a gun is up: face this way whatever the feet do
        this.pose = 0;           // the arms (see characters.js: 0 none, 3 + pitch aiming, + 10 two hands)
        this.slow = false;       // walking pace only (aiming)
        this.speedMul = 1;       // a heavy gun slows the walk
    }

    place(x, y, z, yaw) { this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.yaw = yaw; }
    setVisible(v) { this.visible = v; this.mesh.visible = v; }
    // Drawn into the shadow map only (the camera through the eyes).
    setGhost(on) {
        const m = this.mesh.material;
        if (m.colorWrite === !on) return;
        m.colorWrite = !on;
        m.depthWrite = !on;
    }

    update(dt, input, camYaw, vehicles, agents) {
        const s = input.state;
        // (round 30: still while a hand is at a shelf, a fridge, the till, a door: game/shop/shopping.js)
        const mx = this.still ? 0 : s.moveX, my = this.still ? 0 : s.moveY;
        const len = Math.hypot(mx, my);
        const run = s.run > 0.5 && !this.slow;
        const target = (len > 0.05 ? (run ? 6.4 : 2.6) : 0) * (this.speedMul || 1);
        if (this.knock > 0) {
            this.knock -= dt;
        } else if (len > 0.05) {
            // camera-relative direction
            const ang = camYaw + Math.atan2(-mx, my);
            const want = ang;
            if (this.faceYaw === null) this.yaw = this.yaw + wrapAngle(want - this.yaw) * Math.min(1, dt * 12);
            const sp = target * Math.min(1, len);
            const ax = Math.sin(want) * sp, az = Math.cos(want) * sp;
            const k = this.onGround ? Math.min(1, dt * 10) : Math.min(1, dt * 2);
            this.vel.x += (ax - this.vel.x) * k;
            this.vel.z += (az - this.vel.z) * k;
        } else if (this.onGround) {
            this.vel.x *= Math.max(0, 1 - dt * 12);
            this.vel.z *= Math.max(0, 1 - dt * 12);
        }
        if (this.faceYaw !== null && this.knock <= 0) this.yaw = this.yaw + wrapAngle(this.faceYaw - this.yaw) * Math.min(1, dt * 18);
        if (s.jump > 0.5 && this.onGround && this.knock <= 0 && !this.still) { this.vel.y = 5.2; this.onGround = false; }
        this.vel.y -= 18 * dt;
        this.pos.y += this.vel.y * dt;
        // walls and poles (a long step, when frames are slow, is taken in pieces: a wall of
        // a room is thin enough to be stepped through otherwise)
        const sub = Math.min(8, Math.max(1, Math.ceil(Math.hypot(this.vel.x, this.vel.z) * dt / 0.2)));
        for (let k = 0; k < sub; k++) {
            this.pos.x += this.vel.x * dt / sub; this.pos.z += this.vel.z * dt / sub;
            const cols = this.world.colliders.query(this.pos.x, this.pos.z, 1.5);
            for (const c of cols) {
                if (c.y1 < this.pos.y + 0.45 || c.y0 > this.pos.y + 1.8) continue;
                if (circleVs(c, this.pos.x, this.pos.z, this.radius, hit)) {
                    this.pos.x += hit.nx * hit.depth; this.pos.z += hit.nz * hit.depth;
                    const vn = this.vel.x * hit.nx + this.vel.z * hit.nz;
                    if (vn < 0) { this.vel.x -= hit.nx * vn; this.vel.z -= hit.nz * vn; }
                }
            }
        }
        // stand on car roofs and bonnets; be pushed by them
        if (vehicles) for (const v of vehicles) this.pushFromVehicle(v);
        if (agents) for (const a of agents) this.pushFromAgent(a);
        // ground, kerbs and platforms
        const gy = this.world.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.5);
        const walkY = this.groundOverride !== undefined ? Math.max(gy, this.groundOverride) : gy;
        this.groundOverride = undefined;
        if (this.pos.y <= walkY + 0.02 && this.vel.y <= 0) {
            if (walkY - this.pos.y < 0.5) { this.pos.y = walkY; this.vel.y = 0; this.onGround = true; }
        } else if (this.pos.y > walkY + 0.05) this.onGround = false;
        // (well below the floor after a long frame: back onto it, and no longer falling)
        if (this.pos.y < walkY - 0.5) { this.pos.y = walkY; if (this.vel.y < 0) this.vel.y = 0; this.onGround = true; }
        // swimming: keep the head above water
        const wl = this.world.waterLevelAt(this.pos.x, this.pos.z);
        this.swimming = this.pos.y < wl - 1.2;
        if (this.swimming) { this.pos.y = wl - 1.25; this.vel.y = Math.max(0, this.vel.y); this.onGround = true; this.vel.x *= 0.96; this.vel.z *= 0.96; }
        const hs = Math.hypot(this.vel.x, this.vel.z);
        this.speed = hs;
        this.phase += dt * (hs > 3.5 ? 10.5 : 7.0) * Math.min(1, hs / 1.5);
        this.updateMesh(dt);
    }

    pushFromVehicle(v) {
        const g = v.group || v;
        const p = g.position;
        const dx = this.pos.x - p.x, dz = this.pos.z - p.z;
        if (dx * dx + dz * dz > 16) return;
        const fw = new THREE.Vector3(0, 0, 1).applyQuaternion(g.quaternion);
        const fl = Math.hypot(fw.x, fw.z) || 1;
        const fx = fw.x / fl, fz = fw.z / fl;
        const lf = dx * fx + dz * fz, ls = dx * -fz + dz * fx;
        const hl = (v.hl || 2.3) + this.radius, hw = (v.hw || 0.95) + this.radius;
        if (Math.abs(lf) > hl || Math.abs(ls) > hw) return;
        const topY = p.y - (v.cg || 0.5) + (v.spec ? v.spec.H * 0.75 : 1.2);
        if (this.pos.y > topY - 0.35) { this.groundOverride = topY; return; }
        const ef = hl - Math.abs(lf), es = hw - Math.abs(ls);
        if (ef < es) { this.pos.x += fx * Math.sign(lf) * ef; this.pos.z += fz * Math.sign(lf) * ef; }
        else { this.pos.x += -fz * Math.sign(ls) * es; this.pos.z += fx * Math.sign(ls) * es; }
    }

    // traffic cars (kinematic): a box 4.6 by 1.9 m
    pushFromAgent(a) {
        const dx = this.pos.x - a.x, dz = this.pos.z - a.z;
        if (dx * dx + dz * dz > 16) return;
        const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
        const lf = dx * fx + dz * fz, ls = dx * -fz + dz * fx;
        const hl = 2.35 + this.radius, hw = 0.95 + this.radius;
        if (Math.abs(lf) > hl || Math.abs(ls) > hw) return;
        if (this.pos.y > a.y + 1.3) { this.groundOverride = a.y + 1.45; return; }
        const ef = hl - Math.abs(lf), es = hw - Math.abs(ls);
        if (ef < es) { this.pos.x += fx * Math.sign(lf) * ef; this.pos.z += fz * Math.sign(lf) * ef; }
        else { this.pos.x += -fz * Math.sign(ls) * es; this.pos.z += fx * Math.sign(ls) * es; }
    }

    updateMesh() {
        const a = this.mesh.geometry.attributes.aAnim;
        const sp = this.speed;
        a.setXYZW(0, this.phase, clamp(sp / 4.5, 0, 1.2), this.knock > 0 ? 1 : 0, this.knock > 0 ? 0 : this.pose);
        a.needsUpdate = true;
        _q.setFromAxisAngle(_y, this.yaw);
        _m.compose(this.pos, _q, _s);
        this.mesh.setMatrixAt(0, _m);
        this.mesh.instanceMatrix.needsUpdate = true;
    }
}
