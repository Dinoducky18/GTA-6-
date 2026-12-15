// Travel between cities as part of the game (round 22): money carried, a record kept, flying as a place.
//
//   the wallet      at a flight point (E: the flight desk) or in the phone's Flights app, choose how much of the
//                   active character's money to take: at most WALLET.cap a flight ($200,000), for a fee of 4 % (at least WALLET.min, $26)
//                   paid on top. It arrives with the first character of the destination city.
//   the record      cities visited, flights, money moved, fees paid, stories finished: one record for all
//                   cities, in its own key (travel/traveller.js), shown on the title screen and in Flights.
//   flying          book in the Flights app (the way to the nearest flight point is set), or walk or drive to
//                   a flight point and use the desk: a departure scene, the loading card with the destination's
//                   skyline and a line about it, an arrival scene, and the character standing at the
//                   destination's flight point. Each scene is under 8 s and can be skipped (travel/scenes.js).
// What round 21 made is not changed: game.cities.fly(id, { quiet }) and the title screen's chooser still save,
// reload and carry on where that city's game was left (the tests and the chooser use them); each city's saves
// keep their keys and their contents. This module only adds to game.cities from outside:
//   game.travel.depart(id, amount, { scene })   the whole flight, as the desk does it
//   game.travel.book(id, amount)                a ticket, and the way to the nearest flight point
//   game.travel.rec                             the traveller record
// Per frame: one distance check against the flight point the cities' own check found, no allocation.

import { CITY, CITY_IDS, CITYMAP } from '../../core/city.js';
import { CITIES } from '../../data/cities/index.js';
import { WALLET, feeOf, maxCarry, readTraveller, writeTraveller, leaveFlightNote, takeFlightNote } from './traveller.js';
import { CITY_LINES, showFlightCard, hideFlightCard } from './skyline.js';
import { FlightScene } from './scenes.js';
import { installAirport } from '../../world/cities/airport/runtime.js';
import { installCreeks } from '../../world/cities/creekwater.js';
import { row, line, head } from '../phone/kit.js';

// (read once, when the page loads: the note the flight that brought us here left; its card goes up at once, over
// the loading screen, and stays until the arrival scene)
const NOTE = (() => { try { const n = typeof window !== 'undefined' ? takeFlightNote() : null; return n && n.to === CITY ? n : null; } catch (e) { return null; } })();
if (NOTE) {
    const up = () => { try { showFlightCard(CITY, { from: `From ${(CITY_LINES[NOTE.from] || [NOTE.from])[0]}`, note: 'Coming in to land' }); window.__NH_flightcard = CITY; } catch (e) { /* no card */ } };
    if (typeof document !== 'undefined' && document.body) up(); else if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', up);
    // (never left up: if no game starts, the title screen is shown after a while)
    setTimeout(() => hideFlightCard(), 90000);
}

const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
const nameOf = (id) => (CITIES[id] ? CITIES[id].name : id);
const firstOf = (id) => { const c = CITIES[id]; return c && c.cast && c.cast[0] ? c.cast[0].name : 'Mara'; };
const canPlay = (c, C) => !!c && C.others().includes(c) && (c.native || c.ready);

export class Travel {
    constructor(game) {
        this.game = game;
        const C = this.C = game.cities;
        this.rec = readTraveller();
        this.scene = new FlightScene(game);
        this.to = null; this.amount = 0;        // what the desk or the phone has chosen
        this.ticket = null;                      // { to, amount }: booked on the phone, used at a flight point
        this.busy = false; this.arrived = false; this.near = null;
        this.offer = { text: '', e: () => this.desk(), pri: 4 };
        this.lastDelivery = null;
        // ---- the cities' own pieces, added to from outside
        C.flightScreen = (el) => this.phoneScreen(el);
        const onStart = game.onStart;
        game.onStart = (cont) => { if (onStart) onStart(cont); this.started(cont); };
        // ---- stories finished (the missions tell whoever listens; Miami's campaign is only listened to)
        const M = game.missions;
        if (M && M.on) M.on('ending', (e) => { if (e && e.name) { this.rec.stories[CITY] = e.name; this.store(); this.titleUi(); } });
        this.titleUi();
    }
    store() { return writeTraveller(this.rec); }
    points() { return this.C.points || []; }
    craftAt(p) { return /heli/i.test((p && p.name) || '') ? 'heli' : 'jet'; }
    nearestPoint() {
        const P = this.game.playerPos(); let best = null, bd = 1e18;
        for (const p of this.points()) { const d = (p.x - P.x) ** 2 + (p.z - P.z) ** 2; if (d < bd) { bd = d; best = p; } }
        return best;
    }
    atPoint() { const p = this.nearestPoint(), P = this.game.playerPos(); return p && (p.x - P.x) ** 2 + (p.z - P.z) ** 2 < 12 * 12 ? p : null; }
    dests() { return this.C.others().filter((c) => c.native || (c.ready && this.C.list.includes(c))); }
    okDest(id) { const c = CITIES[id]; return !!c && id !== CITY && (c.native || c.ready) && (typeof window === 'undefined' || !window.__NH_CITIES || c.native || window.__NH_CITIES.includes(id)); }

    // ---------------------------------------------------------------- the record
    summary() {
        const r = this.rec, seen = CITY_IDS.filter((id) => r.visited[id] > 0);
        const air = r.pending.reduce((a, p) => a + p.amount, 0);
        return { cities: seen.length, of: CITY_IDS.length, seen, flights: r.flights, moved: r.moved, fees: r.fees, stories: Object.keys(r.stories).filter((k) => CITY_IDS.includes(k)), air };
    }
    summaryText() {
        const s = this.summary();
        return `Traveller: ${s.cities} of ${s.of} cities visited · ${s.flights} flight${s.flights === 1 ? '' : 's'} · ${fmt(s.moved)} carried · ${s.stories.length} stor${s.stories.length === 1 ? 'y' : 'ies'} finished${s.stories.length ? ` (${s.stories.map(nameOf).join(', ')})` : ''}${s.air ? ` · ${fmt(s.air)} in the air` : ''}`;
    }
    titleUi() {
        if (typeof document === 'undefined') return;
        const box = document.querySelector('#title .titlebox') || document.getElementById('title');
        if (!box) return;
        let el = document.getElementById('travelnote');
        if (!el) {
            el = document.createElement('div'); el.id = 'travelnote'; el.className = 'small';
            el.style.cssText = 'margin:0.5rem 0;padding:0.35rem 0.7rem;border-left:3px solid #ffc837;background:rgba(5,26,83,0.55);border-radius:0.3rem;text-align:left;';
            const note = document.getElementById('titlenote');
            if (note && note.parentNode) note.parentNode.insertBefore(el, note.nextSibling); else box.appendChild(el);
        }
        el.textContent = this.summaryText();
    }

    // ---------------------------------------------------------------- a game starts here
    started(cont) {
        const g = this.game, r = this.rec;
        r.visited[CITY] = (r.visited[CITY] || 0) + (this.counted ? 0 : 1); this.counted = true;
        // money in the air for this city: to its first character
        let sum = 0;
        for (let i = r.pending.length - 1; i >= 0; i--) if (r.pending[i].to === CITY) { sum += r.pending[i].amount; r.pending.splice(i, 1); }
        if (sum > 0) {
            const R = g.roster, c0 = R && R.chars[0];
            if (g.who === 0 || !c0) { g.money += sum; if (g.ui.setMoney) g.ui.setMoney(g.money, true); if (c0) c0.money = g.money; } else c0.money += sum;
            this.lastDelivery = { amount: sum, to: c0 ? c0.name : 'you' };
        }
        const stored = this.store();
        if (sum > 0) {
            // (kept in this city's own save at once: the record no longer holds it)
            try { if (stored) g.save('auto', true); } catch (e) { /* the next autosave */ }
            g.ui.toast(`${fmt(sum)} arrived with ${this.lastDelivery.to}`, { kind: 'good', key: 'wallet', secs: 6 });
        }
        this.titleUi();
        // the flight that brought us: stand at the flight point, the arrival scene, then the card goes
        if (NOTE && NOTE.scene && !this.arrived) {
            this.arrived = true;
            const p = this.points()[0];
            if (p) {
                try {
                    if (g.mode === 'drive' && g.vehicle) { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); }
                    g.player.place(p.x, g.world.groundAt(p.x, p.z, 300), p.z, 0);
                    g.player.vel.set(0, 0, 0);
                } catch (e) { console.warn('travel: arrival place', e && e.message); }
                hideFlightCard();
                this.scene.play({ kind: 'arrive', point: p, craft: this.craftAt(p), title: `${nameOf(CITY)}`, sub: `${p.name}. ${(CITY_LINES[CITY] || ['', ''])[1]}`, done: () => { g.ui.big(nameOf(CITY).toUpperCase(), 2.5); } });
            } else hideFlightCard();
        } else if (NOTE) hideFlightCard();
        void cont;
    }

    // ---------------------------------------------------------------- choosing
    clampAmount(n) { return Math.max(0, Math.min(Math.round(n) || 0, maxCarry(this.game.money))); }
    pick(to, amount) { if (to !== undefined && this.okDest(to)) this.to = to; if (amount !== undefined) this.amount = this.clampAmount(amount); if (!this.to || !this.okDest(this.to)) { const d = this.dests()[0]; this.to = d ? d.id : null; } this.amount = this.clampAmount(this.amount); }
    // A ticket from the phone: the way to the nearest flight point is set; the desk there knows about it.
    book(to, amount) {
        const g = this.game;
        if (!this.okDest(to)) return false;
        this.pick(to, amount);
        this.ticket = { to: this.to, amount: this.amount };
        const p = this.nearestPoint();
        if (p) { g.nav.setWaypoint(p.x, p.z, p.name, { quiet: true }); g.ui.toast(`Ticket to *${nameOf(to)}*: go to ${p.name}`, { kind: 'nav', key: 'flight', secs: 5 }); }
        return true;
    }
    // The whole flight. scene: false leaves the scenes out (the tests; a player always gets them).
    depart(to, amount = 0, opts = {}) {
        const g = this.game;
        if (this.busy || !this.okDest(to) || (g.state !== 'playing' && g.state !== 'modal')) return false;
        if (g.missions && g.missions.current) { g.ui.message('Finish the mission under way first', 3); return false; }
        if (g.police && g.police.wanted > 0) { g.ui.message('Not with the police after you', 3); return false; }
        if (g.panel && g.panel.isOpen) g.panel.close();
        if (g.phone && g.phone.isOpen && g.phone.hide) g.phone.hide();
        amount = this.clampAmount(amount);
        const fee = feeOf(amount), r = this.rec;
        this.busy = true; this.ticket = null;
        // the money leaves the character and is in the air: written before anything else happens
        if (amount > 0) {
            r.pending.push({ to, from: CITY, amount, at: Date.now() });
            r.moved += amount; r.fees += fee;
        }
        r.flights += 1;
        if (!this.store()) {
            // (storage full or blocked: nothing is carried, nothing is taken; the flight still goes)
            if (amount > 0) { r.pending.pop(); r.moved -= amount; r.fees -= fee; g.ui.message('The wallet could not be stored: your money stays here', 4); }
            amount = 0;
        } else if (amount > 0) {
            g.money -= amount + fee;
            if (g.ui.setMoney) g.ui.setMoney(g.money, true);
        }
        try { g.save('auto', true); } catch (e) { /* the flight goes anyway (round 21's rule) */ }
        const p = this.atPoint() || this.nearestPoint();
        const scene = opts.scene !== false && !!p;
        leaveFlightNote({ from: CITY, to, amount, scene });
        const go = () => {
            try { showFlightCard(to, { from: `Leaving ${nameOf(CITY)}`, note: amount > 0 ? `${fmt(amount)} travels with you, for ${firstOf(to)}` : '' }); } catch (e) { /* no card */ }
            // (the cities' own flight: saves, remembers the city, loads the page again there)
            if (!this.C.fly(to, { quiet: true })) { this.busy = false; hideFlightCard(true); }
        };
        if (scene) this.scene.play({ kind: 'depart', point: p, craft: this.craftAt(p), title: `${p.name}: leaving for ${nameOf(to)}`, sub: amount > 0 ? `${fmt(amount)} goes with you (fee ${fmt(fee)}).` : 'Nothing carried: your money stays in this city.', done: go });
        else go();
        return true;
    }

    // ---------------------------------------------------------------- the flight desk (at a flight point)
    desk() {
        const g = this.game, p = this.atPoint();
        if (!p || !g.panel || this.busy) return false;
        this.pick(this.ticket ? this.ticket.to : undefined, this.ticket ? this.ticket.amount : undefined);
        return g.panel.open({ title: `${p.name}: flights`, wide: true, render: () => this.deskHtml(), act: (d) => this.deskAct(d) });
    }
    deskHtml() {
        const g = this.game, max = maxCarry(g.money), fee = feeOf(this.amount);
        const R = g.roster, me = R && R.chars[g.who] ? R.chars[g.who].name : 'You';
        let h = '<div style="margin-bottom:0.5rem"><b>Where to</b></div><div>';
        for (const c of this.C.others()) { const ok = this.okDest(c.id); h += `<button data-do="to" data-v="${c.id}" class="${this.to === c.id ? 'on' : ''} ${ok ? '' : 'cant'}" ${ok ? '' : 'disabled'} style="margin:0.15rem">${c.name}${ok ? '' : ' (coming)'}</button>`; }
        h += `</div><div style="margin:0.9rem 0 0.4rem"><b>The wallet</b> <span class="small" style="opacity:0.8">${me} has ${fmt(g.money)}; at most ${fmt(WALLET.cap)} a flight; fee ${Math.round(WALLET.rate * 100)} % (at least ${fmt(WALLET.min)})</span></div><div>`;
        for (const s of WALLET.steps) h += `<button data-do="amt" data-v="${s}" class="${this.amount === s ? 'on' : ''} ${s > max ? 'cant' : ''}" style="margin:0.15rem">${s ? fmt(s) : 'Nothing'}</button>`;
        h += `<button data-do="amt" data-v="${max}" class="${this.amount === max && !WALLET.steps.includes(max) ? 'on' : ''}" style="margin:0.15rem">All I can (${fmt(max)})</button></div>`;
        const dest = this.to ? nameOf(this.to) : '';
        h += `<div style="margin:0.9rem 0;padding:0.6rem 0.8rem;border-left:3px solid #ffc837;background:rgba(5,26,83,0.5)">${this.amount > 0 ? `<b>${fmt(this.amount)}</b> goes to ${dest} and arrives with <b>${firstOf(this.to)}</b>. Fee <b>${fmt(fee)}</b>. ${me} keeps ${fmt(g.money - this.amount - fee)} here.` : `Nothing is carried. ${me}'s money stays in ${nameOf(CITY)}.`}</div>`;
        h += `<button data-do="go" class="on" style="font-size:1.1rem;padding:0.5rem 1.6rem" ${this.to ? '' : 'disabled'}>Board the flight to ${dest}</button>`;
        h += `<div class="small" style="opacity:0.75;margin-top:0.8rem">Your game here is saved before the flight. Each city keeps its own saved games. In-game money only.</div><div class="small" style="opacity:0.75;margin-top:0.3rem">${this.summaryText()}</div>`;
        return h;
    }
    deskAct(d) {
        if (d.do === 'to') { this.pick(d.v); return; }
        if (d.do === 'amt') { this.pick(undefined, +d.v); return; }
        if (d.do === 'go' && this.to) { const to = this.to, amt = this.amount; this.game.panel.close(); this.depart(to, amt); return 'closed'; }
    }

    // ---------------------------------------------------------------- the phone's Flights app
    phoneScreen(s) {
        const g = this.game, at = this.atPoint();
        this.pick();
        head(s, `Flights from ${nameOf(CITY)}`);
        line(s, at ? `You are at ${at.name}.` : 'Choose where to and what to carry; then go to a flight point (the way is set).', 'ph-text');
        for (const c of this.C.others()) {
            const ok = this.okDest(c.id);
            const rr = row(s, { title: c.name, sub: ok ? (at ? 'Board now' : 'Book: sets the way to the flight point') : 'coming', right: ok ? (at ? 'Fly' : 'Book') : '', icon: c.name.charAt(0), off: !ok, pick: () => { if (!ok) return; if (this.atPoint()) this.depart(c.id, this.amount); else { this.book(c.id, this.amount); if (g.phone.hide) g.phone.hide(); } } });
            rr.dataset.city = c.id;
        }
        head(s, 'The wallet');
        const max = maxCarry(g.money);
        line(s, this.amount > 0 ? `Carrying ${fmt(this.amount)} (fee ${fmt(feeOf(this.amount))}); it arrives with the first character of the city you fly to.` : 'Carrying nothing: your money stays in this city.', 'ph-text');
        for (const n of [...WALLET.steps.filter((x) => x <= max), ...(WALLET.steps.includes(max) ? [] : [max])]) {
            const rr = row(s, { title: n ? fmt(n) : 'Nothing', sub: n ? `fee ${fmt(feeOf(n))}` : '', right: this.amount === n ? 'chosen' : '', icon: '$', pick: () => { this.pick(undefined, n); if (g.phone.render) g.phone.render(); } });
            rr.dataset.amount = String(n);
        }
        head(s, 'Traveller');
        const sm = this.summary();
        line(s, `Cities visited: ${sm.cities} of ${sm.of}${sm.seen.length ? ` (${sm.seen.map(nameOf).join(', ')})` : ''}`).dataset.trav = 'cities';
        line(s, `Flights: ${sm.flights} · carried ${fmt(sm.moved)} · fees ${fmt(sm.fees)}`).dataset.trav = 'flights';
        line(s, `Stories finished: ${sm.stories.length ? sm.stories.map((k) => `${nameOf(k)} (${this.rec.stories[k]})`).join(', ') : 'none yet'}`).dataset.trav = 'stories';
        if (sm.air) line(s, `In the air: ${this.rec.pending.map((p) => `${fmt(p.amount)} to ${nameOf(p.to)}`).join(', ')}`).dataset.trav = 'air';
        line(s, 'Your game here is saved before the flight. Each city keeps its own saved games.', 'ph-note');
        return null;
    }

    // ---------------------------------------------------------------- every frame
    update() {
        const g = this.game;
        if (this.busy || g.state !== 'playing') return;
        const near = this.C.near;       // (the cities' own check, four times a second)
        if (!near) { this.near = null; return; }
        if (near !== this.near) { this.near = near; this.offer.text = this.ticket ? `E: board the flight to ${nameOf(this.ticket.to)} (${near.name})` : `E: flights from ${near.name}`; }
        if (g.mode === 'drive' && g.vehicle && g.vehicle.speed > 3) return;
        if (g.crimes && g.crimes.offer) g.crimes.offer(this.offer);
        else { g.ui.hint(this.offer.text); if (g.input.consume('start')) this.desk(); }
    }
}

export function installTravel(game) {
    if (!game.cities || !game.cities.on) return null;      // (an edition that never leaves Miami: nothing to add)
    // (round 23) the city's airport, when its map has one (world/cities/airport/): its kerb becomes the first flight point
    try { installAirport(game); } catch (e) { console.warn('airport:', e && e.message); }
    // (round 23) the city's creeks as water (world/cities/creekwater.js)
    try { installCreeks(game); } catch (e) { console.warn('creeks:', e && e.message); }
    const t = game.travel = new Travel(game);
    t.perfName = 'travel';
    game.systems.push(t);
    return t;
}
export { CITYMAP };
