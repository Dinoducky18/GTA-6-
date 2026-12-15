// The price table: every amount of money in the game comes from here (round 31).
//
// One file so that prices can be changed later in one place. Everything is in 2026 US
// dollars. Sources for each figure are in docs/reports/REPORT-sbs-r31-economy.md (3 tables:
// starting cash, prices, conversion factors).
//
// How a figure gets here, in three ways:
//   1. A real 2026 price written in directly (cars, ammunition, homes, businesses, fuel,
//      rent, fines, taxi fares, hospital, insurance, starting cash).
//   2. A figure the game already had at real US prices of about 2020 (guns and their parts,
//      clothes, food and drink, tattoos, the barber): brought to 2026 with the US consumer
//      price index (BLS CPI-U): x CPI_GAME (about 1.30).
//   3. Money the game pays out (story missions, crimes, heists, prizes, business takings):
//      the old in-game amounts times one balance factor (F.reward), so that a mission still
//      buys the same share of a car, a home or a business as it was designed to.
//
// For other systems:
//   import { usd, F, CAR_USD, carUsd, START_CASH, startCash, PRICE, money } from './prices.js';
//   usd('reward', 1500)     an old in-game reward of $1,500, in 2026 dollars (tidy-rounded)
//   usd('retail', 12)       an old (2020-level) shop price, in 2026 dollars
//   usd('job', 150)         an old legal job pay, in 2026 dollars (real per-call rates)
//   carUsd(id, old)         a car's 2026 price (CAR_USD, else old x F.car)
//   startCash(id)           a character's starting cash (40 characters, MP and AI defaults)
//   PRICE.fuel.regular      ... named prices (see PRICE below)
//   money(n)                '$12,500'
//   tidy(n)                 round to a price a shop would write

// ------------------------------------------------------------------ the consumer price index
// BLS CPI-U, all items, US city average, 1982-84 = 100: annual averages, and for 2026 the
// November 2026 index (release of 10 Dec 2026: +3.7 % over 12 months).
// (Needs Discussion) 2025 and 2026 are the figures as reported in the news releases; check
// them against the BLS table (series CUUR0000SA0) before a final sign-off.
export const CPI = { 2015: 237.017, 2018: 251.107, 2019: 255.657, 2020: 258.811, 2021: 270.970, 2022: 292.655, 2023: 304.702, 2024: 313.689, 2025: 322.0, 2026: 336.04 };
export const CPI_NOW = CPI[2026];
// an amount in a given year's dollars, in 2026 dollars
export function inflate(amount, fromYear) { const c = CPI[fromYear]; return c ? amount * CPI_NOW / c : amount; }
// the game's shop prices were written at US prices of about 2020
export const CPI_GAME = CPI_NOW / CPI[2020];      // 1.298

// ------------------------------------------------------------------ rounding and showing
// a price a shop would write: 3 figures at most, whole dollars
export function tidy(v) {
    v = Number(v) || 0;
    if (v <= 0) return 0;
    if (v < 100) return Math.max(1, Math.round(v));
    if (v < 1000) return Math.round(v / 5) * 5;
    if (v < 10000) return Math.round(v / 50) * 50;
    if (v < 100000) return Math.round(v / 500) * 500;
    if (v < 1000000) return Math.round(v / 1000) * 1000;
    return Math.round(v / 10000) * 10000;
}
export const money = (v) => `$${Math.round(v).toLocaleString('en-US')}`;

// ------------------------------------------------------------------ conversion factors
// old in-game dollars -> 2026 dollars, by kind of money. (The old game's dollars were not
// one currency: guns and clothes were real prices, cars about half of real, homes a
// fifth, businesses a tenth or less, rewards small to match.)
export const F = {
    retail: CPI_GAME,   // shop goods at 2020 prices: guns, gun parts, explosives, clothes, food, drink, tattoos, barber
    job: CPI_GAME,      // legal jobs (tow, taxi, paramedic, fire, bus, rubbish, patrol, courier): the real per-call fee, 2020 -> 2026
    reward: 8,          // story missions, crimes, heists, races and prizes, business takings (balance: see the report, 2.4)
    tuning: 2.5,        // car parts, tuning, paint, wraps, repairs (the garage's figures were about 2/5 of real shop prices)
    car: 2,             // a car with no entry in CAR_USD: old price x this (the median of CAR_USD against the old prices is 2.1)
    service: CPI_GAME,  // services at 2020 prices: rides, bribes and other paid favours not listed in PRICE
};
// an old in-game amount, in 2026 dollars
export function usd(kind, old) {
    const k = F[kind];
    if (k === undefined) throw new Error(`prices.usd: unknown kind "${kind}"`);
    return tidy(old * k);
}
// the same, keeping the sign and allowing small figures (pay per metre and the like): no rounding to a shop price
export function rate(kind, old) { const k = F[kind]; if (k === undefined) throw new Error(`prices.rate: unknown kind "${kind}"`); return old * k; }

// ------------------------------------------------------------------ starting cash
// Between $20,000 and $100,000, from who each person is and what has just happened to them
// (their story in roster.js / data/cities/<city>.js). Reasons are in the report, 2.1.
export const START_CASH = {
    // Miami
    mara: 24000,          // ex-taxi driver, firm folded: some savings, owns an old Camaro outright
    dez: 38000,           // 15+ years union crane pay, suspended: savings, but lawyer's fees ahead
    lena: 30000,          // ex-biathlete, no sponsor now, works shifts at the range: modest savings
    tomas: 65000,         // 20 years his own locks-and-alarms business, 55: the most put by
    // Atlanta
    atl_dee: 26000,       // film picture-car driver, blamed for a stunt and dropped by the studio
    atl_otis: 42000,      // 22 years on the airport ramp, union job lost: long-service savings
    atl_june: 55000,      // Army veteran running her own barbecue truck: business account and back pay
    atl_zay: 34000,       // studio producer and club sound installer: irregular freelance income
    // Chicago
    chi_kasia: 23000,     // plough and cab driver, medallion pulled: little left
    chi_ozell: 48000,     // 22 years an ironworker (union pay), injured and blamed
    chi_ingrid: 44000,    // ex-Olympian, 8 years police marine unit, now in a ski shop
    chi_ignatius: 52000,  // signal engineer for the L and the bridges: steady skilled pay
    // Houston
    hou_lulu: 27000,      // heavy-wrecker driver, truck impounded: savings but no truck income
    hou_tad: 46000,       // 20 years a longshoreman (union pay), job automated away
    hou_laurel: 40000,    // ex-rodeo, 6 years a state game warden, fired
    hou_bao: 58000,       // ran alarm and camera installs for downtown towers: a good trade
    // Las Vegas
    lv_jaz: 22000,        // desert truck racer, sponsor folded mid-season: thin
    lv_otis: 36000,       // ex-boxer, 20 years casino security, let go before his pension
    lv_wren: 30000,       // trick-shot showgirl, the room torn down: modest savings
    lv_theo: 62000,       // graveyard-shift blackjack dealer who counted cards against the house
    // Los Angeles
    la_sol: 25000,        // studio precision driver, written off by the insurers
    la_oso: 33000,        // lowrider builder, the shop gone: his car and some savings
    la_june: 100000,      // has run her own karaoke bar for 20 years and owns the business outright: the richest of all 40 (owner's decision: top of the range)
    la_cal: 20000,        // out-of-work actor and valet parker: the least anyone starts with
    // New Orleans
    nola_dally: 24000,    // jitney van driver, permits went to an app company
    nola_laz: 37000,      // 30 years a piano mover and band musician
    nola_vangie: 31000,   // swamp-tour guide, licence lapsed
    nola_chill: 28000,    // costume maker and locksmith's son: cash work
    // New York
    ny_rosa: 26000,       // night cab driver, medallion sold from under her
    ny_book: 47000,       // 15 years high-steel ironworker (union pay), card lost
    ny_yuna: 41000,       // 6 years transit police, gone: savings and a final cheque
    ny_sal: 72000,        // 30 years a building superintendent: long savings, rent-free flat
    // San Francisco
    sf_espie: 27000,      // delivery-van driver replaced by a robot car
    sf_sefa: 50000,       // 15 years an ironworker on the bridge crew (union pay)
    sf_ondine: 45000,     // 8 years harbour patrol marksman, badge taken
    sf_anselm: 68000,     // security engineer for start-ups in SoMa: tech pay, laid off
    // Seattle
    sea_noni: 25000,      // log-truck and shuttle driver, licence suspended
    sea_dag: 54000,       // 22 winters on crab boats: big seasons, saved
    sea_hetty: 39000,     // 8 years an avalanche-control technician, fired for reporting
    sea_bram: 64000,      // security contractor for office campuses: good contract pay
    // (round 31 integration) the Content pack's five regions: the same rule, by who they are
    // Pine Crest
    pc_greta: 29000,      // nine winters driving the county ambulance, service sold off: modest savings
    pc_bo: 41000,         // 25 years felling timber and running the mill's log decks, first cut at half shifts
    pc_ximena: 35000,     // six seasons a national biathlete, now hunting guide and ski teacher: two seasonal incomes
    pc_wendell: 57000,    // 20 years keeping the ski village's lift and motors running: steady skilled pay
    // Red Mesa
    rm_araceli: 24000,    // eight years a mine haul-truck driver, the mine shut: little put by
    rm_lucius: 27000,     // bull rider then ranch hauler, a fall and the drought ended both
    rm_zenaida: 36000,    // fair long-range champion, elk guide and range keeper: steady small income
    rm_cyprian: 53000,    // the Blue Vein mine's last electrician: long service, some severance
    // Gull Isles
    gi_corisande: 31000,  // 12 years on the county wrecker contract, lost to an outside outfit
    gi_ransom: 28000,     // shrimp and oyster deckhand since nineteen, boats sold: hand-to-mouth work
    gi_temperance: 33000, // twenty winters a duck-hunting guide in the marsh, the season getting shorter
    gi_fenwick: 61000,    // 30 years keeping the lighthouse, radios and pumps: long trade savings
    // Millbrook
    mb_arletta: 21000,    // dirt-track racer and co-op grain-truck driver, both gone: the least of the five regions
    mb_barnabas: 25000,   // the family farm lost to the bank; fair prize money and dock shifts
    mb_adelheid: 38000,   // eleven-time trap champion, hunter-safety teacher, cull contracts
    mb_lemuel: 45000,     // 30 years the county's night janitor, no pension: what he saved himself
    // Cape Harbor
    ch_philippa: 26000,   // eight years on the cannery's night truck run, cut
    ch_lorcan: 43000,     // twenty seasons on the winter crab boats: big seasons, saved
    ch_ottilie: 37000,    // ex state smallbore team, now an elk guide in the coast range
    ch_evander: 59000,    // 30 years keeping the light, the radios and the cannery's freezers
    // multiplayer and computer players
    mp: 30000,            // a joiner who brings no save of their own (the middle of the range)
    ai: 30000,            // a computer-driven player (aiplayers.js), if it ever needs money
};
export const START_MIN = 20000, START_MAX = 100000;
// The save's price level: saves written before round 31 have none. Such a save is moved to
// 2026 prices once, on loading: every character keeps their money, but anyone with less than
// their new starting cash is raised to it, since their old dollars were worth about an eighth
// of the new ones (Needs Discussion: proposal; the alternative is x F.reward on all money).
export const ECON_YEAR = 2026;
export function migrateMoney(saved, start, econ) { const m = Number(saved); if (econ === ECON_YEAR) return Number.isFinite(m) ? m : start; return Math.max(Number.isFinite(m) ? m : 0, start); }
// a character's starting cash, by their id (Miami id, or the city's own id), else the default
export function startCash(id, cityId) {
    if (cityId && START_CASH[cityId] !== undefined) return START_CASH[cityId];
    if (id && START_CASH[id] !== undefined) return START_CASH[id];
    return START_CASH.mp;
}

// ------------------------------------------------------------------ cars
// 2026 US price of each model as the game sells it (that model year): for a current or
// recent model its late-2026 used value (Kelley Blue Book / Edmunds private-party range,
// middle), for a classic its collector value (Hagerty price guide, condition 2-3), for a
// truck or van its commercial used value. (Needs Discussion) these are rounded estimates
// from those guides, not one dated quote each: see the report, 3.2.
export const CAR_USD = {
    saloon: 18000, hatch: 17000, suv: 31000, pickup: 33000, van: 28000, muscle: 30000, super: 230000,
    civic: 22000, corolla: 16500, accord: 26000, elantra: 16000, malibu: 14000, a4: 22000, a6: 28000, bmw5: 30000,
    eclass: 32000, sclass: 62000, lexusls: 38000, phantom: 210000, m3: 55000, giulia: 38000, models: 40000, model3: 22000,
    charger: 24000, crownvic: 6000, prius: 27000, yaris: 15000, fiesta: 9500, typer: 36000, mini: 17000, fiat500: 6500,
    smart: 6000, beetle: 16000, golf1: 14000, volvo240: 9000, outback: 21000, mustang: 27000, challenger: 27000,
    supra: 42000, z370: 18000, gr86: 27000, gtr: 85000, skyline: 200000, wrx: 28000, evo: 26000, rx7: 45000,
    ae86: 35000, s2000: 32000, mx5: 21000, p911: 110000, cayman: 52000, corvette: 58000, amggt: 80000, contgt: 135000,
    viper: 120000, elise: 48000, etype: 150000, db5: 900000, sl300: 1500000, mustang65: 45000, camaro69: 80000,
    charger69: 110000, gto: 70000, impala67: 45000, belair: 70000, eldorado: 110000, corvette63: 140000, cobra: 1800000,
    transam: 45000, huracan: 185000, countach: 1100000, diablo: 350000, f40: 3000000, f488: 210000, mclaren: 190000,
    mclarenf1: 20000000, chiron: 3100000, r8: 120000, nsx: 110000, fordgt: 1100000, huayra: 2800000, p918: 1700000,
    rav4: 22000, crv: 29000, xc90: 30000, modely: 28000, explorer: 24000, escalade: 62000, rangerover: 85000, gclass: 95000,
    wrangler: 32000, defender: 52000, landcruiser: 50000, fj: 23000, bronco: 38000, hummer: 75000, jimny: 22000,
    series3: 30000, niva: 9000, pacifica: 15000, silverado: 30000, ram: 30000, tacoma: 27000, hilux: 28000, ranger: 24000,
    cybertruck: 72000, c10: 38000, sprinter: 35000, t6: 32000, econoline: 7000, stepvan: 12000, boxtruck: 38000,
    flatbed: 55000, semi: 55000, pete379: 70000, cascadia: 55000, volvofh: 60000, unimog: 110000, limo: 18000,
    fit: 15000, altima: 16000, v90: 27000, tahoe: 45000, f250: 42000, odyssey: 22000, expressbox: 35000, m2: 48000,
    f812: 300000, chevelle: 75000, tbird: 50000, z4: 38000, highlander: 27000, pilot: 36000, traverse: 19000,
    telluride: 28000, yukon: 48000, wagoneer: 62000, santafe: 22000, cherokee: 15000, forester: 18000, tucson: 22000,
    sportage: 25000, rogue: 20000, equinox: 13000, escape: 16000, cx5: 15000, tundra: 42000, sierra: 31000,
    maverick: 26000, sentra: 14000,
};
// a car's 2026 price; `old` is the catalogue's own figure (vehicles/carprofiles.js), used
// only for a model with no entry above. 0 stays 0 (police cars, taxis: not for sale).
export function carUsd(id, old = 0) {
    if (!(old > 0) && CAR_USD[id] === undefined) return 0;
    return CAR_USD[id] ?? tidy(old * F.car);
}
// motorbikes (vehicles/bike.js): 2026 MSRP of the named superbikes (maker's US price lists);
// any other bike: the dealer's old formula x F.car
export const BIKE_USD = { 'Ducati Panigale V4': 24500, 'Kawasaki Ninja H2': 32000, 'BMW S 1000 RR': 19500 };
export function bikeUsd(name, old) { return BIKE_USD[name] ?? tidy(old * F.car); }
// what the dealer pays for a car the player sells back (share of the 2026 price)
export const CAR_SELL = 0.6;

// ------------------------------------------------------------------ guns and ammunition
// Guns, attachments and explosives: the catalogue's figures (data/guns.js, weapondata.js)
// x F.retail. Ammunition is priced here directly, per box of the catalogue's pack size, at
// 2026 US online retail for plain range ammunition (per-round price x rounds in the box).
// (Needs Discussion) military-only items (grenades, rockets, C-4, the minigun's belt) have
// no civilian price; they keep the catalogue's figure x F.retail.
export const AMMO_PER_ROUND = {
    '9mm': 0.30, '45acp': 0.50, '57mm': 0.65, '46mm': 1.40, '50ae': 2.20, '357': 0.75, '44': 0.90, '500': 2.80,
    '12g': 0.85, '556': 0.50, '545': 0.40, '762x39': 0.45, '762': 1.05, '762r': 0.75, '338': 4.50, '408': 7.50, '50bmg': 4.20,
};
// the price of a box of `pack` rounds of a calibre (old: the catalogue's box price, for anything else)
export function ammoBox(cal, pack, old) {
    const r = AMMO_PER_ROUND[cal];
    return r !== undefined && pack > 0 ? tidy(r * pack) : usd('retail', old || 0);
}

// ------------------------------------------------------------------ homes and businesses
// Homes: 2026 purchase price in Miami (the other cities scale by their own level, propsites
// CITY_PRICE). Sources: Zillow / Redfin median sale prices for the kind of home in that kind
// of Miami-Dade neighbourhood, late 2026; national median existing home $409,400 (NAR, Nov 2026).
export const HOME_USD = {
    'Penthouse': 3200000, 'High-rise flat': 850000, 'Flat': 480000, 'Beach flat': 650000, 'Studio': 285000,
    'Old town flat': 320000, 'Room': 135000, 'Small flat': 210000, 'Loft': 520000, 'Room over a workshop': 120000,
    'Foundry loft': 300000, 'Villa': 2600000, 'Waterside villa': 2100000, 'House': 650000, 'Bungalow': 480000,
    'Family house': 850000, 'Shore house': 1200000, 'Cottage': 360000, 'Town house': 340000, 'Farmhouse': 520000,
    'Lake house': 750000, 'Cabin': 180000, 'Hunting cabin': 120000,
};
// Businesses: 2026 asking price for an established small business of the kind (BizBuySell
// Insight reports: median sale price by industry, 2025-26), rounded. (Needs Discussion) the
// big leisure sites (golf club, marina, hangar) are priced as small regional ones.
export const BIZ_USD = {
    foodtruck: 95000, carwash: 650000, store: 280000, laundromat: 320000, diner: 380000, campsite: 450000,
    boathouse: 400000, taxi: 420000, keysboat: 520000, bar: 550000, petrol: 1100000, bodyshop: 750000,
    scrapyard: 900000, arcade: 600000, airboat: 700000, gym: 650000, farm: 1400000, bowling: 1600000, sawmill: 1800000,
    motel: 2200000, drivein: 1500000, warehouse: 2400000, cinema: 2800000, vineyard: 3500000, dealership: 4000000,
    clubhouse: 5500000, airstrip: 4500000, club: 3800000, marina: 7500000, hangar: 6500000,
};

// ------------------------------------------------------------------ everything else with a real price
export const PRICE = {
    // AAA national average, 10 Dec 2026 (regular); premium and diesel from the same report's usual spreads
    fuel: { regular: 3.46, premium: 4.33, diesel: 3.95, unit: 'gallon' },
    // monthly rent, 2026: HouseCanary median single-family listed rent $2,446 (Nov 2026); a
    // one-bedroom by city from Zumper / Apartment List national and metro reports, late 2026
    rent: { national: 2446, oneBed: { miami: 2350, newyork: 4300, losangeles: 2650, lasvegas: 1350, atlanta: 1600, sanfrancisco: 3100, seattle: 2200, chicago: 2000, houston: 1250, neworleans: 1300 } },
    // fines, 2026: typical Florida / US amounts with court costs (Needs Discussion: vary by state)
    fine: { speeding: 280, redLight: 265, recklessDriving: 1000, parking: 60, misdemeanor: 1000, cap: 2500 },
    // hospital: average US emergency-room visit without insurance ~ $2,700 (2024 Health Cost
    // Institute figure x CPI) and a ground ambulance ride ~ $1,300 (Needs Discussion: no
    // hospital bill is charged in the game yet; for whoever adds one)
    hospital: { erVisit: tidy(inflate(2450, 2024)), ambulance: tidy(inflate(1200, 2024)) },
    // taxi / ride hail, 2026: base fare + per mile + per minute (NYC TLC metered rate 2025,
    // $3.00 + $3.50/mile + $0.70/min; ride-hail averages similar) (game uses miles from metres)
    taxi: { base: 3.0, perMile: 3.0, perMin: 0.6, min: 8 },
    // car insurance: average full-coverage US premium 2026 (Bankrate ~ $2,700 a year)
    insurance: { carYear: 2700, carMonth: 225 },
    // barber and tattoos (2026): a men's cut ~ $35, a shave ~ $30; tattoo shops ~ $150 an hour, $100 minimum
    barber: { cut: 35, shave: 30, colour: 90 },
    // gun shop extras (2026): a level IIIA soft vest ~ $700 (100 points); a shooting-range lane ~ $30 an hour;
    // first aid ~ $1.30 a point of health (a well-stocked kit and dressings); an M67 grenade has no
    // civilian price: the old figure x CPI (Needs Discussion)
    gunshop: { armourPoint: 7, rangeLane: 30, healPoint: 1.3, grenade: tidy(150 * CPI_GAME) },
    tattoo: { hour: 150, min: 100, removal: 250 },
};

// ------------------------------------------------------------------ wages (the balance check)
// BLS Occupational Employment and Wage Statistics, May 2024 mean hourly wage, x CPI to 2026.
export const WAGE = {
    taxi: tidy(inflate(18.05, 2024)), tow: tidy(inflate(24.0, 2024)), paramedic: tidy(inflate(25.9, 2024)), fire: tidy(inflate(30.0, 2024)),
    bus: tidy(inflate(27.3, 2024)), rubbish: tidy(inflate(24.4, 2024)), police: tidy(inflate(37.0, 2024)), courier: tidy(inflate(23.0, 2024)),
    allJobs: tidy(inflate(32.66, 2024)),
};
