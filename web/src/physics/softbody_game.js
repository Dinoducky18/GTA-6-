// The hook between the game and the soft-body physics. On while settings.softBody is true
// (the default; it is not in the settings screen: game.settings.softBody = false from the
// console, or in the saved settings, turns it off). web/README.md, "The seam with the
// game", says what each part of this file is there for; web/test/softbody_seam.mjs checks it.
//
// softbodyFrame(game, dt) is called once per frame by the game loop. When the setting is
// on it keeps a SoftbodyHost, promotes the player's car, the physics cars near it and
// those that have just been hit to soft bodies (up to the quality's cap) and demotes
// them again when they are far away.
// A promoted Car keeps its place in game.vehicles and everything else the game knows of
// it (camera, HUD, sound, police, collisions with cheap-model vehicles) by having its
// step() and syncVisual() replaced:
//   - step(): no physics of its own; copies the soft body's position, attitude, speed,
//     rpm, gear, skid and damage into the Car's fields, and passes on what the game did
//     to it (a push from a rigid car, a reset onto the road).
//   - syncVisual(): places the Car's group from the soft body's frame and deforms the
//     body mesh from the cage: through car.setCage(cage, handle) if the car's mesh has
//     that function, else by moving the body geometry's vertices here. It ends, as the
//     Car's own does, with the lamps and the game's per-frame part update (doors opened
//     by hand, indicators, reversing lamps, the roof lamps' clock, window tint).
// Demoting puts the original methods back and hands the Car its rigid state and damage.

import * as THREE from 'three';
import { SoftbodyHost } from './softbody_worker.js';
import { SOFT } from './softbody.js';
import { SOFTVEHICLE } from './softbody_vehicle.js';
import { obbVs } from '../world/collision.js';
import { updateParts } from '../vehicles/carparts.js';
import { bindLattice, warmSoftCage } from '../vehicles/cage.js';
import { detachPart } from '../vehicles/carparts.js';
import { crumpleSoon } from '../vehicles/crumple.js';
import { crashDetailOf } from '../core/settings.js';
import { workersAllowed, threads } from '../core/threads.js';
import { surfaceAt, SURFACE } from '../vehicles/realperf.js';

const NEAR = 30, FAR = 45;        // metres from the player: promote inside NEAR, demote beyond FAR
const HIT_RANGE = 90;             // a physics car that has just been hit within this range is promoted too
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _e = new THREE.Vector3();
const contact = { nx: 0, nz: 0, depth: 0, px: 0, pz: 0 };

function makeHost(game) {
    const world = game.world;
    const env = {
        height: (x, z, y) => world.groundAt(x, z, y),
        // solid things only: what breaks off or wakes up is left to the game (see props() below)
        statics(x, z, r, out, max) {
            const list = world.colliders.query(x, z, r);
            let n = 0;
            for (let i = 0; i < list.length && n < max; i++) {
                const c = list[i], o = n * SOFT.S_STRIDE;
                if (c.breakable || c.parked || c.solid === false) continue;
                if (c.type === 1) { out[o] = SOFT.S_CYL; out[o + 1] = c.x; out[o + 2] = c.z; out[o + 3] = c.r; out[o + 4] = 0; out[o + 5] = 1; out[o + 6] = 0; } else {
                    out[o] = SOFT.S_BOX; out[o + 1] = c.x; out[o + 2] = c.z; out[o + 3] = c.hx; out[o + 4] = c.hz; out[o + 5] = c.type === 2 ? c.cos : 1; out[o + 6] = c.type === 2 ? c.sin : 0;
                }
                out[o + 7] = c.y0; out[o + 8] = c.y1; out[o + 9] = 0;
                n++;
            }
            return n;
        },
        grip(x, z) {
            const wx = world.weather, wet = wx ? wx.wet : 0, h = world.plan.heightAt(x, z);
            // (round 28) road, dirt, grass or sand as the rigid model has them (vehicles/realperf.js)
            const kind = surfaceAt(world, x, z), sf = SURFACE[kind] || SURFACE.road;
            void h;
            return (kind === 'road' ? (wx && wx.gripK !== undefined ? wx.gripK : 1 - wet * 0.22) : kind === 'sand' ? 1 : 1 - wet * 0.35) * sf.grip;
        },
    };
    // (PERF r12: the shared worker switch, and the host in the threads report)
    const host = new SoftbodyHost({ quality: game.settings.quality, env, worker: workersAllowed('soft'), onError: (m) => console.warn('soft body worker: ' + m) });
    threads.add('soft bodies', () => ({ mode: host.mode, bodies: host.handles.length, load: +(host.stats.load || 0).toFixed(2), dropped: host.stats.dropped }));
    return host;
}

// A change of velocity (and of spin about the upright axis) that the game makes to a soft car. The solver's state
// shows it a frame or two later (one on the main thread, the worker's round trip otherwise); until then it is kept
// in st.pend and added to the velocity the Car shows, so that the game's car-to-car contact sees the push it has
// already given and does not give it again on the next step.
// at: where the game has the car's origin as it gives the push (its own push out of the overlap included). The
// solver puts the body back to there along the push if it has gone further in meanwhile, and until its state
// shows the push the Car is not shown further in than that either (step()).
function kick(S, st, dvx, dvy, dvz, dwy, share = 1, at = null) {
    const seq = S.host.kick(st.handle, [dvx * share, dvy, dvz * share], [0, dwy, 0], at);
    const l = Math.hypot(dvx, dvz);
    st.pend.push({ seq, x: dvx, y: dvy, z: dvz, w: dwy, at: l > 1e-3 ? at : null, dx: dvx / (l || 1), dz: dvz / (l || 1) });
}

// The origin of the car's frame (on the road between the axles), where the Car's own position is its centre of mass.
function originOf(car, out) {
    const u = _e.set(0, 1, 0).applyQuaternion(car.quat);
    out[0] = car.pos.x - u.x * car.cg; out[1] = car.pos.y - u.y * car.cg; out[2] = car.pos.z - u.z * car.cg;
    return out;
}

// Things the soft body does not collide with itself: props that break off, parked cars that wake up.
function props(game, car) {
    const f = car.forward(_v), fl = Math.hypot(f.x, f.z) || 1;
    const list = game.world.colliders.query(car.pos.x, car.pos.z, car.hl + 2);
    const yb = car.pos.y - car.cg, yt = yb + car.spec.H;
    for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (!(c.breakable || c.parked) || c.y1 < yb + 0.25 || c.y0 > yt) continue;
        if (!obbVs(c, car.pos.x, car.pos.z, f.x / fl, f.z / fl, car.hw + 0.1, car.hl + 0.1, contact)) continue;
        if (c.parked) { if (car.onParked) car.onParked(c.parked, car); continue; }
        const sp = car.speed;
        if (sp > c.phys.breakSpeed * 0.6) {
            const share = c.phys.mass / (car.mass + c.phys.mass), st = car._soft;
            const dvx = -car.vel.x * share, dvz = -car.vel.z * share;
            kick(game.soft, st, dvx, 0, dvz, 0);
            car.vel.x += dvx; car.vel.z += dvz; st.vel.x += dvx; st.vel.z += dvz;      // (the Car shows it now; the next step() does not send it again)
            if (car.onProp) car.onProp(c, sp, car);
        } else {
            // Too slow to break it: it stands, and the car does not go through it (the rigid car is pushed out
            // here). The soft body knows nothing of things that can break, so it is held off with a push: no
            // speed into the thing, and out again at up to 1.5 m/s for as far as it is inside (0.1 m is the
            // margin of the test above: a car standing next to a post is left alone).
            const st = car._soft;
            const vn = car.vel.x * contact.nx + car.vel.z * contact.nz;         // the normal points from the thing to the car
            const inside = Math.max(0, contact.depth - 0.1);
            const push = Math.min(1.5, inside * 6) - vn;
            if (push > 0.02) {
                const dvx = contact.nx * push, dvz = contact.nz * push;
                // (and not further in than the car is now, less what it is inside already)
                const at = originOf(car, [0, 0, 0]);
                at[0] += contact.nx * inside; at[2] += contact.nz * inside;
                kick(game.soft, st, dvx, 0, dvz, 0, 1, at);
                car.vel.x += dvx; car.vel.z += dvz; st.vel.x += dvx; st.vel.z += dvz;
            }
        }
    }
}

// What a soft body is built from besides the car's kind: the numbers the garage's upgrades change (Car.applyTune).
// A soft car whose key no longer matches is built again (softbodyFrame).
function tuneKey(car) {
    const s = car.spec;
    return s.mass + '|' + s.power + '|' + s.torque + '|' + s.grip + '|' + s.brake + '|' + (s.stiff || 1) + '|' + (s.tqKey || '') + '|' + s.final + '|' + s.gears.length + '|' + s.drag + '|' + s.drive;
}

// The soft body a car would be built as: the solver's parameters, and a name for them (the kind and its tune).
function plan(game, car) {
    const softness = game.settings.softBodySoftness || 1;
    const params = SOFTVEHICLE.paramsFromSpec(car.kind, car.spec, { softness });
    params.rideHz *= car.spec.stiff || 1;          // the suspension upgrade: stiffer springs, as on the cheap model
    return { params, key: car.kind + '|' + softness + '|' + tuneKey(car) };
}

// What a promotion costs the main thread is kept small on purpose (a promotion used to be the game's longest
// frame): the solver builds a kind of vehicle ahead of its first promotion and in pieces (host.prepare(): the car
// stays on the cheap model until it is ready, about half a second for a kind not seen before); nothing of the
// vehicle is built on this side; the mesh is bound to the cage a little every frame afterwards (syncVisual).
function promote(game, car, priority) {
    const S = game.soft, cg = car.cg;
    const { params, key } = plan(game, car);
    if (!S.host.prepare(key, params)) return false;
    const up = _v.set(0, 1, 0).applyQuaternion(car.quat);
    const handle = S.host.promote({
        params, priority, user: car, lift: false,
        pos: [car.pos.x - up.x * cg, car.pos.y - up.y * cg, car.pos.z - up.z * cg], quat: [car.quat.x, car.quat.y, car.quat.z, car.quat.w],
        vel: [car.vel.x, car.vel.y, car.vel.z], angVel: [car.angVel.x, car.angVel.y, car.angVel.z], damage: car._softSaved || null,
    });
    if (!handle) return false;
    const st = car._soft = {
        handle, step: car.step, sync: car.syncVisual, place: car.place, repair: car.repair, crash: car.crash,
        vel: car.vel.clone(), ang: car.angVel.clone(), bind: null, wmap: null, hit: null, flats: [], pend: [], tune: tuneKey(car),
        // the shape the mesh shows (the key below): an undamaged body has nothing to show, one that comes with its
        // damage does; bound: the mesh's binding to the cage is complete; skinAt: when the mesh last followed it
        shown: car._softSaved ? -1 : 0, bound: false, skinAt: -1,
        // (damage the car had as a rigid body, or was given by the game while soft before, is not the soft body's to know)
        dmgExtra: car._softSaved ? (car._softExtra || 0) : (car.damage || 0), dmgSet: car.damage || 0,
    };
    car.step = function (dt) {
        const h = handle;
        this.prevPos.copy(this.pos); this.prevQuat.copy(this.quat);
        this.collisionCooldown = Math.max(0, this.collisionCooldown - dt);
        // what the game did to the car since the last step (a rigid car's bump, a stop at the door for someone
        // getting in): pass it on. (Two soft bodies get nothing from the game's contact, see resolve() in
        // game/collide.js: the solver has them collide node by node. So whatever arrives here is for the solver.)
        const dvx = this.vel.x - st.vel.x, dvy = this.vel.y - st.vel.y, dvz = this.vel.z - st.vel.z, dwy = this.angVel.y - st.ang.y;
        if (dvx * dvx + dvy * dvy + dvz * dvz > 1e-6 || Math.abs(dwy) > 1e-4) {
            // A bump the game reported with crash(): part of the push goes into the nodes round
            // the point of contact (that is what dents the body), the rest into the whole car.
            let keep = 1;
            const hit = st.hit;
            if (hit) {
                const dv = Math.hypot(dvx, dvz) || 1e-6;
                const local = Math.min(1, 0.25 * hit.impact / dv);          // about a quarter of the car's mass at the closing speed
                S.host.impulse(h, hit.x, hit.y, hit.z, dvx * this.mass * local, 0, dvz * this.mass * local, 1.3);
                keep = 1 - local;
            }
            kick(S, st, dvx, dvy, dvz, dwy, keep, originOf(this, [0, 0, 0]));
        }
        st.hit = null;          // (a report that came with no push, from another soft body, is not kept for a later one)
        // the soft body's state as of its last tick
        const c = h.cur, B = SoftbodyHost.BLOCK;
        this.quat.set(c[B.QUAT], c[B.QUAT + 1], c[B.QUAT + 2], c[B.QUAT + 3]);
        const u = _e.set(0, 1, 0).applyQuaternion(this.quat);
        let ox = c[B.POS], oz = c[B.POS + 2];
        this.vel.set(c[B.VEL], c[B.VEL + 1], c[B.VEL + 2]); this.angVel.set(c[B.ANG], c[B.ANG + 1], c[B.ANG + 2]);
        // ... and the pushes that state does not show yet: their change of velocity, and the place they were
        // given at (the state still runs on into what pushed; the solver will put the body back there)
        if (st.pend.length) {
            const acked = S.host.acked;
            let n = 0;
            for (let i = 0; i < st.pend.length; i++) {
                const p = st.pend[i];
                if (p.seq <= acked) continue;
                st.pend[n++] = p;
                this.vel.x += p.x; this.vel.y += p.y; this.vel.z += p.z; this.angVel.y += p.w;
                if (p.at) { const s = (ox - p.at[0]) * p.dx + (oz - p.at[2]) * p.dz; if (s < 0 && s > -8) { ox -= s * p.dx; oz -= s * p.dz; } }
            }
            st.pend.length = n;
        }
        this.pos.set(ox + u.x * cg, c[B.POS + 1] + u.y * cg, oz + u.z * cg);
        st.vel.copy(this.vel); st.ang.copy(this.angVel);
        this.rpm = h.rpm || this.spec.idle; this.gear = h.gear; this.load = h.load; this.skidAmount = h.skid; this.speedKmh = h.speed * 3.6;
        this.shiftTimer = 0;            // (the cheap model's gear change in progress: the soft body has its own, and its load shows the lifted throttle)
        // damage: the soft body's own, plus what the game added to the car itself since the
        // last step (a bullet, a fire): that part would otherwise be overwritten here
        if (this.damage > st.dmgSet + 1e-9) st.dmgExtra += this.damage - st.dmgSet;
        st.dmgSet = Math.min(2, h.damage * 1.5 / (this.armour || 1) + st.dmgExtra);        // (armour: as the cheap model's crash() counts it)
        this.damage = st.dmgSet; this.steerAngle = h.steer;
        let grounded = 0;
        if (st.wmap) {
            for (let i = 0; i < this.wheels.length; i++) {
                const on = c[B.WHEELS + st.wmap[i] * SOFTVEHICLE.WS + 13] > 0 && c[B.WHEELS + st.wmap[i] * SOFTVEHICLE.WS + 11] > 0;
                this.wheels[i].grounded = on;
                if (on) grounded++;
            }
        } else grounded = 4;
        this.groundedCount = grounded;
        this.airTime = grounded >= 3 ? 0 : this.airTime + dt;
        const wl = this.world.waterLevelAt(this.pos.x, this.pos.z);
        this.inWater = this.pos.y < wl + 0.3 ? this.inWater + dt : 0;
    };
    car.syncVisual = function (alpha, dt = 1 / 60) {         // (Car.place() calls it without dt)
        const h = handle;
        S.host.setControls(h, this.controls);
        S.host.sample(h);
        const g = this.group;
        g.quaternion.set(h.quat[0], h.quat[1], h.quat[2], h.quat[3]);
        const u = _e.set(0, 1, 0).applyQuaternion(g.quaternion);
        g.position.set(h.pos[0] + u.x * cg, h.pos[1] + u.y * cg, h.pos[2] + u.z * cg);
        this.groundBody(dt);          // (the picture of the body is never under the ground: Car.groundBody)
        if (h.ready) {
            if (!st.wmap) st.wmap = this.wheels.map((w) => { for (let i = 0; i < h.nw; i++) if (h.wheelFront[i] === !!w.front && h.wheelLeft[i] === !!w.left) return i; return 0; });
            const WS = SOFTVEHICLE.WS;
            for (let i = 0; i < this.wheelMeshes.length; i++) {
                const o = st.wmap[i] * WS, wm = this.wheelMeshes[i];
                wm.pivot.position.set(h.wheels[o], h.wheels[o + 1] - cg, h.wheels[o + 2]);
                wm.pivot.rotation.y = h.wheels[o + 6];
                wm.spin.rotation.x = h.wheels[o + 7];
                const w = this.wheels[i];
                w.steer = h.wheels[o + 6]; w.omega = h.wheels[o + 8]; w.skid = h.wheels[o + 12]; w.spin = h.wheels[o + 7];
                // (updateParts() below lowers a burst wheel for the cheap model; the soft body's hub is already down)
                if (this.burst && this.burst[i]) wm.pivot.position.y += this.spec.wr * 0.1;
                w.comp = this.rl + h.wheels[o + 1] - cg;       // where the hub is, in the cheap model's terms (bullets look for the tyre there)
                // flat tyres, both ways: one shot in the game, one burst by a crash here
                if (h.wheels[o + 13] > 1.5) { st.flats[i] = true; if (!w.flat) { if (this.burstTyre) this.burstTyre(i); w.flat = true; } }
                else if (w.flat && !st.flats[i]) { st.flats[i] = true; S.host.burstTyre(h, st.wmap[i]); }
            }
            this.groundWheels(dt);        // (the tyre is squashed 2 to 4 cm by the solver and drawn whole: lifted onto the surface, Car.groundWheels)
            // the body: only when the shape has changed, and not more than 30 times a second (moving 31,000
            // vertices takes 2 to 4 ms)
            // (with "Crash detail: Simple", the default at Low and Very low, ten times a second: on a laptop's
            // processor moving the vertices is 8 to 16 ms; and the normals of the skin, which cost as much again,
            // only once the shape has stopped changing)
            const key = h.plastic + h.broken * 1e6, due = key !== st.shown && S.clock - st.skinAt > (S.simple ? 0.1 : 0.03);
            if (this.setCage) {
                this.softHandle = h;         // for the effects (carfx.js): panels, wheels and burst tyres from the solver's state
                // The binding of the mesh to the cage is 15 to 25 ms of work (30,000 to 50,000 vertices): done
                // 600 vertices a frame from the moment the body is there (about a second in all, a third of a
                // millisecond a frame), 4,000 a frame once a dent is waiting for it.
                if (!st.bound) {
                    st.bound = this.bindCage ? this.bindCage(h, key !== st.shown ? 4000 : 600) : true;
                    if (st.bound && key === st.shown) warmSoftCage(this, h);       // (nothing to show yet: the code that will show it is run once)
                }
                if (due && st.bound) {
                    st.shown = key; st.skinAt = S.clock;
                    // (the normals: ten times a second at most while the shape is changing, with "Crash detail:
                    // Simple" only once it has stopped; whatever is left out is made up a moment later, below)
                    const normals = !S.simple && S.clock - (st.normalsDone || -1) > 0.1;
                    this.setCage(h.cage, h, normals);
                    if (normals) { st.normalsDone = S.clock; st.normalsAt = 0; } else st.normalsAt = S.clock + (S.simple ? 0.25 : 0.1);
                    // glass, lamps and mirrors where the body has bent (game/crashfx.js)
                    if (game.crashFx) game.crashFx.onShape(this, h);
                } else if (st.normalsAt && S.clock > st.normalsAt && st.bound) { st.normalsAt = 0; st.normalsDone = S.clock; this.setCage(h.cage, h, true); }
            } else if (due && this.bodyGeo && this.basePos) {
                // a car without panels of its own: its one mesh follows the cage here
                st.shown = key; st.skinAt = S.clock;
                if (!st.bind) { st.bind = bindLattice(h.dims, h.cageRest, this.basePos); st.bind.count = this.basePos.length / 3; }
                SOFTVEHICLE.skinPoints(st.bind, h.cage, h.cageRest, this.basePos, this.bodyGeo.attributes.position.array);
                this.bodyGeo.attributes.position.needsUpdate = true;
                if (this.smoothNormals) this.smoothNormals();
            }
        }
        const e = S.host.events(h);
        if (e.impact > 2.5 && this.collisionCooldown <= 0) {
            this.collisionCooldown = 0.12; this.lastImpact = e.impact;
            if (this.onCrash) this.onCrash(this, e.impact, e.pos[0], e.pos[1], e.pos[2]);
        }
        // rubbing along a wall, for the scrape sound (the cheap model sets this in its own wall contact; the sound reads and clears it)
        if (e.scrape > 0.5 && !(this.scraping > e.scrape)) this.scraping = e.scrape;
        const m = this.material.userData;
        if (m && m.uState) m.uState.value.set(this.lightsOn ? 1 : 0, this.controls.brake > 0.1 && this.gear >= 0 ? 1 : 0, this.siren ? 1 : 0, this.indicator || 0);
        if (m && m.uTime && this.blinkT !== undefined) m.uTime.value = this.blinkT;       // the indicator blinks in step with its relay
        // doors that people open, indicators, reversing lamps, the lamps' clock, tint and calipers: the game's own
        // update of the parts (it leaves alone the panels the solver has moved)
        updateParts(this, dt);
    };
    // A reset onto the road, the garage: the soft body goes there, and the host's copy of it with it, so that a
    // repair (a demotion) or a step in the same frame does not put the car back where it was.
    car.place = function (x, y, z, yaw) {
        // (down on the ground under its four wheels, tilted to it: Car.groundPose; the frame's origin is on the ground midway between the axles)
        const P = this.groundPose(x, y, z, yaw);
        S.host.setPose(handle, [x, P.y + (handle.originY || 0), z], [P.qx, P.qy, P.qz, P.qw], [0, 0, 0], [0, 0, 0]);
        st.place.call(this, x, y, z, yaw);       // (the rigid car's fields; its syncVisual shows the new place)
        st.vel.set(0, 0, 0); st.ang.set(0, 0, 0); st.pend.length = 0;
    };
    // a rigid car's bump as the game reports it: remembered, and turned into a dent by the next step()
    car.crash = function (px, py, pz, dx, dz, impact) {
        this.lastImpact = impact;
        if (this.onCrash) this.onCrash(this, impact, px, py, pz);
        st.hit = { x: px, y: py, z: pz, impact };
        // The push reaches the solver as momentum and a small dent (the game's contact is one point between two
        // boxes): at 60 km/h into the back of a car the soft body's nose moved 4 to 9 cm while the car it hit,
        // on the cheap model, folded half a metre. So the drawn body takes the cheap model's fold here as well
        // (vehicles/crumple.js; the mesh keeps it under whatever the solver bends afterwards), unless what it
        // met is another soft body: those two the solver has collide node by node.
        if (impact > 6.5 && this.bodyGeo && this.basePos) {
            for (let i = 0; i < S.cars.length; i++) { const o = S.cars[i]; if (o !== this && Math.hypot(o.pos.x - px, o.pos.z - pz) < o.hl + 1) return; }
            const inv = _q.copy(this.quat).invert();
            const lp = _v.set(px - this.pos.x, py - this.pos.y, pz - this.pos.z).applyQuaternion(inv);
            lp.y += cg;
            const ld = _e.set(dx, 0, dz).applyQuaternion(inv).normalize();
            // (round 26: at most one fold a frame, as for every other car: the car the player drives is folded at once, another
            // soft body that crashed in the same step waits a frame or two; it was folded at once in the frame of the crash)
            crumpleSoon(this, lp, ld, impact * 0.75, { soft: true });
            this.damage += Math.min(0.35, (impact - 2) * 0.022) / (this.armour || 1) * 0.5;      // (step() keeps what the game adds)
        }
    };
    car.repair = function () {
        this._softSaved = null; this._softExtra = 0;
        st.repair.call(this);
        // what the solver had moved goes back too: panels that hung open or had come off, wheels knocked out of line
        // (the game's repair resets a panel's angle, not where the solver had put it)
        for (const p of Object.values(this.parts || {})) {
            if (!p.softMoved) continue;
            const at = p.def.hinge || p.def.centre;
            p.softMoved = false; p.swing = 0; p.swingV = 0; p.softState = 0; p.pivot.quaternion.identity(); p.pivot.position.set(at[0], at[1], at[2]);
        }
        for (const wm of this.wheelMeshes) wm.pivot.rotation.z = 0;
        demote(game, this, true);
        // (round 20: a car that is mended is also stood on its wheels. One repaired while it lay on its side, or leaned up
        // a wall it had scraped along, was made a soft body again in that attitude, fell from it and was wrecked anew
        // before it had moved: 5,700 to 27,000 J of bent metal on a car just repaired, on the old skeleton as on the new)
        const up = _e.set(0, 1, 0).applyQuaternion(this.quat);
        if (up.y < 0.94) {
            const f = this.forward(_v), yaw = Math.atan2(f.x, f.z);
            this.vel.set(0, 0, 0); if (this.angVel) this.angVel.set(0, 0, 0);
            this.place(this.pos.x, game.world.groundAt(this.pos.x, this.pos.z, this.pos.y + 1), this.pos.z, yaw);
        }
    };
    S.cars.push(car);
    return true;
}

function demote(game, car, fresh) {
    const S = game.soft, st = car._soft;
    if (!st) return;
    const out = S.host.demote(st.handle);
    car.step = st.step; car.syncVisual = st.sync; car.place = st.place; car.repair = st.repair; car.crash = st.crash;
    car._soft = null;
    // the effects (carfx.js) read panels, wheels and burst tyres from this handle every frame: it is dead now, and
    // would burst a repaired tyre again and hang a repaired door back where it was (setCage sets the next one)
    car.softHandle = null;
    // a panel the solver had torn off lies in the road as the solver had it; without the solver it would ride
    // along with the car, so it is handed to the effects where it is (carfx.js: it lies there for a while)
    if (!fresh && car.parts) for (const name in car.parts) { const p = car.parts[name]; if (!p.gone && (p.softState || 0) >= 1.5) detachPart(car, name, null); }
    const i = S.cars.indexOf(car);
    if (i >= 0) S.cars.splice(i, 1);
    if (!out) return;
    car.quat.set(out.quat[0], out.quat[1], out.quat[2], out.quat[3]);
    const u = _e.set(0, 1, 0).applyQuaternion(car.quat);
    car.pos.set(out.pos[0] + u.x * car.cg, out.pos[1] + u.y * car.cg, out.pos[2] + u.z * car.cg);
    car.vel.set(out.vel[0], out.vel[1], out.vel[2]); car.angVel.set(out.angVel[0], out.angVel[1], out.angVel[2]);
    car.prevPos.copy(car.pos); car.prevQuat.copy(car.quat);
    if (!fresh) { car._softSaved = out.damage; car._softExtra = st.dmgExtra; car.damage = Math.min(2, out.damageLevel * 1.5 / (car.armour || 1) + st.dmgExtra); }
}

// (round 30) the car goes back to the rigid model now (the garage lifts it, rolls it and drives it in by hand);
// once play goes on it is made soft again with its new numbers
export function softbodyRelease(game, car) { if (game && game.soft && car && car._soft) demote(game, car); }

// Behind the title screen: make the host (and so its worker, from the page's own script)
// before play begins. Made in the first frame of play it was one long frame (300 ms on a
// laptop: the worker's source is put together from the modules' text, then parsed).
export function softbodyWarm(game) {
    if (game.soft || !game.eff.softBody) return;
    game.soft = { host: makeHost(game), cars: [], timer: 0, clock: 0 };
}

// Once per frame, before the game's own physics steps.
export function softbodyFrame(game, dt) {
    let S = game.soft;
    if (!game.eff.softBody) {
        if (S && S.cars.length) { for (const car of S.cars.slice()) demote(game, car); }
        return;
    }
    if (game.state !== 'playing') return;
    if (!S) S = game.soft = { host: makeHost(game), cars: [], timer: 0, clock: 0 };
    if (S.host.quality !== game.settings.quality) { S.host.setQuality(game.settings.quality); S.simple = undefined; }
    // ("Crash detail: Simple": two soft bodies at most, the player's car and one that was hit)
    const simple = crashDetailOf(game.eff) === 'simple';
    if (simple !== S.simple) { S.simple = simple; S.host.setQuality(game.settings.quality); if (simple && !game.softAll) S.host.cap = Math.min(2, S.host.cap); }
    // who should be a soft body: the player's car first, then the physics cars nearest to it
    S.timer -= dt; S.clock += dt;
    if (S.timer <= 0) {
        S.timer = 0.25;
        const me = game.vehicle && game.vehicle.type === 'car' ? game.vehicle : null;
        // (on a motorbike, in a boat or an aircraft the player is where that vehicle is: player.pos stays where they got on)
        const centre = me ? me.pos : game.playerPos();
        for (const car of S.cars.slice()) {
            const gone = game.vehicles.indexOf(car) < 0 || car.awake === false;
            const held = (car._softHold || 0) > S.clock;
            // (a car whose engine, brakes, tyres, springs or armour were changed in the garage is built again from
            // its new numbers: demoted here with its damage, promoted below)
            // (... once the solver has the new kind ready: until then the car drives on as it was)
            let tuned = car._soft.tune !== tuneKey(car);
            if (tuned && !gone) { const p = plan(game, car); tuned = S.host.prepare(p.key, p.params); }
            if (gone || tuned || (car !== me && !held && centre && car.pos.distanceTo(centre) > FAR)) demote(game, car);
        }
        if (centre) {
            const want = [];
            for (const v of game.vehicles) {
                if (v.type !== 'car' || v._soft || v.awake === false || !v.spec || !v.kind) continue;
                const d = v === me ? -1 : v.pos.distanceTo(centre);
                // near the player, or just hit (anywhere within sight): that one stays soft for a while
                // (hitAt: set by the game for every crash, game/crashfx.js; the cooldown alone lasts 0.15 s and this
                // pass comes round four times a second, so that four hits in ten went unseen)
                const hit = (v.collisionCooldown > 0 || (v.hitAt !== undefined && game.realTime - v.hitAt < 0.5)) && d < HIT_RANGE;
                if (hit) v._softHold = S.clock + 8;
                if (d < NEAR || hit) want.push([hit ? Math.min(d, NEAR) : d, v]);
            }
            want.sort((a, b) => a[0] - b[0]);
            // (one promotion a quarter of a second besides the player's own car: on a slow
            // processor a promotion was a frame of 130 to 150 ms, and several at once worse;
            // with "Crash detail: Simple", the default at Low and Very low, only the player's car and cars
            // just hit are made soft)
            // (game.softAll: every near car, whatever the quality; for the tests of the seam)
            const low = !game.softAll && S.simple;
            let others = 0;
            for (const [d, v] of want) {
                if (S.host.full) break;
                if (d >= 0) { if (others >= 1) break; if (low && !((v._softHold || 0) > S.clock)) continue; }
                if (promote(game, v, d < 0 ? 10 : 1) && d >= 0) others++;
            }
        }
    }
    for (const car of S.cars) props(game, car);
    S.host.update(dt);
}
