// Atlanta's missions for the Content pack (round 31): the source of missions/atlanta.json. Plain data, checked by
// web/src/game/content/validate.js. Every place is a rule of missions/where.js (a kind of district of
// data/cities/atlanta.js, a landmark by id, the map's own spots), never a coordinate; the pay is a tier. The four are
// Atlanta's own (0 Dee, 1 Amos, 2 Faye, 3 Zay). Original story and names, alongside "Second Unit".
//
// "Master Tapes": Opaline Starks sang gospel and soul on Auburn Avenue and recorded one session in 1978 that nobody
// ever heard; the reels were in her church's archive until the archive "flooded" the next spring. Forty-odd years
// later Lot 114 turns up in a Buckhead auction catalogue: the lost Starks session. A record dealer stole the reels in
// 1979, and a collector who knows it is buying them, quietly, before the family can say a word.
const sc = (lines, at) => (at ? { type: 'scene', lines, at } : { type: 'scene', lines });

export default {
    format: 1,
    city: 'atlanta',
    cast: {
        cp_at_lavinia: { name: 'Lavinia Starks-Holloway', roster: 'pensioner_04', role: 'Opaline Starks\'s niece, who still sings alto in the Auburn Avenue choir her aunt started', color: '#ffc837', bye: 'Come Sunday. Second row. We save seats for friends.' },
        cp_at_ashcombe: { name: 'Sterling Ashcombe', roster: 'office_03', role: 'a Buckhead collector with a climate-controlled vault and no questions', color: '#ff7a3d' },
        cp_at_prentiss: { name: 'Duval Prentiss', roster: 'street_09', role: 'sells records in Little Five Points by day and other people\'s things after closing', color: '#9aa3ad' },
        cp_at_lyle: { name: 'Sergeant Odessa Lyle', roster: 'police_07', role: 'property crimes, Atlanta police; plays bass in a church band on Sundays', color: '#00abeb', bye: 'Stay out of the rain. And out of my reports.' },
        cp_at_dorian: { name: 'Dorian Peebles', roster: 'biker_03', role: 'runs the Friday-night runs round the city and the drags out past the airport', color: '#7fd07a', bye: 'Next Friday. Bring something with air conditioning.' },
        cp_at_marmalade: { name: 'Tobias Quarterman', roster: 'nightlife_03', role: 'DJ Marmalade: a Saturday residency on a rooftop and no car of his own', color: '#e86aa0' },
        cp_at_cordelia: { name: 'Cordelia Mabry', roster: 'farmer_02', role: 'drives a truck of peaches up from south Georgia twice a week', color: '#ff9a5a', bye: 'Take a bag. They are better than the ones in the store, and you know it.' },
        cp_at_coleman: { name: 'Coleman Thibodeaux', roster: 'street_12', role: 'parks cars at the stadium on game days and plans other people\'s jobs on the others', color: '#c8a0e0', bye: 'You never parked here.' },
    },
    chains: [
        { id: 'cp_at_story', title: 'Master Tapes', blurb: 'Opaline Starks\'s lost session is Lot 114 in a Buckhead catalogue. Her family never sold it. Somebody stole it in 1979.', missions: ['cp_at_preview', 'cp_at_crate', 'cp_at_handoff', 'cp_at_provenance', 'cp_at_downpour'] },
    ],
    missions: [
        {
            id: 'cp_at_preview', name: 'Auction Preview', kind: 'story', who: [0], giver: 'cp_at_lavinia',
            at: { district: 'old', pick: 1 },
            blurb: 'Lavinia found her aunt\'s lost session in an auction catalogue, Lot 114, preview this afternoon in Buckhead. She does not drive on the interstate, and the preview closes at four.',
            ring: 'Ms Whitlow? Lavinia Starks-Holloway. My aunt\'s tapes are in a catalogue in Buckhead, and the preview closes at four. Could you drive an old woman up Peachtree in a hurry?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_at_lavinia', 'Aunt Opaline cut one session in 1978. The church kept the reels. The archive flooded the next spring, they told us, and that was that.'], [0, 'And now they are in a catalogue.'], ['cp_at_lavinia', 'With a photograph of the box. In her handwriting, sky-blue ink. She wrote everything in sky blue.'], [0, 'Hold on to something.']]),
                { type: 'pickup', at: { district: 'old', from: 'start', dist: [150, 400] }, person: 'cp_at_lavinia', text: 'Pick up Lavinia outside the church', label: 'Lavinia', checkpoint: true },
                { type: 'dash', at: { district: 'towers', from: 'start', dist: [900, 1800], or: { district: 'midtown', from: 'start', dist: [900, 1800] } }, pace: 12, late: 'The preview closed', text: 'Get her up Peachtree to the auction preview before it closes', car: true, r: 18, label: 'The auction house', checkpoint: true },
                sc([['cp_at_lavinia', 'They say Lot 114 is withdrawn. Sold privately this morning. They will not tell me to whom.'], [0, 'There is a crate going into a truck round the back. With 114 on the side.']]),
            ],
            outro: [{ lines: [[0, 'The truck said Howell Yards on the bill of lading. Freight, out of state, tonight.'], ['cp_at_lavinia', 'They are sending her away on a train.'], [0, 'Not if somebody who knows freight gets there first. I know a man who threw bags for twenty-two years.']] }],
        },
        {
            id: 'cp_at_crate', name: 'Crate 114', kind: 'story', who: [1], giver: 'cp_at_lavinia',
            at: { district: 'blocks', pick: 1 },
            blurb: 'Crate 114 is at the rail yards waiting for tonight\'s freight. Amos spent twenty-two years loading things that were not his to open. Tonight he means to open one.',
            ring: 'Mr Greer, Lavinia Starks-Holloway. Dee says you know how freight moves. My aunt\'s voice is in a crate in Howell Yards and it leaves tonight.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_at_lavinia', 'A wooden crate, about so big, 114 stencilled on the side.'], [1, 'Freight sits on the dock an hour before it loads. Nobody watches a crate for an hour.'], ['cp_at_lavinia', 'Somebody might.'], [1, 'Then I will talk to them.']]),
                { type: 'goto', at: { district: 'industry', from: 'start', dist: [300, 700] }, text: 'Get to the freight dock at the rail yards', car: true, r: 20, label: 'The rail yards', checkpoint: true },
                { type: 'pickup', at: { from: 'prev', dist: [15, 40] }, item: 'gear', text: 'Get Crate 114 off the dock', label: 'Crate 114' },
                { type: 'kill', at: { from: 'prev', dist: [20, 40] }, n: 3, accuracy: 0.13, hp: 55, text: 'Prentiss\'s men were minding it: get through them', label: 'Prentiss\'s men', checkpoint: true },
                { type: 'lose', stars: 1, why: 'A fight at the rail yards', text: 'Lose the police' },
            ],
            outro: [{ lines: [[1, 'The boxes are in it. Her handwriting on the spines. The boxes are empty.'], ['cp_at_lavinia', 'Empty?'], [1, 'The crate was for the auction house. The reels never left the man who stole them. There is a record-shop sticker inside the lid. Little Five Points.']] }],
        },
        {
            id: 'cp_at_handoff', name: 'The Handoff', kind: 'story', who: [2], giver: 'cp_at_lyle',
            at: { district: 'old', pick: 2 },
            blurb: 'Sergeant Lyle has heard about the crate. Duval Prentiss is handing the reels to his buyer at a gala at the Fox tonight, and she needs a picture of the two of them before anyone calls it a gift.',
            ring: 'Ms Ashby, Sergeant Lyle, property crimes. Lavinia sings in my church. I need a photograph of a dealer and a collector at the Fox tonight, from far away, and nobody hurt.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_at_lyle', 'Prentiss sells used records. Forty years ago his daddy sold used records too, and cleaned out every church archive on the Avenue.'], [2, 'And the buyer?'], ['cp_at_lyle', 'Sterling Ashcombe. He owns more Atlanta music than Atlanta does.'], [2, 'I shot pecans off fence rails at two hundred yards. A man in a tuxedo is bigger.']]),
                { type: 'photo', at: { landmark: 'city_atl_fox' }, person: 'cp_at_ashcombe', person2: 'cp_at_prentiss', range: 70, near: 11, text: 'Photograph Ashcombe and Prentiss outside the Fox (do not get close)', label: 'The Fox', checkpoint: true },
                sc([['cp_at_prentiss', 'Somebody is taking pictures. I am out of here, Sterling. You have the rest Friday.']]),
                { type: 'chase', at: { from: 'prev', dist: [40, 90] }, car: 'hatch', paint: 0x8a3a2a, speed: 16, hp: 0.9, text: 'Prentiss is running: stop his car', label: 'Prentiss', checkpoint: true },
                { type: 'pickup', at: { same: 'prev' }, item: 'case', text: 'Take the reel case off his back seat' },
                { type: 'lose', stars: 1, why: 'A car was run off Peachtree', text: 'Lose the police' },
            ],
            outro: [{ lines: [[2, 'One reel. Sky-blue ink on the label. Take Seven, she wrote, the good one.'], ['cp_at_lyle', 'And the other eleven?'], [2, 'He said Friday. Ashcombe has the rest already.']] }],
        },
        {
            id: 'cp_at_provenance', name: 'Provenance', kind: 'story', who: [3], giver: 'cp_at_lyle',
            at: { district: 'midtown', pick: 1 },
            blurb: 'A judge will not take a reel from a stranger. She will take the auction house\'s own files showing who sold Lot 114 and who bought it. Zay wired the sound in that building last spring.',
            ring: 'Mr Tolliver. Lyle. The auction house files say who consigned Lot 114. I cannot ask you to get them. I can tell you somebody wired their sound system and still has the code.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_at_lyle', 'Consignment, payment, the provenance letter he faked. All on their office machine.'], [3, 'I put the speakers in the ceiling. Every speaker has a cable, every cable goes to the office.'], ['cp_at_lyle', 'I did not hear that.'], [3, 'You will hear it on Sunday. I am doing the sound for your church too.']]),
                { type: 'enter', at: { district: 'towers', from: 'start', dist: [300, 700], or: { district: 'midtown', from: 'start', dist: [300, 700] } }, text: 'Get into the auction house through the service door', label: 'The auction house', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 6, secs: 16, text: 'Copy the consignment files for Lot 114', label: 'The office machine' },
                { type: 'escape', dist: 180, text: 'Walk out like the sound man' },
                { type: 'deliver', at: { landmark: 'city_atl_marta' }, what: 'any', clean: true, r: 16, text: 'Take the files to Lyle at the MARTA station', label: 'Sergeant Lyle', checkpoint: true },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [['cp_at_lyle', 'Consigned by D. Prentiss, sold to S. Ashcombe, with a letter from a church that never wrote it.'], [3, 'And a cargo booking. Friday, the airport, a private freighter. To a buyer in Zurich.'], ['cp_at_lyle', 'Friday there is a storm coming. Every flight in the South will be late. His will not be.']] }],
        },
        {
            id: 'cp_at_downpour', name: 'Downpour', kind: 'story', who: null, giver: 'cp_at_lyle',
            at: { district: 'old', pick: 3 },
            blurb: 'A summer storm is breaking over the city and Ashcombe is driving the reels to a cargo plane at the airport. All four are needed.',
            ring: 'It is pouring and Ashcombe is moving. A silver SUV out of Buckhead with the reels and Prentiss\'s men behind. I have a warrant and a church to answer to. I need all four of you.',
            reward: { tier: 'finale' },
            steps: [
                sc([['cp_at_lyle', 'Silver SUV, heading south for the airport. If the reels get on that freighter, they are gone for good.'], [0, 'Then they do not get to the airport.'], [2, 'Prentiss\'s men will be in the car behind.'], [1, 'And the reels?'], [3, 'And the cargo booking. I can make a plane forget it was ever loaded.']]),
                { type: 'switch', to: 0, at: { same: 'start' }, text: 'Switch to Dee (hold Z): she drives', onStart: [['disaster', 'cloudburst']] },
                { type: 'chase', at: { from: 'start', dist: [200, 400] }, car: 'suv', paint: 0xb8bcc2, speed: 17, hp: 0.9, text: 'Run Ashcombe\'s SUV off the road in the rain', label: 'Ashcombe', checkpoint: true },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [40, 70] }, text: 'Switch to Faye (hold Z): Prentiss\'s men are getting out' },
                { type: 'kill', at: { same: 'prev' }, n: 3, accuracy: 0.15, spread: 6, text: 'Stop Prentiss\'s men', label: 'Prentiss\'s men', checkpoint: true },
                { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Switch to Amos (hold Z): the reels' },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Carry the reel cases out of the SUV before the water gets in' },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Zay (hold Z): the cargo booking' },
                { type: 'hack', at: { same: 'prev' }, len: 5, secs: 16, text: 'Cancel Ashcombe\'s cargo booking from his phone', label: 'The booking', checkpoint: true },
                sc([['cp_at_ashcombe', 'Twelve reels nobody has played in forty years. I would have kept them safe. So keep them. Press the record. You will make more than the church ever could.'], [2, 'She sang it for the church.'], ['cp_at_ashcombe', 'She sang it for whoever was listening. Now that is you.']]),
                { type: 'choice', key: 'cp_at_end', text: 'Choose', prompt: 'Twelve reels and the auction files. Lyle is waiting with a warrant; Ashcombe says to press the record yourselves.', options: [{ v: 'church', label: 'Give the reels to Lavinia and the files to Lyle' }, { v: 'record', label: 'Keep the reels and press the record' }] },
                { type: 'lose', stars: 2, why: 'A car chase in the storm', text: 'Lose the police in the rain' },
            ],
            outro: [
                { if: { cp_at_end: 'church' }, lines: [['cp_at_lavinia', 'We played Take Seven in the church on Sunday. The whole Avenue came. Half of them were crying, and the other half were singing.'], ['cp_at_lyle', 'Ashcombe has a court date. Prentiss has a lawyer, which is not the same as a defence.'], ['me', 'Save us four seats.']] },
                { if: { cp_at_end: 'record' }, lines: [['cp_at_lavinia', 'So you are pressing it.'], ['me', 'Her name on the front, the church on every cheque. And a fair bit for the four of us.'], ['cp_at_lavinia', 'She always did say she should have been paid properly.']] },
            ],
        },
        // ---- races, odd jobs, a set-up and a side story
        {
            id: 'cp_at_peachtree', name: 'Friday on Peachtree', kind: 'race', who: null, giver: 'cp_at_dorian',
            at: { district: 'midtown', pick: 2 },
            blurb: 'Dorian\'s crowd runs the city on Friday nights when the traffic finally lets go. Three legs against the clock, under the trees.',
            ring: 'Traffic just let go of Peachtree. Three legs, the clock does the rest. Mind the potholes, they have names.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_at_dorian', 'Three legs, gates on the road. There are seventy streets called Peachtree in this city. Follow the gates, not the signs.'], ['me', 'And the record?'], ['cp_at_dorian', 'A woman who used to drive picture cars. She did it backwards once, for a bet.']]),
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 3, pace: 17, late: 'Traffic caught you again', text: 'Through the gates before the clock runs out', key: 'at_peachtree' },
            ],
            outro: [{ lines: [['cp_at_dorian', 'Not bad for a Friday. You ever think about doing this in daylight? No? Smart.']] }],
        },
        {
            id: 'cp_at_connector', name: 'Connector at Midnight', kind: 'race', who: null, giver: 'cp_at_dorian', needs: ['cp_at_peachtree'], hours: [22, 4],
            at: { district: 'towers', pick: 2 },
            blurb: 'At midnight the downtown roads are empty for once, and Dorian\'s two fastest want to see what you have. Four legs, two rivals.',
            ring: 'You did Peachtree. Now midnight downtown, with company. Two rivals, four legs.',
            reward: { tier: 'medium' },
            steps: [
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 4, pace: 18, rivals: 2, late: 'The rivals were at the Waffle stop before you', text: 'Beat the rivals through downtown', key: 'at_connector' },
            ],
            outro: [{ lines: [['cp_at_dorian', 'Those two have not lost since the Olympics. They used to be faster.']] }],
        },
        {
            id: 'cp_at_straight', name: 'Peachtree Straight', kind: 'job', who: null, giver: 'cp_at_dorian', needs: ['cp_at_peachtree'],
            at: { district: 'towers', pick: 3 },
            blurb: 'One straight stretch downtown, nobody on it at this hour. Dorian wants a number on the board.',
            ring: 'The straight is clear. One fifteen and you go on the board. Before the street sweepers, please.',
            reward: { tier: 'small' },
            steps: [
                { type: 'stunt', at: { district: 'towers', from: 'start', dist: [150, 400] }, speed: 115, r: 90, secs: 120, late: 'The street sweepers came out', text: 'Hit 115 km/h on the straight', label: 'The straight' },
            ],
            outro: [{ lines: [['cp_at_dorian', 'On the board. It is a whiteboard, but it is our whiteboard.']] }],
        },
        {
            id: 'cp_at_peaches', name: 'Peach Spill', kind: 'job', who: null, giver: 'cp_at_cordelia',
            at: { landmark: 'city_atl_beltline' },
            blurb: 'Cordelia\'s tailgate gave out by the BeltLine and her crates of peaches went everywhere. The joggers are eating the profits.',
            ring: 'Honey, my tailgate let go and there are peaches from here to the market. Six crates. Help me before the joggers eat every one.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_at_cordelia', 'Six crates, my name on the side. Picked yesterday. These are not your grocery-store peaches.'], ['me', 'How far did they go?'], ['cp_at_cordelia', 'Downhill. Peaches always go downhill.']]),
                { type: 'hunt', at: { from: 'start', dist: [50, 250] }, n: 6, r: 80, item: 'parcel', text: 'Find the six crates of peaches', label: 'The crates', checkpoint: true },
                { type: 'goto', at: { same: 'start' }, text: 'Bring them back to Cordelia\'s truck', r: 10, label: 'Cordelia' },
            ],
            outro: [{ lines: [['cp_at_cordelia', 'All six. Take a bag home. Do not put them in the fridge, I will know.']] }],
        },
        {
            id: 'cp_at_rooftop', name: 'Rooftop Set', kind: 'job', who: null, giver: 'cp_at_marmalade',
            at: { district: 'villas', pick: 1 },
            blurb: 'DJ Marmalade plays the rooftop at the old market at ten, his ride has cancelled, and his records weigh more than he does.',
            ring: 'Yo, it is Marmalade. My ride bailed, my set is at ten, and I have two crates of vinyl and no car. You drive? Please say you drive.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_at_marmalade', 'Twelve hundred people on a roof and no DJ. That is not a party, that is a fire drill.'], ['me', 'Where are you?'], ['cp_at_marmalade', 'On my porch with the crates. You will see the headphones.']]),
                { type: 'pickup', at: { district: 'villas', from: 'start', dist: [300, 700] }, person: 'cp_at_marmalade', text: 'Pick up Marmalade and his crates', label: 'Marmalade', checkpoint: true },
                { type: 'dash', at: { landmark: 'city_atl_pcm' }, pace: 11, late: 'The crowd went home', text: 'Get him to the rooftop at the market before ten', car: true, r: 22, label: 'The market' },
            ],
            outro: [{ lines: [['cp_at_marmalade', 'Four minutes to spare. First record is for you. It is a slow one, you have earned it.']] }],
        },
        {
            id: 'cp_at_smoker', name: 'Homecoming Sunday', kind: 'side', who: null, giver: 'cp_at_lavinia',
            at: { district: 'old', pick: 4 },
            blurb: 'The church\'s big smoker, the one on the trailer that has cooked every homecoming dinner for thirty years, has been hitched to a stranger\'s pickup and driven off.',
            ring: 'They took the smoker. Right off the lot, on its trailer, with the brisket still in it. Homecoming is Sunday. Can you get it back?',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_at_lavinia', 'A red pickup. They backed up, hitched it and drove off down the Avenue like it was theirs.'], ['me', 'Who steals a smoker?'], ['cp_at_lavinia', 'Somebody with a catering job on Saturday and no smoker.']]),
                { type: 'chase', at: { from: 'start', dist: [200, 400] }, car: 'pickup', paint: 0x8a1a1a, speed: 15, hp: 0.9, text: 'Catch the red pickup with the church smoker', label: 'The red pickup', checkpoint: true },
                { type: 'steal', at: { same: 'prev' }, car: 'pickup', paint: 0x8a1a1a, text: 'Take the pickup and the smoker', label: 'The pickup' },
                { type: 'deliver', at: { same: 'start' }, what: 'car', leave: true, maxDamage: 2, text: 'Bring the smoker back to the church lot', label: 'The church' },
            ],
            outro: [{ lines: [['cp_at_lavinia', 'Brisket is still warm. The Lord provides, and sometimes He sends a driver.'], ['me', 'Do I get a plate on Sunday?'], ['cp_at_lavinia', 'You get the end piece. That is the best piece. Do not tell the deacons.']] }],
        },
        {
            id: 'cp_at_gameday', name: 'Game Day Panel', kind: 'setup', who: null, giver: 'cp_at_coleman',
            at: { district: 'blocks', pick: 2 },
            blurb: 'Coleman parks cars at the stadium and watches the cash go out at the end of every game. He wants the camera schedule from the service door and a plain car nobody will look at twice.',
            ring: 'Two small jobs. A panel by the stadium\'s service door, and a car with no personality. Nothing loud.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_at_coleman', 'The panel by the service door says when the cameras rest. Copy it. Do not open it.'], ['me', 'And the car?'], ['cp_at_coleman', 'Beige saloon. The most forgettable thing on four wheels. Then into a garage.']]),
                { type: 'goto', at: { landmark: 'city_atl_stadium' }, text: 'Go round to the stadium\'s service door', r: 18, label: 'The stadium', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 4, secs: 18, text: 'Copy the camera schedule off the panel', label: 'The panel' },
                { type: 'escape', dist: 150, text: 'Walk off like a fan who lost his car' },
                { type: 'steal', at: { from: 'prev', dist: [80, 200] }, car: 'saloon', paint: 0xc8b898, text: 'Take the beige saloon', label: 'The beige saloon', checkpoint: true },
                { type: 'deliver', at: { spot: 'garages' }, what: 'car', leave: true, maxDamage: 1, text: 'Put it in a garage without a scratch', label: 'The garage' },
            ],
            outro: [{ lines: [['cp_at_coleman', 'Cameras rest for eight minutes after the fourth quarter. Everybody is watching the score. I will call you.']] }],
        },
    ],
};
