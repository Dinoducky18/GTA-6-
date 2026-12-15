// Homes and businesses the player can buy. propsites.js chooses where they stand (by rule,
// the same in every game); this file sells them and runs them.
//
// Who owns what: whoever of the four characters pays for a place owns it. Only the owner
// collects a business's takings, upgrades it, does its job and is called when there is
// trouble; the takings go on building up whoever is played. The other three are guests in
// every home: they may sleep there, use the garage (one garage per home, shared), the
// locker (with their own money) and the wardrobe.
//
// A home: sleep (six hours pass, health comes back, the game saves), the place to wake
// after hospital or an arrest when it is nearer than the hospital or the station, a
// garage for two to six cars, a locker for ammunition at shop prices, the wardrobe. The
// beds in the building it belongs to are the player's too (world/interiors/interact.js).
//
// A business: money builds up in its safe with the time played, up to a cap, and is
// worked out when it is asked for (never ticked each frame); three upgrades; one job
// that can be done again and again and raises the takings by half for a game day; and
// now and then trouble (get there in time or lose a day's takings).
//
// The property clock: one game hour for every thirty seconds of play (a day of twelve
// minutes, the game's default day), whatever "Length of a day" is set to and whatever
// the clock keys do, so that earnings cannot be hurried by a setting. A night's sleep at
// a home counts its six hours once in eighteen.
//
// For other code (the phone uses these):
//   game.property.list()        [{ id, name, kind, county, x, z, price, owned, income, cash, ... }]
//   game.property.buy(id)       true, or the reason it did not go through (a string)
//   game.property.collect(id)   true, or the reason
//   game.property.upgrade(id), .startJob(id), .sleep(id), .sites, .own, .clock
//   game.properties.owns(id), .give(id)   what missions.js asks for: a place by id or kind

import * as THREE from 'three';
import { planProperty, BIZ } from './propsites.js';
import { btn } from './panel.js';
import { SPECS, modelName } from '../vehicles/carmodels.js';
import { GUNS, CALIBRES } from '../data/guns.js';
import { COUNTIES, WORLD } from '../world/plan.js';
import { DEFAULT_TUNE } from '../vehicles/car.js';
import { cleanBuild } from '../vehicles/carbuild.js';
import { saveLook, restoreDamage } from '../vehicles/crumple.js';      // what a crash looks like, kept with the car
import { ICONS as MAP_ICONS } from '../ui/maps.js';
// (round 11, the business empire: upgrades, managers, raids, more jobs, the phone app)
import { EXTRA_JOBS, SECOND_JOBS } from './business/data.js';
import { installBusiness } from './business/index.js';

const money = (v) => `$${Math.round(v).toLocaleString('en-US')}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---- the numbers (the README has them as a table)
export const HOURS_PER_SECOND = 1 / 30;            // the property clock: a game day is twelve minutes of play
export const TIERS = [
    { name: 'As bought', cost: 0, mult: 1, cap: 1.5 },
    { name: 'New equipment', cost: 0.35, mult: 1.3, cap: 2 },
    { name: 'More staff, longer hours', cost: 0.6, mult: 1.65, cap: 2.5 },
    { name: 'A full refit', cost: 0.9, mult: 2.1, cap: 3 },
];
export const JOB_BOOST = 0.5, JOB_HOURS = 24;
const SLEEP_HOURS = 6, SLEEP_EVERY = 18;
const KERB = [0, 6.5, -6.5, 13, -13, 19.5];           // where a car from the garage may stand, along the kerb from the board
const SIGN_R = 170, NSIGN = 3, REACH = 3.4, REACH_CAR = 9;
const TROUBLE_FIRST = [30, 60], TROUBLE_NEXT = [40, 80];        // game hours of the property clock between two calls

// What each kind of business's job is. mode: fare (pick someone up, take them where they
// are going), fetch (collect something and bring it back), deliver (two drops), wreck
// (bring a wreck back), boat, flight.
const JOBS = {
    taxi: { mode: 'fare', title: 'A fare', a: 'A fare is waiting', b: 'Take the fare there', what: 'Pick up a fare and take them where they are going' },
    bar: { mode: 'fetch', title: 'Delivery run', a: 'Collect the kegs at the wholesaler', what: 'Collect this week\'s kegs and bring them back' },
    club: { mode: 'fetch', title: 'Equipment run', a: 'Collect the sound gear', what: 'Collect tonight\'s sound gear and bring it back' },
    gym: { mode: 'fetch', title: 'Equipment run', a: 'Collect the new weights', what: 'Collect a load of new weights and bring it back' },
    bowling: { mode: 'fetch', title: 'Supply run', a: 'Collect the crate of pins', what: 'Collect a crate of pins and shoes and bring it back' },
    arcade: { mode: 'fetch', title: 'Repair run', a: 'Collect the mended cabinet', what: 'Collect a mended cabinet from the workshop and bring it back' },
    cinema: { mode: 'fetch', title: 'Film run', a: 'Collect this week\'s film', what: 'Collect this week\'s film from the distributor and bring it back' },
    drivein: { mode: 'fetch', title: 'Film run', a: 'Collect this week\'s film', what: 'Collect this week\'s film from the distributor and bring it back' },
    carwash: { mode: 'fetch', title: 'Supply run', a: 'Collect the drums of wax', what: 'Collect drums of shampoo and wax and bring them back' },
    store: { mode: 'fetch', title: 'Stock run', a: 'Collect the stock', what: 'Collect the week\'s stock from the wholesaler and bring it back' },
    diner: { mode: 'fetch', title: 'Market run', a: 'Collect the fresh produce', what: 'Collect fresh produce and bring it back' },
    campsite: { mode: 'fetch', title: 'Supply run', a: 'Collect firewood and gas bottles', what: 'Collect firewood and gas bottles and bring them back' },
    petrol: { mode: 'fetch', title: 'Shop run', a: 'Collect the stock for the shop', what: 'Collect stock for the forecourt shop and bring it back' },
    bodyshop: { mode: 'fetch', title: 'Parts run', a: 'Collect the paint and panels', what: 'Collect paint and panels from the supplier and bring them back' },
    motel: { mode: 'fetch', title: 'Laundry run', a: 'Collect the linen at the laundry', what: 'Collect clean linen from the laundry and bring it back' },
    clubhouse: { mode: 'fetch', title: 'Greenkeeper\'s run', a: 'Collect the turf and the flags', what: 'Collect turf and flags and bring them back' },
    farm: { mode: 'deliver', title: 'Produce round', a: 'First drop', b: 'Second drop', what: 'Take the produce to two customers' },
    vineyard: { mode: 'deliver', title: 'Wine round', a: 'First drop', b: 'Second drop', what: 'Take cases of wine to two customers' },
    sawmill: { mode: 'deliver', title: 'Timber round', a: 'First drop', b: 'Second drop', what: 'Take timber to two building sites' },
    warehouse: { mode: 'deliver', title: 'Pallet round', a: 'First drop', b: 'Second drop', what: 'Take two pallets to their customers' },
    scrapyard: { mode: 'wreck', title: 'Bring in a wreck', a: 'The wreck', what: 'Find the wreck, get in and drive it back to the yard' },
    marina: { mode: 'boat', title: 'Boat delivery', a: 'The yacht at anchor', what: 'Take a boat out to a yacht at anchor and come back' },
    boathouse: { mode: 'boat', title: 'Boat delivery', a: 'The anglers on the water', what: 'Take a boat out to the anglers and come back' },
    hangar: { mode: 'flight', title: 'Cargo flight', a: 'The drop zone', what: 'Fly over the drop zone, come back, land and stop' },
    airstrip: { mode: 'flight', title: 'Cargo flight', a: 'The drop zone', what: 'Fly over the drop zone, come back, land and stop' },
    ...EXTRA_JOBS,          // (the kinds added by the business empire: business/data.js)
};
const NEED = { car: 'a car', boat: 'a boat', plane: 'an aircraft', airboat: 'an airboat', any: 'nothing in particular' };
const WRECKS = ['saloon', 'hatch', 'van', 'pickup'];
const STOLEN = ['saloon', 'hatch', 'pickup'];

export class Property {
    constructor(game) {
        this.game = game;
        this.world = game.world;
        this.perfName = 'property';
        this.clock = 0;                 // game hours of the property clock since this game began
        this.sleptAt = -1e6;
        this.nextTrouble = Infinity;
        this.own = {};                  // id -> { w (who), t (tier), c (in the safe at a), a (clock), b (boosted until), n (collected in all), u (spent on upgrades), j (jobs done), cars: [] }
        this.spares = [];               // cars taken out of a garage that are not the player's own car
        this.at = null; this.atMode = '';
        this.nearT = 0; this.slowT = 0; this.hudT = 0;
        this._offer = { pri: 5, text: '', e: () => this.use() };
        this.near = new Array(NSIGN).fill(null);
        this._nd = new Float64Array(NSIGN);

        const act = game.activities, map = act && act.map;
        const existing = [];
        if (act) for (const m of act.markers) if (!m.hidden) existing.push({ x: m.x, z: m.z });
        if (map) for (const s of map.sites) existing.push({ x: s.x, z: s.z });
        let sites = [];
        try { sites = planProperty(this.world.plan, this.world.content, { existing, sites: map ? map.sites : [] }); } catch (e) { console.warn('property: no places', e); }
        this.sites = sites;
        this.byId = new Map();
        for (const s of sites) {
            this.byId.set(s.id, s);
            s.ver = 0;
            s.countyName = COUNTIES[s.county] ? COUNTIES[s.county].name : '';
            s.blip = { x: s.x, z: s.z, size: 4.5 };
            if (s.type === 'biz') { s.job = JOBS[s.kind] || JOBS.store; s.jobs = SECOND_JOBS[s.kind] ? [s.job, SECOND_JOBS[s.kind]] : [s.job]; }
            this.blipOf(s);
        }
        this.homesByBuilding = new Map();
        for (const s of sites) if (s.type === 'home' && s.building >= 0) this.homesByBuilding.set(s.building, s);
        this.buildSigns();
        this.mapKinds();
        this.screen();
        // nothing parks or stands where a sign's kerb is
        if (game.parked) for (const s of sites) game.parked.clearAround(s.kx, s.kz, 3.5);
    }

    // ------------------------------------------------------------------ names
    whoName(i) {
        const g = this.game;
        if (g.roster && g.roster.chars[i]) return g.roster.chars[i].def.short || g.roster.chars[i].name;
        return (g.loadouts[i] && g.loadouts[i].name) || 'Player';
    }
    ownerText(o) { return o.w === this.game.who ? 'yours' : `${this.whoName(o.w)}'s`; }

    // ------------------------------------------------------------------ the money of a business
    // (the business empire, business/index.js, multiplies in the upgrades, the manager,
    // the stock, and the district, the hour, the weather and the reputation: `biz`)
    rate(s, o) { return s.income * TIERS[o.t].mult * (this.biz ? this.biz.mult(s, o) : 1); }
    // a day's takings on average (without the hour of the day): what the phone calls "a day"
    dayRate(s, o) { return s.income * TIERS[o.t].mult * (this.biz ? this.biz.avgMult(s, o) : 1); }
    cap(s, o) { return Math.round(this.dayRate(s, o) * TIERS[o.t].cap * (this.biz ? this.biz.capMult(o) : 1)); }
    cash(s, o) {
        const t = this.clock, el = t - o.a;
        if (!(el > 0)) return o.c;
        const r = this.rate(s, o) / 24;
        const boosted = Math.max(0, Math.min(el, o.b - o.a));
        return Math.min(this.cap(s, o), o.c + r * el + r * JOB_BOOST * boosted);
    }
    settle(s, o) {
        if (this.clock > o.a) {
            const c0 = o.c;
            o.c = this.cash(s, o); o.a = this.clock;
            if (this.biz) this.biz.earned(s, o, o.c - c0);     // (the earnings chart)
        }
    }
    boosted(o) { return o.b > this.clock; }
    value(s, o) { return s.price + (o.u || 0); }

    // ------------------------------------------------------------------ the interface
    list() {
        return this.sites.map((s) => {
            const o = this.own[s.id];
            const biz = s.type === 'biz';
            return {
                id: s.id, name: s.name, kind: biz ? s.kind : 'home', county: s.countyName, x: s.x, z: s.z, price: s.price,
                owned: !!o, income: biz ? Math.round(o ? this.rate(s, o) : s.income * (this.biz ? this.biz.projected(s) : 1)) : 0, cash: biz && o ? Math.floor(this.cash(s, o)) : 0,
                day: biz ? Math.round(o ? this.dayRate(s, o) : s.income * (this.biz ? this.biz.projected(s) : 1)) : 0,
                type: s.type, label: s.label, district: s.district, countyId: s.county, owner: o ? o.w : -1, ownerName: o ? this.whoName(o.w) : '', mine: !!o && o.w === this.game.who,
                tier: o ? o.t : 0, cap: biz && o ? this.cap(s, o) : 0, boosted: !!o && this.boosted(o), slots: s.slots || 0, cars: o && o.cars ? o.cars.length : 0, value: o ? this.value(s, o) : s.price,
            };
        });
    }

    buy(id) {
        const g = this.game, s = this.byId.get(id);
        if (!s) return 'There is no such place';
        const o = this.own[id];
        if (o) return o.w === g.who ? 'It is yours already' : `${this.whoName(o.w)} owns it`;
        if (!(g.money >= s.price)) return `Not enough money: it costs ${money(s.price)}`;
        g.money -= s.price;
        if (g.audio) g.audio.cash();
        this.own[id] = { w: g.who, t: 0, c: 0, a: this.clock, b: 0, n: 0, u: 0, j: 0, cars: [] };
        s.ver++;
        this.blipOf(s);
        g._blipT = -1;
        if (s.type === 'biz' && !Number.isFinite(this.nextTrouble)) this.nextTrouble = this.clock + rnd(TROUBLE_FIRST);
        if (g.state === 'playing' || g.state === 'modal') { g.ui.big(s.type === 'home' ? 'HOME BOUGHT' : 'BUSINESS BOUGHT', 2.5); g.ui.message(`${s.name} is yours`, 4); }
        this.nearT = 0;
        if (g.autosaveSoon) g.autosaveSoon('property');
        return true;
    }

    collect(id) {
        const g = this.game, s = this.byId.get(id), o = this.own[id];
        if (!s || s.type !== 'biz') return 'There is nothing to collect there';
        if (!o) return 'You do not own it';
        if (o.w !== g.who) return `Only ${this.whoName(o.w)} collects there`;
        this.settle(s, o);
        const n = Math.floor(o.c);
        if (n <= 0) return 'The safe is empty';
        o.c -= n; o.n = (o.n || 0) + n; o.full = false;
        g.money += n;
        if (g.audio) g.audio.cash();
        if (g.autosaveSoon) g.autosaveSoon('property');
        return true;
    }

    upgrade(id) {
        const g = this.game, s = this.byId.get(id), o = this.own[id];
        if (!s || s.type !== 'biz' || !o) return 'You do not own it';
        if (o.w !== g.who) return `Only ${this.whoName(o.w)} can do that`;
        if (o.t >= TIERS.length - 1) return 'There is nothing more to add';
        const cost = Math.round(s.price * TIERS[o.t + 1].cost);
        if (!(g.money >= cost)) return `Not enough money: that costs ${money(cost)}`;
        this.settle(s, o);          // what built up until now was earned at the old rate
        g.money -= cost;
        if (g.audio) g.audio.cash();
        o.t++; o.u = (o.u || 0) + cost;
        if (g.autosaveSoon) g.autosaveSoon('property');
        return true;
    }

    // ------------------------------------------------------------------ saving
    serialize() {
        const own = {};
        // (a car taken out of a garage and left standing goes back in with the save: a load
        // would lose it, cars in the world are not kept)
        const back = new Map();
        for (const v of this.spares) {
            if (!this.game.vehicles.includes(v) || v === this.game.ownCar || !v.propHome) continue;
            const o = this.own[v.propHome], s = this.byId.get(v.propHome);
            if (!o || !s) continue;
            const l = back.get(v.propHome) || []; back.set(v.propHome, l);
            if (o.cars.length + l.length < s.slots) l.push(this.carRecord(v));
        }
        for (const id of Object.keys(this.own)) {
            const o = this.own[id];
            own[id] = { w: o.w, t: o.t, c: Math.round(o.c * 100) / 100, a: Math.round(o.a * 1000) / 1000, b: Math.round(o.b * 1000) / 1000, n: Math.round(o.n || 0), u: Math.round(o.u || 0), j: o.j || 0, cars: o.cars.concat(back.get(id) || []) };
            if (this.biz) this.biz.packOwn(o, own[id]);          // (upgrades, manager, stock, the chart)
        }
        const out = { v: 1, clock: Math.round(this.clock * 1000) / 1000, slept: Math.round(this.sleptAt * 1000) / 1000, next: Number.isFinite(this.nextTrouble) ? Math.round(this.nextTrouble * 100) / 100 : null, own };
        if (this.biz) out.biz = this.biz.serialize();
        return out;
    }

    // A save without the key (an older game, or a new one): nothing owned.
    load(d) {
        const g = this.game;
        this.own = {}; this.clock = 0; this.sleptAt = -1e6; this.nextTrouble = Infinity;
        this.spares.length = 0; this.at = null; this.trouble = null;
        const num = (v, lo, hi, dflt) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : dflt);
        if (d && typeof d === 'object') {
            this.clock = num(d.clock, 0, 1e9, 0);
            this.sleptAt = num(d.slept, -1e6, this.clock, -1e6);
            const nx = num(d.next, 0, 1e9, NaN);
            const src = d.own && typeof d.own === 'object' ? d.own : {};
            for (const id of Object.keys(src)) {
                const s = this.byId.get(id), q = src[id];
                if (!s || !q || typeof q !== 'object') continue;
                const o = { w: Math.round(num(q.w, 0, Math.max(0, g.loadouts.length - 1), 0)), t: Math.round(num(q.t, 0, TIERS.length - 1, 0)), c: 0, a: num(q.a, 0, this.clock + 24, this.clock), b: num(q.b, 0, this.clock + JOB_HOURS, 0), n: num(q.n, 0, 1e12, 0), u: num(q.u, 0, 1e9, 0), j: Math.round(num(q.j, 0, 1e6, 0)), cars: [] };
                if (s.type === 'biz') o.c = num(q.c, 0, this.cap(s, o), 0);
                else { o.t = 0; o.b = 0; }
                if (s.type === 'home' && Array.isArray(q.cars)) for (const c of q.cars) { const r = cleanCar(c); if (r && o.cars.length < s.slots) o.cars.push(r); }
                if (s.type === 'biz' && this.biz) this.biz.unpackOwn(q, o);     // (a save from before the empire: none of it, the defaults)
                this.own[id] = o;
            }
            const anyBiz = Object.keys(this.own).some((id) => this.byId.get(id).type === 'biz');
            this.nextTrouble = anyBiz ? (Number.isFinite(nx) ? Math.max(nx, this.clock + 2) : this.clock + rnd(TROUBLE_FIRST)) : Infinity;
        }
        if (this.biz) this.biz.load(d && typeof d === 'object' ? d.biz : null);
        for (const s of this.sites) { s.ver++; this.blipOf(s); }
        this.nearT = 0;
    }

    // ------------------------------------------------------------------ the maps
    mapKinds() {
        const ui = this.game.ui;
        if (!ui || !ui.mapCategory) return;
        const sign = (c) => { c.fillRect(-0.85, -0.85, 1.7, 1.05); c.fillRect(-0.1, 0.2, 0.2, 0.75); };
        const till = (c) => { c.fillRect(-0.85, -0.1, 1.7, 0.95); c.fillRect(-0.55, -0.85, 1.1, 0.6); c.fillStyle = 'rgba(255,255,255,0.8)'; c.fillRect(-0.4, -0.72, 0.8, 0.3); };
        ui.mapCategory('homesale', { name: 'Homes for sale', kind: 'home for sale', color: '#8fe3a0', icon: 'homesale', draw: sign });
        ui.mapCategory('bizsale', { name: 'Businesses for sale', kind: 'business for sale', color: '#ffc837', icon: 'bizsale', draw: sign });
        ui.mapCategory('property', { name: 'Owned property', kind: 'owned property' });
        if (!MAP_ICONS.till) MAP_ICONS.till = till;
    }
    // What the maps say of a place (one object per place, changed when it is bought).
    blipOf(s) {
        const b = s.blip, o = this.own[s.id], biz = s.type === 'biz';
        if (!o) {
            b.cat = biz ? 'bizsale' : 'homesale'; b.icon = biz ? 'bizsale' : 'homesale'; b.color = biz ? '#ffc837' : '#8fe3a0';
            b.label = s.name;
            b.kind = biz ? `business for sale: ${s.label.toLowerCase()}, ${money(s.price)}, ${money(s.income)} a day` : `home for sale: ${money(s.price)}, a garage for ${s.slots} cars`;
        } else {
            b.cat = 'property'; b.icon = biz ? 'till' : 'house'; b.color = o.w === this.game.who ? '#6dffb0' : '#9fd8c0';
            b.label = `${s.name} (${this.ownerText(o)})`;
            b.kind = biz ? `${this.whoName(o.w)}'s business: ${s.label.toLowerCase()}, collect its takings here` : `${this.whoName(o.w)}'s home: sleep, garage, locker, wardrobe`;
            if (biz && this.biz) this.biz.blipOf(s, o, b);     // (the legend's "Your businesses", a raid in red)
        }
    }
    blips(out) {
        // (whose it is reads differently when another character is played)
        if (this._who !== this.game.who) { this._who = this.game.who; for (const s of this.sites) if (this.own[s.id]) { this.blipOf(s); s.ver++; } }
        for (const s of this.sites) out.push(s.blip);
    }

    // ------------------------------------------------------------------ the signs
    // A board on a post, drawn for the three places nearest the player within 170 m: one
    // draw call each, their texture painted again only when another place takes the board.
    buildSigns() {
        const g = this.game;
        this.group = new THREE.Group();
        this.group.name = 'property: signs';
        g.scene.add(this.group);
        const W = 1.9, Y0 = 1.5, Y1 = 2.75, V0 = 20 / 192, pv = 8 / 192;
        const pos = [], uv = [];
        const quad = (a, b, c, d, u) => { for (const [p, t] of [[a, u[0]], [b, u[1]], [c, u[2]], [a, u[0]], [c, u[2]], [d, u[3]]]) { pos.push(p[0], p[1], p[2]); uv.push(t[0], t[1]); } };
        const face = [[0, V0], [1, V0], [1, 1], [0, 1]], dark = [[0.5, pv], [0.5, pv], [0.5, pv], [0.5, pv]];
        quad([-W / 2, Y0, 0.04], [W / 2, Y0, 0.04], [W / 2, Y1, 0.04], [-W / 2, Y1, 0.04], face);
        quad([W / 2, Y0, -0.04], [-W / 2, Y0, -0.04], [-W / 2, Y1, -0.04], [W / 2, Y1, -0.04], face);
        const p = 0.06;      // the post, and the board's top and side edges
        quad([-p, 0, p], [p, 0, p], [p, Y0, p], [-p, Y0, p], dark); quad([p, 0, -p], [-p, 0, -p], [-p, Y0, -p], [p, Y0, -p], dark);
        quad([p, 0, p], [p, 0, -p], [p, Y0, -p], [p, Y0, p], dark); quad([-p, 0, -p], [-p, 0, p], [-p, Y0, p], [-p, Y0, -p], dark);
        quad([-W / 2, Y1, 0.04], [W / 2, Y1, 0.04], [W / 2, Y1, -0.04], [-W / 2, Y1, -0.04], dark);
        quad([W / 2, Y0, 0.04], [W / 2, Y0, -0.04], [W / 2, Y1, -0.04], [W / 2, Y1, 0.04], dark); quad([-W / 2, Y0, -0.04], [-W / 2, Y0, 0.04], [-W / 2, Y1, 0.04], [-W / 2, Y1, -0.04], dark);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.computeBoundingSphere();
        this.signs = [];
        for (let i = 0; i < NSIGN; i++) {
            const cv = document.createElement('canvas'); cv.width = 256; cv.height = 192;
            const tex = new THREE.CanvasTexture(cv);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = 2;
            const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
            const mesh = new THREE.Mesh(geo, mat);
            mesh.visible = false; mesh.castShadow = false; mesh.receiveShadow = false;
            mesh.matrixAutoUpdate = false;
            this.group.add(mesh);
            this.signs.push({ mesh, mat, tex, cv, ctx: cv.getContext('2d'), site: null, ver: -1 });
        }
    }
    paintSign(sg, s) {
        const c = sg.ctx, o = this.own[s.id];
        c.fillStyle = '#20242c'; c.fillRect(0, 172, 256, 20);
        c.fillStyle = '#f6f8ff'; c.fillRect(0, 0, 256, 172);
        c.fillStyle = o ? '#00abeb' : '#051a53'; c.fillRect(0, 0, 256, 50);
        c.strokeStyle = '#051a53'; c.lineWidth = 6; c.strokeRect(3, 3, 250, 166);
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = o ? '#051a53' : '#ffc837';
        c.font = '800 30px system-ui, Arial, sans-serif';
        c.fillText(o ? `${this.whoName(o.w).toUpperCase()}'S` : 'FOR SALE', 128, 27, 236);
        c.fillStyle = '#051a53';
        // the name on one or two lines
        const words = s.name.split(' ');
        c.font = '700 21px system-ui, Arial, sans-serif';
        let l1 = s.name, l2 = '';
        if (c.measureText(l1).width > 236 && words.length > 1) {
            l1 = ''; let k = 0;
            while (k < words.length && c.measureText(`${l1} ${words[k]}`.trim()).width <= 236) { l1 = `${l1} ${words[k]}`.trim(); k++; }
            l2 = words.slice(k).join(' ');
        }
        c.fillText(l1, 128, l2 ? 70 : 80, 240);
        if (l2) c.fillText(l2, 128, 94, 240);
        if (o) {
            c.font = '700 22px system-ui, Arial, sans-serif'; c.fillStyle = '#0a7f4f';
            c.fillText(s.type === 'biz' ? s.label : 'Home', 128, 138, 236);
        } else {
            c.font = '800 40px system-ui, Arial, sans-serif'; c.fillStyle = '#c8102e';
            c.fillText(money(s.price), 128, 136, 236);
        }
        sg.tex.needsUpdate = true;
    }

    // The places nearest the player: which get a board, and which one the player stands at.
    refresh(P) {
        const g = this.game, near = this.near, nd = this._nd;
        for (let i = 0; i < NSIGN; i++) { near[i] = null; nd[i] = SIGN_R * SIGN_R; }
        for (const s of this.sites) {
            const dx = s.x - P.x, dz = s.z - P.z, d2 = dx * dx + dz * dz;
            if (d2 >= nd[NSIGN - 1]) continue;
            let k = NSIGN - 1;
            while (k > 0 && d2 < nd[k - 1]) { nd[k] = nd[k - 1]; near[k] = near[k - 1]; k--; }
            nd[k] = d2; near[k] = s;
        }
        const show = g.state !== 'title';
        const dim = 1 - 0.55 * (this.world.sky ? this.world.sky.dusk || 0 : 0);
        for (let i = 0; i < NSIGN; i++) {
            const sg = this.signs[i], s = near[i];
            if (!s || !show) { if (sg.mesh.visible) sg.mesh.visible = false; continue; }
            if (sg.site !== s || sg.ver !== s.ver) {
                if (s.y === undefined) s.y = this.world.groundAt(s.x, s.z);
                sg.site = s; sg.ver = s.ver;
                sg.mesh.position.set(s.x, s.y, s.z); sg.mesh.rotation.set(0, s.yaw, 0); sg.mesh.updateMatrix();
                this.paintSign(sg, s);
            }
            sg.mat.color.setScalar(dim);
            if (!sg.mesh.visible) sg.mesh.visible = true;
        }
        // standing at one (on foot, at the board), or stopped beside an owned home (the garage)
        let at = null, mode = '';
        const s = near[0];
        if (s && !(g.activities && g.activities.current) && !(g.range && g.range.active)) {
            if (s.y === undefined) s.y = this.world.groundAt(s.x, s.z);
            if (g.mode === 'foot') { if (nd[0] < REACH * REACH && Math.abs(P.y - s.y) < 5) { at = s; mode = 'sign'; } }
            else if (g.vehicle && s.type === 'home' && this.own[s.id] && Math.min(nd[0], (s.kx - P.x) ** 2 + (s.kz - P.z) ** 2) < REACH_CAR * REACH_CAR) { at = s; mode = 'garage'; }
        }
        this.at = at; this.atMode = mode;
        if (at) this._offer.text = this.promptFor(at, mode);
    }
    promptFor(s, mode) {
        const o = this.own[s.id];
        if (!o) return `E: ${s.name}: for sale, ${money(s.price)}`;
        if (mode === 'garage') return `E: the garage of ${s.name} (${o.cars.length} of ${s.slots} cars)`;
        if (s.type === 'home') return `E: ${s.name} (${this.ownerText(o)}): sleep, garage, locker`;
        return o.w === this.game.who ? `E: ${s.name}: ${money(Math.floor(this.cash(s, o)))} in the safe` : `E: ${s.name} (${this.ownerText(o)})`;
    }

    // ------------------------------------------------------------------ the frame
    update(dt, game) {
        this.clock += dt * HOURS_PER_SECOND;
        this.nearT -= dt;
        if (this.nearT <= 0) { this.nearT = 0.25; this.refresh(game.playerPos()); }
        if (this.at) {
            const C = game.crimes;
            if (C && C.offer) C.offer(this._offer);
            else { game.ui.hint(this._offer.text); if (game.input.consume('start')) this.use(); }
        }
        this.slowT -= dt;
        if (this.slowT <= 0) { this.slowT = 1; this.second(game); }
    }

    // Once a second: cars left standing, safes that are full, trouble, the phone.
    second(game) {
        const P = game.playerPos();
        for (let i = this.spares.length - 1; i >= 0; i--) {
            const v = this.spares[i];
            if (!game.vehicles.includes(v) || v === game.ownCar) { this.spares.splice(i, 1); continue; }
            if (v === game.vehicle) continue;
            const p = v.group.position;
            if ((p.x - P.x) ** 2 + (p.z - P.z) ** 2 > 320 * 320) { this.spares.splice(i, 1); this.bringBack(v); }
        }
        for (const s of this.sites) {
            const o = this.own[s.id];
            if (!o || s.type !== 'biz' || o.w !== game.who || o.full) continue;
            if (this.cash(s, o) >= this.cap(s, o) - 0.5) {
                o.full = true;
                const text = `The safe at ${s.name} is full: ${money(this.cap(s, o))} to collect`;
                if (game.phone && game.phone.notify) { try { game.phone.notify({ from: s.name, text }); } catch (e) { /* the phone's own business */ } }
                else if (game.ui.toast) game.ui.toast(text, { icon: 'cash', key: 'propfull', secs: 4 });
            }
        }
        // (with the business empire its raids take the place of the old trouble: business/raids.js)
        if (this.biz) this.biz.second(game);
        else if (this.clock >= this.nextTrouble) this.tryTrouble();
        if (game.phone && !this.phoneDone) this.phoneApp();
    }

    use() {
        const s = this.at, g = this.game;
        if (!s || g.state !== 'playing') return;
        if (g.weapons && (g.weapons.down || g.player.knock > 0)) return;
        this.open(s, this.atMode === 'garage');
    }

    // ------------------------------------------------------------------ the panel at a place
    open(s, fromCar = false) {
        const g = this.game;
        const note = (r) => { if (r !== true) { g.ui.message(r, 3); if (g.audio) g.audio.beep(3); } return r === true; };
        g.panel.open({
            title: s.name,
            wide: true,
            render: () => this.render(s, fromCar),
            act: (d) => {
                const o = this.own[s.id];
                switch (d.do) {
                    case 'buy': note(this.buy(s.id)); return null;
                    case 'collect': { const before = g.money; if (note(this.collect(s.id))) g.ui.message(`${money(g.money - before)} from the safe`, 3); return null; }
                    case 'upgrade': if (note(this.upgrade(s.id))) g.ui.message(`${s.name}: ${TIERS[this.own[s.id].t].name.toLowerCase()}`, 3); return null;
                    case 'job': g.panel.close(); this.startJob(s.id); return 'closed';
                    case 'sleep': g.panel.close(); this.sleep(s.id); return 'closed';
                    case 'store': if (o) note(this.storeCar(s, o)); if (!g.vehicle) fromCar = false; return null;
                    case 'take': { const r = o ? this.takeCar(s, o, Number(d.v)) : 'Not yours'; if (note(r)) { g.panel.close(); return 'closed'; } return null; }
                    case 'ammo': this.restock(d.v); return null;
                    case 'wardrobe': g.panel.close(); this.wardrobe(); return 'closed';
                    case 'job2': g.panel.close(); this.startJob(s.id, Number(d.v) || 0); return 'closed';
                    default: return this.biz ? this.biz.act(s, d, note) : null;      // (upgrades, the manager)
                }
            },
        });
    }

    render(s, fromCar) {
        const g = this.game, o = this.own[s.id], biz = s.type === 'biz';
        const where = `${esc(s.district)}, ${esc(s.countyName)}`;
        let h = '<div class="prop">';
        if (!o) {
            h += `<p class="propwhat"><b>${esc(s.label)}</b> in ${where}. <span class="proptag">For sale</span></p>`;
            h += `<div class="propprice">${money(s.price)}</div>`;
            if (biz) {
                const J = s.job;
                h += `<ul class="propgives"><li>Takings of <b>${money(s.income)}</b> a game day build up in its safe (it holds ${money(s.income * TIERS[0].cap)}); come by to collect them.</li>`
                    + `<li>Three upgrades raise the takings to ${money(s.income * TIERS[3].mult)} a day and the safe to ${money(s.income * TIERS[3].mult * TIERS[3].cap)}.</li>`
                    + `<li>Its job, as often as you like: ${esc(J.what.toLowerCase())} (in ${NEED[s.vehicle]}). Takings are half as much again for a game day.</li>`
                    + '<li>Now and then there is trouble: get there in time, or a day\'s takings are lost.</li>'
                    + `<li>Pays for itself in about ${payback(s)} of play.</li></ul>`;
            } else {
                h += `<ul class="propgives"><li>A bed: sleep six hours, wake with full health, and the game is saved.</li><li>You wake here, not at the hospital or the police station, when it is nearer.</li>`
                    + `<li>A garage for <b>${s.slots}</b> cars, kept with their paint and their dents.</li><li>A locker with ammunition at shop prices, and your wardrobe.</li><li>The other three characters may sleep and park here as guests.</li></ul>`;
            }
            h += `<div class="opts">${btn('buy', s.id, `Buy ${esc(s.name)}`, s.price, g.money)}</div>`;
            return h + '</div>';
        }
        const mine = o.w === g.who;
        if (biz) {
            const cash = Math.floor(this.cash(s, o)), cap = this.cap(s, o), rate = this.rate(s, o), J = s.job;
            h += `<p class="propwhat"><b>${esc(s.label)}</b> in ${where}. <span class="proptag own">${mine ? 'Yours' : `${esc(this.whoName(o.w))}'s`}</span></p>`;
            h += `<div class="propstats"><span class="chip money">In the safe <b>${money(cash)}</b> of ${money(cap)}</span><span class="chip">Takings <b>${money(rate)}</b> a day${this.boosted(o) ? ` <b>+${Math.round(JOB_BOOST * 100)} %</b> for ${Math.ceil(o.b - this.clock)} h` : ''}</span><span class="chip">Level <b>${o.t}</b> of 3</span><span class="chip">Collected so far <b>${money(o.n || 0)}</b></span></div>`;
            h += `<div class="propbar"><i style="width:${Math.round(Math.min(1, cash / cap) * 100)}%"></i></div>`;
            if (!mine) return `${h}<p class="note">This is ${esc(this.whoName(o.w))}'s business. Only ${esc(this.whoName(o.w))} collects its takings, upgrades it and does its job.</p></div>`;
            h += `<div class="opts">${cash > 0 ? btn('collect', s.id, `Collect ${money(cash)}`, 0, g.money) : '<span class="small">Nothing in the safe yet.</span>'}</div>`;
            h += '<h3>Upgrades</h3><div class="rows">';
            for (let t = 1; t < TIERS.length; t++) {
                const T = TIERS[t], cost = Math.round(s.price * T.cost);
                const state = o.t >= t ? '<span class="small">done</span>' : o.t === t - 1 ? btn('upgrade', t, 'Buy', cost, g.money) : `<span class="small">${money(cost)}, after the one before</span>`;
                h += `<div class="row"><div><b>${t}. ${esc(T.name)}</b><br><span class="small">${money(s.income * T.mult)} a day, the safe holds ${money(s.income * T.mult * T.cap)}</span></div><div class="opts">${state}</div></div>`;
            }
            h += `</div><h3>The job: ${esc(J.title.toLowerCase())}</h3><p>${esc(J.what)} (you need ${NEED[s.vehicle]}). Done in time, the takings are half as much again for a game day${this.boosted(o) ? ' (doing it again now starts the day afresh)' : ''}. Jobs done: ${o.j || 0}.</p>`;
            h += `<div class="opts">${btn('job', s.id, `Start: ${esc(J.title.toLowerCase())}`, 0, g.money)}</div>`;
            if (this.biz) h += this.biz.panelHtml(s, o);       // (the five upgrades, the manager, a second job)
            return h + '</div>';
        }
        // a home
        h += `<p class="propwhat"><b>${esc(s.label)}</b> in ${where}. <span class="proptag own">${mine ? 'Your home' : `${esc(this.whoName(o.w))}'s home: you are a guest`}</span></p>`;
        const v = g.vehicle;
        if (!fromCar) {
            h += `<div class="opts">${btn('sleep', s.id, 'Sleep (six hours, full health, saves the game)', 0, g.money)}${btn('wardrobe', 1, 'Wardrobe', 0, g.money)}</div>`;
        }
        h += `<h3>Garage: ${o.cars.length} of ${s.slots} cars</h3><div class="rows">`;
        if (v) {
            const why = this.cannotStore(s, o, v);
            h += `<div class="row"><div><b>${esc(v.name || 'This car')}</b><br><span class="small">the car you are in${v.damage > 0.05 ? `, damage ${Math.round(Math.min(1, v.damage / 1.5) * 100)} %` : ''}</span></div><div class="opts">${why ? `<span class="small">${esc(why)}</span>` : btn('store', 1, 'Put it in the garage', 0, g.money)}</div></div>`;
        }
        o.cars.forEach((c, i) => {
            h += `<div class="row"><div><i class="propswatch" style="background:#${(c.paint >>> 0).toString(16).padStart(6, '0').slice(-6)}"></i><b>${esc(modelName(c.kind))}</b><br><span class="small">${c.dmg > 0.05 ? `damage ${Math.round(Math.min(1, c.dmg / 1.5) * 100)} %` : 'no damage'}</span></div><div class="opts">${btn('take', i, v ? (v === g.ownCar ? 'Swap: this becomes your car' : 'Swap with the car you are in') : 'Bring it out', 0, g.money)}</div></div>`;
        });
        if (!o.cars.length && !v) h += '<div class="row"><div class="small">Empty. Drive a car up to the sign and press E to put it away.</div></div>';
        h += '</div>';
        if (!fromCar) {
            const L = g.loadouts[g.who];
            h += '<h3>Locker: ammunition at shop prices</h3><div class="rows">';
            let all = 0, rows = '';
            for (const cal of this.calibres(L)) {
                const c = CALIBRES[cal], have = L.ammo[cal] || 0, room = c.cap - have, fill = Math.ceil(room / c.pack) * c.price;
                all += room > 0 ? fill : 0;
                if (room > 0) rows += `<div class="row"><div><b>${esc(c.name)}</b><br><span class="small">${have} / ${c.cap}</span></div><div class="opts">${btn('ammo', cal, 'Fill up', fill, g.money)}</div></div>`;
            }
            h += all > 0 ? `<div class="row"><div><b>Everything</b><br><span class="small">every calibre you carry a gun for</span></div><div class="opts">${btn('ammo', '*', 'Fill it all up', all, g.money)}</div></div>` : '<div class="row"><div class="small">You carry all the ammunition you can.</div></div>';
            h += `<details class="propmore"><summary>One calibre at a time</summary>${rows}</details></div>`;
        }
        return h + '</div>';
    }

    // ------------------------------------------------------------------ a home's things
    calibres(L) { const out = []; for (const x of GUNS) if (L.has(x.id) && !x.melee && x.cal && CALIBRES[x.cal] && !out.includes(x.cal)) out.push(x.cal); return out; }
    restock(which) {
        const g = this.game, L = g.loadouts[g.who];
        const cals = which === '*' ? this.calibres(L) : CALIBRES[which] ? [which] : [];
        let cost = 0;
        for (const cal of cals) { const c = CALIBRES[cal], room = c.cap - (L.ammo[cal] || 0); if (room > 0) cost += Math.ceil(room / c.pack) * c.price; }
        if (!cost || !g.panel.pay(cost)) return;
        for (const cal of cals) { const c = CALIBRES[cal], room = c.cap - (L.ammo[cal] || 0); if (room > 0) L.addAmmo(cal, Math.ceil(room / c.pack) * c.pack); }
        g.ui.message('Ammunition restocked', 2);
        if (g.autosaveSoon) g.autosaveSoon('property');
    }
    wardrobe() {
        const g = this.game;
        if (g.style && g.style.openWardrobe) { try { g.style.openWardrobe(); return; } catch (e) { console.warn(e); } }
        if (g.crimes && g.crimes.screen && g.crimes.screen.open) g.crimes.screen.open('wardrobe', null);
        else g.ui.message('Coats, shirts, a box of old shoes', 2.5);
    }

    sleep(id) {
        const g = this.game, s = this.byId.get(id), o = this.own[id];
        if (!s || !o || s.type !== 'home') return 'There is no bed of yours there';
        if (g.police && g.police.wanted > 0) { g.ui.message('No sleeping with the police after you', 2.5); return 'No sleeping with the police after you'; }
        if (this.sleeping) return 'Already asleep';
        if ((g.missions && g.missions.current) || (g.activities && g.activities.current)) { g.ui.message('Finish what you are doing first', 2.5); return 'Finish what you are doing first'; }
        const Lo = g.loadouts[g.who];
        if (g.weapons) g.weapons.hide();
        g.ui.fade(true);
        this.sleeping = true;
        setTimeout(() => {
            this.sleeping = false;
            g.ui.fade(false);
            if (g.state !== 'playing' && g.state !== 'paused') return;
            g.hour = (g.hour + SLEEP_HOURS) % 24;
            // (the businesses count a night's sleep once in eighteen game hours)
            if (this.clock - this.sleptAt >= SLEEP_EVERY) { this.clock += SLEEP_HOURS; this.sleptAt = this.clock; }
            Lo.health = 100;
            if (g.weapons && g.weapons.refresh && g.state === 'playing') g.weapons.refresh();
            g.progress.slept = (g.progress.slept || 0) + 1;
            g.ui.big('RESTED', 2.5);
            g.ui.message(`You slept six hours at ${s.name}. Health restored, game saved.`, 4);
            g.save();
        }, 900);
        return true;
    }

    // The nearest owned home, if it is nearer than the hospital or the station the game
    // would wake the player at: shaped like one of the map's kerb spots (ai, crime).
    wakeSpot(P, best) {
        let home = null, bd = best ? (best.x - P.x) ** 2 + (best.z - P.z) ** 2 : 1e18;
        for (const s of this.sites) {
            if (s.type !== 'home' || !this.own[s.id]) continue;
            const d = (s.x - P.x) ** 2 + (s.z - P.z) ** 2;
            if (d < bd) { bd = d; home = s; }
        }
        if (!home) return best;
        const ox = home.out[0], oz = home.out[1];
        // (the callers step 3.2 m in from a kerb spot: this one is made so that the step
        // ends on the pavement two metres beside the board)
        const sx = home.x - oz * 2, sz = home.z + ox * 2;
        return { x: sx - ox * 3.2, z: sz - oz * 3.2, yaw: Math.atan2(oz, -ox), name: `At home, ${home.name}`, home: true };
    }
    // Is this building one of the homes that have been bought (its beds are the player's)?
    homeBuilding(id) { const s = this.homesByBuilding.get(id); return !!(s && this.own[s.id]); }

    // ------------------------------------------------------------------ the garage
    carRecord(v) {
        const g = this.game;
        const cfg = v === g.ownCar && g.carConfig ? g.carConfig : null;
        const u = v.material && v.material.userData ? v.material.userData : {};
        const r = cfg ? { ...cfg, tune: { ...(cfg.tune || {}) }, bought: true } : {
            kind: v.kind, paint: u.uPaint ? u.uPaint.value.getHex() : 0x9aa3ad, finish: u.finish || 'metallic', rim: v.rim || 'five', rimColor: v.rimColor ?? 0xc8ccd0,
            tint: u.uTint ? u.uTint.value : 0.3, tune: { ...(v.tune || {}) },
        };
        if (!cfg && v.look) { try { r.look = JSON.parse(JSON.stringify(v.look)); } catch (e) { /* without it */ } }
        r.dmg = Math.round((v.damage || 0) * 100) / 100;
        // (the folds, panels, glass and lamps of a crash: the garage keeps them as a save does)
        if (r.dmg > 0.05) { try { const k = saveLook(v); if (k) r.crash = k; } catch (e) { /* the number alone */ } }
        return r;
    }
    // The car another of the four left parked (the roster puts it back for them: it is not this one's to keep).
    othersCar(v) {
        const g = this.game;
        if (v.friend !== undefined && v.friend !== null) return true;
        const cs = g.roster && g.roster.chars;
        if (cs) for (const c of cs) if (c && c.i !== g.who && c.carObj === v) return true;
        return false;
    }
    cannotStore(s, o, v) {
        const g = this.game;
        if (!v || v.type !== 'car') return 'The garage takes cars only';
        if (v.rental) return 'This one is on loan: it goes back to its place';
        if (v.mission || v.policeCar) return 'Not this one';
        if (g.missions && g.missions.current) return 'Not during a mission';
        if (this.othersCar(v)) return 'That is somebody else\'s own car: it stays theirs';
        if (v === g.ownCar) return o.cars.length ? 'Your own car stays with you: swap it for one below' : 'Your own car stays with you (it can be swapped for a car kept here)';
        if (o.cars.length >= s.slots) return 'The garage is full';
        if (v.speed > 3) return 'Stop first';
        return '';
    }
    storeCar(s, o) {
        const g = this.game, v = g.vehicle;
        const why = this.cannotStore(s, o, v);
        if (why) return why;
        const rec = this.carRecord(v);
        v.vel.set(0, 0, 0);
        g.exitVehicle();
        if (g.vehicle) return 'Stop first';
        const i = this.spares.indexOf(v); if (i >= 0) this.spares.splice(i, 1);
        g.removeVehicle(v);
        o.cars.push(rec);
        s.ver++;
        g.ui.message(`${modelName(rec.kind)}: in the garage (${o.cars.length} of ${s.slots})`, 3);
        if (g.autosaveSoon) g.autosaveSoon('property');
        return true;
    }
    spawnFrom(rec, s, owned = true) {
        const g = this.game;
        // a free length of kerb: along it, clear of the cars that stand there
        const ux = Math.sin(s.kyaw), uz = Math.cos(s.kyaw);
        let kx = s.kx, kz = s.kz;
        for (let k = 0; k < KERB.length; k++) {
            const x = s.kx + ux * KERB[k], z = s.kz + uz * KERB[k];
            let free = true;
            for (const v of g.vehicles) { const p = v.group.position; if ((p.x - x) ** 2 + (p.z - z) ** 2 < 5.5 * 5.5) { free = false; break; } }
            if (free) { kx = x; kz = z; break; }
        }
        if (g.parked) g.parked.clearAround(kx, kz, 4);
        const { dmg, bought, crash, ...cfg } = rec;
        const car = g.spawnCar(cfg.kind, kx, kz, s.kyaw, { ...cfg, owned, physical: g.quality.name !== 'low', wear: g.quality.name !== 'low' });
        if (dmg > 0.05) restoreDamage(car, dmg, crash || null, g.settings.softBody);
        return car;
    }
    takeCar(s, o, i) {
        const g = this.game, rec = o.cars[i], cur = g.vehicle;
        if (!rec) return 'It is not there';
        if (g.missions && g.missions.current) return 'Not during a mission';
        if (cur) {
            // in a car: the two change places
            if (cur.type !== 'car' || cur.rental || cur.mission || cur.policeCar) return 'Get out first';
            if (cur.speed > 3) return 'Stop first';
            if (this.othersCar(cur)) return 'Get out first';
            const mine = cur === g.ownCar, old = this.carRecord(cur);
            // (only a car that was bought can take the place of the player's own car)
            if (mine && !rec.bought) return 'Your own car can only change places with a car you bought. Get out to bring this one out.';
            o.cars.splice(i, 1, old);
            const k = this.spares.indexOf(cur); if (k >= 0) this.spares.splice(k, 1);
            cur.driver = null;
            g.vehicle = null; g.mode = 'foot';
            g.removeVehicle(cur);
            const car = this.spawnFrom(rec, s);
            if (mine) {
                // the car taken out is the player's own car from now on
                const { dmg, bought, crash, ...cfg } = rec;
                g.ownCar = car; g.carConfig = cfg;
                if (g.roster && g.roster.stash) g.roster.stash();
            } else { car.propHome = s.id; this.spares.push(car); }
            g.enterVehicle(car, true);
            g.ui.message(mine ? `Your car is now the ${modelName(rec.kind)}` : `The ${modelName(rec.kind)}`, 3);
        } else {
            o.cars.splice(i, 1);
            const car = this.spawnFrom(rec, s);
            car.propHome = s.id;
            car.awake = true;
            this.spares.push(car);
            g.ui.message(`The ${modelName(rec.kind)} is at the kerb`, 3);
        }
        s.ver++;
        if (g.autosaveSoon) g.autosaveSoon('property');
        return true;
    }
    // A car taken out and left far behind goes back where it came from (or to any home
    // with room; with none, it is no longer the player's).
    bringBack(v) {
        const g = this.game;
        let s = this.byId.get(v.propHome), o = s ? this.own[s.id] : null;
        if (!o || o.cars.length >= s.slots) { s = null; for (const q of this.sites) { const p = this.own[q.id]; if (q.type === 'home' && p && p.cars.length < q.slots) { s = q; o = p; break; } } }
        if (s && o) {
            o.cars.push(this.carRecord(v));
            s.ver++;
            g.removeVehicle(v);
            if (g.ui.toast) g.ui.toast(`Your ${v.name} was taken back to the garage at ${s.name}`, { icon: 'car', key: 'propcar', secs: 4 });
        } else v.owned = false;
    }

    // ------------------------------------------------------------------ the job
    // Runs as the game's current activity (no race or mission beside it; E gives up).
    startJob(id, which = 0) {
        const g = this.game, s = this.byId.get(id), o = this.own[id], A = g.activities;
        const say = (t) => { g.ui.message(t, 3); return t; };
        if (!s || s.type !== 'biz' || !o) return say('You do not own it');
        if (o.w !== g.who) return say(`Only ${this.whoName(o.w)} does the jobs there`);
        if (!A || A.current) return say('Finish what you are doing first');
        if (g.missions && g.missions.current) return say('Not during a mission');
        if (g.police && g.police.wanted > 0) return say('Not with the police after you');
        const J = (s.jobs && s.jobs[which]) || s.job, self = this;
        const j = this.job = {
            kind: 'propjob', site: s, J, which, mode: J.mode, need: J.need || s.vehicle, legs: null, i: -1, time: 0, limit: 0, target: null, wreck: null, text: '', hudT: 0,
            blip: { size: 6, edge: true, cat: 'objective', color: '#ffc837', kind: `${s.name}: ${J.title.toLowerCase()}` },
            update(dt) { self.updateJob(this, dt); },
            // (a stolen car is searched for: the marker is the middle of the area until it is close)
            blips(out) { const L = this.target; if (!L) return; const b = this.blip; const hid = L.search && !L.seen; b.x = hid ? L.sx : L.x; b.z = hid ? L.sz : L.z; b.size = hid ? 14 : 6; b.label = L.label; out.push(b); },
            onEnd() { self.endJob(this); },
        };
        j.legs = this.legsFor(s, J);
        if (!j.legs) { this.job = null; return say('Nothing to do right now. Try again in a moment.'); }
        A.current = j;
        A.setMarkersVisible(false);
        g.ui.big(J.title.toUpperCase(), 2);
        if (g.audio && g.audio.beep) g.audio.beep(1);
        g.ui.message(`${J.what}.`, 4);
        return true;
    }
    spotNear(x, z, rMin, rMax) {
        const A = this.game.activities;
        for (let k = 0; k < 40; k++) {
            const a = Math.random() * Math.PI * 2, r = rMin + Math.random() * (rMax - rMin);
            const sp = A.kerbSpot(x + Math.cos(a) * r, z + Math.sin(a) * r);
            if (sp && this.world.onLand(sp.x, sp.z) && Math.hypot(sp.x - x, sp.z - z) > rMin * 0.6) return sp;
        }
        return null;
    }
    waterNear(x, z, rMin, rMax, depth = -1.6) {
        const plan = this.world.plan;
        for (let k = 0; k < 80; k++) {
            const a = Math.random() * Math.PI * 2, r = rMin + Math.random() * (rMax - rMin) * (k < 40 ? 1 : 0.5);
            const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
            if (plan.heightAt(px, pz) < depth && plan.heightAt(px + 6, pz) < depth && plan.heightAt(px - 6, pz) < depth && plan.heightAt(px, pz + 6) < depth && plan.heightAt(px, pz - 6) < depth) return { x: px, z: pz };
        }
        return null;
    }
    legsFor(s, J) {
        const home = { x: s.kx, z: s.kz, label: s.name, r: 9, stop: true, speed: 10 };
        const leg = (sp, label, extra = {}) => ({ x: sp.x, z: sp.z, label, r: 9, stop: true, speed: 10, ...extra });
        if (J.mode === 'fare') {
            const a = this.spotNear(s.kx, s.kz, 180, 520), b = a && this.spotNear(a.x, a.z, 500, 1300);
            return a && b ? [leg(a, J.a), leg(b, 'Where the fare is going')] : null;
        }
        if (J.mode === 'fetch') { const a = this.spotNear(s.kx, s.kz, 350, 950); return a ? [leg(a, J.a), { ...home }] : null; }
        if (J.mode === 'deliver') {
            const a = this.spotNear(s.kx, s.kz, 350, 900), b = a && this.spotNear(a.x, a.z, 350, 900);
            return a && b ? [leg(a, J.a), leg(b, J.b)] : null;
        }
        if (J.mode === 'wreck') { const a = this.spotNear(s.kx, s.kz, 300, 800); return a ? [leg(a, J.a, { r: 14, stop: false, wreckAt: true, yaw: a.yaw }), { ...home, inWreck: true }] : null; }
        // (round 11) promote: stop at three corners; stolen: a car hidden somewhere in a marked
        // area, driven back; tour: round points on the water and back
        if (J.mode === 'promote') {
            const out = [];
            let px = s.kx, pz = s.kz;
            for (let k = 0; k < (J.stops || 3); k++) { const a = this.spotNear(px, pz, 220, 650); if (!a) return null; out.push(leg(a, `${J.a} (${k + 1} of ${J.stops || 3})`, { r: 10, speed: 9 })); px = a.x; pz = a.z; }
            return out;
        }
        if (J.mode === 'stolen') {
            const a = this.spotNear(s.kx, s.kz, 350, 900);
            if (!a) return null;
            const ang = Math.random() * Math.PI * 2, off = 25 + Math.random() * 35;
            return [leg(a, J.a, { r: 14, stop: false, wreckAt: true, clean: true, search: 70, sx: a.x + Math.cos(ang) * off, sz: a.z + Math.sin(ang) * off, seen: false, yaw: a.yaw, base: 70 }), { ...home, inWreck: true, label: `Back to ${s.name}` }];
        }
        if (J.mode === 'tour') {
            const base = this.waterNear(s.bx, s.bz, 0, 160, -0.8) || this.waterNear(s.x, s.z, 0, 280, -0.8);
            if (!base) return null;
            const out = [];
            let px = base.x, pz = base.z;
            for (let k = 0; k < (J.stops || 3); k++) { const a = this.waterNear(px, pz, 220, 520, -0.8); if (!a) return null; out.push(leg(a, `${J.a} (${k + 1} of ${J.stops || 3})`, { r: 30, stop: false, speed: 7 })); px = a.x; pz = a.z; }
            out.push(leg(base, `Back to ${s.name}`, { r: 40, stop: false, speed: 7 }));
            return out;
        }
        if (J.mode === 'boat') {
            const base = this.waterNear(s.bx, s.bz, 0, 140, -1.5) || this.waterNear(s.x, s.z, 0, 260, -1.5);
            const a = base && this.waterNear(base.x, base.z, 450, 1100, -2.5);
            return a ? [leg(a, J.a, { r: 30, stop: false, speed: 7 }), leg(base, `Back to ${s.name}`, { r: 40, stop: false, speed: 7 })] : null;
        }
        if (J.mode === 'flight') {
            let drop = null;
            for (let k = 0; k < 60 && !drop; k++) {
                const a = Math.random() * Math.PI * 2, r = 1800 + Math.random() * 1500;
                const x = s.bx + Math.cos(a) * r, z = s.bz + Math.sin(a) * r;
                if (x > WORLD.x0 + 500 && x < WORLD.x1 - 500 && z > WORLD.z0 + 500 && z < WORLD.z1 - 500) drop = { x, z };
            }
            if (!drop) return null;
            return [leg(drop, J.a, { r: 170, stop: false, speed: 28, base: 70 }), leg({ x: s.bx, z: s.bz }, `Land at ${s.name}`, { r: 260, stop: true, speed: 20, base: 120 })];
        }
        return null;
    }
    nextLeg(j) {
        const g = this.game, P = g.playerPos();
        j.i++;
        const L = j.legs[j.i];
        j.target = L; j.time = 0;
        const dist = Math.hypot(L.x - P.x, L.z - P.z);
        j.limit = Math.round((L.base || 35) + dist / L.speed);
        if (L.wreckAt && !j.wreck) {
            // the wreck waits at the kerb: on loan to the job (taking it is no theft); a stolen car is a clean one
            const rec = L.clean ? { kind: STOLEN[Math.floor(Math.random() * STOLEN.length)], paint: [0xc8102e, 0x0f3a8a, 0xf4f4f4, 0x111111][Math.floor(Math.random() * 4)], finish: 'metallic', rim: 'five', rimColor: 0xc8ccd0, tint: 0.4, tune: {}, dmg: 0 }
                : { kind: WRECKS[Math.floor(Math.random() * WRECKS.length)], paint: [0x6b6f76, 0x7a5a3a, 0x8a8f96, 0x4d5a4a][Math.floor(Math.random() * 4)], finish: 'gloss', rim: 'steel', rimColor: 0x4a4e54, tint: 0.2, tune: {}, dmg: 1.1 };
            const car = this.spawnFrom(rec, { kx: L.x, kz: L.z, kyaw: L.yaw || 0 }, false);
            car.rental = true; car.mission = true; car.awake = false;
            j.wreck = car;
        }
        if (j.mode !== 'boat' && j.mode !== 'flight' && j.mode !== 'tour' && !L.search) g.activities.placeFare(L);
        g.ui.message(`${L.label}: ${j.limit} s`, 3.5);
    }
    updateJob(j, dt) {
        const g = this.game, A = g.activities, v = g.vehicle;
        if (g.input.consume('start')) { A.endActivity('Job given up'); return; }
        const okVeh = j.need === 'any' ? true : j.need === 'airboat' ? !!(v && v.airboat) : v && v.type === j.need;
        if (j.i < 0) {
            // not begun: in the right kind of vehicle first
            if (okVeh) this.nextLeg(j);
            else if ((j.hudT -= dt) <= 0) this.jobHud(j, `Get in ${NEED[j.need]}${j.need === 'boat' ? ' (they are moored nearby)' : j.need === 'plane' ? ' (they stand on the apron)' : ''}`, '');
            return;
        }
        const L = j.target, P = g.playerPos();
        j.time += dt;
        if (L.search && !L.seen && j.wreck) { const w = j.wreck.group.position; if ((w.x - P.x) ** 2 + (w.z - P.z) ** 2 < 45 * 45) { L.seen = true; g.ui.message('There it is', 2.5); } }
        A.gpsTarget = L.search && !L.seen ? { x: L.sx, z: L.sz } : L; A.gpsLabel = L.label;
        const left = j.limit - j.time;
        if (left < 0) { A.endActivity('Too late: the job is off'); return; }
        const d = Math.hypot(P.x - L.x, P.z - L.z);
        let ok = d < L.r && (!L.stop || (v ? v.speed < 2.5 : true));
        if (L.wreckAt) ok = !!j.wreck && v === j.wreck;                  // (reached when the player sits in it)
        else if (L.inWreck) ok = ok && v === j.wreck;
        else ok = ok && okVeh;
        if (j.wreck && !g.vehicles.includes(j.wreck)) { A.endActivity('The wreck is gone: the job is off'); return; }
        if (ok) {
            if (j.i >= j.legs.length - 1) { this.jobDone(j); return; }
            if (g.audio) g.audio.beep(1);
            this.nextLeg(j);
            return;
        }
        if ((j.hudT -= dt) > 0) return;
        const car = L.clean || (j.legs[0] && j.legs[0].clean) ? 'the car' : 'the wreck';
        const what = L.wreckAt ? (L.search && !L.seen ? `${L.label}: it is somewhere in the circle` : d < 25 ? `get in ${car}` : L.label) : L.inWreck && v !== j.wreck ? `get back in ${car}` : !okVeh ? `get back in ${NEED[j.need]}` : L.label;
        const dd = L.search && !L.seen ? Math.hypot(P.x - L.sx, P.z - L.sz) : d;
        this.jobHud(j, what, `${dd < 1000 ? `${Math.round(dd)} m` : `${(dd / 1000).toFixed(1)} km`} &middot; ${Math.max(0, Math.ceil(left))} s`);
    }
    // (the panel's text is made five times a second, not every frame)
    jobHud(j, what, line) {
        j.hudT = 0.2;
        this.game.ui.mission(`${esc((j.J || j.site.job).title.toUpperCase())} &middot; ${esc(j.site.name)}<br><span style="font-size:22px">${esc(what)}</span><br><span style="font-size:14px">${line ? `${line} &middot; ` : ''}E gives the job up</span>`);
    }
    jobDone(j) {
        const g = this.game, s = j.site, o = this.own[s.id];
        const J = j.J || s.job;
        if (o) {
            this.settle(s, o);
            o.b = this.clock + JOB_HOURS;
            o.j = (o.j || 0) + 1;
            if (this.biz) this.biz.jobDone(s, o, J);          // (fresh stock after a raid, the business's own count)
        }
        if (J.reward) g.money += J.reward;
        g.ui.big('JOB DONE', 2.2);
        if (g.audio) g.audio.cash();
        g.activities.endActivity(`${s.name}: takings up by half for a game day${J.reward ? ` and ${money(J.reward)} paid` : ''}`);
        if (g.autosaveSoon) g.autosaveSoon('property');
    }
    endJob(j) {
        const g = this.game;
        if (j.wreck && g.vehicles.includes(j.wreck)) {
            if (g.vehicle === j.wreck) { j.wreck.vel.set(0, 0, 0); g.exitVehicle(true); g.player.knock = 0; g.player.vel.set(0, 0, 0); }
            g.removeVehicle(j.wreck);
        }
        j.wreck = null;
        if (this.job === j) this.job = null;
    }

    // ------------------------------------------------------------------ trouble
    // Vandals or a raid at one of the played character's businesses: get there in time
    // and they run; too late, and a day's takings are gone. Never during a mission, an
    // activity or a chase; it runs as the current activity (E lets it go).
    tryTrouble(force = null) {
        const g = this.game, A = g.activities;
        const later = (h) => { this.nextTrouble = this.clock + h; return false; };
        if (!A || !A.map) return later(1e9);
        if (g.state !== 'playing' || A.current || (g.missions && g.missions.current) || (g.police && g.police.wanted > 0) || (g.range && g.range.active) || (g.crimes && (g.crimes.busy() || g.crimes.freeze)) || g.noSwitch || (g.weapons && g.weapons.down)) return later(0.5);
        const P = g.playerPos();
        let pick = force, n = 0;
        if (!pick) for (const s of this.sites) {
            const o = this.own[s.id];
            if (!o || s.type !== 'biz' || o.w !== g.who) continue;
            const d = Math.hypot(s.x - P.x, s.z - P.z);
            if (d < 150 || d > 3500) continue;
            if (Math.random() * ++n < 1) pick = s;          // (one of them, each as likely)
        }
        if (!pick) return later(4);
        const dist = Math.hypot(pick.x - P.x, pick.z - P.z), raid = pick.price >= 1300000, self = this;      // (round 31: the old $100,000 line, at 2026 business prices: prices.js BIZ_USD)
        const c = this.trouble = {
            kind: 'proptrouble', site: pick, raid, time: 0, limit: Math.round(Math.max(75, Math.min(320, 50 + dist / 10))), peds: [], off: -1, hudT: 0,
            blip: { size: 6, edge: true, cat: 'objective', color: '#ff5a3c', x: pick.x, z: pick.z, label: pick.name, kind: raid ? 'a raid on your business: get there' : 'vandals at your business: get there' },
            update(dt) { self.updateTrouble(this, dt); },
            blips(out) { out.push(this.blip); },
            onEnd() { self.endTrouble(this); },
        };
        this.nextTrouble = this.clock + rnd(TROUBLE_NEXT);
        A.current = c;
        A.setMarkersVisible(false);
        const text = raid ? `A raid on ${pick.name}! Get there within ${c.limit} s or a day's takings are gone.` : `Vandals at ${pick.name}! Get there within ${c.limit} s or a day's takings are gone.`;
        g.ui.big(raid ? 'A RAID' : 'VANDALS', 2.2);
        g.ui.message(text, 6);
        if (g.audio) g.audio.beep(3);
        if (g.phone && g.phone.notify) { try { g.phone.notify({ from: pick.name, text }); } catch (e) { /* the phone's own business */ } }
        return true;
    }
    updateTrouble(c, dt) {
        const g = this.game, A = g.activities, s = c.site, P = g.playerPos();
        if (g.input.consume('start')) { this.troubleLost(c, 'You let them get on with it'); return; }
        c.time += dt;
        const d = Math.hypot(P.x - s.x, P.z - s.z), left = c.limit - c.time;
        A.gpsTarget = s; A.gpsLabel = s.name;
        // near enough to see them: two or three figures by the place
        if (d < 160 && !c.peds.length && c.off < 0 && A.map.person) {
            for (let k = 0; k < (c.raid ? 3 : 2); k++) { const p = A.map.person(s.x + (k - 1) * 4, s.z + (k - 1) * 3, 70); if (p) { p.mode = 'idle'; p.idle = 9999; c.peds.push(p); } }
            c.spawned = true;
        }
        if (c.off < 0 && d < 28) {
            c.off = 0;
            for (const p of c.peds) if (g.peds && g.peds.list.includes(p) && g.peds.flee) g.peds.flee(p, P.x, P.z, 14);
            g.ui.message(c.raid ? 'They see you coming and run for it' : 'They drop their cans and run', 2.5);
        }
        if (c.off >= 0) {
            c.off += dt;
            if (c.off > 2.5) {
                g.ui.big('SEEN OFF', 2.2);
                if (g.audio) g.audio.beep(1);
                A.endActivity(`${s.name} is safe`);
                return;
            }
        } else if (left < 0) { this.troubleLost(c, 'Too late'); return; }
        c.hudT -= dt;
        if (c.hudT > 0) return;
        c.hudT = 0.2;
        g.ui.mission(`${c.raid ? 'A RAID' : 'VANDALS'} &middot; ${esc(s.name)}<br><span style="font-size:26px">${c.off >= 0 ? 'seeing them off' : d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`}</span>${c.off >= 0 ? '' : ` &middot; ${Math.max(0, Math.ceil(left))} s`}<br><span style="font-size:14px">get there in time &middot; E lets it go</span>`);
    }
    troubleLost(c, why) {
        const g = this.game, s = c.site, o = this.own[s.id];
        let lost = 0;
        if (o) {
            this.settle(s, o);
            lost = Math.round(this.rate(s, o));
            if (o.c >= lost) o.c -= lost;
            else { const rest = lost - o.c; o.c = 0; o.a = Math.max(o.a, this.clock) + rest / this.rate(s, o) * 24; }      // (what the safe did not hold is worked off)
            o.full = false;
        }
        g.activities.endActivity(`${why}: ${s.name} loses a day's takings (${money(lost)})`);
        if (g.autosaveSoon) g.autosaveSoon('property');
    }
    endTrouble(c) {
        for (const p of c.peds) { p.mission = false; if (p.idle > 60) p.idle = 0; }
        c.peds.length = 0;
        if (this.trouble === c) this.trouble = null;
    }

    // ------------------------------------------------------------------ the pause menu's page, the phone
    screen() {
        const g = this.game, ui = g.ui, el = document.getElementById('property');
        if (!el) return;
        if (!ui.screens.includes('property')) ui.screens.push('property');
        el.addEventListener('click', (e) => {
            const b = e.target.closest('button[data-act]');
            if (b && ui.handlers[b.dataset.act]) { ui.handlers[b.dataset.act](b); return; }
            const d = e.target.closest('[data-do]');
            if (!d) return;
            if (d.dataset.do === 'collect') { const r = this.collect(d.dataset.v); if (r !== true) ui.pauseNote(r, true); this.renderPage(); }
            else if (d.dataset.do === 'way') { const s = this.byId.get(d.dataset.v); if (s && g.nav) { g.nav.setWaypoint(s.x, s.z, s.name, { quiet: true }); d.textContent = 'On the map'; if (ui.pauseNote) ui.pauseNote(`Waypoint set: ${s.name}`); } }
        });
        ui.on('property', () => { ui.push('property'); this.renderPage(); });
    }
    totals() {
        let homes = 0, biz = 0, value = 0, income = 0, cash = 0, mineIncome = 0;
        for (const s of this.sites) {
            const o = this.own[s.id];
            if (!o) continue;
            value += this.value(s, o);
            if (s.type === 'biz') { biz++; income += this.rate(s, o); cash += this.cash(s, o); if (o.w === this.game.who) mineIncome += this.rate(s, o); } else homes++;
        }
        return { homes, biz, owned: homes + biz, total: this.sites.length, value, income, cash, mineIncome };
    }
    // The pause screen's own figure, beside postcards and stunt jumps.
    chip() { const t = this.totals(); return `<span class="chip">Property <b>${t.owned}/${t.total}</b></span>`; }
    renderPage(note = '') {
        const body = document.getElementById('propertybody');
        if (!body) return;
        const g = this.game, t = this.totals();
        const nh = this.sites.filter((s) => s.type === 'home').length, nb = this.sites.length - nh;
        const chip = (l, v, c = '') => `<span class="chip ${c}">${l} <b>${v}</b></span>`;
        let h = `<div class="chips">${chip('Owned', `${t.owned} of ${t.total}`)}${chip('Homes', `${t.homes}/${nh}`)}${chip('Businesses', `${t.biz}/${nb}`)}${chip('Worth', money(t.value), 'money')}${chip('Takings a day', money(t.income))}${chip('Waiting in the safes', money(Math.floor(t.cash)))}${chip('Complete', `${Math.round(t.owned / Math.max(1, t.total) * 100)} %`)}</div>`;
        if (note) h += `<p class="note">${esc(note)}</p>`;
        const owned = this.sites.filter((s) => this.own[s.id]);
        if (!owned.length) h += '<p>Nothing owned yet. Homes and businesses for sale are on the map (the legend has a switch for each): walk up to the "For sale" sign and press E.</p>';
        else {
            h += '<table><tr><th>Place</th><th>What</th><th>Where</th><th>Whose</th><th>Worth</th><th>A day</th><th>In the safe</th><th></th></tr>';
            for (const s of owned) {
                const o = this.own[s.id], biz = s.type === 'biz', cash = biz ? Math.floor(this.cash(s, o)) : 0;
                h += `<tr><td><b>${esc(s.name)}</b></td><td>${esc(s.label)}${biz ? `, level ${o.t}` : `, ${o.cars.length}/${s.slots} cars`}</td><td>${esc(s.district)}</td><td>${esc(this.whoName(o.w))}</td><td>${money(this.value(s, o))}</td><td>${biz ? money(this.rate(s, o)) + (this.boosted(o) ? ' +50 %' : '') : '-'}</td><td>${biz ? `${money(cash)} / ${money(this.cap(s, o))}` : '-'}</td><td><button type="button" data-do="way" data-v="${s.id}">Show the way</button></td></tr>`;
            }
            h += '</table>';
        }
        const sale = this.sites.filter((s) => !this.own[s.id]).sort((a, b) => a.price - b.price);
        if (sale.length) {
            h += `<h3>For sale (${sale.length})</h3><table><tr><th>Place</th><th>What</th><th>Where</th><th>Price</th><th>A day</th><th></th></tr>`;
            for (const s of sale) h += `<tr class="${s.price > g.money ? 's0' : ''}"><td>${esc(s.name)}</td><td>${esc(s.label)}</td><td>${esc(s.district)}, ${esc(s.countyName)}</td><td>${money(s.price)}</td><td>${s.type === 'biz' ? money(s.income) : '-'}</td><td><button type="button" data-do="way" data-v="${s.id}">Show the way</button></td></tr>`;
            h += '</table>';
        }
        body.innerHTML = h;
    }
    // The phone's app, when there is a phone (another piece of the game; it may come later).
    phoneApp() {
        const ph = this.game.phone;
        this.phoneDone = true;
        if (!ph || !ph.addApp) return;
        const draw = (el) => {
            const t = this.totals(), mine = this.list().filter((p) => p.owned);
            let h = `<div class="propphone"><p><b>${t.owned}</b> of ${t.total} owned &middot; ${money(t.income)} a day</p>`;
            if (!mine.length) h += '<p>Nothing owned yet. Places for sale are on the map.</p>';
            for (const p of mine) h += `<div class="row"><div><b>${esc(p.name)}</b><br><span class="small">${p.type === 'biz' ? `${money(p.cash)} of ${money(p.cap)} in the safe` : `${esc(p.ownerName)}'s home`}</span></div>${p.type === 'biz' && p.mine && p.cash > 0 ? `<button type="button" data-propcollect="${p.id}">Collect</button>` : ''}</div>`;
            el.innerHTML = `${h}</div>`;
        };
        try {
            ph.addApp({ id: 'property', name: 'Property', icon: 'house', open: (el) => {
                if (!el) return;
                draw(el);
                if (!el._propBound) { el._propBound = true; el.addEventListener('click', (e) => { const b = e.target.closest('[data-propcollect]'); if (!b) return; const r = this.collect(b.dataset.propcollect); if (r !== true && this.game.ui.message) this.game.ui.message(r, 3); draw(el); }); }
            } });
        } catch (e) { console.warn('property: the phone did not take the app', e); }
    }
}

function rnd([a, b]) { return a + Math.random() * (b - a); }
// How long a business takes to earn its price, in play time, as words.
export function payback(s) {
    const mins = s.price / s.income * 24 / (HOURS_PER_SECOND * 60);
    return mins < 90 ? `${Math.round(mins / 5) * 5} minutes` : `${(mins / 60).toFixed(mins < 600 ? 1 : 0)} hours`;
}
// A stored car from a save: only what a car is made from, nothing else.
function cleanCar(c) {
    if (!c || typeof c !== 'object' || typeof c.kind !== 'string' || !SPECS[c.kind]) return null;
    const n = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
    const r = { kind: c.kind, paint: n(c.paint, 0x9aa3ad) >>> 0 & 0xffffff, finish: typeof c.finish === 'string' ? c.finish : 'metallic', rim: typeof c.rim === 'string' ? c.rim : 'five', rimColor: n(c.rimColor, 0xc8ccd0), tint: Math.max(0, Math.min(1, n(c.tint, 0.3))), tune: {}, dmg: Math.max(0, Math.min(3, n(c.dmg, 0))) };
    // (the seven parts of the tuning garage, each at one of its levels)
    if (c.tune && typeof c.tune === 'object') for (const k in DEFAULT_TUNE) r.tune[k] = Math.max(0, Math.min(k === 'super' || k === 'brakes' || k === 'tyres' ? 2 : 3, Math.round(n(c.tune[k], 0))));
    if (c.bought === true) r.bought = true;
    if (c.look && typeof c.look === 'object') r.look = c.look;
    if (c.build && typeof c.build === 'object') { const b = cleanBuild(c.build); if (b) r.build = b; }      // (round 30: the drive-in garage's build)
    if (c.crash && typeof c.crash === 'object') r.crash = c.crash;
    return r;
}

export function installProperty(game) {
    const P = new Property(game);
    game.property = P;
    game.systems.push(P);
    installBusiness(game, P, { TIERS, JOB_BOOST });       // the business empire (business/index.js): game.business
    // what the missions ask a property system for (missions.js hasProperty, giveProperty):
    // a place by its id or by its kind ('nightclub', 'boathouse', 'home' ...)
    const ALIAS = { nightclub: 'club', hangars: 'hangar', garage: 'bodyshop', house: 'home', flat: 'home' };
    const match = (id) => { const k = ALIAS[id] || id; return P.sites.filter((s) => s.id === id || s.kind === k); };
    if (!game.properties) game.properties = {
        owns: (id) => match(id).some((s) => !!P.own[s.id]),
        // a place handed over as a reward: the first of its kind nobody owns yet, to whoever is played
        give: (id) => {
            const s = match(id).find((q) => !P.own[q.id]);
            if (!s) return false;
            P.own[s.id] = { w: game.who, t: 0, c: 0, a: P.clock, b: 0, n: 0, u: 0, j: 0, cars: [] };
            s.ver++; P.blipOf(s); P.nearT = 0;
            if (s.type === 'biz' && !Number.isFinite(P.nextTrouble)) P.nextTrouble = P.clock + rnd(TROUBLE_FIRST);
            return true;
        },
    };
    return P;
}

void BIZ;
