// The business empire (round 11): what makes an owned business matter. property.js
// sells the places, keeps each one's safe and runs its jobs; this adds to every owned
// business:
//
//   - takings that depend on the district (trade), the hour of the day (a club earns at
//     night, a car wash in working hours), the weather there (rain empties the boats and
//     fills the taxis), the player's reputation, the stock (a lost raid empties the
//     shelves for a game day), five lines of upgrades and a manager's cut
//   - five lines of upgrades (staff, security, equipment, decor, advertising: data.js)
//     that change the takings, the size of the safe and the risk of a raid
//   - a manager: hired once, keeps a tenth of the takings, empties the safe into the
//     owner's account every game hour and rings earlier when there is trouble
//   - raids (raids.js): a rival gang or a robber hits one of the businesses; a phone call,
//     a marker; get there in time and fight them off or chase the robber down, or lose
//     money and stock. Security makes raids rarer and gives the guards a chance alone.
//   - a second job (mission) for some kinds (data.js SECOND_JOBS)
//   - the earnings of the last seven game days (the phone's chart) and a word each new
//     game day with what the businesses made
//   - the phone app "Businesses" (phone.js)
//
// Cost: nothing per frame. property.js calls second() once a second; that does nothing
// but compare two numbers until the property clock passes a whole hour (30 s of play),
// and then, for each owned business (a few dozen at most), a handful of multiplications
// and one sample of the weather at its place. No meshes, no people, no cars except during
// a raid the player answers (raids.js), and those are the missions' own (MissionCars,
// Hostiles), made and thrown away with it.
//
// For other code:
//   game.business.info(id)            everything the phone shows of one business
//   game.business.upgrade(id, key)    key: staff, security, equipment, decor, advertising
//   game.business.hire(id) / fire(id) the manager
//   game.business.collectAll()        every safe of the played character
//   game.business.startMission(id, n) a business's job n (0 the first)
//   game.business.raids.trigger(id, type?)   a raid now (type: gang, robber, vandals)
//   game.business.damageAt(x, z, r, severity)   a hook for storms and disasters: businesses
//       within r metres lose stock for a day and a share (severity 0..1) of their safe
//   game.business.freeze = true       (tests) the district, hour, weather and reputation count 1

import { DISTRICTS } from '../../world/plan.js';
import {
    hourFactor, weatherFactor, districtK, upgradeMult, upgradeCap, upgradeCost, UPGRADES, UPGRADE_KEYS,
    MANAGER, managerCost, RAID, raidRisk, guardChance, PROFILE_NAMES, profileOf,
} from './data.js';
import { Raids } from './raids.js';
import { businessApp } from './phone.js';

const money = (v) => `$${Math.round(v).toLocaleString('en-US')}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const DAYS = 7;
const MAX_LOG = 24;

export class Business {
    constructor(game, prop, k) {
        this.game = game;
        this.prop = prop;
        this.TIERS = k.TIERS;
        this.JOB_BOOST = k.JOB_BOOST;
        this.freeze = false;
        this.nextTick = Math.floor(prop.clock) + 1;
        this.day = Math.floor(prop.clock / 24);
        this.nextRaid = prop.clock + RAID.gap;   // (no raid in the first hours of a game)
        this.log = [];                            // newest first: { t (clock), text, d (money, + or -) }
        this.dayTotal = 0;                        // what all the businesses made today (the word each morning)
        this._wx = {};
        this.raids = new Raids(game, this);
        // the kind of district each business stands in (its trade and its crime)
        for (const s of prop.sites) {
            if (s.type !== 'biz') continue;
            let ds = null;
            try { ds = DISTRICTS[game.world.plan.district(s.x, s.z)] || DISTRICTS[game.world.plan.districtNear(s.x, s.z)]; } catch (e) { ds = null; }
            s.dkind = ds ? ds.kind : '';
            const [trade, crime] = districtK(s.dkind);
            s.trade = trade; s.crime = crime;
        }
        this.mapKind();
    }

    // ------------------------------------------------------------------ the numbers
    // (o: property.js own record; the empire's fields: up, m, sl, hs, hd, rd, rl, f)
    upOf(o) { return o.up || (o.up = { staff: 0, security: 0, equipment: 0, decor: 0, advertising: 0 }); }
    rep01() {
        // the reputation, -1..1, from whoever keeps one (round 11's street events may add
        // game.reputation; else the missions' standing). (Needs Discussion: the scale)
        const g = this.game, R = g.reputation;
        let v = null;
        try {
            if (typeof R === 'number') v = R;
            else if (R && typeof R.level === 'function') v = R.level();
            else if (R) v = R.value ?? R.score ?? R.points ?? null;
            // (integration r11a) the street events keep it as game.street.rep, -100..100
            if (v == null && g.street && Number.isFinite(g.street.rep)) v = g.street.rep;
        } catch (e) { v = null; }
        if (typeof v === 'number' && Number.isFinite(v)) return clamp(v / 100, -1, 1);
        const m = g.missions && g.missions.state;
        if (m && Number.isFinite(m.rep)) return clamp(m.rep / 1000, 0, 1);
        return 0;
    }
    repFactor() { return 1 + 0.25 * this.rep01(); }
    weatherAt(s) {
        const W = this.game.world && this.game.world.weather;
        if (!W || !W.at) return null;
        try { return W.at(s.x, s.z, this._wx); } catch (e) { return null; }
    }
    // Work out a business's multipliers now (each game hour, and whenever something changes).
    factors(s, o) {
        const g = this.game, P = this.prop, fz = this.freeze;
        const up = upgradeMult(s.kind, o.up);
        const stock = o.sl > P.clock ? RAID.stockMult : 1;
        const mgr = o.m ? 1 - MANAGER.cut : 1;
        const trade = fz ? 1 : s.trade || 1;
        const rep = fz ? 1 : this.repFactor();
        const wx = fz ? 1 : weatherFactor(s.kind, this.weatherAt(s));
        const hour = fz ? 1 : hourFactor(s.kind, g.hour);
        const avg = up * stock * mgr * trade * rep * wx;
        const f = o.f || (o.f = {});
        f.up = up; f.stock = stock; f.mgr = mgr; f.trade = trade; f.rep = rep; f.wx = wx; f.hour = hour; f.avg = avg; f.now = avg * hour; f.at = P.clock;
        return f;
    }
    mult(s, o) { return (o.f || this.factors(s, o)).now; }
    avgMult(s, o) { return (o.f || this.factors(s, o)).avg; }
    capMult(o) { return upgradeCap(o.up); }
    // what a business for sale would earn a day here (the district and the reputation)
    projected(s) { return this.freeze ? 1 : (s.trade || 1) * this.repFactor(); }
    // settle at the old rate, then work out the new one
    touch(s, o) { this.prop.settle(s, o); this.factors(s, o); s.ver++; }
    risk(s, o) { return raidRisk(s.price, s.crime || 1, o.up, !!o.m); }

    // ------------------------------------------------------------------ the chart
    // property.js settle() reports what came into the safe; it goes on today's bar.
    earned(s, o, amount) {
        if (!(amount > 0)) return;
        const day = Math.floor(this.prop.clock / 24);
        if (!Array.isArray(o.hs) || o.hs.length !== DAYS) { o.hs = new Array(DAYS).fill(0); o.hd = day; }
        if (!(o.hd >= 0)) o.hd = day;
        if (day > o.hd) { const k = Math.min(DAYS, day - o.hd); for (let i = 0; i < k; i++) { o.hs.shift(); o.hs.push(0); } o.hd = day; }
        o.hs[DAYS - 1] += amount;
        this.dayTotal += amount;
    }
    // the last seven game days of a business, oldest first (today last)
    history(o) {
        const day = Math.floor(this.prop.clock / 24), out = new Array(DAYS).fill(0);
        if (!Array.isArray(o.hs)) return out;
        const lag = Math.max(0, day - (o.hd || 0));
        for (let i = 0; i < DAYS; i++) { const j = i + lag; if (j < DAYS) out[i] = Math.round(o.hs[j] || 0); }
        return out;
    }
    note(text, d = 0) { this.log.unshift({ t: Math.round(this.prop.clock * 10) / 10, text, d: Math.round(d) }); if (this.log.length > MAX_LOG) this.log.length = MAX_LOG; }

    // ------------------------------------------------------------------ the clock
    // Once a second (from property.js): only when a whole property hour has passed.
    second(game) {
        const P = this.prop;
        if (P.clock >= this.nextTick) {
            const hours = clamp(Math.floor(P.clock) - this.nextTick + 1, 1, 48);
            this.nextTick = Math.floor(P.clock) + 1;
            this.hour(hours);
        }
        if (game.phone && !this.phoneDone) { this.phoneDone = true; try { game.phone.addApp(businessApp(game, game.phone)); } catch (e) { console.warn('business: the phone did not take the app', e); } }
    }
    // A game hour (or several, after a night's sleep): every owned business.
    hour(hours = 1) {
        const g = this.game, P = this.prop;
        this.ticks = (this.ticks || 0) + 1;
        let paid = 0;
        for (const s of P.sites) {
            const o = P.own[s.id];
            if (!o || s.type !== 'biz') continue;
            P.settle(s, o);
            const stockWas = o.f ? o.f.stock : 1;
            this.factors(s, o);
            if (stockWas < 1 && o.f.stock === 1) this.note(`${s.name}: the shelves are full again`);
            // the manager empties the safe into the owner's account (the played character's
            // only: the others' managers keep it in the safe for them)
            if (o.m && o.w === g.who) {
                const n = Math.floor(o.c);
                if (n > 0) { o.c -= n; o.n = (o.n || 0) + n; o.full = false; g.money += n; paid += n; }
            }
        }
        if (paid > 0) this.mgrPaid = (this.mgrPaid || 0) + paid;
        // a new game day: a word with what yesterday brought
        const day = Math.floor(P.clock / 24);
        if (day !== this.day) {
            const total = Math.round(this.dayTotal);
            this.day = day; this.dayTotal = 0;
            if (total > 0 && this.mine().length) {
                const text = `Yesterday your businesses took ${money(total)}${this.mgrPaid ? `; the managers paid ${money(this.mgrPaid)} into your account` : ''}.`;
                this.mgrPaid = 0;
                this.note(text, 0);
                if (g.phone && g.phone.notify) { try { g.phone.notify({ from: 'Businesses', text, quiet: g.state !== 'playing' }); } catch (e) { /* the phone's own business */ } }
            }
        }
        // a raid? (one at a time, not more often than RAID.gap hours)
        if (P.clock >= this.nextRaid && !this.raids.cur) {
            const mine = this.mine();
            for (const s of mine) {
                const o = P.own[s.id], p = 1 - Math.pow(1 - Math.min(0.95, this.risk(s, o)), hours / 24);
                if (Math.random() < p) { this.raids.trigger(s.id); break; }
            }
        }
    }
    // the played character's businesses
    mine() { const P = this.prop, g = this.game, out = []; for (const s of P.sites) { const o = P.own[s.id]; if (o && s.type === 'biz' && o.w === g.who) out.push(s); } return out; }

    // ------------------------------------------------------------------ what the player does
    can(id) {
        const P = this.prop, s = P.byId.get(id), o = P.own[id];
        if (!s || s.type !== 'biz') return { why: 'There is no such business' };
        if (!o) return { why: 'You do not own it' };
        if (o.w !== this.game.who) return { why: `Only ${P.whoName(o.w)} runs it` };
        return { s, o };
    }
    upgrade(id, key) {
        const { s, o, why } = this.can(id);
        if (why) return why;
        const U = UPGRADES[key];
        if (!U) return 'There is no such upgrade';
        const up = this.upOf(o), lvl = up[key] || 0;
        if (lvl >= 3) return `${U.name}: there is nothing more to add`;
        const cost = upgradeCost(s.price, key, lvl + 1), g = this.game;
        if (!(g.money >= cost)) return `Not enough money: that costs ${money(cost)}`;
        this.prop.settle(s, o);
        g.money -= cost;
        if (g.audio) g.audio.cash();
        up[key] = lvl + 1;
        o.u = (o.u || 0) + cost;
        this.touch(s, o);
        this.note(`${s.name}: ${U.name.toLowerCase()}, ${U.levels[lvl].toLowerCase()}`, -cost);
        if (g.autosaveSoon) g.autosaveSoon('business');
        return true;
    }
    hire(id) {
        const { s, o, why } = this.can(id);
        if (why) return why;
        if (o.m) return 'It has a manager already';
        const cost = managerCost(s.price), g = this.game;
        if (!(g.money >= cost)) return `Not enough money: hiring costs ${money(cost)}`;
        this.prop.settle(s, o);
        g.money -= cost;
        if (g.audio) g.audio.cash();
        o.m = 1; o.u = (o.u || 0) + cost;
        this.touch(s, o);
        this.note(`${s.name}: a manager hired`, -cost);
        if (g.autosaveSoon) g.autosaveSoon('business');
        return true;
    }
    fire(id) {
        const { s, o, why } = this.can(id);
        if (why) return why;
        if (!o.m) return 'It has no manager';
        this.prop.settle(s, o);
        o.m = 0;
        this.touch(s, o);
        this.note(`${s.name}: the manager let go`);
        if (this.game.autosaveSoon) this.game.autosaveSoon('business');
        return true;
    }
    collectAll() {
        let n = 0;
        const g = this.game, before = g.money;
        for (const s of this.mine()) if (this.prop.collect(s.id) === true) n++;
        return n ? { n, sum: g.money - before } : 'Nothing to collect';
    }
    startMission(id, which = 0) {
        const { why } = this.can(id);
        if (why) return why;
        return this.prop.startJob(id, which);
    }
    jobDone(s, o, J) {
        // a job done brings fresh stock: shelves emptied by a raid are full again
        if (o.sl > this.prop.clock) { o.sl = 0; this.note(`${s.name}: fresh stock in`); }
        this.factors(s, o);
        this.note(`${s.name}: ${J.title.toLowerCase()} done`, J.reward || 0);
    }
    // A storm or a disaster (round 11's hurricane may call this): businesses within r
    // metres lose a share of their safe and stock for a game day. Returns how many were hit.
    damageAt(x, z, r, severity = 0.5) {
        const P = this.prop, sev = clamp(severity, 0, 1);
        let n = 0;
        for (const s of P.sites) {
            const o = P.own[s.id];
            if (!o || s.type !== 'biz' || (s.x - x) ** 2 + (s.z - z) ** 2 > r * r) continue;
            P.settle(s, o);
            const lost = Math.floor(o.c * sev);
            o.c -= lost; o.full = false;
            o.sl = Math.max(o.sl || 0, P.clock + RAID.stockHours * sev);
            this.factors(s, o);
            this.note(`${s.name}: damaged by the weather, ${money(lost)} lost`, -lost);
            n++;
        }
        return n;
    }

    // ------------------------------------------------------------------ for the phone and the panel
    info(id) {
        const P = this.prop, s = P.byId.get(id), o = P.own[id];
        if (!s || s.type !== 'biz') return null;
        const g = this.game;
        if (!o) return { id, name: s.name, label: s.label, kind: s.kind, district: s.district, county: s.countyName, price: s.price, owned: false, day: Math.round(s.income * this.projected(s)), x: s.x, z: s.z };
        const f = o.f || this.factors(s, o), up = this.upOf(o);
        const T = this.TIERS[o.t];
        const upgrades = UPGRADE_KEYS.map((k) => ({ key: k, name: UPGRADES[k].name, what: UPGRADES[k].what, level: up[k] || 0, next: (up[k] || 0) < 3 ? UPGRADES[k].levels[up[k] || 0] : '', cost: (up[k] || 0) < 3 ? upgradeCost(s.price, k, (up[k] || 0) + 1) : 0 }));
        return {
            id, name: s.name, label: s.label, kind: s.kind, district: s.district, county: s.countyName, price: s.price, owned: true, mine: o.w === g.who, owner: P.whoName(o.w), x: s.x, z: s.z,
            tier: o.t, tierName: T.name,
            day: Math.round(P.dayRate(s, o)), now: Math.round(P.rate(s, o) / 24), cash: Math.floor(P.cash(s, o)), cap: P.cap(s, o), collected: Math.round(o.n || 0), spent: Math.round(o.u || 0),
            boosted: P.boosted(o), stockLow: o.sl > P.clock, stockHours: o.sl > P.clock ? Math.ceil(o.sl - P.clock) : 0,
            manager: !!o.m, managerCost: managerCost(s.price), risk: Math.round(this.risk(s, o) * 1000) / 10, guards: Math.round(guardChance(o.up, !!o.m) * 100),
            factors: { trade: round2(f.trade), hour: round2(f.hour), weather: round2(f.wx), rep: round2(f.rep), upgrades: round2(f.up), stock: f.stock, manager: f.mgr },
            busy: PROFILE_NAMES[profileOf(s.kind)], upgrades, history: this.history(o), raids: { won: o.rd || 0, lost: o.rl || 0 },
            jobs: (s.jobs || [s.job]).map((J, i) => ({ i, title: J.title, what: J.what, need: J.need || s.vehicle, reward: J.reward || 0 })),
        };
    }
    totals() {
        let n = 0, day = 0, cash = 0, managers = 0;
        const P = this.prop;
        for (const s of this.mine()) { const o = P.own[s.id]; n++; day += P.dayRate(s, o); cash += P.cash(s, o); if (o.m) managers++; }
        return { n, day: Math.round(day), cash: Math.floor(cash), managers };
    }
    // What the panel at a business's sign adds (property.js render).
    panelHtml(s, o) {
        const g = this.game;
        if (o.w !== g.who) return '';
        const i = this.info(s.id);
        const btn = (what, v, label, price) => `<button data-do="${what}" data-v="${v}" class="${price > g.money ? 'cant' : ''}">${label}${price ? ` <small>${money(price)}</small>` : ''}</button>`;
        let h = `<h3>Running it</h3><p class="small">Right now ${money(i.now)} an hour (${esc(i.busy)}); district ${pct(i.factors.trade)}, weather ${pct(i.factors.weather)}, reputation ${pct(i.factors.rep)}${i.stockLow ? `, <b>stock low for ${i.stockHours} h</b>` : ''}. Raid risk ${i.risk} % a day. The phone's Businesses app has all of this too.</p><div class="rows">`;
        for (const u of i.upgrades) h += `<div class="row"><div><b>${esc(u.name)}</b> ${'&#9679;'.repeat(u.level)}${'&#9675;'.repeat(3 - u.level)}<br><span class="small">${esc(u.what)}</span></div><div class="opts">${u.level < 3 ? btn('bizup', u.key, esc(u.next), u.cost) : '<span class="small">done</span>'}</div></div>`;
        h += `<div class="row"><div><b>Manager</b><br><span class="small">${i.manager ? 'Empties the safe into your account every game hour; keeps a tenth.' : 'Keeps a tenth of the takings, empties the safe into your account every game hour and rings sooner when there is trouble.'}</span></div><div class="opts">${i.manager ? btn('bizfire', 1, 'Let go', 0) : btn('bizhire', 1, 'Hire', i.managerCost)}</div></div></div>`;
        if (i.jobs.length > 1) for (const J of i.jobs.slice(1)) h += `<h3>Also: ${esc(J.title.toLowerCase())}</h3><p>${esc(J.what)}.${J.reward ? ` Pays ${money(J.reward)}.` : ''}</p><div class="opts">${btn('job2', J.i, `Start: ${esc(J.title.toLowerCase())}`, 0)}</div>`;
        return h;
    }
    act(s, d, note) {
        const say = note || ((r) => r === true);
        switch (d.do) {
            case 'bizup': say(this.upgrade(s.id, d.v)); return null;
            case 'bizhire': say(this.hire(s.id)); return null;
            case 'bizfire': say(this.fire(s.id)); return null;
            default: return null;
        }
    }

    // ------------------------------------------------------------------ the maps
    mapKind() {
        const ui = this.game.ui;
        if (!ui || !ui.mapCategory) return;
        ui.mapCategory('mybiz', { name: 'Your businesses', kind: 'your business', color: '#00abeb', icon: 'till' });
    }
    blipOf(s, o, b) {
        b.cat = 'mybiz';
        const raid = this.raids.cur && this.raids.cur.site === s;
        b.color = raid ? '#ff3b30' : o.w === this.game.who ? '#00abeb' : '#9fd8c0';
        b.kind = raid ? `${s.label.toLowerCase()} under attack: get there` : `${this.prop.whoName(o.w)}'s ${s.label.toLowerCase()}: about ${money(this.prop.dayRate(s, o))} a day${o.m ? ', a manager runs it' : ''}`;
    }
    refreshBlip(s) { this.prop.blipOf(s); s.ver++; this.game._blipT = -1; }

    // ------------------------------------------------------------------ saving
    // (inside the property record: property.js serialize/load call these)
    packOwn(o, r) {
        if (o.up && UPGRADE_KEYS.some((k) => o.up[k])) r.up = { ...o.up };
        if (o.m) r.m = 1;
        if (o.sl > this.prop.clock) r.sl = Math.round(o.sl * 100) / 100;
        if (Array.isArray(o.hs) && o.hs.some((v) => v > 0)) { r.hs = o.hs.map((v) => Math.round(v)); r.hd = o.hd; }
        if (o.rd) r.rd = o.rd;
        if (o.rl) r.rl = o.rl;
    }
    unpackOwn(q, o) {
        const n = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : d);
        if (q.up && typeof q.up === 'object') { const up = this.upOf(o); for (const k of UPGRADE_KEYS) up[k] = Math.round(n(q.up[k], 0, 3, 0)); }
        o.m = q.m ? 1 : 0;
        o.sl = n(q.sl, 0, this.prop.clock + RAID.stockHours, 0);
        if (Array.isArray(q.hs) && q.hs.length === DAYS) { o.hs = q.hs.map((v) => n(v, 0, 1e9, 0)); o.hd = Math.round(n(q.hd, 0, 1e7, Math.floor(this.prop.clock / 24))); }
        o.rd = Math.round(n(q.rd, 0, 1e6, 0)); o.rl = Math.round(n(q.rl, 0, 1e6, 0));
        o.f = null;
    }
    serialize() { return { v: 1, next: Math.round(this.nextRaid * 100) / 100, log: this.log.slice(0, MAX_LOG) }; }
    load(d) {
        const P = this.prop;
        this.raids.reset();
        this.nextTick = Math.floor(P.clock) + 1;
        this.day = Math.floor(P.clock / 24); this.dayTotal = 0; this.mgrPaid = 0;
        this.nextRaid = P.clock + RAID.gap;
        this.log = [];
        if (d && typeof d === 'object') {
            if (typeof d.next === 'number' && Number.isFinite(d.next)) this.nextRaid = clamp(d.next, P.clock + 2, P.clock + 200);
            if (Array.isArray(d.log)) for (const e of d.log.slice(0, MAX_LOG)) if (e && typeof e.text === 'string') this.log.push({ t: Number(e.t) || 0, text: e.text.slice(0, 200), d: Number(e.d) || 0 });
        }
        for (const s of P.sites) { const o = P.own[s.id]; if (o && s.type === 'biz') this.factors(s, o); }
    }
}

const round2 = (v) => Math.round(v * 100) / 100;
const pct = (f) => { const p = Math.round((f - 1) * 100); return p === 0 ? 'even' : `${p > 0 ? '+' : ''}${p} %`; };

export function installBusiness(game, prop, k) {
    const B = new Business(game, prop, k);
    prop.biz = B;
    game.business = B;
    return B;
}

export { RAID, MANAGER, UPGRADES, UPGRADE_KEYS, upgradeCost, managerCost, guardChance, raidRisk };
