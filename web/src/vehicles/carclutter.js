// Round 28: the things people leave in their cars. A car at full detail (near the player) gets a few small
// things on the passenger seat, in the footwells, in the cup holders, on the back seat and on the dash: crisp
// packets, cans and bottles of soda, coffee cups, a phone, papers, sunglasses, a paper bag. Which, how many and
// where differs from car to car.
//
// Light: the pieces are a few hundred triangles at most, built once per model for a handful of variations (each car
// takes a copy of one, so a crash can bend it); one extra draw call for a car near the player, none for any other.
//
//   clutterGeometry(model, variant)   the merged pieces of one variation (null when the cabin has no seats)
//   CLUTTER_VARIANTS                  how many variations a model has

import { merge } from '../core/geom.js';
import { PLASTIC, GLOSSBLK } from './carkit.js';
import * as K from '../world/brands/kit.js';
import { PRODUCTS as P } from '../world/brands/atlas.js';

export const CLUTTER_VARIANTS = 8;
const cache = new Map();
const PAPER = [0, 0.85, 0, 0];
const rnd = (seed) => { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return (s % 100000) / 100000; }; };

// the pieces, each standing on y = 0 at its own origin. (round 30, details) Real brands on them (world/brands): crisp
// packets of Doritos or Lay's, cans of Coca-Cola or Pepsi, Starbucks and Dunkin' cups, McDonald's and Taco Bell bags
// and cups, a receipt, a parking ticket, a phone charger, an air freshener. Plain parts look at the brand texture's
// white cell, so the whole lot is one geometry with one material (carparts.js brandCarMaterial).
const pick1 = (r, list) => list[Math.floor(r() * list.length)];
const ITEMS = {
    can: (r, x, y, z, ry, lie) => (lie ? K.canDown(pick1(r, [...P.soda, ...P.energy]), x, y, z, ry) : K.can(pick1(r, [...P.soda, ...P.energy]), x, y, z, ry, r() < 0.2)),
    bottle: (r, x, y, z, ry, lie) => {
        const id = pick1(r, [...P.water, 'coke', 'sprite', 'pepsi', 'mtndew']);
        if (lie) return [K.lcyl(0.034, 0.2, id, x, y + 0.034, z, { ry, rx: Math.PI / 2, mat: GLOSSBLK, capCol: 0xe8e8e8 })];
        return K.bottle(id, x, y, z, ry, 0.85);
    },
    coffee: (r, x, y, z, ry) => K.cup(pick1(r, P.cups), x, y, z, ry),
    ffcup: (r, x, y, z, ry) => K.sodaCup(pick1(r, P.ffcups), x, y, z, ry, 0.85),
    chips: (r, x, y, z, ry) => K.flatBag(pick1(r, P.chips), x, y, z, ry, 0.75),
    phone: (r, x, y, z, ry) => [K.pbox(0.075, 0.008, 0.155, 0x0c0c0e, x, y + 0.004, z, GLOSSBLK, 0, ry, 0), K.pbox(0.068, 0.001, 0.145, 0x1a2a3a, x, y + 0.0085, z, GLOSSBLK, 0, ry, 0)],
    papers: (r, x, y, z, ry) => [...K.sheet(pick1(r, ['rx_receipt', 'ticket', ...P.papers]), r() < 0.5 ? 0.07 : 0.2, r() < 0.5 ? 0.14 : 0.28, x, y, z, ry), K.pbox(0.21, 0.003, 0.297, 0xf4f4f0, x + 0.03, y + 0.0045, z + 0.02, PAPER, 0, ry + 0.25, 0)],
    receipt: (r, x, y, z, ry) => K.sheet('rx_receipt', 0.07, 0.14, x, y, z, ry),
    ticket: (r, x, y, z, ry) => K.sheet('ticket', 0.08, 0.16, x, y, z, ry),
    shades: (r, x, y, z, ry) => { const c = Math.cos(ry), s = Math.sin(ry); return [K.pbox(0.05, 0.035, 0.008, 0x0a0a0c, x + c * 0.03, y + 0.018, z - s * 0.03, GLOSSBLK, 0, ry, 0), K.pbox(0.05, 0.035, 0.008, 0x0a0a0c, x - c * 0.03, y + 0.018, z + s * 0.03, GLOSSBLK, 0, ry, 0), K.pbox(0.012, 0.006, 0.006, 0x0a0a0c, x, y + 0.028, z, PLASTIC, 0, ry, 0)]; },
    bag: (r, x, y, z, ry) => K.ffBag(pick1(r, P.ffbags), x, y, z, ry + (r() - 0.5) * 0.3, 0.85),
    wrapper: (r, x, y, z, ry) => K.flatBar(pick1(r, P.candy), x, y, z, ry),
    // a phone charger: the plug in the dash socket's place, the white cable in loops
    charger: (r, x, y, z, ry) => { const c = Math.cos(ry), s = Math.sin(ry), out = [K.pbox(0.025, 0.018, 0.04, 0xf2f2f2, x, y + 0.009, z, PLASTIC, 0, ry, 0)]; for (let i = 0; i < 6; i++) { const a = i * 1.05, px = x + Math.cos(a) * 0.06 * c, pz = z + Math.sin(a) * 0.06; out.push(K.pbox(0.06, 0.005, 0.005, 0xf2f2f2, px + s * 0.02, y + 0.003, pz, PLASTIC, 0, ry + a, 0)); } return out; },
    // an air freshener lying on the dash (or the seat)
    freshener: (r, x, y, z, ry) => [K.lbox(0.06, 0.09, 0.003, 'freshener', x, y, z, { ry, lie: true, mat: PAPER })],
};
// what lies about, by the kind of car and its owner
const KINDS = {
    any: { seat: ['chips', 'phone', 'papers', 'bag', 'can', 'wrapper', 'chips', 'ffcup', 'receipt'], floor: ['can', 'bottle', 'chips', 'wrapper', 'papers', 'bag', 'bottle', 'ffcup', 'receipt'], cup: ['coffee', 'can', 'bottle', 'coffee', 'ffcup'], dash: ['shades', 'papers', 'phone', 'ticket', 'freshener', 'charger', 'receipt'] },
    work: { seat: ['bag', 'papers', 'ffcup', 'chips', 'receipt', 'bag'], floor: ['ffcup', 'can', 'bag', 'bottle', 'papers', 'wrapper'], cup: ['coffee', 'coffee', 'ffcup', 'can'], dash: ['papers', 'receipt', 'ticket', 'charger', 'freshener'] },
    posh: { seat: ['phone', 'shades', 'papers', 'bag', 'coffee'], floor: ['bottle', 'papers', 'receipt'], cup: ['coffee', 'coffee', 'bottle'], dash: ['shades', 'phone', 'charger'] },
    family: { seat: ['chips', 'bag', 'wrapper', 'ffcup', 'chips', 'phone', 'can'], floor: ['wrapper', 'chips', 'can', 'bottle', 'ffcup', 'bag', 'papers'], cup: ['ffcup', 'bottle', 'coffee', 'can'], dash: ['papers', 'charger', 'freshener', 'shades', 'ticket'] },
};
function kindOf(model) {
    const P = model.profile || {}, t = P.tier || '', st = P.style || P.cls || '';
    if (P.trim === 'work' || t === 'Commercial' || st === 'pickup' || st === 'van' || st === 'truck') return KINDS.work;
    if (t === 'Luxury' || t === 'Supercar') return KINDS.posh;
    if (st === 'suv' || st === 'mpv' || st === 'wagon') return KINDS.family;
    return KINDS.any;
}

export function clutterGeometry(model, variant) {
    const key = model.id + ':' + variant;
    if (cache.has(key)) return cache.get(key);
    const pts = model.points || {}, seats = pts.seats || [];
    if (seats.length < 2 || !model.profile || model.profile.style === 'bus') { cache.set(key, null); return null; }
    const r = rnd(0x9e3779b1 ^ (variant * 7919 + model.id.length * 131 + model.id.charCodeAt(0)));
    const g = [], KD = kindOf(model), ON_SEAT = KD.seat, ON_FLOOR = KD.floor, IN_CUP = KD.cup;
    const pick = (list) => list[Math.floor(r() * list.length)];
    const put = (name, x, y, z, lie = false) => g.push(...ITEMS[name](r, x, y, z, (r() - 0.5) * 2.4, lie));
    const drv = seats[0], pas = seats[1], floorY = (pts.sillY ?? drv.y - 0.3) + 0.012;
    const seatTop = drv.y + 0.002, jitter = () => (r() - 0.5) * 0.12;
    const n = 3 + Math.floor(r() * 5);         // three to seven things
    const slots = ['seat', 'pfloor', 'cup', 'cup2', 'rear', 'rfloor', 'dfloor', 'dash'].sort(() => r() - 0.5).slice(0, n);
    for (const s of slots) {
        if (s === 'seat') put(pick(ON_SEAT), pas.x + jitter(), seatTop, pas.z + jitter());
        else if (s === 'pfloor') put(pick(ON_FLOOR), pas.x + jitter(), floorY, pas.z + 0.5 + jitter() * 0.8, true);
        else if (s === 'dfloor') put(pick(['wrapper', 'papers', 'can', 'receipt', 'ffcup']), drv.x + 0.12, floorY, drv.z + 0.45, true);
        else if ((s === 'cup' || s === 'cup2') && pts.cups) { const c = pts.cups[s === 'cup' ? 0 : 1]; put(pick(IN_CUP), c.x, c.y - 0.05, c.z); }
        else if ((s === 'rear' || s === 'rfloor') && seats.length > 2) { const q = seats[2 + Math.floor(r() * (seats.length - 2))]; put(s === 'rear' ? pick(ON_SEAT) : pick(ON_FLOOR), q.x * r() + jitter(), s === 'rear' ? q.y : floorY, q.z + (s === 'rear' ? 0 : 0.45), s !== 'rear'); }
        else if (s === 'dash' && pts.dashTop) put(pick(KD.dash), pts.dashTop.x * (r() - 0.5), pts.dashTop.y, pts.dashTop.z);
    }
    const geo = g.length ? merge(g) : null;
    cache.set(key, geo);
    return geo;
}
