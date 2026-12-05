// The world's own pieces of Atlanta (round 21; docs/ADDING-A-CITY.md):
//   landmarks   the builders of the landmark hooks of data/cities/atlanta.js (./landmarks.js: the places people
//               know in the city; ./counties.js: the generated places of Cobb, Cherokee and Gwinnett in the belt)
//   style       what the buildings of the map look like here: brick warehouses and lofts by the rail lines,
//               weatherboard and brick bungalows under the trees, brick storefronts on the old streets, glass
//               along Peachtree Street
//   chunk       the canopy: oaks and pines over the gardens and the bare lots of every chunk of the map, red clay
//               where the ground is bare
// Everything is built with the shared primitives (world/lots.js G), so it is drawn in the same instanced batches.
import { DISTRICTS, NO_TREES } from '../../plan.js';
import { LC } from '../../miami/region.js';
import { CITY_DEF } from '../../../data/cities/index.js';
import { landmarks } from './landmarks.js';
import { counties } from './counties.js';
import { buildAirport } from '../airport/build.js';
import { buildCreeks } from '../creekbanks.js';

const K = { GENERIC: 0, HOUSE: 1, FLATS: 2, SHOPS: 3, OFFICE: 4, HOTEL: 5, SHED: 6, CIVIC: 7, GARAGE: 8, CHURCH: 9 };
const pick = (list, r) => list[Math.min(list.length - 1, Math.floor(r * list.length))];

function style(kind, dkind, dname, h, area, r, FAC) {
    if (kind === K.GARAGE) return FAC.CONCRETE;
    if (kind === K.CHURCH) return r < 0.7 ? FAC.BRICK_RED : FAC.BRICK_BROWN;
    if (kind === K.SHED) return dkind === 'foundry' || h > 12 ? FAC.FACTORY : r < 0.5 ? FAC.METAL_SHED : FAC.FACTORY;
    const small = kind === K.HOUSE || (h < 8.5 && area < 330);
    // the bungalows: weatherboard, brick, a few ranch houses (no stucco here)
    if (small && dkind !== 'towers') return pick([FAC.HOUSE, FAC.HOUSE, FAC.HOUSE_BRICK, FAC.HOUSE_BRICK, FAC.RANCH, FAC.WOOD], r);
    switch (dkind) {
        case 'foundry': return h > 40 ? pick([FAC.MODERN, FAC.GLASS_TEAL], r) : pick([FAC.FACTORY, FAC.BRICK_RED, FAC.FACTORY, FAC.BRICK_BROWN, FAC.BRICK_RED], r);
        case 'industry': return h > 16 ? pick([FAC.FACTORY, FAC.CONCRETE], r) : pick([FAC.METAL_SHED, FAC.FACTORY, FAC.METAL_SHED, FAC.BRICK_BROWN], r);
        case 'old': return h > 30 ? pick([FAC.OFFICE, FAC.BRICK_BROWN, FAC.MODERN], r) : pick([FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.BRICK_RED, FAC.FACTORY, FAC.BRICK_RED], r);
        case 'villas': return h > 20 ? pick([FAC.BRICK_RED, FAC.MODERN, FAC.HOTEL], r) : pick([FAC.BRICK_RED, FAC.HOUSE_BRICK, FAC.BRICK_BROWN, FAC.STRIP_MALL], r);
        case 'blocks': return h > 24 ? pick([FAC.BRICK_BROWN, FAC.MODERN, FAC.CONCRETE], r) : kind === K.SHOPS ? pick([FAC.STRIP_MALL, FAC.BRICK_RED], r) : pick([FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.HOUSE_BRICK, FAC.BRICK_RED], r);
        case 'civic': return h > 30 ? pick([FAC.MODERN, FAC.OFFICE, FAC.GLASS_TEAL], r) : pick([FAC.BRICK_RED, FAC.BRICK_RED, FAC.MODERN, FAC.BRICK_BROWN, FAC.CONCRETE], r);
        case 'towers': case 'midtown':
            if (h > 60) return pick([FAC.GLASS_BLUE, FAC.GLASS_TEAL, FAC.DARK_GOLD, FAC.GLASS_BLUE, FAC.MODERN, FAC.GLASS_TEAL, FAC.OFFICE], r);
            if (h > 20) return kind === K.HOTEL ? FAC.HOTEL : pick([FAC.OFFICE, FAC.MODERN, FAC.BRICK_BROWN, FAC.GLASS_TEAL, FAC.CONCRETE, FAC.BRICK_RED], r);
            return pick([FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.MODERN, FAC.FACTORY, FAC.BRICK_RED], r);
        default: return undefined;
    }
}

// how thick the trees stand on open ground of each kind of district (a tree per 14 m cell that is free)
const CANOPY = { villas: 0.5, blocks: 0.3, old: 0.16, civic: 0.3, midtown: 0.1, towers: 0.05, foundry: 0.08, industry: 0.1 };
function chunk({ G, M, ch, offRoad, hsh }) {
    const step = 14, k = (CITY_DEF.biome && CITY_DEF.biome.canopy) ?? 0.5, T = G.TREE;
    for (let zz = ch.z0 + step / 2; zz < ch.z0 + ch.size; zz += step) for (let xx = ch.x0 + step / 2; xx < ch.x0 + ch.size; xx += step) {
        const cl = M.classAt(xx, zz); if (cl === 255 || cl === LC.SPORT || cl === LC.PAVED) continue;
        const a = Math.round(xx * 5 + 31337), b = Math.round(zz * 7 + 733);
        const hk = hsh(a, b);
        const dId = G.plan.district(xx, zz), ds = dId === 255 ? null : DISTRICTS[dId];
        let p = (ds && CANOPY[ds.kind]) || 0.1;
        if (cl === LC.PARK || cl === LC.GOLF || cl === LC.CEMETERY) p = 0.3; else if (cl === LC.WOOD) p = 0.45; else if (cl === LC.PORT) p = 0.03;
        if (hk > p * 2 * k) continue;
        const jx = xx + (hsh(a + 3, b) - 0.5) * step * 0.85, jz = zz + (hsh(a, b + 5) - 0.5) * step * 0.85;
        if (G.isOcc(jx, jz) || !offRoad(jx, jz, 2.2)) continue;
        const t = hsh(a + 9, b + 2);
        // oaks first, a pine in three, the odd tall tulip tree
        G.tree(jx, jz, t < 0.45 ? T.LIVEOAK : t < 0.78 ? T.PINE : T.BROAD, 0.9 + 0.75 * hsh(a + 1, b + 8));
    }
}

// (round 23) no tree of the lots round a landmark grows into one of its buildings (the belt's lots moved a little when the
// belt grew round the airport and the river): each builder's boxes are kept clear of trees, 1.5 m round
const clearOfTrees = (table) => {
    const out = {};
    for (const [k, fn] of Object.entries(table)) out[k] = (ctx) => {
        const B = ctx.G.C.boxes, n0 = B.length;
        fn(ctx);
        for (let i = n0; i < B.length; i++) { const b = B[i], r = b.rot || 0, ex = (Math.abs(Math.cos(r)) * b.w + Math.abs(Math.sin(r)) * b.d) / 2 + 1.5, ez = (Math.abs(Math.sin(r)) * b.w + Math.abs(Math.cos(r)) * b.d) / 2 + 1.5; NO_TREES.push({ x0: b.x - ex, x1: b.x + ex, z0: b.z - ez, z1: b.z + ez }); }
    };
    return out;
};

export default {
    landmarks: { ...clearOfTrees({ ...landmarks, ...counties }), airport: buildAirport, creeks: buildCreeks },
    style,
    chunk,
};
