// What a mission puts into the world: cars driven by the mission (a target that flees, a
// convoy that keeps to its route, a car to be followed), armed people who hold a spot and
// shoot back, people who only stand and talk, and things lying about to be picked up.
//
// Everything here is made from what the game already has: physics cars from the
// catalogue (spawned only once the worker has grown the model's body, so no frame grows
// one), the pavement people (peds.js) for the armed ones, the figures of people.js for
// the others, and a few small meshes made while the game loads. A route is found with
// the waypoints' own search (nav.js RouteSearch), a slice of it a frame.

import * as THREE from 'three';
import { RouteSearch } from '../nav.js';
import { clamp, wrapAngle } from '../../core/rng.js';
import { isBuilt } from '../../vehicles/carbody.js';
import { prebuild } from '../../vehicles/carprebuild.js';
import { rosterLook } from '../humanroster.js';

const _p = new THREE.Vector3();

// ---------------------------------------------------------------------- cars
// A car the mission drives. spec: { kind, paint, mode: 'route' | 'flee' | 'park' | 'follow',
// to: { x, z } (route), speed (m/s), lead (a car this one follows), hp (damage at which it
// is stopped), armoured }
export class MissionCars {
    constructor(game) {
        this.game = game;
        this.search = new RouteSearch(game.world.plan);
        this.queue = [];         // cars waiting for a route
        this.searching = null;
        this.list = [];
        this.pending = [];       // { spec, x, z, yaw, wait, cb }
    }
    want(kind) { try { prebuild.want(kind, 0, { whole: true }); } catch (e) { /* grown on demand */ } }
    ready(kind) { try { return isBuilt(kind, 0); } catch (e) { return true; } }

    // Ask for a car; it comes when its body is ready (or after a few seconds anyway).
    spawn(spec, x, z, yaw, cb) {
        this.want(spec.kind);
        const p = { spec, x, z, yaw, wait: 0, cb, car: null };
        this.pending.push(p);
        return p;
    }
    make(p) {
        const g = this.game, s = p.spec;
        if (g.parked) g.parked.clearAround(p.x, p.z, 6);
        const car = g.spawnCar(s.kind, p.x, p.z, p.yaw, { paint: s.paint ?? 0x2a2c30, finish: s.finish || 'metallic', tint: s.tint ?? 0.5, physical: false });
        car.mission = true; car.npc = s.mode !== 'park'; car.wokeAt = g.realTime;
        car.hasDriver = s.mode !== 'park';
        car.controls.handbrake = s.mode === 'park' ? 1 : 0;
        if (s.mode === 'park') { car.controls.brake = 1; car.npcBrake = true; }
        car.ai = { mode: s.mode || 'route', to: s.to || null, speed: s.speed || 16, lead: s.lead || null, pts: null, wp: 0, stuck: 0, rev: 0, flee: 0, gap: s.gap || 14, hp: s.hp || 0 };
        if (s.armoured && car.spec) { car.spec.mass = (car.spec.mass || 1500) * 1.6; }
        this.list.push(car);
        p.car = car;
        if (p.cb) p.cb(car);
        if (car.ai.mode === 'route' && car.ai.to) this.route(car, car.ai.to);
        return car;
    }
    route(car, to) { car.ai.to = to; car.ai.pts = null; car.ai.wp = 0; if (!this.queue.includes(car)) this.queue.push(car); }
    remove(car) {
        const i = this.list.indexOf(car);
        if (i >= 0) this.list.splice(i, 1);
        const q = this.queue.indexOf(car); if (q >= 0) this.queue.splice(q, 1);
        if (this.searching === car) this.searching = null;
        const g = this.game;
        if (g.vehicle === car) { car.mission = false; return; }      // (the player is in it: it is his to keep)
        if (g.vehicles.includes(car)) g.removeVehicle(car);
    }
    clear() {
        for (const c of this.list.slice()) this.remove(c);
        this.pending.length = 0; this.queue.length = 0; this.searching = null;
    }

    update(dt) {
        const g = this.game;
        // one waiting car a frame, once its body is there
        for (let i = 0; i < this.pending.length; i++) {
            const p = this.pending[i];
            p.wait += dt;
            if (this.ready(p.spec.kind) || p.wait > 5 || g.noDraw) { this.pending.splice(i, 1); this.make(p); break; }
        }
        // routes: a slice of a search a frame
        if (!this.searching && this.queue.length) {
            const car = this.queue.shift();
            if (g.vehicles.includes(car)) {
                const c = car.group.position, to = car.ai.to;
                if (to && this.search.begin(c.x, c.z, to.x, to.z, true, Math.sin(car.yaw), Math.cos(car.yaw))) this.searching = car;
            }
        }
        if (this.searching) {
            const st = this.search.step(1500);
            if (st !== 'busy') {
                const car = this.searching;
                this.searching = null;
                car.ai.pts = st === 'done' ? this.search.points([]) : [{ x: car.ai.to.x, z: car.ai.to.z }];
                car.ai.wp = car.ai.pts.length > 1 ? 1 : 0;
            }
        }
        for (const car of this.list) if (g.vehicles.includes(car) && g.vehicle !== car) this.drive(car, dt);
    }

    // Steer a mission car: along its route, away from the player, behind its lead, or not at all.
    drive(car, dt) {
        const g = this.game, ai = car.ai, ctl = car.controls, c = car.group.position;
        if (car.wreck || car.fire || ai.mode === 'park' || ai.stopped || (ai.hp && car.damage >= ai.hp)) {
            ctl.throttle = 0; ctl.brake = 1; ctl.handbrake = 1; ctl.steer = 0; car.npcBrake = true;
            if (ai.hp && car.damage >= ai.hp) ai.stopped = true;
            return;
        }
        const P = g.playerPos();
        let gx = c.x, gz = c.z, vDes = ai.speed;
        if (ai.mode === 'flee') {
            // somewhere far, away from the player; a new somewhere when it is reached or stale
            ai.flee -= dt;
            if (!ai.to || ai.flee <= 0 || Math.hypot(ai.to.x - c.x, ai.to.z - c.z) < 30) {
                const ax = c.x - P.x, az = c.z - P.z, l = Math.hypot(ax, az) || 1;
                const a = Math.atan2(ax / l, az / l) + (Math.random() - 0.5) * 1.2;
                const nr = g.world.plan.nearestRoad(c.x + Math.sin(a) * 700, c.z + Math.cos(a) * 700, 500);
                if (nr) this.route(car, { x: nr.x, z: nr.z });
                ai.flee = 14;
            }
            const d = Math.hypot(P.x - c.x, P.z - c.z);
            vDes = d < 60 ? ai.speed * 1.25 : ai.speed;
        }
        if (ai.mode === 'follow' && ai.lead && g.vehicles.includes(ai.lead)) {
            const L = ai.lead.group.position, d = Math.hypot(L.x - c.x, L.z - c.z);
            gx = L.x; gz = L.z;
            vDes = clamp((d - ai.gap) * 0.8 + ai.lead.speed, 0, ai.speed * 1.3);
        } else if (ai.pts && ai.wp < ai.pts.length) {
            const n = ai.pts[ai.wp];
            gx = n.x; gz = n.z;
            if (Math.hypot(n.x - c.x, n.z - c.z) < 12) ai.wp++;
            if (ai.wp >= ai.pts.length) ai.arrived = true;
        } else if (ai.pts) { ai.arrived = true; vDes = 0; }
        else vDes = Math.min(vDes, 4);         // (no route yet: creep)
        const want = Math.atan2(gx - c.x, gz - c.z);
        let err = wrapAngle(want - car.yaw);
        const look = 9 + car.speed * 0.5, cols = g.world.colliders;
        const probe = (ang) => cols.raycast(c.x, c.y + 0.6, c.z, c.x + Math.sin(car.yaw + ang) * look, c.y + 0.6, c.z + Math.cos(car.yaw + ang) * look, 1.0);
        if (probe(0) < 1) err += probe(0.45) > probe(-0.45) ? 0.6 : -0.6;
        if (ai.rev > 0) { ai.rev -= dt; ctl.throttle = 0; ctl.brake = 1; ctl.steer = clamp(err * 1.5, -1, 1); ctl.handbrake = 0; return; }
        ctl.steer = clamp(-err * 2.2, -1, 1);
        vDes *= 1 - Math.min(Math.abs(err), 1.3) / 1.8;
        if (ai.arrived && ai.mode === 'route') vDes = 0;
        const v = car.forwardSpeed();
        ctl.throttle = v < vDes ? 1 : 0;
        ctl.brake = v > vDes + 2 ? clamp((v - vDes) / 5, 0, 1) : 0;
        ctl.handbrake = vDes === 0 && v < 1 ? 1 : 0;
        if (car.speed < 0.8 && ctl.throttle > 0) { ai.stuck += dt; if (ai.stuck > 2.4) { ai.stuck = 0; ai.rev = 1.3; } } else ai.stuck = 0;
    }
}

// ---------------------------------------------------------------------- armed people
// People who hold a spot and shoot at the player: the pavement crowd's own people (one
// draw call for all of them), held where they were put, with a pistol's flash and sound.
export class Hostiles {
    constructor(game) {
        this.game = game;
        this.list = [];          // { p, x, z, yaw, hp, fire, dead, tag, accuracy }
        this.hit = { t: 0, kind: null, ref: null, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, head: false };
    }
    add(x, z, o = {}) {
        const h = { p: null, x, z, yaw: o.yaw || 0, hp: o.hp || 70, fire: 1 + Math.random() * 1.5, dead: false, tag: o.tag || '', accuracy: o.accuracy ?? 0.25, range: o.range || 42, armed: o.armed !== false, passive: !!o.passive };
        this.list.push(h);
        this.place(h);
        return h;
    }
    place(h) {
        const g = this.game, peds = g.peds;
        if (!peds || h.dead) return;
        const nr = g.world.plan.nearestRoad(h.x, h.z, 80);
        if (!nr) return;
        const p = peds.spawnAt(nr.edge, 1, nr.t * nr.edge.len, 1);
        if (!p) return;
        p.x = h.x; p.z = h.z; p.y = g.world.groundAt(h.x, h.z, 60);
        p.mode = 'idle'; p.idle = 1e9; p.hp = h.hp; p.mission = true; p.yaw = h.yaw; p.wave = 0;
        h.p = p;
    }
    alive() { let n = 0; for (const h of this.list) if (!h.dead) n++; return n; }
    clear() {
        const peds = this.game.peds;
        for (const h of this.list) if (h.p && peds) { const i = peds.list.indexOf(h.p); if (i >= 0 && !h.dead) peds.remove(i); }
        this.list.length = 0;
    }
    kill(h) {
        // (a test, or the end of a mission that is called off: as if shot)
        if (h.dead) return;
        if (!h.p) this.place(h);
        if (h.p && this.game.peds) this.game.peds.shot(h.p, 999, 1, 0, true);
        else h.dead = true;
    }
    update(dt) {
        const g = this.game, peds = g.peds;
        if (!peds) return;
        const P = g.playerPos();
        for (const h of this.list) {
            if (h.dead) continue;
            const p = h.p;
            if (p && !peds.list.includes(p)) { if (p.mode === 'dead') { h.dead = true; continue; } h.p = null; }
            if (!h.p) {
                // gone with the crowd (too far, or the cast changed): back when the player is near again
                if ((P.x - h.x) ** 2 + (P.z - h.z) ** 2 < 140 * 140) this.place(h);
                continue;
            }
            if (p.mode === 'dead') { h.dead = true; continue; }
            if (p.mode === 'flee' || p.mode === 'walk') { p.mode = 'idle'; p.idle = 1e9; p.x += (h.x - p.x) * 0.1; p.z += (h.z - p.z) * 0.1; }
            if (p.mode !== 'idle' || h.passive || !h.armed) continue;
            const dx = P.x - p.x, dz = P.z - p.z, d = Math.hypot(dx, dz);
            if (d > h.range) continue;
            p.yaw = Math.atan2(dx, dz);
            if (g.people && g.people.gesture) g.people.gesture(p, 'aim', 0.6);
            h.fire -= dt;
            if (h.fire > 0) continue;
            h.fire = 0.9 + Math.random() * 1.4;
            this.shoot(h, p, P, d);
        }
    }
    shoot(h, p, P, d) {
        const g = this.game, W = g.weapons;
        if (!W || W.down) return;
        const my = p.y + 1.35, ty = P.y + (g.mode === 'drive' ? 1.0 : 1.3);
        const cols = g.world.colliders;
        if (cols && cols.raycast(p.x, my, p.z, P.x, ty, P.z, 0.5) < 1) return;       // (no line of sight: no shot)
        let dx = P.x - p.x, dy = ty - my, dz = P.z - p.z;
        const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
        const near = Math.max(0, 1 - g.camera.position.distanceTo(_p.set(p.x, my, p.z)) / 140);
        if (W.fx) W.fx.flash(p.x + dx * 0.6, my, p.z + dz * 0.6, dx, dy, dz, 0.26);
        if (W.sound) W.sound.shot('pistol', false, 0.25 + 0.75 * near);
        let chance = Math.max(0.05, Math.min(h.accuracy + 0.1, h.accuracy + 0.15 - d / 120));
        if (g.mode === 'drive') chance *= 0.5;
        if (Math.random() < chance) {
            if (W.fx) W.fx.tracer(p.x, my, p.z, P.x, ty, P.z, 0.03, 0.07);
            W.damagePlayer(g.mode === 'drive' ? 2 + Math.random() * 2 : 5 + Math.random() * 4, p.x, p.z);
        } else if (W.sound && W.sound.whizz) W.sound.whizz();
    }
}

// ---------------------------------------------------------------------- people who only stand there
export class Extras {
    constructor(game) { this.game = game; this.list = []; }
    add(rosterId, x, z, yaw, o = {}) {
        const g = this.game;
        if (!g.people) return null;
        const look = rosterId ? rosterLook(rosterId) : g.people.lookAt(x, z);
        const a = g.people.actor(look);
        const e = { a, x, z, yaw, act: o.act || 'phone', gone: false, near: 0, tag: o.tag || '' };
        a.update = (dt) => {
            const fig = a.fig;
            if (e.gone) { fig.visible = false; return; }
            fig.visible = true; fig.detail = 1; fig.parent = null;
            fig.pos.set(e.x, g.world.groundAt(e.x, e.z, 500), e.z);
            const P = g.playerPos();
            const close = (P.x - e.x) ** 2 + (P.z - e.z) ** 2 < 36;
            // speaking in a scene: to the player, with hands, head and face (missions.js say())
            if (e.talking > 0) e.talking -= dt;
            const talk = e.talking > 0;
            fig.yaw = close || talk ? Math.atan2(P.x - e.x, P.z - e.z) : e.yaw;
            a.anim.play('stand', {}, 0.3);
            a.anim.playUpperBody(talk || close ? 'talk' : e.act);
            if (a.anim.playFace && talk !== e.faced) { e.faced = talk; a.anim.playFace(talk ? 'talk' : 'neutral'); }
        };
        this.list.push(e);
        return e;
    }
    clear() { const g = this.game; for (const e of this.list) if (g.people) g.people.release(e.a); this.list.length = 0; }
}

// ---------------------------------------------------------------------- things to pick up
// A few boxes made while the game loads: a case, a parcel, a bag; shown where a mission
// puts them and turning slowly.
export class Items {
    constructor(game) {
        this.game = game;
        const mats = {
            case: new THREE.MeshStandardMaterial({ color: 0x2a2d33, metalness: 0.7, roughness: 0.35 }),
            parcel: new THREE.MeshStandardMaterial({ color: 0xa47a46, roughness: 0.9 }),
            bag: new THREE.MeshStandardMaterial({ color: 0x1b3a26, roughness: 0.8 }),
            gear: new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.6, emissive: 0x401800 }),
        };
        const geos = { case: new THREE.BoxGeometry(0.5, 0.38, 0.14), parcel: new THREE.BoxGeometry(0.45, 0.3, 0.35), bag: new THREE.BoxGeometry(0.55, 0.32, 0.3), gear: new THREE.BoxGeometry(0.6, 0.45, 0.4) };
        this.group = new THREE.Group(); this.group.name = 'missions:items';
        this.pool = [];
        for (const k of Object.keys(mats)) for (let i = 0; i < 3; i++) {
            const m = new THREE.Mesh(geos[k], mats[k]); m.visible = false; m.castShadow = true; m.userData.kind = k;
            this.group.add(m); this.pool.push(m);
        }
        game.scene.add(this.group);
        this.live = [];
    }
    put(kind, x, z, y) {
        const m = this.pool.find((q) => !q.visible && q.userData.kind === kind) || this.pool.find((q) => !q.visible);
        if (!m) return null;
        const it = { kind, x, z, y: y ?? this.game.world.groundAt(x, z, 500), mesh: m, taken: false };
        m.visible = true; m.position.set(x, it.y + 0.35, z);
        this.live.push(it);
        return it;
    }
    take(it) { if (!it) return; it.taken = true; it.mesh.visible = false; const i = this.live.indexOf(it); if (i >= 0) this.live.splice(i, 1); }
    clear() { for (const it of this.live) it.mesh.visible = false; this.live.length = 0; }
    update(t) { for (const it of this.live) { it.mesh.rotation.y = t * 1.5; it.mesh.position.y = it.y + 0.4 + Math.sin(t * 2.2) * 0.08; } }
}
