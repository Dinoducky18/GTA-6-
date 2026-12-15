// The crew heists, as data in the missions' own heist format (missions/data.js HEISTS),
// with a few more fields that the crew board and the steps of heists/steps.js read:
//
//   track: 'crew'          a crew heist (their own chain of jobs, brought by Cyrus Bellwether)
//   tier: 1..7             how hard: more guards and cameras, more stars, more pay
//   site                   the key in sites.js HEIST_SITES (where it all happens)
//   getaway: [kinds]       the cars the board offers for the getaway
//   paths: [{ id, name, note, heat }]   the escape routes the board offers (heat: stars more or less)
//   bags: { n, kg }        loot bags at the vault and what each weighs
//   stars: { quiet, loud } the police the escape starts with
//
// A rule written as '@target', '@plant', '@drop', '@gear' or '@at' is the heist's place
// from sites.js (filled in when the heists are installed, so a table edit moves them).
// The steps that are not the missions' own kinds are in heists/steps.js: scout, buy,
// switchcar, sneak, crew, bags, blow, getaway, swap, drop.

import { usd } from '../prices.js';
const sc = (lines, at) => ({ type: 'scene', lines, at });
const T = '@target';
const near = (a, b) => ({ from: 'target', dist: [a, b] });

// pieces that every job is made of
const arrive = (label, text) => ({ type: 'goto', at: T, text: text || `Drive to ${label}`, car: true, r: 30, checkpoint: true, label });
const inside = (text) => ({ type: 'switch', role: 'inside', at: T, text: text || 'Switch to the one going in (hold Z)' });
const hackerBeat = (text) => ({ type: 'crew', role: 'hacker', only: 'quiet', text: text || 'Your hacker goes to work on the cameras', fail: 'alarm' });
const gunmanBeat = (text) => ({ type: 'crew', role: 'gunman', only: 'loud', text: text || 'Your gunman takes the floor', fail: 'hurt' });
const driverBeat = () => ({ type: 'crew', role: 'driver', text: 'Your driver brings the car round', fail: 'late' });
const getaway = (why) => ({ type: 'getaway', at: near(14, 28), text: 'Into the getaway car', why, checkpoint: true });
const escape = () => [
    driverBeat(),
    { type: 'swap', at: '@plant', text: 'Switch cars at the one you planted', label: 'Switch car', checkpoint: true },
    { type: 'lose', text: 'Lose the police' },
    { type: 'drop', at: '@drop', text: 'Bring the take to the drop', label: 'The drop' },
];
const overwatch = (n, text) => [
    { type: 'switch', role: 'wheel', at: near(45, 70), free: true, only: 'loud', text: 'Switch to overwatch with the rifle (hold Z)' },
    { type: 'kill', at: T, n, accuracy: 0.16, spread: 9, hp: 60, free: true, only: 'loud', text: text || 'From overwatch: drop the guards coming for the inside (Z: back to the inside)', label: 'Guards' },
];

// (round 31: 2026 dollars, prices.js)
// the set-ups every heist has in some form
const scout = (id, name, things, line) => ({
    id, name: `${name}: Scout It`, for: 'both', reward: { money: usd('reward', 1000) },
    blurb: 'Photograph the guards, the cameras and the way in with the phone camera. Every photo goes up on the board.',
    at: '@at',
    steps: [
        sc([['cyrus', line], ['me', 'Photos. Like a tourist.'], ['cyrus', 'Like a tourist who does not get noticed.']]),
        { type: 'goto', at: near(40, 70), text: 'Go and look the place over', r: 20, checkpoint: true, label: 'The place' },
        { type: 'scout', at: T, things, text: 'Photograph what matters (aim, E, or the phone camera)' },
        { type: 'escape', dist: 140, text: 'Walk away' },
    ],
});
const switchCar = (id, name, kind, paint, where, line) => ({
    id, name: `${name}: The Switch Car`, for: 'both', reward: { money: usd('reward', 1000) },
    blurb: 'A clean car nobody is looking for, left where the getaway will change cars.',
    at: '@at',
    steps: [
        sc([['cyrus', line]]),
        { type: 'steal', at: where, car: kind, paint, text: 'Steal the switch car', label: 'Switch car', checkpoint: true },
        { type: 'switchcar', at: '@plant', text: 'Leave it where the getaway will change cars', label: 'Switch point' },
    ],
});
const buyGear = (id, name, items, line) => ({
    id, name: `${name}: Gear`, for: 'loud', reward: { money: usd('reward', 500) },
    blurb: `Buy what the loud way needs: ${items.join(', ')}.`,
    at: '@at',
    steps: [
        sc([['cyrus', line]]),
        { type: 'buy', at: '@gear', items, text: 'Buy the gear', label: 'Gear' },
        { type: 'goto', at: '@at', text: 'Bring it to the board', r: 10, label: 'Safehouse' },
    ],
});

// (round 31: 2026 dollars, prices.js)
export const CREW_HEISTS = [
    // ------------------------------------------------------------------ 1 a downtown bank
    {
        id: 'cr_halcyon', track: 'crew', tier: 1, site: 'cr_halcyon', name: 'The Halcyon Trust', county: 0, giver: 'cyrus', needs: ['prologue'],
        at: '@at', target: T,
        blurb: 'An old bank downtown with a vault older than its manager. Quietly with the cameras looped and the vault cracked; or loudly, with drills and the police on the way.',
        base: { quiet: usd('reward', 180000), loud: usd('reward', 150000) }, stars: { quiet: 2, loud: 4 },
        roles: { inside: 'into the vault', wheel: 'the getaway, then overwatch' },
        crew: ['driver', 'hacker', 'gunman'],
        getaway: ['saloon', 'muscle', 'van'],
        paths: [{ id: 'back', name: 'Back streets', note: 'slower, fewer patrols', heat: 0 }, { id: 'boulevard', name: 'The boulevard', note: 'fast, but in plain sight', heat: 1 }],
        bags: { n: 3, kg: 18 },
        setups: [
            scout('crh_scout', 'Halcyon', [{ what: 'guard', off: [7, 3] }, { what: 'camera', off: [-5, 2] }, { what: 'vault', off: [0, -4] }], 'The Halcyon has two guards, three cameras and a vault door from before the war. I want pictures of all of it.'),
            switchCar('crh_car', 'Halcyon', 'saloon', 0x7a7f86, { district: 'old', zone: 'old town', from: 'start', dist: [150, 300] }, 'A grey saloon. The most forgettable car in the city. Take one and leave it in the Old Quarter.'),
            { id: 'crh_card', name: 'Halcyon: The Keycard', for: 'quiet', reward: { money: usd('reward', 800) },
                blurb: 'The night manager keeps a keycard in her car. Follow her and lift it.',
                at: '@at',
                steps: [
                    sc([['cyrus', 'The night manager parks behind the bank at seven and takes her lunch in the car. The card is on the dashboard.']]),
                    { type: 'follow', at: T, to: near(350, 600), car: 'hatch', paint: 0x3c6e8f, speed: 11, text: 'Follow the night manager', label: 'Blue hatchback', checkpoint: true },
                    { type: 'plant', at: { same: 'prev' }, onCar: true, secs: 3, verb: 'lift the keycard', bar: 'Lifting the keycard', text: 'Lift the keycard from her car', label: 'Her car' },
                    { type: 'escape', dist: 120, text: 'Walk away' },
                ] },
            buyGear('crh_gear', 'Halcyon', ['masks', 'drills', 'thermite'], 'Masks, a drill that bites steel, and thermite for the cage. The hardware shop will sell you all of it if you smile.'),
        ],
        steps: [
            sc([['cyrus', 'Three bags and out. Nobody counts it in the vault.'], ['me', 'Not even a little?'], ['cyrus', 'Not even a little.']]),
            arrive('the Halcyon Trust'),
            hackerBeat(),
            inside(),
            { type: 'sneak', only: 'quiet', at: T, guards: 2, cams: 2, text: 'Get to the staff door without being seen', checkpoint: true },
            { type: 'hack', only: 'quiet', at: T, len: 5, secs: 16, text: 'Open the staff door with the keycard', label: 'Staff door' },
            { type: 'kill', only: 'loud', at: T, n: 3, accuracy: 0.18, spread: 7, text: 'Take the lobby: the guards first', label: 'Lobby', onStart: [['wanted', 3, 'A bank is being robbed']] },
            gunmanBeat(),
            { type: 'enter', at: T, text: 'Into the bank', label: 'The bank', checkpoint: true },
            { type: 'crack', only: 'quiet', at: T, secs: 12, verb: 'crack the vault', bar: 'Cracking the vault', text: 'Crack the vault door' },
            { type: 'blow', only: 'loud', at: { from: 'player', dist: [2, 3] }, secs: 6, verb: 'drill the vault door', bar: 'Drilling', text: 'Drill the vault door', onDone: [['alarm'], ['roadblocks', 'on']] },
            { type: 'bags', at: T, text: 'Fill the bags', checkpoint: true },
            { type: 'defend', only: 'loud', at: T, secs: 35, waves: 2, per: 3, accuracy: 0.15, text: 'Hold off the first police at the doors', label: 'The doors' },
            ...overwatch(2),
            { type: 'switch', role: 'wheel', at: near(14, 28), text: 'Switch to the getaway driver (hold Z)' },
            getaway('The Halcyon Trust was robbed'),
            ...escape(),
        ],
    },
    // ------------------------------------------------------------------ 2 jewellers on the beachfront
    {
        id: 'cr_seaglass', track: 'crew', tier: 2, site: 'cr_seaglass', name: 'Seaglass & Pearl', county: 0, giver: 'cyrus', needs: ['cr_halcyon'],
        at: '@at', target: T,
        blurb: 'A jewellers on the Coral Beach front, the week a shipment of pearls comes in. In through the roof hatch with the cameras looped, or smash and grab with the beach watching.',
        base: { quiet: usd('reward', 240000), loud: usd('reward', 200000) }, stars: { quiet: 2, loud: 4 },
        roles: { inside: 'into the shop', wheel: 'the car on the beachfront' },
        crew: ['driver', 'hacker', 'gunman'],
        getaway: ['super', 'muscle', 'hatch'],
        paths: [{ id: 'causeway', name: 'Over the causeway', note: 'one way in and out: quick or caught', heat: 1 }, { id: 'hotels', name: 'Behind the hotels', note: 'narrow, slow, out of sight', heat: 0 }],
        bags: { n: 2, kg: 9 },
        setups: [
            scout('crs_scout', 'Seaglass', [{ what: 'guard', off: [5, 5] }, { what: 'camera', off: [-4, 4] }, { what: 'case', off: [1, -3] }], 'One doorman, cameras over the door and the till, and the pearls in the long case at the back. Photograph the lot.'),
            switchCar('crs_car', 'Seaglass', 'hatch', 0xd8d4c8, { district: 'deco', from: 'start', dist: [200, 400] }, 'Something small and cream-coloured. Coral Beach is full of them. Leave it behind the hotels.'),
            { id: 'crs_uniform', name: 'Seaglass: The Uniform', for: 'quiet', reward: { money: usd('reward', 800) },
                blurb: 'An alarm engineer\'s overalls and badge, from the firm\'s van.',
                at: '@at',
                steps: [
                    sc([['cyrus', 'The alarm firm sends a van to the strip every morning. The overalls hang in the back.']]),
                    { type: 'plant', at: near(180, 320), secs: 3, verb: 'take the overalls and the badge', bar: 'Taking the overalls', text: 'Take the engineer\'s overalls from the van', label: 'Alarm van', checkpoint: true },
                    { type: 'escape', dist: 140, text: 'Leave before the engineer is back' },
                ] },
            buyGear('crs_gear', 'Seaglass', ['masks', 'hammers'], 'Masks and hammers. Toughened glass needs a toughened swing.'),
        ],
        steps: [
            sc([['cyrus', 'Pearls first, the rest if there is time. There will not be time.']]),
            arrive('Seaglass & Pearl'),
            hackerBeat('Your hacker loops the shop\'s cameras'),
            inside(),
            { type: 'sneak', only: 'quiet', at: T, guards: 2, cams: 2, text: 'In the overalls: to the alarm panel without the doorman looking twice', checkpoint: true },
            { type: 'hack', only: 'quiet', at: T, len: 5, secs: 14, text: 'Put the alarm panel to sleep', label: 'Alarm panel' },
            { type: 'enter', at: T, text: 'Into the shop', label: 'Seaglass & Pearl', onStart: [['loudAlarm']], checkpoint: true },
            gunmanBeat('Your gunman keeps the customers down'),
            { type: 'crack', at: T, secs: 7, verb: 'empty the cases', bar: 'Emptying the cases', text: 'Empty the pearl case' },
            { type: 'bags', at: T, text: 'Bag it all', checkpoint: true },
            ...overwatch(2, 'From the hotel roof: stop the security car coming down the front'),
            { type: 'switch', role: 'wheel', at: near(14, 28), text: 'Switch to the driver (hold Z)' },
            getaway('Seaglass & Pearl was robbed'),
            ...escape(),
        ],
    },
    // ------------------------------------------------------------------ 3 the club strip
    {
        id: 'cr_sirocco', track: 'crew', tier: 3, site: 'cr_sirocco', name: 'The Sirocco Back Office', county: 0, giver: 'cyrus', needs: ['cr_seaglass'],
        at: '@at', target: T,
        blurb: 'Club Sirocco on the strip counts a weekend of cash in a back office. Through the kitchen corridor while the music is loud, or through the bouncers with the lights on.',
        base: { quiet: usd('reward', 300000), loud: usd('reward', 260000) }, stars: { quiet: 2, loud: 4 },
        roles: { inside: 'into the back office', wheel: 'the car in the alley' },
        crew: ['driver', 'hacker', 'gunman'],
        getaway: ['muscle', 'saloon', 'super'],
        paths: [{ id: 'alley', name: 'The service alley', note: 'tight turns, no cameras', heat: 0 }, { id: 'strip', name: 'Straight down the strip', note: 'crowds and patrol cars', heat: 1 }],
        bags: { n: 3, kg: 15 },
        hours: [22, 4],
        setups: [
            scout('crc_scout', 'Sirocco', [{ what: 'guard', off: [6, 2] }, { what: 'guard', off: [-6, 3] }, { what: 'camera', off: [0, 5] }, { what: 'door', off: [2, -4] }], 'Two bouncers, one camera on the alley and the kitchen door nobody locks. Pictures, please.'),
            switchCar('crc_car', 'Sirocco', 'saloon', 0x2c2f36, { district: 'towers', from: 'start', dist: [250, 500] }, 'A dark saloon from Bayfront. Leave it in a car park where nobody looks at dark saloons.'),
            { id: 'crc_pass', name: 'Sirocco: The Staff Pass', for: 'quiet', reward: { money: usd('reward', 800) },
                blurb: 'The bar manager rides home on the night bus route with the staff pass on her belt. Her car is easier.',
                at: '@at',
                steps: [
                    sc([['cyrus', 'The bar manager drives a white van. Follow it, and when she stops for cigarettes, the pass is on the seat.']]),
                    { type: 'follow', at: T, to: near(400, 700), car: 'van', paint: 0xeeeeee, speed: 12, text: 'Follow the bar manager\'s van', label: 'White van', checkpoint: true },
                    { type: 'plant', at: { same: 'prev' }, onCar: true, secs: 3, verb: 'take the staff pass', bar: 'Taking the pass', text: 'Take the staff pass from the van', label: 'Her van' },
                    { type: 'escape', dist: 120, text: 'Walk away' },
                ] },
            buyGear('crc_gear', 'Sirocco', ['masks', 'drills', 'armour'], 'Masks, a drill and body armour. Bouncers do not like being robbed.'),
        ],
        steps: [
            sc([['cyrus', 'The music covers everything. Use it.'], ['me', 'What are they playing?'], ['cyrus', 'Does it matter?'], ['me', 'It does if I have to hear it for an hour.']]),
            arrive('Club Sirocco'),
            hackerBeat('Your hacker takes the club\'s cameras'),
            inside(),
            { type: 'sneak', only: 'quiet', at: T, guards: 3, cams: 2, text: 'Down the kitchen corridor without being seen', checkpoint: true },
            { type: 'hack', only: 'quiet', at: T, len: 6, secs: 15, text: 'Open the office door with the staff pass', label: 'Office door' },
            { type: 'kill', only: 'loud', at: T, n: 4, accuracy: 0.2, spread: 8, text: 'Deal with the bouncers', label: 'Bouncers', onStart: [['wanted', 3, 'Shooting at a nightclub']] },
            gunmanBeat(),
            { type: 'enter', at: T, text: 'Into the back office', label: 'Back office', checkpoint: true },
            { type: 'crack', only: 'quiet', at: T, secs: 11, verb: 'crack the office safe', bar: 'Cracking the safe', text: 'Crack the safe' },
            { type: 'blow', only: 'loud', at: { from: 'player', dist: [2, 3] }, secs: 6, verb: 'drill the safe', bar: 'Drilling', text: 'Drill the safe', onDone: [['alarm']] },
            { type: 'bags', at: T, text: 'Fill the bags', checkpoint: true },
            ...overwatch(3),
            { type: 'switch', role: 'wheel', at: near(14, 28), text: 'Switch to the driver in the alley (hold Z)' },
            getaway('Club Sirocco was robbed'),
            ...escape(),
        ],
    },
    // ------------------------------------------------------------------ 4 an armoured truck on the highway
    {
        id: 'cr_ironside', track: 'crew', tier: 4, site: 'cr_ironside', name: 'The Ironside Run', county: 0, giver: 'cyrus', needs: ['cr_sirocco'],
        at: '@at', target: T,
        blurb: 'An Ironside Cash Logistics armoured truck takes the highway past the airport. A stinger across the lane and the tracker killed; or a heavy truck into its side.',
        base: { quiet: usd('reward', 360000), loud: usd('reward', 330000) }, stars: { quiet: 3, loud: 4 },
        roles: { inside: 'stops the truck and opens it', wheel: 'overwatch with the rifle, then the getaway' },
        crew: ['driver', 'hacker', 'gunman'],
        getaway: ['muscle', 'pickup', 'super'],
        paths: [{ id: 'service', name: 'The airport service road', note: 'empty, but fenced', heat: 0 }, { id: 'interstate', name: 'Back on the highway', note: 'fast, and the police are fast too', heat: 1 }],
        bags: { n: 3, kg: 20 },
        setups: [
            scout('cri_scout', 'Ironside', [{ what: 'truck', off: [0, 0] }, { what: 'guard', off: [4, 3] }, { what: 'camera', off: [-3, -2] }], 'The truck stops for fuel by the airport. Photograph it, the guard, and the camera on its roof.'),
            switchCar('cri_car', 'Ironside', 'pickup', 0x8a3a2a, { district: 'industry', from: 'start', dist: [150, 350] }, 'A pickup with mud on it. Leave it by the park where the road bends.'),
            { id: 'cri_stinger', name: 'Ironside: The Stinger', for: 'quiet', reward: { money: usd('reward', 800) },
                blurb: 'A police stinger strip from a patrol car\'s boot.',
                at: '@at',
                steps: [
                    sc([['cyrus', 'Every patrol car carries a stinger in the boot. One is parked outside a doughnut shop right now.']]),
                    { type: 'plant', at: near(150, 300), secs: 4, verb: 'open the boot and take the stinger', bar: 'Taking the stinger', text: 'Take the stinger from the patrol car', label: 'Patrol car', checkpoint: true },
                    { type: 'lose', stars: 1, why: 'A patrol car was robbed', text: 'Get away from the doughnut shop' },
                ] },
            buyGear('cri_gear', 'Ironside', ['masks', 'thermite', 'explosives'], 'Thermite for the rear doors. If the gun shop has charges, those too.'),
        ],
        steps: [
            sc([['cyrus', 'Two guards, a tracker and a driver who reads the news. Do not make the news.']]),
            arrive('the ambush point', 'Get into position by the highway'),
            inside('Switch to the one who stops the truck (hold Z)'),
            { type: 'plant', only: 'quiet', at: near(3, 8), secs: 3, verb: 'lay the stinger', bar: 'Laying the stinger', text: 'Lay the stinger across the lane (from the kerb, mind the traffic)', label: 'The lane' },
            hackerBeat('Your hacker kills the truck\'s tracker'),
            { type: 'chase', at: T, car: 'swat', paint: 0x2e3a34, speed: 16, hp: 0.6, armoured: true, shooters: true, text: 'Stop the armoured truck', label: 'Armoured truck', checkpoint: true },
            { type: 'switch', role: 'wheel', at: { from: 'prev', dist: [40, 70] }, free: true, text: 'Switch to overwatch (hold Z)' },
            { type: 'kill', only: 'loud', at: { same: 'prev' }, n: 2, accuracy: 0.18, hp: 70, free: true, text: 'Take out the guards', label: 'Guards', onStart: [['wanted', 2, 'An armoured truck was stopped']] },
            { type: 'plant', only: 'quiet', at: { same: 'prev' }, secs: 3, free: true, verb: 'tie up the dazed guards', bar: 'Tying up the guards', text: 'From overwatch the guards are covered: tie them up (Z: back to the truck)', label: 'Guards' },
            { type: 'switch', role: 'inside', at: { same: 'prev' }, free: true, text: 'Back to the truck (hold Z)' },
            { type: 'blow', at: { same: 'prev' }, secs: 5, verb: 'burn the rear doors open', bar: 'Thermite on the doors', text: 'Open the rear doors' },
            { type: 'bags', at: { same: 'prev' }, text: 'Take the cash boxes', checkpoint: true },
            getaway('An Ironside truck was robbed'),
            ...escape(),
        ],
    },
    // ------------------------------------------------------------------ 5 a mansion on the islands, a party as cover
    {
        id: 'cr_brisa', track: 'crew', tier: 5, site: 'cr_brisa', name: 'Villa Brisa', county: 0, giver: 'cyrus', needs: ['cr_ironside'],
        at: '@at', target: T,
        blurb: 'A shipping heir\'s party at a waterfront villa on Palm Isles; the guests\' jewels in the safe upstairs. In a dinner jacket among the guests, or over the wall with the party still going.',
        base: { quiet: usd('reward', 440000), loud: usd('reward', 380000) }, stars: { quiet: 2, loud: 5 },
        roles: { inside: 'at the party, then upstairs', wheel: 'the car at the gate' },
        crew: ['driver', 'hacker', 'gunman'],
        getaway: ['super', 'saloon', 'muscle'],
        paths: [{ id: 'bridge', name: 'Over the island bridge', note: 'the only bridge: a road block there would be the end', heat: 1 }, { id: 'canal', name: 'Along the canals', note: 'twisting, dark, slow', heat: 0 }],
        bags: { n: 2, kg: 8 },
        hours: [20, 2],
        setups: [
            scout('crb_scout', 'Brisa', [{ what: 'guard', off: [6, 4] }, { what: 'guard', off: [-6, 5] }, { what: 'camera', off: [0, 6] }, { what: 'safe', off: [0, -5] }], 'Bodyguards at the gate and on the lawn, a camera over the pool, and the window of the room with the safe. From the water side, if you can.'),
            switchCar('crb_car', 'Brisa', 'super', 0xf2f2ee, { district: 'marina', from: 'start', dist: [200, 400] }, 'At a party like this, the getaway changes into a white supercar. Nobody stops a white supercar on Palm Isles.'),
            { id: 'crb_invite', name: 'Brisa: The Invitation', for: 'quiet', reward: { money: usd('reward', 800) },
                blurb: 'A guest\'s invitation, from his car at the yacht club.',
                at: '@at',
                steps: [
                    sc([['cyrus', 'A guest is drinking at the yacht club before the party. His invitation is in the glovebox of the convertible outside.']]),
                    { type: 'plant', at: near(200, 400), secs: 3, verb: 'take the invitation', bar: 'Taking the invitation', text: 'Take the invitation from the guest\'s car', label: 'The convertible', checkpoint: true },
                    { type: 'escape', dist: 120, text: 'Stroll away' },
                ] },
            buyGear('crb_gear', 'Brisa', ['masks', 'drills', 'armour', 'explosives'], 'The safe is a good one. Bring a drill, and charges if the gun shop has any.'),
        ],
        steps: [
            sc([['cyrus', 'Smile at the guests. Eat something. Then go upstairs as if you live there.'], ['me', 'Do I get to keep the dinner jacket?'], ['cyrus', 'You get to keep your freedom.']]),
            arrive('Villa Brisa'),
            hackerBeat('Your hacker takes the villa\'s cameras'),
            inside('Switch to the guest (hold Z)'),
            { type: 'sneak', only: 'quiet', at: T, guards: 4, cams: 2, text: 'Mingle: up to the house without the bodyguards seeing you go', checkpoint: true },
            { type: 'hack', only: 'quiet', at: T, len: 6, secs: 15, text: 'Open the study door', label: 'Study door' },
            { type: 'kill', only: 'loud', at: T, n: 5, accuracy: 0.2, spread: 9, text: 'Over the wall: the bodyguards', label: 'Bodyguards', onStart: [['wanted', 3, 'Shooting at a party on Palm Isles']] },
            gunmanBeat('Your gunman keeps the guests by the pool'),
            { type: 'enter', at: T, text: 'Into the villa', label: 'Villa Brisa', checkpoint: true },
            { type: 'crack', only: 'quiet', at: T, secs: 12, verb: 'crack the safe', bar: 'Cracking the safe', text: 'Crack the safe upstairs' },
            { type: 'blow', only: 'loud', at: { from: 'player', dist: [2, 3] }, secs: 5, verb: 'blow the safe', bar: 'Setting the charge', text: 'Blow the safe', onDone: [['alarm'], ['heli', 'on']] },
            { type: 'bags', at: T, text: 'Bag the jewels', checkpoint: true },
            ...overwatch(3, 'From the boathouse roof: the bodyguards coming up the lawn'),
            { type: 'switch', role: 'wheel', at: near(14, 28), text: 'Switch to the driver at the gate (hold Z)' },
            getaway('Villa Brisa was robbed during a party'),
            ...escape(),
        ],
    },
    // ------------------------------------------------------------------ 6 a cargo ship at the port
    {
        id: 'cr_kestrel', track: 'crew', tier: 6, site: 'cr_kestrel', name: 'The Kestrel Dawn', county: 0, giver: 'cyrus', needs: ['cr_brisa'],
        at: '@at', target: T,
        blurb: 'A container ship at the Seaport with one container of gold that is not on its list. Past the dock guards with forged papers, or through the gate with the cranes for cover.',
        base: { quiet: usd('reward', 520000), loud: usd('reward', 460000) }, stars: { quiet: 3, loud: 5 },
        roles: { inside: 'onto the quay, into the container', wheel: 'up a crane with the rifle, then the getaway' },
        crew: ['driver', 'hacker', 'gunman'],
        getaway: ['van', 'pickup', 'muscle'],
        paths: [{ id: 'yards', name: 'Through the container yards', note: 'a maze, and the police get lost in it too', heat: 0 }, { id: 'expressway', name: 'The port expressway', note: 'straight out, straight into the road blocks', heat: 1 }],
        bags: { n: 4, kg: 25 },
        setups: [
            scout('crk_scout', 'Kestrel', [{ what: 'guard', off: [6, 3] }, { what: 'guard', off: [-6, 4] }, { what: 'camera', off: [3, 6] }, { what: 'container', off: [0, -6] }], 'The gate, the guards, the camera on the crane and container KDU 4471. Get the number in the picture.'),
            switchCar('crk_car', 'Kestrel', 'van', 0x4a5a6a, { district: 'industry', from: 'start', dist: [200, 400] }, 'Gold is heavy. The switch car is a van. Leave it by the airport cargo sheds.'),
            { id: 'crk_papers', name: 'Kestrel: The Papers', for: 'quiet', reward: { money: usd('reward', 800) },
                blurb: 'A customs agent\'s stamp and papers, from his car outside the port office.',
                at: '@at',
                steps: [
                    sc([['cyrus', 'A customs agent leaves his stamp in his car when he goes in for coffee. He goes in for a lot of coffee.']]),
                    { type: 'plant', at: near(150, 300), secs: 3, verb: 'take the stamp and the papers', bar: 'Taking the papers', text: 'Take the customs papers from his car', label: 'Customs car', checkpoint: true },
                    { type: 'escape', dist: 150, text: 'Leave the port' },
                ] },
            buyGear('crk_gear', 'Kestrel', ['masks', 'thermite', 'armour', 'explosives'], 'Container seals laugh at drills. Thermite, armour, and charges if they are on sale.'),
        ],
        steps: [
            sc([['cyrus', 'Four bags of gold and every one of them weighs as much as a child. Do not run with them.'], ['me', 'How do you know what a child weighs?'], ['cyrus', 'I have nephews.']]),
            arrive('the Seaport', 'Get to the container port'),
            hackerBeat('Your hacker puts the forged papers into the port system'),
            inside('Switch to the one going onto the quay (hold Z)'),
            { type: 'sneak', only: 'quiet', at: T, guards: 4, cams: 3, text: 'Across the quay to the container without being seen', checkpoint: true },
            { type: 'kill', only: 'loud', at: T, n: 5, accuracy: 0.22, spread: 9, text: 'Through the gate: the dock guards', label: 'Dock guards', onStart: [['wanted', 3, 'Shooting at the Seaport']] },
            gunmanBeat(),
            ...overwatch(3, 'From the crane: the guards coming along the quay'),
            { type: 'crack', only: 'quiet', at: T, secs: 10, verb: 'cut the container seal', bar: 'Cutting the seal', text: 'Cut the container seal' },
            { type: 'blow', only: 'loud', at: T, secs: 5, verb: 'blow the container doors', bar: 'Setting the charge', text: 'Blow the container doors', onDone: [['alarm'], ['roadblocks', 'on']] },
            { type: 'bags', at: T, text: 'Load the gold', checkpoint: true },
            { type: 'switch', role: 'wheel', at: near(14, 28), text: 'Switch to the driver (hold Z)' },
            getaway('Gold was stolen from a ship at the Seaport'),
            ...escape(),
        ],
    },
    // ------------------------------------------------------------------ 7 the central reserve
    {
        id: 'cr_reserve', track: 'crew', tier: 7, site: 'cr_reserve', name: 'The Central Reserve', county: 0, giver: 'cyrus', needs: ['cr_kestrel'],
        at: '@at', target: T,
        blurb: 'The city\'s central reserve vault, under the Bayfront towers. Everything the crew has done was practice. And the Brackwater crew has heard about it too.',
        base: { quiet: usd('reward', 1600000), loud: usd('reward', 1400000) }, stars: { quiet: 3, loud: 5 },
        roles: { inside: 'down to the vault', wheel: 'overwatch from the tower opposite, then the getaway' },
        crew: ['driver', 'hacker', 'gunman'],
        getaway: ['van', 'super', 'muscle'],
        paths: [{ id: 'tunnel', name: 'The service tunnel', note: 'under the towers and out by the park', heat: 0 }, { id: 'bayshore', name: 'The bayshore drive', note: 'fast, open, watched from the air', heat: 1 }],
        bags: { n: 6, kg: 22 },
        setups: [
            scout('crr_scout', 'Reserve', [{ what: 'guard', off: [7, 3] }, { what: 'guard', off: [-7, 3] }, { what: 'camera', off: [4, 6] }, { what: 'camera', off: [-4, 6] }, { what: 'vault', off: [0, -6] }], 'Guards at both doors, cameras everywhere, and a vault door the size of a garage. I need all of it on the wall.'),
            switchCar('crr_car', 'Reserve', 'van', 0x2a2e34, { district: 'towers', from: 'start', dist: [200, 400] }, 'A plain black van. Leave it by the stadium. Lock it this time.'),
            { id: 'crr_codes', name: 'Reserve: The Codes', for: 'quiet', reward: { money: usd('reward', 1500) },
                blurb: 'The vault manager\'s code tablet: follow his car and take it when he stops.',
                at: '@at',
                steps: [
                    sc([['cyrus', 'The vault manager carries the day\'s codes on a tablet. He drives a dull car very carefully. Follow it.']]),
                    { type: 'follow', at: T, to: near(500, 800), car: 'saloon', paint: 0x5a5e66, speed: 12, text: 'Follow the vault manager', label: 'Grey saloon', checkpoint: true },
                    { type: 'plant', at: { same: 'prev' }, onCar: true, secs: 4, verb: 'take the code tablet', bar: 'Taking the tablet', text: 'Take the code tablet from his car', label: 'His car' },
                    { type: 'escape', dist: 140, text: 'Walk away' },
                ] },
            buyGear('crr_gear', 'Reserve', ['masks', 'drills', 'thermite', 'armour', 'explosives'], 'Everything. Masks, drills, thermite, armour, and every charge the gun shop will sell.'),
        ],
        steps: [
            sc([['cyrus', 'Six bags. The biggest score this city has seen.'], ['me', 'And the Brackwater crew?'], ['cyrus', 'Silas Mott talks too much in the wrong bars. If they come, they come at the end. Keep something in hand.']]),
            arrive('the Central Reserve'),
            hackerBeat('Your hacker goes into the Reserve\'s systems'),
            inside('Switch to the one going down to the vault (hold Z)'),
            { type: 'sneak', only: 'quiet', at: T, guards: 5, cams: 4, text: 'Down through the building without being seen', checkpoint: true },
            { type: 'hack', only: 'quiet', at: T, len: 7, secs: 16, text: 'Open the vault corridor', label: 'Corridor door' },
            { type: 'kill', only: 'loud', at: T, n: 6, accuracy: 0.22, spread: 9, text: 'Take the lobby: the Reserve\'s guards', label: 'Guards', onStart: [['wanted', 4, 'The Central Reserve is being robbed']] },
            gunmanBeat(),
            { type: 'enter', at: T, text: 'Into the Reserve', label: 'The Reserve', checkpoint: true },
            { type: 'hack', only: 'quiet', at: T, len: 7, secs: 15, text: 'Put the vault timer to sleep', label: 'Vault timer' },
            { type: 'crack', only: 'quiet', at: T, secs: 14, verb: 'crack the vault', bar: 'Cracking the vault', text: 'Crack the vault door' },
            { type: 'blow', only: 'loud', at: { from: 'player', dist: [2, 3] }, secs: 7, verb: 'blow the vault door', bar: 'Setting the charges', text: 'Blow the vault door', onDone: [['alarm'], ['roadblocks', 'on'], ['heli', 'on']] },
            { type: 'bags', at: T, text: 'Fill six bags', checkpoint: true },
            { type: 'defend', only: 'loud', at: T, secs: 45, waves: 3, per: 3, accuracy: 0.16, text: 'Hold off the police at the doors', label: 'The doors' },
            ...overwatch(3, 'From the tower opposite: the tactical team on the plaza'),
            { type: 'switch', role: 'wheel', at: near(14, 28), text: 'Switch to the getaway driver (hold Z)' },
            getaway('The Central Reserve was robbed'),
            driverBeat(),
            { type: 'swap', at: '@plant', text: 'Switch cars at the one you planted', label: 'Switch car', checkpoint: true },
            sc([['silas', 'Nice van you left by the stadium. We took two of your bags out of it while you were busy. Thanks for the work.'], ['me', 'Silas Mott. Cyrus said you talk too much.'], ['silas', 'Cyrus says a lot of things. Catch us if you can.']]),
            { type: 'chase', at: { from: 'player', dist: [40, 80] }, car: 'muscle', paint: 0x8a1c14, speed: 23, hp: 0.8, shooters: true, text: 'Stop the Brackwater crew\'s car', label: 'Brackwater car', checkpoint: true },
            { type: 'kill', at: { same: 'prev' }, n: 3, accuracy: 0.2, spread: 5, text: 'Deal with the Brackwater crew and take the bags back', label: 'Brackwater crew' },
            { type: 'lose', text: 'Lose the police' },
            { type: 'drop', at: '@drop', text: 'Bring the take to the drop', label: 'The drop' },
            sc([['cyrus', 'All six bags. Silas will be telling this story for years, and he will be lying about it.'], ['me', 'What now?'], ['cyrus', 'Now? Now we retire. For a month.']]),
        ],
    },
];

// What each piece of gear costs (heists/steps.js buy). 'explosives' is only sold where the
// game has explosives (game.explosives).
// (round 31: 2026 dollars, prices.js)
export const GEAR = {
    masks: { name: 'Masks', cost: usd('reward', 300) },
    hammers: { name: 'Hammers', cost: usd('reward', 200) },
    drills: { name: 'A heavy drill', cost: usd('reward', 2500) },
    thermite: { name: 'Thermite', cost: usd('reward', 3500) },
    armour: { name: 'Body armour', cost: usd('reward', 2000) },
    explosives: { name: 'Breaching charges', cost: usd('reward', 6000), needs: 'explosives' },
};

// The cars the board offers, by kind (a car of the catalogue), with what each is good for.
export const GETAWAY_CARS = {
    saloon: { name: 'A grey saloon', note: 'nobody looks at it twice', heat: -1 },
    muscle: { name: 'A muscle car', note: 'fast in a straight line, loud', heat: 0 },
    van: { name: 'A panel van', note: 'room for every bag, slow', heat: 0, bags: true },
    super: { name: 'A supercar', note: 'the fastest, and everyone remembers it', heat: 1 },
    hatch: { name: 'A hatchback', note: 'small, quick round corners', heat: -1 },
    pickup: { name: 'A pickup', note: 'heavy, pushes through a road block', heat: 0, ram: true },
};

// ---------------------------------------------------------------------- the places
// A rule written as '@part' becomes the heist's place from sites.js; '@target' inside the
// steps is the target the job has found ({ same: 'target' }). The words are kept (_sites)
// so that game.heistSites, set by another piece, can move the heists again at install.
import { siteRule } from './sites.js';
const PART = { '@target': 'target', '@plant': 'plant', '@drop': 'drop', '@gear': 'gear', '@at': 'at' };
function fillRule(holder, key, id, game, inSteps) {
    const keep = holder._sites || (holder._sites = {});
    const word = keep[key] || holder[key];
    if (typeof word !== 'string' || !PART[word]) return;
    keep[key] = word;
    holder[key] = inSteps && word === '@target' ? { same: 'target' } : siteRule(game, id, PART[word]);
}
function fillHeist(h, game) {
    fillRule(h, 'at', h.site, game, false);
    fillRule(h, 'target', h.site, game, false);
    const steps = [...h.steps, ...h.setups.flatMap((s) => { fillRule(s, 'at', h.site, game, false); return s.steps; })];
    for (const s of steps) { fillRule(s, 'at', h.site, game, true); fillRule(s, 'to', h.site, game, true); }
}
for (const h of CREW_HEISTS) fillHeist(h, null);

// The places again with game.heistSites (another piece's map), into the missions' copies too.
export function applySites(game, M) {
    if (!game || !game.heistSites) return false;
    for (const h of CREW_HEISTS) {
        fillHeist(h, game);
        if (!M) continue;
        const d = M.defs.get(h.id);
        if (d) { d.at = h.at; d.target = h.target; }
        for (const s of h.setups) { const sd = M.defs.get(s.id); if (sd) sd.at = s.at; }
        const S = M.state.spots;
        if (S) { delete S[h.id]; for (const s of h.setups) delete S[s.id]; }
    }
    if (M) M.refreshMarkers();
    return true;
}
