// The world's own pieces of Seattle (round 30; docs/ADDING-A-CITY.md):
//   landmarks   the builders of the landmark hooks of data/cities/seattle.js (./landmarks.js: the needle tower and the
//               fairground, the market on the bluff, the waterfront's wheel and ferry terminal, the library and the
//               black tower, the stadiums, the cranes, the locks, the troll, the rocket, the gasworks, the houseboats,
//               the lookout, the water tower and the glass house; ./north.js holds the ones of the north and the hills)
//   style       what the buildings of the map look like here: glass towers downtown and by the lake, brick and terracotta
//               in Pioneer Square and the old streets, craftsman houses in wood and shingle on the hills, brick and
//               wooden apartment blocks on Capitol Hill, metal sheds in SoDo and on the island
//   chunk       the canopy: tall firs, cedars and pines everywhere they fit, big-leaf maples along the streets
// Everything is built with the shared primitives (world/lots.js G), so it is drawn in the same instanced batches.
import { DISTRICTS } from '../../plan.js';
import { LC } from '../../miami/region.js';
import { CITY_DEF } from '../../../data/cities/index.js';
import { landmarks } from './landmarks.js';
import { north } from './north.js';

const K = { GENERIC: 0, HOUSE: 1, FLATS: 2, SHOPS: 3, OFFICE: 4, HOTEL: 5, SHED: 6, CIVIC: 7, GARAGE: 8, CHURCH: 9 };
const pick = (list, r) => list[Math.min(list.length - 1, Math.floor(r * list.length))];

function style(kind, dkind, dname, h, area, r, FAC) {
    if (kind === K.GARAGE) return FAC.CONCRETE;
    if (kind === K.CHURCH) return r < 0.6 ? FAC.BRICK_RED : r < 0.85 ? FAC.WOOD : FAC.BRICK_BROWN;
    if (kind === K.SHED) return dkind === 'foundry' || h > 12 ? FAC.FACTORY : FAC.METAL_SHED;
    // Pioneer Square and the old streets round it: brick and terracotta, arched windows, nothing tall
    if (dname === 'Pioneer Square' || dname === 'International District') return h > 30 ? pick([FAC.BRICK_BROWN, FAC.OFFICE], r) : pick([FAC.BRICK_BROWN, FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.STUCCO], r);
    const small = kind === K.HOUSE || (h < 8.5 && area < 330);
    // the craftsman houses: wood siding and shingle, a brick bungalow now and then
    if (small && dkind !== 'towers') return pick([FAC.HOUSE, FAC.HOUSE, FAC.WOOD, FAC.HOUSE, FAC.HOUSE_BRICK, FAC.WOOD], r);
    switch (dkind) {
        case 'foundry': return h > 40 ? pick([FAC.MODERN, FAC.GLASS_TEAL], r) : pick([FAC.BRICK_RED, FAC.METAL_SHED, FAC.FACTORY, FAC.BRICK_BROWN, FAC.CONCRETE], r);
        case 'industry': case 'port': return h > 16 ? pick([FAC.FACTORY, FAC.CONCRETE], r) : pick([FAC.METAL_SHED, FAC.METAL_SHED, FAC.FACTORY, FAC.CONCRETE], r);
        case 'old': return h > 30 ? pick([FAC.OFFICE, FAC.MODERN, FAC.BRICK_BROWN], r) : pick([FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.WOOD, FAC.STUCCO, FAC.MODERN], r);
        case 'villas': return h > 20 ? pick([FAC.MODERN, FAC.BRICK_RED, FAC.HOTEL], r) : pick([FAC.HOUSE, FAC.HOUSE_BRICK, FAC.WOOD, FAC.BRICK_RED], r);
        // Capitol Hill and the blocks: brick walk-ups with bay windows and newer wooden apartment blocks
        case 'blocks': return h > 24 ? pick([FAC.MODERN, FAC.CONCRETE, FAC.GLASS_TEAL], r) : kind === K.SHOPS ? pick([FAC.BRICK_RED, FAC.STRIP_MALL, FAC.MODERN], r) : pick([FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.WOOD, FAC.MODERN, FAC.HOUSE], r);
        case 'civic': return h > 30 ? pick([FAC.MODERN, FAC.GLASS_TEAL, FAC.OFFICE, FAC.GLASS_BLUE], r) : pick([FAC.MODERN, FAC.BRICK_RED, FAC.CONCRETE, FAC.WOOD], r);
        case 'towers': case 'midtown':
            if (h > 60) return pick([FAC.GLASS_BLUE, FAC.GLASS_TEAL, FAC.OFFICE, FAC.GLASS_BLUE, FAC.MODERN, FAC.DARK_GOLD, FAC.GLASS_TEAL], r);
            if (h > 20) return kind === K.HOTEL ? FAC.HOTEL : pick([FAC.GLASS_TEAL, FAC.MODERN, FAC.OFFICE, FAC.BRICK_BROWN, FAC.GLASS_BLUE, FAC.CONCRETE], r);
            return pick([FAC.BRICK_RED, FAC.MODERN, FAC.BRICK_BROWN, FAC.WOOD, FAC.CONCRETE], r);
        default: return undefined;
    }
}

// how thick the trees stand on open ground of each kind of district (a tree per 14 m cell that is free)
const CANOPY = { villas: 0.6, blocks: 0.32, old: 0.2, civic: 0.4, midtown: 0.12, towers: 0.05, foundry: 0.06, industry: 0.06, port: 0.03, suburb: 0.55, woods: 0.7, forest: 0.8 };
function chunk({ G, M, ch, offRoad, hsh }) {
    const step = 14, k = (CITY_DEF.biome && CITY_DEF.biome.canopy) ?? 0.5, T = G.TREE;
    for (let zz = ch.z0 + step / 2; zz < ch.z0 + ch.size; zz += step) for (let xx = ch.x0 + step / 2; xx < ch.x0 + ch.size; xx += step) {
        const cl = M.classAt(xx, zz); if (cl === 255 || cl === LC.SPORT || cl === LC.PAVED) continue;
        const a = Math.round(xx * 5 + 30803), b = Math.round(zz * 7 + 1777);
        const hk = hsh(a, b);
        const dId = G.plan.district(xx, zz), ds = dId === 255 ? null : DISTRICTS[dId];
        let p = (ds && CANOPY[ds.kind]) || 0.1;
        if (cl === LC.PARK || cl === LC.GOLF || cl === LC.CEMETERY) p = 0.4; else if (cl === LC.WOOD) p = 0.6; else if (cl === LC.PORT) p = 0.02;
        if (hk > p * 2 * k) continue;
        const jx = xx + (hsh(a + 3, b) - 0.5) * step * 0.85, jz = zz + (hsh(a, b + 5) - 0.5) * step * 0.85;
        if (G.isOcc(jx, jz) || !offRoad(jx, jz, 2.2)) continue;
        const t = hsh(a + 9, b + 2);
        // the evergreens first (tall firs and pines, cedars), then the big-leaf maples, which keep to the streets and yards
        const street = !offRoad(jx, jz, 9);
        const type = street ? (t < 0.6 ? T.BROAD : T.PINE) : t < 0.5 ? T.PINE : t < 0.78 ? T.CYPRESS : T.BROAD;
        G.tree(jx, jz, type, (type === T.BROAD ? 0.9 : 1.15) + 0.8 * hsh(a + 1, b + 8));
    }
}

export default {
    landmarks: { ...landmarks, ...north },
    style,
    chunk,
};
