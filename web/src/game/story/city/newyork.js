// New York's story (round 22): "The Night Boat". Five missions for Rosa, Book, Yuna and Sal.
//
// A parking-garage empire (Pike Park, forty garages) loses cars the ticket machines never saw. They leave the
// city on a ferry that sails after the timetable ends. The turn: the cab co-op's own dispatcher signs for them.
// The end, on the East River at night: the drivers get their cars and the books, or the four keep the boat.
// Every place is a rule (missions/where.js). Plain data: only prices.js is imported.

import { usd } from '../../prices.js';

const sc = (lines, at) => ({ type: 'scene', lines, at });

// (round 31: 2026 dollars, prices.js)
export default {
    city: 'newyork', title: 'The Night Boat', endingFlag: 'ny_end',
    blurb: 'Cars go into the Pike Park garages and do not come out. A ferry sails from the Navy Yard at twenty to three, when no ferry runs.',
    cast: {
        ny_mags: { name: 'Mags Oyelaran', roster: 'office_05', role: 'night dispatcher of the Lantern Cab drivers\' co-op', color: '#ffc837', bye: 'I have nothing to say to you. Or to anyone, my lawyer tells me.' },
        ny_tess: { name: 'Tess Marchetti', roster: 'builder_01', role: 'a deckhand on the East River boats who went to school with Book', color: '#00abeb', bye: 'The river is quiet. Leave it quiet a while.' },
        ny_pike: { name: 'Cornelius Pike', roster: 'office_09', role: 'owns Pike Park: forty garages and a great many tow trucks', color: '#ff7a3d' },
        ny_dov: { name: 'Dov Szalai', roster: 'mechanic_03', role: 'Pike\'s garage foreman, who counts cars for a living', color: '#9aa3ad' },
    },
    endings: {
        drivers: { name: 'Clean Fares', text: 'The cabs come off the boat before dawn and the books go to forty drivers who can read. Pike sells his garages to pay his lawyers; Mags takes a bus out of the city. The four go back to work, and nobody tows a Lantern cab again.' },
        boat: { name: 'The 2:40', text: 'The ferry still sails at twenty to three, and the four decide what is on it. Pike pays to park on his own levels. The drivers got their cars back, in the end, and never asked how.' },
    },
    missions: [
        {
            id: 'ny_ticket', name: 'Lost Ticket', who: [0], giver: 'ny_mags',
            at: { district: 'midtown', pick: 1 },
            blurb: 'Six Lantern cabs went into a Pike Park garage this month and the machine says they were never there. Mags wants one found.',
            ring: 'Rosa. Six of my cars are in a garage that says it never saw them. Come by the dispatch office and I will tell you which level.',
            reward: { money: usd('reward', 1800), rep: 10 },
            steps: [
                sc([['ny_mags', 'Six of my drivers parked with Pike Park this month, Rosa. Six cabs never came back down the ramp.'], [0, 'A garage is a building. Cars do not get lost in a building.'], ['ny_mags', 'The ticket machine says they were never there. Level four, the big one off the avenue. Yellow, my number on the door.'], [0, 'And if somebody asks for the ticket?'], ['ny_mags', 'Then you drive like you used to.']]),
                { type: 'goto', at: { district: 'towers', from: 'start', dist: [350, 700] }, text: 'Drive to the Pike Park garage', car: true, r: 18, checkpoint: true, label: 'Pike Park' },
                { type: 'steal', at: { from: 'prev', dist: [30, 80] }, car: 'saloon', paint: 0xf2c200, text: 'Take the Lantern cab back (the yellow saloon)', label: 'The cab', checkpoint: true },
                sc([['ny_dov', 'Hey! That car is in the system!'], [0, 'It is not in the system. That is the whole problem.']]),
                { type: 'escape', dist: 380, chasers: 2, car: 'pickup', text: 'Lose Pike\'s tow trucks' },
                { type: 'deliver', at: { district: 'old', pick: 2 }, what: 'car', leave: true, maxDamage: 1.5, text: 'Bring the cab to the co-op\'s lot downtown', label: 'Lantern Cab lot' },
            ],
            outro: [{ lines: [[0, 'There was a ferry timetable in the glovebox. One sailing is circled. Two forty in the morning.'], ['ny_mags', 'No boat runs at two forty.'], [0, 'That is what the garage said about your cabs.']] }],
        },
        {
            id: 'ny_steel', name: 'High Steel', who: [1], giver: 'ny_tess',
            at: { district: 'port', pick: 0 },
            blurb: 'Tess has seen car transporters at the Navy Yard at night. Book puts a tracker on one from the top deck of a garage still being built.',
            ring: 'Book, it is Tess. Come down to the yard. I have seen something on the night boat and I do not like it.',
            reward: { money: usd('reward', 2400), rep: 12 },
            steps: [
                sc([['ny_tess', 'Three transporters a night, Book. They load on the old slip, and the manifest says "ballast".'], [1, 'Cars are heavy. It is not a lie.'], ['ny_tess', 'They come from a garage Pike is building on the West Side. The top deck is open steel. You used to like open steel.'], [1, 'I liked the pay.']]),
                { type: 'enter', at: { district: 'towers', pick: 3 }, roof: true, text: 'Get up to the top deck of the unfinished garage', label: 'The top deck', checkpoint: true },
                { type: 'plant', at: { same: 'prev' }, secs: 5, verb: 'fit the tracker', bar: 'Fitting the tracker', text: 'Fit the tracker under the transporter\'s deck' },
                sc([['ny_dov', 'That is him. The big one. Mr Pike said nobody goes home early tonight.']]),
                { type: 'kill', at: { from: 'prev', dist: [18, 30] }, n: 3, accuracy: 0.14, hp: 55, text: 'Pike\'s attendants are armed: get through them', label: 'Attendants', checkpoint: true },
                { type: 'lose', stars: 2, why: 'Shots fired at a building site', gun: true, text: 'Lose the police' },
            ],
            outro: [{ lines: [['ny_tess', 'The tracker is moving. East, then over the bridge.'], [1, 'To your yard.'], ['ny_tess', 'It is not my yard. I only work there.']] }],
        },
        {
            id: 'ny_fare', name: 'Fare Evasion', who: [2], giver: 'ny_tess',
            at: { district: 'towers', pick: 5 },
            blurb: 'The transporter leaves Midtown tonight. Yuna follows it to the water and photographs whoever signs for the cars.',
            ring: 'Yuna? Tess. The truck with Book\'s tracker rolls tonight. Somebody has to see who meets it, and you are the one who knows how to watch.',
            reward: { money: usd('reward', 2600), rep: 12 },
            steps: [
                sc([['ny_tess', 'It leaves the garage at one. Stay back; the driver has done this before.'], [2, 'So have I. Six years on the platforms, watching people who thought nobody was.'], ['ny_tess', 'Get me the face that signs the manifest. That is who owns the boat.']]),
                { type: 'follow', at: { from: 'start', dist: [60, 140] }, to: { district: 'port' }, car: 'boxtruck', paint: 0x2a3140, speed: 12, near: 13, lose: 170, text: 'Follow the transporter without being seen', label: 'The transporter', checkpoint: true },
                { type: 'photo', at: { same: 'prev' }, person: 'ny_mags', person2: 'ny_dov', range: 65, near: 10, text: 'Photograph whoever signs for the cars (do not get close)', label: 'The slip', checkpoint: true },
                { type: 'escape', dist: 300, text: 'Get away from the Navy Yard' },
            ],
            outro: [{ lines: [[2, 'I have the picture. You will not like it.'], ['ny_tess', 'Pike?'], [2, 'Mags. Mags signs for them. Her own drivers\' cabs.']] }],
        },
        {
            id: 'ny_key', name: 'Master Key', who: [3], giver: 'ny_tess',
            at: { district: 'old', pick: 4 },
            blurb: 'If Mags is selling her drivers\' cabs to Pike, there is a second set of books. Sal knows the building her office is in, and who fitted the locks.',
            ring: 'Sal, Tess. We need what is in the dispatcher\'s safe before she knows we have seen her. Yuna says you have a key for everything.',
            reward: { money: usd('reward', 3000), rep: 14 },
            steps: [
                sc([['ny_tess', 'She reports the cab stolen, the insurance pays the co-op, Pike ships the car south, and they split what it sells for.'], [3, 'Thirty years I looked after a building. The ones who steal from their own never use the front door either.'], ['ny_tess', 'The office is over the dispatch room. There is a night man.'], [3, 'There is always a night man. He is always asleep by two.']]),
                { type: 'enter', at: { district: 'old', from: 'start', dist: [150, 320] }, text: 'Get into the dispatch building', label: 'Lantern Cab office', checkpoint: true },
                { type: 'crack', at: { same: 'prev' }, secs: 9, text: 'Find the safe and open it', verb: 'open the safe' },
                { type: 'escape', dist: 170, text: 'Walk away as if you had fixed a radiator' },
                { type: 'deliver', at: { district: 'port', pick: 2 }, what: 'foot', clean: true, text: 'Bring the second ledger to Tess', label: 'Tess' },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [['ny_tess', 'Forty-one cabs. And tonight\'s sailing is the last: she is taking her share and going.'], [3, 'Then tonight the boat does not sail.'], ['ny_tess', 'Oh, it sails. I am crewing it. The question is who is standing on the slip when it does.']] }],
        },
        {
            id: 'ny_boat', name: 'Last Boat', who: null, giver: 'ny_tess', hours: [22, 4],
            at: { district: 'blocks', pick: 2 },
            blurb: 'The last sailing of the night boat: forty-one cabs, Pike\'s men, and Mags with a bag. All four are needed.',
            ring: 'It is tonight. All four of you. Bring whatever you brought to the last job, and more of it.',
            reward: { money: usd('reward', 9000), rep: 30 },
            steps: [
                sc([['ny_tess', 'She sails at two forty and she is not coming back. Rosa drives; if you are late there is nothing to argue about.'], [2, 'I take the crane cab. It sees the whole slip.'], [3, 'The papers will be in the wheelhouse. I need ninety seconds and nobody shooting at me.'], [2, 'You will get sixty.'], [1, 'And me?'], ['ny_tess', 'The loading ramp has a chain as thick as your arm. I want it across the ramp, not beside it.']]),
                { type: 'switch', to: 0, at: { same: 'start' }, text: 'Switch to Rosa (hold Z): she drives' },
                { type: 'dash', at: { district: 'port', pick: 1 }, pace: 12, late: 'The boat sailed without you', text: 'Drive the four to the Navy Yard before the boat sails', car: true, r: 22, checkpoint: true, label: 'The old slip' },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [30, 60] }, text: 'Switch to Yuna (hold Z): Pike\'s men are on the slip' },
                { type: 'kill', at: { from: 'prev', dist: [35, 60] }, n: 4, accuracy: 0.16, spread: 6, text: 'Clear Pike\'s men off the slip', label: 'The slip', checkpoint: true },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Sal (hold Z): the wheelhouse is open' },
                { type: 'crack', at: { same: 'prev' }, secs: 7, text: 'Open the wheelhouse strongbox', verb: 'open the strongbox' },
                { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Switch to Book (hold Z): the ramp' },
                { type: 'plant', at: { same: 'prev' }, secs: 6, verb: 'haul the chain across', bar: 'Hauling the chain across the ramp', text: 'Chain the loading ramp so no cab leaves the boat', checkpoint: true },
                sc([['ny_mags', 'Forty drivers and not one of them ever read a balance sheet. I earned that money.'], [1, 'You earned a dispatcher\'s wage. The rest was theirs.'], ['ny_pike', 'Whoever you people are: the boat, the slip and the sailing are worth more than the books. Think before you hand anything to anybody.']]),
                { type: 'choice', key: 'ny_end', text: 'Choose', prompt: 'Forty-one cabs and both sets of books are on the boat. Pike is offering the night sailing itself.', options: [{ v: 'drivers', label: 'Give the cabs and the books to the drivers' }, { v: 'boat', label: 'Keep the night boat running, for the four' }] },
                { type: 'switch', to: 0, at: { spot: 'boats', from: 'start', dist: [0, 60] }, text: 'Switch to Rosa (hold Z): the roads are closed, the river is not' },
                { type: 'goto', at: { spot: 'boats', from: 'start', dist: [0, 60] }, text: 'Take a boat from the moorings', boat: true, r: 60, checkpoint: true, label: 'Boats', onStart: [['wanted', 3, 'Gunfire at the Navy Yard']] },
                { type: 'goto', at: { water: true, landmark: 'city_brooklynbridge' }, text: 'Run down the river and under the bridge', boat: true, r: 45, label: 'Under the bridge' },
                { type: 'lose', text: 'Lose the police' },
            ],
            outro: [
                { if: { ny_end: 'drivers' }, lines: [['ny_tess', 'Forty drivers on the slip at five in the morning, every one with a set of keys. I have never heard that many people say nothing.'], ['me', 'They will say it later. To a judge.']] },
                { if: { ny_end: 'boat' }, lines: [['ny_tess', 'So I still crew a boat that does not exist.'], ['me', 'It exists. It just has better owners.']] },
            ],
        },
    ],
};
