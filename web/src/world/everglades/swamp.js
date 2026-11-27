// The Everglades: the swamp in the south and east of Cedar Fork County. Everything here is
// plain geometry from the plan's seed (no three.js), so plan.js can ask it while the land
// is worked out and the rest of the game (lots, animals, activities, the water) can ask it
// afterwards:
//
//   swampMask(x, z, plan)   0..1: how much a spot is swamp (1 inside, 0 on the farmland;
//                           a soft edge of about 250 m)
//   marshHeight(x, z)       the ground of the swamp: sawgrass prairie a hand's breadth under
//                           the water, sloughs and lakes deeper, hammocks (islands of trees)
//                           and mud banks just out of it, cypress domes as round hollows,
//                           and at the coast the mangrove flats with their creeks
//   domeAt(x, z)            the cypress dome a spot is in, or null: { x, z, r, k }
//   hammockAt(x, z)         how far a spot is into a hammock (0 none .. 1 its middle)
//   sloughAt(x, z)          how far into a slough or lake (0 .. 1)
//   US41                    the Tamiami Trail: a straight highway from the farmland south
//                           across the marsh to Route 9, a canal along its west side
//   LEVEES                  levee roads (dirt, on an embankment) with a canal beside
//
// The real Everglades is a river of grass: a sheet of water a few centimetres deep moving
// south through sawgrass, with tree islands, cypress strands and domes, sloughs, and the
// mangroves where it meets the sea. The roads across it stand on embankments of the rock
// dug out for the canals beside them (the Tamiami Trail and its canal, the levees).

import { fbm2, noise2, hash2, smoothstep, clamp, lerp } from '../../core/rng.js';

export const SWAMP = {
    // the region (its edges are worked out from these with noise): south of zN, east of the
    // city, away from the quarry's hill; and a strip of mangrove coast up the east shore
    zN: -5250, coastX: 5420, coastZ0: -6950, quarry: { x: 5500, z: -4500, r: 600 }, town: { x: 3915, z: -5320, r: 720 },
    water: 0,               // the water of the swamp is the sea's level (it drains to it)
};
// lattice lines (GRID: x = -6705 + 45 i, z = -10395 + 45 j)
export const US41 = { name: 'US-41', ew: false, idx: 256, j0: 100, j1: 196, canal: -1 };      // x 4815, z -5895 .. -1575 (Route 9)
export const LEVEES = { ew: [132, 164], ns: [244, 268] };
export const isLevee = (eastWest, idx) => (eastWest ? LEVEES.ew.includes(idx) : LEVEES.ns.includes(idx));

// The city's own edge, as plan.js works it out (cityDepth), passed in so this file needs no plan.
export function swampMask(x, z, cityDepth) {
    if (x < 3000 || z < -7300 || z > 600) return 0;
    const s = 1;
    const wz = z + 170 * fbm2(x / 900, z / 900, 2, s + 501);
    const wx = x + 170 * fbm2(x / 900 + 4.4, z / 900 - 2.2, 2, s + 502);
    // south of the farmland
    let m = smoothstep(SWAMP.zN - 160, SWAMP.zN + 160, wz);
    // and the mangrove coast up the east shore
    const coast = smoothstep(SWAMP.coastX - 120, SWAMP.coastX + 120, wx) * smoothstep(SWAMP.coastZ0 - 150, SWAMP.coastZ0 + 150, wz);
    m = Math.max(m, coast);
    // not on the quarry's hill
    const q = SWAMP.quarry, dq = Math.hypot(x - q.x, z - q.z);
    m *= smoothstep(q.r - 120, q.r + 160, dq);
    // nor in the town of Cedar Fork
    const t = SWAMP.town;
    m *= smoothstep(t.r - 150, t.r + 150, Math.hypot(x - t.x, z - t.z));
    // not in the city
    if (cityDepth !== undefined) m *= smoothstep(60, -40, cityDepth);
    return m;
}

// ------------------------------------------------------------ features
export function sloughAt(x, z) {
    // sloughs: long channels, mostly running north to south, where a ridged noise is high
    const r = sloughR(x, z);
    const slough = smoothstep(0.86, 0.93, r);
    // lakes: open water in a few big blobs
    const lake = smoothstep(0.5, 0.6, fbm2(x / 520, z / 520, 2, 613));
    return Math.max(slough, lake);
}
const sloughR = (x, z) => 1 - Math.abs(fbm2((x + 420 * fbm2(z / 1300, x / 1300, 2, 612)) / 1100, z / 2600, 3, 611));
export function bankAt(x, z) {
    const r = sloughR(x, z);
    return smoothstep(0.8, 0.85, r) * (1 - smoothstep(0.86, 0.9, r));
}
export function hammockAt(x, z) {
    const h = fbm2(x / 190, z / 260, 3, 617) + 0.25 * noise2(x / 60, z / 60, 619);
    return smoothstep(0.3, 0.44, h);
}
// cypress domes: one at most in each cell of 230 m, a round hollow of tall cypress
const DOME = 230;
export function domeAt(x, z, cypressy = 0.5) {
    const ci = Math.floor(x / DOME), cj = Math.floor(z / DOME);
    let best = null;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const i = ci + a, j = cj + b;
        if (hash2(i, j, 631) > 0.25 + 0.5 * cypressy) continue;
        const cx = (i + 0.2 + 0.6 * hash2(i, j, 632)) * DOME, cz = (j + 0.2 + 0.6 * hash2(i, j, 633)) * DOME;
        const r = 32 + 34 * hash2(i, j, 634);
        const d = Math.hypot(x - cx, z - cz);
        if (d < r && (!best || d / r < best.k)) best = { x: cx, z: cz, r, k: d / r };
    }
    return best;
}

// The ground of the swamp (metres; the water stands at 0). coast: metres from the sea.
export function marshHeight(x, z, coast = 1e4, cypressy = 0.4) {
    // sawgrass prairie: 4 to 20 cm under the water, patchy
    let h = -0.11 + 0.07 * fbm2(x / 85, z / 85, 3, 601);
    // mud banks along the sloughs, just out of the water
    h = lerp(h, 0.12 + 0.06 * noise2(x / 30, z / 30, 603), bankAt(x, z) * 0.8);
    // sloughs and lakes
    const sl = sloughAt(x, z);
    const deep = -0.85 - 0.9 * smoothstep(0.5, 0.75, fbm2(x / 520, z / 520, 2, 613));
    h = lerp(h, deep, sl);
    // cypress domes: a round hollow
    const d = domeAt(x, z, cypressy);
    if (d) h = lerp(h, -0.45, smoothstep(1, 0.55, d.k) * (1 - sl));
    // hammocks: islands of hardwood, a metre out of the water
    const hm = hammockAt(x, z) * (1 - sl) * (d ? smoothstep(0.9, 1.2, d.k) : 1);
    h = lerp(h, 0.95 + 0.35 * fbm2(x / 40, z / 40, 2, 605), hm);
    // offshore: shallow flats with mangrove keys (islands) on them, out to about 400 m
    if (coast < 0) {
        const key = smoothstep(0.3, 0.42, fbm2(x / 170, z / 170, 3, 621) + 0.25 * smoothstep(-150, 0, coast));
        const flat = -0.75 - 0.35 * fbm2(x / 90, z / 90, 2, 623) - 0.8 * smoothstep(-250, -420, coast);
        return lerp(flat, 0.12 + 0.2 * noise2(x / 25, z / 25, 625), key);
    }
    // the coast: mangrove flats a little above and below the water, cut by creeks
    const c = smoothstep(420, 120, coast);
    if (c > 0) {
        const creek = smoothstep(0.88, 0.95, 1 - Math.abs(fbm2(x / 240, z / 240, 3, 607)));
        const flat = 0.05 + 0.2 * fbm2(x / 50, z / 50, 2, 609);
        h = lerp(h, lerp(flat, -1.4, creek), c);
    }
    return h;
}

// The canal beside a road: offset (metres, + is east of a north-south road, south of an
// east-west one) and half width.
export const CANAL = { off: -34, hw: 9, bed: -2.6 };

// ------------------------------------------------------------ the places
// One-off places of the swamp, each found by rule (lots.js place(): the nearest lot of
// the right kind with a road along it) near where it belongs. dx, dz from the seed of
// the district of that kind.
export const SWAMP_PLACES = [
    { name: 'airboatdock', kind: 'glades', at: 'us41', t: 0.62, label: 'Airboat Rides' },
    { name: 'gatorpark', kind: 'glades', at: 'us41', t: 0.38, label: 'Gator Park' },
    { name: 'visitor', kind: 'glades', at: 'us41', t: 0.18, label: 'Visitor Center' },
    { name: 'tradingpost', kind: 'cypress', at: 'seed', dx: 0, dz: 300, label: 'Trading Post' },
    { name: 'village', kind: 'glades', at: 'us41', t: 0.85, label: 'Craft Village' },
    { name: 'fishcamp', kind: 'mangrove', at: 'seed', dx: 0, dz: -300, label: 'Fish Camp' },
    { name: 'fishcamp2', kind: 'glades', at: 'seed', dx: 500, dz: -600, label: 'Fish Camp' },
    { name: 'boardwalk', kind: 'cypress', at: 'seed', dx: 0, dz: -200, label: 'Cypress Boardwalk' },
    { name: 'themepark', kind: 'glades', at: 'seed', dx: -500, dz: 700, label: 'Swamp Kingdom (closed)' },
    { name: 'druglab', kind: 'cypress', at: 'deep', dx: 300, dz: 0, label: null },
    { name: 'smugstrip', kind: 'glades', at: 'deep', dx: 600, dz: -900, label: null },
];
