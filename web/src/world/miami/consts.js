// The Miami quarter: where the real map lies in the game's world, and its districts.
// Shared by the converter (web/tools/miami/convert.mjs) and the game.
//
// The data covers longitude -80.232 to -80.118 and latitude 25.748 to 25.815 (Little
// Havana and Allapattah in the west to the Atlantic beach of Miami Beach in the east,
// the Design District in the north to the south end of Brickell). It is projected flat
// (1 game metre = 1 real metre, x east, z south) and put south of the Florida Keys' east-west
// row (world/keys/), beyond their zone (z 6200), across a strait: two causeways join it to
// Big Pine Key and to Islamorada (world/miami/region.js).

//
// (round 21) THE REGION MODULE OF EVERY CITY. In another city (core/city.js) the same names stand for
// that city's real-map region: AREA is its lat/lon box, MIAMI its rectangle in the game's world (the
// middle of the world: world/plan.js makes the belt round it), MIAMI_DISTRICTS its neighbourhoods
// (data/cities/<id>.js). world/region.js gives the same things under neutral names (REGION ...) for
// new code. In Miami every value below is what it always was.
import { CITYMAP, CITY_DEF, metresPerDegree } from '../../data/cities/index.js';

export const AREA = CITYMAP ? CITY_DEF.area : { w: -80.232, e: -80.118, s: 25.748, n: 25.815 };
const K = CITYMAP ? metresPerDegree(AREA) : [100303.4, 110784.4];
export const KX = K[0], KZ = K[1];          // metres per degree of longitude and latitude (Miami: at 25.78 N)
// (a city's rectangle: its middle at the world's origin, the corner on the 16 m lattice of the district map)
const CW = (AREA.e - AREA.w) * KX, CH = (AREA.n - AREA.s) * KZ;
export const MIAMI = {
    x0: CITYMAP ? -16 * Math.round(CW / 32) : -5063, z0: CITYMAP ? -16 * Math.round(CH / 32) : 6600,          // the area's north-west corner in the game
    w: CW, h: CH,
};
// game position of a real place
export const toGame = (lat, lon) => [MIAMI.x0 + (lon - AREA.w) * KX, MIAMI.z0 + (AREA.n - lat) * KZ];
export const inMiami = (x, z, m = 0) => x > MIAMI.x0 - m && x < MIAMI.x0 + MIAMI.w + m && z > MIAMI.z0 - m && z < MIAMI.z0 + MIAMI.h + m;

// The neighbourhoods as the game's districts (ids 36 and up, after the coastal ring).
// (Midtown Miami and Allapattah are names the rest of the map uses: their blocks here are
// counted as Wynwood, Santa Clara and Grapeland Heights.)
// `kind` is one of the game's district kinds, so that every rule that asks for one (the
// things to do, nightlife, traffic lights, the ground's colours) treats the real place
// like the made-up one it is most like; `miami` marks them as built from the map data
// (no lattice streets, no lots: world/miami/). lat/lon is where the name stands.
const MIAMI_OWN = [
    { name: 'Downtown', lat: 25.7745, lon: -80.1925, kind: 'towers', color: '#3f6fb8', landmark: 'Bayfront Park' },
    { name: 'Brickell', lat: 25.7615, lon: -80.1935, kind: 'towers', color: '#2f5fa8', landmark: 'the Brickell towers' },
    { name: 'Arts & Entertainment District', lat: 25.7885, lon: -80.1885, kind: 'towers', color: '#5a6fc0', landmark: 'the performing arts centre' },
    { name: 'Edgewater', lat: 25.8005, lon: -80.1875, kind: 'towers', color: '#5f86c4', landmark: 'the bayfront condos' },
    { name: 'Wynwood', lat: 25.8010, lon: -80.1990, kind: 'midtown', color: '#c86f9c', landmark: 'the warehouses' },

    { name: 'Design District', lat: 25.8130, lon: -80.1920, kind: 'midtown', color: '#9a7fb8', landmark: 'the showrooms' },
    { name: 'Overtown', lat: 25.7855, lon: -80.2005, kind: 'blocks', color: '#a8705a', landmark: 'the Lyric Theater' },
    { name: 'Health District', lat: 25.7900, lon: -80.2125, kind: 'blocks', color: '#7aa0a8', landmark: 'the hospitals' },
    { name: 'Santa Clara', lat: 25.8030, lon: -80.2120, kind: 'blocks', color: '#b08a60', landmark: 'the Metrorail station' },
    { name: 'Grapeland Heights', lat: 25.8050, lon: -80.2260, kind: 'blocks', color: '#a8906a', landmark: 'the produce market' },
    { name: 'Little Havana', lat: 25.7690, lon: -80.2140, kind: 'old', color: '#d4805a', landmark: 'Calle Ocho' },
    { name: 'The Roads', lat: 25.7575, lon: -80.2070, kind: 'villas', color: '#8fb878', landmark: 'the tree-lined roads' },
    { name: 'Shenandoah', lat: 25.7570, lon: -80.2220, kind: 'villas', color: '#9cc083', landmark: 'the bungalows' },
    { name: 'South Beach', lat: 25.7800, lon: -80.1320, kind: 'deco', color: '#f2b8c6', landmark: 'Ocean Drive' },
    { name: 'Mid-Beach', lat: 25.8090, lon: -80.1250, kind: 'deco', color: '#f0c8a8', landmark: 'the beachfront hotels' },
    { name: 'Star Island', lat: 25.7775, lon: -80.1527, kind: 'marina', color: '#6fd0c8', landmark: 'the mansions' },
    { name: 'Palm Island', lat: 25.7790, lon: -80.1585, kind: 'marina', color: '#78d4b8', landmark: 'the villas' },
    { name: 'Hibiscus Island', lat: 25.7825, lon: -80.1530, kind: 'marina', color: '#80d8c0', landmark: 'the villas' },
    { name: 'Venetian Islands', lat: 25.7905, lon: -80.1580, kind: 'marina', color: '#66c8d0', landmark: 'the Venetian Causeway' },
    { name: 'Watson Island', lat: 25.7840, lon: -80.1765, kind: 'civic', color: '#78b46e', landmark: 'the seaplane base' },
    { name: 'PortMiami', lat: 25.7735, lon: -80.1650, kind: 'port', color: '#7c8a96', landmark: 'the cruise terminals' },
    { name: 'Fisher Island', lat: 25.7605, lon: -80.1430, kind: 'marina', color: '#8ad8c8', landmark: 'the island club' },
    { name: 'Brickell Key', lat: 25.7685, lon: -80.1855, kind: 'towers', color: '#4a7fc0', landmark: 'the island towers' },
];
export const MIAMI_DISTRICTS = CITYMAP ? CITY_DEF.districts : MIAMI_OWN;
export const MIAMI_D0 = 44;          // the id of the first
export const MIAMI_SEA = CITYMAP ? ((CITY_DEF.waters && CITY_DEF.waters[0] && CITY_DEF.waters[0].name) || 'the water') : 'Biscayne Bay';
// The name of the water at a spot of a city (the nearest of the city's named waters).
export function cityWaterName(x, z) {
    const W = CITYMAP && CITY_DEF.waters; if (!W || !W.length) return MIAMI_SEA;
    let best = W[0].name, bd = 1e18;
    for (const w of W) { const p = toGame(w.lat, w.lon), d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < bd) { bd = d; best = w.name; } }
    return best;
}

// How wide a sign is for its height (the builder sizes signs by it; the slot is drawn to it).
export function signAspect(text, look) {
    const n = text.length;
    if (look === 2) return Math.max(3.2, Math.min(8, 0.48 * n + 1.2));
    if (look === 1) return Math.max(2.4, Math.min(8, 0.56 * n + 0.6));
    return Math.max(2.2, Math.min(8, 0.5 * n + 1.2));
}


// Markers moved out of districts the quarter replaced, as { what, from: [x, z], to: [x, z] }:
// none. The quarter lies south of the Keys in sea that was empty, joined to them by two
// causeways; no district was replaced, so every mission, activity, safehouse, shop and
// property marker of the map is where it was (game/actsites.js, game/stylesites.js and
// game/bodyshop.js plan the old map first, exactly as before, then the Keys, and the quarter
// after them).
// (the Keys' zone ends here: nothing of the quarter, its bay or its strait is written north of it)
export const KEYS_Z1 = 6200;
export const MOVED_MARKERS = [];
