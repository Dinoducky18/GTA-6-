// The world's own pieces of New York (round 21; docs/ADDING-A-CITY.md):
//   landmarks   the builders of the landmark hooks of data/cities/newyork.js (./landmarks.js)
//   style       what the buildings of the map look like here: brownstone and red-brick walk-ups on the side streets,
//               cast-iron lofts and brick warehouses downtown, limestone and brick towers in Midtown with glass among them
//   chunk       the wooden water tanks on the roofs of the mid-height buildings; (round 23) the street fabric of
//               ./fabric.js: stoops, fire escapes up the fronts, sidewalk sheds and scaffolds, subway stairs, steam
// Everything is built with the shared primitives (world/lots.js G), so it is drawn in the same instanced batches.
import { landmarks } from './landmarks.js';
import { fabricChunk, noTreeByDeck } from './fabric.js';

const K = { GENERIC: 0, HOUSE: 1, FLATS: 2, SHOPS: 3, OFFICE: 4, HOTEL: 5, SHED: 6, CIVIC: 7, GARAGE: 8, CHURCH: 9 };
const pick = (list, r) => list[Math.min(list.length - 1, Math.floor(r * list.length))];

function style(kind, dkind, dname, h, area, r, FAC) {
    if (kind === K.GARAGE) return FAC.CONCRETE;
    if (kind === K.CHURCH) return r < 0.6 ? FAC.BRICK_BROWN : FAC.MODERN;
    if (kind === K.SHED) return h > 12 ? FAC.FACTORY : pick([FAC.FACTORY, FAC.BRICK_RED, FAC.METAL_SHED], r);
    switch (dkind) {
        // the Village, Chinatown, the Lower East Side, Brooklyn Heights: brownstones and tenements, a few later blocks
        case 'old': return h > 40 ? pick([FAC.BRICK_BROWN, FAC.MODERN, FAC.CONCRETE], r) : pick([FAC.BRICK_BROWN, FAC.BRICK_BROWN, FAC.BRICK_RED, FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.FACTORY], r);
        // Gramercy, Murray Hill, Hell's Kitchen, Kips Bay: brick flats, brownstone rows, white-brick towers
        case 'blocks': return h > 60 ? pick([FAC.MODERN, FAC.BRICK_BROWN, FAC.CONCRETE, FAC.GLASS_TEAL], r) : h > 24 ? pick([FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.MODERN, FAC.BRICK_RED], r) : pick([FAC.BRICK_BROWN, FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.BRICK_RED, FAC.FACTORY], r);
        // SoHo, Tribeca, Chelsea, the Garment District, DUMBO, Williamsburg: cast-iron lofts and warehouses, glass infill
        case 'midtown': return h > 70 ? pick([FAC.GLASS_BLUE, FAC.MODERN, FAC.GLASS_TEAL, FAC.OFFICE], r) : pick([FAC.FACTORY, FAC.BRICK_RED, FAC.FACTORY, FAC.OFFICE, FAC.BRICK_BROWN, FAC.MODERN], r);
        // Midtown, the Financial District, Hudson Yards, Downtown Brooklyn: stone and brick towers with glass among them
        case 'towers':
            if (h > 150) return pick([FAC.GLASS_BLUE, FAC.GLASS_TEAL, FAC.DARK_GOLD, FAC.GLASS_BLUE, FAC.MODERN], r);
            if (h > 45) return kind === K.HOTEL ? FAC.HOTEL : pick([FAC.OFFICE, FAC.MODERN, FAC.OFFICE, FAC.GLASS_TEAL, FAC.BRICK_BROWN, FAC.CONCRETE, FAC.GLASS_BLUE], r);
            return pick([FAC.OFFICE, FAC.BRICK_BROWN, FAC.MODERN, FAC.BRICK_RED, FAC.FACTORY], r);
        case 'port': return h > 14 ? pick([FAC.FACTORY, FAC.BRICK_RED], r) : pick([FAC.METAL_SHED, FAC.FACTORY], r);
        default: return undefined;
    }
}

// a wooden water tank on its steel stand, on the roofs of buildings 22 to 75 m tall (about one in three, by the building's own number)
function chunk(o) {
    const { G, ch, hsh } = o;
    try { fabricChunk(o); } catch (e) { console.warn('New York street fabric:', e && e.message); }
    for (const b of ch.boxes) {
        if (b.id === undefined || b.lot !== -1) continue;
        const top = b.y0 + b.h, tall = b.h - (b.bury || 0);
        if (tall < 22 || tall > 75 || b.w < 9 || b.d < 9) continue;
        const k = b.id & 0xffff;
        if (hsh(k, 41) > 0.32) continue;
        const c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0), lx = (hsh(k, 42) - 0.5) * b.w * 0.4, lz = (hsh(k, 43) - 0.5) * b.d * 0.4;
        const x = b.x + lx * c + lz * s, z = b.z - lx * s + lz * c;
        for (const [a, d] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) G.cyl(x + a * 1.1, top, z + d * 1.1, 0.09, 2.6, 0x3a3c40, { collide: false, kind: 3 });
        G.cyl(x, top + 2.6, z, 1.75, 3.3, 0x6a4a32, { collide: false, kind: 1 });
        G.cyl(x, top + 5.9, z, 1.95, 0.25, 0x3a2c22, { collide: false });
        G.cyl(x, top + 6.15, z, 1.1, 0.5, 0x3a2c22, { collide: false });
    }
}

// (round 23) no tree under or into a deck (fabric.js)
const noTree = noTreeByDeck;

export default { landmarks, style, chunk, noTree };
