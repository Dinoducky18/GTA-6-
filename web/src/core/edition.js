// Which edition this file is (web/build.mjs writes window.__NH_EDITION before the game's code):
// 'full', 'light', 'lite' (the tests' build) or 'mini' (--mini: SBS-SandboxSimulator-Mini.html, for
// Chromebooks and 4 GB laptops). Everything the Mini edition leaves out is gated here, at start-up,
// by edition: no code is deleted, and the other editions are exactly as they were (every gate is
// `if (MINI)`).
//
// The Mini edition:
//   map        the old island alone (Downtown, the docks, the Boardwalk beach, the Old Quarter,
//              Sunset Hills, the Rustbelt, the airfield and Pine Ridge), with the sea all round it:
//              about a tenth of the land. Nothing outside MINI_BOUNDS is planned, built or loaded
//              (no mainland counties, no Everglades, no Florida Keys, no Miami quarter).
//   things     about half of the things to do are left out (MINI_OFF_SYSTEMS, MINI_MAP_KINDS)
//   missions   about 30 % of the missions and heists (MINI_MISSIONS): the campaign "Last Light"
//              shortened to three acts, ending with its own last mission
//   settings   forced very low (core/settings.js MINI_FORCED): no shadows, short draw distance, 0.6 resolution,
//              30 frames a second, few cars and people, no worker threads

export const EDITION = (typeof window !== 'undefined' && window.__NH_EDITION) || 'full';
export const MINI = EDITION === 'mini';

// The land of the Mini edition: the island and a ring of its sea (metres, game coordinates).
// Places outside it are not made (spots, activity sites, animals...).
export const MINI_BOUNDS = { x0: -2300, x1: 2300, z0: -1750, z1: 1750 };
export const inMini = (x, z) => x >= MINI_BOUNDS.x0 && x <= MINI_BOUNDS.x1 && z >= MINI_BOUNDS.z0 && z <= MINI_BOUNDS.z1;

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
]);
// The campaign of the Mini edition (missions/campaign.js ACTS, replaced in place): Act 3 is the
// three heists and the end, "Last Light"; the files' choice (Hester or Odile) moves to the end of
// "Hard Shoulder", the last story mission of Act 2 that is kept.
export const MINI_ACTS = [
    { n: 1, name: 'Strangers', blurb: 'Odile brings four strangers together and finds out what each of them is good for.',
        story: ['prologue', 'fare_game', 'crane_shift', 'long_shot', 'ledger'],
        side: ['chop_classics', 'boardwalk_drop', 'hot_property', 'night_class', 'return_fire'] },
    { n: 2, name: 'Paper Trail', blurb: 'The ledger points to Councillor Marsh: his rooftops, his guns, his friends at the docks.',
        story: ['rooftop_exit', 'hard_shoulder'], side: [] },
    { n: 3, name: 'Last Light', blurb: 'Marsh\'s money moves through a bank, a jeweller\'s and the port. Take two of them, then the last split at the docks.',
        story: ['last_light'], heists: ['glasshouse', 'sparkle', 'counting'], side: [] },
];
export const MINI_TRUST_MISSION = 'hard_shoulder';

// District kinds that are not on the island, and the island's kind that stands in for each.
export const MINI_DISTRICT_MAP = {
    midtown: 'downtown', towers: 'downtown', civic: 'downtown', blocks: 'old', foundry: 'industry', port: 'docks', deco: 'beach', marina: 'beach',
    airport: 'airfield', quarry: 'industry', village: 'old', town: 'old', suburb: 'villas', golf: 'villas', farm: 'ridge', woods: 'ridge', forest: 'ridge',
    glades: 'ridge', cypress: 'ridge', mangrove: 'beach', keytown: 'beach', keys: 'beach',
};

// The things to do over the map that are kept (activities_map.js MAPKIND; about half of them).
// (tow, paramedic and fire callouts and bounties are played by the job and encounter system, which the Mini edition
// leaves out: their markers would do nothing, so they are not placed)
export const MINI_MAP_KINDS = new Set(['sprint', 'circuit', 'trial', 'drag', 'taxi', 'range']);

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
export const miniOff = (name) => MINI && MINI_OFF_SYSTEMS.has(name);

// The settings the Mini edition holds (core/settings.js): very low, whatever was saved.
// (the settings themselves are in core/settings.js MINI_FORCED: that file imports nothing)
export const MINI_CAPS = { traffic: 30, peds: 20 };

// The phone's apps kept (game/phone.js): the basics. Left out: Uber, Uber Eats, Instagram, Photos, Zillow, Carvana,
// Find My (and the apps of the systems left out above: the feed, the crew, the story, street events).
export const MINI_PHONE_APPS = new Set(['map', 'contacts', 'messages', 'jobs', 'weather', 'bank', 'camera', 'radio', 'stats', 'clock', 'settings']);
