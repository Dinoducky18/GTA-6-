// The Gull Isles' missions for the Content pack (round 31): the source of missions/gullisles.json. Plain data, checked by
// web/src/game/content/validate.js when the pack is collected and again when the game reads it. Every place is a rule of
// missions/where.js (a kind of district, a landmark of the region by id, the map's own spots), never a coordinate; the
// pay is a tier (game/content/pay.js). The four are the region's own (data/cities/gullisles.js cast: 0 Cori, 1 Ranse,
// 2 Tempe, 3 Fen). Original story and names.
//
// "High Water": Garrison Pell has bought the Tarrow Seafood plant, the co-op's mortgage and half the lots on the harbour.
// He has insured the plant for three times what it is worth and means to let the next big storm "take" it, with a
// little help, and to buy the drowned village for nothing afterwards.
const sc = (lines, at) => (at ? { type: 'scene', lines, at } : { type: 'scene', lines });

export default {
    format: 1,
    city: 'gullisles',
    cast: {
        cp_gi_peg: { name: 'Peggy Ivey', roster: 'pensioner_04', role: 'runs the fishermen\'s co-op and skippers the last shrimp boat in Mullet Cove', color: '#ffc837', bye: 'Tide waits for nobody, hon. Neither do I.' },
        cp_gi_pell: { name: 'Garrison Pell', roster: 'office_09', role: 'the investor who bought the seafood plant and wants the harbour', color: '#9aa3ad' },
        cp_gi_mayo: { name: 'Sheriff Bettina Mayo', roster: 'police_03', role: 'the county sheriff, four deputies and one boat', color: '#00abeb', bye: 'Slow down on the causeway. I mean it.' },
        cp_gi_hollis: { name: 'Hollis Beaman', roster: 'biker_03', role: 'runs the surf and kite shop and the beach road races', color: '#7fd07a', bye: 'Wind is up tomorrow. Come race.' },
        cp_gi_annabeth: { name: 'Annabeth Swain', roster: 'pilot_02', role: 'captain of the Pelican Key ferry', color: '#40c0d0', bye: 'Ferry runs on the hour. Mostly.' },
        cp_gi_delores: { name: 'Delores Fentress', roster: 'tourist_05', role: 'a summer visitor who missed the last ferry off Pelican Key', color: '#e07a9a' },
    },
    chains: [
        { id: 'cp_gi_story', title: 'High Water', blurb: 'An investor has bought the seafood plant and half the harbour. He is waiting for a storm to do the rest.', missions: ['cp_gi_lowroad', 'cp_gi_icehouse', 'cp_gi_keeperslog', 'cp_gi_duckblind', 'cp_gi_surge'] },
    ],
    missions: [
        {
            id: 'cp_gi_lowroad', name: 'Low Road', kind: 'story', who: [0], giver: 'cp_gi_peg',
            at: { district: 'old', pick: 1 },
            blurb: 'Peg\'s truck drowned on the low road with the tide coming in and the co-op\'s papers on the seat. Cori towed people off that road in every storm for twelve years.',
            ring: 'Cori, it is Peg. My truck quit on the low road and the water is at the doors. I have got the co-op\'s papers with me and I am not leaving them.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_gi_peg', 'Spring tide and an east wind. The low road is going under and I am sat in the middle of it.'], [0, 'Stay in the cab. Keep the papers dry.'], ['cp_gi_peg', 'Hon, I have kept paper dry on a shrimp boat for forty years.']]),
                { type: 'goto', at: { district: 'villas', from: 'start', dist: [300, 700] }, text: 'Drive out to Peg\'s drowned truck', car: true, r: 16, label: 'Peg\'s truck', checkpoint: true },
                { type: 'pickup', at: { same: 'prev' }, person: 'cp_gi_peg', text: 'Get Peg and the papers into your truck', label: 'Peg' },
                { type: 'dash', at: { landmark: 'city_gi_coop' }, pace: 11, late: 'The water got to the papers', text: 'Get Peg back to the co-op dock before the tide tops the road', car: true, r: 16, label: 'The co-op', checkpoint: true },
            ],
            outro: [{ lines: [['cp_gi_peg', 'Dry as toast. Thank you, hon.'], [0, 'What is so precious about a stack of paper?'], ['cp_gi_peg', 'The co-op\'s mortgage. The bank sold it last week. To the man who bought the plant.']] }],
        },
        {
            id: 'cp_gi_icehouse', name: 'Ice House', kind: 'story', who: [1], giver: 'cp_gi_peg',
            at: { district: 'port' },
            blurb: 'Pell\'s men are moving the plant\'s files off the point in a refrigerated van tonight. Ranse hauled ice at that plant for twenty years.',
            ring: 'Ranse, Peg. One of Pell\'s drivers was in the fish house this evening, bragging. They are moving the plant office out in a reefer van tonight. Paper does not need keeping cold.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_gi_peg', 'White reefer van behind the ice house. Filing boxes, not fish.'], [1, 'That van has had a broken door lock since I drove it.'], ['cp_gi_peg', 'Then go and drive it again.']]),
                { type: 'steal', at: { from: 'start', dist: [40, 120] }, car: 'van', paint: 0xe8e8e8, text: 'Take the plant\'s reefer van from behind the ice house', label: 'The reefer van', checkpoint: true },
                { type: 'deliver', at: { landmark: 'city_gi_hangar' }, what: 'car', leave: true, maxDamage: 1.6, text: 'Drive the van and the boxes to the hangar at Wingate Field', label: 'The hangar', checkpoint: true },
                { type: 'kill', at: { from: 'prev', dist: [20, 40] }, n: 2, accuracy: 0.12, hp: 55, text: 'Pell\'s drivers followed you: stop them', label: 'Pell\'s drivers' },
                { type: 'lose', stars: 1, why: 'A fight at the airfield', text: 'Lose the deputies' },
            ],
            outro: [{ lines: [[1, 'Insurance on the plant. Three times what the place is worth.'], ['cp_gi_peg', 'And it pays out on what?'], [1, 'Storm damage. Fire after a storm. That is all it pays on.']] }],
        },
        {
            id: 'cp_gi_keeperslog', name: 'Keeper\'s Log', kind: 'story', who: [3], giver: 'cp_gi_peg',
            at: { district: 'old', pick: 2 },
            blurb: 'Pell rents the old keeper\'s cottage at the lighthouse as his office. Fen has kept that lamp lit for thirty years and still has a key.',
            ring: 'Fen, it is Peg. Pell works out of the keeper\'s cottage at the point. Whatever he plans for the storm, it is on the machine in there.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_gi_peg', 'He drives back to the mainland at six. The cottage is empty after.'], [3, 'The back window does not latch. Salt got in it in ninety-six.'], ['cp_gi_peg', 'And you never fixed it.'], [3, 'I fix what I am asked to fix.']]),
                { type: 'enter', at: { landmark: 'city_gi_lighthouse' }, text: 'Get into the keeper\'s cottage at Gannet Point', label: 'The cottage', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 5, secs: 18, text: 'Copy Pell\'s files from the machine in the cottage', label: 'The machine' },
                { type: 'escape', dist: 160, text: 'Walk out the way a lamp man would' },
                { type: 'goto', at: { landmark: 'city_gi_diner' }, text: 'Take the copy to Peg at the Hush Puppy Diner', r: 14, label: 'The diner', checkpoint: true },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [[3, 'He has a man booked to open the ammonia lines at the plant the night the storm comes in. Then a fire, and the wind does the rest.'], ['cp_gi_peg', 'Half the village is downwind of that plant.'], [3, 'He knows. He has bought their lots already.']] }],
        },
        {
            id: 'cp_gi_duckblind', name: 'Duck Blind', kind: 'setup', who: [2], giver: 'cp_gi_mayo',
            at: { district: 'civic', pick: 1 },
            blurb: 'The sheriff believes it, but she needs a picture of Pell paying his man. They meet at the ferry landing at dusk. Tempe can sit in a blind for six hours without moving.',
            ring: 'Ms Oakes, Sheriff Mayo. I have read what Fen found. I need a photograph of Pell and his man together, from a long way off. Can you do that and not be seen?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_gi_mayo', 'They meet at the ferry landing when the last boat has gone.'], [2, 'From the reeds along the shore I can see the whole slip.'], ['cp_gi_mayo', 'Camera only, Ms Oakes.'], [2, 'Ducks never hear the camera either.']]),
                { type: 'photo', at: { landmark: 'city_gi_ferry' }, person: 'cp_gi_pell', range: 70, near: 11, text: 'Photograph Pell at the ferry landing (do not get close)', label: 'The ferry landing', checkpoint: true },
                { type: 'goto', at: { landmark: 'city_gi_church' }, text: 'Get the camera to the sheriff at the Chapel of the Fishers', r: 14, label: 'The chapel', checkpoint: true },
            ],
            outro: [{ lines: [['cp_gi_mayo', 'That is Pell. And that is a fat envelope.'], [2, 'Enough?'], ['cp_gi_mayo', 'For a judge. Not for tonight. The storm is coming in early.']] }],
        },
        {
            id: 'cp_gi_surge', name: 'Storm Surge', kind: 'story', who: null, giver: 'cp_gi_mayo',
            at: { district: 'old', pick: 3 },
            blurb: 'The storm is coming ashore early and Pell\'s man is on his way to the plant. Pell is running for the causeway with the cash. All four are needed.',
            ring: 'The storm is early and so is Pell. His man is heading for the plant and Pell is on the causeway. I have got two deputies and a flooded road. I need the four of you.',
            reward: { tier: 'finale' },
            steps: [
                sc([['cp_gi_mayo', 'Pell is in a black SUV on the causeway. If he gets inland with the cash, he is gone.'], [0, 'Then he does not get inland.'], [1, 'His men will be on the road.'], [2, 'I will see them before they see you.'], [3, 'And I will get to the plant and close those lines.']]),
                { type: 'switch', to: 0, at: { same: 'start' }, text: 'Switch to Cori (hold Z): she drives', onStart: [['disaster', 'flood']] },
                { type: 'chase', at: { from: 'start', dist: [200, 400] }, car: 'suv', paint: 0x1a1a1c, speed: 17, hp: 0.9, text: 'Run Pell\'s SUV off the road before the causeway', label: 'Pell', checkpoint: true },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [40, 70] }, text: 'Switch to Tempe (hold Z): Pell\'s men are getting out' },
                { type: 'kill', at: { same: 'prev' }, n: 3, accuracy: 0.15, spread: 6, text: 'Stop Pell\'s men', label: 'Pell\'s men', checkpoint: true },
                { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Switch to Ranse (hold Z): the cash' },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Carry the bags of cash out of the SUV' },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Fen (hold Z): the plant' },
                { type: 'goto', at: { landmark: 'city_gi_plant', or: { district: 'industry' } }, text: 'Get to the seafood plant and close the ammonia lines', r: 16, label: 'The plant', checkpoint: true },
                sc([['cp_gi_pell', 'You are very brave in the rain. Take half. Take the plant. Nobody in this village will thank you for it.'], [1, 'Peg will.'], ['cp_gi_pell', 'Peg is seventy-one and owns a boat. I own the bank.']]),
                { type: 'choice', key: 'cp_gi_end', text: 'Choose', prompt: 'The cash and the photographs. The sheriff is waiting at the chapel; Pell is offering the seafood plant.', options: [{ v: 'coop', label: 'Give it all to Sheriff Mayo' }, { v: 'plant', label: 'Take the plant and the money' }] },
                { type: 'lose', stars: 2, why: 'A car chase on the causeway in a storm', text: 'Lose the deputies in the rain' },
            ],
            outro: [
                { if: { cp_gi_end: 'coop' }, lines: [['cp_gi_mayo', 'The state has frozen the mortgage. The co-op keeps its dock.'], ['me', 'And Pell?'], ['cp_gi_mayo', 'Pell is in a cell with a lovely view of the harbour he wanted.']] },
                { if: { cp_gi_end: 'plant' }, lines: [['cp_gi_peg', 'So now you own a fish plant.'], ['me', 'And it buys from the co-op first. Every morning.']] },
            ],
        },
        // ---- races
        {
            id: 'cp_gi_causeway', name: 'Causeway Dash', kind: 'race', who: null, giver: 'cp_gi_hollis',
            at: { district: 'deco', pick: 1 },
            blurb: 'The surf shop\'s race over the island roads and the causeway, three legs against the clock.',
            ring: 'Causeway Dash is on. Three legs, the clock does the rest. Mind the sand on the corners.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_gi_hollis', 'Gates on the road. Sand blows across the beach road, so brake before the turn, not in it.'], ['me', 'And the record?'], ['cp_gi_hollis', 'A woman with a tow truck. Nobody has come close.']]),
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 3, pace: 15, late: 'Too slow for the Causeway Dash', text: 'Through the gates before the clock runs out', key: 'gi_dash' },
            ],
            outro: [{ lines: [['cp_gi_hollis', 'Not bad for somebody from inland. Same time next week?']] }],
        },
        {
            id: 'cp_gi_threebridges', name: 'Three Bridges', kind: 'race', who: null, giver: 'cp_gi_hollis', needs: ['cp_gi_causeway'],
            at: { district: 'villas', pick: 2 },
            blurb: 'Down the islands and over the bridges against two rival trucks.',
            ring: 'You did the Dash. Now try it with company. Two rivals, four legs, three bridges.',
            reward: { tier: 'medium' },
            steps: [
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 4, pace: 16, rivals: 2, late: 'The rivals were over the bridge before you', text: 'Beat the rivals over the bridges', key: 'gi_bridges' },
            ],
            outro: [{ lines: [['cp_gi_hollis', 'Those two have run this road since the bridge was built. They want a rematch.']] }],
        },
        // ---- odd jobs
        {
            id: 'cp_gi_crabpots', name: 'Loose Floats', kind: 'job', who: null, giver: 'cp_gi_peg',
            at: { spot: 'boats' },
            blurb: 'The blow last night tore a string of the co-op\'s crab pots loose and the float is drifting off the beach. Take a boat and fetch it.',
            ring: 'Hon, the wind took a whole string of pots off the bar. Orange float, drifting off the pier. Take a boat from the dock and bring it home.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_gi_peg', 'Boat is at the dock with the key in it. The float is off the fishing pier, if the gulls have not sunk it.'], ['me', 'And if they have?'], ['cp_gi_peg', 'Then you will be swimming, hon.']]),
                { type: 'goto', at: { spot: 'boats', from: 'start', dist: [0, 60] }, text: 'Take a boat from the dock', boat: true, r: 60, checkpoint: true, label: 'Boats' },
                { type: 'pickup', at: { water: true, from: 'prev', dist: [150, 350] }, item: 'parcel', text: 'Pick up the drifting float off the beach', label: 'Orange float' },
                { type: 'deliver', at: { water: true, from: 'start', dist: [0, 120] }, what: 'boat', r: 30, text: 'Bring it round to the fish dock', label: 'Fish dock' },
            ],
            outro: [{ lines: [['cp_gi_peg', 'Twelve pots and every one still has a crab in it. Supper is on me.']] }],
        },
        {
            id: 'cp_gi_hushpuppies', name: 'Hot Hush Puppies', kind: 'job', who: null, giver: 'cp_gi_annabeth',
            at: { district: 'marina', pick: 1 },
            blurb: 'The ferry crew orders from the diner every evening and the ferry will not wait. Get the bag to the landing while it is still hot.',
            ring: 'The boys on the boat ordered from the Hush Puppy again. Ferry leaves in five minutes. Can you run the bag down?',
            reward: { tier: 'small' },
            steps: [
                { type: 'goto', at: { landmark: 'city_gi_diner' }, text: 'Go to the Hush Puppy Diner', car: true, r: 16, label: 'The diner', checkpoint: true },
                { type: 'pickup', at: { same: 'prev' }, item: 'parcel', text: 'Grab the bag of hush puppies and fried shrimp', label: 'The bag' },
                { type: 'dash', at: { landmark: 'city_gi_ferry' }, pace: 12, late: 'The ferry left without its supper', text: 'Get to the ferry landing before the boat goes', car: true, r: 16, label: 'Ferry landing', checkpoint: true },
            ],
            outro: [{ lines: [['cp_gi_annabeth', 'Still hot. You just saved a mutiny.']] }],
        },
        {
            id: 'cp_gi_signs', name: 'After the Blow', kind: 'job', who: null, giver: 'cp_gi_hollis',
            at: { district: 'deco', pick: 2 },
            blurb: 'The wind took the surf shop\'s rental boards off the rack and scattered them along the beach town.',
            ring: 'Wind got under the rack last night. Six rental boards are all over the beach streets. Find them before somebody else does?',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_gi_hollis', 'Six boards, all yellow with the shop name on the nose.'], ['me', 'How far could a board blow?'], ['cp_gi_hollis', 'You would be amazed. One ended up on the water tower once.']]),
                { type: 'hunt', at: { district: 'deco', from: 'start', dist: [150, 450] }, n: 6, r: 70, item: 'parcel', text: 'Find the six boards along the beach streets', label: 'The boards', checkpoint: true },
                { type: 'goto', at: { same: 'start' }, text: 'Bring them back to the surf shop', r: 10, label: 'Surf shop' },
            ],
            outro: [{ lines: [['cp_gi_hollis', 'All six, and only one with a dent. You can have a free hour on the kite.']] }],
        },
        {
            id: 'cp_gi_speedtrap', name: 'Causeway Speed Trap', kind: 'job', who: null, giver: 'cp_gi_hollis', needs: ['cp_gi_causeway'],
            at: { district: 'civic' },
            blurb: 'The causeway is flat and straight over the marsh. Hollis wants a speed for the board in the shop window.',
            ring: 'Causeway is dry and empty. Hit a hundred and twenty past the welcome sign and you go on the board.',
            reward: { tier: 'small' },
            steps: [
                { type: 'stunt', at: { landmark: 'city_gi_arch' }, speed: 120, r: 120, secs: 120, late: 'No speed on the board today', text: 'Hit 120 km/h past the causeway sign', label: 'The causeway' },
            ],
            outro: [{ lines: [['cp_gi_hollis', 'On the board. The herons were not impressed, but I was.']] }],
        },
        // ---- a side story
        {
            id: 'cp_gi_lastferry', name: 'Last Ferry', kind: 'side', who: null, giver: 'cp_gi_annabeth',
            at: { district: 'marina' },
            blurb: 'The ferry\'s engine quit on the last run and a visitor is stuck on Pelican Key with a motel room on Kittle Beach. The key\'s one narrow bridge is the only way.',
            ring: 'My engine is dead at the slip and a guest is stuck on the key. She has a room at the Sea Oats and a dinner reservation. Can you drive over the key bridge and fetch her?',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_gi_annabeth', 'Mrs Fentress. Big straw hat, bigger bag. She is at the slip on the key.'], ['me', 'Cars are allowed on the key?'], ['cp_gi_annabeth', 'One car at a time, slowly, and do not tell the residents I said so.']]),
                { type: 'pickup', at: { landmark: 'city_gi_keyferry' }, person: 'cp_gi_delores', text: 'Pick up Mrs Fentress at the key\'s ferry slip', label: 'Mrs Fentress', checkpoint: true },
                { type: 'dash', at: { landmark: 'city_gi_motel_seaoats' }, pace: 11, late: 'She missed her dinner', text: 'Get her to the Sea Oats Motel in time for dinner', car: true, r: 16, label: 'Sea Oats Motel', checkpoint: true },
            ],
            outro: [{ lines: [['cp_gi_delores', 'Thirty years I have come here and that is the first time I have seen the key bridge. Lovely. Never again.'], ['cp_gi_annabeth', 'Engine part comes Tuesday. I owe you a ride.']] }],
        },
    ],
};
