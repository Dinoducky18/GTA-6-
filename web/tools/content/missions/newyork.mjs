// New York's missions for the Content pack (round 31): the source of missions/newyork.json. Plain data, checked by
// web/src/game/content/validate.js. Every place is a rule of missions/where.js (a kind of district of
// data/cities/newyork.js, a landmark by id, the map's own spots), never a coordinate; the pay is a tier. The four are
// New York's own (0 Rosa, 1 Book, 2 Yuna, 3 Sal). Original story and names, alongside "The Night Boat".
//
// "Cold Water": a landlord company buys the old walk-ups below Fourteenth Street one by one, and the week after it buys
// one the boiler breaks and stays broken until the tenants on old leases give up and leave. The boilers are not
// broken: a repair firm on the landlord's payroll cuts them. The empty buildings' air rights are worth more than the
// buildings, and a tower developer is waiting to buy them the day the last tenant goes.
const sc = (lines, at) => (at ? { type: 'scene', lines, at } : { type: 'scene', lines });

export default {
    format: 1,
    city: 'newyork',
    cast: {
        cp_ny_hyacinth: { name: 'Hyacinth Oduya', roster: 'pensioner_05', role: 'president of the tenants\' association in a walk-up off Canal, forty-one winters in apartment 4C', color: '#ffc837', bye: 'Kettle is on. It is the only hot thing in the building.' },
        cp_ny_okwuosa: { name: 'Inspector Nadia Okwuosa', roster: 'office_13', role: 'a city housing inspector who has written up the same landlord ninety times', color: '#00abeb', bye: 'File it in triplicate. Then file it again.' },
        cp_ny_crane: { name: 'Whitaker Crane', roster: 'office_06', role: 'owns Crane Holdings: nineteen walk-ups bought this year, every one with a broken boiler', color: '#ff7a3d' },
        cp_ny_szot: { name: 'Lenny Szot', roster: 'mechanic_02', role: 'runs Allborough Boiler Service, which has never once fixed a boiler', color: '#9aa3ad' },
        cp_ny_ferdinand: { name: 'Ferdinand Kowalczyk', roster: 'biker_02', role: 'runs a bike-messenger dispatch by day and the avenue races by night', color: '#7fd07a', bye: 'Lights go green, you go. That is the whole sport.' },
        cp_ny_philippa: { name: 'Philomena Varga', roster: 'nightlife_02', role: 'an understudy who goes on tonight for the first time, if she can get there', color: '#e86aa0' },
        cp_ny_clement: { name: 'Clement Faraday', roster: 'street_04', role: 'sells umbrellas on Canal Street when it rains, and plans other things when it does not', color: '#c8a0e0', bye: 'Umbrella? No? Your loss.' },
        cp_ny_marchand: { name: 'Lev Marchand', roster: 'office_08', role: 'a courier who walks a showroom\'s stones between Midtown offices in a plain grey case', color: '#b0b4ba' },
        cp_ny_yusuf: { name: 'Yusuf Demir', roster: 'chef_03', role: 'has run the same halal cart on the same corner by the park for twenty-two years', color: '#e8a060', bye: 'Extra white sauce for you. Always.' },
    },
    chains: [
        { id: 'cp_ny_story', title: 'Cold Water', blurb: 'Every walk-up Crane Holdings buys loses its heat the next week. The boilers are not broken. Somebody is breaking them.', missions: ['cp_ny_heat', 'cp_ny_boilerroom', 'cp_ny_wedge', 'cp_ny_airrights', 'cp_ny_noreaster'] },
    ],
    missions: [
        {
            id: 'cp_ny_heat', name: 'Heat Season', kind: 'story', who: [0], giver: 'cp_ny_hyacinth',
            at: { district: 'old', pick: 1 },
            blurb: 'The boiler in Hyacinth\'s building has been off for nine days in January. Her neighbour on the fifth floor is sick with the cold, and no ambulance will come for a cold.',
            ring: 'Rosa? Hyacinth Oduya, from the building on the corner. Mr Ruszkowski in 5A is grey in the face and the radiators are ice. You drive a car. Please come.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_ny_hyacinth', 'Nine days. The landlord sends a man, the man bangs on the pipes, the man leaves. Nothing.'], [0, 'Get him down the stairs in a blanket. I will be at the door.'], ['cp_ny_hyacinth', 'Five flights, Rosa. I am seventy-three.'], [0, 'Then I will come up and get you both.']]),
                { type: 'goto', at: { district: 'old', from: 'start', dist: [200, 450] }, text: 'Drive round to Hyacinth\'s building', car: true, r: 16, label: 'The walk-up', checkpoint: true },
                { type: 'pickup', at: { same: 'prev' }, person: 'cp_ny_hyacinth', text: 'Stop for Hyacinth and Mr Ruszkowski', label: 'Hyacinth' },
                { type: 'dash', at: { spot: 'hospitals' }, pace: 11, late: 'The cold got there first', text: 'Get them to the hospital, fast and warm', car: true, r: 16, label: 'The hospital', checkpoint: true },
            ],
            outro: [{ lines: [['cp_ny_hyacinth', 'The doctor says one more night and he would not have woken up. In Manhattan. In a building with a boiler.'], [0, 'Who owns it?'], ['cp_ny_hyacinth', 'Since November, Crane Holdings. The super says the boiler was not broken. It was cut. With a saw.']] }],
        },
        {
            id: 'cp_ny_boilerroom', name: 'Boiler Room', kind: 'story', who: [1], giver: 'cp_ny_hyacinth',
            at: { district: 'blocks', pick: 1 },
            blurb: 'Allborough Boiler Service has a van that visits every Crane building the week after it is sold. Book has carried enough steel to know a cut pipe from a cracked one.',
            ring: 'Mr Halloran? Hyacinth. The boiler van is on our block again, at the building across the street. The one that still has heat. For now.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_ny_hyacinth', 'Allborough. Blue van. They go in with a toolbox and come out with a bag.'], [1, 'Repair men leave with less than they came with. Not more.'], ['cp_ny_hyacinth', 'So what is in the bag?'], [1, 'Let me go and ask it.']]),
                { type: 'goto', at: { district: 'old', from: 'start', dist: [250, 500] }, text: 'Get to the building before the boiler van leaves', car: true, r: 20, label: 'The boiler van', checkpoint: true },
                { type: 'chase', at: { same: 'prev' }, car: 'stepvan', paint: 0x2a4a8a, speed: 16, hp: 0.9, text: 'Stop the Allborough van', label: 'The van' },
                { type: 'pickup', at: { same: 'prev' }, item: 'bag', text: 'Take the bag out of the back', checkpoint: true },
                { type: 'kill', at: { from: 'prev', dist: [20, 35] }, n: 2, accuracy: 0.13, hp: 55, text: 'Szot\'s men want the bag back: stop them', label: 'Szot\'s men' },
                { type: 'lose', stars: 2, why: 'A van was run off the road in Chinatown', text: 'Lose the police' },
            ],
            outro: [{ lines: [[1, 'Burner valves. Cut clean, the same saw every time. And a work order for the building across the street, dated next Tuesday.'], ['cp_ny_hyacinth', 'A work order to break it.'], [1, 'Signed by Lenny Szot. Paid by Crane Holdings.']] }],
        },
        {
            id: 'cp_ny_wedge', name: 'The Wedge', kind: 'story', who: [2], giver: 'cp_ny_okwuosa',
            at: { district: 'blocks', pick: 2 },
            blurb: 'Inspector Okwuosa has a bag of cut valves and no proof who ordered them. Crane meets his boiler man every Thursday at a coffee cart by the Flatiron, where he thinks nobody looks.',
            ring: 'Ms Sato, Nadia Okwuosa, housing inspection. Hyacinth gave me your name. I need Crane and Szot in one picture. You know how to watch people without being watched.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_ny_okwuosa', 'Ninety violations on his buildings. He pays every fine the same day. Fines are cheaper than heat.'], [2, 'And a picture?'], ['cp_ny_okwuosa', 'A picture with the boiler man is a conspiracy. A conspiracy is not a fine.'], [2, 'The Flatiron has a lot of corners. I only need one.']]),
                { type: 'photo', at: { landmark: 'city_flatiron' }, person: 'cp_ny_crane', person2: 'cp_ny_szot', range: 70, near: 11, text: 'Photograph Crane and Szot by the Flatiron (do not get close)', label: 'The Flatiron', checkpoint: true },
                { type: 'escape', dist: 260, text: 'Walk off into the crowd before Szot looks round' },
                { type: 'deliver', at: { district: 'blocks', from: 'start', dist: [150, 400] }, what: 'foot', clean: true, r: 12, text: 'Bring the camera to Okwuosa on Union Square', label: 'Okwuosa' },
            ],
            outro: [{ lines: [['cp_ny_okwuosa', 'That is an envelope. That is Szot taking it. Thank you.'], [2, 'Why does a man pay to empty his own buildings?'], ['cp_ny_okwuosa', 'Because what is above a walk-up is worth more than the walk-up. Air rights. He sells the sky to a tower next door, the day the last tenant leaves.']] }],
        },
        {
            id: 'cp_ny_airrights', name: 'Air Rights', kind: 'story', who: [3], giver: 'cp_ny_okwuosa',
            at: { district: 'old', pick: 3 },
            blurb: 'Crane keeps the air-rights contracts on a machine in his office downtown, and the buildings\' boiler logs with them. Sal has a key for every kind of door, and the patience for the rest.',
            ring: 'Mr Ferrante. Okwuosa. The tower deal is on Crane\'s machine downtown. I cannot ask you to fetch it. I can tell you his office has a freight elevator.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_ny_okwuosa', 'Every building he empties, he signs the sky over to the same developer. I need the contracts with the dates.'], [3, 'Thirty years a super. A freight elevator goes where the tenants never look.'], ['cp_ny_okwuosa', 'There is a night guard.'], [3, 'There is always a night guard. He is always watching the game.']]),
                { type: 'enter', at: { district: 'towers', from: 'start', dist: [300, 700] }, text: 'Get into Crane\'s office by the freight elevator', label: 'Crane Holdings', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 6, secs: 16, text: 'Copy the air-rights contracts and the boiler logs', label: 'The machine' },
                { type: 'escape', dist: 180, text: 'Walk out like a man who came to fix the radiators' },
                { type: 'deliver', at: { same: 'start' }, what: 'any', clean: true, r: 14, text: 'Bring the copy back to Hyacinth\'s building', label: 'Hyacinth', checkpoint: true },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [[3, 'Nineteen buildings, and the developer pays when the last one is empty. The last one is Hyacinth\'s.'], ['cp_ny_hyacinth', 'I am not going anywhere.'], [3, 'There is a note in the log. Saturday, the storm. Cut the gas mains, call it the weather. He is clearing out his office the same night.']] }],
        },
        {
            id: 'cp_ny_noreaster', name: 'Nor\'easter', kind: 'story', who: null, giver: 'cp_ny_okwuosa',
            at: { district: 'old', pick: 4 },
            blurb: 'The snow is coming in sideways off the river, and Crane is driving the contracts and his cash out of the city before anyone reads them. All four are needed.',
            ring: 'It is snowing and Crane is moving. A black car out of his garage with the contracts, and Szot\'s van behind. I have a warrant and a hat. I need the four of you.',
            reward: { tier: 'finale' },
            steps: [
                sc([['cp_ny_okwuosa', 'A black saloon heading for the tunnel. If he gets out of the city with the contracts, the developer still buys.'], [0, 'Then he does not get to the tunnel.'], [2, 'Szot\'s men will be in the van behind him.'], [1, 'And the cash?'], [3, 'And the boiler logs. Hyacinth\'s building is the next on them.']]),
                { type: 'switch', to: 0, at: { same: 'start' }, text: 'Switch to Rosa (hold Z): she drives', onStart: [['disaster', 'snowstorm']] },
                { type: 'chase', at: { from: 'start', dist: [200, 400] }, car: 'saloon', paint: 0x15161a, speed: 17, hp: 0.9, text: 'Run Crane\'s car down in the snow', label: 'Crane', checkpoint: true },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [40, 70] }, text: 'Switch to Yuna (hold Z): Szot\'s men are getting out' },
                { type: 'kill', at: { same: 'prev' }, n: 3, accuracy: 0.15, spread: 6, text: 'Stop Szot\'s men', label: 'Szot\'s men', checkpoint: true },
                { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Switch to Book (hold Z): the boxes' },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Carry the boxes of contracts and cash out of the car' },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Sal (hold Z): the gas' },
                { type: 'hack', at: { same: 'prev' }, len: 5, secs: 16, text: 'Cancel Szot\'s gas-main work orders before the crews go out', label: 'The work orders', checkpoint: true },
                sc([['cp_ny_crane', 'Old leases, old pipes, old people. The city moves on. Take the buildings. Nineteen of them. You can be landlords by morning.'], [3, 'I have been a super thirty years. I know what landlords are.'], ['cp_ny_crane', 'Then you know it pays better than fixing radiators.']]),
                { type: 'choice', key: 'cp_ny_end', text: 'Choose', prompt: 'The contracts, the cash and the boiler logs. Okwuosa is waiting with a warrant; Crane is offering the deeds to nineteen buildings.', options: [{ v: 'tenants', label: 'Give it all to Inspector Okwuosa' }, { v: 'deeds', label: 'Take the deeds and turn the heat on' }] },
                { type: 'lose', stars: 2, why: 'A car chase in the snow', text: 'Lose the NYPD in the storm' },
            ],
            outro: [
                { if: { cp_ny_end: 'tenants' }, lines: [['cp_ny_okwuosa', 'The developer pulled out by lunch. Crane is in a room with no window and very good heat.'], ['cp_ny_hyacinth', 'The radiators are banging. I have never been so happy to hear a radiator.'], ['me', 'Leave the window open a crack. It is a New York tradition.']] },
                { if: { cp_ny_end: 'deeds' }, lines: [['cp_ny_hyacinth', 'So you are my landlord now.'], ['me', 'Rent is the same. The heat is on. The boiler man is Sal.'], ['cp_ny_hyacinth', 'Then I suppose I can stay another forty-one winters.']] },
            ],
        },
        // ---- races, odd jobs, a set-up and a side story
        {
            id: 'cp_ny_greenwave', name: 'Green Wave', kind: 'race', who: null, giver: 'cp_ny_ferdinand',
            at: { district: 'midtown', pick: 3 },
            blurb: 'Ferdinand\'s messengers know when every light on the avenue goes green. Three legs against the clock: ride the wave or sit at the red.',
            ring: 'Lights are timed, friend. Three legs. If you hit a red you are already losing.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_ny_ferdinand', 'Three legs, gates on the avenue. The lights are timed for twenty-five miles an hour. Do not go twenty-five.'], ['me', 'And the record?'], ['cp_ny_ferdinand', 'A cab driver. Night shift. We do not talk about it.']]),
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 3, pace: 15, late: 'You sat at too many reds', text: 'Through the gates before the clock runs out', key: 'ny_wave' },
            ],
            outro: [{ lines: [['cp_ny_ferdinand', 'Not bad. A bike would have done it faster, but not bad.']] }],
        },
        {
            id: 'cp_ny_threebridges', name: 'Three Bridges', kind: 'race', who: null, giver: 'cp_ny_ferdinand', needs: ['cp_ny_greenwave'], hours: [21, 4],
            at: { district: 'old', pick: 5 },
            blurb: 'After midnight Ferdinand\'s crowd races down by the bridges, two rivals and four legs, with the river on one side and the walk-ups on the other.',
            ring: 'You did the avenue. Now the bridges, at night, with company. Two cars, four legs.',
            reward: { tier: 'medium' },
            steps: [
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 4, pace: 16, rivals: 2, late: 'The rivals were over the river before you', text: 'Beat the rivals by the bridges', key: 'ny_bridges' },
            ],
            outro: [{ lines: [['cp_ny_ferdinand', 'Those two came up from Queens to win that. They are going back on the train.']] }],
        },
        {
            id: 'cp_ny_westside', name: 'Riverside Clock', kind: 'job', who: null, giver: 'cp_ny_ferdinand', needs: ['cp_ny_greenwave'],
            at: { district: 'towers', pick: 2 },
            blurb: 'At four in the morning the road along the river by the towers is empty for about a minute. Ferdinand wants a number for the board.',
            ring: 'The river road is empty. One ten on the straight and you go on the board. Do it before the garbage trucks.',
            reward: { tier: 'small' },
            steps: [
                { type: 'stunt', at: { district: 'towers', from: 'start', dist: [150, 400] }, speed: 110, r: 90, secs: 120, late: 'The garbage trucks came out', text: 'Hit 110 km/h on the river road', label: 'The straight' },
            ],
            outro: [{ lines: [['cp_ny_ferdinand', 'On the board. In marker. On the fridge, but on the board.']] }],
        },
        {
            id: 'cp_ny_curtain', name: 'Curtain Up', kind: 'job', who: null, giver: 'cp_ny_philippa',
            at: { district: 'midtown', pick: 4 },
            blurb: 'An understudy goes on tonight for the first time, the lead has the flu, the trains are stuck, and the curtain goes up in a few minutes whether she is there or not.',
            ring: 'Hi, sorry, I do not know who else to call, the trains are stopped and I am on tonight, actually on, and the curtain is at eight. Please.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_ny_philippa', 'Four years in the chorus. Tonight I am the lead and I am standing in the snow on the wrong side of town.'], ['me', 'Where are you?'], ['cp_ny_philippa', 'Outside a laundromat, in full stage make-up. You will see me.']]),
                { type: 'pickup', at: { district: 'old', from: 'start', dist: [400, 800] }, person: 'cp_ny_philippa', text: 'Pick up Philippa outside the laundromat', label: 'Philippa', checkpoint: true },
                { type: 'dash', at: { landmark: 'city_timessquare' }, pace: 11, late: 'The understudy\'s understudy went on', text: 'Get her to the theatre before the curtain', car: true, r: 22, label: 'The theatre' },
            ],
            outro: [{ lines: [['cp_ny_philippa', 'Places in two minutes. If I am good tonight, you were there first.'], ['me', 'Break a leg.'], ['cp_ny_philippa', 'Not after that drive.']] }],
        },
        {
            id: 'cp_ny_spill', name: 'Spill on Canal', kind: 'job', who: null, giver: 'cp_ny_ferdinand',
            at: { district: 'old', pick: 6 },
            blurb: 'One of Ferdinand\'s messengers took a door to the shoulder on Canal Street and his bag went everywhere. Six parcels, all due somewhere by five.',
            ring: 'My rider met a car door. He is fine. His parcels are not. Six of them, all over the block. Grab them before somebody else does.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_ny_ferdinand', 'Six parcels, brown paper, all with my stamp. Somebody is already selling one of them, probably.'], ['me', 'Selling a parcel?'], ['cp_ny_ferdinand', 'It is Canal Street. Somebody will sell you the street.']]),
                { type: 'hunt', at: { district: 'old', from: 'start', dist: [100, 400] }, n: 6, r: 70, item: 'parcel', text: 'Find the six parcels round the block', label: 'The parcels', checkpoint: true },
                { type: 'goto', at: { same: 'start' }, text: 'Bring them back to Ferdinand', r: 10, label: 'Ferdinand' },
            ],
            outro: [{ lines: [['cp_ny_ferdinand', 'All six. A lawyer, a dentist and four very angry florists thank you.']] }],
        },
        {
            id: 'cp_ny_cart', name: 'Twenty-Two Years', kind: 'side', who: null, giver: 'cp_ny_yusuf',
            at: { district: 'civic', pick: 1 },
            blurb: 'Yusuf\'s halal cart has stood on the same corner by the park for twenty-two years. This morning a rival crew towed it away to a lot by the Navy Yard and put their own cart on his corner.',
            ring: 'My friend, my cart is gone. Twenty-two years, and today there is another man on my corner selling worse rice. They took it to a lot in Brooklyn.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_ny_yusuf', 'Twenty-two years. I know every cop, every doorman, every dog on this block. And now another man stands here.'], ['me', 'Where is your cart?'], ['cp_ny_yusuf', 'On a truck in a lot by the Navy Yard. Bring the truck. Bring the cart. I will make you a platter you will dream about.']]),
                { type: 'goto', at: { district: 'port', from: 'start', dist: [600, 1400], or: { district: 'blocks', from: 'start', dist: [600, 1400] } }, text: 'Get to the lot by the Navy Yard', car: true, r: 20, label: 'The lot', checkpoint: true },
                { type: 'steal', at: { from: 'prev', dist: [20, 60] }, car: 'van', paint: 0xc8c8c0, text: 'Take the truck with Yusuf\'s cart on it', label: 'The cart truck', checkpoint: true },
                { type: 'escape', dist: 280, chasers: 1, car: 'pickup', text: 'Lose the rival crew' },
                { type: 'deliver', at: { same: 'start' }, what: 'car', leave: true, maxDamage: 1.6, text: 'Bring the cart back to Yusuf\'s corner', label: 'Yusuf\'s corner' },
            ],
            outro: [{ lines: [['cp_ny_yusuf', 'Look at her. Not a scratch. The other man has gone to the next corner, where he belongs.'], ['me', 'Platter?'], ['cp_ny_yusuf', 'Lamb, chicken, extra white sauce, extra hot sauce. You will need a nap.']] }],
        },
        {
            id: 'cp_ny_showroom', name: 'Showroom Walk', kind: 'setup', who: null, giver: 'cp_ny_clement',
            at: { district: 'old', pick: 7 },
            blurb: 'Clement is planning something in the showrooms. He wants a picture of the courier who walks the stones between offices, and a quick hatchback nobody will miss.',
            ring: 'Two small things. A picture of a man with a grey case, from far away. Then a little car with a big engine. Nothing loud.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_ny_clement', 'Every afternoon a man walks a grey case from one showroom to another. Same route, same coat. I need his face.'], ['me', 'And the car?'], ['cp_ny_clement', 'Small, fast, grey. In this city a grey hatchback is invisible.']]),
                { type: 'photo', at: { district: 'midtown', from: 'start', dist: [400, 900] }, person: 'cp_ny_marchand', range: 60, near: 10, text: 'Photograph the courier with the grey case (do not get close)', label: 'The courier', checkpoint: true },
                { type: 'escape', dist: 160, text: 'Walk away before he notices the camera' },
                { type: 'steal', at: { from: 'prev', dist: [80, 200] }, car: 'hatch', paint: 0x6a6e72, text: 'Take the grey hatchback', label: 'The hatchback', checkpoint: true },
                { type: 'deliver', at: { spot: 'garages' }, what: 'car', leave: true, maxDamage: 1, text: 'Put it in a garage without a scratch', label: 'The garage' },
            ],
            outro: [{ lines: [['cp_ny_clement', 'Same coat every day for six years. People are wonderful. I will call you when it rains.']] }],
        },
    ],
};
