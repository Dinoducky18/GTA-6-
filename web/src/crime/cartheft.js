// Stealing a parked car, which depends on the car. Every vehicle has a year, a maker, a
// tier and a security level (vehicleInfo() below); the way in, and the way to start it,
// go by its era:
//
//   old (before 1996)      often not locked at all; else a door shim (E) or a crowbar
//                          (G), or the window (F). Then: break the column cover off,
//                          touch the wires until it fires
//   keyed (1996 to 2012)   pick the lock (E) or break the window (F). Then: pull the
//                          lower dash panel; a bypass box, or a punch driver through
//                          the ignition cylinder
//   modern (2013 on)       no key to turn. Clone the owner's key with a signal cloner
//                          (stand close to the owner, hold steady) and the car opens
//                          and starts; or break the window and plug a port programmer
//                          in under the wheel; or take it at gunpoint while it runs
//                          (carjacking, as before)
//   exotic                 supercars and armoured cars: the master programmer, or the
//                          key fob itself, taken from the owner (mugged, or from the
//                          pocket)
//
// All of it is play: timing, matching and steadiness with invented tools (minigame.js).
// The tools are bought (hardware shops: shim, punch driver; the fence: bypass box, signal
// cloner, programmers), wear out with use, belong to the character and are taken at an
// arrest; the character's hand at it improves with every car (quicker, quieter).
//
// While it goes on the camera comes in over the shoulder at the door and into the
// cockpit in the seat, and the hands go to the lock, the glass, the column or the port
// (car.model.points when the vehicle models provide them: doorLock, windowDriver,
// column, ignition, port; estimated from the door handle, the seat and the steering
// wheel until then).

import * as THREE from 'three';
import { crackPane } from '../vehicles/carparts.js';
import { VARIANTS } from '../vehicles/carprofiles.js';
import { SPECS, modelName } from '../vehicles/carmodels.js';
import { bodyMatrix } from '../game/carseq.js';
import { metaOf } from '../vehicles/vehiclemeta.js';
import { usd } from '../game/prices.js';

const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _l = new THREE.Vector3();
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; };

// Until every model carries its own: a year for the ones that are plainly of their time,
// and one for each class of car for the rest.
const YEARS = { mustang65: 1965, charger69: 1969, impala67: 1967, belair: 1957, beetle: 1967, etype: 1965, db5: 1964, countach: 1988, f40: 1989, ae86: 1985, rx7: 1993, defender: 1994, supra: 1998, skyline: 1999, s2000: 2004, mini: 2006, evo: 2008, crownvic: 2008, fiat500: 2012, smart: 2012, z370: 2012, cybertruck: 2024, model3: 2021, models: 2020, modely: 2022, jimny: 2019, taxi: 2010, police: 2016 };
const CLASS_YEAR = { saloon: 2014, hatch: 2010, suv: 2016, pickup: 2011, van: 2007, muscle: 2015, super: 2019 };
const LUXURY = new Set(['eclass', 'a4', 'm3', 'models', 'gclass', 'rangerover', 'escalade', 'landcruiser', 'limo', 'modely', 'model3']);
const GROUP = {};
for (const k of Object.keys(VARIANTS)) for (const m of VARIANTS[k]) if (!GROUP[m]) GROUP[m] = k;

// What a vehicle is: { year, manufacturer, tier, securityLevel (0 to 5), era }. The
// vehicles' own data (carmodels.js: year, manufacturer, tier, securityLevel) is used
// where it is there; the rest is derived here from the model's class.
export function vehicleInfo(kind, car = null) {
    // the vehicles' own data (vehicle.meta, vehicles/vehiclemeta.js: securityLevel 1 old
    // locks, 2 keyed with a transponder, 3 keyless, 4 exotic or armoured) gives the era;
    // the theft's own finer scale (0 to 5) is made from it
    const M = (car && car.meta) || metaOf(kind);
    if (M && M.year && M.securityLevel) {
        const armoured = !!(car && car.tune && car.tune.armour > 0);
        const lvl = armoured ? 4 : M.securityLevel;
        const era = lvl >= 4 ? 'exotic' : lvl === 1 ? 'old' : lvl === 2 ? 'keyed' : 'modern';
        const lux = M.tier === 'Luxury' || M.tier === 'Supercar';
        const securityLevel = era === 'exotic' ? 5 : era === 'old' ? (M.year < 1975 ? 0 : 1) : era === 'keyed' ? (lux ? 3 : 2) : (lux ? 4 : 3);
        return { year: M.year, manufacturer: M.manufacturer || '', tier: M.tier, securityLevel, level: lvl, era };
    }
    const S = (car && car.spec) || SPECS[kind] || {};
    const group = GROUP[kind] || (SPECS[kind] ? kind : 'saloon');
    const year = S.year || YEARS[kind] || Math.round((CLASS_YEAR[group] || 2012) + (hash(kind) - 0.5) * 6);
    const tier = S.tier || (group === 'super' && year >= 1996 ? 'Supercar' : year < 1996 ? 'Classic' : group === 'van' || group === 'pickup' || !GROUP[kind] ? 'Commercial' : LUXURY.has(kind) ? 'Luxury' : 'Economy');
    const armoured = !!(car && car.tune && car.tune.armour > 0);
    const securityLevel = S.securityLevel !== undefined ? S.securityLevel : armoured ? 5 : year < 1996 ? (year < 1975 ? 0 : 1) : year < 2013 ? (tier === 'Luxury' || tier === 'Supercar' ? 3 : 2) : tier === 'Supercar' ? 5 : tier === 'Luxury' ? 4 : 3;
    const manufacturer = S.manufacturer || (car && car.name ? car.name.split(' ')[0] : '');
    const era = securityLevel >= 5 ? 'exotic' : year < 1996 ? 'old' : year < 2013 ? 'keyed' : 'modern';
    return { year, manufacturer, tier, securityLevel, era };
}

// The tools of the trade (invented; each is good for so many cars).
// (round 31: 2026 dollars, prices.js) the hardware shop's tools are old (about 2020) shop prices ('retail'); the
// fence's are priced against what a stolen car brings ('reward')
export const TOOLS = {
    shim: { name: 'Door shim', uses: 10, price: usd('retail', 40), shop: 'hardware', blurb: 'Slips the door catch of an old car. E at its door.' },
    driver: { name: 'Punch driver', uses: 6, price: usd('retail', 25), shop: 'hardware', blurb: 'Through the ignition cylinder of a keyed car. Loud.' },
    bypass: { name: 'Bypass box', uses: 8, price: usd('reward', 600), shop: 'fence', blurb: 'Talks a keyed car into starting. Quiet.' },
    cloner: { name: 'Signal cloner', uses: 10, price: usd('reward', 1500), shop: 'fence', blurb: 'Copies the key of a modern car from its owner: stand close and hold steady.' },
    programmer: { name: 'Port programmer', uses: 8, price: usd('reward', 2500), shop: 'fence', blurb: 'Plugs in under the wheel of a modern car and writes itself a key.' },
    master: { name: 'Master programmer', uses: 4, price: usd('reward', 9000), shop: 'fence', blurb: 'The same for supercars and armoured cars.' },
};
const START_SKILL = [0.3, 0.2, 0.1, 0.45];

export class CarTheft {
    constructor(game, crimes) {
        this.game = game;
        this.crimes = crimes;
        this.kits = [{}];           // per character: tool id -> uses left
        this.skills = [];           // per character: 0 to 1, grows with every car
        this.fobs = new Set();      // cars (or parked cars) whose key the player holds
        this.job = null;            // the theft in hand
        this.cam = { k: 0, on: false, pos: new THREE.Vector3(), look: new THREE.Vector3() };
        this.hand = null;           // where the right hand works (world), for people.js
        this.handV = new THREE.Vector3(); this.hand2 = new THREE.Vector3();
        this.scanT = 0; this.near = null; this.stolen = 0;
        // the hands follow the work, the camera comes in close
        const pe = game.people;
        if (pe) pe.handsHook = (fig) => { if (this.hand) { fig.setIK('handR', this.hand, 1); fig.setIK('handL', this.hand2, this.job && this.job.both ? 1 : 0); } };
        const rig = game.rig;
        if (rig) {
            const foot = rig.foot.bind(rig), veh = rig.vehicle.bind(rig);
            rig.foot = (...a) => { foot(...a); this.applyCam(); };
            rig.vehicle = (...a) => { veh(...a); this.applyCam(); };
        }
    }

    get kit() { return this.kits[this.game.who] || (this.kits[this.game.who] = {}); }
    get skill() { const i = this.game.who; if (this.skills[i] === undefined) this.skills[i] = START_SKILL[i] ?? 0.2; return this.skills[i]; }
    has(tool) { return (this.kit[tool] || 0) > 0; }
    wear(tool) { const k = this.kit; if (k[tool] > 0) { k[tool]--; if (k[tool] <= 0) { delete k[tool]; this.game.ui.message(`The ${TOOLS[tool].name.toLowerCase()} is worn out`, 2.5); } } }
    give(tool) { this.kit[tool] = TOOLS[tool].uses; }
    toolName(tool) { return TOOLS[tool].name; }
    practise() { const i = this.game.who; this.skills[i] = Math.min(1, this.skill + 0.03); }

    // ------------------------------------------------------------------ what a car needs
    sec(car) {
        if (!car.sec) {
            const info = vehicleInfo(car.kind, car);
            const r = hash(`${car.kind}${Math.round(car.x ?? car.group.position.x)}${Math.round(car.z ?? car.group.position.z)}`);
            car.sec = { ...info, open: info.era === 'old' && r < 0.45, alarm: info.securityLevel >= 2 ? r < 0.85 : r < 0.25 * info.securityLevel, key: false, owner: null };
        }
        return car.sec;
    }
    // A point on the car where the hands work, in the world.
    point(car, name, out) {
        const pts = car.model && car.model.points;
        let p = pts && pts[name];
        // (a car without a key lock or a key cylinder: the handle, the start button)
        if (!p && pts && name === 'doorLock') p = pts.doorHandle;
        if (!p && pts && name === 'ignition') p = pts.startButton;
        // the models' own points are in the car's frame: car.pointWorld() (vehicles/car.js)
        if (p && p.x !== undefined && car.pointWorld) return car.pointWorld(p, out);
        if (p) out.set(p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]);
        else {
            const m = car.model, w = (m && m.steer) || { x: 0.36, y: 0.95, z: 0.4 };
            const h = car.parts && car.parts.doorFL ? car.parts.doorFL.def.handle : [(car.hw || 0.9), 0.85, 0];
            if (name === 'doorLock') out.set(h[0], h[1], h[2]);
            else if (name === 'windowDriver') out.set(h[0], h[1] + 0.32, h[2] + 0.2);
            else if (name === 'ignition') out.set(w.x - 0.13, w.y - 0.08, w.z + 0.07);
            else if (name === 'port') out.set(w.x + 0.08, w.y - 0.34, w.z + 0.1);
            else out.set(w.x, w.y - 0.15, w.z + 0.03);       // the column
        }
        return out.applyMatrix4(bodyMatrix(car, _m));
    }

    // ------------------------------------------------------------------ F at a parked car
    // Returns true if this took the key (the game's own getting-in does not run).
    onKey() {
        const g = this.game, seq = g.people.seq;
        // (in the seat F gets out, whatever the hands were doing: left() puts the work down)
        if (seq.active || g.mode !== 'foot' || this.job) return !!this.job && g.mode === 'foot';
        const n = g.nearestEnterable();
        let car = null;
        if (n && n.parked && seq.hasDoors(n.parked.kind)) { const info = n.parked.sec; car = g.parked.takeOver(n.parked, g); if (info) car.sec = info; this.fobMove(n.parked, car); car.locked = true; }
        else if (n && n.vehicle && n.vehicle.type === 'car' && n.vehicle.locked && !n.vehicle.hotwired && !n.vehicle.owned && !n.vehicle.rental && !n.vehicle.hasDriver) car = n.vehicle;
        if (!car) return false;
        const s = this.sec(car);
        car.npcBrake = false; car.controls.handbrake = 1; car.controls.brake = 0; car.controls.throttle = 0;
        car.syncVisual(1, 0);
        if (s.key || this.fobs.has(car)) { s.key = true; this.report(car, 'drove off in a', 12); return seq.enter(car, null, false) || (g.enterVehicle(car), true); }
        if (s.open) { g.ui.message(`The ${car.name} is not locked`, 2); this.report(car, 'took a', 14); return seq.enter(car, null, false) || (g.enterVehicle(car), true); }
        // the window
        const ok = seq.enter(car, null, true);
        if (!ok) { g.enterVehicle(car); return true; }
        seq.player.onOpen = () => this.smash(car);
        g.ui.message(`Locked. The window, then${s.securityLevel >= 5 ? ' (it will not start without its key or the master programmer)' : ''}`, 2.5);
        return true;
    }
    fobMove(pc, car) { if (this.fobs.has(pc)) { this.fobs.delete(pc); this.fobs.add(car); } if (pc.owner) { pc.owner.fobFor = car; car.sec.owner = pc.owner; } }

    report(car, how, range) {
        const g = this.game, C = this.crimes;
        if (car.theft) return;
        this.stolen++;
        C.carcrime.stolen++;
        C.stats.cars = (C.stats.cars || 0) + 1;
        car.stolen = true;
        car.theft = C.report('cartheft', g.player.pos, { detail: `${how} ${car.name} that was not yours`, range: range * (1 - 0.4 * this.skill) });
    }

    smash(car) {
        const g = this.game, C = this.crimes, W = g.weapons, P = car.group.position, s = this.sec(car);
        const part = car.parts && car.parts.doorFL;
        if (part && car.model && car.model.panes) {
            const h = part.def.handle;
            let name = null, bd = 1e9;
            for (const k of Object.keys(car.model.panes)) { const c = car.model.panes[k].c; const d = Math.hypot(c[0] - h[0], c[2] - h[2]) + (c[0] * h[0] < 0 ? 5 : 0); if (d < bd) { bd = d; name = k; } }
            if (name) { if (g.glass) g.glass.inwardNext = true; crackPane(car, name, 2); }      // (the cubes fall onto the seat: game/glass.js)
        }
        if (W) {
            W.sound.hit('glass', 1);
            const lx = Math.cos(car.yaw), lz = -Math.sin(car.yaw);
            W.fx.burst(P.x + lx * (car.hw || 0.9), P.y + 0.5, P.z + lz * (car.hw || 0.9), lx, 0.2, lz, 12, 0xdff0ff, 3, 0.022, 9.8, 0.5);
        }
        this.report(car, 'broke into a', 30);
        if (s.alarm || this.forceAlarm) this.alarm(car);
    }
    alarm(car) {
        const C = this.crimes, P = car.group.position;
        if (car.alarmed) return;
        car.alarmed = true; car.alarmT = 22;
        C.alarm(P.x, P.z, { secs: 22, call: 1e9, text: 'The car alarm goes off: be quick' });
        if (car.theft) C.witnesses(car.theft, this.game.player.pos, { range: 42, all: true });
    }

    // ------------------------------------------------------------------ at the door, with a tool
    // What can be done at this car's door other than breaking the glass: a prompt, or null.
    doorOffer(target) {
        const g = this.game, W = g.weapons, s = this.sec(target), L = W.L;
        const name = target.name || 'car';
        if (s.key || s.open || this.fobs.has(target)) return null;
        const picks = L.inv.lockpick ? L.inv.lockpick.mag : 0;
        if (W.armed() && !W.stats.melee && (W.aim > 0.35 || W.raise > 0.6)) return null;       // (a gun up is for people, not for doors)
        const o = { pri: 3, text: '', e: null, g: null };
        if (s.era === 'old') {
            const bar = !!W.stats.pry;
            o.text = `${this.has('shim') ? 'E: slip the catch with the door shim' : 'A door shim would open this quietly'}   ·   ${bar ? 'G: force the door with the crowbar   ·   ' : ''}F: break the window`;
            if (this.has('shim')) o.e = () => this.door(target, 'shim');
            if (bar) o.g = () => this.door(target, 'crowbar');
        } else if (s.era === 'keyed') {
            o.text = `${picks > 0 ? 'E: pick the door lock' : 'Lock picks would open this quietly'}   ·   F: break the window`;
            if (picks > 0) o.e = () => this.door(target, 'pick');
        } else {
            const ex = s.era === 'exotic';
            o.text = `${ex ? 'No way in but its own key (the owner has it) or the glass' : this.has('cloner') ? 'The signal cloner will copy its key from the owner' : 'A signal cloner would copy its key from the owner'}   ·   F: break the window`;
        }
        void name;
        return o;
    }

    // The car to work on: a parked one becomes a real one first.
    real(target) {
        const g = this.game;
        if (target.group) return target;
        const info = target.sec;
        const car = g.parked.takeOver(target, g);
        if (info) car.sec = info;
        this.fobMove(target, car);
        car.locked = true; car.npcBrake = false; car.controls.handbrake = 1;
        car.syncVisual(1, 0);
        return car;
    }

    door(target, how) {
        const g = this.game, C = this.crimes, car = this.real(target), mini = C.burglary.mini, pl = g.player;
        // beside the driver's door, facing it
        this.point(car, 'doorLock', _v);
        const lx = Math.cos(car.yaw), lz = -Math.sin(car.yaw);
        pl.place(_v.x + lx * 0.6, g.world.groundAt(_v.x + lx * 0.6, _v.z + lz * 0.6, pl.pos.y + 1), _v.z + lz * 0.6, Math.atan2(-lx, -lz));
        g.rig.yaw = pl.yaw;
        C.freeze = true;
        this.job = { car, stage: 'door', how, point: 'doorLock', both: how === 'crowbar', view: 'door' };
        const done = (ok) => {
            C.freeze = false;
            const job = this.job; this.job = null;
            if (!job || !ok) { g.ui.message('You leave it', 1.5); return; }
            if (how === 'shim') this.wear('shim');
            this.report(car, how === 'crowbar' ? 'forced the door of a' : 'opened a', how === 'crowbar' ? 30 : 12);
            if (how === 'crowbar') { if (g.peds) g.peds.scare(pl.pos, 6); if (this.sec(car).alarm && Math.random() < 0.6 - 0.3 * this.skill) this.alarm(car); }
            this.sec(car).open = true;
            g.ui.message('The door is open', 1.5);
            if (!g.people.seq.enter(car, null, false)) g.enterVehicle(car);
        };
        const k = this.skill;
        if (how === 'shim') mini.lock({ pins: 2, width: 0.09 + 0.06 * k, title: 'DOOR SHIM', hint: 'E when the shim is over the catch', auto: this.auto, onDone: done });
        else if (how === 'pick') mini.lock({ pins: 3, width: 0.075 + 0.06 * k, title: 'PICKING THE DOOR LOCK', hint: 'E when the pick is over the green', auto: this.auto, picks: () => (g.weapons.L.inv.lockpick ? g.weapons.L.inv.lockpick.mag : 0), onBreak: () => { const it = g.weapons.L.inv.lockpick; if (it) it.mag = Math.max(0, it.mag - 1); }, onDone: done });
        else mini.hold({ secs: 2.4 - 0.8 * k, title: 'FORCING THE DOOR', hint: 'Hold E', auto: this.auto, onTick: () => { if (g.audio && g.audio.ok && Math.random() < 0.2) g.audio.burst(0.2, 500, 0.08, 'bandpass', 1); }, onDone: done });
    }

    // ------------------------------------------------------------------ in the seat
    // In the seat of a car that was locked: it will not move until it has been started.
    entered(v) {
        const g = this.game;
        if (v.type !== 'car' || !v.locked || v.hotwired || v.wreck) return;
        const s = this.sec(v);
        v.setControls = () => { const c = v.controls; c.throttle = 0; c.brake = 0; c.steer = 0; c.handbrake = 1; };
        if (s.key || this.fobs.has(v)) { this.started(v, 'With its own key it starts at once'); return; }
        const steps = [];
        if (s.era === 'old') steps.push('cover', 'wires');
        else if (s.era === 'keyed') steps.push('panel', this.has('bypass') ? 'bypass' : this.has('driver') ? 'punch' : 'none');
        else if (s.era === 'modern') steps.push(this.has('programmer') || this.has('master') ? 'port' : 'none');
        else steps.push(this.has('master') ? 'master' : 'none');
        this.job = { car: v, stage: 'seat', steps, i: 0, view: 'seat', point: 'column', both: true, wait: 0.5 };
        this.need = null;
    }
    left(v) {
        const j = this.job;
        if (j && j.car === v) { const m = this.crimes.burglary.mini; this.job = null; if (m.active) { m.cur.onDone = null; m.stop(false); } }
        if (!v.wreck && v.locked && !v.hotwired) delete v.setControls;
        this.need = null;
    }
    started(v, text) {
        const g = this.game;
        if (!v.wreck) delete v.setControls;
        v.hotwired = true; v.locked = false;
        this.job = null; this.need = null;
        this.practise();
        g.ui.message(text || `The ${v.name} starts`, 2.5);
        if (g.audio && g.audio.ok) g.audio.burst(0.3, 160, 0.4, 'lowpass', 0.7);
    }

    // The next thing to do in the seat.
    step() {
        const g = this.game, C = this.crimes, j = this.job, v = j.car, mini = C.burglary.mini, k = this.skill, W = g.weapons;
        const name = j.steps[j.i];
        if (name === undefined) { this.started(v); return; }
        const next = (ok) => { if (this.job !== j) return; if (!ok) { j.wait = 0.6; j.retry = true; return; } j.i++; j.wait = 0.25; };
        const spark = () => { if (W) { this.point(v, 'column', _v); W.fx.burst(_v.x, _v.y, _v.z, 0, 1, 0, 2, 0xffe08a, 1.2, 0.012, 4, 0.2, 1); if (g.audio && g.audio.ok) g.audio.at(_v).sparks(0.8); } };
        const a = this.auto;
        if (name === 'cover') { j.point = 'column'; mini.hold({ secs: 1.8 - 0.7 * k, title: 'THE COLUMN COVER', hint: 'Hold E to break it off', auto: a, onDone: next }); }
        else if (name === 'wires') { j.point = 'column'; mini.wire({ rate: 0.07 + 0.06 * k, title: 'THE WIRES', hint: 'Tap A and D in turn until it fires', auto: a, onSpark: spark, onDone: next }); }
        else if (name === 'panel') { j.point = 'port'; mini.hold({ secs: 1.6 - 0.6 * k, title: 'THE DASH PANEL', hint: 'Hold E to pull it away', auto: a, onDone: next }); }
        else if (name === 'bypass') { j.point = 'port'; mini.match({ n: 4, secs: 7 + 4 * k, title: 'BYPASS BOX', hint: 'Press the keys in order', auto: a, onDone: (ok) => { if (ok) this.wear('bypass'); next(ok); } }); }
        else if (name === 'punch') {
            j.point = 'ignition';
            mini.lock({ pins: 3, width: 0.1 + 0.05 * k, title: 'PUNCH DRIVER', hint: 'E on the green: three blows', auto: a, onHit: () => { if (g.audio && g.audio.ok) g.audio.burst(0.5, 900, 0.06, 'bandpass', 1); if (Math.random() < 0.5 - 0.3 * k && v.theft) C.witnesses(v.theft, g.playerPos(), { range: 26, all: true }); }, onDone: (ok) => { if (ok) this.wear('driver'); next(ok); } });
        } else if (name === 'port' || name === 'master') {
            j.point = 'port';
            const tool = name === 'master' || !this.has('programmer') ? 'master' : 'programmer';
            mini.match({ n: name === 'master' ? 7 : 5, secs: (name === 'master' ? 9 : 8) + 4 * k, title: name === 'master' ? 'MASTER PROGRAMMER' : 'PORT PROGRAMMER', hint: 'Press the keys in order', auto: a, onDone: (ok) => { if (ok) this.wear(tool); next(ok); } });
        } else {
            // nothing in the bag that will start it
            const s = this.sec(v);
            this.need = { pri: 7, text: s.era === 'keyed' ? 'It will not start: a punch driver (hardware) or a bypass box (the fence) is needed   ·   F gets out' : s.era === 'modern' ? 'No key to turn: a port programmer (the fence) is needed, or the owner’s key cloned   ·   F gets out' : 'Locked down: only its own key fob (the owner has it) or the master programmer will start it   ·   F gets out' };
            j.stuck = true;
        }
    }

    // ------------------------------------------------------------------ the owner and the key
    // The person a parked car belongs to (modern cars and exotics): someone near by.
    owner(target) {
        const g = this.game, s = this.sec(target), peds = g.peds;
        if (s.owner && peds.list.includes(s.owner) && s.owner.mode !== 'dead') return s.owner;
        s.owner = null;
        const x = target.x ?? target.group.position.x, z = target.z ?? target.group.position.z;
        let best = null, bd = 30 * 30;
        for (const p of peds.list) {
            if (p.keeper || p.fobFor || p.mode === 'dead' || p.mode === 'down' || p.witness) continue;
            const d = (p.x - x) ** 2 + (p.z - z) ** 2;
            if (d < bd) { bd = d; best = p; }
        }
        if (!best) {
            // nobody about: the owner is just along the pavement
            const nr = g.world.plan.nearestRoad(x, z, 80);
            if (nr) { best = peds.spawnAt(nr.edge, 1, Math.max(4, Math.min(nr.edge.len - 4, nr.t * nr.edge.len + 9)), 1); if (best) { best.mode = 'idle'; best.idle = 40; } }
        }
        if (best) { best.fobFor = target; s.owner = best; target.owner = best; }
        return best;
    }

    clone(target, p) {
        const g = this.game, C = this.crimes, mini = C.burglary.mini;
        C.freeze = true;
        p.mode = 'idle'; p.idle = Math.max(p.idle || 0, 12);
        this.job = { stage: 'clone', target, owner: p };
        mini.steady({ secs: 4.5 - 2 * this.skill, drift: 1.2 - 0.5 * this.skill, title: 'SIGNAL CLONER', hint: 'A and D: keep the dot in the ring, and stay close', auto: this.auto,
            ok: () => p.mode !== 'dead' && (p.x - g.player.pos.x) ** 2 + (p.z - g.player.pos.z) ** 2 < 30,
            onDone: (ok) => {
                C.freeze = false; this.job = null;
                if (ok) {
                    this.wear('cloner');
                    this.sec(target).key = true;
                    g.ui.message(`The key of the ${target.name || 'car'} is copied: it will open and start for you`, 4);
                } else {
                    // they felt someone at their shoulder
                    g.ui.message('They notice you standing over them', 2.5);
                    C.report('cartheft', g.player.pos, { victim: p, victimTells: true, detail: 'was caught copying the key of a car', key: 'clone', gap: 10 });
                    if (p.mode === 'idle') g.peds.flee(p, g.player.pos.x, g.player.pos.z, 6);
                }
            } });
    }

    // Robbed, or their pocket picked: the fob comes with the wallet.
    loot(p) {
        const t = p.fobFor;
        if (!t) return false;
        p.fobFor = null;
        this.fobs.add(t);
        this.sec(t).key = true;
        this.game.ui.message(`And the key fob of the ${t.name || 'car parked near by'}`, 3.5);
        return true;
    }

    // ------------------------------------------------------------------ frame
    update(dt, game) {
        const C = this.crimes, j = this.job, W = game.weapons;
        // the work in hand: where the hands and the camera go
        this.hand = null;
        if (j && j.car && (j.stage === 'door' || j.stage === 'seat') && !(j.stage === 'seat' && game.vehicle !== j.car)) {
            this.point(j.car, j.point, this.handV);
            const t = C.time;
            this.handV.x += Math.sin(t * 9) * 0.012; this.handV.y += Math.sin(t * 13) * 0.01;
            this.hand2.copy(this.handV); this.hand2.y -= 0.04; this.hand2.x += Math.cos(j.car.yaw) * 0.09; this.hand2.z -= Math.sin(j.car.yaw) * 0.09;
            this.hand = this.handV;
            this.view(j);
            this.cam.on = true;
        } else this.cam.on = false;
        this.cam.k = Math.max(0, Math.min(1, this.cam.k + (this.cam.on ? dt : -dt) * 2.4));
        if (j && j.stage === 'seat') {
            if (game.vehicle !== j.car) { this.job = null; return; }
            if (!C.burglary.mini.active && !j.stuck) { j.wait -= dt; if (j.wait <= 0) this.step(); }
            if (this.need) C.offer(this.need);
            return;
        }
        if (j || game.mode !== 'foot' || C.action || (W && W.down)) { this.near = null; return; }
        // a few times a second: a locked car's door within reach, or the owner of one near by
        this.scanT -= dt;
        if (this.scanT <= 0) {
            this.scanT = 0.25;
            this.near = null;
            const P = game.player.pos;
            let target = null;
            const n = game.nearestEnterable();
            if (n && n.parked && game.people.seq.hasDoors(n.parked.kind)) target = n.parked;
            else if (n && n.vehicle && n.vehicle.type === 'car' && n.vehicle.locked && !n.vehicle.hotwired && !n.vehicle.owned && !n.vehicle.hasDriver) target = n.vehicle;
            if (target) {
                if (!target.name) target.name = modelName(target.kind);
                const s = this.sec(target);
                this.near = this.doorOffer(target);
                // (the owner is someone near by: looked for when there is a way to use them)
                if (this.owners !== false && !s.key && !this.fobs.has(target) && (s.era === 'exotic' || (s.era === 'modern' && this.has('cloner')))) this.owner(target);
            }
            // the owner of a modern car, close enough to copy the key from
            if (this.has('cloner') && game.peds) {
                for (const p of game.peds.list) {
                    const t = p.fobFor;
                    if (!t || p.mode === 'dead' || this.sec(t).key || this.sec(t).era === 'exotic') continue;
                    if ((p.x - P.x) ** 2 + (p.z - P.z) ** 2 < 16) { this.near = { pri: 6, text: 'E: copy their car key with the signal cloner (stay close, hold steady)', e: () => this.clone(t, p) }; break; }
                }
            }
        }
        if (this.near) C.offer(this.near);
    }

    // Where the camera should be for this piece of work.
    view(j) {
        const g = this.game, car = j.car, c = this.cam;
        if (j.view === 'door') {
            const p = g.player.pos, fx = Math.sin(g.player.yaw), fz = Math.cos(g.player.yaw);
            c.pos.set(p.x - fx * 0.75 - fz * 0.42, p.y + 1.62, p.z - fz * 0.75 + fx * 0.42);
            c.look.copy(this.handV);
        } else {
            const s = (car.model && car.model.seats && car.model.seats[0]) || { x: 0.36, y: 0.5, z: 0 };
            c.pos.set(s.x - 0.03, s.y + 0.7, s.z + 0.2).applyMatrix4(bodyMatrix(car, _m));
            c.look.copy(this.handV);
        }
    }
    // After the game has placed its own camera: over to ours, smoothly.
    applyCam() {
        const c = this.cam;
        if (c.k <= 0.001 || this.game.debugCam) return;
        const cam = this.game.camera, k = c.k * c.k * (3 - 2 * c.k);
        cam.getWorldDirection(_l).multiplyScalar(3).add(cam.position);
        _a.copy(cam.position).lerp(c.pos, k);
        _b.copy(_l).lerp(c.look, k);
        cam.up.set(0, 1, 0);
        cam.position.copy(_a);
        cam.lookAt(_b);
    }

    // An arrest: the tools are kept.
    confiscate() { const n = Object.keys(this.kit).length; this.kits[this.game.who] = {}; return n; }

    reset() { this.kits = [{}]; this.skills = []; this.fobs.clear(); this.job = null; this.near = null; this.need = null; this.cam.k = 0; this.cam.on = false; this.hand = null; this.stolen = 0; }
    serialize() { return { kits: this.kits, skills: this.skills }; }
    load(s) {
        if (!s || typeof s !== 'object') return;
        if (Array.isArray(s.kits)) this.kits = s.kits.map((k) => { const o = {}; if (k && typeof k === 'object') for (const id of Object.keys(TOOLS)) if (k[id] > 0) o[id] = Math.min(TOOLS[id].uses, k[id] | 0); return o; });
        if (Array.isArray(s.skills)) this.skills = s.skills.map((x) => (Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : undefined));
    }
}
