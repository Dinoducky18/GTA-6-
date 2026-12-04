// The city is Miami: the names of its districts, its counties, its main roads, its
// landmarks and its police, as plain lettering and text. Display names only: every
// internal id (district ids, county numbers, mission ids, race ids, saves) is as it was,
// so old saves load. Plain data and plain functions: node.js reads it (plan.js uses it).
//
//   DISTRICT_NAMES[id]   the Miami name of each district of world/plan.js
//   COUNTY_NAMES[c]      the three counties' names
//   miamify(text)        a text with the old names put right ("Old Quarter" -> "Little Haiti")
//   miamifyData(obj)     the same for every string of a plain data object (once)
//   streetName(plan, edge)   a Miami street name for a road (nav.js streetAt)

export const CITY = 'Miami';
export const POLICE = 'Miami-Dade Police';
export const SEA = 'Biscayne Bay';

// [old name, Miami name]; the id is the district's id in world/plan.js DISTRICTS
// (the six coastal districts, ids 30 to 35, keep their names: a real-layout Miami quarter
// from map data replaces them in another piece of work, which names them; the names here do
// not clash with its South Beach, Miami Beach, Brickell, Downtown Miami, Wynwood, Overtown,
// Little Havana, Star Island, Venetian Islands, Watson Island or PortMiami)
export const DISTRICT_NAMES = {
    0: 'Coral Gables', 1: 'Miami River', 2: 'Key Biscayne', 3: 'Little Haiti', 4: 'Pinecrest', 5: 'Medley',
    6: 'Tamiami Airfield', 7: 'Coconut Grove', 8: 'Midtown Miami', 9: 'Allapattah', 10: 'Opa-locka',
    11: 'Kendall', 12: 'Doral', 13: 'Hialeah', 14: 'Miami Lakes', 15: 'Doral Greens', 16: 'Aventura',
    17: 'Homestead', 18: 'Redland', 19: 'Harlow Lake', 20: 'The Everglades', 21: 'Krome Quarry', 22: 'Naranja',
    23: 'North Miami', 24: 'University Park', 25: 'Little River', 26: 'Westchester', 27: 'Miami Gardens',
    28: 'Redland Farms', 29: 'Big Cypress',
};
// what each district is known for, where the old line named an invented landmark
export const LANDMARKS = {
    0: 'the tower on Ponce de Leon', 2: 'the big wheel', 3: 'the clock tower', 4: 'the hillside sign', 7: 'the fire lookout', 16: 'the lighthouse',
};
export const COUNTY_NAMES = ['Miami-Dade', 'West Dade', 'South Dade'];
export const COUNTY_LONG = ['Miami-Dade: the city of Miami', 'West Dade: Kendall, Doral and Hialeah', 'South Dade: Homestead and the Everglades edge'];

// The old names in any text, longest first (a text is put right once).
const OLD = [
    ['Port Meridian Bay', SEA], ['Port Meridian', CITY], ['Meridian County', 'Miami-Dade County'], ['Brightwater County', 'West Dade'], ['Cedar Fork County', 'South Dade'],
    // (the coastal ring keeps its names until the real quarter replaces it)
    ['Meridian International', 'Meridian International'], ['Meridian Intl', 'Meridian Intl'], ['Meridian General', 'Jackson Memorial'],
    ['Downtown Core', 'Coral Gables'], ['The Boardwalk', 'Key Biscayne'], ['the Boardwalk', 'Key Biscayne'], ['the Old Quarter', 'Little Haiti'], ['Old Quarter', 'Little Haiti'],
    ['Sunset Hills', 'Pinecrest'], ['The Airfield', 'Tamiami Airfield'], ['the Rustbelt', 'Medley'], ['Pine Ridge', 'Coconut Grove'], ['Foundry Row', 'Opa-locka'],
    ['Brightwater Greens', 'Doral Greens'], ['Maple Glen', 'Doral'], ['Willow Creek', 'Miami Lakes'], ['Amber Fields', 'Redland'],
    ['Blackpine Forest', 'the Everglades'], ['Stonecut Quarry', 'Krome Quarry'], ['Golden Plains', 'Redland Farms'], ['North Hollow', 'Big Cypress'],
    ['College Park', 'University Park'], ['Harborside', 'Miami River'], ['Rustbelt', 'Medley'], ['Northgate', 'Allapattah'], ['Uptown', 'North Miami'], ['Fairview', 'Hialeah'],
    ['Northshore', 'Aventura'], ['Millbrook', 'Naranja'], ['Oakmont', 'Westchester'], ['Elmwood', 'Miami Gardens'], ['Ironworks', 'Little River'],
    ['Midtown', 'Midtown Miami'], ['Brightwater', 'Kendall'], ['Cedar Fork', 'Homestead'],
    ['Meridian', 'Miami'],
];
const RX = new RegExp(`\\b(${OLD.map(([o]) => o.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b(?! Miami\\b)`, 'g');
const MAP = new Map(OLD);
const cache = new Map();
// (round 21) Another city: the Miami names in the game's written texts (missions, lines, the phone) become
// that city's. world/plan.js gives the pairs once it knows which district of the city stands for each
// of Miami's (the city, its police, its water, the state, the four people's names). Names the world makes
// in a city are already the city's own and never come through here (miami_apply.js installMiami).
let RX2 = null, MAP2 = null, RXRUN = null, RUNNAME = '';
export function setCityNames(pairs, cityName) {
    MAP2 = new Map(pairs.filter(([a, b]) => a && b && a !== b));
    const keys = [...MAP2.keys()].sort((a, b) => b.length - a.length).map((o) => o.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    RX2 = keys.length ? new RegExp(`\\b(${keys.join('|')})\\b`, 'g') : null;
    RXRUN = /\b(Port Meridian|Meridian|Miami-Dade|Miami)\b/g; RUNNAME = cityName;
    cache.clear();
}
// a name the world made while the map was built, in another city: only the city's own name is put right
export const cityRunName = (t) => (RXRUN && typeof t === 'string' ? t.replace(RXRUN, RUNNAME) : t);
export const inOtherCity = () => !!RXRUN;
export function miamify(t) {
    if (typeof t !== 'string' || t.length < 4) return t;
    let r = cache.get(t);
    if (r !== undefined) return r;
    r = t.replace(RX, (m) => MAP.get(m) || m);
    if (RX2) r = r.replace(RX2, (m) => MAP2.get(m) || m);      // (round 21: another city's names on top)
    if (cache.size < 4000) cache.set(t, r);
    return r;
}
// Every string of a plain data object (arrays and plain objects; functions, three.js
// objects and anything already seen are left alone). Keys are never changed.
export function miamifyData(obj, seen = new WeakSet(), depth = 0) {
    if (!obj || typeof obj !== 'object' || seen.has(obj) || depth > 12) return obj;
    const proto = Object.getPrototypeOf(obj);
    if (proto !== Object.prototype && proto !== Array.prototype && proto !== null && !(obj instanceof Map)) return obj;
    seen.add(obj);
    if (obj instanceof Map) { for (const [k, v] of obj) { if (typeof v === 'string') obj.set(k, miamify(v)); else miamifyData(v, seen, depth + 1); } return obj; }
    for (const k of Object.keys(obj)) {
        const v = obj[k];
        if (typeof v === 'string') { if (!/^(id|key|kind|cat|type|icon|mesh|roster|cut|slot|unlock|deck|voice|who)$/.test(k)) obj[k] = miamify(v); } else if (v && typeof v === 'object') miamifyData(v, seen, depth + 1);
    }
    return obj;
}

// ---------------------------------------------------------------------- the roads
// The plan's five highways (world/plan.js HIGHWAYS, by their internal names).
export const HIGHWAY_NAMES = { 'Route 9': 'I-95', 'Route 12': 'Dolphin Expressway (SR 836)', 'Route 40': "Florida's Turnpike", 'Route 3': 'US-1 (South Dixie Highway)', 'Route 27': 'US-27 (Okeechobee Road)' };
const ord = (n) => { const t = n % 100; return `${n}${t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd', 'th', 'th', 'th', 'th', 'th', 'th'][n % 10]}`; };
// Miami's grid: streets north and south of Flagler Street, avenues east and west of Miami
// Avenue (here: of Downtown's middle). East-west roads are streets, north-south avenues.
// plan: world/plan.js plan; e: a road edge; A, B its nodes; DISTRICTS, HIGHWAYS from plan.js.
export function streetName(plan, e, DISTRICTS, HIGHWAYS, ROAD) {
    const A = plan.nodes[e.a], B = plan.nodes[e.b];
    const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
    if (ROAD && e.cls === ROAD.HIGHWAY.id && HIGHWAYS) {
        const h = HIGHWAYS.find((hw) => hw.ew === !!e.ew && hw.idx === (e.ew ? A.gj : A.gi));
        if (h) return HIGHWAY_NAMES[h.name] || h.name;
    }
    const ds = DISTRICTS[plan.district(mx, mz)];
    // (the coastal ring, South Beach to Founders Park, is named by the real-layout quarter that replaces it: Miami's grid here)
    // over the water to Key Biscayne: the Rickenbacker Causeway
    if (plan.heightRaw && plan.heightRaw(mx, mz) < 0.3 && ds && ds.kind === 'beach') return 'Rickenbacker Causeway';
    const D0 = DISTRICTS[0].seed, north = mz < D0[1], east = mx > D0[0];
    const gi = A.gi | 0, gj = A.gj | 0, kind = ds ? ds.kind : '';
    const inland = plan.inland ? plan.inland(mx, mz) : 999;
    const big = ROAD && e.cls === ROAD.AVENUE.id;
    if (e.ew) {
        if (kind === 'old' && big) return 'NE 54th Street';
        // (a real street's name on one line in about a kilometre, never on every parallel street)
        if (kind === 'downtown' && gj % 23 === 5) return 'Miracle Mile';
        if (kind === 'villas' && gj % 23 === 11) return 'Coral Way';
        const n = 1 + Math.abs(gj - 60) % 79;
        if (ds && ds.county === 1) return `${north ? 'NW' : 'SW'} ${ord(40 + (gj % 80) * 2)} Street`;
        if (ds && ds.county === 2) return gj % 29 === 4 ? 'Mowry Drive' : `SW ${ord(200 + (gj % 60) * 4)} Street`;
        return `${north ? (east ? 'NE' : 'NW') : (east ? 'SE' : 'SW')} ${ord(n)} Street`;
    }
    if (kind === 'downtown' && gi % 23 === 9) return 'Ponce de Leon Boulevard';
    if (kind === 'beach' && inland < 150) return 'Crandon Boulevard';
    if (kind === 'villas' && gi % 23 === 4) return 'Old Cutler Road';
    if (kind === 'villas' && gi % 23 === 15) return 'Granada Boulevard';
    if (kind === 'ridge' && gi % 23 === 6) return 'Main Highway';
    if (kind === 'old') return gi % 23 === 7 ? 'NE 2nd Avenue' : `NE ${ord(1 + (gi % 15) * 2)} Avenue`;
    if (ds && ds.county === 1) return `${north ? 'NW' : 'SW'} ${ord(87 + (gi % 70) * 2)} Avenue`;
    if (ds && ds.county === 2) return gi % 29 === 3 ? 'Krome Avenue' : `SW ${ord(137 + (gi % 50) * 2)} Avenue`;
    const n = 1 + Math.abs(gi - 60) % 57;
    return `${north ? (east ? 'NE' : 'NW') : (east ? 'SE' : 'SW')} ${ord(n)} Avenue`;
}

// ---------------------------------------------------------------------- the look
// Florida plates (the cars' lettering, vehicles/cardecals.js and the body shops' plates).
export const PLATE = { band: '#ffffff', bandText: '#1f6b3a', top: 'FLORIDA', text: '#1f6b3a', foot: 'SUNSHINE STATE', yellow: '#f4f4ef' };
