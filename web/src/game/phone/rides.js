// Uber and Uber Eats (lettering only; the icons are our own drawings).
//
// Uber: the phone's way to call the cab of services.js (a real car driven along the roads to
// the nearest kerb; E gets in, "Where to?", the fare by the road distance). The app shows the
// price, the driver's name and car, and a small map with the cab coming.
//
// Uber Eats: order food from a short menu. It is paid at once; a courier drives a small car to
// the kerb near the player (the missions' driver, as the cab) and hands it over a few minutes
// later (about a minute of play). (round 30) The food goes into the bag (game/shop/inventory.js) and is eaten
// with its animation when the player wants it (H); eating restores health. One order at a time; a courier that
// cannot get through arrives all the same after 75 seconds. Nothing of it runs without an order.

import { MissionCars } from '../missions/actors.js';
import { row, line, head, el, money, dist, ICON } from './kit.js';
import { cabFare } from './services.js';
import { usd, PRICE } from '../prices.js';
import { miniMap } from './minimap.js';

// made-up first names for the drivers and couriers
const DRIVERS = ['Marisol', 'Teo', 'Dana', 'Ravi', 'Kwame', 'Ines', 'Bo', 'Yusuf', 'Grete', 'Luca', 'Noor', 'Abe'];
const nameOf = (n) => DRIVERS[Math.abs(Math.floor(n)) % DRIVERS.length];

export function uberApp(game, phone) {
    const svc = phone.svc;
    const stageText = (cab) => {
        if (!cab) return '';
        return { call: 'Finding a driver', come: 'On the way to you', wait: 'Waiting at the kerb: E to get in', choose: 'Choose where to go', ride: 'On the way', stop: 'Arriving', skip: 'Arriving', leave: 'Trip finished' }[cab.stage] || cab.stage;
    };
    const open = (s) => {
        const cab = svc.cab;
        const marks = () => { const c = svc.cab && svc.cab.car; return c ? [{ x: c.group.position.x, z: c.group.position.z, color: '#ffcc00', r: 10 }] : []; };
        const mm = miniMap(s, game, { span: 520, route: false, marks: marks(), fit: marks() });
        const card = el('div', 'ph-card', null, s);
        const big = el('div', 'ph-big', cab ? stageText(cab) : 'Where are you going?', card);
        const sub = el('div', 'ph-note', '', card);
        const info = () => {
            const c = svc.cab;
            if (!c) return `A ride from the nearest kerb. ${money(PRICE.taxi.base)} to start, ${money(PRICE.taxi.perMile)} a mile and $${PRICE.taxi.perMin.toFixed(2)} a minute (at least ${money(PRICE.taxi.min)}); skipping the ride costs half as much again.`;
            const car = c.car, p = game.playerPos();
            if (!c.driver) c.driver = nameOf((game.realTime || 0) * 7 + (car ? car.group.position.x : 0));
            const d = car ? Math.hypot(car.group.position.x - p.x, car.group.position.z - p.z) : 0;
            const eta = c.stage === 'come' && car ? ` About ${Math.max(1, Math.round(d / 11 / 60 * 2) / 2)} min away (${dist(d)}).` : '';
            return `${c.driver} in a yellow taxi.${eta}`;
        };
        sub.textContent = info();
        if (!cab) {
            const r = row(s, { title: 'Request a ride', sub: 'Uber: a cab to the kerb near you', icon: ICON.taxi, pick: () => {
                const why = svc.callCab();
                phone.ring('Uber', 2);
                if (why) { game.ui.message(why, 3.5); if (game.audio) game.audio.beep(3); phone.refusedService = why; return; }
                phone.refusedService = null;
                game.ui.toast('Uber: a driver is on the way to the kerb near you', { kind: 'good', key: 'svc', secs: 4 });
                phone.render();
            } });
            r.dataset.act = 'ride';
        } else line(s, 'When the cab is at the kerb, walk up to it and press E. The phone then asks where to.');
        head(s, 'Prices');
        line(s, `1 km of road: about ${money(cabFare(1000))}. 3 km: about ${money(cabFare(3000))}. 10 km: about ${money(cabFare(10000))}. Paid when you get out.`);
        let n = 0, had = !!cab;
        return { tick: () => {
            if (!!svc.cab !== had) { phone.render(); return; }
            if (++n % 2) return;
            const m = marks();
            mm.draw({ marks: m, fit: m });
            big.textContent = svc.cab ? stageText(svc.cab) : 'Where are you going?';
            sub.textContent = info();
        } };
    };
    return { id: 'uber', name: 'Uber', icon: ICON.taxi, open };
}

// ---------------------------------------------------------------- Uber Eats
// (round 31: 2026 dollars, prices.js) the dishes at old (about 2020) prices x 'retail'; the delivery fee is a service
const MENU = [
    { id: 'burger', place: 'The Grill Shack', what: 'Double burger and fries', price: usd('retail', 14), hp: 40 },
    { id: 'tacos', place: 'Taco Truck on 5th', what: 'Three tacos', price: usd('retail', 11), hp: 30 },
    { id: 'bowl', place: 'Green Bowl', what: 'Grain bowl and a juice', price: usd('retail', 16), hp: 55 },
    { id: 'pizza', place: 'Slice Corner', what: 'A whole pizza', price: usd('retail', 22), hp: 75 },
    { id: 'cubano', place: 'Harbour Sandwich Co.', what: 'Pressed sandwich and coffee', price: usd('retail', 12), hp: 35 },
];
const FEE = usd('service', 4);

export class Eats {
    constructor(game, phone) { this.game = game; this.phone = phone; this.order = null; this.cars = null; }
    get active() { return !!this.order; }
    why(item) {
        const g = this.game;
        if (this.order) return 'An order is already on its way';
        if (g.missions && g.missions.current) return 'Not during a mission';
        if (g.money < item.price + FEE) return `That costs ${money(item.price + FEE)}: not enough money`;
        return null;
    }
    place(item) {
        const why = this.why(item);
        if (why) return why;
        const g = this.game;
        this.phone.pay(item.price + FEE, `Uber Eats: ${item.place}`);
        this.order = { item, t: 0, stage: 'cook', car: null, courier: nameOf(g.playTime * 13 + item.price), who: g.who, eta: 60 };
        this.ordered = (this.ordered || 0) + 1;
        return null;
    }
    // a kerb near the player for the courier
    kerb() {
        const g = this.game, P = g.playerPos();
        return g.activities ? g.activities.kerbSpot(P.x, P.z, 0, 250) : null;
    }
    // (twice ... every frame while there is an order: phone.update)
    update(dt) {
        const o = this.order, g = this.game;
        if (!o) return;
        if (o.who !== g.who) { this.cancel('The order went to the other address'); return; }
        o.t += dt;
        if (this.cars) this.cars.update(dt);
        const P = g.playerPos();
        if (o.stage === 'cook' && o.t > 22) {
            // the food is ready: the courier sets off from 120 m away
            o.stage = 'drive';
            const k = this.kerb();
            if (k) {
                const plan = g.world.plan;
                let from = null;
                for (let i = 0; i < 8 && !from; i++) {
                    const a = i * 0.785 + o.t, nr = plan.nearestRoad(k.x + Math.sin(a) * 120, k.z + Math.cos(a) * 120, 90);
                    if (nr) { const sp = g.laneSpot(nr.edge, nr.t), d = Math.hypot(sp.x - P.x, sp.z - P.z); if (d > 60 && d < 200) from = sp; }
                }
                if (from) {
                    if (!this.cars) this.cars = new MissionCars(g);
                    o.to = { x: k.x, z: k.z, yaw: k.yaw };
                    this.cars.spawn({ kind: 'hatch', mode: 'route', to: o.to, speed: 12, paint: 0xe2681c, finish: 'gloss', tint: 0.3 }, from.x, from.z, from.yaw, (car) => { o.car = car; car.name = 'Uber Eats courier'; });
                }
            }
        }
        if (o.stage === 'drive') {
            const car = o.car;
            let here = false;
            if (car && g.vehicles.includes(car)) {
                const c = car.group.position, d = Math.hypot(c.x - P.x, c.z - P.z);
                if (car.ai.arrived || d < 14 || (o.to && Math.hypot(o.to.x - c.x, o.to.z - c.z) < 8)) here = true;
            }
            if (here || o.t > 22 + 75) this.handOver();
        }
        if (o.stage === 'leave') {
            const car = o.car;
            if (!car || !g.vehicles.includes(car) || o.t > o.leaveAt + 30 || Math.hypot(car.group.position.x - P.x, car.group.position.z - P.z) > 150) { if (car && this.cars) this.cars.remove(car); if (this.cars) this.cars.clear(); this.order = null; }
        }
    }
    handOver() {
        const o = this.order, g = this.game, W = g.weapons;
        // (round 30, shopping) the courier hands over a bag: into your bag, eaten when you want it (H), with its animation
        const it = o.item, good = { key: `eats:${it.id}`, id: it.id, name: it.what, price: it.price, kind: 'food', shape: it.id === 'pizza' ? 'box' : 'meal', open: 'box', cal: Math.round(it.hp * 22), heal: it.hp, color: 0xe2681c };
        let gained = 0;
        if (g.shopping && g.shopping.deliver(good)) g.ui.toast(`Uber Eats: ${o.courier} handed over your ${it.what.toLowerCase()}. It is in your bag: H to eat`, { kind: 'good', key: 'eats', secs: 5 });
        else {
            const before = W ? W.health : 100;
            if (W && !W.down) { W.health = Math.min(100, W.health + it.hp); W.vitKey = ''; }
            gained = W ? Math.round(W.health - before) : 0;
            g.ui.toast(`Uber Eats: ${o.courier} handed over your ${it.what.toLowerCase()}. ${gained > 0 ? `+${gained} health` : 'You were not hungry, but it was good'}`, { kind: 'good', key: 'eats', secs: 5 });
        }
        if (g.audio && g.audio.ok && g.audio.cash) g.audio.tone(660, 0.08, 0.06, 'sine');
        this.phone.notify({ from: 'Uber Eats', kind: 'receipt', quiet: true, text: `Delivered by ${o.courier}: ${o.item.what} from ${o.item.place}. ${money(o.item.price + FEE)} paid (with the ${money(FEE)} delivery fee).` });
        this.delivered = (this.delivered || 0) + 1;
        this.lastGain = gained;
        this.byCar = !!(o.car && g.vehicles.includes(o.car));
        o.stage = 'leave'; o.leaveAt = o.t;
        const car = o.car;
        if (car && g.vehicles.includes(car)) {
            const yaw = car.yaw, c = car.group.position, nr = g.world.plan.nearestRoad(c.x + Math.sin(yaw) * 400, c.z + Math.cos(yaw) * 400, 400);
            if (nr && this.cars) { const a = car.ai; a.mode = 'route'; a.arrived = false; a.speed = 13; car.controls.handbrake = 0; this.cars.route(car, { x: nr.x, z: nr.z }); }
        } else { if (this.cars) this.cars.clear(); this.order = null; }
    }
    cancel(why) {
        const o = this.order;
        if (o && o.car && this.cars) this.cars.remove(o.car);
        if (this.cars) this.cars.clear();
        if (o && o.stage !== 'leave') { this.phone.pay(-(o.item.price + FEE), 'Uber Eats refund'); this.game.ui.toast(`Uber Eats: ${why}. Refunded`, { kind: 'info', key: 'eats' }); }
        this.order = null;
    }
    reset() { if (this.order && this.order.car && this.cars) this.cars.remove(this.order.car); if (this.cars) this.cars.clear(); this.order = null; }
}

export function eatsApp(game, phone) {
    const E = phone.eats;
    const open = (s) => {
        const o = E.order;
        if (o) {
            const c = o.car, marks = c ? [{ x: c.group.position.x, z: c.group.position.z, color: '#ff9f0a', r: 10 }] : [];
            const mm = miniMap(s, game, { span: 480, route: false, marks, fit: marks });
            const card = el('div', 'ph-card', null, s);
            const big = el('div', 'ph-big', '', card), sub = el('div', 'ph-note', '', card);
            const txt = () => {
                const q = E.order;
                if (!q) return ['Delivered', 'Enjoy your meal.'];
                if (q.stage === 'cook') return ['Preparing your order', `${q.item.place} is making it. ${q.courier} will bring it.`];
                if (q.stage === 'drive') { const cc = q.car, p = game.playerPos(); const d = cc ? Math.hypot(cc.group.position.x - p.x, cc.group.position.z - p.z) : 0; return ['On the way', `${q.courier} is ${cc ? dist(d) : 'nearly'} away in an orange hatchback.`]; }
                return ['Delivered', `${q.courier} handed it over.`];
            };
            [big.textContent, sub.textContent] = txt();
            line(s, `${o.item.what} from ${o.item.place}: ${money(o.item.price + FEE)} paid. +${o.item.hp} health when it arrives.`);
            let n = 0;
            return { tick: () => { if (!E.order || E.order.stage === 'leave') { if (!E.shownDone) { E.shownDone = true; phone.render(); } } if (++n % 2) return; const q = E.order, cc = q && q.car, m = cc ? [{ x: cc.group.position.x, z: cc.group.position.z, color: '#ff9f0a', r: 10 }] : []; mm.draw({ marks: m, fit: m }); [big.textContent, sub.textContent] = txt(); } };
        }
        E.shownDone = false;
        line(s, `Food brought to you in a few minutes. Eating restores health. Delivery ${money(FEE)}.`);
        head(s, 'Order again');
        for (const it of MENU) {
            const r = row(s, { title: it.place, sub: `${it.what}: +${it.hp} health`, right: money(it.price), icon: it.place.charAt(0), pick: () => {
                const why = E.place(it);
                if (why) { game.ui.message(why, 3); if (game.audio) game.audio.beep(3); phone.refusedEats = why; return; }
                phone.refusedEats = null;
                game.ui.toast(`Uber Eats: ${it.place} has your order`, { kind: 'good', key: 'eats', secs: 3 });
                phone.render();
            } });
            r.dataset.food = it.id;
        }
        return null;
    };
    return { id: 'ubereats', name: 'Uber Eats', icon: ICON.app, open };
}
export { MENU as EATS_MENU };
