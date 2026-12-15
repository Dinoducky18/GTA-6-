// Cape Harbor's missions for the Content pack (round 31): the source of missions/capeharbor.json. Plain data, checked by
// web/src/game/content/validate.js when the pack is collected and again when the game reads it. Every place is a rule of
// missions/where.js (a kind of district, a landmark of the region by id, the map's own spots), never a coordinate; the
// pay is a tier (game/content/pay.js). The four are the region's own (data/cities/capeharbor.js cast: 0 Pip, 1 Lorcan,
// 2 Tillie, 3 Van). Original story and names.
//
// "Fog Bank": a seafood company from up the coast, run by Garrick Vosper, has bought the cannery and half the fleet's
// permits. The rest of the boats keep breaking down at sea. Vosper has been fouling their fuel and filing false safety
// reports with the harbour board, so the town will sell him the whole waterfront for a private marina at a scrap price.
const sc = (lines, at) => (at ? { type: 'scene', lines, at } : { type: 'scene', lines });

export default {
    format: 1,
    city: 'capeharbor',
    cast: {
        cp_ch_agnes: { name: 'Agnes Pellow', roster: 'pensioner_04', role: 'harbourmaster for thirty-one years, who keeps the tide tables in her head', color: '#ffc837', bye: 'Tide turns at six. Do not be late for it.' },
        cp_ch_bartle: { name: 'Sheriff Rufina Bartle', roster: 'police_05', role: 'the county sheriff, four deputies and a lot of coastline', color: '#00abeb', bye: 'Slow down on the cape. The fog does not care who you are.' },
        cp_ch_vosper: { name: 'Garrick Vosper', roster: 'office_09', role: 'the seafood man from up the coast who bought the cannery and wants the whole waterfront', color: '#9aa3ad' },
        cp_ch_dunmore: { name: 'Hollis Dunmore', roster: 'mechanic_02', role: 'the engine man on the crab dock who fixes every boat in the harbour', color: '#ff8a3a', bye: 'If it floats, bring it here.' },
        cp_ch_ziggy: { name: 'Zephyrine Abara', roster: 'beach_03', role: 'runs the surf shacks and the beach races on the coast road', color: '#7fd07a', bye: 'Surf is up at dawn. See you out there.' },
        cp_ch_mott: { name: 'Elsbeth Mott', roster: 'chef_01', role: 'cook at the Gull\'s Rest Diner, defending chowder champion three years running', color: '#c8a0e0', bye: 'Chowder\'s hot. Sit down.' },
        cp_ch_tourist: { name: 'Mr Ansel Greaves', roster: 'tourist_04', role: 'a retired surveyor who drives the coast every autumn for the lighthouses', color: '#e0e0a0' },
    },
    chains: [
        { id: 'cp_ch_story', title: 'Fog Bank', blurb: 'A seafood company has bought the cannery and half the fleet. The other boats keep breaking down at sea, and the harbourmaster does not believe in bad luck.', missions: ['cp_ch_nightrun', 'cp_ch_fuelcans', 'cp_ch_ledger', 'cp_ch_longlens', 'cp_ch_foghorn'] },
    ],
    missions: [
        {
            id: 'cp_ch_nightrun', name: 'Night Run', kind: 'story', who: [0], giver: 'cp_ch_agnes',
            at: { district: 'old', pick: 1 },
            blurb: 'A crab boat lost its engine off the cape and a deckhand came ashore at the coast guard station with a crushed hand. The ambulance is an hour away down the highway. Pip knows that road blind.',
            ring: 'Pip, it is Agnes at the harbour office. The Marybell lost her engine off the cape and her deckhand is at the coast guard station with his hand in a towel. Can you drive him in? The ambulance is stuck behind a log truck.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_ch_agnes', 'Third boat this month to lose an engine past the breakwater. Good engines, all of them. Hollis tuned every one.'], [0, 'I will get him to the clinic. You find out why the boats keep dying.'], ['cp_ch_agnes', 'I mean to.']]),
                { type: 'goto', at: { landmark: 'city_ch_coastguard' }, text: 'Drive to the coast guard station on the jetty', car: true, r: 18, label: 'Coast guard station', checkpoint: true },
                { type: 'pickup', at: { same: 'prev' }, person: 'cp_ch_dunmore', text: 'Pick up Hollis and the injured deckhand', label: 'The deckhand' },
                { type: 'dash', at: { spot: 'hospitals' }, pace: 11, late: 'The hand needed a doctor sooner', text: 'Get him to the clinic before he loses the hand', car: true, r: 16, label: 'The clinic', checkpoint: true },
            ],
            outro: [{ lines: [['cp_ch_dunmore', 'He keeps the hand. Two fingers will be stiff in the cold.'], [0, 'What happened to the engine, Hollis?'], ['cp_ch_dunmore', 'I drained the tank. Seawater in the diesel. Seawater does not climb into a sealed tank by itself.']] }],
        },
        {
            id: 'cp_ch_fuelcans', name: 'Salt in the Tank', kind: 'story', who: [1], giver: 'cp_ch_dunmore',
            at: { district: 'port', pick: 1 },
            blurb: 'Vosper\'s men are moving a truckload of fuel cans out of the cannery yard tonight, the cans they used on the boats. Lorcan hauled pots off those boats for twenty seasons.',
            ring: 'Lorcan, Hollis. A lad from the cannery says they are clearing out the fuel shed tonight. Dozens of cans, half of them full of seawater. That is our proof, and it is about to go in the river.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_ch_dunmore', 'An old flatbed by the net sheds, cans roped on under a tarp. They will drive it up the mill road and dump the lot.'], [1, 'That flatbed used to be the co-op\'s. The ignition is a screwdriver and a prayer.'], ['cp_ch_dunmore', 'Then say the prayer quickly.']]),
                { type: 'steal', at: { from: 'start', dist: [40, 120] }, car: 'pickup', paint: 0x2a4a6a, text: 'Take the old co-op flatbed from the cannery yard', label: 'The flatbed', checkpoint: true },
                { type: 'deliver', at: { landmark: 'city_ch_lumber' }, what: 'car', leave: true, maxDamage: 1.6, text: 'Drive the cans to the lumber yard shed where Hollis is waiting', label: 'Tidewater Lumber', checkpoint: true },
                { type: 'kill', at: { from: 'prev', dist: [20, 40] }, n: 2, accuracy: 0.12, hp: 55, text: 'Vosper\'s yard men followed you: stop them', label: 'Vosper\'s men' },
                { type: 'lose', stars: 1, why: 'A fight in the lumber yard', text: 'Lose the sheriff\'s deputies' },
            ],
            outro: [{ lines: [[1, 'Forty cans. Every one stamped with a boat\'s name in grease pencil.'], ['cp_ch_dunmore', 'He wrote down which boat got which can.'], [1, 'Tidy man. Tidy men keep books, Hollis. I want to see his.']] }],
        },
        {
            id: 'cp_ch_ledger', name: 'Cold Storage', kind: 'story', who: [3], giver: 'cp_ch_agnes',
            at: { district: 'old', pick: 2 },
            blurb: 'Vosper\'s safety reports to the harbour board are written in the cannery office, on the machine behind the freezers. Van kept those freezers running for thirty years.',
            ring: 'Van, Agnes. Every boat that broke down got a safety report filed against it the next morning, all from the cannery. Do you still have a way into that office?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_ch_agnes', 'The office is behind the cold room. Vosper\'s machine is on the manager\'s desk.'], [3, 'The cold room door has a fault in the latch. In winter it sticks open an inch. I reported it in ninety-eight.'], ['cp_ch_agnes', 'And they never fixed it.'], [3, 'I never sent the report.']]),
                { type: 'enter', at: { landmark: 'city_ch_cannery' }, text: 'Get into the cannery office through the cold room', label: 'The cannery', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 5, secs: 18, text: 'Copy the safety reports and the board letters', label: 'The machine' },
                { type: 'escape', dist: 160, text: 'Walk out the way the freezer man would' },
                { type: 'goto', at: { landmark: 'city_ch_diner' }, text: 'Take the copy to Agnes at the Gull\'s Rest', r: 14, label: 'The diner', checkpoint: true },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [[3, 'Eleven reports, all written before the boats went out. He knew which ones would break down.'], ['cp_ch_agnes', 'And the board?'], [3, 'The board votes on Friday to sell him the waterfront. And there is a cheque made out to the board\'s chairman.']] }],
        },
        {
            id: 'cp_ch_longlens', name: 'Long Lens', kind: 'setup', who: [2], giver: 'cp_ch_bartle',
            at: { district: 'old', pick: 3 },
            blurb: 'The sheriff believes it now, but she needs a photograph of Vosper handing the chairman his money. They meet at the lighthouse at dusk. Tillie can hold a camera as still as a rifle.',
            ring: 'Ms Rask, Sheriff Bartle. I have read Agnes\'s papers. I need a photograph of Vosper and the board chairman together, from a long way off. Can you do that without being seen?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_ch_bartle', 'They meet at the light. Vosper likes the view. He says he will put a restaurant there.'], [2, 'There is a spot in the salal above the cliff. I have glassed elk from there.'], ['cp_ch_bartle', 'No shooting, Ms Rask. Just the camera.'], [2, 'The camera is quieter.']]),
                { type: 'photo', at: { landmark: 'city_ch_light' }, person: 'cp_ch_vosper', range: 70, near: 11, text: 'Photograph Vosper at the lighthouse (do not get close)', label: 'The lighthouse', checkpoint: true },
                { type: 'goto', at: { landmark: 'city_ch_ranger' }, text: 'Get the camera to the ranger station before Vosper\'s men find you', r: 14, label: 'The ranger station', checkpoint: true },
            ],
            outro: [{ lines: [['cp_ch_bartle', 'That is him. And that is a fat envelope.'], [2, 'Enough?'], ['cp_ch_bartle', 'For a judge, yes. But he has heard something. He is clearing the cannery safe tonight.']] }],
        },
        {
            id: 'cp_ch_foghorn', name: 'Foghorn', kind: 'story', who: null, giver: 'cp_ch_bartle',
            at: { district: 'old', pick: 4 },
            blurb: 'Fog has rolled in off the Pacific and Vosper is running for the airfield with the board\'s money and the permits. All four are needed.',
            ring: 'He is running. Fog is down to the water and his plane is fuelled at the airfield. I have two deputies and no visibility. I need the four of you.',
            reward: { tier: 'finale' },
            steps: [
                sc([['cp_ch_bartle', 'A grey SUV on the Cape Highway. If he reaches the airfield, that plane goes, fog or not.'], [0, 'Then he does not reach it.'], [1, 'His yard men will be on the road.'], [2, 'I will see them before they see you.'], [3, 'And I will make sure nothing takes off tonight.']]),
                { type: 'switch', to: 0, at: { same: 'start' }, text: 'Switch to Pip (hold Z): she drives', onStart: [['hour', 22]] },
                { type: 'chase', at: { from: 'start', dist: [200, 400] }, car: 'suv', paint: 0x8a8e94, speed: 17, hp: 0.9, text: 'Run Vosper\'s SUV off the road', label: 'Vosper', checkpoint: true },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [40, 70] }, text: 'Switch to Tillie (hold Z): Vosper\'s men are getting out' },
                { type: 'kill', at: { same: 'prev' }, n: 3, accuracy: 0.15, spread: 6, text: 'Stop Vosper\'s men', label: 'Vosper\'s men', checkpoint: true },
                { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Switch to Lorcan (hold Z): the cases' },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Carry the cases out of the SUV' },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Van (hold Z): the plane' },
                { type: 'goto', at: { landmark: 'city_ch_coastguard', or: { district: 'civic', from: 'prev', dist: [300, 900] } }, text: 'Get to the radio at the coast guard station and ground the plane', r: 16, label: 'The radio', checkpoint: true },
                sc([['cp_ch_vosper', 'Very brave, in the fog. Take half. Take the cannery. Nobody in this town will thank you for the truth.'], [1, 'The boats will.'], ['cp_ch_vosper', 'Boats are old wood and old men. They sink.']]),
                { type: 'choice', key: 'cp_ch_end', text: 'Choose', prompt: 'The money, the permits and the photographs. The sheriff is waiting at the wharf; Vosper is offering the cannery.', options: [{ v: 'harbour', label: 'Give it all to Sheriff Bartle' }, { v: 'cannery', label: 'Take the cannery and the money' }] },
                { type: 'lose', stars: 2, why: 'A car chase on the Cape Highway in the fog', text: 'Lose the deputies in the fog' },
            ],
            outro: [
                { if: { cp_ch_end: 'harbour' }, lines: [['cp_ch_bartle', 'The permits go back to the boats on Monday. The board chairman has resigned, by phone, from somewhere in Nevada.'], ['me', 'And Vosper?'], ['cp_ch_bartle', 'Vosper is in a cell that smells of the bay. He hates it.']] },
                { if: { cp_ch_end: 'cannery' }, lines: [['cp_ch_agnes', 'So you own a cannery now.'], ['me', 'And the first thing it does is pay for every engine he ruined.']] },
            ],
        },
        // ---- races, set-ups, side stories and odd jobs
        {
            id: 'cp_ch_capecircuit', name: 'Cape Circuit', kind: 'race', who: null, giver: 'cp_ch_ziggy',
            at: { district: 'deco', pick: 1 },
            blurb: 'The surf shacks\' race round the beach town and up the coast road, three legs against the clock.',
            ring: 'Fog\'s burned off, road\'s dry. Three legs on the coast road. Clock\'s running when you are.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_ch_ziggy', 'Three legs, gates on the road. Sand blows across the bends by the boardwalk, so do not get cute there.'], ['me', 'And the record?'], ['cp_ch_ziggy', 'Held by a woman who used to drive the cannery truck at night. Nobody has touched it.']]),
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 3, pace: 15, late: 'Too slow for the coast road', text: 'Through the gates before the clock runs out', key: 'ch_circuit' },
            ],
            outro: [{ lines: [['cp_ch_ziggy', 'Not bad. The gulls were impressed. Same time next week?']] }],
        },
        {
            id: 'cp_ch_highwayrun', name: 'Cliff Road Duel', kind: 'race', who: null, giver: 'cp_ch_ziggy', needs: ['cp_ch_capecircuit'],
            at: { district: 'old', pick: 5 },
            blurb: 'From the harbour up the cliff highway against two rival trucks, with the sea a long way down on your left.',
            ring: 'You did the circuit. Now try the cliff road with company. Two rivals, four legs. Keep it out of the guard rail.',
            reward: { tier: 'medium' },
            steps: [
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 4, pace: 16, rivals: 2, late: 'The rivals were at the lighthouse before you', text: 'Beat the rivals along the cliff road', key: 'ch_duel' },
            ],
            outro: [{ lines: [['cp_ch_ziggy', 'Those two have won that road every summer since the bridge was painted. They will want a rematch.']] }],
        },
        {
            id: 'cp_ch_crabline', name: 'Pot Line', kind: 'side', who: null, giver: 'cp_ch_dunmore', needs: ['cp_ch_nightrun'],
            at: { landmark: 'city_ch_wharf2' },
            blurb: 'The Marybell is still in the yard, and her pot line is out past the breakwater with nobody to pull it. Hollis wants the marked buoy in before somebody else claims the pots.',
            ring: 'The Marybell\'s pots are sitting out there with nobody on them. There is a buoy with her colours. Take the skiff and bring it in before the night boats help themselves.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_ch_dunmore', 'Red and white buoy, a black band round the middle. Her skipper painted that band for thirty years.'], ['me', 'And the night boats?'], ['cp_ch_dunmore', 'They will not be out till the fog lifts. Go now.']]),
                { type: 'goto', at: { spot: 'boats', from: 'start', dist: [0, 60] }, text: 'Take the skiff from the dock', boat: true, r: 60, checkpoint: true, label: 'Boats' },
                { type: 'pickup', at: { water: true, landmark: 'city_ch_wharf' }, item: 'parcel', text: 'Pull in the buoy with the black band', label: 'The buoy' },
                { type: 'deliver', at: { district: 'port', water: true }, what: 'boat', r: 30, text: 'Bring it round to the crab dock', label: 'The crab dock' },
            ],
            outro: [{ lines: [['cp_ch_dunmore', 'Thirty-eight pots on that line, all hers. The night boats will find nothing with her colours tomorrow.'], ['me', 'Will she fish again?'], ['cp_ch_dunmore', 'Once I find her an engine that has not been drinking the sea.']] }],
        },
        {
            id: 'cp_ch_getaway', name: 'Fog Car', kind: 'setup', who: null, giver: 'cp_ch_dunmore', needs: ['cp_ch_fuelcans'],
            at: { district: 'port', pick: 2 },
            blurb: 'Whatever happens with Vosper, Hollis wants a quiet car in his shed that nobody in town will know: dark, fast and clean.',
            ring: 'If this goes wrong we will need a car nobody knows. There is a dark saloon at a motel on the beach with out-of-state plates and no owner in a week.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_ch_dunmore', 'Dark grey saloon behind one of the motels. The owner went off fishing and never came back for it.'], ['me', 'Went off fishing where?'], ['cp_ch_dunmore', 'Nobody asks that on this coast.']]),
                { type: 'steal', at: { district: 'deco', from: 'start', dist: [400, 1400] }, car: 'saloon', paint: 0x3a3e44, text: 'Take the dark saloon from behind the motel', label: 'The saloon', checkpoint: true },
                { type: 'deliver', at: { landmark: 'city_ch_wharf2', or: { same: 'start' } }, what: 'car', clean: true, leave: true, maxDamage: 1.0, text: 'Bring it to Hollis\'s shed on the crab dock, clean and unscratched', label: 'The shed' },
            ],
            outro: [{ lines: [['cp_ch_dunmore', 'Nice and quiet. I will put a tarp over it and a crab pot on the roof. Nobody looks under a crab pot.']] }],
        },
        {
            id: 'cp_ch_floats', name: 'Glass Floats', kind: 'job', who: null, giver: 'cp_ch_ziggy',
            at: { district: 'deco', pick: 2 },
            blurb: 'The winter storms have washed the beach town\'s old glass fishing floats out of the craft shop window and all over the dunes. Six of them, and the tide is coming back.',
            ring: 'The gale took the window out of the craft shop and the glass floats went everywhere. Six of them, worth a fortune to the right collector. Help me find them before the tide does?',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_ch_ziggy', 'Six floats, green and blue glass, all along the dunes and the boardwalk.'], ['me', 'Why are glass floats worth a fortune?'], ['cp_ch_ziggy', 'Because they crossed an ocean to get here. Mind your feet.']]),
                { type: 'hunt', at: { district: 'deco', from: 'start', dist: [200, 500] }, n: 6, r: 70, item: 'parcel', text: 'Find the six glass floats along the beach town', label: 'The floats', checkpoint: true },
                { type: 'goto', at: { same: 'start' }, text: 'Bring them back to Zephyrine', r: 10, label: 'Zephyrine' },
            ],
            outro: [{ lines: [['cp_ch_ziggy', 'All six, and not a crack in them. The shop wants to give you one. Take the green one, it came from the furthest away.']] }],
        },
        {
            id: 'cp_ch_lightfare', name: 'The Lighthouse Fare', kind: 'job', who: null, giver: 'cp_ch_mott',
            at: { landmark: 'city_ch_diner' },
            blurb: 'A retired surveyor at the counter wants to see the Cape Harbor Light at sunset, and the sun is going down fast behind the fog bank.',
            ring: 'Got a gentleman at the counter who drove nine hundred miles to see our light at sunset, and his car will not start. Sun is going in twenty minutes. Can you run him up?',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_ch_mott', 'Mr Greaves has been to every lighthouse on this coast but ours.'], ['cp_ch_tourist', 'Forty-one of them. Yours is the last. I have saved it.'], ['me', 'Then let us not miss it.']]),
                { type: 'pickup', at: { same: 'start' }, person: 'cp_ch_tourist', text: 'Pick up Mr Greaves at the diner', label: 'Mr Greaves' },
                { type: 'dash', at: { landmark: 'city_ch_light' }, pace: 12, late: 'The sun went down before you got there', text: 'Get him to the lighthouse before the sun goes', car: true, r: 20, label: 'Cape Harbor Light', checkpoint: true },
            ],
            outro: [{ lines: [['cp_ch_tourist', 'Forty-two. The best of them, I think. The fog makes the beam look solid.'], ['me', 'Worth nine hundred miles?'], ['cp_ch_tourist', 'Every one of them.']] }],
        },
        {
            id: 'cp_ch_chowder', name: 'Hot Chowder', kind: 'side', who: null, giver: 'cp_ch_mott',
            at: { landmark: 'city_ch_diner' },
            blurb: 'The chowder cook-off is at the beach pier and Elsbeth\'s pot is still on the diner stove. Cold chowder does not win.',
            ring: 'The cook-off starts in ten minutes at the pier and my chowder is still on my stove. My van is in the shop. You drive, I hold the lid.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_ch_mott', 'Three years running. A woman from the motel has been practising since June.'], ['me', 'Is hers any good?'], ['cp_ch_mott', 'She puts bacon in it. Drive.']]),
                { type: 'pickup', at: { same: 'start' }, item: 'gear', text: 'Carry the chowder pot out to the car', label: 'The pot' },
                { type: 'dash', at: { landmark: 'city_ch_pier' }, pace: 12, late: 'The judges had already tasted', text: 'Get the pot to the pier while it is still hot', car: true, r: 20, label: 'Seafoam Pier', checkpoint: true },
            ],
            outro: [{ lines: [['cp_ch_mott', 'Four years running. The bacon woman wants a rematch.'], ['me', 'Will she get one?'], ['cp_ch_mott', 'Every June, until one of us dies. Have a bowl.']] }],
        },
    ],
};
