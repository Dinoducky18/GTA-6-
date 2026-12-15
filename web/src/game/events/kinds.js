// The street events (events/index.js picks and runs them). Each one is made of the game's own
// people (ai/peds.js), cars, police (jobkit.js Pursuit and Patrols), hostile people (jobkit.js
// Hostiles), the phone, the crimes and the speech, and goes:
//
//   begin()      put it in the world near the player (false if there is no room for it here)
//   step(dt)     every frame while it runs
//   offer()      the keys while the player is near enough to choose (state 'offer')
//   choose(n)    1 = E, 2 = G (walking or driving away is the third choice: ignore())
//   prompt()     a key to press later on (give the bag back, set them down ...): { text, e, g }
//   solve()      for the tests: does the physical part the player would do (knocks the
//                robber down, drives to the hospital ...), so that step() sees it and ends it
//
// DEFS says where and when each fits: zones (downtown = the city of Meridian County, miami
// = the Miami quarter, suburbs, keys, glades = the Everglades, county = the rural county),
// modes (foot, car, boat), w the weight, night / day a factor, rain the factor in the wet.

import * as THREE from 'three';
import { setPartOpen } from '../../vehicles/carparts.js';
import { Boat } from '../../vehicles/boat.js';
import { Patrols, Pursuit, Driver } from '../jobkit.js';
import { LINES, pick } from './lines.js';
import { usd, rate } from '../prices.js';      // (round 31: 2026 dollars: every street event's pay, cut, bet and loot is a reward)

const _d = new THREE.Vector3(), _v = new THREE.Vector3();
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const FAST = ['muscle', 'mustang'];
const PLAIN = ['saloon', 'hatch'];
const PAINTS = [0x8a1c1c, 0x1c3a6a, 0xd8d8d2, 0x2a2a2e, 0x3a6a3a, 0xc8a020, 0x6a6e74, 0x7a3a1a];
const CITY = ['downtown', 'miami', 'suburbs', 'keys'];
const ROADS = ['downtown', 'miami', 'suburbs', 'keys', 'county', 'glades'];

export const DEFS = {
    robbery: { title: 'STORE ROBBERY', blurb: 'a shop is being held up', e: 'stop it', g: 'join in', zones: CITY, modes: ['foot', 'car', 'bike'], w: 1, night: 1.4, maxSpeed: 12, reach: 16, limit: 60, color: '#ff4d4d', trouble: true },
    crash: { title: 'CRASH', blurb: 'someone is hurt by a crashed car', e: 'call an ambulance', g: 'drive them to hospital', zones: ROADS, modes: ['foot', 'car', 'bike'], w: 1, rain: 1.8, reach: 16, limit: 70, color: '#ff9f43', help: true },
    chase: { title: 'POLICE CHASE', blurb: 'a getaway car with the police after it', e: 'join the chase', g: 'block the police', zones: ['downtown', 'miami', 'suburbs', 'county'], modes: ['car'], w: 0.9, reach: 90, limit: 70, color: '#3a7bff', trouble: true },
    race: { title: 'STREET RACE', blurb: 'a driver wants to race you for money', e: 'race', g: 'wave them off', zones: ['downtown', 'miami', 'suburbs'], modes: ['car'], w: 0.7, night: 2.5, rain: 0.3, maxSpeed: 9, reach: 26, limit: 40, color: '#c56bff' },
    ride: { title: 'RIDE WANTED', blurb: 'someone at the kerb is waving for a ride', e: 'give them a ride', g: 'drive off', zones: ['downtown', 'miami', 'suburbs', 'keys', 'county'], modes: ['car'], w: 1.1, rain: 1.5, reach: 10, limit: 60, color: '#9ef0ff', help: true },
    snatch: { title: 'BAG SNATCH', blurb: 'a thief has grabbed someone\'s bag', e: 'give the bag back', g: 'keep it', zones: CITY, modes: ['foot'], w: 1.1, day: 1, reach: 0, limit: 55, color: '#ff6b81', help: true },
    breakdown: { title: 'BREAKDOWN', blurb: 'a stranded driver needs a push', e: 'help push', g: 'rob the driver', zones: ['suburbs', 'county', 'keys', 'glades', 'downtown'], modes: ['car'], w: 0.9, reach: 16, limit: 60, color: '#ffa94d', help: true },
    gang: { title: 'GANG FIGHT', blurb: 'two crews are fighting on the corner', e: 'call the police', g: 'wade in', zones: ['downtown', 'miami'], modes: ['foot', 'car'], w: 0.8, night: 2, rain: 0.4, reach: 24, limit: 45, color: '#ff3d3d', trouble: true },
    tourist: { title: 'LOST TOURIST', blurb: 'a tourist is asking the way', e: 'help them', g: 'send them the wrong way', zones: ['miami', 'keys', 'downtown'], modes: ['foot'], w: 1, day: 1, reach: 4.5, limit: 50, color: '#7bed9f', help: true },
    hitrun: { title: 'HIT AND RUN', blurb: 'a car knocked someone down and drove off', e: 'chase the driver', g: 'help the victim', zones: ['downtown', 'miami', 'suburbs'], modes: ['car', 'foot'], w: 0.8, night: 1.3, rain: 1.4, reach: 70, limit: 40, color: '#ffd23a', help: true },
    armored: { title: 'ARMOURED VAN', blurb: 'robbers are hitting an armoured van', e: 'stop them', g: 'grab the cash', zones: ['downtown', 'miami'], modes: ['foot', 'car'], w: 0.5, day: 1, reach: 32, limit: 50, color: '#ff4757', trouble: true },
    gator: { title: 'GATOR ON THE ROAD', blurb: 'an alligator is lying across the road', e: 'move it along', g: 'take a selfie', zones: ['glades'], modes: ['foot', 'car', 'bike'], w: 3, reach: 26, limit: 60, color: '#a3cb38' },
    boat: { title: 'BOAT IN TROUBLE', blurb: 'a boat is drifting with someone waving', e: 'call the coast guard', g: 'go out to them', zones: ['keys'], modes: ['foot', 'car', 'boat'], w: 2, reach: 160, limit: 90, color: '#1e90ff', help: true },
};

// ---------------------------------------------------------------------------------- the common part
export class StreetEvent {
    constructor(S, kind, def, sit) {
        this.S = S; this.g = S.game; this.J = this.g.jobs; this.act = this.g.activities; this.map = this.act.map;
        this.kind = kind; this.def = def; this.sit = sit;
        this.state = 'offer'; this.t = 0; this.limit = def.limit || 60; this.reach = def.reach || 14; this.has2 = true;
        this.x = 0; this.z = 0; this.dist = 0; this.target = null; this.what = ''; this.intro = '';
        this.peds = []; this.cars = []; this.fare = false; this.ignoreRep = 0; this.ignoreWhy = '';
    }
    canChoose(d) { return d < this.reach; }
    offer() { return `E: ${this.def.e}${this.has2 ? ` (G: ${this.def.g})` : ''}`; }
    step() {}
    choose() {}
    ignore() {}
    solve() {}
    mark() {}
    end(result, o = {}) { this.state = 'over'; this.S.finish(this, result, o); }

    // people, cars and places (made through the encounters' own helpers where there are some)
    person(x, z) {
        const p = this.map.person(x, z, 40);
        if (!p) return null;
        p.x = x; p.z = z; p.y = this.g.world.groundAt(x, z, p.y + 2);
        p.mode = 'idle'; p.idle = 1e9; p.cross = null;
        this.peds.push(p);
        return p;
    }
    alive(p) { return !!p && this.g.peds.list.includes(p); }
    isDown(p) { return !p || p.mode === 'dead' || p.mode === 'down' || p.mode === 'stagger' || (p.hp !== undefined && p.hp <= 0); }
    hold(p) { if (this.alive(p) && p.mode !== 'dead' && p.mode !== 'down' && p.mode !== 'stagger' && p.mode !== 'flee') { p.mode = 'idle'; p.idle = 1e9; } }
    injure(p) { if (this.alive(p) && p.mode !== 'dead') { p.mode = 'down'; p.timer = 1e9; p.vx = 0; p.vz = 0; p.wave = 0; } }
    face(p, q) { if (p && q) p.yaw = Math.atan2(q.x - p.x, q.z - p.z); }
    free(p) {
        if (!this.alive(p)) return;
        p.mission = false; p.fair = false; p.fighting = false; p.wave = 0; p.cower = false;
        if (p.mode === 'idle') p.idle = 1 + Math.random() * 2;
        if (p.mode === 'down' && p.timer > 100) p.timer = 2;
    }
    look(p) { return { female: !!(p && p.look && p.look.female), pitch: p && p.look && p.look.voice, actor: this.alive(p) ? p : null, at: this.alive(p) ? p : null }; }
    say(p, key, o = {}) { if (this.J) this.J.say(pick(LINES[key]), { ...this.look(p), name: o.name || '', emo: o.emo, mood: o.mood, secs: o.secs }); }
    carAt(kind, x, z, yaw, paint) {
        const g = this.g;
        if (g.parked) g.parked.clearAround(x, z, 8);
        const car = g.spawnCar(kind, x, z, yaw, { paint: paint ?? PAINTS[Math.floor(Math.random() * PAINTS.length)], finish: 'metallic', tint: 0.35 });
        car.mission = true; car.npc = true; car.jobCar = true; car.wokeAt = g.realTime;
        this.cars.push(car);
        return car;
    }
    releaseCar(car) {
        const g = this.g;
        if (!car || !g.vehicles.includes(car) || g.vehicle === car) return;
        car.mission = false; car.jobCar = false; car.npcBrake = true; car.fair = false; car.wokeAt = g.realTime - 30;
    }
    // which way the player looks
    facing() {
        const g = this.g, v = g.mode === 'drive' ? g.vehicle : null;
        if (v) _d.set(0, 0, 1).applyQuaternion(v.group.quaternion);
        else { g.camera.getWorldDirection(_d); }
        _d.y = 0; const l = Math.hypot(_d.x, _d.z) || 1; _d.x /= l; _d.z /= l;
        return _d;
    }
    // a kerb spot d0 to d1 metres away, ahead of the player if it can be
    kerbAhead(d0, d1) {
        const g = this.g, P = g.playerPos(), f = this.facing(), fx = f.x, fz = f.z;
        for (let k = 0; k < 10; k++) {
            const d = d0 + (d1 - d0) * ((k % 5) / 4), a = (k < 5 ? 0 : (k % 2 ? 0.6 : -0.6)) + (Math.random() - 0.5) * 0.3;
            const x = P.x + (fx * Math.cos(a) - fz * Math.sin(a)) * d, z = P.z + (fz * Math.cos(a) + fx * Math.sin(a)) * d;
            const s = this.act.kerbSpot(x, z, 0, 60);
            if (!s || !g.world.onLand(s.x, s.z)) continue;
            const dd = dist2(s, P);
            if (dd < d0 * 0.6 || dd > d1 * 1.5) continue;
            return s;
        }
        return null;
    }
    // a kerb spot as kerbAhead, with no car within r metres of it (cars left by an earlier event stand at the kerb for a while)
    clearKerb(d0, d1, r = 8) {
        const g = this.g;
        for (let k = 0; k < 6; k++) {
            const s = this.kerbAhead(d0, d1);
            if (!s) continue;
            let near = false;
            for (const o of g.vehicles) if (dist2(o.group.position, s) < r) { near = true; break; }
            if (!near) return s;
        }
        this.why = 'no clear kerb';
        return null;
    }
    // a lane spot d0 to d1 metres ahead of the player's car, facing away from it (encounters.js laneAhead)
    laneAhead(d0, d1) {
        const g = this.g, plan = g.world.plan, P = g.playerPos(), f = this.facing(), fx = f.x, fz = f.z;
        for (let k = 0; k < 8; k++) {
            const d = d0 + (d1 - d0) * ((k % 4) / 3), a = (k % 3 - 1) * 0.35;
            const x = P.x + (fx * Math.cos(a) - fz * Math.sin(a)) * d, z = P.z + (fz * Math.cos(a) + fx * Math.sin(a)) * d;
            const nr = plan.nearestRoad(x, z, 50);
            if (!nr) continue;
            const s = g.laneSpot(nr.edge, nr.t);
            if (dist2(s, P) < d0 * 0.5 || !g.world.onLand(s.x, s.z)) continue;
            let near = false;
            for (const o of g.vehicles) if (dist2(o.group.position, s) < 7) { near = true; break; }
            if (near) continue;
            if (Math.cos(s.yaw - Math.atan2(s.x - P.x, s.z - P.z)) < 0) s.yaw += Math.PI;
            return s;
        }
        return null;
    }
    // a kerb spot moved m metres out onto the pavement (kerbSpot stands in the parking lane)
    pave(s, m = 3) { return { x: s.x - Math.cos(s.yaw || 0) * m, z: s.z + Math.sin(s.yaw || 0) * m, yaw: s.yaw }; }
    ring(s) { this.act.placeFare(s); this.fare = true; }
    // the player's car put somewhere (tests: solve())
    tp(x, z, yaw) {
        const g = this.g, v = g.mode === 'drive' ? g.vehicle : null;
        if (v) { v.place(x, g.world.groundAt(x, z, v.group.position.y + 5), z, yaw ?? Math.atan2(_d.set(0, 0, 1).applyQuaternion(v.group.quaternion).x, _d.z)); if (v.vel) v.vel.set(0, 0, 0); if (v.angVel) v.angVel.set(0, 0, 0); }
        else { g.player.pos.x = x; g.player.pos.z = z; g.player.pos.y = g.world.groundAt(x, z, g.player.pos.y + 5); }
    }
    phoneCall(who, secs = 4) {
        const ph = this.g.phone;
        if (ph && ph.ring) { try { ph.ring(who, secs); } catch (e) { /* no phone */ } }
    }
    // someone gets into the player's car (carseq.js, as the encounters' lift) and is taken somewhere
    boardStart(p) {
        const g = this.g, v = g.vehicle, sq = g.people && g.people.seq;
        this.rider = this.look(p); this.rider.actor = null; this.rider.at = null;
        if (sq) sq.fare(v, true, p, p.look);
        const i = g.peds.list.indexOf(p); if (i >= 0) g.peds.remove(i);
        const k = this.peds.indexOf(p); if (k >= 0) this.peds.splice(k, 1);
        this.car = v; this.boardT = 0;
    }
    boarded(dt) {
        const g = this.g, sq = g.people && g.people.seq, a = sq && sq.passenger;
        this.boardT += dt;
        return !a || !a.runner || a.runner.over || this.boardT > 14;
    }
    alight() { const g = this.g, sq = g.people && g.people.seq; if (sq && this.car && g.vehicles.includes(this.car)) { try { sq.fare(this.car, false); } catch (e) { /* the sequence's own business */ } } }
    cleanup() {
        for (const p of this.peds) { if (this.J && this.J.hostiles.has(p)) this.J.hostiles.remove(p); this.free(p); }
        for (const c of this.cars) this.releaseCar(c);
        if (this.fare) { const m = this.act.fareMarker; if (m && !this.act.current) { m.hidden = true; m.ring.visible = false; m.beam.visible = false; } }
    }
}

// ---------------------------------------------------------------------------------- a store robbery in progress
class Robbery extends StreetEvent {
    begin() {
        const k = this.kerbAhead(25, 60);
        if (!k) return false;
        const s = this.pave(k, 3.2);
        const clerk = this.person(s.x, s.z);
        const robber = clerk && this.person(s.x + Math.sin(s.yaw) * 1.8, s.z + Math.cos(s.yaw) * 1.8);
        if (!robber) return false;
        clerk.cower = true; robber.fair = true; robber.hp = 60;
        this.face(robber, clerk); this.face(clerk, robber);
        this.clerk = clerk; this.robber = robber; this.x = s.x; this.z = s.z;
        this.cash = usd('reward', 300 + Math.round(Math.random() * 8) * 50); this.talkT = 0.5; this.side = 0;
        this.intro = 'A shop is being held up just ahead. Stop it (E), join in (G), or walk away.';
        return true;
    }
    step(dt) {
        const r = this.robber, k = this.clerk;
        if (!this.alive(r)) { this.end('aborted'); return; }
        if (this.state === 'offer') {
            this.hold(k); this.hold(r);
            if (this.isDown(r)) { this.stopped(); return; }          // (brought down without a word)
            this.face(r, k);
            this.talkT -= dt;
            if (this.talkT <= 0 && this.dist < 70) { this.talkT = 5; this.side ^= 1; if (this.side) this.say(r, 'robber', { name: 'Robber', mood: 'angry' }); else this.say(k, 'clerk', { name: 'Shopkeeper', emo: 'scared' }); }
        } else if (this.state === 'fight') {
            this.target = r;
            if (this.isDown(r)) { this.stopped(); return; }
            if (this.t > 60) { this.J.hostiles.remove(r); this.g.peds.flee(r, this.g.playerPos().x, this.g.playerPos().z, 12); this.end('failed', { msg: 'The robber got away', rep: 1 }); }
        }
    }
    choose(n) {
        const g = this.g, r = this.robber, k = this.clerk, P = g.playerPos();
        if (n === 1) {
            this.state = 'fight'; this.t = 0; this.what = 'bring the robber down';
            this.J.hostiles.add(r, 'gun');
            this.say(r, 'gangTurn', { name: 'Robber', mood: 'angry' });
            g.ui.message('He has a gun. Bring him down.', 3);
        } else {
            this.say(r, 'robberJoin', { name: 'Robber' });
            this.say(k, 'clerkJoin', { name: 'Shopkeeper', emo: 'scared' });
            g.peds.flee(r, P.x, P.z, 12);
            const C = g.crimes;
            if (C) { try { C.report('robbery', P, { detail: 'joined a hold-up of a shop', immediate: true }); } catch (e) { /* the law's own business */ } } else if (g.police) g.police.crime('theft', P);
            this.end('joined', { pay: this.cash, rep: -10, side: 'bad', post: 'bad', big: 'ACCOMPLICE', msg: 'Your cut of the till', why: 'joined a shop robbery' });
        }
    }
    stopped() {
        this.J.hostiles.remove(this.robber); this.robber.fair = false;
        if (this.alive(this.clerk)) this.say(this.clerk, 'clerkThanks', { name: 'Shopkeeper' });
        this.end('stopped', { pay: usd('reward', 200), rep: 8, side: 'good', post: 'good', big: 'ROBBERY STOPPED', msg: 'The shopkeeper\'s thanks', why: 'stopped a shop robbery' });
    }
    ignore() { const r = this.robber; if (this.alive(r)) { this.say(r, 'robberFlee', { name: 'Robber' }); this.g.peds.flee(r, this.x, this.z, 12); } }
    solve() { const r = this.robber; if (this.state === 'fight' && this.alive(r)) this.g.peds.shoved(r, 1, 0); }
    mark(M) { const r = this.robber; if (this.state === 'fight' && this.alive(r)) M.add(r.x, r.y + 2.1, r.z, 0xff4d4d); }
}

// ---------------------------------------------------------------------------------- a crash with someone hurt
class Crash extends StreetEvent {
    begin() {
        const g = this.g, s = this.clearKerb(25, 70, 8);
        if (!s) return false;
        const car = this.carAt(PLAIN[Math.floor(Math.random() * PLAIN.length)], s.x, s.z, s.yaw + 0.5);
        car.awake = true; car.controls.handbrake = 1;
        try { setPartOpen(car, 'bonnet', 0.6); car.syncVisual(1, 0); } catch (e) { /* no bonnet */ }
        this.wreck = car;
        const px = s.x + Math.cos(s.yaw) * 2.4, pz = s.z - Math.sin(s.yaw) * 2.4;
        const p = this.person(px, pz);
        if (!p) return false;
        this.injure(p);
        this.hurt = p; this.x = p.x; this.z = p.z; this.smokeT = 0; this.talkT = 2;
        this.intro = 'A crash ahead: someone is lying in the road. Call an ambulance (E) or drive them to hospital (G).';
        this.ignoreRep = -2; this.ignoreWhy = 'went past someone hurt in a crash';
        return true;
    }
    step(dt) {
        const g = this.g, p = this.hurt, w = this.wreck;
        // smoke from under the bonnet
        this.smokeT -= dt;
        if (w && g.vehicles.includes(w) && this.smokeT <= 0 && g.carFx && this.dist < 120) { this.smokeT = 0.35; w.pointWorld(_v.set(0, 1.0, w.hl * 0.6), _d); g.carFx.puff(_d.x, _d.y, _d.z, (Math.random() - 0.5) * 0.4, 1 + Math.random() * 0.6, (Math.random() - 0.5) * 0.4, 0.25, 0.5); }
        if (this.state === 'offer' || this.state === 'wait' || this.state === 'pickup') {
            if (!this.alive(p)) { this.end('aborted'); return; }
            this.injure(p);
            this.talkT -= dt;
            if (this.talkT <= 0 && this.dist < 25) { this.talkT = 7; this.say(p, 'injured', { name: 'Injured' }); }
        }
        if (this.state === 'wait') {
            this.wait -= dt;
            if (this.wait <= 0) {
                // the ambulance pulls up, and they are taken away
                const s = this.laneNear(p);
                if (s) { const amb = this.carAt('ambulance', s.x, s.z, s.yaw, 0xf2f2f2); amb.siren = true; amb.lightsOn = true; amb.controls.handbrake = 1; }
                const i = g.peds.list.indexOf(p); if (i >= 0) g.peds.remove(i);
                this.J.say(pick(LINES.paramedic), { name: 'Paramedic', female: Math.random() < 0.5 });
                this.end('called', { rep: 4, side: 'good', post: 'good', msg: 'The paramedics take over. Thank you for calling', why: 'called an ambulance for a crash victim' });
            }
        } else if (this.state === 'pickup') {
            const v = g.mode === 'drive' ? g.vehicle : null;
            this.target = p;
            if (v && v.type === 'car' && dist2(v.group.position, p) < 9 && v.speed < 2) { this.boardStart(p); this.hurt = null; this.state = 'board'; }
            else if (this.t > 90) this.end('failed', { msg: 'Someone else called an ambulance', rep: 1 });
        } else if (this.state === 'board') {
            if (this.boarded(dt)) {
                const P = g.playerPos(), J = this.J;
                const h = (J && J.nearestSite('ambulance', P)) || this.map.callSpot(P, 300, 800);
                if (!h) { this.end('aborted'); return; }
                this.dest = { x: h.x, z: h.z }; this.state = 'ride'; this.t = 0; this.rideD = dist2(P, h);
                this.limit2 = Math.round(40 + this.rideD / 8); this.target = this.dest; this.what = 'drive them to hospital';
                this.ring(this.dest);
                g.ui.message(`To the hospital, fast but smooth: ${Math.round(this.limit2)} seconds.`, 4);
            }
        } else if (this.state === 'ride') {
            const v = g.vehicle;
            if (!v || v !== this.car) { this.away = (this.away || 0) + dt; if (this.away > 15) this.end('failed', { msg: 'You left them in the car' }); return; }
            this.away = 0;
            this.x = v.group.position.x; this.z = v.group.position.z;
            if (dist2(v.group.position, this.dest) < 12 && v.speed < 2.5) {
                this.alight();
                const left = Math.max(0, this.limit2 - this.t);
                this.end('hospital', { pay: rate('reward', 120 + left * 3), rep: left > 0 ? 8 : 4, side: 'good', post: 'good', big: 'SAVED', msg: left > 0 ? 'They made it in time. The family\'s thanks' : 'They made it, just', why: 'drove a crash victim to hospital' });
            }
        }
    }
    laneNear(p) { const g = this.g, nr = g.world.plan.nearestRoad(p.x + 6, p.z + 6, 40); return nr ? g.laneSpot(nr.edge, nr.t) : null; }
    choose(n) {
        const g = this.g;
        if (n === 1) { this.phoneCall('Emergency services', 4); this.J.say(pick(LINES.dispatcher), { name: 'Dispatcher', female: true, show: true }); this.state = 'wait'; this.wait = 12; this.what = 'wait for the ambulance'; }
        else { this.state = 'pickup'; this.t = 0; this.what = 'stop beside them: they get in'; g.ui.message(g.mode === 'drive' ? 'Stop beside them: they will get in.' : 'Get a car and stop beside them.', 4); }
    }
    prompt() { return this.state === 'pickup' ? { text: this.g.mode === 'drive' ? 'Stop beside them' : 'Get in a car and stop beside them' } : null; }
    solve() {
        const g = this.g;
        if (this.state === 'wait') this.wait = 0;
        else if (this.state === 'pickup' && this.hurt) { const p = this.hurt; this.tp(p.x + 3, p.z + 3); }
        else if (this.state === 'board') this.boardT = 99;
        else if (this.state === 'ride' && this.dest) this.tp(this.dest.x, this.dest.z);
        void g;
    }
    mark(M) { const p = this.hurt; if (p && this.alive(p) && this.state !== 'wait') M.add(p.x, p.y + 1.2, p.z, 0xff9f43); }
}

// ---------------------------------------------------------------------------------- a police chase passing by
class Chase extends StreetEvent {
    begin() {
        const g = this.g;
        if (g.mode !== 'drive' || !g.vehicle || g.vehicle.type !== 'car') return false;
        const s = this.laneAhead(55, 110);
        if (!s) return false;
        const car = this.carAt(FAST[Math.floor(Math.random() * FAST.length)], s.x, s.z, s.yaw);
        this.pur = new Pursuit(g, car, { vmax: 23, lose: 460 });
        this.patrols = new Patrols(g); this.patrols.send(car, 2);
        this.getaway = car; this.x = s.x; this.z = s.z;
        this.intro = 'A police chase is coming through! Join it (E), block the police (G), or stay out of it.';
        return true;
    }
    step(dt) {
        const g = this.g, car = this.getaway, st = this.pur.update(dt);
        this.patrols.update(dt);
        if (g.vehicles.includes(car)) { this.x = car.group.position.x; this.z = car.group.position.z; }
        this.target = car.group.position;
        if (this.state === 'offer') {
            if (st !== 'run') this.end('ignored', { msg: st === 'stopped' ? 'The police got their man' : '' });
        } else if (this.state === 'join') {
            if (st === 'stopped') {
                const p = this.pur.bail(false);
                if (p) { this.peds.push(p); p.mission = true; this.say(p, 'hitrunDriver', { name: 'Driver', emo: 'scared' }); }
                this.patrols.release();
                this.end('stopped', { pay: usd('reward', 400), rep: 6, side: 'good', post: 'good', big: 'SUSPECT STOPPED', msg: 'The police thank you', why: 'helped the police stop a getaway car' });
            } else if (st === 'lost' || this.t > 90) this.end('lost', { msg: 'The getaway car escaped', rep: 1 });
        }
    }
    canChoose(d) { return d < this.reach && this.pur.state === 'run'; }
    choose(n) {
        const g = this.g, P = g.playerPos();
        if (n === 1) { this.state = 'join'; this.t = 0; this.what = 'stop the getaway car: ram it, box it in or shoot its tyres'; g.ui.message('Stop the marked car: ram it, box it in, or shoot its tyres.', 4); }
        else {
            const C = g.crimes;
            if (C && C.setWanted) { try { C.setWanted(1, 'You got in the way of a police chase', { pos: P }); } catch (e) { g.police.crime('cop', P); } } else if (g.police) g.police.crime('cop', P);
            this.patrols.release(true);
            if (g.phone && g.phone.notify) setTimeout(() => { try { g.phone.notify({ from: 'Unknown number', text: 'Thanks for the help back there. Check your account.' }); } catch (e) { /* no phone */ } }, 9000);
            this.end('blocked', { pay: usd('reward', 350), rep: -6, side: 'bad', post: 'bad', big: 'ACCOMPLICE', msg: 'The getaway driver owes you', why: 'blocked the police in a chase' });
        }
    }
    solve() { if (this.state === 'join') this.getaway.damage = (this.getaway.damage || 0) + 2; }
    mark(M) { const q = this.getaway.group.position; if (this.pur.state === 'run') M.add(q.x, q.y + 1.7, q.z, this.state === 'join' ? 0xff3d3d : 0x3a7bff); }
    cleanup() { if (this.pur && this.pur.state === 'run') this.pur.release(); if (this.patrols) this.patrols.release(true); super.cleanup(); }
}

// ---------------------------------------------------------------------------------- a street race forming at the lights
class Race extends StreetEvent {
    begin() {
        const g = this.g;
        if (g.mode !== 'drive' || !g.vehicle || g.vehicle.type !== 'car') return false;
        const s = this.laneAhead(12, 26);
        if (!s) return false;
        const car = this.carAt(FAST[Math.floor(Math.random() * FAST.length)], s.x, s.z, s.yaw, [0xff2a6d, 0x05d9e8, 0xf9c80e, 0x7cff00][Math.floor(Math.random() * 4)]);
        car.hasDriver = true; car.awake = true; car.controls.brake = 1; car.lightsOn = true;
        this.racer = car; this.x = s.x; this.z = s.z;
        const B = usd('reward', 50);
        this.bet = Math.max(B, Math.min(usd('reward', 500), Math.floor((g.money || 0) * 0.1 / B) * B || usd('reward', 200)));
        this.has2 = true; this.revT = 0.3;
        this.intro = `A driver pulls up and revs at you: a street race for $${this.bet}. E to race, G to wave them off.`;
        return true;
    }
    offer() { return `E: race for $${this.bet} (G: wave them off)`; }
    step(dt) {
        const g = this.g, car = this.racer;
        if (!g.vehicles.includes(car)) { this.end('aborted'); return; }
        this.x = car.group.position.x; this.z = car.group.position.z;
        if (this.state === 'offer') {
            this.revT -= dt;
            if (this.revT <= 0 && this.dist < 40) { this.revT = 6; this.J.say(pick(LINES.racer), { name: 'Racer', at: car.group.position }); if (g.audio && g.audio.horn) { try { g.audio.horn(car); } catch (e) { /* no horn */ } } }
        } else if (this.state === 'race') {
            if (this.drv) this.drv.update(dt);
            const P = g.playerPos();
            this.target = this.goal;
            if (dist2(P, this.goal) < 14) {
                if (this.t <= this.eta) { this.J.say(pick(LINES.racerLose), { name: 'Racer', at: P }); this.end('won', { pay: this.bet, rep: -1, post: 'wild', big: 'YOU WIN', msg: 'Race won', why: 'won a street race' }); }
                else { this.J.say(pick(LINES.racerWin), { name: 'Racer', at: P }); this.end('lost', { cost: this.bet, rep: -1, big: 'BEATEN', msg: 'The racer got there first', why: 'lost a street race' }); }
            } else if (this.t > this.eta + 40) this.end('lost', { cost: this.bet, msg: 'You never made it to the finish', rep: -1 });
        }
    }
    choose(n) {
        const g = this.g, P = g.playerPos();
        if (n === 1) {
            if ((g.money || 0) < this.bet) { g.ui.message(`You need $${this.bet} to race`, 3); return; }
            const s = this.map.callSpot(P, 500, 850);
            if (!s) { this.end('aborted'); return; }
            this.goal = { x: s.x, z: s.z }; this.eta = dist2(P, s) / 19 + 3;
            this.state = 'race'; this.t = 0; this.what = `beat the racer to the finish (${Math.round(dist2(P, s))} m)`;
            this.ring(this.goal);
            this.racer.controls.brake = 0;
            this.drv = new Driver(g, this.racer, { mode: 'cruise', vmax: 30 });
            g.ui.big('GO!', 1.5);
            g.ui.message(`To the yellow ring before the racer: ${Math.round(this.eta)} seconds to beat.`, 4);
        } else {
            this.J.say(pick(LINES.racerDecline), { name: 'Racer', at: this.racer.group.position });
            this.end('declined', { msg: 'The racer burns off without you' });
        }
    }
    solve() { if (this.state === 'race' && this.goal) this.tp(this.goal.x, this.goal.z); }
    mark(M) { if (this.state === 'offer') { const q = this.racer.group.position; M.add(q.x, q.y + 1.7, q.z, 0xc56bff); } }
    cleanup() { if (this.drv) this.drv.stop(); if (this.racer) this.racer.hasDriver = false; super.cleanup(); }
}

// ---------------------------------------------------------------------------------- someone flagging down a ride
class Ride extends StreetEvent {
    begin() {
        const g = this.g;
        if (g.mode !== 'drive' || !g.vehicle || g.vehicle.type !== 'car') return false;
        const k = this.kerbAhead(35, 80);
        if (!k) return false;
        const s = this.pave(k, 2);
        const p = this.person(s.x, s.z);
        if (!p) return false;
        p.wave = 1;
        this.p = p; this.x = p.x; this.z = p.z; this.talkT = 1;
        this.intro = 'Someone at the kerb is waving for a ride. Stop beside them: E to offer the ride, G to drive off.';
        return true;
    }
    canChoose(d) { const v = this.g.vehicle; return d < this.reach && this.g.mode === 'drive' && v && v.speed < 3; }
    step(dt) {
        const g = this.g, p = this.p;
        if (this.state === 'offer') {
            if (!this.alive(p)) { this.end('aborted'); return; }
            this.hold(p); p.wave = 1; this.face(p, g.playerPos());
            this.talkT -= dt;
            if (this.talkT <= 0 && this.dist < 30) { this.talkT = 8; this.say(p, 'rider', { name: 'Stranger' }); }
        } else if (this.state === 'board') {
            if (this.boarded(dt)) {
                const vp = g.vehicle ? g.vehicle.group.position : g.playerPos();
                const s = this.map.callSpot(vp, 500, 1300);
                if (!s) { this.end('aborted'); return; }
                this.dest = { x: s.x, z: s.z }; this.rideD = dist2(vp, s); this.limit2 = Math.round(40 + this.rideD / 9);
                this.state = 'ride'; this.t = 0; this.target = this.dest; this.what = 'drop them off'; this.talkT = 6; this.line = 0;
                this.ring(this.dest);
                this.J.say(`${g.world.districtName(s.x, s.z)}, please. ${Math.round(this.limit2)} seconds and there's a tip in it.`, { ...this.rider, name: 'Passenger', secs: 4.5 });
            }
        } else if (this.state === 'ride') {
            const v = g.vehicle;
            if (!v || v !== this.car) { this.away = (this.away || 0) + dt; if (this.away > 15) this.end('failed', { msg: 'Your passenger got out, fed up' }); return; }
            this.away = 0;
            this.x = v.group.position.x; this.z = v.group.position.z;
            this.talkT -= dt;
            if (this.talkT <= 0 && this.line < 3) { this.talkT = 11; this.line++; this.J.say(pick(LINES.riderTalk), { ...this.rider, name: 'Passenger' }); }
            if (dist2(v.group.position, this.dest) < 10 && v.speed < 2.5) {
                this.alight();
                const left = Math.max(0, this.limit2 - this.t);
                this.J.say(pick(LINES.riderThanks), { ...this.rider, name: 'Passenger' });
                this.end('driven', { pay: rate('reward', 30 + this.rideD * 0.05 + left * 1.5), rep: 3, side: 'good', post: 'good', msg: left > 0 ? 'Fare and a tip' : 'Fare, no tip: too slow', why: 'gave a stranger a ride' });
            } else if (this.t > this.limit2 + 60) this.end('failed', { msg: 'Your passenger got out and walked' });
        }
    }
    choose(n) {
        if (n === 1) { this.p.wave = 0; this.boardStart(this.p); this.p = null; this.state = 'board'; }
        else { this.say(this.p, 'riderRefused', { name: 'Stranger', mood: 'angry' }); this.end('refused', { msg: 'You drove off' }); }
    }
    solve() { if (this.state === 'board') this.boardT = 99; else if (this.state === 'ride' && this.dest) this.tp(this.dest.x, this.dest.z); }
    mark(M) { const p = this.p; if (p && this.alive(p)) M.add(p.x, p.y + 2.1, p.z, 0x9ef0ff); }
}

// ---------------------------------------------------------------------------------- a bag snatch
class Snatch extends StreetEvent {
    begin() {
        const g = this.g;
        if (g.mode !== 'foot') return false;
        const k = this.kerbAhead(14, 34);
        if (!k) return false;
        const s = this.pave(k, 3);
        const victim = this.person(s.x, s.z), thief = victim && this.person(s.x + 1.2, s.z + 0.8);
        if (!thief) return false;
        thief.fair = true; thief.hp = 45;
        g.peds.flee(thief, g.playerPos().x, g.playerPos().z, 14);
        this.victim = victim; this.thief = thief; this.x = thief.x; this.z = thief.z;
        this.cash = usd('reward', 80 + Math.round(Math.random() * 17) * 10); this.grab = 0; this.shoutT = 0.3;
        this.bagL = [{ x: 0, y: 0, z: 0, n: 1, s: 0.55, gone: true }];
        this.intro = 'A thief just grabbed someone\'s bag! Run them down, then give it back or keep it.';
        return true;
    }
    canChoose() { return false; }
    step(dt) {
        const g = this.g, P = g.playerPos(), th = this.thief, v = this.victim, foot = g.mode === 'foot', peds = g.peds;
        if (this.alive(v) && this.state !== 'over') {
            this.hold(v);
            this.shoutT -= dt;
            if (this.shoutT <= 0 && this.state === 'offer') { this.shoutT = 6; this.say(v, 'victim', { name: 'Victim', emo: 'scared' }); }
        }
        if (this.state === 'offer') {
            if (!this.alive(th)) { this.end('aborted'); return; }
            this.x = th.x; this.z = th.z; this.target = th;
            if (this.isDown(th)) {
                const b = this.bagL[0]; b.x = th.x + 0.6; b.z = th.z + 0.4; b.y = g.world.groundAt(b.x, b.z, th.y + 1); b.gone = false;
                this.J.drawSacks(this.bagL);
                this.say(th, 'snatcherCaught', { name: 'Thief' });
                th.fair = false;
                this.state = 'ground'; this.t = 0; this.target = b; this.what = 'pick up the bag';
                return;
            }
            const d = dist2(P, th);
            if (foot && d < 1.5) { this.grab += dt; if (this.grab > 0.25) { const dx = th.x - P.x, dz = th.z - P.z, l = Math.hypot(dx, dz) || 1; peds.shoved(th, dx / l, dz / l); } } else this.grab = 0;
            if (th.mode !== 'flee' && !this.isDown(th)) peds.flee(th, P.x, P.z, 12);
        } else if (this.state === 'ground') {
            const b = this.bagL[0];
            this.x = b.x; this.z = b.z;
            if (foot && dist2(P, b) < 1.8) {
                b.gone = true; this.J.drawSacks(null);
                this.state = 'held'; this.t = 0; this.target = this.alive(v) ? v : { x: this.x, z: this.z }; this.what = 'give the bag back, or keep it';
                g.ui.message(`$${this.cash} in the bag. Take it back to its owner (E there), or keep it (G).`, 5);
            } else if (this.t > 60) this.end('ignored', { msg: 'Someone else picked the bag up' });
        } else if (this.state === 'held') {
            this.x = P.x; this.z = P.z;
            if (this.alive(v) && dist2(P, v) > 140) this.keep();
        }
    }
    prompt() {
        if (this.state !== 'held') return null;
        const near = this.alive(this.victim) && dist2(this.g.playerPos(), this.victim) < 3.5;
        return near ? { text: 'E: give the bag back (G: keep it)', e: () => this.choose(1), g: () => this.choose(2) } : { text: 'G: keep the bag', key: 'act2', g: () => this.choose(2) };
    }
    choose(n) { if (this.state !== 'held') return; if (n === 1) this.giveBack(); else this.keep(); }
    giveBack() {
        if (this.alive(this.victim)) this.say(this.victim, 'victimThanks', { name: 'Owner' });
        this.end('returned', { pay: usd('reward', 60), rep: 5, side: 'good', post: 'good', big: 'BAG RETURNED', msg: 'A reward from its owner', why: 'caught a bag snatcher' });
    }
    keep() {
        const g = this.g, C = g.crimes, P = g.playerPos();
        if (C) { try { C.report('pickpocket', P, { detail: 'kept a stolen bag' }); } catch (e) { /* the law's own business */ } }
        this.end('kept', { pay: this.cash, rep: -5, side: 'bad', post: 'bad', msg: 'You kept the bag', why: 'kept a stolen bag' });
    }
    // the tests: the thief knocked down, the bag picked up, the player beside its owner
    solve() {
        const g = this.g, th = this.thief;
        if (this.state === 'offer' && this.alive(th)) g.peds.shoved(th, 1, 0);
        else if (this.state === 'ground') this.tp(this.bagL[0].x, this.bagL[0].z);
        else if (this.state === 'held' && this.alive(this.victim)) this.tp(this.victim.x + 1, this.victim.z);
    }
    mark(M) { const th = this.thief; if (this.state === 'offer' && this.alive(th)) M.add(th.x, th.y + 2.1, th.z, 0xff6b81); else if (this.state === 'ground') { const b = this.bagL[0]; M.add(b.x, b.y + 1, b.z, 0xffd23a); } }
    cleanup() { this.bagL[0].gone = true; if (this.J && !this.act.current) this.J.drawSacks(null); super.cleanup(); }
}

// ---------------------------------------------------------------------------------- a car broken down
class Breakdown extends StreetEvent {
    begin() {
        const g = this.g;
        if (g.mode !== 'drive' || !g.vehicle || g.vehicle.type !== 'car') return false;
        const s = this.clearKerb(40, 90, 9);
        if (!s) return false;
        const car = this.carAt(PLAIN[Math.floor(Math.random() * PLAIN.length)], s.x, s.z, s.yaw);
        car.awake = true; car.controls.handbrake = 1;
        try { setPartOpen(car, 'bonnet', 0.85); car.syncVisual(1, 0); } catch (e) { /* no bonnet */ }
        this.bd = car;
        const p = this.person(s.x - Math.cos(s.yaw) * 2.6, s.z + Math.sin(s.yaw) * 2.6);
        if (!p) return false;
        p.wave = 1; this.owner = p; this.x = s.x; this.z = s.z; this.talkT = 1;
        _d.set(0, 0, 1).applyQuaternion(car.group.quaternion);
        this.goal = { x: s.x + _d.x * 45, z: s.z + _d.z * 45 };
        this.intro = 'A car has broken down ahead and the driver is waving. Help push it (E) or rob the driver (G).';
        return true;
    }
    step(dt) {
        const g = this.g, bd = this.bd, o = this.owner;
        if (!g.vehicles.includes(bd)) { this.end('aborted'); return; }
        if (this.state === 'offer') {
            this.hold(o); if (o) { o.wave = 1; this.face(o, g.playerPos()); }
            this.talkT -= dt;
            if (this.talkT <= 0 && this.dist < 30) { this.talkT = 8; this.say(o, 'stranded', { name: 'Driver' }); }
        } else if (this.state === 'push') {
            bd.controls.handbrake = 0; bd.controls.brake = 0; bd.controls.throttle = 0; bd.wokeAt = g.realTime; bd.awake = true;
            this.x = bd.group.position.x; this.z = bd.group.position.z;
            if (dist2(bd.group.position, this.goal) < 8) {
                bd.controls.handbrake = 1;
                if (this.alive(o)) this.say(o, 'strandedThanks', { name: 'Driver' });
                this.end('pushed', { pay: usd('reward', 80), rep: 4, side: 'good', post: 'good', big: 'THANKS', msg: 'The driver\'s thanks', why: 'pushed a broken-down car off the road' });
            } else if (this.t > 120) this.end('failed', { msg: 'They called a tow truck in the end', rep: 1 });
        }
    }
    choose(n) {
        const g = this.g, o = this.owner;
        if (n === 1) {
            const bd = this.bd;
            this.state = 'push'; this.t = 0; this.target = this.goal; this.what = 'push the car to the yellow ring';
            bd.awake = true; bd.npcBrake = false; bd.controls.handbrake = 0; bd.controls.brake = 0;
            try { setPartOpen(bd, 'bonnet', 0); } catch (e) { /* no bonnet */ }
            if (o) o.wave = 0;
            this.ring(this.goal);
            g.ui.message('Push the car with yours to the yellow ring ahead. Gently.', 4);
        } else {
            const cash = usd('reward', 100 + Math.round(Math.random() * 15) * 10), C = g.crimes, P = g.playerPos();
            if (this.alive(o)) { this.say(o, 'strandedRobbed', { name: 'Driver', emo: 'scared' }); o.wave = 0; }
            if (C) { try { C.report('mugging', P, { detail: 'robbed a stranded driver', victim: this.alive(o) ? o : undefined }); } catch (e) { /* the law's own business */ } }
            if (this.alive(o)) { o.mission = false; g.peds.flee(o, P.x, P.z, 10); }
            this.end('robbed', { pay: cash, rep: -6, side: 'bad', post: 'bad', msg: 'The driver\'s wallet', why: 'robbed a stranded driver' });
        }
    }
    solve() { if (this.state === 'push') { const bd = this.bd; bd.place(this.goal.x, this.g.world.groundAt(this.goal.x, this.goal.z), this.goal.z, Math.atan2(_d.set(0, 0, 1).applyQuaternion(bd.group.quaternion).x, _d.z)); } }
    mark(M) { const q = this.bd.group.position; if (this.state === 'offer') M.add(q.x, q.y + 1.6, q.z, 0xffa94d); }
    cleanup() { const bd = this.bd; if (bd) { bd.npcBrake = true; } super.cleanup(); }
}

// ---------------------------------------------------------------------------------- a gang fight
class Gang extends StreetEvent {
    begin() {
        const k = this.kerbAhead(28, 70);
        if (!k) return false;
        const s = this.pave(k, 3.4);
        const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), lx = fz, lz = -fx;
        const spots = [[-1.1, -0.6], [-1.1, 0.7], [1.1, -0.5], [1.1, 0.6]];
        this.crew = [];
        for (const [a, b] of spots) {
            const p = this.person(s.x + fx * a + lx * b, s.z + fz * a + lz * b);
            if (!p) return false;
            p.fighting = true; p.fair = false; p.hp = 50; p.cur = 0;
            this.crew.push(p);
        }
        for (let i = 0; i < 4; i++) this.face(this.crew[i], this.crew[i < 2 ? 2 + i : i - 2]);
        this.x = s.x; this.z = s.z; this.hitT = 0.4; this.turn = 0; this.shoutT = 1;
        this.intro = 'Two crews are squaring up on the corner. Call the police (E) or wade in (G).';
        return true;
    }
    step(dt) {
        const g = this.g, crew = this.crew;
        if (this.state === 'offer' || this.state === 'wait') {
            if (crew.some((p) => !this.alive(p))) { this.end('aborted'); return; }
            for (let i = 0; i < 4; i++) { this.hold(crew[i]); if (crew[i].mode === 'idle') this.face(crew[i], crew[i < 2 ? 2 + i : i - 2]); }
            this.hitT -= dt;
            if (this.hitT <= 0) {
                this.hitT = 0.5 + Math.random() * 0.5; this.turn = (this.turn + 1) % 4;
                if (g.people && g.people.gesture) g.people.gesture(crew[this.turn], 'jab', 0.4);
                if (this.dist < 30 && g.weapons && g.weapons.sound && g.weapons.sound.punch) g.weapons.sound.punch();
            }
            this.shoutT -= dt;
            if (this.shoutT <= 0 && this.dist < 50) { this.shoutT = 4.5; this.say(crew[this.turn], 'gang', { name: 'Crew', mood: 'angry', emo: 'angry' }); }
        }
        if (this.state === 'wait') {
            this.wait -= dt;
            if (this.wait <= 0) {
                const nr = g.world.plan.nearestRoad(this.x + 8, this.z + 8, 40);
                if (nr) { const s = g.laneSpot(nr.edge, nr.t); const pc = this.carAt('police', s.x, s.z, s.yaw, 0x111111); pc.siren = true; pc.lightsOn = true; pc.policeCar = true; pc.controls.handbrake = 1; }
                const P = g.playerPos();
                for (const p of crew) if (this.alive(p)) { p.fighting = false; p.mission = false; g.peds.flee(p, this.x, this.z, 10); void P; }
                this.end('called', { rep: 3, side: 'good', post: 'good', msg: 'A patrol car pulls up and they scatter', why: 'called the police on a gang fight' });
            }
        } else if (this.state === 'brawl') {
            this.target = crew.find((p) => this.alive(p) && !this.isDown(p)) || this;
            if (g.weapons && (g.weapons.down || g.weapons.health <= 0)) { this.end('beaten', { msg: 'They left you on the pavement', rep: 1 }); return; }
            if (crew.every((p) => !this.alive(p) || this.isDown(p))) { this.end('won', { pay: usd('reward', 120), rep: -4, post: 'bad', big: 'LAST ONE STANDING', msg: 'What fell out of their pockets', why: 'beat up a street crew' }); return; }
            if (this.t > 90) { this.J.hostiles.clear(true); this.end('failed', { msg: 'They ran for it' }); }
        }
    }
    choose(n) {
        const g = this.g;
        if (n === 1) { this.phoneCall('Police', 3); this.J.say('Police, what is your emergency? ... A car is on its way.', { name: 'Dispatcher', female: Math.random() < 0.5 }); this.state = 'wait'; this.wait = 8; this.what = 'the police are coming'; return; }
        // a feared player: they know the face, and back off
        if (this.S.tier === 'feared') {
            this.say(this.crew[0], 'gangBackOff', { name: 'Crew', emo: 'scared' });
            for (const p of this.crew) if (this.alive(p)) { p.fighting = false; p.mission = false; g.peds.flee(p, g.playerPos().x, g.playerPos().z, 10); }
            this.end('backed', { rep: -2, big: 'RESPECT', msg: 'They know who you are: they back off', why: 'made a gang back off' });
            return;
        }
        this.say(this.crew[0], 'gangTurn', { name: 'Crew', mood: 'angry', emo: 'angry' });
        // (a hero gets the whole lot at once; anyone else the two nearest, the others run)
        const P = g.playerPos(), order = this.crew.slice().sort((a, b) => dist2(a, P) - dist2(b, P));
        const n2 = this.S.tier === 'hero' ? 4 : 2;
        order.forEach((p, i) => { if (i < n2) this.J.hostiles.add(p, i === 0 ? 'bat' : 'fist'); else { p.fighting = false; p.mission = false; g.peds.flee(p, P.x, P.z, 10); } });
        this.crew = order.slice(0, n2);
        this.state = 'brawl'; this.t = 0; this.what = 'knock them all down';
    }
    solve() {
        const g = this.g;
        if (this.state === 'wait') this.wait = 0;
        else if (this.state === 'brawl') for (const p of this.crew) if (this.alive(p)) g.peds.shoved(p, 1, 0);
    }
    mark(M) { if (this.state === 'brawl') for (const p of this.crew) if (this.alive(p) && !this.isDown(p)) M.add(p.x, p.y + 2.1, p.z, 0xff3d3d); }
}

// ---------------------------------------------------------------------------------- a lost tourist
class Tourist extends StreetEvent {
    begin() {
        const g = this.g;
        if (g.mode !== 'foot') return false;
        const k = this.kerbAhead(10, 30);
        if (!k) return false;
        const s = this.pave(k, 3);
        const p = this.person(s.x, s.z);
        if (!p) return false;
        p.wave = 1; this.p = p; this.x = p.x; this.z = p.z; this.talkT = 0.5;
        this.intro = 'A tourist is waving at you, looking lost. Walk up: help them (E) or send them the wrong way (G).';
        return true;
    }
    step(dt) {
        const g = this.g, p = this.p;
        if (!this.alive(p)) { this.end('aborted'); return; }
        this.hold(p); this.face(p, g.playerPos());
        this.talkT -= dt;
        if (this.talkT <= 0 && this.dist < 14) { this.talkT = 8; this.say(p, 'tourist', { name: 'Tourist' }); }
    }
    choose(n) {
        const p = this.p;
        p.wave = 0;
        if (n === 1) { this.say(p, 'touristThanks', { name: 'Tourist' }); this.end('helped', { pay: usd('reward', 20), rep: 2, side: 'good', post: 'good', msg: 'A tip from a grateful tourist', why: 'helped a lost tourist' }); }
        else { this.say(p, 'touristPrank', { name: 'Tourist' }); this.end('pranked', { rep: -2, side: 'bad', post: 'bad', postText: 'A local in {place} sent us the wrong way on purpose. Some welcome.', msg: 'You sent them off the wrong way', why: 'sent a tourist the wrong way' }); }
        if (this.alive(p)) { p.mission = false; p.mode = 'walk'; }
    }
    mark(M) { const p = this.p; if (this.alive(p) && this.state === 'offer') M.add(p.x, p.y + 2.1, p.z, 0x7bed9f); }
}

// ---------------------------------------------------------------------------------- a hit-and-run
class HitRun extends StreetEvent {
    begin() {
        const g = this.g;
        const s = this.laneAhead(35, 80);
        if (!s) return false;
        const car = this.carAt(PLAIN[Math.floor(Math.random() * PLAIN.length)], s.x, s.z, s.yaw);
        const p = this.person(s.x - Math.sin(s.yaw) * 4 + Math.cos(s.yaw) * 2.5, s.z - Math.cos(s.yaw) * 4 - Math.sin(s.yaw) * 2.5);
        if (!p) return false;
        this.injure(p);
        this.pur = new Pursuit(g, car, { vmax: 22, lose: 420, threat: null });
        this.runner = car; this.hurt = p; this.x = p.x; this.z = p.z; this.talkT = 2;
        this.intro = 'Hit and run! A car just knocked someone down and is speeding off. Chase it (E) or help the victim (G).';
        this.ignoreRep = -1; this.ignoreWhy = 'went past the victim of a hit-and-run';
        return true;
    }
    step(dt) {
        const g = this.g, st = this.pur.update(dt), p = this.hurt;
        if (this.state !== 'chase' && this.alive(p)) { this.injure(p); this.talkT -= dt; if (this.talkT <= 0 && this.dist < 25) { this.talkT = 7; this.say(p, 'hitrunVictim', { name: 'Victim' }); } }
        if (this.state === 'chase') {
            this.target = this.runner.group.position;
            if (st === 'stopped') {
                const d = this.pur.bail(false);
                if (d) { this.peds.push(d); d.mission = true; this.say(d, 'hitrunDriver', { name: 'Driver', emo: 'scared' }); }
                this.end('caught', { pay: usd('reward', 300), rep: 6, side: 'good', post: 'good', big: 'DRIVER CAUGHT', msg: 'A reward from the police', why: 'caught a hit-and-run driver' });
            } else if (st === 'lost' || this.t > 90) this.end('lost', { msg: 'The driver got away', rep: 1 });
        } else if (this.state === 'wait') {
            this.wait -= dt;
            if (this.wait <= 0) {
                const i = this.alive(p) ? g.peds.list.indexOf(p) : -1; if (i >= 0) g.peds.remove(i);
                this.J.say(pick(LINES.paramedic), { name: 'Paramedic' });
                this.end('helped', { rep: 4, side: 'good', post: 'good', msg: 'The paramedics take the victim away', why: 'stayed with a hit-and-run victim' });
            }
        }
    }
    choose(n) {
        if (n === 1) { this.state = 'chase'; this.t = 0; this.what = 'stop the car: ram it, box it in or shoot its tyres'; this.g.ui.message('Stop the marked car: ram it, box it in, or shoot its tyres.', 4); }
        else { this.pur.release(); this.phoneCall('Emergency services', 4); this.J.say(pick(LINES.dispatcher), { name: 'Dispatcher', female: true }); this.state = 'wait'; this.wait = 10; this.what = 'wait with the victim'; }
    }
    solve() { if (this.state === 'chase') this.runner.damage = (this.runner.damage || 0) + 2; else if (this.state === 'wait') this.wait = 0; }
    mark(M) { const q = this.runner.group.position; if (this.state === 'chase' && this.pur.state === 'run') M.add(q.x, q.y + 1.7, q.z, 0xffd23a); else if (this.state === 'offer' && this.alive(this.hurt)) M.add(this.hurt.x, this.hurt.y + 1.2, this.hurt.z, 0xffd23a); }
    cleanup() { if (this.pur && this.pur.state === 'run') this.pur.release(); super.cleanup(); }
}

// ---------------------------------------------------------------------------------- an armoured van robbed by others
class Armored extends StreetEvent {
    begin() {
        const g = this.g;
        const s = this.clearKerb(30, 80, 8);
        if (!s) return false;
        const van = this.carAt('boxtruck', s.x, s.z, s.yaw, 0x8e949a);
        van.awake = true; van.controls.handbrake = 1; van.lightsOn = true;
        this.van = van;
        const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), lx = fz, lz = -fx, back = (van.hl || 3.3) + 1.2;
        const bx = s.x - fx * back, bz = s.z - fz * back;
        const guard = this.person(s.x + lx * 2.2, s.z + lz * 2.2);
        const r1 = guard && this.person(bx + lx * 0.9, bz + lz * 0.9), r2 = r1 && this.person(bx - lx * 0.9, bz - lz * 0.9);
        if (!r2) { this.why = 'no people'; return false; }
        this.injure(guard);
        for (const r of [r1, r2]) { r.fair = true; r.hp = 60; this.face(r, s); }
        this.guard = guard; this.robbers = [r1, r2];
        this.bagL = [{ x: bx - fx * 0.8, y: g.world.groundAt(bx, bz), z: bz - fz * 0.8, n: 3, s: 0.8, gone: false }];
        this.J.drawSacks(this.bagL);
        this.x = bx; this.z = bz; this.talkT = 0.5;
        this.cash = usd('reward', 1500 + Math.round(Math.random() * 10) * 100);
        this.intro = 'An armoured van is being robbed! Stop the robbers (E) or grab the cash yourself (G).';
        return true;
    }
    step(dt) {
        const g = this.g, R = this.robbers, P = g.playerPos();
        if (this.alive(this.guard)) this.injure(this.guard);
        if (this.state === 'offer') {
            for (const r of R) this.hold(r);
            if (R.every((r) => this.isDown(r))) { this.stopped(); return; }
            this.talkT -= dt;
            if (this.talkT <= 0 && this.dist < 60) { this.talkT = 5; this.say(R[Math.floor(Math.random() * 2)], 'vanRobber', { name: 'Robber', mood: 'angry' }); }
            this.J.drawSacks(this.bagL);
        } else if (this.state === 'fight') {
            this.target = R.find((r) => this.alive(r) && !this.isDown(r)) || this;
            if (R.every((r) => !this.alive(r) || this.isDown(r))) { this.stopped(); return; }
            if (this.t > 75) { this.J.hostiles.clear(true); this.end('failed', { msg: 'The robbers got away with it', rep: 1 }); }
        } else if (this.state === 'grab') {
            const b = this.bagL[0];
            this.target = b;
            this.J.drawSacks(this.bagL);
            if (g.mode === 'foot' && dist2(P, b) < 1.9) {
                b.gone = true; this.J.drawSacks(null);
                const C = g.crimes;
                if (C) { try { C.report('robbery', P, { detail: 'took the cash from an armoured van', immediate: true }); } catch (e) { /* the law's own business */ } }
                this.end('grabbed', { pay: this.cash, rep: -10, side: 'bad', post: 'bad', big: 'CASH GRABBED', msg: 'The van\'s cash', why: 'grabbed the cash from an armoured van' });
            } else if (this.t > 60) { this.J.hostiles.clear(true); this.end('failed', { msg: 'The robbers drove off with the cash' }); }
        }
    }
    choose(n) {
        const R = this.robbers;
        for (const r of R) if (this.alive(r)) this.J.hostiles.add(r, 'gun');
        if (n === 1) { this.state = 'fight'; this.t = 0; this.what = 'bring both robbers down'; this.say(R[0], 'gangTurn', { name: 'Robber', mood: 'angry', emo: 'angry' }); }
        else { this.state = 'grab'; this.t = 0; this.what = 'grab the cash bags (on foot)'; this.say(R[0], 'vanGrab', { name: 'Robber', mood: 'angry', emo: 'angry' }); this.g.ui.message('Grab the bags behind the van: on foot.', 3); }
    }
    stopped() {
        this.J.hostiles.clear(false);
        this.bagL[0].gone = true; this.J.drawSacks(null);
        this.end('stopped', { pay: usd('reward', 600), rep: 10, side: 'good', post: 'good', big: 'ROBBERY FOILED', msg: 'A reward from the security firm', why: 'stopped an armoured van robbery' });
    }
    solve() {
        const g = this.g;
        if (this.state === 'fight') for (const r of this.robbers) if (this.alive(r)) g.peds.shoved(r, 1, 0);
        if (this.state === 'grab') { const b = this.bagL[0]; this.tp(b.x, b.z); }
    }
    mark(M) { if (this.state === 'fight') for (const r of this.robbers) if (this.alive(r) && !this.isDown(r)) M.add(r.x, r.y + 2.1, r.z, 0xff4757); if (this.state === 'grab' && !this.bagL[0].gone) { const b = this.bagL[0]; M.add(b.x, b.y + 1, b.z, 0xffd23a); } }
    ignore() { const P = this.g.playerPos(); for (const r of this.robbers) if (this.alive(r)) { r.mission = false; this.g.peds.flee(r, P.x, P.z, 10); } }
    cleanup() { if (this.bagL) this.bagL[0].gone = true; if (this.J && !this.act.current) this.J.drawSacks(null); super.cleanup(); }
}

// ---------------------------------------------------------------------------------- an alligator on the road (the Everglades)
class Gator extends StreetEvent {
    begin() {
        const g = this.g, A = g.animals;
        if (!A || !A.spawn) return false;
        const s = g.mode === 'drive' ? this.laneAhead(30, 70) : this.kerbAhead(15, 40);
        if (!s) return false;
        const a = A.spawn('alligator', s.x, s.z, { role: 'wild', r: 3, yaw: (s.yaw || 0) + Math.PI / 2 });
        if (!a) return false;
        this.a = a; this.x = s.x; this.z = s.z; this.yaw = s.yaw || 0;
        this.intro = 'An alligator is lying across the road! Move it along (E) or risk a selfie with it (G).';
        return true;
    }
    gone() { const a = this.a; return !a || a.dead || !this.g.animals.list.includes(a); }
    step(dt) {
        if (this.gone()) { this.end(this.state === 'shoo' ? 'moved' : 'aborted', this.state === 'shoo' ? { rep: 2, side: 'good', post: 'wild' } : {}); return; }
        const a = this.a;
        this.x = a.x; this.z = a.z;
        if (this.state === 'shoo') {
            const moved = Math.hypot(a.x - this.from.x, a.z - this.from.z);
            if (moved > 6 || this.t > 8) { this.J.say(pick(LINES.ranger), { name: 'Park ranger' }); this.end('moved', { rep: 2, side: 'good', post: 'wild', msg: 'It slides back into the water. A passing ranger nods', why: 'moved an alligator off the road' }); }
        }
    }
    choose(n) {
        const g = this.g, a = this.a;
        if (n === 1) {
            // its home moved off the road, towards the side it faces: it walks there
            const lx = Math.cos(this.yaw), lz = -Math.sin(this.yaw), hm = a.group && a.group.home;
            if (hm) { hm.x = a.x + lx * 26; hm.z = a.z + lz * 26; hm.r = 4; }
            if (a.group) { a.group.tx = a.x + lx * 26; a.group.tz = a.z + lz * 26; }
            if (g.animals.noise) g.animals.noise(a.x, a.z, 10, 'horn');
            this.from = { x: a.x, z: a.z }; this.state = 'shoo'; this.t = 0; this.what = 'it is moving off';
        } else {
            const SO = g.social;
            if (SO && SO.post) { try { SO.post({ text: 'Me and my new neighbour. Do not try this at home.', kind: 'photo' }); } catch (e) { /* the feed's own business */ } }
            const bitten = Math.random() < 0.35;
            if (bitten && g.weapons && g.weapons.damagePlayer) { try { g.weapons.damagePlayer(12, a.x, a.z); } catch (e) { /* no damage */ } }
            this.end('selfie', { msg: bitten ? 'It snapped at you! The selfie was worth it, the followers say' : 'Selfie with a gator: posted', why: 'took a selfie with an alligator' });
        }
    }
    solve() { if (this.state === 'shoo') this.t = 99; }
    mark(M) { const a = this.a; if (!this.gone() && this.state === 'offer') M.add(a.x, (a.y || 0) + 1.2, a.z, 0xa3cb38); }
}

// ---------------------------------------------------------------------------------- a boat in trouble (the Keys)
class BoatTrouble extends StreetEvent {
    begin() {
        const g = this.g, F = g.fleet, P = g.playerPos();
        if (!F || !F.findWater) return false;
        const f = this.facing();
        const w = F.findWater(P.x + f.x * 50, P.z + f.z * 50);
        if (!w || dist2(w, P) < 25 || dist2(w, P) > 160) return false;
        const b = new Boat(g.world, 1);
        b.place(w.x, g.world.groundAt(w.x, w.z), w.z, Math.random() * 6.28);
        b.awake = false; b.mission = true; b.rental = false;
        g.scene.add(b.group); g.vehicles.push(b); b.syncVisual(1, 0);
        this.boat = b; this.x = w.x; this.z = w.z; this.talkT = 0.5;
        this.intro = 'A boat is drifting off the shore with someone waving. Call the coast guard (E) or go out to them (G).';
        return true;
    }
    step(dt) {
        const g = this.g;
        if (!g.vehicles.includes(this.boat)) { this.end('aborted'); return; }
        this.talkT -= dt;
        if (this.talkT <= 0 && this.dist < 90 && this.state !== 'wait') { this.talkT = 8; this.J.say(pick(LINES.boater), { name: 'Boater', at: this.boat.group.position }); }
        if (this.state === 'wait') {
            this.wait -= dt;
            if (this.wait <= 0) this.end('called', { rep: 3, side: 'good', post: 'good', msg: 'A coast guard launch tows them in', why: 'called the coast guard for a boat in trouble' });
        } else if (this.state === 'reach') {
            this.target = this.boat.group.position;
            if (this.dist < 12 || this.reached) { this.J.say(pick(LINES.boaterThanks), { name: 'Boater' }); this.end('rescued', { pay: usd('reward', 150), rep: 6, side: 'good', post: 'good', big: 'RESCUED', msg: 'The boater\'s thanks', why: 'went out to a boat in trouble' }); }
            else if (this.t > 120) this.end('failed', { msg: 'The coast guard got there first', rep: 1 });
        }
    }
    choose(n) {
        if (n === 1) { this.phoneCall('Coast guard', 4); this.state = 'wait'; this.wait = 15; this.what = 'the coast guard is on the way'; }
        else { this.state = 'reach'; this.t = 0; this.what = 'get within 12 m of the boat (swim, or take a boat)'; this.g.ui.message('Get out to the boat: swim, or take a boat from a dock.', 4); }
    }
    solve() { if (this.state === 'wait') this.wait = 0; else if (this.state === 'reach') this.reached = true; }
    mark(M) { const q = this.boat.group.position; M.add(q.x, q.y + 2.4, q.z, 0x1e90ff); }
    cleanup() { super.cleanup(); const g = this.g; if (this.boat && g.vehicles.includes(this.boat) && g.vehicle !== this.boat) g.removeVehicle(this.boat); }
}

export const KINDS = { robbery: Robbery, crash: Crash, chase: Chase, race: Race, ride: Ride, snatch: Snatch, breakdown: Breakdown, gang: Gang, tourist: Tourist, hitrun: HitRun, armored: Armored, gator: Gator, boat: BoatTrouble };
