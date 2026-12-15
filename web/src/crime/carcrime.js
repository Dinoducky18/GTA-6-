// Crimes with cars. Taking an occupied car from its driver was there already (carseq.js);
// this adds:
//
//   parked cars   are locked: F breaks the driver's window (the alarm may go), the door
//                 is opened from inside, and the engine has to be hot-wired (a short
//                 mini-game: A and D in turn) before the car will move
//   joyriding     a car reported stolen is known by its plate: a patrol car that sees
//                 it gives chase
//   chop shop     a marked shed that buys any car that is not yours, by model and state
//   hit and run   knocking someone down is a crime where it is seen; driving on makes
//                 it a worse one, and at speed it kills
//   evading       losing the police goes on the record too

import { VARIANTS } from '../vehicles/carprofiles.js';
import { usd, money } from '../game/prices.js';

// (round 31: 2026 dollars, prices.js) what a chop shop gives, by price group: crime takings ('reward'); other plates are a paid favour ('service')
const PRICE = Object.fromEntries(Object.entries({ super: 9000, muscle: 4200, suv: 3400, pickup: 2900, saloon: 2200, van: 2000, hatch: 1500 }).map(([k, v]) => [k, usd('reward', v)]));
const PRICE_OTHER = usd('reward', 2400), PRICE_MIN = usd('reward', 150), PLATES = usd('service', 300);
const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';

export class CarCrime {
    constructor(game, crimes) {
        this.game = game;
        this.crimes = crimes;
        this.hits = [];             // people knocked down, and whether the driver stayed
        this.stolen = 0; this.sold = 0;
        this.soldModels = {};
        this.lastWanted = 0;
        // which price group a model belongs to
        this.group = {};
        for (const k of Object.keys(VARIANTS)) for (const m of VARIANTS[k]) if (!this.group[m]) this.group[m] = k;
        // F beside a parked car: it is locked (how it is got into and started: cartheft.js)
        const seq = game.people && game.people.seq;
        if (seq) {
            const onKey = seq.onKey.bind(seq);
            seq.onKey = () => (crimes.theft.onKey() ? true : onKey());
        }
        const enter = game.onEnterVehicle, exit = game.onExitVehicle;
        game.onEnterVehicle = (v) => { if (enter) enter(v); this.entered(v); };
        game.onExitVehicle = (v) => { if (exit) exit(v); this.left(v); };
        // someone is knocked down by a car
        game.onPedHit = (p, v) => this.pedHit(p, v);
        // chop shops: drive in
        for (const c of crimes.places.chops) this.adopt(c);
        this.slowT = 0; this.chopOffer = null;
    }

    // A chop shop: a marker on the road in front of the shed, where a car can stop.
    adopt(c) {
        const game = this.game;
        if (!game.activities || c.marker) return;
        const nr = c.box && this.crimes.places.door(c.box);
        let x = c.x + c.out.x * 4.5, z = c.z + c.out.z * 4.5;
        if (nr && nr.road) { const k = Math.max(3.5, Math.hypot(nr.road.x - nr.x, nr.road.z - nr.z) - 2.5); x = nr.x + c.out.x * k; z = nr.z + c.out.z * k; }
        const m = game.activities.addMarker('chop', x, z, 3.6, { name: c.name });
        m.use = () => game.ui.message(`${c.name}: bring a car that is not yours`, 2.5);
        m.hint = `${c.name}: they buy cars and ask no questions. Bring one that is not yours`;
        c.marker = m;
        if (game.parked) game.parked.clearAround(m.x, m.z, 5);
    }

    plate(car) {
        if (!car.plate) {
            const r = () => Math.floor(Math.random() * 1e6);
            const a = r(), b = r();
            car.plate = `${1 + (a % 9)}${LETTERS[a % 23]}${LETTERS[(a >> 5) % 23]}${LETTERS[(b >> 3) % 23]} ${String(100 + (b % 900))}`;
        }
        return car.plate;
    }

    // ------------------------------------------------------------------ in and out
    entered(v) {
        const C = this.crimes;
        this.plate(v);
        if (v.type === 'car' && !v.owned && !v.rental && !v.stolen && !v.policeCar) { v.stolen = true; this.stolen++; C.stats.cars = (C.stats.cars || 0) + 1; }
        if (v.type === 'car' && v.paintAtTheft === undefined && v.material.userData.uPaint) v.paintAtTheft = v.material.userData.uPaint.value.getHex();
        // the driver was hauled out of this one a moment ago: that offence is this car's
        const tk = this.taking;
        if (tk && !v.theft && v.stolen && C.time - tk.t < 15) v.theft = tk.e;
        this.taking = null;
        // (whoever saw it taken saw which car it was)
        if (v.theft && v.theft.status >= 3 && C.response.desc) C.response.describe();
        C.theft.entered(v);
    }
    left(v) { this.crimes.theft.left(v); }

    // ------------------------------------------------------------------ people under the wheels
    pedHit(p, v) {
        const g = this.game, C = this.crimes;
        if (v !== g.vehicle) return;
        if (g.audio) g.audio.thud();
        const sp = v.speed, P = g.playerPos();
        let killed = false;
        if (sp > 15) killed = C.hurtPed(p, sp > 22 ? 120 : 45 + (sp - 15) * 6, v.vel.x, v.vel.z, 'car', P);
        if (killed) { if (g.settings.blood !== false && g.weapons) g.weapons.fx.blood(p.x, g.weapons.surfaceY(p.x, p.z, p.y + 0.4), p.z, 0, 1, 0, 0.5); return; }
        const e = C.report('pedhit', P, { victim: p, victimTells: true, detail: 'knocked a person down with a car', key: 'pedhit', gap: 1.5 });
        if (e) this.hits.push({ p, e, x: p.x, z: p.z, t: 0 });
    }

    // ------------------------------------------------------------------ frame
    update(dt, game) {
        const C = this.crimes, pol = game.police, v = game.vehicle;
        const P = game.playerPos();
        // driven away from someone lying in the road
        for (let i = this.hits.length - 1; i >= 0; i--) {
            const h = this.hits[i];
            h.t += dt;
            const d = Math.hypot(P.x - h.x, P.z - h.z);
            if (d > 55 && h.t < 40) {
                this.hits.splice(i, 1);
                h.e.type = 'hitrun'; h.e.name = 'Hit and run'; h.e.detail = 'knocked a person down and drove on';
                C.stats.hitrun = (C.stats.hitrun || 0) + 1;
                if (h.e.status >= 2) C.tell([h.e], { x: h.x, y: P.y, z: h.z }, { desc: h.e.status >= 3, how: h.e.note, force: true });
            } else if (h.t >= 40 || (game.mode === 'foot' && d < 12)) this.hits.splice(i, 1);     // stayed, or came back
        }
        // a few times a second: is the plate known to a patrol car in sight? are we in a chop shop's yard?
        this.slowT -= dt;
        if (this.slowT <= 0) {
            this.slowT = 0.3;
            this.chopOffer = null;
            if (game.mode === 'drive' && v && v.type === 'car') {
                // a stolen car is hot until it is another colour or wears other plates
                if (v.theft && v.paintAtTheft !== undefined && v.material.userData.uPaint && v.material.userData.uPaint.value.getHex() !== v.paintAtTheft) { v.theft = null; v.paintAtTheft = v.material.userData.uPaint.value.getHex(); game.ui.message('Resprayed: nobody is looking for this car any more', 3.5); }
                if (v.stolen && v.theft && v.theft.status >= 2 && pol && !(pol.wanted > 0 && C.response.desc && C.response.desc.plate === this.plate(v)) && C.policeSee(P)) C.report('joyriding', P, { immediate: true, how: 'a patrol car knew the plate', detail: `was seen driving a stolen ${v.name} (${this.plate(v)})`, key: 'joy', gap: 60 });
                for (const c of C.places.chops) {
                    const m = c.marker;
                    if (!m || Math.hypot(P.x - m.x, P.z - m.z) > m.r + 1) continue;
                    if (v === game.ownCar || v.owned) this.chopOffer = { pri: 6, text: `${c.name}: they do not want your own car` };
                    else if (v.policeCar) this.chopOffer = { pri: 6, text: `${c.name}: "A patrol car? Get that away from here."` };
                    else if (pol && pol.wanted > 0) this.chopOffer = { pri: 6, text: `${c.name}: lose the police first` };
                    else { const price = this.price(v); this.chopOffer = { pri: 6, text: `E: sell this ${v.name} to ${c.name} for ${money(price)}${v.theft ? `   ·   G: other plates on it for ${money(PLATES)}` : ''}`, e: () => this.chop(c, v, price), g: v.theft ? () => this.plates(v) : null }; }
                    break;
                }
            }
        }
        if (this.chopOffer) C.offer(this.chopOffer);
        // a chase that ends with the police left behind
        if (pol) {
            if (this.lastWanted >= 2 && pol.wanted === 0 && !this.noEvade && !(game.weapons && game.weapons.down)) {
                C.stats.escapes = (C.stats.escapes || 0) + 1;
                const e = C.entry('evading', P, `lost the police at ${this.peak || this.lastWanted} stars`);
                e.status = 2; e.note = 'they never found out who it was';
            }
            if (pol.wanted === 0) this.peak = 0; else this.peak = Math.max(this.peak || 0, pol.wanted);
            this.lastWanted = pol.wanted; this.noEvade = false;
        }
        // an alarm rides with its car
        if (v && v.alarmed) { v.alarmT -= dt; if (v.alarmT <= 0 || v.hotwired) v.alarmed = false; }
    }

    // What the chop shop gives for it: by model, less for damage, and less for the same
    // model again on the same day.
    price(v) {
        const base = PRICE[this.group[v.kind]] || PRICE_OTHER;
        const again = this.soldModels[v.kind] === this.crimes.day ? 0.5 : 1;
        const k = 0.9 + 0.2 * ((Math.sin(v.kind.length * 12.9 + v.kind.charCodeAt(0)) + 1) / 2);
        return Math.max(PRICE_MIN, Math.round(base * k * again * (1 - Math.min(0.75, (v.damage || 0) * 0.5)) / 10) * 10);
    }
    chop(c, v, price) {
        const g = this.game, C = this.crimes;
        if (v.speed > 3) { g.ui.message('Stop the car first', 2); return; }
        g.exitVehicle(true);
        g.player.knock = 0; g.player.vel.set(0, 0, 0);
        g.removeVehicle(v);
        g.money += price;
        this.sold++;
        this.chopOffer = null;
        this.soldModels[v.kind] = C.day;
        C.stats.chopped = (C.stats.chopped || 0) + 1;
        C.stats.takings = (C.stats.takings || 0) + price;
        if (g.audio) g.audio.cash();
        g.ui.big('SOLD', 2);
        g.ui.message(`${c.name} takes the ${v.name} apart: $${price.toLocaleString('en-US')}`, 4);
        const e = C.entry('fencing', g.player.pos, `sold a stolen ${v.name} for parts`);
        e.note = 'nobody saw it';
        g.autosaveSoon('chop shop');
    }

    // Other plates: the car is no longer the one that was reported.
    plates(v) {
        const g = this.game;
        if (g.money < PLATES) { g.ui.message(`Other plates cost ${money(PLATES)}`, 2); return; }
        g.money -= PLATES; if (g.audio) g.audio.cash();
        v.plate = null; this.plate(v);
        v.theft = null; this.chopOffer = null;
        g.ui.message(`Other plates (${v.plate}): nobody is looking for this car any more`, 3.5);
    }

    blips() { /* chop shops are markers (activities.js) */ }
    reset() { this.hits.length = 0; this.soldModels = {}; this.lastWanted = 0; this.peak = 0; this.stolen = 0; this.sold = 0; }
    serialize() { return { sold: this.soldModels }; }
    load(s) { if (s && s.sold && typeof s.sold === 'object') this.soldModels = { ...s.sold }; }
}
