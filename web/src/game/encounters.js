// Things that happen in the street as the player passes (the encounter places of
// actsites.js, by county; never during a mission, another activity or with stars, and
// not straight after another one), and the bounties and rampages. Each is played with
// the game's own cars, people, police and animals (jobkit.js):
//
//   chase      a real car flees with patrol cars after it; stop it by ramming it, boxing
//              it in or shooting its tyres
//   robbery    a robber runs from a shop with the takings, the keeper shouts; knock him
//              down, pick up the bag, take it back for a reward or keep it (a crime)
//   lift       someone waves; they get in (carseq.js), talk on the way, pay at the end
//   breakdown  a stranded car: push it to the lay-by ahead, or tow it to a yard
//   drunk      a car all over the road: stop it before someone is hurt
//   fight      two people fighting on the pavement: break it up (one may turn on you)
//   lostdog    a dog without its owner: it follows you on foot to its owner
//   loose      a farm animal on the road (Cedar Fork): shoo it home to its field
//
//   bounty     the target has a way of his own: he runs, he drives off, or he fights
//              back with friends
//   rampage    only the marked gang that comes at the player counts; with guns, with a
//              bat only, from a car, or with petrol bombs
//
// The animals of the two animal encounters are returned, never harmed for the reward.

import * as THREE from 'three';
import { clamp } from '../core/rng.js';
import { setPartOpen } from '../vehicles/carparts.js';
import { Patrols, Pursuit } from './jobkit.js';

const _v = new THREE.Vector3(), _d = new THREE.Vector3();
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const FAST = ['muscle', 'mustang', 'challenger', 'charger', 'wrx', 'evo', 'm3', 'supra'];
const PLAIN = ['saloon', 'hatch', 'suv', 'civic', 'corolla', 'accord', 'volvo240', 'pickup', 'crownvic'];
const PAINTS = [0x8a1c1c, 0x1c3a6a, 0xd8d8d2, 0x2a2a2e, 0x3a6a3a, 0xc8a020, 0x6a6e74, 0x7a3a1a];
const TITLE = { chase: 'CAR CHASE', robbery: 'ROBBERY', lift: 'A LIFT', breakdown: 'BREAKDOWN', drunk: 'DRUNK DRIVER', fight: 'STREET FIGHT', lostdog: 'LOST DOG', loose: 'LOOSE ANIMAL', bounty: 'BOUNTY', rampage: 'RAMPAGE' };
// (encounter kinds that start for someone on foot; the others for someone driving)
export const ENC_FOOT = new Set(['robbery', 'fight', 'lostdog', 'loose']);
const LIFT_TALK = [
    ['Thanks for stopping. My car gave up on the ring road.', 'You drive this way every day?', 'My brother says the fish are biting off the old pier.', 'Along here will do fine.'],
    ['You are a lifesaver. The bus never came.', 'I work nights at the cannery. The smell never leaves you.', 'They say it will rain by the weekend.', 'Just up here is good.'],
    ['I missed the last ferry, would you believe it.', 'Nice car. Is it yours?', 'My cousin runs a tow yard. Says business is booming.', 'Anywhere along here.'],
    ['Thank you! Nobody stops any more.', 'I am going to see my mother. She worries.', 'Did you hear about the fire up in the hills?', 'This is me, right here.'],
];
const DOG_NAMES = ['Biscuit', 'Pepper', 'Mango', 'Scout', 'Waffles', 'Juniper', 'Rusty', 'Olive'];
const LOOSE = ['cow', 'sheep', 'goat', 'pig'];

export class Encounters {
    constructor(game, jobs) {
        this.game = game; this.jobs = jobs;
        this.act = game.activities; this.map = this.act.map;
        this.gapUntil = 0;
        this.started = 0;
    }
    // (nearly two quiet minutes after one before the next can start)
    ready() { return this.game.realTime >= this.gapUntil; }
    finished(c) {
        this.gapUntil = this.game.realTime + 110;
        if (c && c.site) this.map.cooldown(c.site);
    }
    // An encounter place starts (activities_map.js calls this as the player passes). True if it did.
    start(site) {
        const K = KINDS[site.kind];
        if (!K || this.act.current) return false;
        const c = new K(this, site);
        if (!c.begin()) { site.cool = this.game.realTime + 45; this.map.nearT = 0; return false; }
        this.started++;
        return true;
    }
    startBounty(site) { const c = new Bounty(this, site); return c.begin(); }
    startRampage(site) { const c = new Rampage(this, site); return c.begin(); }
    update() {}
}

// One encounter: the activity object (activities.js calls update, blips and onEnd).
class Enc {
    constructor(E, site, kind) {
        this.E = E; this.J = E.jobs; this.g = E.game; this.map = E.map; this.act = E.act;
        this.site = site; this.kind = kind;
        this.time = 0; this.limit = 120; this.hudT = 0; this.dist = 0;
        this.target = null; this.label = ''; this.what = ''; this.noNav = false; this.wantsE = false;
        this.car = this.g.mode === 'drive' ? this.g.vehicle : null;
        this.blip = null; this.color = '#9ef0ff'; this.quit = 'E gives up';
    }
    open(big, msg) {
        this.act.current = this;
        this.act.setMarkersVisible(false);
        if (big) this.g.ui.big(big, 2);
        if (msg) this.g.ui.message(msg, 4);
        return true;
    }
    left() { return Math.max(0, this.limit - this.time); }
    update(dt) {
        const g = this.g, act = this.act;
        this.time += dt;
        this.wantsE = false;
        // (the player is down: it is over)
        if (g.weapons && (g.weapons.down || g.weapons.health <= 0)) { this.fail(''); return; }
        this.step(dt);
        if (act.current !== this) return;
        act.gpsTarget = this.noNav ? null : this.target; act.gpsLabel = this.label;
        this.hudT -= dt;
        if (this.hudT <= 0) {
            this.hudT = 0.2;
            const h = this.hud();
            g.ui.mission(`${TITLE[this.kind]} &middot; ${this.label}<br><span style="font-size:26px">${h[0]}</span>${h[1] ? ` &middot; ${h[1]}` : ''}<br><span style="font-size:14px">${h[2] ? `${h[2]} &middot; ` : ''}${this.wantsE ? '' : this.quit}</span>`);
        }
        if (!this.wantsE && g.input.consume('start')) this.fail('Given up');
    }
    hud() { return [`${Math.round(this.dist)} m`, `${Math.ceil(this.left())} s`, '']; }
    blips(out) {
        const t = this.target;
        if (!t) return;
        const b = this.blip || (this.blip = { size: 6, edge: true, cat: 'objective', color: this.color });
        b.x = t.x; b.z = t.z; b.label = this.label; b.kind = this.what || this.label;
        out.push(b);
    }
    done(msg, pay, big) {
        const g = this.g;
        pay = this.map.pay(pay, this.kind);
        this.map.record(this.site, this.time, false);
        if (big) g.ui.big(big, 2.5);
        this.E.finished(this);
        this.act.endActivity(`${msg}: +$${pay}`);
    }
    fail(msg) { this.E.finished(this); this.act.endActivity(msg); }
    onEnd() { try { this.cleanup(); } catch (e) { console.warn('encounter', e); } }
    cleanup() {}
    // a person at the pavement by the place (kept while the encounter runs)
    person(x, z, r = 40) { return this.map.person(x, z, r); }
    alive(p) { return !!p && this.g.peds.list.includes(p); }
    isDown(p) { return this.J.hostiles.isDown(p); }
    free(p) { if (this.alive(p)) { p.mission = false; p.fair = false; p.fighting = false; p.wave = 0; if (p.mode === 'idle') p.idle = 1 + Math.random() * 2; } }
    lookOf(p) { return { female: !!(p && p.look && p.look.female), pitch: p && p.look && p.look.voice, actor: p, at: p }; }
    // a car of our own at a spot on the road (kerb or lane), nobody driving
    carAt(kind, x, z, yaw) {
        const g = this.g, rng = this.J.rng;
        if (g.parked) g.parked.clearAround(x, z, 8);
        const car = g.spawnCar(kind, x, z, yaw, { paint: PAINTS[Math.floor(rng.next() * PAINTS.length)], finish: 'metallic', tint: 0.35 });
        car.mission = true; car.npc = true; car.jobCar = true; car.wokeAt = g.realTime;
        return car;
    }
    // a lane spot some way ahead of the player's car, facing away from it (or null)
    laneAhead(d0, d1) {
        const g = this.g, plan = g.world.plan, v = g.vehicle, P = g.playerPos();
        let fx = 0, fz = 1;
        if (v) { _d.set(0, 0, 1).applyQuaternion(v.group.quaternion); fx = _d.x; fz = _d.z; }
        for (let k = 0; k < 6; k++) {
            const d = d0 + (d1 - d0) * (k / 5), a = (k % 3 - 1) * 0.35;
            const x = P.x + (fx * Math.cos(a) - fz * Math.sin(a)) * d, z = P.z + (fz * Math.cos(a) + fx * Math.sin(a)) * d;
            const nr = plan.nearestRoad(x, z, 50);
            if (!nr) continue;
            const s = g.laneSpot(nr.edge, nr.t);
            if (dist2(s, P) < d0 * 0.6 || !g.world.onLand(s.x, s.z)) continue;
            if (g.traffic && g.traffic.blockedAt && g.traffic.blockedAt(s.x, s.z, 6)) continue;
            let near = false;
            for (const o of g.vehicles) if (dist2(o.group.position, s) < 8) { near = true; break; }
            if (near) continue;
            if (Math.cos(s.yaw - Math.atan2(s.x - P.x, s.z - P.z)) < 0) s.yaw += Math.PI;
            return s;
        }
        return null;
    }
}

// ---------------------------------------------------------------------------------- chase and drunk driver
class Chase extends Enc {
    constructor(E, site) { super(E, site, 'chase'); this.patrols = new Patrols(E.game); this.color = '#ff3d3d'; this.noNav = true; }
    begin() {
        const g = this.g, J = this.J;
        if (g.mode !== 'drive' || !g.vehicle || g.vehicle.type !== 'car') return false;
        const s = this.laneAhead(55, 110);
        if (!s) return false;
        const car = this.carAt(FAST[Math.floor(J.rng.next() * FAST.length)], s.x, s.z, s.yaw);
        this.pur = new Pursuit(g, car, { vmax: this.site.county === 0 ? 23 : 26, lose: 460 });
        this.patrols.send(car, this.site.county === 2 ? 1 : 2);
        this.limit = 130; this.target = car.group.position; this.label = 'Getaway car'; this.what = 'car chase: stop the marked car';
        return this.open('CAR CHASE', 'A getaway car with the police after it! Stop it: ram it, box it in, or shoot its tyres.');
    }
    step(dt) {
        const g = this.g, pur = this.pur;
        if (g.police && g.police.wanted > 0) { pur.release(); this.patrols.release(true); this.released = true; this.fail('Now they are after you'); return; }
        const st = pur.update(dt);
        this.patrols.update(dt);
        this.dist = pur.dist || 0;
        if (st === 'stopped') {
            const p = pur.bail(false);
            if (p) this.J.say('Do not shoot! I am done!', { ...this.lookOf(p), who: 'getaway' });
            this.released = true;
            this.patrols.release();
            this.done('The police thank you', 500 + this.left() * 4, 'STOPPED THEM');
        } else if (st === 'lost' || this.time > this.limit) this.fail('They got away');
    }
    hud() { const f = this.pur.flats(); return [`${Math.round(this.dist)} m`, `${Math.ceil(this.left())} s`, f ? `${f} tyre${f > 1 ? 's' : ''} out` : 'ram it, box it in, or shoot its tyres']; }
    mark(M) { const q = this.pur.car.group.position; if (this.pur.state === 'run') M.add(q.x, q.y + 1.7, q.z, 0xff3d3d); }
    cleanup() { if (!this.released) { if (this.pur.state === 'run') this.pur.release(); this.patrols.release(true); } }
}

class Drunk extends Enc {
    constructor(E, site) { super(E, site, 'drunk'); this.color = '#ffb347'; this.noNav = true; }
    begin() {
        const g = this.g, J = this.J;
        if (g.mode !== 'drive' || !g.vehicle || g.vehicle.type !== 'car') return false;
        const s = this.laneAhead(40, 80);
        if (!s) return false;
        const car = this.carAt(PLAIN[Math.floor(J.rng.next() * PLAIN.length)], s.x, s.z, s.yaw);
        this.pur = new Pursuit(g, car, { mode: 'drunk', vmax: 12, lose: 320, hold: 2.2, threat: null });
        this.limit = 110; this.target = car.group.position; this.label = 'Drunk driver'; this.what = 'drunk driver: stop the car before someone is hurt';
        return this.open('DRUNK DRIVER', 'That car is all over the road. Get in front of it and stop it before someone is hurt.');
    }
    step(dt) {
        const pur = this.pur, st = pur.update(dt);
        this.dist = pur.dist || 0;
        if (st === 'stopped') {
            const p = pur.bail(false);
            if (p) { p.cower = false; this.J.say('I am fine, officer. Only had the two.', { ...this.lookOf(p), who: 'drunk' }); }
            this.released = true;
            this.done('The keys are off him. The police send their thanks', 220 + this.left() * 2, 'STOPPED');
        } else if (st === 'lost' || this.time > this.limit) this.fail('The drunk driver is gone');
    }
    hud() { return [`${Math.round(this.dist)} m`, `${Math.ceil(this.left())} s`, 'block its way or nudge it to a stop']; }
    mark(M) { const q = this.pur.car.group.position; if (this.pur.state === 'run') M.add(q.x, q.y + 1.7, q.z, 0xffb347); }
    cleanup() { if (!this.released && this.pur.state === 'run') this.pur.release(); }
}

// ---------------------------------------------------------------------------------- robbery
class Robbery extends Enc {
    constructor(E, site) { super(E, site, 'robbery'); this.color = '#ff5a5a'; }
    begin() {
        const g = this.g, s = this.site, peds = g.peds;
        const keeper = this.person(s.x, s.z, 30), robber = keeper ? this.person(s.x, s.z, 30) : null;
        if (!robber) { this.free(keeper); return false; }
        // the keeper at the shop's door, the robber already a few steps off and running
        keeper.x = s.x; keeper.z = s.z; keeper.mode = 'idle'; keeper.idle = 1e9; keeper.keeperOfJob = true;
        const a = (s.yaw || 0);
        robber.x = s.x + Math.sin(a) * 5; robber.z = s.z + Math.cos(a) * 5; robber.hp = 70; robber.fair = true; robber.fighting = true;
        peds.flee(robber, s.x, s.z, 14);
        this.keeper = keeper; this.robber = robber;
        this.state = 'robber'; this.cash = 400 + Math.round(this.J.rng.next() * 8) * 100;
        this.bag = { x: 0, y: 0, z: 0, n: 1, s: 0.75, gone: true }; this.bagList = [this.bag];
        this.limit = 80; this.target = robber; this.label = 'Robber'; this.what = 'robbery: knock him down and take the bag back'; this.shoutT = 0.2; this.grab = 0;
        return this.open('ROBBERY', 'A robber is running from the shop with the takings! Catch him or bring him down.');
    }
    step(dt) {
        const g = this.g, J = this.J, P = g.playerPos(), peds = g.peds, foot = g.mode === 'foot';
        const k = this.keeper, r = this.robber;
        // the keeper shouts after him
        if (this.alive(k) && this.state !== 'done') {
            k.mode = k.mode === 'down' || k.mode === 'dead' ? k.mode : 'idle'; k.idle = 1e9;
            this.shoutT -= dt;
            if (this.shoutT <= 0 && this.state === 'robber') { this.shoutT = 6; J.say(['Stop! Thief!', 'He took the till! Somebody stop him!', 'After him!'][Math.floor(this.time / 6) % 3], { ...this.lookOf(k), who: 'keeper', mood: 'angry', name: 'Shopkeeper', show: this.time < 1 }); }
        }
        if (this.state === 'robber') {
            if (!this.alive(r)) { this.fail('The robber got away'); return; }
            this.dist = dist2(P, r);
            if (this.isDown(r)) {
                this.bag.x = r.x + 0.6; this.bag.z = r.z + 0.4; this.bag.y = g.world.groundAt(this.bag.x, this.bag.z, r.y + 1); this.bag.gone = false;
                J.drawSacks(this.bagList);
                this.state = 'ground'; this.target = this.bag; this.label = 'The bag';
                r.fair = false; r.fighting = false; r.mission = false;
                g.ui.message('He dropped the bag. Pick it up.', 3);
                return;
            }
            // caught: close enough on foot, he is pulled down
            if (foot && this.dist < 1.5) { this.grab += dt; if (this.grab > 0.25 && peds.shoved) { const dx = r.x - P.x, dz = r.z - P.z, l = Math.hypot(dx, dz) || 1; peds.shoved(r, dx / l, dz / l); } } else this.grab = 0;
            if (r.mode !== 'flee' && r.mode !== 'stagger' && r.mode !== 'down') peds.flee(r, P.x, P.z, 12);
            if (this.time > this.limit || this.dist > 260) { this.fail('The robber got away'); return; }
        } else if (this.state === 'ground') {
            this.dist = dist2(P, this.bag);
            if (foot && this.dist < 1.7) {
                this.bag.gone = true; J.drawSacks(this.bagList);
                this.state = 'bag'; this.time = 0; this.limit = 120;
                this.target = this.alive(k) ? k : this.site; this.label = 'Shopkeeper'; this.what = 'robbery: give the bag back (or keep it)';
                g.ui.message(`The takings: $${this.cash}. Take the bag back to the shopkeeper, or walk off with it and be a thief.`, 5);
                if (g.audio && g.audio.click) g.audio.click();
            }
            if (this.time > this.limit + 60) { this.fail('Someone else took the bag'); return; }
        } else if (this.state === 'bag') {
            const home = this.alive(k) ? k : this.site;
            this.dist = dist2(P, home);
            if (this.dist < 3.2 && foot) {
                this.state = 'done';
                if (this.alive(k)) J.say('Bless you! Here, take this for your trouble.', { ...this.lookOf(k), who: 'keeper', name: 'Shopkeeper' });
                this.done('The shopkeeper\'s reward', 150 + this.cash * 0.25, 'BAG RETURNED');
                return;
            }
            // off with it: the money is yours, and so is the crime
            if (this.dist > 130 || this.time > this.limit) {
                this.state = 'done';
                const C = g.crimes;
                g.money += this.cash;
                if (g.audio && g.audio.cash) g.audio.cash();
                if (C) { try { C.report('fencing', P, { detail: 'kept the takings of a robbed shop', immediate: true }); C.setWanted(1, 'The shopkeeper saw who kept the bag', { pos: P }); } catch (e) { /* the law's own business */ } }
                else if (g.police) g.police.crime('theft', P);
                this.E.finished(this);
                this.act.endActivity(`You kept the bag: +$${this.cash}. The shopkeeper phones the police.`);
            }
        }
    }
    hud() {
        if (this.state === 'bag') return [`${Math.round(this.dist)} m`, `$${this.cash} in the bag`, 'give it back, or walk off with it'];
        if (this.state === 'ground') return [`${Math.round(this.dist)} m`, '', 'pick up the bag (on foot)'];
        return [`${Math.round(this.dist)} m`, `${Math.ceil(this.left())} s`, 'run into him, knock him down or shoot'];
    }
    mark(M) { const r = this.robber; if (this.state === 'robber' && this.alive(r)) M.add(r.x, r.y + 2.1, r.z, 0xff5a5a); else if (this.state === 'ground') M.add(this.bag.x, this.bag.y + 1, this.bag.z, 0xffd23a); }
    cleanup() { this.free(this.keeper); this.free(this.robber); this.bag.gone = true; this.J.drawSacks(null); }
}

// ---------------------------------------------------------------------------------- a lift
class Lift extends Enc {
    constructor(E, site) { super(E, site, 'lift'); }
    begin() {
        const g = this.g, s = this.site;
        if (g.mode !== 'drive' || !g.vehicle || g.vehicle.type !== 'car') return false;
        const p = this.person(s.x, s.z, 30);
        if (!p) return false;
        p.mode = 'idle'; p.idle = 1e9; p.wave = 1;
        this.p = p; this.look = this.lookOf(p); this.look.actor = null; this.look.at = null;
        this.stage = 'pickup'; this.limit = 45; this.target = p; this.label = 'Hitch-hiker'; this.what = 'encounter: someone needs a lift';
        this.talk = LIFT_TALK[Math.floor(this.J.rng.next() * LIFT_TALK.length)]; this.line = 0; this.talkT = 0;
        this.act.placeFare(p);
        return this.open(null, 'Someone is waving for a lift. Stop beside them.');
    }
    step(dt) {
        const g = this.g, J = this.J, v = g.vehicle, sq = g.people && g.people.seq;
        if (!v || v !== this.car) { this.away = (this.away || 0) + dt; if (this.away > 15 || !g.vehicles.includes(this.car)) { this.fail(this.stage === 'pickup' ? 'The hitch-hiker gave up on you' : 'Your passenger got out, fed up'); } return; }
        this.away = 0;
        const vp = v.group.position;
        this.dist = dist2(vp, this.target);
        if (this.time > this.limit && this.stage !== 'board') { this.fail(this.stage === 'pickup' ? 'The hitch-hiker got another lift' : 'Your passenger got out, fed up'); return; }
        if (this.stage === 'pickup') {
            const p = this.p;
            if (!this.alive(p)) { this.fail('The hitch-hiker is gone'); return; }
            if (this.dist < 8 && v.speed < 2) {
                if (sq) sq.fare(v, true, p, p.look);
                const i = g.peds.list.indexOf(p); if (i >= 0) g.peds.remove(i);
                this.p = null; this.stage = 'board'; this.t = 0;
            }
        } else if (this.stage === 'board') {
            this.t += dt; this.dist = 0;
            const a = sq && sq.passenger;
            if (!a || !a.runner || a.runner.over || this.t > 14) {
                const sp = this.map.callSpot(vp, 500, 1400);
                if (!sp) { this.fail('Never mind'); return; }
                this.drop = sp; this.stage = 'ride'; this.time = 0; this.limit = Math.round(45 + sp.dist / 8); this.rideDist = sp.dist;
                this.target = sp; this.label = 'Drop-off';
                this.act.placeFare(sp);
                J.say(`${g.world.districtName(sp.x, sp.z)}, if you are going that way. ${this.talk[0]}`, { ...this.look, who: 'rider', name: 'Passenger', secs: 4.5 });
                this.line = 1; this.talkT = 9;
            }
        } else {
            // they talk on the way
            this.talkT -= dt;
            if (this.talkT <= 0 && this.line < this.talk.length - 1) { this.talkT = 10; J.say(this.talk[this.line++], { ...this.look, who: 'rider', name: 'Passenger' }); }
            if (this.dist < 30 && this.line < this.talk.length) { this.line = this.talk.length; J.say(this.talk[this.talk.length - 1], { ...this.look, who: 'rider', name: 'Passenger' }); }
            if (this.dist < 8 && v.speed < 2) {
                if (sq) sq.fare(v, false);
                this.done('"Thanks for the lift!"', 40 + this.rideDist * 0.06 + this.left() * 1.5);
            }
        }
    }
    hud() { return this.stage === 'board' ? ['They are getting in', '', 'wait'] : [`${Math.round(this.dist)} m`, `${Math.ceil(this.left())} s`, this.stage === 'pickup' ? 'stop beside them' : 'drop them off']; }
    mark(M) { const p = this.p; if (p && this.alive(p)) M.add(p.x, p.y + 2.1, p.z, 0x9ef0ff); }
    cleanup() { this.free(this.p); }
}

// ---------------------------------------------------------------------------------- breakdown
class Breakdown extends Enc {
    constructor(E, site) { super(E, site, 'breakdown'); this.color = '#ffa94d'; }
    begin() {
        const g = this.g, s = this.site, plan = g.world.plan, J = this.J;
        if (g.mode !== 'drive' || !g.vehicle || g.vehicle.type !== 'car') return false;
        const e = plan.edges[s.edge];
        if (!e) return false;
        for (const o of g.vehicles) if (dist2(o.group.position, s) < 9) return false;
        const car = this.carAt(PLAIN[Math.floor(J.rng.next() * PLAIN.length)], s.x, s.z, s.yaw || 0);
        car.awake = true; car.controls.handbrake = 1;
        setPartOpen(car, 'bonnet', 0.85);
        car.syncVisual(1, 0);
        this.bd = car;
        const p = this.person(s.x, s.z, 30);
        if (p) { p.mode = 'idle'; p.idle = 1e9; p.wave = 1; this.owner = p; }
        // the lay-by: fifty metres on along the road, on the car's side
        _d.set(0, 0, 1).applyQuaternion(car.group.quaternion);
        this.goal = { x: s.x + _d.x * 50, z: s.z + _d.z * 50 };
        this.stage = 'meet'; this.limit = 60; this.target = car.group.position; this.label = 'Stranded car'; this.what = 'breakdown: push it to the lay-by, or tow it';
        this.smokeT = 0;
        return this.open(null, 'Someone has broken down and is waving. Pull up by the car.');
    }
    step(dt) {
        const g = this.g, J = this.J, bd = this.bd, v = g.vehicle, H = J.hitch;
        if (!g.vehicles.includes(bd)) { this.fail('The car is gone'); return; }
        const bp = bd.group.position, P = g.playerPos();
        this.dist = dist2(P, this.target);
        this.smokeT -= dt;
        if (this.smokeT <= 0 && this.stage !== 'tow' && g.carFx) { this.smokeT = 0.3; bd.pointWorld(_v.set(0, 1.0, bd.hl * 0.6), _d); g.carFx.puff(_d.x, _d.y, _d.z, (Math.random() - 0.5) * 0.4, 1 + Math.random() * 0.6, (Math.random() - 0.5) * 0.4, 0.25, 0.5); }
        if (this.time > this.limit) { this.fail(this.stage === 'meet' ? 'They got help from someone else' : 'Too slow: they called a tow truck'); return; }
        const tow = v && J.jobOf(v) === 'tow';
        if (this.stage === 'meet') {
            if (dist2(P, bp) < 16) {
                this.stage = 'push'; this.time = 0; this.limit = 150;
                bd.awake = true; bd.npcBrake = false; bd.controls.handbrake = 0; bd.controls.brake = 0;
                setPartOpen(bd, 'bonnet', 0);
                this.target = this.goal; this.label = 'Lay-by';
                this.act.placeFare(this.goal);
                const o = this.owner;
                if (o) { o.wave = 0; J.say(tow ? 'A tow truck! Could you take it to the yard for me?' : 'It just died on me. Could you push it to the lay-by up ahead?', { ...this.lookOf(o), who: 'stranded', name: 'Driver' }); }
                g.ui.message(tow ? 'Back up to it and hook it (E), then take it to the tow yard.' : 'Push the car with yours to the lay-by ahead (the yellow ring). Gently.', 5);
            }
        } else if (this.stage === 'push') {
            bd.controls.handbrake = 0; bd.controls.brake = 0; bd.controls.throttle = 0; bd.wokeAt = g.realTime;
            const d = dist2(bp, this.goal);
            this.dist = d;
            if (d < 8) {
                bd.controls.handbrake = 1;
                if (this.owner) J.say('That will do. Thank you, you are a star.', { ...this.lookOf(this.owner), who: 'stranded', name: 'Driver' });
                this.done('Pushed to the lay-by', 90 + this.left() * 0.6, 'THANKS');
                return;
            }
            if (tow && v) {
                const end = H.canHook(v, bd);
                if (end) {
                    this.wantsE = true; g.ui.hint('E: hook it up');
                    if (g.input.consume('start')) {
                        H.attach(v, bd, end);
                        const yard = J.nearestSite('tow', P) || this.goal;
                        this.stage = 'tow'; this.time = 0; this.limit = Math.round(60 + dist2(P, yard) / 6); this.from = { x: P.x, z: P.z };
                        this.target = yard; this.label = yard.name || 'Tow yard';
                        this.act.placeFare(yard);
                        g.ui.message('Hooked. To the tow yard.', 3);
                    }
                }
            }
        } else {
            if (H.car !== bd) { this.fail('The car came off the hook'); return; }
            this.dist = dist2(P, this.target);
            if (v && dist2(v.group.position, this.target) < 11 && v.speed < 1.6) {
                this.wantsE = true; g.ui.hint('E: set it down');
                if (g.input.consume('start')) { H.detach(); this.done('Towed to the yard', 160 + dist2(this.from, this.target) * 0.12, 'THANKS'); }
            }
        }
    }
    hud() { return [`${Math.round(this.dist)} m`, `${Math.ceil(this.left())} s`, this.stage === 'meet' ? 'pull up by the car' : this.stage === 'push' ? 'push it to the ring' : 'to the yard']; }
    mark(M) { const q = this.bd.group.position; if (this.stage !== 'tow') M.add(q.x, q.y + 1.6, q.z, 0xffa94d); }
    cleanup() {
        const bd = this.bd, H = this.J.hitch;
        if (H.car === bd) H.detach();
        if (bd) { bd.mission = false; bd.jobCar = false; bd.npcBrake = true; bd.wokeAt = this.g.realTime - 30; }
        this.free(this.owner);
    }
}

// ---------------------------------------------------------------------------------- street fight
class Fight extends Enc {
    constructor(E, site) { super(E, site, 'fight'); this.color = '#ff8a5a'; }
    begin() {
        const s = this.site;
        const a = this.person(s.x, s.z, 30), b = a ? this.person(s.x, s.z, 30) : null;
        if (!b) { this.free(a); return false; }
        const yaw = s.yaw || 0;
        a.x = s.x - Math.sin(yaw) * 0.55; a.z = s.z - Math.cos(yaw) * 0.55; b.x = s.x + Math.sin(yaw) * 0.55; b.z = s.z + Math.cos(yaw) * 0.55;
        for (const p of [a, b]) { p.mode = 'idle'; p.idle = 1e9; p.fighting = true; p.cur = 0; }
        this.a = a; this.b = b; this.state = 'fight'; this.hitT = 0.4; this.turn = 0; this.limit = 40;
        this.target = this.site; this.label = 'Two people fighting'; this.what = 'street fight: break it up';
        return this.open(null, 'Two people are fighting in the street. Walk up and break it up (E).');
    }
    step(dt) {
        const g = this.g, J = this.J, P = g.playerPos(), a = this.a, b = this.b, peds = g.peds, foot = g.mode === 'foot';
        this.dist = dist2(P, this.site);
        if (this.state === 'fight') {
            if (!this.alive(a) || !this.alive(b) || this.isDown(a) || this.isDown(b)) { this.fail(this.alive(a) && this.alive(b) ? 'One of them is down. The other is gone.' : 'They ran off'); return; }
            // (a car passing close makes them jump aside: they are at it again in a moment; frightened off for longer, it is over)
            if (a.mode !== 'idle' || b.mode !== 'idle') {
                this.scat = (this.scat || 0) + dt;
                if (this.scat > 4) { this.fail('They ran off'); return; }
                for (const p of [a, b]) if (p.mode !== 'idle' && p.mode !== 'flee') { p.mode = 'idle'; p.idle = 1e9; p.cross = null; }
                return;
            }
            this.scat = 0;
            a.idle = 1e9; b.idle = 1e9;
            { const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1; if (d > 1.3) { const st = Math.min(d - 1.1, 2.2 * dt) / 2; a.x += dx / d * st; a.z += dz / d * st; b.x -= dx / d * st; b.z -= dz / d * st; a.cur = b.cur = 2.2; a.phase += dt * 8; b.phase += dt * 8; } else { a.cur = 0; b.cur = 0; } }
            a.yaw = Math.atan2(b.x - a.x, b.z - a.z); b.yaw = Math.atan2(a.x - b.x, a.z - b.z);
            this.hitT -= dt;
            if (this.hitT <= 0) {
                this.hitT = 0.55 + Math.random() * 0.5; this.turn ^= 1;
                if (g.people) g.people.gesture(this.turn ? a : b, 'jab', 0.4);
                if (this.dist < 30 && g.weapons && g.weapons.sound && g.weapons.sound.punch) g.weapons.sound.punch();
            }
            if (this.time > this.limit) {
                // nobody stepped in: one of them goes down, the other runs
                if (peds.shoved) peds.shoved(b, Math.sin(a.yaw), Math.cos(a.yaw));
                peds.flee(a, b.x, b.z, 10);
                this.fail('Nobody stepped in: one of them is on the ground');
                return;
            }
            if (foot && this.dist < 3.2) {
                this.wantsE = true; g.ui.hint('E: break it up');
                if (g.input.consume('start')) {
                    if (J.rng.next() < 0.5) {
                        J.say('All right, all right. It is over.', { ...this.lookOf(a), who: 'fighter' });
                        peds.flee(b, a.x, a.z, 8);
                        this.state = 'over';
                        this.done('You broke it up. A shopkeeper who watched presses a note into your hand', 80, 'PEACE');
                    } else {
                        J.say('Who asked you? Come on, then!', { ...this.lookOf(a), who: 'fighter', mood: 'angry' });
                        J.hostiles.add(a, 'fist');
                        b.fighting = false; b.mission = false; peds.flee(b, a.x, a.z, 10);
                        this.state = 'turned'; this.time = 0; this.limit = 60; this.target = a; this.label = 'He has turned on you';
                    }
                }
            }
        } else if (this.state === 'turned') {
            this.dist = dist2(P, a);
            if (!this.alive(a)) { this.fail('He is gone'); return; }
            if (this.isDown(a)) { J.hostiles.remove(a); a.fair = false; this.state = 'over'; this.done('He will think twice next time', 140, 'SETTLED'); return; }
            if (this.time > this.limit || this.dist > 80) { J.hostiles.clear(true); this.fail('He lost interest'); }
        }
    }
    hud() { return this.state === 'turned' ? [`${Math.round(this.dist)} m`, `${Math.ceil(this.left())} s`, 'knock him down'] : [`${Math.round(this.dist)} m`, `${Math.ceil(this.left())} s`, 'on foot: walk up to them']; }
    mark(M) { if (this.state === 'turned' && this.alive(this.a)) M.add(this.a.x, this.a.y + 2.1, this.a.z, 0xff3d3d); }
    cleanup() { this.J.hostiles.remove(this.a); this.free(this.a); this.free(this.b); }
}

// ---------------------------------------------------------------------------------- lost dog, loose animal
class LostDog extends Enc {
    constructor(E, site) { super(E, site, 'lostdog'); this.color = '#ffd27a'; }
    begin() {
        const g = this.g, s = this.site, A = g.animals;
        if (!A || !A.spawn) return false;
        const sp = this.map.callSpot(s, 110, 220);
        const owner = sp ? this.person(sp.x, sp.z, 40) : null;
        if (!owner) return false;
        const dog = A.spawn('dog', s.x, s.z, { role: 'stray', r: 5 });
        if (!dog) { this.free(owner); return false; }
        owner.mode = 'idle'; owner.idle = 1e9;
        this.owner = owner; this.dog = dog; this.name = DOG_NAMES[s.id % DOG_NAMES.length];
        this.state = 'find'; this.limit = 200; this.target = dog; this.label = `${this.name}, a lost dog`; this.what = 'lost dog: lead it back to its owner (on foot)';
        return this.open(null, `A dog with a collar and no owner: "${this.name}". Walk up to it.`);
    }
    gone() { const d = this.dog; return !d || !d.sp || d.dead || !this.g.animals.list.includes(d); }
    step(dt) {
        const g = this.g, J = this.J, P = g.playerPos(), dog = this.dog, o = this.owner, foot = g.mode === 'foot';
        if (this.gone()) { this.dog = null; this.fail(`${this.name} is gone`); return; }
        if (!this.alive(o)) { this.fail('The owner has gone home'); return; }
        o.idle = 1e9; if (o.mode !== 'idle' && o.mode !== 'down' && o.mode !== 'dead') o.mode = 'idle';
        if (this.time > this.limit) { this.fail(`${this.name} wandered off`); return; }
        const dP = dist2(P, dog), home = dog.group && dog.group.home;
        if (this.state === 'find') {
            this.dist = dP;
            if (dP > 150) { this.fail(`${this.name} wandered off`); return; }
            if (foot && dP < 6) {
                this.wantsE = true; g.ui.hint(`E: call ${this.name}`);
                if (g.input.consume('start')) {
                    this.state = 'lead'; this.target = o; this.label = `${this.name}'s owner`;
                    this.act.placeFare(o);
                    g.ui.message(`${this.name} follows you. Walk it to its owner (the yellow ring): stay on foot.`, 4.5);
                }
            }
        } else {
            // it keeps to the player's heel: its home is wherever he is (world/animals: a dog follows who it knows)
            if (home) { home.x = P.x; home.z = P.z; }
            if (foot && dP > 2.6) { dog.state = 'chase'; dog.t = 5; }
            this.dist = dist2(P, o);
            if (dist2(dog, o) < 6 || (this.dist < 4 && dP < 12)) {
                if (home) { home.x = o.x; home.z = o.z; home.r = 3; }
                dog.state = 'sit'; dog.t = 20;
                J.say(`${this.name}! There you are! Thank you, thank you.`, { ...this.lookOf(o), who: 'owner', name: 'Owner' });
                this.done(`${this.name} is home`, 180 + this.left() * 0.5, 'REUNITED');
            }
        }
    }
    hud() { return [`${Math.round(this.dist)} m`, `${Math.ceil(this.left())} s`, this.state === 'find' ? 'walk up to the dog' : this.g.mode === 'foot' ? 'the dog follows you' : 'on foot: the dog cannot keep up with a car']; }
    mark(M) { const d = this.dog; if (d && d.sp && this.state === 'find') M.add(d.x, d.y + 1.1, d.z, 0xffd27a); }
    cleanup() { this.free(this.owner); const d = this.dog, h = d && d.group && d.group.home; if (h && this.state === 'lead' && !this.gone()) { h.r = 6; } }
}

class Loose extends Enc {
    constructor(E, site) { super(E, site, 'loose'); this.color = '#c8e08a'; }
    begin() {
        const g = this.g, s = this.site, A = g.animals, world = g.world;
        if (!A || !A.spawn) return false;
        // its field: pasture or a field near the road, else open ground off the road
        let field = null;
        const lots = world.lotsNear ? world.lotsNear(s.x, s.z, 260, (l) => l.landUse === 'pasture' || l.landUse === 'field', 30) : [];
        let bd = 1e12;
        for (const l of lots) { const d = dist2(l, s); if (d > 35 && d < bd) { bd = d; field = { x: l.x, z: l.z }; } }
        if (!field) {
            const nr = world.plan.nearestRoad(s.x, s.z, 60);
            if (!nr) return false;
            const e = nr.edge, N = world.plan.nodes, dx = (N[e.b].x - N[e.a].x) / e.len, dz = (N[e.b].z - N[e.a].z) / e.len;
            for (const side of [1, -1]) { const x = s.x - dz * 55 * side, z = s.z + dx * 55 * side; if (world.onLand(x, z) && !world.plan.nearestRoad(x, z, 14)) { field = { x, z }; break; } }
        }
        if (!field) return false;
        const key = LOOSE[s.id % LOOSE.length];
        const a = A.spawn(key, s.x, s.z, { home: { x: s.x, z: s.z, r: 4 }, role: 'field' });
        if (!a) return false;
        this.a = a; this.field = field; this.what = 'loose animal: shoo it back to its field'; this.animal = key;
        this.state = 'find'; this.limit = 200; this.target = a; this.label = `A ${key} on the road`; this.pushT = 0;
        return this.open(null, `A ${key} has got out onto the road. Walk up to it and shoo it home.`);
    }
    gone() { const a = this.a; return !a || !a.sp || a.dead || !this.g.animals.list.includes(a); }
    step(dt) {
        const g = this.g, P = g.playerPos(), a = this.a, foot = g.mode === 'foot';
        if (this.gone()) { this.a = null; this.fail('The animal is gone'); return; }
        if (this.time > this.limit) { this.fail('The farmer came for it himself'); return; }
        const dP = dist2(P, a), grp = a.group;
        if (this.state === 'find') {
            this.dist = dP;
            if (dP > 160) { this.fail('You left it in the road'); return; }
            if (foot && dP < 7) {
                this.wantsE = true; g.ui.hint('E: shoo it home');
                if (g.input.consume('start')) {
                    this.state = 'lead'; this.target = this.field; this.label = 'Its field';
                    this.act.placeFare(this.field);
                    g.ui.message('It trots off towards its field. Walk behind it so it keeps going.', 4);
                }
            }
        } else {
            this.dist = dist2(a, this.field);
            // it goes while someone walks behind it, and stops to graze when left alone
            this.pushT -= dt;
            if (this.pushT <= 0) {
                this.pushT = 0.8;
                if (grp) { grp.tx = this.field.x; grp.tz = this.field.z; if (grp.home) { grp.home.x = this.field.x; grp.home.z = this.field.z; grp.home.r = 8; } }
                if (dP < 28) { a.state = 'walk'; a.tx = this.field.x; a.tz = this.field.z; a.t = 12; a.trot = true; a.crouch = 0; }
                else if (a.state === 'walk') { a.state = 'graze'; a.t = 6; }
            }
            if (this.dist < 6) { a.trot = false; this.done(`The ${this.animal} is back in its field. The farmer is grateful`, 150 + this.left() * 0.4, 'BACK HOME'); }
        }
    }
    hud() { return [`${Math.round(this.dist)} m`, `${Math.ceil(this.left())} s`, this.state === 'find' ? 'walk up to it' : 'walk behind it']; }
    mark(M) { const a = this.a; if (a && a.sp) M.add(a.x, a.y + 2, a.z, 0xc8e08a); }
    cleanup() { const a = this.a; if (a && a.sp) a.trot = false; }
}

const KINDS = { chase: Chase, drunk: Drunk, robbery: Robbery, lift: Lift, breakdown: Breakdown, fight: Fight, lostdog: LostDog, loose: Loose };

// ---------------------------------------------------------------------------------- bounty
// The target's way, by the place: he runs, he drives off, or he fights back with friends.
export const BOUNTY_WAYS = ['runs', 'drives', 'fights'];
class Bounty extends Enc {
    constructor(E, site) { super(E, site, 'bounty'); this.color = '#ff3d3d'; this.way = BOUNTY_WAYS[site.id % 3]; this.who = site.name.replace('Bounty: ', ''); }
    begin() {
        const g = this.g, P = g.playerPos(), J = this.J;
        const sp = this.map.callSpot(P, 160, 380);
        const p = sp && this.person(sp.x, sp.z);
        if (!p) { g.ui.message('No word on the target right now. Try later.', 3); return false; }
        p.mode = 'idle'; p.idle = 1e9; p.hp = 90; p.fair = true;
        this.p = p; this.spot = sp; this.seen = false; this.friends = []; this.pur = null; this.car = null;
        if (this.way === 'fights') {
            for (let k = 0; k < 2; k++) { const f = this.person(sp.x, sp.z); if (f) { f.mode = 'idle'; f.idle = 1e9; f.x = p.x + (k ? 1.1 : -1.1); f.z = p.z + 0.8; f.fair = true; this.friends.push(f); } }
        } else if (this.way === 'drives') {
            // his car waits at the kerb beside him
            let clear = true;
            for (const o of g.vehicles) if (dist2(o.group.position, sp) < 9) { clear = false; break; }
            if (clear) { const car = this.carAt(FAST[Math.floor(J.rng.next() * FAST.length)], sp.x, sp.z, sp.yaw); car.awake = true; car.controls.handbrake = 1; car.syncVisual(1, 0); this.getaway = car; }
            else this.way = 'runs';
        }
        this.limit = 170; this.target = p; this.label = this.who; this.what = 'bounty: bring him down';
        const how = { runs: 'He is quick on his feet.', drives: 'He never goes far from his car.', fights: 'He is never alone, and he does not run.' }[this.way];
        return this.open('BOUNTY', `${this.who} was seen in ${g.world.districtName(sp.x, sp.z)}. ${how} Bring him down: ${this.limit} s.`);
    }
    collect() {
        const pay = 600 + (this.site.id % 5) * 100 + (this.way === 'runs' ? 0 : 250);
        this.J.hostiles.clear(true);
        this.done('Bounty paid', pay, 'BOUNTY COLLECTED');
    }
    step(dt) {
        const g = this.g, J = this.J, P = g.playerPos(), peds = g.peds;
        // in his car: a car to stop; when it is stopped he gets out and runs
        if (this.pur) {
            const st = this.pur.update(dt);
            this.dist = this.pur.dist || 0;
            if (st === 'stopped') {
                const p = this.pur.bail(true);
                this.pur = null; this.noNav = false;
                if (!p) { this.collect(); return; }
                p.mission = true; p.fair = true; p.hp = 60; this.p = p; this.target = p;
                g.ui.message('The car is finished: he is out and running!', 3);
            } else if (st === 'lost' || this.time > this.limit) { this.fail('The target got away'); }
            return;
        }
        const p = this.p;
        if (!this.alive(p)) { this.fail('The target got away'); return; }
        const d = dist2(P, p);
        this.dist = d;
        if (this.isDown(p) && (p.mode === 'dead' || p.mode === 'down' || (p.hp !== undefined && p.hp <= 0))) { this.collect(); return; }
        if (this.time > this.limit || d > 700) { this.fail('The target got away'); return; }
        if (!this.seen && d < (this.way === 'drives' ? 38 : 30)) {
            this.seen = true;
            if (this.way === 'fights') {
                g.ui.message('He has seen you, and so have his friends!', 2.5);
                J.hostiles.add(p, this.site.county === 2 ? 'gun' : 'bat');
                for (const f of this.friends) J.hostiles.add(f, 'fist');
                J.say('You picked the wrong street.', { ...this.lookOf(p), who: 'bounty', mood: 'angry' });
            } else if (this.way === 'drives' && this.getaway && g.vehicles.includes(this.getaway) && dist2(this.getaway.group.position, p) < 14) {
                g.ui.message('He has seen you: he is in his car and off!', 2.5);
                const i = peds.list.indexOf(p); if (i >= 0) peds.remove(i);
                this.p = null;
                const car = this.getaway; this.getaway = null;
                car.awake = true; car.controls.handbrake = 0;
                this.pur = new Pursuit(g, car, { vmax: 25, lose: 520 });
                this.target = car.group.position; this.noNav = true; this.time = Math.min(this.time, this.limit - 110);
                return;
            } else g.ui.message('He has seen you: he runs!', 2);
        }
        if (this.seen && this.way !== 'fights' && p.mode !== 'flee' && p.mode !== 'stagger' && p.mode !== 'down') peds.flee(p, P.x, P.z, 12);
    }
    hud() { return [`${Math.round(this.dist)} m`, `${Math.ceil(this.left())} s`, this.pur ? 'stop his car: ram it, box it in, shoot its tyres' : 'bring him down']; }
    mark(M) {
        if (this.pur) { const q = this.pur.car.group.position; M.add(q.x, q.y + 1.7, q.z, 0xff3d3d); }
        else if (this.alive(this.p)) M.add(this.p.x, this.p.y + 2.1, this.p.z, 0xff3d3d);
    }
    cleanup() {
        this.J.hostiles.clear(true);
        this.free(this.p); for (const f of this.friends) this.free(f);
        if (this.pur && this.pur.state === 'run') this.pur.release();
        if (this.getaway) { this.getaway.mission = false; this.getaway.jobCar = false; this.getaway.npcBrake = true; }
    }
}

// ---------------------------------------------------------------------------------- rampage
// Only the gang counts: they are marked, they come at the player, and more of them come
// until the time is up. The variant is the place's: guns, a bat only, from a car, petrol bombs.
export const RAMPAGE_WAYS = ['guns', 'melee', 'car', 'explosives'];
const RAMPAGE_TEXT = { guns: 'with a submachine gun', melee: 'with a bat: nothing else counts', car: 'from a car: run them down', explosives: 'with petrol bombs and grenades' };
class Rampage extends Enc {
    constructor(E, site) { super(E, site, 'rampage'); this.color = '#d01c1c'; this.way = RAMPAGE_WAYS[site.id % 4]; }
    arm(id, boxes = 2) {
        const g = this.g, W = g.weapons, L = g.loadouts && g.loadouts[g.who];
        if (!W || !L) return false;
        try { if (!L.has(id)) L.give(id, boxes); return W.equip(id, true); } catch (e) { return false; }
    }
    begin() {
        const g = this.g, way = this.way;
        if (g.mode !== 'foot') { g.ui.message('Rampages start on foot', 2); return false; }
        if (way === 'guns') this.arm('mp5', 3);
        else if (way === 'melee') { if (!this.arm('bat')) this.way = 'guns'; }
        else if (way === 'explosives') { if (this.arm('molotov')) { const L = g.loadouts[g.who]; if (L.addAmmo) L.addAmmo('bottle', 6); g.progress.grenades = Math.max(g.progress.grenades || 0, 4); } else { this.way = 'guns'; this.arm('mp5', 3); } }
        this.want = this.site.county === 0 ? 8 : 6;
        this.limit = this.way === 'guns' ? 70 : 100;
        this.n = 0; this.made = 0; this.total = this.want + 6; this.gang = []; this.waveT = 0.3;
        this.target = null; this.label = RAMPAGE_TEXT[this.way]; this.noNav = true;
        return this.open('RAMPAGE', `A gang is coming for you. Take down ${this.want} of them ${RAMPAGE_TEXT[this.way]}. Only the marked gang counts. ${this.limit} s.`);
    }
    wave() {
        const g = this.g, J = this.J, P = g.playerPos();
        let live = 0;
        for (const m of this.gang) if (!m.counted) live++;
        while (live < 4 && this.made < this.total) {
            const a = J.rng.next() * 6.28, r = 26 + J.rng.next() * 22;
            const p = this.person(P.x + Math.cos(a) * r, P.z + Math.sin(a) * r, 45);
            if (!p) break;
            p.hp = 55;
            const kind = this.way === 'melee' ? (this.made % 2 ? 'bat' : 'fist') : this.made % 3 === 2 ? 'gun' : this.made % 3 ? 'bat' : 'fist';
            J.hostiles.add(p, kind);
            this.gang.push({ p, counted: false });
            this.made++; live++;
        }
    }
    step(dt) {
        const g = this.g, J = this.J, W = g.weapons;
        this.waveT -= dt;
        if (this.waveT <= 0) { this.waveT = 1.5; this.wave(); }
        // who is down (and how, for the variants that mind)
        for (const m of this.gang) {
            if (m.counted) continue;
            const p = m.p;
            if (!this.alive(p)) { m.counted = true; continue; }
            const dead = p.mode === 'dead' || (p.hp !== undefined && p.hp <= 0), down = dead || p.mode === 'down';
            if (!down) continue;
            // (guns and petrol bombs: only the dead count; a bat or a car: knocked down is enough)
            let ok = true;
            if (this.way === 'melee') ok = !!(W && W.stats && W.stats.melee);
            else if (this.way === 'car') ok = g.mode === 'drive';
            else if (!dead) continue;
            m.counted = true;
            J.hostiles.remove(p); p.fair = false;
            if (ok) { this.n++; if (g.audio && g.audio.beep) g.audio.beep(2); }
        }
        if (this.way === 'melee' && W && W.stats && !W.stats.melee) g.ui.hint('Bat only: guns do not count here (0 picks the bat)');
        if (this.way === 'car' && g.mode !== 'drive') g.ui.hint('Get into a car (F) and run them down');
        if (this.n >= this.want || this.time > this.limit) {
            const won = this.n >= this.want, pay = won ? 800 + Math.round(this.left()) * 10 : this.n * 40;
            const got = this.map.pay(pay, 'rampage'), rec = this.map.record(this.site, this.n);
            g.ui.big(won ? 'RAMPAGE COMPLETE' : 'RAMPAGE OVER', 2.5);
            this.E.finished(this);
            this.act.endActivity(`${this.n} of the gang down  +$${got}${rec ? ' (best)' : ''}`);
        }
    }
    hud() { return [`${this.n} / ${this.want}`, `${Math.ceil(this.left())} s`, this.label]; }
    mark(M) { for (const m of this.gang) if (!m.counted && this.alive(m.p)) M.add(m.p.x, m.p.y + 2.1, m.p.z, 0xd01c1c); }
    cleanup() { this.J.hostiles.clear(true); for (const m of this.gang) this.free(m.p); }
}

void clamp;
