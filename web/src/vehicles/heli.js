// Helicopters the player can fly (sbs-hd-vehicles). Arcade-friendly but believable: the
// rotor spools up when someone sits in it, the collective lifts along the rotor's axis (so
// tilting the disc is what moves the helicopter), the cyclic tilts it, the pedals turn it,
// a bank at speed turns it too, the air drags it, and the ground near the disc gives a
// little extra lift (ground effect).
//
// With the hover assist on (the default; Settings, Game, "Helicopter hover assist"), W and S
// ask for a rate of climb rather than move the lever, the cyclic asks for an attitude and the
// helicopter levels itself and holds its place when the sticks are let go. With it off the
// lever stays where it is put and the cyclic and pedals are rates: nothing levels by itself.
//
// It lands on whatever is under its skids: the ground, a helipad, a roof (the top of a
// building's collider) or a pier; a hard landing hurts it, a fast or tilted one, a wall or a
// rotor strike breaks it; at nought it falls burning, and the wreck goes back to its pad.
//
// The model: the police helicopter modelled in Blender (vehglb.js, 'heli') in its own paint
// when the build has it, else the shapes below (boxes, cylinders and spheres made here, one
// merged mesh per type, shared). Nothing is allocated per frame: every vector is a module
// scratch, the HUD's object and text are reused.

import * as THREE from 'three';
import { merge, box, cyl, part } from '../core/geom.js';
import { carMaterial, setFinish } from './carmaterial.js';
import { clamp } from '../core/rng.js';
import { vehLod } from './vehglb.js';
import { COL_BOX, COL_CIRCLE } from '../world/collision.js';

// mass (kg), hp (health), vmax (m/s with the nose down), climb (m/s asked for at full W),
// yaw (rad/s), paint, accent; rotor: radius of the disc (m); size: the shapes' scale.
export const HELI_TYPES = [
    { name: 'Meridian Air MH-4 Sparrow', kind: 'light', mass: 1450, hp: 1000, vmax: 62, climb: 8, yaw: 1.5, paint: 0x051a53, accent: 0xffc837, rotor: 5.4, size: 1 },
    { name: 'Harbor Heavy H-9 Pelican', kind: 'utility', mass: 3200, hp: 1600, vmax: 55, climb: 6.5, yaw: 1.1, paint: 0xe8ecf2, accent: 0x00abeb, rotor: 6.6, size: 1.2 },
    { name: 'Channel 6 News Sparrow', kind: 'light', mass: 1450, hp: 1000, vmax: 62, climb: 8, yaw: 1.5, paint: 0xf2f2f2, accent: 0xc8102e, rotor: 5.4, size: 1 },
];

const G = 9.81;
const _f = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _e = new THREE.Euler(), _box = new THREE.Box3();
const _Y = new THREE.Vector3(0, 1, 0);
const _hit = { d: 0, nx: 0, nz: 0 };

// ------------------------------------------------------------------ the shapes (fallback)
const geoCache = new Map();
function heliGeometry(T) {
    const key = T.kind + T.accent;
    if (geoCache.has(key)) return geoCache.get(key);
    const s = T.size, P = [1, 0.35, 0.3, 0], A = [0, 0.4, 0.2, 0], GL = [0, 0.05, 0.7, 7], D = [0, 0.5, 0.6, 0];
    const p = [];
    const ball = new THREE.SphereGeometry(1, 14, 10);
    // the cabin: a stretched ball, the glass nose, the engine hump, the tail boom and its fin
    p.push(part(ball, 0xffffff, 0, 0.15 * s, 0.25 * s, 0, 0, 0, P, 1.25 * s, 1.15 * s, 1.9 * s));
    p.push(part(ball, 0x2a3a4a, 0, 0.35 * s, 1.15 * s, 0, 0, 0, GL, 1.0 * s, 0.85 * s, 1.05 * s));
    p.push(box(1.1 * s, 0.55 * s, 1.8 * s, 0xffffff, 0, 1.1 * s, -0.4 * s, P));
    p.push(box(2.52 * s, 0.22 * s, 2.6 * s, T.accent, 0, -0.15 * s, 0.2 * s, A));
    p.push(cyl(0.26 * s, 5.2 * s, 0xffffff, 0, 0.45 * s, -3.6 * s, P, 10, Math.PI / 2, 0, 0, 0.14 * s));
    p.push(box(0.1 * s, 1.5 * s, 0.9 * s, 0xffffff, 0, 1.05 * s, -6.0 * s, P, -0.25));
    p.push(box(1.7 * s, 0.07 * s, 0.45 * s, T.accent, 0, 0.5 * s, -5.6 * s, A));
    p.push(cyl(0.12 * s, 0.6 * s, 0x222428, 0, 1.6 * s, 0.15 * s, D, 8));
    // skids and their struts
    for (const k of [-1, 1]) {
        p.push(box(0.12 * s, 0.1 * s, 3.4 * s, 0x2a2c30, k * 1.05 * s, -1.22 * s, 0.25 * s, D));
        p.push(box(0.08 * s, 0.75 * s, 0.08 * s, 0x2a2c30, k * 0.95 * s, -0.85 * s, 1.1 * s, D, 0, 0, k * 0.3));
        p.push(box(0.08 * s, 0.75 * s, 0.08 * s, 0x2a2c30, k * 0.95 * s, -0.85 * s, -0.6 * s, D, 0, 0, k * 0.3));
    }
    // navigation lamps (red left, green right) and a white tail lamp
    p.push(box(0.1, 0.1, 0.1, 0xff2a2a, 1.3 * s, -0.1 * s, 0.4 * s, [0, 0.2, 0, 5]));
    p.push(box(0.1, 0.1, 0.1, 0x2aff4a, -1.3 * s, -0.1 * s, 0.4 * s, [0, 0.2, 0, 5]));
    p.push(box(0.1, 0.1, 0.1, 0xffffff, 0, 1.8 * s, -6.3 * s, [0, 0.2, 0, 5]));
    const body = merge(p);
    // the main rotor (four blades) and the tail rotor (two), each round its own hub
    const R = T.rotor, rp = [];
    rp.push(box(R * 2, 0.06, 0.32 * s, 0x1b1d20, 0, 0, 0, D));
    rp.push(box(0.32 * s, 0.06, R * 2, 0x1b1d20, 0, 0, 0, D));
    rp.push(cyl(0.2 * s, 0.25, 0x333333, 0, 0, 0, D, 8));
    const rotor = merge(rp);
    const tail = merge([box(0.05, 1.5 * s, 0.16 * s, 0x1b1d20, 0, 0, 0, D), box(0.05, 0.16 * s, 1.5 * s, 0x1b1d20, 0, 0, 0, D)]);
    const out = { body, rotor, tail, rotorY: 1.85 * s, tailAt: [0.18 * s, 1.0 * s, -6.05 * s], skid: 1.27 * s };
    geoCache.set(key, out);
    return out;
}
let discGeo = null, discMat = null;

export class Heli {
    constructor(world, typeIndex = 0) {
        this.world = world;
        this.type = 'heli';
        const T = this.T = HELI_TYPES[typeIndex] || HELI_TYPES[0];
        this.typeIndex = typeIndex;
        this.name = T.name;
        this.mass = T.mass;
        this.inertia = new THREE.Vector3(1, T.mass * 12, 1);
        this.group = new THREE.Group();
        this.material = carMaterial({});
        setFinish(this.material, 'gloss', T.paint);
        this.paint = this.material.color.getHex();
        // the modelled helicopter (vehglb.js) when the build has it, else the shapes
        const model = vehLod('heli', 'body', this.material, [60, 180]);
        if (model) {
            this.mesh = model;
            this.rotor = vehLod('heli', 'rotor', this.material, [60, 180], false);
            this.tailRotor = vehLod('heli', 'tailrotor', this.material, [40, 120], false);
            this.group.add(this.mesh, this.rotor, this.tailRotor);
            this.group.updateMatrixWorld(true);
            _box.setFromObject(this.mesh);
            this.skid = Math.max(0.6, -_box.min.y);
            this.rotorY = this.rotor.position.y;
            this.model = true;
        } else {
            const g = heliGeometry(T);
            this.mesh = new THREE.Mesh(g.body, this.material);
            this.rotor = new THREE.Mesh(g.rotor, this.material);
            this.rotor.position.set(0, g.rotorY, 0.15 * T.size);
            this.tailRotor = new THREE.Mesh(g.tail, this.material);
            this.tailRotor.position.set(...g.tailAt);
            this.group.add(this.mesh, this.rotor, this.tailRotor);
            this.skid = g.skid; this.rotorY = g.rotorY;
        }
        this.mesh.castShadow = true;
        // the blur of the turning blades: one shared disc, faint
        if (!discGeo) {
            discGeo = new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2);
            discMat = new THREE.MeshBasicMaterial({ color: 0x15171a, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
        }
        this.disc = new THREE.Mesh(discGeo, discMat);
        this.disc.scale.setScalar(T.rotor);
        this.disc.position.copy(this.rotor.position);
        this.disc.visible = false;
        this.group.add(this.disc);
        this.pos = new THREE.Vector3(); this.prevPos = new THREE.Vector3();
        this.vel = new THREE.Vector3(); this.angVel = new THREE.Vector3();
        this.quat = new THREE.Quaternion(); this.prevQuat = new THREE.Quaternion();
        this.localW = new THREE.Vector3();
        this.controls = { throttle: 0, brake: 0, steer: 0, handbrake: 0, up: 0, down: 0, pitch: 0, roll: 0, yaw: 0 };
        this.hl = 4.5 * T.size; this.hw = 1.6 * T.size; this.cg = 0;
        this.spec = { H: 3 };
        this.camDist = 13 * T.size; this.camHeight = 4.2 * T.size;
        this.camSeat = { x: 0.35, y: 0.55 * T.size, z: 1.25 * T.size };
        this.rental = true;
        this.assist = true;           // the hover assist (set from the settings by game/airsea)
        this.hp = T.hp;
        this.rpm01 = 0;               // the rotor's speed, 0 (stopped) to 1 (flying)
        this.col = 0;                 // the collective lever, 0 to 1
        this.load = 0; this.rpm = 0;
        this.onGround = true; this.groundedCount = 4; this.surface = 'ground';
        this.alt = 0; this.groundY = 0;
        this.crashed = 0;             // seconds since it broke (0: whole)
        this.wreck = false;
        this.hardT = 0;               // (the last hard landing: for the message)
        this.lightsOn = false;
        this.spin = 0; this.tailSpin = 0;
        this.hudOut = { name: this.name, speed: 0, rpm: 0, redline: 100, gear: 'GND', extra: '', maxDial: 300 };
        this.hudKey = -1;
    }

    get speed() { return this.vel.length(); }
    get yaw() { const f = _f.set(0, 0, 1).applyQuaternion(this.quat); return Math.atan2(f.x, f.z); }
    forwardSpeed() { return this.vel.dot(_f.set(0, 0, 1).applyQuaternion(this.quat)); }

    place(x, y, z, yaw) {
        this.home = this.home || { x, y, z, yaw };
        const gy = this.surfaceAt(x, z, Number.isFinite(y) ? y + 1.5 : 1e9);
        this.pos.set(x, gy + this.skid, z);
        this.quat.setFromAxisAngle(_Y, yaw);
        this.vel.set(0, 0, 0); this.angVel.set(0, 0, 0); this.localW.set(0, 0, 0);
        this.prevPos.copy(this.pos); this.prevQuat.copy(this.quat);
        this.onGround = true; this.groundedCount = 4; this.crashed = 0; this.wreck = false;
        this.hp = this.T.hp; this.col = 0;
        this.material.color.setHex(this.paint);
    }
    reset() { if (this.home) { this.place(this.home.x, this.home.y, this.home.z, this.home.yaw); this.rpm01 = 0; } }

    setControls(s) {
        const c = this.controls;
        c.up = s.up || 0; c.down = s.down || 0;
        c.pitch = s.pitch || 0;
        c.roll = s.heliRoll !== undefined ? s.heliRoll : s.roll || 0;
        let yw = s.heliYaw !== undefined ? s.heliYaw : s.yaw || 0;
        // (the right mouse button held: the mouse turns it)
        if (s.aim > 0.5 && s.lookX) yw += clamp(s.lookX * 40, -1, 1);
        c.yaw = clamp(yw, -1, 1);
        c.handbrake = s.handbrake || 0;
    }

    // The height of what is under (x, z) for something at height y: the ground, a platform,
    // the top of a building (its collider) or the water. Sets this.surface.
    surfaceAt(x, z, y) {
        const W = this.world;
        let h = W.groundAt(x, z, y);
        this.surface = 'ground';
        const cols = W.colliders.query(x, z, 1);
        for (let i = 0; i < cols.length; i++) {
            const c = cols[i];
            if (c.y1 <= h || c.y1 > y + 0.6 || c.breakable) continue;
            let inside = false;
            if (c.type === COL_BOX) inside = Math.abs(x - c.x) <= c.hx && Math.abs(z - c.z) <= c.hz;
            else if (c.type === COL_CIRCLE) inside = (x - c.x) ** 2 + (z - c.z) ** 2 <= c.r * c.r;
            else { const dx = x - c.x, dz = z - c.z; inside = Math.abs(dx * c.cos + dz * c.sin) <= c.hx && Math.abs(-dx * c.sin + dz * c.cos) <= c.hz; }
            if (inside) h = c.y1;
        }
        // (a roof, however it is known: a building's collider, a platform, a floor of an open building)
        if (h - W.plan.heightAt(x, z) > 4) this.surface = 'roof';
        const wl = W.waterLevelAt(x, z);
        if (wl > h) { h = wl; this.surface = 'water'; }
        return h;
    }

    damage(n, why = '') {
        if (this.crashed > 0 || n <= 0) return;
        this.hp -= n;
        this.lastHurt = why;
        if (this.hp <= 0) this.crash(why || 'damage');
    }

    crash(why = 'crash') {
        if (this.crashed > 0) return;
        this.hp = 0;
        this.crashed = 0.001;
        this.crashWhy = why;
        this.material.color.setHex(0x1b1b1b);
        if (this.onCrash) this.onCrash(this, 30, this.pos.x, this.pos.y, this.pos.z);
    }

    step(dt) {
        const T = this.T, c = this.controls, W = this.world;
        this.prevPos.copy(this.pos); this.prevQuat.copy(this.quat);
        const flying = this.driver === 'player' || this.pilot;
        // the rotor spools up in about four seconds, runs down in about eight
        const spoolT = flying && this.crashed === 0 ? 1 : 0;
        this.rpm01 = clamp(this.rpm01 + clamp(spoolT - this.rpm01, -dt / 8, dt / 4), 0, 1);
        const f = _f.set(0, 0, 1).applyQuaternion(this.quat);
        const u = _u.set(0, 1, 0).applyQuaternion(this.quat);
        _e.setFromQuaternion(this.quat, 'YXZ');
        const pitch = _e.x, roll = _e.z;
        // forward and sideways speed in the heading's frame (level)
        const hf = Math.hypot(f.x, f.z) || 1, fx = f.x / hf, fz = f.z / hf;
        const vF = this.vel.x * fx + this.vel.z * fz, vL = this.vel.x * fz - this.vel.z * fx;      // (+ left)
        const broken = this.crashed > 0;
        const hpK = broken ? 0 : 0.75 + 0.25 * clamp(this.hp / T.hp * 2, 0, 1);
        // ---- attitude: what the cyclic and the pedals ask for, as rates in the body's frame
        const W0 = this.localW;
        let wx, wy, wz;
        const nose = -c.pitch, rl = c.roll, yw = c.yaw;
        if (broken) {
            // no tail rotor: it spins and noses over
            wx = 0.25; wy = 2.2 * this.rpm01 + 0.6; wz = Math.sin(this.crashed * 3) * 0.4;
        } else if (this.assist) {
            let tp = nose * 0.42, tr = rl * 0.5;
            if (!this.onGround && Math.abs(nose) < 0.1 && Math.abs(rl) < 0.1) {
                // let go: lean against the drift and come to a hover
                tp += clamp(-vF * 0.035, -0.3, 0.3); tr += clamp(vL * 0.035, -0.3, 0.3);
            }
            wx = (tp - pitch) * 3.2; wz = (tr - roll) * 3.2;
            wy = -yw * T.yaw - roll * clamp(vF / 18, 0, 1) * 0.9;
        } else {
            wx = nose * 1.3; wz = rl * 1.7; wy = -yw * T.yaw - roll * clamp(vF / 18, 0, 1) * 0.6;
        }
        if (this.onGround && !broken) { wx = 0; wz = 0; wy *= clamp(this.col * 2.5, 0, 1); }
        const auth = broken ? 1 : 0.35 + 0.65 * this.rpm01;
        _w.set(wx * auth, wy * auth, wz * auth);
        W0.lerp(_w, Math.min(1, dt * (this.assist ? 6 : 4)));
        this.angVel.copy(W0).applyQuaternion(this.quat);
        // ---- the collective
        const disc = this.rpm01 * this.rpm01;
        const maxT = T.mass * G * 2.0 * hpK;
        // ground effect: up to 15 % more lift within a rotor's diameter of the ground
        const ge = 1 + 0.15 * clamp(1 - this.alt / (T.rotor * 2), 0, 1);
        if (broken) this.col = Math.max(0, this.col - dt);
        else if (this.assist) {
            // (near the ground the assist eases the sink off, so that S held all the way down is a soft landing)
            let want = (c.up - c.down) * T.climb;
            if (want < 0) want = Math.max(want, -Math.max(1.1, this.alt * 0.6));
            let k = 0;
            if (!(this.onGround && c.up < 0.05)) {
                const ay = G + (want - this.vel.y) * 2.2;
                k = (T.mass * ay) / Math.max(0.45, u.y) / Math.max(1, maxT * disc * ge);
            }
            this.col += (clamp(k, 0, 1) - this.col) * Math.min(1, dt * 4);
        } else this.col = clamp(this.col + (c.up - c.down) * 0.55 * dt, 0, 1);
        this.load = this.col;
        this.controls.throttle = this.col;
        const thrust = this.col * maxT * disc * ge * (1 + 0.06 * clamp((Math.abs(vF) - 10) / 15, 0, 1));
        // ---- forces: rotor thrust, gravity, the air
        _v.copy(u).multiplyScalar(thrust);
        _v.y -= T.mass * G;
        const sp = this.vel.length();
        const kd = T.mass * G * 0.45 / (T.vmax * T.vmax);
        _v.addScaledVector(this.vel, -kd * sp - T.mass * 0.04);
        this.vel.addScaledVector(_v, dt / T.mass);
        this.pos.addScaledVector(this.vel, dt);
        const wl = W0.length();
        if (wl > 1e-6) { _q.setFromAxisAngle(_v.copy(this.angVel).divideScalar(Math.max(1e-6, this.angVel.length())), wl * dt); this.quat.premultiply(_q).normalize(); }
        // ---- what is under it
        const bottom = this.pos.y - this.skid;
        const gy = this.surfaceAt(this.pos.x, this.pos.z, bottom + 1.2);
        this.groundY = gy;
        this.alt = bottom - gy;
        if (bottom <= gy + 0.02) {
            const vImp = -this.vel.y, hor = Math.hypot(this.vel.x, this.vel.z), upY = _u.set(0, 1, 0).applyQuaternion(this.quat).y;
            if (broken) { this.landWreck(gy); return; }
            if (this.surface === 'water') {
                if (vImp > 3.5 || hor > 8) { this.crash('water'); this.landWreck(gy); return; }
            } else if (vImp > 7.5 || upY < 0.55 || hor > 16) {
                this.damage((vImp - 3) * 140 + hor * 25 + (upY < 0.55 ? 900 : 0), 'landing');
                if (this.crashed > 0) { this.landWreck(gy); return; }
            } else if (vImp > 4.2) { this.damage((vImp - 4) * 70, 'hard'); this.hardT = 2; }
            this.pos.y = gy + this.skid;
            if (this.vel.y < 0) this.vel.y = 0;
            // the skids hold it: it slides to a stop and sits level
            const fr = Math.exp(-(this.surface === 'water' ? 0.8 : 6) * dt);
            this.vel.x *= fr; this.vel.z *= fr;
            _q2.setFromAxisAngle(_Y, Math.atan2(f.x, f.z));
            this.quat.slerp(_q2, Math.min(1, dt * 8));
            W0.x = 0; W0.z = 0;
            this.onGround = true;
        } else this.onGround = this.alt < 0.15;
        this.groundedCount = this.onGround ? 4 : 0;
        if (this.hardT > 0) this.hardT -= dt;
        // ---- buildings, walls, trees, poles: the body bumps, the rotor strikes
        this.collide(dt, bottom);
        if (broken) this.crashed += dt;
        this.rpm = 1000 + this.rpm01 * 4200 + this.col * 600;
    }

    // a broken helicopter on the ground: it stops there, smoking
    landWreck(gy) {
        this.pos.y = gy + this.skid * 0.7;
        this.vel.set(0, 0, 0); this.angVel.set(0, 0, 0); this.localW.set(0, 0, 0);
        _e.setFromQuaternion(this.quat, 'YXZ');
        this.quat.setFromEuler(_e.set(0.12, _e.y, 0.5, 'YXZ'));
        this.onGround = true; this.groundedCount = 4;
        if (!this.wreck) { this.wreck = true; this.wreckT = 0; if (this.onWreck) this.onWreck(this); }
    }

    collide(dt, bottom) {
        const T = this.T, W = this.world, R = T.rotor, rb = 1.9 * T.size;
        const cols = W.colliders.query(this.pos.x, this.pos.z, R + 1);
        const top = this.pos.y + this.rotorY;
        for (let i = 0; i < cols.length; i++) {
            const c = cols[i];
            if (c.breakable || c.y1 <= bottom + 0.35 || c.y0 > top + 0.3) continue;
            if (!closest(c, this.pos.x, this.pos.z)) continue;
            const d = _hit.d;
            if (d < rb && c.y1 > bottom + 0.35 && c.y0 < this.pos.y + 1.2) {
                // the body against it: out, and what it hit with hurts it
                const nx = _hit.nx, nz = _hit.nz;
                this.pos.x += nx * (rb - d); this.pos.z += nz * (rb - d);
                const vn = this.vel.x * nx + this.vel.z * nz;
                if (vn < 0) {
                    this.vel.x -= nx * vn * 1.3; this.vel.z -= nz * vn * 1.3;
                    if (-vn > 3) this.damage((-vn - 3) * 95, 'wall');
                    if (-vn > 6 && this.onImpact) this.onImpact(this, -vn);
                }
            } else if (d < R && c.y1 > top - 0.4 && c.y0 < top + 0.4 && this.rpm01 > 0.3) {
                // the blades in it
                this.damage(dt * 650 * this.rpm01, 'rotor');
                this.pos.x += _hit.nx * (R - d) * 0.3; this.pos.z += _hit.nz * (R - d) * 0.3;
                this.vel.multiplyScalar(0.97);
                this.rotorStrike = 0.3;
            }
        }
        if (this.rotorStrike > 0) this.rotorStrike -= dt;
    }

    syncVisual(alpha, dt = 0) {
        this.group.position.lerpVectors(this.prevPos, this.pos, alpha);
        this.group.quaternion.slerpQuaternions(this.prevQuat, this.quat, alpha);
        this.spin += this.rpm01 * 42 * dt; this.tailSpin += this.rpm01 * 120 * dt;
        if (this.spin > 1e4) this.spin -= 1e4;
        if (this.tailSpin > 1e4) this.tailSpin -= 1e4;
        this.rotor.rotation.y = this.spin;
        this.tailRotor.rotation.x = this.tailSpin;
        this.disc.visible = this.rpm01 > 0.55 && !this.wreck;
        const mu = this.material.userData;
        if (mu.uState) mu.uState.value.set(this.lightsOn || this.rpm01 > 0.2 ? 1 : 0, 0, 0, 0);
        if (mu.uNight) mu.uNight.value = this.world.sky ? this.world.sky.dusk : 0;
        if (mu.uTime) mu.uTime.value += dt;
    }

    gearLabel() { return this.crashed > 0 ? 'X' : this.onGround ? (this.rpm01 < 0.95 ? 'RUN' : 'GND') : this.assist ? 'H' : 'M'; }

    // The HUD: speed in the dial, altitude and climb under it (the object and text reused)
    hud() {
        const o = this.hudOut, alt = Math.max(0, Math.round(this.alt)), vs = Math.round(this.vel.y * 2) / 2;
        o.speed = this.speed; o.rpm = this.rpm01 * 100; o.gear = this.gearLabel();
        const hpP = Math.round(clamp(this.hp / this.T.hp, 0, 1) * 10);
        const key = alt * 100000 + (vs + 100) * 20 + hpP + (this.rpm01 < 0.95 ? 7e8 : 0);
        if (key !== this.hudKey) {
            this.hudKey = key;
            const spool = this.rpm01 < 0.95 ? `rotor ${Math.round(this.rpm01 * 100)}%  ` : '';
            o.extra = `${spool}alt ${alt} m  ${vs >= 0 ? '+' : ''}${vs.toFixed(1)} m/s${hpP < 5 ? '  DAMAGE' : ''}`;
        }
        o.damage = 1 - clamp(this.hp / this.T.hp, 0, 1);
        return o;
    }
    dispose() { this.material.dispose && this.material.dispose(); }
}

// The nearest point of a collider to (x, z) in the plane: _hit.d, and the way out (_hit.nx, nz).
function closest(c, x, z) {
    let dx, dz;
    if (c.type === COL_CIRCLE) {
        dx = x - c.x; dz = z - c.z;
        const l = Math.hypot(dx, dz);
        _hit.d = Math.max(0, l - c.r);
        if (l < 1e-4) { _hit.nx = 1; _hit.nz = 0; } else { _hit.nx = dx / l; _hit.nz = dz / l; }
        return true;
    }
    let lx = x - c.x, lz = z - c.z, cs = 1, sn = 0;
    if (c.type !== COL_BOX) { cs = c.cos; sn = c.sin; const a = lx * cs + lz * sn, b = -lx * sn + lz * cs; lx = a; lz = b; }
    const px = clamp(lx, -c.hx, c.hx), pz = clamp(lz, -c.hz, c.hz);
    dx = lx - px; dz = lz - pz;
    let l = Math.hypot(dx, dz);
    if (l < 1e-4) {
        // inside: out through the nearest face
        const ox = c.hx - Math.abs(lx), oz = c.hz - Math.abs(lz);
        if (ox < oz) { dx = Math.sign(lx) || 1; dz = 0; } else { dx = 0; dz = Math.sign(lz) || 1; }
        l = -Math.min(ox, oz);
    } else { dx /= l; dz /= l; }
    _hit.d = l;
    // back to the world's frame
    _hit.nx = dx * cs - dz * sn; _hit.nz = dx * sn + dz * cs;
    return true;
}

void _r; void _qi;
