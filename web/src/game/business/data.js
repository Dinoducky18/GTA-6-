// The business empire's tables (business/index.js runs them, property.js sells the
// places). Plain data, no game objects: node.js reads it (web/test/business.mjs --unit).
//
//   PROFILE[kind]      when in the day a kind of business is busy (game hour 0..23; the
//                      24 numbers of each are scaled so that a whole day averages 1)
//   WEATHER_K[kind]    how rain, a storm and wind change its custom
//   DISTRICT_K         how good a kind of district is for trade (income) and how much
//                      crime there is (raid risk)
//   UPGRADES           the five lines of upgrades: staff, security, equipment, decor,
//                      advertising (three levels each)
//   MANAGER            what a manager costs and does
//   EXTRA_JOBS         the job of each business kind added in this round
//   SECOND_JOBS        a second job (mission) for some kinds: promote the club, find a
//                      stolen car for the garage, a tour on the water ...

import { usd } from '../prices.js';

// ---------------------------------------------------------------- the hours of the day
// raw shapes (any scale): night trade, day trade, meal times, round the clock, outdoors
const SHAPES = {
    night: [6, 5, 3, 1.5, 0.5, 0.2, 0.1, 0.1, 0.1, 0.2, 0.3, 0.5, 0.8, 0.8, 0.8, 1, 1.3, 1.8, 2.6, 3.6, 4.6, 5.6, 6.4, 6.8],
    evening: [1.5, 0.8, 0.3, 0.1, 0.1, 0.1, 0.1, 0.2, 0.3, 0.6, 1, 1.4, 1.8, 2, 2, 2.2, 2.6, 3.2, 4, 4.6, 4.8, 4.2, 3.2, 2.2],
    day: [0.1, 0.1, 0.1, 0.1, 0.1, 0.2, 0.6, 1.6, 2.8, 3.4, 3.6, 3.6, 3.3, 3.4, 3.6, 3.6, 3.4, 3, 2.2, 1.3, 0.7, 0.4, 0.2, 0.1],
    meal: [0.3, 0.2, 0.1, 0.1, 0.1, 0.3, 1, 2.6, 3, 1.6, 1.2, 2.4, 4.2, 3.8, 1.6, 1.2, 1.4, 2.4, 3.8, 3.6, 2.2, 1.2, 0.7, 0.4],
    flat: [0.6, 0.5, 0.4, 0.4, 0.5, 0.7, 1, 1.3, 1.3, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.3, 1.4, 1.4, 1.3, 1.2, 1, 0.9, 0.7],
    outdoors: [0, 0, 0, 0, 0, 0.1, 0.5, 1.4, 2.6, 3.4, 3.8, 4, 4, 4, 4, 3.8, 3.4, 2.8, 2, 1, 0.4, 0.1, 0, 0],
    gym: [0.2, 0.1, 0.1, 0.1, 0.3, 1.2, 2.8, 3, 2.2, 1.4, 1.2, 1.4, 1.8, 1.4, 1.1, 1.3, 2, 3, 3.4, 3, 2.2, 1.3, 0.7, 0.4],
};
const SHAPE_OF = {
    club: 'night', bar: 'night', drivein: 'night',
    arcade: 'evening', bowling: 'evening', cinema: 'evening',
    carwash: 'day', bodyshop: 'day', scrapyard: 'day', warehouse: 'day', sawmill: 'day', farm: 'day', vineyard: 'day', dealership: 'day', laundromat: 'day', store: 'day',
    diner: 'meal', foodtruck: 'meal',
    petrol: 'flat', taxi: 'flat', motel: 'flat', hangar: 'flat', airstrip: 'flat',
    boathouse: 'outdoors', keysboat: 'outdoors', airboat: 'outdoors', marina: 'outdoors', campsite: 'outdoors', clubhouse: 'outdoors',
    gym: 'gym',
};
const norm = (a) => { const m = a.reduce((s, v) => s + v, 0) / a.length; return a.map((v) => Math.round(v / m * 1000) / 1000); };
const NORMED = {};
for (const k of Object.keys(SHAPES)) NORMED[k] = norm(SHAPES[k]);
export const PROFILE_NAMES = { night: 'busiest late at night', evening: 'busiest in the evening', day: 'busiest in working hours', meal: 'busiest at meal times', flat: 'busy round the clock', outdoors: 'busiest in daylight', gym: 'busiest early and after work' };
export function profileOf(kind) { return SHAPE_OF[kind] || 'flat'; }
// How busy a kind is at a game hour (a day averages 1).
export function hourFactor(kind, hour) {
    const a = NORMED[profileOf(kind)];
    const h = ((hour % 24) + 24) % 24, i = Math.floor(h), f = h - i;
    return a[i] * (1 - f) + a[(i + 1) % 24] * f;
}

// ---------------------------------------------------------------- the weather
// rain: per unit of rain (0..1); storm: per unit of thunder; wind: from 12 m/s up
// (negative: custom lost, positive: custom gained)
const OUT = { rain: -0.55, storm: -0.35, wind: -0.3 };
export const WEATHER_K = {
    boathouse: OUT, keysboat: OUT, airboat: OUT, marina: OUT, campsite: { rain: -0.45, storm: -0.3, wind: -0.1 }, clubhouse: { rain: -0.6, storm: -0.3, wind: -0.15 }, drivein: { rain: -0.35, storm: -0.2, wind: 0 },
    carwash: { rain: -0.65, storm: -0.2, wind: 0 }, foodtruck: { rain: -0.45, storm: -0.25, wind: -0.1 },
    taxi: { rain: 0.3, storm: 0.1, wind: 0 },
    cinema: { rain: 0.15, storm: 0.05, wind: 0 }, arcade: { rain: 0.15, storm: 0.05, wind: 0 }, bowling: { rain: 0.15, storm: 0.05, wind: 0 }, gym: { rain: 0.05, storm: 0, wind: 0 }, laundromat: { rain: 0.12, storm: 0, wind: 0 }, bar: { rain: 0.1, storm: 0, wind: 0 }, diner: { rain: 0.05, storm: 0, wind: 0 },
};
export function weatherFactor(kind, wx) {
    const k = WEATHER_K[kind];
    if (!k || !wx) return 1;
    const rain = Math.min(1, (wx.rain || 0) + (wx.hail || 0)), storm = Math.min(1, wx.thunder || 0), wind = Math.max(0, Math.min(1, ((wx.wind || 0) - 12) / 14));
    return Math.max(0.2, Math.min(1.6, 1 + k.rain * rain + k.storm * storm + k.wind * wind));
}

// ---------------------------------------------------------------- districts
// [income, crime]
export const DISTRICT_K = {
    downtown: [1.25, 1.1], towers: [1.2, 0.95], deco: [1.2, 1.0], beach: [1.15, 1.05], marina: [1.15, 0.85], midtown: [1.1, 1.0], villas: [1.1, 0.7],
    old: [1.05, 1.1], civic: [1.05, 0.95], golf: [1.1, 0.7], keytown: [1.15, 0.85], key: [1.0, 0.7],
    suburb: [1.0, 0.8], village: [0.9, 0.7], town: [0.9, 0.75], airfield: [1.0, 0.9], airport: [1.0, 0.9],
    docks: [0.95, 1.25], port: [0.95, 1.25], industry: [0.9, 1.3], foundry: [0.9, 1.2], blocks: [0.85, 1.4],
    farm: [0.85, 0.6], woods: [0.8, 0.6], forest: [0.8, 0.6], ridge: [0.9, 0.7], quarry: [0.8, 0.7],
    glades: [0.95, 0.8], cypress: [0.9, 0.8], mangrove: [0.9, 0.8],
};
export function districtK(kind) { return DISTRICT_K[kind] || [1, 1]; }

// ---------------------------------------------------------------- upgrades
// income: added per level (decor counts 1.6 times for the places customers sit in);
// risk: the raid risk per level (multiplied); cap: the safe per level; cost: the price of
// levels 1, 2, 3 as a share of the business's price
export const UPGRADE_KEYS = ['staff', 'security', 'equipment', 'decor', 'advertising'];
export const UPGRADES = {
    staff: { name: 'Staff', what: 'More hands: faster service, longer hours', levels: ['A second shift', 'A full team', 'A trained crew'], income: 0.12, risk: 0, cost: [0.08, 0.16, 0.28] },
    security: { name: 'Security', what: 'Fewer raids, more time to get there, and a chance the guards stop a raid alone', levels: ['Locks and cameras', 'A night guard', 'Guards round the clock'], income: 0, risk: -0.22, cost: [0.06, 0.13, 0.24] },
    equipment: { name: 'Equipment', what: 'Better machines: more takings and a bigger safe', levels: ['Serviced kit', 'New machines', 'Top of the range'], income: 0.1, risk: 0, cap: 0.15, cost: [0.1, 0.2, 0.32] },
    decor: { name: 'Decor', what: 'A nicer place: customers stay and spend', levels: ['A lick of paint', 'A refit', 'Designer interior'], income: 0.07, risk: 0, cost: [0.05, 0.12, 0.22] },
    advertising: { name: 'Advertising', what: 'More customers, but more attention from the wrong people', levels: ['Flyers', 'Radio spots', 'Billboards'], income: 0.1, risk: 0.06, cost: [0.04, 0.1, 0.18] },
};
const SEATED = new Set(['club', 'bar', 'diner', 'cinema', 'bowling', 'arcade', 'motel', 'clubhouse', 'gym', 'foodtruck', 'dealership']);
export function upgradeCost(price, key, level) { const U = UPGRADES[key]; return U && level >= 1 && level <= 3 ? Math.round(price * U.cost[level - 1] / 50) * 50 : 0; }
// The multiplier the five lines give a business's takings (up: { staff: 0..3, ... }).
export function upgradeMult(kind, up) {
    if (!up) return 1;
    let m = 1;
    for (const k of UPGRADE_KEYS) { const U = UPGRADES[k], l = up[k] || 0; if (l > 0 && U.income) m += U.income * l * (k === 'decor' && SEATED.has(kind) ? 1.6 : 1); }
    return m;
}
export function upgradeCap(up) { return 1 + (up ? (up.equipment || 0) * UPGRADES.equipment.cap : 0); }

// ---------------------------------------------------------------- managers
// hire: a share of the price, once (at least min); cut: the share of the takings the
// manager keeps; the manager empties the safe into the owner's account every game hour and
// rings earlier when there is trouble (more time to get there)
// (round 31: 2026 dollars, prices.js) the flat dollar figures of this file scale with the business prices: BIZ_K is
// the median of the 2026 business prices (prices.js BIZ_USD) over the old ones (propsites.js before round 31),
// 14.4, taken as 14 so that the 'dear' line still falls between the same businesses as before (Needs Discussion:
// the factor is 7.5 to 54 by kind, so the vandals and gang lines move a few kinds, see raidType)
export const BIZ_K = 14;
export const MANAGER = { hire: 0.12, min: 2500 * BIZ_K, cut: 0.1, time: 0.15, defend: 0.1 };
export function managerCost(price) { return Math.max(MANAGER.min, Math.round(price * MANAGER.hire / 50) * 50); }

// ---------------------------------------------------------------- raids
// the chance in a game day that one of your businesses is hit (before the district's
// crime and the upgrades), and what a lost raid costs
export const RAID = {
    base: 0.05, dear: 0.075, dearFrom: 100000 * BIZ_K,
    gap: 16,                 // game hours of the property clock between two raids at the least
    stockHours: 24, stockMult: 0.6,      // stock lost: takings at 60 % for a game day (a supply job restores it)
    safeShare: 0.6,          // a lost raid takes 60 % of the safe (at least half a day's takings)
    reward: 0.25,            // a raid stopped: a quarter of a day's takings as thanks (the insurer's bonus)
    fight: 120, chase: 150,  // seconds the gang holds out before they are off with the loot; seconds of a chase
    vandalsUnder: 25000 * BIZ_K, gangFrom: 150000 * BIZ_K,     // (round 31) a raid's kind by the price: vandals below, a gang likelier from
    crewPer: 150000 * BIZ_K,     // one more raider for each this much of the price (raids.js)
};
export function raidRisk(price, crime, up, manager) {
    const sec = up ? up.security || 0 : 0, adv = up ? up.advertising || 0 : 0;
    const base = price >= RAID.dearFrom ? RAID.dear : RAID.base;
    return Math.max(0, base * crime * Math.max(0.2, 1 + UPGRADES.security.risk * sec) * (1 + UPGRADES.advertising.risk * adv) * (manager ? 0.9 : 1));
}
// the chance the guards (security) and a manager stop a raid with nobody there
export function guardChance(up, manager) { return Math.min(0.85, 0.12 + 0.22 * (up ? up.security || 0 : 0) + (manager ? MANAGER.defend : 0)); }
// what kind of raid: vandals for the small places, a robber (a chase) or a rival gang (a fight)
export function raidType(kind, price, r) {
    if (price < RAID.vandalsUnder) return 'vandals';
    const gangish = kind === 'club' || kind === 'bar' || kind === 'dealership' || kind === 'warehouse' || kind === 'scrapyard' || price >= RAID.gangFrom;
    return r < (gangish ? 0.65 : 0.35) ? 'gang' : 'robber';
}

// ---------------------------------------------------------------- jobs
// The jobs of the kinds added in this round (mode as property.js JOBS: fetch, deliver,
// boat; tour, promote, stolen are new: see property.js legsFor).
export const EXTRA_JOBS = {
    foodtruck: { mode: 'deliver', title: 'Catering round', a: 'The office lunch', b: 'The building site', what: 'Take two catering orders to their customers' },
    laundromat: { mode: 'fetch', title: 'Supply run', a: 'Collect the detergent and the change', what: 'Collect drums of detergent and bags of coins and bring them back' },
    keysboat: { mode: 'boat', title: 'Stranded renters', a: 'The renters with a flat battery', what: 'Take a boat out to renters who broke down and come back' },
    airboat: { mode: 'tour', title: 'A swamp tour', a: 'The gator hole', what: 'Take a group round three sights of the swamp in an airboat and back', stops: 3, need: 'airboat' },
    dealership: { mode: 'deliver', title: 'Customer delivery', a: 'The first buyer', b: 'The second buyer', what: 'Drive new cars out to two buyers' },
};
// Second jobs (missions) for some kinds. reward: cash paid on top of the boost.
// (round 31: 2026 dollars, prices.js: the rewards x 'reward', converted once below the table)
export const SECOND_JOBS = {
    club: { mode: 'promote', title: 'Promote the club', a: 'Hand out flyers', what: 'Hand out flyers for tonight at three busy corners', stops: 3, need: 'any', reward: 600 },
    bar: { mode: 'promote', title: 'Happy hour flyers', a: 'Hand out flyers', what: 'Put up happy hour posters at three corners', stops: 3, need: 'any', reward: 300 },
    bodyshop: { mode: 'stolen', title: 'Find a stolen car', a: 'Search the area', what: 'A customer\'s car was stolen from the yard: find it in the area marked on the map and drive it back', need: 'car', reward: 1500 },
    dealership: { mode: 'stolen', title: 'Recover a demo car', a: 'Search the area', what: 'A thief drove off in a demo car: find it in the area marked on the map and bring it back', need: 'car', reward: 3000 },
    scrapyard: { mode: 'stolen', title: 'A car to crush', a: 'Search the area', what: 'An abandoned car was reported: find it and bring it to the yard', need: 'car', reward: 800 },
    carwash: { mode: 'promote', title: 'Wave the sign', a: 'Wave the sign', what: 'Stand with the "Car wash" sign at three junctions', stops: 3, need: 'any', reward: 150 },
    diner: { mode: 'promote', title: 'Leaflet drop', a: 'Drop leaflets', what: 'Drop menus at three blocks of offices', stops: 3, need: 'any', reward: 200 },
    foodtruck: { mode: 'promote', title: 'Find the crowd', a: 'Serve the crowd', what: 'Drive the truck to three busy spots and serve the crowds', stops: 3, need: 'car', reward: 250 },
    keysboat: { mode: 'tour', title: 'A snorkel trip', a: 'The reef', what: 'Take a group to two reefs and back', stops: 2, need: 'boat', reward: 500 },
    marina: { mode: 'tour', title: 'A sunset cruise', a: 'The bay', what: 'Take guests round the bay and back', stops: 3, need: 'boat', reward: 1200 },
    taxi: { mode: 'promote', title: 'Ad campaign', a: 'Put up an ad', what: 'Put up ads at three taxi stands', stops: 3, need: 'any', reward: 300 },
    petrol: { mode: 'fetch', title: 'Fuel tanker', a: 'Meet the tanker at the depot', what: 'Meet the tanker at the depot and lead it back', need: 'car', reward: 400 },
};
for (const j of Object.values(SECOND_JOBS)) j.reward = usd('reward', j.reward);

// Names of the kinds as the phone lists them (the propsites labels, for the new ones).
export const NEW_KINDS = ['foodtruck', 'laundromat', 'keysboat', 'airboat', 'dealership'];
