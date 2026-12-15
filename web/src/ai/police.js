// The police: crimes seen by someone raise the wanted level (one to five stars). Patrol
// cars join the chase, more come from out of sight; they drive real physics cars,
// follow the streets when they cannot see you and come straight at you when they can.
// Break their line of sight long enough and they give up, a star at a time. Stop next to
// one and you are busted. Gunfire that is heard brings a star, shooting a person two,
// shooting at the police three or more; from three stars on, with guns involved, the
// officers get out and shoot back (see officers.js) and nobody is let off with a fine.
//
// ROUND 20 (AI): smarter and cheaper.
//   - a plan, made twice a second in the AI worker (ai/worker/planner.js, asked through ai/director.js): the nearest
//     cars follow the player; the others cut him off at a junction further along his road that they can reach before
//     he does; when he is slow they take a side each (ahead, left, right, behind) and box him in; when he is lost they
//     spread over the junctions round the place he was last seen, the first going on the way he was heading;
//   - the ways come with the plan (found in the worker): no route search on the main thread during a chase;
//   - sight lines (can this car see him, is there a wall ahead) are asked in batches over a snapshot of the walls and
//     answered a frame or two later, each car in its own frame, instead of several ray casts a car every frame;
//   - no teleporting: a car hopelessly stuck out of sight gives up and another is sent from out of sight; a new car is
//     never put down where the camera can see the spot;
//   - the traffic ahead of a siren slows and keeps to the kerb (ai/traffic.js).
//
// ROUND 31 (AI and animation polish): the pursuit driving.
//   - steering eased for the speed (a fixed, strong steer made a fast patrol car weave from side to side) and damped by
//     how fast the error is closing;
//   - the throttle and the brake are pressed as far as the speed wanted needs, not all the way or not at all;
//   - right behind a fast player a car no longer rams him blindly at its full closing speed: it comes up beside his rear
//     quarter (each car its own side) and closes at a pace that lets it stay there; behind a slow or stopped one it
//     closes gently and pulls up beside him (the arrest), instead of driving into the back of his car.
// The numbers are in ai/tuning.js (AI.police).

import { MINI, MINI_CAPS } from '../core/edition.js';
import * as THREE from 'three';
import { clamp, wrapAngle } from '../core/rng.js';
import { prebuild } from '../vehicles/carprebuild.js';
import { pinBody, isBuilt } from '../vehicles/carbody.js';
import { AI } from './tuning.js';
import { ROLE, PO } from './worker/planner.js';

const UNITS = [0, 2, 3, 4, 6, 8];
const _fwd = new THREE.Vector3(), _camF = new THREE.Vector3();

export class Police {
    constructor(game) {
        this.game = game;
        this.world = game.world;
        this.net = game.net;
        // the patrol car is spawned in one frame when a star is earned: its full body is grown
        // now, off the main thread, and kept (vehicles/carbody.js pinBody)
        pinBody('police');
        prebuild.want('police', 0, { whole: true });
        this.wanted = 0;
        this.units = [];
        this.seenTimer = 0;
        this.seen = false;
        this.lastSeen = new THREE.Vector3();
        this.spawnTimer = 0;
        this.bustTimer = 0;
        this.chaseTime = 0;
        this.cooldown = 0;
        // HEAT (round 12, game/heat.js sets it each second): the heat of the county the player
        // is in, 0 to 1. More heat: patrol cars come sooner, one more at Lockdown, and they
        // search longer before a star is lost.
        this.heatK = 0;
        // (round 20)
        this.ai = game.ai;
        this.lastVel = new THREE.Vector3();      // the player's velocity when last seen (the search goes on that way first)
        this.planT = 0; this.tick = 0; this.nextId = 1; this.slots = [];
        this.lostFor = 0;                        // seconds since any car saw him (a star lost does not start it again)
        this.known = new THREE.Vector3();        // where they think he is: where he is when seen, else where he was last seen, carried on a moment
        this.onPlan = (units, n, out, paths, pn) => this.applyPlan(units, n, out, paths, pn);
        this.counts = { plans: 0, cutoffs: 0, boxes: 0, searches: 0, gaveUp: 0, spawnedUnseen: 0, yielded: 0, routes: 0, publicReports: 0, stillReports: 0 };
        this.publicStill = 0;
        this.stillTally = 0;      // (round 23) people who passed the standing car since the last call
        this.pinT = 0;            // (round 23) seconds the plan still takes a stopped car phoned in as where he is (ai/director.js)
        this.publicT = 0;
    }

    // HEAT (round 12): is the patrol car's full body ready to be spawned in one frame? (asks for it if not)
    prebuilt() {
        pinBody('police');
        prebuild.want('police', 0, { whole: true, urgent: true });
        return isBuilt('police', 0);
    }
    // HEAT (round 12): patrol cars allowed in a chase at this wanted level
    unitCap() { return UNITS[this.wanted] + (this.heatK >= 0.75 && this.wanted > 0 ? 1 : 0); }

    witnesses(pos) {
        let n = 0;
        if (this.game.peds) this.game.peds.forNear(pos.x, pos.z, 30, () => n++);
        if (this.game.traffic) for (const a of this.game.traffic.agents) if ((a.x - pos.x) ** 2 + (a.z - pos.z) ** 2 < 35 * 35) n++;
        return n;
    }
    policeNear(pos, r) {
        for (const u of this.units) if (u.car.group.position.distanceTo(pos) < r) return true;
        if (this.game.traffic) for (const a of this.game.traffic.agents) if (a.kind === 'police' && (a.x - pos.x) ** 2 + (a.z - pos.z) ** 2 < r * r) return true;
        return false;
    }

    crime(type, pos) {
        const g = this.game;
        // one incident with a patrol car counts once: contacts are resolved 120 times a
        // second, and a shunt lasts several of them
        if (type === 'cop') {
            if (this.copCooldown > 0) return;
            this.copCooldown = 5;
        }
        let add = 0, floor = 0;
        const gun = type === 'shots' || type === 'shootped' || type === 'shootcop';
        if (type === 'shots') floor = 1;
        else if (type === 'shootped') {
            // a person shot: two stars at once, and one more for every third after that (up to four)
            floor = 2;
            this.pedShots = (this.pedShots || 0) + 1;
            if (this.wanted >= 2 && this.wanted < 4 && this.pedShots % 3 === 0) add = 1;
        } else if (type === 'shootcop') {
            // an officer or a patrol car shot: three stars, and one more for each new incident
            floor = 3;
            if (this.wanted >= 3 && !(this.copShot > 0)) add = 1;
            this.copShot = 8;
        } else if (type === 'theft') add = this.witnesses(pos) > 0 || this.policeNear(pos, 70) ? 1 : 0;
        else if (type === 'carjack') add = 1;
        else if (type === 'ped') add = 1;
        else if (type === 'cop') add = 1;
        else if (type === 'speeding') add = this.wanted === 0 ? 1 : 0;
        if (gun && (floor > this.wanted || add || this.wanted > 0)) { this.gunCrime = true; this.lastSeen.copy(pos); this.seenTimer = 0; this.reported(); }
        if (!add && floor <= this.wanted) return;
        const before = this.wanted;
        if (before === 0) this.chaseTime = 0;      // a new chase
        this.wanted = Math.min(5, Math.max(this.wanted + (type === 'theft' && this.wanted > 0 ? 0 : add), floor, 1));
        this.lastSeen.copy(pos);
        this.seenTimer = 0;
        this.reported();
        if (this.wanted > before) {
            g.ui.message(this.wanted === 1 ? 'The police have been called' : `Wanted level ${this.wanted}`, 2.5);
            if (g.audio) g.audio.alert();
        }
    }

    // A crime reported by the crime system (crime/crimes.js), which has worked out for
    // itself who saw it: at least `floor` stars, or `add` more than there are.
    raise(add, floor, pos, gun = false) {
        const g = this.game, before = this.wanted;
        if (gun) this.gunCrime = true;
        if (!add && floor <= this.wanted) { if (this.wanted > 0) { this.lastSeen.copy(pos); this.seenTimer = Math.min(this.seenTimer, 2); this.reported(); } return; }
        this.wanted = Math.min(5, Math.max(this.wanted + add, floor, 1));
        this.lastSeen.copy(pos);
        this.seenTimer = 0;
        this.reported();
        if (this.wanted > before) {
            g.ui.message(before === 0 ? 'The police have been called' : `Wanted level ${this.wanted}`, 2.5);
            if (g.audio) g.audio.alert();
        }
    }

    // (round 20) A fresh report of him: where (lastSeen, set by the caller) and which way he was going. The cars take it
    // as a sighting: they chase along that road for a while (a hot pursuit) before they fall back on searching.
    reported() {
        const g = this.game, v = g.mode === 'drive' && g.vehicle ? g.vehicle.vel : g.player ? g.player.vel : null;
        if (!this.seen) { this.lostFor = 0; if (v) this.lastVel.set(v.x, 0, v.z); else this.lastVel.set(0, 0, 0); }
    }

    // A shot was fired at pos and carries noise metres: a crime if someone hears it
    // (people on the street, drivers, the police themselves).
    shotsFired(pos, noise) {
        let heard = this.policeNear(pos, noise * 1.3);
        const g = this.game;
        if (!heard && g.peds) { const r2 = noise * noise; for (const p of g.peds.list) if (p.mode !== 'dead' && (p.x - pos.x) ** 2 + (p.z - pos.z) ** 2 < r2) { heard = true; break; } }
        if (!heard && g.traffic) { const r2 = noise * noise * 0.36; for (const a of g.traffic.agents) if ((a.x - pos.x) ** 2 + (a.z - pos.z) ** 2 < r2) { heard = true; break; } }
        if (heard) this.crime('shots', pos);
        return heard;
    }

    searchCircle() {
        if (this.wanted === 0 || this.seenTimer < 1.5) return null;
        return { x: this.lastSeen.x, z: this.lastSeen.z, r: 50 + 30 * this.wanted };
    }

    update(dt, game) {
        const P = game.playerPos();
        const pv = game.mode === 'drive' && game.vehicle ? game.vehicle.vel : game.player.vel;
        this.cooldown = Math.max(0, this.cooldown - dt);
        this.copCooldown = Math.max(0, (this.copCooldown || 0) - dt);
        this.copShot = Math.max(0, (this.copShot || 0) - dt);
        // speeding past a patrol car
        if (this.wanted === 0 && game.mode === 'drive' && game.vehicle && game.vehicle.speed > 33 && game.traffic) {
            for (const a of game.traffic.agents) if (a.kind === 'police' && (a.x - P.x) ** 2 + (a.z - P.z) ** 2 < 30 * 30) { this.crime('speeding', P); break; }
        }
        if (this.wanted === 0) {
            this.gunCrime = false; this.pedShots = 0; this.chaseTime = 0;
            for (let i = this.units.length - 1; i >= 0; i--) this.retire(i, P);
            if (!this.units.length && this.slots.length) this.freeSlots();
            game.ui.setStars(0, false);
            return;
        }
        this.chaseTime += dt;
        // patrol cars nearby join in
        if (game.traffic && this.active() < this.unitCap()) {
            const ags = game.traffic.agents;
            for (let i = ags.length - 1; i >= 0; i--) {
                const a = ags[i];
                if (a.kind !== 'police') continue;
                if ((a.x - P.x) ** 2 + (a.z - P.z) ** 2 < 110 * 110 && this.active() < this.unitCap()) {
                    const car = game.traffic.toPhysics(a, game);
                    this.addUnit(car);
                }
            }
        }
        // more from out of sight
        this.spawnTimer -= dt;
        if (this.active() < this.unitCap() && this.spawnTimer <= 0) {
            this.spawnTimer = 3.5 * (1 - 0.45 * this.heatK);      // (HEAT: sooner where the heat is high)
            // (round 20: lost, they do not know where he is: the next car comes to where he was last seen)
            this.spawnUnit(this.lostFor > 2.5 ? this.lastSeen : P);
        }
        // GETAWAY FIX (round 9, game/crew4/steps.js sets pursuitCap on a crew heist's escape):
        // only the nearest `pursuitCap` patrol cars chase; the others search round where the
        // player was last seen, slower, and do not count as seeing the player
        const cap = this.pursuitCap;
        if (cap > 0) {
            const order = this._order || (this._order = []);
            order.length = 0;
            for (const u of this.units) { u.pursue = true; if (!u.hold && !u.empty && !u.block) { u._d = u.car.group.position.distanceTo(P); order.push(u); } }
            if (order.length > cap) { order.sort((a, b) => a._d - b._d); for (let i = cap; i < order.length; i++) order[i].pursue = false; }
            this.chasing = Math.min(cap, order.length);
        } else { for (const u of this.units) u.pursue = true; this.chasing = this.units.length; }
        // who can see the player (round 20: the sight line is asked of the AI worker every few frames, each car in its
        // own frame, and the last answer is used; smoke and whether they know him are looked at here)
        this.seen = false;
        const tick = ++this.tick, ai = this.ai, PT = AI.police, every = AI.tiers.policeSightEvery;
        for (let i = 0; i < this.units.length; i++) {
            const u = this.units[i];
            if (u.id === undefined) this.adopt(u);
            const c = u.car.group.position;
            const d = Math.hypot(c.x - P.x, c.y - P.y, c.z - P.z);
            u.dist = d;
            let sees = false;
            if (d < PT.sightRange && u.pursue) {
                if (u.sightSlot === undefined) u.sightSlot = this.slot();
                if ((tick + u.id) % every === 0 || ai.sightAge(u.sightSlot) > every * 3) ai.sightAsk(u.sightSlot, c.x, c.y + 1.2, c.z, P.x, P.y + 1.0, P.z, 2.5);
                if (ai.sightAge(u.sightSlot) < 30 && ai.sightVal(u.sightSlot) >= 1) {
                    const O = game.ordnance;      // (smoke and tear gas hide the player: game/ordnance.js)
                    const smoke = !!(O && O.clouds.length && O.blocks(c.x, c.y + 1.2, c.z, P.x, P.y + 1.0, P.z));
                    // (do they know it is him? what they were told to look for is in crime/response.js)
                    sees = !smoke && (!game.crimes || game.crimes.response.recognise(u, d));
                }
            }
            u.sees = sees;
            if (sees) this.seen = true;
        }
        if (this.seen) { this.seenTimer = 0; this.lostFor = 0; this.lastSeen.copy(P); this.lastVel.set(pv.x, 0, pv.z); this.known.copy(P); }
        else {
            // (round 20: out of sight they go by where he was last seen, carried on the way he was going for two seconds;
            // they used to be steered at where he really was)
            this.lostFor += dt;
            const carry = Math.min(2, this.lostFor);
            this.known.set(this.lastSeen.x + this.lastVel.x * carry, this.lastSeen.y, this.lastSeen.z + this.lastVel.z * carry);
            this.seenTimer += dt;
            const need = 6 + this.wanted * 3 + 5 * this.heatK;      // (HEAT: they search longer)
            if (this.seenTimer > need) {
                this.wanted--;
                this.seenTimer = this.wanted > 0 ? 1.6 : 0;
                if (this.wanted === 0) { game.ui.big('LOST THEM', 2.5); game.money += 0; }
                else game.ui.message(`Wanted level ${this.wanted}`, 2);
            }
        }
        // escalation over a long chase
        if (this.seen && this.chaseTime > 50 * this.wanted && this.wanted < 3) { this.wanted++; this.chaseTime = 0; }
        if (this.pinT > 0) this.pinT -= dt;      // (round 23: counted down whatever he is doing: on foot, or seen, it must still run out)
        // (round 20) the public: a wanted car driven fast past people is phoned in (where it is, which way it is going)
        if (!this.seen && game.mode === 'drive' && game.vehicle && this.wanted > 0) {
            this.publicT -= dt;
            this.publicStill += dt;
            if (this.publicT <= 0) {
                this.publicT = PT.publicEvery;
                // (round 23: a car standing or crawling is phoned in too, while the chase is fresh: the people who pass it are counted
                // over the stand, publicMin of them in all make a call, every publicStillEvery seconds at most)
                const fast = game.vehicle.speed > PT.publicSpeed;
                const fresh = this.lostFor < PT.publicStillFor && (P.x - this.lastSeen.x) ** 2 + (P.z - this.lastSeen.z) ** 2 < PT.publicStillReach * PT.publicStillReach;
                if (fast || fresh) {
                    const r2 = PT.publicRange * PT.publicRange, rc = PT.publicRange * PT.publicCarRange, rc2 = rc * rc;
                    let n = 0, k = ai.pedsNear(P.x, P.z, PT.publicRange);
                    for (let i = 0; i < k && n < PT.publicMin; i++) { const p = ai.pedRef[ai.near[i]]; if (!p.gone && p.mode !== 'dead' && p.mode !== 'down' && (p.x - P.x) ** 2 + (p.z - P.z) ** 2 < r2) n++; }
                    if (n < PT.publicMin) { k = ai.carsNear(P.x, P.z, rc); for (let i = 0; i < k && n < PT.publicMin; i++) { const a = ai.carRef[ai.near[i]]; if (a.tick >= 0 && (a.x - P.x) ** 2 + (a.z - P.z) ** 2 < rc2) n++; } }
                    if (fast) this.stillTally = 0; else this.stillTally = Math.min(PT.publicMin, this.stillTally + n);
                    const still = !fast && this.publicStill >= PT.publicStillEvery && this.stillTally >= PT.publicMin;
                    if (fast ? n >= PT.publicMin : still) { this.lastSeen.copy(P); this.reported(); this.counts.publicReports++; if (still) { this.counts.stillReports++; this.pinT = PT.publicStillEvery + PT.publicEvery + 1; } this.publicStill = 0; this.stillTally = 0; }      // (pinT: until the next call can come, no gap in which the plan falls back on searching)
                }
            }
        }
        // (round 20) the plan: who follows, who cuts off, who boxes in, who searches where (made in the AI worker)
        this.planT -= dt;
        const K = this.seen ? P : this.known, kv = this.seen ? pv : this.lastVel;
        if (this.planT <= 0 && this.units.length) { if (ai.askPlan(this, K, kv, this.onPlan)) this.planT = PT.planEvery; }
        // drive the units
        for (let i = this.units.length - 1; i >= 0; i--) {
            const u = this.units[i];
            // (round 20: a car far from the chase leaves it; lost, the chase is where he was last seen)
            if (u.dist > 450 && (this.lostFor < 2.5 || Math.hypot(u.car.group.position.x - this.lastSeen.x, u.car.group.position.z - this.lastSeen.z) > 450)) { this.retire(i, P); continue; }
            if (u.wedged && (tick + u.id) % 16 === 0) {
                if (this.unseen(u)) u.gaveUp = true;
                // (he has driven on, or it has stood for 20 s: it tries again)
                else if (u.dist > 120 || game.realTime - u.wedged > 20) { u.wedged = 0; u.hold = false; u.stuckN = 0; }
            }
            if (u.gaveUp) { this.giveUp(i); continue; }
            this.driveUnit(u, dt, K, kv);
            // (round 20) the traffic ahead of the siren makes way
            if (u.car.siren && (tick + u.id * 3) % 8 === 0 && game.traffic && !u.hold && !u.empty && u.car.speed > 6) this.clearTheWay(u);
        }
        // busted: stopped next to a police car that can see you
        const slow = game.mode === 'foot' ? game.player.speed < 3 : game.vehicle && game.vehicle.speed < 2;
        let near = false;
        for (let i = 0; i < this.units.length; i++) { const u = this.units[i]; if (u.sees && u.dist < 9 && u.car.speed < 4) near = true; }
        // (GETAWAY FIX: a passenger in the crew's car while the AI drives the escape is not busted at a jam)
        const crewRide = this.pursuitCap > 0 && game.four && game.four.getaway && game.four.getaway.aiDrives && game.vehicle === game.four.getaway.car;
        if (slow && near && !(this.gunCrime && this.wanted >= 3) && !crewRide) {
            this.bustTimer += dt;
            game.ui.hint(`Busted in ${Math.max(0, 3 - this.bustTimer).toFixed(1)}... drive off!`);
            if (this.bustTimer > 3) this.bust(game);
        } else this.bustTimer = Math.max(0, this.bustTimer - dt * 2);
        game.ui.setStars(this.wanted, this.seen);
    }

    // Patrol cars still crewed (a car whose officers are all down is out of the chase).
    active() { let n = 0; for (const u of this.units) if (!u.empty) n++; return n; }

    addUnit(car) {
        car.siren = true;
        car.lightsOn = true;
        car.npc = true;
        car.policeCar = true;
        this.units.push({ car, path: new Int32Array(48), pathLen: 0, pathTimer: 0, wp: 0, stuck: 0, reverse: 0, sees: false, hold: false, empty: false, crew: 0, again: 0,
            // (round 20) its part in the plan, the place it was sent to, the junction it has a way to
            id: this.nextId++, role: ROLE.PURSUE, tx: 0, tz: 0, tnode: -1, needWay: true, speedCap: 0, planned: false, dist: 0, pursue: true,
            sightSlot: undefined, slotF: undefined, slotL: undefined, slotR: undefined, hF: 1, hL: 1, hR: 1, foreign: false, avErr: 0, avSlow: -1, gaveUp: false,
            // (one shape for every patrol car in a chase: nothing is added to it later)
            leaving: false, leaveT: 0, stuckAt: -1e9, stuckN: 0, sk: undefined, _d: 0, block: false, lastErr: undefined });
    }

    // (round 20) a unit some other system put into the list (a road block's car, a job's): what the plan needs of it
    adopt(u) {
        u.id = this.nextId++; u.role = ROLE.PURSUE; u.tx = 0; u.tz = 0; u.tnode = -1; u.needWay = true; u.speedCap = 0; u.planned = false; u.dist = 0;
        if (!(u.path instanceof Int32Array)) u.path = new Int32Array(48);
        u.pathLen = 0; u.wp = 0; u.stuck = u.stuck || 0; u.reverse = u.reverse || 0; u.gaveUp = false; u.avErr = 0; u.avSlow = -1;
        u.foreign = true; u.hF = 1; u.hL = 1; u.hR = 1;      // (its walls ahead are looked at on the spot: the chase's sight lines are not its own)
    }
    // a sight line of the AI director's for this chase (given back when the chase is over; -1 when none is left: the
    // line is then looked at on the spot)
    slot() { const s = this.ai.sightSlot(); if (s >= 0) this.slots.push(s); return s; }
    freeSlots() { for (let i = 0; i < this.slots.length; i++) this.ai.sightFree(this.slots[i]); this.slots.length = 0; for (const u of this.units) { u.sightSlot = undefined; u.slotF = undefined; u.slotB = undefined; } }
    // a patrol car leaves the chase for good: its sight lines are given back
    dropUnit(i) {
        const u = this.units[i];
        this.units.splice(i, 1);
        for (const s of [u.sightSlot, u.slotF, u.slotL, u.slotR, u.slotB]) { if (s === undefined || s < 0) continue; const k = this.slots.indexOf(s); if (k >= 0) { this.slots.splice(k, 1); this.ai.sightFree(s); } }
        u.sightSlot = undefined; u.slotF = undefined; u.slotB = undefined;
        if (!this.units.length) this.freeSlots();
    }

    // The plan has come (ai/worker/planner.js PO: role, place, junction, where its way starts in paths and how long it is, speed).
    applyPlan(units, n, out, paths, pn) {
        this.counts.plans++;
        for (let i = 0; i < n; i++) {
            const u = units[i];
            if (!u || this.units.indexOf(u) < 0) continue;
            const r = i * PO, role = out[r];
            if (role === ROLE.HOLD) continue;          // (out of the car, a road block, beyond the chase cap: not planned for)
            if (role !== u.role) { if (role === ROLE.CUTOFF) this.counts.cutoffs++; else if (role === ROLE.BOX) this.counts.boxes++; else if (role === ROLE.SEARCH) this.counts.searches++; }
            u.role = role; u.tx = out[r + 1]; u.tz = out[r + 2]; u.speedCap = out[r + 6]; u.planned = true;
            const len = out[r + 5];
            if (u.ownWay > 0) continue;                 // (round 22: on a way of its own round a blocked street: the plan's way waits)
            if (len > 0) {
                const start = out[r + 4], m = Math.min(len, u.path.length);
                for (let k = 0; k < m; k++) u.path[k] = paths[start + k];
                u.pathLen = m; u.wp = 0; u.tnode = out[r + 3]; u.needWay = false;
                this.counts.routes++;
            } else if (out[r + 3] < 0) { u.pathLen = 0; u.tnode = -1; }
        }
        void pn;
    }

    // (round 20) The traffic ahead of a patrol car with its siren on, going the same way: it slows and keeps to the kerb.
    clearTheWay(u) {
        const car = u.car, c = car.group.position, yaw = car.yaw || 0, fx = Math.sin(yaw), fz = Math.cos(yaw);
        const ai = this.ai, R = AI.traffic.sirenRange, k = ai.carsNear(c.x + fx * R * 0.5, c.z + fz * R * 0.5, R * 0.5), near = ai.near, ref = ai.carRef;
        for (let i = 0; i < k; i++) {
            const a = ref[near[i]];
            if (a.tick < 0 || a.kind === 'police') continue;
            const dx = a.x - c.x, dz = a.z - c.z, ahead = dx * fx + dz * fz;
            if (ahead < 3 || ahead > R || Math.abs(-dx * fz + dz * fx) > 7) continue;
            if (Math.sin(a.yaw) * fx + Math.cos(a.yaw) * fz < 0.5) continue;
            if (!(a.sirenT > 0)) this.counts.yielded++;
            a.sirenT = 2;
        }
    }

    // (round 20) Hopelessly stuck where nobody can see it: the car gives up (it is taken away) and another is sent.
    giveUp(i) {
        const u = this.units[i];
        this.counts.gaveUp++;
        if (this.game.vehicle !== u.car) this.game.removeVehicle(u.car);
        this.dropUnit(i);
        this.spawnTimer = Math.min(this.spawnTimer, 1.5);
    }

    spawnUnit(P) {
        if (MINI && this.units.length >= MINI_CAPS.police) return null;      // (round 15: two police cars at most in the Mini edition)
        const g = this.game;
        // (the patrol car's full body is grown off the main thread: until it is there, the unit comes a little later)
        pinBody('police');
        prebuild.want('police', 0, { whole: true, urgent: true });
        if (!isBuilt('police', 0)) return;
        const camF = g.camera.getWorldDirection(_camF), cam = g.camera.position;
        // (round 20) a fast player: most new cars come from ahead of him, the way he is going (round the corner, out of
        // view), so that they meet him instead of trailing after him
        const pvel = this.seen ? (g.mode === 'drive' && g.vehicle ? g.vehicle.vel : g.player.vel) : this.lastVel;
        const psp = Math.hypot(pvel.x, pvel.z), heading = Math.atan2(pvel.z, pvel.x);
        for (let k = 0; k < 14; k++) {
            const ahead = psp > 8 && k < 10 && Math.random() < AI.police.aheadShare;
            const a = ahead ? heading + (Math.random() - 0.5) * 1.6 : Math.random() * Math.PI * 2, r = ahead ? 150 + Math.random() * 110 : 120 + Math.random() * 90;
            const x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
            const nr = this.world.plan.nearestRoad(x, z, 60);
            if (!nr) continue;
            const s = g.laneSpot(nr.edge, nr.t);
            // (round 20) never where the camera can see the spot: it must be behind the camera or have a building in between
            // (it used to be anywhere outside the middle of the view, seen or not)
            const sx = s.x - cam.x, sz = s.z - cam.z, sd = Math.hypot(sx, sz) || 1;
            if ((sx * camF.x + sz * camF.z) / sd > 0.15 && this.world.colliders.raycast(cam.x, cam.y, cam.z, s.x, this.world.groundAt(s.x, s.z) + 1.2, s.z, 2.5) >= 1) continue;
            this.counts.spawnedUnseen++;
            // face the player along the road
            const toP = Math.atan2(P.x - s.x, P.z - s.z);
            let yaw = s.yaw;
            if (Math.abs(wrapAngle(toP - yaw)) > Math.PI / 2) yaw = wrapAngle(yaw + Math.PI);
            const car = g.spawnCar('police', s.x, s.z, yaw, { paint: 0x111111, finish: 'gloss', tint: 0.6 });
            this.addUnit(car);
            return;
        }
    }

    retire(i, P) {
        const u = this.units[i], car = u.car, c = car.group.position;
        const d = c.distanceTo(P);
        car.siren = false;
        if (d > 120 || this.wanted === 0) {
            // (round 20: taken away when nobody can see it, or far off; it used to vanish in plain sight from 90 m. Until
            // then it drives away by road, at town speed; one that is still in view after 40 s goes anyway)
            if (u.id === undefined) this.adopt(u);
            u.leaveT = (u.leaveT || 0) + (this.game.frameDt || 0.016);
            const gone = d > 260 || u.leaveT > 40 || (d > 90 && (this.game.stats.frames + u.id) % 8 === 0 && this.unseen(u));
            if (gone && this.game.vehicle !== car) { this.game.removeVehicle(car); this.dropUnit(i); return; }
            if (this.game.vehicle === car || !car.controls) return;
            const l = d || 1, ax = (c.x - P.x) / l, az = (c.z - P.z) / l;
            if (!u.leaving) { u.leaving = true; u.pathLen = 0; u.wp = 0; this.ai.routeTo(u, c.x, c.z, c.x + ax * 320, c.z + az * 320); }
            let gx = c.x + ax * 40, gz = c.z + az * 40;
            if (u.wp < u.pathLen) { const n = this.net.nodes[u.path[u.wp]]; gx = n.x; gz = n.z; if ((n.x - c.x) * (n.x - c.x) + (n.z - c.z) * (n.z - c.z) < 196) u.wp++; }
            const err = wrapAngle(Math.atan2(gx - c.x, gz - c.z) - car.yaw), ctl = car.controls;
            ctl.steer = clamp(-err * 2.2, -1, 1); ctl.throttle = car.speed < 11 * (1 - Math.min(Math.abs(err), 1.2) / 1.6) + 2 ? 0.6 : 0; ctl.brake = 0; ctl.handbrake = 0;
        }
    }

    driveUnit(u, dt, P, pv) {
        const car = u.car;
        if (this.game.vehicle === car) return;   // the player took it
        u.leaving = false; u.leaveT = 0;
        const c = car.group.position;
        // (a job's own patrol cars are driven by this too, after a quarry that is not the player: game/jobkit.js)
        if (u.id === undefined) this.adopt(u);
        const dist = Math.hypot(c.x - P.x, c.y - P.y, c.z - P.z);
        // the officers are out of the car (or will not be coming back to it): it stays put
        if (u.hold || u.empty) {
            car.controls.throttle = 0; car.controls.brake = 1; car.controls.handbrake = 1; car.controls.steer = 0;
            if (u.empty) car.siren = false;
            return;
        }
        const PT = AI.police, ai = this.ai;
        const pSpeed = Math.hypot(pv.x, pv.z);
        const lead = Math.min(1.5, dist / 30);
        let tx = P.x + pv.x * lead, tz = P.z + pv.z * lead;
        // (GETAWAY FIX: a car beyond the chase cap searches round the last place the player was seen)
        const capped = u.pursue === false;
        if (capped) { const k = (u.sk ??= Math.floor(Math.random() * 4)), L = this.lastSeen; tx = L.x + (k & 1 ? 40 : -40); tz = L.z + (k & 2 ? 40 : -40); }
        // (round 20) its part in the plan
        const role = capped || !u.planned ? ROLE.PURSUE : u.role;
        const searching = capped || role === ROLE.SEARCH;
        let gx = tx, gz = tz, direct = false, vCap = -1;      // (vCap: the most speed its part allows; -1: no limit)
        u.boxWay = '';
        if (u.boxBlock > 0) u.boxBlock -= dt;
        if (u.ownWay > 0) u.ownWay -= dt;
        if (role === ROLE.BOX && dist < PT.boxRange * 2.5) {
            // boxing in: to its side of him (the place moves with him: the plan's place, carried on by his speed since)
            const sx = u.tx + pv.x * 0.25, sz = u.tz + pv.z * 0.25;
            const dSlot = Math.hypot(sx - c.x, sz - c.z);
            // (round 22) Straight at its place only when nothing stands in the straight line: a wall, a fence, a hedge
            // (a sight line over low things is not a way for a car), and not for a while after going straight got it
            // stuck. Otherwise by road, junction to junction, as it came. A car used to be sent straight from as far as
            // 65 m as soon as it could see him, drove into whatever stood between, backed off, was sent straight again,
            // and stood there, 40 to 60 m short, for good.
            if (u.slotB === undefined) u.slotB = u.foreign ? -1 : this.slot();
            if ((this.tick + u.id) % AI.tiers.policeProbeEvery === 0) { const v = ai.sightAsk(u.slotB, c.x, c.y + 0.6, c.z, sx, c.y + 0.6, sz, 0.5); if (u.slotB < 0) u.boxClear = v; }
            const clear = (u.slotB >= 0 ? ai.sightVal(u.slotB) : u.boxClear === undefined ? 1 : u.boxClear) >= 0.999;
            // (a way of its own round the block ends once it is close with a clear line, or when its last junction is reached)
            if (u.ownWay > 0 && ((dist < 30 && clear && u.sees) || (u.pathLen > 0 && u.wp >= u.pathLen))) { u.ownWay = 0; u.boxBlock = 0; }
            if ((u.sees && clear && !(u.boxBlock > 0) && !(u.ownWay > 0)) || dSlot < 5 || dist < 8) {
                gx = sx; gz = sz; direct = true; u.boxWay = 'straight';
                vCap = dSlot < 3.5 ? pSpeed : Math.min(30, pSpeed + 3 + dSlot * 0.9);
                // (right up against him it holds its place, whichever side it has reached: it does not push through him to its own)
                if (dist < 6.5) vCap = Math.min(vCap, pSpeed + 0.5);
            } else {
                u.boxWay = u.ownWay > 0 ? 'round' : 'road';
                // (by road: the plan's way to the junction by him, then along his street; near him, slowly)
                if (dist < 35) vCap = 10;
                else if (u.wp >= u.pathLen && !(u.ownWay > 0)) u.needWay = true;
            }
        } else if (role === ROLE.CUTOFF) {
            // cutting off: to the junction on his way; there, when he comes, across his path; when he has turned off, the
            // next plan sends it on
            const dT = Math.hypot(u.tx - c.x, u.tz - c.z);
            if (dT < 22 || u.wp >= u.pathLen) {
                if (u.sees && dist < 90) direct = true;                         // he is coming: at him
                else { gx = u.tx; gz = u.tz; direct = true; vCap = dT < 10 ? 0 : 8; }       // there first: wait for him
            }
        } else if (role === ROLE.SEARCH) {
            const dT = Math.hypot(u.tx - c.x, u.tz - c.z);
            vCap = u.speedCap || PT.searchSpeed;
            if (dT < 16 || u.wp >= u.pathLen) { gx = u.tx; gz = u.tz; direct = true; if (dT < 9) vCap = 4; }
        } else if (u.sees && dist <= 140 && !(u.boxBlock > 0) && !(u.ownWay > 0)) direct = true;
        if (!direct) {
            // along the way the plan gave (junction to junction), then straight at the place
            if (u.wp < u.pathLen) {
                const n = this.net.nodes[u.path[u.wp]];
                gx = n.x; gz = n.z;
                if ((n.x - c.x) * (n.x - c.x) + (n.z - c.z) * (n.z - c.z) < 196) u.wp++;
            } else if (role === ROLE.CUTOFF || role === ROLE.SEARCH) { gx = u.tx; gz = u.tz; }
            else if (capped) { gx = tx; gz = tz; }
            // (no way yet, or at its end and he is not in sight: the next plan brings one)
            if (u.wp >= u.pathLen && !u.sees) u.needWay = true;
            // (a car the plan does not cover: its way is asked for on its own, found in the worker as well)
            if (!u.planned || capped) { u.pathTimer = (u.pathTimer || 0) - dt; if (u.pathTimer <= 0) { u.pathTimer = 2.5; ai.routeTo(u, c.x, c.z, tx, tz); } }
        }
        // (round 31) right behind a fast player, at him: beside his rear quarter, each car its own side, not into his boot
        const close = !direct ? false : dist < 22 && u.sees && role !== ROLE.BOX && !searching;
        if (close && pSpeed > 8) {
            const fx = pv.x / pSpeed, fz = pv.z / pSpeed, sd = (u.id & 1) ? 1 : -1;
            gx = P.x - fx * 3.5 - fz * 1.9 * sd + pv.x * 0.35; gz = P.z - fz * 3.5 + fx * 1.9 * sd + pv.z * 0.35;
        }
        const yaw = car.yaw;
        const want = Math.atan2(gx - c.x, gz - c.z);
        let err = wrapAngle(want - yaw);
        // avoid walls ahead (round 20: three sight lines asked every few frames, the last answers used)
        const look = 10 + car.speed * 0.6;
        if (u.slotF === undefined) { if (u.foreign) u.slotF = u.slotL = u.slotR = -1; else { u.slotF = this.slot(); u.slotL = this.slot(); u.slotR = this.slot(); } u.hF = u.hL = u.hR = 1; }
        // (a car far from the chase looks half as often)
        if ((this.tick + u.id) % (dist > 190 ? AI.tiers.policeProbeEvery * 2 : AI.tiers.policeProbeEvery) === 0) {
            const y = c.y + 0.6;
            // (a slot gives the answer of the last time it was asked; with no slot the line is looked at now)
            u.hF = ai.sightAsk(u.slotF, c.x, y, c.z, c.x + Math.sin(yaw) * look, y, c.z + Math.cos(yaw) * look, 1.0);
            u.hL = ai.sightAsk(u.slotL, c.x, y, c.z, c.x + Math.sin(yaw + 0.45) * look, y, c.z + Math.cos(yaw + 0.45) * look, 1.0);
            u.hR = ai.sightAsk(u.slotR, c.x, y, c.z, c.x + Math.sin(yaw - 0.45) * look, y, c.z + Math.cos(yaw - 0.45) * look, 1.0);
        }
        if (u.slotF >= 0) { u.hF = ai.sightVal(u.slotF); u.hL = ai.sightVal(u.slotL); u.hR = ai.sightVal(u.slotR); }
        if (u.hF < 1) err += u.hL > u.hR ? 0.6 : -0.6;
        // (round 20) the traffic ahead: round it (to its left: it keeps right for a siren), slower behind one that is close
        // (looked at every third frame, each car in its own; what was found is kept in between)
        let slowFor = u.avSlow;
        if (car.speed <= 3) { u.avErr = 0; slowFor = u.avSlow = -1; }
        else if (this.game.traffic && (this.tick + u.id) % 3 === 0) {
            u.avErr = 0; slowFor = u.avSlow = -1;
            const fx = Math.sin(yaw), fz = Math.cos(yaw), reach = 8 + car.speed * PT.passLook;
            const k = ai.carsNear(c.x + fx * reach * 0.5, c.z + fz * reach * 0.5, reach * 0.5 + 3), near = ai.near, ref = ai.carRef;
            let best = 1e9, lat = 0, av = 0;
            for (let i = 0; i < k; i++) {
                const a = ref[near[i]];
                if (a.tick < 0) continue;
                const dx = a.x - c.x, dz = a.z - c.z, ahead = dx * fx + dz * fz;
                if (ahead < 2 || ahead > reach + a.len * 0.5) continue;
                const l = -dx * fz + dz * fx;
                if (Math.abs(l) > 2.2 || ahead >= best) continue;
                best = ahead; lat = l; av = a.v * (Math.sin(a.yaw) * fx + Math.cos(a.yaw) * fz);
            }
            if (best < 1e9) {
                u.avErr = (lat > -0.5 ? 1 : -1) * PT.passSteer * (1 - best / (reach + 6) * 0.6);
                if (best < PT.passGap + car.speed * 0.3 && car.speed - av > 3) slowFor = u.avSlow = Math.max(4, av + 2 + best * 0.6);
            }
        }
        err += u.avErr;
        const ctl = car.controls;
        const reversing = u.reverse > 0;
        if (reversing) {
            // backing off whatever stopped it: briefly, and only while the way behind is clear
            u.reverse -= dt;
            if (!this.clearBehind(car)) u.reverse = 0;
            ctl.throttle = 0; ctl.brake = 1; ctl.steer = clamp(err * 1.5, -1, 1); ctl.handbrake = 0;
            if (u.reverse <= 0 && !(u.ownWay > 0)) { u.pathLen = 0; u.wp = 0; u.tnode = -1; u.needWay = true; this.planT = Math.min(this.planT, 0.1); }       // then another way
            return;
        }
        // (round 31) eased for the speed and damped by how fast the error closes (it used to weave at speed)
        const sp = Math.max(0, car.speed), dErr = u.lastErr === undefined || dt <= 0 ? 0 : wrapAngle(err - u.lastErr) / dt;
        u.lastErr = err;
        ctl.steer = clamp(-(err * 2.2 / (1 + sp / 22) + clamp(dErr, -4, 4) * 0.12), -1, 1);
        let vDes = 34 * (1 - Math.min(Math.abs(err), 1.3) / 1.6) + 5;
        if (searching) vDes = Math.min(vDes, capped ? 16 : PT.searchSpeed);      // (GETAWAY FIX: searching, not chasing)
        if (vCap >= 0) vDes = Math.min(vDes, vCap);
        if (slowFor >= 0) vDes = Math.min(vDes, slowFor);
        // (round 31) close behind him: at his pace and a little more, by how far it still has to go (it rammed him at
        // his speed and six more, whatever he did); a slow or stopped player is pulled up beside, gently
        if (close) {
            const dG = Math.hypot(gx - c.x, gz - c.z);
            vDes = pSpeed > 8 ? pSpeed + Math.min(PT.ramSpeed, 1 + dG * 0.45) : Math.max(2.5, Math.min(vDes, pSpeed + Math.min(PT.ramSpeed, dist * 0.35)));
        } else if (dist < 20 && u.sees && role !== ROLE.BOX) vDes = Math.max(8, pSpeed + PT.ramSpeed);
        // a gunfight: pull up at a distance instead of ramming, so the officers can get out
        if (this.gunCrime && this.wanted >= 3 && u.sees && dist < 38 && pSpeed < 9) vDes = 0;
        // smoke and tear gas ahead (game/ordnance.js): the cars and the van stop at its edge
        const O = this.game.ordnance;
        if (O && O.clouds.length) { const cp = car.group.position; if (O.cloudAt(cp.x + Math.sin(car.yaw || 0) * 6, cp.z + Math.cos(car.yaw || 0) * 6, 3)) vDes = 0; }
        const v = car.forwardSpeed();
        // (round 31) as far as the speed wanted needs (all or nothing made it surge and coast)
        ctl.throttle = v < vDes ? clamp(0.35 + (vDes - v) / 5, 0, 1) : 0;
        ctl.brake = v > vDes + 1.5 ? clamp((v - vDes) / 6, 0.15, 1) : vDes <= 0.01 && v > 0.3 ? 1 : 0;
        ctl.handbrake = Math.abs(err) > 1.3 && car.speed > 12 ? 1 : 0;
        // stuck against something: back off a little if the way behind is clear (not over and
        // over again: after the third time in half a minute one that nobody can see gives up and
        // another is sent, round 20: it used to be put down on a road nearer the player; one in
        // sight goes another way)
        if (car.speed < 1.0 && ctl.throttle > 0) {
            u.stuck += dt;
            if (u.stuck > 2.2) {
                u.stuck = 0;
                const now = this.game.realTime;
                if (now - (u.stuckAt || -1e9) > 30) u.stuckN = 0;
                u.stuckAt = now; u.stuckN = (u.stuckN || 0) + 1;
                // (round 22) going straight at him got it stuck: by road for a while. The second time, it is the road itself
                // that is shut (the queue behind him, say): a way of its own round to his far side, kept for a quarter of
                // a minute whatever the plan says
                if (direct || role === ROLE.BOX) u.boxBlock = 8;
                if (u.stuckN >= 2 && dist > 14 && dist < 160 && !(u.ownWay > 0) && !u.foreign) {
                    const k = 70 / (dist || 1);
                    u.ownWay = 15; u.pathLen = 0; u.wp = 0; u.tnode = -1;
                    ai.routeTo(u, c.x, c.z, P.x + (P.x - c.x) * k, P.z + (P.z - c.z) * k);
                    this.counts.rounds = (this.counts.rounds || 0) + 1;
                }
                // (round 22) wedged for good (four times stuck running: against another patrol car, under a viaduct): it stays
                // where it is with its lights on, the plan stops counting on it, and it is taken away once nobody sees it
                if (u.stuckN >= 4 && !u.foreign && role === ROLE.BOX && dist < 90) { u.hold = true; u.wedged = this.game.realTime; this.counts.wedged = (this.counts.wedged || 0) + 1; }
                if (u.stuckN >= PT.stuckRetire && this.unseen(u)) u.gaveUp = true;
                else if (this.clearBehind(car)) u.reverse = 1.0;
                else if (!(u.ownWay > 0)) { u.pathLen = 0; u.wp = 0; u.tnode = -1; u.needWay = true; }
            }
        } else u.stuck = 0;
    }

    // nothing within 5 m behind the car (walls, cars)
    clearBehind(car) {
        const c = car.group.position, yaw = car.yaw;
        const bx = c.x - Math.sin(yaw) * ((car.hl || 2.3) + 5), bz = c.z - Math.cos(yaw) * ((car.hl || 2.3) + 5);
        if (this.world.colliders.raycast(c.x, c.y + 0.6, c.z, bx, c.y + 0.6, bz, 1.0) < 1) return false;
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        for (const v of this.game.vehicles) {
            if (v === car) continue;
            const p = v.group.position, dx = p.x - c.x, dz = p.z - c.z, ahead = dx * fx + dz * fz;
            if (ahead < 0 && ahead > -((car.hl || 2.3) + (v.hl || 2.3) + 5) && Math.abs(-dx * fz + dz * fx) < 2.2) return false;
        }
        return true;
    }

    // Can nobody see this patrol car? (not near and in front of the camera)
    unseen(u) {
        const g = this.game, c = u.car.group.position;
        const cam = g.camera.position;
        g.camera.getWorldDirection(_fwd);
        const dx = c.x - cam.x, dz = c.z - cam.z, d = Math.hypot(dx, dz);
        return !(d < 60 && dx * _fwd.x + dz * _fwd.z > -0.2 * d) && !(d < 140 && dx * _fwd.x + dz * _fwd.z > 0.3 * d && this.world.colliders.raycast(cam.x, cam.y, cam.z, c.x, c.y + 1, c.z, 2.5) >= 1);
    }

    bust(game) {
        const fine = Math.min(1500, Math.round(game.money * 0.1));
        game.money -= fine;
        game.ui.big('BUSTED', 3);
        game.ui.message(`Fined $${fine}. The police let you go with a warning.`, 4);
        this.wanted = 0;
        this.gunCrime = false;
        this.bustTimer = 0;
        this.seenTimer = 0;
        for (const u of this.units) { u.car.siren = false; u.car.controls.throttle = 0; u.car.controls.brake = 1; }
    }

    blips(out) {
        for (const u of this.units) {
            const p = u.car.group.position;
            out.push({ x: p.x, z: p.z, color: Math.floor(this.game.realTime * 4) % 2 ? '#3a7bff' : '#ff3a3a', size: 4, cat: 'police', label: 'Police', kind: 'patrol car' });
        }
    }
    legend() { return this.wanted ? '<span style="color:#3a7bff">&#9679;</span> police &nbsp; ' : ''; }
}
