// Car physics: a rigid body on four ray-cast springs. Each tyre makes grip from its slip
// (a Pacejka-like curve) inside a friction circle that shrinks with the load on it, so
// weight transfer, under- and oversteer, power slides and handbrake drifts come out of
// the sums, not out of scripts. An engine with a torque curve drives an automatic
// gearbox. Crashes dent the body where they happen.

import * as THREE from 'three';
import { buildCarGeometry, buildWheelGeometry, SPECS, modelName, bonnetCamera } from './carmodels.js';
import { carMaterial, setFinish, addHit, clearHits } from './carmaterial.js';
import { buildWheel, buildSuspension } from './wheels.js';
import { PROFILES } from './carprofiles.js';
import { obbVs } from '../world/collision.js';
import { clamp } from '../core/rng.js';
import { surfaceAt, SURFACE } from './realperf.js';
import { attachParts, updateParts, dentParts, repairParts } from './carparts.js';
import { metaOf } from './vehiclemeta.js';
import { crumple, crumpleSoon, repairCrumple } from './crumple.js';
import { animLod, REACH } from '../core/animlod.js';      // (round 16: animation level of detail by distance)
import { MINI } from '../core/edition.js';
import { fitGround, newFit, PROBE_NX, PROBE_NZ } from './groundfit.js';
import { weldOf } from './carpack.js';
import { buildSpec, tabAt, cleanBuild, voiceFor } from './carbuild.js';

const G = 9.81;
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
const _q = new THREE.Quaternion(), _m3 = new THREE.Matrix3(), _n = new THREE.Vector3();
const _up = new THREE.Vector3(), _fw = new THREE.Vector3(), _rt = new THREE.Vector3();
const contact = { nx: 0, nz: 0, depth: 0, px: 0, pz: 0 };
const _comps = new Float64Array(4), _roll = new Float64Array(2);
// (round 28) per-wheel scratch for the tyre pass: friction available, side force, drive and brake demand
const _mu = new Float64Array(4), _fy = new Float64Array(4), _gx = new Float64Array(4), _dr = new Float64Array(4);

// The side force of a tyre against its slip angle (a Pacejka "magic formula" with C = 1.35): it rises
// steeply, peaks at the slip angle `peak` (radians; about 0.1 for a sports tyre, 0.15 for a truck's)
// and falls to 85 percent of the peak in a full slide.
function tyreCurve(slip, peak = 0.12) { return Math.sin(1.35 * Math.atan(2.32 / peak * slip)); }
// The tyre's friction falls a little as the load on it rises (load sensitivity): a car that leans
// onto its outside wheels has less grip in all than the same weight spread evenly.
function loadMu(load, load0) { return clamp(1 - 0.1 * (load / Math.max(1, load0) - 1), 0.78, 1.12); }

// the body of a model at a level of detail (kept by the generator: carbody.js)
export function carGeometry(kind, lod = 0) { return buildCarGeometry(kind, lod); }

export const DEFAULT_TUNE = { engine: 0, turbo: 0, super: 0, armour: 0, brakes: 0, tyres: 0, suspension: 0 };

// Cars dented since their normals were last smoothed (Car.dent): done once a frame, by the
// game's frame or the car's own syncVisual, whichever comes first.
// `most`: how many cars a call does (the game's frame: two, the car the player is in first, so a
// pile-up's normals are spread over a few frames; a car's own syncVisual, where no game
// calls this: all of them).
const dented = [];
let AIRBAG_GEO = null, AIRBAG_MAT = null;
let pumped = false;
export function flushDents(most = Infinity, first = null) {
    if (most !== Infinity) pumped = true;
    if (first && first._dented && dented[0] !== first) { const i = dented.indexOf(first); if (i > 0) { dented.splice(i, 1); dented.unshift(first); } }
    let n = 0;
    while (dented.length && n < most) { const c = dented.shift(); c._dented = false; c.smoothNormals(); n++; }
    return n;
}

export class Car {
    // opts: { paint, finish, rim, rimColor, tint, tune, physical, owned }
    constructor(world, kind, opts = {}) {
        this.world = world;
        this.kind = kind;
        this.type = 'car';
        this.lodI = undefined;      // (round 23: the animation schedule's number, core/animlod.js, made here so every car keeps one shape)
        this.opts = opts;
        const model = carGeometry(kind);
        this.model = model;
        this.spec = { ...SPECS[kind] };
        this.name = modelName(kind);
        this.meta = metaOf(kind);       // year, manufacturer, tier, securityLevel (vehiclemeta.js)
        this.tune = { ...DEFAULT_TUNE, ...(opts.tune || {}) };
        this.build = opts.build ? cleanBuild(opts.build) : null;      // (round 30: the garage's build, carbuild.js)
        this.look = opts.look || null;
        this.applyTune();
        // ---------- visual
        this.group = new THREE.Group();
        this.profile = PROFILES[kind] || null;
        this.points = model.points || null;      // where the handles, locks, column, ignition ... are (carcabin.js)
        // wear: 0..1 each. Dirt builds up as the car is driven and washes off in rain, dust
        // gathers off the road, rust comes with age; the paint shader shows them.
        const age = this.profile ? this.profile.year : 2018;
        this.dirt = opts.dirt ?? 0.06; this.dust = opts.dust ?? 0; this.rust = opts.rust ?? (age < 1975 ? 0.12 : age < 1992 ? 0.22 : age < 2004 ? 0.08 : 0);
        this.plate = opts.plate ?? Math.floor(Math.random() * 32);
        this.fuel = opts.fuel ?? 0.4 + Math.random() * 0.55;
        this.material = carMaterial({ physical: !!opts.physical, wear: opts.wear !== false });
        setFinish(this.material, opts.finish || (this.profile && this.profile.finish) || 'metallic', opts.paint ?? 0xb0121a);
        this.material.userData.uTint.value = opts.tint ?? 0.25;
        this.bodyGeo = model.geometry.clone();
        this.basePos = Float32Array.from(this.bodyGeo.attributes.position.array);
        this.body = new THREE.Mesh(this.bodyGeo, this.material);
        this.body.castShadow = true; this.body.receiveShadow = true;
        this.cg = SPECS[kind].cgH;      // (the body hangs this far under the centre of mass; a garage ride height lengthens the springs instead)
        this.body.position.y = -this.cg;
        { const b = bonnetCamera(kind); this.camSeat = { x: b.x, y: b.y - this.cg, z: b.z }; }
        this.group.add(this.body);
        this.wheelMeshes = [];
        this.setRims(opts.rim || (this.profile && this.profile.rim) || 'five', opts.rimColor ?? (this.profile && this.profile.rimColor) ?? 0xc8ccd0);
        // ---------- physics
        const S = this.spec;
        this.pos = new THREE.Vector3();
        this.quat = new THREE.Quaternion();
        this.vel = new THREE.Vector3();
        this.angVel = new THREE.Vector3();
        this.prevPos = new THREE.Vector3();
        this.prevQuat = new THREE.Quaternion();
        this.hl = S.L / 2; this.hw = S.W / 2;
        this.wheels = model.wheels.map((w) => ({
            ...w, comp: 0, prevComp: 0, spin: 0, omega: 0, steer: 0, grounded: false, load: 0, slipLat: 0, slipLong: 0, skid: 0,
        }));
        this.controls = { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
        this.steerAngle = 0;
        this.gear = 1;
        this.rpm = S.idle;
        this.shiftTimer = 0;
        this.reverseTimer = 0;
        this.damage = 0;
        this.lightsOn = false;
        this.siren = false;
        this.airTime = 0;
        this.skidAmount = 0;
        this.groundedCount = 0;
        this.horn = false;
        this.inWater = 0;
        this.driver = null;
        this.owned = !!opts.owned;
        this.speedKmh = 0;
        this.collisionCooldown = 0;
        this.lastImpact = 0;
        attachParts(this);      // doors, bonnet, boot, bumpers, mirrors, glass (carparts.js)
    }

    applyTune() {
        // (round 30) a garage build (vehicles/carbuild.js: an engine from the engine designer, gearbox, suspension,
        // tyres, aero, weight ...) gives the numbers to start from; the old upgrade stages go on top of them (an
        // engine of the designer replaces the engine, turbo and supercharger stages)
        let S = SPECS[this.kind];
        const t = this.tune;
        if (this.build) {
            const r = buildSpec(this.kind, S, this.build, this.look || null);
            S = r.spec; this.buildInfo = r.info;
            this.spec = { ...S };
        } else if (this.buildInfo) { this.buildInfo = null; this.spec = { ...S }; }
        const eng = this.build && this.build.engine && !this.build.engine.stock;
        const powerK = eng ? 1 : 1 + 0.12 * t.engine + 0.15 * t.turbo + 0.13 * t.super;
        this.spec.power = S.power * powerK;
        this.spec.torque = S.torque * (eng ? 1 : 1 + 0.1 * t.engine + 0.18 * t.turbo + 0.15 * t.super);
        this.spec.mass = S.mass * (1 + 0.06 * t.armour);
        this.spec.brake = S.brake * (1 + 0.12 * t.brakes);
        this.spec.grip = S.grip * (1 + 0.06 * t.tyres);
        this.spec.stiff = (1 + 0.15 * t.suspension) * (S.stiffK || 1);
        this.armour = 1 + 0.6 * t.armour;
        this.turboWhine = t.turbo; this.superWhine = t.super;
        // (round 30) a designed engine sounds like what it is: its kind, its cylinders or rotors, its turbos and blowers
        if (eng && this.buildInfo && this.buildInfo.engine) {
            const snd = this.buildInfo.engine.sound;
            this.engine = voiceFor(snd, this.build.engine); this.engineCyl = snd.type === 'rotary' ? snd.cyl * 2 : snd.cyl || 0; this._engineByBuild = true;
            this.turboWhine = Math.min(3, snd.turbos || 0); this.superWhine = Math.min(2, snd.blowers || 0);
        } else if (this._engineByBuild) { this.engine = undefined; this.engineCyl = 0; this._engineByBuild = false; }
        const m = this.spec.mass;
        this.mass = m;
        this.inertia = new THREE.Vector3(
            (m / 12) * (S.H * S.H * 0.5 + S.L * S.L) * 0.9,
            (m / 12) * (S.W * S.W + S.L * S.L) * 1.05,
            (m / 12) * (S.W * S.W + S.H * S.H * 0.5) * 1.1,
        );
        const corner = m / 4;
        const f = (this.kind === 'super' ? 2.0 : this.kind === 'van' || this.kind === 'pickup' ? 1.35 : 1.6) * (this.spec.stiff || 1);
        this.k = corner * (2 * Math.PI * f) ** 2;
        this.c = 2 * (this.spec.damp || 0.42) * Math.sqrt(this.k * corner);
        this.restComp = (m * G / 4) / this.k;
        // (round 28) the weight is not shared evenly between the axles (realperf.js: a front-engined car carries
        // 55 to 64 percent on its front wheels, a 911 38). The centre of mass sits cgZ ahead of the point midway
        // between the axles; each axle's springs are as stiff as its load needs to sit at the same height.
        const fr = clamp(S.front ?? 0.5, 0.3, 0.7);
        const wb = Math.abs(((this.model && this.model.wheels && this.model.wheels[0]) ? this.model.wheels[0].z - this.model.wheels[2].z : S.L * 0.6));
        this.cgZ = wb * (fr - 0.5);
        // (indexed by the pair of wheels: wheels 0 and 1 are one axle, 2 and 3 the other; fa is the front pair's index)
        const fa = this.model && this.model.wheels && this.model.wheels[0] && !this.model.wheels[0].front ? 1 : 0;
        this.fa = fa;
        const sh = fa === 0 ? [fr, 1 - fr] : [1 - fr, fr];
        this.kA = [this.k * sh[0] * 2, this.k * sh[1] * 2];
        this.cA = [this.c * Math.sqrt(sh[0] * 2), this.c * Math.sqrt(sh[1] * 2)];
        this.load0 = [m * G * sh[0] / 2, m * G * sh[1] / 2];
        // anti-roll bars: a front-heavy car runs the stiffer bar at the front (it understeers), a rear-engined one at the back
        const arbF = 0.6 * (1 + 0.8 * (fr - 0.5)), arbR = 0.6 * (0.8 - 0.8 * (fr - 0.5));
        this.arb = fa === 0 ? [arbF, arbR] : [arbR, arbF];
        if (this.spec.arbK) { this.arb[fa] *= this.spec.arbK[0]; this.arb[1 - fa] *= this.spec.arbK[1]; }      // (round 30: the garage's anti-roll bars)
        this.travel = 0.22;
        this.rl = this.spec.cgH - this.spec.wr + this.restComp;
    }

    setRims(rim, color) {
        for (const w of this.wheelMeshes) { this.group.remove(w.pivot); if (w.sus) this.group.remove(w.sus); }
        for (const w of this.extraWheelMeshes || []) this.group.remove(w.pivot);
        this.wheelMeshes = []; this.extraWheelMeshes = [];
        this.rim = rim; this.rimColor = color;
        const mat = this.wheelMat || (this.wheelMat = carMaterial({ wear: this.opts.wear !== false }));
        setFinish(this.wheelMat, 'metallic', 0xffffff);
        const P = this.profile, drive = this.spec.drive;
        const wheel = (w) => {
            const pivot = new THREE.Group();
            const spin = new THREE.Group();
            const mesh = new THREE.Mesh(buildWheel(w.r, w.w, rim, color), mat);
            mesh.castShadow = true;
            if (!w.left) mesh.scale.x = -1;
            spin.add(mesh);
            pivot.add(spin);
            this.group.add(pivot);
            return { pivot, spin, mesh };
        };
        for (const w of this.model.wheels) {
            const wm = wheel(w);
            // what holds it: arms, spring, shafts (it swings about the hub as the wheel rises and falls)
            if (this.model.lod === 0 && !this.opts.plain) {
                const driven = drive === 'A' || (drive === 'F' ? w.front : !w.front);
                const sus = new THREE.Mesh(buildSuspension(w.r, w.w, { front: w.front, driven, beam: !w.front && !!(P && (P.style === 'truck' || P.style === 'bus' || P.style === 'pickup' || P.duals)), reach: Math.min(0.5, Math.abs(w.x) - 0.2) }), mat);
                if (!w.left) sus.scale.x = -1;
                this.group.add(sus);
                wm.sus = sus;
            }
            this.wheelMeshes.push(wm);
        }
        // twin rear wheels and further axles: there to be seen, they follow the wheel they stand beside
        for (const w of this.model.extraWheels || []) {
            const wm = wheel(w);
            wm.def = w;
            this.extraWheelMeshes.push(wm);
        }
    }

    // Where a car put down at (x, z) goes: on the ground as it is under the four wheels, tilted to it (groundfit.js), not level
    // at one height (on a slope that put the downhill tyres in the road and the uphill ones in the air). y is the height the
    // caller knows the ground to be (a spawn on a pier or in a garage gives its own); a y well above the ground under the car
    // (dropped from the air) is kept, and the car is level. Fills this.pose { y, qx, qy, qz, qw } (the origin of the car on
    // the ground midway between the axles, its orientation).
    groundPose(x, y, z, yaw) {
        const pose = this.pose || (this.pose = newFit());
        const W = this.model.wheels;
        let hl = 1.4, hw = 0.8;
        if (W && W.length >= 4) { hl = Math.abs(W[2].z - W[0].z) / 2; hw = Math.abs(W[0].x); }
        if (this.world.groundAt && hl > 0.3) {
            fitGround(this.world, hl, hw, x, z, yaw, y, pose, 1, Math.max(0.12, this.spec.bottom * 0.75));
            if (Math.abs(pose.y - y) < 0.75) return pose;
        }
        pose.y = y; pose.sp = 0; pose.sr = 0;
        const h = yaw / 2; pose.qx = 0; pose.qy = Math.sin(h); pose.qz = 0; pose.qw = Math.cos(h);
        return pose;
    }

    place(x, y, z, yaw) {
        const P = this.groundPose(x, y, z, yaw);
        this.quat.set(P.qx, P.qy, P.qz, P.qw);
        _up.set(0, 1, 0).applyQuaternion(this.quat);
        this.pos.set(x + _up.x * (this.cg + 0.05), P.y + _up.y * (this.cg + 0.05), z + _up.z * (this.cg + 0.05));
        this.vel.set(0, 0, 0); this.angVel.set(0, 0, 0);
        this.prevPos.copy(this.pos); this.prevQuat.copy(this.quat);
        for (const w of this.wheels) { w.comp = this.restComp; w.prevComp = this.restComp; }
        for (const wm of this.wheelMeshes) wm.lift = undefined;      // (the lifts of the wheels and the body onto the surface start again, Car.groundWheels, groundBody)
        this._gbLift = undefined; this._gbStamp = undefined;
        this.gear = 1;
        this.syncVisual(1);
    }

    get speed() { return this.vel.length(); }
    forward(out) { return out.set(0, 0, 1).applyQuaternion(this.quat); }
    get yaw() { const f = this.forward(_v4); return Math.atan2(f.x, f.z); }
    forwardSpeed() { return this.vel.dot(this.forward(_v4)); }

    gearLabel() { return this.gear < 0 ? 'R' : this.gear === 0 ? 'N' : String(this.gear); }

    // ------------------------------------------------------------------ step
    step(dt) {
        const S = this.spec, world = this.world;
        this.prevPos.copy(this.pos); this.prevQuat.copy(this.quat);
        this.collisionCooldown = Math.max(0, this.collisionCooldown - dt);
        const up = _up.set(0, 1, 0).applyQuaternion(this.quat);
        const fw = _fw.set(0, 0, 1).applyQuaternion(this.quat);
        const rt = _rt.set(1, 0, 0).applyQuaternion(this.quat);   // +x local = left
        const m = this.mass;
        const F = _v1.set(0, -m * G, 0);
        const T = _v2.set(0, 0, 0);
        const ctl = this.controls;
        const vF = this.vel.dot(fw);
        const speed = this.vel.length();
        // steering: less lock at speed, eased, with a little automatic counter-steer
        const lock = 0.62 / (1 + Math.abs(vF) / 14);
        let target = -ctl.steer * lock;     // steer right (+1) turns towards -x (the right)
        const lat = this.vel.dot(rt);
        if (Math.abs(vF) > 3) {
            const beta = Math.atan2(lat, Math.abs(vF));
            target += clamp(beta * 0.55, -0.25, 0.25) * (1 - Math.abs(ctl.steer) * 0.6) * Math.sign(vF);
        }
        const rate = 3.2 + Math.abs(ctl.steer) * 1.5;
        this.steerAngle += clamp(target - this.steerAngle, -rate * dt, rate * dt);
        // gearbox and engine
        this.updateDrivetrain(dt, vF);
        const driveTotal = this.driveForce;
        const brakeIn = this.gear < 0 ? ctl.throttle : ctl.brake;
        const brakeTotal = brakeIn * m * G * 1.05 * S.brake;
        // (round 28) the centre of mass, cgZ ahead of the origin: forces turn the car about it
        const cgx = this.pos.x + fw.x * this.cgZ, cgy = this.pos.y + fw.y * this.cgZ, cgz = this.pos.z + fw.z * this.cgZ;
        let grounded = 0;
        let skid = 0;
        const comps = _comps; comps.fill(0);      // (scratch: no arrays made in a physics step)
        for (let i = 0; i < 4; i++) {
            const w = this.wheels[i];
            // attachment point (top of the strut) at the body's centre height
            const P = _v3.set(w.x, 0, w.z).applyQuaternion(this.quat).add(this.pos);
            const gy = world.groundAt(P.x, P.z, P.y);
            const downY = -up.y;
            const s = (P.y - gy) / Math.max(0.35, -downY);
            let comp = this.rl + S.wr - s - (w.flat ? 0.07 : 0);
            w.prevComp = w.comp;
            if (comp <= 0) { w.grounded = false; w.comp = 0; w.load = 0; comps[i] = 0; w.omega *= 0.995; continue; }
            if (comp > this.travel + this.restComp + 0.05) comp = this.travel + this.restComp + 0.05;
            w.grounded = true; grounded++;
            w.comp = comp; comps[i] = comp;
        }
        // anti-roll bars
        const roll = _roll; roll[0] = this.kA[0] * this.arb[0] * (comps[0] - comps[1]); roll[1] = this.kA[1] * this.arb[1] * (comps[2] - comps[3]);
        // (round 28) first the loads on the four tyres, and what each can grip with: the differential shares the
        // engine's torque between the two wheels of an axle by what they can take (vehicles/car.js axleDrive)
        for (let i = 0; i < 4; i++) {
            const w = this.wheels[i];
            if (!w.grounded) { _mu[i] = 0; continue; }
            const axle = i < 2 ? 0 : 1, sgn = i % 2 === 0 ? 1 : -1;
            const vComp = (w.comp - w.prevComp) / dt;
            let Fs = this.kA[axle] * w.comp + this.cA[axle] * vComp;
            Fs += roll[axle] * sgn * 0.5;
            if (w.comp > this.restComp + this.travel) Fs += (w.comp - this.restComp - this.travel) * this.kA[axle] * 8;
            if (Fs < 0) Fs = 0;
            w.load = Fs;
        }
        this.axleDrive(driveTotal, ctl);
        for (let i = 0; i < 4; i++) {
            const w = this.wheels[i];
            if (!w.grounded) continue;
            const P = _v3.set(w.x, 0, w.z).applyQuaternion(this.quat).add(this.pos);
            const Fs = w.load;
            // spring along body up at the strut
            const rx = P.x - cgx, ry = P.y - cgy, rz = P.z - cgz;
            const fx = up.x * Fs, fy = up.y * Fs, fz = up.z * Fs;
            F.x += fx; F.y += fy; F.z += fz;
            T.x += ry * fz - rz * fy; T.y += rz * fx - rx * fz; T.z += rx * fy - ry * fx;
            // tyre frame on the ground plane
            const n = world.normalAt(P.x, P.z, _n, P.y);
            const st = (w.front ? this.steerAngle : 0) + (w.toe || 0);       // (toe: a wheel knocked out of line by a crash, crumple.js)
            const cs = Math.cos(st), sn = Math.sin(st);
            let tfx = fw.x * cs + rt.x * sn, tfy = fw.y * cs + rt.y * sn, tfz = fw.z * cs + rt.z * sn;
            const dn = tfx * n.x + tfy * n.y + tfz * n.z;
            tfx -= n.x * dn; tfy -= n.y * dn; tfz -= n.z * dn;
            const tl = Math.hypot(tfx, tfy, tfz) || 1; tfx /= tl; tfy /= tl; tfz /= tl;
            // side = n x f (points left)
            const sx = n.y * tfz - n.z * tfy, sy = n.z * tfx - n.x * tfz, sz = n.x * tfy - n.y * tfx;
            const cx = P.x - up.x * (this.rl + S.wr - w.comp), cy = P.y - up.y * (this.rl + S.wr - w.comp), cz = P.z - up.z * (this.rl + S.wr - w.comp);
            const qx = cx - cgx, qy = cy - cgy, qz = cz - cgz;
            // contact velocity
            const vx = this.vel.x + this.angVel.y * qz - this.angVel.z * qy;
            const vy = this.vel.y + this.angVel.z * qx - this.angVel.x * qz;
            const vz = this.vel.z + this.angVel.x * qy - this.angVel.y * qx;
            const vLong = vx * tfx + vy * tfy + vz * tfz;
            const vLat = vx * sx + vy * sy + vz * sz;
            const surf = this.surfaceGrip(cx, cz);
            const mu = 1.05 * S.grip * surf * (w.flat ? 0.5 : 1) * loadMu(Fs, this.load0[i < 2 ? 0 : 1]);
            const muF = mu * Fs;                  // the most this tyre can push with, in any direction
            const rear = !w.front;
            const hand = rear && ctl.handbrake > 0.5;
            const driven = _dr[i] !== 0 || S.drive === 'A' || (S.drive === 'F' ? w.front : rear);
            // brakes: front-biased to match the weight that comes onto the front wheels as the car slows
            const bshare = w.front ? clamp((S.front ?? 0.55) + 0.12, 0.55, 0.78) : 1 - clamp((S.front ?? 0.55) + 0.12, 0.55, 0.78);
            let fb = brakeTotal > 0 ? brakeTotal * bshare / 2 : 0;
            // a wheel is locked (sliding) when the handbrake holds it, or the brakes ask more than the tyre has and
            // there is no ABS to let them off; a locked tyre slides at 80 percent of its grip and does not steer
            const vPl = Math.hypot(vLong, vLat);
            const locked = vPl > 1.5 && (hand || (!S.abs && fb > muF * 1.02));
            const slipA = Math.atan2(vLat, Math.max(Math.abs(vLong), 0.5));
            let Fx = 0, Fy, slide = 0;
            if (locked) {
                const k = 0.8 * muF / vPl;
                Fx = -vLong * k; Fy = -vLat * k; slide = 1;
            } else {
                // lateral: the slip-angle curve
                Fy = -muF * tyreCurve(slipA, (S.slipPeak || 0.12) * (w.flat ? 1.8 : 1));
                const lowSpeed = 1 - Math.min(1, Math.abs(vLong) / 4);
                if (lowSpeed > 0) {
                    const Fstop = -vLat * (m / 4) / dt * 0.5;
                    Fy = Fy * (1 - lowSpeed) + clamp(Fstop, -muF, muF) * lowSpeed;
                }
                // longitudinal: drive (from the differential), brakes (ABS holds them just under the limit), rolling resistance
                Fx = _gx[i];
                if (fb > 0) {
                    const room = Math.sqrt(Math.max(0, muF * muF - Fy * Fy * 0.5));
                    if (S.abs && fb > room) { fb = room * 0.97; slide = 0.15; }
                    Fx -= Math.sign(vLong) * Math.min(fb, Math.abs(vLong) * (m / 4) / dt);
                }
                Fx -= (S.crr || 0.012) * (w.flat ? 8 : 1) * (this.surfRR || 1) * Fs * clamp(vLong / 0.5, -1, 1);
                // the friction circle: no tyre pushes harder than its grip, whatever it is asked
                // (driving, a tyre pulls about a tenth harder than it slides sideways: the friction "circle" is an ellipse)
                const ex = Fx * vLong > 0 || Math.abs(vLong) < 1 ? 1.1 : 1;
                const tot = Math.hypot(Fx / ex, Fy);
                if (tot > muF) {
                    const k = muF / tot;
                    slide = Math.max(slide, 1 - k);
                    // a tyre past its limit slides: it keeps 85 to 90 percent (wheelspin without traction control)
                    const kk = _dr[i] > 1 && !S.tc ? k * 0.88 : k;
                    Fx *= kk; Fy *= kk;
                }
            }
            const latSlide = Math.abs(slipA) > 0.2 && Math.abs(vLong) > 4 ? Math.min(1, (Math.abs(slipA) - 0.2) * 3) : 0;
            w.skid = Math.max(latSlide, _dr[i] > 1 && Math.abs(vLong) < 25 ? Math.min(1, slide * 2 + 0.3) : 0, locked ? 0.9 : 0);
            skid = Math.max(skid, w.skid);
            w.slipLat = slipA; w.slipLong = slide; w.fy = Fy; w.surf = surf;
            const fxw = tfx * Fx + sx * Fy, fyw = tfy * Fx + sy * Fy, fzw = tfz * Fx + sz * Fy;
            F.x += fxw; F.y += fyw; F.z += fzw;
            T.x += qy * fzw - qz * fyw; T.y += qz * fxw - qx * fzw; T.z += qx * fyw - qy * fxw;
            // wheel spin for the picture
            const spinBoost = driven && w.skid > 0.3 && !locked ? 8 * w.skid : 0;
            w.omega = locked ? w.omega * 0.6 : vLong / S.wr + spinBoost * Math.sign(this.gear || 1);
            w.steer = st;
        }
        this.groundedCount = grounded;
        this.skidAmount = skid;
        // aerodynamics
        const cd = S.drag || 0.8;
        F.x -= cd * speed * this.vel.x; F.y -= cd * speed * this.vel.y; F.z -= cd * speed * this.vel.z;
        const down = (S.downforce ?? 0.3) * speed * speed;
        if (grounded) { F.x -= up.x * down; F.y -= up.y * down; F.z -= up.z * down; }
        // arcade help: drift control and air stability
        if (grounded >= 2) {
            // (round 28: half what it was; a car with stability control gets a little more of it)
            if (ctl.handbrake > 0.5 || this.skidAmount > 0.4) T.addScaledVector(up, -ctl.steer * m * (S.esc ? 1.3 : 1.0) * Math.min(1, Math.abs(vF) / 10));
            // gentle yaw damping
            T.addScaledVector(up, -this.angVel.dot(up) * m * 0.35);
        } else {
            // in the air: level out slowly so jumps land on the wheels
            const tilt = _v3.set(0, 1, 0).cross(up);
            // (round 28: a third of what it was: a car that leaves the ground rolling keeps rolling, and lands as it will)
            T.addScaledVector(tilt, -m * 3);
            T.addScaledVector(this.angVel, -m * 0.4);
            this.airTime += dt;
        }
        if (grounded >= 3) this.airTime = 0;
        // water
        const wl = world.waterLevelAt(this.pos.x, this.pos.z);
        // (round 28) a car in water floats for a while on the air in its cabin, nose down (the engine is the heavy
        // end), and sinks as the water comes in: about a minute sealed, much sooner with broken glass or damage.
        const sub = clamp((wl - (this.pos.y - this.cg)) / S.H, 0, 1);
        if (sub > 0) {
            this.inWater += dt;
            this.flood = Math.min(1, (this.flood || 0) + dt / (60 / (1 + 2.5 * Math.min(1, this.damage))) * (0.3 + sub));
            const vol = S.L * S.W * S.H * 0.72;            // the body's outside volume, less what is not closed in
            const solid = m / 2600;                         // the steel, glass, engine: what does not take water
            const air = Math.max(0, vol - solid) * (1 - this.flood * 0.92);
            F.y += 1000 * G * (solid + air) * sub;
            F.addScaledVector(this.vel, -m * 1.6 * sub);
            T.addScaledVector(this.angVel, -m * 2 * sub);
        } else { this.inWater = 0; this.flood = Math.max(0, (this.flood || 0) - dt / 20); }
        // integrate
        this.vel.addScaledVector(F, dt / m);
        // world inverse inertia: R diag(1/I) R^T
        const lt = _v3.copy(T).applyQuaternion(_q.copy(this.quat).invert());
        lt.x /= this.inertia.x; lt.y /= this.inertia.y; lt.z /= this.inertia.z;
        lt.applyQuaternion(this.quat);
        this.angVel.addScaledVector(lt, dt);
        // low speed parking: stop creeping
        if (speed < 0.25 && ctl.throttle < 0.05 && grounded >= 3 && this.gear >= 0) {
            this.vel.multiplyScalar(0.9);
            this.angVel.multiplyScalar(0.9);
        }
        if (this.angVel.lengthSq() > 400) this.angVel.setLength(20);
        this.pos.addScaledVector(this.vel, dt);
        // (the origin turns about the centre of mass: v_origin = v_cg + w x (origin - cg))
        if (this.cgZ) { _v3.copy(this.angVel).cross(fw).multiplyScalar(-this.cgZ * dt); this.pos.add(_v3); }
        const wlen = this.angVel.length();
        if (wlen > 1e-6) {
            _q.setFromAxisAngle(_v3.copy(this.angVel).divideScalar(wlen), wlen * dt);
            this.quat.premultiply(_q).normalize();
        }
        this.bodyGround(dt);
        this.collideStatic(dt);
        this.speedKmh = speed * 3.6;
    }

    // (round 28) The differential: the engine's push (newtons at the tyres, driveTotal) shared between the axles
    // (all-wheel drive 40:60 front to rear) and between the two wheels of each axle. An open differential gives
    // both wheels the same torque, so the axle can use no more than twice what the wheel with less grip can take
    // (one wheel on ice, or lifted in a hard corner, and the car goes nowhere). A limited-slip one lets the
    // gripping wheel take up to S.lsd times as much. Traction control cuts the engine to what the tyres can
    // use; without it the wheel with less grip spins (it pushes with 88 percent of its grip, and smokes).
    // Fills _gx (drive force per wheel) and _dr (0 not driven, 1 driven, 2 spinning).
    axleDrive(D, ctl) {
        const S = this.spec;
        _gx.fill(0); _dr.fill(0);
        if (D === 0) return;
        const sF = S.drive === 'A' ? 0.4 : S.drive === 'F' ? 1 : 0;       // the front axle's share
        for (let a = 0; a < 2; a++) {
            const share = (a === this.fa) ? sF : 1 - sF;
            if (!share) continue;
            const i = a * 2, j = i + 1, Da = D * share, half = Math.abs(Da) / 2, sg = Math.sign(Da);
            const gi = this.wheelAvail(i, a), gj = this.wheelAvail(j, a);
            _dr[i] = _dr[j] = 1;
            const lo = Math.min(gi, gj), loK = gi <= gj ? i : j, hiK = loK === i ? j : i, hiG = Math.max(gi, gj);
            if (half <= lo) { _gx[i] = _gx[j] = sg * half; continue; }
            const tbr = S.lsd || 1;
            if (S.tc && !(ctl && ctl.handbrake > 0.5)) {
                // traction control: no more than the pair can take without the weaker wheel spinning
                _gx[loK] = sg * lo; _gx[hiK] = sg * Math.min(half * 2 - lo, lo * tbr, hiG);
            } else {
                const lf = lo * 0.88;
                _gx[loK] = sg * lo * 1.2; _dr[loK] = 2;          // (asks more than it has: the friction circle cuts it, the wheel spins)
                const hf = Math.min(half * 2 - lf, lf * tbr);
                _gx[hiK] = sg * hf; if (hf > hiG) _dr[hiK] = 2;
            }
        }
    }
    // what wheel k (of the pair a) can push with lengthways, after what its last side force took
    wheelAvail(k, a) {
        const w = this.wheels[k];
        if (!w.grounded) return 0;
        const muF = 1.1 * 1.05 * this.spec.grip * (w.surf ?? 1) * (w.flat ? 0.5 : 1) * loadMu(w.load, this.load0[a]) * w.load, fy = w.fy || 0;
        return Math.sqrt(Math.max(0, muF * muF - fy * fy * 0.6));
    }

    surfaceGrip(x, z) {
        // wet roads and sand cost grip
        // (wet, snow, ice and hail together when the weather knows them: world/weather/weather.js)
        const wx = this.world.weather, wet = wx ? wx.wet : 0;
        let g = wx && wx.gripK !== undefined ? wx.gripK : 1 - wet * 0.22;
        // (round 28) what the tyre stands on: road, dirt, grass or sand (realperf.js surfaceAt), and how much an
        // off-road car's tyres keep of their grip there; soft ground also drags (this.surfRR)
        const kind = this.world.plan && this.world.plan.nearestRoad ? surfaceAt(this.world, x, z) : 'road';
        const sf = SURFACE[kind] || SURFACE.road;
        const off = this.spec.drive === 'A' && (this.profile ? this.profile.style === 'suv' || this.profile.style === 'pickup' : this.kind === 'suv' || this.kind === 'pickup');
        this.surface = kind; this.surfRR = sf.rr;
        // (wet grass and mud are worse than dry, wet sand a little firmer)
        if (kind !== 'road') g = kind === 'sand' ? 1 : 1 - wet * 0.35;
        // (round 30: slicks are poor in the wet; all-terrain tyres keep more grip off the road)
        if (wet > 0.05 && this.spec.wetK && this.spec.wetK < 1) g *= 1 - wet * (1 - this.spec.wetK);
        return g * (off || (kind !== 'road' && this.spec.offK > 1) ? sf.gripOff * (this.spec.offK > 1 && !off ? 0.85 : 1) : sf.grip);
    }

    updateDrivetrain(dt, vF) {
        const S = this.spec, ctl = this.controls;
        const gears = S.gears;
        const wheelRpm = Math.abs(vF) / S.wr * 60 / (2 * Math.PI);
        // reverse when stopped and the brake is held
        if (this.gear >= 0 && Math.abs(vF) < 0.8 && ctl.brake > 0.5 && ctl.throttle < 0.1) {
            this.reverseTimer += dt;
            if (this.reverseTimer > 0.3) { this.gear = -1; this.reverseTimer = 0; }
        } else if (this.gear < 0 && Math.abs(vF) < 0.8 && ctl.throttle > 0.5 && ctl.brake < 0.1) {
            this.reverseTimer += dt;
            if (this.reverseTimer > 0.15) { this.gear = 1; this.reverseTimer = 0; }
        } else this.reverseTimer = 0;
        if (this.gear === 0) this.gear = 1;
        const ratio = this.gear < 0 ? 3.3 : gears[this.gear - 1];
        let rpm = wheelRpm * ratio * S.final;
        const throttle = this.gear < 0 ? ctl.brake : ctl.throttle;
        if (this.skidAmount > 0.3 && throttle > 0.5) rpm = Math.max(rpm, S.redline * (0.55 + 0.35 * this.skidAmount));
        // (round 28) pulling away the clutch slips (or the torque converter does) and holds the engine near the
        // middle of its range until the wheels catch up; electric motors need none of it
        const launch = S.curve === 'e' ? 0 : this.gear <= 1 ? Math.min(S.redline * (S.curve === 'd' ? 0.36 : 0.42), 3600) * throttle : 0;
        rpm = Math.max(S.idle + throttle * 1200 * (wheelRpm < 50 ? 1 : 0), launch, rpm);
        // shifting
        this.shiftTimer = Math.max(0, this.shiftTimer - dt);
        if (this.gear > 0 && this.shiftTimer === 0) {
            if (rpm > S.redline * 0.93 && this.gear < gears.length) { this.gear++; this.shiftTimer = S.shift || 0.22; }
            else if (this.gear > 1) {
                const lower = wheelRpm * gears[this.gear - 2] * S.final;
                if (lower < S.redline * 0.72 && rpm < S.redline * (throttle > 0.7 ? 0.55 : 0.38)) { this.gear--; this.shiftTimer = 0.18; }
            }
        }
        this.rpm += (Math.min(rpm, S.redline * 1.02) - this.rpm) * Math.min(1, dt * 12);
        // torque curve: peak at 55 to 75 percent of the red line
        const x = this.rpm / S.redline;
        // (round 28) the torque curve by kind of engine: a turbo's is flat from low revs once it has spooled, a
        // diesel's peaks early and falls away, an electric motor's is flat (the power limit below shapes it), an
        // engine without a turbo builds to a peak high up
        const c = S.curve;
        const curve = c === 'e' ? 1
            : c === 't' ? (x < 0.18 ? 0.6 : x < 0.32 ? 0.6 + 0.4 * (x - 0.18) / 0.14 : x < 0.75 ? 1 : 1 - (x - 0.75) * 0.9)
            : c === 'd' ? (x < 0.3 ? 0.7 + 0.3 * x / 0.3 : x < 0.6 ? 1 : 1 - (x - 0.6) * 0.9)
            : x < 0.6 ? 0.72 + 0.28 * (x / 0.6) : x < 0.8 ? 1 : 1 - (x - 0.8) * 0.8;
        // (round 30) an engine of the garage's engine designer brings its own torque curve (vehicles/carbuild.js)
        const torque = S.torque * (S.tqTab ? tabAt(S.tqTab, x) : curve) * throttle * (this.rpm > S.redline ? 0 : 1);
        let force = torque * ratio * S.final * (S.eta || 0.88) / S.wr;
        // power limit
        // (round 28) an engine makes its full power only near one speed (peak-power rpm, xp of the red line) and
        // less either side of it; an electric motor holds it over its whole range
        let pk = 1;
        if (c !== 'e' && !S.tqTab) {
            const xp = clamp(S.power / S.torque * 30 / Math.PI / S.redline * 1.12, 0.6, 0.95), dx = x - xp;
            pk = clamp(1 - (dx < 0 ? 1.6 : 2.5) * dx * dx, 0.55, 1);
        }
        const pwr = S.power * pk * throttle * (S.eta || 0.88);
        if (Math.abs(vF) > 1) force = Math.min(force, pwr / Math.abs(vF));
        // a governor (or the rev limit in top gear) holds the car at its published top speed
        if (S.vmax && vF > S.vmax - 1) force *= clamp(S.vmax - vF, 0, 1);
        // (round 28) the engine's spinning parts and the wheels must be sped up with the car: through the gearing they
        // weigh like extra mass, a quarter or more of the car in first gear, a few percent in top
        if (force > 0 && this.gear !== 0) {
            const g = ratio * S.final, Ie = c === 'e' ? 0.06 : 0.03 + S.torque / 2000, Iw = 4 * 1.1 * (S.wr / 0.33) ** 3;
            force *= this.mass / (this.mass + (Ie * g * g + Iw) / (S.wr * S.wr));
        }
        if (this.shiftTimer > 0.05) force *= 0.15;
        // engine braking off throttle
        if (throttle < 0.05 && this.gear > 0) force -= Math.sign(vF) * Math.min(Math.abs(vF) * 40, this.mass * 0.6);
        if (this.damage > 1.2) force *= 0.5;
        this.driveForce = this.gear < 0 ? -force : force;
        this.load = throttle;
    }

    // Keep the body above ground if it lands on its roof or side.
    bodyGround() {
        const S = this.spec;
        let deepest = 0;
        const yb = Math.max(0.12, S.bottom * 0.75);
        // the eight corners of the body (no arrays made: this runs every physics step)
        for (let k = 0; k < 8; k++) {
            const zs = k < 4 ? -1 : 1, xs = (k & 1) ? -1 : 1, y = (k & 2) ? S.H - 0.1 : yb;
            const p = _v3.set(xs * this.hw * 0.9, y - this.cg, zs * this.hl * 0.9).applyQuaternion(this.quat).add(this.pos);
            const gy = this.world.groundAt(p.x, p.z, p.y);
            const pen = gy - p.y;
            if (pen > 0.02) {
                deepest = Math.max(deepest, pen);
                // impulse at the corner: stop sinking, add friction
                const wx = p.x, wy = p.y, wz = p.z;
                const r = p.sub(this.pos);
                const vp = _v4.copy(this.angVel).cross(r).add(this.vel);
                // landing on the roof or the belly is a crash too: the metal there is pushed away from the ground
                if (vp.y < -3 && this.collisionCooldown <= 0) { this.collisionCooldown = 0.12; this.crash(wx, wy, wz, 0, 0, -vp.y, 1); }
                if (vp.y < 0) {
                    this.vel.y -= vp.y * 0.25;
                    this.vel.x *= 0.985; this.vel.z *= 0.985;
                    const ang = _v4.set(0, -vp.y * 0.25 * this.mass, 0);
                    const tq = r.clone().cross(ang);
                    const lt = tq.applyQuaternion(_q.copy(this.quat).invert());
                    lt.x /= this.inertia.x; lt.y /= this.inertia.y; lt.z /= this.inertia.z;
                    this.angVel.add(lt.applyQuaternion(this.quat));
                    this.angVel.multiplyScalar(0.98);
                }
            }
        }
        if (deepest > 0) this.pos.y += deepest * 0.6;
    }

    collideStatic() {
        const cols = this.world.colliders;
        const f = this.forward(_v3);
        const fl = Math.hypot(f.x, f.z) || 1;
        const fx = f.x / fl, fz = f.z / fl;
        const yb = this.pos.y - this.cg, yt = yb + this.spec.H;
        const list = cols.query(this.pos.x, this.pos.z, this.hl + 2);
        for (let i = 0; i < list.length; i++) {
            const c = list[i];
            if (c.y1 < yb + 0.25 || c.y0 > yt) continue;
            if (!obbVs(c, this.pos.x, this.pos.z, fx, fz, this.hw, this.hl, contact)) continue;
            const nx = contact.nx, nz = contact.nz;
            // velocity of the contact point
            const rx = contact.px - this.pos.x, rz = contact.pz - this.pos.z;
            const vpx = this.vel.x + this.angVel.y * rz;     // (w x r) with w along y
            const vpz = this.vel.z - this.angVel.y * rx;
            const vn = vpx * nx + vpz * nz;
            if (c.parked) {
                // a parked car: it becomes a physics car and the next step's car-to-car contact takes over
                if (this.onParked && this.onParked(c.parked, this)) continue;
            }
            if (c.breakable) {
                if (-vn > c.phys.breakSpeed * 0.6 || this.speed > c.phys.breakSpeed) {
                    const share = c.phys.mass / (this.mass + c.phys.mass);
                    this.vel.x += nx * (-vn) * share; this.vel.z += nz * (-vn) * share;
                    if (this.onProp) this.onProp(c, -vn, this);
                    continue;
                }
            }
            // push out
            this.pos.x += nx * contact.depth; this.pos.z += nz * contact.depth;
            if (vn < 0) {
                const e = 0.18;
                const rn = rz * nx - rx * nz;   // (r x n).y
                const invI = 1 / this.inertia.y;
                const j = -(1 + e) * vn / (1 / this.mass + rn * rn * invI);
                this.vel.x += (j * nx) / this.mass; this.vel.z += (j * nz) / this.mass;
                this.angVel.y += rn * j * invI;
                // friction along the wall
                const tx = -nz, tz = nx;
                const vt = vpx * tx + vpz * tz;
                this.scraping = Math.abs(vt);            // sliding along it (the sound of the scrape)
                const jt = clamp(-vt / (1 / this.mass + 0.0001), -0.35 * j, 0.35 * j);
                this.vel.x += (jt * tx) / this.mass; this.vel.z += (jt * tz) / this.mass;
                const impact = -vn;
                if (impact > 2.5 && this.collisionCooldown <= 0) {
                    this.collisionCooldown = 0.12;
                    this.crash(contact.px, (yb + yt) / 2, contact.pz, nx, nz, impact);
                }
            }
        }
    }

    // The damage a save holds, put back on a new body: the number (which slows the car)
    // and dents to match it at the front, the back and the sides (the same places each
    // time), so that a car that drives as damaged also looks it.
    applySavedDamage(v) {
        if (!(v > 0)) return;
        this.damage = v;
        if (!this.bodyGeo || !this.basePos) return;
        const g = this.bodyGeo;
        if (!g.boundingBox) g.computeBoundingBox();
        const b = g.boundingBox, y = b.min.y + (b.max.y - b.min.y) * 0.35;
        const amount = Math.min(0.24, 0.05 + v * 0.07);
        const hits = [[0, b.max.z * 0.95, 0, -1], [0, b.min.z * 0.95, 0, 1], [b.max.x, b.max.z * 0.3, -1, 0], [b.min.x, b.min.z * 0.3, 1, 0]];
        for (let k = 0; k < hits.length && k < 1 + Math.ceil(v * 1.5); k++) {
            const [x, z, nx, nz] = hits[k];
            this.dent(new THREE.Vector3(x, y, z), new THREE.Vector3(nx, 0, nz), amount);
        }
    }

    // Damage at a world point, pushed along the world direction (dx, dz).
    // (dy: for a blow from below or above, a landing on the roof)
    crash(px, py, pz, dx, dz, impact, dy = 0) {
        this.lastImpact = impact;
        if (this.onCrash) this.onCrash(this, impact, px, py, pz);
        const amount = Math.min(0.35, (impact - 2) * 0.022) / this.armour * (this.spec.crushK || 1);
        this.damage += amount * 0.9;
        const inv = _q.copy(this.quat).invert();
        const lp = _v4.set(px - this.pos.x, py - this.pos.y, pz - this.pos.z).applyQuaternion(inv);
        lp.y += this.cg;
        const ld = new THREE.Vector3(dx, dy, dz).applyQuaternion(inv).normalize();
        this.dent(lp, ld, amount);
        // (round 28) airbags: a blow from ahead hard enough (the car's own change of speed, game/collide.js _dv, or
        // the speed into a wall; the bags fire at 20 to 30 km/h of it) sets off the front bags of a car from 1995 on, a
        // blow on a side the side bags of one from 2005; they inflate in a few hundredths of a second and vent
        imp: {
            const yr = this.profile ? this.profile.year : 2010, dv = this._dv ?? impact;
            this._dv = undefined;
            if (MINI || yr < 1995 || !this.model.steer) break imp;
            if (ld.z < -0.55 && dv > 7) this.deployAirbags(false);
            else if (Math.abs(ld.x) > 0.6 && dv > 5.5 && yr >= 2005) this.deployAirbags(true);
        }
        // at speed the end, the side or the roof that was hit folds as well (crumple.js)
        if (impact > 5 && !MINI) crumpleSoon(this, lp, ld, impact, { dent: amount });      // (round 15: no crumpling in the Mini edition)
    }

    // The bags themselves: white cushions from the steering wheel and the dashboard (side: curtains along the
    // side glass too). Drawn full at once and let down over two seconds to a slack bag (syncVisual).
    deployAirbags(side) {
        const st = this.model.steer;
        if (!this.bags) {
            const geo = AIRBAG_GEO || (AIRBAG_GEO = new THREE.SphereGeometry(0.3, 12, 8));
            const mat = AIRBAG_MAT || (AIRBAG_MAT = new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.9 }));
            this.bags = [];
            const add = (x, y, z, sx, sy, sz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y - this.cg, z); m.userData.full = [sx, sy, sz]; m.visible = false; this.group.add(m); this.bags.push(m); return m; };
            add(st.x, st.y + 0.02, st.z - 0.18, 1.0, 0.95, 0.55);                        // driver, from the wheel
            add(-st.x, st.y + 0.1, st.z + 0.08, 1.15, 0.9, 0.7);                        // passenger, from the dashboard
            const hw = this.spec.W / 2 - 0.12;
            add(Math.sign(st.x || 1) * hw, st.y + 0.32, st.z - 0.9, 0.18, 0.6, 2.6).userData.side = true;     // curtains
            add(-Math.sign(st.x || 1) * hw, st.y + 0.32, st.z - 0.9, 0.18, 0.6, 2.6).userData.side = true;
        }
        for (const b of this.bags) if (!b.userData.side || side) { b.visible = true; b.userData.t = 0; }
        this.airbags = true;
    }

    // radius: a small sharp dent (a bullet) instead of the wide one a crash leaves
    dent(lp, ld, amount, radius = 0) {
        if (amount <= 0.002) return;
        const pos = this.bodyGeo.attributes.position.array;
        const base = this.basePos;
        const R = radius || 0.55 + amount * 2.2;
        const R2 = R * R;
        const maxIn = 0.32;
        for (let i = 0; i < pos.length; i += 3) {
            const dx = base[i] - lp.x, dy = base[i + 1] - lp.y, dz = base[i + 2] - lp.z;
            const d2 = dx * dx + dy * dy * 1.6 + dz * dz;
            if (d2 > R2) continue;
            const f = 1 - Math.sqrt(d2) / R;
            const push = amount * f * f * (0.8 + 0.4 * Math.sin(base[i] * 37 + base[i + 2] * 23));
            // (how far it already is from where it started: a fold from an earlier crash is not taken back)
            const was = Math.max(maxIn, Math.hypot(pos[i] - base[i], pos[i + 1] - base[i + 1], pos[i + 2] - base[i + 2]));
            pos[i] += ld.x * push; pos[i + 1] += (ld.y - 0.25) * push * 0.4; pos[i + 2] += ld.z * push;
            // limit how far a point can move from where it started
            const ox = pos[i] - base[i], oy = pos[i + 1] - base[i + 1], oz = pos[i + 2] - base[i + 2];
            const ol = Math.hypot(ox, oy, oz);
            if (ol > was) { const k = was / ol; pos[i] = base[i] + ox * k; pos[i + 1] = base[i + 1] + oy * k; pos[i + 2] = base[i + 2] + oz * k; }
            if (pos[i + 1] < 0.012) pos[i + 1] = 0.012;      // (a dent never takes metal under the wheel line, the ground of the model: groundfit.js floorCar)
        }
        this.bodyGeo.attributes.position.needsUpdate = true;
        // (the normals once a frame, not once a dent: a crash is several contacts in a frame, at 120
        // physics steps a second, and smoothing 30,000 to 60,000 normals each time was 5 to 20 ms)
        if (!this._dented) { this._dented = true; dented.push(this); }
        // the paint is scratched and chipped where the blow fell (the shader's damage mask)
        if (amount > 0.02 || radius) { addHit(this.material, lp.x, lp.y, lp.z, radius ? Math.max(0.06, radius * 0.6) : 0.25 + amount * 2.2); }
        if (!MINI) dentParts(this, lp, ld, amount, !!this.replaying);       // (round 15: the Mini edition's cars do not dent)        // (replaying: a kept crash put back on a loaded car, crumple.js)
    }

    // Smooth normals over the swept body only (welded by original position), so a dent
    // shades as a dent and the lamps and trim keep their hard edges.
    smoothNormals() {
        const n = this.model.bodyVerts;
        if (!this.weld) {
            // (which vertices are one point: the same for every car of a model, so it is worked out once per
            // model; the key is the position in millimetres as one number, three 16-bit fields. It used to be a
            // string per vertex and per car: 20 to 30 ms in the frame of a car's first crash)
            let w = this.model.bodyWeld;
            // (round 20: it comes with a body grown in the worker, vehicles/carpack.js; here only for one grown on the page)
            if (!w || w.length !== n) {
                const wd = weldOf(this.basePos, n);
                w = wd.weld;
                this.model.bodyWeld = w; this.model.bodyWeldCount = wd.count;
            }
            this.weld = w;
            this.weldN = new Float32Array(this.model.bodyWeldCount * 3);
        }
        const pos = this.bodyGeo.attributes.position.array, nor = this.bodyGeo.attributes.normal.array, acc = this.weldN;
        acc.fill(0);
        for (let t = 0; t < n; t += 3) {
            const a = t * 3, b = a + 3, c = a + 6;
            const e1x = pos[b] - pos[a], e1y = pos[b + 1] - pos[a + 1], e1z = pos[b + 2] - pos[a + 2];
            const e2x = pos[c] - pos[a], e2y = pos[c + 1] - pos[a + 1], e2z = pos[c + 2] - pos[a + 2];
            const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
            for (let k = 0; k < 3; k++) { const id = this.weld[t + k] * 3; acc[id] += nx; acc[id + 1] += ny; acc[id + 2] += nz; }
        }
        for (let i = 0; i < n; i++) {
            const id = this.weld[i] * 3;
            const l = Math.hypot(acc[id], acc[id + 1], acc[id + 2]) || 1;
            nor[i * 3] = acc[id] / l; nor[i * 3 + 1] = acc[id + 1] / l; nor[i * 3 + 2] = acc[id + 2] / l;
        }
        this.bodyGeo.attributes.normal.needsUpdate = true;
    }

    // A tyre that is shot goes flat: that corner sags, grips badly and drags.
    burstTyre(i) {
        const w = this.wheels[i];
        if (!w || w.flat) return false;
        w.flat = true;
        return true;
    }

    repair() {
        for (const w of this.wheels) w.flat = false;
        this.bodyGeo.attributes.position.array.set(this.basePos);
        this.bodyGeo.attributes.position.needsUpdate = true;
        this.smoothNormals();
        this.damage = 0;
        // (round 28: and a fire in it is out: a burning car mended by "Back on the road" or a garage kept burning, its
        // fire (crime/fire.js) went on hurting the driver of the mended car until he was down. The fire's own node is
        // dropped by fire.js once the car's fire is gone)
        if (this.fire && !this.wreck) { this.fire = null; this.scorch = 0; this.doused = 0; }
        this._probeNow = null; this._gbStamp = undefined;      // (the body is as built again: Car.probePoints)
        clearHits(this.material);
        repairParts(this);
        repairCrumple(this);
        if (this.bags) { for (const b of this.bags) b.visible = false; this.airbags = false; }
    }

    // Where a point of model.points is in the world (or any point given in the car's own frame).
    pointWorld(pt, out = new THREE.Vector3()) {
        return out.set(pt.x, pt.y - this.cg, pt.z).applyQuaternion(this.group.quaternion).add(this.group.position);
    }
    // The rim of the steering wheel where a hand holds it, as the wheel is turned now: side 'L' or 'R'.
    gripWorld(side, out = new THREE.Vector3()) {
        const w = this.model.steer, a = (side === 'L' ? -1.15 : 1.15) + this.wheelTurn();
        return this.pointWorld(_v1.set(w.x - Math.sin(a) * w.r, w.y + Math.cos(a) * w.r * Math.cos(w.tilt), w.z + Math.cos(a) * w.r * Math.sin(w.tilt) - 0.02), out);
    }
    // how far the steering wheel is turned (radians, the hands turn with it)
    wheelTurn() { return clamp(-this.steerAngle * 5, -1.1, 1.1); }

    // What the animation code reads about each panel: 'intact', 'open' (held or swinging open), 'jammed'
    // (bent in its frame: it will not open) or 'off', with the opening angle and how far it can open.
    get partState() {
        const out = {};
        const names = { doorFL: 'door_fl', doorFR: 'door_fr', doorRL: 'door_rl', doorRR: 'door_rr', bonnet: 'bonnet', boot: 'boot', bumperF: 'bumper_f', bumperR: 'bumper_r' };
        for (const [name, p] of Object.entries(this.parts || {})) {
            const max = p.def.max || 0;
            // (a soft body's panel: the solver's own state, cage.js applySoftState)
            const soft = p.softState || 0;
            const state = p.gone || soft >= 1.5 ? 'off' : soft >= 0.5 ? 'open' : p.jammed ? 'jammed' : !p.latched || Math.abs(p.angle) > 0.03 ? 'open' : 'intact';
            const e = { state, angle: Math.abs(p.angle), max, open: max ? Math.abs(p.angle) / max : 0, latched: !!p.latched, hp: p.hp };
            if (p.def.sill !== undefined) { e.sill = p.def.sill; e.top = p.def.top; }
            out[name] = e;
            if (names[name]) out[names[name]] = e;
        }
        return out;
    }

    // The lowest points of the body as built, one for each of 45 cells of its footprint (five across, nine along): where
    // the underside, the sills, the bumpers and the arches come nearest the ground. Made once for a model (the body's own
    // vertices, in the model's frame: x to the left, y up from the ground between the axles, z forwards).
    probePoints() {
        const m = this.model;
        if (m._probes) return m._probes;
        const NX = PROBE_NX, NZ = PROBE_NZ, hw = this.hw * 1.02, hl = this.hl * 1.02;
        const P = new Float32Array(NX * NZ * 3).fill(1e9);
        // (the body, and the panels that are separate meshes: bumpers, doors, bonnet and boot; all in the model's frame)
        const sources = [m.geometry];
        for (const k in m.parts || {}) if (m.parts[k].geometry) sources.push(m.parts[k].geometry);
        for (const geo of sources) {
            const a = geo.attributes.position.array, n = a.length / 3;
            for (let i = 0; i < n; i++) {
                const x = a[i * 3], y = a[i * 3 + 1], z = a[i * 3 + 2];
                const cx = Math.min(NX - 1, Math.max(0, Math.floor((x + hw) / (2 * hw) * NX))), cz = Math.min(NZ - 1, Math.max(0, Math.floor((z + hl) / (2 * hl) * NZ)));
                const o = (cz * NX + cx) * 3;
                if (y < P[o + 1]) { P[o] = x; P[o + 1] = y; P[o + 2] = z; }
            }
        }
        m._probes = P;
        return P;
    }

    // The picture of the body never goes under the ground: the lowest point of each cell of the body (probePoints) is read against the
    // ground under it, and when one is under it the whole picture is lifted by that much. The lift is not a snap: it rises by a third
    // of what is missing (at least 3 mm, at most 8 cm) a frame and goes back by 3 mm a frame, so that a ridge, a kerb or a hill's
    // foot is climbed over instead of cut through. This is the picture only (the physics has its own contact: bodyGround for the cheap
    // model, the nodes of the solver), the last word on what the player sees. 45 reads of the ground, only for a car that has
    // moved since the last frame, and nothing in the air. (A body folded by a crash is held above the wheel line by floorCar.)
    groundBody(dt = 1 / 60) {
        const world = this.world, g = this.group;
        if (!world.groundAt) return;
        const p = g.position, q = g.quaternion;
        const stamp = p.x + p.y * 3.1 + p.z * 5.3 + q.x * 7.1 + q.y * 11.3 + q.z * 13.7 + q.w * 17.9;
        if (stamp !== this._gbStamp || this._gbLift !== this._gbWant) {
            this._gbStamp = stamp;
            const P = this._probeNow || this.probePoints(), cg = this.cg;      // (the body as it stands now once a crash or the soft skin has changed it: floorCar)
            let need = 0;
            for (let k = 0; k < P.length; k += 3) {
                if (P[k + 1] > 1e8) continue;
                _v2.set(P[k], P[k + 1] - cg, P[k + 2]).applyQuaternion(q).add(p);
                const d = world.groundAt(_v2.x, _v2.z, _v2.y + 1.2) - _v2.y;
                if (d > need) need = d;
            }
            this._gbWant = Math.min(0.6, need);
            let lift = this._gbLift === undefined ? this._gbWant : this._gbLift;
            const gap = this._gbWant - lift;
            // (rates in metres a second, so that a slow machine's long frames lift as fast as a fast one's: 3 mm to 8 cm a frame at 60 a second)
            const k = Math.min(0.1, Math.max(1 / 240, dt));
            if (gap > 0) lift += Math.min(gap, clamp(gap * (1 - Math.exp(-k * 20)), 0.18 * k, 4.8 * k));
            else lift += Math.max(gap, -0.18 * k);
            if (lift - this._gbWant < 0.0005 && lift - this._gbWant > -0.0005) lift = this._gbWant;
            this._gbLift = lift;
        }
        if (this._gbLift > 0.0005) p.y += this._gbLift;
    }

    // The picture of the wheels never goes under the ground: a tyre is drawn at its full radius, the soft body squashes it by 2 to 4 cm
    // (and any model's wheel can be taken lower than the surface by a kerb, a crest or the end of its travel), so each wheel mesh is
    // lifted until its lowest point is on the surface, up to 16 mm a frame up and 4 mm down (a sudden step does not pop). Only for wheels, only
    // while the car moves; groundAt is read at the four wheels (no objects made).
    groundWheels(dt = 1 / 60) {
        const world = this.world, g = this.group;
        if (!world.groundAt) return;
        const p = g.position, q = g.quaternion;
        const stamp = p.x + p.y * 3.1 + p.z * 5.3 + q.x * 7.1 + q.y * 11.3 + q.z * 13.7 + q.w * 17.9;
        const moved = stamp !== this._gwStamp;
        this._gwStamp = stamp;
        const W = this.model.wheels;
        _up.set(0, 1, 0).applyQuaternion(q);
        _fw.set(0, 0, 1).applyQuaternion(q);
        const uy = Math.max(0.5, _up.y);
        for (let i = 0; i < 4; i++) {
            const wm = this.wheelMeshes[i];
            if (!wm) continue;
            const wr = W[i].r;
            let lift = wm.lift || 0;
            const first = wm.lift === undefined;
            if (moved || first || lift !== wm.liftWant) {
                _v1.copy(wm.pivot.position).applyQuaternion(q).add(p);
                // (the pivot as the physics gave it: the lift is put on top of it below)
                const wy = _v1.y;
                // the round tyre against the ground along the car: seven points of its lower half, 45 degrees behind the bottom to 45
                // ahead, each against the ground under it (a slope, a dip or the foot of a rise ahead of the wheel all count)
                const fl = Math.hypot(_fw.x, _fw.z) || 1, fx = _fw.x / fl, fz = _fw.z / fl;
                let need = 0;
                for (let k = -3; k <= 3; k++) {
                    const a = k * 0.2618, sa = Math.sin(a) * wr, ca = Math.cos(a) * wr;
                    const d = world.groundAt(_v1.x + fx * sa, _v1.z + fz * sa, wy + 1) + ca - wy;
                    if (d > need) need = d;
                }
                const want = Math.min(0.15, need) / uy;
                wm.liftWant = want;
                if (first) lift = want;      // (a car just put down: no ramp)
                else { const k = Math.min(0.1, Math.max(1 / 240, dt)); lift += clamp(want - lift, -0.24 * k, 0.96 * k); }
                if (want - lift < 0.0005 && want - lift > -0.0005) lift = want;
                wm.lift = lift;
            }
            if (lift > 0) { wm.pivot.position.y += lift; if (wm.sus) wm.sus.position.y += lift; }
        }
    }

    // ------------------------------------------------------------------ picture
    syncVisual(alpha, dt = 1 / 60) {
        if (this._dented && !pumped) flushDents();
        const g = this.group;
        g.position.lerpVectors(this.prevPos, this.pos, alpha);
        g.quaternion.slerpQuaternions(this.prevQuat, this.quat, alpha);
        this.groundBody(dt);
        // ROUND 16 (animation LOD, core/animlod.js): the body's place and turn above are brought up to date every frame; the
        // wheels' spin, steer and travel, the suspension arms, the loose panels, the steering wheel and the instruments of a
        // car further off wait for its turn and are then moved on by all the time since. The player's car, a car being placed
        // (dt 0) and a car near the camera always.
        const adt = dt > 0 && this.driver !== 'player' ? animLod.step(this, g.position.x, g.position.z, dt, REACH.cars) : dt;
        if (adt >= 0) this.animWheels(adt);
        if (this.bags) for (const b of this.bags) {
            if (!b.visible) continue;
            const t = (b.userData.t += dt), f = b.userData.full, k = t < 0.05 ? t / 0.05 : Math.max(0.35, 1 - (t - 0.05) * 0.33);
            b.scale.set(f[0] * (0.6 + 0.4 * k), f[1] * k, f[2] * k);
        }
        const u = this.material.userData;
        this.syncLamps(u, dt);
        updateParts(this, dt, adt);
    }

    // (round 16: the wheels' part of syncVisual, by the time since the wheels were last moved)
    animWheels(dt) {
        const S = this.spec;
        for (let i = 0; i < 4; i++) {
            const w = this.wheels[i], wm = this.wheelMeshes[i];
            const len = w.grounded ? this.rl - w.comp : this.rl;
            const drop = S.wr - w.r;                  // a smaller wheel (a tractor's front) sits lower
            wm.pivot.position.set(w.x, -len - drop, w.z);
            wm.pivot.rotation.y = w.steer;
            w.spin += w.omega * dt * (S.wr / w.r);
            wm.spin.rotation.x = w.spin;
            if (wm.sus) {
                wm.sus.position.copy(wm.pivot.position);
                // its inner ends stay with the body: swing by how far the wheel has moved from rest
                const travel = (this.rl - this.restComp) - len;
                wm.sus.rotation.z = (w.left ? -1 : 1) * Math.atan2(travel, 0.42);
            }
        }
        this.groundWheels(dt);
        for (const wm of this.extraWheelMeshes) {
            const d = wm.def, like = this.wheelMeshes[d.like], lw = this.wheels[d.like];
            wm.pivot.position.set(d.x, like.pivot.position.y, d.z);
            wm.spin.rotation.x = lw.spin;
        }
    }

    // (round 16: the lamps and the wear of syncVisual, every frame)
    syncLamps(u, dt) {
        // lamps: 0 off, 1 dipped, 2 main beam; +4 daytime lamps (someone at the wheel), +8 fog lamps
        const wx = this.world.weather;
        u.uState.value.set((this.lightsOn ? (this.mainBeam ? 2 : 1) : 0) + (this.driver || this.hasDriver ? 4 : 0) + (this.lightsOn && wx && wx.fog > 0.3 ? 8 : 0), this.controls.brake > 0.1 && this.gear >= 0 ? 1 : 0, this.siren ? 1 : 0, this.indicator || 0);
        // wear: the road dirties a car, rain washes it; off the tarmac it gathers dust
        const wet = wx ? wx.wet || 0 : 0, sp = this.speed;
        if (dt > 0) {
            this.dirt = clamp(this.dirt + sp * dt * (wet > 0.3 ? 0.0006 : 0.00012) - (wx && wx.rain > 0.2 ? wx.rain * dt * 0.02 : 0), 0, 1);
            const dusty = this.offRoad ? sp * dt * 0.004 : 0;
            this.dust = clamp(this.dust + dusty - (wx && wx.rain > 0.2 ? wx.rain * dt * 0.05 : 0) - dt * 0.0005, 0, 1);
        }
        if (this.driver === 'player' && dt > 0 && (this.roadT = (this.roadT || 0) - dt) <= 0) {
            this.roadT = 0.6;
            const plan = this.world.plan;
            if (plan && plan.nearestRoad) { const nr = plan.nearestRoad(this.pos.x, this.pos.z, 20); this.offRoad = !nr || nr.dist > 10; }
        }
        u.uWear.value.set(this.dirt, this.dust, this.rust, this.plate);
        u.uWet.value = wet;
        const wu = this.wheelMat.userData;
        wu.uWear.value.set(Math.min(1, this.dirt * 1.5 + 0.1), this.dust, 0, 0); wu.uWet.value = wet;
        if (this.blinkT !== undefined) u.uTime.value = this.blinkT;      // the indicator blinks in step with its relay (audio/vehicle.js)
    }
}
