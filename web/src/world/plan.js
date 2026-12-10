// The plan of the land: terrain, counties, districts and the road network, all from one
// seed. Three counties of about 40 square kilometres each on one piece of land:
//   Meridian County (urban)       the city of Port Meridian on its peninsula in the south,
//                                 laid out as it always was (Downtown on the north shore of
//                                 the harbour bay, the Old Quarter west of it, the Boardwalk
//                                 beach, Harborside's docks, the Rustbelt, the Airfield, the
//                                 Pine Ridge mountains and the Sunset Hills), grown northwards
//                                 past the ridge: Midtown, Northgate, Foundry Row and more
//   Brightwater County (suburban) west of the Cedar River: curving streets and cul-de-sacs of
//                                 detached houses, a village centre, a golf course
//   Cedar Fork County (rural)     east of the river: farmland, the small town of Cedar Fork,
//                                 forest and hills in the north-east, a quarry, a lake
// The city keeps the coordinates it had when it was an island of its own (x -1900..1900,
// z -1300..1300), so its landmarks and old saved games are where they were.
//
// Roads run on a lattice of 45 m. In the city the lattice is square; outside it every
// lattice point is moved by a slow noise field, so streets and highways curve. An edge
// still joins two neighbouring lattice points and is "east-west" or "north-south" by the
// line it lies on, but its real direction is from node to node: everything that needs a
// direction takes it from the nodes.
//
// What is planned here is the whole land (heights, districts, roads). What stands on it
// is made region by region as the player comes near (world/stream.js, world/lots.js).

import { fbm2, noise2, hash2, smoothstep, clamp, lerp, Rng } from '../core/rng.js';
import { MIAMI, MIAMI_DISTRICTS, MIAMI_D0, toGame, inMiami } from './miami/consts.js';
import { CITYMAP, CITY_DEF } from '../data/cities/index.js';
import { loadMiami } from './miami/region.js';
import { DISTRICT_NAMES, LANDMARKS, COUNTY_NAMES, setCityNames, CITY as MIAMI_NAME, POLICE as MIAMI_POLICE, SEA as MIAMI_BAY } from '../data/miami.js';
import { swampMask, marshHeight, US41, isLevee, CANAL } from './everglades/swamp.js';
import * as KP from './keys/keysplan.js';
import { MINI, MINI_ISLE, HD } from '../core/edition.js';
import { MINI26_WORLD } from '../core/mini26.js';      // (round 26: the Mini edition's world, the whole old island)
import { inField as inCityField, FIELD_BOXES } from './cities/airfield.js';
import { CREEKS_ON, riverAt, creekWet, fillCreekRoads } from './cities/creeks.js';
import { HDZ, HD_GRID_NZ, HD_DISTRICTS, HD_AIRPORT, HD_HIGHWAYS, HD_LINKS, hdInland, hdHeight, hdDistrictAt, hdGridWeight, hdHwy } from './hd/hdplan.js';
import { XP, xpAdd, xpDistricts, xpBand, EXPANSE } from './expanse/index.js';

export const D = {
    DOWNTOWN: 0, HARBORSIDE: 1, BOARDWALK: 2, OLD_QUARTER: 3, SUNSET_HILLS: 4, RUSTBELT: 5, AIRFIELD: 6, PINE_RIDGE: 7,
    MIDTOWN: 8, NORTHGATE: 9, FOUNDRY: 10,
    BRIGHTWATER: 11, MAPLE_GLEN: 12, FAIRVIEW: 13, WILLOW_CREEK: 14, GREENS: 15, NORTHSHORE: 16,
    CEDAR_FORK: 17, AMBER_FIELDS: 18, HARLOW: 19, BLACKPINE: 20, STONECUT: 21, MILLBROOK: 22,
    UPTOWN: 23, COLLEGE_PARK: 24, IRONWORKS: 25, OAKMONT: 26, ELMWOOD: 27, GOLDEN_PLAINS: 28, NORTH_HOLLOW: 29,
    CORAL_BEACH: 30, PALM_ISLES: 31, BAYFRONT: 32, SEAPORT: 33, INTERNATIONAL: 34, FOUNDERS_PARK: 35,
    EVERGLADES: 36, BIG_CYPRESS: 37, MANGROVE_COAST: 38,
    SEA: 255,
};

export const COUNTY = { URBAN: 0, SUBURBAN: 1, RURAL: 2, KEYS: 3 };
export const COUNTIES = [
    { id: 0, name: 'Meridian County', kind: 'urban', color: '#4f6fb0', traffic: 1.0, people: 1.0 },
    { id: 1, name: 'Brightwater County', kind: 'suburban', color: '#7fae6a', traffic: 0.65, people: 0.5 },
    { id: 2, name: 'Cedar Fork County', kind: 'rural', color: '#b9a25e', traffic: 0.3, people: 0.18 },
    // the Florida Keys, south of the map (world/keys/keysplan.js)
    { id: 3, name: 'Monroe County', kind: 'keys', color: '#46b8b0', traffic: 0.45, people: 0.4 },
];

// kind says how a district is laid out and built (lots.js); the first eight are the city
// as it was and keep their ids (postcards and races are counted by them).
export const DISTRICTS = [
    { id: 0, name: 'Downtown Core', seed: [2, 625], w: 1.0, color: '#3d5a9e', landmark: 'Meridian Tower', county: 0, kind: 'downtown' },
    { id: 1, name: 'Harborside', seed: [677, 1025], w: 1.1, color: '#6f7f8f', landmark: 'the giant gantry crane', county: 0, kind: 'docks' },
    { id: 2, name: 'The Boardwalk', seed: [-798, 1025], w: 1.0, color: '#d8b98a', landmark: 'the big wheel', county: 0, kind: 'beach' },
    { id: 3, name: 'Old Quarter', seed: [-648, 575], w: 0.9, color: '#9a5a48', landmark: 'the clock tower', county: 0, kind: 'old' },
    { id: 4, name: 'Sunset Hills', seed: [-1173, -425], w: 1.35, color: '#7fae6a', landmark: 'the hillside sign', county: 0, kind: 'villas' },
    { id: 5, name: 'Rustbelt', seed: [977, 475], w: 1.1, color: '#8e6a52', landmark: 'the twin smokestacks', county: 0, kind: 'industry' },
    { id: 6, name: 'The Airfield', seed: [1127, -575], w: 1.3, color: '#cdb487', landmark: 'the control tower', county: 0, kind: 'airfield' },
    { id: 7, name: 'Pine Ridge', seed: [2, -775], w: 1.4, color: '#3f6f45', landmark: 'the fire lookout', county: 0, kind: 'ridge' },
    { id: 8, name: 'Midtown', seed: [-1700, -2400], w: 1.1, color: '#5a70a8', landmark: 'the Exchange', county: 0, kind: 'midtown' },
    { id: 9, name: 'Northgate', seed: [200, -2700], w: 1.1, color: '#a06a58', landmark: 'the water tower', county: 0, kind: 'blocks' },
    { id: 10, name: 'Foundry Row', seed: [2150, -2300], w: 1.1, color: '#86705e', landmark: 'the gasholder', county: 0, kind: 'foundry' },
    { id: 11, name: 'Brightwater', seed: [-4005, -4420], w: 0.42, color: '#c8b48a', landmark: 'the village green', county: 1, kind: 'village' },
    { id: 12, name: 'Maple Glen', seed: [-5150, -2300], w: 1.1, color: '#8fb878', landmark: 'the elementary school', county: 1, kind: 'suburb' },
    { id: 13, name: 'Fairview', seed: [-2100, -5300], w: 1.1, color: '#9cc083', landmark: 'the high school', county: 1, kind: 'suburb' },
    { id: 14, name: 'Willow Creek', seed: [-4900, -6300], w: 1.1, color: '#86b070', landmark: 'the creek park', county: 1, kind: 'suburb', dens: 0.6 },
    { id: 15, name: 'Brightwater Greens', seed: [-2300, -7100], w: 0.55, color: '#6fb46a', landmark: 'the clubhouse', county: 1, kind: 'golf' },
    { id: 16, name: 'Northshore', seed: [-3900, -8500], w: 1.0, color: '#a4c48c', landmark: 'the lighthouse', county: 1, kind: 'suburb', dens: 0.5 },
    { id: 17, name: 'Cedar Fork', seed: [3915, -5320], w: 0.3, color: '#b88a6a', landmark: 'the grain elevator', county: 2, kind: 'town' },
    { id: 18, name: 'Amber Fields', seed: [5050, -5750], w: 0.95, color: '#c9b05c', landmark: 'the red barn', county: 2, kind: 'farm' },
    { id: 19, name: 'Harlow Lake', seed: [1900, -5700], w: 1.0, color: '#a8b66a', landmark: 'the boat house', county: 2, kind: 'farm' },
    { id: 20, name: 'Blackpine Forest', seed: [4500, -7900], w: 1.3, color: '#3f6f45', landmark: 'the ranger station', county: 2, kind: 'forest' },
    { id: 21, name: 'Stonecut Quarry', seed: [5500, -4500], w: 0.4, color: '#9a968c', landmark: 'the quarry', county: 2, kind: 'quarry' },
    { id: 22, name: 'Millbrook', seed: [2200, -7200], w: 1.0, color: '#6f8f55', landmark: 'the sawmill', county: 2, kind: 'woods' },
    { id: 23, name: 'Uptown', seed: [-2900, -3500], w: 1.0, color: '#6478a6', landmark: 'the concert hall', county: 0, kind: 'midtown' },
    { id: 24, name: 'College Park', seed: [-300, -3900], w: 1.0, color: '#a87864', landmark: 'the campus', county: 0, kind: 'blocks' },
    { id: 25, name: 'Ironworks', seed: [2900, -3500], w: 1.0, color: '#7c6a5c', landmark: 'the rolling mill', county: 0, kind: 'foundry' },
    { id: 26, name: 'Oakmont', seed: [-5500, -4400], w: 1.0, color: '#94bc7c', landmark: 'the reservoir', county: 1, kind: 'suburb' },
    { id: 27, name: 'Elmwood', seed: [-1400, -8800], w: 1.0, color: '#8cb474', landmark: 'the old mill', county: 1, kind: 'suburb', dens: 0.6 },
    { id: 28, name: 'Golden Plains', seed: [3500, -6300], w: 1.1, color: '#d0b866', landmark: 'the water tower', county: 2, kind: 'farm' },
    { id: 29, name: 'North Hollow', seed: [1800, -9000], w: 1.0, color: '#5f8a50', landmark: 'the covered bridge', county: 2, kind: 'woods' },
    // the rest of Meridian County, round the old island (never on it: see districtRaw): a
    // coastal city of beachfront hotels, canals, glass towers, a container port, an
    // airport and a stadium (world/districts/meridian.js)
    { id: 30, name: 'Coral Beach', seed: [-2650, -250], w: 0.85, color: '#f2b8c6', landmark: 'the Art Deco hotels', county: 0, kind: 'deco' },
    { id: 31, name: 'Palm Isles', seed: [-3750, -650], w: 0.8, color: '#6fd0c8', landmark: 'the marina', county: 0, kind: 'marina' },
    { id: 32, name: 'Bayfront', seed: [-2700, -1250], w: 0.9, color: '#4a7fc0', landmark: 'the glass towers', county: 0, kind: 'towers' },
    { id: 33, name: 'Seaport', seed: [2550, -250], w: 0.9, color: '#7c8a96', landmark: 'the container cranes', county: 0, kind: 'port' },
    { id: 34, name: 'Meridian International', seed: [2450, -1050], w: 1.0, color: '#d4c6a0', landmark: 'the terminal', county: 0, kind: 'airport' },
    { id: 35, name: 'Founders Park', seed: [-150, -1750], w: 0.85, color: '#78b46e', landmark: 'the stadium', county: 0, kind: 'civic' },
    // the Everglades (world/everglades/): the swamp in the south and east of Cedar Fork County,
    // where the farmland ran down to the sea. They take only the land swampMask() gives them
    // (districtRaw), the mangrove coast by its distance from the sea
    { id: 36, name: 'Everglades', seed: [5000, -2500], w: 1.3, color: '#a8a060', landmark: 'the airboat dock', county: 2, kind: 'glades', swamp: true },
    { id: 37, name: 'Big Cypress', seed: [4250, -3800], w: 0.9, color: '#5f7a4a', landmark: 'the cypress boardwalk', county: 2, kind: 'cypress', swamp: true },
    { id: 38, name: 'Mangrove Coast', seed: [5900, -2400], w: 1.0, color: '#4f7a5a', landmark: 'the fish camp', county: 2, kind: 'mangrove', swamp: true },
];
// The districts the old island is made of (its own districts and the city's first ring);
// the newer ones never take a piece of the island (districtRaw).
const ISLAND_DISTRICTS = 30;
// The names as the player reads them: the city is Miami (data/miami.js). Ids, kinds and
// layout are as they were; the old name stays as `old`.
for (const d of DISTRICTS) { d.old = d.name; d.name = DISTRICT_NAMES[d.id] || d.name; if (LANDMARKS[d.id]) d.landmark = LANDMARKS[d.id]; }
for (const c of COUNTIES) { c.old = c.name; c.name = COUNTY_NAMES[c.id] || c.name; }
// The Florida Keys' districts (world/keys/keysplan.js), added at the end of the list
// whatever comes before them: D.KEY_LARGO ... D.KEY_WEST, KEYS_D0 the first.
export const KEYS_D0 = DISTRICTS.length;
KP.KEY_DISTRICTS.forEach((k, n) => {
    DISTRICTS.push({ id: KEYS_D0 + n, name: k.name, seed: k.seed, w: 1, color: k.color, landmark: k.landmark, county: 3, kind: k.kind, keys: true });
});
D.KEY_LARGO = KEYS_D0 + KP.KD.KEY_LARGO; D.ISLAMORADA = KEYS_D0 + KP.KD.ISLAMORADA; D.MARATHON = KEYS_D0 + KP.KD.MARATHON;
D.BIG_PINE = KEYS_D0 + KP.KD.BIG_PINE; D.KEY_WEST = KEYS_D0 + KP.KD.KEY_WEST;
// The Miami quarter south of the Keys, built from the real map (world/miami/): its
// neighbourhoods come after the Keys' (MIAMI_D0 and up, so every older id stays), of the
// kinds they are most like.
if (DISTRICTS.length !== MIAMI_D0) throw new Error(`plan: the Miami districts start at ${DISTRICTS.length}, not ${MIAMI_D0}`);
for (const [k, m] of MIAMI_DISTRICTS.entries()) {
    const [x, z] = toGame(m.lat, m.lon);
    DISTRICTS.push({ id: MIAMI_D0 + k, name: m.name, seed: [Math.round(x), Math.round(z)], w: 1, color: m.color, landmark: m.landmark, county: 0, kind: m.kind, miami: true });
}
// (round 21) ANOTHER CITY (core/city.js CITYMAP). The world is that city's own map: its real-map region
// (the districts just added: in a city MIAMI_DISTRICTS is the city's list, world/miami/consts.js) and
// the belt round it (data/cities/<id>.js `belt`), whose districts come next: BELT_D0 and up, one for
// each side that has one (north, east, south, west), built with the lattice streets and lots of their
// kind. Nothing of the Miami land exists there. Its districts (ids below MIAMI_D0) stay in the list so
// that every D.X and every id keeps its meaning, marked `off`, and each stands for the district of
// the city that is most like it (`alias`: its seed, name and landmark are that district's), so a rule
// that names a kind of place or one of the old districts finds a real place of the city.
export const BELT_D0 = DISTRICTS.length;
export const BELT_IDS = [-1, -1, -1, -1];          // north, east, south, west
// (a side with `parts` in the city's module: its districts, each { id, x, z }; BELT_IDS holds the first)
export const BELT_PARTS = [null, null, null, null];
// kinds a city may not have, and the kinds most like each (in order)
export const KIND_LIKE = {
    downtown: ['towers', 'midtown', 'blocks'], docks: ['port', 'industry', 'foundry', 'marina'], beach: ['deco', 'marina', 'civic', 'villas'],
    old: ['blocks', 'midtown'], villas: ['suburb', 'marina', 'blocks'], industry: ['foundry', 'port', 'docks', 'blocks'], airfield: ['airport', 'civic', 'port', 'industry'],
    ridge: ['woods', 'forest', 'civic', 'villas', 'suburb'], midtown: ['towers', 'blocks'], blocks: ['old', 'midtown'], foundry: ['industry', 'port', 'blocks'],
    village: ['town', 'suburb', 'old', 'blocks'], suburb: ['villas', 'blocks'], golf: ['civic', 'villas', 'suburb'], town: ['village', 'old', 'blocks'],
    farm: ['suburb', 'civic', 'villas'], forest: ['woods', 'civic', 'suburb'], woods: ['forest', 'civic', 'suburb'], quarry: ['industry', 'foundry', 'port'],
    deco: ['beach', 'midtown', 'old'], marina: ['villas', 'port', 'civic'], towers: ['downtown', 'midtown'], port: ['docks', 'industry', 'foundry'],
    airport: ['airfield', 'civic', 'port'], civic: ['blocks', 'old'], glades: ['civic', 'woods', 'suburb'], cypress: ['civic', 'woods', 'suburb'], mangrove: ['civic', 'marina', 'suburb'],
    key: ['marina', 'villas', 'old'], keytown: ['old', 'marina', 'villas'],
};
// The kind of place of this map that stands for `kind` (the kind itself where the map has it).
let cityKinds = null;
export function kindHere(kind) {
    if (!CITYMAP) return kind;
    if (!cityKinds) cityKinds = new Set(DISTRICTS.filter((d) => !d.off).map((d) => d.kind));
    if (cityKinds.has(kind)) return kind;
    for (const k of KIND_LIKE[kind] || []) if (cityKinds.has(k)) return k;
    return DISTRICTS.find((d) => !d.off).kind;
}
if (CITYMAP) {
    const B = CITY_DEF.belt || {}, depth = B.depth || 1800;
    const mid = [[MIAMI.x0 + MIAMI.w / 2, MIAMI.z0 - depth * 0.45], [MIAMI.x0 + MIAMI.w + depth * 0.45, MIAMI.z0 + MIAMI.h / 2], [MIAMI.x0 + MIAMI.w / 2, MIAMI.z0 + MIAMI.h + depth * 0.45], [MIAMI.x0 - depth * 0.45, MIAMI.z0 + MIAMI.h / 2]];
    const countyOf = (b) => b.county ?? (['suburb', 'village', 'golf'].includes(b.kind) ? 1 : ['farm', 'forest', 'woods', 'town', 'quarry'].includes(b.kind) ? 2 : 0);
    ['n', 'e', 's', 'w'].forEach((side, k) => {
        const b = B[side]; if (!b) return;
        BELT_IDS[k] = DISTRICTS.length;
        // (a side shaped by the city: several named districts on it, `parts`, each at [along, out] of the side (0..1 from its
        // west or north end, 0..1 from the map's edge outwards), and a depth of its own; a spot of that side takes the nearest)
        if (b.parts && b.parts.length) {
            const dp = b.depth || depth, x0 = MIAMI.x0 - ((B.w && B.w.depth) || depth), x1 = MIAMI.x0 + MIAMI.w + ((B.e && B.e.depth) || depth), z0 = MIAMI.z0 - ((B.n && B.n.depth) || depth), z1 = MIAMI.z0 + MIAMI.h + ((B.s && B.s.depth) || depth);
            BELT_PARTS[k] = b.parts.map((p) => {
                const a = p.at[0], o = p.at[1] * dp;
                const seed = k === 0 ? [x0 + a * (x1 - x0), MIAMI.z0 - o] : k === 2 ? [x0 + a * (x1 - x0), MIAMI.z0 + MIAMI.h + o] : k === 1 ? [MIAMI.x0 + MIAMI.w + o, z0 + a * (z1 - z0)] : [MIAMI.x0 - o, z0 + a * (z1 - z0)];
                const id = DISTRICTS.length;
                DISTRICTS.push({ id, name: p.name, seed: seed.map(Math.round), w: 1, color: p.color || '#9aa880', landmark: p.landmark || 'the edge of town', county: countyOf(p), kind: p.kind, dens: p.dens, belt: true, side, countyName: p.countyName });
                return { id, x: seed[0], z: seed[1] };
            });
            return;
        }
        DISTRICTS.push({ id: DISTRICTS.length, name: b.name, seed: [Math.round(mid[k][0]), Math.round(mid[k][1])], w: 1, color: b.color || '#9aa880', landmark: b.landmark || 'the edge of town', county: countyOf(b), kind: b.kind, dens: b.dens, belt: true, side });
    });
    const real = DISTRICTS.filter((d) => d.id >= MIAMI_D0);
    // (the Miami names in written texts become this city's: data/miami.js setCityNames; a name both cities have stays)
    const taken = new Set(real.map((d) => d.name)), pairs = [];
    for (const d of DISTRICTS) {
        if (d.id >= MIAMI_D0) continue;
        let pool = real.filter((r) => r.kind === d.kind);
        for (const k of KIND_LIKE[d.kind] || []) { if (pool.length) break; pool = real.filter((r) => r.kind === k); }
        if (!pool.length) pool = real;
        const t = pool[d.id % pool.length];
        if (!taken.has(d.name)) pairs.push([d.name, t.name]);
        d.off = true; d.alias = t.id; d.seed = t.seed.slice(); d.name = t.name; d.landmark = t.landmark; d.color = t.color;
    }
    // (the counties: the city, its suburbs, the country round it)
    {
        const st = CITY_DEF.state || CITY_DEF.name, cast = CITY_DEF.cast || [];
        pairs.push([MIAMI_NAME, CITY_DEF.name], [MIAMI_POLICE, CITY_DEF.police || `${CITY_DEF.name} Police`], [MIAMI_BAY, (CITY_DEF.waters && CITY_DEF.waters[0] && CITY_DEF.waters[0].name) || 'the river'], ['Florida', st], ['FLORIDA', st.toUpperCase()],
            ['Miami-Dade County', CITY_DEF.name], ['Miami-Dade', CITY_DEF.name], ['West Dade', `the ${CITY_DEF.name} suburbs`], ['South Dade', `the country round ${CITY_DEF.name}`], ['Jackson Memorial', `${CITY_DEF.name} General`]);
        // the four: Miami's people's names in every line become this city's (the same order: data/cities/<id>.js cast)
        [['Mara Vance', 'Mara'], ['Dez Okafor', 'Dez'], ['Lena Sorokin', 'Lena'], ['Tomas Reyes', 'Tomas']].forEach(([full, short], i) => { const c = cast[i]; if (c) pairs.push([full, c.name], [short, c.short || c.name]); });
        // (round 23) the city's own words for what the Miami texts say of their invented places (data/cities/<id>.js `names`:
        // [text, the city's text]); {District} in the city's text is the city district that stands for that Miami one, the same
        // one the missions' where-rules choose
        for (const [a, b] of CITY_DEF.names || []) pairs.push([a, String(b).replace(/\{([^}]+)\}/g, (m, k) => { const p = pairs.find((q) => q[0] === k); return p ? p[1] : k; })]);
        setCityNames(pairs, CITY_DEF.name);
    }
    COUNTIES[0].name = CITY_DEF.name; COUNTIES[1].name = `${CITY_DEF.name} suburbs`; COUNTIES[2].name = `${CITY_DEF.state || CITY_DEF.name} countryside`; COUNTIES[3].name = CITY_DEF.name;
}
// (HD map) the HD edition's new land south of the Miami quarter (world/hd/hdplan.js), after every other
// district: HD_D0 and up. (Only in HD: every other edition has the list it always had.)
export const HD_D0 = DISTRICTS.length;
if (HD) HD_DISTRICTS.forEach((h, n) => {
    DISTRICTS.push({ id: HD_D0 + n, name: h.name, seed: h.seed.slice(), w: h.w, color: h.color, landmark: h.landmark, county: h.county, kind: h.kind, dens: h.dens, hd: true, look: h.look });
});
// (round 26) the world expanse (world/expanse/): the districts of the land a city's belt gains with the HD texture pack, after
// every other district (XP_D0 and up), so every id before them is as it was. Only in a city with a description.
export const XP_D0 = DISTRICTS.length;
if (CITYMAP && XP) {
    const B = CITY_DEF.belt || {};
    xpDistricts({ X0: MIAMI.x0, Z0: MIAMI.z0, X1: MIAMI.x0 + MIAMI.w, Z1: MIAMI.z0 + MIAMI.h }, (side) => (B[side] && B[side].depth) || B.depth || 1800,
        (d) => { const id = DISTRICTS.length; DISTRICTS.push({ id, ...d }); return id; },
        (b) => (['suburb', 'village', 'golf', 'villas'].includes(b.kind) ? 1 : ['farm', 'forest', 'woods', 'town', 'quarry'].includes(b.kind) ? 2 : 0));
}


// (z1 was 1600 before the Florida Keys were added south of the old island, 6000 with them;
// it reaches past the Miami quarter, south of the Keys, now)
// (MINI: the old island and a ring of its sea only, about a tenth of the land; the corners stay on the
// full map's 256 m lattice, so the 16 m and 4 m grids line up as they do in the other editions)
// (HD map: the world reaches on south over the new land, to z 23000)
// (round 21, another city: the city's rectangle and its belt, and 256 m of rim beyond; corners on the 256 m lattice)
// (a side of the belt may have a depth of its own: data/cities/<id>.js belt.<side>.depth)
// (round 26: and the world expanse's added metres on that side, world/expanse/)
const CITY_M = (side) => { const B = (CITYMAP && CITY_DEF.belt) || {}; return ((B[side] && B[side].depth) || B.depth || 1800) + (CITYMAP ? xpAdd(side) : 0) + 256; };
export const WORLD = CITYMAP ? { x0: Math.floor((MIAMI.x0 - CITY_M('w')) / 256) * 256, z0: Math.floor((MIAMI.z0 - CITY_M('n')) / 256) * 256, x1: Math.ceil((MIAMI.x0 + MIAMI.w + CITY_M('e')) / 256) * 256, z1: Math.ceil((MIAMI.z0 + MIAMI.h + CITY_M('s')) / 256) * 256, cell: 4 }
    : MINI ? { ...MINI26_WORLD } : { x0: -6800, z0: -10480, x1: 6800, z1: HD ? HDZ.z1 : 14200, cell: 4 };
const KEYS_Z1 = 6000;     // (where the Keys' sea ended: the coarse terrain is not worked out beyond it)
if (typeof window !== 'undefined') window.__NH_WORLD_BOX = WORLD;
export const HM_NX = Math.round((WORLD.x1 - WORLD.x0) / WORLD.cell) + 1;
export const HM_NZ = Math.round((WORLD.z1 - WORLD.z0) / WORLD.cell) + 1;

// The lattice. (104, 200) is the lattice point that was (0, 0) when the city was the whole
// map; both are multiples of 8, so every line of the city keeps its class.
// (HD map: the lattice goes on south over the new land; its rows past the Miami quarter come after every
// old row, so every old lattice point keeps its number)
// (another city: the lattice covers its world; only the belt's districts lay streets on it)
export const GRID = CITYMAP ? { x0: WORLD.x0 + 45, z0: WORLD.z0 + 45, pitch: 45, nx: Math.floor((WORLD.x1 - WORLD.x0) / 45) - 1, nz: Math.floor((WORLD.z1 - WORLD.z0) / 45) - 1 }
    : { x0: -6705, z0: -10395, pitch: 45, nx: 299, nz: HD ? HD_GRID_NZ : 363 };
// Meridian International: a levelled field round its district's seed; the runway runs
// east-west along the lattice row midway between the two main roads (every 16th line)
// either side of the seed, and nothing crosses it (lineAllowed).
export const AIRPORT = (() => {
    // (another city: no airfield of the plan's own; this one is nowhere, so every test of it fails)
    if (CITYMAP) return { x: 1e7, z: 1e7, a: 1000, b: 300, len: 1600, w: 50, jMain: [-99, -99], none: true };
    const s = DISTRICTS[34].seed;
    const j = Math.round((s[1] - GRID.z0) / GRID.pitch), jl = j - ((j - 4) % 16 + 16) % 16;
    const z = GRID.z0 + (jl + 8) * GRID.pitch;
    return { x: s[0], z, a: 1000, b: 300, len: 1600, w: 50, jMain: [jl, jl + 16] };
})();
// (HD map) every airport with a field, a runway and a terminal: Meridian International, and in HD Sawtooth Field
export const AIRPORTS = CITYMAP ? [] : HD ? [AIRPORT, HD_AIRPORT] : [AIRPORT];
export { HD_AIRPORT };

// The city's peninsula (the old island) and the land north of it.
export const ISLAND = { a: 1890, b: 1290 };
export const MAINLAND = { x: 0, z: -5050, a: 6330, b: 5000, n: 4 };
export const BAY = { x: 142, z: 1400, r: 465 };
export const PARK = { x: -198, z: 370, r: 105 };
export const LAKE = { x: 277, z: -325, r: 150, level: 0 };
export const RUNWAY = { x0: 640, x1: 1660, z: -560, w: 46 };
export const AIRFIELD_PAD = { x0: 560, x1: 1740, z0: -760, z1: -420 };
// Where nothing is scattered by the dressing rules (boulders, stumps, shrubs): the airfields. Rectangles; the airstrips of the counties are added as they are built (districts/rural.js).
export const KEEP_CLEAR = CITYMAP ? [] : [
    { x0: AIRFIELD_PAD.x0 - 25, x1: AIRFIELD_PAD.x1 + 25, z0: AIRFIELD_PAD.z0 - 25, z1: AIRFIELD_PAD.z1 + 25 },
    // Meridian International: the whole levelled field, its runway, taxiway, apron and the land round them
    { x0: AIRPORT.x - AIRPORT.len / 2 - 160, x1: AIRPORT.x + AIRPORT.len / 2 + 160, z0: AIRPORT.z - AIRPORT.b, z1: AIRPORT.z + AIRPORT.b },
];
for (const b of FIELD_BOXES) KEEP_CLEAR.push(b);      // (round 23: a city's airport field)
if (HD) KEEP_CLEAR.push({ x0: HD_AIRPORT.x - HD_AIRPORT.len / 2 - 160, x1: HD_AIRPORT.x + HD_AIRPORT.len / 2 + 160, z0: HD_AIRPORT.z - HD_AIRPORT.b, z1: HD_AIRPORT.z + HD_AIRPORT.b });
// Where no tree is planted (rectangles): the off-road parks' and the raceway's fields (game/sidesites.js adds them before the land there is built).
export const NO_TREES = [];
// (round 23: a city with creeks asks inNoTrees for every tree, which keeps them out of the water: a rectangle far away makes the list not empty)
if (CREEKS_ON || FIELD_BOXES.length) NO_TREES.push({ x0: 1e7, x1: 1e7 + 1, z0: 1e7, z1: 1e7 + 1 });
export const inNoTrees = (x, z) => { if (FIELD_BOXES.length && inCityField(x, z, 6)) return true; if (CREEKS_ON && creekWet(x, z, 1.8)) return true; for (let i = 0; i < NO_TREES.length; i++) { const r = NO_TREES[i]; if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return true; } return false; };
export const inKeepClear = (x, z) => { for (let i = 0; i < KEEP_CLEAR.length; i++) { const r = KEEP_CLEAR[i]; if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return true; } return false; };
// The Cedar River (at sea level, from the north coast) and the lake at its head.
export const RIVER = { pts: [[450, -10600], [330, -9000], [-90, -7800], [-460, -6600], [-170, -5700], [420, -5200], [1250, -4950]], w: 40 };
export const HARLOW_LAKE = { x: 1650, z: -4900, r: 420 };
// The quarry: a pit with terraces in the hills of the east.
export const QUARRY = { x: 5500, z: -4500, r: 260, depth: 28 };
// Where the city ends: its peninsula, and a rounded block of land north of it.
export const CITY_EXT = { x: 0, z: -2100, a: 4360, b: 2450, n: 3 };
// (round 21, another city: none of the Miami land's places exist; each is moved out of the world, so every
// test "is this spot in the lake, the park, on the runway" fails wherever it is asked)
if (CITYMAP) {
    for (const o of [BAY, PARK, LAKE, HARLOW_LAKE, QUARRY]) { o.x = 1e7; o.z = 1e7; }
    RUNWAY.x0 = RUNWAY.x1 = 1e7; RUNWAY.z = 1e7;
    AIRFIELD_PAD.x0 = AIRFIELD_PAD.x1 = 1e7; AIRFIELD_PAD.z0 = AIRFIELD_PAD.z1 = 1e7;
    for (const p of RIVER.pts) { p[0] = 1e7; p[1] += 1e7; }
}

// Road classes. Widths are kerb to kerb; lanes per direction; parking lane each side.
export const ROAD = {
    AVENUE: { id: 0, name: 'avenue', width: 18.4, lanes: 2, laneW: 3.4, park: 2.4, walk: 3.5, limit: 16.5 },
    STREET: { id: 1, name: 'street', width: 11.6, lanes: 1, laneW: 3.4, park: 2.4, walk: 3.5, limit: 13.5 },
    LANE: { id: 2, name: 'lane', width: 6.0, lanes: 1, laneW: 3.0, park: 0, walk: 2.0, limit: 10 },
    RURAL: { id: 3, name: 'rural', width: 8.0, lanes: 1, laneW: 3.5, park: 0, walk: 0, limit: 20 },
    HIGHWAY: { id: 4, name: 'highway', width: 17.0, lanes: 2, laneW: 3.6, park: 0, walk: 0, limit: 27 },
    DIRT: { id: 5, name: 'dirt', width: 6.0, lanes: 1, laneW: 2.8, park: 0, walk: 0, limit: 12 },
    RESID: { id: 6, name: 'residential', width: 8.4, lanes: 1, laneW: 3.3, park: 0, walk: 1.8, limit: 11 },
};
export const ROAD_BY_ID = [ROAD.AVENUE, ROAD.STREET, ROAD.LANE, ROAD.RURAL, ROAD.HIGHWAY, ROAD.DIRT, ROAD.RESID];

// Highways: whole lattice lines (east-west ones by j, north-south ones by i).
//   Route 9    the commuter highway just north of the ridge, coast to coast
//   Route 12   along the city's northern edge, through Brightwater
//   Route 40   across the north, over the river
//   Route 3    down through the suburbs to the south shore (Brightwater's main street)
//   Route 27   down through the farmland and Cedar Fork (its main street)
export const HIGHWAYS = CITYMAP ? [] : [
    { name: 'Route 9', ew: true, idx: 196 },
    { name: 'Route 12', ew: true, idx: 140 },
    { name: 'Route 40', ew: true, idx: 76 },
    { name: 'Route 3', ew: false, idx: 60 },
    { name: 'Route 27', ew: false, idx: 236 },
    // the Tamiami Trail: straight across the marsh from the farmland down to Route 9 (only
    // between lattice rows j0 and j1; world/everglades/swamp.js)
    US41,
    // US-1, the Overseas Highway, west along the Keys (and south along Route 27's line from
    // the mainland: world/keys/keysplan.js); two lanes, mostly on bridges
    { name: 'US-1 Overseas Highway', ew: true, idx: KP.KEYS.J_EW },
];
// (HD map) the Sunrise Motorway (a whole lattice row, on the new land only) is one of them; the Palmetto
// Parkway runs only part of its line (hdHwy)
if (HD) HIGHWAYS.push(...HD_HIGHWAYS.filter((h) => h.ew).map((h) => ({ name: h.name, ew: true, idx: h.idx, hd: true })));
// (a highway that runs only part of its line: US-41)
const hwyOn = (h, along) => h.j0 === undefined || (along >= h.j0 && along < h.j1);
const HWY_EW = new Set(HIGHWAYS.filter((h) => h.ew).map((h) => h.idx));
const HWY_NS = new Set(HIGHWAYS.filter((h) => !h.ew && h.j0 === undefined).map((h) => h.idx));
// (HD map: Route 3 and Route 27 end where the new land begins; its own highways are hdHwy's)
const HD_J0 = Math.floor((HDZ.z0 - GRID.z0) / GRID.pitch);
const isHwy = (eastWest, idx, along) => !CITYMAP && (eastWest ? HWY_EW.has(idx) : (HWY_NS.has(idx) && !(HD && along >= HD_J0)) || (idx === US41.idx && hwyOn(US41, along))) || (HD && !!hdHwy(eastWest, idx, along));
export const SWAMP_KINDS = new Set(['glades', 'cypress', 'mangrove']);

// Which lattice lines carry a road in a district of each kind. (ew: the line runs east-west.)
function lineAllowed(kind, idx, eastWest, flip) {
    switch (kind) {
        case 'downtown': case 'midtown': case 'beach': case 'villas': return idx % 2 === 0;
        case 'old': return true;
        case 'blocks': return idx % 2 === 0;
        case 'docks': return eastWest ? idx % 2 === 0 : idx % 4 === 0;
        case 'industry': case 'airfield': case 'foundry': return idx % 4 === 0;
        // houses: streets 90 m apart one way and 180 m the other (which way, by district)
        case 'suburb': return (eastWest !== flip) ? idx % 2 === 0 : idx % 4 === 0;
        case 'village': case 'town': return idx % 2 === 0;
        case 'golf': return idx % 16 === 4;
        case 'farm': return idx % 8 === 4;
        case 'quarry': return idx % 8 === 4;
        // the coastal city (world/districts/meridian.js)
        case 'deco': case 'towers': return idx % 2 === 0;
        case 'civic': return idx % 4 === 0;
        case 'port': return eastWest ? idx % 4 === 0 : idx % 8 === 4;
        // finger islands: a street down each, a canal between (the canals run north-south)
        case 'marina': return eastWest ? idx % 8 === 4 : idx % 4 === 0;
        // the runway lies between the main east-west roads; nothing crosses it
        // (and the roads that come up to its terminal and its cargo sheds)
        case 'airport': return idx % 16 === 4;
        // the swamp: only the levees (their own lines, world/everglades/swamp.js)
        case 'glades': case 'cypress': case 'mangrove': return isLevee(eastWest, idx);
        // the Keys: side streets off US-1 on the islands, Key West's old town grid
        case 'key': return idx % 8 === 4;
        // (the old town in the west: streets 90 m apart north-south and 180 m east-west; New Town towards the airport: 360 m)
        case 'keytown': return flip ? (eastWest ? idx % 4 === 0 : idx % 2 === 0) : idx % 8 === 4;
        default: return idx % 8 === 4;      // ridge, forest, woods
    }
}
function lineClass(kind, idx) {
    const major = idx % 8 === 4;
    switch (kind) {
        case 'ridge': return ROAD.RURAL;
        case 'airfield': return major ? ROAD.AVENUE : ROAD.RURAL;
        case 'suburb': return major ? ROAD.STREET : ROAD.RESID;
        case 'village': return major ? ROAD.AVENUE : ROAD.STREET;
        case 'town': return major ? ROAD.STREET : ROAD.RESID;
        case 'golf': return ROAD.RURAL;
        case 'farm': return idx % 16 === 4 ? ROAD.RURAL : ROAD.DIRT;
        case 'forest': case 'woods': return idx % 16 === 4 ? ROAD.RURAL : ROAD.DIRT;
        case 'quarry': return ROAD.DIRT;
        case 'marina': return major ? ROAD.STREET : ROAD.RESID;
        case 'airport': case 'port': return ROAD.AVENUE;
        case 'glades': case 'cypress': case 'mangrove': return ROAD.DIRT;
        case 'civic': return major ? ROAD.AVENUE : ROAD.STREET;
        case 'deco': case 'towers': return major ? ROAD.AVENUE : ROAD.STREET;
        case 'key': return major ? ROAD.STREET : ROAD.RESID;
        case 'keytown': return major ? ROAD.STREET : ROAD.RESID;
        default: return major ? ROAD.AVENUE : idx % 2 === 0 ? ROAD.STREET : ROAD.LANE;
    }
}
// Districts whose junctions all have traffic lights (elsewhere only those with a big road).
const SIGNAL_ALL = new Set(['downtown', 'docks', 'beach', 'industry', 'midtown', 'blocks', 'foundry', 'village', 'deco', 'towers', 'civic', 'port']);

// The "radius" of a point in a rounded rectangle (1 on its outline); n is 3 or 4.
function superR(x, z, e) {
    const u = Math.abs(x - e.x) / e.a, v = Math.abs(z - e.z) / e.b;
    if (e.n === 4) { const u2 = u * u, v2 = v * v; return Math.sqrt(Math.sqrt(u2 * u2 + v2 * v2)); }
    return Math.cbrt(u * u * u + v * v * v);
}

export class Plan {
    constructor(seed = 1) {
        this.seed = seed;
        this.hm = new Float32Array(HM_NX * HM_NZ);
        this.dmap = null;   // district per 16 m cell
        this.nodes = [];
        this.edges = [];
        this._sp = new Float64Array(4);     // [the peninsula's own value, both, the land north's alone, the Keys' alone]
        this.miami = MINI && !CITYMAP ? null : loadMiami();           // (null without the map data: the land is then as it was; never in the Mini edition's Miami; round 24: another city in Mini comes from the Content pack)
    }

    // ---------------------------------------------------------------- shape
    // Metres inland (negative: out at sea) for the city's peninsula alone, as it was.
    shoreOld(x, z) {
        const s = this.seed;
        let wx = x + 170 * fbm2(x / 950, z / 950, 3, s + 3);
        let wz = z + 170 * fbm2(x / 950 + 7.7, z / 950 - 3.1, 3, s + 4);
        wx += 60 * fbm2(x / 260, z / 260, 3, s + 5);
        wz += 60 * fbm2(x / 260 - 4.2, z / 260 + 9.9, 3, s + 6);
        const u = Math.abs(wx) / ISLAND.a, v = Math.abs(wz) / ISLAND.b;
        const n = 2.7;
        const r = Math.pow(Math.pow(u, n) + Math.pow(v, n), 1 / n);
        const io = (1 - r) * ISLAND.b;
        if (!MINI) return io;
        // (round 15, the Mini edition: 1 km x 1 km of Downtown; the coast is cut to the box, a little ragged)
        const B = MINI_ISLE;
        const box = Math.min(x - B.x0, B.x1 - x, z - B.z0, B.z1 - z) + 25 * fbm2(x / 220, z / 220, 3, s + 91);
        return Math.min(io, box);
    }
    // The same for the land north of it: a rounded block with a ragged coast, the river
    // and its lake cut into it.
    shoreNew(x, z) {
        const s = this.seed;
        if (z > 900) return -1e4;
        // (far from the coast its ragged outline does not matter)
        const r0 = superR(x, z, MAINLAND);
        let inland;
        if (r0 < 0.7) inland = (1 - r0) * MAINLAND.b * 0.75;
        else if (r0 > 1.35) return -1e3;
        else {
            const wx = x + 230 * fbm2(x / 1400, z / 1400, 3, s + 43) + 70 * fbm2(x / 330, z / 330, 3, s + 45);
            const wz = z + 230 * fbm2(x / 1400 + 3.9, z / 1400 - 6.2, 3, s + 44) + 70 * fbm2(x / 330 - 8.4, z / 330 + 2.6, 3, s + 46);
            inland = (1 - superR(wx, wz, MAINLAND)) * MAINLAND.b * 0.75;
        }
        if (inland > -200) {
            // the river: distance to its centre line, wider towards the mouth
            const P = RIVER.pts;
            if (z < P[P.length - 1][1] + 600 && x > -1200 && x < 2400) {
                let best = 1e9;
                for (let k = 0; k < P.length - 1; k++) {
                    const ax = P[k][0], az = P[k][1], bx = P[k + 1][0], bz = P[k + 1][1];
                    const dx = bx - ax, dz = bz - az;
                    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
                    const d = Math.hypot(x - ax - dx * t, z - az - dz * t) - RIVER.w * (1 + 0.8 * smoothstep(-7600, -9800, z));
                    if (d < best) best = d;
                }
                best += 14 * fbm2(x / 120, z / 120, 2, s + 47);
                if (best < inland) inland = best;
                const lx = x - HARLOW_LAKE.x, lz = z - HARLOW_LAKE.z;
                const lake = Math.sqrt(lx * lx + lz * lz * 1.5) * (1 + 0.2 * fbm2(x / 170, z / 170, 3, s + 48)) - HARLOW_LAKE.r;
                if (lake < inland) inland = lake;
            }
        }
        return inland;
    }
    // Both together, with the harbour bay cut out: out[0] is the peninsula's own value,
    // out[1] the whole land's.
    shoreParts(x, z, out) {
        const s = this.seed;
        const near = x > -2700 && x < 2700 && z > -2200;
        const io = near ? this.shoreOld(x, z) : -1000;
        // MINI: the island alone, the sea all round it (no land north of it, no Keys)
        const inw = MINI ? -1e4 : this.shoreNew(x, z);
        let inland = Math.max(io, inw);
        // the Florida Keys
        let ki = -1e4;
        if (!MINI && z > KP.KEYS.zone.z0 && KP.inKeysZone(x, z)) { ki = KP.keysInland(x, z); inland = Math.max(inland, ki); }
        // (HD map) the new land south of the Miami quarter
        if (HD && z > HDZ.z0) inland = Math.max(inland, hdInland(x, z));
        if (z > 600) {
            const bx = (x - BAY.x) * 0.78, bz = z - BAY.z;
            const bay = Math.sqrt(bx * bx + bz * bz) - BAY.r + 30 * fbm2(x / 150, z / 150, 3, s + 7);
            inland = Math.min(inland, bay);
        }
        out[0] = io; out[1] = inland;
        if (out.length > 2) { out[2] = inw; out[3] = ki; }
        return out;
    }
    shore(x, z) { return this.shoreParts(x, z, this._sp)[1]; }

    naturalHeight(x, z, sp = this.shoreParts(x, z, this._sp)) {
        const s = this.seed;
        const inlandM = sp[1], io = sp[0];
        let h;
        if (inlandM < 0) {
            const out = -inlandM;
            h = -0.09 * out - 14 * smoothstep(120, 450, out);
            h += 1.2 * fbm2(x / 45, z / 45, 3, s + 9) * smoothstep(10, 80, out);
            h = Math.max(h, -32);
        } else {
            h = 2.4 * smoothstep(0, 14, inlandM) + 0.006 * Math.min(Math.max(inlandM - 14, 0), 500);
        }
        const inland = smoothstep(40, 250, inlandM);
        h += 1.0 * fbm2(x / 190, z / 190, 3, s) * inland;
        // ---- the city's own hills (only on the peninsula, as they were)
        if (io > -300) {
            const inOld = smoothstep(40, 250, io);
            // Sunset Hills: a broad dome in the north-west.
            {
                const u = (x + 1223) / 750, v = (z + 575) / 575;
                h += 78 * Math.exp(-(u * u + v * v) * 1.7) * (0.8 + 0.2 * fbm2(x / 130, z / 130, 3, s + 11)) * inOld;
            }
            // Pine Ridge: a ridge of mountains across the north.
            {
                const band = smoothstep(-300, -700, z) * smoothstep(30, 260, io);
                const span = smoothstep(-820, -420, x) * smoothstep(840, 480, x);
                if (band * span > 0) {
                    const rr = 1 - Math.abs(fbm2(x / 310, z / 310, 4, s + 23));
                    h += 190 * band * span * (0.3 + 0.7 * rr * rr);
                }
            }
            // Dry flats with low dunes in the north-east.
            {
                const m = smoothstep(677, 927, x) * smoothstep(0, -250, z) * inOld;
                if (m > 0) h += (3 + 0.8 * fbm2(x / 65, z / 65, 2, s + 37)) * m;
            }
            // The airfield is levelled.
            {
                const p = AIRFIELD_PAD;
                const m = smoothstep(p.x0 - 60, p.x0 + 20, x) * smoothstep(p.x1 + 60, p.x1 - 20, x) * smoothstep(p.z0 - 60, p.z0 + 20, z) * smoothstep(p.z1 + 60, p.z1 - 20, z);
                if (m > 0) h = lerp(h, 7.5, m);
            }
        }
        // ---- the land beyond the peninsula
        const out = smoothstep(120, -260, io) * inland;
        if (out > 0) {
            // rolling country everywhere, gentler in the city's north
            const urban = smoothstep(1.15, 0.85, superR(x, z, CITY_EXT));
            h += (4 + 7 * (1 - urban)) * (0.5 + 0.5 * fbm2(x / 760, z / 760, 3, s + 61)) * out;
            h += 9 * Math.max(0, fbm2(x / 1700 + 2.2, z / 1700 - 1.4, 2, s + 62)) * (1 - urban) * out;
            // the Blackpine hills in the north-east, falling to the river and the coast
            const mE = smoothstep(1900, 4300, x) * smoothstep(-6300, -7700, z) * smoothstep(60, 520, inlandM);
            if (mE > 0) {
                const rr = 1 - Math.abs(fbm2(x / 520, z / 520, 4, s + 63));
                h += 120 * mE * (0.25 + 0.75 * rr * rr) * out;
            }
            // Stonecut: a hill in the east with the quarry dug into it
            {
                const qx = x - QUARRY.x, qz = z - QUARRY.z, qr = Math.sqrt(qx * qx + qz * qz);
                const hill = Math.exp(-(qr * qr) / (520 * 520)) * smoothstep(60, 400, inlandM);
                h += 38 * hill * out;
                if (qr < QUARRY.r + 40) {
                    const rn = qr * (1 + 0.12 * fbm2(x / 90, z / 90, 2, s + 64));
                    // three terraces down to the floor
                    const k = clamp(1 - rn / QUARRY.r, 0, 1);
                    const step = Math.min(3, Math.floor(k * 4.2)) / 3;
                    const floor = Math.max(h - QUARRY.depth * step, 6);
                    h = lerp(h, floor, smoothstep(QUARRY.r + 30, QUARRY.r - 10, rn));
                }
            }
        }
        // ---- the Florida Keys: low flat islands, a metre or two of water round them
        // (only the Keys' own land, and the sea away from the other coasts: the mainland and
        // the old island are left as they were)
        if (!MINI && z > KP.KEYS.zone.z0 && sp.length > 2) {
            const other = Math.max(io, sp[2]);
            let wk = inlandM < 0 ? KP.keysWeight(x, z) * smoothstep(0, -250, other) : sp[3] >= other ? KP.keysWeight(x, z) : 0;
            if (wk > 0) {
                const t = inlandM < 0 ? KP.keysSeabed(x, z, -inlandM)
                    : 2.1 * smoothstep(0, 9, inlandM) + 1.6 * smoothstep(9, 70, inlandM) + 0.5 * smoothstep(120, 300, inlandM) + 0.35 * fbm2(x / 150, z / 150, 2, s + 305);
                h = lerp(h, t, wk);
            }
        }
        return h;
    }

    lakeCarve(x, z, h) {
        const dx = x - LAKE.x, dz = z - LAKE.z;
        if (dx * dx + dz * dz > 220 * 220) return h;
        const r = Math.sqrt(dx * dx + dz * dz) * (1 + 0.22 * fbm2(x / 85, z / 85, 3, this.seed + 41));
        if (r >= LAKE.r) return h;
        const hollow = LAKE.level - 0.6 - 6 * (1 - Math.min(r / 100, 1) ** 2);
        return Math.min(h, lerp(hollow, Math.max(h, LAKE.level + 0.6), smoothstep(95, LAKE.r, r)));
    }

    // Which side of the river: the x of the county line at this z (the river, and a line
    // from its bend down to the city).
    riverX(z) {
        const P = RIVER.pts;
        if (z <= P[0][1]) return P[0][0];
        for (let k = 0; k < P.length - 2; k++) {
            if (z <= P[k + 1][1]) return lerp(P[k][0], P[k + 1][0], (z - P[k][1]) / (P[k + 1][1] - P[k][1]));
        }
        return P[P.length - 2][0];
    }
    // How far inside the city's county a point is, roughly in metres (negative: outside).
    cityDepth(x, z, io) {
        const s = this.seed;
        const wx = x + 110 * fbm2(x / 800, z / 800, 2, s + 71), wz = z + 110 * fbm2(x / 800 + 5.1, z / 800 - 2.7, 2, s + 72);
        return Math.max(io + 60, (1 - superR(wx, wz, CITY_EXT)) * CITY_EXT.b);
    }
    countyRaw(x, z, io) {
        if (this.cityDepth(x, z, io) > 0) return COUNTY.URBAN;
        const wx = x + 60 * fbm2(x / 500, z / 500, 2, this.seed + 73);
        return wx < this.riverX(z) ? COUNTY.SUBURBAN : COUNTY.RURAL;
    }
    districtRaw(x, z, io = this.shoreParts(x, z, this._sp)[0], swamp = -1) {
        const s = this.seed;
        // the Keys: the nearest island's district
        if (!MINI && z > KP.KEYS.zone.z0 + 400 && KP.inKeysZone(x, z)) { const o = this._kd || (this._kd = [0, 0]); if (KP.keysInland(x, z, o) > -400 && o[0] >= 0) return KEYS_D0 + o[0]; }
        const county = this.countyRaw(x, z, io);
        // the swamp: the mangrove coast by its distance from the sea, the rest the nearer of
        // the Everglades and Big Cypress
        if (county === COUNTY.RURAL) {
            const m = swamp >= 0 ? swamp : swampMask(x, z, this.cityDepth(x, z, io));
            if (m > 0.5) {
                if (this.shoreNew(x, z) < 330 + 60 * fbm2(x / 300, z / 300, 2, s + 503)) return D.MANGROVE_COAST;
                const wx = x + 140 * fbm2(x / 500, z / 500, 2, s + 504), wz = z + 140 * fbm2(x / 500 + 2.1, z / 500 - 5.3, 2, s + 505);
                const a = DISTRICTS[D.EVERGLADES], b = DISTRICTS[D.BIG_CYPRESS];
                return Math.hypot(wx - a.seed[0], wz - a.seed[1]) / a.w < Math.hypot(wx - b.seed[0], wz - b.seed[1]) / b.w ? D.EVERGLADES : D.BIG_CYPRESS;
            }
        }
        const wx = x + 90 * fbm2(x / 400, z / 400, 2, s + 51);
        const wz = z + 90 * fbm2(x / 400 + 3.3, z / 400 - 8.1, 2, s + 52);
        let best = 0, bd = 1e9;
        // (the old island keeps the districts it always had)
        const island = io > 0;
        for (const d of DISTRICTS) {
            if (d.county !== county || d.miami || (island && d.id >= ISLAND_DISTRICTS) || d.swamp || (MINI && d.id >= 8)) continue;
            const dx = wx - d.seed[0], dz = wz - d.seed[1];
            const dist = Math.sqrt(dx * dx + dz * dz) / d.w;
            if (dist < bd) { bd = dist; best = d.id; }
        }
        return best;
    }

    // ---------------------------------------------------------------- build
    build(progress) {
        if (CITYMAP) return this.buildCity(progress);
        this.buildTerrain();
        progress && progress('terrain');
        this.buildRoads();
        progress && progress('streets');
        this.carveRoads();
        this.carveSwampCanals();
        this.measure();
        return this;
    }

    // (round 21) The plan of another city: the region's own terrain and the belt round it
    // (world/miami/region.js applyCity), the belt's lattice streets and the region's streets joined
    // (buildRoads), the ground brought to the roads.
    buildCity(progress) {
        if (!this.miami) throw new Error(`The map data of ${CITY_DEF.name} is not in this file`);
        const C = 16, step = C / WORLD.cell;
        const cx = Math.ceil((HM_NX - 1) / step) + 1, cz = Math.ceil((HM_NZ - 1) / step) + 1;
        this.sW = cx; this.sH = cz; this.smap = new Float32Array(cx * cz);
        this.dW = cx; this.dH = cz; this.dmap = new Uint8Array(cx * cz);
        this.swmap = new Uint8Array(cx * cz);
        LAKE.level = 0;
        this.miami.applyCity(this, WORLD, HM_NX, HM_NZ, D, BELT_IDS, this.seed, BELT_PARTS);
        // the lattice: square near the map's edge (its streets meet the lattice there), swaying further out
        const { nx, nz } = GRID, s = this.seed;
        this.lx = new Float32Array(nx * nz); this.lz = new Float32Array(nx * nz);
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
            const x = GRID.x0 + i * GRID.pitch, z = GRID.z0 + j * GRID.pitch, k = j * nx + i;
            const dx = Math.max(MIAMI.x0 - x, 0, x - MIAMI.x0 - MIAMI.w), dz = Math.max(MIAMI.z0 - z, 0, z - MIAMI.z0 - MIAMI.h);
            const m = smoothstep(260, 700, Math.hypot(dx, dz));
            this.lx[k] = x + (m > 0 ? m * (40 * fbm2(x / 1350, z / 1350, 2, s + 81) + 13 * noise2(x / 410, z / 410, s + 83)) : 0);
            this.lz[k] = z + (m > 0 ? m * (40 * fbm2(x / 1350 + 4.7, z / 1350 - 3.3, 2, s + 82) + 13 * noise2(x / 410 - 6.1, z / 410 + 1.9, s + 84)) : 0);
        }
        this.canals = [];
        progress && progress('terrain');
        this.buildRoads();
        progress && progress('streets');
        this.carveRoads();
        if (CREEKS_ON) fillCreekRoads(this, WORLD, HM_NX, HM_NZ, ROAD_BY_ID, ANY_ROAD);      // (round 23: no road dips where a creek runs under it)
        this.swampCanals = []; this.culverts = []; this.locks = [];
        this.measureCity();
        return this;
    }
    // (another city) the land in km2, and where the views of each kind of place are
    measureCity() {
        const a = [0, 0, 0, 0], C = 16;
        let xp = 0;
        for (let k = 0; k < this.dmap.length; k++) { const d = this.dmap[k]; if (d !== D.SEA) { a[DISTRICTS[d].county] += C * C; if (DISTRICTS[d].xp) xp += C * C; } }
        this.countyAreas = a.map((v) => Math.round(v / 1e4) / 100);
        if (XP) EXPANSE.km2 = Math.round(xp / 1e5) / 10;      // (round 26: the world expanse's land, km2: the Settings row and the tests)
        this.swampArea = 0;
        // (every name the Miami plan gives, each at the district of this city that stands for it)
        const at = (id) => ({ x: DISTRICTS[id].seed[0], z: DISTRICTS[id].seed[1] });
        this.viewSpots = {
            suburb: at(D.MAPLE_GLEN), village: at(D.BRIGHTWATER), rural: at(D.AMBER_FIELDS), town: at(D.CEDAR_FORK), farm: at(D.AMBER_FIELDS), forest: at(D.BLACKPINE),
            midtown: at(D.MIDTOWN), beach: at(D.CORAL_BEACH), marina: at(D.PALM_ISLES), towers: at(D.BAYFRONT), port: at(D.SEAPORT), airport: at(D.INTERNATIONAL), stadium: at(D.FOUNDERS_PARK),
            glades: at(D.EVERGLADES), cypress: at(D.BIG_CYPRESS), mangrove: at(D.MANGROVE_COAST),
        };
        for (const d of DISTRICTS) if (d.miami && !this.viewSpots[d.name]) this.viewSpots[d.name] = at(d.id);
    }

    buildTerrain() {
        // The natural terrain is worked out on a 16 m lattice (with it: how far inland
        // each point is, and its district), on an 8 m one over the city, and filled in.
        const s = this.seed;
        const C = 16, step = C / WORLD.cell;
        const cx = Math.ceil((HM_NX - 1) / step) + 1, cz = Math.ceil((HM_NZ - 1) / step) + 1;
        const coarse = new Float32Array(cx * cz);
        this.sW = cx; this.sH = cz;
        this.smap = new Float32Array(cx * cz);
        this.dW = cx; this.dH = cz;
        this.dmap = new Uint8Array(cx * cz);
        // how much each 16 m cell is swamp (0..255; world/everglades/swamp.js)
        this.swmap = new Uint8Array(cx * cz);
        const sp = new Float64Array(4), hdo = [0, 0];
        const BC = DISTRICTS[D.BIG_CYPRESS].seed;
        // LAKE.level: a little below the ground round the lake.
        LAKE.level = this.naturalHeight(LAKE.x, LAKE.z + LAKE.r + 30) - 2.5;
        for (let j = 0; j < cz; j++) {
            const z = WORLD.z0 + j * C;
            for (let i = 0; i < cx; i++) {
                const x = WORLD.x0 + i * C;
                const k0 = j * cx + i;
                // (south of where the map used to end: open sea, and the Miami quarter laid in below)
                if (z > KEYS_Z1 + C) {
                    // (HD map) the new land south of the Miami quarter: its own shape, heights and districts
                    if (HD && z > HDZ.z0) {
                        const v = hdInland(x, z, hdo), h = hdHeight(x, z, v, hdo[1]);
                        coarse[k0] = h; this.smap[k0] = v;
                        this.dmap[k0] = v < -24 || h < -1 ? D.SEA : HD_D0 + hdDistrictAt(x + C / 2, z + C / 2, hdo[0]);
                        continue;
                    }
                    coarse[k0] = -30; this.smap[k0] = -2000; this.dmap[k0] = D.SEA; continue;
                }
                this.shoreParts(x, z, sp);
                let h = this.lakeCarve(x, z, this.naturalHeight(x, z, sp));
                const k = j * cx + i;
                // the swamp: the marsh's own ground, blended in over its soft edge (on the land only)
                let sw = 0;
                if (x > 3000 && z > -7300 && z < 600) {
                    sw = swampMask(x, z, this.cityDepth(x, z, sp[0]));
                    // (the flats offshore only off the swamp's own coast, not off the seaport)
                    // (and not off its south shore: the southern edge of the map is the Florida Keys' piece)
                    if (sp[1] < 0) sw *= smoothstep(4500, 4900, x) * smoothstep(-1500, -1900, z);
                    // (and out over the sea's flats off the mangrove coast, to 400 m)
                    const m = sw * smoothstep(-440, -330, sp[1]);
                    if (m > 0) h = lerp(h, marshHeight(x, z, sp[1], smoothstep(1500, 300, Math.hypot(x - BC[0], z - BC[1]))), m);
                }
                this.swmap[k] = Math.round(sw * 255);
                coarse[k] = h;
                this.smap[k] = sp[1];
                // (the swamp's deep sloughs and lakes are still its districts' water)
                this.dmap[k] = sw < 0.5 ? (sp[1] < -24 || h < -1 ? D.SEA : this.districtRaw(x + C / 2, z + C / 2, sp[0], sw)) : sp[1] < -400 ? D.SEA : this.districtRaw(x + C / 2, z + C / 2, sp[0], sw);
            }
        }
        // 16 m to 4 m: Catmull-Rom, so slopes have no creases
        const hm = this.hm;
        const cr = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
        const rowT = new Float32Array(HM_NX), rowI = new Int32Array(HM_NX);
        for (let i = 0; i < HM_NX; i++) { const f = i / step; rowI[i] = Math.min(Math.floor(f), cx - 2); rowT[i] = f - rowI[i]; }
        const tmp = new Float32Array(cz * HM_NX);
        for (let j = 0; j < cz; j++) {
            const o = j * cx;
            for (let i = 0; i < HM_NX; i++) {
                const i0 = rowI[i], t = rowT[i];
                const a = coarse[o + Math.max(i0 - 1, 0)], b = coarse[o + i0], c = coarse[o + i0 + 1], d = coarse[o + Math.min(i0 + 2, cx - 1)];
                tmp[j * HM_NX + i] = t === 0 ? b : cr(a, b, c, d, t);
            }
        }
        for (let j = 0; j < HM_NZ; j++) {
            const f = j / step, j0 = Math.min(Math.floor(f), cz - 2), t = f - j0;
            const ra = Math.max(j0 - 1, 0) * HM_NX, rb = j0 * HM_NX, rc = (j0 + 1) * HM_NX, rd = Math.min(j0 + 2, cz - 1) * HM_NX;
            const o = j * HM_NX;
            if (t === 0) { for (let i = 0; i < HM_NX; i++) hm[o + i] = tmp[rb + i]; continue; }
            for (let i = 0; i < HM_NX; i++) hm[o + i] = cr(tmp[ra + i], tmp[rb + i], tmp[rc + i], tmp[rd + i], t);
        }
        // The city at 8 m, as it was built when it was the whole map (blended in at the edge).
        {
            // (round 15: the Mini edition's world is smaller than this region: the region is its world, on the same lattice)
            const R = MINI ? { x0: WORLD.x0, x1: WORLD.x1, z0: WORLD.z0, z1: WORLD.z1 } : { x0: -2192, x1: 2192, z0: -1592, z1: 1592 };
            const st = 2, i0 = (R.x0 - WORLD.x0) / WORLD.cell, j0 = (R.z0 - WORLD.z0) / WORLD.cell;
            const nx = (R.x1 - R.x0) / WORLD.cell + 1, nz = (R.z1 - R.z0) / WORLD.cell + 1;
            const fx = (nx - 1) / st + 1, fz = (nz - 1) / st + 1;
            const fine = new Float32Array(fx * fz);
            for (let j = 0; j < fz; j++) {
                const z = R.z0 + j * st * WORLD.cell;
                for (let i = 0; i < fx; i++) {
                    const x = R.x0 + i * st * WORLD.cell;
                    this.shoreParts(x, z, sp);
                    fine[j * fx + i] = sp[0] > -160 || sp[1] < 40 ? this.lakeCarve(x, z, this.naturalHeight(x, z, sp)) : NaN;
                }
            }
            for (let j = 0; j < nz; j++) {
                const fj = j / st, ja = Math.min(Math.floor(fj), fz - 2), tj = fj - ja;
                const z = R.z0 + j * WORLD.cell;
                for (let i = 0; i < nx; i++) {
                    const fi = i / st, ia = Math.min(Math.floor(fi), fx - 2), ti = fi - ia;
                    const a = fine[ja * fx + ia], b = fine[ja * fx + ia + 1], c = fine[(ja + 1) * fx + ia], d = fine[(ja + 1) * fx + ia + 1];
                    const v = (a + (b - a) * ti) * (1 - tj) + (c + (d - c) * ti) * tj;
                    if (v !== v) continue;
                    const x = R.x0 + i * WORLD.cell;
                    const m = smoothstep(0, 96, Math.min(x - R.x0, R.x1 - x, z - R.z0, R.z1 - z));
                    const k = (j0 + j) * HM_NX + i0 + i;
                    hm[k] = lerp(hm[k], v, m);
                }
            }
        }
        // Fine grain on land.
        for (let j = 0; j < HM_NZ; j++) {
            const o = j * HM_NX;
            for (let i = 0; i < HM_NX; i++) {
                if (hm[o + i] > 1.5) hm[o + i] += 0.25 * noise2(i * 0.37, j * 0.37, s + 77);
            }
        }
        // Meridian International is levelled (to the height at its middle). (HD map: and Sawtooth Field)
        for (const A of AIRPORTS) {
            const top = Math.max(6, this.heightRaw(A.x, A.z));
            const i0 = Math.max(0, Math.floor((A.x - A.a - 200 - WORLD.x0) / WORLD.cell)), i1 = Math.min(HM_NX - 1, Math.ceil((A.x + A.a + 200 - WORLD.x0) / WORLD.cell));
            const j0 = Math.max(0, Math.floor((A.z - A.b - 200 - WORLD.z0) / WORLD.cell)), j1 = Math.min(HM_NZ - 1, Math.ceil((A.z + A.b + 200 - WORLD.z0) / WORLD.cell));
            for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
                const x = WORLD.x0 + i * WORLD.cell, z = WORLD.z0 + j * WORLD.cell, k = j * HM_NX + i;
                if (hm[k] < 1) continue;
                const r = superR(x, z, { x: A.x, z: A.z, a: A.a, b: A.b, n: 4 });
                const m = smoothstep(1.35, 1.0, r);
                if (m > 0) hm[k] = lerp(hm[k], top, m);
            }
        }
        // The Miami quarter and the shallow bay round it.
        if (this.miami) this.miami.applyTerrain(this, WORLD, HM_NX, HM_NZ, D);
        // Where the lattice points are: square in the city, swaying outside it.
        const { nx, nz } = GRID;
        this.lx = new Float32Array(nx * nz); this.lz = new Float32Array(nx * nz);
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
            const x = GRID.x0 + i * GRID.pitch, z = GRID.z0 + j * GRID.pitch;
            const k = j * nx + i;
            let wx = 0, wz = 0;
            const far = x < -2500 || x > 2500 || z < -2100;
            const io = far ? -1000 : this.shoreOld(x, z);
            const cdv = this.cityDepth(x, z, io);
            // (straight across the swamp: the Tamiami Trail and the levees are ruled lines)
            let m = smoothstep(-70, -420, cdv) * (1 - smoothstep(0.05, 0.35, swampMask(x, z, cdv)));
            if (i === US41.idx && j >= US41.j0 - 2 && j <= US41.j1 + 2) m = 0;
            // (HD map: the new city's streets are a square grid; the country's sway)
            if (HD && z > HDZ.z0) m *= 1 - clamp(hdGridWeight(x, z), 0, 1);
            if (m > 0) {
                wx = m * (46 * fbm2(x / 1350, z / 1350, 2, s + 81) + 15 * noise2(x / 410, z / 410, s + 83));
                wz = m * (46 * fbm2(x / 1350 + 4.7, z / 1350 - 3.3, 2, s + 82) + 15 * noise2(x / 410 - 6.1, z / 410 + 1.9, s + 84));
            }
            // (the Keys' own gentle curve along US-1, and Key West's square grid)
            // (not on the mainland's own land: its roads stay where they were)
            const kw = KP.keysSwayWeight(x, z);
            if (kw > 0) { const ks = KP.keysSway(x, z); if (ks && this.shoreNew(x, z) < 0) { wx = lerp(wx, ks[0], kw * ks[2]); wz = lerp(wz, ks[1], kw * ks[2]); } }
            this.lx[k] = x + wx; this.lz[k] = z + wz;
        }
        this.carveCanals();
    }

    // The canals of the finger islands (districts of the kind 'marina'): 30 m wide and 3 m
    // deep along every lattice line whose index is 2 more than a multiple of 4 (the streets
    // are on the multiples of 4), from the sea up to 600 m inland, stopping short of the
    // cross streets (every 8th line). Cut into the heights before the roads are laid, so
    // that no road runs into one.
    carveCanals() {
        const hm = this.hm, { nx, nz } = GRID, P = GRID.pitch, HW = 15;
        const marina = new Set(DISTRICTS.filter((d) => d.kind === 'marina' && !d.miami).map((d) => d.id));      // (HD map: the lattice runs over the Miami quarter there; its islands have no lattice canals)
        this.canals = [];
        for (let i = 2; i < nx; i += 4) {
            for (let j = 0; j < nz - 1; j++) {
                if (j % 8 === 4 || (j + 1) % 8 === 4 || HWY_EW.has(j) || HWY_EW.has(j + 1)) continue;     // (the cross streets)
                const a = j * nx + i, b = a + nx;
                const x0 = this.lx[a], z0 = this.lz[a], x1 = this.lx[b], z1 = this.lz[b];
                const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
                if (!marina.has(this.district(mx, mz)) && !marina.has(this.district(mx, mz - P))) continue;
                const inl = this.inland(mx, mz);
                if (inl > 600 || inl < -60) continue;
                this.canals.push({ i, j, x0, z0, x1, z1 });
                // (rounded where it stops, square where it goes on)
                const endA = (j % 8 === 5) || HWY_EW.has(j - 1), endB = ((j + 2) % 8 === 4) || HWY_EW.has(j + 2);
                const ci0 = Math.max(0, Math.floor((Math.min(x0, x1) - HW - 4 - WORLD.x0) / WORLD.cell)), ci1 = Math.min(HM_NX - 1, Math.ceil((Math.max(x0, x1) + HW + 4 - WORLD.x0) / WORLD.cell));
                const cj0 = Math.max(0, Math.floor((Math.min(z0, z1) - WORLD.z0) / WORLD.cell)), cj1 = Math.min(HM_NZ - 1, Math.ceil((Math.max(z0, z1) - WORLD.z0) / WORLD.cell));
                for (let jj = cj0; jj <= cj1; jj++) for (let ii = ci0; ii <= ci1; ii++) {
                    const x = WORLD.x0 + ii * WORLD.cell, z = WORLD.z0 + jj * WORLD.cell;
                    const t = clamp((z - z0) / (z1 - z0), 0, 1);
                    let d = Math.abs(x - lerp(x0, x1, t));
                    // the ends: rounded at the last lattice point before a cross street
                    const ea = z - z0, eb = z1 - z;
                    if (endA && ea < HW) d = Math.max(d, Math.hypot(d, HW - ea));
                    if (endB && eb < HW) d = Math.max(d, Math.hypot(d, HW - eb));
                    if (d >= HW + 3) continue;
                    const k = jj * HM_NX + ii;
                    const bed = d < HW - 4 ? -3.2 : lerp(-3.2, 0.6, smoothstep(HW - 4, HW + 3, d));
                    if (bed < hm[k]) hm[k] = bed;
                }
            }
        }
    }

    // How much a spot is swamp, 0..1 (from the map made with the terrain).
    swampAt(x, z) {
        if (!this.swmap) return swampMask(x, z, this.cityDepth(x, z, -1000));
        const i = Math.floor((x - WORLD.x0) / 16), j = Math.floor((z - WORLD.z0) / 16);
        if (i < 0 || j < 0 || i >= this.sW || j >= this.sH) return 0;
        return this.swmap[j * this.sW + i] / 255;
    }
    // The canals of the swamp: along the west side of the Tamiami Trail and beside every
    // levee (north of an east-west one, west of a north-south one), 18 m wide and 2.6 m
    // deep, dug where the road crosses the marsh; where another road crosses a canal it goes
    // under it through a culvert (the canal stops short of the road and a culvert stands
    // there), and every few pieces a lock. Lists: plan.swampCanals, .culverts, .locks.
    carveSwampCanals() {
        const hm = this.hm, cell = WORLD.cell, HW = CANAL.hw;
        this.swampCanals = []; this.culverts = []; this.locks = [];
        for (const e of this.edges) {
            const A = this.nodes[e.a], B = this.nodes[e.b];
            const idx = e.ew ? A.gj : A.gi;
            const isTrail = !e.ew && idx === US41.idx && e.cls === ROAD.HIGHWAY.id;
            if (!isTrail && !(e.cls === ROAD.DIRT.id && isLevee(e.ew, idx))) continue;
            const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
            if (this.swampAt(mx, mz) < 0.6) continue;
            const ox = e.ew ? 0 : CANAL.off, oz = e.ew ? CANAL.off : 0;
            // where a road crosses the canal's line at either end: a culvert, and the canal stops short
            const crossed = (n) => (e.ew ? n.arms[0] >= 0 || n.arms[2] >= 0 : n.arms[1] >= 0 || n.arms[3] >= 0);
            const cutA = crossed(A) ? 30 : 0, cutB = crossed(B) ? 30 : 0;
            const ax = A.x + ox, az = A.z + oz, bx = B.x + ox, bz = B.z + oz;
            const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
            const c = { x0: ax + ux * cutA, z0: az + uz * cutA, x1: bx - ux * cutB, z1: bz - uz * cutB, edge: e.id, ew: e.ew, trail: isTrail };
            this.swampCanals.push(c);
            if (cutA) this.culverts.push({ x: ax, z: az, yaw: e.ew ? Math.PI / 2 : 0, edge: e.id });
            if (cutB) this.culverts.push({ x: bx, z: bz, yaw: e.ew ? Math.PI / 2 : 0, edge: e.id });
            if (isTrail && A.gj % 12 === 6) this.locks.push({ x: (c.x0 + c.x1) / 2, z: (c.z0 + c.z1) / 2, yaw: 0 });
            const r = HW + 5;
            const i0 = Math.max(0, Math.floor((Math.min(c.x0, c.x1) - r - WORLD.x0) / cell)), i1 = Math.min(HM_NX - 1, Math.ceil((Math.max(c.x0, c.x1) + r - WORLD.x0) / cell));
            const j0 = Math.max(0, Math.floor((Math.min(c.z0, c.z1) - r - WORLD.z0) / cell)), j1 = Math.min(HM_NZ - 1, Math.ceil((Math.max(c.z0, c.z1) + r - WORLD.z0) / cell));
            const dx = c.x1 - c.x0, dz = c.z1 - c.z0, l2 = dx * dx + dz * dz || 1;
            for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
                const x = WORLD.x0 + i * cell, z = WORLD.z0 + j * cell;
                const tt = ((x - c.x0) * dx + (z - c.z0) * dz) / l2;
                const t = clamp(tt, 0, 1);
                let d = Math.hypot(x - c.x0 - dx * t, z - c.z0 - dz * t);
                if (d >= r) continue;
                const k = j * HM_NX + i;
                const bed = d < HW - 3 ? CANAL.bed : lerp(CANAL.bed, 0.25, smoothstep(HW - 3, HW + 4, d));
                if (bed < hm[k]) hm[k] = bed;
            }
        }
    }

    // Measured land (above the sea, the mountain lake left out) per county, in km2.
    measure() {
        const a = [0, 0, 0, 0];
        const C = 16;
        for (let j = 0; j < this.dH; j++) for (let i = 0; i < this.dW; i++) {
            const d = this.dmap[j * this.dW + i];
            if (d === D.SEA) continue;
            const x = WORLD.x0 + i * C + C / 2, z = WORLD.z0 + j * C + C / 2;
            if (this.heightRaw(x, z) < 0.3) continue;
            if ((x - LAKE.x) ** 2 + (z - LAKE.z) ** 2 < LAKE.r * LAKE.r && this.heightRaw(x, z) < LAKE.level) continue;
            a[DISTRICTS[d].county] += C * C;
        }
        this.countyAreas = a.map((v) => Math.round(v / 1e4) / 100);
        // the swamp, water and all (world/everglades/): cells more than half swamp
        let sw = 0;
        for (let k = 0; k < this.swmap.length; k++) if (this.swmap[k] > 127 && this.dmap[k] !== D.SEA && SWAMP_KINDS.has(DISTRICTS[this.dmap[k]].kind)) sw += C * C;
        this.swampArea = Math.round(sw / 1e4) / 100;
        this.viewSpots = {
            suburb: { x: DISTRICTS[D.MAPLE_GLEN].seed[0], z: DISTRICTS[D.MAPLE_GLEN].seed[1] },
            village: { x: DISTRICTS[D.BRIGHTWATER].seed[0], z: DISTRICTS[D.BRIGHTWATER].seed[1] },
            rural: { x: DISTRICTS[D.AMBER_FIELDS].seed[0] - 60, z: DISTRICTS[D.AMBER_FIELDS].seed[1] },
            town: { x: DISTRICTS[D.CEDAR_FORK].seed[0], z: DISTRICTS[D.CEDAR_FORK].seed[1] + 60 },
            farm: { x: DISTRICTS[D.AMBER_FIELDS].seed[0] - 300, z: DISTRICTS[D.AMBER_FIELDS].seed[1] - 300 },
            forest: { x: DISTRICTS[D.BLACKPINE].seed[0], z: DISTRICTS[D.BLACKPINE].seed[1] },
            midtown: { x: DISTRICTS[D.MIDTOWN].seed[0], z: DISTRICTS[D.MIDTOWN].seed[1] },
            // the coastal city round the old island
            beach: { x: DISTRICTS[D.CORAL_BEACH].seed[0], z: DISTRICTS[D.CORAL_BEACH].seed[1] - 150 },
            marina: { x: DISTRICTS[D.PALM_ISLES].seed[0], z: DISTRICTS[D.PALM_ISLES].seed[1] },
            towers: { x: DISTRICTS[D.BAYFRONT].seed[0], z: DISTRICTS[D.BAYFRONT].seed[1] },
            port: { x: DISTRICTS[D.SEAPORT].seed[0], z: DISTRICTS[D.SEAPORT].seed[1] },
            airport: { x: AIRPORT.x, z: AIRPORT.z - 120 },
            stadium: { x: DISTRICTS[D.FOUNDERS_PARK].seed[0], z: DISTRICTS[D.FOUNDERS_PARK].seed[1] },
            // the swamp
            glades: { x: DISTRICTS[D.EVERGLADES].seed[0], z: DISTRICTS[D.EVERGLADES].seed[1] },
            cypress: { x: DISTRICTS[D.BIG_CYPRESS].seed[0], z: DISTRICTS[D.BIG_CYPRESS].seed[1] },
            mangrove: { x: DISTRICTS[D.MANGROVE_COAST].seed[0], z: DISTRICTS[D.MANGROVE_COAST].seed[1] },
        };
        // the Miami quarter (real places)
        if (this.miami) {
            const at = (lat, lon) => { const [x, z] = toGame(lat, lon); return { x: Math.round(x), z: Math.round(z) }; };
            Object.assign(this.viewSpots, {
                oceanDrive: at(25.7790, -80.1310), brickell: at(25.7640, -80.1915), downtownMiami: at(25.7745, -80.1890),
                littleHavana: at(25.7655, -80.2165), wynwood: at(25.8010, -80.1990), macarthur: at(25.7845, -80.1650), portMiami: at(25.7740, -80.1640),
            });
        }
    }

    district(x, z) {
        const i = Math.floor((x - WORLD.x0) / 16), j = Math.floor((z - WORLD.z0) / 16);
        if (i < 0 || j < 0 || i >= this.dW || j >= this.dH) return D.SEA;
        return this.dmap[j * this.dW + i];
    }
    // Nearest land district (for a spot in the sea, the coast's district). noKeys: as if the
    // Florida Keys were sea (what the map said before they were added).
    districtNear(x, z, noKeys = false) {
        const d = this.district(x, z);
        if (d !== D.SEA && !(noKeys && d >= KEYS_D0)) return d;
        for (let r = 16; r < 400; r += 16) {
            for (let a = 0; a < 8; a++) {
                const dd = this.district(x + Math.cos(a * 0.785) * r, z + Math.sin(a * 0.785) * r);
                if (dd !== D.SEA && !(noKeys && dd >= KEYS_D0)) return dd;
            }
        }
        return D.SEA;
    }
    // The county of a spot: 0 urban, 1 suburban, 2 rural, 3 the Keys (-1 out at sea).
    county(x, z, noKeys = false) {
        const d = this.districtNear(x, z, noKeys);
        return d === D.SEA ? -1 : DISTRICTS[d].county;
    }
    kind(x, z) {
        const d = this.district(x, z);
        return d === D.SEA ? 'sea' : DISTRICTS[d].kind;
    }
    // Metres inland, from the map made with the terrain (bilinear, 16 m).
    inland(x, z) {
        const fx = (x - WORLD.x0) / 16, fz = (z - WORLD.z0) / 16;
        let i = Math.floor(fx), j = Math.floor(fz);
        if (i < 0) i = 0; else if (i > this.sW - 2) i = this.sW - 2;
        if (j < 0) j = 0; else if (j > this.sH - 2) j = this.sH - 2;
        const tx = clamp(fx - i, 0, 1), tz = clamp(fz - j, 0, 1);
        const m = this.smap, k = j * this.sW + i;
        return (m[k] + (m[k + 1] - m[k]) * tx) * (1 - tz) + (m[k + this.sW] + (m[k + this.sW + 1] - m[k + this.sW]) * tx) * tz;
    }

    heightRaw(x, z) {
        const fx = (x - WORLD.x0) / WORLD.cell, fz = (z - WORLD.z0) / WORLD.cell;
        let i = Math.floor(fx), j = Math.floor(fz);
        if (i < 0) i = 0; else if (i > HM_NX - 2) i = HM_NX - 2;
        if (j < 0) j = 0; else if (j > HM_NZ - 2) j = HM_NZ - 2;
        const tx = clamp(fx - i, 0, 1), tz = clamp(fz - j, 0, 1);
        const hm = this.hm, k = j * HM_NX + i;
        const a = hm[k], b = hm[k + 1], c = hm[k + HM_NX], d = hm[k + HM_NX + 1];
        return (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
    }
    // Ground height (terrain only): the ground as it is drawn. The terrain's mesh (terrain.js) cuts each 4 m cell
    // into two triangles along the diagonal from (i + 1, j) to (i, j + 1); a blend of the four corners (heightRaw)
    // is up to 0.8 m off that surface on a steep bank (an embankment, a hillside), and what was set on it stood in
    // the air there (test/floating.mjs). heightRaw stays as it was for the map's own making.
    heightAt(x, z) {
        if (x < WORLD.x0 || x > WORLD.x1 || z < WORLD.z0 || z > WORLD.z1) return -40;
        const fx = (x - WORLD.x0) / WORLD.cell, fz = (z - WORLD.z0) / WORLD.cell;
        let i = Math.floor(fx), j = Math.floor(fz);
        if (i < 0) i = 0; else if (i > HM_NX - 2) i = HM_NX - 2;
        if (j < 0) j = 0; else if (j > HM_NZ - 2) j = HM_NZ - 2;
        const u = clamp(fx - i, 0, 1), w = clamp(fz - j, 0, 1);
        const hm = this.hm, k = j * HM_NX + i;
        const a = hm[k], b = hm[k + 1], c = hm[k + HM_NX], d = hm[k + HM_NX + 1];
        return u + w <= 1 ? a + (b - a) * u + (c - a) * w : d + (c - d) * (1 - u) + (b - d) * (1 - w);
    }
    normalAt(x, z, out) {
        const e = 2;
        const hx = this.heightAt(x + e, z) - this.heightAt(x - e, z);
        const hz = this.heightAt(x, z + e) - this.heightAt(x, z - e);
        out.set(-hx, 2 * e, -hz).normalize();
        return out;
    }

    // ---------------------------------------------------------------- roads
    // Lattice point (i, j): where it lies.
    gx(i) { return GRID.x0 + i * GRID.pitch; }
    gz(j) { return GRID.z0 + j * GRID.pitch; }
    px(i, j) { return this.lx[j * GRID.nx + i]; }
    pz(i, j) { return this.lz[j * GRID.nx + i]; }
    nodeId(i, j) { return j * GRID.nx + i; }

    landOK(x, z) {
        if (this.heightRaw(x, z) < 1.6) return false;
        if (this.inland(x, z) < 10) return false;
        const dx = x - LAKE.x, dz = z - LAKE.z;
        if (dx * dx + dz * dz < (LAKE.r + 25) ** 2) return false;
        return true;
    }

    buildRoads() {
        const { nx, nz } = GRID;
        const s = this.seed;
        const lx = this.lx, lz = this.lz;
        // Node heights: the terrain smoothed over the neighbourhood.
        const nh = new Float32Array(nx * nz);
        const land = new Uint8Array(nx * nz);
        const kindOf = new Array(nx * nz);
        for (let j = 0; j < nz; j++) {
            for (let i = 0; i < nx; i++) {
                const k = j * nx + i, x = lx[k], z = lz[k];
                let sum = 0, n = 0;
                for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { sum += this.heightRaw(x + a * 14, z + b * 14); n++; }
                nh[k] = Math.max(sum / n, 2.0);
                land[k] = this.landOK(x, z) ? 1 : 0;
                // a lattice point of US-1 out over the water in the Keys: the bridge's deck
                if (!MINI && !CITYMAP && !land[k] && KP.onUS1Node(i, j)) nh[k] = KP.deckY(x, z);
                // (round 23) a lattice point over a city's river (world/cities/creeks.js): a bridge's deck, high enough for a boat
                if (CREEKS_ON && !land[k] && riverAt(x, z) > 0) nh[k] = 6.5;
            }
        }
        const edges = [];
        const inRunway = (x, z) => x > RUNWAY.x0 - 60 && x < RUNWAY.x1 + 60 && Math.abs(z - RUNWAY.z) < 120;
        // (and Meridian International's: its field between the two main roads)
        const inAirport = (x, z) => { for (const A of AIRPORTS) if (Math.abs(x - A.x) < A.len / 2 + 120 && Math.abs(z - A.z) < A.b - 20) return true; return false; };
        const inPark = (x, z) => (x - PARK.x) ** 2 + (z - PARK.z) ** 2 < (PARK.r - 10) ** 2;
        const inQuarry = (x, z) => (x - QUARRY.x) ** 2 + (z - QUARRY.z) ** 2 < (QUARRY.r + 30) ** 2;
        const onHwy = (i, j) => HWY_EW.has(j) || (HWY_NS.has(i) && !(HD && j >= HD_J0)) || (i === US41.idx && j >= US41.j0 && j <= US41.j1) || (HD && !!(hdHwy(false, i, j) || hdHwy(true, j, i)));
        const tryEdge = (i0, j0, i1, j1, eastWest) => {
            const a = j0 * nx + i0, b = j1 * nx + i1;
            const x0 = lx[a], z0 = lz[a], x1 = lx[b], z1 = lz[b];
            const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
            const d = this.district(mx, mz);
            const idx = eastWest ? j0 : i0;
            const hwy = isHwy(eastWest, idx, eastWest ? i0 : j0);
            // across the swamp the highways and the levees stand on embankments over the water
            const swampRoad = (hwy || isLevee(eastWest, idx)) && this.swampAt(mx, mz) > 0.2 && this.inland(mx, mz) > 40 && this.inland(x0, z0) > 20 && this.inland(x1, z1) > 20;
            // Route 40 and two country roads cross the river on causeways; nothing else
            // goes into the water
            const wet = !land[a] || !land[b];
            let cause = !CITYMAP && eastWest && (hwy || idx % 16 === 4) && mz < -5300 && Math.abs(mx) < 1400 && this.inland(mx, mz) > -90 && this.inland(x0, z0) > -90 && this.inland(x1, z1) > -90;
            // (HD map) the Sunrise Motorway and the island's main cross streets go over Coquina Sound on causeways
            const hdE = HD && mz > HDZ.z0;
            if (hdE && !cause && eastWest && (hwy || idx % 48 === 4) && mx > 3900 && mx < 5400 && this.inland(mx, mz) > -480 && this.inland(x0, z0) > -480 && this.inland(x1, z1) > -480) cause = true;
            // US-1 in the Keys crosses the water on bridges (world/keys/)
            let us1 = !MINI && !CITYMAP && KP.onUS1(i0, j0, i1, j1, eastWest);
            let bridge = false;
            if (us1) { bridge = wet; for (let t = 0.25; t < 1 && !bridge; t += 0.25) if (!this.landOK(lerp(x0, x1, t), lerp(z0, z1, t))) bridge = true; }
            // (Route 27 on the mainland's own land stays Route 27)
            if (us1 && !bridge && !eastWest && this.shoreNew(mx, mz) > -5) us1 = false;
            // (round 23) a main line of a city's belt crosses its river (world/cities/creeks.js) on a bridge, where the water it
            // crosses is no more than four lattice steps wide and land on both sides
            let cityBridge = false;
            if (CREEKS_ON && wet && !hwy && idx % 16 === 4 && (riverAt(mx, mz) > 0 || riverAt(x0, z0) > 0 || riverAt(x1, z1) > 0)) {
                const di = eastWest ? 1 : 0, dj = eastWest ? 0 : 1;
                let n0 = 0, n1 = 0, ia = i0, ja = j0, ib = i1, jb = j1;
                while (ia >= 0 && ja >= 0 && !land[ja * nx + ia] && n0 < 6) { ia -= di; ja -= dj; n0++; }
                while (ib < nx && jb < nz && !land[jb * nx + ib] && n1 < 6) { ib += di; jb += dj; n1++; }
                if (n0 + n1 <= 4 && ia >= 0 && ja >= 0 && ib < nx && jb < nz && land[ja * nx + ia] && land[jb * nx + ib]) { bridge = true; cityBridge = true; }
            }
            if (wet && !cause && !bridge && !swampRoad) return -1;
            if (d === D.SEA && !cause && !bridge && !swampRoad) return -1;
            const ds = DISTRICTS[d === D.SEA ? (bridge && !cityBridge ? KEYS_D0 + KP.districtAlong(mx, mz) : this.districtNear(mx, mz)) : d];
            if (!ds || ds.miami) return -1;        // (the Miami quarter has its own streets: appendRoads below)
            const kind = ds.kind;
            if (!hwy) {
                if (!lineAllowed(kind, idx, eastWest, kind === 'keytown' ? mx < -5750 : ds.id % 2 === 1)) return -1;
                // side roads join a highway only on the main lines (in a town it is the main street)
                if (idx % 8 !== 4 && kind !== 'village' && kind !== 'town' && (onHwy(i0, j0) || onHwy(i1, j1))) return -1;
                if (inQuarry(mx, mz)) return -1;
                // cul-de-sacs: a residential street loses the last piece before the cross street
                if (kind === 'suburb' && idx % 8 !== 4) {
                    const along = eastWest ? i0 : j0, across = idx;
                    const flip = ds.id % 2 === 1;
                    const longSide = eastWest !== flip;      // streets of this direction are the close-set ones
                    const seg = Math.floor(along / 4);
                    if (longSide) {
                        const h = hash2(seg, across, s + 91);
                        if (h < 0.42 && along % 4 === (hash2(seg, across, s + 92) < 0.5 ? 0 : 3)) return -1;
                    } else if (hash2(Math.floor(along / 2), across, s + 93) < 0.16) return -1;
                }
                // farm tracks come and go
                if ((kind === 'farm' || kind === 'forest' || kind === 'woods') && idx % 16 !== 4 && hash2(Math.floor((eastWest ? i0 : j0) / 8), idx, s + 94) < (kind === 'farm' ? 0.35 : 0.6)) return -1;
            }
            if (inRunway(mx, mz) || inRunway(x0, z0) || inRunway(x1, z1)) return -1;
            if (!hwy && (inAirport(mx, mz) || inAirport(x0, z0) || inAirport(x1, z1))) return -1;
            if (CITYMAP && (inCityField(mx, mz, 30) || inCityField(x0, z0, 30) || inCityField(x1, z1, 30))) return -1;      // (round 23: a city's airport field)
            if (inPark(mx, mz)) return -1;
            if (!cause && !bridge && !swampRoad) for (let t = 0.25; t < 1; t += 0.25) if (!this.landOK(lerp(x0, x1, t), lerp(z0, z1, t))) return -1;
            const len = Math.hypot(x1 - x0, z1 - z0);
            const slope = Math.abs(nh[b] - nh[a]) / len;
            if (slope > (hwy ? 0.24 : 0.17)) return -1;
            let cls = hwy ? ROAD.HIGHWAY : lineClass(kind, idx);
            // through Cedar Fork and Brightwater the highway is the main street
            if (hwy && (kind === 'town' || kind === 'village')) cls = ROAD.AVENUE;
            // the Overseas Highway: two lanes (Key West's main street: an avenue)
            if (us1) cls = kind === 'keytown' && !bridge ? ROAD.AVENUE : ROAD.RURAL;
            const e = { id: edges.length, a, b, cls: cls.id, ew: eastWest, len, district: ds.id };
            if (us1) e.us1 = true;
            if (hdE) { e.hd = true; if (cause && wet) e.causeway = true; }
            if (bridge) e.bridge = true;
            if (cityBridge) { e.river = true; e.deckW = cls.width + 2.6; }
            // (round 26: a street of the world expanse's land, or of the old belt's rim that the new land opened up: numbered
            // after every street the belt had before, below)
            if (XP && CITYMAP && xpBand(mx, mz, 520)) { e.xp = true; if (xpBand(mx, mz, 0)) e.xpNew = true; }
            edges.push(e);
            return e.id;
        };
        for (let j = 0; j < nz; j++) {
            for (let i = 0; i < nx; i++) {
                if (i + 1 < nx) tryEdge(i, j, i + 1, j, true);
                if (j + 1 < nz) tryEdge(i, j, i, j + 1, false);
            }
        }
        void kindOf;
        // Keep only the largest connected network.
        const adj = Array.from({ length: nx * nz }, () => null);
        const link = (v, id) => { (adj[v] || (adj[v] = [])).push(id); };
        for (const e of edges) { link(e.a, e.id); link(e.b, e.id); }
        const comp = new Int32Array(nx * nz).fill(-1);
        let bestC = -1, bestN = 0, c = 0;
        for (let st = 0; st < nx * nz; st++) {
            if (comp[st] >= 0 || !adj[st]) continue;
            const stack = [st]; comp[st] = c; let n = 0;
            while (stack.length) {
                const v = stack.pop(); n++;
                for (const ei of adj[v]) {
                    const e = edges[ei]; const w = e.a === v ? e.b : e.a;
                    if (comp[w] < 0) { comp[w] = c; stack.push(w); }
                }
            }
            if (n > bestN) { bestN = n; bestC = c; }
            c++;
        }
        // (HD map: and the new land's own network, largest of those south of the Miami quarter: joined to
        // the rest through the quarter's streets, hdLinks below)
        let hdC = -1;
        if (HD) {
            const cnt = new Map();
            for (const e of edges) if (e.hd && comp[e.a] !== bestC) cnt.set(comp[e.a], (cnt.get(comp[e.a]) || 0) + 1);
            let bn = 0; for (const [k, v] of cnt) if (v > bn) { bn = v; hdC = k; }
        }
        // (round 21, another city: the belt's streets are in pieces, each side of a river its own; the ones
        // the region's streets go on into are kept, world/miami/region.js planLinks)
        let cityKeep = null;
        if (CITYMAP) {
            const arm = new Uint8Array(nx * nz);
            for (const e of edges) { if (e.ew) { arm[e.a] |= 2; arm[e.b] |= 8; } else { arm[e.a] |= 4; arm[e.b] |= 1; } }
            const links = this.miami.planLinks(lx, lz, nx, nz, GRID.pitch, GRID.x0, GRID.z0, (g) => arm[g]);
            cityKeep = new Set(links.map((L) => comp[L.g]));
            // (round 26: with the world expanse, a piece of the old belt that the new land now joins to the rest was left
            // out before: it is counted with the new land's streets, after the old ones, so that the old ones keep their numbers)
            if (XP) {
                const adj2 = Array.from({ length: nx * nz }, () => null), comp2 = new Int32Array(nx * nz).fill(-1);
                for (const e of edges) if (!e.xpNew) { (adj2[e.a] || (adj2[e.a] = [])).push(e.id); (adj2[e.b] || (adj2[e.b] = [])).push(e.id); }
                let c2 = 0;
                for (let st = 0; st < nx * nz; st++) {
                    if (comp2[st] >= 0 || !adj2[st]) continue;
                    const stack = [st]; comp2[st] = c2;
                    while (stack.length) { const v = stack.pop(); for (const ei of adj2[v]) { const e = edges[ei], w = e.a === v ? e.b : e.a; if (comp2[w] < 0) { comp2[w] = c2; stack.push(w); } } }
                    c2++;
                }
                const old = new Set(links.map((L) => comp2[L.g]));
                for (const e of edges) if (!e.xp && !old.has(comp2[e.a])) e.xp = true;
            }
        }
        const kept = cityKeep ? edges.filter((e) => cityKeep.has(comp[e.a])) : edges.filter((e) => comp[e.a] === bestC || (hdC >= 0 && comp[e.a] === hdC));
        // (the Keys' roads last: every road the map had before keeps its number, and so do its junctions)
        // (HD map: and the new land's after them)
        const isKeys = (e) => e.us1 || DISTRICTS[e.district].keys;
        const keep = kept.filter((e) => !isKeys(e) && !e.hd && !e.xp);
        this.keysEdge0 = keep.length;
        for (const e of kept) if (isKeys(e) && !e.hd && !e.xp) keep.push(e);
        // (round 26: the world expanse's streets after the old ones, so every street the belt had keeps its number)
        this.xpEdge0 = keep.length;
        for (const e of kept) if (e.xp) keep.push(e);
        // (HD map: the new land's are numbered after the Miami quarter's, below: every old id stays as it was)
        const hdKeep = kept.filter((e) => e.hd);
        // Renumber nodes and edges.
        const nodeMap = new Int32Array(nx * nz).fill(-1);
        const nodes = [];
        const getNode = (g) => {
            let k = nodeMap[g];
            if (k < 0) {
                k = nodes.length; nodeMap[g] = k;
                const i = g % nx, j = Math.floor(g / nx);
                const d = this.districtNear(lx[g], lz[g]);
                nodes.push({ id: k, gi: i, gj: j, x: lx[g], z: lz[g], y: nh[g], edges: [], arms: [-1, -1, -1, -1], junction: false, signal: false, district: d === D.SEA ? 0 : d });
            }
            return k;
        };
        const finalEdges = [];
        const BIG = (cl) => cl === ROAD.AVENUE.id || cl === ROAD.HIGHWAY.id;
        const addLattice = (list) => {
        const n0 = nodes.length;
        for (const e of list) {
            const a = getNode(e.a), b = getNode(e.b);
            const ne = { id: finalEdges.length, a, b, cls: e.cls, ew: e.ew, len: e.len, district: e.district };
            if (e.us1) ne.us1 = true;
            if (e.hd) { ne.hd = true; nodes[a].hd = nodes[b].hd = true; if (e.causeway) ne.causeway = true; }
            if (e.bridge) { ne.bridge = true; if (!land[e.a]) nodes[a].bridge = true; if (!land[e.b]) nodes[b].bridge = true; }
            if (e.river) { ne.river = true; ne.deckW = e.deckW; }
            finalEdges.push(ne);
            nodes[a].edges.push(ne.id); nodes[b].edges.push(ne.id);
            // arms: 0 north (-z), 1 east (+x), 2 south (+z), 3 west (-x)
            if (e.ew) { nodes[a].arms[1] = ne.id; nodes[b].arms[3] = ne.id; }
            else { nodes[a].arms[2] = ne.id; nodes[b].arms[0] = ne.id; }
        }
        for (let q = n0; q < nodes.length; q++) {
            const n = nodes[q];
            const deg = n.edges.length;
            const straight = deg === 2 && ((n.arms[0] >= 0 && n.arms[2] >= 0) || (n.arms[1] >= 0 && n.arms[3] >= 0));
            n.junction = !(straight && finalEdges[n.edges[0]].cls === finalEdges[n.edges[1]].cls);
            // Half sizes of the junction box (the widest road on each axis).
            let wx = 0, wz = 0;
            for (let k = 0; k < 4; k++) {
                const ei = n.arms[k]; if (ei < 0) continue;
                const w = ROAD_BY_ID[finalEdges[ei].cls].width;
                if (k === 0 || k === 2) wx = Math.max(wx, w); else wz = Math.max(wz, w);
            }
            n.hx = wx / 2; n.hz = wz / 2;   // half extent along x is set by north-south roads
            if (!n.junction) { n.hx = n.hz = 0; }
            const ds = DISTRICTS[n.district];
            const big = n.edges.some((ei) => BIG(finalEdges[ei].cls));
            const paved = n.edges.filter((ei) => finalEdges[ei].cls !== ROAD.DIRT.id).length;
            if (ds.id < 8) {
                // the city as it was
                const urban = n.district !== D.PINE_RIDGE && n.district !== D.AIRFIELD && n.district !== D.SUNSET_HILLS;
                n.signal = n.junction && deg >= 3 && (big || (urban && deg === 4 && n.district !== D.OLD_QUARTER));
            } else if (ds.county === COUNTY.RURAL && ds.kind !== 'town') {
                n.signal = false;       // country junctions: give way
            } else {
                const collectors = n.edges.filter((ei) => finalEdges[ei].cls === ROAD.STREET.id || BIG(finalEdges[ei].cls)).length;
                n.signal = n.junction && paved >= 3 && ((big && collectors >= 3) || (SIGNAL_ALL.has(ds.kind) && deg === 4) || (ds.kind === 'suburb' && collectors === 4));
            }
            n.phaseOffset = (n.gi * 7 + n.gj * 13) % 4;
            n.dead = deg === 1;
        }
        };
        addLattice(keep);
        this.nodes = nodes;
        this.edges = finalEdges;
        this.gridNode = nodeMap;
        this.edgeH = new Int32Array(nx * nz).fill(-1);
        this.edgeV = new Int32Array(nx * nz).fill(-1);
        for (const e of finalEdges) {
            const A = nodes[e.a];
            if (e.ew) this.edgeH[A.gj * nx + A.gi] = e.id; else this.edgeV[A.gj * nx + A.gi] = e.id;
        }
        this.indexBridges();
        // The Miami quarter's streets join the same network (nodes and edges after the
        // lattice's, so that every id above stays as it was), with the causeways to the island.
        if (this.miami) this.miami.appendRoads(this, ROAD, ROAD_BY_ID, D, DISTRICTS);
        if (CITYMAP) this.indexBridges();      // (round 21: a city's river crossings are bridges, among the region's roads)
        // (HD map) the new land's lattice streets after everything else, then the bridge and the causeway
        // from the quarter to them
        if (HD) {
            this.hdEdge0 = finalEdges.length; this.hdNode0 = nodes.length;
            addLattice(hdKeep);
            for (let k = this.hdEdge0; k < finalEdges.length; k++) {
                const e = finalEdges[k], A = nodes[e.a];
                if (e.ew) this.edgeH[A.gj * nx + A.gi] = e.id; else this.edgeV[A.gj * nx + A.gi] = e.id;
            }
            if (this.miami) this.hdLinks();
        }
    }

    // (HD map) The links from the Miami quarter to the new land (world/hd/hdplan.js HD_LINKS): from a quarter
    // street near `from` with no road on the side facing the new land, an avenue on an embankment to the
    // new land's northernmost street near `to`. Built as the quarter's own causeways are (its nodes and
    // edges, drawn by world/miami/build.js), so the quarter's index is made again with them.
    hdLinks() {
        const M = this.miami, nodes = this.nodes;
        this.hdLinkList = [];
        for (const L of HD_LINKS) {
            const [fx, fz] = L.from, [tx, tz] = L.to;
            let q = null, qs = -1e9;
            for (const n of nodes) {
                if (!n.miami || n.causewayNode || n.arms[2] >= 0 || n.edges.length > 3 || Math.hypot(n.x - fx, n.z - fz) > 900 || M.districtAt(n.x, n.z) === 255) continue;
                const cl = n.edges.length ? this.edges[n.edges[0]].cls : 6;
                const score = n.z - Math.abs(n.x - fx) * 0.7 + (cl === ROAD.AVENUE.id ? 120 : cl === ROAD.STREET.id ? 60 : 0);
                if (score > qs) { qs = score; q = n; }
            }
            let h = null, hs = -1e9;
            for (let k = this.hdEdge0; k < this.edges.length; k++) {
                const e = this.edges[k];
                if (!e.hd || e.miami) continue;
                for (const v of [e.a, e.b]) {
                    const n = nodes[v];
                    if (n.arms[0] >= 0 || Math.hypot(n.x - tx, n.z - tz) > 1400) continue;
                    const big = n.edges.some((ei) => this.edges[ei].cls === ROAD.HIGHWAY.id || this.edges[ei].cls === ROAD.AVENUE.id);
                    const sc = -n.z - Math.abs(n.x - tx) * 1.2 + (big ? 200 : 0);
                    if (sc > hs) { hs = sc; h = n; }
                }
            }
            if (!q || !h) continue;
            const len = Math.hypot(h.x - q.x, h.z - q.z), pieces = Math.max(2, Math.ceil(len / 60));
            const did = h.district;
            let prev = q;
            for (let s = 1; s <= pieces; s++) {
                let n;
                if (s === pieces) n = h;
                else {
                    const t = s / pieces;
                    n = { id: nodes.length, gi: 950 + this.hdLinkList.length, gj: 900 + s, x: q.x + (h.x - q.x) * t, z: q.z + (h.z - q.z) * t, y: q.y + (h.y - q.y) * t, edges: [], arms: [-1, -1, -1, -1], junction: false, signal: false, district: did, miami: true, causewayNode: true, hdLink: true };
                    nodes.push(n);
                }
                const id = this.edges.length;
                const e = { id, a: prev.id, b: n.id, cls: ROAD.AVENUE.id, ew: false, len: Math.hypot(n.x - prev.x, n.z - prev.z), district: did, miami: true, name: L.name, lanes: 4, oneway: 0, overWater: false, causeway: true, hdLink: true };
                this.edges.push(e);
                prev.edges.push(id); n.edges.push(id);
                prev.arms[2] = id; n.arms[0] = id;
                prev = n;
            }
            for (const ni of [q, h]) {
                const deg = ni.edges.length;
                const straight = deg === 2 && ((ni.arms[0] >= 0 && ni.arms[2] >= 0) || (ni.arms[1] >= 0 && ni.arms[3] >= 0));
                ni.junction = !(straight && this.edges[ni.edges[0]].cls === this.edges[ni.edges[1]].cls);
                let wx = 0, wz = 0;
                for (let k = 0; k < 4; k++) { const ei = ni.arms[k]; if (ei < 0) continue; const w = ROAD_BY_ID[this.edges[ei].cls].width; if (k === 0 || k === 2) wx = Math.max(wx, w); else wz = Math.max(wz, w); }
                ni.hx = ni.junction ? wx / 2 : 0; ni.hz = ni.junction ? wz / 2 : 0;
                ni.dead = false;
            }
            this.hdLinkList.push({ name: L.name, from: { x: q.x, z: q.z, node: q.id }, to: { x: h.x, z: h.z, node: h.id }, len: Math.round(len) });
        }
        M.indexMore(this, this.edges.filter((e) => e.hdLink).map((e) => e.id), this.nodes.filter((n) => n.hdLink).map((n) => n.id));
    }

    // ---------------------------------------------------------------- the Keys' bridges
    // The bridge edges of US-1 in 64 m buckets (for deckAt) and the 200 m chunks they cross
    // (a chunk of open water with a bridge in it is built like land: world/lots.js).
    indexBridges() {
        const B = 64, idx = new Map(), chunks = new Set();
        // (round 22, a city: bridgeEdges stays what it was, the river crossings, for whoever builds on them (a bridge's towers);
        // the decks over land are among the decks below)
        this.bridgeEdges = this.edges.filter((e) => e.bridge && (!CITYMAP || e.river));
        // (round 22) and the lids of a city's tunnels: the ground over a tunnel is its lid
        const decks = CITYMAP ? this.edges.filter((e) => e.bridge || e.tube) : this.bridgeEdges;
        for (const e of decks) {
            const A = this.nodes[e.a], Bn = this.nodes[e.b];
            for (let t = 0; t <= e.len + 1; t += 16) {
                const u = Math.min(1, t / e.len), x = lerp(A.x, Bn.x, u), z = lerp(A.z, Bn.z, u);
                for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
                    const k = (Math.floor(z / B) + dz + 4096) * 8192 + Math.floor(x / B) + dx + 4096;
                    let l = idx.get(k); if (!l) idx.set(k, l = []);
                    if (l[l.length - 1] !== e) l.push(e);
                }
                chunks.add((Math.floor(z / 200) + 512) * 1024 + Math.floor(x / 200) + 512);
            }
        }
        this.bridgeIdx = idx; this.bridgeChunks = chunks;
    }
    // The deck of a bridge under (x, z): its height, or -Infinity where there is none.
    // (round 22: with y, the highest deck that is not more than 1.2 m above y, so that decks one over another, and a
    // tunnel's floor under its lid, are each ground for what stands on them)
    deckAt(x, z, y = 1e9) {
        if ((!CITYMAP && z < KP.KEYS.zone.z0) || !this.bridgeIdx) return -Infinity;
        const l = this.bridgeIdx.get((Math.floor(z / 64) + 4096) * 8192 + Math.floor(x / 64) + 4096);
        if (!l) return -Infinity;
        let best = -Infinity, bestLat = 9, bestTube = false;
        for (let k = 0; k < l.length; k++) {
            const e = l[k], A = this.nodes[e.a], Bn = this.nodes[e.b];
            const ex = Bn.x - A.x, ez = Bn.z - A.z;
            const t = ((x - A.x) * ex + (z - A.z) * ez) / (ex * ex + ez * ez);
            if (t < -0.02 || t > 1.02) continue;
            // (round 22: a freeway's paved strip lies e.off metres to the right of its line)
            const sx = e.off ? -ez / e.len * e.off : 0, sz = e.off ? ex / e.len * e.off : 0;
            const ox = x - A.x - sx - ex * t, oz = z - A.z - sz - ez * t;
            // the deck is 11 m wide (the two lanes, the shoulders and the parapets) (round 21: a city's, as wide as its road)
            const hw = e.tube ? this.tubeHalf(e) + (e.cut ? 5.8 : 1.2) : e.deckW ? e.deckW / 2 + 0.1 : 5.6;
            if (ox * ox + oz * oz > hw * hw) continue;
            const tc = clamp(t, 0, 1);
            let h = e.tube ? this.lidTop(e, tc) : this.edgeHeight(e, tc);
            // (a tunnel's lid is ground only for what is on top of it: a camera high in the tube is still in the tube; under the lid, a
            // tunnel that passes over a deeper road has its own floor)
            if (h >= y + (e.tube ? 0.3 : 1.2)) { if (!e.tubeOver) continue; h = this.edgeHeight(e, tc); if (h >= y + 1.2 || ox * ox + oz * oz > (this.tubeHalf(e) + 0.3) ** 2) continue; }
            // (of two decks at nearly one height, two pieces of one bridge that overlap at a bend, the one whose middle is nearer; else the higher)
            const lr = (ox * ox + oz * oz) / (hw * hw);
            // (round 23: a deck that crosses a tunnel's lid is not a second piece of one bridge: the deck is the ground unless the
            // lid stands more than 1.5 m over it (the ground under a deck at grade was dug to just under it; the lid follows the
            // ground as it was). New York's FDR Drive over the Queens-Midtown Tunnel was given the lid, 1 to 2 m off the deck)
            if (best !== -Infinity && !!e.tube !== bestTube) {
                const deck = e.tube ? best : h, lid = e.tube ? h : best;
                const pick = deck >= lid - 1.5 ? !e.tube : !!e.tube;
                if (pick) { best = h; bestLat = lr; bestTube = !!e.tube; }
                continue;
            }
            if (h > best + 2 || (h > best - 2 && lr < bestLat)) { best = h; bestLat = lr; bestTube = !!e.tube; }
        }
        return best;
    }
    // (round 22) A tunnel: half the width of its floor, and the top of its lid at t (the natural ground over it, the
    // river's bed under the water; never less than 5.8 m above the road)
    tubeHalf(e) { return e.fw ? e.hw + 0.9 : ROAD_BY_ID[e.cls].width / 2 + ROAD_BY_ID[e.cls].walk + 0.9; }
    lidTop(e, t) {
        const A = this.nodes[e.a], B = this.nodes[e.b];
        const g = (A.gy ?? A.y) + ((B.gy ?? B.y) - (A.gy ?? A.y)) * t;
        return Math.max(g, this.edgeHeight(e, t) + 5.8);
    }
    // Is (x, z) in a cutting or a tunnel of a city (where the ground was dug below what it was)? 0 no, 1 on land (never
    // any water there), 2 under the water (a tunnel under the river)
    lowAt(x, z) {
        if (!this.lowIdx) return 0;
        const l = this.lowIdx.get((Math.floor(z / 64) + 4096) * 8192 + Math.floor(x / 64) + 4096);
        if (!l) return 0;
        let r = 0;
        for (let k = 0; k < l.length; k++) {
            const e = l[k], A = this.nodes[e.a], Bn = this.nodes[e.b];
            const ex = Bn.x - A.x, ez = Bn.z - A.z;
            const t = ((x - A.x) * ex + (z - A.z) * ez) / (ex * ex + ez * ez);
            if (t < -0.1 || t > 1.1) continue;
            const sx = e.off ? -ez / e.len * e.off : 0, sz = e.off ? ex / e.len * e.off : 0;
            const ox = x - A.x - sx - ex * t, oz = z - A.z - sz - ez * t, hw = this.tubeHalf(e) + 9;
            if (ox * ox + oz * oz > hw * hw) continue;
            const tc = clamp(t, 0, 1), g = (A.gy ?? A.y) + ((Bn.gy ?? Bn.y) - (A.gy ?? A.y)) * tc;
            // (round 23: a city whose module says `cutsDry: true` (Houston, a freeway's cutting beside a bayou's crossing) keeps
            // every open cutting dry whatever the ground beside it; a tunnel under the water as before; every other city as before)
            if (g > 0.4 || (CUTS_DRY && !e.tube)) return 1;
            r = 2;
        }
        return r;
    }
    // Is there a bridge in the 200 m chunk (ci, cj)?
    bridgeInChunk(ci, cj) { return !!this.bridgeChunks && this.bridgeChunks.has((cj + 512) * 1024 + ci + 512); }

    edgeAt(i, j, eastWest) {
        if (i < 0 || j < 0 || i >= GRID.nx || j >= GRID.nz) return null;
        const id = eastWest ? this.edgeH[j * GRID.nx + i] : this.edgeV[j * GRID.nx + i];
        return id >= 0 ? this.edges[id] : null;
    }

    // Height of the road surface along an edge at parameter t (0 at a, 1 at b).
    edgeHeight(e, t) {
        const A = this.nodes[e.a], B = this.nodes[e.b];
        // Eased so that streets meet junctions level.
        const s = t * t * (3 - 2 * t);
        return A.y + (B.y - A.y) * lerp(t, s, 0.5);
    }

    carveRoads() {
        const hm = this.hm;
        const cell = WORLD.cell;
        // Along every edge the ground is brought to the road's height: fully within `core`
        // metres of the centre line, fading out over `margin` more.
        // (round 22, a city) a carried road leaves the ground alone; a cutting or a tunnel is dug after everything else
        // (pass 1), narrow and steep-sided, so that no street beside it is undermined and none fills it in again. What
        // the ground was before is kept (lowCells, lowWas: the water's map of the ground is drawn from it, so that no
        // water stands in a cutting; world/water.js)
        const lowC = [], lowH = [], lowNear = new Map(), deckFloor = new Map();
        // (pass 1: every cutting dug, lower only, so that a deeper one's side is not filled in by its neighbour; pass 2: the
        // floor of each made exact under its own road, so that a deeper neighbour's side does not undermine it)
        for (let pass = 0; pass < (CITYMAP ? 3 : 1); pass++) {
        if (pass === 1) this.carveNodes();
        for (const e of this.edges) {
            // (a carried piece: the ground is only ever taken down to just under its deck, never raised to it, so that no ground shows through a deck that lies at the ground's level)
            if (CITYMAP && (e.span || e.tubeOver ? pass !== 1 : !!e.cut !== (pass >= 1))) continue;
            const A = this.nodes[e.a], B = this.nodes[e.b];
            const cls = ROAD_BY_ID[e.cls];
            const core = e.cut || e.span || e.tubeOver ? this.tubeHalf(e) + (pass === 2 ? 0.2 : 1.6) : e.fw ? this.tubeHalf(e) + 1.6 : cls.width / 2 + cls.walk + 1.5, margin = e.cut || e.span || e.tubeOver ? 5 : e.cls === ROAD.HIGHWAY.id ? 12 : 7;
            const r = core + margin;
            const dx = B.x - A.x, dz = B.z - A.z, l2 = dx * dx + dz * dz;
            const sx = e.off ? -dz / e.len * e.off : 0, sz = e.off ? dx / e.len * e.off : 0, Ax = A.x + sx, Az = A.z + sz;
            const i0 = Math.max(0, Math.floor((Math.min(Ax, B.x + sx) - r - WORLD.x0) / cell)), i1 = Math.min(HM_NX - 1, Math.ceil((Math.max(Ax, B.x + sx) + r - WORLD.x0) / cell));
            const j0 = Math.max(0, Math.floor((Math.min(Az, B.z + sz) - r - WORLD.z0) / cell)), j1 = Math.min(HM_NZ - 1, Math.ceil((Math.max(Az, B.z + sz) + r - WORLD.z0) / cell));
            for (let j = j0; j <= j1; j++) {
                const z = WORLD.z0 + j * cell;
                for (let i = i0; i <= i1; i++) {
                    const x = WORLD.x0 + i * cell;
                    const t = clamp(((x - Ax) * dx + (z - Az) * dz) / l2, 0, 1);
                    const ox = x - Ax - dx * t, oz = z - Az - dz * t;
                    const across = Math.sqrt(ox * ox + oz * oz);
                    if (across >= (pass === 2 ? core : r)) continue;
                    const w = 1 - smoothstep(core, r, across);
                    const k = j * HM_NX + i;
                    // (a bridge is not a causeway: the sea floor under it is left as it is; only
                    // the ends on land are raised to meet it)
                    if (e.bridge && hm[k] < 0.8) continue;
                    // (HD map: the bridge and the causeway to the new land raise the water under them and leave the land as it was)
                    if (e.hdLink) { if (hm[k] >= 0.9) continue; hm[k] = Math.max(hm[k], lerp(hm[k], this.edgeHeight(e, t) - 0.06, w)); continue; }
                    if (pass === 1) {
                        const v = lerp(hm[k], this.edgeHeight(e, t) - (e.span || e.tubeOver ? 0.35 : 0.06), w); if (v < hm[k] - 0.02) { lowC.push(k); lowH.push(hm[k]); hm[k] = v; }
                        // (round 23: the ground under a deck's own paved strip, which pass 2 must not raise again: the floor of a
                        // cutting beside it was laid over it, the FDR Drive's deck at the Battery under the ground of West Street's)
                        if ((e.span || e.tubeOver) && across < this.tubeHalf(e)) { const f = this.edgeHeight(e, t) - 0.35; if (!(deckFloor.get(k) <= f)) deckFloor.set(k, f); }
                        continue;
                    }
                    // (where two floors overlap, a ramp beside its carriageway, the cell is the floor of the road whose middle is nearer)
                    if (pass === 2) { const q = across / core; if (!(lowNear.get(k) <= q)) { lowNear.set(k, q); const f = deckFloor.get(k); hm[k] = f !== undefined ? Math.min(f, this.edgeHeight(e, t) - 0.06) : this.edgeHeight(e, t) - 0.06; } continue; }
                    hm[k] = lerp(hm[k], this.edgeHeight(e, t) - 0.06, w);
                }
            }
        }
        }
        if (CITYMAP) {
            this.lowCells = Int32Array.from(lowC); this.lowWas = Float32Array.from(lowH);
            // (the cuttings and tunnels in 64 m buckets, for lowAt)
            const idx = new Map();
            for (const e of this.edges) {
                if (!e.cut && !e.sunk && !e.tubeOver) continue;      // (and a deck that lies below the ground's level, over a cutting)
                const A = this.nodes[e.a], Bn = this.nodes[e.b];
                for (let t = 0; t <= e.len + 1; t += 16) {
                    const u = Math.min(1, t / e.len), x = lerp(A.x, Bn.x, u), z = lerp(A.z, Bn.z, u);
                    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
                        const k = (Math.floor(z / 64) + dz + 4096) * 8192 + Math.floor(x / 64) + dx + 4096;
                        let l = idx.get(k); if (!l) idx.set(k, l = []);
                        if (l[l.length - 1] !== e) l.push(e);
                    }
                }
            }
            this.lowIdx = idx.size ? idx : null;
        } else this.carveNodes();
    }
    carveNodes() {
        const hm = this.hm;
        const cell = WORLD.cell;
        // Junction squares are level.
        for (const n of this.nodes) {
            if (n.bridge || n.lift < -0.5) continue;      // (round 22: a point in a cutting is dug with its roads)
            const r = Math.max(n.hx, n.hz, 4) + 5;
            const i0 = Math.max(0, Math.floor((n.x - r - WORLD.x0) / cell)), i1 = Math.min(HM_NX - 1, Math.ceil((n.x + r - WORLD.x0) / cell));
            const j0 = Math.max(0, Math.floor((n.z - r - WORLD.z0) / cell)), j1 = Math.min(HM_NZ - 1, Math.ceil((n.z + r - WORLD.z0) / cell));
            for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
                const x = WORLD.x0 + i * cell, z = WORLD.z0 + j * cell;
                const d = Math.max(Math.abs(x - n.x), Math.abs(z - n.z));
                const w = 1 - smoothstep(r - 5, r + 3, d);
                const k = j * HM_NX + i;
                hm[k] = lerp(hm[k], n.y - 0.06, w);
            }
        }
    }

    // Where a point lies along an edge: 0 at a, 1 at b.
    edgeT(e, x, z) {
        const A = this.nodes[e.a], B = this.nodes[e.b];
        const dx = B.x - A.x, dz = B.z - A.z;
        return clamp(((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz), 0, 1);
    }
    // Road surface height at a point known to be on an edge.
    roadHeightOnEdge(e, x, z) { return this.edgeHeight(e, this.edgeT(e, x, z)); }

    // Nearest point on the network: returns {edge, x, z, t, dist}.
    // (skip: optional, edges not to return; HD map: game/actsites.js keeps the old map's places so)
    // (round 22, a city: with no `skip` given, a freeway's carriageways and ramps, tunnels and roads in a cutting are not
    // returned: nearly everything that asks is looking for a street to stand a place, a person or a parked car at. Who
    // wants every road passes Plan.ANY; who wants the road at a height asks nearestRoadAt)
    nearestRoad(x, z, maxDist = 400, skip = null) {
        const M = this.miami;
        if (skip === null && CITYMAP) skip = STREETS_ONLY;
        if (!M || !M.grid) return this.nearestLattice(x, z, maxDist, skip);
        // (deep in the Miami quarter there are no lattice streets to look through)
        // (HD map: south of the quarter the new land's lattice streets again)
        // (round 21, another city: the region is the middle of the world, the lattice streets all round it)
        const deep = CITYMAP ? inMiami(x, z, -300) : x > MIAMI.x0 + 300 && x < MIAMI.x0 + MIAMI.w + 2000 && z > MIAMI.z0 + 700 && !(HD && z > MIAMI.z0 + MIAMI.h - 200);
        let best = deep ? null : this.nearestLattice(x, z, maxDist, skip);
        if (x > MIAMI.x0 - maxDist - 900 && x < MIAMI.x0 + MIAMI.w + maxDist + 900 && z > MIAMI.z0 - maxDist - 900 && z < MIAMI.z0 + MIAMI.h + maxDist + 900) {
            const m = M.nearestEdge(this, x, z, best ? best.dist : maxDist, skip);
            if (m) best = m;
        }
        return best;
    }
    // The nearest road of any kind whose height is within a few metres of y (the deck a car is on, not the street under
    // it; the street, not the deck over it); if there is none, the nearest of any height.
    nearestRoadAt(x, z, y, maxDist = 400) {
        if (!CITYMAP) return this.nearestRoad(x, z, maxDist);
        this._atY = y;
        return this.nearestRoad(x, z, maxDist, this._skipY || (this._skipY = (e) => { const a = this.nodes[e.a].y, b = this.nodes[e.b].y, q = this._atY; return q < Math.min(a, b) - 3.5 || q > Math.max(a, b) + 3.5; })) || this.nearestRoad(x, z, maxDist, ANY_ROAD);
    }
    nearestLattice(x, z, maxDist = 400, skip = null) {
        const P = GRID.pitch;
        const i = Math.round((x - GRID.x0) / P), j = Math.round((z - GRID.z0) / P);
        let best = null, bd = maxDist;
        const R = Math.ceil((maxDist + 70) / P) + 1;
        const nodes = this.nodes;
        for (let r = 0; r <= R; r++) {
            for (let dj = -r; dj <= r; dj++) {
                const step = Math.abs(dj) === r ? 1 : 2 * r;      // the ring only
                for (let di = -r; di <= r; di += step || 1) {
                    for (let w = 0; w < 2; w++) {
                        const e = this.edgeAt(i + di, j + dj, w === 0); if (!e || (skip && skip(e))) continue;
                        const A = nodes[e.a], B = nodes[e.b];
                        const ex = B.x - A.x, ez = B.z - A.z;
                        const t = clamp(((x - A.x) * ex + (z - A.z) * ez) / (ex * ex + ez * ez), 0, 1);
                        const qx = A.x + ex * t, qz = A.z + ez * t;
                        const d = Math.hypot(qx - x, qz - z);
                        if (d < bd) { bd = d; best = { edge: e, x: qx, z: qz, t, dist: d }; }
                    }
                }
            }
            // (lattice points are up to 70 m from where a square lattice would have them)
            if (best && r * P > bd + P + 70) break;
        }
        return best;
    }
}

// (HD map) The plan as the other editions have it, for the planners of places (game/actsites.js,
// sidesites.js): south of z 14 200 there is only the sea (the height there is the height at 14 200, as
// the height map's edge gives it), and the new land's streets, bridge and causeway are not there. With
// it, every place the map had keeps its place and its id in HD; the new land's are planned after them
// on the plan itself.
// (round 22) for nearestRoad: every road; streets only (the default in a city)
export const ANY_ROAD = () => false;
const CUTS_DRY = CITYMAP && CITY_DEF.cutsDry === true;
const STREETS_ONLY = (e) => !!(e.fw || e.tube || e.cut || e.span);
export const OLD_Z1 = 14200;
export function oldView(plan) {
    if (!HD) return plan;
    const v = Object.create(plan);
    const skipNew = (e) => !!(e.hd || e.hdLink);
    v.heightRaw = (x, z) => plan.heightRaw(x, Math.min(z, OLD_Z1));
    v.heightAt = (x, z) => (z > OLD_Z1 ? -40 : plan.heightAt(x, z));
    v.district = (x, z) => (z >= OLD_Z1 ? D.SEA : plan.district(x, z));
    v.inland = (x, z) => plan.inland(x, Math.min(z, OLD_Z1));
    v.nearestRoad = (x, z, r = 400, skip = null) => plan.nearestRoad(x, z, r, skip ? (e) => skipNew(e) || skip(e) : skipNew);
    v.nearestLattice = (x, z, r = 400, skip = null) => plan.nearestLattice(x, z, r, skip ? (e) => skipNew(e) || skip(e) : skipNew);
    return v;
}

export function makeRng(seed, salt) { return new Rng((seed * 1000003 + salt) >>> 0); }
