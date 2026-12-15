// Los Angeles' missions for the Content pack (round 31): the source of missions/losangeles.json. Plain data, checked
// by web/src/game/content/validate.js. Every place is a rule of missions/where.js (a kind of district of
// data/cities/losangeles.js, a landmark by id, the map's own spots), never a coordinate; the pay is a tier. The four
// are Los Angeles' own (0 Sol, 1 Oso, 2 June, 3 Cal). Original story and names, alongside "The Gag".
//
// "Star Map": an open-top tour company drives past the stars' houses in the hills twelve times a day, and its guides
// write down more than the names: which gates have cameras, when the owners fly out, which club they park at. The
// valets on Cahuenga take the blame for every burglary, because the keys that open the houses were copied from the
// cars they parked. When the hot wind comes and the hills are cleared for fire, the tour company means to empty a
// whole street at once.
const sc = (lines, at) => (at ? { type: 'scene', lines, at } : { type: 'scene', lines });

export default {
    format: 1,
    city: 'losangeles',
    cast: {
        cp_la_perpetua: { name: 'Perpetua Llamas', roster: 'street_06', role: 'runs the valet stand outside the clubs on Cahuenga, and has lost three valets to the police this month', color: '#ffc837', bye: 'Keys on the board, tickets in the box. Go home.' },
        cp_la_vanterpool: { name: 'Chet Vanterpool', roster: 'office_02', role: 'owns Marquee Tours: open-top buses past the stars\' homes, twelve times a day', color: '#ff7a3d' },
        cp_la_harlowe: { name: 'Skip Harlowe', roster: 'shop_04', role: 'a Marquee tour guide with a microphone, a perfect memory and a notebook of gate codes', color: '#9aa3ad' },
        cp_la_penhallow: { name: 'Detective Graciela Penhallow', roster: 'police_02', role: 'Hollywood burglary; she has booked three valets this month and believes none of them did it', color: '#00abeb', bye: 'Lock your doors. I mean it, every one of them.' },
        cp_la_rafa: { name: 'Rafa Montiel', roster: 'biker_01', role: 'runs the canyon runs up the hill roads after midnight', color: '#7fd07a', bye: 'Next run when the fog lifts.' },
        cp_la_beaumont: { name: 'Beaumont Fiske', roster: 'nightlife_04', role: 'twenty years on a daytime soap and late for every single thing', color: '#e86aa0' },
        cp_la_dashiell: { name: 'Dashiell Okabe', roster: 'builder_05', role: 'a key grip who has just lost a truck door and six cases of lenses on the hill road', color: '#ff9a5a', bye: 'You ever want to work on a set, you call me.' },
        cp_la_anatole: { name: 'Anatole Reyes-Whitfield', roster: 'street_13', role: 'a fixer who works out of a back booth at a Thai Town noodle shop', color: '#c8a0e0', bye: 'Noodles are on me. Nothing else is.' },
        cp_la_eusebio: { name: 'Don Eusebio Carrillo', roster: 'pensioner_07', role: 'eighty, founder of the oldest lowrider club in Boyle Heights', color: '#d04a6a', bye: 'Low and slow, mijo. Low and slow.' },
    },
    chains: [
        { id: 'cp_la_story', title: 'Star Map', blurb: 'The houses in the hills are being emptied one by one, and the valets on Cahuenga are being booked for it. The keys came from somewhere else.', missions: ['cp_la_valet', 'cp_la_busyard', 'cp_la_nightsky', 'cp_la_keyroom', 'cp_la_santaana'] },
    ],
    missions: [
        {
            id: 'cp_la_valet', name: 'Valet Stand', kind: 'story', who: [0], giver: 'cp_la_perpetua',
            at: { district: 'deco', pick: 1 },
            blurb: 'A man in a tour-company polo just drove a client\'s supercar off Perpetua\'s stand with a key that was not on her board. She has one valet left, and he is crying.',
            ring: 'Sol, it is Perpetua at the stand. Somebody just drove off in a white supercar with his own key. My key is on the board. Please, you drive faster than anyone I know.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_la_perpetua', 'Three of my guys booked this month for houses they never saw. Now a stranger drives off with a car I parked.'], [0, 'With a key.'], ['cp_la_perpetua', 'A copy. Mine is right here. He went east on Sunset with the top down.'], [0, 'Then he is easy to see.']]),
                { type: 'chase', at: { from: 'start', dist: [150, 350] }, car: 'super', paint: 0xf0f0ee, speed: 19, hp: 0.9, text: 'Catch the white supercar', label: 'The supercar', checkpoint: true },
                { type: 'steal', at: { same: 'prev' }, car: 'super', paint: 0xf0f0ee, text: 'Take the supercar back', label: 'The supercar' },
                { type: 'deliver', at: { same: 'start' }, what: 'car', leave: true, maxDamage: 1.2, text: 'Bring it back to the stand without a mark on it', label: 'The valet stand', checkpoint: true },
            ],
            outro: [{ lines: [[0, 'Glovebox. A tour map of the stars\' homes, with three houses circled and numbers in pencil next to them.'], ['cp_la_perpetua', 'Gate codes.'], [0, 'Marquee Tours on the back. The open-top buses. They park in a yard by the studios.']] }],
        },
        {
            id: 'cp_la_busyard', name: 'Bus Yard', kind: 'story', who: [1], giver: 'cp_la_perpetua',
            at: { district: 'old', pick: 1 },
            blurb: 'Marquee Tours parks its buses in a yard by the sound stages, and every guide leaves a notebook in the glovebox at night. Oso can open a bus faster than its driver.',
            ring: 'Oso? Perpetua. You know the tour bus yard by the studios? The guides keep notebooks. I need one before my last valet goes to jail.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_la_perpetua', 'They keep the buses in a yard by the stages. A guard and a dog.'], [1, 'The dog I can talk to. Dogs like me.'], ['cp_la_perpetua', 'And the guard?'], [1, 'Guards like me less.']]),
                { type: 'goto', at: { district: 'industry', from: 'start', dist: [300, 700] }, text: 'Get to the Marquee bus yard', car: true, r: 20, label: 'The bus yard', checkpoint: true },
                { type: 'pickup', at: { from: 'prev', dist: [15, 40] }, item: 'bag', text: 'Take the guides\' notebooks out of the lead bus', label: 'The lead bus' },
                { type: 'kill', at: { from: 'prev', dist: [20, 40] }, n: 3, accuracy: 0.13, hp: 55, text: 'Vanterpool\'s yard men: get through them', label: 'The yard men', checkpoint: true },
                { type: 'lose', stars: 1, why: 'A fight in a bus yard', text: 'Lose the LAPD' },
            ],
            outro: [{ lines: [[1, 'Every house on the route. When the owners fly, which club they eat at, what car. And the name of the valet who parked it.'], ['cp_la_perpetua', 'So when the house is robbed, the police look at my guys.'], [1, 'Skip Harlowe wrote this one. He meets his boss at the Observatory every Thursday night.']] }],
        },
        {
            id: 'cp_la_nightsky', name: 'Night Sky', kind: 'story', who: [2], giver: 'cp_la_penhallow',
            at: { district: 'midtown', pick: 1 },
            blurb: 'Detective Penhallow does not believe the valets did it, but she needs a picture of the tour owner and his guide together. They meet at the Observatory, looking at the lights of the city.',
            ring: 'Ms Bak, Detective Penhallow, Hollywood. I drink at your bar sometimes. I need a long-range photograph at the Observatory tonight, and nobody gets hurt.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_la_penhallow', 'Three valets in my cells and I do not believe one of them. I need the man with the map.'], [2, 'I shot air pistol for my country at ten metres. A camera at seventy is a holiday.'], ['cp_la_penhallow', 'They will be on the terrace looking at the lights.'], [2, 'Then they will not be looking at me.']]),
                { type: 'photo', at: { landmark: 'city_la_observatory' }, person: 'cp_la_vanterpool', person2: 'cp_la_harlowe', range: 70, near: 11, text: 'Photograph Vanterpool and Harlowe at the Observatory (do not get close)', label: 'The Observatory', checkpoint: true },
                sc([['cp_la_harlowe', 'Chet, there was a flash in the trees. I am taking the book and going.']]),
                { type: 'chase', at: { from: 'prev', dist: [40, 90] }, car: 'hatch', paint: 0xd8c040, speed: 16, hp: 0.9, text: 'Harlowe is running down the hill: stop his car', label: 'Harlowe', checkpoint: true },
                { type: 'pickup', at: { same: 'prev' }, item: 'case', text: 'Take his notebook case' },
                { type: 'lose', stars: 1, why: 'A car was run off the road in the park', text: 'Lose the LAPD' },
            ],
            outro: [{ lines: [['cp_la_penhallow', 'That is the owner of the tour company. That is a guide handing him a notebook. That is enough to let my valets go.'], [2, 'And to arrest him?'], ['cp_la_penhallow', 'Not yet. The keys. I need to know how a tour company has keys to the cars.']] }],
        },
        {
            id: 'cp_la_keyroom', name: 'Every Key in Hollywood', kind: 'story', who: [3], giver: 'cp_la_penhallow',
            at: { district: 'deco', pick: 2 },
            blurb: 'Marquee Tours has a key-cutting machine in its back office in Hollywood, and a log of every key it ever made. Cal has held every one of those keys at a valet stand. Now he wants the log.',
            ring: 'Mr Ashworth. Penhallow. Your friends at the stand say you have very good hands. I cannot ask you to get into the tour office. I can tell you the night cleaner leaves at eleven.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_la_penhallow', 'Their key machine keeps a log: every code, every car, every date.'], [3, 'I have played Burglar No. 2 three times. This is the first time with a script that makes sense.'], ['cp_la_penhallow', 'This is not a pilot, Mr Ashworth.'], [3, 'Everything in this town is a pilot.']]),
                { type: 'enter', at: { district: 'deco', from: 'start', dist: [150, 320] }, text: 'Get into Marquee\'s back office after the cleaner leaves', label: 'The tour office', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 6, secs: 16, text: 'Copy the key machine\'s log', label: 'The key machine' },
                { type: 'escape', dist: 180, text: 'Walk out like a man going to an audition' },
                { type: 'deliver', at: { landmark: 'city_la_chinese' }, what: 'any', clean: true, r: 16, text: 'Take the log to Penhallow outside the Chinese Theatre', label: 'Penhallow', checkpoint: true },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [['cp_la_penhallow', 'Four hundred keys cut from cars parked on Cahuenga. Every one a house in the hills.'], [3, 'And a plan for Saturday. The wind is coming. When the hills are cleared for fire, the whole of one street will be empty.'], ['cp_la_penhallow', 'And he will be there with a moving truck.']] }],
        },
        {
            id: 'cp_la_santaana', name: 'Santa Ana', kind: 'story', who: null, giver: 'cp_la_penhallow',
            at: { district: 'villas', pick: 2 },
            blurb: 'The hot wind is blowing off the desert, the hills are being cleared, and a Marquee moving truck is coming down the canyon full of other people\'s lives. All four are needed.',
            ring: 'The wind is up and the hills are empty. A moving truck is coming down with Vanterpool\'s men behind it. I have a warrant and one car. I need all four of you.',
            reward: { tier: 'finale' },
            steps: [
                sc([['cp_la_penhallow', 'A white moving truck with the Marquee star on it. If it gets to the freeway, it all goes to a warehouse I will never find.'], [0, 'Then it does not get to the freeway.'], [2, 'His men will be in the car behind it.'], [1, 'And whatever is in the back?'], [3, 'And the tour buses. Their trackers say where every crew is tonight.']]),
                { type: 'switch', to: 0, at: { same: 'start' }, text: 'Switch to Sol (hold Z): she drives', onStart: [['disaster', 'hotwind']] },
                { type: 'chase', at: { from: 'start', dist: [200, 400] }, car: 'boxtruck', paint: 0xf0f0ea, speed: 15, hp: 0.9, text: 'Stop the moving truck in the wind', label: 'The moving truck', checkpoint: true },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [40, 70] }, text: 'Switch to June (hold Z): Vanterpool\'s men are getting out' },
                { type: 'kill', at: { same: 'prev' }, n: 3, accuracy: 0.15, spread: 6, text: 'Stop Vanterpool\'s men', label: 'Vanterpool\'s men', checkpoint: true },
                { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Switch to Oso (hold Z): the truck' },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Get the stolen cases off the back of the truck' },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Cal (hold Z): the trackers' },
                { type: 'hack', at: { same: 'prev' }, len: 5, secs: 16, text: 'Send the buses\' tracker map to every police car in Hollywood', label: 'The trackers', checkpoint: true },
                sc([['cp_la_vanterpool', 'Twelve buses, forty guides and a map of every rich house in town. You four could run it better than I ever did.'], [3, 'You put three valets in jail for you.'], ['cp_la_vanterpool', 'And you can get them out. Or you can have the map. It is the best tour in Los Angeles.']]),
                { type: 'choice', key: 'cp_la_end', text: 'Choose', prompt: 'The truck, the key log and the tour map. Penhallow is waiting with a warrant; Vanterpool is offering Marquee Tours.', options: [{ v: 'owners', label: 'Give it all to Detective Penhallow' }, { v: 'tours', label: 'Take Marquee Tours and the map' }] },
                { type: 'lose', stars: 2, why: 'A truck was run off the road in the hills', text: 'Lose the LAPD in the wind' },
            ],
            outro: [
                { if: { cp_la_end: 'owners' }, lines: [['cp_la_penhallow', 'Three valets out by lunch, and a tour owner in for a very long time. The owners want to thank you. I said you do not like to be photographed.'], ['cp_la_perpetua', 'My guys are back on the stand. They are parking very carefully.'], ['me', 'Tell them to keep the keys on the board.']] },
                { if: { cp_la_end: 'tours' }, lines: [['cp_la_perpetua', 'So you run the star tours now.'], ['me', 'Twelve buses, forty guides, and every gate code in the hills. We only tell the stories.'], ['cp_la_perpetua', 'Sure you do.']] },
            ],
        },
        // ---- races, odd jobs, a set-up and a side story
        {
            id: 'cp_la_canyon', name: 'Canyon Run', kind: 'race', who: null, giver: 'cp_la_rafa',
            at: { district: 'villas', pick: 3 },
            blurb: 'After midnight Rafa\'s crowd runs the hill roads above Hollywood, three legs against the clock, with the whole city lit up below.',
            ring: 'Fog is off the hills. Three legs, the clock does the rest. Watch the coyotes, they do not look both ways.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_la_rafa', 'Three legs, gates on the road. Hairpins at the top, and no guard rail where you want one.'], ['me', 'And the record?'], ['cp_la_rafa', 'A stunt driver. She did the last bend in reverse for a camera that was not there.']]),
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 3, pace: 15, late: 'The fog came back before you did', text: 'Through the gates before the clock runs out', key: 'la_canyon' },
            ],
            outro: [{ lines: [['cp_la_rafa', 'Not bad. The coyotes were impressed. I could tell.']] }],
        },
        {
            id: 'cp_la_sixthst', name: 'Sixth Street Lights', kind: 'race', who: null, giver: 'cp_la_rafa', needs: ['cp_la_canyon'], hours: [21, 4],
            at: { district: 'midtown', pick: 2 },
            blurb: 'Under the neon of Koreatown, two of Rafa\'s regulars race four legs through the late-night traffic of barbecue and karaoke.',
            ring: 'You did the canyon. Now the flat, at night, with company. Two cars, four legs, a lot of neon.',
            reward: { tier: 'medium' },
            steps: [
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 4, pace: 17, rivals: 2, late: 'The rivals were at the barbecue before you', text: 'Beat the rivals through Koreatown', key: 'la_sixth' },
            ],
            outro: [{ lines: [['cp_la_rafa', 'Those two have been winning since the bars opened. Now they are buying the soju.']] }],
        },
        {
            id: 'cp_la_boulevard', name: 'Boulevard After Hours', kind: 'job', who: null, giver: 'cp_la_rafa', needs: ['cp_la_canyon'],
            at: { district: 'deco', pick: 3 },
            blurb: 'At five in the morning the boulevard with the stars in the pavement is empty for about a minute. Rafa wants a number on the board.',
            ring: 'The boulevard is empty. One ten past the theatres and you go on the board. Before the street sweepers.',
            reward: { tier: 'small' },
            steps: [
                { type: 'stunt', at: { landmark: 'city_la_boulevard' }, speed: 110, r: 90, secs: 120, late: 'The street sweepers came out', text: 'Hit 110 km/h on the boulevard', label: 'The boulevard' },
            ],
            outro: [{ lines: [['cp_la_rafa', 'On the board. Not a star in the pavement, but on the board.']] }],
        },
        {
            id: 'cp_la_lenses', name: 'Lens Cases', kind: 'job', who: null, giver: 'cp_la_dashiell',
            at: { landmark: 'city_la_observatory' },
            blurb: 'A grip truck took the hairpin below the Observatory too fast, its door flew open, and six cases of rented lenses went down the hill.',
            ring: 'I lost a truck door and six lens cases on the hill road. Rented. Each one costs more than my apartment. Help me before the hikers find them.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_la_dashiell', 'Six black cases, rental stickers on every one. The truck door is somewhere too, but I do not care about the door.'], ['me', 'How far did they go?'], ['cp_la_dashiell', 'Down. Everything in this town goes down eventually.']]),
                { type: 'hunt', at: { from: 'start', dist: [50, 250] }, n: 6, r: 80, item: 'case', text: 'Find the six lens cases on the hill road', label: 'The lens cases', checkpoint: true },
                { type: 'goto', at: { same: 'start' }, text: 'Bring them back to Dashiell\'s truck', r: 10, label: 'Dashiell' },
            ],
            outro: [{ lines: [['cp_la_dashiell', 'All six, not a scratch on the glass. If the producer asks, this never happened.']] }],
        },
        {
            id: 'cp_la_tableread', name: 'Table Read', kind: 'job', who: null, giver: 'cp_la_beaumont',
            at: { district: 'villas', pick: 4 },
            blurb: 'Beaumont Fiske has a radio interview at the round tower in nine minutes, a car that will not start, and twenty years of being late behind him.',
            ring: 'Darling, it is Beaumont Fiske. Yes, that one. My car is dead, my interview is at the round tower in nine minutes, and my agent has stopped answering. Save me.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_la_beaumont', 'Twenty years I have played a surgeon on daytime television. I have never once been on time for anything.'], ['me', 'Where are you?'], ['cp_la_beaumont', 'At the gate in a cream suit. You cannot miss me. Nobody ever has.']]),
                { type: 'pickup', at: { district: 'villas', from: 'start', dist: [300, 700] }, person: 'cp_la_beaumont', text: 'Pick up Beaumont at his gate', label: 'Beaumont', checkpoint: true },
                { type: 'dash', at: { landmark: 'city_la_capitol' }, pace: 11, late: 'The station played a record instead', text: 'Get him to the round tower before he is on air', car: true, r: 20, label: 'The round tower' },
            ],
            outro: [{ lines: [['cp_la_beaumont', 'Thirty seconds to air. Darling, you are a star. A small one, but a star.']] }],
        },
        {
            id: 'cp_la_sixtyfour', name: 'Low and Slow', kind: 'side', who: null, giver: 'cp_la_eusebio',
            at: { district: 'blocks', pick: 1 },
            blurb: 'Don Eusebio\'s candy-red saloon has rolled in every Sunday cruise on Whittier for fifty years. Last night somebody took it from his driveway, and the club knows exactly which yard it went to.',
            ring: 'Mijo, they took my car. Fifty years and nobody touched it. It is in a yard by the rail line. Bring her home. Gently.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_la_eusebio', 'Candy red, gold leaf on the doors, my wife\'s name on the dash. She drove it to our wedding.'], ['me', 'Where is it?'], ['cp_la_eusebio', 'In a chop yard by the rail line, waiting to be cut. Bring her back low and slow. Not a scratch.']]),
                { type: 'goto', at: { district: 'blocks', from: 'start', dist: [700, 1500] }, text: 'Get to the yard by the rail line', car: true, r: 20, label: 'The chop yard', checkpoint: true },
                { type: 'steal', at: { from: 'prev', dist: [20, 60] }, car: 'saloon', paint: 0x9a1020, text: 'Take Don Eusebio\'s candy-red saloon', label: 'The candy-red saloon', checkpoint: true },
                { type: 'escape', dist: 280, chasers: 2, car: 'pickup', text: 'Lose the chop-yard crew' },
                { type: 'deliver', at: { same: 'start' }, what: 'car', leave: true, maxDamage: 1.2, text: 'Bring her home without a scratch', label: 'Don Eusebio' },
            ],
            outro: [{ lines: [['cp_la_eusebio', 'Not a scratch. Sunday you ride in the back seat, at the front of the cruise.'], ['me', 'Low and slow?'], ['cp_la_eusebio', 'There is no other way.']] }],
        },
        {
            id: 'cp_la_premiere', name: 'Premiere Night', kind: 'setup', who: null, giver: 'cp_la_anatole',
            at: { district: 'old', pick: 2 },
            blurb: 'Anatole is planning something around a premiere on the boulevard. He wants the jewellery loan schedule off the security trailer\'s screen, and a black muscle car with no history.',
            ring: 'Two small things. A screen behind a theatre, and a car with a big engine and no past. Nothing loud.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_la_anatole', 'For a premiere the jewellers lend the stars their stones. The security trailer has the schedule on a screen.'], ['me', 'And the car?'], ['cp_la_anatole', 'Black muscle car. In this town it is the most normal thing there is.']]),
                { type: 'goto', at: { landmark: 'city_la_chinese' }, text: 'Go round the back of the theatre to the security trailer', r: 18, label: 'The theatre', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 4, secs: 18, text: 'Copy the jewellery loan schedule', label: 'The trailer' },
                { type: 'escape', dist: 150, text: 'Walk off like a tourist looking for a star' },
                { type: 'steal', at: { from: 'prev', dist: [80, 200] }, car: 'muscle', paint: 0x15161a, text: 'Take the black muscle car', label: 'The muscle car', checkpoint: true },
                { type: 'deliver', at: { spot: 'garages' }, what: 'car', leave: true, maxDamage: 1, text: 'Put it in a garage without a scratch', label: 'The garage' },
            ],
            outro: [{ lines: [['cp_la_anatole', 'The stones go back in the van at a quarter to one. Everybody is at the party. I will call you.']] }],
        },
    ],
};
