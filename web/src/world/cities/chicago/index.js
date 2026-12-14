// The world's own pieces of Chicago (round 30; docs/ADDING-A-CITY.md):
//   landmarks   the builders of the landmark hooks of data/cities/chicago.js (./landmarks.js: the places people know
//               in the city; ./elevated.js: the elevated loop and its line west; ./belt.js: the ivy-walled ballpark
//               brought near in the belt north of the map)
//   style       what the buildings of the map look like here: in the Loop old towers of brick, stone and terracotta
//               among the glass ones; brick lofts and warehouses in River North, Fulton Market and by the yards;
//               brick three-flats and greystones in the city blocks; brick bungalows and frame houses further out
//   chunk       the canopy: elms along the streets, oaks in the parks and the yards, honey locusts in the Loop, a
//               few pines by the lake
// Everything is built with the shared primitives (world/lots.js G), so it is drawn in the same instanced batches.
import { DISTRICTS } from '../../plan.js';
import { LC } from '../../miami/region.js';
import { CITY_DEF } from '../../../data/cities/index.js';
import { landmarks } from './landmarks.js';
import { elevated } from './elevated.js';
import { belt } from './belt.js';

const K = { GENERIC: 0, HOUSE: 1, FLATS: 2, SHOPS: 3, OFFICE: 4, HOTEL: 5, SHED: 6, CIVIC: 7, GARAGE: 8, CHURCH: 9 };
const pick = (list, r) => list[Math.min(list.length - 1, Math.floor(r * list.length))];

function style(kind, dkind, dname, h, area, r, FAC) {
    if (kind === K.GARAGE) return FAC.CONCRETE;
    if (kind === K.CHURCH) return r < 0.55 ? FAC.BRICK_BROWN : r < 0.85 ? FAC.BRICK_RED : FAC.CONCRETE;
    if (kind === K.SHED) return dkind === 'foundry' || h > 12 ? FAC.FACTORY : FAC.METAL_SHED;
    const small = kind === K.HOUSE || (h < 8.5 && area < 330);
    // the bungalows and the cottages: brick above all, a frame house now and then
    if (small && dkind !== 'towers') return pick([FAC.HOUSE_BRICK, FAC.HOUSE_BRICK, FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.HOUSE, FAC.WOOD], r);
    switch (dkind) {
        // the lofts of River North's back streets and Fulton Market: red and brown brick, the odd new glass block
        case 'foundry': return h > 40 ? pick([FAC.MODERN, FAC.GLASS_BLUE], r) : pick([FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.FACTORY, FAC.BRICK_RED, FAC.CONCRETE], r);
        case 'industry': case 'port': return h > 16 ? pick([FAC.FACTORY, FAC.CONCRETE, FAC.BRICK_BROWN], r) : pick([FAC.METAL_SHED, FAC.FACTORY, FAC.BRICK_BROWN, FAC.METAL_SHED], r);
        // the old streets (Old Town, Wicker Park, Pilsen, Printers Row): brick shop fronts with flats over them
        case 'old': return h > 30 ? pick([FAC.BRICK_BROWN, FAC.OFFICE, FAC.MODERN], r) : pick([FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.HOUSE_BRICK, FAC.STRIP_MALL, FAC.BRICK_RED], r);
        // the greystones and brick houses under the elms
        case 'villas': return h > 20 ? pick([FAC.BRICK_BROWN, FAC.MODERN, FAC.CONCRETE], r) : pick([FAC.HOUSE_BRICK, FAC.CONCRETE, FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.HOUSE_BRICK], r);
        // the three-flats: brick fronts, a greystone (pale stone) one in four; corner shops; the odd courtyard block
        case 'blocks': return h > 24 ? pick([FAC.BRICK_BROWN, FAC.CONCRETE, FAC.MODERN], r) : kind === K.SHOPS ? pick([FAC.STRIP_MALL, FAC.BRICK_RED, FAC.PETROL], r) : pick([FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.CONCRETE, FAC.HOUSE_BRICK, FAC.BRICK_RED], r);
        case 'civic': return h > 30 ? pick([FAC.MODERN, FAC.GLASS_BLUE, FAC.OFFICE], r) : pick([FAC.MODERN, FAC.CONCRETE, FAC.BRICK_RED], r);
        // the Loop and the streets round it: the tall glass towers, and as many of stone, terracotta and dark steel
        case 'towers': case 'midtown':
            if (h > 120) return pick([FAC.GLASS_BLUE, FAC.DARK_GOLD, FAC.OFFICE, FAC.GLASS_TEAL, FAC.CONCRETE, FAC.GLASS_BLUE], r);
            if (h > 45) return kind === K.HOTEL ? pick([FAC.HOTEL, FAC.BRICK_BROWN], r) : pick([FAC.OFFICE, FAC.BRICK_BROWN, FAC.CONCRETE, FAC.GLASS_BLUE, FAC.DARK_GOLD, FAC.MODERN, FAC.OFFICE], r);
            if (h > 18) return pick([FAC.BRICK_BROWN, FAC.BRICK_RED, FAC.OFFICE, FAC.CONCRETE, FAC.MODERN], r);
            return pick([FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.STRIP_MALL, FAC.MODERN], r);
        default: return undefined;
    }
}

// how thick the trees stand on open ground of each kind of district (a tree per 14 m cell that is free)
const CANOPY = { villas: 0.52, blocks: 0.3, old: 0.2, civic: 0.34, midtown: 0.08, towers: 0.05, foundry: 0.06, industry: 0.05, port: 0.03, suburb: 0.4 };
function chunk({ G, M, ch, offRoad, hsh }) {
    const step = 14, k = (CITY_DEF.biome && CITY_DEF.biome.canopy) ?? 0.5, T = G.TREE;
    for (let zz = ch.z0 + step / 2; zz < ch.z0 + ch.size; zz += step) for (let xx = ch.x0 + step / 2; xx < ch.x0 + ch.size; xx += step) {
        const cl = M.classAt(xx, zz); if (cl === 255 || cl === LC.SPORT || cl === LC.PAVED) continue;
        const a = Math.round(xx * 5 + 30011), b = Math.round(zz * 7 + 1709);
        const hk = hsh(a, b);
        const dId = G.plan.district(xx, zz), ds = dId === 255 ? null : DISTRICTS[dId];
        let p = (ds && CANOPY[ds.kind]) || 0.1;
        const park = cl === LC.PARK || cl === LC.GOLF || cl === LC.CEMETERY;
        if (park) p = 0.3; else if (cl === LC.WOOD) p = 0.5; else if (cl === LC.PORT) p = 0.02;
        if (hk > p * 2 * k) continue;
        const jx = xx + (hsh(a + 3, b) - 0.5) * step * 0.85, jz = zz + (hsh(a, b + 5) - 0.5) * step * 0.85;
        if (G.isOcc(jx, jz) || !offRoad(jx, jz, 2.2)) continue;
        const t = hsh(a + 9, b + 2), sc = 0.85 + 0.8 * hsh(a + 1, b + 8);
        // elms along the streets; in the parks big spreading oaks; in the Loop small honey locusts; a pine now and then
        if (park) G.tree(jx, jz, t < 0.5 ? T.LIVEOAK : t < 0.88 ? T.BROAD : T.PINE, sc * 1.1);
        else if (ds && (ds.kind === 'towers' || ds.kind === 'midtown')) G.tree(jx, jz, T.BROAD, 0.7 + 0.3 * hsh(a + 1, b + 8));
        else G.tree(jx, jz, t < 0.72 ? T.BROAD : t < 0.92 ? T.LIVEOAK : T.PINE, sc);
    }
}

export default {
    landmarks: { ...landmarks, elevated, ...belt },
    style,
    chunk,
};
