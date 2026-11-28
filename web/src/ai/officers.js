// Police officers on foot. From three stars on, when guns are involved, a patrol car
// that pulls up near the player lets its two officers out: they stand by the car, draw
// and return fire. Hit, an officer goes down; when the player gets away they go back to
// the car and the chase goes on. All of them are one instanced crowd and one instanced
// pistol: two draw calls however many there are (never more than eight).

import * as THREE from 'three';
import { makeCrowd, setLook, lookDirty, gunHand } from '../game/characters.js';
import { gunParts, gunGeometry, gunMaterial, GUN_SCALE } from '../game/gunmesh.js';
import { gunOf } from '../game/weapondata.js';
import { wrapAngle } from '../core/rng.js';

const MAX = 8;
const SKINS = [0xf1c8a8, 0xe0ac86, 0xc68c64, 0x9a6a46, 0x6e4a32];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0), _e = new THREE.Euler();
const _hand = { x: 0, y: 0, z: 0 }, _f = new THREE.Vector3();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

export class Officers {
    constructor(game) {
        this.game = game;
        this.world = game.world;
        this.mesh = makeCrowd(MAX);
        this.mesh.count = MAX;
        this.mesh.castShadow = true;
        game.scene.add(this.mesh);
        // the service pistol, once for all of them
        this.spec = gunParts(gunOf('glock17'), {});
        this.guns = new THREE.InstancedMesh(gunGeometry(this.spec), gunMaterial(), MAX);
        this.guns.frustumCulled = false; this.guns.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        game.scene.add(this.guns);
        this.mesh.visible = false; this.guns.visible = false;      // nobody out: nothing drawn
        for (let i = 0; i < MAX; i++) { this.mesh.setMatrixAt(i, ZERO); this.guns.setMatrixAt(i, ZERO); }
        this.list = [];
        this.free = [];
        for (let i = MAX - 1; i >= 0; i--) this.free.push(i);
        this.hit = { t: 0, kind: null, ref: null, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, head: false };
        this.warned = false;
    }

    clear() {
        for (const o of this.list) { this.free.push(o.slot); this.mesh.setMatrixAt(o.slot, ZERO); this.guns.setMatrixAt(o.slot, ZERO); if (o.unit) { o.unit.hold = false; o.unit.crew = 0; } }
        this.list.length = 0;
        this.mesh.visible = false; this.guns.visible = false;
        this.mesh.instanceMatrix.needsUpdate = true; this.guns.instanceMatrix.needsUpdate = true;
        this.warned = false;
    }

    // Two officers get out on the side of the car away from the player.
    deploy(u, P) {
        const car = u.car, c = car.group.position, yaw = car.yaw;
        const fx = Math.sin(yaw), fz = Math.cos(yaw), sx = Math.cos(yaw), sz = -Math.sin(yaw);
        const side = (P.x - c.x) * sx + (P.z - c.z) * sz > 0 ? -1 : 1;
        const off = (car.hw || 1) + 0.75;
        let n = 0;
        for (const along of [1.0, -1.1]) {
            if (!this.free.length) break;
            const slot = this.free.pop();
            const x = c.x + sx * side * off + fx * along, z = c.z + sz * side * off + fz * along;
            setLook(this.mesh, slot, { skin: SKINS[Math.floor(Math.random() * SKINS.length)], shirt: 0x1a2b52, pants: 0x10182c, hair: 0x14161c });
            this.list.push({ slot, unit: u, x, z, y: this.world.groundAt(x, z, c.y + 1), yaw: Math.atan2(P.x - x, P.z - z), hx: x, hz: z, mode: 'out', hp: 70, fire: 1.1 + Math.random() * 0.8, timer: 0, down: 0, pitch: -0.9, phase: Math.random() * 6, cur: 0, vx: 0, vz: 0, pool: false });
            n++;
        }
        lookDirty(this.mesh);
        if (n) {
            u.hold = true; u.crew = n;
            if (!this.warned) { this.warned = true; this.game.ui.message('The police are shooting back: get into cover', 3); }
        }
    }

    // An officer is hit (or shoved). Returns true if it killed.
    shot(o, dmg, dx, dz, head, shove) {
        const g = this.game;
        if (o.mode === 'dead') return false;
        if (g.police) g.police.crime('shootcop', g.playerPos());
        const l = Math.hypot(dx, dz) || 1;
        o.vx = dx / l * 2; o.vz = dz / l * 2;
        if (shove) { o.mode = 'down'; o.timer = 4; o.yaw = Math.atan2(-dx, -dz); return false; }
        o.hp -= dmg * (head ? 4 : 1);
        if (o.hp <= 0) { o.mode = 'dead'; o.timer = 0; o.yaw = Math.atan2(-dx, -dz); this.left(o); return true; }
        // wounded: down for a while, then back to the car
        if (o.hp < 35) { o.mode = 'down'; o.timer = 9 + Math.random() * 5; o.yaw = Math.atan2(-dx, -dz); }
        else o.fire = Math.max(o.fire, 1.2);
        return false;
    }

    // One fewer in the car's crew: a car with nobody left is out of the chase.
    left(o) {
        const u = o.unit;
        if (!u) return;
        o.unit = null;
        u.crew--;
        if (u.crew <= 0) { u.hold = false; u.empty = true; }
    }
    // Back in the car.
    board(o, i) {
        const u = o.unit;
        this.free.push(o.slot);
        this.mesh.setMatrixAt(o.slot, ZERO); this.guns.setMatrixAt(o.slot, ZERO);
        this.list.splice(i, 1);
        if (u && !this.list.some((q) => q.unit === u)) { u.hold = false; u.again = this.game.realTime + 5; }
    }

    update(dt, game) {
        const pol = game.police, W = game.weapons;
        const P = game.playerPos();
        const hostile = !!pol && pol.wanted >= 3 && pol.gunCrime && !(W && W.down);
        if (!hostile && !this.list.length) { this.warned = false; return; }
        const pv = game.mode === 'drive' && game.vehicle ? game.vehicle.vel : game.player.vel;
        const pSpeed = Math.hypot(pv.x, pv.z);
        if (hostile) {
            for (const u of pol.units) {
                if (u.hold || u.empty || game.vehicle === u.car || game.realTime < (u.again || 0)) continue;
                const c = u.car.group.position;
                if (u.sees && u.car.speed < 7 && c.distanceTo(P) < 42 && pSpeed < 12 && this.free.length >= 2) this.deploy(u, P);
            }
        }
        const cam = game.camera.position;
        game.camera.getWorldDirection(_f);
        const ty = P.y + (game.mode === 'drive' ? 0.5 : 1.15);
        for (let i = this.list.length - 1; i >= 0; i--) {
            const o = this.list[i];
            const dx = P.x - o.x, dz = P.z - o.z, dist = Math.hypot(dx, dz);
            const gone = o.unit && !pol.units.includes(o.unit);
            if (o.mode === 'dead') {
                o.timer += dt;
                o.down = Math.min(1, o.down + dt * 4);
                o.x += o.vx * dt; o.z += o.vz * dt; o.vx *= Math.max(0, 1 - dt * 4); o.vz *= Math.max(0, 1 - dt * 4);
                if (!o.pool && o.timer > 0.7) { o.pool = true; if (W) W.bloodPool(o.x, o.y, o.z); }
                const behind = (o.x - cam.x) * _f.x + (o.z - cam.z) * _f.z < 0;
                if (o.timer > 90 || dist > 90 || (o.timer > 12 && behind)) { this.free.push(o.slot); this.mesh.setMatrixAt(o.slot, ZERO); this.guns.setMatrixAt(o.slot, ZERO); this.list.splice(i, 1); }
                continue;
            }
            if (o.mode === 'down') {
                o.timer -= dt;
                o.down = Math.min(1, o.down + dt * 5);
                o.x += o.vx * dt; o.z += o.vz * dt; o.vx *= Math.max(0, 1 - dt * 4); o.vz *= Math.max(0, 1 - dt * 4);
                if (o.timer <= 0) { o.down = Math.max(0, o.down - dt * 2); if (o.down <= 0) { o.mode = o.hp < 35 ? 'back' : 'out'; o.fire = 1.5; } }
                continue;
            }
            o.down = 0;
            if (o.mode === 'out' && (!hostile || gone || dist > 80 || (pSpeed > 12 && dist > 30))) { o.mode = 'back'; o.timer = 0; }
            if (o.mode === 'back') {
                // to the car door, and in (or simply away, if the car has gone)
                o.timer += dt;
                const u = o.unit;
                if (u && !gone) { const c = u.car.group.position; o.hx = c.x + (o.hx - c.x) * 0.98; o.hz = c.z + (o.hz - c.z) * 0.98; }
                const bx = o.hx - o.x, bz = o.hz - o.z, bd = Math.hypot(bx, bz);
                if (bd < 0.5 || o.timer > 6 || gone) { this.board(o, i); continue; }
                o.x += bx / bd * 4.5 * dt; o.z += bz / bd * 4.5 * dt;
                o.yaw = Math.atan2(bx, bz); o.cur = 4.5; o.phase += dt * 10; o.pitch = -0.9;
                o.y = this.world.groundAt(o.x, o.z, o.y + 1);
                continue;
            }
            // stunned (a stun grenade, tear gas: game/ordnance.js): hands over the eyes, no shooting
            if (o.stun > 0) { o.stun -= dt; o.cur = 0; o.pitch += (0.9 - o.pitch) * Math.min(1, dt * 6); o.fire = Math.max(o.fire, 0.8); continue; }
            // another target the game offers (one of the AI crew on a job: crew4/squad.js), nearer than the player
            const T = game.copTarget ? game.copTarget(o) : null;
            if (T) { this.atCrew(o, T, dt, game); continue; }
            // out: face the player, bring the pistol up, fire when there is a line of sight
            o.cur = 0;
            o.yaw += wrapAngle(Math.atan2(dx, dz) - o.yaw) * Math.min(1, dt * 6);
            const want = Math.atan2(ty - (o.y + 1.45), Math.max(1, dist));
            o.pitch += (want - o.pitch) * Math.min(1, dt * 5);
            o.fire -= dt;
            if (o.fire <= 0 && Math.abs(o.pitch - want) < 0.2) {
                o.fire = 0.9 + Math.random() * 1.1;
                const O = game.ordnance;
                const clear = this.world.colliders.raycast(o.x, o.y + 1.5, o.z, P.x, ty, P.z, 1.2) >= 1 && !(O && O.clouds.length && O.blocks(o.x, o.y + 1.5, o.z, P.x, ty, P.z));
                if (clear && dist < 85 && W) this.fireAt(o, P, ty, dist, pSpeed, game);
            }
        }
        this.draw();
    }

    // Face and fire at a crew member T ({ x, y, z, hit(dmg), near() }).
    atCrew(o, T, dt, game) {
        const W = game.weapons, dx = T.x - o.x, dz = T.z - o.z, d = Math.hypot(dx, dz), ty = T.y + 1.15;
        o.cur = 0;
        o.yaw += wrapAngle(Math.atan2(dx, dz) - o.yaw) * Math.min(1, dt * 6);
        const want = Math.atan2(ty - (o.y + 1.45), Math.max(1, d));
        o.pitch += (want - o.pitch) * Math.min(1, dt * 5);
        o.fire -= dt;
        if (o.fire > 0 || Math.abs(o.pitch - want) > 0.2 || !W || d > 85) return;
        o.fire = 0.9 + Math.random() * 1.1;
        if (this.world.colliders.raycast(o.x, o.y + 1.5, o.z, T.x, ty, T.z, 1.2) < 1) return;
        gunHand(o.pitch, false, _hand);
        const cy = Math.cos(o.yaw), sy = Math.sin(o.yaw), mz = _hand.z + this.spec.muzzle.z;
        const mx = o.x + _hand.x * cy + mz * sy, my = o.y + _hand.y + 0.05, mzw = o.z - _hand.x * sy + mz * cy;
        const l = Math.hypot(T.x - mx, ty - my, T.z - mzw) || 1;
        W.fx.flash(mx, my, mzw, (T.x - mx) / l, (ty - my) / l, (T.z - mzw) / l, 0.26);
        W.sound.at(_p.set(mx, my, mzw)).shot('pistol', false, 1);
        if (T.near) T.near();
        if (Math.random() < Math.max(0.06, Math.min(0.32, 0.4 - d / 90))) { W.fx.tracer(mx, my, mzw, T.x, ty, T.z, 0.03, 0.07); if (T.hit) T.hit(7 + Math.random() * 3); }
        else W.fx.tracer(mx, my, mzw, T.x + (Math.random() - 0.5) * 1.5, ty + Math.random() * 0.6, T.z + (Math.random() - 0.5) * 1.5, 0.03, 0.07);
    }

    fireAt(o, P, ty, dist, pSpeed, game) {
        const W = game.weapons, S = GUN_SCALE;
        // the muzzle, in front of the raised hand
        gunHand(o.pitch, false, _hand);
        const cy = Math.cos(o.yaw), sy = Math.sin(o.yaw);
        const mz = _hand.z + this.spec.muzzle.z * S;
        const mx = o.x + _hand.x * cy + mz * sy, my = o.y + _hand.y + 0.05, mzw = o.z - _hand.x * sy + mz * cy;
        let dx = P.x - mx, dy = ty - my, dz = P.z - mzw;
        const l = Math.hypot(dx, dy, dz) || 1;
        dx /= l; dy /= l; dz /= l;
        W.fx.flash(mx, my, mzw, dx, dy, dz, 0.26);
        W.sound.at(_p.set(mx, my, mzw)).shot('pistol', false, 1);      // (from the muzzle: the spatial pool does the distance)
        if (game.peds) game.peds.scare(_p.set(o.x, o.y, o.z), 25);
        let chance = Math.max(0.06, Math.min(0.36, 0.45 - dist / 90));
        if (pSpeed > 4) chance *= 0.55;
        if (game.mode === 'drive') chance *= 0.5;
        if (Math.random() < chance) {
            W.fx.tracer(mx, my, mzw, P.x, ty, P.z, 0.03, 0.07);
            if (game.mode === 'drive' && game.vehicle) {
                // into the car: a hole in it, and the player hurt less
                const H = W.cast(mx, my, mzw, dx, dy, dz, l + 3, this.hit, o.unit ? o.unit.car : null);
                if (H.kind === 'vehicle') W.vehicleHit(H.ref, H, dx, dy, dz, 22, false);
                W.damagePlayer(3 + Math.random() * 3, o.x, o.z);
            } else W.damagePlayer(6 + Math.random() * 4, o.x, o.z);
        } else {
            // a miss: a bullet that goes by and lands somewhere behind
            const a = Math.random() * 6.283, r = 0.04 + Math.random() * 0.07;
            dx += Math.cos(a) * r; dy += Math.abs(Math.sin(a)) * r * 0.6; dz += Math.sin(a) * r;
            const k = Math.hypot(dx, dy, dz); dx /= k; dy /= k; dz /= k;
            const H = W.cast(mx, my, mzw, dx, dy, dz, 110, this.hit, o.unit ? o.unit.car : null);
            const far = H.kind ? H.t : 110;
            W.fx.tracer(mx, my, mzw, mx + dx * far, my + dy * far, mzw + dz * far, 0.03, 0.07);
            if (H.kind && H.kind !== 'officer') W.impact(H, dx, dy, dz, 22, false);
            W.sound.whizz();
        }
    }

    draw() {
        const a = this.mesh.geometry.attributes.aAnim, S = GUN_SCALE;
        this.mesh.visible = this.guns.visible = this.list.length > 0;
        for (const o of this.list) {
            _q.setFromAxisAngle(_y, o.yaw);
            _m.compose(_p.set(o.x, o.y, o.z), _q, _s);
            this.mesh.setMatrixAt(o.slot, _m);
            const armed = o.mode === 'out' || o.mode === 'back';
            a.setXYZW(o.slot, o.phase, Math.min(1.2, o.cur / 4.5), o.down, armed ? 3 + o.pitch : 0);
            if (armed) {
                gunHand(o.pitch, false, _hand);
                const cy = Math.cos(o.yaw), sy = Math.sin(o.yaw);
                _p.set(o.x + _hand.x * cy + _hand.z * sy, o.y + _hand.y, o.z - _hand.x * sy + _hand.z * cy);
                _q.setFromEuler(_e.set(-o.pitch, o.yaw, 0, 'YXZ'));
                _m.compose(_p, _q, _s);
                this.guns.setMatrixAt(o.slot, _m);
            } else this.guns.setMatrixAt(o.slot, ZERO);
        }
        void S;
        a.needsUpdate = true;
        this.mesh.instanceMatrix.needsUpdate = true;
        this.guns.instanceMatrix.needsUpdate = true;
    }

    blips(out) { for (const o of this.list) if (o.mode !== 'dead') out.push({ x: o.x, z: o.z, color: '#3a7bff', size: 2.5, cat: 'police', label: 'Police', kind: 'officer on foot' }); }
}
