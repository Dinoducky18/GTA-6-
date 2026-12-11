// Boats: they ride the same waves the sea shader draws (pitching and rolling with the
// slope of the water), plane up with speed, slide in turns, and run aground in the
// shallows. A Sea-Doo jet ski and a Boston Whaler centre-console; and (round 10, modelled
// in Blender, original designs) a party pontoon, a sport-fishing yacht, a sloop under its
// engine, a flats skiff and a motor yacht for the Keys and the harbour.

import * as THREE from 'three';
import { vehLod } from './vehglb.js';
import { merge, box, cyl, part } from '../core/geom.js';
import { carMaterial, setFinish } from './carmaterial.js';
import { waveHeight } from '../world/water.js';
import { clamp, wrapAngle } from '../core/rng.js';
import { makeCrowd, setLook, lookDirty } from '../game/characters.js';
import { metaOf } from './vehiclemeta.js';
const _eul = new THREE.Euler();

// L, W: length and beam (the size the waves are read over and the piers are hit with);
// power (W), mass (kg), top (m/s), turn (rad/s at speed). Optional: model, the glb in
// models/cars drawn with its detail switches `lod` (m); sink, how far the hull sits below
// the water's surface (m); acc, the most thrust per kg (m/s², 7 if not given; it also holds
// a heavy boat's top speed down); seat, where the driver stands (x, y, z); cam, the chase
// camera's distance and height; eye, the first-person camera.
export const BOAT_TYPES = [
    { name: 'Sea-Doo RXP-X', kind: 'jetski', L: 3.3, W: 1.25, power: 220000, mass: 380, top: 30, turn: 1.6, paint: 0xffc837, model: 'jetski', lod: [35, 110] },
    { name: 'Boston Whaler 280 Outrage', kind: 'boat', L: 8.6, W: 2.9, power: 450000, mass: 4200, top: 26, turn: 0.75, paint: 0xf4f4f4, model: 'boat', lod: [60, 180] },
    // 2: the party pontoon: two aluminium tubes, slow and steady, turns wide
    { name: 'Seagrape 24 Party Pontoon', kind: 'boat', L: 7.6, W: 2.6, power: 150000, mass: 1800, top: 12.5, turn: 0.7, acc: 6, paint: 0x2c6e8f, model: 'pontoon', lod: [60, 180], sink: 0.08, seat: [-0.82, 0.57, -1.45], cam: [11, 3.8], eye: [-0.82, 2.15, -1.4] },
    // 3: the sport-fishing yacht (twin inboards, driven from the flybridge): heavy, fast offshore
    { name: 'Marlinhawk 40 Sportfisher', kind: 'boat', L: 12.3, W: 4.3, power: 1100000, mass: 14000, top: 19.5, turn: 0.45, acc: 4, paint: 0x1d3b5c, model: 'sportfish', lod: [80, 240], sink: 0.25, seat: [0, 3.0, 0.3], cam: [17, 6], eye: [0, 4.6, 0.35] },
    // 4: the sloop, under its small diesel (no sails set): slow, sits deep on its keel
    { name: 'Tradewind 30 Sloop', kind: 'boat', L: 9.1, W: 3.0, power: 60000, mass: 4200, top: 4.6, turn: 0.55, acc: 3.5, paint: 0xf2efe6, model: 'sailboat', lod: [70, 220], sink: 0.05, seat: [0, 0.6, -3.85], cam: [14, 5], eye: [0, 2.2, -3.85] },
    // 5: the flats skiff of the backcountry: light, quick, turns tight, draws little
    { name: 'Backcountry 17 Flats Skiff', kind: 'boat', L: 5.4, W: 2.0, power: 110000, mass: 650, top: 17, turn: 1.05, acc: 8, paint: 0xbcd8d6, model: 'skiff', lod: [45, 140], sink: 0.04, seat: [0, 0.35, -0.42], cam: [8.5, 3], eye: [0, 1.95, -0.42] },
    // 6: the motor yacht (flybridge): the biggest and slowest to answer
    { name: 'Bayfront 50 Flybridge', kind: 'boat', L: 15.5, W: 4.6, power: 1500000, mass: 24000, top: 15.5, turn: 0.36, acc: 3.5, paint: 0xf4f4f4, model: 'cruiser', lod: [80, 240], sink: 0.3, seat: [-0.3, 3.55, -0.45], cam: [20, 7], eye: [-0.3, 5.15, -0.4] },
];

function hullGeometry(L, W, paint, kind) {
    // A swept V hull: sections from the transom (stern) to a pointed bow.
    const N = 16, ring = [];
    const pos = [], idx = [];
    for (let i = 0; i <= N; i++) {
        const t = i / N;
        const z = -L / 2 + t * L;
        const w = (W / 2) * (t < 0.6 ? 1 : Math.cos((t - 0.6) / 0.4 * Math.PI / 2) ** 0.8);
        const keel = -0.35 * (kind === 'boat' ? 1.6 : 1) * (0.6 + 0.4 * t);
        const deck = kind === 'boat' ? 0.9 + 0.35 * t * t : 0.45 + 0.2 * t * t;
        const sec = [[0, keel + t * t * 0.5], [w * 0.75, keel * 0.35 + t * t * 0.3], [w, 0.1], [w * 1.02, deck * 0.75], [w * 0.98, deck], [0, deck + 0.04]];
        ring.push(sec);
        for (const [x, y] of sec) pos.push(x, y, z);
        for (let k = sec.length - 2; k >= 1; k--) pos.push(-sec[k][0], sec[k][1], z);
    }
    const RW = 10;
    for (let i = 0; i < N; i++) for (let k = 0; k < RW; k++) {
        const a = i * RW + k, b = i * RW + ((k + 1) % RW), c = (i + 1) * RW + k, d = (i + 1) * RW + ((k + 1) % RW);
        idx.push(a, b, c, b, d, c);
    }
    // transom
    const base = 0;
    for (let k = 1; k < RW - 1; k++) idx.push(base, base + k + 1, base + k);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const flat = g.toNonIndexed();
    const n = flat.attributes.position.count;
    const col = new Float32Array(n * 3), mt = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
        const y = flat.attributes.position.getY(i);
        const below = y < 0.12;
        const c = below ? [0.12, 0.16, 0.22] : [1, 1, 1];
        col.set(c, i * 3);
        mt.set(below ? [0, 0.5, 0.1, 0] : [1, 0.25, 0.3, 0], i * 4);
    }
    flat.setAttribute('color', new THREE.BufferAttribute(col, 3));
    flat.setAttribute('aMat', new THREE.BufferAttribute(mt, 4));
    flat.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    return flat;
}

export class Boat {
    constructor(world, typeIndex = 0) {
        this.world = world;
        this.type = 'boat';
        const T = BOAT_TYPES[typeIndex];
        this.T = T;
        this.name = T.name;
        this.meta = metaOf(this.name);       // year, manufacturer, tier, securityLevel (vehiclemeta.js)
        this.mass = T.mass;
        this.inertia = new THREE.Vector3(1, T.mass * T.L * T.L / 12, 1);
        this.group = new THREE.Group();
        this.material = carMaterial({});
        setFinish(this.material, 'gloss', T.paint);
        const parts = [hullGeometry(T.L, T.W, T.paint, T.kind)];
        const TR = [0, 0.6, 0.2, 0], C = [0, 0.15, 1, 0], GL = [0, 0.05, 0.6, 7];
        if (T.kind === 'boat') {
            parts.push(box(1.1, 0.9, 1.0, 0xf0f0f0, 0, 1.35, 0.6, [1, 0.3, 0.2, 0]));
            parts.push(box(1.1, 0.5, 0.06, 0x3a5060, 0, 1.95, 1.05, GL, -0.35));
            parts.push(cyl(0.03, 1.4, 0xd0d0d0, 0, 2.5, 0.4, C, 6));
            parts.push(box(1.6, 0.06, 1.4, 0x2a3a4a, 0, 2.8, 0.3, TR));
            for (const s of [-0.45, 0.45]) parts.push(box(0.5, 1.0, 0.6, 0x222222, s, 0.9, -T.L / 2 - 0.25, TR));
            parts.push(box(T.W * 0.8, 0.5, 0.6, 0xf0f0f0, 0, 1.15, -T.L / 2 + 0.6, [1, 0.3, 0.2, 0]));
            parts.push(box(0.12, 0.06, 0.06, 0xff2a2a, 1.2, 1.1, 3.5, [0, 0.2, 0, 5]));
            parts.push(box(0.12, 0.06, 0.06, 0x2aff4a, -1.2, 1.1, 3.5, [0, 0.2, 0, 5]));
        } else {
            parts.push(box(0.5, 0.25, 0.9, 0x111111, 0, 0.75, -0.3, TR));
            parts.push(box(0.7, 0.05, 0.08, 0x222222, 0, 0.95, 0.45, TR));
            parts.push(cyl(0.05, 0.3, 0x333333, 0, 0.8, 0.45, TR, 6));
            parts.push(box(0.8, 0.12, 0.6, 0x1a1a1a, 0, 0.62, 0.7, TR, 0.3));
        }
        // the boat modelled in Blender, when the build has it (vehglb.js); else the shapes above
        this.mesh = (T.model && vehLod(T.model, 'body', this.material, T.lod)) || new THREE.Mesh(merge(parts), this.material);
        this.mesh.castShadow = true;
        this.group.add(this.mesh);
        this.rider = makeCrowd(1);
        this.rider.count = 1;
        setLook(this.rider, 0, { skin: 0xc68c64, shirt: 0x00abeb, pants: 0x1d2a44, hair: 0x111111 });
        lookDirty(this.rider);
        const seat = T.seat ? new THREE.Vector3(...T.seat) : T.kind === 'boat' ? new THREE.Vector3(0, 0.95, 0.0) : new THREE.Vector3(0, 0.35, -0.25);
        this.rider.setMatrixAt(0, new THREE.Matrix4().compose(seat, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), T.kind === 'boat' ? 0 : 0.3), new THREE.Vector3(1, T.kind === 'boat' ? 1 : 0.85, 1)));
        this.rider.visible = false;
        this.group.add(this.rider);
        this.pos = new THREE.Vector3(); this.prevPos = new THREE.Vector3();
        this.vel = new THREE.Vector3(); this.angVel = new THREE.Vector3();
        this.quat = new THREE.Quaternion(); this.prevQuat = new THREE.Quaternion();
        this.yaw = 0; this.yawRate = 0; this.pitch = 0; this.roll = 0;
        this.controls = { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
        this.hl = T.L / 2; this.hw = T.W / 2; this.cg = 0;
        this.spec = { H: 1.5 };
        this.camDist = T.cam ? T.cam[0] : T.kind === 'boat' ? 11 : 6; this.camHeight = T.cam ? T.cam[1] : T.kind === 'boat' ? 3.5 : 2.2;
        this.camSeat = T.eye ? { x: T.eye[0], y: T.eye[1], z: T.eye[2] } : T.kind === 'boat' ? { x: 0, y: 2.2, z: 0.3 } : { x: 0, y: 1.6, z: 0 };
        this.rental = true;
        this.time = 0;
        this.groundedCount = 4;
        this.rpm = 1000;
        this.spray = 0;
    }

    get speed() { return this.vel.length(); }
    forwardSpeed() { return this.vel.x * Math.sin(this.yaw) + this.vel.z * Math.cos(this.yaw); }
    gearLabel() { return this.forwardSpeed() < -0.3 ? 'R' : 'F'; }

    place(x, y, z, yaw) {
        this.pos.set(x, 0, z); this.yaw = yaw; this.vel.set(0, 0, 0); this.yawRate = 0;
        this.dockAt = null;      // (sbs-hd-vehicles: no longer tied to the pier it was docked at)
        this.prevPos.copy(this.pos);
        this.updateQuat(); this.prevQuat.copy(this.quat);
        void y;
    }

    updateQuat() {
        this.quat.setFromEuler(_eul.set(this.pitch, this.yaw, this.roll, 'YXZ'));
    }

    step(dt) {
        const T = this.T, c = this.controls, world = this.world;
        this.prevPos.copy(this.pos); this.prevQuat.copy(this.quat);
        this.time = world.time;
        const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
        const vf = this.vel.x * fx + this.vel.z * fz;
        const vs = this.vel.x * fz - this.vel.z * fx;
        const amp = world.water ? world.water.uniforms.uAmp.value : 1;
        const t = world.time;
        const ground = world.plan.heightAt(this.pos.x, this.pos.z);
        const depth = 0 - ground;
        // thrust, drag (water resistance falls as the hull planes), keel
        let thrust = 0;
        if (depth > 0.4) thrust = c.throttle * T.power / Math.max(3, Math.abs(vf)) - c.brake * T.power * 0.4 / Math.max(3, Math.abs(vf));
        thrust = clamp(thrust, -T.mass * 3, T.mass * (T.acc || 7));
        const plane = clamp((Math.abs(vf) - 6) / 10, 0, 1);
        const dragK = (T.power / (T.top ** 3)) * (1.2 - plane * 0.35);
        const aF = (thrust - dragK * vf * Math.abs(vf) - vf * T.mass * 0.05) / T.mass;
        const aS = -vs * (2.5 + plane * 1.5) * (T.kind === 'jetski' ? 1.2 : 1);
        let nvf = vf + aF * dt, nvs = vs + aS * dt;
        // steering: works with water flowing past (jet or prop)
        const steerK = clamp(Math.abs(vf) / 6, 0.15, 1) * T.turn * (c.throttle > 0.1 ? 1 : 0.6);
        const wantRate = -c.steer * steerK * Math.sign(vf || 1);
        this.yawRate += (wantRate - this.yawRate) * Math.min(1, dt * 3);
        this.yaw = wrapAngle(this.yaw + this.yawRate * dt);
        const nfx = Math.sin(this.yaw), nfz = Math.cos(this.yaw);
        this.vel.x = nfx * nvf + nfz * nvs;
        this.vel.z = nfz * nvf - nfx * nvs;
        this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
        // the wind: a boat makes leeway (it drifts downwind, a jet ski less), and one going
        // slowly swings its bow round towards the wind (weathervanes)
        const W = world.weather;
        if (W && W.windSpeed > 0.5) {
            const gust = 1 + 0.25 * Math.sin(t * 0.7 + this.hl), lee = 0.035 * W.windSpeed * gust * (T.kind === 'jetski' ? 0.6 : 1) * (1 - 0.6 * plane);
            this.pos.x += W.windX * lee * dt; this.pos.z += W.windZ * lee * dt;
            if (Math.abs(vf) < 3) {
                // (the wind blows towards (windX, windZ): the bow turns to face where it comes from)
                const want = Math.atan2(-W.windX, -W.windZ), d = wrapAngle(want - this.yaw);
                this.yawRate += d * Math.min(0.25, W.windSpeed * 0.012) * dt * (1 - Math.abs(c.steer));
            }
        }
        // run aground: push back to deeper water
        const g2 = world.plan.heightAt(this.pos.x, this.pos.z);
        if (g2 > -0.25) {
            const gx = world.plan.heightAt(this.pos.x + 2, this.pos.z) - world.plan.heightAt(this.pos.x - 2, this.pos.z);
            const gz = world.plan.heightAt(this.pos.x, this.pos.z + 2) - world.plan.heightAt(this.pos.x, this.pos.z - 2);
            const l = Math.hypot(gx, gz) || 1;
            this.pos.x -= gx / l * 0.15; this.pos.z -= gz / l * 0.15;
            this.vel.multiplyScalar(0.85);
        }
        // the pier's piles and the quay
        const cols = world.colliders.query(this.pos.x, this.pos.z, this.hl + 1);
        for (const col of cols) {
            if (col.y0 > 2 || col.y1 < -1) continue;
            const dx = this.pos.x - col.x, dz = this.pos.z - col.z;
            const r = col.r + this.hw;
            if (dx * dx + dz * dz < r * r) { const d = Math.sqrt(dx * dx + dz * dz) || 1; this.pos.x = col.x + dx / d * r; this.pos.z = col.z + dz / d * r; this.vel.multiplyScalar(0.6); }
        }
        // (sbs-hd-vehicles) a pier's or a jetty's deck low over the water (a platform): the boat does not pass under it,
        // it is pushed back out and slowed, and a hard hit is a crash
        const PL = world.platforms;
        for (let i = 0; i < PL.length; i++) {
            const p = PL[i];
            if (p.roof || p.ramp || p.y0 > 5.5 || p.y0 < 0.3) continue;
            const ex = this.hw + 0.4;
            if (this.pos.x < p.x0 - ex || this.pos.x > p.x1 + ex || this.pos.z < p.z0 - ex || this.pos.z > p.z1 + ex) continue;
            const ox0 = this.pos.x - (p.x0 - ex), ox1 = (p.x1 + ex) - this.pos.x, oz0 = this.pos.z - (p.z0 - ex), oz1 = (p.z1 + ex) - this.pos.z;
            const m = Math.min(ox0, ox1, oz0, oz1);
            let nx = 0, nz = 0;
            if (m === ox0) { this.pos.x -= ox0; nx = -1; } else if (m === ox1) { this.pos.x += ox1; nx = 1; } else if (m === oz0) { this.pos.z -= oz0; nz = -1; } else { this.pos.z += oz1; nz = 1; }
            const vn = this.vel.x * nx + this.vel.z * nz;
            if (vn < 0) {
                this.vel.x -= nx * vn * 1.4; this.vel.z -= nz * vn * 1.4; this.vel.multiplyScalar(0.5);
                if (-vn > 5) this.bumped = Math.max(this.bumped || 0, -vn);      // (game/airsea/ plays the knock and shakes the camera)
            }
        }
        // float on the waves: height and slope under the hull
        const h0 = waveHeight(this.pos.x, this.pos.z, t, amp * 0.85);
        const hF = waveHeight(this.pos.x + nfx * this.hl, this.pos.z + nfz * this.hl, t, amp * 0.85);
        const hB = waveHeight(this.pos.x - nfx * this.hl, this.pos.z - nfz * this.hl, t, amp * 0.85);
        const hL = waveHeight(this.pos.x + nfz * this.hw, this.pos.z - nfx * this.hw, t, amp * 0.85);
        const hR = waveHeight(this.pos.x - nfz * this.hw, this.pos.z + nfx * this.hw, t, amp * 0.85);
        const wl = world.waterLevelAt(this.pos.x, this.pos.z);
        const targetY = wl + h0 + plane * 0.15 - (T.sink ?? (T.kind === 'boat' ? 0.15 : 0.05));
        // (round 28) the hull rides the water as a body on a spring of water: its heave, pitch and roll have
        // natural periods set by its size and mass (the water-plane's area against the mass with the water it drags
        // along; the roll by its beam), lightly damped. A small skiff bobs quickly, a 50-footer slowly, and each
        // lags and overshoots a passing wave instead of being glued to it.
        if (this.wH === undefined) {
            const A = 0.7 * T.L * T.W, mEff = 1.3 * T.mass;
            this.wH = clamp(Math.sqrt(1000 * 9.81 * A / mEff), 1.5, 9);
            this.wP = this.wH * 1.1;
            const GM = 0.08 * T.W * T.W;                           // metacentric height of a planing hull, roughly
            this.wR = clamp(2 * Math.PI / (0.8 * T.W / Math.sqrt(GM)), 1.2, 4);
            this.vy = 0; this.qP = 0; this.qR = 0;
        }
        {
            const zH = 0.25 + plane * 0.2, zA = 0.15 + plane * 0.15;      // (a planing hull is damped harder)
            const dtc = Math.min(dt, 0.05);
            this.vy += (this.wH * this.wH * (targetY - this.pos.y) - 2 * zH * this.wH * this.vy) * dtc;
            this.vy = clamp(this.vy, -6, 6);
            this.pos.y += this.vy * dtc;
            if (Math.abs(targetY - this.pos.y) > 2) { this.pos.y = targetY; this.vy = 0; }      // (put in the water from far off: no fall)
            this._zA = zA;
        }
        const wantPitch = -Math.atan2(hF - hB, this.hl * 2) - plane * 0.07 - (c.throttle > 0.5 && Math.abs(vf) < 8 ? 0.06 : 0);
        // (and heels a little in the gusts)
        const heel = W ? Math.sin(t * 1.3 + this.hw) * Math.min(0.06, W.windSpeed * 0.003) : 0;
        const wantRoll = Math.atan2(hL - hR, this.hw * 2) + this.yawRate * Math.abs(vf) * 0.012 + heel;
        {
            const dtc = Math.min(dt, 0.05), zA = this._zA;
            this.qP += (this.wP * this.wP * (wantPitch - this.pitch) - 2 * zA * this.wP * this.qP) * dtc;
            this.qR += (this.wR * this.wR * (wantRoll - this.roll) - 2 * zA * this.wR * this.qR) * dtc;
            this.qP = clamp(this.qP, -3, 3); this.qR = clamp(this.qR, -3, 3);
            this.pitch += this.qP * dtc; this.roll += this.qR * dtc;
        }
        this.angVel.set(0, this.yawRate, 0);
        this.updateQuat();
        this.rpm = 1000 + Math.abs(vf) / T.top * 6000 + c.throttle * 1500;
        this.spray = plane * Math.min(1, Math.abs(vf) / 15);
    }

    syncVisual(alpha) {
        this.group.position.lerpVectors(this.prevPos, this.pos, alpha);
        this.group.quaternion.slerpQuaternions(this.prevQuat, this.quat, alpha);
        this.rider.visible = this.driver === 'player';
        this.material.userData.uState.value.set(this.lightsOn ? 1 : 0, 0, 0, 0);
        this.material.userData.uNight.value = this.world.sky.dusk;
    }
    hud() { const kn = this.speed * 1.944; return { name: this.name, speed: this.speed, rpm: this.rpm, redline: 8000, gear: this.gearLabel(), extra: `${kn.toFixed(0)} knots`, maxDial: 120 }; }
    reset() { this.vel.set(0, 0, 0); }
}

void part;
