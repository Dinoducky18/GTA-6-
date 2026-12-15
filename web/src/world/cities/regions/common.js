// What the Content pack's regions share besides the landmark builders (round 31): the look of the map's buildings by
// the kind of place (mountain town, desert town, farm country, the coast, the islands) and the trees the region plants
// in each chunk (world/lots.js calls a city's style() for every building and chunk() after each chunk is built).
// Plain functions; nothing here imports three.js (node.js reads it for the tests).
import { DISTRICTS } from '../../plan.js';
import { LC } from '../../miami/region.js';
import { CITY_DEF } from '../../../data/cities/index.js';
import { FAC } from '../../styles.js';

const K = { GENERIC: 0, HOUSE: 1, FLATS: 2, SHOPS: 3, OFFICE: 4, HOTEL: 5, SHED: 6, CIVIC: 7, GARAGE: 8, CHURCH: 9 };
const pick = (list, r) => list[Math.min(list.length - 1, Math.floor(r * list.length))];

// the houses and shops of each kind of region
const HOUSES = {
    mountain: [FAC.WOOD, FAC.WOOD, FAC.HOUSE, FAC.WOOD, FAC.RANCH],
    desert: [FAC.STUCCO, FAC.STUCCO, FAC.RANCH, FAC.HOUSE, FAC.STUCCO],
    farm: [FAC.HOUSE, FAC.HOUSE, FAC.HOUSE_BRICK, FAC.RANCH, FAC.WOOD],
    coast: [FAC.HOUSE, FAC.WOOD, FAC.HOUSE, FAC.STUCCO, FAC.HOUSE_BRICK],
    island: [FAC.STUCCO, FAC.HOUSE, FAC.DECO, FAC.WOOD, FAC.STUCCO],
};
const MAIN = {
    mountain: [FAC.WOOD, FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.WOOD, FAC.STUCCO],
    desert: [FAC.STUCCO, FAC.BRICK_BROWN, FAC.STRIP_MALL, FAC.STUCCO, FAC.PETROL],
    farm: [FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.WOOD, FAC.STRIP_MALL, FAC.HOUSE_BRICK],
    coast: [FAC.WOOD, FAC.BRICK_RED, FAC.STUCCO, FAC.HOUSE, FAC.MODERN],
    island: [FAC.DECO, FAC.STUCCO, FAC.WOOD, FAC.MODERN, FAC.STUCCO],
};
export function regionStyle(theme) {
    const houses = HOUSES[theme] || HOUSES.farm, main = MAIN[theme] || MAIN.farm;
    return function style(kind, dkind, dname, h, area, r) {
        if (kind === K.GARAGE) return FAC.CONCRETE;
        if (kind === K.CHURCH) return r < 0.7 ? FAC.WOOD : FAC.BRICK_RED;
        if (kind === K.SHED) return theme === 'farm' && r < 0.5 ? FAC.BARN : r < 0.6 ? FAC.METAL_SHED : FAC.FARM_SHED;
        const small = kind === K.HOUSE || (h < 8.5 && area < 330);
        if (small && dkind !== 'towers' && dkind !== 'midtown') return pick(houses, r);
        switch (dkind) {
            case 'industry': case 'port': case 'foundry': return pick([FAC.METAL_SHED, FAC.FACTORY, FAC.METAL_SHED, FAC.CONCRETE], r);
            case 'old': return pick(main, r);
            case 'deco': return pick([FAC.DECO, FAC.STUCCO, FAC.HOTEL, FAC.DECO], r);
            case 'civic': return pick([FAC.BRICK_RED, FAC.CONCRETE, FAC.WOOD, FAC.MODERN], r);
            case 'midtown': case 'towers': return h > 18 ? pick([FAC.HOTEL, FAC.MODERN, FAC.CONCRETE], r) : pick([...main, FAC.HOTEL], r);
            case 'villas': case 'marina': case 'blocks': return h > 12 ? pick([FAC.HOTEL, FAC.MODERN, FAC.STUCCO], r) : pick(houses, r);
            default: return undefined;
        }
    };
}

// how thick the trees stand on open ground of each kind of district, per theme; and which trees
const CANOPY = {
    mountain: { villas: 0.7, blocks: 0.35, old: 0.18, civic: 0.45, midtown: 0.2, towers: 0.1, industry: 0.12, foundry: 0.12, port: 0.05, marina: 0.4, deco: 0.3, suburb: 0.6, woods: 0.85, forest: 0.9 },
    desert: { villas: 0.08, blocks: 0.05, old: 0.04, civic: 0.1, midtown: 0.04, towers: 0.02, industry: 0.03, foundry: 0.03, port: 0.02, marina: 0.08, deco: 0.06, suburb: 0.08, woods: 0.12, forest: 0.12 },
    farm: { villas: 0.3, blocks: 0.22, old: 0.12, civic: 0.35, midtown: 0.1, towers: 0.05, industry: 0.06, foundry: 0.06, port: 0.04, marina: 0.3, deco: 0.2, suburb: 0.3, woods: 0.75, forest: 0.8 },
    coast: { villas: 0.4, blocks: 0.25, old: 0.12, civic: 0.35, midtown: 0.1, towers: 0.05, industry: 0.06, foundry: 0.06, port: 0.03, marina: 0.2, deco: 0.15, suburb: 0.4, woods: 0.7, forest: 0.75 },
    island: { villas: 0.35, blocks: 0.2, old: 0.12, civic: 0.3, midtown: 0.1, towers: 0.05, industry: 0.05, foundry: 0.05, port: 0.03, marina: 0.25, deco: 0.25, suburb: 0.35, woods: 0.6, forest: 0.6 },
};
export function regionChunk(theme, trees) {
    const canopy = CANOPY[theme] || CANOPY.farm;
    return function chunk({ G, M, ch, offRoad, hsh }) {
        const step = 14, k = (CITY_DEF.biome && CITY_DEF.biome.canopy) ?? 0.5, T = G.TREE;
        const list = (trees || ['PINE', 'BROAD']).map((n) => T[n] ?? T.BROAD);
        for (let zz = ch.z0 + step / 2; zz < ch.z0 + ch.size; zz += step) for (let xx = ch.x0 + step / 2; xx < ch.x0 + ch.size; xx += step) {
            const cl = M.classAt(xx, zz); if (cl === 255 || cl === LC.SPORT || cl === LC.PAVED || cl === LC.BEACH) continue;
            const a = Math.round(xx * 5 + 40801), b = Math.round(zz * 7 + 2777);
            const hk = hsh(a, b);
            const dId = G.plan.district(xx, zz), ds = dId === 255 ? null : DISTRICTS[dId];
            let p = (ds && canopy[ds.kind]) || 0.1;
            if (cl === LC.PARK || cl === LC.GOLF || cl === LC.CEMETERY) p = 0.35; else if (cl === LC.WOOD) p = theme === 'desert' ? 0.15 : 0.75; else if (cl === LC.PORT) p = 0.02;
            if (hk > p * 2 * k) continue;
            const jx = xx + (hsh(a + 3, b) - 0.5) * step * 0.85, jz = zz + (hsh(a, b + 5) - 0.5) * step * 0.85;
            if (G.isOcc(jx, jz) || !offRoad(jx, jz, 2.2)) continue;
            const t = hsh(a + 9, b + 2), type = list[Math.min(list.length - 1, Math.floor(t * list.length))];
            G.tree(jx, jz, type, 0.85 + 0.8 * hsh(a + 1, b + 8));
        }
    };
}
