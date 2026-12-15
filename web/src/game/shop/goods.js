// (round 30, shopping) What a thing on sale is, as a thing you can hold: its shape, how it is
// opened, how many calories it has, and where in a shop it is kept. The catalogues stay where
// they are (data/chains.js for the real stores, the counters' short lists below for the rest);
// each of their entries becomes a "good" here by its id and name.
//
//   goodOf(item, chainId)        a chain's item (data/chains.js) -> a good
//   COUNTER_LISTS[kind]          the short lists of a counter with no chain (a bar, a canteen, a vending machine)
//   goodsFor(chain, where)       the goods of a chain kept on shelves ('shelf'), in the fridges ('cooler'),
//                                made at the counter ('counter'), in a vending machine ('vending'), as services ('service')
//   registerGoods(fn)            another module (the branded products of the store interiors) may give its
//                                own goods for a chain and a place: fn(chainId, where) -> [good] or null
//
// A good: { key, id, name, price, kind, shape, open, cal, heal, color, where, src }
//   kind   'food' | 'drink' | 'health' | 'tool' | 'wear' | 'phone' | 'service' | 'clothes' | 'other'
//   shape  'bag' | 'can' | 'bottle' | 'bar' | 'wrap' | 'cup' | 'box' | 'carton' | 'meal' | 'tub'
//   open   'tear' (a crisp packet) | 'tab' (a can) | 'cap' (a bottle) | 'unwrap' (a bar, a sandwich) | 'lid' (a cup) | 'box' | 'none'
//   cal    kilocalories in the whole thing; heal: health it gives when all of it is eaten
//   src    the catalogue entry it came from (stores.buyItem(C, src) does what buying it does)

import { usd } from '../prices.js';

const D = (shape, open, cal, color, where = 'shelf', kind = 'food') => ({ shape, open, cal, color, where, kind });
// by the catalogue's id (data/chains.js), the look of the thing
const BY_ID = {
    water: D('bottle', 'cap', 0, 0x9fd6ff, 'cooler', 'drink'), soda: D('can', 'tab', 240, 0xd0201e, 'cooler', 'drink'), energy: D('can', 'tab', 160, 0x2048b0, 'cooler', 'drink'),
    vitamin: D('bottle', 'cap', 120, 0xff8a3a, 'cooler', 'drink'), oj: D('carton', 'cap', 220, 0xffa21a, 'cooler', 'drink'), baja: D('cup', 'lid', 280, 0x2ad1c0, 'counter', 'drink'),
    lemonade: D('cup', 'lid', 220, 0xf6e45a, 'counter', 'drink'), slurpee: D('cup', 'lid', 230, 0xe8233a, 'counter', 'drink'),
    coffee: D('cup', 'lid', 5, 0x6a4428, 'counter', 'drink'), latte: D('cup', 'lid', 190, 0xd8c0a0, 'counter', 'drink'), coldbrew: D('cup', 'lid', 15, 0x3a2414, 'counter', 'drink'),
    frapp: D('cup', 'lid', 380, 0xc8986a, 'counter', 'drink'),
    chips: D('bag', 'tear', 240, 0xf2c21c), candy: D('bar', 'unwrap', 250, 0x5a3420),
    sandwich: D('wrap', 'unwrap', 420, 0xe8d8a8), hoagie: D('wrap', 'unwrap', 560, 0xe8d0a0, 'counter'), pubsub: D('wrap', 'unwrap', 720, 0xe8d0a0, 'counter'),
    cubano: D('wrap', 'unwrap', 640, 0xd8b880, 'counter'), salad: D('tub', 'box', 320, 0x6aa84a), pizza: D('box', 'box', 900, 0xc8402a, 'counter'),
    chicken: D('tub', 'box', 1100, 0xc88a3a, 'counter'), friedchicken: D('box', 'box', 1400, 0xd88a2a, 'counter'), keylime: D('tub', 'box', 410, 0xd8e8a0),
    hotdog: D('wrap', 'unwrap', 300, 0xc86a3a, 'counter'), taquito: D('wrap', 'unwrap', 280, 0xd8a050, 'counter'), mac: D('tub', 'box', 480, 0xf0c040, 'counter'),
    bigmac: D('meal', 'box', 1080, 0xda291c, 'counter'), nuggets: D('meal', 'box', 440, 0xffc72c, 'counter'), fries: D('box', 'box', 490, 0xda291c, 'counter'),
    mcflurry: D('cup', 'lid', 510, 0xf4f4f4, 'counter', 'drink'), waffle: D('box', 'box', 420, 0xe51636, 'counter'),
    crunchwrap: D('wrap', 'unwrap', 530, 0x702082, 'counter'), tacos: D('wrap', 'unwrap', 510, 0x702082, 'counter'), burrito: D('wrap', 'unwrap', 350, 0x702082, 'counter'),
    croissant: D('wrap', 'unwrap', 260, 0xd8a050, 'counter'),
    bandage: D('box', 'box', 0, 0xf4f4f4, 'shelf', 'health'), painkillers: D('box', 'box', 0, 0x2a7ad8, 'shelf', 'health'), firstaid: D('box', 'box', 0, 0xe8303a, 'shelf', 'health'),
    sunscreen: D('bottle', 'cap', 0, 0xffd84a, 'shelf', 'health'),
};
const WORDS = [
    [/water/i, BY_ID.water], [/cola|soda|lemonade/i, BY_ID.soda], [/energy/i, BY_ID.energy], [/juice/i, BY_ID.oj], [/coffee|tea|latte/i, BY_ID.coffee],
    [/crisp|chip|peanut/i, BY_ID.chips], [/chocolate|candy|bar\b/i, BY_ID.candy], [/sandwich|hot dog|bar meal|burger|pie/i, BY_ID.sandwich], [/soup|pasta|steak/i, BY_ID.mac],
    [/first aid/i, BY_ID.firstaid],
];
const CAL_PER_HEAL = 18;

// A chain's item (data/chains.js I(...)) as a good.
export function goodOf(it, chainId = '') {
    let d = BY_ID[it.id];
    let kind = d ? d.kind : 'other';
    if (!d) {
        if (it.clothes) return { key: `${chainId}:${it.id}`, id: it.id, name: it.name, price: it.price, kind: 'clothes', shape: 'box', open: 'none', cal: 0, heal: 0, color: 0xffffff, where: 'service', src: it };
        if (it.car) return { key: `${chainId}:${it.id}`, id: it.id, name: it.name, price: it.price, kind: 'service', shape: 'box', open: 'none', cal: 0, heal: 0, color: 0xd52b1e, where: 'service', src: it };
        if (it.phone) d = D('box', 'box', 0, 0x1d1d1f, 'shelf', 'phone');
        else if (it.tool) d = D(it.tool === 'jerrycan' ? 'carton' : 'box', 'none', 0, it.tool === 'jerrycan' ? 0xd0201e : 0xf96302, 'shelf', 'tool');
        else if (it.wear) d = D('box', 'none', 0, 0x3a3a3a, 'shelf', 'wear');
        else if (it.armour) d = D('box', 'none', 0, 0x3a4a2a, 'shelf', 'tool');
        else for (const [re, w] of WORDS) if (re.test(it.name)) { d = w; break; }
        if (!d) d = it.heal ? D('wrap', 'unwrap', 300, 0xd8b880, 'counter') : D('box', 'none', 0, 0x8a8a8a, 'shelf', 'other');
        kind = d.kind;
    }
    if (it.heal && it.heal >= 100) kind = 'health';
    const cal = d.cal || (kind === 'food' || kind === 'drink' ? Math.round((it.heal || 5) * CAL_PER_HEAL) : 0);
    return { key: `${chainId}:${it.id}`, id: it.id, name: it.name, price: it.price, kind, shape: d.shape, open: d.open, cal, heal: it.heal || 0, color: d.color, where: d.where, src: it };
}

// The counters, bars and machines of buildings no chain has (world/interiors): [name, price, health]
// (round 31: 2026 dollars, prices.js)
const $r = (list) => list.map(([n, p, h]) => [n, usd('retail', p), h]);
export const COUNTER_LISTS = Object.fromEntries(Object.entries({
    buy: [['Sandwich', 6, 15], ['Chocolate bar', 2, 5], ['Bottle of water', 2, 6], ['Energy drink', 4, 10], ['First aid kit', 60, 100]],
    fuelshop: [['Coffee', 3, 8], ['Hot dog', 4, 12], ['Crisps', 2, 4], ['Energy drink', 4, 10], ['First aid kit', 60, 100]],
    food: [['Soup of the day', 7, 15], ['Burger and fries', 12, 30], ['Pasta', 14, 35], ['Steak', 28, 60], ['Coffee', 3, 6], ['Apple pie', 6, 12]],
    drink: [['Lemonade', 3, 6], ['Coffee', 3, 6], ['Peanuts', 2, 4], ['Bar meal', 11, 28]],
    drinks: [['Bottle of water', 2, 6], ['Cola', 2, 6], ['Orange juice', 3, 8], ['Energy drink', 4, 10]],
    vending: [['Cola', 2, 6], ['Bottle of water', 2, 6], ['Chocolate bar', 2, 5], ['Crisps', 2, 4]],
}).map(([k, l]) => [k, $r(l)]));
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
export function counterGoods(kind) {
    return (COUNTER_LISTS[kind] || []).map(([name, price, heal]) => {
        const g = goodOf({ id: slug(name), name, price, heal }, kind);
        if (kind === 'vending') g.where = 'vending';
        else if (kind === 'drinks') g.where = 'cooler';
        return g;
    });
}

const providers = [];
export function registerGoods(fn) { providers.push(fn); }

// The goods of a chain (CHAINS entry) kept at a place of the shop.
const cache = new Map();
export function goodsFor(C, where) {
    for (const fn of providers) { try { const r = fn(C.id, where); if (r && r.length) return r; } catch (e) { /* the other module's own business */ } }
    const k = C.id + '|' + where;
    let r = cache.get(k);
    if (!r) {
        r = C.items.map((it) => goodOf(it, C.id)).filter((g) => g.where === where || (where === 'counter' && C.use === 'restaurant' && g.where !== 'service'));
        cache.set(k, r);
    }
    return r;
}
// A good by its key ('chain:id' or 'counterkind:id'), for the saved bag.
export function goodByKey(key, CHAINS) {
    const [ck, id] = String(key).split(':');
    const C = CHAINS[ck];
    if (C) { const it = C.items.find((x) => x.id === id); if (it) return goodOf(it, ck); }
    if (COUNTER_LISTS[ck]) return counterGoods(ck).find((g) => g.id === id) || null;
    if (ck === 'eats') return { key, id, name: id, price: 0, kind: 'food', shape: 'meal', open: 'box', cal: 900, heal: 40, color: 0x2a8a3a, where: 'counter', src: null };
    return null;
}
export const EDIBLE = (g) => g && (g.kind === 'food' || g.kind === 'drink' || g.kind === 'health');
