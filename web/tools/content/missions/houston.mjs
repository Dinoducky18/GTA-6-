// Houston's missions for the Content pack (round 31): the source of missions/houston.json. Plain data, checked by
// web/src/game/content/validate.js. Every place is a rule (a kind of district, a landmark by id, the map's own spots),
// never a coordinate; the pay is a tier. The four are the city's own (data/cities/houston.js cast: 0 Lulu, 1 Tad,
// 2 Laurel, 3 Bao). Original story and names; it sits beside the city's own story ("High Water") and does not repeat it.
//
// "Heat Dome": the hottest August anyone remembers, and the power keeps going out in the old wards and never in the
// towers. An East End ice-house owner starts counting the outages. The turn: a power trader, Garrick Holloman, is paying
// a plant crew to switch generators off on the hottest afternoons so the price of a megawatt climbs tenfold, and he
// sells the difference from a glass office by the Galleria. The end, on a night of rolling blackouts: the trading
// records go to a state grid examiner, or the four keep the trader's winnings.
const sc = (lines, at) => (at ? { type: 'scene', lines, at } : { type: 'scene', lines });

export default {
    format: 1,
    city: 'houston',
    cast: {
        cp_hou_ofelia: { name: 'Ofelia Zaragoza', roster: 'chef_03', role: 'runs the Navigation Ice House in the East End, the only bar in the ward with its own generator', color: '#ffc837', bye: 'Cold beer, cold towels. Come by when the lights go out.' },
        cp_hou_holloman: { name: 'Garrick Holloman', roster: 'office_09', role: 'a power trader with a corner office by the Galleria who has never once sweated in August', color: '#ff7a3d' },
        cp_hou_pruitt: { name: 'Examiner Delphia Pruitt', roster: 'office_04', role: 'an examiner for the state grid commission who reads power prices the way other people read weather', color: '#00abeb', bye: 'Keep your receipts. Keep your head down. Keep the air on.' },
        cp_hou_beto: { name: 'Beto Garza-Lindqvist', roster: 'mechanic_02', role: 'runs the Saturday night runs on the empty freeway loops and keeps a stopwatch on a chain', color: '#7fd07a', bye: 'Loop is open when the cops are at the ballpark.' },
        cp_hou_marvella: { name: 'Marvella Sykes', roster: 'pensioner_04', role: 'has lived on the same Third Ward street for fifty-one years and knows everybody on it', color: '#c8a0e0', bye: 'Bless your heart. Drink some water.' },
        cp_hou_cormac: { name: 'Cormac Abernathy-Vu', roster: 'street_06', role: 'a careful man who plans careful jobs from a booth at a Montrose taqueria', color: '#9aa3ad', bye: 'We never had this taco.' },
        cp_hou_vandriver: { name: 'Lyle Brannigan', roster: 'police_06', role: 'drives the armoured payroll van and smokes by the fountain before every load', color: '#8a8e94' },
        cp_hou_odetta: { name: 'Odetta Fairbanks', roster: 'medic_03', role: 'a night nurse at the Medical Center who has not been late in twenty years', color: '#f0a0b0', bye: 'Thank you, sugar. Check your cup holders.' },
        cp_hou_jubal: { name: 'Jubal Okereke', roster: 'chef_01', role: 'owns a taco truck in Montrose that has not missed a night in nine years', color: '#e0a030', bye: 'Al pastor is on me. Always.' },
    },
    chains: [
        { id: 'cp_hou_story', title: 'Heat Dome', blurb: 'The power keeps going out in the old wards on the hottest afternoons, and never in the towers. Somebody is making money every time it does.', missions: ['cp_hou_icerun', 'cp_hou_substation', 'cp_hou_reflecting', 'cp_hou_tradingfloor', 'cp_hou_blackout'] },
    ],
    missions: [
        {
            id: 'cp_hou_icerun', name: 'Ice Run', kind: 'story', who: [0], giver: 'cp_hou_ofelia',
            at: { district: 'old', pick: 2 },
            blurb: 'The power is out across the Second Ward for the third afternoon running, and the cooling centre at the church has no ice. Ofelia has ice and no truck. Lulu has driven heavier things on worse days.',
            ring: 'Lulu, it is Ofelia at the Navigation. The lights are out again and the cooling centre has forty old folks and no ice. I have the ice. I need somebody who can drive.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_hou_ofelia', 'Hundred and six in the shade, and no shade. Third outage this week, always two in the afternoon.'], [0, 'Always two?'], ['cp_hou_ofelia', 'Like somebody sets an alarm. The beer truck is out back. The keys are in it, because nobody steals a beer truck.'], [0, 'Somebody does today.']]),
                { type: 'steal', at: { from: 'start', dist: [40, 110] }, car: 'stepvan', paint: 0xe8e4d8, text: 'Take the ice house\'s refrigerated truck', label: 'The truck', checkpoint: true, onStart: [['outage', 400, 240]] },
                { type: 'pickup', at: { same: 'start' }, item: 'gear', text: 'Load the bags of ice from the walk-in', label: 'The walk-in' },
                { type: 'deliver', at: { district: 'civic', from: 'start', dist: [500, 1200] }, what: 'car', secs: 200, maxDamage: 2, text: 'Get the ice to the cooling centre before it melts', label: 'The cooling centre', checkpoint: true },
            ],
            outro: [{ lines: [['cp_hou_ofelia', 'Forty old folks with ice on their necks. You did good.'], [0, 'And the towers Downtown had their lights on the whole time. I could see them from the church steps.'], ['cp_hou_ofelia', 'That is what I keep saying. The heat is the same for everybody. The dark is not.']] }],
        },
        {
            id: 'cp_hou_substation', name: 'The Trailer at Hardy Yards', kind: 'story', who: [1], giver: 'cp_hou_ofelia',
            at: { district: 'industry', pick: 1 },
            blurb: 'A lineman drinking at the ice house says the outages are not the heat: somebody parked a mobile substation in the rail yards and pulls its switches by phone. Tad has moved bigger boxes than that one.',
            ring: 'Tad, Ofelia. One of the linemen says the outages come from a trailer in Hardy Yards that is not on any map. He was scared to say it twice. Will you go and look?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_hou_ofelia', 'A white trailer with a transformer on it, behind the old grain sheds. Men sitting in a truck beside it all day with the engine running.'], [1, 'Twenty years I lifted boxes at the basin. This one I would like to open.'], ['cp_hou_ofelia', 'Open it gently. Some of it bites.']]),
                { type: 'goto', at: { district: 'industry', from: 'start', dist: [200, 600] }, text: 'Find the trailer behind the grain sheds', r: 16, label: 'The trailer', checkpoint: true },
                { type: 'kill', at: { same: 'prev' }, n: 2, accuracy: 0.12, hp: 55, text: 'The men in the truck do not want you looking', label: 'The guards' },
                { type: 'pickup', at: { same: 'prev' }, item: 'case', text: 'Pull the remote switch box off the trailer', label: 'The switch box', checkpoint: true },
                { type: 'lose', stars: 1, why: 'A fight in the rail yards', text: 'Lose the rail police' },
            ],
            outro: [{ lines: [[1, 'A phone glued in a box with a relay. Somebody calls it and half a ward goes dark.'], ['cp_hou_ofelia', 'Who pays the phone bill?'], [1, 'A company called Gulfline Energy Desk. Address by the Galleria. Forty floors up, where it is always cool.']] }],
        },
        {
            id: 'cp_hou_reflecting', name: 'Reflecting Pool', kind: 'setup', who: [2], giver: 'cp_hou_ofelia',
            at: { district: 'civic', pick: 2 },
            blurb: 'Gulfline\'s owner, Garrick Holloman, meets the plant crew\'s foreman in Hermann Park every Thursday at dusk. Laurel spent six years watching poachers from a long way off.',
            ring: 'Laurel, it is Ofelia. The man behind the trailer jogs round the reflecting pool every Thursday and stops to talk to the same man every time. I want a picture of the two of them.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_hou_ofelia', 'Holloman. Silver hair, white running shoes, never sweats. The foreman is the big one in the plant shirt.'], [2, 'I used to lie in the marsh grass for a whole night to see a man shoot a duck out of season.'], ['cp_hou_ofelia', 'This one is easier. He shoots the whole city.']]),
                { type: 'photo', at: { landmark: 'city_hou_pool' }, person: 'cp_hou_holloman', range: 70, near: 10, text: 'Photograph Holloman at the reflecting pool (do not get close)', label: 'The reflecting pool', checkpoint: true },
                { type: 'goto', at: { landmark: 'city_hou_museum' }, text: 'Walk away through the museum lawns like a tourist', r: 16, label: 'The Fine Arts Halls', checkpoint: true },
            ],
            outro: [{ lines: [[2, 'He handed the foreman a phone. The same kind that was glued in the trailer.'], ['cp_hou_ofelia', 'So he switches the city off with one hand.'], [2, 'And with the other he sells it the power back. We need his books.']] }],
        },
        {
            id: 'cp_hou_tradingfloor', name: 'Forty Floors Up', kind: 'story', who: [3], giver: 'cp_hou_ofelia',
            at: { district: 'towers', pick: 1 },
            blurb: 'Gulfline\'s trading desk sits in the tower by the Galleria. Bao put the cameras into half the towers in this city and he still has the installer\'s codes.',
            ring: 'Bao, Ofelia. Laurel has his face. Now we need what he trades. The office is in the tall one by the Galleria. You did the alarms there, yes?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_hou_ofelia', 'They trade at night when the market opens for tomorrow. Nobody is on the floor till four.'], [3, 'I wired that tower in my second year. The service lift still takes my card.'], ['cp_hou_ofelia', 'Your mother would be proud.'], [3, 'My mother would say I should have charged more.']]),
                { type: 'enter', at: { landmark: 'city_hou_galtower' }, text: 'Get into the tower by the Galleria', label: 'The tower', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 6, secs: 18, text: 'Copy the trading records from Gulfline\'s desk', label: 'The trading desk' },
                { type: 'escape', dist: 180, text: 'Walk out past the night guard like you belong' },
                { type: 'goto', at: { landmark: 'city_hou_waterwall' }, text: 'Meet Ofelia by the Waterwall', r: 14, label: 'The Waterwall', checkpoint: true },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [[3, 'Every outage, a sale the same minute. Eleven million dollars in three weeks.'], ['cp_hou_ofelia', 'And tomorrow?'], [3, 'Tomorrow is the hottest day of the year. He has bought power for the whole night and he means to switch off half the city to sell it.']] }],
        },
        {
            id: 'cp_hou_blackout', name: 'Rolling Blackout', kind: 'story', who: null, giver: 'cp_hou_pruitt',
            at: { district: 'civic', pick: 1 },
            blurb: 'The hottest night of the year. Holloman\'s crew is driving the last switch box to the plant while his records go out of the city on a laptop. A grid examiner believes Ofelia now. All four are needed.',
            ring: 'This is Examiner Pruitt from the grid commission. I read what you sent. If his crew reach the plant tonight, half of Houston goes dark at a hundred degrees. I need all four of you.',
            reward: { tier: 'finale' },
            steps: [
                sc([['cp_hou_pruitt', 'The crew are in a white pickup on the freeway, heading for the plant on the channel. Holloman is leaving town with the laptop.'], [0, 'Then the pickup does not get to the channel.'], [1, 'His crew will not stop quietly.'], [2, 'They will not see me till it is over.'], [3, 'And I will take the laptop. It is the only copy he trusts.']]),
                { type: 'switch', to: 0, at: { same: 'start' }, text: 'Switch to Lulu (hold Z): she drives', onStart: [['outage', 600, 300]] },
                { type: 'chase', at: { from: 'start', dist: [200, 400] }, car: 'pickup', paint: 0xf0f0ea, speed: 18, hp: 0.9, text: 'Run the crew\'s pickup off the freeway', label: 'The crew', checkpoint: true },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [40, 70] }, text: 'Switch to Laurel (hold Z): the crew are getting out' },
                { type: 'kill', at: { same: 'prev' }, n: 3, accuracy: 0.15, spread: 6, text: 'Stop Holloman\'s crew', label: 'The crew', checkpoint: true },
                { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Switch to Tad (hold Z): the switch box' },
                { type: 'pickup', at: { same: 'prev' }, item: 'case', text: 'Carry the last switch box out of the pickup' },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Bao (hold Z): the laptop' },
                { type: 'goto', at: { landmark: 'city_hou_galleria', or: { district: 'towers', from: 'prev', dist: [300, 900] } }, text: 'Catch Holloman at the Galleria before his car comes', r: 16, label: 'The Galleria', checkpoint: true },
                sc([['cp_hou_holloman', 'You know what a megawatt costs tonight? More than any of you will earn this year. Take the laptop. Take my account. Buy yourselves a lot of air conditioning.'], [0, 'You switched off the old wards first.'], ['cp_hou_holloman', 'They complain the least.']]),
                { type: 'choice', key: 'cp_hou_end', text: 'Choose', prompt: 'The laptop and the switch box. Examiner Pruitt is waiting at the ice house; Holloman is offering his account.', options: [{ v: 'lights', label: 'Give it all to Examiner Pruitt' }, { v: 'cash', label: 'Take Holloman\'s account' }] },
                { type: 'lose', stars: 2, why: 'A gunfight on the freeway in a blackout', text: 'Lose the police in the dark' },
            ],
            outro: [
                { if: { cp_hou_end: 'lights' }, lines: [['cp_hou_pruitt', 'The plant is back on and his trades are frozen. The money goes back on everybody\'s bill.'], ['cp_hou_ofelia', 'Lights are on in the Second Ward. First time all week.'], ['me', 'Pour me something cold.']] },
                { if: { cp_hou_end: 'cash' }, lines: [['cp_hou_ofelia', 'So you are power traders now.'], ['me', 'The first thing we buy is a generator for every church in the ward.']] },
            ],
        },
        // ---- races, set-ups and odd jobs
        {
            id: 'cp_hou_looprun', name: 'Saturday Night Loop', kind: 'race', who: null, giver: 'cp_hou_beto',
            at: { district: 'towers', pick: 2 },
            blurb: 'Beto\'s run round the downtown freeways when the ballpark empties out. Three legs, no traffic, one stopwatch.',
            ring: 'Ballpark lets out at ten and the loop goes quiet. Three legs. Bring something that likes long corners.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_hou_beto', 'Three legs round the interchange. The ramps are banked, the concrete is still hot from the day.'], ['me', 'And if the cops come?'], ['cp_hou_beto', 'Then you finish faster.']]),
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 3, pace: 17, late: 'The stopwatch says no', text: 'Through the gates before the clock runs out', key: 'hou_loop' },
            ],
            outro: [{ lines: [['cp_hou_beto', 'Under the board time. Not by much, but under. Next Saturday, bring a friend.']] }],
        },
        {
            id: 'cp_hou_spaghetti', name: 'The Spaghetti Bowl', kind: 'job', who: null, giver: 'cp_hou_beto', needs: ['cp_hou_looprun'],
            at: { district: 'towers', pick: 3 },
            blurb: 'The downtown interchange has a long straight ramp under the signs. Beto wants a speed for the board.',
            ring: 'You know the long ramp under the big green signs? A hundred and twenty under the signs and you go on the board.',
            reward: { tier: 'small' },
            steps: [
                { type: 'stunt', at: { landmark: 'city_hou_loopsigns' }, speed: 120, r: 100, secs: 150, late: 'Nothing for the board tonight', text: 'Hit 120 km/h under the interchange signs', label: 'The interchange' },
            ],
            outro: [{ lines: [['cp_hou_beto', 'On the board, in marker. Do not tell my wife where I keep the board.']] }],
        },
        {
            id: 'cp_hou_armoured', name: 'Medical Center Payroll', kind: 'setup', who: null, giver: 'cp_hou_cormac',
            at: { district: 'old', pick: 3 },
            blurb: 'An armoured van brings the hospital payroll to the Medical Center every other Friday. Cormac wants the driver\'s face and a car nobody will remember.',
            ring: 'I have a thing in mind for the Medical Center. Nothing loud. I need a picture of a driver and a car with no history. Taqueria on Westheimer.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_hou_cormac', 'The van parks by the tower at nine. The driver smokes by the fountain before he loads. Get his face.'], ['me', 'And then?'], ['cp_hou_cormac', 'Then a plain grey saloon from a long-term car park. Nobody looks at a grey saloon in Houston.']]),
                { type: 'photo', at: { landmark: 'city_hou_hospital' }, person: 'cp_hou_vandriver', range: 60, near: 8, text: 'Photograph the van driver by the Medical Center Tower', label: 'Medical Center Tower', checkpoint: true },
                { type: 'steal', at: { from: 'prev', dist: [120, 300] }, car: 'saloon', paint: 0x8a8e94, text: 'Take a grey saloon from the long-term car park', label: 'The saloon', checkpoint: true },
                { type: 'deliver', at: { district: 'old', from: 'start', dist: [100, 600] }, what: 'car', leave: true, maxDamage: 1.5, text: 'Leave it behind the taqueria, without a scratch', label: 'The taqueria lot' },
            ],
            outro: [{ lines: [['cp_hou_cormac', 'Good face. Good car. Now we wait for a rainy Friday. Nobody looks up in the rain.']] }],
        },
        {
            id: 'cp_hou_shiftchange', name: 'Shift Change', kind: 'job', who: null, giver: 'cp_hou_marvella',
            at: { district: 'blocks', pick: 2 },
            blurb: 'Marvella\'s neighbour is a night nurse whose car died in the heat. Her shift at the Medical Center starts in a few minutes.',
            ring: 'Sugar, are you near the Third Ward? Miss Odetta\'s car died in the heat and she is due on the ward. She has never been late in twenty years.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_hou_marvella', 'Odetta is on her porch in her scrubs. She has a cooler with her supper in it. Do not let her pay you.'], ['me', 'She will try?'], ['cp_hou_marvella', 'She will hide money in your car. Check the cup holders.']]),
                { type: 'pickup', at: { from: 'start', dist: [80, 250] }, person: 'cp_hou_odetta', text: 'Pick up Miss Odetta from her porch', label: 'Miss Odetta' },
                { type: 'dash', at: { spot: 'hospitals' }, pace: 12, late: 'The night shift started without her', text: 'Get her to the hospital before her shift', car: true, r: 16, label: 'The hospital', checkpoint: true },
            ],
            outro: [{ lines: [['cp_hou_marvella', 'She made it with a minute to spare and she says you drive like her late husband. That is a compliment. Mostly.']] }],
        },
        {
            id: 'cp_hou_bayoutrash', name: 'After the Cloudburst', kind: 'job', who: null, giver: 'cp_hou_marvella',
            at: { district: 'civic', pick: 3 },
            blurb: 'A summer storm came through in twenty minutes and washed half the block\'s garden things down the bayou trail. Marvella has a list.',
            ring: 'That storm came and went like a bad husband. Half the street\'s garden things are down by the bayou. Would you go and look?',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_hou_marvella', 'Two flowerpots, a cooler, Mr Ellis\'s good chair, a birdbath and somebody\'s grill lid. Six things.'], ['me', 'How do you know it is six?'], ['cp_hou_marvella', 'Because I counted them from my window while they floated past.']]),
                { type: 'hunt', at: { landmark: 'city_hou_cistern', or: { district: 'civic', from: 'start', dist: [200, 600] } }, n: 6, r: 80, item: 'bag', text: 'Find the six things the storm took down the bayou trail', label: 'The bayou trail', checkpoint: true },
                { type: 'goto', at: { same: 'start' }, text: 'Bring them back to Marvella', r: 10, label: 'Marvella' },
            ],
            outro: [{ lines: [['cp_hou_marvella', 'Mr Ellis cried over that chair. Sit down a minute. There is tea in the icebox, the sweet kind.']] }],
        },
        {
            id: 'cp_hou_tacotruck', name: 'Al Pastor', kind: 'side', who: null, giver: 'cp_hou_jubal',
            at: { district: 'old', pick: 4 },
            blurb: 'Somebody drove off with Jubal\'s taco truck while he was buying limes. A rival in Midtown has wanted his corner for years.',
            ring: 'They took my truck. My truck! With the trompo still turning. I know who did it. He has wanted my corner for eleven years.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_hou_jubal', 'Yellow truck, my name on the side, smoke coming out of the roof. Not hard to see.'], ['me', 'Not hard to smell, either.'], ['cp_hou_jubal', 'If he burns my pineapple I will never forgive him.']]),
                { type: 'chase', at: { district: 'midtown', from: 'start', dist: [300, 700] }, car: 'stepvan', paint: 0xf0c020, speed: 15, hp: 0.8, text: 'Stop the stolen taco truck', label: 'The taco truck', checkpoint: true },
                { type: 'steal', at: { same: 'prev' }, car: 'stepvan', paint: 0xf0c020, text: 'Get in the taco truck', label: 'The truck' },
                { type: 'deliver', at: { same: 'start' }, what: 'car', maxDamage: 2.5, text: 'Drive it back to Jubal\'s corner in Montrose', label: 'Jubal\'s corner' },
            ],
            outro: [{ lines: [['cp_hou_jubal', 'The pineapple is fine. The trompo is fine. Sit. You eat free in this truck until one of us dies.']] }],
        },
    ],
};
