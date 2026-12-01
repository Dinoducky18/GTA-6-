// The HD edition's bigger map (core/edition.js HD): new land south of the Miami quarter, across a
// channel of about 500 m from its south shore. Plain shape and rule, no meshes: world/plan.js asks it
// while it shapes the land and lays the roads, as it asks world/keys/keysplan.js for the Keys. Nothing
// here is used unless HD is true, so Full, Light, lite and Mini are exactly as they were.
//
// What is here (game metres: x east, z south; the Miami quarter ends at z 14022):
//   The city band (z 14 550 .. 16 900), more of Miami, square street grids:
//     Calle Verde          the west: low pastel blocks with shops on every corner (Little Havana-like)
//     Lumen Yards          warehouses and brick blocks, the arts district (Wynwood-like)
//     Banyan Financial     the glass towers of the financial core (Brickell-like)
//     Coquina Grove        the bayside: villas on finger canals, the marina with its piers and slips
//                          (Coconut Grove-like)
//     Palmetto Beach       a barrier island across Coquina Sound: Art Deco hotels on the ocean beach
//                          (the north end of Miami Beach-like), joined to the island by a causeway
//   Suburbs (z 16 900 .. 17 600): Brisa Park, Westwind
//   The countryside (z 17 600 .. 22 500):
//     Sawtooth Field       the regional airport: a 1.8 km runway, taxiway, apron, terminal, tower, hangars
//     Redbank Farms, Sugarloaf Plains   farmland
//     Orange Hollow        a small inland town
//     Tallow Lake          a lake with cabins in the woods
//     Hammock Woods        forest in the south-east
//   Roads: the Sunrise Motorway east-west across it all (to the island on a causeway), the Palmetto
//   Parkway north-south from the bridge to the south coast, and two links to the Miami quarter
//   (plan.js hdLinks): the Banyan Bridge (Brickell's south end to the parkway) and the Sunrise
//   Causeway (South Beach's south end to Palmetto Beach).

import { fbm2, smoothstep, clamp, lerp } from '../../core/rng.js';

// the lattice (plan.js GRID; repeated so this file imports nothing of plan.js)
const GX0 = -6705, GZ0 = -10395, PITCH = 45;
const SEED = 911;

// where HD's land is worked out (the coarse terrain south of this is HD's, not the open sea)
// (z0: the coarse terrain is HD's from 14 240 on: up to z 14 200 the heights are exactly the other editions')
export const HDZ = { z0: 14232, z1: 23000 };
export const HD_GRID_NZ = Math.ceil((HDZ.z1 - GZ0) / PITCH);       // 743 lattice rows (363 without HD)

// The land: the mainland block, the barrier island, the lake.
const MAINLAND = { x: -1100, z: 18550, hx: 5400, hz: 4000, r: 800 };
const ISLAND = { x: 5520, z: 16650, hx: 470, hz: 2150, r: 380 };
export const TALLOW_LAKE = { x: 2650, z: 19850, r: 480 };

const sdRound = (x, z, b) => {
    const qx = Math.abs(x - b.x) - (b.hx - b.r), qz = Math.abs(z - b.z) - (b.hz - b.r);
    const ox = Math.max(qx, 0), oz = Math.max(qz, 0);
    return -(Math.hypot(ox, oz) + Math.min(Math.max(qx, qz), 0) - b.r);     // positive inside
};
export const inHDZone = (x, z) => z > HDZ.z0 && z < HDZ.z1 + 400;

// Metres inland (negative: out at sea). out (optional): [0] the island's own value, [1] the lake's.
export function hdInland(x, z, out) {
    const s = SEED;
    const wx = x + 120 * fbm2(x / 1400, z / 1400, 3, s + 1) + 40 * fbm2(x / 330, z / 330, 3, s + 3);
    const wz = z + 120 * fbm2(x / 1400 + 3.9, z / 1400 - 6.2, 3, s + 2) + 40 * fbm2(x / 330 - 8.4, z / 330 + 2.6, 3, s + 4);
    let main = sdRound(wx, wz, MAINLAND);
    // the bayside curves in between Coquina Grove and the farmland's coast
    main -= 260 * Math.exp(-(((x - 4300) / 700) ** 2 + ((z - 17500) / 900) ** 2));
    const isl = sdRound(x + 35 * fbm2(x / 400, z / 400, 2, s + 5), z + 50 * fbm2(x / 500 + 1.3, z / 500, 2, s + 6), ISLAND);
    const L = TALLOW_LAKE;
    const lake = Math.hypot(x - L.x, (z - L.z) * 1.25) * (1 + 0.16 * fbm2(x / 260, z / 260, 3, s + 7)) - L.r;
    let inland = Math.max(main, isl);
    if (lake < inland) inland = lake;
    if (out) { out[0] = isl; out[1] = lake; }
    return inland;
}

// The districts (appended after the Miami quarter's: plan.js HD_D0 and up).
// county: 0 the city, 1 the suburbs, 2 the country. lat: true where the streets are a square grid.
export const HD_DISTRICTS = [
    { name: 'Calle Verde', seed: [-5000, 15350], w: 1.0, color: '#e08a5a', landmark: 'the domino park', county: 0, kind: 'old', grid: true, look: 'havana' },
    { name: 'Lumen Yards', seed: [-3000, 15250], w: 0.95, color: '#c2609a', landmark: 'the mural walls', county: 0, kind: 'blocks', grid: true, look: 'arts' },
    { name: 'Banyan Financial District', seed: [-1050, 15150], w: 0.85, color: '#3a66b4', landmark: 'the Banyan towers', county: 0, kind: 'towers', grid: true },
    { name: 'Coquina Grove', seed: [1500, 15500], w: 1.0, color: '#5fc4b8', landmark: 'the yacht basin', county: 0, kind: 'marina', grid: true },
    { name: 'Grove Village', seed: [2200, 16450], w: 0.6, color: '#8fc8a0', landmark: 'the bayside market', county: 0, kind: 'villas', grid: true },
    { name: 'Palmetto Beach', seed: [5520, 16650], w: 1.0, color: '#f4c0b0', landmark: 'the beachfront hotels', county: 0, kind: 'deco', grid: true, island: true },
    { name: 'Brisa Park', seed: [-2300, 17250], w: 0.9, color: '#9cc483', landmark: 'the community pool', county: 1, kind: 'suburb', grid: false },
    { name: 'Westwind', seed: [-5300, 16950], w: 0.75, color: '#8fbc7a', landmark: 'the water tower', county: 1, kind: 'suburb', grid: false, dens: 0.7 },
    { name: 'Sawtooth Field', seed: [-4300, 19300], w: 1.25, color: '#d0c49a', landmark: 'the control tower', county: 0, kind: 'airport', grid: false },
    { name: 'Redbank Farms', seed: [-1500, 20600], w: 1.15, color: '#c9a85c', landmark: 'the red barns', county: 2, kind: 'farm', grid: false },
    { name: 'Orange Hollow', seed: [700, 18750], w: 0.4, color: '#c8905e', landmark: 'the packing house', county: 2, kind: 'town', grid: false },
    { name: 'Sugarloaf Plains', seed: [1000, 21600], w: 1.0, color: '#d4bc64', landmark: 'the grain silos', county: 2, kind: 'farm', grid: false },
    { name: 'Tallow Lake', seed: [2650, 19850], w: 0.75, color: '#6f9a5a', landmark: 'the lake cabins', county: 2, kind: 'woods', grid: false },
    { name: 'Hammock Woods', seed: [3400, 21700], w: 0.9, color: '#4f7a48', landmark: 'the ranger tower', county: 2, kind: 'forest', grid: false },
    { name: 'Saltgrass Flats', seed: [-5400, 21700], w: 0.85, color: '#b8b070', landmark: 'the old pumping station', county: 2, kind: 'farm', grid: false },
];
export const HD_KIND_GRID = new Set(['old', 'blocks', 'towers', 'marina', 'villas', 'deco']);

// The district (index into HD_DISTRICTS) at a point of HD's land.
export function hdDistrictAt(x, z, islandInland) {
    if (islandInland > -60) return 5;       // Palmetto Beach is the island alone
    const s = SEED;
    const wx = x + 110 * fbm2(x / 450, z / 450, 2, s + 11), wz = z + 110 * fbm2(x / 450 + 3.3, z / 450 - 8.1, 2, s + 12);
    let best = 0, bd = 1e9;
    for (let k = 0; k < HD_DISTRICTS.length; k++) {
        const d = HD_DISTRICTS[k];
        if (d.island) continue;
        const dist = Math.hypot(wx - d.seed[0], wz - d.seed[1]) / d.w;
        if (dist < bd) { bd = dist; best = k; }
    }
    return best;
}

// How much a point is the city's square grid (0: the country's swaying lattice).
export function hdGridWeight(x, z) { return x > 4700 ? 1 : 1 - smoothstep(16500, 17100, z); }

// The natural height of HD's land and sea at a point (inland: hdInland's value).
export function hdHeight(x, z, inland, lakeV) {
    const s = SEED;
    let h;
    if (inland < 0) {
        const out = -inland;
        if (lakeV !== undefined && lakeV < 0 && lakeV >= inland - 1) {
            // Tallow Lake: a bowl down to 7 m
            h = -0.4 - 6.6 * smoothstep(0, 140, out);
        } else {
            h = -0.08 * out - 12 * smoothstep(120, 500, out);
            h += 1.0 * fbm2(x / 45, z / 45, 3, s + 21) * smoothstep(10, 80, out);
            h = Math.max(h, -30);
        }
    } else {
        h = 2.2 * smoothstep(0, 14, inland) + 0.006 * Math.min(Math.max(inland - 14, 0), 450);
        const inl = smoothstep(40, 260, inland);
        h += 0.8 * fbm2(x / 190, z / 190, 3, s + 22) * inl;
        // the country rolls; the city is flat
        const country = smoothstep(16800, 17800, z);
        h += (2.5 + 6 * (0.5 + 0.5 * fbm2(x / 820, z / 820, 3, s + 23))) * country * inl;
        // a low wooded ridge in the south-east, round the lake
        const ridge = Math.exp(-(((x - 3200) / 1500) ** 2 + ((z - 20900) / 1300) ** 2));
        h += 16 * ridge * inl * (0.6 + 0.4 * fbm2(x / 400, z / 400, 3, s + 24));
    }
    return h;
}

// Highways of HD: lattice lines over part of their length (i0..i1 or j0..j1, lattice indices).
//   Sunrise Motorway   east-west across the region at z 16 965, over Coquina Sound to the island
//   Palmetto Parkway   north-south from the Banyan Bridge to the south coast at x -1755
export const HD_HIGHWAYS = [
    { name: 'Sunrise Motorway', ew: true, idx: Math.round((16965 - GZ0) / PITCH), i0: 0, i1: 299 },
    { name: 'Palmetto Parkway', ew: false, idx: Math.round((-1755 - GX0) / PITCH), j0: Math.floor((HDZ.z0 - GZ0) / PITCH), j1: HD_GRID_NZ },
];
export function hdHwy(eastWest, idx, along) {
    for (const h of HD_HIGHWAYS) {
        if (h.ew !== eastWest || h.idx !== idx) continue;
        if (eastWest ? along >= h.i0 && along < h.i1 : along >= h.j0 && along < h.j1) return h;
    }
    return null;
}

// The airport: a field round Sawtooth Field's seed, the runway east-west on the lattice row midway
// between two main roads (every 16th line), as plan.js does for Meridian International.
export const HD_AIRPORT = (() => {
    const s = HD_DISTRICTS[8].seed;
    const j = Math.round((s[1] - GZ0) / PITCH), jl = j - ((j - 4) % 16 + 16) % 16;
    const z = GZ0 + (jl + 8) * PITCH;
    return { x: s[0], z, a: 1100, b: 300, len: 1800, w: 50, jMain: [jl, jl + 16], name: 'Sawtooth Field', sign: 'TERMINAL' };
})();

// The links to the Miami quarter (plan.js hdLinks): from a Miami street near `from` with no road on
// the side facing the new land, to the new land's lattice street near `to`.
export const HD_LINKS = [
    { name: 'Banyan Bridge', from: [-1755, 14000], to: [-1755, 14600], toLine: 'Palmetto Parkway' },
    { name: 'Sunrise Causeway', from: [4780, 11900], to: [5520, 14600], island: true },
];

// The places of the new land that other parts of the game build on (markers and hooks only: the
// activities themselves are another piece of work, see world/hd/hdsites.js).
export const HD_PLACES = {
    marina: { x: 3500, z: 15900 },       // the yacht basin's piers (Coquina Grove's coast is found from here)
    lake: TALLOW_LAKE,
    town: HD_DISTRICTS[10].seed,
};

void clamp; void lerp;
