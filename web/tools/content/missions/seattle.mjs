// Seattle's missions for the Content pack (round 31): the source of missions/seattle.json. Plain data, checked by
// web/src/game/content/validate.js. Every place is a rule (a kind of district, a landmark by id, the map's own spots),
// never a coordinate; the pay is a tier. The four are the city's own (data/cities/seattle.js cast: 0 Noni, 1 Dag,
// 2 Hetty, 3 Bram). Original story and names; it sits beside the city's own story ("Slack Water") and does not repeat it.
//
// "Blown Glass": Imogen Aldersey, a glassblower in Georgetown, spent two years on a chandelier of four hundred glass
// salmon for the conservatory. It is stolen on the way to be hung, and copies of it start to appear in the glass
// offices by the lake, sold by an art dealer, Sebastian Crane-Oakes, with forged papers. The original is to be
// auctioned privately under the needle on the first dry night of spring. The end: the chandelier hangs in the
// conservatory where everyone can see it, or the four take the auction money.
const sc = (lines, at) => (at ? { type: 'scene', lines, at } : { type: 'scene', lines });

export default {
    format: 1,
    city: 'seattle',
    cast: {
        cp_sea_imogen: { name: 'Imogen Aldersey', roster: 'builder_03', role: 'a glassblower with a hot shop in a Georgetown warehouse and burns up both arms', color: '#ffc837', bye: 'The furnace never goes out. Come by and get warm.' },
        cp_sea_crane: { name: 'Sebastian Crane-Oakes', roster: 'office_06', role: 'an art dealer who sells to the glass offices by the lake and has never made anything himself', color: '#b27aff' },
        cp_sea_quill: { name: 'Detective Marguerite Quill', roster: 'police_02', role: 'the only art-theft detective in the city, with a desk in a basement and a lot of patience', color: '#00abeb', bye: 'Bring me paperwork. I love paperwork.' },
        cp_sea_fennimore: { name: 'Fennimore Haugland', roster: 'biker_03', role: 'runs the wet-road races over the hills and owns a coffee cart in Fremont', color: '#7fd07a', bye: 'Roads are slick. Good.' },
        cp_sea_perpetua: { name: 'Perpetua Ochieng-Lund', roster: 'office_01', role: 'dispatches the late ferry shuttles and remembers every commuter who ever missed a boat', color: '#c8a0e0', bye: 'Next sailing is in forty minutes. It always is.' },
        cp_sea_commuter: { name: 'Thaddeus-Wynn Akers', roster: 'office_13', role: 'a commuter who missed the last shuttle off the ferry and has a flight to catch', color: '#f4e8a0', bye: 'I owe you a coffee. A big one.' },
        cp_sea_roaster: { name: 'Ottoline Brekke', roster: 'shop_04', role: 'roasts coffee in a Ballard garage and sells it to half the cafes in the city', color: '#e0a030', bye: 'Drink it black. Everything else is a cover-up.' },
        cp_sea_quillon: { name: 'Lysander Vey', roster: 'street_13', role: 'plans quiet jobs from a booth in a Pioneer Square bar with no sign', color: '#9aa3ad', bye: 'You never came down these stairs.' },
        cp_sea_guard: { name: 'Bartholomew Eide', roster: 'police_04', role: 'the guard who rides with the armoured van out of the SoDo cash depot', color: '#8a8e94' },
    },
    chains: [
        { id: 'cp_sea_story', title: 'Blown Glass', blurb: 'A chandelier of four hundred glass salmon, two years in the making, was stolen on its way to the conservatory. Now copies of it are hanging in the glass offices by the lake.', missions: ['cp_sea_fragile', 'cp_sea_kiln', 'cp_sea_lookout', 'cp_sea_catalogue', 'cp_sea_firstlight'] },
    ],
    missions: [
        {
            id: 'cp_sea_fragile', name: 'Fragile', kind: 'story', who: [0], giver: 'cp_sea_imogen',
            at: { district: 'foundry', pick: 1 },
            blurb: 'The last crate of Imogen\'s chandelier is still in her hot shop, and the truck that took the rest never reached the conservatory. Noni drove log trucks down mountain passes on black ice. Glass is easier. Probably.',
            ring: 'Winona? Imogen, the glassblower in Georgetown. My chandelier went out on a truck this morning and never arrived. I have one crate left, the heart of it. Will you drive it?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_sea_imogen', 'Four hundred salmon in glass. Three hundred and ninety went on the truck. The last ten are the ones in the middle, the big ones.'], [0, 'How fragile?'], ['cp_sea_imogen', 'If you hit a pothole, I will hear it from here.'], [0, 'I drove logs down the pass in January. I will be gentle.']]),
                { type: 'steal', at: { from: 'start', dist: [30, 90] }, car: 'van', paint: 0x2a4a5a, text: 'Take Imogen\'s old van from the loading dock', label: 'The van', checkpoint: true },
                { type: 'pickup', at: { same: 'start' }, item: 'case', text: 'Load the last crate of glass salmon', label: 'The crate' },
                { type: 'deliver', at: { landmark: 'city_sea_conservatory' }, what: 'car', maxDamage: 1.2, text: 'Drive the crate to the Glass Conservatory without a crack', label: 'The Glass Conservatory', checkpoint: true },
                { type: 'chase', at: { from: 'prev', dist: [40, 90] }, car: 'stepvan', paint: 0xe8e8e4, speed: 16, hp: 0.9, text: 'The truck that stole the rest is leaving the conservatory: stop it', label: 'The truck' },
            ],
            outro: [{ lines: [[0, 'Empty. But the driver had a receipt for a kiln rental in Interbay. Paid by a gallery called Crane-Oakes Fine Art.'], ['cp_sea_imogen', 'Crane-Oakes. He came to my shop last year and asked for my moulds. I said no.'], [0, 'What does a man want with moulds?'], ['cp_sea_imogen', 'Copies.']] }],
        },
        {
            id: 'cp_sea_kiln', name: 'Kiln Night', kind: 'story', who: [1], giver: 'cp_sea_imogen',
            at: { district: 'foundry', pick: 1 },
            blurb: 'Crane-Oakes has rented a kiln in an Interbay warehouse and is pouring copies of Imogen\'s salmon from moulds taken off the real ones. Dag ran cold rooms on the waterfront. A hot room is a nice change.',
            ring: 'Dagfinn, it is Imogen. They are pouring copies of my salmon in a warehouse in Interbay. Every night, all night. I want my moulds back and I want them to stop.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_sea_imogen', 'Plaster moulds, white, the size of a salmon. If they are still warm, they used them tonight.'], [1, 'Twenty-two winters on the crab boats. I have never once been warm enough.'], ['cp_sea_imogen', 'You will be warm in there.'], [1, 'Good.']]),
                { type: 'goto', at: { district: 'industry', pick: 2, or: { district: 'industry' } }, text: 'Find the kiln warehouse in Interbay', r: 16, label: 'The kiln', checkpoint: true },
                { type: 'kill', at: { same: 'prev' }, n: 2, accuracy: 0.12, hp: 55, text: 'Crane-Oakes\' men do not want visitors', label: 'The kiln crew' },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Take the plaster moulds', label: 'The moulds', checkpoint: true },
                { type: 'lose', stars: 1, why: 'A fight in an Interbay warehouse', text: 'Lose the police' },
            ],
            outro: [{ lines: [[1, 'Forty copies already sold, by the packing slips. Offices by the lake, a hotel, a man with a yacht.'], ['cp_sea_imogen', 'And my real one?'], [1, 'One slip says "the original, not for sale yet." He is meeting a buyer about it.']] }],
        },
        {
            id: 'cp_sea_lookout', name: 'The View from Queen Anne', kind: 'setup', who: [2], giver: 'cp_sea_quill',
            at: { district: 'villas', pick: 2 },
            blurb: 'Crane-Oakes is showing a photograph of the real chandelier to a buyer at the lookout on Queen Anne. The city\'s art-theft detective needs them on camera. Hetty fired avalanche guns at targets two miles off.',
            ring: 'Ms Varga, Detective Quill, art theft. Yes, there is such a thing. Crane-Oakes is at the Queen Anne lookout at four. I need his buyer\'s face and I cannot be seen there.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_sea_quill', 'He likes the view. The buyer will be the one with an umbrella that costs more than my car.'], [2, 'I spent eight winters aiming at slopes from two miles away in the dark. A man with an umbrella is a big target.'], ['cp_sea_quill', 'A camera target. Only a camera.'], [2, 'Only a camera.']]),
                { type: 'photo', at: { landmark: 'city_sea_lookout' }, person: 'cp_sea_crane', range: 70, near: 10, text: 'Photograph Crane-Oakes at the lookout (keep your distance)', label: 'Queen Anne Lookout', checkpoint: true },
                { type: 'goto', at: { landmark: 'city_sea_gasworks' }, text: 'Bring the camera to Detective Quill at Gas Works Park', r: 18, label: 'Gas Works Park', checkpoint: true },
            ],
            outro: [{ lines: [[2, 'The buyer was the founder of half the glass offices by the lake. He bought a copy last month. He thinks it is the real thing.'], ['cp_sea_quill', 'And now Crane-Oakes is selling him the real one as a second?'], [2, 'No. He is selling the real one to someone else at an auction. The catalogue is private.']] }],
        },
        {
            id: 'cp_sea_catalogue', name: 'The Private Catalogue', kind: 'story', who: [3], giver: 'cp_sea_quill',
            at: { district: 'towers', pick: 1 },
            blurb: 'The auction\'s private catalogue lives on a reading-room machine in the glass library, booked by Crane-Oakes\' gallery. Bram built the badge doors for half the glass buildings in the city.',
            ring: 'Mr Nakamura-Pell, Detective Quill. Crane-Oakes has a private room at the library and a catalogue on its machine. I cannot get a warrant by Friday. You, I am told, do not need one.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_sea_quill', 'The reading room on the fifth floor. Badge door, cameras, a guard who reads poetry.'], [3, 'I wrote a report once on how easy those badges were to copy. They gave the contract to someone cheaper.'], ['cp_sea_quill', 'And now?'], [3, 'Now I am going to read their poetry.']]),
                { type: 'enter', at: { landmark: 'city_sea_library' }, text: 'Get into the Glass Library', label: 'The Glass Library', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 6, secs: 18, text: 'Copy the private catalogue from the reading room machine', label: 'The reading room' },
                { type: 'escape', dist: 160, text: 'Walk out with a library book like everybody else' },
                { type: 'goto', at: { landmark: 'city_sea_rocket' }, text: 'Meet Imogen under the Fremont rocket', r: 16, label: 'The Fremont Rocket', checkpoint: true },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [[3, 'The auction is under the needle on Saturday night. Twelve bidders. The chandelier goes out by truck to the island docks the minute it is sold.'], ['cp_sea_imogen', 'Saturday is the first dry night of the month.'], [3, 'He picked it so the glass does not get wet. He is careful with it. I will give him that.']] }],
        },
        {
            id: 'cp_sea_firstlight', name: 'First Light', kind: 'story', who: null, giver: 'cp_sea_imogen',
            at: { district: 'foundry', pick: 1 },
            blurb: 'The chandelier is sold under the needle and loaded on a truck for the island docks. The rain is coming back. All four are needed.',
            ring: 'It is sold. To a man in a mask, Bram says, which is ridiculous. They are loading it on a truck now. Please. Two years. All four of you.',
            reward: { tier: 'finale' },
            steps: [
                sc([['cp_sea_imogen', 'A black truck with air suspension. They spent more on the truck than they paid me for the glass.'], [0, 'Then I drive softly and stop it hard.'], [1, 'The crates will need two hands each. I have two.'], [2, 'Crane-Oakes hired men for the night. I saw them at the lookout.'], [3, 'And Crane-Oakes will be at the fairground counting the money. I want his sale papers.']]),
                { type: 'switch', to: 0, at: { same: 'start' }, text: 'Switch to Noni (hold Z): she drives', onStart: [['disaster', 'cloudburst']] },
                { type: 'chase', at: { landmark: 'city_sea_needle', or: { from: 'start', dist: [300, 700] } }, car: 'boxtruck', paint: 0x1a1a1e, speed: 14, hp: 0.9, text: 'Stop the chandelier truck before the island docks, gently', label: 'The truck', checkpoint: true },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [40, 70] }, text: 'Switch to Hetty (hold Z): his men are coming' },
                { type: 'kill', at: { same: 'prev' }, n: 3, accuracy: 0.15, spread: 6, text: 'Stop Crane-Oakes\' men', label: 'The hired men', checkpoint: true },
                { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Switch to Dag (hold Z): the crates' },
                { type: 'pickup', at: { same: 'prev' }, item: 'case', text: 'Lift the crates of glass salmon out of the truck' },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Bram (hold Z): the papers' },
                { type: 'goto', at: { landmark: 'city_sea_fair', or: { district: 'civic', from: 'prev', dist: [300, 900] } }, text: 'Catch Crane-Oakes at the fairground with the sale papers', r: 18, label: 'Center Fairground', checkpoint: true },
                sc([['cp_sea_crane', 'Do you know what it sold for? Imogen will never see that kind of money from a conservatory. Take the sale. Split it. Glass is only sand, in the end.'], [3, 'You did not make it.'], ['cp_sea_crane', 'Nobody remembers who made anything, Mr Nakamura-Pell. They remember who sold it.']]),
                { type: 'choice', key: 'cp_sea_end', text: 'Choose', prompt: 'Four hundred glass salmon. Imogen and Detective Quill are waiting at the conservatory; Crane-Oakes is offering the auction money.', options: [{ v: 'conservatory', label: 'Hang it in the conservatory' }, { v: 'auction', label: 'Take the auction money' }] },
                { type: 'lose', stars: 2, why: 'A gunfight under the needle', text: 'Lose the police in the rain' },
            ],
            outro: [
                { if: { cp_sea_end: 'conservatory' }, lines: [['cp_sea_quill', 'Forged papers, forty copies, one dealer in a cell. I have never had a better week.'], ['cp_sea_imogen', 'It is up. When the sun comes through the glass roof, the salmon swim. Come and see.'], ['me', 'In the rain?'], ['cp_sea_imogen', 'Especially in the rain.']] },
                { if: { cp_sea_end: 'auction' }, lines: [['cp_sea_imogen', 'So a man in a mask has my salmon in his house where nobody will ever see them.'], ['me', 'And you have enough to make another one.'], ['cp_sea_imogen', 'It will take two more years. It had better be worth it.']] },
            ],
        },
        // ---- races, set-ups and odd jobs
        {
            id: 'cp_sea_wetroads', name: 'Wet Roads', kind: 'race', who: null, giver: 'cp_sea_fennimore',
            at: { district: 'old', pick: 3 },
            blurb: 'Fennimore\'s race over the hills when the roads are slick: steep, wet and lined with parked cars.',
            ring: 'It has rained for nine days. Perfect. Three legs over the hills. Fresh coffee at the finish.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_sea_fennimore', 'Three legs. The hills are steep, the leaves are wet, and every parked car is a Subaru with a bike rack.'], ['me', 'Any advice?'], ['cp_sea_fennimore', 'Brake before the leaves, not on them.']]),
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 3, pace: 15, late: 'The rain was faster', text: 'Through the gates before the clock runs out', key: 'sea_wet' },
            ],
            outro: [{ lines: [['cp_sea_fennimore', 'Good run. Here, coffee. It is from my own cart, so it is better than anything Downtown.']] }],
        },
        {
            id: 'cp_sea_interbay', name: 'Interbay Straight', kind: 'job', who: null, giver: 'cp_sea_fennimore', needs: ['cp_sea_wetroads'],
            at: { district: 'industry', pick: 1 },
            blurb: 'The long road past the rail yards in Interbay is flat and straight. Fennimore keeps a chalkboard of speeds by his coffee cart.',
            ring: 'Interbay road is empty and almost dry. A hundred and twenty past the rail yards and you go on the chalkboard.',
            reward: { tier: 'small' },
            steps: [
                { type: 'stunt', at: { district: 'industry', from: 'start', dist: [0, 400] }, speed: 120, r: 120, secs: 150, late: 'Nothing on the chalkboard today', text: 'Hit 120 km/h on the Interbay straight', label: 'The straight' },
            ],
            outro: [{ lines: [['cp_sea_fennimore', 'On the chalkboard, right under the price of a latte. Most people read it.']] }],
        },
        {
            id: 'cp_sea_sodo', name: 'SoDo Cash Depot', kind: 'setup', who: null, giver: 'cp_sea_quillon',
            at: { district: 'old', pick: 2 },
            blurb: 'An armoured van leaves the SoDo cash depot on game days. Lysander wants the guard\'s face and a car with good wipers.',
            ring: 'There is a van that leaves SoDo on game days, when the whole street is full of scarves. I need its guard\'s face and a quiet car. Downstairs, the bar with no sign.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_sea_quillon', 'The guard buys a teriyaki lunch across from the depot every day at noon. Tall, grey beard, never takes his hood down.'], ['me', 'And the car?'], ['cp_sea_quillon', 'A grey estate. In this city, a grey car in the rain is invisible.']]),
                { type: 'photo', at: { district: 'industry', from: 'start', dist: [200, 700] }, person: 'cp_sea_guard', range: 60, near: 8, text: 'Photograph the guard at his lunch stand', label: 'The lunch stand', checkpoint: true },
                { type: 'steal', at: { from: 'prev', dist: [100, 250] }, car: 'saloon', paint: 0x7a7e84, text: 'Take a grey saloon from a stadium car park', label: 'The saloon', checkpoint: true },
                { type: 'deliver', at: { same: 'start' }, what: 'car', leave: true, maxDamage: 1.5, text: 'Leave it in the alley behind the bar with no sign', label: 'The alley' },
            ],
            outro: [{ lines: [['cp_sea_quillon', 'Good face, good car, good wipers. Now we wait for a home game and a downpour.']] }],
        },
        {
            id: 'cp_sea_lastshuttle', name: 'Missed the Shuttle', kind: 'job', who: null, giver: 'cp_sea_perpetua',
            at: { landmark: 'city_sea_ferrydock' },
            blurb: 'The last ferry came in late and the airport shuttle left without one commuter. He has a flight and a very wet suitcase.',
            ring: 'The ferry was late, the shuttle was not, and I have a commuter standing in the rain with a flight in two hours. You have a car? Lovely.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_sea_perpetua', 'Raincoat, suitcase, looking at his phone like it insulted him.'], ['me', 'Where is he flying?'], ['cp_sea_perpetua', 'Somewhere sunny. He will not stop saying so.']]),
                { type: 'pickup', at: { from: 'start', dist: [30, 150] }, person: 'cp_sea_commuter', text: 'Pick up the commuter at the ferry terminal', label: 'The commuter' },
                { type: 'dash', at: { district: 'foundry', from: 'prev', dist: [800, 2000] }, pace: 12, late: 'He missed his connection', text: 'Get him to the airport shuttle stop in Georgetown before it leaves', car: true, r: 16, label: 'The shuttle stop', checkpoint: true },
            ],
            outro: [{ lines: [['cp_sea_perpetua', 'He made the shuttle. He says it was the fastest he has ever been driven, and that it was still raining when he left.']] }],
        },
        {
            id: 'cp_sea_beans', name: 'Spilled Beans', kind: 'job', who: null, giver: 'cp_sea_roaster',
            at: { district: 'old', pick: 4 },
            blurb: 'Ottoline\'s delivery bike went over on the wet tracks in Ballard and six sacks of fresh-roasted coffee went with it. The cafes open at six.',
            ring: 'My rider went down on the wet tracks. He is fine, but six sacks of beans are all over Ballard, and every cafe in the north end opens at six.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_sea_roaster', 'Six sacks, stamped with a raven. They are heavy, so they will not have rolled far.'], ['me', 'And if they are wet?'], ['cp_sea_roaster', 'Then the north end drinks tea tomorrow and blames me forever.']]),
                { type: 'hunt', at: { district: 'old', from: 'start', dist: [150, 500] }, n: 6, r: 80, item: 'bag', secs: 240, late: 'The cafes opened without their beans', text: 'Find the six sacks of coffee before the cafes open', label: 'The coffee sacks', checkpoint: true },
                { type: 'goto', at: { same: 'start' }, text: 'Bring them back to the roastery', r: 10, label: 'The roastery' },
            ],
            outro: [{ lines: [['cp_sea_roaster', 'Every sack, dry enough. Here, a pound of the good one. Black. Do not insult it.']] }],
        },
        {
            id: 'cp_sea_troll', name: 'The Troll\'s Hubcap', kind: 'side', who: null, giver: 'cp_sea_fennimore',
            at: { landmark: 'city_sea_troll' },
            blurb: 'The troll under the bridge holds a real car in its hand, and somebody has taken it, hubcap and all, on a tow truck. Fennimore wants it back before the neighbourhood notices.',
            ring: 'Somebody towed the troll\'s car. The car in its hand. With a tow truck. In the night. Fremont is going to riot.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_sea_fennimore', 'Orange tow truck with no plates, heading for the bridge. They think they are funny.'], ['me', 'Are they?'], ['cp_sea_fennimore', 'A little. Bring it back anyway.']]),
                { type: 'chase', at: { from: 'start', dist: [200, 500] }, car: 'van', paint: 0xe07020, speed: 15, hp: 0.8, text: 'Stop the tow truck with the troll\'s car', label: 'The tow truck', checkpoint: true },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Take the troll\'s hubcap and the chains', label: 'The hubcap' },
                { type: 'deliver', at: { same: 'start' }, what: 'any', r: 14, text: 'Bring it all back to the troll', label: 'The Bridge Troll' },
            ],
            outro: [{ lines: [['cp_sea_fennimore', 'The car is back in its hand and nobody in Fremont noticed. Well, everybody noticed. Nobody minded.']] }],
        },
    ],
};
