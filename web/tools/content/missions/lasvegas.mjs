// Las Vegas' missions for the Content pack (round 31): the source of missions/lasvegas.json. Plain data, checked by
// web/src/game/content/validate.js. Every place is a rule of missions/where.js (a kind of district of
// data/cities/lasvegas.js, a landmark by id, the map's own spots), never a coordinate; the pay is a tier. The four are
// Las Vegas' own (0 Jaz, 1 Otis, 2 Wren, 3 Theo). Original story and names, alongside "The Soft Count".
//
// "Something Borrowed": the pawn king of the Gateway owns three pawn shops and one wedding chapel, and he wants the
// little chapel next door that an old showgirl has run for twenty years. His shops sell what goes missing from hotel
// rooms on the Strip; his chapel sells two hundred wedding packages on a Tuesday to couples who never come, and that is
// where the money is washed. The old chapel is in his way, and he holds its loan.
const sc = (lines, at) => (at ? { type: 'scene', lines, at } : { type: 'scene', lines });

export default {
    format: 1,
    city: 'lasvegas',
    cast: {
        cp_lv_opal: { name: 'Opal Kincannon', roster: 'pensioner_06', role: 'danced in the feather shows for twenty years and has run the Little Vegas Chapel for twenty more', color: '#ffc837', bye: 'Come by for a wedding sometime. Anybody\'s. I always cry.' },
        cp_lv_tarkington: { name: 'Vance Tarkington', roster: 'office_05', role: 'the pawn king of the Gateway: three shops, one chapel, and his eye on another', color: '#ff7a3d' },
        cp_lv_rusk: { name: 'Dale Rusk', roster: 'street_11', role: 'Tarkington\'s collector, who repossesses things with both hands', color: '#9aa3ad' },
        cp_lv_quill: { name: 'Marvin Quill', roster: 'office_10', role: 'housekeeping manager at a big Strip hotel, with a master key to four thousand rooms', color: '#b0a0d0' },
        cp_lv_barrow: { name: 'Sergeant Concepcion Barrow', roster: 'police_08', role: 'Metro financial crimes; married on the Strip at twenty-two and still married, which she says makes her an expert', color: '#00abeb', bye: 'Go home. Drink water. It is a desert.' },
        cp_lv_tamsin: { name: 'Tamsin Rourke', roster: 'biker_04', role: 'runs the back-road runs at sunrise and the Strip runs at midnight', color: '#7fd07a', bye: 'Next run when the wind drops.' },
        cp_lv_lucan: { name: 'Lucan Spry', roster: 'nightlife_01', role: 'a headlining magician who has never once arrived anywhere by magic', color: '#e86aa0' },
        cp_lv_merle: { name: 'Merle Dockery', roster: 'mechanic_04', role: 'restores old neon signs in a yard off Industrial Road', color: '#ff9a5a', bye: 'Come and see her lit up when she is done.' },
        cp_lv_silvano: { name: 'Silvano Dragomir', roster: 'street_14', role: 'counts cards for fun and plans jobs for money, from a booth in a Chinatown dim sum hall', color: '#c8a0e0', bye: 'The house always wins. We are not the house.' },
        cp_lv_wesley: { name: 'Wesley Ambrosetti', roster: 'tourist_04', role: 'a groom from Ohio whose best man pawned the rings at two in the morning', color: '#a0c8e0' },
    },
    chains: [
        { id: 'cp_lv_story', title: 'Something Borrowed', blurb: 'The pawn king of the Gateway holds the loan on the oldest little chapel in town, and he wants it. His own chapel sells two hundred weddings on a Tuesday.', missions: ['cp_lv_repo', 'cp_lv_backroom', 'cp_lv_bells', 'cp_lv_vows', 'cp_lv_dustwall'] },
    ],
    missions: [
        {
            id: 'cp_lv_repo', name: 'Repo', kind: 'story', who: [0], giver: 'cp_lv_opal',
            at: { landmark: 'city_lv_chapel2' },
            blurb: 'Rusk towed the Little Vegas Chapel\'s pink wedding car this morning for a payment Opal never missed. There are three weddings booked this afternoon, and all of them want the car.',
            ring: 'Jacinta, honey, it is Opal at the chapel. That ape Rusk took my pink car for a payment I made, and I have three brides at two o\'clock. Could you go and get it back?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_lv_opal', 'Twenty years I have paid that loan on the first of the month. Now Tarkington owns the note and says I missed March.'], [0, 'Where is the car?'], ['cp_lv_opal', 'Behind his pawn shop on the Boulevard, with a for-sale sign on it already.'], [0, 'Signs come off.']]),
                { type: 'goto', at: { landmark: 'city_lv_pawn1' }, text: 'Drive to the lot behind Gateway Pawn', car: true, r: 22, label: 'Gateway Pawn', checkpoint: true },
                { type: 'steal', at: { from: 'prev', dist: [20, 60] }, car: 'saloon', paint: 0xf0a0c8, text: 'Take back the pink wedding car', label: 'The pink car', checkpoint: true },
                sc([['cp_lv_rusk', 'Hey! That car is collateral!'], [0, 'It is a wedding car. It has a bow on the front.']]),
                { type: 'escape', dist: 320, chasers: 2, car: 'pickup', text: 'Lose Rusk\'s tow trucks' },
                { type: 'deliver', at: { same: 'start' }, what: 'car', leave: true, maxDamage: 1.4, text: 'Bring it back to the chapel before the first bride', label: 'The chapel', checkpoint: true },
            ],
            outro: [{ lines: [[0, 'Glovebox. Receipts from his chapel, the Chapel of the Bells. Two hundred wedding packages, all sold last Tuesday.'], ['cp_lv_opal', 'Two hundred? That chapel seats twelve.'], [0, 'Paid in cash, every one. And not one name on any of them.']] }],
        },
        {
            id: 'cp_lv_backroom', name: 'Back Room', kind: 'story', who: [1], giver: 'cp_lv_opal',
            at: { landmark: 'city_lv_chapel2' },
            blurb: 'The back room of Boulevard Pawn is full of watches and laptops that still have hotel tags on them. Otis spent twenty years standing at casino doors and knows what a stolen bag looks like.',
            ring: 'Otis, sugar, it is Opal. One of my brides pawned her ring at Boulevard Pawn and saw a whole shelf of things with hotel tags on. You know about doors. Would you look?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_lv_opal', 'She said a shelf of watches. Every one with a little room-number tag, like the hotels use for lost property.'], [1, 'Hotel lost property does not end up in a pawn shop. Not by walking.'], ['cp_lv_opal', 'Rusk will be there.'], [1, 'I fought on the undercards for eleven years. Rusk is the undercard.']]),
                { type: 'goto', at: { landmark: 'city_lv_pawn2' }, text: 'Go to Boulevard Pawn', car: true, r: 20, label: 'Boulevard Pawn', checkpoint: true },
                { type: 'pickup', at: { from: 'prev', dist: [10, 30] }, item: 'gear', text: 'Carry a box off the back-room shelf', label: 'The back room' },
                { type: 'kill', at: { from: 'prev', dist: [20, 40] }, n: 3, accuracy: 0.13, hp: 55, text: 'Rusk\'s men: get through them', label: 'Rusk\'s men', checkpoint: true },
                { type: 'lose', stars: 1, why: 'A fight at a pawn shop', text: 'Lose Metro' },
            ],
            outro: [{ lines: [[1, 'Forty watches. Every tag from the same hotel, and every room number on a floor with suites.'], ['cp_lv_opal', 'Somebody with a key to those rooms.'], [1, 'Somebody who meets Tarkington. Wren says she has seen a hotel man at his chapel every Friday night.']] }],
        },
        {
            id: 'cp_lv_bells', name: 'Chapel of the Bells', kind: 'story', who: [2], giver: 'cp_lv_barrow',
            at: { district: 'old', pick: 1 },
            blurb: 'Sergeant Barrow needs Tarkington and the hotel\'s housekeeping manager in one picture. They meet at the Chapel of the Bells after the last wedding of the night, when the neon is the only light.',
            ring: 'Ms Hadley, Sergeant Barrow, Metro. Opal says you can see a playing card edge-on at eighty yards. I need a picture of two men at a chapel, and I need nobody shot.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_lv_barrow', 'Tarkington and a hotel man called Quill. Quill has a key to every room in the building.'], [2, 'Twice a night for nine years I split a card from across a room. A man under a neon bell is easy.'], ['cp_lv_barrow', 'Just the camera, Ms Hadley.'], [2, 'The camera does not kick.']]),
                { type: 'photo', at: { landmark: 'city_lv_chapel1' }, person: 'cp_lv_tarkington', person2: 'cp_lv_quill', range: 70, near: 11, text: 'Photograph Tarkington and Quill outside the chapel (do not get close)', label: 'Chapel of the Bells', checkpoint: true },
                sc([['cp_lv_quill', 'That was a flash. Vance, that was a camera. I am gone.']]),
                { type: 'chase', at: { from: 'prev', dist: [40, 90] }, car: 'saloon', paint: 0x2a3a5a, speed: 16, hp: 0.9, text: 'Quill is running: stop his car', label: 'Quill', checkpoint: true },
                { type: 'pickup', at: { same: 'prev' }, item: 'case', text: 'Take the keycard case off his front seat' },
                { type: 'lose', stars: 1, why: 'A car was run off the road by the chapels', text: 'Lose Metro' },
            ],
            outro: [{ lines: [['cp_lv_barrow', 'Master keycards for six floors of suites. That is the whole pipeline: Quill opens, Rusk carries, Tarkington sells.'], [2, 'And the chapel?'], ['cp_lv_barrow', 'The chapel is the laundry. I need its books, and they are not on paper.']] }],
        },
        {
            id: 'cp_lv_vows', name: 'Sleight of Hand', kind: 'story', who: [3], giver: 'cp_lv_barrow',
            at: { district: 'old', pick: 2 },
            blurb: 'The Chapel of the Bells keeps its real bookings on one machine in the office behind the altar. Theo can sit down anywhere and nobody remembers he was there.',
            ring: 'Mr Nakagawa. Barrow. I cannot ask you to go into a chapel office at night. I can tell you the organist leaves the side door on the latch.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_lv_barrow', 'Every package sold, every cash payment, every wedding that never happened. On one machine.'], [3, 'I carried an illusionist\'s props for six years. The trick is always behind the curtain.'], ['cp_lv_barrow', 'There is a night man.'], [3, 'There is always a night man. He is always watching the screens.']]),
                { type: 'enter', at: { district: 'old', from: 'start', dist: [150, 320] }, text: 'Get into the chapel office by the side door', label: 'The chapel office', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 6, secs: 16, text: 'Copy the chapel\'s real bookings', label: 'The booking machine' },
                { type: 'escape', dist: 180, text: 'Walk out like a guest looking for the bathroom' },
                { type: 'deliver', at: { landmark: 'city_lv_fremont' }, what: 'any', clean: true, r: 18, text: 'Take the copy to Barrow under the Fremont canopy', label: 'Sergeant Barrow', checkpoint: true },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [['cp_lv_barrow', 'Nine million dollars of weddings that never happened. And a foreclosure on Opal\'s chapel, filed for sunrise tomorrow.'], [3, 'And a note. When the dust comes, move it all to the ranch.'], ['cp_lv_barrow', 'The weather service says the dust comes tonight.']] }],
        },
        {
            id: 'cp_lv_dustwall', name: 'Dust Wall', kind: 'story', who: null, giver: 'cp_lv_barrow',
            at: { district: 'old', pick: 3 },
            blurb: 'A wall of dust is rolling in off the desert and Tarkington is driving his stock and his cash out to a ranch before anyone can see. All four are needed.',
            ring: 'The dust is coming and so is Tarkington. A gold SUV out of the Gateway, Rusk\'s truck behind. I have a warrant and visibility of twenty feet. I need all four of you.',
            reward: { tier: 'finale' },
            steps: [
                sc([['cp_lv_barrow', 'A gold SUV, heading for the desert. If he gets to the ranch, the cash is under the sand by morning.'], [0, 'Then he does not get out of town.'], [2, 'Rusk will be in the truck behind him.'], [1, 'And the cases?'], [3, 'And the foreclosure. It goes out from his phone at sunrise.']]),
                { type: 'switch', to: 0, at: { same: 'start' }, text: 'Switch to Jaz (hold Z): she drives', onStart: [['disaster', 'duststorm']] },
                { type: 'chase', at: { from: 'start', dist: [200, 400] }, car: 'suv', paint: 0xc8a040, speed: 17, hp: 0.9, text: 'Run Tarkington\'s SUV down in the dust', label: 'Tarkington', checkpoint: true },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [40, 70] }, text: 'Switch to Wren (hold Z): Rusk\'s men are getting out' },
                { type: 'kill', at: { same: 'prev' }, n: 3, accuracy: 0.15, spread: 6, text: 'Stop Rusk\'s men', label: 'Rusk\'s men', checkpoint: true },
                { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Switch to Otis (hold Z): the cases' },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Haul the cash cases out of the SUV' },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Theo (hold Z): the foreclosure' },
                { type: 'hack', at: { same: 'prev' }, len: 5, secs: 16, text: 'Pull the foreclosure on Opal\'s chapel from his phone', label: 'The foreclosure', checkpoint: true },
                sc([['cp_lv_tarkington', 'Three shops and a chapel. In this town that is a dynasty. Take it. Opal can keep her little room, I do not care any more.'], [1, 'You took the rooms of people asleep on the Strip.'], ['cp_lv_tarkington', 'And the Strip took their money first. Everybody here is robbing somebody. At least I gave them a wedding.']]),
                { type: 'choice', key: 'cp_lv_end', text: 'Choose', prompt: 'The cash, the hotel stock and the chapel books. Barrow is waiting with a warrant; Tarkington is offering the Gateway.', options: [{ v: 'chapel', label: 'Give it all to Sergeant Barrow' }, { v: 'pawn', label: 'Take the pawn shops and the chapel' }] },
                { type: 'lose', stars: 2, why: 'A car chase in the dust storm', text: 'Lose Metro in the dust' },
            ],
            outro: [
                { if: { cp_lv_end: 'chapel' }, lines: [['cp_lv_barrow', 'The hotel is returning forty watches to guests who thought they lost them at the pool. Tarkington is not getting married any time soon.'], ['cp_lv_opal', 'And the note on my chapel is void. Twenty more years, darlings. I will marry the four of you for free.'], ['me', 'To who?']] },
                { if: { cp_lv_end: 'pawn' }, lines: [['cp_lv_opal', 'So you own the Gateway now.'], ['me', 'Three pawn shops and a chapel that only does real weddings. Your note is in the fireplace.'], ['cp_lv_opal', 'Honey, it is a hundred and ten outside. Nobody has a fireplace.']] },
            ],
        },
        // ---- races, odd jobs, a set-up and a side story
        {
            id: 'cp_lv_sunrise', name: 'Sunrise Run', kind: 'race', who: null, giver: 'cp_lv_tamsin',
            at: { district: 'villas', pick: 2 },
            blurb: 'Tamsin runs the back roads at sunrise, before the heat and before the police, three legs against the clock with the mountains going red.',
            ring: 'Sun is coming up over the mountains. Three legs, the clock does the rest. It is already ninety degrees, so do not stall.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_lv_tamsin', 'Three legs, gates on the road. Sand on the bends, it blows in every night.'], ['me', 'And the record?'], ['cp_lv_tamsin', 'A woman who used to race trucks on the dry lake. She did it with a flat.']]),
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 3, pace: 18, late: 'The sun was up before you were', text: 'Through the gates before the clock runs out', key: 'lv_sunrise' },
            ],
            outro: [{ lines: [['cp_lv_tamsin', 'Not bad. Now go inside before you melt.']] }],
        },
        {
            id: 'cp_lv_midnight', name: 'Midnight on the Strip', kind: 'race', who: null, giver: 'cp_lv_tamsin', needs: ['cp_lv_sunrise'], hours: [22, 4],
            at: { district: 'towers', pick: 2 },
            blurb: 'At midnight the Strip is all light and no traffic for about four minutes. Tamsin\'s two best want to race you through it. Four legs, two rivals.',
            ring: 'You did the back roads. Now the Strip at midnight, with company. Two cars, four legs, every light in the desert.',
            reward: { tier: 'medium' },
            steps: [
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 4, pace: 18, rivals: 2, late: 'The rivals were at the buffet before you', text: 'Beat the rivals down the Strip', key: 'lv_midnight' },
            ],
            outro: [{ lines: [['cp_lv_tamsin', 'Those two have been winning since the volcano was new. They owe you breakfast.']] }],
        },
        {
            id: 'cp_lv_welcome', name: 'Welcome to Town', kind: 'job', who: null, giver: 'cp_lv_tamsin', needs: ['cp_lv_sunrise'],
            at: { district: 'old', pick: 4 },
            blurb: 'Every racer in town has had a go at passing the welcome sign at full speed. Tamsin wants a number on the board.',
            ring: 'The sign is lit and the road is empty. One thirty past the welcome sign and you go on the board.',
            reward: { tier: 'small' },
            steps: [
                { type: 'stunt', at: { landmark: 'city_lv_welcome' }, speed: 130, r: 90, secs: 120, late: 'The tourists came out for photos', text: 'Hit 130 km/h past the welcome sign', label: 'The welcome sign' },
            ],
            outro: [{ lines: [['cp_lv_tamsin', 'On the board. The sign says welcome. It did not say slow down.']] }],
        },
        {
            id: 'cp_lv_letters', name: 'Blown Letters', kind: 'job', who: null, giver: 'cp_lv_merle',
            at: { district: 'foundry', pick: 1 },
            blurb: 'Merle was carting the crated letters of an old motel sign back to his yard when the wind took the tarp. Six crates are lying on the streets round the yard.',
            ring: 'The wind took my tarp and my letters with it. Six crates, a whole motel name, all over the road. Help an old sign man.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_lv_merle', 'Six crates. Two of the S, an A, an N, a D and an R. The motel was the Sandstar Motor Court.'], ['me', 'What happened to the rest?'], ['cp_lv_merle', 'Still on the truck. The wind only wanted the good ones.']]),
                { type: 'hunt', at: { from: 'start', dist: [50, 250] }, n: 6, r: 80, item: 'gear', text: 'Find the six crated letters', label: 'The letters', checkpoint: true },
                { type: 'goto', at: { same: 'start' }, text: 'Bring them back to Merle\'s yard', r: 10, label: 'Merle' },
            ],
            outro: [{ lines: [['cp_lv_merle', 'All six. When she is lit again I will put your name on a light bulb. A small one.']] }],
        },
        {
            id: 'cp_lv_lucan', name: 'Now You See Him', kind: 'job', who: null, giver: 'cp_lv_lucan',
            at: { district: 'midtown', pick: 2 },
            blurb: 'Lucan Spry vanishes a white horse twice a night. Tonight his car has vanished instead, and the curtain goes up in eight minutes.',
            ring: 'This is Lucan Spry, the Lucan Spry. My car has been towed, the show is in eight minutes, and I cannot actually teleport. Please.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_lv_lucan', 'Eleven hundred people, a horse and an orchestra, and no magician. They will start without me. The horse is very professional.'], ['me', 'Where are you?'], ['cp_lv_lucan', 'Outside my apartment in a cape. I am not hard to spot.']]),
                { type: 'pickup', at: { district: 'blocks', from: 'start', dist: [300, 700] }, person: 'cp_lv_lucan', text: 'Pick up Lucan outside his apartment', label: 'Lucan', checkpoint: true },
                { type: 'dash', at: { landmark: 'city_lv_irontower' }, pace: 11, late: 'The horse did the show alone', text: 'Get him to the theatre under the iron tower before the curtain', car: true, r: 22, label: 'The theatre' },
            ],
            outro: [{ lines: [['cp_lv_lucan', 'Ninety seconds. Watch this. Ta-da. Well. It is better with the lights.']] }],
        },
        {
            id: 'cp_lv_rings', name: 'Something Blue', kind: 'side', who: null, giver: 'cp_lv_wesley',
            at: { landmark: 'city_lv_chapel3' },
            blurb: 'Wesley gets married at noon. At two this morning his best man pawned the rings for a hand of blackjack, and the shop has already sold them on to a man in a hatchback.',
            ring: 'Hi, I am Wesley, I get married in an hour, and my best man pawned the rings. The shop sold them to a guy in a blue hatchback ten minutes ago. Please.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_lv_wesley', 'Her grandmother\'s ring. The blue stone. My best man thought he could win it back on a soft seventeen.'], ['me', 'Did he?'], ['cp_lv_wesley', 'He hit. It was not soft.']]),
                { type: 'chase', at: { from: 'start', dist: [200, 400] }, car: 'hatch', paint: 0x3a6ab0, speed: 15, hp: 0.9, text: 'Catch the blue hatchback', label: 'The blue hatchback', checkpoint: true },
                { type: 'pickup', at: { same: 'prev' }, item: 'case', text: 'Take the ring box' },
                { type: 'dash', at: { same: 'start' }, pace: 12, late: 'They said the vows with a bottle cap', text: 'Get the rings to the chapel before the vows', car: true, r: 16, label: 'The chapel' },
            ],
            outro: [{ lines: [['cp_lv_wesley', 'She said yes. Again. With the right ring this time.'], ['me', 'And the best man?'], ['cp_lv_wesley', 'He is holding the bouquet. It is his punishment.']] }],
        },
        {
            id: 'cp_lv_route', name: 'Armoured Sunrise', kind: 'setup', who: null, giver: 'cp_lv_silvano',
            at: { district: 'old', pick: 5 },
            blurb: 'Silvano is planning something on the Strip. He wants the armoured car route off the board in the convention center\'s security office, and a desert pickup nobody has looked for.',
            ring: 'Two small things. A screen in a security office, and a pickup that has seen some desert. Nothing loud. The house hates loud.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_lv_silvano', 'The armoured cars that serve the halls are on a board in the security office. Copy it, do not touch it.'], ['me', 'And the pickup?'], ['cp_lv_silvano', 'Dusty, tan, nothing special. Out here a dusty pickup is invisible.']]),
                { type: 'goto', at: { district: 'civic', from: 'start', dist: [300, 900] }, text: 'Go to the convention center\'s security office', r: 18, label: 'The convention center', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 4, secs: 18, text: 'Copy the armoured car route off the board', label: 'The board' },
                { type: 'escape', dist: 150, text: 'Walk off like a delegate who lost his badge' },
                { type: 'steal', at: { from: 'prev', dist: [80, 200] }, car: 'pickup', paint: 0xb89a70, text: 'Take the dusty tan pickup', label: 'The pickup', checkpoint: true },
                { type: 'deliver', at: { spot: 'garages' }, what: 'car', leave: true, maxDamage: 1, text: 'Put it in a garage without a scratch', label: 'The garage' },
            ],
            outro: [{ lines: [['cp_lv_silvano', 'They change crews at the back of the halls at six fifteen. Everybody is asleep but the slot machines. I will call you.']] }],
        },
    ],
};
