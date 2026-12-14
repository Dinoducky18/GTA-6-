// Round 26 (sbs-r26-mini): the Mini edition's bigger map, its "Modern" look and its wider set of things to do, in one
// place so that the other sessions of the round merge cleanly (core/edition.js reads everything from here; this file
// imports nothing).
//
// The look (Settings, Picture, "Mini look"; stored as sbs.mini.look, read once at the start; a restart applies it):
//   modern   (default) the game's own lit pipeline: textures painted in the browser at the first start and kept in
//            IndexedDB (assets/proctex.js), sun shadows (one cascade), bloom, tone mapping with the natural grade, a sky
//            with clouds, reflections of the sky on glass, water and cars, lit windows and street lamps at night, the
//            far ring of skyline. Held at 27 frames a second or better by the frame guard (core/miniguard.js).
//   classic  the look of rounds 15 to 25 ("Potato": simple lit materials, no passes, fixed midday): for the weakest
//            machines, chosen by hand or offered by the guard when even its lowest step misses the floor.
// (?minilook=classic or ?minilook=modern in the address overrides the stored choice, for the tests.)
//
// The map: the whole of the old island (its eight districts: Downtown Core, Harborside, the Boardwalk, the Old
// Quarter, Sunset Hills, Rustbelt, the Airfield and Pine Ridge: city, docks, beach, hills, forest and an airfield)
// instead of 1 km x 1 km of Downtown. The sea is still the edge all round. No texture or model file is added: the
// island is planned and built by the game's own rules, as in the Full edition before the Miami map data.

const ED = typeof window !== 'undefined' ? window.__NH_EDITION : (typeof self !== 'undefined' ? self.__NH_EDITION : '');
const IS_MINI = ED === 'mini';
export const MINI_LOOK_KEY = 'sbs.mini.look';
function storedLook() {
    try {
        const q = typeof location !== 'undefined' ? /[?&]minilook=(classic|modern|retro)(&|$)/.exec(location.search || '') : null;
        if (q) return q[1];
    } catch (e) { /* no address */ }
    try { const v = typeof localStorage !== 'undefined' ? localStorage.getItem(MINI_LOOK_KEY) : null; return v === 'classic' || v === 'retro' ? v : 'modern'; } catch (e) { return 'modern'; }
}
export const MINI_LOOK = IS_MINI ? storedLook() : 'modern';
export const MINI_CLASSIC = IS_MINI && MINI_LOOK === 'classic';
// (round 29) Retro: Classic's simple materials drawn at 480 x 270 or 640 x 360, stretched to the window with square pixels, in a
// limited palette with an ordered dither (render/grade.js, main.js): the fastest look, for laptops that cannot hold Modern
export const MINI_RETRO = IS_MINI && MINI_LOOK === 'retro';
export const MINI_MODERN = IS_MINI && !MINI_CLASSIC && !MINI_RETRO;
export const MINI_LOOK_CHOSEN = (() => { try { return IS_MINI && typeof localStorage !== 'undefined' && localStorage.getItem(MINI_LOOK_KEY) !== null; } catch (e) { return false; } })();
export function setMiniLook(look) { try { localStorage.setItem(MINI_LOOK_KEY, look === 'classic' || look === 'retro' ? look : 'modern'); return true; } catch (e) { return false; } }

// The detailed surfaces (assets/proctex.js: painted texture sets with relief and roughness, through the photographic
// pipeline): about 60 % more drawing time than the plain painted look on the reference machine, so they are an upgrade the
// frame guard turns on only where the first play session showed the room for them (core/miniguard.js), remembered as
// sbs.mini.surf ('on' or 'off'; Settings, "Surface detail" sets it by hand). Read once at the start; a restart applies it.
export const MINI_SURF_KEY = 'sbs.mini.surf';
function storedSurf() {
    try { const q = typeof location !== 'undefined' ? /[?&]minitex=(on|off)(&|$)/.exec(location.search || '') : null; if (q) return q[1]; } catch (e) { /* no address */ }
    try { const v = typeof localStorage !== 'undefined' ? localStorage.getItem(MINI_SURF_KEY) : null; return v === 'on' || v === 'off' ? v : ''; } catch (e) { return ''; }
}
export const MINI_SURF = IS_MINI ? storedSurf() : '';          // '' : not decided yet (the first play session decides)
export const MINI_SURF_ON = MINI_MODERN && MINI_SURF === 'on';
export function setMiniSurf(v) { try { localStorage.setItem(MINI_SURF_KEY, v === 'on' ? 'on' : 'off'); return true; } catch (e) { return false; } }

// ---- the map
// The land (the island's own coast; this box only trims the farthest noise of its outline) and the playable box (the
// edge holds boats and aircraft 350 m outside it). Round 15 to 25: { x0: -600, x1: 400, z0: 250, z1: 1250 }.
export const MINI26_ISLE = { x0: -1980, x1: 1980, z0: -1360, z1: 1360 };
export const MINI26_BOUNDS = { x0: -2040, x1: 2040, z0: -1420, z1: 1420 };
// The planned world (world/plan.js WORLD): corners on the full map's 256 m lattice (x from -6800, z from -10480), so
// the 16 m and 4 m grids line up as in the other editions. Round 15 to 25: { x0: -1168, z0: -240, x1: 880, z1: 1808 }.
export const MINI26_WORLD = { x0: -2448, z0: -1776, x1: 2416, z1: 1808, cell: 4 };

// Every kind of place a mission or activity names, looked for in the island district of that kind (round 15 to 25 sent
// every one of them to Downtown). The island's own kinds map to themselves and are not listed.
export const MINI26_DISTRICT_MAP = {
    midtown: 'downtown', towers: 'downtown', civic: 'downtown', blocks: 'old', foundry: 'industry', port: 'docks', deco: 'beach', marina: 'docks',
    airport: 'airfield', quarry: 'ridge', village: 'villas', town: 'old', suburb: 'villas', golf: 'villas', farm: 'ridge', woods: 'ridge', forest: 'ridge',
    glades: 'ridge', cypress: 'ridge', mangrove: 'beach', keytown: 'beach', keys: 'beach',
};

// ---- things to do
// The kinds of places over the map that are played (activities_map.js MAPKIND). Round 15 to 25: sprint, circuit, trial,
// drag, taxi, range. Added: off-road and dirt-bike trails (Pine Ridge, Sunset Hills), boat races (the bay), the air race
// and flight school (the Airfield), the delivery, tow, paramedic, fire, refuse and bus jobs, bounties, encounters on the
// road, car meets, the sports courts, fishing spots and the hidden packages.
export const MINI26_MAP_KINDS = ['sprint', 'circuit', 'trial', 'drag', 'taxi', 'range', 'offroad', 'dirtbike', 'boatrace', 'airrace', 'flight',
    'delivery', 'tow', 'ambulance', 'fire', 'rubbish', 'bus', 'bounty', 'lift', 'chase', 'breakdown', 'drunk', 'robbery', 'meet', 'hoops', 'golf', 'tennis', 'fishing'];
// Systems the Modern Mini now keeps (they were left out of Mini in rounds 15 to 25): the service jobs and street
// encounters (what the job markers above start), skills that grow with use and the slow-motion moments.
export const MINI26_ON_SYSTEMS = ['jobs', 'skills', 'slowmo'];      // (street events stay out: their processor time on a slow laptop)
// Missions added to the 16 of rounds 15 to 25 (side jobs; their places of other kinds are found on the island by
// MINI26_DISTRICT_MAP: the farms and forests in Pine Ridge, the suburbs and the golf course in Sunset Hills...), and the
// Route 40 haul with its two set-ups. Offered in Act 1 of the Mini campaign (MINI_ACTS), as their story allows.
export const MINI26_MISSIONS = ['chop_modern', 'gull_race', 'lighthouse', 'stormchaser', 'mall_rats', 'harvest_moon', 'quarry_rules', 'sawdust', 'blackpine', 'route27'];
export const MINI26_HEISTS = ['route40'];
// hidden packages and postcards on the island (collectibles: the activities_map.js packages and the round 7 postcards)
export const MINI26_COLLECTIBLES = true;
// (round 15: one fixed midday) the Modern look keeps the day's clock: dusk, night and the lit windows and lamps
export const MINI26_DAYNIGHT = MINI_MODERN;
