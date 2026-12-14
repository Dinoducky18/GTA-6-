// Guns on foot: what the player owns and has in hand, aiming, firing, reloading, the
// bullet's path through the world and what it does where it lands, the gun in the
// player's hands, the crosshair and the ammunition on the HUD, health and armour.
//
// Right mouse aims, left mouse fires, R reloads, 1 to 6 (or the wheel) pick a weapon.

import * as THREE from 'three';
import { CLASSES, CALIBRES } from '../data/guns.js';
import { ROAD_BY_ID } from '../world/plan.js';
import { statsOf, gunOf, voiceOf, slotsOf, magSize } from './weapondata.js';
import { gunParts, gunGeometry, gunMaterial, drawGun, drawFist, GUN_SCALE } from './gunmesh.js';
import { gunMatFor } from './gunfinish.js';
import { GunFx } from './gunfx.js';
import { Surfaces } from './surfaces.js';
import { Wheel } from './wheel.js';
import { GunAudio } from '../audio/gun_audio.js';
import { gunHand } from './characters.js';
import { clamp } from '../core/rng.js';

const $ = (id) => document.getElementById(id);
const RAD = Math.PI / 180;
import { prebuild } from '../vehicles/carprebuild.js';
const BODY_URGENT = { whole: false, urgent: true };
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _muz = new THREE.Vector3(), _lo = new THREE.Vector3(), _ld = new THREE.Vector3(), _ln = new THREE.Vector3();
const _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _e = new THREE.Euler(), _n = new THREE.Vector3();
const FLIP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const _ch = { col: null, nx: 0, ny: 0, nz: 0 };
const _box = { t: 0, nx: 0, ny: 0, nz: 0 };
const _hand = { x: 0, y: 0, z: 0 };

// Ray (local origin o, direction d) against a box centred at (0, cy, 0) with half sizes
// (hx, hy, hz). Returns the distance or -1; the face normal goes into _box.
function rayBox(ox, oy, oz, dx, dy, dz, hx, hy, hz, cy, maxT) {
    let t0 = 0, t1 = maxT, axis = -1, sign = 0;
    for (let k = 0; k < 3; k++) {
        const p = k === 0 ? ox : k === 1 ? oy - cy : oz, d = k === 0 ? dx : k === 1 ? dy : dz, h = k === 0 ? hx : k === 1 ? hy : hz;
        if (Math.abs(d) < 1e-9) { if (p < -h || p > h) return -1; continue; }
        let ta = (-h - p) / d, tb = (h - p) / d, sg = -1;
        if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; sg = 1; }
        if (ta > t0) { t0 = ta; axis = k; sign = sg; }
        if (tb < t1) t1 = tb;
        if (t0 > t1) return -1;
    }
    if (axis < 0) return -1;
    _box.nx = axis === 0 ? sign : 0; _box.ny = axis === 1 ? sign : 0; _box.nz = axis === 2 ? sign : 0;
    return t0;
}

// Ray against an upright cylinder (a person) standing at (cx, y0, cz).
function rayPerson(ox, oy, oz, dx, dy, dz, cx, cz, r, y0, y1, maxT) {
    const fx = ox - cx, fz = oz - cz;
    const a = dx * dx + dz * dz;
    if (a < 1e-9) return -1;
    const b = 2 * (fx * dx + fz * dz), c = fx * fx + fz * fz - r * r;
    if (c < 0) return -1;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return -1;
    const t = (-b - Math.sqrt(disc)) / (2 * a);
    if (t < 0 || t > maxT) return -1;
    const y = oy + dy * t;
    return y >= y0 && y <= y1 ? t : -1;
}

const RETICLES = { none: 0, point: 1, cross: 2, dot: 3, ring: 4, chevron: 5, mil: 6 };
// The crosshair from the hip, by weapon class: four ticks and a dot; three ticks (none
// above) for the long guns that climb; a ring the size of the pattern for shotguns;
// long thin ticks for a rifle that wants its scope. The settings can fix one instead.
const HIP = { pistol: 0, revolver: 0, smg: 0, rifle: 1, battle: 1, lmg: 1, shotgun: 2, sniper: 3 };
const HIP_STYLE = { cross: 0, circle: 2, dot: 4 };
const CROSS_COLORS = { white: '#ffffff', aqua: '#5ee9e2', gold: '#ffc23a', pink: '#ff4fa3', green: '#6dffb0' };
const COLOR_ID = { white: 0, aqua: 1, gold: 2, pink: 3, green: 4 };
// hit markers: how long they show, and their colour
const MARK = { hit: [0.18, '#ffffff'], break: [0.26, '#5ee9e2'], kill: [0.42, '#ff4a5a'], head: [0.5, '#ff4a5a'] };
const MARK_RANK = { hit: 1, break: 2, kill: 3, head: 4 };
const MODE_NAME = { auto: 'automatic', burst: 'three-round burst', semi: 'single shots', pump: 'pump action', bolt: 'bolt action' };

export class Weapons {
    constructor(game) {
        this.game = game;
        this.world = game.world;
        this.fx = new GunFx(game.scene);
        this.fx.density = game.eff.effects === 'reduced' ? Math.min(0.5, game.floorK ? game.floorK.fx : 1) : 1;
        this.surf = new Surfaces(game.world);       // what a bullet has hit, and what that looks like
        this.lastSurf = '';                         // the surface of the last impact (the tests read it)
        this.sound = new GunAudio(game.audio);
        this.L = game.loadouts[game.who];     // the character whose guns these are
        this.gunDef = null;
        this.stats = statsOf(null);
        this.spec = null;
        this.geos = new Map();
        this.gun = new THREE.Mesh(new THREE.BufferGeometry(), gunMaterial());
        this.gun.visible = false; this.gun.castShadow = true; this.gun.frustumCulled = false;
        this.placePos = new THREE.Vector3();      // where the player stood when the gun was last placed (people.js)
        this.gunScale = GUN_SCALE;
        game.scene.add(this.gun);
        // the laser: a thin beam to where the gun points and a dot there
        const lm = new THREE.MeshBasicMaterial({ color: 0xff2418, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
        this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 1, 5).rotateX(Math.PI / 2).translate(0, 0, 0.5), lm);
        this.dot = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3a2a, toneMapped: false, fog: false }));
        this.beam.visible = false; this.dot.visible = false; this.beam.frustumCulled = false;
        game.scene.add(this.beam); game.scene.add(this.dot);
        this.hit = { t: 0, kind: null, ref: null, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, head: false };
        this.targets = null;        // the shooting range, when it is running
        this.lastHurt = -99; this.lastShot = -99; this.shots = 0; this.hits = 0;
        this.resetState();
        this.el = { cross: $('crosshair'), scope: $('scope'), panel: $('weapon'), icon: $('wicon'), name: $('wname'), mag: $('wmag'), res: $('wres'), sub: $('wsub'), hp: $('hpbar'), ar: $('arbar'), hpT: $('hptrail'), arT: $('artrail'), vit: $('vitals'), dmg: $('dmg') };
        this.cx = this.el.cross.getContext('2d');
        this.hudKey = ''; this.crossKey = ''; this.vitKey = '';
        this.over = 0; this.overT = 0;              // what the crosshair is on: 0 nothing, 1 a person, 2 a vehicle
        this.gap = 0;                               // the crosshair's gap in screen pixels (the tests read it)
        this.hitKind = 'hit'; this.hitLen = 0.18; this.markNow = null;
        this.hitO = { ...this.hit };
        this.wheel = new Wheel(game, this);
        this.refresh();
    }

    // Health and armour belong to the character.
    get health() { return this.L.health; }
    set health(v) { this.L.health = v; }
    get armour() { return this.L.armour; }
    set armour(v) { this.L.armour = v; }

    resetState() {
        this.aim = 0; this.raise = 0; this.raiseHold = 0; this.cool = 0; this.bloom = 0; this.switchT = 0;
        this.reloadT = 0; this.reloadLen = 0; this.held = false; this.queued = false; this.pumpT = 0; this.punchT = 0;
        this.hitMark = 0; this.hitMarks = 0; this.flashT = 0; this.kickVis = 0; this.scopeOn = false; this.posePitch = -0.9; this.spread = 1;
        this.burstLeft = 0;
        this.trigger = false;       // the trigger was pulled while the gun could fire (automatic fire needs that)
    }

    // ------------------------------------------------------------------ what is owned
    // A new game, a loaded game, or another character taking over: start clean with
    // that character's guns.
    use(loadout) {
        this.L = loadout;
        this.down = false; this.downT = 0; this.safe = false; this.targets = null;
        this.resetState();
        this.fx.clear();
        this.refresh();
    }

    get current() { return this.L.current; }
    has(id) { return this.L.has(id); }
    item(id = this.L.current) { return this.L.item(id); }
    // (on the shooting range the ammunition is on the house)
    reserve() { return !this.gunDef ? 0 : this.safe ? 999 : this.L.ammoOf(this.gunDef); }
    setPart(id, slot, part) {
        if (this.L.setPart(id, slot, part) && id === this.L.current) this.refresh();
    }

    specOf(gun, att) {
        const key = gun.id + JSON.stringify(att);
        let g = this.geos.get(key);
        if (!g) {
            // (a handful of builds are kept; the oldest go when there are many)
            if (this.geos.size > 30) { const first = this.geos.keys().next().value; const old = this.geos.get(first); if (old.geo !== this.gun.geometry) { old.geo.dispose(); this.geos.delete(first); } }
            const spec = gunParts(gun, att);
            g = { spec, geo: gunGeometry(spec) };
            if (gun.melee) g.geo.translate(0, -0.07, 0.015);       // (carried in the palm, not at the wrist: people.js, fig.held)
            this.geos.set(key, g);
        }
        return g;
    }

    // The gun in hand changed (or its parts or fire mode did): new numbers, new mesh.
    refresh() {
        const it = this.item();
        this.gunDef = it ? gunOf(this.L.current) : null;
        this.stats = statsOf(this.gunDef, it && it.att, it ? it.mode : 0);
        if (!this.gunDef) { this.spec = null; this.gun.visible = false; }
        else {
            const g = this.specOf(this.gunDef, it.att);
            this.spec = g.spec;
            this.gun.geometry = g.geo;
            // a gun with a finish has the finish material, and its laser its colour (gunfinish.js)
            this.gun.material = gunMatFor(g.spec, gunMaterial());
            this.beam.material.color.setHex(g.spec.laserCol ?? 0xff2418); this.dot.material.color.setHex(g.spec.laserCol ?? 0xff3a2a);
        }
        this.game.player.speedMul = this.stats.melee ? 1 : this.stats.move;
        this.hudKey = ''; this.crossKey = '';
    }

    // Take a gun in hand (null: put it away).
    equip(id, quiet = false) {
        const g = this.game, L = this.L;
        if (id && !L.has(id)) { const gun = gunOf(id); if (gun && !quiet) g.ui.message(`${gun.maker} ${gun.model}: not owned. Harbor Arms sells it.`, 2.5); return false; }
        if (id === L.current) return true;
        L.current = id || null;
        if (id) L.pick[gunOf(id).cls] = id;
        this.reloadT = 0; this.cool = 0; this.queued = false; this.bloom = 0; this.burstLeft = 0;
        this.switchT = 0.3; this.raise = 0; this.aim = 0;
        this.refresh();
        if (!quiet) { this.sound.equip(); if (g.mode !== 'foot' && id) g.ui.message(`${this.stats.name} ready for when you get out`, 2); }
        return true;
    }
    // The next gun owned (all of them, class by class, unarmed first).
    cycle(dir) {
        const all = this.L.all();
        const i = all.indexOf(this.L.current);
        this.equip(all[(i + dir + all.length) % all.length]);
    }
    // A class is picked (a number key, a sector of the wheel): the gun last used in
    // it, or the next one in it if a gun of that class is in hand already.
    pickClass(cls, step = 1) {
        const g = this.game, L = this.L;
        if (cls === 'hands') return this.equip(null);
        const own = L.owned(cls);
        if (!own.length) { const c = CLASSES.find((x) => x.id === cls); g.ui.message(`No ${c.name.toLowerCase()} owned. ${c.store === 'hardware' ? 'Hardware shops and petrol stations sell' : 'Harbor Arms sells'} them.`, 2.5); return false; }
        if (this.gunDef && this.gunDef.cls === cls) return this.equip(own[(own.indexOf(L.current) + step + own.length) % own.length]);
        return this.equip(own.includes(L.pick[cls]) ? L.pick[cls] : own[0]);
    }
    // Automatic, burst, single shots: the next of the gun's fire modes.
    nextMode() {
        if (this.stats.ex && this.game.ordnance) { this.game.ordnance.toggleStyle(); return; }      // (an explosive: overhand or underhand)
        const it = this.item();
        if (!it || this.gunDef.modes.length < 2) return;
        it.mode = (it.mode + 1) % this.gunDef.modes.length;
        this.burstLeft = 0;
        this.refresh();
        this.sound.dry();
        this.game.ui.message(`${this.stats.name}: ${MODE_NAME[this.stats.mode]}`, 1.5);
    }

    // Can a gun be used right now?
    armed() {
        const g = this.game, p = g.player;
        // (not while a car sequence has the player: his hands are on the door, carseq.js)
        // (nor while a crime's mini-game holds the player still: crime/crimes.js freeze)
        return g.state === 'playing' && g.mode === 'foot' && !p.swimming && p.knock <= 0 && !this.down && !(g.people && g.people.seq.active) && !(g.crimes && g.crimes.freeze) && !(g.shopping && g.shopping.handsFull);      // (round 30: shopping in the hands)
    }
    aimView() {
        if (this.aim <= 0.001) return null;
        this.view = this.view || { k: 0, zoom: 1, scope: false };
        this.view.k = this.aim; this.view.zoom = this.stats.zoom; this.view.scope = this.scopeOn;
        return this.view;
    }

    // ------------------------------------------------------------------ frame
    // Before the player moves: keys that pick a weapon, where the player should face.
    begin(dt, input) {
        const g = this.game;
        const slow = this.wheel.update(dt, input);
        // (the number keys and the mouse wheel point at a character while the character wheel is open)
        const charWheel = !!(g.roster && g.roster.wheel.open);
        if (!this.wheelOpen && !charWheel) for (let i = 0; i < CLASSES.length; i++) if (input.consume('slot' + (i + 1))) this.pickClass(CLASSES[i].id);
        if (g.mode === 'foot' && !this.wheelOpen && !charWheel) {
            if (input.consume('weaponNext')) this.cycle(1);
            if (input.consume('weaponPrev')) this.cycle(-1);
            if (input.consume('fireMode')) this.nextMode();
        }
        const p = g.player;
        const up = this.armed() && this.raise > 0.3;
        p.faceYaw = up ? g.rig.yaw : null;
        p.slow = this.armed() && this.aim > 0.5;
        const armed = this.armed() && !this.stats.melee;
        p.pose = armed ? 3 + this.posePitch + (this.stats.two ? 10 : 0) : this.punchT > 0.12 ? 3 + g.rig.pitch * 0.5 : 0;
        return slow;
    }

    // After the camera is placed: aim, fire, reload, effects, the gun in the hands.
    update(dt, real) {
        const g = this.game, input = g.input, s = input.state, st = this.stats;
        if (this.down) { this.downT -= real; if (this.downT <= 0) this.wake(); }
        const armed = this.armed();
        const it = this.item();
        // (a fast gun keeps what is left of the cool-down while the trigger is held, so that its rate does not depend on the frame rate)
        this.cool = Math.max(armed && st.auto && st.rpm >= 600 && this.trigger && s.fire > 0.5 ? -0.25 : 0, this.cool - dt);
        this.switchT = Math.max(0, this.switchT - dt);
        this.bloom = Math.max(0, this.bloom - dt * (2.5 + this.bloom * 3));
        this.raiseHold = Math.max(0, this.raiseHold - dt);
        this.hitMark = Math.max(0, this.hitMark - real);
        this.kickVis = Math.max(0, this.kickVis - dt * 8);
        this.punchT = Math.max(0, this.punchT - dt);
        // aim when firing (setting, on by default): pulling the trigger brings the gun up to
        // the sights (or the scope) and it stays there a moment after the last shot
        if (armed && !st.melee && s.fire > 0.5 && !this.wheelOpen && g.settings.autoAim !== false && (this.trigger || !this.held)) this.autoAimT = 0.8;
        else this.autoAimT = Math.max(0, (this.autoAimT || 0) - dt);
        const wantAim = armed && !st.melee && (s.aim > 0.5 || this.autoAimT > 0) && this.switchT <= 0 && !this.wheelOpen;
        this.aim = clamp(this.aim + (wantAim ? dt : -dt * 1.6) / Math.max(0.08, st.ads || 0.2), 0, 1);
        const wantUp = armed && !st.melee && (wantAim || this.raiseHold > 0);
        this.raise = clamp(this.raise + (wantUp ? dt * 9 : -dt * 4), 0, 1);
        this.posePitch = -0.9 + (g.rig.pitch + 0.9) * this.raise;
        this.scopeOn = st.scope && this.aim > 0.8;
        this.place(armed);
        if (armed && !this.wheelOpen) {
            if (input.consume('reset')) this.startReload();
            const fire = s.fire > 0.5;
            const pressed = fire && !this.held;
            this.held = fire;
            if (pressed) this.trigger = true; else if (!fire) this.trigger = false;
            if (st.melee) {
                // fists and what is swung; a tool is poured, lit, thrown or sprayed (crime/tools.js)
                if (st.ex && g.ordnance) g.ordnance.use(this, st, fire, pressed, dt);      // grenades, charges, mines (ordnance.js)
                else if (st.tool && g.crimes) g.crimes.tools.use(this, st, fire, pressed, dt);
                else if (pressed) this.punch();
            } else {
                if (pressed) this.queued = true;
                // (a trigger held since before the gun could fire, in a car, RT being throttle too, does not count)
                // a scoped rifle aimed by the trigger alone waits until the scope is up, so the shot goes where the scope points
                const scoping = st.scope && g.settings.autoAim !== false && s.aim <= 0.5 && this.aim < 0.85;
                if ((st.auto ? fire && this.trigger : this.queued || this.burstLeft > 0) && this.cool <= 0.0001 && this.switchT <= 0 && !scoping) {
                    // a burst: three rounds for one pull of the trigger
                    if (st.burst && this.burstLeft <= 0 && this.queued) this.burstLeft = st.burst;
                    this.queued = false;
                    this.fire();
                    // a slow frame holds more than one round of a fast gun
                    // (round 15, for weak laptops: the rest of the frame's rounds are counted at once and
                    // carried by a few traced shots, each with the damage of the rounds it stands for -
                    // the same rate and ammunition, but 3 hit tests a frame instead of up to 170)
                    this.bulk = true;
                    if (st.auto && st.rpm >= 600) {
                        const per = 60 / st.rpm, it2 = this.item();
                        let n = 0;
                        while (n < 5000 && this.cool <= 0.0001 && this.reloadT <= 0 && it2 && it2.mag - n > 0) { n++; this.cool = Math.min(0, this.cool) + per; }
                        if (n > 0) this.fireBatch(n);
                    }
                    this.bulk = false;      // (the rounds after the first in a frame count and hit, but make no flash, light or sound of their own: 10,000 a minute is 330 in a slow frame)
                    if (st.burst && this.burstLeft > 0 && --this.burstLeft === 0) this.cool += 0.16;
                }
                if (!fire && this.cool > 0.12) this.queued = false;
            }
        } else { this.held = s.fire > 0.5; this.queued = false; this.burstLeft = 0; this.trigger = false; }
        // reloading: a magazine at once, or shell after shell
        if (this.reloadT > 0) {
            if (!armed) this.reloadT = 0;
            else {
                this.reloadT -= dt;
                if (this.reloadT <= 0) this.finishReload();
            }
        }
        if (this.pumpT > 0) { this.pumpT -= dt; if (this.pumpT <= 0) { if (st.action === 'bolt') this.sound.reload(2); else this.sound.pump(); } }
        // what the crosshair is on (a person, a vehicle): asked ten times a second
        this.overT -= real;
        if (this.overT <= 0) {
            this.overT = 0.1;
            let over = 0;
            if (armed && !st.melee && !this.wheelOpen && (this.raise > 0.2 || this.aim > 0.05)) {
                g.camera.getWorldDirection(_f);
                this.rayStart(_o, _f);
                const H = this.cast(_o.x, _o.y, _o.z, _f.x, _f.y, _f.z, Math.min(st.range, 150), this.hitO);
                over = H.kind === 'ped' || H.kind === 'officer' ? 1 : H.kind === 'vehicle' || H.kind === 'heli' || H.kind === 'agent' || (H.kind === 'static' && H.ref && H.ref.parked) ? 2 : 0;
            }
            this.over = over;
        }
        // out of combat: health comes back slowly
        if (this.health < 100 && g.realTime - this.lastHurt > 8 && !this.down) this.health = Math.min(100, this.health + dt * 2.5);
        this.fx.update(dt);
        void it;
    }

    // ------------------------------------------------------------------ the gun in the hands
    place(armed) {
        const g = this.game, st = this.stats, rig = g.rig, p = g.player, cam = g.camera;
        const show = armed && !st.melee && !this.scopeOn && g.state === 'playing';
        this.gun.visible = show;
        const S = GUN_SCALE;
        let have = false;
        if (armed && !st.melee) {
            if (rig.mode === 1 || this.scopeOn) {
                // through the eyes: the gun sits low on the right and comes up to the eye
                const k = this.aim, sy = this.spec.sightY * S;
                const lx = 0.17 * (1 - k), ly = -0.17 * (1 - k) - sy * k, lz = -(0.42 - 0.08 * k) + this.kickVis * 0.05 - (st.two ? 0 : 0.08);
                this.gun.position.set(lx, ly, lz).applyQuaternion(cam.quaternion).add(cam.position);
                this.gun.quaternion.copy(cam.quaternion).multiply(FLIP);
            } else {
                // in the figure's right hand (the same arithmetic as the shader that
                // raises the arm, see characters.js)
                const pitch = this.posePitch;
                gunHand(pitch, st.two, _hand);
                const lx = _hand.x, ly = _hand.y, lz = _hand.z - this.kickVis * 0.03;
                const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw);
                this.gun.position.set(p.pos.x + lx * cy + lz * sy, p.pos.y + ly, p.pos.z - lx * sy + lz * cy);
                this.gun.quaternion.setFromEuler(_e.set(-pitch, p.yaw, 0, 'YXZ'));
            }
            this.gun.updateMatrixWorld(true);
            this.placePos.copy(p.pos);
            have = true;
        }
        this.placed = have;
        // a bat, a knife, a petrol can: carried in the figure's right hand (people.js puts it there)
        this.inHand = armed && st.melee && !!this.spec && g.state === 'playing';
        if (this.inHand) this.gun.visible = rig.mode !== 1;
        // laser: from its lens to what the gun would hit
        let laser = false;
        if (have && st.laser && this.raise > 0.6 && this.spec.laser && this.switchT <= 0) {
            cam.getWorldDirection(_f);
            this.rayStart(_o, _f);
            const H = this.cast(_o.x, _o.y, _o.z, _f.x, _f.y, _f.z, 140, this.hitL || (this.hitL = { ...this.hit }));
            const L = this.spec.laser;
            _a.set(L.x * S, L.y * S, L.z * S).applyMatrix4(this.gun.matrixWorld);
            _b.set(_o.x + _f.x * H.t, _o.y + _f.y * H.t, _o.z + _f.z * H.t);
            const len = _a.distanceTo(_b);
            if (len > 0.3) {
                this.beam.position.copy(_a);
                this.beam.quaternion.setFromUnitVectors(_n.set(0, 0, 1), _d.subVectors(_b, _a).divideScalar(len));
                this.beam.scale.set(1, 1, len);
                this.dot.position.copy(_b).addScaledVector(_f, -0.03);
                this.dot.scale.setScalar(clamp(cam.position.distanceTo(_b) * 0.0045, 0.012, 0.3));
                this.dot.visible = H.kind !== null;
                laser = !this.scopeOn;
            }
        }
        this.beam.visible = laser;
        if (!laser) this.dot.visible = false; else if (this.scopeOn) this.beam.visible = false;
        // the weapon light and the muzzle flash borrow the two lamps that are the
        // headlights when driving (no new lights: nothing is recompiled)
        const L0 = g.headLights[0], L1 = g.headLights[1];
        if (g.mode !== 'foot') {
            if (this.lamps) { this.lamps = false; this.flashT = 0; L0.angle = L1.angle = 0.55; L0.distance = L1.distance = 70; }
        } else {
            this.lamps = true;
            if (have && st.light && this.spec.light) {
                const P = this.spec.light;
                L0.position.set(P.x * S, P.y * S, P.z * S).applyMatrix4(this.gun.matrixWorld);
                _f.set(0, 0, 1).applyQuaternion(this.gun.quaternion);
                L0.target.position.copy(L0.position).addScaledVector(_f, 20);
                L0.target.updateMatrixWorld();
                L0.intensity = 45; L0.angle = 0.4; L0.distance = 60;
            } else { L0.intensity = 0; L0.angle = 0.55; L0.distance = 70; }
            if (this.flashT > 0) {
                this.flashT -= g.frameDt || 0.016;
                L1.intensity = 120 * Math.max(0, this.flashT / 0.07);
            } else if (!(g.lendLamp && g.lendLamp(L1))) { L1.intensity = 0; L1.angle = 0.55; L1.distance = 70; }
        }
    }

    // The point on the camera's line of sight level with the player (so nothing behind
    // the player's back is hit) and the direction of the view.
    rayStart(o, f) {
        const g = this.game, cam = g.camera, p = g.player.pos;
        const t0 = Math.max(0, (p.x - cam.position.x) * f.x + (p.y + 1.5 - cam.position.y) * f.y + (p.z - cam.position.z) * f.z);
        return o.copy(cam.position).addScaledVector(f, t0);
    }
    muzzle(out) {
        const g = this.game, S = GUN_SCALE;
        if (this.placed && !this.scopeOn) return out.set(0, this.spec.muzzle.y * S, this.spec.muzzle.z * S).applyMatrix4(this.gun.matrixWorld);
        g.camera.getWorldDirection(out);
        return out.multiplyScalar(0.7).add(g.camera.position).setY(out.y - 0.07);
    }

    // ------------------------------------------------------------------ firing
    fire() {
        const g = this.game, st = this.stats, it = this.item();
        if (this.reloadT > 0) {
            // a shotgun being loaded can fire what is already in it
            if (st.shells && it.mag > 0) this.reloadT = 0; else { this.burstLeft = 0; return; }
        }
        if (it.mag <= 0) {
            this.sound.dry();
            this.cool = 0.25; this.burstLeft = 0;
            if (this.reserve() > 0) this.startReload(); else { g.ui.message('Out of ammunition: Harbor Arms sells more', 2); this.routeToShop(); }
            return;
        }
        it.mag--;
        this.cool = Math.min(0, this.cool) + 60 / st.rpm;
        this.raiseHold = 1.6;
        if (this.raise < 0.6) { this.raise = 0.6; this.posePitch = -0.9 + (g.rig.pitch + 0.9) * this.raise; this.place(true); }
        const cam = g.camera;
        cam.getWorldDirection(_f);
        _r.set(1, 0, 0).applyQuaternion(cam.quaternion);
        _u.set(0, 1, 0).applyQuaternion(cam.quaternion);
        this.rayStart(_o, _f);
        this.muzzle(_muz);
        const spread = this.spreadNow() * RAD;
        const heavy = st.dmg > 80, small = st.cls === 'pistol' || st.cls === 'revolver';
        let any = false;
        this.markNow = null;
        // a launcher: the round flies on its own (ordnance.js), no bullet is traced
        const launch = st.launch && g.ordnance;
        if (launch) g.ordnance.launch(this, st, _muz, _f);
        for (let i = 0, np = launch ? 0 : st.pellets; i < np; i++) {
            const a = Math.random() * Math.PI * 2, r = Math.tan(spread * Math.sqrt(Math.random()));
            _d.copy(_f).addScaledVector(_r, Math.cos(a) * r).addScaledVector(_u, Math.sin(a) * r).normalize();
            this.live = true;
            const H = this.cast(_o.x, _o.y, _o.z, _d.x, _d.y, _d.z, st.range, this.hit);
            this.live = false;
            const far = H.kind ? H.t : Math.min(st.range, 160);
            if (i < 4 && !(this.bulk && (this.shots & 7))) this.fx.tracer(_muz.x, _muz.y, _muz.z, _o.x + _d.x * far, _o.y + _d.y * far, _o.z + _d.z * far, heavy ? 0.06 : 0.035, heavy ? 0.14 : 0.07);
            if (H.kind) { if (this.impact(H, _d.x, _d.y, _d.z, st.dmg, true)) any = true; }
        }
        this.shots++;
        if (any) {
            // the hit marker: a hit, a pane or a tyre broken, a kill, a head shot
            const k = this.markNow || 'hit';
            this.hitKind = k; this.hitLen = MARK[k][0]; this.hitMark = this.hitLen;
            this.hits++; this.hitMarks++;
            if (g.settings.hitSound !== false) this.sound.marker(k);
        }
        // flash, sound, kick
        if (!st.quiet && !this.bulk) {
            this.fx.flash(_muz.x, _muz.y, _muz.z, _f.x, _f.y, _f.z, heavy ? 0.7 : small ? 0.28 : st.cls === 'shotgun' ? 0.5 : 0.42);
            const L1 = g.headLights[1];
            L1.position.copy(_muz); L1.target.position.copy(_muz).addScaledVector(_f, 10); L1.target.updateMatrixWorld();
            L1.angle = 1.25; L1.distance = 30; this.flashT = 0.07;
        }
        if (!launch && (!this.bulk || g.realTime - (this.lastShotSound || -1) > 0.045)) { this.lastShotSound = g.realTime; this.sound.shot(voiceOf(this.gunDef), st.quiet); }
        const kick = st.recoil * RAD * (0.7 + 0.3 * (1 - this.aim)) * (g.roster ? g.roster.skillMul('shooting', 0.3) : 1);
        g.rig.kick(kick, (Math.random() - 0.5) * kick * 0.7);
        if (st.recoil > 3) g.rig.addShake(Math.min(0.5, st.recoil * 0.07));
        this.bloom = Math.min(4, this.bloom + st.recoil * 0.4);
        this.kickVis = 1;
        if (st.action && it.mag > 0) this.pumpT = st.action === 'bolt' ? 0.35 : 0.28;
        this.lastShot = g.realTime;
        this.hudKey = '';
        this.noise(st);
        if (it.mag <= 0 && this.reserve() > 0) this.startReload(0.25);
    }

    // n more rounds of a fast automatic in this frame (the cool-down is already counted): a few
    // traced carriers share their damage; one sound, one kick, one noise
    fireBatch(n) {
        const g = this.game, st = this.stats, it = this.item();
        n = Math.min(n, it.mag);
        if (n <= 0) return;
        it.mag -= n;
        const cam = g.camera;
        cam.getWorldDirection(_f);
        _r.set(1, 0, 0).applyQuaternion(cam.quaternion);
        _u.set(0, 1, 0).applyQuaternion(cam.quaternion);
        this.rayStart(_o, _f);
        this.muzzle(_muz);
        const spread = this.spreadNow() * RAD, np = Math.max(1, st.pellets | 0);
        const carriers = Math.max(1, Math.min(n, Math.floor(3 / np) || 1)), mul = n / carriers;
        const heavy = st.dmg > 80;
        let any = false;
        this.markNow = null;
        for (let c = 0; c < carriers; c++) for (let i = 0; i < np; i++) {
            const a = Math.random() * Math.PI * 2, r = Math.tan(spread * Math.sqrt(Math.random()));
            _d.copy(_f).addScaledVector(_r, Math.cos(a) * r).addScaledVector(_u, Math.sin(a) * r).normalize();
            this.live = true;
            const H = this.cast(_o.x, _o.y, _o.z, _d.x, _d.y, _d.z, st.range, this.hit);
            this.live = false;
            const far = H.kind ? H.t : Math.min(st.range, 160);
            if (c === 0 && i === 0) this.fx.tracer(_muz.x, _muz.y, _muz.z, _o.x + _d.x * far, _o.y + _d.y * far, _o.z + _d.z * far, heavy ? 0.06 : 0.035, heavy ? 0.14 : 0.07);
            if (H.kind) { if (this.impact(H, _d.x, _d.y, _d.z, st.dmg * mul, true)) any = true; }
        }
        this.shots += n;
        if (any) {
            const k = this.markNow || 'hit';
            this.hitKind = k; this.hitLen = MARK[k][0]; this.hitMark = this.hitLen;
            this.hits++; this.hitMarks++;
        }
        if (g.realTime - (this.lastShotSound || -1) > 0.045) { this.lastShotSound = g.realTime; this.sound.shot(voiceOf(this.gunDef), st.quiet); }
        const kick = st.recoil * RAD * (0.7 + 0.3 * (1 - this.aim)) * Math.min(3, n) * 0.5;
        g.rig.kick(kick, (Math.random() - 0.5) * kick * 0.7);
        this.bloom = Math.min(4, this.bloom + st.recoil * 0.4 * Math.min(3, n));
        this.lastShot = g.realTime;
        this.hudKey = '';
        if (it.mag <= 0 && this.reserve() > 0) this.startReload(0.25);
    }

    spreadNow() {
        const st = this.stats, p = this.game.player;
        if (st.melee) return 0;
        const base = st.hip + (st.aim - st.hip) * this.aim;
        const move = 1 + Math.min(1, p.speed / 6) * (this.aim > 0.5 ? 0.5 : 1.1) + (p.onGround ? 0 : 1);
        // (a practised shot holds a gun steadier: the character's shooting skill, roster.js)
        return (base * move + this.bloom) * (this.game.roster ? this.game.roster.skillMul('shooting', 0.35) : 1);
    }

    startReload(delay = 0) {
        const st = this.stats, it = this.item();
        if (st.melee || this.reloadT > 0 || it.mag >= st.mag) return;
        if (this.reserve() <= 0) { this.game.ui.message(`No spare ${CALIBRES[st.cal].name}: Harbor Arms sells it`, 2); return; }
        this.burstLeft = 0;
        this.reloadLen = st.reload + delay;
        this.reloadT = this.reloadLen;
        this.queued = false;
        if (st.shells) this.sound.shell(); else this.sound.reload(0);
        this.hudKey = '';
    }
    finishReload() {
        const st = this.stats, it = this.item(), L = this.L;
        if (st.shells) {
            it.mag++; if (!this.safe) L.addAmmo(st.cal, -1);
            if (it.mag < st.mag && this.reserve() > 0) { this.reloadLen = st.reload; this.reloadT = st.reload; this.sound.shell(); }
            else { this.reloadT = 0; this.sound.pump(); }
        } else {
            const n = Math.min(st.mag - it.mag, this.reserve());
            it.mag += n; if (!this.safe) L.addAmmo(st.cal, -n);
            this.reloadT = 0;
            this.sound.reload(1); this.sound.reload(2);
        }
        this.hudKey = '';
    }

    // Unarmed: a shove at arm's length that knocks a person over.
    punch() {
        const g = this.game, p = g.player;
        if (this.punchT > 0) return;
        if (this.gunDef && g.crimes) { g.crimes.tools.swing(this); return; }     // a bat, a knife, a crowbar
        this.punchT = 0.4;
        p.faceYaw = g.rig.yaw; p.yaw = g.rig.yaw;
        const fx = Math.sin(g.rig.yaw), fz = Math.cos(g.rig.yaw);
        let best = null, bd = 1.7, cop = false;
        const test = (q, isCop) => {
            if (q.mode === 'down' || q.mode === 'dead') return;
            const dx = q.x - p.pos.x, dz = q.z - p.pos.z, d = Math.hypot(dx, dz);
            if (d < bd && Math.abs(q.y - p.pos.y) < 1.5 && (dx * fx + dz * fz) > d * 0.5) { bd = d; best = q; cop = isCop; }
        };
        if (g.peds) for (const q of g.peds.list) test(q, false);
        if (g.officers) for (const q of g.officers.list) test(q, true);
        this.sound.punch();
        // nobody in reach: the blow is a kick at the door or the shop window in front (world/interiors)
        if (!best && g.interiors) { if (g.interiors.kick(p.pos.x, p.pos.y, p.pos.z, g.rig.yaw)) g.rig.addShake(0.12); }
        if (!best) return;
        if (cop) g.officers.shot(best, 30, fx, fz, false, true);
        else if (g.peds.shoved) g.peds.shoved(best, fx, fz);
        else { best.mode = 'down'; best.timer = 5; best.vx = fx * 3; best.vz = fz * 3; best.yaw = Math.atan2(-fx, -fz); }
        if (!cop && g.crimes) g.crimes.report('assault', p.pos, { victim: best });
        else if (!cop && g.police) g.police.crime('ped', p.pos);
        g.rig.addShake(0.15);
    }

    // ------------------------------------------------------------------ the bullet's path
    // The first thing met from o along the unit direction d within range metres. Fills
    // and returns H: kind is null (nothing), 'ground', 'water', 'static' (ref: collider),
    // 'vehicle', 'agent' (a traffic car), 'ped', 'officer' or 'target'.
    cast(ox, oy, oz, dx, dy, dz, range, H, skip = null) {
        const g = this.game, world = this.world;
        H.kind = null; H.ref = null; H.head = false;
        let best = range;
        // (only a bullet breaks the glass in its way: `live` is set while a shot is being traced)
        // (`solid`: a blow or a spray can, which meets the glass without breaking it)
        const t = world.colliders.rayHit(ox, oy, oz, dx, dy, dz, best, _ch, this.live ? true : this.solidCast ? 'solid' : false);
        if (_ch.col) { best = t; H.kind = 'static'; H.ref = _ch.col; H.nx = _ch.nx; H.ny = _ch.ny; H.nz = _ch.nz; }
        // the ground and the water: march, then close in
        {
            let t0 = 0, found = -1;
            while (t0 < best) {
                const t1 = Math.min(best, t0 + 1.2 + t0 * 0.035);
                const x = ox + dx * t1, z = oz + dz * t1, y = oy + dy * t1;
                if (y <= Math.max(world.groundAt(x, z, y + 0.6), world.waterLevelAt(x, z))) {
                    let lo = t0, hi = t1;
                    for (let k = 0; k < 7; k++) {
                        const m = (lo + hi) / 2, mx = ox + dx * m, mz = oz + dz * m, my = oy + dy * m;
                        if (my <= Math.max(world.groundAt(mx, mz, my + 0.6), world.waterLevelAt(mx, mz))) hi = m; else lo = m;
                    }
                    found = hi;
                    break;
                }
                if (dy > 0.25 && y > 260) break;       // up and away
                t0 = t1;
            }
            if (found >= 0 && found < best) {
                best = found;
                const x = ox + dx * best, z = oz + dz * best;
                const wet = world.groundAt(x, z, oy + dy * best + 0.6) < world.waterLevelAt(x, z) - 0.02;
                H.kind = wet ? 'water' : 'ground'; H.ref = null;
                if (wet) { H.nx = 0; H.ny = 1; H.nz = 0; } else { world.normalAt(x, z, _n, oy + dy * best + 0.6); H.nx = _n.x; H.ny = _n.y; H.nz = _n.z; }
            }
        }
        // vehicles with their own physics
        for (const v of g.vehicles) {
            if (v === skip) continue;
            const P = v.group.position;
            const px = P.x - ox, py = P.y - oy, pz = P.z - oz;
            const along = px * dx + py * dy + pz * dz;
            const hl = v.hl || 1.2;
            if (along < -hl - 2 || along > best + hl + 2) continue;
            if (px * px + py * py + pz * pz - along * along > (hl + 2) * (hl + 2)) continue;
            _qi.copy(v.group.quaternion).invert();
            _lo.set(-px, -py, -pz).applyQuaternion(_qi);
            _ld.set(dx, dy, dz).applyQuaternion(_qi);
            const hgt = (v.spec && v.spec.H) || 1.3, cg = v.cg || 0.5;
            const tv = rayBox(_lo.x, _lo.y, _lo.z, _ld.x, _ld.y, _ld.z, v.hw || 0.45, hgt / 2, hl, hgt / 2 - cg, best);
            if (tv >= 0 && tv < best) {
                best = tv; H.kind = 'vehicle'; H.ref = v;
                _ln.set(_box.nx, _box.ny, _box.nz).applyQuaternion(v.group.quaternion);
                H.nx = _ln.x; H.ny = _ln.y; H.nz = _ln.z;
            }
        }
        // the police helicopter (crime/response.js)
        { const R = g.crimes && g.crimes.response; if (R && R.heliTest) { const th = R.heliTest(ox, oy, oz, dx, dy, dz, best); if (th >= 0 && th < best) { best = th; H.kind = 'heli'; H.ref = R; H.nx = -dx; H.ny = -dy; H.nz = -dz; } } }
        // traffic (cars on rails: a box 4.7 by 1.9 by 1.45 m)
        if (g.traffic) {
            for (const a of g.traffic.agents) {
                const px = a.x - ox, py = a.y + 0.72 - oy, pz = a.z - oz;
                const along = px * dx + py * dy + pz * dz;
                if (along < -4 || along > best + 4) continue;
                if (px * px + py * py + pz * pz - along * along > 20) continue;
                const c = Math.cos(a.yaw), s = Math.sin(a.yaw);
                const tv = rayBox(px * c - pz * s, -py, -(px * s + pz * c), -(dx * c - dz * s), dy, dx * s + dz * c, 0.95, 0.72, 2.35, 0, best);
                if (tv >= 0 && tv < best) {
                    best = tv; H.kind = 'agent'; H.ref = a;
                    // back to the world: local x is (-cos, sin), local z is (sin, cos)
                    H.nx = -_box.nx * c + _box.nz * s; H.ny = _box.ny; H.nz = _box.nx * s + _box.nz * c;
                }
            }
        }
        // people on the pavements, officers on foot
        if (g.peds) {
            for (const p of g.peds.list) {
                if (p.mode === 'down' || p.mode === 'dead') continue;
                const h = p.look.height;
                const tp = rayPerson(ox, oy, oz, dx, dy, dz, p.x, p.z, 0.27 * h * p.look.width, p.y, p.y + 1.8 * h, best);
                if (tp >= 0 && tp < best) { best = tp; H.kind = 'ped'; H.ref = p; H.head = oy + dy * tp > p.y + 1.5 * h; H.nx = -dx; H.ny = 0; H.nz = -dz; }
            }
        }
        if (g.officers) {
            for (const p of g.officers.list) {
                if (p.mode === 'down' || p.mode === 'dead') continue;
                const tp = rayPerson(ox, oy, oz, dx, dy, dz, p.x, p.z, 0.28, p.y, p.y + 1.8, best);
                if (tp >= 0 && tp < best) { best = tp; H.kind = 'officer'; H.ref = p; H.head = oy + dy * tp > p.y + 1.5; H.nx = -dx; H.ny = 0; H.nz = -dz; }
            }
        }
        if (this.targets) best = this.targets.rayHit(ox, oy, oz, dx, dy, dz, best, H);
        H.t = best;
        H.x = ox + dx * best; H.y = oy + dy * best; H.z = oz + dz * best;
        return H;
    }

    // The height of what is seen underfoot at (x, z): roads are laid a few centimetres
    // above the ground they follow and pavements a kerb higher, so a mark on the ground
    // goes on that surface, not under it.
    surfaceY(x, z, y) {
        const world = this.world, plan = world.plan;
        const gy = world.groundAt(x, z, y + 0.6);
        const nr = plan.nearestRoad(x, z, 30);
        if (!nr) return gy;
        const e = nr.edge, cls = ROAD_BY_ID[e.cls];
        for (const id of [e.a, e.b]) { const n = plan.nodes[id]; if (n.junction && Math.abs(x - n.x) < n.hx && Math.abs(z - n.z) < n.hz) return Math.max(gy, n.y + 0.03); }
        const h = plan.roadHeightOnEdge(e, x, z);
        if (nr.dist < cls.width / 2) return Math.max(gy, h + 0.03);
        if (cls.walk > 0 && nr.dist < cls.width / 2 + cls.walk + 0.3) return Math.max(gy, h + 0.15);
        return gy;
    }

    // What the bullet does where it lands. Returns true when it hit something that
    // counts (a person, a vehicle, a target): the crosshair shows it.
    impact(H, dx, dy, dz, dmg, mine) {
        const g = this.game, fx = this.fx;
        const near = Math.max(0.15, 1 - g.camera.position.distanceTo(_a.set(H.x, H.y, H.z)) / 90);
        const night = g.world.sky ? g.world.sky.night || 0 : 0;
        if (H.kind === 'ground') {
            const y = this.surfaceY(H.x, H.z, H.y);
            H.y = y; H.nx = 0; H.ny = 1; H.nz = 0;
            this.lastSurf = this.surf.impact(fx, this.sound, this.surf.ofGround(H.x, y, H.z), H, dx, dy, dz, near, night);
            return false;
        }
        if (H.kind === 'water') {
            this.lastSurf = this.surf.impact(fx, this.sound, 'water', H, dx, dy, dz, near, night);
            return false;
        }
        if (H.kind === 'static') {
            const c = H.ref;
            if (c.parked && g.parked && !c.parked.taken && prebuild.want(c.parked.kind, 0, BODY_URGENT)) {
                // a parked car becomes a real one, with a hole in it
                // (r15 polish: only once its full body is grown - asked for at once; until then, a few frames, the
                // bullet hits it as metal. Growing it in this frame was 50-75 ms here: the minigun's long frames)
                const car = g.parked.takeOver(c.parked, g);
                car.npcBrake = true; car.controls.brake = 1; car.controls.handbrake = 1;
                car.syncVisual(1, 0);
                this.vehicleHit(car, H, dx, dy, dz, dmg, mine);
                return true;
            }
            this.lastSurf = this.surf.impact(fx, this.sound, c.parked ? 'metal' : this.surf.ofStatic(H), H, dx, dy, dz, near, night);
            // a wall, a window, a fuel pump: what the bullet does to it (game/destruction.js)
            if (mine && g.destruction && !c.prop && !c.tree) g.destruction.bulletHit(c, H, dx, dy, dz, dmg);
            // light street furniture is knocked over; a hydrant gushes
            const ph = c.phys;
            if (c.prop && !c.prop.broken && ph && (ph.water || ph.mass < 40) && g.onProp) {
                this.propPush = this.propPush || { vel: new THREE.Vector3() };
                this.propPush.vel.set(dx * 5, 0, dz * 5);
                g.onProp(c, 5, this.propPush);
            }
            return false;
        }
        if (H.kind === 'vehicle') { this.vehicleHit(H.ref, H, dx, dy, dz, dmg, mine); return true; }
        if (H.kind === 'heli') { H.ref.heliHit(H, dmg, mine); return true; }
        if (H.kind === 'agent') {
            const a = H.ref;
            // (r15 polish: as a parked car above - a traffic car whose body is not grown yet is hit as metal this time)
            if (!prebuild.want(a.kind, 0, BODY_URGENT)) { fx.spark(H.x, H.y, H.z, H.nx || 0, H.ny || 0, H.nz || 0, 8, 11, 0.26, 0xfff3c4); this.sound.at(H).hit('metal', 0.9); return true; }      // (sparks, no hole: the car drives on)
            const car = g.traffic.toPhysics(a, g);
            car.controls.brake = 1; car.npcBrake = true;
            car.syncVisual(1, 0);
            // the driver gets out and runs
            if (g.peds && mine) {
                // (he is the one who was at the wheel: the seat is empty now, people.js)
                const p = g.peds.spawnFleeing(a.x + Math.cos(a.yaw) * 1.6, a.z - Math.sin(a.yaw) * 1.6, a.yaw);
                if (p) { car.hasDriver = false; if (car.driverLook) p.look = car.driverLook; }
            }
            this.vehicleHit(car, H, dx, dy, dz, dmg, mine);
            return true;
        }
        if (H.kind === 'ped') { this.personHit(H, dx, dy, dz, dmg, mine, false); return true; }
        if (H.kind === 'officer') { this.personHit(H, dx, dy, dz, dmg, mine, true); return true; }
        if (H.kind === 'target' && this.targets) { this.targets.struck(H, dmg); return true; }
        return false;
    }
    // The strongest thing this shot did, for the hit marker (several pellets: the best).
    noteMark(kind) { if (!this.markNow || MARK_RANK[kind] > MARK_RANK[this.markNow]) this.markNow = kind; }

    // A bullet in a person: blood (if the settings allow it) out of the far side, on the
    // ground and on a wall close behind; the person is wounded or killed.
    personHit(H, dx, dy, dz, dmg, mine, cop) {
        const g = this.game, p = H.ref, fx = this.fx;
        this.sound.hit('body', 1);
        this.lastSurf = 'flesh';
        // cloth: a pale puff where the bullet goes in, whatever the settings say of blood
        fx.puff(H.x - dx * 0.08, H.y, H.z - dz * 0.08, 0xd8d2c4, 0.08, 0.4, 0.34, 3, 0.25);
        if (g.settings.blood !== false) {
            fx.burst(H.x, H.y, H.z, dx * 0.7, 0.15, dz * 0.7, 9, 0x8c0b0b, 3.4, 0.032, 9.8, 0.5, 0.45);
            fx.burst(H.x, H.y, H.z, -dx * 0.4, 0.3, -dz * 0.4, 4, 0xa01010, 1.8, 0.026, 9.8, 0.4, 0.6);
            const k = 0.5 + Math.random() * 0.9, gx = p.x + dx * k, gz = p.z + dz * k;
            fx.blood(gx, this.surfaceY(gx, gz, p.y + 0.4), gz, 0, 1, 0, 0.3 + Math.random() * 0.35);
            const t = this.world.colliders.rayHit(H.x, H.y, H.z, dx, dy, dz, 3.2, _ch, false);
            if (_ch.col && !_ch.col.prop && !_ch.col.parked) fx.blood(H.x + dx * t, H.y + dy * t, H.z + dz * t, _ch.nx, _ch.ny, _ch.nz, 0.35 + Math.random() * 0.4);
        } else fx.burst(H.x, H.y, H.z, -dx, 0.3, -dz, 5, 0xd8d2c4, 2, 0.03, 6, 0.35);
        const dead = cop ? g.officers.shot(p, dmg, dx, dz, H.head, false) : g.peds.shot(p, dmg, dx, dz, H.head);
        if (mine) this.noteMark(dead || p.mode === 'dead' ? (H.head ? 'head' : 'kill') : 'hit');
        if (cop) return;
        if (mine && g.police) g.police.crime('shootped', g.player.pos);
    }
    // Under someone who will not get up: a pool that spreads.
    bloodPool(x, y, z) {
        if (this.game.settings.blood !== false) this.fx.blood(x, this.surfaceY(x, z, y + 0.4), z, 0, 1, 0, 0.35, 1.2 + Math.random() * 0.6);
    }

    // A shot is loud: people run from it and, if anyone hears it, the police are called.
    noise(st) {
        const g = this.game, pos = g.player.pos;
        if (this.safe) return;                  // (on the shooting range)
        if (g.peds) g.peds.scare(pos, Math.min(60, st.noise * 0.45));
        if (g.police) g.police.shotsFired(pos, st.noise);
    }

    // ------------------------------------------------------------------ being shot
    // Armour takes most of a hit while it lasts. Out of health: down, and to hospital.
    // fromX, fromZ: where the shot came from (the HUD marks the direction).
    damagePlayer(n, fromX, fromZ) {
        const g = this.game;
        if (this.down || g.state !== 'playing') return;
        if (fromX !== undefined && g.ui.damageFrom) {
            const P = g.playerPos();
            // the bearing of the shooter, less the way the camera faces: 0 is ahead
            const a = Math.atan2(fromX - P.x, -(fromZ - P.z)) - g.heading;
            g.ui.damageFrom(Math.atan2(Math.sin(a), Math.cos(a)));
        }
        const a = Math.min(this.armour, n * 0.7);
        this.armour -= a;
        this.health -= n - a;
        this.lastHurt = g.realTime;
        this.sound.hurt();
        g.rig.addShake(0.3);
        this.vitKey = '';
        if (this.health <= 0) this.knockOut();
    }
    knockOut() {
        const g = this.game;
        this.health = 0; this.down = true; this.downT = 2.4;
        this.wheel.hide(false);
        // a car sequence that has the player ends here: it would carry him into the car
        const seq = g.people && g.people.seq;
        if (seq && seq.player) seq.player.finish(true);
        if (g.mode === 'drive' && g.vehicle) g.exitVehicle(true);
        g.player.knock = 6;
        g.ui.big('DOWN', 2.4);
        g.ui.fade(true);
    }
    // Wake on the pavement outside the nearest hospital, a tenth of the money poorer.
    wake() {
        const g = this.game, P = g.player.pos, plan = this.world.plan;
        if (g.mode === 'drive' && g.vehicle) g.exitVehicle(true);       // (whatever put him in a vehicle meanwhile)
        let best = null, bd = 1e12;
        for (const h of this.world.content.spots.hospitals || []) { const d = (h.x - P.x) ** 2 + (h.z - P.z) ** 2; if (d < bd) { bd = d; best = h; } }
        if (g.property) best = g.property.wakeSpot(P, best);      // (a home that was bought, when it is nearer: property.js)
        if (best) {
            // the spot is at the kerb: step off the road onto the pavement
            const ox = -Math.cos(best.yaw), oz = Math.sin(best.yaw);
            let x = best.x + ox * 3.2, z = best.z + oz * 3.2;
            const a = plan.nearestRoad(x, z, 80), b = plan.nearestRoad(best.x - ox * 3.2, best.z - oz * 3.2, 80);
            if (a && b && b.dist > a.dist) { x = best.x - ox * 3.2; z = best.z - oz * 3.2; }
            const yaw = Math.atan2(best.x - x, best.z - z);
            g.player.place(x, this.world.groundAt(x, z, 500), z, yaw);
            g.rig.yaw = yaw; g.rig.pitch = -0.1;
            this.where = best.name || 'the hospital';
        }
        const fee = Math.round(Math.max(0, g.money) * 0.1);
        g.money -= fee;
        this.health = 100; this.down = false; this.lastHurt = -99; this.vitKey = '';
        g.player.knock = 0; g.player.vel.set(0, 0, 0);
        if (g.people && g.people.resetPlayerBody) g.people.resetPlayerBody();      // (the body is not left lying where he fell)
        if (g.police) { g.police.wanted = 0; g.police.gunCrime = false; g.police.seenTimer = 0; g.police.bustTimer = 0; }
        if (g.officers) g.officers.clear();
        if (g.crimes) g.crimes.onHospital();
        g.hour = (g.hour + 3) % 24;
        this.resetState();
        g.ui.fade(false);
        g.ui.big((this.where || 'Hospital').toUpperCase(), 3);
        g.ui.message(`Patched up. The bill: $${fee.toLocaleString('en-US')}, a tenth of your money.`, 5);
        g.autosaveSoon('hospital');
    }

    // A bullet in a car: a dent and a hole in the body, cracked glass, a burst tyre.
    vehicleHit(v, H, dx, dy, dz, dmg, mine) {
        const g = this.game, fx = this.fx, P = v.group.position;
        _qi.copy(v.group.quaternion).invert();
        _lo.set(H.x - P.x, H.y - P.y, H.z - P.z).applyQuaternion(_qi);
        _ld.set(dx, dy, dz).applyQuaternion(_qi);
        _ln.set(H.nx, H.ny, H.nz).applyQuaternion(_qi);
        const near = Math.max(0.15, 1 - g.camera.position.distanceTo(_a.set(H.x, H.y, H.z)) / 90);
        const night = g.world.sky ? g.world.sky.night || 0 : 0;
        let what = 'metal';
        if (v.type === 'car' && v.wheels) {
            const S = v.spec, cg = v.cg, hgt = _lo.y + cg;      // height above the sill
            // a tyre: the bullet's path, carried on from where it met the body, passes
            // through a wheel on that side (the wheel is taken as a ball of its radius)
            let tyre = -1, near = 1.3;
            for (let i = 0; i < v.wheels.length; i++) {
                const w = v.wheels[i];
                const wx = w.x - _lo.x, wy = -(v.rl - (w.comp || 0)) - _lo.y, wz = w.z - _lo.z;
                const along = wx * _ld.x + wy * _ld.y + wz * _ld.z;
                if (along < -0.1 || along > near) continue;
                if (wx * wx + wy * wy + wz * wz - along * along < S.wr * S.wr * 0.8) { tyre = i; near = along; }
            }
            const glass = tyre < 0 && hgt > S.H * 0.6 && hgt < S.H * 0.97 && Math.abs(_lo.z) < v.hl * 0.62 && Math.abs(_ln.y) < 0.7;
            if (tyre >= 0 && v.burstTyre) {
                if (v.burstTyre(tyre)) { this.sound.tyre(); if (mine) { g.ui.message('Tyre burst', 1.5); this.noteMark('break'); } }
                // rubber and dust
                fx.puff(H.x, H.y, H.z, 0x3a3836, 0.14, 0.6, 0.5, 3.5, 0.4);
                fx.burst(H.x, H.y, H.z, H.nx, H.ny, H.nz, 5, 0x1c1c1e, 3, 0.03, 9.8, 0.5);
                what = 'tyre';
            } else if (glass) {
                fx.carMark(v, _lo.x, _lo.y, _lo.z, _ln.x, _ln.y, _ln.z, true);
                fx.flash(H.x, H.y, H.z, H.nx, H.ny, H.nz, 0.1, 0.03);
                fx.burst(H.x, H.y, H.z, H.nx, H.ny, H.nz, 8, 0xdff0ff, 3.4, 0.018, 9.8, 0.5, 0.9, 2.6);
                fx.burst(H.x, H.y, H.z, dx * 0.5, -0.3, dz * 0.5, 4, 0xbfe6f5, 1.6, 0.02, 9.8, 0.6, 0.6, 2.2);
                if (mine) this.noteMark('break');
                what = 'glass';
            } else {
                fx.carMark(v, _lo.x, _lo.y, _lo.z, _ln.x, _ln.y, _ln.z, false);
                if (v.dent) { _lo.y += cg; v.dent(_lo, _ld, Math.min(0.12, 0.03 + dmg * 0.0012), 0.24); _lo.y -= cg; }
            }
            v.damage = Math.min(2, (v.damage || 0) + dmg * 0.0025 / (v.armour || 1));
        } else fx.carMark(v, _lo.x, _lo.y, _lo.z, _ln.x, _ln.y, _ln.z, false);
        if (what === 'metal') {
            // steel: a flash, sparks with streaks, their light on the panel, now and then a whine
            fx.flash(H.x + H.nx * 0.03, H.y + H.ny * 0.03, H.z + H.nz * 0.03, H.nx, H.ny, H.nz, 0.18 + Math.random() * 0.1, 0.045);
            fx.spark(H.x, H.y, H.z, H.nx, H.ny, H.nz, near < 0.3 ? 5 : 10, 11, 0.26, 0xfff3c4);
            if (near >= 0.3) fx.spark(H.x, H.y, H.z, H.nx, H.ny, H.nz, 4, 5, 0.42, 0xffa040);
            fx.glow(H.x, H.y, H.z, H.nx, H.ny, H.nz, 0xffc070, 1.2 + night * 1.4, 0.08, 0.3 + 0.7 * night);
            if (Math.random() < (Math.abs(dx * H.nx + dy * H.ny + dz * H.nz) < 0.6 ? 0.45 : 0.14)) this.sound.at(H).ricochet(1);
        }
        this.lastSurf = what === 'metal' ? 'metal' : what === 'glass' ? 'glass' : 'rubber';
        if (mine) this.noteMark('hit');
        this.sound.at(H).hit(what === 'glass' ? 'glass' : 'metal', 1);
        if (mine && v.policeCar && g.police) g.police.crime('shootcop', g.player.pos);
    }

    // ------------------------------------------------------------------ the HUD
    hud() {
        const g = this.game, st = this.stats, it = this.item(), el = this.el;
        const foot = g.mode === 'foot';
        // the weapon and its ammunition
        const rel = this.reloadT > 0;
        const mag = it ? it.mag : 0, res = this.reserve();
        // (numbers, not strings: nothing is allocated on a frame where nothing changed)
        const key = (foot ? 1 : 0) + (rel ? 2 : 0) + (it ? it.mode : 0) * 4 + mag * 64 + res * 65536;
        if (key !== this.hudKey || this.hudId !== this.L.current) {
            this.hudKey = key; this.hudId = this.L.current;
            el.panel.classList.toggle('hidden', !foot);
            if (foot) {
                el.name.textContent = st.name;
                // (an explosive: how many are in the pocket, and what the keys do with it: ordnance.js)
                el.mag.textContent = st.ex ? String(res) : st.melee && !st.count ? '' : String(mag);
                el.res.textContent = st.ex || (st.melee && st.count !== 'both') ? '' : ` / ${res}`;
                el.mag.classList.toggle('low', st.ex ? res <= 0 : !st.melee && mag <= Math.max(1, Math.floor(st.mag * 0.2)));
                el.sub.textContent = rel ? 'Reloading...' : st.ex && g.ordnance ? g.ordnance.hint(st) : st.melee ? (g.crimes && this.gunDef ? g.crimes.tools.hint(st) : 'Tab: weapon wheel') : st.launch && g.ordnance ? g.ordnance.launcherLine(st) : this.subLine();
                const ctx = el.icon.getContext('2d');
                ctx.clearRect(0, 0, el.icon.width, el.icon.height);
                if (!this.spec) drawFist(ctx, 130, 4, 86, 62); else drawGun(ctx, this.spec, st.melee ? 70 : 6, 4, el.icon.width - (st.melee ? 76 : 12), el.icon.height - 8);
            }
        }
        // health and armour
        const vk = Math.round(this.health) * 1000 + Math.round(this.armour);
        if (vk !== this.vitKey) {
            this.vitKey = vk;
            const hs = `scaleX(${(Math.max(0, Math.min(100, this.health)) / 100).toFixed(3)})`, as = `scaleX(${(Math.max(0, Math.min(100, this.armour)) / 100).toFixed(3)})`;
            el.hp.style.transform = hs;
            el.hp.classList.toggle('low', this.health < 35);
            el.ar.style.transform = as;
            // (round 30) the light trail behind each bar: what a hit took away, shown for a moment before it drains
            // (CSS: a transition with a delay; a gain moves it at once)
            if (el.hpT) { const up = this.health > (this.vitH ?? 1e9) - 0.5; el.hpT.classList.toggle('up', up); el.hpT.style.transform = hs; }
            if (el.arT) { const up = this.armour > (this.vitA ?? 1e9) - 0.5; el.arT.classList.toggle('up', up); el.arT.style.transform = as; }
            this.vitH = this.health; this.vitA = this.armour;
            el.ar.parentElement.classList.toggle('hidden', this.armour <= 0);
        }
        // hurt: the edges of the screen redden and clear again in a second; low health
        // keeps a faint edge that beats (the middle of the screen is never covered)
        const hurt = clamp(1 - (g.realTime - this.lastHurt) / 1.0, 0, 1);
        const low = this.health < 30 && !this.down;
        const dv = Math.round(Math.max(hurt * 0.9, low ? 0.55 : 0) * 25);
        if (dv !== this.dmgKey) { this.dmgKey = dv; el.dmg.style.opacity = String(dv / 25); }
        if (low !== this.lowKey) { this.lowKey = low; el.dmg.classList.toggle('low', low); }
        this.drawCross();
    }

    // Under the gun's name: its class, calibre and fire mode.
    subLine() {
        const st = this.stats;
        const mode = st.modes.length > 1 ? ` \u00b7 ${st.mode.toUpperCase()} (V)` : '';
        return `${st.kind} \u00b7 ${CALIBRES[st.cal].name}${mode}`;
    }
    // The attachments fitted to a gun that are not the factory's, in a few words.
    partsLine(id) {
        const it = this.L.inv[id], gun = gunOf(id), out = [];
        if (!it || !gun) return '';
        const slots = slotsOf(gun);
        for (const slot of Object.keys(slots)) {
            const p = it.att[slot];
            if (p === slots[slot][0]) continue;
            out.push(slot === 'optic' ? ({ reddot: 'red dot', holo: 'holo', acog: 'ACOG 4x', scope10: '10x scope', pu35: 'PU 3.5x' }[p] || p) : slot === 'mag' ? `${magSize(gun, p)} rds` : slot === 'muzzle' ? ({ suppressor: 'suppressor', comp: 'compensator', choke: 'choke' }[p] || p) : slot === 'stock' ? 'Magpul stock' : slot === 'grip' ? (p === 'vertical' ? 'vertical grip' : 'angled grip') : slot);
        }
        return out.join(' \u00b7 ');
    }

    // The crosshair. From the hip its gap is the real spread (it opens when the player
    // moves, jumps or fires, and closes again), its shape follows the weapon class, and
    // it turns red over a person and amber over a vehicle. Aiming shows the optic's
    // own reticle; a scope fills the screen. A mark flashes when a shot lands on
    // something that counts, another for a kill or a head shot, another for a tyre or
    // a pane. Drawn only when one of these changes.
    drawCross() {
        const g = this.game, st = this.stats, el = this.el, S = g.settings;
        const armed = this.armed() && !this.wheelOpen;
        const scope = armed && this.scopeOn;
        const ret = !armed || st.melee ? (armed && st.melee ? 'point' : 'none') : this.aim > 0.6 ? st.reticle : 'cross';
        const cam = g.camera;
        const gap = armed && !st.melee ? Math.round(Math.tan(this.spreadNow() * RAD) / Math.tan(cam.fov * RAD / 2) * (window.innerHeight / 2)) : 0;
        this.gap = gap;
        const W = el.cross.width;
        // (the canvas is 12.5rem wide and drawn in units of a two-hundredth of that)
        const unit = (g.ui.rem || 16) * 12.5 / 200;
        const gu = Math.min(84, gap / unit);
        const hm = this.hitMark > 0 ? 1 + Math.min(3, Math.floor(this.hitMark / this.hitLen * 4)) : 0;
        const hip = S.crossStyle && S.crossStyle !== 'auto' ? (HIP_STYLE[S.crossStyle] ?? 0) : (HIP[st.cls] ?? 0);
        const size = S.crossSize || 1;
        const key = RETICLES[ret] + Math.round(gu) * 8 + hm * 1024 + MARK_RANK[this.hitKind] * 8192 + (scope ? 65536 : 0) + this.over * 131072 + hip * 524288 + (COLOR_ID[S.crossColor] || 0) * 4194304 + Math.round(size * 10) * 33554432 + W * 1073741824;
        if (key === this.crossKey) return;
        this.crossKey = key;
        const sc = scope ? (st.reticle === 'mil' ? 'mil' : 'chev') : '';
        if (el.scope.dataset.kind !== sc) { el.scope.dataset.kind = sc; el.scope.classList.toggle('hidden', !scope); }
        const ctx = this.cx, c = 100;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, W, W);
        if (ret === 'none') return;
        ctx.setTransform(W / 200, 0, 0, W / 200, 0, 0);
        ctx.lineCap = 'round';
        const stroke = (col, w) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke(); };
        const ink = this.over === 1 ? '#ff5a5a' : this.over === 2 ? (S.crossColor === 'gold' ? '#ff8a3c' : '#ffc23a') : CROSS_COLORS[S.crossColor] || '#ffffff';
        const edge = 'rgba(11,10,42,0.9)';
        if (ret === 'point') { ctx.beginPath(); ctx.arc(c, c, 2.5 * size, 0, 7); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill(); ctx.strokeStyle = edge; ctx.lineWidth = 1; ctx.stroke(); }
        else if (ret === 'cross') {
            const g0 = Math.min(84, 5 * size + gu);
            if (hip === 2) {
                // a ring the size of the pattern, four ticks outside it
                const r = Math.max(8 * size, g0);
                ctx.beginPath(); ctx.arc(c, c, r, 0, 7);
                for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; ctx.moveTo(c + Math.cos(a) * (r + 3), c + Math.sin(a) * (r + 3)); ctx.lineTo(c + Math.cos(a) * (r + 8 * size), c + Math.sin(a) * (r + 8 * size)); }
                stroke(edge, 4.2 * size); stroke(ink, 1.8 * size);
            } else if (hip === 4) {
                // a dot; the spread shows as a faint ring when it has opened
                if (gu > 7) { ctx.beginPath(); ctx.arc(c, c, g0, 0, 7); ctx.globalAlpha = 0.55; stroke(edge, 3 * size); stroke(ink, 1.2 * size); ctx.globalAlpha = 1; }
                ctx.beginPath(); ctx.arc(c, c, 2.6 * size, 0, 7); ctx.fillStyle = ink; ctx.fill(); ctx.strokeStyle = edge; ctx.lineWidth = 1.2; ctx.stroke();
            } else {
                const len = (hip === 3 ? 15 : 9) * size, wide = hip === 3 ? 1.4 : 2;
                ctx.beginPath();
                ctx.moveTo(c - g0 - len, c); ctx.lineTo(c - g0, c); ctx.moveTo(c + g0, c); ctx.lineTo(c + g0 + len, c);
                if (hip !== 1) { ctx.moveTo(c, c - g0 - len); ctx.lineTo(c, c - g0); }
                ctx.moveTo(c, c + g0); ctx.lineTo(c, c + g0 + len);
                stroke(edge, (wide + 2.5) * size); stroke(ink, wide * size);
                if (hip !== 3) { ctx.beginPath(); ctx.arc(c, c, 1.3 * size, 0, 7); ctx.fillStyle = ink; ctx.fill(); }
            }
        } else if (ret === 'dot') {
            ctx.beginPath(); ctx.arc(c, c, 3.2, 0, 7); ctx.fillStyle = '#ff2a1a'; ctx.shadowColor = '#ff2a1a'; ctx.shadowBlur = 8; ctx.fill(); ctx.shadowBlur = 0;
        } else if (ret === 'ring') {
            ctx.shadowColor = '#ff2a1a'; ctx.shadowBlur = 6;
            ctx.beginPath(); ctx.arc(c, c, 26, 0, 7); stroke('#ff3a2a', 2.2);
            ctx.beginPath();
            for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; ctx.moveTo(c + Math.cos(a) * 26, c + Math.sin(a) * 26); ctx.lineTo(c + Math.cos(a) * 33, c + Math.sin(a) * 33); }
            stroke('#ff3a2a', 2.2);
            ctx.beginPath(); ctx.arc(c, c, 2.2, 0, 7); ctx.fillStyle = '#ff3a2a'; ctx.fill(); ctx.shadowBlur = 0;
        } else if (ret === 'chevron') {
            ctx.shadowColor = '#ff2a1a'; ctx.shadowBlur = 5;
            ctx.beginPath(); ctx.moveTo(c - 9, c + 11); ctx.lineTo(c, c); ctx.lineTo(c + 9, c + 11); stroke('#ff3020', 2.6);
            ctx.shadowBlur = 0;
            ctx.beginPath(); ctx.moveTo(c, c + 14); ctx.lineTo(c, c + 70);
            for (let k = 1; k <= 4; k++) { ctx.moveTo(c - 4 - k * 2, c + 14 + k * 13); ctx.lineTo(c + 4 + k * 2, c + 14 + k * 13); }
            stroke('rgba(10,10,10,0.9)', 1.4);
        } else if (ret === 'mil') {
            ctx.fillStyle = 'rgba(10,10,10,0.95)';
            for (let k = -4; k <= 4; k++) { if (!k) continue; ctx.beginPath(); ctx.arc(c + k * 16, c, 1.8, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(c, c + k * 16, 1.8, 0, 7); ctx.fill(); }
        }
        if (hm) {
            // the hit marker: four strokes that close in and fade; longer and red for a
            // kill, with a ring for a head shot; aqua for a tyre or a pane
            const kind = this.hitKind, big = kind === 'kill' || kind === 'head';
            const a0 = (big ? 10 : 8) + (4 - hm) * 1.5, a1 = a0 + (big ? 12 : 8);
            ctx.globalAlpha = 0.45 + hm * 0.1375;
            ctx.beginPath();
            for (let k = 0; k < 4; k++) { const sx = k & 1 ? 1 : -1, sy = k & 2 ? 1 : -1; ctx.moveTo(c + sx * a0 * size, c + sy * a0 * size); ctx.lineTo(c + sx * a1 * size, c + sy * a1 * size); }
            stroke(edge, (big ? 6 : 5) * size); stroke(MARK[kind][1], (big ? 3.2 : 2.4) * size);
            if (kind === 'head') { ctx.beginPath(); ctx.arc(c, c, 6 * size, 0, 7); stroke(edge, 4 * size); stroke(MARK[kind][1], 2 * size); }
            ctx.globalAlpha = 1;
        }
    }

    // Out of ammunition with none to spare: the way to the nearest gun shop is set,
    // unless the player has a waypoint of their own.
    routeToShop() {
        const g = this.game;
        if (!g.nav || g.nav.waypoint || !g.gunshop || !g.gunshop.markers.length) return;
        const m = g.nav.nearest(g.gunshop.markers);
        if (m) g.nav.setWaypoint(m.x, m.z, m.name || 'Harbor Arms');
    }

    // Leaving play (pause, a shop, the title): nothing of the gun stays on screen.
    hide() {
        this.wheel.hide(false);
        this.gun.visible = false; this.beam.visible = false; this.dot.visible = false;
        this.el.scope.classList.add('hidden'); this.el.scope.dataset.kind = '';
        this.crossKey = ''; this.cx.setTransform(1, 0, 0, 1, 0, 0); this.cx.clearRect(0, 0, this.el.cross.width, this.el.cross.width);
        this.held = false; this.queued = false; this.aim = 0; this.scopeOn = false; this.autoAimT = 0;
    }
}
