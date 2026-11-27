// The Florida Keys: a chain of low islands south of the map, over turquoise shallows,
// joined by long two-lane bridges on piers that carry US-1, the Overseas Highway.
//
// Everything here is shape and rule, no meshes (plan.js asks it while it shapes the land
// and lays the roads; world/keys/bridges.js and world/districts/keys.js build on it).
//
// The scale: the real road from the mainland to Key West is about 180 km; here it is
// about 15 km of US-1 (roughly one tenth), with the islands' own streets about 30 km of
// road in all. The order and the character of the real chain are kept:
//
//   US-1 leaves the mainland where Route 27 reaches the south coast of Cedar Fork County
//   and runs south along that lattice line (the "Upper Keys"):
//     a bridge (400 m)       Key Largo (2.2 km, the state park on its ocean side, the reef
//     offshore)              a bridge (250 m)     Islamorada (marinas, sport fishing, the
//                            stilt houses in the flats)
//   at Islamorada's south end the road turns west along one lattice row (the "Middle and
//   Lower Keys"):
//     a bridge (1 km)        Marathon (2 km: marinas, motels, the seaplane base)
//     the Seven Mile Bridge (3.3 km, with its hump over the navigation channel and the old
//     broken bridge beside it on the bay side, Pigeon Key under the old one)
//     Big Pine Key (1.2 km, pine woods, the widest key)   a bridge with a small key on it
//     Key West (1.6 x 1.1 km: the old town grid, Duval Street, the harbour, the airport)
//
// Coordinates: x east, z south (the land of the counties is at negative z, the old
// island round z = 0); the chain lies south-east and south of the old island.

import { fbm2, noise2, smoothstep, clamp, lerp } from '../../core/rng.js';

// the lattice (the same numbers as plan.js GRID; repeated so this file imports nothing of plan.js)
const GX0 = -6705, GZ0 = -10395, PITCH = 45;
export const KEYS = {
    I_NS: 236,                  // Route 27's lattice line: US-1 south from the mainland
    J_EW: 332,                  // the row US-1 follows west to Key West
    X_NS: GX0 + 236 * PITCH,    // 3915
    Z_EW: GZ0 + 332 * PITCH,    // 4545
    // where the Keys' rules apply at all (outside: nothing changes)
    zone: { x0: -6900, x1: 6200, z0: -800, z1: 6200 },
    J_START: Math.floor((-700 - GZ0) / PITCH),      // US-1's first bridge lattice row (the coast is near z -250)
    I_END: 6,                                        // Key West's last lattice line in the west
    DECK: 6.5,                                       // a bridge's deck over the sea (m)
};
const { X_NS, Z_EW } = KEYS;
const SEED = 301;

// ---------------------------------------------------------------- the road's centre line
// The lattice sways a little along both legs of US-1 (a gentle curve, as the real road
// has); Key West's grid is square. The lattice points of plan.js take these offsets.
// (each a function of one coordinate: worked out once on 8 m steps and read back interpolated)
const SW_STEP = 8, SW_Z0 = -1200, SW_X0 = -7200, SW_N = 1800;
const SW_NS = new Float32Array(SW_N + 2), SW_EW = new Float32Array(SW_N + 2);
for (let k = 0; k <= SW_N + 1; k++) {
    const z = SW_Z0 + k * SW_STEP, x = SW_X0 + k * SW_STEP;
    SW_NS[k] = 34 * fbm2(z / 1100, 3.7, 2, SEED);
    SW_EW[k] = 30 * fbm2(x / 1100, 8.1, 2, SEED + 1) * smoothstep(-4750, -4350, x);
}
const table = (T, v) => { const f = clamp(v, 0, SW_N) , i = Math.min(Math.floor(f), SW_N), u = f - i; return T[i] + (T[i + 1] - T[i]) * u; };
export function swayNS(z) { return table(SW_NS, (z - SW_Z0) / SW_STEP); }
export function swayEW(x) { return table(SW_EW, (x - SW_X0) / SW_STEP); }
// The offset of a lattice point (x, z on the square lattice) in the Keys; null outside them.
export function keysSway(x, z) {
    if (z < KEYS.zone.z0 + 100 || z > KEYS.zone.z1 || x < KEYS.zone.x0 || x > KEYS.zone.x1) return null;
    const wNS = smoothstep(1400, 800, Math.abs(x - X_NS)) * smoothstep(Z_EW + 900, Z_EW + 300, z);
    const wEW = smoothstep(1300, 700, Math.abs(z - Z_EW)) * smoothstep(X_NS + 900, X_NS + 300, x);
    const w = Math.max(wNS, wEW);
    if (w <= 0) return null;
    // (where only one leg pulls, the other offset is its own: nothing)
    return [wNS > 0 ? swayNS(z) * wNS / w : 0, wEW > 0 ? swayEW(x) * wEW / w : 0, w];
}
// How much of the Keys' sway a lattice point takes (blended with the mainland's at the coast).
export function keysSwayWeight(x, z) {
    if (z < KEYS.zone.z0 + 100 || x < KEYS.zone.x0 || x > KEYS.zone.x1) return 0;
    return smoothstep(-700, -200, z);
}
export const centreX = (z) => X_NS + swayNS(z);
export const centreZ = (x) => Z_EW + swayEW(x);

// ---------------------------------------------------------------- the islands
// Each island lies along one leg of US-1: s is the distance along the leg (z on the north-
// south leg, x on the east-west one), and its width either side of the road is given at
// evenly spaced points from s0 to s1 (bay: west of the north-south leg, north of the east-
// west one; sea: the ocean side). A blob is a small key away from the road.
// `district` is the index in KEY_DISTRICTS.
export const KEY_DISTRICTS = [
    { name: 'Key Largo', seed: [X_NS, 1350], color: '#5fbf9a', landmark: 'the state park', kind: 'key' },
    { name: 'Islamorada', seed: [X_NS, 3600], color: '#67c7b2', landmark: 'the sport fishing piers', kind: 'key' },
    { name: 'Marathon', seed: [1250, Z_EW], color: '#73b9c9', landmark: 'the seaplane base', kind: 'key' },
    { name: 'Big Pine Key', seed: [-3700, Z_EW - 150], color: '#5d9f6a', landmark: 'the pine woods', kind: 'key' },
    { name: 'Key West', seed: [-5700, Z_EW], color: '#f2a27a', landmark: 'the Southernmost Point', kind: 'keytown' },
];
export const KD = { KEY_LARGO: 0, ISLAMORADA: 1, MARATHON: 2, BIG_PINE: 3, KEY_WEST: 4 };
export const ISLANDS = [
    { name: 'Key Largo', d: 0, leg: 'ns', s0: 220, s1: 2470, bay: [120, 230, 300, 280, 210, 150, 110], sea: [110, 170, 230, 250, 190, 150, 100] },
    { name: 'Islamorada', d: 1, leg: 'ns', s0: 2700, s1: 4760, bay: [90, 140, 190, 170, 160, 200, 220], sea: [100, 150, 210, 190, 170, 180, 210] },
    { name: 'Islamorada', d: 1, leg: 'ew', s0: 3240, s1: 4120, bay: [120, 170, 210, 210], sea: [110, 160, 200, 200] },
    { name: 'Marathon', d: 2, leg: 'ew', s0: 230, s1: 2330, bay: [110, 200, 300, 330, 280, 190, 120], sea: [100, 160, 210, 220, 200, 150, 100] },
    { name: 'Big Pine Key', d: 3, leg: 'ew', s0: -4320, s1: -3080, bay: [260, 560, 700, 620, 360], sea: [130, 190, 220, 190, 120] },
    { name: 'Little Torch Key', d: 3, leg: 'ew', s0: -4720, s1: -4540, bay: [70, 110, 80], sea: [60, 90, 70] },
    { name: 'Key West', d: 4, leg: 'ew', s0: -6480, s1: -4880, bay: [240, 430, 500, 500, 470, 340], sea: [220, 400, 460, 460, 420, 280] },
];
// Small keys off the road: Pigeon Key under the old Seven Mile Bridge, mangrove islets in
// the bay and a sandy cay on the ocean side.
export const BLOBS = [
    { name: 'Pigeon Key', d: 2, x: -900, z: Z_EW - 78, r: 46 },
    { name: 'Mangrove islet', d: 0, x: X_NS - 760, z: 900, r: 70 },
    { name: 'Mangrove islet', d: 0, x: X_NS - 620, z: 1900, r: 55 },
    { name: 'Mangrove islet', d: 1, x: X_NS - 560, z: 3150, r: 60 },
    { name: 'Mangrove islet', d: 2, x: 1500, z: Z_EW - 720, r: 75 },
    { name: 'Mangrove islet', d: 2, x: 600, z: Z_EW - 640, r: 50 },
    { name: 'Mangrove islet', d: 3, x: -2600, z: Z_EW - 600, r: 65 },
    { name: 'Mangrove islet', d: 3, x: -4500, z: Z_EW - 820, r: 90 },
    { name: 'Mangrove islet', d: 4, x: -5300, z: Z_EW - 900, r: 60 },
    { name: 'Sand cay', d: 4, x: -6100, z: Z_EW + 900, r: 40 },
];
// The bridges of US-1 (s along the leg) and the channels of deep water under them.
export const BRIDGES = [
    { name: 'Jewfish Creek Bridge', leg: 'ns', s0: -330, s1: 230 },
    { name: 'Snake Creek Bridge', leg: 'ns', s0: 2460, s1: 2710 },
    { name: 'Long Key Bridge', leg: 'ew', s0: 2320, s1: 3250 },
    { name: 'Seven Mile Bridge', leg: 'ew', s0: -3090, s1: 240, hump: { s: -1350, h: 9.5, w: 420 }, old: { gap: [-1700, -1560] } },
    { name: 'Bahia Honda Bridge', leg: 'ew', s0: -4550, s1: -4310 },
    { name: 'Cow Key Bridge', leg: 'ew', s0: -4890, s1: -4710 },
];
export const OLD_BRIDGE_OFFSET = -78;    // the old Seven Mile Bridge: 78 m on the bay side (north)

// The width of an island at s (interpolated between its points, rounded at the ends).
function profile(arr, t) {
    const f = clamp(t, 0, 1) * (arr.length - 1), i = Math.min(Math.floor(f), arr.length - 2), u = f - i;
    const s = u * u * (3 - 2 * u);
    return arr[i] + (arr[i + 1] - arr[i]) * s;
}

// Metres inside the Keys' land (negative: out in the water), with the nearest island's
// district (out[0]) and how far off the road's line the point is, signed (out[1]: +
// on the ocean side). Cheap far away: one comparison per island.
const _tmp = [0, 0];
export function keysInland(x, z, out = _tmp) {
    let best = -1e4, bd = -1;
    for (let k = 0; k < ISLANDS.length; k++) {
        const I = ISLANDS[k];
        let s, lat;
        if (I.leg === 'ns') { if (z < I.s0 - 900 || z > I.s1 + 900 || Math.abs(x - X_NS) > 1700) continue; s = z; lat = x - centreX(z); }
        else { if (x < I.s0 - 900 || x > I.s1 + 900 || Math.abs(z - Z_EW) > 1700) continue; s = x; lat = z - centreZ(x); }
        const len = I.s1 - I.s0, t = (s - I.s0) / len;
        const side = lat >= 0 ? I.sea : I.bay;
        // rounded ends: the width falls away over the last 25 % of the length
        const end = Math.min(t, 1 - t) * len;
        const hw = profile(side, t);
        const ragged = 14 * fbm2(x / 70, z / 70, 3, SEED + 7) + 10 * noise2(x / 23, z / 23, SEED + 8);
        let v = hw - Math.abs(lat) + ragged;
        // the tips
        v = Math.min(v, end + ragged * 0.6);
        if (v > best) { best = v; bd = I.d; }
    }
    for (let k = 0; k < BLOBS.length; k++) {
        const b = BLOBS[k];
        const dx = x - b.x, dz = z - b.z;
        if (Math.abs(dx) > b.r + 900 || Math.abs(dz) > b.r + 900) continue;
        const v = b.r - Math.sqrt(dx * dx + dz * dz) + 9 * fbm2(x / 30, z / 30, 2, SEED + 9);
        if (v > best) { best = v; bd = b.d; }
    }
    out[0] = bd;
    out[1] = 0;
    return best;
}

// Which side of the chain (+1 ocean, -1 bay) and how far from the road's line, roughly:
// the distance to the nearer leg.
export function keysLateral(x, z) {
    // north-south leg (only north of the turn)
    const dNS = z < Z_EW ? Math.abs(x - centreX(z)) : Math.hypot(x - X_NS, z - Z_EW);
    const dEW = x < X_NS ? Math.abs(z - centreZ(x)) : Math.hypot(x - X_NS, z - Z_EW);
    if (dNS < dEW) return { d: dNS, side: x > centreX(z) ? 1 : -1, leg: 'ns' };
    return { d: dEW, side: z > centreZ(x) ? 1 : -1, leg: 'ew' };
}
// Is (x, z) in the Keys' part of the map at all (and its weight: 1 near the chain, fading out)?
export function inKeysZone(x, z) {
    const Z = KEYS.zone;
    return x > Z.x0 && x < Z.x1 && z > Z.z0 && z < Z.z1;
}
export function keysWeight(x, z) {
    if (!inKeysZone(x, z)) return 0;
    const L = keysLateral(x, z);
    // (the ocean side out past the reef; the bay side less far: the old island's east coast
    // is under 2 km from Key Largo's road, and its sea is left as it was)
    return (L.side > 0 ? smoothstep(2000, 1400, L.d) : smoothstep(1300, 800, L.d)) * smoothstep(-700, -100, z);
}

// The sea floor in the Keys (metres, negative): white sand flats a metre or two deep round
// the islands and sandbars on the bay side, channels of deep blue water under the bridges,
// the reef 650-850 m out on the ocean side in patches near the surface, and beyond it the
// drop to deep water.
export function keysSeabed(x, z, out) {
    const L = keysLateral(x, z);
    const near = clamp(out, 0, 2000);
    // (the flats a metre and a half to three deep: shallower and the sea's foam bands, which
    // follow the depth, would cover them)
    let h = lerp(-0.3, -1.7, smoothstep(0, 45, near)) - 1.5 * smoothstep(45, 520, near);
    // sandbars and tidal ripples in the flats
    const bar = 1 - Math.abs(fbm2(x / 260, z / 260, 3, SEED + 11));
    h += 1.0 * smoothstep(0.72, 0.95, bar) * smoothstep(60, 220, near);
    h += 0.25 * noise2(x / 40, z / 40, SEED + 12);
    if (L.side > 0) {
        // the ocean side: a gentle slope out to the reef, the reef itself, then deep water
        h -= 2.2 * smoothstep(250, 650, L.d);
        const reef = reefAt(x, z, L);
        if (reef > 0) h = lerp(h, -1.75 - 0.6 * fbm2(x / 12, z / 12, 2, SEED + 13), reef);     // (below the depth the sea's foam bands reach)
        h = lerp(h, -26, smoothstep(880, 1250, L.d));
    } else {
        h -= 0.8 * smoothstep(500, 1400, L.d);
    }
    // channels under the bridges: 7 m deep, 110 m wide, across the road's line
    const ch = channelAt(x, z);
    if (ch > 0) h = lerp(h, -7.5, ch);
    return h;
}
// 0..1: how much of a coral patch is here (the reef band on the ocean side).
export function reefAt(x, z, L = keysLateral(x, z)) {
    if (L.side <= 0 || L.d < 560 || L.d > 940) return 0;
    const band = smoothstep(560, 660, L.d) * smoothstep(940, 840, L.d);
    const n = fbm2(x / 55, z / 55, 3, SEED + 14) + 0.35 * noise2(x / 17, z / 17, SEED + 15);
    return band * smoothstep(0.05, 0.3, n);
}
// The deep channels: under every bridge, one in each 400 m or so of its length.
export function channelAt(x, z) {
    let best = 0;
    for (const B of BRIDGES) {
        let s, lat;
        if (B.leg === 'ns') { if (z < B.s0 - 60 || z > B.s1 + 60 || Math.abs(x - X_NS) > 1200) continue; s = z; lat = x - centreX(z); }
        else { if (x < B.s0 - 60 || x > B.s1 + 60 || Math.abs(z - Z_EW) > 1200) continue; s = x; lat = z - centreZ(x); }
        const len = B.s1 - B.s0, n = Math.max(1, Math.round(len / 420));
        for (let k = 0; k < n; k++) {
            const c = B.s0 + len * (k + 0.5) / n;
            const across = Math.abs(s - c);
            const w = 55 + 18 * fbm2(lat / 160, c / 100, 2, SEED + 16);
            const v = smoothstep(w + 25, w - 15, across) * smoothstep(1100, 700, Math.abs(lat));
            if (v > best) best = v;
        }
    }
    return best;
}

// ---------------------------------------------------------------- US-1
// Is the lattice edge from (i0, j0) to (i1, j1) a piece of US-1 in the Keys?
export function onUS1(i0, j0, i1, j1, eastWest) {
    if (eastWest) return j0 === KEYS.J_EW && i0 >= KEYS.I_END && i1 <= KEYS.I_NS;
    return i0 === KEYS.I_NS && j0 >= KEYS.J_START && j1 <= KEYS.J_EW;
}
// Is lattice point (i, j) on US-1's line in the Keys?
export function onUS1Node(i, j) {
    return (i === KEYS.I_NS && j >= KEYS.J_START && j <= KEYS.J_EW) || (j === KEYS.J_EW && i >= KEYS.I_END && i <= KEYS.I_NS);
}
// The bridge (from BRIDGES) at a point on US-1's line, or null.
export function bridgeAt(x, z) {
    for (const B of BRIDGES) {
        if (B.leg === 'ns') { if (Math.abs(x - X_NS) < 200 && z > B.s0 - 5 && z < B.s1 + 5) return B; }
        else if (Math.abs(z - Z_EW) < 200 && x > B.s0 - 5 && x < B.s1 + 5) return B;
    }
    return null;
}
// The height of a bridge's deck at a point along its line (the Seven Mile Bridge's hump).
export function deckY(x, z) {
    const B = bridgeAt(x, z);
    let y = KEYS.DECK;
    if (B && B.hump) {
        const s = B.leg === 'ns' ? z : x;
        const u = clamp(1 - Math.abs(s - B.hump.s) / B.hump.w, 0, 1);
        y += B.hump.h * u * u * (3 - 2 * u);
    }
    return y;
}
// The district a point of US-1 counts as when it is out over the water (the key it leads to,
// going west / south).
export function districtAlong(x, z) {
    if (z < Z_EW - 200 && Math.abs(x - X_NS) < 1500) return z < 2580 ? KD.KEY_LARGO : KD.ISLAMORADA;
    if (x > 2330) return KD.ISLAMORADA;
    if (x > -3085) return KD.MARATHON;
    if (x > -4800) return KD.BIG_PINE;
    return KD.KEY_WEST;
}
// The colour of the sea floor in the Keys for the ground's painted map (world/terrain.js):
// white sand in the flats, sea grass in patches on the bay side, the reef's corals; null
// outside the Keys.
export function keysSeabedColor(x, z) {
    const w = keysWeight(x, z);
    if (w <= 0) return null;
    const L = keysLateral(x, z);
    let r = 228, g = 222, b = 196;
    const n = fbm2(x / 90, z / 90, 3, SEED + 21);
    if (L.side < 0 && n > 0.12) { const t = smoothstep(0.12, 0.35, n); r = lerp(r, 112, t); g = lerp(g, 138, t); b = lerp(b, 92, t); }
    const reef = reefAt(x, z, L);
    if (reef > 0) {
        const m = noise2(x / 9, z / 9, SEED + 22);
        const cr = m > 0.25 ? [120, 40, 60] : m > -0.2 ? [110, 72, 30] : [40, 70, 48];
        r = lerp(r, cr[0], reef); g = lerp(g, cr[1], reef); b = lerp(b, cr[2], reef);
    }
    return [r, g, b, w];
}
// Names of the water round the Keys (for the place name shown at sea).
export function waterName(x, z) {
    const L = keysLateral(x, z);
    if (L.d > 2600) return null;
    return L.side > 0 ? 'Straits of Florida' : 'Florida Bay';
}
