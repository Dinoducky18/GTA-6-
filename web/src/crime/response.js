// What the police do about it, beyond the stars and the patrol cars of ai/police.js.
//
//   the description   when a crime is reported by someone who saw it, the police are
//       told what the offender wore, what he drove and its plate. A patrol car only
//       knows the player by that (or by coming close): in other clothes and another
//       car, or after a respray, they drive past, and the wanted level runs down
//   road blocks       from four stars, when the player is driving: two patrol cars
//       across the road ahead and a strip of spikes that bursts the tyres
//   the helicopter    at five stars: it circles overhead with a searchlight and sees
//       what the cars cannot
//   arrest            caught, or giving oneself up (U: hands up): a fine for everything
//       on the record, guns and loot taken, some hours in a cell

import * as THREE from 'three';
import { ROAD_BY_ID } from '../world/plan.js';
import { wrapAngle } from '../core/rng.js';
import { CRIME, FINE_OTHER } from './law.js';
import { prebuild } from '../vehicles/carprebuild.js';
import { isBuilt } from '../vehicles/carbody.js';
import { carMaterial, setFinish } from '../vehicles/carmaterial.js';
import { vehLod } from '../vehicles/vehglb.js';

const $ = (id) => document.getElementById(id);
const HELI_HP = 1500;          // what the police helicopter takes: about 35 rifle hits or 15 from a heavy gun; a blast nearby does a lot at once
const _hs = new THREE.Vector3();
const game_ = (g) => g;
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const COLOURS = [[0xffffff, 'white'], [0x111111, 'black'], [0x808890, 'grey'], [0xc8102e, 'red'], [0x16335f, 'navy'], [0x00abeb, 'sky-blue'], [0x2a7a4a, 'green'], [0xe0b030, 'yellow'], [0xf08a3a, 'orange'], [0x7a3a8a, 'purple'], [0x8a5a3a, 'brown'], [0xf2a0c0, 'pink'], [0xc8ccd2, 'silver'], [0xe8d9b0, 'cream']];
const _c = new THREE.Color(), _c2 = new THREE.Color();
export function colourName(hex) {
    _c.setHex(hex);
    let best = 'grey', bd = 1e9;
    for (const [h, n] of COLOURS) { _c2.setHex(h); const d = (_c.r - _c2.r) ** 2 + (_c.g - _c2.g) ** 2 + (_c.b - _c2.b) ** 2; if (d < bd) { bd = d; best = n; } }
    return best;
}

export class Response {
    constructor(game, crimes) {
        this.game = game;
        this.crimes = crimes;
        this.desc = null;            // what the police were told: { shirt, pants, car, paint, plate }
        this.blocks = [];
        this.blockT = 12;
        this.heli = null;
        this.handsUp = false;
        this.arrests = 0;
        this.blockMode = 'auto';     // road blocks: 'auto' (from four stars), 'on', 'off'
        this.heliMode = 'auto';      // the helicopter: 'auto' (at five stars), 'on', 'off'
        this.lineT = 0; this.fits = true;
        this.el = $('wantedline');
        this.buildHeli();
        // an arrest is more than the fine the patrol car hands out
        const pol = game.police, bust = pol.bust.bind(pol);
        pol.bust = (g) => { const stars = pol.wanted; bust(g); this.arrest(stars); };
    }

    // For other systems (missions): road blocks and the helicopter on, off, or as the
    // wanted level decides.
    setRoadBlocks(mode) { this.blockMode = mode === true ? 'on' : mode === false ? 'off' : mode || 'auto'; if (this.blockMode === 'off') this.clearBlocks(); return this.blockMode; }
    setHelicopter(mode) { this.heliMode = mode === true ? 'on' : mode === false ? 'off' : mode || 'auto'; return this.heliMode; }

    // ------------------------------------------------------------------ the description
    look() { const r = this.game.roster; return r ? r.lookOf(r.cur) : { shirt: 0, pants: 0 }; }
    car() {
        const g = this.game, v = g.mode === 'drive' ? g.vehicle : null;
        if (!v || v.type !== 'car') return null;
        return { kind: v.kind, name: v.name, paint: v.material.userData.uPaint ? v.material.userData.uPaint.value.getHex() : 0, plate: this.crimes.carcrime.plate(v) };
    }

    // The police are told what the player looks like now.
    describe() {
        const l = this.look(), c = this.car();
        const d = this.desc || (this.desc = { shirt: 0, pants: 0, car: null, name: '', paint: 0, plate: '' });
        d.shirt = l.shirt; d.pants = l.pants; d.who = this.game.who;
        if (c) { d.car = c.kind; d.name = c.name; d.paint = c.paint; d.plate = c.plate; }
        this.line = '';
    }
    // Do they match? Clothes on foot; in a car, the car (its plate, or its model and colour).
    matches() {
        const d = this.desc;
        if (!d) return true;
        const c = this.car();
        if (c) return !!d.car && (c.plate === d.plate || (c.kind === d.car && colourName(c.paint) === colourName(d.paint)));
        const l = this.look();
        return l.shirt === d.shirt && l.pants === d.pants;
    }
    // Does this patrol car, dist metres away with a clear view, know it is him?
    recognise(u, dist) {
        if (!this.desc) return true;
        if (dist < 24) { if (!this.matches()) this.describe(); return true; }       // close enough to see the face (and what he wears now)
        return this.matches();
    }

    // The clothes or the car changed while wanted and nothing they were told fits any
    // more: if nobody is looking, the search runs down fast.
    changed(what) {
        const g = this.game, pol = g.police;
        if (pol.seen) { g.ui.message(`They saw you change ${what === 'clothes' ? 'clothes' : 'cars'}`, 2.5); this.describe(); return; }
        if (pol.wanted <= 2) {
            pol.wanted = 0; pol.seenTimer = 0; pol.gunCrime = false;
            this.crimes.carcrime.noEvade = true;
            this.crimes.stats.shaken = (this.crimes.stats.shaken || 0) + 1;
            g.ui.big('NOT THE ONE THEY WANT', 2.5);
            g.ui.message(`In ${what === 'clothes' ? 'other clothes' : 'another car'} nobody knows you: the police have given up`, 4);
            this.desc = null;
        } else {
            pol.wanted--; pol.seenTimer = Math.max(pol.seenTimer, 4);
            this.crimes.stats.shaken = (this.crimes.stats.shaken || 0) + 1;
            g.ui.message(`In ${what === 'clothes' ? 'other clothes' : 'another car'} they do not know you from a distance: wanted level ${pol.wanted}`, 4);
        }
    }

    clearHeat() { this.desc = null; this.line = ''; this.handsUp = false; this.clearBlocks(); }

    // ------------------------------------------------------------------ arrest
    surrender() {
        const g = this.game, pol = g.police;
        if (this.handsUp) { this.handsUp = false; pol.gunCrime = this.wasGun; g.ui.message('You put your hands down', 1.5); return; }
        if (!pol || pol.wanted === 0) { g.ui.message('Nobody is after you', 1.5); return; }
        if (g.mode !== 'foot') { g.ui.message('Get out of the car to give yourself up', 2); return; }
        this.handsUp = true; this.wasGun = pol.gunCrime;
        // (hands in the air: they hold their fire and come for him)
        pol.gunCrime = false;
        g.weapons.equip(null, true);
        g.ui.message('Hands up. Stand still: they will come for you (U again to change your mind)', 4);
    }

    // After the patrol car's own fine: everything on the record is paid for.
    arrest(stars) {
        const g = this.game, C = this.crimes, W = g.weapons;
        this.arrests++;
        this.handsUp = false;
        C.stats.arrests = (C.stats.arrests || 0) + 1;
        let fine = 0, n = 0;
        for (const e of C.record) {
            if (e.status === 4 || e.status < 2) continue;
            // (what was only reported is pinned on him now that they have him, if it was recent)
            if (e.status === 2 && C.now() - (e.day * 24 + e.hour) > 24) continue;
            e.status = 4; e.note = 'convicted';
            fine += (CRIME[e.type] ? CRIME[e.type].fine : FINE_OTHER); n++;
        }
        fine = Math.min(Math.max(0, Math.round(g.money)), fine);
        g.money -= fine;
        // guns and loot are taken
        const L = W.L, guns = L.count();
        L.inv = {}; L.pick = {}; L.current = null; L.ammo = {}; L.armour = 0;
        W.use(L);
        const swag = C.burglary.confiscate() + C.theft.confiscate();
        // some hours in a cell
        const hours = Math.min(12, 3 + stars * 2);
        g.hour = (g.hour + hours) % 24;
        // out on the pavement in front of the nearest police station
        const P = g.player.pos, spots = g.world.content.spots.police || [];
        let best = null, bd = 1e12;
        for (const s of spots) { const d = (s.x - P.x) ** 2 + (s.z - P.z) ** 2; if (d < bd) { bd = d; best = s; } }
        if (g.property) best = g.property.wakeSpot(P, best);      // (a home that was bought, when it is nearer: property.js)
        if (best) {
            if (g.mode === 'drive') g.exitVehicle(true);
            const ox = -Math.cos(best.yaw), oz = Math.sin(best.yaw), plan = g.world.plan;
            let x = best.x + ox * 3.2, z = best.z + oz * 3.2;
            const a = plan.nearestRoad(x, z, 80), b = plan.nearestRoad(best.x - ox * 3.2, best.z - oz * 3.2, 80);
            if (a && b && b.dist > a.dist) { x = best.x - ox * 3.2; z = best.z - oz * 3.2; }
            g.player.place(x, g.world.groundAt(x, z, 500), z, Math.atan2(best.x - x, best.z - z));
            g.player.knock = 0;
            g.rig.yaw = g.player.yaw;
        }
        this.clearHeat();
        C.carcrime.noEvade = true;
        for (const u of g.police.units.slice()) if (u.car.group.position.distanceTo(g.player.pos) > 60) { g.removeVehicle(u.car); g.police.units.splice(g.police.units.indexOf(u), 1); }
        if (g.officers) g.officers.clear();
        g.ui.message(`${best && best.name ? best.name : 'The police station'}: ${n} offence${n === 1 ? '' : 's'} on the sheet, fined $${fine.toLocaleString('en-US')}${guns ? ', your weapons taken' : ''}${swag ? ', the loot and the tools taken' : ''}. Out after ${hours} hours`, 8);
        C.emit('arrest', { stars, fine, offences: n, hours });
        g.autosaveSoon('arrest');
    }

    // ------------------------------------------------------------------ road blocks
    // Two patrol cars across the road ahead of the player, and spikes between them.
    roadBlock() {
        const g = this.game, pol = g.police, v = g.vehicle, plan = g.world.plan;
        if (!v || v.speed < 8) return false;
        // (two patrol cars at once: not before their body is grown, off the main thread; tried again soon)
        prebuild.want('police', 0, { whole: true, urgent: true });
        if (!isBuilt('police', 0)) return false;
        const P = v.group.position, sp = v.speed, dx = v.vel.x / sp, dz = v.vel.z / sp;
        // the road the player will be on in a few seconds
        for (const ahead of [150, 120, 190]) {
            const nr = plan.nearestRoad(P.x + dx * ahead, P.z + dz * ahead, 40);
            if (!nr) continue;
            const e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b], cls = ROAD_BY_ID[e.cls];
            const ex = (B.x - A.x) / e.len, ez = (B.z - A.z) / e.len;
            if (Math.abs(ex * dx + ez * dz) < 0.75) continue;                    // a cross street: he is not coming this way
            const t = Math.max(0.25, Math.min(0.75, nr.t));
            const cx = A.x + (B.x - A.x) * t, cz = A.z + (B.z - A.z) * t, cy = plan.edgeHeight(e, t);
            if (Math.hypot(cx - P.x, cz - P.z) < 90) continue;
            if (this.blocks.some((b) => Math.hypot(b.x - cx, b.z - cz) < 120)) continue;
            // out of sight of the camera until he comes round to it? (not required: they are far)
            const yaw = Math.atan2(ex, ez), nx = -ez, nz = ex, half = cls.width / 2;
            const cars = [];
            for (const side of [-1, 1]) {
                const off = side * (half - 2.6);
                const car = g.spawnCar('police', cx + nx * off, cz + nz * off, yaw + Math.PI / 2 * side, { paint: 0x111111, finish: 'gloss', tint: 0.6 });
                pol.addUnit(car);
                const u = pol.units[pol.units.length - 1];
                u.hold = true; u.block = true;
                cars.push(car);
            }
            // the spikes: across the gap, a little in front of the cars
            const toP = Math.sign((P.x - cx) * ex + (P.z - cz) * ez) || 1;
            const sx = cx + ex * toP * 7, sz = cz + ez * toP * 7;
            const strip = this.strip();
            strip.position.set(sx, cy + 0.06, sz); strip.rotation.y = yaw; strip.scale.set(cls.width - 1.2, 1, 1); strip.visible = true;
            this.blocks.push({ x: cx, z: cz, sx, sz, ex, ez, half: cls.width / 2, cars, strip, t: 0 });
            g.ui.message('Road block ahead: they have put spikes down', 3);
            return true;
        }
        return false;
    }
    strip() {
        this.strips = this.strips || [];
        let s = this.strips.find((m) => !m.visible);
        if (!s) {
            const c = document.createElement('canvas'); c.width = 256; c.height = 16;
            const x = c.getContext('2d');
            x.fillStyle = '#17191c'; x.fillRect(0, 0, 256, 16);
            x.fillStyle = '#c9ced4';
            for (let i = 0; i < 32; i++) { x.beginPath(); x.moveTo(i * 8 + 1, 14); x.lineTo(i * 8 + 4, 2); x.lineTo(i * 8 + 7, 14); x.fill(); }
            const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
            s = new THREE.Mesh(new THREE.BoxGeometry(1, 0.07, 0.5), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, metalness: 0.4 }));
            s.visible = false;
            this.game.scene.add(s);
            this.strips.push(s);
        }
        return s;
    }
    clearBlocks() {
        const g = this.game, pol = g.police;
        for (const b of this.blocks) {
            b.strip.visible = false;
            for (const car of b.cars) { const u = pol.units.find((x) => x.car === car); if (u) { u.hold = false; u.block = false; } }
        }
        this.blocks.length = 0;
    }

    // ------------------------------------------------------------------ the helicopter
    buildHeli() {
        const g = new THREE.Group();
        // the helicopter modelled in Blender (vehicles/vehglb.js), drawn by the car material: three
        // pieces (body, rotor, tail rotor) at three levels of detail. Without the model file
        // (a build without web/models), the boxes below.
        if (this.buildHeliModel(g)) return this.finishHeli(g);
        const body = new THREE.MeshStandardMaterial({ color: 0x16224a, roughness: 0.5, metalness: 0.4 }), white = new THREE.MeshStandardMaterial({ color: 0xe8ecf2, roughness: 0.5 }), dark = new THREE.MeshStandardMaterial({ color: 0x0c0e12, roughness: 0.4 });
        const add = (geo, mat, x, y, z, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); g.add(m); return m; };
        add(new THREE.SphereGeometry(1.25, 12, 8).scale(1, 1, 1.5), body, 0, 0, 0.4);
        add(new THREE.SphereGeometry(1.0, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.9, 1.3), dark, 0, 0.15, 1.2, Math.PI / 2.4);
        add(new THREE.BoxGeometry(0.9, 0.5, 2.0), white, 0, -0.35, 0.2);
        add(new THREE.CylinderGeometry(0.22, 0.1, 4.6, 8), body, 0, 0.15, -3.2, Math.PI / 2);
        add(new THREE.BoxGeometry(0.08, 1.3, 0.7), white, 0, 0.6, -5.3);
        add(new THREE.BoxGeometry(1.4, 0.06, 0.4), body, 0, 0.15, -4.9);
        add(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 6), dark, 0, 1.35, 0.2);
        for (const s of [-1, 1]) { add(new THREE.BoxGeometry(0.08, 0.08, 3.2), dark, s * 0.95, -1.25, 0.3); add(new THREE.BoxGeometry(0.06, 0.7, 0.06), dark, s * 0.85, -0.9, 1.0, 0, s * 0.3); add(new THREE.BoxGeometry(0.06, 0.7, 0.06), dark, s * 0.85, -0.9, -0.4, 0, s * 0.3); }
        this.rotor = add(new THREE.BoxGeometry(9.6, 0.05, 0.34), dark, 0, 1.6, 0.2);
        this.rotor2 = add(new THREE.BoxGeometry(0.34, 0.05, 9.6), dark, 0, 1.6, 0.2);
        this.tail = add(new THREE.BoxGeometry(0.05, 1.7, 0.16), dark, 0.2, 0.6, -5.3);
        this.heliMats = [body, white, dark];      // (charred when it is shot down)
        return this.finishHeli(g);
    }
    buildHeliModel(g) {
        const mat = carMaterial({});
        setFinish(mat, 'gloss', 0x16224a);
        const body = vehLod('heli', 'body', mat, [45, 140], false);
        if (!body) return false;
        g.add(body);
        this.rotor = vehLod('heli', 'rotor', mat, [45, 140], false);
        this.tail = vehLod('heli', 'tailrotor', mat, [30, 90], false);
        g.add(this.rotor); g.add(this.tail);
        this.rotor2 = new THREE.Object3D();       // (the boxes' second blade: nothing to turn here)
        mat.userData.uState.value.set(1, 0, 1, 0);       // lamps on, the police lamps flash
        mat.userData.uNight.value = 1;
        this.heliMats = [mat];
        this.heliMat = mat;
        return true;
    }
    finishHeli(g) {
        g.visible = false;
        g.traverse((m) => { m.castShadow = false; });
        this.game.scene.add(g);
        this.heliMesh = g;
        this.heliColors = this.heliMats.map((m) => m.color.getHex());
        this.heliWait = 0;                        // seconds before another one comes after one is shot down
        // the searchlight: a cone of light down to a bright patch on the ground
        const cone = new THREE.CylinderGeometry(0.25, 1, 1, 20, 1, true).translate(0, -0.5, 0);
        this.beam = new THREE.Mesh(cone, new THREE.ShaderMaterial({
            vertexShader: 'varying float vH; void main() { vH = -position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
            fragmentShader: 'varying float vH; void main() { float a = 0.16 * (1.0 - vH * 0.75); gl_FragColor = vec4(vec3(0.85, 0.92, 1.0) * a, 1.0); }',
            transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
        }));
        this.beam.visible = false; this.beam.frustumCulled = false;
        this.spot = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
            vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
            fragmentShader: 'varying vec2 vUv; void main() { float d = length(vUv - 0.5) * 2.0; float a = smoothstep(1.0, 0.55, d) * 0.5; gl_FragColor = vec4(vec3(0.85, 0.92, 1.0) * a, 1.0); }',
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
        }));
        this.spot.visible = false; this.spot.frustumCulled = false;
        this.game.scene.add(this.beam); this.game.scene.add(this.spot);
    }

    updateHeli(dt, game, P) {
        // (sbs-hd-vehicles: the patrol cars cannot follow an aircraft or a boat, so the helicopter comes sooner: from two stars
        // for anything in the air, from three on the water; it follows an aircraft behind and above instead of circling)
        const pv = game.mode === 'drive' ? game.vehicle : null;
        const air = !!pv && (pv.type === 'heli' || pv.type === 'plane') && !pv.onGround;
        const sea = !!pv && pv.type === 'boat';
        this.chasingAir = air;
        const pol = game.police, want = this.heliMode !== 'off' && (pol.wanted >= 5 || this.heliMode === 'on' || (air && pol.wanted >= 2) || (sea && pol.wanted >= 3)) && !(game.weapons && game.weapons.down);
        let h = this.heli;
        if (this.heliWait > 0) this.heliWait -= dt;
        if (h && h.dead) { this.updateHeliWreck(dt, game, h); return; }
        if (!h) {
            if (!want || this.heliWait > 0) return;
            // it comes in from far off
            const a = Math.random() * Math.PI * 2;
            h = this.heli = { x: P.x + Math.cos(a) * 320, y: P.y + 90, z: P.z + Math.sin(a) * 320, yaw: 0, a: a + Math.PI, sx: P.x, sz: P.z, sees: false, leave: false, t: 0, thump: 0, hp: HELI_HP, dead: false, smokeT: 0 };
            this.heliMats.forEach((m, i) => m.color.setHex(this.heliColors[i]));
            this.heliMesh.visible = true; this.beam.visible = true; this.spot.visible = true;
            game.ui.message('A police helicopter is on its way', 3);
        }
        h.t += dt;
        if (!want) h.leave = true;
        // circle the player (or fly off)
        let tx, tz;
        if (h.leave) { tx = h.x + Math.sin(h.yaw) * 80; tz = h.z + Math.cos(h.yaw) * 80; } else if (air) {
            // behind the aircraft and a little to one side, where it can keep it in the light
            const vs = Math.hypot(pv.vel.x, pv.vel.z), dx0 = vs > 2 ? pv.vel.x / vs : Math.sin(pv.yaw), dz0 = vs > 2 ? pv.vel.z / vs : Math.cos(pv.yaw);
            tx = P.x - dx0 * 55 + dz0 * 18; tz = P.z - dz0 * 55 - dx0 * 18;
        } else { h.a += dt * 0.32; const rr = game.ordnance && game.ordnance.cloudAt(P.x, P.z, 6) ? 70 : 34; tx = P.x + Math.cos(h.a) * rr; tz = P.z + Math.sin(h.a) * rr; }      // (it keeps away from smoke: game/ordnance.js)
        const dx = tx - h.x, dz = tz - h.z, d = Math.hypot(dx, dz);
        const sp = Math.min(d * 0.9, h.leave ? 42 : air ? 78 : 58);
        if (d > 0.01) { h.x += dx / d * sp * dt; h.z += dz / d * sp * dt; h.yaw += wrapAngle(Math.atan2(dx, dz) - h.yaw) * Math.min(1, dt * 2.5); }
        const ground = game.world.groundAt(h.x, h.z, 500);
        const hurt = 1 - Math.max(0, h.hp) / HELI_HP;
        const ty = (air && !h.leave ? Math.max(P.y + 12, ground + 30) : Math.max(P.y, ground) + (h.leave ? 110 : 46)) - (hurt > 0.75 ? (hurt - 0.75) * 120 : 0);
        h.y += (ty - h.y) * Math.min(1, dt * 0.8);
        const m = this.heliMesh;
        m.position.set(h.x, h.y, h.z);
        m.rotation.set(Math.min(0.3, sp * 0.006), h.yaw, hurt > 0.75 ? Math.sin(h.t * 3) * 0.25 * (hurt - 0.7) : 0, 'YXZ');
        if (hurt > 0.45) this.heliSmoke(dt, game, h, hurt);
        this.rotor.rotation.y += dt * 38; this.rotor2.rotation.y += dt * 38; this.tail.rotation.x += dt * 50;
        if (this.heliMat) this.heliMat.userData.uTime.value = h.t;
        // the light follows the player, a little behind
        const k = Math.min(1, dt * (h.leave ? 0.5 : 2.2));
        h.sx += (P.x - h.sx) * k; h.sz += (P.z - h.sz) * k;
        const sy = game.world.groundAt(h.sx, h.sz, P.y + 3);
        _a.set(h.x, h.y - 1.2, h.z); _b.set(h.sx, sy, h.sz);
        const len = _a.distanceTo(_b);
        this.beam.position.copy(_a);
        this.beam.quaternion.setFromUnitVectors(_v.set(0, -1, 0), _b.sub(_a).divideScalar(len));
        this.beam.scale.set(7, len, 7);
        this.spot.position.set(h.sx, sy + 0.08, h.sz); this.spot.scale.setScalar(7);
        // does it see him? (in the light, and no roof in the way)
        // (an aircraft: in sight within 320 m, light or no light)
        h.sees = !h.leave && (air ? Math.hypot(P.x - h.x, P.y - h.y, P.z - h.z) < 320 : Math.hypot(P.x - h.sx, P.z - h.sz) < 8) && this.crimes.los(h.x, h.y, h.z, P.x, P.y + 1.2, P.z);
        if (h.sees) { pol.seen = true; pol.seenTimer = 0; pol.lastSeen.copy(P); if (this.desc && !this.matches()) this.describe(); }
        // the beat of the blades
        h.thump -= dt;
        const dc = game.camera.position.distanceTo(m.position);
        if (h.thump <= 0 && dc < 600 && game.audio && game.audio.ok) { h.thump = 0.09; game.audio.at(m.position).burst(0.5, 95, 0.05, 'lowpass', 1.2, 0, 'heli'); }
        if (h.leave && (h.t > 600 || Math.hypot(h.x - P.x, h.z - P.z) > (air ? 900 : 420))) { this.heli = null; m.visible = false; this.beam.visible = false; this.spot.visible = false; }
        else if (h.leave && want) h.leave = false;
    }

    // ------------------------------------------------------------------ shooting the helicopter down
    // The ray of a bullet against the helicopter: its body and its tail boom as two balls. Returns the distance, or -1.
    heliTest(ox, oy, oz, dx, dy, dz, best) {
        const h = this.heli;
        if (!h || !this.heliMesh.visible || h.gone) return -1;
        const m = this.heliMesh.matrixWorld;
        let t = -1;
        for (let k = 0; k < 2; k++) {
            if (k === 0) _hs.set(0, 0.1, 0.2).applyMatrix4(m); else _hs.set(0, 0.15, -3.4).applyMatrix4(m);
            const r = k === 0 ? 2.1 : 1.2;
            const px = _hs.x - ox, py = _hs.y - oy, pz = _hs.z - oz, along = px * dx + py * dy + pz * dz;
            if (along < -r || along > best + r) continue;
            const d2 = px * px + py * py + pz * pz - along * along;
            if (d2 > r * r) continue;
            const tt = along - Math.sqrt(r * r - d2);
            if (tt >= 0 && tt < best && (t < 0 || tt < t)) { t = tt; this.heliPart = k; }
        }
        return t;
    }
    // A bullet struck it. Metal sparks, and its health goes down: below half it smokes, at the end it falls.
    heliHit(H, dmg, mine) {
        const g = this.game, h = this.heli;
        if (!h || h.dead) return;
        const fx = g.weapons && g.weapons.fx;
        if (fx) { fx.spark(H.x, H.y, H.z, H.nx || 0, H.ny || 1, H.nz || 0, 5, 9, 0.28); fx.glow(H.x, H.y, H.z, H.nx || 0, H.ny || 1, H.nz || 0, 0xfff0b0, 0.9, 0.06, 0.5); }
        h.hp -= dmg * (this.heliPart === 1 ? 1.4 : 1);
        if (mine && g.police && g.police.wanted < 5) g.police.crime('shootcop', g.playerPos());
        if (h.hp <= 0) this.heliDown(game_(g), h, mine);
    }
    // A blast near it (grenades, petrol pumps, cars going up): the nearer, the worse.
    heliBlast(x, y, z, radius, energy, mine) {
        const h = this.heli;
        if (!h || h.dead || !this.heliMesh.visible) return;
        const d = Math.hypot(h.x - x, h.y - y, h.z - z);
        if (d > radius + 5) return;
        h.hp -= energy * 1.6 * (1 - d / (radius + 5));
        if (h.hp <= 0) this.heliDown(this.game, h, mine);
    }
    // Smoke from the tail while it is hurt, black and with flames when it is nearly done.
    heliSmoke(dt, game, h, hurt) {
        h.smokeT -= dt;
        if (h.smokeT > 0) return;
        h.smokeT = hurt > 0.75 ? 0.05 : 0.11;
        const dark = hurt > 0.75;
        _hs.set(0, 0.3, -2.6).applyMatrix4(this.heliMesh.matrixWorld);
        if (game.carFx && game.carFx.puff) game.carFx.puff(_hs.x, _hs.y, _hs.z, (Math.random() - 0.5) * 2, 1.5 + Math.random(), (Math.random() - 0.5) * 2, dark, dark ? 2.6 : 1.8);
        else if (game.weapons && game.weapons.fx) game.weapons.fx.puff(_hs.x, _hs.y, _hs.z, dark ? 0x222222 : 0x888888, 1.6, 1.4, 0.6, 3, 0.8);
        if (dark && game.weapons && game.weapons.fx) game.weapons.fx.glow(_hs.x, _hs.y, _hs.z, 0, 1, 0, 0xff7a1a, 2.2, 0.1, 0.9);
    }
    // It is shot down: a blast in the air, the searchlight goes out, and it falls turning, burning.
    heliDown(game, h, mine) {
        if (h.dead) return;
        h.dead = true; h.hp = 0; h.leave = false;
        h.vy = 0; h.vx = Math.sin(h.yaw) * 14; h.vz = Math.cos(h.yaw) * 14;
        h.spin = (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 3);
        h.deadT = 0; h.boom = 0;
        this.beam.visible = false; this.spot.visible = false;
        this.heliMats.forEach((m) => m.color.setHex(0x1b1b1b));
        if (game.destruction) game.destruction.blast(h.x, h.y, h.z, 700, 10, { byPlayer: !!mine, noFire: true });
        game.ui.message('Police helicopter down!', 3);
        this.heliWait = 110;                                     // another one is sent after this many seconds, if the player is still at five stars
    }
    updateHeliWreck(dt, game, h) {
        const m = this.heliMesh;
        h.deadT += dt;
        if (!h.landed) {
            h.vy -= 22 * dt;
            h.x += h.vx * dt; h.z += h.vz * dt; h.y += h.vy * dt;
            h.yaw += h.spin * dt;
            m.rotation.set(Math.min(1.2, h.deadT * 0.5), h.yaw, h.spin * 0.12 * Math.min(2, h.deadT), 'YXZ');
            m.position.set(h.x, h.y, h.z);
            this.rotor.rotation.y += dt * 14; this.rotor2.rotation.y += dt * 14;
            this.heliSmoke(dt, game, h, 1);
            // bursts of flame as it falls
            h.boom -= dt;
            if (h.boom <= 0 && game.weapons && game.weapons.fx) { h.boom = 0.35; game.weapons.fx.glow(h.x, h.y, h.z, 0, 1, 0, 0xff6a10, 4, 0.25, 1); }
            const ground = game.world.groundAt(h.x, h.z, h.y + 5);
            if (h.y <= ground + 1.1) {
                h.landed = true; h.y = ground + 1.1;
                m.position.set(h.x, h.y, h.z);
                m.rotation.set(0.35, h.yaw, 0.6, 'YXZ');
                if (game.destruction) { game.destruction.blast(h.x, h.y, h.z, 1600, 18, { byPlayer: false }); game.destruction.ignite(h.x, h.y, h.z); }
                this.rotor.visible = this.rotor2.visible = this.tail.visible = false;
            }
        } else {
            // the wreck smoulders for a while, then is gone
            h.smokeT -= dt;
            if (h.smokeT <= 0) { h.smokeT = 0.25; this.heliSmoke(0.3, game, h, 1); }
            if (h.deadT > 70) { m.visible = false; this.rotor.visible = this.rotor2.visible = this.tail.visible = true; this.heli = null; }
        }
    }

    // ------------------------------------------------------------------ frame
    update(dt, game) {
        const pol = game.police, C = this.crimes, P = game.playerPos();
        if (!pol) return;
        if (game.input.consume('surrender')) this.surrender();
        // a few times a second: do the clothes and the car still fit what the police were
        // told, and the line under the stars that says what that is
        this.lineT -= dt;
        if (this.lineT <= 0) {
            this.lineT = 0.25;
            let fits = this.matches();
            // other clothes, another car, a respray
            if (this.fits && !fits && pol.wanted > 0 && this.desc) {
                const v = game.mode === 'drive' ? game.vehicle : null;
                // (a car whose theft was seen is no disguise: they were told which car; and
                // someone they know only on foot is not let off for getting into a car:
                // from a distance they do not know the car, and the search runs down as it does)
                if (v && v.theft && v.theft.status >= 3) { this.describe(); fits = true; }
                else if (!v || this.desc.car) this.changed(v ? 'car' : 'clothes');
            }
            this.fits = fits;
            let line = '';
            if (pol.wanted > 0 && this.desc) {
                const d = this.desc;
                line = `Looking for: ${colourName(d.shirt)} top, ${colourName(d.pants)} trousers${d.car ? `  ·  ${colourName(d.paint)} ${d.name} ${d.plate}` : ''}${fits ? '' : '  ·  not what you look like now'}`;
            } else if (pol.wanted > 0) line = 'Looking for: anyone near the scene';
            if (line !== this.line) { this.line = line; this.el.textContent = line; }
        }
        if (pol.wanted === 0) {
            if (this.desc && !this.desc.keep) this.desc = null;
            if (this.blocks.length && this.blockMode !== 'on') this.clearBlocks();
            this.handsUp = false;
        }
        // hands up: stand and wait
        if (this.handsUp) {
            const pe = game.people;
            if (game.mode !== 'foot' || game.player.speed > 1.2 || (game.weapons.current && game.weapons.raise > 0.2)) { this.handsUp = false; pol.gunCrime = this.wasGun; game.ui.message('You put your hands down', 1.5); }
            else {
                if (pe && pe.playerAnim) pe.playerAnim.playUpperBody('handsup', 0.4);
                C.offer(this.upOffer || (this.upOffer = { pri: 2, text: 'Hands up: waiting for the police (U: think again)' }));
                // an officer on foot near enough makes the arrest
                let near = false;
                if (game.officers) for (const o of game.officers.list) if (o.mode !== 'dead' && (o.x - P.x) ** 2 + (o.z - P.z) ** 2 < 100) near = true;
                for (const u of pol.units) if (!u.empty && u.car.group.position.distanceTo(P) < 12 && u.car.speed < 5) near = true;
                this.upT = near ? (this.upT || 0) + dt : 0;
                if (this.upT > 2.2) { this.upT = 0; pol.bust(game); }
            }
        }
        // road blocks
        for (let i = this.blocks.length - 1; i >= 0; i--) {
            const b = this.blocks[i];
            b.t += dt;
            const d = Math.hypot(P.x - b.x, P.z - b.z);
            // the spikes: any car that drives over them
            for (const v of game.vehicles) {
                if (v.type !== 'car' || v.policeCar || v.speed < 2) continue;
                const p = v.group.position, rx = p.x - b.sx, rz = p.z - b.sz;
                const along = rx * b.ex + rz * b.ez, across = -rx * b.ez + rz * b.ex;
                if (Math.abs(along) < (v.hl || 2.2) && Math.abs(across) < b.half - 0.3 && !v.spiked) {
                    v.spiked = true;
                    let n = 0;
                    for (let k = 0; k < v.wheels.length; k++) if (v.burstTyre(k)) n++;
                    if (n && v === game.vehicle) { game.ui.message('Spikes: the tyres are gone', 3); if (game.weapons) game.weapons.sound.tyre(); game.rig.addShake(0.4); this.spiked = (this.spiked || 0) + 1; }
                }
            }
            if ((pol.wanted < 3 && this.blockMode !== 'on') || d > 330 || b.t > 150) {
                b.strip.visible = false;
                for (const car of b.cars) { const u = pol.units.find((x) => x.car === car); if (u) { u.hold = false; u.block = false; } }
                this.blocks.splice(i, 1);
            }
        }
        // (sbs-hd-vehicles: no road blocks for aircraft and boats: they are not on the roads)
        const offRoad = game.vehicle && (game.vehicle.type === 'heli' || game.vehicle.type === 'plane' || game.vehicle.type === 'boat');
        if (this.blockMode !== 'off' && (pol.wanted >= 4 || this.blockMode === 'on') && game.mode === 'drive' && !offRoad && this.blocks.length < 2) {
            this.blockT -= dt;
            if (this.blockT <= 0) { this.blockT = this.roadBlock() ? 28 : 5; }
        }
        this.updateHeli(dt, game, P);
    }

    blips(out) {
        for (const b of this.blocks) out.push({ x: b.sx, z: b.sz, color: '#ff3a3a', size: 5, cat: 'police', label: 'Roadblock', kind: 'police roadblock' });
        if (this.heli) out.push({ x: this.heli.x, z: this.heli.z, color: Math.floor(this.crimes.time * 4) % 2 ? '#ffffff' : '#3a7bff', size: 5, edge: true, cat: 'police', label: 'Police helicopter', kind: 'police helicopter with a searchlight' });
    }

    reset() {
        this.desc = null; this.line = ''; this.el.textContent = ''; this.handsUp = false; this.fits = true; this.lineT = 0; this.blockMode = 'auto'; this.heliMode = 'auto';
        this.clearBlocks();
        if (this.heli) { this.heli = null; this.heliMesh.visible = false; this.beam.visible = false; this.spot.visible = false; this.rotor.visible = this.rotor2.visible = this.tail.visible = true; }
        this.heliWait = 0;
    }
    serialize() { return { desc: this.desc }; }
    load(s) { if (s && s.desc && typeof s.desc === 'object') this.desc = { shirt: s.desc.shirt | 0, pants: s.desc.pants | 0, car: s.desc.car || null, name: String(s.desc.name || ''), paint: s.desc.paint | 0, plate: String(s.desc.plate || ''), who: s.desc.who | 0 }; }
}

void _q; void _up;
