// Miami's missions for the Content pack (round 31): the source of missions/miami.json. Plain data, checked by
// web/src/game/content/validate.js. Every place is a rule of missions/where.js (Miami's own kinds of district and its
// landmarks by name, as game/missions/data.js uses them), never a coordinate; the pay is a tier. The four are Miami's
// own (game/roster.js: 0 Mara, 1 Dez, 2 Lena, 3 Tomas). Original story and names, a side story next to "Last Light".
//
// "Blue Tarp": after every storm a roofing company with billboards on every highway, Sunbelt Shield, takes deposits
// from the old streets for roofs it never fixes, and bills the insurer for the same roofs, signed off by an adjuster
// who never climbs a ladder. This season its owner means to use the next storm itself: every roof it blows off is a
// claim, and he will be out on the water with the deposits before the rain stops.
const sc = (lines, at) => (at ? { type: 'scene', lines, at } : { type: 'scene', lines });

export default {
    format: 1,
    city: 'miami',
    cast: {
        cp_mi_aurelio: { name: 'Aurelio Fonseca', roster: 'pensioner_02', role: 'forty years a shrimp-boat captain, now he runs the storm kitchen at the pier', color: '#ffc837', bye: 'Black beans on the stove. Come by when it rains.' },
        cp_mi_castellanos: { name: 'Investigator Priya Castellanos', roster: 'police_05', role: 'insurance-fraud investigator for the state, two hurricane seasons behind on her files', color: '#00abeb', bye: 'Keep your receipts. Everybody in this state should keep their receipts.' },
        cp_mi_voss: { name: 'Calder Voss', roster: 'office_12', role: 'owns Sunbelt Shield Roofing: billboards on every highway, roofs on nobody\'s house', color: '#ff7a3d' },
        cp_mi_kettleman: { name: 'Rudy Kettleman', roster: 'builder_03', role: 'Voss\'s crew boss, who collects the deposits in person and in cash', color: '#9aa3ad' },
        cp_mi_tremblay: { name: 'Harlan Tremblay', roster: 'office_04', role: 'a claims adjuster for Gulfline Mutual who signs off roofs from the sidewalk', color: '#b0a0d0' },
        cp_mi_rita: { name: 'Rita Salgado-Moon', roster: 'jogger_03', role: 'runs the dawn sprints on the causeway before the joggers and the police get up', color: '#7fd07a', bye: 'Sunrise, same place. Bring tyres.' },
        cp_mi_yolanda: { name: 'Yolanda Crespo', roster: 'shop_03', role: 'runs the bakery window by the beach: coffee and croquetas from six in the morning', color: '#e8a060', bye: 'Take a pastelito for the road. Take two.' },
        cp_mi_nestor: { name: 'Nestor Albarran', roster: 'chef_01', role: 'the pastry chef who bakes for half the beach and is never once on time', color: '#d8c080' },
        cp_mi_fitz: { name: 'Fitzroy Allard', roster: 'street_07', role: 'sells bait off the docks in the morning and plans other people\'s jobs in the afternoon', color: '#c8a0e0', bye: 'Quiet hands, quiet money.' },
    },
    chains: [
        { id: 'cp_mi_story', title: 'Blue Tarp', blurb: 'Sunbelt Shield takes the deposits and never fixes the roof. This season its owner is waiting for the storm itself.', missions: ['cp_mi_tarp', 'cp_mi_shingles', 'cp_mi_adjuster', 'cp_mi_claims', 'cp_mi_bands'] },
    ],
    missions: [
        {
            id: 'cp_mi_tarp', name: 'Blue Tarp', kind: 'story', who: [0], giver: 'cp_mi_aurelio',
            at: { district: 'beach', pick: 1 },
            blurb: 'Half the old street behind the pier still sleeps under blue tarps from last season. They all paid Sunbelt Shield a deposit. Sunbelt\'s van is parked two streets inland right now.',
            ring: 'Mara, it is Aurelio. The roofing van is back on my street, taking deposits again from people who paid last year. Come and get a look in that van.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_mi_aurelio', 'Mrs Pineda paid them four thousand in October. Still a tarp. Now the same man is at her neighbour\'s door with the same clipboard.'], [0, 'Who keeps four thousand dollars of paper in a van?'], ['cp_mi_aurelio', 'A man who never stays long enough to unload it.'], [0, 'Then I will unload it for him.']]),
                { type: 'goto', at: { district: 'suburb', from: 'start', dist: [400, 800] }, text: 'Drive to the street where the roofing van is parked', car: true, r: 18, label: 'The roofing van', checkpoint: true },
                { type: 'steal', at: { from: 'prev', dist: [30, 90] }, car: 'van', paint: 0xf0f0ea, text: 'Take the white Sunbelt Shield van', label: 'The van', checkpoint: true },
                sc([['cp_mi_kettleman', 'Hey! That is a company vehicle! Get out of my van!'], [0, 'Funny. That is what Mrs Pineda says about her roof.']]),
                { type: 'escape', dist: 320, chasers: 2, car: 'pickup', text: 'Lose Kettleman\'s crew trucks' },
                { type: 'deliver', at: { district: 'docks', pick: 1 }, what: 'car', leave: true, maxDamage: 1.6, text: 'Bring the van to Aurelio\'s cousin\'s shed on the docks', label: 'The shed', checkpoint: true },
            ],
            outro: [{ lines: [[0, 'Two hundred contracts in the back. Every one signed, every one paid, not one with a start date.'], ['cp_mi_aurelio', 'And no ladder. A roofing van with no ladder.'], [0, 'There is a pallet slip under the seat. A yard by the rail line.']] }],
        },
        {
            id: 'cp_mi_shingles', name: 'Shingle Yard', kind: 'story', who: [1], giver: 'cp_mi_aurelio',
            at: { district: 'docks', pick: 2 },
            blurb: 'Last year the churches collected shingles for the storm streets. They never arrived. Aurelio thinks they are stacked in Sunbelt\'s yard, and Dez has unloaded every kind of pallet there is.',
            ring: 'Dez, it is Aurelio. The relief shingles the churches bought last year. I think Voss is selling them back to the same streets. Can you go and read a pallet for me?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_mi_aurelio', 'Every bundle the churches bought was stamped in red. Relief, not for resale.'], [1, 'A stamp is easy to cover with a new wrapper. It is not easy to cover on the underside.'], ['cp_mi_aurelio', 'They have men in the yard at night.'], [1, 'So do the docks. I am still here.']]),
                { type: 'goto', at: { district: 'industry', from: 'start', dist: [300, 600] }, text: 'Get to Sunbelt\'s yard by the rail line', car: true, r: 20, label: 'Sunbelt\'s yard', checkpoint: true },
                { type: 'pickup', at: { from: 'prev', dist: [15, 40] }, item: 'gear', text: 'Cut a bundle off a pallet and carry it out', label: 'The pallets' },
                { type: 'kill', at: { from: 'prev', dist: [20, 40] }, n: 3, accuracy: 0.13, hp: 55, text: 'Kettleman\'s yard men: get through them', label: 'The yard men', checkpoint: true },
                { type: 'lose', stars: 1, why: 'A fight in a roofing yard', text: 'Lose the police' },
            ],
            outro: [{ lines: [[1, 'Red stamp on the underside of every one. And the delivery docket is signed by an insurance man.'], ['cp_mi_aurelio', 'Why would an insurance man sign for shingles?'], [1, 'Because the insurer paid for them too. Harlan Tremblay, Gulfline Mutual.']] }],
        },
        {
            id: 'cp_mi_adjuster', name: 'The Adjuster', kind: 'story', who: [2], giver: 'cp_mi_castellanos',
            at: { district: 'downtown', pick: 2 },
            blurb: 'Investigator Castellanos has read Aurelio\'s docket. She needs Voss and his adjuster in one picture, and the adjuster meets him on the pier every Friday with a folder.',
            ring: 'Ms Lena, this is Investigator Castellanos, state fraud. A man called Aurelio gave me your number and a shingle. I need a photograph from a long way off. Can you do that?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_mi_castellanos', 'Tremblay signs the roofs as repaired. Gulfline pays Voss. The homeowner pays Voss. The roof stays a tarp.'], [2, 'So he is paid twice for nothing.'], ['cp_mi_castellanos', 'Three times, if you count the shingles. They meet at the end of the pier with the fishermen.'], [2, 'Fishermen never look up. Good.']]),
                { type: 'photo', at: { landmark: 'pier' }, person: 'cp_mi_voss', person2: 'cp_mi_tremblay', range: 70, near: 11, text: 'Photograph Voss and Tremblay on the pier (do not get close)', label: 'The pier', checkpoint: true },
                sc([['cp_mi_tremblay', 'Somebody had a camera. Calder, somebody had a camera!']]),
                { type: 'chase', at: { from: 'prev', dist: [40, 90] }, car: 'saloon', paint: 0xc8c4b8, speed: 16, hp: 0.9, text: 'Tremblay is running with the folder: stop his car', label: 'Tremblay', checkpoint: true },
                { type: 'pickup', at: { same: 'prev' }, item: 'case', text: 'Take the folder off his passenger seat' },
                { type: 'lose', stars: 1, why: 'A car was run off the road by the beach', text: 'Lose the police' },
            ],
            outro: [{ lines: [['cp_mi_castellanos', 'Sixty-one claims, every one signed the same afternoon. He could not have climbed sixty-one roofs in a week.'], [2, 'He could not climb one.'], ['cp_mi_castellanos', 'The claim numbers all lead back to one office. I cannot get into it without a judge, and a judge wants more than a folder.']] }],
        },
        {
            id: 'cp_mi_claims', name: 'Claim Number', kind: 'story', who: [3], giver: 'cp_mi_castellanos',
            at: { district: 'midtown', pick: 1 },
            blurb: 'Sunbelt\'s claims office is a single floor downtown with one computer that matters. Tomas has walked into offices like it carrying a toolbox and walked out again unseen.',
            ring: 'Mr Tomas. Castellanos. There is a machine in Voss\'s office with every claim on it. I cannot ask you to get it. I can tell you the cleaners come at nine.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_mi_castellanos', 'I need the list of every claim Gulfline paid him, and every deposit he took on the same address.'], [3, 'Cleaners at nine. The cleaners never lock the back stairs.'], ['cp_mi_castellanos', 'I did not hear that.'], [3, 'I did not say it.']]),
                { type: 'enter', at: { district: 'downtown', from: 'start', dist: [150, 320] }, text: 'Get into Sunbelt\'s claims office by the back stairs', label: 'The claims office', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 6, secs: 16, text: 'Copy the claims and the deposits from Voss\'s machine', label: 'The machine' },
                { type: 'escape', dist: 180, text: 'Walk out with the cleaners' },
                { type: 'deliver', at: { landmark: 'pier' }, what: 'any', clean: true, r: 14, text: 'Take the copy to Castellanos at the pier', label: 'Castellanos', checkpoint: true },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [[3, 'There is a file called Next Season. A list of streets, all of them under tarps, and a claim form for each one, already filled in.'], ['cp_mi_castellanos', 'Filled in for what?'], [3, 'For the storm coming this weekend. He is waiting for the wind to blow the tarps off and bill it as his work. And there is a boat booked.']] }],
        },
        {
            id: 'cp_mi_bands', name: 'Outer Bands', kind: 'story', who: null, giver: 'cp_mi_castellanos',
            at: { district: 'beach', pick: 2 },
            blurb: 'The first bands of the storm are coming in off the water. Voss is driving the season\'s deposits to a boat on the docks. All four are needed.',
            ring: 'It is starting. Voss left his office ten minutes ago with two cases and a crew truck behind him. I have a warrant and nobody to serve it with. I need the four of you.',
            reward: { tier: 'finale' },
            steps: [
                sc([['cp_mi_castellanos', 'A grey SUV, heading for the docks. If he gets on that boat the deposits go to the islands.'], [0, 'Then he does not get to the docks.'], [2, 'Kettleman\'s crew will be in the truck behind him.'], [1, 'And the cases?'], [3, 'And his phone. Every claim for this weekend goes out from it at midnight.']]),
                { type: 'switch', to: 0, at: { same: 'start' }, text: 'Switch to Mara (hold Z): she drives', onStart: [['disaster', 'cloudburst']] },
                { type: 'chase', at: { from: 'start', dist: [200, 400] }, car: 'suv', paint: 0x6a6e72, speed: 17, hp: 0.9, text: 'Run Voss\'s SUV off the road in the rain', label: 'Voss', checkpoint: true },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [40, 70] }, text: 'Switch to Lena (hold Z): the crew truck has stopped' },
                { type: 'kill', at: { same: 'prev' }, n: 3, accuracy: 0.15, spread: 6, text: 'Stop Kettleman\'s crew', label: 'The crew', checkpoint: true },
                { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Switch to Dez (hold Z): the cases' },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Haul the deposit cases out of the SUV' },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Tomas (hold Z): the phone' },
                { type: 'hack', at: { same: 'prev' }, len: 5, secs: 16, text: 'Stop the weekend\'s claims going out from Voss\'s phone', label: 'The phone', checkpoint: true },
                sc([['cp_mi_voss', 'Two hundred families and an insurance company. Nobody gets hurt that was not going to get wet anyway. Take a case. Take the company.'], [1, 'Those families are sitting under plastic right now.'], ['cp_mi_voss', 'And somebody has to roof them. Why not you?']]),
                { type: 'choice', key: 'cp_mi_end', text: 'Choose', prompt: 'The deposits, the claims and Voss\'s phone. Castellanos is waiting at the pier; Voss is offering Sunbelt Shield.', options: [{ v: 'refund', label: 'Give it all to Investigator Castellanos' }, { v: 'roofs', label: 'Take the company and roof the streets' }] },
                { type: 'lose', stars: 2, why: 'A car chase through the storm', text: 'Lose the police in the rain' },
            ],
            outro: [
                { if: { cp_mi_end: 'refund' }, lines: [['cp_mi_castellanos', 'Every deposit is going back with a letter from the state. Gulfline wants its money too. They can stand in line.'], ['cp_mi_aurelio', 'Mrs Pineda says she will believe it when the cheque clears. Then she will cook for all of you.'], ['me', 'Tell her we like it spicy.']] },
                { if: { cp_mi_end: 'roofs' }, lines: [['cp_mi_aurelio', 'So now you own a roofing company.'], ['me', 'And this one has ladders. Mrs Pineda is first on Monday.']] },
            ],
        },
        // ---- races, odd jobs, a set-up and a side story
        {
            id: 'cp_mi_causeway', name: 'Causeway at Dawn', kind: 'race', who: null, giver: 'cp_mi_rita',
            at: { district: 'beach', pick: 3 },
            blurb: 'Rita runs a sprint over the water every morning at sunrise, before the joggers and the police are up. Three legs against the clock.',
            ring: 'Sun is up in twenty minutes. Three legs, the clock does the rest. Do not hit a pelican.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_mi_rita', 'Three legs, gates on the road. Salt on the tarmac by the water, so it slides.'], ['me', 'And the record?'], ['cp_mi_rita', 'A woman who used to drive a cab. She did it with the meter running.']]),
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 3, pace: 16, late: 'The sun came up before you did', text: 'Through the gates before the clock runs out', key: 'mi_causeway' },
            ],
            outro: [{ lines: [['cp_mi_rita', 'Not bad. The pelicans were impressed. Same time tomorrow?']] }],
        },
        {
            id: 'cp_mi_neonmile', name: 'Neon Mile', kind: 'race', who: null, giver: 'cp_mi_rita', needs: ['cp_mi_causeway'], hours: [20, 4],
            at: { district: 'downtown', pick: 3 },
            blurb: 'At night the same crowd races the lit-up streets downtown, two rivals and four legs, with the club lines cheering.',
            ring: 'You did the causeway. Now try it at night with company. Two cars, four legs, a lot of neon.',
            reward: { tier: 'medium' },
            steps: [
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 4, pace: 17, rivals: 2, late: 'The rivals were at the bar before you', text: 'Beat the rivals through downtown', key: 'mi_neon' },
            ],
            outro: [{ lines: [['cp_mi_rita', 'Those two have been winning since the clubs opened. Now they owe you a drink.']] }],
        },
        {
            id: 'cp_mi_seawall', name: 'Seawall Speed Trap', kind: 'job', who: null, giver: 'cp_mi_rita', needs: ['cp_mi_causeway'],
            at: { district: 'beach', pick: 4 },
            blurb: 'There is one straight on the beach road with nothing on it at this hour. Rita wants a number for the board.',
            ring: 'The beach road is empty. Hit one twenty on the straight and you go on the board.',
            reward: { tier: 'small' },
            steps: [
                { type: 'stunt', at: { district: 'beach', from: 'start', dist: [100, 300] }, speed: 120, r: 90, secs: 120, late: 'No number on the board today', text: 'Hit 120 km/h on the beach road', label: 'The straight' },
            ],
            outro: [{ lines: [['cp_mi_rita', 'On the board. Somebody will beat it by Sunday, they always do.']] }],
        },
        {
            id: 'cp_mi_croquetas', name: 'Late Batch', kind: 'job', who: null, giver: 'cp_mi_yolanda',
            at: { district: 'beach', pick: 5 },
            blurb: 'The morning rush starts in fifteen minutes, and Yolanda\'s pastry chef is stuck across town with a flat tyre and no ride.',
            ring: 'Ay, the line is already out the door and Nestor has a flat in the suburbs. Go and get him, please. Fast. I am out of pastelitos.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_mi_yolanda', 'Six in the morning and I have coffee and no pastry. That is not a bakery. That is a gas station.'], ['me', 'Where is he?'], ['cp_mi_yolanda', 'On the side of the road with the tyre and his rolling pin. You will see him waving.']]),
                { type: 'pickup', at: { district: 'suburb', from: 'start', dist: [300, 700] }, person: 'cp_mi_nestor', text: 'Pick up Nestor on the roadside', label: 'Nestor', checkpoint: true },
                { type: 'dash', at: { same: 'start' }, pace: 11, late: 'The line gave up and went to the gas station', text: 'Get him to the bakery before the line gives up', car: true, r: 14, label: 'The bakery' },
            ],
            outro: [{ lines: [['cp_mi_nestor', 'Guava and cheese in the oven in four minutes. Tell nobody I was late.'], ['cp_mi_yolanda', 'Everybody knows you were late. Take a croqueta, the two of you.']] }],
        },
        {
            id: 'cp_mi_washedup', name: 'Washed Up', kind: 'job', who: null, giver: 'cp_mi_aurelio',
            at: { district: 'beach', pick: 6 },
            blurb: 'A charter boat rolled in last night\'s squall and its tackle boxes washed up all along the beach. The captain is a friend of Aurelio\'s and the gear is his living.',
            ring: 'My friend Teo turned his boat over in the squall. He is fine, his tackle is all over the sand. Six boxes. Help an old man.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_mi_aurelio', 'Six boxes, green, with his name on the lids. The gulls are already opening them.'], ['me', 'What is in a tackle box that a gull wants?'], ['cp_mi_aurelio', 'Squid. Always the squid.']]),
                { type: 'hunt', at: { district: 'beach', from: 'start', dist: [100, 400] }, n: 6, r: 80, item: 'gear', text: 'Find the six tackle boxes along the beach', label: 'The tackle boxes', checkpoint: true },
                { type: 'goto', at: { same: 'start' }, text: 'Bring them back to Aurelio', r: 10, label: 'Aurelio' },
            ],
            outro: [{ lines: [['cp_mi_aurelio', 'All six. Teo will cry. He cries at everything, but this time it is for a reason.']] }],
        },
        {
            id: 'cp_mi_traps', name: 'Stone Crab Season', kind: 'side', who: null, giver: 'cp_mi_aurelio', needs: ['cp_mi_washedup'],
            at: { landmark: 'pier' },
            blurb: 'Somebody is pulling Aurelio\'s old crew\'s crab traps before dawn and selling the claws at the fish market. Aurelio wants the marked float that proves whose traps they are.',
            ring: 'Every season somebody thinks the traps belong to whoever gets there first. There is one float with my mark on it. Bring it in before they do.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_mi_aurelio', 'My float is orange with a black ring. Forty years I painted that ring.'], ['me', 'And the people pulling your traps?'], ['cp_mi_aurelio', 'They paint theirs white. They will not be out until the light. Go now.']]),
                { type: 'goto', at: { spot: 'boats', from: 'start', dist: [0, 60] }, text: 'Take a boat from the pier', boat: true, r: 60, checkpoint: true, label: 'Boats' },
                { type: 'pickup', at: { water: true, landmark: 'pier' }, item: 'parcel', text: 'Pull in the float with the black ring', label: 'The float' },
                { type: 'deliver', at: { district: 'docks', water: true }, what: 'boat', r: 30, text: 'Bring it round to the fish market quay', label: 'The quay' },
            ],
            outro: [{ lines: [['cp_mi_aurelio', 'Forty-one traps on this line, all mine, all marked. The fish market will not buy a claw from those boys again.'], ['me', 'You could have just told them.'], ['cp_mi_aurelio', 'I did. Forty years ago. They forget.']] }],
        },
        {
            id: 'cp_mi_platecar', name: 'Clean Plates', kind: 'setup', who: null, giver: 'cp_mi_fitz',
            at: { district: 'docks', pick: 3 },
            blurb: 'Fitzroy is planning something at a bank among the towers. He needs the alarm schedule off the side-door panel and a quiet grey car nobody has looked for.',
            ring: 'You want work? Two small things. Read a panel. Take a car. Nothing loud. If it gets loud, you never met me.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_mi_fitz', 'The panel by the bank\'s side door tells you when the alarm sleeps. Copy it, do not open it.'], ['me', 'And the car?'], ['cp_mi_fitz', 'Grey saloon, nobody\'s favourite colour. Then put it in a garage and walk away.']]),
                { type: 'goto', at: { crime: 'bank' }, text: 'Go to the bank\'s side door', r: 14, label: 'The bank', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 4, secs: 18, text: 'Copy the alarm schedule from the panel', label: 'The panel' },
                { type: 'escape', dist: 150, text: 'Walk away like a customer' },
                { type: 'steal', at: { from: 'prev', dist: [80, 200] }, car: 'saloon', paint: 0x7a7e82, text: 'Take the grey saloon', label: 'The grey saloon', checkpoint: true },
                { type: 'deliver', at: { spot: 'garages' }, what: 'car', leave: true, maxDamage: 1, text: 'Put it away in a garage without a scratch', label: 'The garage' },
            ],
            outro: [{ lines: [['cp_mi_fitz', 'Alarm sleeps at ten past four for nine minutes. Beautiful. Come back when I call.']] }],
        },
    ],
};
