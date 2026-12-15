// sbs-hd-activities: property income.
//
// The businesses already earn (property.js, business/): takings into a safe with the
// property clock, upgrades, a manager, raids to fight off. This adds:
//
//   Rent      every owned home lets its spare rooms: rent builds up in a rent box with the
//             property clock (one game hour every 30 s of play, as the takings), 1.2 % of
//             the home's price a game day, up to two days (three with the concierge).
//             Three upgrades raise it (HOME_UPS). Only the owner collects it.
//   Inspections   now and then (every 30 to 54 game hours, while the played character owns
//             something) an inspector calls at one of their places: a message with the way
//             there and four game hours (two minutes of play) to be there (within 30 m).
//             Pass (the chance grows with the place's upgrades): a bonus of a quarter of a
//             day's income. Fail: a fine of 40 % of a day's income. Not there: 60 %. A
//             consultant can be paid from the phone instead (30 %), and it passes.
//   The phone's "Landlord" app: everything owned, what it earns a day, what waits to be
//             collected, Collect everything, each home's and business's upgrades, the
//             inspection and any raid under way (with the way there), the last events.
//
// Saved in game.progress.income (so it rides in every save the game writes):
//   { v, homes: { id: { c, a, n, up: { furnish, renovate, concierge } } }, next, pend, log, tot }
// A save without it loads with no rent collected yet (rent starts from the clock at load).
// Cost: nothing per frame; once a second a comparison of the clock, a few sums on a change.

import { usd } from '../prices.js';      // (round 31: the consultant's least fee, a service; rent follows the 2026 home prices)

const money = (v) => `$${Math.round(v).toLocaleString('en-US')}`;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const num = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : d);

export const RENT = { share: 0.012, capDays: 2, conciergeDays: 1 };
export const HOME_UPS = [
    { key: 'furnish', name: 'Furnished rooms', what: 'Rent a third higher', mult: 1.3, cost: 0.12 },
    { key: 'renovate', name: 'A full renovation', what: 'Rent 45 % higher, inspections easier', mult: 1.45, cost: 0.25 },
    { key: 'concierge', name: 'Smart locks and a concierge', what: 'Rent 35 % higher, the box holds a day more', mult: 1.35, cost: 0.4 },
];
export const INSPECT = { gap: [30, 54], hours: 4, reach: 30, base: 0.55, perUp: 0.12, bonus: 0.25, fine: 0.4, noShow: 0.6, consultant: 0.3 };
const LOG_MAX = 20;

export function rentRate(price, up) {
    let k = RENT.share;
    for (const u of HOME_UPS) if (up && up[u.key]) k *= u.mult;
    return price * k;          // a game day
}

export class Income {
    constructor(hub) {
        this.hub = hub; this.game = hub.game;
        this.secT = 0; this._p = null;
    }
    get P() { return this.game.property; }
    get st() {
        const g = this.game, p = g.progress || (g.progress = {});
        let s = p.income;
        if (!s || typeof s !== 'object' || Array.isArray(s)) s = p.income = {};
        if (this._p !== p) { this._p = p; this.clean(s); }
        return s;
    }
    clean(s) {
        const P = this.P, clock = P ? P.clock : 0;
        if (!s.homes || typeof s.homes !== 'object' || Array.isArray(s.homes)) s.homes = {};
        for (const id of Object.keys(s.homes)) {
            const r = s.homes[id];
            if (!r || typeof r !== 'object') { delete s.homes[id]; continue; }
            r.c = num(r.c, 0, 1e9, 0); r.a = num(r.a, 0, clock + 24, clock); r.n = num(r.n, 0, 1e12, 0);
            const up = r.up && typeof r.up === 'object' ? r.up : {};
            r.up = {}; for (const u of HOME_UPS) r.up[u.key] = up[u.key] ? 1 : 0;
        }
        s.next = num(s.next, 0, clock + 200, clock + rnd(INSPECT.gap));
        if (s.pend && (typeof s.pend !== 'object' || typeof s.pend.id !== 'string' || !Number.isFinite(s.pend.due))) s.pend = null;
        if (!Array.isArray(s.log)) s.log = [];
        s.log = s.log.filter((e) => e && typeof e.text === 'string').slice(0, LOG_MAX);
        const t = s.tot && typeof s.tot === 'object' ? s.tot : {};
        s.tot = { rent: num(t.rent, 0, 1e12, 0), biz: num(t.biz, 0, 1e12, 0), pass: num(t.pass, 0, 1e6, 0), fail: num(t.fail, 0, 1e6, 0), fines: num(t.fines, 0, 1e12, 0), ups: num(t.ups, 0, 1e6, 0) };
        s.v = 1;
    }
    note(text, d = 0) { const s = this.st; s.log.unshift({ t: Math.round((this.P ? this.P.clock : 0) * 10) / 10, text: String(text).slice(0, 200), d: Math.round(d) }); if (s.log.length > LOG_MAX) s.log.length = LOG_MAX; }

    // ------------------------------------------------------------------ the homes
    homes() {
        const P = this.P, out = [];
        if (!P || !P.sites) return out;
        for (const s of P.sites) { const o = P.own[s.id]; if (o && s.type === 'home') out.push(s); }
        return out;
    }
    rec(s) {
        const H = this.st.homes, P = this.P;
        let r = H[s.id];
        if (!r) r = H[s.id] = { c: 0, a: P.clock, n: 0, up: { furnish: 0, renovate: 0, concierge: 0 } };
        return r;
    }
    rate(s) { return rentRate(s.price, this.rec(s).up); }
    cap(s) { const r = this.rec(s); return this.rate(s) * (RENT.capDays + (r.up.concierge ? RENT.conciergeDays : 0)); }
    rent(s) { const r = this.rec(s), P = this.P; return Math.min(this.cap(s), r.c + this.rate(s) * Math.max(0, P.clock - r.a) / 24); }
    settle(s) { const r = this.rec(s); r.c = this.rent(s); r.a = this.P.clock; }
    mine(s) { const o = this.P && this.P.own[s.id]; return !!o && o.w === this.game.who; }
    collectRent(id) {
        const P = this.P, s = P && P.byId.get(id), g = this.game;
        if (!s || s.type !== 'home') return 'There is no such home';
        if (!P.own[id]) return 'You do not own it';
        if (!this.mine(s)) return `Only ${P.whoName(P.own[id].w)} collects the rent there`;
        this.settle(s);
        const r = this.rec(s), n = Math.floor(r.c);
        if (n <= 0) return 'No rent to collect yet';
        r.c -= n; r.n += n; this.st.tot.rent += n;
        g.money += n;
        if (g.audio && g.audio.cash) g.audio.cash();
        this.note(`${s.name}: ${money(n)} rent collected`, n);
        if (g.autosaveSoon) g.autosaveSoon('rent');
        return true;
    }
    upgradeHome(id, key) {
        const P = this.P, s = P && P.byId.get(id), g = this.game;
        if (!s || s.type !== 'home' || !P.own[id]) return 'You do not own it';
        if (!this.mine(s)) return `Only ${P.whoName(P.own[id].w)} can do that`;
        const U = HOME_UPS.find((u) => u.key === key);
        if (!U) return 'There is no such upgrade';
        const r = this.rec(s);
        if (r.up[key]) return `${U.name}: done already`;
        const cost = Math.round(s.price * U.cost);
        if (!(g.money >= cost)) return `Not enough money: that costs ${money(cost)}`;
        this.settle(s);
        g.money -= cost;
        r.up[key] = 1; this.st.tot.ups++;
        if (g.audio && g.audio.cash) g.audio.cash();
        this.note(`${s.name}: ${U.name.toLowerCase()}`, -cost);
        if (g.autosaveSoon) g.autosaveSoon('upgrade');
        return true;
    }
    // everything the played character can collect: rent boxes and business safes
    collectAll() {
        const g = this.game, before = g.money;
        let n = 0;
        for (const s of this.homes()) if (this.mine(s) && this.collectRent(s.id) === true) n++;
        const B = g.business;
        if (B && B.collectAll) {
            const m0 = g.money, r = B.collectAll();
            if (r && typeof r === 'object') { n += r.n; this.st.tot.biz += g.money - m0; this.note(`${r.n} business safe${r.n > 1 ? 's' : ''} emptied`, g.money - m0); }
        }
        return n ? { n, sum: g.money - before } : 'Nothing to collect';
    }
    totals() {
        const g = this.game, P = this.P;
        let rentDay = 0, rentNow = 0, homes = 0;
        for (const s of this.homes()) { if (!this.mine(s)) continue; homes++; rentDay += this.rate(s); rentNow += this.rent(s); }
        const B = g.business, bt = B && B.totals ? B.totals() : { n: 0, day: 0, cash: 0 };
        void P;
        return { homes, rentDay: Math.round(rentDay), rentNow: Math.floor(rentNow), biz: bt.n, bizDay: bt.day, bizNow: bt.cash, day: Math.round(rentDay + bt.day), now: Math.floor(rentNow + bt.cash), collected: Math.round(this.st.tot.rent + this.st.tot.biz) };
    }
    // a day's income of a place (rent, or a business's takings)
    dayOf(s) {
        const P = this.P, o = P.own[s.id];
        if (s.type === 'home') return this.rate(s);
        return o ? P.dayRate(s, o) : 0;
    }

    // ------------------------------------------------------------------ inspections
    passChance(s) {
        const P = this.P, o = P.own[s.id];
        let k = INSPECT.base;
        if (s.type === 'home') { const r = this.rec(s); for (const u of HOME_UPS) if (r.up[u.key]) k += INSPECT.perUp; }
        else if (o) { const up = o.up || {}; k += 0.05 * ((up.equipment || 0) + (up.decor || 0)) + 0.04 * (up.staff || 0) + 0.03 * (o.t || 0); }
        return clamp(k, 0.3, 0.97);
    }
    places() {
        const P = this.P, g = this.game, out = [];
        if (!P || !P.sites) return out;
        for (const s of P.sites) { const o = P.own[s.id]; if (o && o.w === g.who) out.push(s); }
        return out;
    }
    busy() {
        const g = this.game, M = g.missions;
        return g.state !== 'playing' || !!(M && M.current) || !!(g.activities && g.activities.current) || !!(g.police && g.police.wanted > 0);
    }
    second() {
        const P = this.P;
        if (!P) return;
        const s = this.st, g = this.game;
        if (s.pend) {
            const site = P.byId.get(s.pend.id);
            if (!site || !P.own[site.id]) { s.pend = null; return; }
            const p = g.playerPos();
            if (Math.hypot(p.x - site.x, p.z - site.z) < INSPECT.reach) this.inspect(site, false);
            else if (P.clock > s.pend.due) this.missed(site);
            return;
        }
        if (P.clock < s.next) return;
        const list = this.places();
        if (!list.length) { s.next = P.clock + rnd(INSPECT.gap); return; }
        // (not in the middle of something: it waits a game hour)
        if (this.busy()) { s.next = P.clock + 1; return; }
        const site = list[Math.floor(Math.random() * list.length)];
        this.call(site);
    }
    call(site) {
        const s = this.st, P = this.P, g = this.game;
        s.pend = { id: site.id, due: P.clock + INSPECT.hours };
        const what = site.type === 'home' ? 'a housing inspector' : 'a health and safety inspector';
        const text = `${what[0].toUpperCase()}${what.slice(1)} is calling at ${site.name} within ${INSPECT.hours} game hours. Be there to show them round, or pay a consultant from the Landlord app.`;
        this.note(`${site.name}: an inspection is due`);
        if (g.phone && g.phone.notify) { try { g.phone.notify({ from: 'City Inspections', text, wp: { x: site.x, z: site.z, label: `Inspection: ${site.name}` } }); } catch (e) { /* the phone's own */ } }
        else if (g.ui && g.ui.toast) g.ui.toast(text, { kind: 'mission', secs: 7 });
        return s.pend;
    }
    // the inspector's verdict (paid: a consultant was paid and it passes)
    inspect(site, paid) {
        const s = this.st, P = this.P, g = this.game, day = this.dayOf(site);
        s.pend = null; s.next = P.clock + rnd(INSPECT.gap);
        const pass = paid || Math.random() < this.passChance(site);
        let d;
        if (pass) {
            d = paid ? 0 : Math.round(day * INSPECT.bonus);
            if (d) g.money += d;
            s.tot.pass++;
            this.note(`${site.name}: inspection passed${d ? `, ${money(d)} of new custom` : ''}`, d);
            g.ui.toast(`Inspection at ${site.name} *passed*${d ? `: +${money(d)}` : ''}`, { kind: 'good', icon: 'check', secs: 5 });
        } else {
            d = Math.round(day * INSPECT.fine);
            g.money -= d; s.tot.fail++; s.tot.fines += d;
            this.note(`${site.name}: inspection failed, fined ${money(d)}`, -d);
            g.ui.toast(`Inspection at ${site.name} *failed*: fined ${money(d)}. Upgrades make it easier.`, { kind: 'bad', secs: 6 });
        }
        if (g.autosaveSoon) g.autosaveSoon('inspection');
        return pass;
    }
    missed(site) {
        const s = this.st, P = this.P, g = this.game, d = Math.round(this.dayOf(site) * INSPECT.noShow);
        s.pend = null; s.next = P.clock + rnd(INSPECT.gap);
        g.money -= d; s.tot.fail++; s.tot.fines += d;
        this.note(`${site.name}: nobody met the inspector, fined ${money(d)}`, -d);
        if (g.phone && g.phone.notify) { try { g.phone.notify({ from: 'City Inspections', text: `Nobody was at ${site.name} for the inspection. A fine of ${money(d)} has been taken.` }); } catch (e) { /* the phone's */ } }
        else g.ui.toast(`Missed the inspection at ${site.name}: fined ${money(d)}`, { kind: 'bad', secs: 6 });
    }
    consultantCost() { const s = this.st, site = s.pend && this.P.byId.get(s.pend.id); return site ? Math.max(usd('service', 200), Math.round(this.dayOf(site) * INSPECT.consultant)) : 0; }
    payConsultant() {
        const s = this.st, g = this.game, site = s.pend && this.P.byId.get(s.pend.id);
        if (!site) return 'No inspection is due';
        const c = this.consultantCost();
        if (!(g.money >= c)) return `Not enough money: the consultant costs ${money(c)}`;
        g.money -= c;
        this.note(`${site.name}: a consultant handled the inspection`, -c);
        this.inspect(site, true);
        return true;
    }
    raidsWon() { const P = this.P; let n = 0; if (P) for (const id in P.own) n += P.own[id].rd || 0; return n; }
}

function rnd([a, b]) { return a + Math.random() * (b - a); }
