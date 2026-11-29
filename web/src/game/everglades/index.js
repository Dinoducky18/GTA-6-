// The Everglades in play (world/everglades/ is the land): what grows in the water near the
// camera, the airboats and the swamp buggy, wading and cars that stall in deep water, the
// police following in their own airboats, the places on the map, the things to do there
// (activities.js) and the swamp's animals (world/animals/florida.js). Hooked into the game by
// one line in game.js (installEverglades); everything else is wrapped from here.
//
// For other code (game.everglades):
//   places          the swamp's one-off places (world.content.everglades.places)
//   flora           the sawgrass and lily pads near the camera ({ stats })
//   splash(x, y, z, n, k)   water thrown up (pooled droplets, one draw)
//   inSwamp(x, z)   0..1
//   wadeDepth       how deep the water is round the player's legs (0 on dry ground)
//   police          the police airboats chasing the player (a list)
//   stalled         physics cars whose engines took in water

import * as THREE from 'three';
import { SwampFlora } from '../../world/everglades/flora.js';
import { Airboat } from '../../vehicles/airboat.js';
import { Car } from '../../vehicles/car.js';
import { CATS } from '../../ui/maps.js';
import { clamp } from '../../core/rng.js';
import { installSwampActivities } from './activities.js';

const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
if (!CATS.swamp) CATS.swamp = { name: 'Everglades', kind: 'Everglades', color: '#a8d86a', icon: 'dot' };

// Water thrown up: a pool of droplets, one instanced draw.
class Splashes {
    constructor(scene) {
        this.cap = 400;
        const geo = new THREE.IcosahedronGeometry(0.07, 0);
        this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xd8e4e0, roughness: 0.2, metalness: 0, transparent: true, opacity: 0.75 }), this.cap);
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.name = 'swamp splashes';
        scene.add(this.mesh);
        this.p = []; this.free = [];
        this.made = 0;
    }
    emit(x, y, z, n = 8, k = 1, vx = 0, vz = 0) {
        for (let i = 0; i < n && this.p.length < this.cap; i++) {
            const a = Math.random() * Math.PI * 2, r = (0.5 + Math.random()) * k;
            const d = this.free.pop() || {};
            d.x = x + Math.cos(a) * 0.2; d.y = y; d.z = z + Math.sin(a) * 0.2;
            d.vx = Math.cos(a) * r * 1.6 + vx * 0.3; d.vz = Math.sin(a) * r * 1.6 + vz * 0.3; d.vy = (2 + 2.5 * Math.random()) * k;
            d.t = 0; d.life = 0.6 + 0.5 * Math.random(); d.s = (0.6 + Math.random()) * Math.min(2.2, 0.7 + k * 0.5);
            this.p.push(d);
            this.made++;
        }
    }
    update(dt, wl) {
        const arr = this.mesh.instanceMatrix.array;
        let n = 0;
        for (let i = this.p.length - 1; i >= 0; i--) {
            const d = this.p[i];
            d.t += dt; d.vy -= 9.8 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
            if (d.t > d.life || (d.vy < 0 && d.y < wl - 0.05)) { this.p[i] = this.p[this.p.length - 1]; this.p.pop(); this.free.push(d); continue; }
            const s = d.s * (1 - d.t / d.life * 0.5);
            _m.compose(_v.set(d.x, d.y, d.z), _q.identity(), _s.set(s, s * 1.4, s));
            _m.toArray(arr, n * 16); n++;
        }
        this.mesh.count = n; this.mesh.visible = n > 0;
        if (n) this.mesh.instanceMatrix.needsUpdate = true;
    }
}

export function installEverglades(game) {
    const W = game.world, plan = W.plan;
    const content = W.content.everglades || { places: {}, airboats: [], buggies: [] };
    const EV = game.everglades = { places: content.places, content, police: [], stalled: new Set(), wadeDepth: 0, perfName: 'everglades' };
    EV.inSwamp = (x, z) => (plan.swampAt ? plan.swampAt(x, z) : 0);
    const flora = EV.flora = new SwampFlora(W, game.scene, game.quality);
    game.systems.push(flora);
    // [r9 view] the grass, the far marsh and the lily pads culled per instance by the camera (and occlusion) like the city's kinds (render/instcull.js)
    if (game.post && game.post.culler) for (const m of [flora.near, flora.far, flora.lily]) game.post.culler.add(m);
    const splashes = EV.splashes = new Splashes(game.scene);
    EV.splash = (x, y, z, n, k, vx, vz) => splashes.emit(x, y, z, n, k, vx, vz);
    const q = game.applySettings ? game.applySettings.bind(game) : null;
    if (q) game.applySettings = (...a) => { const r = q(...a); flora.setQuality(game.quality); return r; };

    // ------------------------------------------------------------ rentals at the dock
    // airboats along the dock and at the fish camps (rentals, free to take), one at the drug
    // lab (somebody's: taking it is theft); a swamp buggy at the dock and the visitor centre
    const F = game.fleet;
    if (F) {
        for (const s of content.airboats || []) {
            F.slots.push({ kind: 'boat', name: 'Airboat', label: s.kind === 'crook' ? null : 'Airboat rental', x: s.x, z: s.z, yaw: s.yaw, rental: s.kind !== 'crook', hidden: s.kind === 'crook', make: () => new Airboat(W, 0) });
        }
        for (const s of content.buggies || []) {
            F.slots.push({ kind: 'car', name: 'Swamp buggy', label: 'Swamp buggy rental', x: s.x, z: s.z, yaw: s.yaw, rental: true, make: () => new Car(W, 'swampbuggy', {}) });
        }
        const P = game.playerPos();
        for (const sl of F.slots) if (!sl.vehicle && sl.make && Math.hypot(P.x - sl.x, P.z - sl.z) < 220) F.spawn(sl);
    }

    // ------------------------------------------------------------ the water in the swamp
    // On foot: wading slows the player in proportion to the depth, splashes at each step.
    const pl = game.player, plUpdate = pl.update.bind(pl);
    let stepT = 0;
    pl.update = (dt, ...rest) => {
        const x0 = pl.pos.x, z0 = pl.pos.z;
        const r = plUpdate(dt, ...rest);
        const wl = W.waterLevelAt(pl.pos.x, pl.pos.z), gy = W.groundAt(pl.pos.x, pl.pos.z, pl.pos.y + 0.5);
        const depth = pl.swimming ? 1.3 : Math.max(0, wl - gy);
        EV.wadeDepth = depth;
        if (depth > 0.08 && !pl.swimming && pl.onGround !== false) {
            // up to the knees a third slower, up to the waist two thirds
            const k = clamp(1 - depth * 0.62, 0.32, 1) * (EV.inSwamp(pl.pos.x, pl.pos.z) > 0.3 ? 0.9 : 1);
            pl.pos.x = x0 + (pl.pos.x - x0) * k; pl.pos.z = z0 + (pl.pos.z - z0) * k;
            const sp = Math.hypot(pl.vel.x, pl.vel.z);
            stepT -= dt * sp;
            if (sp > 0.6 && stepT <= 0) {
                stepT = 1.3;
                splashes.emit(pl.pos.x, wl, pl.pos.z, 4 + Math.round(depth * 6), 0.4 + depth * 0.6, pl.vel.x, pl.vel.z);
                if (game.audio && game.audio.ok) game.audio.burst(0.07 + 0.12 * Math.min(1, depth), 900 + 500 * Math.random(), 0.16, 'bandpass', 0.7);
            }
        }
        return r;
    };

    // Cars in the swamp: mud costs grip and pulls them back; water over the floor stalls the
    // engine (it starts again when the car has been out of the water a while, or is towed);
    // in deep water a car floats and drifts. The swamp buggy goes through all of it.
    const S = Car.prototype, grip0 = S.surfaceGrip;
    if (grip0) S.surfaceGrip = function (x, z) {
        const g = grip0.call(this, x, z);
        const m = plan.swampAt ? plan.swampAt(x, z) : 0;
        if (m < 0.3 || plan.heightAt(x, z) > 1.25) return g;
        return g * (this.profile && this.profile.swamp ? 0.95 : 0.45 + 0.4 * (1 - m));
    };
    const sunk0 = game.checkSunk.bind(game);
    let floatT = 0;
    game.checkSunk = (dt) => {
        const v = game.vehicle;
        if (game.mode === 'drive' && v && v.type === 'car') {
            const p = v.pos || v.group.position;
            if (EV.inSwamp(p.x, p.z) > 0.3) {
                // (a car in the swamp's water floats and stalls; after half a minute stuck in
                // it, it is pulled out to the road as anywhere else)
                const deep = W.groundAt(p.x, p.z, p.y + 1) < W.waterLevelAt(p.x, p.z) - 0.6;
                floatT = deep ? floatT + dt : 0;
                if (floatT < 30) { game.sunk = 0; return; }
            }
        }
        floatT = 0;
        return sunk0(dt);
    };
    const wet = (v) => {
        const p = v.pos || v.group.position;
        const wl = W.waterLevelAt(p.x, p.z);
        // water above the floor (the body's lowest point is about cg below its middle)
        return wl - (p.y - (v.cg || 0.5) + 0.15);
    };

    // ------------------------------------------------------------ the frame
    EV.update = (dt) => {
        splashes.update(dt, 0);
        const P = game.playerPos();
        const near = EV.inSwamp(P.x, P.z) > 0 || EV.inSwamp(P.x + 400, P.z) > 0 || EV.inSwamp(P.x - 400, P.z) > 0 || EV.inSwamp(P.x, P.z + 400) > 0 || EV.inSwamp(P.x, P.z - 400) > 0;
        // the physics cars: stall, mud, splashes as they go through water
        for (const v of game.vehicles) {
            if (v.type !== 'car' || !v.spec) continue;
            const p = v.pos || v.group.position;
            if (!near && !EV.stalled.has(v)) continue;
            const under = wet(v), swampy = EV.inSwamp(p.x, p.z) > 0.3;
            const buggy = v.profile && v.profile.swamp;
            if (under > 0.45 && !buggy && !EV.stalled.has(v)) {
                EV.stalled.add(v);
                v.swampSpec = { torque: v.spec.torque, power: v.spec.power };
                v.spec.torque = 0; v.spec.power = 0; v.stalledInSwamp = true; v.dryT = 0;
                if (v === game.vehicle) { game.ui.message('The engine has taken in water and stalled.', 4); if (game.audio) game.audio.thud(); }
            } else if (EV.stalled.has(v)) {
                v.dryT = under < 0 ? (v.dryT || 0) + dt : 0;
                if (v.dryT > 6 || !game.vehicles.includes(v)) { EV.stalled.delete(v); if (v.swampSpec) { v.spec.torque = v.swampSpec.torque; v.spec.power = v.swampSpec.power; } v.stalledInSwamp = false; if (v === game.vehicle) game.ui.message('It starts again.', 2); }
            }
            // in deep water a car floats (air in the cabin): pushed up until a little of it shows
            if (swampy && under > 0.6 && v.vel && W.waterLevelAt(p.x, p.z) - plan.heightAt(p.x, p.z) > 1.4) {
                v.vel.y += dt * 9.8 * Math.min(1.2, (under - 0.6) * 1.5);
                v.vel.y *= 1 - Math.min(1, dt * 2);
            }
            // mud pulls: off the road in the swamp, a car (not the buggy) slows
            if (swampy && !buggy && plan.heightAt(p.x, p.z) < 0.5 && v.vel) {
                const k = Math.min(1, dt * (under > -0.2 ? 0.9 : 0.4));
                v.vel.x -= v.vel.x * k; v.vel.z -= v.vel.z * k;
            }
            if (under > -0.35 && v.speed > 2 && Math.random() < dt * 20) {
                const yw = v.yaw || 0;
                splashes.emit(p.x - Math.sin(yw) * 1.5, W.waterLevelAt(p.x, p.z), p.z - Math.cos(yw) * 1.5, 3, 0.6 + v.speed * 0.05, v.vel.x, v.vel.z);
            }
        }
        // the airboat's spray behind it
        const av = game.vehicle;
        if (av && av.airboat && av.spray > 0.1 && Math.random() < dt * 40 * av.spray) {
            const p = av.group.position, f = av.yaw;
            splashes.emit(p.x - Math.sin(f) * av.hl * 1.1, W.waterLevelAt(p.x, p.z), p.z - Math.cos(f) * av.hl * 1.1, 3, 0.5 + av.spray, -Math.sin(f) * 6, -Math.cos(f) * 6);
        }
        policeAirboats(dt);
    };
    EV.update.perfName = 'everglades';
    game.systems.push({ update: (dt) => EV.update(dt), perfName: 'everglades', blips: (out) => blips(out) });

    // ------------------------------------------------------------ the police on the water
    // When the player is wanted out on the swamp's water (in a boat, or wading off the
    // roads), the police come in airboats of their own: up to two, from out of sight; they
    // close in, keep the chase going while they see him, and bust him if he stops by them.
    function policeAirboats(dt) {
        const pol = game.police, P = game.playerPos();
        const want = pol && pol.wanted > 0;
        const v = game.vehicle;
        const onWater = (v && v.type === 'boat') || (game.mode === 'foot' && EV.wadeDepth > 0.05);
        const there = want && EV.inSwamp(P.x, P.z) > 0.4 && onWater;
        const L = EV.police;
        if (there && L.length < Math.min(2, pol.wanted)) {
            EV.policeT = (EV.policeT || 0) - dt;
            if (EV.policeT <= 0) {
                EV.policeT = 6;
                // behind the player, out of the camera's sight, on water
                const cam = game.camera.position, lx = P.x - cam.x, lz = P.z - cam.z, l = Math.hypot(lx, lz) || 1;
                for (let k = 0; k < 10; k++) {
                    const a = Math.atan2(-lx / l, -lz / l) + (Math.random() - 0.5) * 1.6, r = 130 + Math.random() * 60;
                    const x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r;
                    if (W.plan.heightAt(x, z) > 0.05 || EV.inSwamp(x, z) < 0.5) continue;
                    const b = new Airboat(W, 1);
                    b.place(x, 0, z, Math.atan2(P.x - x, P.z - z));
                    b.driver = 'police'; b.siren = true; b.rental = false; b.policeUnit = true;
                    b.onCrash = (veh, imp, px, py, pz) => game.onCrash(veh, imp, px, py, pz);
                    game.scene.add(b.group); game.vehicles.push(b);
                    L.push({ boat: b, bust: 0 });
                    break;
                }
            }
        }
        let sees = false, close = false;
        for (let i = L.length - 1; i >= 0; i--) {
            const u = L[i], b = u.boat, p = b.group.position;
            const d = Math.hypot(P.x - p.x, P.z - p.z);
            if (!want || d > 420 || b.health <= 0 || !game.vehicles.includes(b)) {
                if (game.vehicles.includes(b) && (!want || d > 420)) game.removeVehicle(b);
                L.splice(i, 1); continue;
            }
            if (game.vehicle === b) { L.splice(i, 1); b.policeUnit = false; continue; }
            // steer for a point a little ahead of the player
            const pv = v ? v.vel : game.player.vel;
            const tx = P.x + (pv ? pv.x : 0) * 1.2, tz = P.z + (pv ? pv.z : 0) * 1.2;
            const want2 = Math.atan2(tx - p.x, tz - p.z);
            let dy = want2 - b.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
            b.controls.steer = clamp(-dy * 1.8, -1, 1);
            b.controls.throttle = d > 14 ? 1 : d > 7 ? 0.35 : 0;
            b.controls.brake = d < 7 && b.speed > 3 ? 1 : 0;
            b.step(dt); b.syncVisual(1, dt);
            if (d < 170) sees = true;
            if (d < 10 && b.speed < 4) close = true;
        }
        if (want && sees && pol) { pol.seenTimer = 0; if (pol.lastSeen) pol.lastSeen.copy(P); }
        const slow = game.mode === 'foot' ? game.player.speed < 3 : v && v.speed < 2;
        if (want && close && slow) {
            EV.bustT = (EV.bustT || 0) + dt;
            game.ui.hint(`Busted in ${Math.max(0, 3 - EV.bustT).toFixed(1)}... get away!`);
            if (EV.bustT > 3 && pol) { pol.bust(game); EV.bustT = 0; }
        } else EV.bustT = Math.max(0, (EV.bustT || 0) - dt * 2);
    }

    // ------------------------------------------------------------ the map
    const LABEL = { visitor: 'Everglades visitor center and ranger station', gatorpark: 'Gator park', dock: 'Airboat tours (rides and rentals)', village: 'Craft village', themepark: 'Swamp Kingdom (abandoned theme park)', tradingpost: 'Old trading post', boardwalk: 'Cypress boardwalk trail', fishcamp: 'Fish camp', fishcamp2: 'Fish camp' };
    function blips(out) {
        for (const [k, p] of Object.entries(EV.places)) {
            if (!LABEL[k] || !Number.isFinite(p.x)) continue;
            out.push({ x: p.x, z: p.z, color: '#a8d86a', size: 3.5, cat: 'swamp', label: LABEL[k], kind: 'the Everglades' });
        }
        for (const u of EV.police) { const p = u.boat.group.position; out.push({ x: p.x, z: p.z, color: Math.floor(game.realTime * 4) % 2 ? '#3a7bff' : '#ff3a3a', size: 4, cat: 'police', label: 'Police airboat', kind: 'police airboat' }); }
    }

    // ------------------------------------------------------------ things to do
    try { EV.activities = installSwampActivities(game, EV); } catch (e) { console.warn('everglades activities', e); }
    return EV;
}
