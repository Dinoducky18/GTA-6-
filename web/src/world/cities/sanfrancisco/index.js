// The world's own pieces of San Francisco (round 30; docs/ADDING-A-CITY.md):
//   landmarks   the builders of the landmark hooks of data/cities/sanfrancisco.js (./landmarks.js: the two bridges'
//               towers and cables, the needle pyramid, the hilltop tower, the ferry hall, the wharf and its sea lions,
//               the Rock, City Hall, the painted row, the dragon gate, the crooked street's flower beds, the cable car
//               turntable and barn, the rotunda by its lagoon, the conservatory and the windmill in the long park, the
//               summit mast, the ballpark by the bay)
//   style       what the buildings of the map look like here: Victorian row houses in painted wood and pastel render
//               on the hills, stucco houses in the Sunset and the Richmond, brick lofts and warehouses in SoMa and
//               Dogpatch, glass and granite downtown, low brick and stucco shops on the old streets
//   chunk       the trees: cypress and eucalyptus in the fort's woods, on the headlands and in the long park, street
//               trees on the residential hills, a palm here and there along the waterfront and the main street
// Everything is built with the shared primitives (world/lots.js G), so it is drawn in the same instanced batches.
// (The moving cable cars and their tracks are ./runtime.js, which may use three.js; this file must load in node.js.)
import { DISTRICTS } from '../../plan.js';
import { LC } from '../../miami/region.js';
import { CITY_DEF } from '../../../data/cities/index.js';
import { landmarks } from './landmarks.js';

const K = { GENERIC: 0, HOUSE: 1, FLATS: 2, SHOPS: 3, OFFICE: 4, HOTEL: 5, SHED: 6, CIVIC: 7, GARAGE: 8, CHURCH: 9 };
const pick = (list, r) => list[Math.min(list.length - 1, Math.floor(r * list.length))];
// the districts of stucco houses by the ocean (the avenues in the fog) and of the painted Victorians
const STUCCO = new Set(['Sunset', 'Richmond', 'Excelsior', 'Outer Sunset', 'Daly Hills']);
const PAINTED = new Set(['Western Addition', 'Haight', 'Castro', 'Russian Hill', 'Pacific Heights', 'Hayes Valley', 'The Mission', 'Bernal Heights', 'Potrero Hill', 'Nob Hill', 'Marina', 'Telegraph Hill', 'North Beach']);

function style(kind, dkind, dname, h, area, r, FAC) {
    if (kind === K.GARAGE) return FAC.CONCRETE;
    if (kind === K.CHURCH) return r < 0.5 ? FAC.STUCCO : r < 0.8 ? FAC.BRICK_BROWN : FAC.WOOD;
    if (kind === K.SHED) return dkind === 'foundry' || h > 12 ? FAC.FACTORY : FAC.METAL_SHED;
    const small = kind === K.HOUSE || (h < 14 && area < 260);
    // the avenues by the ocean: rows of stucco houses in pale colours over their garages
    if (small && STUCCO.has(dname)) return pick([FAC.STUCCO, FAC.STUCCO, FAC.DECO, FAC.RANCH, FAC.STUCCO, FAC.MODERN], r);
    // the hills' Victorians and Edwardians: painted wood (pastels, weatherboard), a few in render and brick
    if (small && (PAINTED.has(dname) || dkind === 'blocks' || dkind === 'villas')) return pick([FAC.DECO, FAC.HOUSE, FAC.WOOD, FAC.DECO, FAC.HOUSE, FAC.STUCCO, FAC.HOUSE_BRICK, FAC.DECO], r);
    switch (dkind) {
        case 'foundry': return h > 40 ? pick([FAC.GLASS_TEAL, FAC.MODERN, FAC.GLASS_BLUE], r) : pick([FAC.BRICK_RED, FAC.FACTORY, FAC.BRICK_BROWN, FAC.METAL_SHED, FAC.MODERN, FAC.BRICK_RED], r);
        case 'industry': case 'port': return h > 16 ? pick([FAC.FACTORY, FAC.CONCRETE], r) : pick([FAC.METAL_SHED, FAC.METAL_SHED, FAC.FACTORY, FAC.BRICK_RED], r);
        case 'old': return h > 30 ? pick([FAC.OFFICE, FAC.MODERN, FAC.BRICK_BROWN], r) : pick([FAC.BRICK_RED, FAC.STUCCO, FAC.BRICK_BROWN, FAC.DECO, FAC.STUCCO, FAC.HOTEL], r);
        case 'villas': return h > 20 ? pick([FAC.MODERN, FAC.STUCCO, FAC.HOTEL], r) : pick([FAC.HOUSE, FAC.DECO, FAC.STUCCO, FAC.HOUSE_BRICK], r);
        case 'blocks': return h > 24 ? pick([FAC.HOTEL, FAC.BRICK_BROWN, FAC.STUCCO, FAC.MODERN], r) : kind === K.SHOPS ? pick([FAC.BRICK_RED, FAC.STUCCO, FAC.DECO], r) : pick([FAC.DECO, FAC.STUCCO, FAC.HOUSE, FAC.BRICK_RED, FAC.HOTEL], r);
        case 'civic': return h > 30 ? pick([FAC.MODERN, FAC.OFFICE, FAC.GLASS_TEAL], r) : pick([FAC.MODERN, FAC.STUCCO, FAC.BRICK_BROWN, FAC.CONCRETE], r);
        case 'towers': case 'midtown':
            // glass and granite: dark bronze and blue glass for the tall ones, pale stone grids and old brick lower down
            if (h > 60) return pick([FAC.GLASS_BLUE, FAC.OFFICE, FAC.DARK_GOLD, FAC.GLASS_TEAL, FAC.OFFICE, FAC.MODERN, FAC.GLASS_BLUE], r);
            if (h > 20) return kind === K.HOTEL ? FAC.HOTEL : pick([FAC.OFFICE, FAC.MODERN, FAC.BRICK_BROWN, FAC.CONCRETE, FAC.OFFICE, FAC.GLASS_TEAL], r);
            return pick([FAC.BRICK_BROWN, FAC.BRICK_RED, FAC.STUCCO, FAC.MODERN, FAC.DECO], r);
        default: return undefined;
    }
}

// how thick the trees stand on open ground of each kind of district (a tree per 14 m cell that is free)
const CANOPY = { villas: 0.4, blocks: 0.16, old: 0.12, civic: 0.42, midtown: 0.07, towers: 0.04, foundry: 0.05, industry: 0.05, port: 0.03, woods: 0.5, village: 0.3, suburb: 0.2 };
function chunk({ G, M, ch, offRoad, hsh }) {
    const step = 14, k = (CITY_DEF.biome && CITY_DEF.biome.canopy) ?? 0.4, T = G.TREE;
    for (let zz = ch.z0 + step / 2; zz < ch.z0 + ch.size; zz += step) for (let xx = ch.x0 + step / 2; xx < ch.x0 + ch.size; xx += step) {
        const cl = M.classAt(xx, zz); if (cl === 255 || cl === LC.SPORT || cl === LC.PAVED) continue;
        const a = Math.round(xx * 5 + 23117), b = Math.round(zz * 7 + 911);
        const hk = hsh(a, b);
        const dId = G.plan.district(xx, zz), ds = dId === 255 ? null : DISTRICTS[dId];
        let p = (ds && CANOPY[ds.kind]) || 0.08;
        const wood = cl === LC.WOOD;
        if (cl === LC.PARK || cl === LC.GOLF || cl === LC.CEMETERY) p = 0.36; else if (wood) p = 0.55; else if (cl === LC.PORT) p = 0.02;
        if (hk > p * 2 * k) continue;
        const jx = xx + (hsh(a + 3, b) - 0.5) * step * 0.85, jz = zz + (hsh(a, b + 5) - 0.5) * step * 0.85;
        if (G.isOcc(jx, jz) || !offRoad(jx, jz, 2.2)) continue;
        const t = hsh(a + 9, b + 2), s = 0.9 + 0.8 * hsh(a + 1, b + 8);
        const kind = ds ? ds.kind : '';
        if (wood || kind === 'civic' || kind === 'woods') {
            // the woods and the parks: dark cypress, tall eucalyptus (a tall broad tree), a few pines
            G.tree(jx, jz, t < 0.42 ? T.CYPRESS : t < 0.82 ? T.BROAD : T.PINE, t >= 0.42 && t < 0.82 ? s * 1.35 : s);
        } else if (kind === 'towers' || kind === 'midtown' || kind === 'foundry' || kind === 'industry' || kind === 'port') {
            // downtown and the waterfront: street trees, and a palm where it stands by the bay (low ground near the water)
            const nearBay = G.plan.heightAt(jx, jz) < 7 && t < 0.5;
            G.tree(jx, jz, nearBay ? T.SABAL : t < 0.8 ? T.BROAD : T.CYPRESS, nearBay ? 1.1 : s);
        } else {
            // the hills: small street trees in front of the row houses, a cypress or a pine in the gardens
            G.tree(jx, jz, t < 0.66 ? T.BROAD : t < 0.86 ? T.CYPRESS : T.PINE, s * (t < 0.66 ? 0.85 : 1));
        }
    }
}

export default {
    landmarks,
    style,
    chunk,
};
