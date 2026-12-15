// Raids on the player's businesses (business/index.js decides when; this runs them).
//
// A raid is one of three kinds (data.js raidType): vandals at a small place (property.js'
// own "trouble": walk up and they run), a robber who drives off with the takings (a chase:
// stop the car and walk up to it) or a rival gang (a fight: two to four armed men at the
// door, the missions' own Hostiles). The player gets a phone call and a red marker, and a
// time to get there that grows with the distance, the business's security and a manager.
//
//   defended: a quarter of a day's takings as thanks, the safe untouched
//   lost:     60 % of the safe (at least half a day's takings, worked off when the safe
//             holds less) and the stock: takings at 60 % for a game day, or until a job
//             of the business brings fresh stock
//
// When the player cannot answer (a mission, an activity, the police after them, too far,
// or another raid), it is settled at once with no world work: the guards (security) and a
// manager may stop it alone (data.js guardChance); else it is lost. Either way the phone
// says what happened.
//
// It runs as the game's current activity (as property.js' trouble does): E lets it go.
// The people and the car are made only when the player is near (160 m) and thrown away
// with it; nothing of it runs when there is no raid.

import { MissionCars, Hostiles } from '../missions/actors.js';
import { RAID, raidType, guardChance, MANAGER, UPGRADES } from './data.js';

const money = (v) => `$${Math.round(v).toLocaleString('en-US')}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ROBBER_CARS = ['saloon', 'hatch', 'pickup'];
const GANG_NAMES = ['the Southside Vipers', 'the Harbor Kings', 'the Glades Boys', 'the Coral Street crew'];

export class Raids {
    constructor(game, biz) {
        this.game = game;
        this.biz = biz;
        this.cur = null;
        this.cars = null;          // (made the first time a raid needs them)
        this.hostiles = null;
        this.count = { live: 0, auto: 0, won: 0, lost: 0 };
    }
    reset() { if (this.cur && this.game.activities && this.game.activities.current === this.cur) this.game.activities.endActivity(''); this.cur = null; }

    // Can the player answer a raid at s now?
    canAnswer(s) {
        const g = this.game, A = g.activities;
        if (!A || g.state !== 'playing' || A.current || (g.missions && g.missions.current) || (g.police && g.police.wanted > 0)) return false;
        if ((g.range && g.range.active) || (g.crimes && ((g.crimes.busy && g.crimes.busy()) || g.crimes.freeze)) || g.noSwitch || (g.weapons && g.weapons.down)) return false;
        const P = g.playerPos(), d = Math.hypot(s.x - P.x, s.z - P.z);
        return d > 90 && d < 3500;
    }

    // A raid on business id now. type: 'gang', 'robber', 'vandals' or left to chance.
    // live: true forces a raid the player plays (when the player can), false settles it at once.
    trigger(id, type = null, live = null) {
        const B = this.biz, P = B.prop, s = P.byId.get(id), o = P.own[id];
        if (!s || !o || s.type !== 'biz') return false;
        if (this.cur) return false;
        const t = type || raidType(s.kind, s.price, Math.random());
        B.nextRaid = P.clock + RAID.gap * (0.8 + Math.random() * 0.6);
        const answer = live === null ? this.canAnswer(s) : live && this.canAnswer(s);
        if (!answer || o.w !== this.game.who) { this.auto(s, o, t); return 'auto'; }
        if (t === 'vandals') {
            // (property.js' own trouble: the small places)
            const r = P.tryTrouble(s);
            if (r) this.count.live++;
            return r ? 'vandals' : false;
        }
        return this.start(s, o, t) ? t : false;
    }

    // ------------------------------------------------------------------ a raid the player plays
    start(s, o, type) {
        const g = this.game, A = g.activities, B = this.biz, self = this;
        if (!this.cars) { this.cars = new MissionCars(g); this.hostiles = new Hostiles(g); }
        const P = g.playerPos(), dist = Math.hypot(s.x - P.x, s.z - P.z);
        const sec = o.up ? o.up.security || 0 : 0;
        const limit = Math.round(Math.max(60, Math.min(300, 45 + dist / 9)) * (1 + 0.15 * sec + (o.m ? MANAGER.time : 0)));
        const gang = GANG_NAMES[Math.floor(Math.random() * GANG_NAMES.length)];
        const c = this.cur = {
            kind: 'bizraid', type, site: s, gang, time: 0, limit, arrived: false, fight: 0, chase: 0, far: 0, rcar: null, carReq: null, spawned: false, hudT: 0, done: false,
            blip: { size: 7, edge: true, cat: 'objective', color: '#ff3b30', x: s.x, z: s.z, label: s.name, kind: type === 'gang' ? 'a rival gang is raiding your business: get there' : 'a robber is at your business: get there' },
            carBlip: { size: 6, edge: true, cat: 'objective', color: '#ff3b30', label: 'The robber', kind: 'the robber with your takings: stop the car' },
            update(dt) { self.update(this, dt); },
            blips(out) { if (this.rcar && g.vehicles.includes(this.rcar)) { const p = this.rcar.group.position; this.carBlip.x = p.x; this.carBlip.z = p.z; out.push(this.carBlip); } else out.push(this.blip); },
            onEnd() { self.end(this); },
        };
        A.current = c;
        A.setMarkersVisible(false);
        this.count.live++;
        B.refreshBlip(s);
        const who = o.m ? `${s.name} (manager)` : s.name;
        const text = type === 'gang' ? `${cap(gang)} are hitting ${s.name}! Get there within ${limit} s and fight them off.` : `A robber is cleaning out ${s.name}! Get there within ${limit} s and stop him.`;
        g.ui.big(type === 'gang' ? 'BUSINESS RAID' : 'ROBBERY', 2.4);
        g.ui.message(text, 6);
        if (g.audio && g.audio.beep) g.audio.beep(3);
        if (g.phone) {
            try { if (g.phone.ring) g.phone.ring(who, 4); } catch (e) { /* no call */ }
            try { if (g.phone.notify) g.phone.notify({ from: who, text, wp: { x: s.x, z: s.z, label: s.name }, quiet: true }); } catch (e) { /* the phone's own business */ }
        }
        B.note(`${s.name}: ${type === 'gang' ? `raided by ${gang}` : 'a robbery'}`);
        return true;
    }

    update(c, dt) {
        const g = this.game, A = g.activities, s = c.site, P = g.playerPos();
        if (c.done) return;
        if (g.input.consume('start')) { this.lost(c, 'You let them get on with it'); return; }
        c.time += dt;
        this.cars.update(dt);
        this.hostiles.update(dt);
        const d = Math.hypot(P.x - s.x, P.z - s.z);
        if (!c.arrived) {
            A.gpsTarget = s; A.gpsLabel = s.name;
            if (c.time > c.limit) { this.lost(c, 'Too late'); return; }
            if (d < 160) this.arrive(c);
        } else if (c.type === 'gang') {
            c.fight += dt;
            const alive = this.hostiles.alive(), placed = this.hostiles.list.some((h) => h.p || h.dead);
            if (alive === 0 && this.hostiles.list.length) { this.won(c, 'They are down'); return; }
            // (no crowd to make them from: they run when the player comes close, as vandals do)
            if (!placed && c.fight > 3 && d < 28) { this.won(c, 'They see you coming and run for it'); return; }
            if (c.fight > RAID.fight) { this.lost(c, 'They got away with the takings'); return; }
            A.gpsTarget = s; A.gpsLabel = s.name;
        } else {
            // the robber: away in a car; stop it (wreck it, box it in) and walk up to it
            const car = c.rcar;
            if (car && g.vehicles.includes(car)) {
                const p = car.group.position, dc = Math.hypot(P.x - p.x, P.z - p.z);
                const stopped = car.wreck || car.fire || (car.ai && car.ai.stopped) || car.damage >= 0.55 || (car.speed < 1.5 && c.chase > 6);
                if (stopped) { if (car.ai) car.ai.stopped = true; if (dc < 9) { this.won(c, 'You got the takings back'); return; } }
                c.chase += dt;
                c.far = dc > 650 ? c.far + dt : 0;
                if (c.far > 6 || c.chase > RAID.chase) { this.lost(c, 'The robber got away'); return; }
                A.gpsTarget = { x: p.x, z: p.z }; A.gpsLabel = 'The robber';
            } else if (c.rcar) { this.won(c, 'The robber is stopped'); return; }
            else if (c.time > c.limit + 20) { this.lost(c, 'The robber got away'); return; }
        }
        c.hudT -= dt;
        if (c.hudT > 0) return;
        c.hudT = 0.2;
        const head = c.type === 'gang' ? `BUSINESS RAID &middot; ${esc(s.name)}` : `ROBBERY &middot; ${esc(s.name)}`;
        let big, small;
        if (!c.arrived) { big = d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`; small = `${Math.max(0, Math.ceil(c.limit - c.time))} s to get there`; }
        else if (c.type === 'gang') { big = `${this.hostiles.alive()} left`; small = `fight them off &middot; ${Math.max(0, Math.ceil(RAID.fight - c.fight))} s before they are gone with the cash`; }
        else { const car = c.rcar; const stopped = car && car.ai && car.ai.stopped; big = !car ? 'he is getting away' : stopped ? 'walk up to the car' : 'stop the car'; small = `${Math.max(0, Math.ceil(RAID.chase - c.chase))} s`; }
        g.ui.mission(`${head}<br><span style="font-size:26px">${big}</span><br><span style="font-size:14px">${small} &middot; E lets it go</span>`);
    }
    arrive(c) {
        const g = this.game, s = c.site, o = this.biz.prop.own[s.id];
        c.arrived = true;
        const ox = s.out[0], oz = s.out[1];             // (from the road towards the lot)
        if (c.type === 'gang') {
            const sec = o && o.up ? o.up.security || 0 : 0;
            const n = Math.max(2, Math.min(4, 2 + Math.floor(s.price / RAID.crewPer) - (sec >= 2 ? 1 : 0)));
            for (let k = 0; k < n; k++) {
                const side = (k - (n - 1) / 2) * 3.2;
                const x = s.x + ox * (3 + (k % 2) * 2.5) - oz * side, z = s.z + oz * (3 + (k % 2) * 2.5) + ox * side;
                this.hostiles.add(x, z, { yaw: Math.atan2(-ox, -oz), hp: 60, accuracy: 0.2, range: 38, tag: 'raider' });
            }
            g.ui.message(`${cap(c.gang)}: ${n} of them at the door. Take them down.`, 4);
        } else {
            const kind = ROBBER_CARS[Math.floor(Math.random() * ROBBER_CARS.length)];
            c.carReq = this.cars.spawn({ kind, paint: 0x23262b, mode: 'flee', speed: 21, hp: 0.55 }, s.kx, s.kz, s.kyaw, (car) => { c.rcar = car; car.robber = true; });
            g.ui.message('The robber is getting into a car with your takings. Stop him!', 4);
        }
        if (g.audio && g.audio.beep) g.audio.beep(2);
    }

    // ------------------------------------------------------------------ outcomes
    dayOf(s, o) { return this.biz.prop.dayRate(s, o); }
    won(c, why) {
        const g = this.game, s = c.site, B = this.biz, o = B.prop.own[s.id];
        c.done = true;
        let reward = 0;
        if (o) { reward = Math.round(this.dayOf(s, o) * RAID.reward); o.rd = (o.rd || 0) + 1; if (o.w === g.who) g.money += reward; }
        this.count.won++;
        B.note(`${s.name}: raid stopped`, reward);
        g.ui.big('RAID STOPPED', 2.4);
        if (g.audio && g.audio.cash) g.audio.cash();
        g.activities.endActivity(`${why}. ${s.name} is safe${reward ? `: the insurer pays ${money(reward)}` : ''}`);
        if (g.autosaveSoon) g.autosaveSoon('business');
    }
    // what a lost raid costs a business (also used when it is settled at once)
    penalty(s, o) {
        const P = this.biz.prop;
        P.settle(s, o);
        const day = this.dayOf(s, o);
        const take = Math.round(Math.max(o.c * RAID.safeShare, day * 0.5));
        let lost = take;
        if (o.c >= take) o.c -= take;
        else { lost = Math.round(o.c); o.c = 0; }
        o.full = false;
        o.sl = P.clock + RAID.stockHours;
        o.rl = (o.rl || 0) + 1;
        this.biz.factors(s, o);
        return lost;
    }
    lost(c, why) {
        const g = this.game, s = c.site, B = this.biz, o = B.prop.own[s.id];
        c.done = true;
        const lost = o ? this.penalty(s, o) : 0;
        this.count.lost++;
        B.note(`${s.name}: raid lost, ${money(lost)} and the stock`, -lost);
        g.activities.endActivity(`${why}: ${s.name} loses ${money(lost)} from the safe and its stock for a day`);
        if (g.autosaveSoon) g.autosaveSoon('business');
    }
    // nobody there to answer: the guards and the manager, or the loss
    auto(s, o, type) {
        const g = this.game, B = this.biz;
        this.count.auto++;
        const chance = guardChance(o.up, !!o.m);
        const who = o.m ? `${s.name} (manager)` : s.name;
        const what = type === 'gang' ? 'A rival gang hit' : type === 'robber' ? 'A robber hit' : 'Vandals hit';
        let text;
        if (Math.random() < chance) {
            o.rd = (o.rd || 0) + 1;
            this.count.won++;
            text = `${what} ${s.name}, but ${o.up && o.up.security ? `the ${UPGRADES.security.levels[Math.max(0, (o.up.security || 1) - 1)].toLowerCase().replace(/^a /, '')}` : 'the staff'} saw them off. Nothing lost.`;
            B.note(`${s.name}: a raid stopped by the guards`);
        } else {
            const lost = this.penalty(s, o);
            this.count.lost++;
            text = `${what} ${s.name} while you were away: ${money(lost)} gone from the safe and the stock with it. Better security makes this rarer.`;
            B.note(`${s.name}: raided while away, ${money(lost)} lost`, -lost);
        }
        if (o.w === g.who && g.phone) {
            try { if (g.phone.ring && g.state === 'playing') g.phone.ring(who, 3); } catch (e) { /* no call */ }
            try { if (g.phone.notify) g.phone.notify({ from: who, text, wp: { x: s.x, z: s.z, label: s.name } }); } catch (e) { /* the phone's own business */ }
        }
        this.lastAuto = text;
        if (g.autosaveSoon) g.autosaveSoon('business');
        return text;
    }
    end(c) {
        if (this.hostiles) this.hostiles.clear();
        if (this.cars) this.cars.clear();
        if (this.cur === c) this.cur = null;
        this.biz.refreshBlip(c.site);
    }
}

const cap = (t) => t.replace(/^(.)/, (m) => m.toUpperCase());
