// (round 30, details) What is on the shelves: the store fittings of world/interiors/props.js stocked with real
// products from the brand kit, and a few new fittings (vending machines with a brand's front, an ice chest, a
// lottery stand, a newspaper rack, a chip rack by the till, posters). Each is a kind of world/interiors/props.js:
// { size, solid, parts, stock(lite) } where stock returns the products as geometry parts; the kind is one geometry,
// one draw call for all of that kind in every open building.
//
// lite (Mini): every product is a single labelled box (12 triangles), one row deep, and no price-tag strips.

import { PRODUCTS as P } from './atlas.js';
import * as K from './kit.js';

const GREY = 0x6d7278, DARK = 0x23262b, STEEL = 0x9aa2aa, CHROME = 0xd8dde2, W = 0xf2efe8, BLACK = 0x111214;

// a row of products: in lite, labelled boxes the products' size
function row(lite, kind, list, x, y, z, width, o = {}) {
    if (!lite) return K.facing(kind, list, x, y, z, width, o);
    const [fw] = K.FOOT[kind], n = Math.max(1, Math.floor(width / fw)), out = [], block = o.block || 2, off = o.off || 0;
    for (let i = 0; i < n; i++) {
        const id = list[(Math.floor(i / block) + off) % list.length];
        out.push(...K.simple(kind, id, x - width / 2 + fw * (i + 0.5), y, z, o.ry || 0));
    }
    return out;
}
const tags = (lite, w, y, z, ry = 0) => (lite ? [] : [-1, 0, 1].map((k) => K.panel('pricetags', w / 3 - 0.01, 0.03, k * w / 3 * (ry ? -1 : 1), y, z, ry, 0.006)[0]));
const rot = (list, k) => list.slice(k % list.length).concat(list.slice(0, k % list.length));

// ------------------------------------------------------------------ the double-sided aisle (gondola), 2.4 x 0.9 x 1.45
const GONDOLA = [[2.4, 1.45, 0.06, 0, 0, 0, GREY, 'm'], [2.4, 0.12, 0.9, 0, 0, 0, DARK], [2.4, 0.03, 0.8, 0, 0.5, 0, STEEL, 'm'], [2.4, 0.03, 0.7, 0, 0.95, 0, STEEL, 'm'], [0.04, 0.4, 0.04, 0, 1.45, 0, CHROME, 'm']];
// levels: [height of the shelf's top, depth of its front from the middle]
const GL = [[0.12, 0.43], [0.53, 0.38], [0.98, 0.33]];
function gondola(plan, aisle) {
    return (lite) => {
        const out = [];
        for (const side of [1, -1]) {
            const ry = side > 0 ? 0 : Math.PI;
            GL.forEach(([y, fz], k) => {
                const [kind, list] = plan[k];
                const L = rot(list, k * 2 + (side < 0 ? 3 : 0));
                const zf = side * (fz - K.FOOT[kind][1] / 2 - 0.01);
                out.push(...row(lite, kind, L, 0, y, zf, 2.3, { ry, deep: 2, gaps: true, block: kind === 'bar' ? 3 : 2 }));
                out.push(...tags(lite, 2.3, y - 0.035, side * (fz + 0.005), ry));
            });
        }
        if (aisle) out.push(...K.panel(aisle, 0.9, 0.24, 0, 1.6, 0, 0, 0.02, true));
        return out;
    };
}
const GSTOCK = {
    gondola_chips: [[['bag', P.chips]], 'aisle1'],
    gondola_snacks: [[['bag', ['goldfish', 'cheetos', 'takis']], ['cereal', ['cheezit', 'ritz', 'oreo']], ['tube', P.tubes]], 'aisle1'],
    gondola_candy: [[['bag', ['mms', 'skittles', 'reeses']], ['small', P.candy], ['bar', P.candy.concat(P.gum)]], 'aisle3'],
    gondola_cereal: [[['cereal', P.cereal]], 'aisle4'],
    gondola_drinks: [[['jug', ['tide', 'heinz']], ['bottle', P.soda.concat(P.water)], ['can', P.soda]], 'aisle2'],
    gondola_grocery: [[['cereal', ['bounty', 'charmin', 'wonder']], ['can', ['campbells', 'heinz']], ['carton', ['milk', 'oj']]], 'aisle6'],
    gondola_pharmacy: [[['small', ['crest', 'bandaid']], ['small', P.pharmacy], ['small', ['tylenol', 'advil', 'pepto']]], 'aisle5'],
};
const plan3 = (p) => (p.length === 1 ? [p[0], p[0], p[0]] : p);
// (Light and Mini: two mixed aisles stand for all the kinds above, so a store costs fewer draw calls)
GSTOCK.gondola_mixa = [[['bag', P.chips], ['small', P.candy], ['cereal', P.cereal]], 'aisle1'];
GSTOCK.gondola_mixb = [[['can', P.soda], ['cereal', ['cheezit', 'ritz', 'oreo', 'bounty']], ['small', P.pharmacy]], 'aisle2'];

// ------------------------------------------------------------------ the wall of drinks fridges, 1.3 x 0.75 x 2.15
const COOLER = [[1.3, 2.15, 0.05, 0, 0, -0.34, 0xeaf4ff, 'e'], [0.05, 2.15, 0.72, -0.63, 0, 0, DARK], [0.05, 2.15, 0.72, 0.63, 0, 0, DARK], [1.3, 0.32, 0.72, 0, 1.83, 0, DARK], [1.3, 0.24, 0.72, 0, 0, 0, DARK],
    ...[0, 1, 2, 3].map((k) => [1.22, 0.025, 0.56, 0, 0.24 + k * 0.4, -0.04, STEEL, 'm']),
    [0.03, 1.6, 0.03, 0, 0.24, 0.35, CHROME, 'm'], [1.3, 0.03, 0.03, 0, 1.82, 0.35, CHROME, 'm'], [0.03, 0.4, 0.04, -0.06, 0.9, 0.37, CHROME, 'm'], [0.03, 0.4, 0.04, 0.06, 0.9, 0.37, CHROME, 'm']];
function cooler(head, shelves) {
    return (lite) => {
        const out = [K.panel(head, 1.2, 0.18, 0, 1.9, 0.355, 0, 0.012)[0]];
        shelves.forEach(([kind, list], k) => out.push(...row(lite, kind, rot(list, k), 0, 0.265 + k * 0.4, 0.12, 1.16, { deep: 1, block: 2, gaps: true })));
        return out;
    };
}
const CSTOCK = {
    cooler_coke: ['hd_coke', [['bottle', ['coke', 'dietcoke', 'cokezero', 'sprite']], ['bottle', ['fanta', 'sprite', 'coke']], ['can', ['coke', 'dietcoke', 'cokezero', 'sprite', 'fanta']], ['bottle', ['dasani', 'powerade']]]],
    cooler_pepsi: ['hd_pepsi', [['bottle', ['pepsi', 'dietpepsi', 'mtndew']], ['bottle', ['mtndew', 'drpepper', 'pepsi']], ['can', ['pepsi', 'mtndew', 'drpepper', 'dietpepsi']], ['bottle', ['aquafina', 'gatorade']]]],
    cooler_energy: ['hd_energy', [['tall', P.energy], ['tall', rot(P.energy, 1)], ['can', ['monster', 'redbull']], ['bottle', ['gatorade', 'powerade']]]],
    cooler_beer: ['hd_beer', [['can', P.beer], ['bottle', ['corona']], ['can', rot(P.beer, 1)], ['can', ['budlight', 'coors']]]],
    cooler_water: ['hd_water', [['bottle', P.water], ['bottle', rot(P.water, 2)], ['bottle', ['dasani', 'aquafina']], ['jug', ['dasani', 'aquafina']]]],
    cooler_dairy: ['hd_dairy', [['carton', ['milk', 'oj']], ['carton', ['oj', 'milk']], ['jug', ['milk']], ['carton', ['milk']]]],
};

// ------------------------------------------------------------------ the candy rack by the till, 0.6 x 0.35 x 1.45
const CANDY = [[0.6, 1.45, 0.05, 0, 0, -0.15, GREY, 'm'], [0.6, 0.12, 0.35, 0, 0, 0, DARK], ...[0, 1, 2, 3].map((k) => [0.58, 0.02, 0.3, 0, 0.3 + k * 0.28, 0, CHROME, 'm'])];
const candyStock = (lite) => {
    const out = [], L = P.candy.concat(P.gum);
    for (let k = 0; k < 4; k++) [-0.2, 0, 0.2].forEach((x, j) => {
        const id = L[(k * 3 + j) % L.length];
        out.push(K.lbox(0.17, 0.06, 0.22, id, x, 0.32 + k * 0.28, 0.02, {}));            // the open display box, its front the wrapper
        if (!lite) for (let b = 0; b < 3; b++) out.push(...K.flatBar(id, x, 0.38 + k * 0.28 + b * 0.016, 0.03 - b * 0.03, 0));
    });
    out.push(K.panel('st_lotto', 0.22, 0.22, 0, 1.47, -0.12, 0, 0.01)[0]);
    return out;
};
// ------------------------------------------------------------------ the magazine and newspaper rack, 1.2 x 0.4 x 1.5
const MAGR = [[1.2, 1.5, 0.04, 0, 0, -0.18, 0x5a3e26], [1.2, 0.3, 0.38, 0, 0, 0, 0x5a3e26], ...[0, 1, 2].map((k) => [1.16, 0.04, 0.14, 0, 0.4 + k * 0.38, 0.08, 0x5a3e26])];
const magStock = () => {
    const out = [], L = [...P.mags, ...P.papers];
    for (let k = 0; k < 3; k++) [-0.42, -0.14, 0.14, 0.42].forEach((x, j) => out.push(K.lbox(0.23, 0.3, 0.012, L[(k * 4 + j) % L.length], x, 0.44 + k * 0.38, 0.06, { rx: -0.22 })));
    out.push(K.panel('newsrack', 1.1, 0.24, 0, 1.52, -0.16, 0, 0.01)[0]);
    return out;
};
// ------------------------------------------------------------------ the end of an aisle: a sale stack and its sign, 0.95 x 0.6 x 2.2
const ENDCAP = [[0.95, 1.45, 0.06, 0, 0, -0.27, GREY, 'm'], [0.95, 0.12, 0.6, 0, 0, 0, DARK], ...[0, 1, 2].map((k) => [0.93, 0.03, 0.52, 0, 0.12 + k * 0.45, 0, STEEL, 'm']), [0.04, 0.75, 0.04, 0, 1.45, -0.27, CHROME, 'm']];
function endcap(sign, plan) {
    return (lite) => {
        const out = [K.panel(sign, 0.62, 0.46, 0, 1.6, -0.25, 0, 0.02)[0]];
        plan.forEach(([kind, list], k) => out.push(...row(lite, kind, list, 0, 0.15 + k * 0.45, 0.05, 0.88, { deep: lite ? 1 : 3, block: 3, gaps: true })));
        return out;
    };
}
const ESTOCK = {
    endcap_chips: ['sale2for5', [['bag', ['doritos', 'doritos_cr']], ['bag', ['lays', 'lays_sco']], ['bag', ['cheetos', 'takis']]]],
    endcap_soda: ['sale', [['jug', ['coke', 'pepsi']], ['bottle', ['coke', 'sprite']], ['can', ['pepsi', 'mtndew']]]],
    endcap_candy: ['bogo', [['small', ['reeses', 'snickers']], ['bag', ['mms', 'skittles']], ['small', ['kitkat', 'twix']]]],
    endcap_cereal: ['new', [['cereal', ['frootloops', 'luckycharms']], ['cereal', ['cheerios', 'hncheerios']], ['cereal', ['poptarts', 'frostedflakes']]]],
};
// ------------------------------------------------------------------ the wall shelf, 2.0 x 0.5 x 1.6
const SHELF = [[2.0, 1.6, 0.05, 0, 0, -0.22, GREY, 'm'], [2.0, 0.04, 0.5, 0, 0.1, 0, GREY, 'm'], [2.0, 0.04, 0.46, 0, 0.55, 0, GREY, 'm'], [2.0, 0.04, 0.42, 0, 1.0, 0, GREY, 'm'], [2.0, 0.04, 0.38, 0, 1.4, 0, GREY, 'm']];
const SL = [[0.14, 0.04], [0.59, 0.02], [1.04, 0.0], [1.44, -0.02]];
function shelf(plan) {
    return (lite) => {
        const out = [];
        plan.forEach(([kind, list], k) => { const [y, z] = SL[k]; out.push(...row(lite, kind, rot(list, k), 0, y, z, 1.9, { deep: lite ? 1 : 2, gaps: true })); out.push(...tags(lite, 1.9, y - 0.035, z + [0.25, 0.23, 0.21, 0.19][k] + 0.02)); });
        return out;
    };
}
const SSTOCK = {
    shelf_household: [['cereal', ['bounty', 'charmin']], ['jug', ['tide']], ['cereal', ['charmin', 'bounty']], ['can', ['campbells']]],
    shelf_grocery: [['can', ['campbells', 'heinz']], ['cereal', ['wonder']], ['cereal', P.cereal], ['bottle', ['heinz']]],
    shelf_pharmacy: [['small', P.pharmacy], ['small', rot(P.pharmacy, 2)], ['small', ['bandaid', 'crest']], ['small', ['tylenol', 'advil']]],
    shelf_snacks: [['bag', P.chips], ['tube', P.tubes], ['cereal', ['cheezit', 'ritz', 'oreo']], ['bag', ['goldfish', 'fritos']]],
};

// ------------------------------------------------------------------ machines and stands
const vend = (front) => ({
    size: [0.95, 0.8, 1.85], solid: true, use: 'vending',
    parts: [[0.95, 1.85, 0.78, 0, 0, 0, DARK]],
    stock: () => [K.panel(front, 0.93, 1.83, 0, 0.01, 0.39, 0, 0.01)[0]],
});

export const BRANDED = {
    vend_coke: vend('vend_coke'), vend_pepsi: vend('vend_pepsi'), vend_snack: vend('vend_snack'),
    // the ice chest: a white chest, the front its label; bags of ice through the lid's window
    icechest: { size: [1.4, 0.75, 1.15], solid: true, parts: [[1.4, 1.05, 0.75, 0, 0, 0, W], [1.42, 0.08, 0.77, 0, 1.05, 0, 0xd8dde2, 'm'], [0.04, 0.3, 0.04, 0.62, 0.7, 0.39, CHROME, 'm']],
        stock: () => [K.panel('icechest', 1.3, 0.5, 0, 0.42, 0.376, 0, 0.01)[0], K.panel('st_ice', 0.3, 0.3, -0.5, 1.13, 0.0, 0, 0.01)[0]] },
    // the lottery stand: a slanted desk with the slips, and the poster on its back board
    lottostand: { size: [0.55, 0.4, 1.6], solid: true, parts: [[0.5, 1.0, 0.34, 0, 0, 0, 0x0b4a8a], [0.55, 0.04, 0.4, 0, 1.0, 0.02, 0xd8dde2], [0.5, 0.6, 0.03, 0, 1.0, -0.17, 0x0b4a8a]],
        stock: () => [K.panel('lottostand', 0.46, 0.46, 0, 0.3, 0.172, 0, 0.01)[0], K.panel('p_lottery', 0.34, 0.47, 0, 1.06, -0.15, 0, 0.01)[0], ...K.sheet('rx_receipt', 0.05, 0.1, -0.12, 1.04, 0.05, 0.3), ...K.sheet('rx_receipt', 0.05, 0.1, 0.1, 1.04, 0.08, -0.2)] },
    // a wire rack of crisp packets on clips (by the till)
    chiprack: { size: [0.6, 0.35, 1.7], solid: true, parts: [[0.03, 1.7, 0.03, -0.28, 0, 0, CHROME, 'm'], [0.03, 1.7, 0.03, 0.28, 0, 0, CHROME, 'm'], [0.6, 0.03, 0.35, 0, 0.02, 0, CHROME, 'm'], [0.6, 0.03, 0.03, 0, 1.66, 0, CHROME, 'm'], ...[0, 1, 2, 3].map((k) => [0.56, 0.02, 0.02, 0, 0.42 + k * 0.38, 0.02, CHROME, 'm'])],
        stock: (lite) => { const out = []; for (let k = 0; k < 4; k++) for (const x of [-0.13, 0.13]) out.push(...(lite ? [K.lbox(0.2, 0.29, 0.06, P.chips[(k * 2 + (x > 0)) % P.chips.length], x, 0.11 + k * 0.38, 0.06)] : K.chipBag(P.chips[(k * 2 + (x > 0)) % P.chips.length], x, 0.11 + k * 0.38, 0.06))); out.push(K.panel('p_doritos', 0.4, 0.3, 0, 1.72, 0, 0, 0.01, true)[0]); return out; } },
    // the newspaper stand by the door: a low rack, each paper's front page up
    newsstand: { size: [0.9, 0.45, 0.8], solid: true, parts: [[0.9, 0.5, 0.42, 0, 0, 0, 0x8a1a1a], [0.9, 0.03, 0.45, 0, 0.5, 0, 0x5a3e26]],
        stock: () => { const out = []; P.papers.forEach((id, i) => out.push(K.lbox(0.2, 0.25, 0.02, id, -0.33 + i * 0.22, 0.53, 0.0, { rx: -0.5 }))); out.push(K.panel('newsrack', 0.86, 0.22, 0, 0.18, 0.212, 0, 0.01)[0]); return out; } },
    // the coffee station: brewers, cup stacks, lids, the sign (a convenience store's)
    coffeestation: { size: [1.6, 0.62, 1.6], solid: true, parts: [[1.6, 0.9, 0.6, 0, 0, 0, 0x5a3e26], [1.64, 0.04, 0.64, 0, 0.9, 0, 0x2a2c30], ...[-0.55, -0.15].flatMap((x) => [[0.3, 0.5, 0.32, x, 0.94, -0.1, BLACK], [0.06, 0.04, 0.02, x, 1.3, 0.07, 0xff4a2a, 'e'], [0.18, 0.14, 0.18, x, 0.94, 0.05, 0x1a1a1a]])],
        stock: (lite) => [K.panel('coffeesign', 1.5, 0.37, 0, 1.12, -0.29, 0, 0.012)[0], ...[0, 1, 2].flatMap((k) => (lite ? [K.lbox(0.07, 0.3, 0.07, 'plaincup', 0.25 + k * 0.12, 0.94, 0.05)] : [0, 1, 2, 3].flatMap((j) => K.cup('plaincup', 0.25 + k * 0.12, 0.94 + j * 0.035, 0.05, 0, 0.9 + k * 0.15)))), K.pbox(0.2, 0.08, 0.14, 0xf4f4f4, 0.65, 0.96, 0.05), ...K.panel('st_coffee', 0.2, 0.2, 0.62, 1.15, -0.29, 0, 0.01)] },
    // a board of three posters for a wall (two mixes)
    posters_a: { size: [2.1, 0.04, 0], parts: [], stock: () => ['p_coke', 'p_lottery', 'p_doritos'].map((id, i) => K.panel(id, 0.6, 0.82, -0.7 + i * 0.7, 1.15, 0, 0, 0.01)[0]) },
    posters_b: { size: [2.1, 0.04, 0], parts: [], stock: () => ['p_monster', 'p_megamillions', 'p_pepsi'].map((id, i) => K.panel(id, 0.6, 0.82, -0.7 + i * 0.7, 1.15, 0, 0, 0.01)[0]) },
    posters_c: { size: [2.1, 0.04, 0], parts: [], stock: () => ['p_redbull', 'p_lays', 'p_gatorade'].map((id, i) => K.panel(id, 0.6, 0.82, -0.7 + i * 0.7, 1.15, 0, 0, 0.01)[0]) },
};
for (const [k, [plan, aisle]] of Object.entries(GSTOCK)) BRANDED[k] = { size: [2.4, 0.9, 1.45], solid: true, parts: GONDOLA, stock: gondola(plan3(plan), aisle) };
for (const [k, [head, shelves]] of Object.entries(CSTOCK)) BRANDED[k] = { size: [1.3, 0.75, 2.15], solid: true, parts: COOLER, stock: cooler(head, shelves) };
BRANDED.candy_b = { size: [0.6, 0.35, 1.45], solid: true, parts: CANDY, stock: candyStock };
BRANDED.magrack_b = { size: [1.2, 0.4, 1.5], solid: true, parts: MAGR, stock: magStock };
for (const [k, [sign, plan]] of Object.entries(ESTOCK)) BRANDED[k] = { size: [0.95, 0.6, 2.2], solid: true, parts: ENDCAP, stock: endcap(sign, plan) };
for (const [k, plan] of Object.entries(SSTOCK)) BRANDED[k] = { size: [2.0, 0.5, 1.6], solid: true, parts: SHELF, stock: shelf(plan) };

export const GONDOLAS = Object.keys(GSTOCK);
export const COOLERS = Object.keys(CSTOCK);
export const ENDCAPS = Object.keys(ESTOCK);
export const SHELVES = Object.keys(SSTOCK);
export const VENDS = ['vend_coke', 'vend_pepsi', 'vend_snack'];
export const POSTERS = ['posters_a', 'posters_b', 'posters_c'];

// ------------------------------------------------------------------ homes and offices: what lies about
// (added to the existing kinds' own parts: a kitchen counter's cereal box and kitchen roll, a desk's coffee cup and papers)
export const EXTRA = {
    counter: () => [...K.cereal('cheerios', -0.38, 0.92, -0.18, 0.2), K.pcyl(0.055, 0.26, 0xf8f8f4, 0.36, 1.05, -0.18, [0, 0.7, 0, 0], 10), K.pcyl(0.012, 0.3, 0x5a3e26, 0.36, 1.05, -0.18, [0, 0.7, 0, 0], 6), ...K.cup('starbucks_cup', 0.05, 0.92, 0.1, 0.4)],
    counter2: () => [K.pbox(0.2, 0.3, 0.22, BLACK, -0.35, 0.92, -0.16), K.pcyl(0.06, 0.12, 0x2a2c30, -0.35, 0.92, 0.0, [0, 0.3, 0.6, 0], 10), ...K.bottle('heinz', 0.1, 0.92, -0.2, 0.2, 0.9), ...K.cereal('frootloops', 0.36, 0.92, -0.2, -0.2), ...K.flatBag('lays', 0.0, 0.92, 0.05, 0.7, 0.8)],
    desk: () => [...K.cup('starbucks_cup', 0.52, 0.75, 0.12, 0.3), ...K.sheet('usatoday', 0.28, 0.35, 0.28, 0.75, 0.05, 0.35), ...K.sheet('rx_receipt', 0.07, 0.14, 0.62, 0.75, -0.18, -0.4), K.pcyl(0.04, 0.1, 0xd8dde2, -0.6, 0.75, 0.15, [0, 0.4, 0, 0], 10)],
    coffee: () => [K.pbox(0.05, 0.018, 0.16, BLACK, 0.3, 0.42, 0.05, [0, 0.3, 0, 0], 0, 0.5, 0), ...K.sheet('mag_people', 0.21, 0.28, -0.25, 0.42, 0.0, -0.2), ...K.can('coke', 0.05, 0.42, -0.1, 0.5)],
};

// Light and Mini: each kind of fitting is one draw call, so the many kinds fold into a few (the labels stay)
export const FOLD = {
    gondola_chips: 'gondola_mixa', gondola_candy: 'gondola_mixa', gondola_cereal: 'gondola_mixa', gondola_snacks: 'gondola_mixa',
    gondola_drinks: 'gondola_mixb', gondola_grocery: 'gondola_mixb', gondola_pharmacy: 'gondola_mixb',
    cooler_energy: 'cooler_coke', cooler_beer: 'cooler_pepsi', cooler_water: 'cooler_coke', cooler_dairy: 'cooler_pepsi',
    endcap_soda: 'endcap_chips', endcap_candy: 'endcap_chips', endcap_cereal: 'endcap_chips',
    shelf_household: 'shelf_snacks', shelf_grocery: 'shelf_snacks', shelf_pharmacy: 'shelf_snacks',
    vend_pepsi: 'vend_coke', vend_snack: 'vend_coke', posters_b: 'posters_a', posters_c: 'posters_a', counter2: 'counter',
};
