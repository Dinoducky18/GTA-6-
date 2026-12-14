// Crime in Port Meridian. This is the middle of it: what counts as a crime and how bad
// it is, who saw it, how the police come to hear of it, and what is written into the
// criminal record. The crimes themselves are in the files beside this one:
//
//   tools.js      what is swung, poured, lit, thrown and sprayed: assault and murder with
//                 fists, a bat, a knife, a crowbar; arson; vandalism and graffiti
//   fire.js       fire that spreads, cars that explode
//   robbery.js    armed robbery of shops, and of banks with their time lock
//   street.js     mugging, pickpocketing, and what honest people do about it
//   burglary.js   breaking into houses and shops, the fence who buys what was taken
//   cartheft.js   stealing parked cars, by the car's era: shims, picks, wires, bypass
//                 boxes, cloned keys, programmers
//   carcrime.js   the chop shop, hit and run, plates, driving a stolen car
//   response.js   what the police know (clothes, car, plate), road blocks, spike strips,
//                 the helicopter, arrest
//   record.js     the criminal record screen and the hardware shops
//
// How a crime reaches the police:
//   - loud crimes (gunfire, as before) are heard at once;
//   - a patrol car near enough sees it at once;
//   - an alarm brings them after a few seconds, without a description unless there is
//     a camera;
//   - otherwise it takes a witness: someone who can see it takes out a phone (the
//     gesture is visible, an orange phone hangs over the head and on the minimap), and
//     when the call is through the police know what was done and what the offender
//     looks like. Knock the witness down, kill them or point a gun at them and the call
//     stops. With no witness, nothing is reported: but a body is found sooner or later.

import * as THREE from 'three';
import { Places } from './places.js';
import { Fire } from './fire.js';
import { Tools } from './tools.js';
import { Robbery } from './robbery.js';
import { Street } from './street.js';
import { Burglary } from './burglary.js';
import { CarCrime } from './carcrime.js';
import { CarTheft } from './cartheft.js';
import { Response } from './response.js';
import { RecordScreen } from './record.js';
import { CRIME, STATUS } from './law.js';

export { CRIME, STATUS };

// what the police module calls its own crimes
const POLICE_TYPES = { shots: 'shots', shootped: 'wounding', shootcop: 'copattack', theft: 'cartheft', carjack: 'carjack', ped: 'pedhit', cop: 'ramming', speeding: 'speeding' };

const $ = (id) => document.getElementById(id);
const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const ICONS = 8;

export class Crimes {
    constructor(game) {
        this.game = game;
        this.world = game.world;
        this.time = 0;
        this.day = 0; this.lastHour = game.hour;
        this.records = [[]];            // one list per character (roster.js); the first is used until there is a roster
        this.statsOf = [{}];
        this.nextId = 1;
        this.searches = [];             // who saw it? worked out a few people a frame
        this.listeners = {};
        this.wits = [];                 // people who saw something and may phone
        this.drivers = [];              // drivers who saw something
        this.bodies = [];
        this.alarms = [];
        this.pickups = [];              // money lying about: a bag from the till, a wallet
        this.keyTimes = new Map();
        this.offers = [];
        this.action = null;             // something that takes a moment: a bar on the screen
        this.freeze = false;            // the player stands still (a mini-game, a search)
        this.lastShot = null;
        this.el = { hint: $('crimehint'), bar: $('crimebar'), barLabel: $('crimebarlabel'), barFill: $('crimebarfill'), wanted: $('wantedline') };
        this.places = new Places(game);
        this.fire = new Fire(game, this);
        this.tools = new Tools(game, this);
        this.response = new Response(game, this);
        this.robbery = new Robbery(game, this);
        this.street = new Street(game, this);
        this.burglary = new Burglary(game, this);
        this.theft = new CarTheft(game, this);
        this.carcrime = new CarCrime(game, this);
        this.screen = new RecordScreen(game, this);
        this.hookGame();
        this.makeIcons();
        this.makePickups();
    }

    get record() { return this.records[this.game.who] || (this.records[this.game.who] = []); }
    get stats() { return this.statsOf[this.game.who] || (this.statsOf[this.game.who] = {}); }
    now() { return this.day * 24 + this.game.hour; }

    // ------------------------------------------------------------------ hooks into the game
    hookGame() {
        const g = this.game, pol = g.police, peds = g.peds;
        // the police module's own crimes (gunfire, taking a car, ramming) go on the record too
        const crime = pol.crime.bind(pol);
        pol.crime = (type, pos) => {
            const before = pol.wanted;
            crime(type, pos);
            this.fromPolice(type, pos, pol.wanted > before || pol.wanted > 0);
        };
        // who was shot, and whether it killed
        const shot = peds.shot.bind(peds);
        peds.shot = (p, dmg, dx, dz, head) => {
            const killed = shot(p, dmg, dx, dz, head);
            this.lastShot = { p, killed, t: this.time };
            if (p.witness) this.silence(p, killed ? 'the witness was killed' : 'the witness was hurt and did not phone');
            return killed;
        };
        const shoved = peds.shoved.bind(peds);
        peds.shoved = (p, fx, fz) => { shoved(p, fx, fz); if (p.witness && p.witness.state === 'calling') this.silence(p, 'the witness was knocked down and did not phone'); };
        // the player stands still while a lock is picked or wires are crossed
        const pl = g.player, upd = pl.update.bind(pl);
        pl.update = (dt, input, camYaw, vehicles, agents) => {
            if (this.freeze) { const s = input.state; s.moveX = 0; s.moveY = 0; s.jump = 0; s.run = 0; s.fire = 0; s.aim = 0; }
            upd(dt, input, camYaw, vehicles, agents);
        };
    }

    // A crime the police module raised itself (it has dealt with the stars already).
    fromPolice(type, pos, known) {
        const t = POLICE_TYPES[type];
        if (!t) return;
        let kind = t, detail = '';
        if (type === 'shootped') {
            const s = this.lastShot;
            if (s && s.killed && this.time - s.t < 0.5) { this.onKill(s.p, 'gun', pos, true); return; }
        }
        if (type === 'shots' || type === 'cop' || type === 'speeding' || type === 'shootcop' || type === 'shootped') {
            // (one entry for a burst of fire, not one a round)
            const last = this.keyTimes.get(kind);
            if (last !== undefined && this.time - last < 20) return;
            this.keyTimes.set(kind, this.time);
        }
        if (type === 'theft') detail = 'took a car that was not yours';
        const e = this.entry(kind, pos, detail);
        if (known) { e.status = 3; e.note = type === 'shots' || type === 'shootped' ? 'the shots were heard' : 'seen'; this.response.describe(); } else e.note = 'nobody saw it';
        // (a car taken at its door: the car that is driven off a moment later is that one)
        if (type === 'carjack' || type === 'theft') this.carcrime.taking = { e, t: this.time };
    }

    // ------------------------------------------------------------------ the record
    entry(type, pos, detail = '') {
        const def = CRIME[type] || { name: type, stars: 1, fine: 100 };
        const g = this.game;
        const e = { id: this.nextId++, type, name: def.name, detail, hour: g.hour, day: this.day, where: this.world.districtName ? this.world.districtName(pos.x, pos.z) : '', status: 0, note: '', x: Math.round(pos.x), z: Math.round(pos.z) };
        const rec = this.record;
        rec.push(e);
        if (rec.length > 160) rec.splice(0, rec.length - 160);
        this.stats[type] = (this.stats[type] || 0) + 1;
        this.lastEntry = e;
        return e;
    }

    // A crime has been committed at pos. o: { detail, victim (a person who will not be
    // their own witness until they have recovered), range (how far it can be seen),
    // all (true: it cannot be missed, whichever way they are looking: a fire),
    // immediate (the police hear at once), desc (false: nobody can say who did it),
    // key + gap (the same thing again within gap seconds is not a new offence) }.
    // Returns the record entry, or null.
    report(type, pos, o = {}) {
        if (o.key && o.gap) { const last = this.keyTimes.get(o.key); if (last !== undefined && this.time - last < o.gap) return null; }
        if (o.key) this.keyTimes.set(o.key, this.time);
        const e = this.entry(type, pos, o.detail || '');
        // (someone standing by may take it up: a fist, or out in the country a gun)
        if (type === 'assault' && o.victim) this.street.violence(pos, o.victim);
        if (o.immediate) { this.tell([e], pos, { desc: o.desc !== false, how: o.how || 'reported at once' }); return e; }
        if (this.policeSee(pos)) { this.tell([e], pos, { desc: true, how: 'a patrol car saw it' }); return e; }
        e.note = 'nobody saw it';
        this.witnesses(e, pos, o);
        return e;
    }

    policeSee(pos) {
        const pol = this.game.police;
        if (!pol) return false;
        for (const u of pol.units) if (!u.empty && u.car.group.position.distanceTo(pos) < 70 && this.los(u.car.group.position.x, u.car.group.position.y + 1.2, u.car.group.position.z, pos.x, pos.y + 1, pos.z)) return true;
        const tr = this.game.traffic;
        if (tr) for (const a of tr.agents) if (a.kind === 'police' && (a.x - pos.x) ** 2 + (a.z - pos.z) ** 2 < 55 * 55 && this.los(a.x, a.y + 1.2, a.z, pos.x, pos.y + 1, pos.z)) return true;
        if (this.game.officers) for (const o of this.game.officers.list) if (o.mode !== 'dead' && (o.x - pos.x) ** 2 + (o.z - pos.z) ** 2 < 50 * 50) return true;
        return false;
    }
    // (smoke and tear gas are cover: game/ordnance.js)
    los(ax, ay, az, bx, by, bz) { const O = this.game.ordnance; if (O && O.clouds.length && O.blocks(ax, ay, az, bx, by, bz)) return false; return this.world.colliders.raycast(ax, ay, az, bx, by, bz, 2.5) >= 1; }

    // How far a crime can be seen: less at night, less for someone who knows how not to be noticed.
    sightRange(base = 28) {
        const g = this.game, night = g.world.sky ? g.world.sky.night || 0 : 0;
        return base * (1 - 0.35 * night) * (g.roster ? g.roster.skillMul('stealth', 0.4) : 1);
    }

    // The people who can see what happened at pos become witnesses. The search is spread
    // over the next frames (a few lines of sight a frame), so a crime in a crowd costs no
    // more in one frame than a crime in an empty street; the entry's status and note are
    // filled in when it is done.
    witnesses(e, pos, o = {}) {
        this.searches.push({ e, x: pos.x, y: pos.y, z: pos.z, victim: o.victim || null, victimTells: !!o.victimTells, noDrivers: !!o.noDrivers, all: !!o.all, R: this.sightRange(o.range || 28), i: 0, n: 0, violent: !!(CRIME[e.type] && CRIME[e.type].violent) });
        if (this.searches.length > 12) this.searches.shift();
    }
    updateSearches(game) {
        const s = this.searches[0];
        if (!s) return;
        const list = game.peds ? game.peds.list : [], R2 = s.R * s.R;
        let looked = 0, rays = 0;
        while (s.i < list.length && looked < 80 && rays < 5) {
            const p = list[s.i++];
            looked++;
            if (p.mode === 'dead' || p.cowed || p.fighting || p.gunman) continue;
            if (p === s.victim ? !s.victimTells : (p.mode === 'down' || p.mode === 'stagger')) continue;
            const d2 = (p.x - s.x) ** 2 + (p.z - s.z) ** 2;
            if (d2 > R2) continue;
            // (close by, anyone notices; further off, only those looking that way)
            if (d2 > 100 && p !== s.victim && !s.all) { const d = Math.sqrt(d2); if ((Math.sin(p.yaw) * (s.x - p.x) + Math.cos(p.yaw) * (s.z - p.z)) / d < -0.2) continue; }
            rays++;
            if (!this.los(p.x, p.y + 1.5, p.z, s.x, s.y + 1.1, s.z)) continue;
            this.makeWitness(p, s.e, s, s.violent, p === s.victim);
            s.n++;
        }
        if (s.i < list.length) return;
        this.searches.shift();
        // a driver going by
        if (game.traffic && !s.noDrivers) for (const a of game.traffic.agents) {
            if ((a.x - s.x) ** 2 + (a.z - s.z) ** 2 > 20 * 20 || a.kind === 'police') continue;
            const d = this.drivers.find((x) => x.agent === a);
            if (d) { if (!d.crimes.includes(s.e)) d.crimes.push(s.e); s.n++; } else if (this.drivers.length < 3) { this.drivers.push({ agent: a, crimes: [s.e], t: 7 + Math.random() * 4, x: s.x, y: s.y, z: s.z }); s.n++; }
            break;
        }
        const e = s.e;
        if (s.n && e.status < 2) { e.status = Math.max(e.status, 1); e.note = s.n === 1 ? 'one person saw it' : `${s.n} people saw it`; }
    }

    makeWitness(p, e, pos, violent, victim = false) {
        let w = p.witness;
        if (!w) {
            w = p.witness = { crimes: [], state: 'react', t: (victim ? 2.5 : 0.5) + Math.random() * 1.3, call: 4.5 + Math.random() * 3, x: pos.x, y: pos.y, z: pos.z, victim, runs: !victim && violent && this.street.nature(p) !== 'fighter' && Math.random() < 0.6, brave: Math.random() < 0.3 };
            this.wits.push(p);
        }
        if (!w.crimes.includes(e)) w.crimes.push(e);
    }

    // The call does not get made.
    silence(p, why) {
        const w = p.witness;
        if (!w) return;
        for (const e of w.crimes) if (e.status < 2) e.note = why;
        if (p.calling && p.mode === 'idle') p.mode = 'return';
        p.witness = null; p.calling = false;
        const i = this.wits.indexOf(p);
        if (i >= 0) this.wits.splice(i, 1);
    }

    // The police hear of these crimes. o: { desc: they are told what the offender looks
    // like, how: a few words for the record }
    tell(entries, pos, o = {}) {
        const g = this.game, pol = g.police;
        let floor = 0, fresh = 0, violent = false;
        for (const e of entries) {
            if (e.status >= 4) continue;
            if (e.status < 2) fresh++;
            e.status = Math.max(e.status, o.desc ? 3 : 2);
            e.note = o.how || e.note;
            const def = CRIME[e.type] || { stars: 1 };
            floor = Math.max(floor, def.stars);
            if (def.violent) violent = true;
        }
        if (!pol || (!fresh && !o.force)) return;
        // only where the player still is: a report from across the map sends them to an empty street
        const P = g.playerPos();
        const here = Math.hypot(P.x - pos.x, P.z - pos.z) < 220;
        if (o.desc) this.response.describe();
        else floor = Math.max(1, floor - 1);        // (nobody to look for: fewer of them come)
        if (!here) return;
        let add = 0;
        if (pol.wanted >= floor && pol.wanted > 0 && pol.wanted < 5 && (violent || fresh > 1) && this.time - (this.lastAdd || -99) > 12) { add = 1; this.lastAdd = this.time; }
        pol.raise(add, floor, pos);
    }

    // Someone is hurt by something that is not a bullet (a bat, a knife, fire, a blast, a
    // car). how: null when it was not the player's doing. Returns true if it killed.
    hurtPed(p, dmg, dx, dz, how, pos = null) {
        const g = this.game;
        if (p.mode === 'dead') return false;
        const killed = g.peds.shot(p, dmg, dx, dz, false);
        if (killed && how) this.onKill(p, how, pos || g.playerPos(), false);
        return killed;
    }

    // Somebody is dead by the player's hand. loud: it was a gun (the police module has
    // raised the alarm already).
    onKill(p, how, pos, loud) {
        const words = { gun: 'shot a person dead', melee: 'beat a person to death', knife: 'stabbed a person to death', fire: 'a person died in a fire you lit', explosion: 'a person died in an explosion you caused', car: 'ran a person over' };
        const type = how === 'car' ? 'manslaughter' : 'murder';
        const e = this.entry(type, pos, words[how] || 'killed a person');
        this.stats.kills = (this.stats.kills || 0) + 1;
        this.bodies.push({ x: p.x, y: p.y, z: p.z, t: 0, entry: e, finder: null });
        if (how === 'melee' || how === 'knife') this.street.violence(pos, p);
        if (this.bodies.length > 12) this.bodies.shift();
        if (loud) { e.status = 3; e.note = 'the shots were heard'; this.response.describe(); return e; }
        if (this.policeSee(pos)) { this.tell([e], pos, { desc: true, how: 'a patrol car saw it' }); return e; }
        e.note = 'nobody saw it';
        this.witnesses(e, pos, { victim: p });
        return e;
    }

    // A bang that carries: people run, and anyone who hears it phones.
    loud(pos, range, what, mine) {
        const g = this.game;
        if (g.peds) g.peds.scare(pos, Math.min(60, range * 0.3));
        if (!mine) return;
        let heard = g.police && g.police.policeNear(pos, range);
        if (!heard && g.peds) for (const p of g.peds.list) if (p.mode !== 'dead' && (p.x - pos.x) ** 2 + (p.z - pos.z) ** 2 < range * range) { heard = true; break; }
        if (!heard && g.traffic) for (const a of g.traffic.agents) if ((a.x - pos.x) ** 2 + (a.z - pos.z) ** 2 < range * range * 0.36) { heard = true; break; }
        this.report(what, pos, heard ? { immediate: true, desc: false, how: 'it was heard for streets around', key: what, gap: 8 } : { key: what, gap: 8 });
    }

    // An alarm rings at (x, z): it brings the police in `call` seconds, with a description
    // only if a camera saw who it was.
    alarm(x, z, o = {}) {
        for (const a of this.alarms) if ((a.x - x) ** 2 + (a.z - z) ** 2 < 100) { if (o.entry && !a.entries.includes(o.entry)) a.entries.push(o.entry); return a; }
        const a = { x, z, y: this.world.groundAt(x, z, 500), t: o.secs || 25, call: o.call ?? 8, entries: o.entry ? [o.entry] : [], camera: !!o.camera, silent: !!o.silent, beep: 0, told: false };
        this.alarms.push(a);
        if (!a.silent) this.game.ui.message(o.text || 'An alarm is ringing: the police will be here soon', 3);
        this.emit('alarm', a);
        return a;
    }
    // The alarm that is going within r of (x, z), or null. { x, z, t (seconds it has
    // left to ring), call (seconds until the police are told; below 0: they have been),
    // told, silent, camera }
    alarmAt(x, z, r = 15) { for (const a of this.alarms) if ((a.x - x) ** 2 + (a.z - z) ** 2 < r * r) return a; return null; }
    // Switch an alarm off (before the police are told, nobody comes).
    stopAlarm(a) { const i = this.alarms.indexOf(a); if (i >= 0) this.alarms.splice(i, 1); return i >= 0; }

    // ------------------------------------------------------------------ for other systems (missions)
    // on('robbery:start' | 'robbery:end' | 'alarm' | 'wanted' | 'arrest', fn): told when it happens.
    on(name, fn) { (this.listeners[name] || (this.listeners[name] = [])).push(fn); return fn; }
    off(name, fn) { const l = this.listeners[name]; if (l) { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); } }
    emit(name, data) { const l = this.listeners[name]; if (l) for (const fn of l.slice()) { try { fn(data); } catch (e) { console.warn(e); } } }

    // Set the wanted level to exactly `stars` (0 to 5), with a reason for the record and
    // the screen. o: { pos (where they should look; default: where the player is), desc
    // (true: the police are given the player's description), gun (they will shoot),
    // type (an offence of law.js to put on the record), quiet (no message) }
    setWanted(stars, reason = '', o = {}) {
        const g = this.game, pol = g.police;
        if (!pol) return 0;
        const pos = o.pos || g.playerPos(), before = pol.wanted;
        stars = Math.max(0, Math.min(5, Math.round(stars)));
        if (stars === 0) return this.clearWanted(reason, o);
        pol.wanted = stars;
        pol.lastSeen.copy(pos); pol.seenTimer = 0;
        if (o.gun) pol.gunCrime = true;
        if (o.desc) this.response.describe();
        if (o.type) { const e = this.entry(o.type, pos, reason); e.status = o.desc ? 3 : 2; e.note = reason; }
        if (!o.quiet && stars !== before) { g.ui.message(reason ? `${reason}: wanted level ${stars}` : `Wanted level ${stars}`, 3); if (stars > before && g.audio) g.audio.alert(); }
        this.emit('wanted', { stars, before, reason });
        return stars;
    }
    // The police give up at once (a mission's end, a bribe). The record keeps what it has.
    clearWanted(reason = '', o = {}) {
        const g = this.game, pol = g.police;
        if (!pol) return 0;
        const before = pol.wanted;
        pol.wanted = 0; pol.gunCrime = false; pol.seenTimer = 0; pol.bustTimer = 0;
        if (g.officers) g.officers.clear();
        this.response.clearHeat();
        this.carcrime.noEvade = true;
        if (!o.quiet && before > 0 && reason) g.ui.message(reason, 3);
        this.emit('wanted', { stars: 0, before, reason });
        return 0;
    }

    // A place that places.js has found: whoever runs that kind of place takes it on.
    adopt(p) {
        if (p.kind === 'store' || p.kind === 'bank') this.robbery.adopt(p);
        else if (p.kind === 'hardware' || p.kind === 'clothes') this.screen.adopt(p);
        else if (p.kind === 'fence') this.burglary.adopt(p);
        else if (p.kind === 'chop') this.carcrime.adopt(p);
    }

    // ------------------------------------------------------------------ prompts and things that take a moment
    // A subsystem offers the player something to do here: { text, e (E key), g (G key), pri }
    offer(o) { this.offers.push(o); }

    // Something that takes dur seconds, shown as a bar. o: { done, cancel, still (moving
    // away or X calls it off), freeze }
    timed(label, dur, o = {}) {
        const P = this.game.player.pos;
        this.action = { label, t: 0, dur, x: P.x, z: P.z, ...o };
        if (o.freeze) this.freeze = true;
        return this.action;
    }
    stopAction(done) {
        const a = this.action;
        if (!a) return;
        this.action = null;
        if (a.freeze) this.freeze = false;
        this.el.bar.classList.add('hidden');
        if (done) { if (a.done) a.done(); } else if (a.cancel) a.cancel();
    }
    bar(label, k) {
        const el = this.el;
        el.bar.classList.remove('hidden');
        if (el.barLabel.textContent !== label) el.barLabel.textContent = label;
        el.barFill.style.width = `${Math.round(Math.max(0, Math.min(1, k)) * 100)}%`;
        this.barShown = 2;
    }

    // Is the player pointing a gun at this spot?
    aimingAt(x, y, z, maxDist = 9, wide = 0.1) {
        const g = this.game, W = g.weapons, P = g.player.pos;
        if (g.mode !== 'foot' || !W || !W.armed() || W.stats.melee || !(W.aim > 0.35 || W.raise > 0.6)) return false;
        const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz);
        if (d > maxDist || d < 0.3) return false;
        g.camera.getWorldDirection(_f);
        const fl = Math.hypot(_f.x, _f.z) || 1;
        const dot = (dx * _f.x + dz * _f.z) / (d * fl);
        if (dot < Math.cos(Math.atan2(0.9, d) + wide)) return false;
        return this.los(P.x, P.y + 1.5, P.z, x, y + 1.2, z);
    }

    // Money lying on the ground: walk over it.
    drop(x, z, cash, o = {}) {
        const y = this.world.groundAt(x, z, 500);
        const k = this.pickups.length % this.bagMeshes.length;
        const mesh = this.bagMeshes[k];
        const pk = { x, y, z, cash, mesh, t: 0, ...o };
        mesh.position.set(x, y + 0.14, z); mesh.visible = true; mesh.rotation.y = Math.random() * 6;
        this.pickups.push(pk);
        return pk;
    }
    makePickups() {
        const geo = new THREE.BoxGeometry(0.42, 0.26, 0.3);
        const mat = new THREE.MeshStandardMaterial({ color: 0x6b5a2e, roughness: 0.9 });
        this.bagMeshes = [];
        for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(geo, mat); m.visible = false; m.castShadow = true; this.game.scene.add(m); this.bagMeshes.push(m); }
    }

    // The phone over a witness's head.
    makeIcons() {
        const c = document.createElement('canvas'); c.width = 64; c.height = 64;
        const x = c.getContext('2d');
        x.fillStyle = '#ff8a1a'; x.beginPath(); x.arc(32, 32, 30, 0, 7); x.fill();
        x.strokeStyle = '#051A53'; x.lineWidth = 3; x.stroke();
        x.fillStyle = '#051A53';
        // a handset
        x.save(); x.translate(32, 32); x.rotate(-0.6);
        x.fillRect(-7, -19, 14, 38); x.fillStyle = '#ffd9a0'; x.fillRect(-4.5, -14, 9, 22); x.fillStyle = '#051A53'; x.beginPath(); x.arc(0, 13.5, 2.2, 0, 7); x.fill();
        x.restore();
        const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
        const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false });
        this.icons = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, ICONS);
        this.icons.frustumCulled = false; this.icons.renderOrder = 9; this.icons.count = 0; this.icons.visible = false;
        this.icons.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.game.scene.add(this.icons);
    }

    // ------------------------------------------------------------------ frame
    update(dt, game) {
        this.time += dt;
        if (game.hour < this.lastHour - 12) this.day++;
        this.lastHour = game.hour;
        if (game.weapons) game.weapons.toolClip = null;
        if (game.input.consume('record')) { this.screen.key(); return; }
        // a map that grows: more places as more of it is built
        this.pollT = (this.pollT || 0) - dt;
        if (this.pollT <= 0) {
            const added = this.places.poll();
            this.pollT = this.places.backlog ? 0.15 : 3;
            if (added) { for (const p of added) this.adopt(p); this.tools.syncMeters(); }
        }
        this.updateSearches(game);
        this.updateWitnesses(dt, game);
        this.updateBodies(dt, game);
        this.updateAlarms(dt, game);
        this.updatePickups(dt, game);
        this.fire.update(dt, game);
        this.tools.update(dt, game);
        this.response.update(dt, game);
        this.robbery.update(dt, game);
        this.street.update(dt, game);
        this.burglary.update(dt, game);
        this.carcrime.update(dt, game);
        this.theft.update(dt, game);
        this.updateAction(dt, game);
        this.prompt(game);
    }

    // Something under way that X gives up: a bar, a lock or wires on the screen.
    busy() { return !!(this.action || (this.burglary && this.burglary.mini.active)); }

    updateAction(dt, game) {
        const a = this.action;
        if (this.barShown > 0 && --this.barShown === 0 && !a) this.el.bar.classList.add('hidden');
        if (!a) return;
        const P = game.player.pos, W = game.weapons;
        if (game.mode !== 'foot' && !a.driving) { this.stopAction(false); return; }
        if ((W && W.down) || game.player.knock > 0) { this.stopAction(false); return; }
        if (a.still && Math.hypot(P.x - a.x, P.z - a.z) > 1.3) { this.stopAction(false); return; }
        if (game.input.consume('cancel')) { this.stopAction(false); return; }
        if (a.tick && a.tick(dt, a) === false) { this.stopAction(false); return; }
        if (!a.manual) a.t += dt;
        this.bar(a.label, a.t / a.dur);
        if (a.t >= a.dur) this.stopAction(true);
    }

    prompt(game) {
        // (round 30: a shelf, a fridge, the till or a bite has the player and the E key: game/shop/shopping.js)
        if (game.shopping && game.shopping.busy) { this.offers.length = 0; if (this.el.hint.textContent) this.el.hint.textContent = ''; return; }
        let top = null;
        for (const o of this.offers) if (!top || (o.pri || 0) > (top.pri || 0)) top = o;
        const input = game.input;
        const text = top && game.state === 'playing' ? top.text : '';
        // (round 30: written by the interface once a frame, ui.commitPrompts: it stacks with the other prompt and does not flicker)
        if (game.ui && game.ui.crimeHint) game.ui.crimeHint(text); else if (this.el.hint.textContent !== text) this.el.hint.textContent = text;
        // (cleared here, not at the start of the frame: a system that runs after this one
        // has its offer shown on the next)
        this.offers.length = 0;
        if (!top) return;
        if (top.e && input.consume('start')) top.e();
        else if (top.g && input.consume('act2')) top.g();
    }

    updateWitnesses(dt, game) {
        const peds = game.peds, people = game.people;
        let icons = 0;
        const cam = game.camera;
        for (let i = this.wits.length - 1; i >= 0; i--) {
            const p = this.wits[i], w = p.witness;
            if (!w) { this.wits.splice(i, 1); continue; }
            if (!peds.list.includes(p)) {
                // out of sight and away: the call was made from somewhere safe
                this.wits.splice(i, 1); p.witness = null; p.calling = false;
                this.tell(w.crimes, _v.set(w.x, w.y, w.z), { desc: true, how: 'a witness got away and phoned' });
                continue;
            }
            if (p.mode === 'dead') { this.silence(p, 'the witness was killed'); continue; }
            if (p.mode === 'down' || p.mode === 'stagger') {
                // the one it was done to phones when they are on their feet and away; anyone else knocked down does not
                if (w.victim) { p.calling = false; continue; }
                this.silence(p, 'the witness was knocked down and did not phone');
                continue;
            }
            if (w.victim && p.mode === 'flee') { p.calling = false; continue; }
            // a gun pointed at them: most put the phone away (the one it is being done to,
            // the keeper of a shop held up, keeps still while it is on them and phones after)
            if (!w.brave && this.aimingAt(p.x, p.y, p.z, 14, 0.06)) {
                if (w.victim) { p.calling = false; continue; }
                this.silence(p, 'the witness was frightened off');
                this.street.cow(p, 7);
                game.ui.message('The witness drops the phone', 2);
                continue;
            }
            if (w.state === 'react') {
                w.t -= dt;
                if (w.t > 0) continue;
                if (w.runs) { w.runs = false; w.state = 'away'; peds.flee(p, w.x, w.z, 3.5 + Math.random() * 3); continue; }
                w.state = 'calling';
            }
            if (w.state === 'away') { if (p.mode !== 'flee') w.state = 'calling'; else continue; }
            if (w.state === 'calling') {
                if (p.mode === 'flee') { p.calling = false; w.state = 'away'; continue; }       // frightened off for now
                if (!p.calling) {
                    p.calling = true; p.cross = null;
                    p.mode = 'idle'; p.idle = w.call + 1; p.cur = 0;
                    p.yaw = Math.atan2(w.x - p.x, w.z - p.z);
                    if (this.time - (this.lastWitMsg || -99) > 6) { this.lastWitMsg = this.time; game.ui.message('A witness is phoning the police: stop them, or be gone before the call is through', 3.5); }
                }
                p.mode = 'idle'; p.idle = Math.max(p.idle, 0.5);
                if (people) people.gesture(p, 'phone', 0.6);
                w.call -= dt;
                if (icons < ICONS) {
                    const s = 0.5 + 0.06 * Math.sin(this.time * 10);
                    _m.compose(_p.set(p.x, p.y + 2.25 * (p.look.height || 1), p.z), cam.quaternion, _s.set(s, s, s));
                    this.icons.setMatrixAt(icons++, _m);
                }
                if (w.call <= 0) {
                    this.wits.splice(i, 1); p.witness = null; p.calling = false; p.mode = 'return';
                    this.tell(w.crimes, _v.set(w.x, w.y, w.z), w.body ? { desc: false, how: 'the body was found' } : { desc: true, how: 'a witness phoned the police' });
                }
            }
        }
        this.icons.count = icons; this.icons.visible = icons > 0;
        if (icons) this.icons.instanceMatrix.needsUpdate = true;
        // drivers
        for (let i = this.drivers.length - 1; i >= 0; i--) {
            const d = this.drivers[i];
            if (!game.traffic.agents.includes(d.agent)) { this.drivers.splice(i, 1); for (const e of d.crimes) if (e.status < 2) e.note = 'the driver who saw it was stopped'; continue; }
            d.t -= dt;
            if (d.t <= 0) { this.drivers.splice(i, 1); this.tell(d.crimes, _v.set(d.x, d.y, d.z), { desc: true, how: 'a driver going by phoned the police' }); }
        }
    }

    // A body that nobody saw fall is found by whoever comes by.
    updateBodies(dt, game) {
        this.bodyT = (this.bodyT || 0) + dt;
        if (this.bodyT < 1) return;
        const step = this.bodyT; this.bodyT = 0;
        for (let i = this.bodies.length - 1; i >= 0; i--) {
            const b = this.bodies[i];
            b.t += step;
            if (b.entry.status >= 2 || b.t > 400) { this.bodies.splice(i, 1); continue; }
            if (b.finder) { if (!b.finder.witness) b.finder = null; continue; }
            if (b.t < 12) continue;
            let found = null;
            if (game.peds) for (const p of game.peds.list) {
                if (p.mode !== 'walk' && p.mode !== 'idle' && p.mode !== 'cross' && p.mode !== 'return') continue;
                if (p.witness || p.cowed || p.keeper) continue;
                if ((p.x - b.x) ** 2 + (p.z - b.z) ** 2 < 100 && this.los(p.x, p.y + 1.5, p.z, b.x, b.y + 0.4, b.z)) { found = p; break; }
            }
            if (found) {
                b.finder = found;
                b.entry.note = 'the body was found';
                const w = found.witness = { crimes: [b.entry], state: 'react', t: 0.8, call: 5 + Math.random() * 3, x: b.x, y: b.y, z: b.z, runs: false, brave: true, body: true };
                this.wits.push(found);
                void w;
            } else if (b.t > 150 && this.places.zoneAt(b.x, b.z) !== 0) {
                // a street: somebody came by while nobody was looking
                this.tell([b.entry], _v.set(b.x, b.y, b.z), { desc: false, how: 'the body was found' });
                this.bodies.splice(i, 1);
            }
        }
    }

    updateAlarms(dt, game) {
        const cam = game.camera.position;
        for (let i = this.alarms.length - 1; i >= 0; i--) {
            const a = this.alarms[i];
            a.t -= dt; a.call -= dt;
            if (!a.told && a.call <= 0) {
                a.told = true;
                if (a.entries.length) this.tell(a.entries, _v.set(a.x, a.y, a.z), { desc: a.camera, how: a.camera ? 'the alarm brought the police, and the camera saw you' : 'the alarm brought the police' });
            }
            if (!a.silent) {
                a.beep -= dt;
                const d = Math.hypot(cam.x - a.x, cam.z - a.z);
                if (a.beep <= 0 && d < 160 && game.audio && game.audio.ok) { a.beep = 0.42; a.hi = !a.hi; game.audio.at(a.x, (a.y || 0) + 3, a.z).tone(a.hi ? 1180 : 890, 0.3, 0.3, 'square', 0, 'horn'); }
            }
            if (a.t <= 0 && a.told) this.alarms.splice(i, 1);
        }
    }

    updatePickups(dt, game) {
        if (!this.pickups.length) return;
        const P = game.player.pos;
        for (let i = this.pickups.length - 1; i >= 0; i--) {
            const k = this.pickups[i];
            k.t += dt;
            k.mesh.rotation.y += dt * 1.5; k.mesh.position.y = k.y + 0.2 + 0.05 * Math.sin(this.time * 4);
            const near = game.mode === 'foot' && (P.x - k.x) ** 2 + (P.z - k.z) ** 2 < 1.7 && Math.abs(P.y - k.y) < 2;
            if (near) {
                game.money += k.cash;
                this.stats.takings = (this.stats.takings || 0) + k.cash;
                if (game.audio) game.audio.cash();
                game.ui.message(`${k.what || 'Cash'}: $${k.cash.toLocaleString('en-US')}`, 2.5);
                if (k.taken) k.taken(k);
            }
            if (near || k.t > 180) { k.mesh.visible = false; this.pickups.splice(i, 1); }
        }
    }

    blips(out) {
        for (const p of this.wits) if (p.calling) out.push({ x: p.x, z: p.z, color: Math.floor(this.time * 3) % 2 ? '#ff8a1a' : '#ffd9a0', size: 3.5, cat: 'witness', label: 'Witness' });
        for (const k of this.pickups) out.push({ x: k.x, z: k.z, color: '#7dff9a', size: 3, cat: 'other', label: 'Money', kind: 'money on the ground: walk over it' });
        this.robbery.blips(out); this.burglary.blips(out); this.carcrime.blips(out); this.response.blips(out); this.screen.blips(out);
    }
    legend() {
        return '<span style="color:#4dd0e1">&#9679;</span> shops to rob &nbsp; <span style="color:#ffd700">&#9679;</span> banks &nbsp; <span style="color:#ff7a3d">&#9679;</span> hardware and fuel &nbsp; <span style="color:#c9a227">&#9679;</span> fence &nbsp; <span style="color:#9aa3ad">&#9679;</span> chop shop &nbsp; <span style="color:#ff9ecb">&#9679;</span> clothes &nbsp; ';
    }

    // The player has been to hospital: the police have lost interest.
    onHospital() {
        this.stats.deaths = (this.stats.deaths || 0) + 1;
        this.response.clearHeat();
        this.stopAction(false);
        for (const p of this.wits.slice()) this.silence(p, 'you were taken to hospital first');
    }

    // ------------------------------------------------------------------ a new game, saving
    reset() {
        this.records = [[]]; this.statsOf = [{}];
        this.day = 0; this.lastHour = this.game.hour;
        for (const p of this.wits) { p.witness = null; p.calling = false; }
        this.wits.length = 0; this.drivers.length = 0; this.bodies.length = 0; this.alarms.length = 0; this.keyTimes.clear(); this.searches.length = 0;
        for (const k of this.pickups) k.mesh.visible = false;
        this.pickups.length = 0;
        this.stopAction(false);
        this.freeze = false;
        this.fire.clear();
        this.tools.reset(); this.robbery.reset(); this.street.reset(); this.burglary.reset(); this.carcrime.reset(); this.theft.reset(); this.response.reset();
        if (this.game.ui && this.game.ui.crimeHint) this.game.ui.crimeHint(''); else this.el.hint.textContent = '';
    }
    serialize() {
        return { day: this.day, records: this.records.map((r) => r.slice(-120)), stats: this.statsOf, robbery: this.robbery.serialize(), response: this.response.serialize(), burglary: this.burglary.serialize(), carcrime: this.carcrime.serialize(), theft: this.theft.serialize() };
    }
    load(s) {
        if (!s || typeof s !== 'object') return;
        if (Number.isFinite(s.day)) this.day = s.day;
        if (Array.isArray(s.records)) {
            this.records = s.records.map((r) => (Array.isArray(r) ? r.filter((e) => e && typeof e === 'object' && CRIME[e.type]).map((e) => ({ ...e, status: Math.max(0, Math.min(4, e.status | 0)) })) : []));
            for (const r of this.records) for (const e of r) this.nextId = Math.max(this.nextId, (e.id | 0) + 1);
        }
        if (Array.isArray(s.stats)) this.statsOf = s.stats.map((x) => (x && typeof x === 'object' ? x : {}));
        this.robbery.load(s.robbery); this.response.load(s.response); this.burglary.load(s.burglary); this.carcrime.load(s.carcrime); this.theft.load(s.theft);
    }
}

// Give a game its crimes (called once its other systems exist).
// The kinds of place crime adds to the big map's legend and its tooltip (ui/maps.js).
function cash(c) {
    c.beginPath(); c.rect(-0.9, -0.5, 1.8, 1); c.moveTo(0.3, 0); c.arc(0, 0, 0.3, 0, 7); c.fill('evenodd');
}
function mapCategories(ui) {
    if (!ui || !ui.mapCategory) return;
    ui.mapCategory('bank', { name: 'Banks', kind: 'bank: a vault to rob', color: '#ffd700', icon: 'cash', draw: cash });
    ui.mapCategory('crime', { name: 'Fences and chop shops', kind: 'buys what was stolen', color: '#c9a227', icon: 'cash', draw: cash });
    ui.mapCategory('witness', { name: 'Witnesses phoning', kind: 'someone phoning the police about you: stop them', color: '#ff8a1a', icon: 'dot' });
}

export function installCrimes(game) {
    mapCategories(game.ui);
    const crimes = new Crimes(game);
    game.crimes = crimes;
    game.systems.push(crimes);
    return crimes;
}

void ZERO;
