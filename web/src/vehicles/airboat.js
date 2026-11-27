// The airboat of the Everglades: a flat aluminium hull, the driver on a high seat in front of
// a big aircraft engine and its propeller in a wire cage, rudders in the prop wash. It needs
// no depth under it: it glides over open water, over the sawgrass and the mud (a little
// slower there) and even over short dry stretches, slowly and grinding. It is steered by the
// air the propeller pushes over the rudders, so it turns at a standstill with the throttle
// open and slides sideways in a fast turn; it has no reverse gear (the brake only checks it).
//
// The same interface as a Boat (type 'boat'): the game gets in and out, the camera, the radio
// and the HUD treat it as one. Damage: knocks against trees, posts and banks wear it down; at
// nothing left the engine dies and smokes. The engine is the light aircraft's flat four (its
// roar; audio/dsp.js engineOf reads v.engine).

import * as THREE from 'three';
import { merge, box, cyl, part } from '../core/geom.js';
import { carMaterial, setFinish } from './carmaterial.js';
import { clamp, wrapAngle } from '../core/rng.js';
import { makeCrowd, setLook, lookDirty } from '../game/characters.js';
import { circleVs } from '../world/collision.js';

const _eul = new THREE.Euler();
const hit = { nx: 0, nz: 0, depth: 0 };
const TR = [0, 0.6, 0.2, 0], AL = [1, 0.35, 0.55, 0], MET = [0, 0.4, 0.7, 0], DARK = [0, 0.8, 0.1, 0], RUB = [0, 0.95, 0, 0];

export const AIRBOAT_TYPES = [
    { name: 'Gladesman 16 Airboat', L: 5.0, W: 2.4, power: 260000, mass: 900, top: 21, paint: 0x2f6a8a },
    { name: 'Gladesman Patrol Airboat', L: 5.4, W: 2.5, power: 300000, mass: 1000, top: 23, paint: 0xf2f2f0, police: true },
];

function hullParts(T) {
    const p = [], L = T.L, W = T.W, H = 0.42;
    // the flat hull: a floor, sides, a transom and a bow that rises
    p.push(box(W, 0.08, L * 0.82, 0xb8bcc0, 0, 0.04, -L * 0.09, AL));
    for (const s of [-1, 1]) p.push(box(0.06, H, L * 0.82, T.paint, s * W / 2, H / 2, -L * 0.09, [1, 0.3, 0.3, 0]));
    p.push(box(W, H, 0.06, T.paint, 0, H / 2, -L / 2, [1, 0.3, 0.3, 0]));
    p.push(box(W, 0.08, L * 0.24, 0xb8bcc0, 0, 0.18, L * 0.38, AL, -0.32));
    for (const s of [-1, 1]) p.push(box(0.06, 0.32, L * 0.24, T.paint, s * W / 2, 0.36, L * 0.38, [1, 0.3, 0.3, 0], -0.32));
    p.push(box(W * 0.98, 0.05, 0.3, 0x2a2a2a, 0, 0.42, L * 0.49, RUB));
    p.push(box(W + 0.1, 0.07, L * 0.85, 0x1e1e1e, 0, H, -L * 0.1, RUB));
    // the deck, the passengers' bench, the high driver's seat on its stand
    p.push(box(W * 0.94, 0.05, L * 0.62, 0x6a5a48, 0, 0.3, -L * 0.04, TR));
    p.push(box(W * 0.8, 0.45, 0.5, 0x2a3a4a, 0, 0.52, L * 0.1, TR));
    p.push(box(W * 0.8, 0.55, 0.12, 0x2a3a4a, 0, 0.95, L * 0.1 - 0.2, TR));
    for (const s of [-0.5, 0.5]) p.push(cyl(0.04, 1.2, 0xc0c4c8, s, 0.9, -L * 0.18, MET, 6));
    p.push(box(1.0, 0.12, 0.7, 0xc0c4c8, 0, 1.5, -L * 0.18, MET));
    p.push(box(0.8, 0.12, 0.55, 0x1a2a3a, 0, 1.62, -L * 0.18, TR));
    p.push(box(0.8, 0.7, 0.1, 0x1a2a3a, 0, 1.95, -L * 0.18 - 0.3, TR));
    // the engine and its exhaust stacks behind the seat
    p.push(box(0.8, 0.7, 0.9, 0x3a3e44, 0, 0.75, -L * 0.33, MET));
    p.push(box(0.6, 0.35, 0.7, 0x5a1e1e, 0, 1.2, -L * 0.33, MET));
    for (const s of [-0.32, 0.32]) p.push(cyl(0.05, 0.6, 0x8a8a8a, s, 1.45, -L * 0.33, MET, 6));
    // the cage round the propeller: a ring of tubes and a wire mesh of spokes
    const cz = -L / 2 + 0.25, cy = 1.55, R = 1.25;
    for (let k = 0; k < 16; k++) {
        const a0 = k / 16 * Math.PI * 2, a1 = (k + 1) / 16 * Math.PI * 2;
        const x0 = Math.cos(a0) * R, y0 = Math.sin(a0) * R, x1 = Math.cos(a1) * R, y1 = Math.sin(a1) * R;
        const len = Math.hypot(x1 - x0, y1 - y0);
        p.push(part(new THREE.CylinderGeometry(0.045, 0.045, 1, 5), 0xd8dade, (x0 + x1) / 2, cy + (y0 + y1) / 2, cz - 0.15, 0, 0, Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2, MET, 1, len, 1));
        p.push(part(new THREE.CylinderGeometry(0.012, 0.012, 1, 3), 0xb0b4b8, Math.cos(a0) * R / 2, cy + Math.sin(a0) * R / 2, cz - 0.35, 0, 0, a0 - Math.PI / 2, MET, 1, R, 1));
    }
    for (const s of [-1, 1]) p.push(cyl(0.035, 1.5, 0xd8dade, s * 0.9, 0.8, cz, MET, 5, 0, 0, s * 0.35));
    // the rudders in the wash
    for (const s of [-0.5, 0.5]) p.push(box(0.04, 1.3, 0.55, 0x2a2a2a, s, cy, cz - 0.7, DARK));
    // a light bar on a mast for the patrol boat
    if (T.police) { p.push(cyl(0.03, 1.4, 0xc0c4c8, 0, 2.6, -L * 0.18 + 0.4, MET, 5)); p.push(box(0.9, 0.12, 0.2, 0x1a1a1a, 0, 3.32, -L * 0.18 + 0.4, TR)); p.push(box(0.4, 0.1, 0.18, 0xff2020, -0.22, 3.42, -L * 0.18 + 0.4, [0, 0.2, 0, 4])); p.push(box(0.4, 0.1, 0.18, 0x2040ff, 0.22, 3.42, -L * 0.18 + 0.4, [0, 0.2, 0, 4])); p.push(box(W * 0.6, 0.18, 0.02, 0x1a3a8a, 0, 0.3, -L / 2 - 0.02, TR)); }
    return { geo: merge(p), cz, cy };
}
function propGeometry() {
    const p = [];
    p.push(cyl(0.12, 0.2, 0x2a2a2a, 0, 0, 0, MET, 8, Math.PI / 2, 0, 0));
    for (const a of [0, Math.PI]) p.push(box(0.16, 1.1, 0.04, 0x5a3a22, Math.sin(a) * 0.0, Math.cos(a) * 0.58, 0, TR, 0.25, 0, a));
    return merge(p);
}

export class Airboat {
    constructor(world, typeIndex = 0) {
        this.world = world;
        this.type = 'boat';
        this.airboat = true;
        this.engine = 'flat4';
        const T = this.T = AIRBOAT_TYPES[typeIndex];
        this.name = T.name;
        this.police = !!T.police;
        this.meta = { year: 2015, make: 'Gladesman', tier: 'Utility', securityLevel: 1 };
        this.mass = T.mass;
        this.group = new THREE.Group();
        this.material = carMaterial({});
        setFinish(this.material, 'gloss', T.paint);
        const { geo, cz, cy } = hullParts(T);
        this.mesh = new THREE.Mesh(geo, this.material);
        this.mesh.castShadow = true;
        this.group.add(this.mesh);
        this.prop = new THREE.Mesh(propGeometry(), this.material);
        this.prop.position.set(0, cy, cz - 0.25);
        this.group.add(this.prop);
        this.rider = makeCrowd(1);
        this.rider.count = 1;
        setLook(this.rider, 0, T.police ? { skin: 0x9a6a4a, shirt: 0x5a6a4a, pants: 0x2a2a2a, hair: 0x111111 } : { skin: 0xc68c64, shirt: 0x00abeb, pants: 0x1d2a44, hair: 0x111111 });
        lookDirty(this.rider);
        this.rider.setMatrixAt(0, new THREE.Matrix4().compose(new THREE.Vector3(0, 1.62, -T.L * 0.18), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)));
        this.rider.visible = false;
        this.group.add(this.rider);
        this.pos = new THREE.Vector3(); this.prevPos = new THREE.Vector3();
        this.vel = new THREE.Vector3(); this.angVel = new THREE.Vector3();
        this.quat = new THREE.Quaternion(); this.prevQuat = new THREE.Quaternion();
        this.yaw = 0; this.yawRate = 0; this.pitch = 0; this.roll = 0;
        this.controls = { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
        this.hl = T.L / 2; this.hw = T.W / 2; this.cg = 0;
        this.spec = { H: 2.2 };
        this.camDist = 10; this.camHeight = 3.6;
        this.camSeat = { x: 0, y: 2.6, z: -T.L * 0.18 };
        this.rental = true;
        this.time = 0;
        this.groundedCount = 4;
        this.rpm = 900;
        this.spray = 0;
        this.health = 100;
        this.surface = 'water';
        this.propAng = 0;
        this.lightsOn = false;
    }

    get speed() { return Math.hypot(this.vel.x, this.vel.z); }
    forwardSpeed() { return this.vel.x * Math.sin(this.yaw) + this.vel.z * Math.cos(this.yaw); }
    gearLabel() { return this.health <= 0 ? '-' : 'F'; }
    place(x, y, z, yaw) {
        this.pos.set(x, this.restY(x, z), z); this.yaw = yaw; this.vel.set(0, 0, 0); this.yawRate = 0;
        this.prevPos.copy(this.pos); this.updateQuat(); this.prevQuat.copy(this.quat);
        void y;
    }
    updateQuat() { this.quat.setFromEuler(_eul.set(this.pitch, this.yaw, this.roll, 'YXZ')); }
    // where the hull rests: on the water, or on the ground where it is higher
    restY(x, z) { const w = this.world; return Math.max(w.waterLevelAt(x, z), w.plan.heightAt(x, z)) + 0.04; }
    // what is under the hull: 'water' (open), 'grass' (sawgrass in the shallows), 'mud', 'dry'
    surfaceAt(x, z) {
        const w = this.world, g = w.plan.heightAt(x, z), d = w.waterLevelAt(x, z) - g;
        if (d > 0.45) return 'water';
        if (d > 0.02) return w.plan.swampAt && w.plan.swampAt(x, z) > 0.4 ? 'grass' : 'water';
        if (d > -0.35) return 'mud';
        return 'dry';
    }

    step(dt) {
        const T = this.T, c = this.controls, world = this.world;
        this.prevPos.copy(this.pos); this.prevQuat.copy(this.quat);
        this.time = world.time;
        const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
        let vf = this.vel.x * fx + this.vel.z * fz, vs = this.vel.x * fz - this.vel.z * fx;
        const surf = this.surface = this.surfaceAt(this.pos.x, this.pos.z);
        const alive = this.health > 0;
        // the propeller's push: no reverse, the brake only checks it (a little backwards push at a standstill)
        const thr = alive ? clamp(c.throttle, 0, 1) : 0;
        let push = thr * T.power / Math.max(4, Math.abs(vf));
        if (c.brake > 0.05) push = -c.brake * T.mass * (vf > 0.5 ? 4.5 : 0.6);
        // drag by surface: water little, sawgrass more, mud a lot, dry ground grinds
        const k = surf === 'water' ? 1 : surf === 'grass' ? 1.35 : surf === 'mud' ? 2.6 : 9;
        const roll = surf === 'water' ? 0.03 : surf === 'grass' ? 0.08 : surf === 'mud' ? 0.35 : 1.6;
        const dragK = (T.power / (T.top ** 3)) * k;
        let aF = (push - dragK * vf * Math.abs(vf)) / T.mass - roll * vf;
        // (on dry ground only a little way, and only slowly)
        if (surf === 'dry' && Math.abs(vf) > 3.5) aF -= Math.sign(vf) * 6;
        // sideways: it slides, more on open water, less in the grass, hardly on land
        const side = surf === 'water' ? 1.5 : surf === 'grass' ? 2.3 : surf === 'mud' ? 3.5 : 7;
        let nvf = vf + aF * dt, nvs = vs - vs * Math.min(1, side * dt);
        // steering: the rudders in the propeller's wash and in the air going by
        const wash = 0.75 * thr + 0.35 * clamp(Math.abs(vf) / 10, 0, 1);
        const wantRate = -c.steer * 1.25 * wash * (surf === 'dry' ? 0.4 : 1);
        this.yawRate += (wantRate - this.yawRate) * Math.min(1, dt * 2.6);
        this.yaw = wrapAngle(this.yaw + this.yawRate * dt);
        // (back to the world in the old heading: the hull turns, its momentum does not at once, so it slides)
        this.vel.x = fx * nvf + fz * nvs;
        this.vel.z = fz * nvf - fx * nvs;
        const nfx = Math.sin(this.yaw), nfz = Math.cos(this.yaw);
        // the bank: climbing a steep one stops it
        const nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
        const g0 = world.plan.heightAt(this.pos.x, this.pos.z), g1 = world.plan.heightAt(nx, nz);
        const climb = (g1 - g0) / Math.max(1e-3, Math.hypot(nx - this.pos.x, nz - this.pos.z));
        if (g1 > world.waterLevelAt(nx, nz) && climb > 0.45) { this.hitThing(this.speed, nx, g1, nz); this.vel.multiplyScalar(-0.2); }
        else { this.pos.x = nx; this.pos.z = nz; }
        // the wind pushes it about when it is going slowly
        const W = world.weather;
        if (W && W.windSpeed > 0.5 && surf !== 'dry') { const lee = 0.03 * W.windSpeed * (1 - clamp(Math.abs(vf) / 10, 0, 0.8)); this.pos.x += W.windX * lee * dt; this.pos.z += W.windZ * lee * dt; }
        // trees, posts, piles, walls
        const cols = world.colliders.query(this.pos.x, this.pos.z, this.hl + 1);
        const y = this.pos.y;
        for (const col of cols) {
            if (col.y1 < y - 0.2 || col.y0 > y + 1.6) continue;
            for (const o of [0.55, -0.55]) {
                const px = this.pos.x + nfx * this.hl * o, pz = this.pos.z + nfz * this.hl * o;
                if (!circleVs(col, px, pz, this.hw * 0.9, hit)) continue;
                const vin = -(this.vel.x * hit.nx + this.vel.z * hit.nz);
                this.pos.x += hit.nx * hit.depth; this.pos.z += hit.nz * hit.depth;
                if (vin > 0) { this.vel.x += hit.nx * vin * 1.3; this.vel.z += hit.nz * vin * 1.3; this.hitThing(vin, px, y, pz); }
            }
        }
        // ride the surface: the water, or the ground under the hull; pitch and roll from it
        const ty = this.restY(this.pos.x, this.pos.z) + (surf === 'water' ? 0.02 * Math.sin(this.time * 3.1) : 0);
        this.pos.y += (ty - this.pos.y) * Math.min(1, dt * 8);
        const hF = this.restY(this.pos.x + nfx * this.hl, this.pos.z + nfz * this.hl), hB = this.restY(this.pos.x - nfx * this.hl, this.pos.z - nfz * this.hl);
        const hL = this.restY(this.pos.x + nfz * this.hw, this.pos.z - nfx * this.hw), hR = this.restY(this.pos.x - nfz * this.hw, this.pos.z + nfx * this.hw);
        const wantPitch = -Math.atan2(hF - hB, this.hl * 2) - clamp(vf / 60, 0, 0.06);
        const wantRoll = Math.atan2(hL - hR, this.hw * 2) + this.yawRate * Math.abs(vf) * 0.01;
        this.pitch += (wantPitch - this.pitch) * Math.min(1, dt * 5);
        this.roll += (wantRoll - this.roll) * Math.min(1, dt * 5);
        this.angVel.set(0, this.yawRate, 0);
        this.updateQuat();
        // the engine: idles, roars with the throttle; the propeller turns with it
        const wantRpm = alive ? 900 + thr * 2400 + Math.abs(vf) / T.top * 300 : 0;
        this.rpm += (wantRpm - this.rpm) * Math.min(1, dt * 3);
        this.propAng = (this.propAng + this.rpm / 60 * Math.PI * 2 * dt) % (Math.PI * 2);
        this.spray = surf === 'water' || surf === 'grass' ? clamp(Math.abs(vf) / 12, 0, 1) : 0;
    }
    hitThing(v, x, y, z) {
        if (v < 2.5) return;
        if (v > 5) this.health = Math.max(0, this.health - (v - 5) * 7);
        if (this.onCrash) this.onCrash(this, v, x, y + 0.5, z);
    }

    syncVisual(alpha) {
        this.group.position.lerpVectors(this.prevPos, this.pos, alpha);
        this.group.quaternion.slerpQuaternions(this.prevQuat, this.quat, alpha);
        this.prop.rotation.z = this.propAng;
        this.rider.visible = this.driver === 'player' || this.driver === 'police' || this.driver === 'ai';
        this.material.userData.uState.value.set(this.lightsOn ? 1 : 0, 0, this.police && this.siren ? 1 : 0, 0);
        this.material.userData.uNight.value = this.world.sky.dusk;
    }
    hud() { const mph = this.speed * 2.237; return { name: this.name, speed: this.speed, rpm: this.rpm, redline: 3600, gear: this.gearLabel(), extra: `${mph.toFixed(0)} mph · ${this.surface}${this.health < 100 ? ` · hull ${Math.round(this.health)}%` : ''}`, maxDial: 120 }; }
    reset() { this.vel.set(0, 0, 0); }
}
