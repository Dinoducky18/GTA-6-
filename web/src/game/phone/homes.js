// Zillow, Carvana and Find My (lettering only; our own icons).
//
// Zillow: the properties piece (game.property): what is for sale, nearest first (homes and
// businesses with their price and what a business earns a day), buying one from the phone,
// the way to it, and what is owned with its safe to collect.
// Carvana: a car from the dealers' stock (dealer.js stockOf: everyday, premium, trucks), paid
// on the phone and delivered to the nearest kerb a few seconds later; it becomes the
// character's car (the dealers' own buy(), with the kerb near the player instead of the
// showroom's).
// Find My: the character's car and the other three characters on a small map, each with its
// distance; choosing one sets the waypoint there.

import { stockOf } from '../dealer.js';
import { modelName } from '../../vehicles/carmodels.js';
import { row, line, head, el, money, dist, ICON } from './kit.js';
import { miniMap } from './minimap.js';

export function zillowApp(game, phone) {
    const P = () => game.property;
    const near = (list) => { const p = game.playerPos(); return list.map((x) => ({ ...x, d: Math.hypot(x.x - p.x, x.z - p.z) })).sort((a, b) => a.d - b.d); };
    const detail = (it) => phone.push(it.name, (s) => {
        const c = el('div', 'ph-card', null, s);
        el('div', 'ph-big', money(it.price), c);
        el('div', 'ph-note', `${it.type === 'biz' ? `${it.label || 'Business'}: ${money(it.income)} a day` : it.label || 'Home'}. ${it.district || ''}${it.county ? `, ${it.county}` : ''}. ${dist(it.d)} away.`, c);
        if (it.owned) line(s, it.mine ? 'It is yours.' : `${it.ownerName} owns it.`);
        else {
            const r = row(s, { title: 'Buy it', sub: game.money >= it.price ? 'Paid from your account at once' : `You have ${money(game.money)}`, icon: ICON.house, off: game.money < it.price, pick: () => {
                const why = P().buy(it.id);
                if (why !== true) { game.ui.message(String(why), 3); phone.refusedBuy = why; return; }
                phone.boughtHome = it.id;
                phone.back();
            } });
            r.dataset.act = 'buy';
        }
        row(s, { title: 'Show the way', sub: 'Sets the waypoint', icon: ICON.map, pick: () => { game.nav.setWaypoint(it.x, it.z, it.name); } }).dataset.act = 'way';
        return null;
    });
    const open = (s) => {
        const Pr = P();
        if (!Pr || typeof Pr.list !== 'function') { line(s, 'No listings in this area.'); return null; }
        let all = [];
        try { all = near(Pr.list()); } catch (e) { all = []; }
        const mine = all.filter((x) => x.owned && x.mine), sale = all.filter((x) => !x.owned);
        const c = el('div', 'ph-card', null, s);
        el('div', 'ph-big', `${mine.length} owned`, c);
        el('div', 'ph-note', `${sale.length} places for sale. Businesses earn every game day; collect from here.`, c);
        if (mine.length) {
            head(s, 'Owned');
            for (const it of mine) {
                const can = it.type === 'biz' && it.cash > 0;
                const r = row(s, { title: it.name, sub: it.type === 'biz' ? `${money(it.cash)} of ${money(it.cap)} in the safe` : 'Your home', right: can ? 'Collect' : '', icon: ICON.house, pick: () => {
                    if (!can) { detail(it); return; }
                    const res = Pr.collect(it.id);
                    if (res !== true) game.ui.message(String(res), 3);
                    phone.render();
                } });
                r.dataset.own = it.id;
            }
        }
        head(s, 'For sale near you');
        for (const it of sale.slice(0, 25)) {
            const r = row(s, { title: it.name, sub: `${it.type === 'biz' ? `${money(it.income)} a day` : 'Home'}, ${dist(it.d)}`, right: money(it.price), icon: it.type === 'biz' ? '$' : ICON.house, pick: () => detail(it) });
            r.dataset.sale = it.id;
        }
        return null;
    };
    return { id: 'zillow', name: 'Zillow', icon: ICON.house, open };
}

// ---------------------------------------------------------------- Carvana
const PAINTS = [[0xc8102e, 'Red'], [0x111111, 'Black'], [0xf4f4f4, 'White'], [0x0f3a8a, 'Blue'], [0x9aa3ad, 'Silver']];
export function carvanaApp(game, phone) {
    const deliver = (kind, paint) => {
        const g = game, D = g.dealers;
        if (!D || typeof D.buy !== 'function') return 'Delivery is not available here';
        if (g.missions && g.missions.current) return 'Not during a mission';
        if (g.police && g.police.wanted > 0) return 'Not with the police after you';
        if (phone.carvanaJob) return 'A car is already on its way';
        const P = g.playerPos();
        const k = g.activities ? g.activities.kerbSpot(P.x, P.z, 0, 250) : null;
        if (!k) return 'There is no road near enough for the truck';
        const price = Math.round(stockPrice(kind));
        if (g.money < price) return `That costs ${money(price)}: not enough money`;
        phone.carvanaJob = { t: 6, kind, paint, who: g.who };
        g.ui.toast(`Carvana: your ${modelName(kind)} is on the truck. A few seconds to the kerb`, { kind: 'good', key: 'carvana', secs: 4 });
        return null;
    };
    const cat = (kind, title) => phone.push(title, (s) => {
        const list = stockOf(kind).slice().sort((a, b) => a[1] - b[1]);
        line(s, 'Paid on the phone, delivered to the nearest kerb. Your car until now goes to your garage.');
        for (const c of list.slice(0, 30)) {
            const r = row(s, { title: modelName(c[0]), sub: `${c[3] || ''} ${c[2] || ''}`.trim(), right: money(c[1]), icon: ICON.taxi, pick: () => phone.push(modelName(c[0]), (s2) => {
                const card = el('div', 'ph-card', null, s2);
                el('div', 'ph-big', money(c[1]), card);
                el('div', 'ph-note', `${c[3] || ''} ${c[2] || ''}. Delivered free to where you stand.`.trim(), card);
                head(s2, 'Colour and buy');
                for (const [p, n] of PAINTS) row(s2, { title: `Buy in ${n}`, sub: game.money >= c[1] ? 'Delivered in a few seconds' : `You have ${money(game.money)}`, off: game.money < c[1], pick: () => {
                    const why = deliver(c[0], p);
                    if (why) { game.ui.message(why, 3); phone.refusedCar = why; return; }
                    phone.hide();
                } }).dataset.paint = n;
                return null;
            }) });
            r.dataset.model = c[0];
        }
        return null;
    });
    const open = (s) => {
        line(s, 'Buy a car on your phone. It comes to you.');
        if (phone.carvanaJob) line(s, 'A car is on its way to the kerb near you.', 'ph-text');
        row(s, { title: 'Everyday cars', sub: 'Saloons, hatchbacks, the cheaper classics', icon: ICON.taxi, pick: () => cat('everyday', 'Everyday cars') }).dataset.cat = 'everyday';
        row(s, { title: 'Premium and sports', sub: 'Luxury, supercars, the dearer classics', icon: ICON.taxi, pick: () => cat('premium', 'Premium and sports') }).dataset.cat = 'premium';
        row(s, { title: 'Trucks and vans', sub: 'Pickups, vans, trucks', icon: ICON.taxi, pick: () => cat('trucks', 'Trucks and vans') }).dataset.cat = 'trucks';
        return null;
    };
    return { id: 'carvana', name: 'Carvana', icon: ICON.taxi, open };
}
function stockPrice(kind) { for (const k of ['everyday', 'premium', 'trucks']) { const c = stockOf(k).find((x) => x[0] === kind); if (c) return c[1]; } return 0; }

// The truck arrives (phone.update, while a delivery is under way): the dealers' own buy, at the kerb near the player.
export function carvanaTick(game, phone, dt) {
    const j = phone.carvanaJob;
    if (!j) return;
    j.t -= dt;
    if (j.t > 0) return;
    phone.carvanaJob = null;
    const g = game, D = g.dealers;
    if (j.who !== g.who || !D) return;
    const P = g.playerPos(), k = g.activities ? g.activities.kerbSpot(P.x, P.z, 0, 300) : null;
    if (!k) { g.ui.toast('Carvana: the truck could not find a kerb. No charge', { kind: 'bad', key: 'carvana' }); return; }
    const spot = { x: k.x + Math.sin(k.yaw) * 8, z: k.z + Math.cos(k.yaw) * 8, yaw: k.yaw };
    const kerb = D.kerb;
    D.kerb = () => spot;                    // (the dealers' buy hands the car over at its own kerb: here, the player's)
    let ok = false;
    try { ok = D.buy(j.kind, j.paint, {}); } catch (e) { console.warn('carvana', e); ok = false; } finally { D.kerb = kerb; }
    if (!ok) { g.ui.toast('Carvana: the payment did not go through. No car', { kind: 'bad', key: 'carvana' }); return; }
    phone.carsDelivered = (phone.carsDelivered || 0) + 1;
    phone.notify({ from: 'Carvana', kind: 'receipt', quiet: true, text: `Your ${modelName(j.kind)} is at the kerb near you. Enjoy the drive.` });
}

// ---------------------------------------------------------------- Find My
export function findMyApp(game, phone) {
    const things = () => {
        const out = [], g = game, car = g.ownCar;
        if (car && g.vehicles.includes(car)) out.push({ key: 'car', title: 'Your car', sub: car.name || 'Your car', x: car.group.position.x, z: car.group.position.z, color: '#30d158' });
        const R = g.roster;
        if (R) for (const c of R.chars) {
            if (c.i === g.who) continue;
            const a = c.away;
            if (a && Number.isFinite(a.x)) out.push({ key: c.def.id, title: c.name, sub: a.onWay ? 'On the move' : a.doing || 'About', x: a.x, z: a.z, color: '#ff9f0a' });
        }
        return out;
    };
    const open = (s) => {
        const list = things();
        const marks = list.map((t) => ({ x: t.x, z: t.z, color: t.color, r: 9 }));
        const mm = miniMap(s, game, { span: 700, route: false, marks, fit: list.slice(0, 1) });
        if (!list.length) line(s, 'Nothing to find: no car in your name, and nobody is sharing where they are.');
        head(s, 'People and things');
        const p = game.playerPos(), rows = [];
        for (const t of list) {
            const r = row(s, { title: t.title, sub: t.sub, right: dist(Math.hypot(t.x - p.x, t.z - p.z)), icon: t.key === 'car' ? ICON.taxi : t.title.charAt(0), pick: () => { game.nav.setWaypoint(t.x, t.z, t.title); phone.found = t.key; mm.draw({ marks, fit: [t], route: true }); } });
            r.dataset.find = t.key;
            rows.push([t, r]);
        }
        let n = 0;
        return { tick: () => { if (++n % 2) return; const q = game.playerPos(); for (const [t, r] of rows) { const d = dist(Math.hypot(t.x - q.x, t.z - q.z)); if (r.rEl.textContent !== d) r.rEl.textContent = d; } mm.draw(); } };
    };
    return { id: 'findmy', name: 'Find My', icon: ICON.map, open };
}
