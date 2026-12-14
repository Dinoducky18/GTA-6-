// Which edition this file is (web/build.mjs writes window.__NH_EDITION before the game's code):
// 'full', 'light', 'lite' (the tests' build) or 'mini' (--mini: SBS-SandboxSimulator-Mini.html, for
// Chromebooks and 4 GB laptops). Everything the Mini edition leaves out is gated here, at start-up,
// by edition: no code is deleted, and the other editions are exactly as they were (every gate is
// `if (MINI)`).
//
// The Mini edition:
//   map        (round 15) 1 km x 1 km of Downtown Core and the bay's waterfront (MINI_ISLE), with the sea
//              all round it. Nothing outside MINI_BOUNDS is planned, built or loaded; every place a
//              mission or activity names is looked for in Downtown (MINI_DISTRICT_MAP).
//   things     about half of the things to do are left out (MINI_OFF_SYSTEMS, MINI_MAP_KINDS)
//   missions   about 30 % of the missions and heists (MINI_MISSIONS): the campaign "Last Light"
//              shortened to three acts, ending with its own last mission
//   settings   forced very low (core/settings.js MINI_FORCED): no shadows, 200 m, 0.5 resolution with an edge-adaptive
//              upscale and sharpen, 30 frames a second, few cars and people, no workers but the car bodies',
//              simple lit materials (POTATO), no crash physics (no dents, parts, debris, glass, wall damage)

// (round 20: a worker made from the game's modules has no window; carprebuild.js sets self.__NH_EDITION there)
import { CITYMAP } from './city.js';
import { MINI_CLASSIC, MINI_RETRO, MINI_MODERN, MINI26_ISLE, MINI26_BOUNDS, MINI26_DISTRICT_MAP, MINI26_MAP_KINDS, MINI26_ON_SYSTEMS, MINI26_MISSIONS, MINI26_HEISTS } from './mini26.js';
export const EDITION = (typeof window !== 'undefined' && window.__NH_EDITION) || (typeof self !== 'undefined' && self.__NH_EDITION) || 'full';
export const MINI = EDITION === 'mini';
// (round 15) "Potato" drawing: the Mini edition is for Intel UHD 6xx laptops and Chromebooks, so it always
// draws the cheapest way: simple lit materials (render/potato.js), no post-processing passes (the scene is
// drawn straight to the screen), a 200 m draw distance in a thicker haze, fewer trees, props and buildings.
// (round 26: only with the Classic look; the Modern look (the default) draws with the game's own lit pipeline: core/mini26.js)
export const POTATO = MINI && (MINI_CLASSIC || MINI_RETRO);      // (round 29: and the Retro look, core/mini26.js)
export const MINI_RETRO_LOOK = MINI && MINI_RETRO;
export const MINI_MODERN_LOOK = MINI_MODERN;

// The land of the Mini edition: the island and a ring of its sea (metres, game coordinates).
// Places outside it are not made (spots, activity sites, animals...).
// (round 15, owner's decision: 1 km x 1 km of land - the heart of Downtown Core with the bay's waterfront; the
// island's coast is cut to MINI_ISLE in world/plan.js, so the sea is the edge all round)
// (round 26: the whole old island, its eight districts: core/mini26.js MINI26_ISLE; was { x0: -600, x1: 400, z0: 250, z1: 1250 }
// and { x0: -700, x1: 500, z0: 150, z1: 1350 })
export const MINI_ISLE = MINI26_ISLE;
export const MINI_BOUNDS = MINI26_BOUNDS;
// (round 24: in another city, brought to Mini by the Content pack, the city's own map is the land: nothing is cut to the island)
export const inMini = (x, z) => CITYMAP || (x >= MINI_BOUNDS.x0 && x <= MINI_BOUNDS.x1 && z >= MINI_BOUNDS.z0 && z <= MINI_BOUNDS.z1);

// The missions and heists kept (16 of 55): the story of Acts 1-4 that happens on the island, a few
// side jobs and three of the heists (with their set-up jobs). Off-island places they named are
// moved onto the island by where.js (MINI_DISTRICT_MAP).
export const MINI_MISSIONS = new Set([
    // story
    'prologue', 'fare_game', 'crane_shift', 'long_shot', 'ledger', 'rooftop_exit', 'hard_shoulder', 'last_light',
    // side
    'chop_classics', 'boardwalk_drop', 'hot_property', 'night_class', 'return_fire',
    // heists
    'glasshouse', 'sparkle', 'counting',
    // (round 26: more side jobs and the Route 40 haul, found on the whole island: core/mini26.js)
    ...MINI26_MISSIONS, ...MINI26_HEISTS,
]);
// The campaign of the Mini edition (missions/campaign.js ACTS, replaced in place): Act 3 is the
// three heists and the end, "Last Light"; the files' choice (Hester or Odile) moves to the end of
// "Hard Shoulder", the last story mission of Act 2 that is kept.
export const MINI_ACTS = [
    { n: 1, name: 'Strangers', blurb: 'Odile brings four strangers together and finds out what each of them is good for.',
        story: ['prologue', 'fare_game', 'crane_shift', 'long_shot', 'ledger'],
        side: ['chop_classics', 'boardwalk_drop', 'hot_property', 'night_class', 'return_fire', ...MINI26_MISSIONS] },
    { n: 2, name: 'Paper Trail', blurb: 'The ledger points to Councillor Marsh: his rooftops, his guns, his friends at the docks.',
        story: ['rooftop_exit', 'hard_shoulder'], side: [] },
    { n: 3, name: 'Last Light', blurb: 'Marsh\'s money moves through a bank, a jeweller\'s and the port. Take two of them, then the last split at the docks.',
        story: ['last_light'], heists: ['glasshouse', 'sparkle', 'counting', ...MINI26_HEISTS], side: [] },
];
export const MINI_TRUST_MISSION = 'hard_shoulder';

// District kinds that are not on the island, and the island's kind that stands in for each.
// (round 26: the whole island's eight districts: each kind goes to the island's district most like it, core/mini26.js)
export const MINI_DISTRICT_MAP = MINI26_DISTRICT_MAP;

// The things to do over the map that are kept (activities_map.js MAPKIND; about half of them).
// (tow, paramedic and fire callouts and bounties are played by the job and encounter system, which the Mini edition
// leaves out: their markers would do nothing, so they are not placed)
// (round 26: many more kinds over the whole island, and the jobs system that plays them: core/mini26.js)
export const MINI_MAP_KINDS = new Set(MINI26_MAP_KINDS);

// Whole systems (game.js initSystems) left out of the Mini edition.
export const MINI_OFF_SYSTEMS = new Set([
    'venues',        // bars, clubs, gyms, bowling, arcades, cinemas as rooms
    'animals',       // animals round the player
    'hunting',       // hunting cabins
    'photomode',     // photo mode
    'jobs',          // the service jobs and street encounters (tow, paramedic, fire, bus ... as their own game)
    'social',        // clips, the feed, fame, the news
    'everglades',    // the swamp (not on the map)
    'crewheists',    // Cyrus's seven crew heists
    'four',          // "The Four" bank jobs with the AI crew
    'banks',         // walk-in bank interiors used by the crew jobs
    'skills',        // skills that grow with use
    'sidelife',      // beach, street life, odd jobs, off-road park, raceway
    'slowmo',        // slow-motion moments
    'crewcall',      // calling the crew in
    'story',         // Acts 5 and 6 and the final heist
    'streetevents',  // random street events and reputation
    'disasters',     // hurricanes, floods (the weather stays, gentle)
]);
// (round 26: the Modern look keeps a few of them: core/mini26.js MINI26_ON_SYSTEMS)
if (MINI_MODERN) for (const k of MINI26_ON_SYSTEMS) MINI_OFF_SYSTEMS.delete(k);
export const miniOff = (name) => MINI && MINI_OFF_SYSTEMS.has(name);

// The settings the Mini edition holds (core/settings.js): very low, whatever was saved.
// (the settings themselves are in core/settings.js MINI_FORCED: that file imports nothing)
// (round 15, owner's decision: at most 10 traffic cars, 10 people on foot and 2 police cars at once; traffic in 4 shared models)
export const MINI_CAPS = { traffic: 10, peds: 10, police: 2 };
export const MINI_TRAFFIC_KINDS = ['saloon', 'hatch', 'suv', 'van'];

// The phone's apps kept (game/phone.js): the basics. Left out: Uber, Uber Eats, Instagram, Photos, Zillow, Carvana,
// Find My (and the apps of the systems left out above: the feed, the crew, the story, street events).
// (round 15: no map (the full-screen map is gone), radio or statistics either)
export const MINI_PHONE_APPS = new Set(['contacts', 'messages', 'jobs', 'weather', 'bank', 'camera', 'clock', 'settings']);

// (HD map) The HD edition: desktop only, a bigger map (world/hd/hdplan.js: more of Miami, countryside, an
// airport, a harbour, south of the Miami quarter). The edition itself is built on another branch
// (window.__NH_EDITION === 'hd'); until then the Full file opened with ?hd=1 in its address is HD too, for
// testing. Everything the bigger map adds is gated by isHD(): Full, Light, lite and Mini are exactly as they were.
export function isHD() {
    // (round 21) another city is its own map: the HD edition's bigger Miami land is not there
    if (CITYMAP) return false;
    if (EDITION === 'hd') return true;
    // (node.js tests: globalThis.__NH_FORCE_HD before the game's modules are imported)
    if (typeof globalThis !== 'undefined' && globalThis.__NH_FORCE_HD) return true;
    if (EDITION !== 'full' && EDITION !== 'lite') return false;
    try { return typeof location !== 'undefined' && /[?&]hd=1(&|$)/.test(location.search || ''); } catch { return false; }
}
export const HD = isHD();
