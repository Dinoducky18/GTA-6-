// "The Four": a chain of four big jobs that all four playable characters do together
// (three bank jobs of rising size and an armoured-car hit). They are heists of the
// missions system (missions/data.js HEISTS, with track: 'four'), with the steps of
// crew4/steps.js, the board of crew4/board.js and the AI crew of crew4/squad.js.
//
// Fields the four-way jobs add to the missions' heist format:
//   track: 'four'           one of these jobs (not Cyrus's crew chain, not the story's)
//   tier: 1..4              how hard: more police, SWAT from tier 3, the roof from tier 3
//   roles                   the four parts: inside, hacker, gunman, driver (one character each)
//   getaway, paths, bags, stars   as the crew heists (heists/data.js)
//   hostages: { quiet, loud }      people held down during the job
//   guards: { quiet, loud }        armed guards at the target
//   waves: { quiet, loud }         police waves while the vault is worked and at the doors
//   vaultSecs: { quiet, loud }     how long the vault takes the hacker (before skill)
//   sniper                  the board offers overwatch with the rifle for the gunman
//   kind: 'bank' | 'truck'
//
// Places are rules of missions/where.js. Another map moves them with
// game.fourSites = { f4_branch: { target: { x, z } } } before the game starts.

const T = { same: 'target' };
const sc = (lines) => ({ type: 'brief4', lines });

const ROLES = {
    inside: 'Inside lead: first through the door, bags the cash',
    hacker: 'Vault and hacker: opens the vault while the others hold',
    gunman: 'Crowd control and the gun: keeps the room down',
    driver: 'Getaway driver: waits with the engine running, drives the escape',
};

// the steps every bank job is made of
const bankSteps = (id) => [
    { type: 'brief4', brief: id },
    { type: 'crewup', text: 'The crew is with you: get in the car (or let the driver take you)', checkpoint: true },
    { type: 'ride', at: T, text: 'To the bank', label: 'The bank' },
    { type: 'stack', at: T, text: 'Stack up at the door: the crew takes the sides (E at the door when they are set)', checkpoint: true },
    { type: 'breach', at: T, text: 'Inside: take the room' },
    { type: 'vault4', at: T, text: 'Hold the room while the vault is opened', checkpoint: true },
    { type: 'bags4', at: T, text: 'Bag the cash', checkpoint: true },
    { type: 'hold4', at: T, only: 'loud', text: 'Hold the doors against the police' },
    { type: 'regroup', at: T, text: 'Regroup at the car' },
    { type: 'escape4', text: 'The escape: to the switch car, lose the police, the drop', checkpoint: true },
];

// (round 31: 2026 dollars, prices.js)
export const FOUR_HEISTS = [
    {
        id: 'f4_branch', track: 'four', kind: 'heist', bank: 'Corbel Savings', tier: 1, name: 'The Four: Corbel Savings', county: 0, giver: 'four', needs: ['prologue'],
        at: { district: 'industry', zone: 'industrial', pick: 7, or: { district: 'old', pick: 11 } },
        target: { crime: 'bank', district: 'old', reach: 900, or: { district: 'old', zone: 'old town', pick: 8 } },
        plant: { district: 'old', zone: 'old town', pick: 23, or: { district: 'old', pick: 18 } },
        drop: { district: 'industry', zone: 'industrial', pick: 15, or: { district: 'industry', pick: 4 } },
        blurb: 'The four of you, together for the first time: a small branch bank in the Old Quarter, Corbel Savings. A soft vault, two guards and a counter of tellers.',
        base: { quiet: usd('reward', 220000), loud: usd('reward', 190000) }, stars: { quiet: 2, loud: 3 },
        roles: ROLES, crew: [],
        getaway: ['van', 'saloon', 'muscle'],
        paths: [{ id: 'lanes', name: 'Old Quarter lanes', note: 'alleys the patrol cars hate', heat: 0 }, { id: 'avenue', name: 'The avenue', note: 'quick, and watched', heat: 1 }],
        bags: { n: 3, kg: 14 }, hostages: { quiet: 3, loud: 6 }, guards: { quiet: 1, loud: 2 }, waves: { quiet: 1, loud: 2 }, vaultSecs: { quiet: 40, loud: 30 },
        setups: [
            { id: 'f4b_meet', name: 'The Four: The Meeting', for: 'both', reward: { money: 0 }, blurb: 'All four at the safehouse for the first time: the plan, who does what.', at: { district: 'industry', zone: 'industrial', pick: 7, or: { district: 'old', pick: 11 } },
                steps: [{ type: 'meet', text: 'The four meet at the safehouse' }] },
            { id: 'f4b_scout', name: 'Corbel Savings: Scout It', for: 'both', reward: { money: usd('reward', 800) }, blurb: 'Photograph the guard, the camera and the vault door.', at: { district: 'industry', zone: 'industrial', pick: 7, or: { district: 'old', pick: 11 } },
                steps: [
                    { type: 'goto', at: { from: 'target', dist: [40, 70] }, text: 'Go and look the bank over', r: 20, checkpoint: true, label: 'Corbel Savings' },
                    { type: 'scout', at: T, things: [{ what: 'guard', off: [6, 3] }, { what: 'camera', off: [-5, 3] }, { what: 'vault', off: [0, -4] }], text: 'Photograph what matters (aim, E, or the phone camera)' },
                    { type: 'escape', dist: 140, text: 'Walk away' },
                ] },
        ],
        steps: bankSteps('f4_branch'),
    },
    {
        id: 'f4_armoured', track: 'four', kind: 'heist', truck: true, bank: 'Larkspur Security', tier: 2, name: 'The Four: The Larkspur Transfer', county: 0, giver: 'four', needs: ['f4_branch'],
        at: { district: 'industry', zone: 'industrial', pick: 7, or: { district: 'old', pick: 11 } },
        target: { district: 'industry', road: 'street', pick: 6, or: { district: 'industry', pick: 9 } },
        plant: { district: 'foundry', pick: 3, or: { district: 'industry', pick: 13 } },
        drop: { district: 'old', zone: 'old town', pick: 30, or: { district: 'old', pick: 6 } },
        blurb: 'A Larkspur Security armoured truck on its run through the industrial district. Stop it at the lights, keep the guards down, burn the doors open. The gunman can take the rifle up high.',
        base: { quiet: usd('reward', 380000), loud: usd('reward', 340000) }, stars: { quiet: 3, loud: 4 },
        roles: ROLES, crew: [], sniper: true,
        getaway: ['pickup', 'van', 'muscle'],
        paths: [{ id: 'yards', name: 'Through the yards', note: 'service roads and loading bays', heat: 0 }, { id: 'highway', name: 'Onto the highway', note: 'fast, and the police are fast too', heat: 1 }],
        bags: { n: 4, kg: 20 }, hostages: { quiet: 0, loud: 0 }, guards: { quiet: 2, loud: 3 }, waves: { quiet: 1, loud: 2 }, vaultSecs: { quiet: 25, loud: 20 },
        setups: [
            { id: 'f4a_scout', name: 'Larkspur: Scout It', for: 'both', reward: { money: usd('reward', 800) }, blurb: 'Photograph the stop at the lights and the camera over the road.', at: { district: 'industry', zone: 'industrial', pick: 7, or: { district: 'old', pick: 11 } },
                steps: [
                    { type: 'goto', at: { from: 'target', dist: [40, 70] }, text: 'Go and look at the lights', r: 20, checkpoint: true, label: 'The lights' },
                    { type: 'scout', at: T, things: [{ what: 'truck', off: [0, 0] }, { what: 'camera', off: [-4, 3] }], text: 'Photograph the truck and the camera' },
                    { type: 'escape', dist: 140, text: 'Walk away' },
                ] },
        ],
        steps: [
            { type: 'brief4', brief: 'f4_armoured' },
            { type: 'crewup', text: 'The crew is with you: get in the car', checkpoint: true },
            { type: 'ride', at: T, text: 'To the ambush point', label: 'The lights' },
            { type: 'ambush', at: T, text: 'Stop the armoured truck and take the guards', checkpoint: true },
            { type: 'vault4', at: T, truck: true, text: 'Hold the street while the doors are burned open', checkpoint: true },
            { type: 'bags4', at: T, text: 'Take the cash boxes', checkpoint: true },
            { type: 'regroup', at: T, text: 'Regroup at the car' },
            { type: 'escape4', text: 'The escape: to the switch car, lose the police, the drop', checkpoint: true },
        ],
    },
    {
        id: 'f4_vault', track: 'four', kind: 'heist', bank: 'Halvard & Crane Mercantile', tier: 3, name: 'The Four: Halvard & Crane', county: 0, giver: 'four', needs: ['f4_armoured'],
        at: { district: 'industry', zone: 'industrial', pick: 7, or: { district: 'old', pick: 11 } },
        target: { crime: 'bank', district: 'midtown', reach: 1100, or: { district: 'downtown', zone: 'centre', pick: 9 } },
        plant: { district: 'old', zone: 'old town', pick: 26, or: { district: 'old', pick: 15 } },
        drop: { district: 'industry', zone: 'industrial', pick: 21, or: { district: 'industry', pick: 7 } },
        blurb: 'A downtown bank with a real vault and a time lock: Halvard & Crane Mercantile. It takes longer, the police come faster, and the tactical team comes too.',
        base: { quiet: usd('reward', 900000), loud: usd('reward', 780000) }, stars: { quiet: 3, loud: 4 },
        roles: ROLES, crew: [],
        getaway: ['van', 'muscle', 'super'],
        paths: [{ id: 'back', name: 'Back streets', note: 'slower, fewer patrols', heat: 0 }, { id: 'boulevard', name: 'The boulevard', note: 'fast, in plain sight', heat: 1 }],
        bags: { n: 5, kg: 20 }, hostages: { quiet: 3, loud: 7 }, guards: { quiet: 2, loud: 3 }, waves: { quiet: 2, loud: 3 }, vaultSecs: { quiet: 60, loud: 45 },
        setups: [
            { id: 'f4v_scout', name: 'Halvard & Crane: Scout It', for: 'both', reward: { money: usd('reward', 1000) }, blurb: 'Photograph the guards, the cameras and the vault door.', at: { district: 'industry', zone: 'industrial', pick: 7, or: { district: 'old', pick: 11 } },
                steps: [
                    { type: 'goto', at: { from: 'target', dist: [40, 70] }, text: 'Go and look the bank over', r: 20, checkpoint: true, label: 'Halvard & Crane' },
                    { type: 'scout', at: T, things: [{ what: 'guard', off: [7, 3] }, { what: 'guard', off: [-7, 3] }, { what: 'camera', off: [4, 5] }, { what: 'vault', off: [0, -5] }], text: 'Photograph what matters' },
                    { type: 'escape', dist: 140, text: 'Walk away' },
                ] },
            { id: 'f4v_car', name: 'Halvard & Crane: The Switch Car', for: 'both', reward: { money: usd('reward', 1000) }, blurb: 'A clean car nobody is looking for, left where the getaway changes cars.', at: { district: 'industry', zone: 'industrial', pick: 7, or: { district: 'old', pick: 11 } },
                steps: [
                    { type: 'steal', at: { district: 'old', zone: 'old town', from: 'start', dist: [150, 300] }, car: 'saloon', paint: 0x6a6f76, text: 'Steal the switch car', label: 'Switch car', checkpoint: true },
                    { type: 'switchcar', at: { district: 'old', zone: 'old town', pick: 26, or: { district: 'old', pick: 15 } }, text: 'Leave it where the getaway will change cars', label: 'Switch point' },
                ] },
        ],
        steps: bankSteps('f4_vault'),
    },
    {
        id: 'f4_central', track: 'four', kind: 'heist', bank: 'Port Meridian Central Bank', tier: 4, name: 'The Four: The Central Bank', county: 0, giver: 'four', needs: ['f4_vault'],
        at: { district: 'industry', zone: 'industrial', pick: 7, or: { district: 'old', pick: 11 } },
        target: { crime: 'bank', district: 'civic', reach: 1200, or: { district: 'towers', pick: 5 } },
        plant: { district: 'midtown', pick: 6, or: { district: 'downtown', pick: 11 } },
        drop: { district: 'ridge', pick: 5, or: { district: 'industry', pick: 17 } },
        blurb: 'Port Meridian Central Bank: the money of the whole county behind one door. Nobody has tried it. Six bags, every unit in the city and the helicopter.',
        base: { quiet: usd('reward', 2600000), loud: usd('reward', 2200000) }, stars: { quiet: 3, loud: 5 },
        roles: ROLES, crew: [],
        getaway: ['van', 'super', 'muscle'],
        paths: [{ id: 'tunnel', name: 'The service road', note: 'under the overpass and away', heat: 0 }, { id: 'bayshore', name: 'The bayshore drive', note: 'fast, open, watched from the air', heat: 1 }],
        bags: { n: 6, kg: 22 }, hostages: { quiet: 4, loud: 8 }, guards: { quiet: 2, loud: 4 }, waves: { quiet: 2, loud: 4 }, vaultSecs: { quiet: 70, loud: 55 },
        setups: [
            { id: 'f4c_scout', name: 'Central Bank: Scout It', for: 'both', reward: { money: usd('reward', 1500) }, blurb: 'Guards at the doors, cameras everywhere, the vault door. All of it on the board.', at: { district: 'industry', zone: 'industrial', pick: 7, or: { district: 'old', pick: 11 } },
                steps: [
                    { type: 'goto', at: { from: 'target', dist: [40, 70] }, text: 'Go and look the bank over', r: 20, checkpoint: true, label: 'Central Bank' },
                    { type: 'scout', at: T, things: [{ what: 'guard', off: [7, 3] }, { what: 'guard', off: [-7, 3] }, { what: 'camera', off: [4, 6] }, { what: 'camera', off: [-4, 6] }, { what: 'vault', off: [0, -6] }], text: 'Photograph what matters' },
                    { type: 'escape', dist: 140, text: 'Walk away' },
                ] },
            { id: 'f4c_car', name: 'Central Bank: The Switch Car', for: 'both', reward: { money: usd('reward', 1000) }, blurb: 'A plain van, left by the overpass.', at: { district: 'industry', zone: 'industrial', pick: 7, or: { district: 'old', pick: 11 } },
                steps: [
                    { type: 'steal', at: { district: 'midtown', from: 'start', dist: [150, 350] }, car: 'van', paint: 0x2a2e34, text: 'Steal the switch van', label: 'Switch van', checkpoint: true },
                    { type: 'switchcar', at: { district: 'midtown', pick: 6, or: { district: 'downtown', pick: 11 } }, text: 'Leave it where the getaway will change cars', label: 'Switch point' },
                ] },
            { id: 'f4c_gear', name: 'Central Bank: Gear', for: 'loud', reward: { money: usd('reward', 500) }, blurb: 'Armour, drills and thermite (and charges where the gun shop sells them).', at: { district: 'industry', zone: 'industrial', pick: 7, or: { district: 'old', pick: 11 } },
                steps: [
                    { type: 'buy', at: { spot: 'gunshops' }, items: ['masks', 'drills', 'thermite', 'armour', 'explosives'], text: 'Buy the gear', label: 'Gear' },
                ] },
        ],
        steps: bankSteps('f4_central'),
    },
];

// The safehouse (where the four meet and the board hangs) for each job: the same warehouse.
// A map without an industrial district uses the `or` rule.

// Places moved by another map (game.fourSites), into the missions' copies too.
export function applyFourSites(game, M) {
    const S = game && game.fourSites;
    if (!S) return false;
    for (const h of FOUR_HEISTS) {
        const o = S[h.id];
        if (!o) continue;
        for (const k of ['at', 'target', 'plant', 'drop']) if (o[k]) h[k] = o[k];
        const d = M && M.defs.get(h.id);
        if (d) for (const k of ['at', 'target', 'plant', 'drop']) d[k] = h[k];
        if (M && M.state.spots) delete M.state.spots[h.id];
    }
    return true;
}

// The heists' order (each opens when the one before is done).
export const FOUR_IDS = FOUR_HEISTS.map((h) => h.id);
export const FOUR_NEWS = {
    f4_branch: 'Four masked robbers hold up Corbel Savings in the Old Quarter',
    f4_armoured: 'Larkspur Security armoured truck stopped and emptied in the industrial district',
    f4_vault: 'Time-locked vault at Halvard & Crane Mercantile opened by a crew of four',
    f4_central: 'Port Meridian Central Bank robbed: four thieves, six bags and no arrests',
};

// (round 23f) In another city the four's jobs do not name Miami's places: the Old Quarter is the old town there, and
// the central bank is the city's own (city_play.mjs read "Old Quarter" and "Meridian" in the news in New York and Houston).
import { usd } from '../prices.js';
import { CITYMAP, CITY_NAME } from '../../data/cities/index.js';
export function cityWords(s) {
    if (!CITYMAP || typeof s !== 'string') return s;
    return s.replace(/Port Meridian Central Bank/g, `${CITY_NAME} Central Bank`).replace(/the Old Quarter/g, 'the old town').replace(/Old Quarter/g, 'Old town').replace(/Meridian/g, CITY_NAME);
}
if (CITYMAP) {
    for (const h of FOUR_HEISTS) {
        for (const k of ['bank', 'blurb', 'name']) h[k] = cityWords(h[k]);
        for (const p of h.paths || []) { p.name = cityWords(p.name); p.note = cityWords(p.note); }
        for (const s of h.setups || []) { s.blurb = cityWords(s.blurb); s.name = cityWords(s.name); }
    }
    for (const k of Object.keys(FOUR_NEWS)) FOUR_NEWS[k] = cityWords(FOUR_NEWS[k]);
}
