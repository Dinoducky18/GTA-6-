// The world's own pieces of Houston (round 23; docs/ADDING-A-CITY.md):
//   landmarks   the builders of the landmark hooks of data/cities/houston.js (./landmarks.js: the places people know
//               in the city; ./belt.js: the Galleria, the Ship Channel and the stadium park brought near in the belt)
//   style       what the buildings of the map look like here: glass and granite towers Downtown, in the Medical Center
//               and in Uptown, brick and metal warehouses in EaDo and by the yards, weatherboard bungalows and brick
//               ranch houses under the oaks, stucco townhouse rows, low brick shops on the old streets
//   chunk       the canopy: live oaks over the yards and the esplanades, pines, the odd palm
// Everything is built with the shared primitives (world/lots.js G), so it is drawn in the same instanced batches.
import { DISTRICTS } from '../../plan.js';
import { LC } from '../../miami/region.js';
import { CITY_DEF } from '../../../data/cities/index.js';
import { landmarks } from './landmarks.js';
import { belt } from './belt.js';

const K = { GENERIC: 0, HOUSE: 1, FLATS: 2, SHOPS: 3, OFFICE: 4, HOTEL: 5, SHED: 6, CIVIC: 7, GARAGE: 8, CHURCH: 9 };
const pick = (list, r) => list[Math.min(list.length - 1, Math.floor(r * list.length))];

function style(kind, dkind, dname, h, area, r, FAC) {
    if (kind === K.GARAGE) return FAC.CONCRETE;
    if (kind === K.CHURCH) return r < 0.6 ? FAC.BRICK_RED : r < 0.85 ? FAC.STUCCO : FAC.BRICK_BROWN;
    if (kind === K.SHED) return dkind === 'foundry' || h > 12 ? FAC.FACTORY : FAC.METAL_SHED;
    const small = kind === K.HOUSE || (h < 8.5 && area < 330);
    // the bungalows and the ranch houses: weatherboard, brick, a stucco townhouse now and then
    if (small && dkind !== 'towers') return pick([FAC.HOUSE, FAC.HOUSE, FAC.HOUSE_BRICK, FAC.RANCH, FAC.RANCH, FAC.WOOD, FAC.STUCCO], r);
    switch (dkind) {
        case 'foundry': return h > 40 ? pick([FAC.MODERN, FAC.GLASS_TEAL], r) : pick([FAC.METAL_SHED, FAC.BRICK_RED, FAC.FACTORY, FAC.CONCRETE, FAC.BRICK_BROWN], r);
        case 'industry': case 'port': return h > 16 ? pick([FAC.FACTORY, FAC.CONCRETE], r) : pick([FAC.METAL_SHED, FAC.METAL_SHED, FAC.FACTORY, FAC.CONCRETE], r);
        case 'old': return h > 30 ? pick([FAC.OFFICE, FAC.MODERN, FAC.GLASS_TEAL], r) : pick([FAC.BRICK_RED, FAC.STUCCO, FAC.BRICK_BROWN, FAC.STRIP_MALL, FAC.MODERN], r);
        case 'villas': return h > 20 ? pick([FAC.MODERN, FAC.BRICK_RED, FAC.HOTEL], r) : pick([FAC.HOUSE_BRICK, FAC.STUCCO, FAC.BRICK_RED, FAC.STRIP_MALL], r);
        case 'blocks': return h > 24 ? pick([FAC.MODERN, FAC.CONCRETE, FAC.HOTEL], r) : kind === K.SHOPS ? pick([FAC.STRIP_MALL, FAC.PETROL, FAC.BRICK_RED], r) : pick([FAC.STUCCO, FAC.MODERN, FAC.HOUSE_BRICK, FAC.BRICK_RED], r);
        case 'civic': return h > 30 ? pick([FAC.MODERN, FAC.GLASS_TEAL, FAC.OFFICE, FAC.GLASS_BLUE], r) : pick([FAC.MODERN, FAC.BRICK_RED, FAC.CONCRETE, FAC.STUCCO], r);
        case 'towers': case 'midtown':
            if (h > 60) return pick([FAC.GLASS_BLUE, FAC.DARK_GOLD, FAC.GLASS_TEAL, FAC.OFFICE, FAC.GLASS_BLUE, FAC.MODERN, FAC.DARK_GOLD], r);
            if (h > 20) return kind === K.HOTEL ? FAC.HOTEL : pick([FAC.OFFICE, FAC.MODERN, FAC.GLASS_TEAL, FAC.CONCRETE, FAC.GLASS_BLUE, FAC.BRICK_BROWN], r);
            return pick([FAC.MODERN, FAC.BRICK_RED, FAC.STUCCO, FAC.CONCRETE, FAC.STRIP_MALL], r);
        default: return undefined;
    }
}

// how thick the trees stand on open ground of each kind of district (a tree per 14 m cell that is free)
const CANOPY = { villas: 0.55, blocks: 0.28, old: 0.22, civic: 0.32, midtown: 0.1, towers: 0.05, foundry: 0.06, industry: 0.06, port: 0.03 };
function chunk({ G, M, ch, offRoad, hsh }) {
    const step = 14, k = (CITY_DEF.biome && CITY_DEF.biome.canopy) ?? 0.5, T = G.TREE;
    for (let zz = ch.z0 + step / 2; zz < ch.z0 + ch.size; zz += step) for (let xx = ch.x0 + step / 2; xx < ch.x0 + ch.size; xx += step) {
        const cl = M.classAt(xx, zz); if (cl === 255 || cl === LC.SPORT || cl === LC.PAVED) continue;
        const a = Math.round(xx * 5 + 23117), b = Math.round(zz * 7 + 911);
        const hk = hsh(a, b);
        const dId = G.plan.district(xx, zz), ds = dId === 255 ? null : DISTRICTS[dId];
        let p = (ds && CANOPY[ds.kind]) || 0.1;
        if (cl === LC.PARK || cl === LC.GOLF || cl === LC.CEMETERY) p = 0.32; else if (cl === LC.WOOD) p = 0.5; else if (cl === LC.PORT) p = 0.02;
        if (hk > p * 2 * k) continue;
        const jx = xx + (hsh(a + 3, b) - 0.5) * step * 0.85, jz = zz + (hsh(a, b + 5) - 0.5) * step * 0.85;
        if (G.isOcc(jx, jz) || !offRoad(jx, jz, 2.2)) continue;
        const t = hsh(a + 9, b + 2);
        // live oaks first, then pines and tallow trees, a palm in the yards now and then
        G.tree(jx, jz, t < 0.55 ? T.LIVEOAK : t < 0.78 ? T.PINE : t < 0.93 ? T.BROAD : T.SABAL, 0.9 + 0.8 * hsh(a + 1, b + 8));
    }
}

export default {
    landmarks: { ...landmarks, ...belt },
    style,
    chunk,
};
