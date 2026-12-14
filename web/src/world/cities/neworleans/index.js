// The world's own pieces of New Orleans (round 30; docs/ADDING-A-CITY.md):
//   landmarks   the builders of the landmark hooks of data/cities/neworleans.js (./landmarks.js: the places people know)
//   style       what the buildings of the map look like here: pastel stucco and old brick with shutters in the French
//               Quarter and the Marigny, weatherboard shotgun houses in bright paint in the neighbourhoods, white villas
//               and brick in the Garden District and Uptown, brick warehouses by the wharves and in the Warehouse
//               District, a few towers of glass and stone in the business district
//   chunk       the canopy: live oaks over the avenues and the yards, magnolias, a palm here and there, bald cypress by
//               the water; the street fabric of ./fabric.js: iron balconies and galleries on the old quarter's houses,
//               the tombs of the cemeteries
// Everything is built with the shared primitives (world/lots.js G), so it is drawn in the same instanced batches.
import { DISTRICTS } from '../../plan.js';
import { LC } from '../../miami/region.js';
import { CITY_DEF } from '../../../data/cities/index.js';
import { landmarks } from './landmarks.js';
import { balconyChunk, tombChunk } from './fabric.js';

const K = { GENERIC: 0, HOUSE: 1, FLATS: 2, SHOPS: 3, OFFICE: 4, HOTEL: 5, SHED: 6, CIVIC: 7, GARAGE: 8, CHURCH: 9 };
const pick = (list, r) => list[Math.min(list.length - 1, Math.floor(r * list.length))];

function style(kind, dkind, dname, h, area, r, FAC) {
    if (kind === K.GARAGE) return FAC.CONCRETE;
    if (kind === K.CHURCH) return r < 0.5 ? FAC.STUCCO : r < 0.8 ? FAC.BRICK_RED : FAC.MODERN;
    if (kind === K.SHED) return dkind === 'foundry' || h > 12 ? FAC.FACTORY : FAC.METAL_SHED;
    // the old quarter: stucco in pastel, old brick, the balconied hotel fronts, now and then a deco front
    if (dname === 'French Quarter' || dname === 'Faubourg Marigny') {
        if (h > 24) return pick([FAC.HOTEL, FAC.BRICK_BROWN, FAC.STUCCO], r);
        return pick([FAC.STUCCO, FAC.STUCCO, FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.HOTEL, FAC.STUCCO, FAC.DECO, FAC.BRICK_RED], r);
    }
    const small = kind === K.HOUSE || (h < 8.5 && area < 330);
    // the shotgun houses and the raised cottages: weatherboard in every colour, a stucco one now and then
    if (small && dkind !== 'towers') return dkind === 'villas' ? pick([FAC.HOUSE, FAC.HOUSE, FAC.WOOD, FAC.HOUSE_BRICK, FAC.STUCCO], r) : pick([FAC.HOUSE, FAC.HOUSE, FAC.RANCH, FAC.WOOD, FAC.HOUSE, FAC.STUCCO], r);
    switch (dkind) {
        case 'foundry': return h > 40 ? pick([FAC.MODERN, FAC.GLASS_TEAL, FAC.HOTEL], r) : pick([FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.FACTORY, FAC.BRICK_RED, FAC.CONCRETE], r);
        case 'industry': case 'port': return h > 16 ? pick([FAC.FACTORY, FAC.CONCRETE], r) : pick([FAC.METAL_SHED, FAC.METAL_SHED, FAC.FACTORY, FAC.BRICK_RED], r);
        case 'old': return h > 24 ? pick([FAC.HOTEL, FAC.BRICK_BROWN, FAC.MODERN], r) : pick([FAC.STUCCO, FAC.BRICK_RED, FAC.HOUSE, FAC.BRICK_BROWN, FAC.STRIP_MALL], r);
        case 'villas': return h > 20 ? pick([FAC.HOTEL, FAC.BRICK_RED, FAC.MODERN], r) : pick([FAC.HOUSE, FAC.STUCCO, FAC.HOUSE_BRICK, FAC.MODERN], r);
        case 'blocks': return h > 24 ? pick([FAC.MODERN, FAC.CONCRETE, FAC.HOTEL], r) : kind === K.SHOPS ? pick([FAC.STRIP_MALL, FAC.BRICK_RED, FAC.STUCCO], r) : pick([FAC.HOUSE, FAC.STUCCO, FAC.BRICK_RED, FAC.HOUSE_BRICK], r);
        case 'civic': return h > 30 ? pick([FAC.MODERN, FAC.OFFICE, FAC.GLASS_BLUE], r) : pick([FAC.MODERN, FAC.BRICK_RED, FAC.STUCCO, FAC.CONCRETE], r);
        case 'towers': case 'midtown':
            if (h > 60) return pick([FAC.GLASS_BLUE, FAC.OFFICE, FAC.GLASS_TEAL, FAC.DARK_GOLD, FAC.OFFICE, FAC.MODERN], r);
            if (h > 20) return kind === K.HOTEL ? FAC.HOTEL : pick([FAC.OFFICE, FAC.BRICK_BROWN, FAC.MODERN, FAC.CONCRETE, FAC.HOTEL, FAC.GLASS_TEAL], r);
            return pick([FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.STUCCO, FAC.MODERN, FAC.STRIP_MALL], r);
        default: return undefined;
    }
}

// how thick the trees stand on open ground of each kind of district (a tree per 14 m cell that is free)
const CANOPY = { villas: 0.6, blocks: 0.3, old: 0.16, civic: 0.34, midtown: 0.1, towers: 0.05, foundry: 0.05, industry: 0.06, port: 0.03 };
function chunk(o) {
    const { G, M, ch, offRoad, hsh } = o;
    // the street fabric first: the balconies (marks on the buildings for the kit) and the tombs (they take their ground,
    // so no tree grows inside one)
    try { balconyChunk(o); } catch (e) { console.warn('New Orleans balconies:', e && e.message); }
    try { tombChunk(o); } catch (e) { console.warn('New Orleans tombs:', e && e.message); }
    const step = 14, k = (CITY_DEF.biome && CITY_DEF.biome.canopy) ?? 0.5, T = G.TREE;
    for (let zz = ch.z0 + step / 2; zz < ch.z0 + ch.size; zz += step) for (let xx = ch.x0 + step / 2; xx < ch.x0 + ch.size; xx += step) {
        const cl = M.classAt(xx, zz); if (cl === 255 || cl === LC.SPORT || cl === LC.PAVED) continue;
        const a = Math.round(xx * 5 + 23117), b = Math.round(zz * 7 + 911);
        const hk = hsh(a, b);
        const dId = G.plan.district(xx, zz), ds = dId === 255 ? null : DISTRICTS[dId];
        let p = (ds && CANOPY[ds.kind]) || 0.1;
        if (cl === LC.PARK || cl === LC.GOLF) p = 0.36; else if (cl === LC.CEMETERY) p = 0.1; else if (cl === LC.WOOD) p = 0.5; else if (cl === LC.PORT) p = 0.02;
        if (hk > p * 2 * k) continue;
        const jx = xx + (hsh(a + 3, b) - 0.5) * step * 0.85, jz = zz + (hsh(a, b + 5) - 0.5) * step * 0.85;
        if (G.isOcc(jx, jz) || !offRoad(jx, jz, 2.2)) continue;
        const t = hsh(a + 9, b + 2);
        // by the water (the levee, the lagoons, the bayou): bald cypress; elsewhere live oaks first, then magnolias and
        // crape myrtles, a palm in the yards now and then
        const wet = G.plan.heightAt(jx + 18, jz) < 0 || G.plan.heightAt(jx - 18, jz) < 0 || G.plan.heightAt(jx, jz + 18) < 0 || G.plan.heightAt(jx, jz - 18) < 0;
        const type = wet ? (t < 0.7 ? T.BALDCYPRESS : T.LIVEOAK) : t < 0.58 ? T.LIVEOAK : t < 0.84 ? T.BROAD : T.SABAL;
        G.tree(jx, jz, type, (type === T.LIVEOAK ? 1.0 : 0.85) + 0.75 * hsh(a + 1, b + 8));
    }
}

export default {
    landmarks,
    style,
    chunk,
};
