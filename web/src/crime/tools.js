// What is in the player's hand when it is not a gun: a bat, a knife or a crowbar to
// swing (assault, murder, smashing cars, shop windows, street furniture and parking
// meters), a petrol can to pour, a lighter, a petrol bomb to throw, a spray can for
// walls, lock picks. weapons.js hands the left mouse button to this file when one of
// them is in hand; the figure's arm is moved by people.js (swingSeq, swingClip, toolClip).

import * as THREE from 'three';
import { crackPane } from '../vehicles/carparts.js';
import { gunParts, gunGeometry, gunMaterial } from '../game/gunmesh.js';
import { gunOf } from '../game/weapondata.js';

const _f = new THREE.Vector3(), _o = new THREE.Vector3(), _qi = new THREE.Quaternion(), _lo = new THREE.Vector3(), _ld = new THREE.Vector3(), _ln = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _z = new THREE.Vector3(0, 0, 1);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const TAGS = 28;
const HINT = { pour: 'Hold left mouse: pour  ·  G by a car: siphon', light: 'Left mouse: light what is at your feet', throw: 'Left mouse: throw it', spray: 'Hold left mouse at a wall: spray', pick: 'E at a locked door: pick the lock' };

export class Tools {
    constructor(game, crimes) {
        this.game = game;
        this.crimes = crimes;
        this.world = game.world;
        this.hit = { t: 0, kind: null, ref: null, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, head: false };
        this.pending = null;        // a blow on its way
        this.pourT = 0; this.sprayK = 0; this.lastTag = null;
        this.bottles = [];          // petrol bombs in the air
        this.smashed = 0; this.tags = 0; this.metersBroken = 0;
        // the bottle in flight: the catalogue's own mesh
        const geo = gunGeometry(gunParts(gunOf('molotov'), {}));
        this.bottleMeshes = [0, 1, 2].map(() => { const m = new THREE.Mesh(geo, gunMaterial()); m.visible = false; game.scene.add(m); return m; });
        // tags on walls: a pool of quads, each with one of a few scrawls
        this.tagTex = [0, 1, 2, 3, 4, 5].map((i) => tagTexture(i));
        const geoT = new THREE.PlaneGeometry(1, 1);
        this.tagMeshes = [];
        for (let i = 0; i < TAGS; i++) {
            const m = new THREE.Mesh(geoT, new THREE.MeshBasicMaterial({ map: this.tagTex[i % this.tagTex.length], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, side: THREE.DoubleSide }));
            m.visible = false; m.renderOrder = 2;
            game.scene.add(m);
            this.tagMeshes.push(m);
        }
        this.nextTag = 0;
        this.buildMeters();
    }

    hint(st) { return st.tool ? HINT[st.tool] : st.swing === 'stab' ? 'Left mouse: stab' : 'Left mouse: swing'; }

    // Parking meters at the kerbs (places.js chose where): one instanced mesh.
    buildMeters() {
        const list = this.crimes.places.meters;
        this.meters = list;
        const post = new THREE.CylinderGeometry(0.035, 0.035, 1.1, 6).translate(0, 0.55, 0), head = new THREE.BoxGeometry(0.16, 0.3, 0.12).translate(0, 1.22, 0);
        const g = mergeSimple([post, head]);
        this.meterMesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x5c6670, roughness: 0.5, metalness: 0.7 }), 400);
        this.meterMesh.castShadow = false; this.meterMesh.frustumCulled = false;
        this.meterMesh.count = 0; this.meterN = 0;
        this.game.scene.add(this.meterMesh);
        this.syncMeters();
    }
    // Meters that places.js has added since (a map that grows).
    syncMeters() {
        const list = this.meters;
        if (!this.meterMesh || this.meterN >= list.length) return;
        for (let i = this.meterN; i < Math.min(400, list.length); i++) { const m = list[i]; m.i = i; _m.compose(_p.set(m.x, m.y, m.z), _q.setFromAxisAngle(_up, m.yaw), _s); this.meterMesh.setMatrixAt(i, _m); }
        this.meterN = Math.min(400, list.length);
        this.meterMesh.count = this.meterN;
        this.meterMesh.instanceMatrix.needsUpdate = true;
    }

    // ------------------------------------------------------------------ a blow
    // Left mouse with a bat, a knife or a crowbar in hand.
    swing(W) {
        const g = this.game, st = W.stats, p = g.player;
        if (W.punchT > 0) return;
        W.punchT = 60 / st.rpm;
        W.swingSeq = (W.swingSeq || 0) + 1; W.swingClip = st.swing || 'swing';
        p.yaw = g.rig.yaw;
        this.pending = { t: st.swing === 'stab' ? 0.13 : 0.22, st, yaw: g.rig.yaw };
    }

    // The blow lands: whoever, or whatever, is in front.
    land(blow) {
        const g = this.game, W = g.weapons, p = g.player, st = blow.st, C = this.crimes;
        const fx = Math.sin(blow.yaw), fz = Math.cos(blow.yaw), reach = st.reach || 1.8;
        const strength = g.roster ? 1 + 0.6 * g.roster.skill('strength') : 1;
        // a person
        let best = null, bd = reach, cop = false;
        const test = (q, isCop) => {
            if (q.mode === 'dead') return;
            const dx = q.x - p.pos.x, dz = q.z - p.pos.z, d = Math.hypot(dx, dz);
            if (d < bd && Math.abs(q.y - p.pos.y) < 1.5 && (dx * fx + dz * fz) > d * 0.45) { bd = d; best = q; cop = isCop; }
        };
        if (g.peds) for (const q of g.peds.list) test(q, false);
        if (g.officers) for (const q of g.officers.list) test(q, true);
        if (best) {
            W.sound.punch(); W.sound.hit('body', 1);
            g.rig.addShake(0.2);
            const hx = best.x, hy = best.y + 1.2, hz = best.z;
            if (g.settings.blood !== false && (st.cut || Math.random() < 0.6)) {
                W.fx.burst(hx, hy, hz, fx * 0.6, 0.2, fz * 0.6, st.cut ? 9 : 5, 0x8c0b0b, 3, 0.03, 9.8, 0.45, 0.5);
                W.fx.blood(best.x + fx * 0.5, W.surfaceY(best.x + fx * 0.5, best.z + fz * 0.5, best.y + 0.4), best.z + fz * 0.5, 0, 1, 0, 0.3 + Math.random() * 0.3);
            }
            if (cop) { g.officers.shot(best, st.dmg * strength, fx, fz, false, false); return; }
            const was = best.mode === 'down';
            const killed = C.hurtPed(best, st.dmg * strength * (was ? 1.5 : 1), fx, fz, st.cut ? 'knife' : 'melee', p.pos);
            if (!killed) {
                // a bat knocks them flat; a blade leaves them standing, bleeding
                if (!st.cut && (best.hp < 30 || was)) g.peds.shoved(best, fx, fz);
                C.report('assault', p.pos, { victim: best, victimTells: true, detail: st.cut ? 'stabbed a person' : `hit a person with a ${st.name.toLowerCase()}` });
            }
            if (g.peds) g.peds.scare(p.pos, 9);
            return;
        }
        // a parking meter
        for (const m of this.meters) {
            if (m.broken || m.i === undefined || Math.abs(m.x - p.pos.x) > reach + 1 || Math.abs(m.z - p.pos.z) > reach + 1) continue;
            const dx = m.x - p.pos.x, dz = m.z - p.pos.z, d = Math.hypot(dx, dz);
            if (d < reach + 0.2 && (dx * fx + dz * fz) > d * 0.3) { this.breakMeter(m); return; }
        }
        // a car, a wall, something in the street
        // (a blow meets a shop window's glass, which a look passes through: world/interiors)
        W.solidCast = true;
        const H = W.cast(p.pos.x, p.pos.y + 1.15, p.pos.z, fx * 0.99, -0.12, fz * 0.99, reach + 0.25, this.hit);
        W.solidCast = false;
        if (!H.kind || H.kind === 'ground' || H.kind === 'water') { if (g.audio && g.audio.ok) g.audio.burst(0.12, 900, 0.07, 'bandpass', 1); return; }
        g.rig.addShake(0.12);
        if (H.kind === 'static') {
            const c = H.ref;
            if (c.parked && g.parked && !c.parked.taken) {
                const car = g.parked.takeOver(c.parked, g);
                car.npcBrake = true; car.controls.brake = 1; car.controls.handbrake = 1; car.syncVisual(1, 0);
                car.locked = true;
                this.hitCar(car, H, fx, fz, st, true);
                return;
            }
            if (c.prop) {
                W.sound.hit('metal', 0.9);
                W.fx.burst(H.x, H.y, H.z, -fx, 0.3, -fz, 5, 0xffd98a, 3, 0.02, 9.8, 0.25);
                const ph = c.phys;
                if (!c.prop.broken && ph && ph.mass <= 160 && g.onProp) {
                    this.push = this.push || { vel: new THREE.Vector3() };
                    this.push.vel.set(fx * 4, 0, fz * 4);
                    g.onProp(c, 5, this.push);
                    this.smashed++;
                    C.report('vandalism', p.pos, { detail: 'wrecked street furniture', key: 'vandal:prop', gap: 12 });
                }
                return;
            }
            if (c.tree) { W.sound.hit('wall', 0.7); W.fx.burst(H.x, H.y, H.z, -fx, 0.3, -fz, 4, 0x8a6a48, 2.5, 0.03, 9.8, 0.4); return; }
            // a wall: a shop window breaks
            const w = C.places.wallNear(H.x, H.z, 0.7);
            const gy = this.world.groundAt(p.pos.x, p.pos.z, p.pos.y + 1);
            if (w && (w.box.flags & 1) && H.y - gy < 3.4) { this.smashWindow(w, H.x, H.y, H.z, st.pry ? 'forced' : 'smashed'); return; }
            W.sound.hit('wall', 0.8);
            W.fx.burst(H.x, H.y, H.z, H.nx, 0.3, H.nz, 4, 0xb8b2a6, 1.6, 0.04, 3, 0.5);
            return;
        }
        if (H.kind === 'agent') {
            const a = H.ref, car = g.traffic.toPhysics(a, g);
            car.controls.brake = 1; car.npcBrake = true; car.syncVisual(1, 0);
            if (g.peds) g.peds.spawnFleeing(a.x + Math.cos(a.yaw) * 1.6, a.z - Math.sin(a.yaw) * 1.6, a.yaw);
            this.hitCar(car, H, fx, fz, st, false);
            return;
        }
        if (H.kind === 'vehicle') this.hitCar(H.ref, H, fx, fz, st, false);
    }

    // A blow on a car: glass cracks, then breaks; bodywork dents.
    hitCar(v, H, fx, fz, st, parked) {
        const g = this.game, W = g.weapons, P = v.group.position, C = this.crimes;
        _qi.copy(v.group.quaternion).invert();
        _lo.set(H.x - P.x, H.y - P.y, H.z - P.z).applyQuaternion(_qi);
        _ld.set(fx, 0, fz).applyQuaternion(_qi);
        _ln.set(H.nx, H.ny, H.nz).applyQuaternion(_qi);
        let what = 'dented a car';
        if (v.type === 'car' && v.model && v.model.panes) {
            const S = v.spec, hgt = _lo.y + v.cg;
            if (hgt > S.H * 0.55) {
                // the pane nearest the blow
                let name = null, bd = 1.4;
                for (const k of Object.keys(v.model.panes)) { const c = v.model.panes[k].c; if (!c || (v.paneState[k] || 0) >= 2) continue; const d = Math.hypot(c[0] - _lo.x, c[2] - _lo.z); if (d < bd) { bd = d; name = k; } }
                if (name) {
                    if (g.glass) g.glass.inwardNext = true;      // (a blow from outside: most of it falls in)
                    crackPane(v, name, (v.paneState[name] || 0) + 1);
                    W.fx.burst(H.x, H.y, H.z, H.nx, 0.2, H.nz, 8, 0xdff0ff, 3, 0.022, 9.8, 0.45);
                    W.sound.hit('glass', 1);
                    what = 'smashed a car window';
                }
            }
            if (what === 'dented a car') {
                _lo.y += v.cg;
                if (v.dent) v.dent(_lo, _ld, 0.07 + st.dmg * 0.0015);
                W.sound.hit('metal', 1);
                W.fx.burst(H.x, H.y, H.z, H.nx, 0.2, H.nz, 5, 0xffd98a, 4, 0.02, 9.8, 0.22);
            }
            v.damage = Math.min(2, (v.damage || 0) + 0.04);
        } else W.sound.hit('metal', 1);
        this.smashed++;
        if (v.policeCar && g.police) { g.police.crime('shootcop', g.player.pos); return; }
        if (v === g.ownCar || v.owned) return;        // your own car is yours to wreck
        C.report('vandalism', g.player.pos, { detail: what, key: 'vandal:car', gap: 10 });
        if ((parked || v.locked) && !v.alarmed && Math.random() < 0.5) { v.alarmed = true; C.alarm(P.x, P.z, { secs: 18, call: 1e9, text: 'The car alarm goes off' }); if (g.peds) g.peds.scare(P, 8); }
    }

    // A shop window goes: glass on the pavement, a hole, very likely an alarm.
    smashWindow(w, x, y, z, how = 'smashed') {
        const g = this.game, W = g.weapons, C = this.crimes, b = w.box;
        W.sound.at({ x, y, z }).hit('glass', 1);
        if (g.audio && g.audio.ok) g.audio.at(x, y, z).glass(1);
        W.fx.burst(x, y, z, w.nx, 0.3, w.nz, 18, 0xdff0ff, 4, 0.03, 9.8, 0.7, 0.9);
        W.fx.hole(x + w.nx * 0.03, Math.max(y, this.world.groundAt(x, z, y + 1) + 1.1), z + w.nz * 0.03, w.nx, 0, w.nz, 1.5);
        b.windows = (b.windows || 0) + 1;
        this.smashed++;
        // the building's own pane breaks too, where it has one (world/interiors: then a way in)
        const D = g.destruction;
        if (D && D.damageAt) try { D.damageAt(x - w.nx * 0.1, y, z - w.nz * 0.1, 1.1, 14, 'impact', { byPlayer: true, glassOnly: true }); } catch (e) { /* no building there to break */ }
        if (g.peds) g.peds.scare({ x, z }, 14);
        const e = C.report('vandalism', g.player.pos, { detail: `${how} a shop window`, key: 'vandal:window', gap: 6, range: 34 });
        if (!b.alarmOff && Math.random() < 0.7) C.alarm(x, z, { entry: e, secs: 25, call: 10 });
        return e;
    }

    breakMeter(m) {
        const g = this.game, W = g.weapons;
        m.broken = true;
        this.meterMesh.setMatrixAt(m.i, ZERO);
        this.meterMesh.instanceMatrix.needsUpdate = true;
        W.sound.hit('metal', 1);
        W.fx.burst(m.x, m.y + 1.1, m.z, 0, 1, 0, 10, 0xffd24a, 4, 0.025, 9.8, 0.6, 1);
        W.fx.burst(m.x, m.y + 0.6, m.z, 0, 1, 0, 5, 0x6a737c, 3, 0.05, 9.8, 0.7, 1);
        const coins = 4 + Math.floor(Math.random() * 14);
        g.money += coins;
        this.metersBroken++; this.smashed++;
        g.ui.message(`A parking meter: $${coins} in coins`, 2);
        if (g.audio) g.audio.cash();
        this.crimes.report('vandalism', g.player.pos, { detail: 'broke open a parking meter', key: 'vandal:meter', gap: 8 });
    }

    // ------------------------------------------------------------------ tools
    // Called by weapons.js every frame a tool is in hand and can be used.
    use(W, st, fire, pressed, dt) {
        const g = this.game, p = g.player, it = W.item();
        if (st.tool === 'pour') {
            if (!fire) return;
            if (it.mag <= 0) { if (pressed) g.ui.message('The can is empty: fill it at a hardware and fuel shop, or siphon a car (G beside it)', 3); return; }
            W.toolClip = 'pour';
            p.yaw = g.rig.yaw;
            this.pourT -= dt;
            if (this.pourT > 0) return;
            this.pourT = 0.11;
            it.mag--; W.hudKey = '';
            const fx = Math.sin(g.rig.yaw), fz = Math.cos(g.rig.yaw);
            const x = p.pos.x + fx * 0.95, z = p.pos.z + fz * 0.95;
            const car = this.carAt(x, z, 1.0);
            if (car) { const k = this.crimes.fire.douse(car, 0.06); if (k >= 0.2 && !car.soakTold) { car.soakTold = true; g.ui.message(`The ${car.name} is soaked in petrol: light it, and stand back`, 3); } if (Math.random() < 0.3) this.crimes.fire.pour(x, z, p.pos.y); }
            else this.crimes.fire.pour(x + (Math.random() - 0.5) * 0.3, z + (Math.random() - 0.5) * 0.3, p.pos.y);
            if (g.audio && g.audio.ok && Math.random() < 0.5) g.audio.burst(0.05, 700, 0.06, 'bandpass', 1.2);
        } else if (st.tool === 'light') {
            if (!pressed || W.punchT > 0) return;
            W.punchT = 0.8;
            W.swingSeq = (W.swingSeq || 0) + 1; W.swingClip = 'give';
            p.yaw = g.rig.yaw;
            const fx = Math.sin(g.rig.yaw), fz = Math.cos(g.rig.yaw);
            if (g.audio && g.audio.ok) g.audio.burst(0.18, 5000, 0.03, 'highpass', 1);
            const got = this.crimes.fire.lightNear(p.pos.x + fx * 0.9, p.pos.z + fz * 0.9, 2.1, 'player');
            if (!got) g.ui.message('Nothing here will catch: pour petrol first (grass, bins and benches burn without)', 3);
        } else if (st.tool === 'throw') {
            if (!pressed || W.punchT > 0) return;
            if (it.mag <= 0) { g.ui.message('No petrol bombs left: hardware and fuel shops sell them', 2.5); return; }
            W.punchT = 1.0;
            W.swingSeq = (W.swingSeq || 0) + 1; W.swingClip = 'throw';
            p.yaw = g.rig.yaw;
            it.mag = 0; W.hudKey = '';
            this.pending = { t: 0.3, throw: true };
        } else if (st.tool === 'spray') {
            if (!fire) { this.sprayK = 0; return; }
            if (it.mag <= 0) { if (pressed) g.ui.message('The can is empty', 2); return; }
            g.camera.getWorldDirection(_f);
            W.rayStart(_o, _f);
            W.solidCast = true;        // (paint lands on a shop window's glass too)
            const H = W.cast(_o.x, _o.y, _o.z, _f.x, _f.y, _f.z, 2.6, this.hit);
            W.solidCast = false;
            const wall = H.kind === 'static' && !H.ref.prop && !H.ref.tree && !H.ref.parked && Math.abs(H.ny) < 0.3;
            if (!wall) { this.sprayK = 0; if (pressed) g.ui.message('Stand at a wall to spray it', 2); return; }
            if (this.lastTag && Math.hypot(H.x - this.lastTag.x, H.z - this.lastTag.z) < 1.8) { if (pressed) g.ui.message('This wall has your tag already: move along', 2); return; }
            W.toolClip = 'spray';
            p.yaw = g.rig.yaw;
            this.sprayK += dt / 2.4;
            it.mag = Math.max(0, it.mag - dt * 9); W.hudKey = '';
            if (Math.random() < 0.5) W.fx.burst(H.x + H.nx * 0.1, H.y, H.z + H.nz * 0.1, H.nx, 0, H.nz, 1, [0xff3fa0, 0x39d0ff, 0xffe04a][this.nextTag % 3], 0.6, 0.02, 1, 0.3, 0.6);
            if (g.audio && g.audio.ok && Math.random() < 0.4) g.audio.burst(0.06, 6000, 0.05, 'highpass', 0.7);
            this.crimes.bar('Spraying', this.sprayK);
            if (this.sprayK >= 1) { this.sprayK = 0; it.mag = Math.round(it.mag); this.tag(H.x, H.y, H.z, H.nx, H.nz); }
        } else if (st.tool === 'pick' && pressed) g.ui.message('Lock picks: stand at the door of a house, or of a shop after dark, and press E', 3);
    }

    // A tag on the wall at this point.
    tag(x, y, z, nx, nz) {
        const g = this.game;
        const m = this.tagMeshes[this.nextTag % TAGS];
        this.nextTag++;
        const gy = this.world.groundAt(x + nx, z + nz, y + 1);
        m.position.set(x + nx * 0.03, Math.max(gy + 1.0, Math.min(gy + 2.2, y)), z + nz * 0.03);
        m.quaternion.setFromUnitVectors(_z, _p.set(nx, 0, nz).normalize());
        m.scale.set(1.9, 1.15, 1);
        m.visible = true;
        this.lastTag = { x, z };
        this.tags++;
        g.ui.message('Tagged', 1.5);
        this.crimes.report('graffiti', g.player.pos, { detail: 'sprayed a wall' });
    }

    // The car whose body is within r of (x, z), if any.
    carAt(x, z, r) {
        for (const v of this.game.vehicles) {
            if (v.type !== 'car') continue;
            const P = v.group.position, dx = x - P.x, dz = z - P.z;
            if (dx * dx + dz * dz > 36) continue;
            const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
            const lf = dx * fx + dz * fz, ls = dx * fz - dz * fx;
            if (Math.abs(lf) < (v.hl || 2.2) + r && Math.abs(ls) < (v.hw || 0.95) + r) return v;
        }
        return null;
    }

    throwNow() {
        const g = this.game, p = g.player, W = g.weapons;
        const slot = this.bottleMeshes.find((m) => !m.visible);
        if (!slot) return;
        g.camera.getWorldDirection(_f);
        const b = { mesh: slot, pos: new THREE.Vector3(p.pos.x + Math.sin(p.yaw) * 0.4, p.pos.y + 1.75, p.pos.z + Math.cos(p.yaw) * 0.4), vel: new THREE.Vector3(_f.x * 17, _f.y * 17 + 4, _f.z * 17), t: 0 };
        slot.visible = true; slot.position.copy(b.pos);
        this.bottles.push(b);
        this.thrown = (this.thrown || 0) + 1;
        // the next one comes to hand
        this.rearm = 0.9;
        void W;
    }

    // ------------------------------------------------------------------ frame
    update(dt, game) {
        const W = game.weapons, C = this.crimes;
        if (this.pending) {
            this.pending.t -= dt;
            if (this.pending.t <= 0) { const b = this.pending; this.pending = null; if (game.mode === 'foot' && W.armed()) { if (b.throw) this.throwNow(); else this.land(b); } }
        }
        if (this.rearm > 0) {
            this.rearm -= dt;
            if (this.rearm <= 0) { const it = W.L.inv.molotov; if (it && it.mag <= 0 && (W.L.ammo.bottle || 0) > 0) { W.L.addAmmo('bottle', -1); it.mag = 1; W.hudKey = ''; } }
        }
        // bottles in the air
        for (let i = this.bottles.length - 1; i >= 0; i--) {
            const b = this.bottles[i];
            b.t += dt;
            const ox = b.pos.x, oy = b.pos.y, oz = b.pos.z;
            b.vel.y -= 15 * dt;
            const step = b.vel.length() * dt;
            const dx = b.vel.x * dt / step, dy = b.vel.y * dt / step, dz = b.vel.z * dt / step;
            const H = W.cast(ox, oy, oz, dx, dy, dz, step + 0.1, this.hit);
            if (H.kind || b.t > 6) {
                b.mesh.visible = false; this.bottles.splice(i, 1);
                if (H.kind === 'water') W.sound.hit('water', 1);
                else if (H.kind) C.fire.splash(H.x - dx * 0.2, H.y + 0.1, H.z - dz * 0.2, 'player');
                continue;
            }
            b.pos.addScaledVector(b.vel, dt);
            b.mesh.position.copy(b.pos);
            b.mesh.rotation.x += dt * 9; b.mesh.rotation.z += dt * 5;
        }
        // siphoning: a can in hand, beside a car (looked for a few times a second)
        if (game.mode === 'foot' && W.armed() && W.stats.tool === 'pour' && !C.action) {
            this.sipT = (this.sipT || 0) - dt;
            if (this.sipT <= 0) {
                this.sipT = 0.25;
                const it = W.item(), p = game.player.pos;
                this.sip = null;
                if (it && it.mag < 100) {
                    let car = this.carAt(p.x, p.z, 1.3), pc = null;
                    if (car && (car.wreck || car.fire)) car = null;
                    if (!car && game.parked) pc = game.parked.nearest(p, 2.2);
                    if (car || pc) this.sip = { pri: 3, text: `G: siphon petrol from this ${car ? car.name : 'car'}`, g: () => this.siphon(car, pc) };
                }
            }
            if (this.sip) C.offer(this.sip);
        } else this.sip = null;
    }

    siphon(car, pc) {
        const g = this.game, W = g.weapons, C = this.crimes;
        C.timed('Siphoning petrol', 3.2, {
            still: true, freeze: true,
            tick: () => { W.toolClip = 'pour'; },
            done: () => {
                const it = W.L.inv.jerrycan;
                if (it) { it.mag = 100; W.hudKey = ''; }
                g.ui.message('The can is full', 2);
                const mine = car && (car === g.ownCar || car.owned);
                if (!mine) C.report('vandalism', g.player.pos, { detail: 'siphoned petrol out of a car', key: 'siphon', gap: 20 });
                void pc;
            },
        });
    }

    reset() {
        this.pending = null; this.sprayK = 0; this.lastTag = null; this.rearm = 0;
        for (const b of this.bottles) b.mesh.visible = false;
        this.bottles.length = 0;
        for (const m of this.tagMeshes) m.visible = false;
        this.nextTag = 0;
        if (this.meterMesh) { for (const m of this.meters) { if (m.i === undefined) continue; m.broken = false; _m.compose(_p.set(m.x, m.y, m.z), _q.setFromAxisAngle(_up, m.yaw), _s); this.meterMesh.setMatrixAt(m.i, _m); } this.meterMesh.instanceMatrix.needsUpdate = true; }
    }
}

// A scrawl for a wall.
function tagTexture(i) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 160;
    const x = c.getContext('2d');
    const cols = [['#ff3fa0', '#ffe04a'], ['#39d0ff', '#ffffff'], ['#ffe04a', '#ff5a1a'], ['#7dff9a', '#051A53'], ['#ffffff', '#ff3a3a'], ['#c38cff', '#39d0ff']][i % 6];
    const words = ['TIDE', 'PIER 9', 'MERIDIAN', 'RUST', 'LOW SUN', 'NO KINGS'];
    x.lineJoin = 'round'; x.lineCap = 'round';
    // a soft cloud of overspray
    const g = x.createRadialGradient(128, 80, 10, 128, 80, 120);
    g.addColorStop(0, hexA(cols[0], 0.35)); g.addColorStop(1, hexA(cols[0], 0));
    x.fillStyle = g; x.fillRect(0, 0, 256, 160);
    x.font = `italic 900 ${words[i % 6].length > 5 ? 50 : 84}px sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.save(); x.translate(128, 82); x.rotate(-0.12 + (i % 3) * 0.08);
    x.lineWidth = 12; x.strokeStyle = cols[1]; x.strokeText(words[i % 6], 0, 0);
    x.fillStyle = cols[0]; x.fillText(words[i % 6], 0, 0);
    x.restore();
    // drips and an underline
    x.strokeStyle = cols[0]; x.lineWidth = 5;
    x.beginPath(); x.moveTo(40, 132); x.quadraticCurveTo(128, 148 - i * 3, 216, 128); x.stroke();
    x.lineWidth = 3;
    for (let k = 0; k < 4; k++) { const dx = 60 + k * 45 + i * 7; x.beginPath(); x.moveTo(dx, 118); x.lineTo(dx, 132 + (k * 37 + i * 11) % 24); x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
}
function hexA(h, a) { const v = parseInt(h.slice(1), 16); return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`; }

function mergeSimple(list) {
    let n = 0;
    const flat = list.map((g) => (g.index ? g.toNonIndexed() : g));
    for (const g of flat) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    let o = 0;
    for (const g of flat) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    return out;
}
