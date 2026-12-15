// Millbrook's missions for the Content pack (round 31): the source of missions/millbrook.json. Plain data, checked by
// web/src/game/content/validate.js when the pack is collected and again when the game reads it. Every place is a rule of
// missions/where.js (a kind of district, a landmark of the region by id, the map's own spots), never a coordinate; the
// pay is a tier (game/content/pay.js). The four are the region's own (data/cities/millbrook.js cast: 0 Letty, 1 Barney,
// 2 Heidi, 3 Lem). Original story and names.
//
// "Harvest Moon": a land buyer from the city, Sterling Maddox of Heartland Acreage Partners, has been buying the county's
// farms cheap at sheriff's sales. The farms go under because the co-op's new scales weigh every load light, and the
// county treasurer signs off the sales before anybody can bid. Maddox means to sell the lot to a feedlot company and be
// gone before harvest.
const sc = (lines, at) => (at ? { type: 'scene', lines, at } : { type: 'scene', lines });

export default {
    format: 1,
    city: 'millbrook',
    cast: {
        cp_mb_hazel: { name: 'Hazel Burkhart', roster: 'chef_01', role: 'runs the Silo Diner on Route 9 and hears every farmer\'s trouble over coffee', color: '#ffc837', bye: 'Pie is cherry today. Come by.' },
        cp_mb_amsel: { name: 'Ruth Amsel', roster: 'office_03', role: 'keeps the books at the Farmers Co-op elevator', color: '#d8b060', bye: 'Mind the trucks on Rail Street.' },
        cp_mb_maddox: { name: 'Sterling Maddox', roster: 'office_07', role: 'the land buyer from Heartland Acreage Partners', color: '#9aa3ad' },
        cp_mb_toller: { name: 'Sheriff Dale Toller', roster: 'police_02', role: 'the county sheriff, four deputies and a lot of road', color: '#00abeb', bye: 'Slow down past the schoolhouse corners. I mean it.' },
        cp_mb_earl: { name: 'Earl Pfeiffer', roster: 'mechanic_02', role: 'ran the Saturday night dirt track and still runs the county\'s road races', color: '#7fd07a', bye: 'Keep it between the ditches.' },
        cp_mb_cordelia: { name: 'Judge Cordelia Haines', roster: 'pensioner_04', role: 'the retired county judge who still sits on every committee in town', color: '#c8a0e0', bye: 'Thank you, dear. Drive carefully.' },
        cp_mb_vern: { name: 'Vern Schaal', roster: 'farmer_01', role: 'farms six hundred acres of corn on Township Road 70', color: '#a0c060', bye: 'Obliged to you.' },
    },
    chains: [
        { id: 'cp_mb_story', title: 'Harvest Moon', blurb: 'The co-op scales weigh every load light, farms are going under, and the same buyer is at every sheriff\'s sale.', missions: ['cp_mb_shortweight', 'cp_mb_farmsale', 'cp_mb_nightkeys', 'cp_mb_longlens', 'cp_mb_cellar'] },
    ],
    missions: [
        {
            id: 'cp_mb_shortweight', name: 'Short Weight', kind: 'story', who: [0], giver: 'cp_mb_amsel',
            at: { district: 'industry', pick: 1 },
            blurb: 'Ruth at the co-op thinks the new scales are rigged. She needs a truck weighed somewhere honest, fast. Letty drove the co-op\'s grain truck for years.',
            ring: 'Letty, it is Ruth at the elevator. Every load this month has come in light, and the new scale man just drove off for lunch. Can you get a loaded truck out before he is back?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_mb_amsel', 'Vern\'s truck weighed in two tons short this morning. Vern has never been two tons short of anything.'], [0, 'So weigh it again.'], ['cp_mb_amsel', 'Not on these scales. The old ones at the fairground still work. Nobody has touched them since the fair.'], [0, 'Keys in it?'], ['cp_mb_amsel', 'Always.']]),
                { type: 'steal', at: { from: 'start', dist: [40, 120] }, car: 'pickup', paint: 0x7a2a20, text: 'Take Vern\'s loaded truck from the elevator yard', label: 'Vern\'s truck', checkpoint: true },
                { type: 'deliver', at: { landmark: 'city_mb_fair' }, what: 'car', maxDamage: 1.6, text: 'Drive the truck to the old scales at the fairground', label: 'The fairground scales', checkpoint: true },
                { type: 'lose', stars: 1, why: 'A grain truck leaving the co-op in a hurry', text: 'Lose the deputy who saw you leave' },
            ],
            outro: [{ lines: [[0, 'Old scales say the load is full. Every bushel.'], ['cp_mb_amsel', 'Then somebody set ours to rob the farmers two tons at a time.'], [0, 'Who put the new scales in?'], ['cp_mb_amsel', 'A company from Columbus. Heartland Acreage Partners paid for them as a gift. Ask Hazel. She knows that name.']] }],
        },
        {
            id: 'cp_mb_farmsale', name: 'Sheriff\'s Sale', kind: 'story', who: [1], giver: 'cp_mb_hazel',
            at: { district: 'villas', pick: 1 },
            blurb: 'The Lindquist farm goes under the hammer this morning, and Maddox\'s men are making sure nobody else bids. Barney lost his own family farm the same way.',
            ring: 'Barney, it is Hazel. They are selling the Lindquist place this morning and two of that Maddox fellow\'s men are standing at the gate turning the neighbors away. You know how that goes.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_mb_hazel', 'Old Mrs. Lindquist is in my back booth crying into her coffee. The sale is at the farm at ten.'], [1, 'They did this to my dad. Two men at the gate and one bid.'], ['cp_mb_hazel', 'Go stand at the gate, then. You are bigger than both of them.']]),
                { type: 'goto', at: { district: 'villas', from: 'start', dist: [400, 800] }, text: 'Drive out to the Lindquist farm', car: true, r: 18, label: 'The farm sale', checkpoint: true },
                { type: 'kill', at: { same: 'prev' }, n: 2, accuracy: 0.12, hp: 55, text: 'Move Maddox\'s men away from the gate', label: 'Maddox\'s men', checkpoint: true },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Take the auction clerk\'s ledger from their truck', label: 'The ledger' },
                { type: 'goto', at: { landmark: 'city_mb_diner' }, text: 'Bring the ledger to Hazel at the Silo Diner', r: 14, label: 'The Silo Diner', checkpoint: true },
            ],
            outro: [{ lines: [[1, 'Eleven farms this year. Same buyer every time. Same price every time.'], ['cp_mb_hazel', 'And the county treasurer signed every sale the day before it was in the paper.'], [1, 'Then the paperwork is in the courthouse.'], ['cp_mb_hazel', 'And the man with the courthouse keys eats lunch at my counter.']] }],
        },
        {
            id: 'cp_mb_nightkeys', name: 'Night Keys', kind: 'story', who: [3], giver: 'cp_mb_hazel',
            at: { district: 'old', pick: 1 },
            blurb: 'The sale papers are in the treasurer\'s office at the courthouse. Lem cleaned that building every night for thirty years and never gave back his keys.',
            ring: 'Lem? Hazel. The treasurer\'s files on those farm sales are in the courthouse. Do you still have that ring of keys?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_mb_hazel', 'The treasurer\'s office is on the second floor, at the back. They changed the front locks last spring.'], [3, 'They changed the front locks. Nobody ever changes the boiler room door.'], ['cp_mb_hazel', 'You are a sly one, Lemuel.'], [3, 'I am a janitor. Same thing.']]),
                { type: 'enter', at: { landmark: 'city_mb_courthouse' }, text: 'Get into the courthouse by the boiler room door', label: 'The courthouse', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 5, secs: 18, text: 'Copy the treasurer\'s files on the farm sales', label: 'The treasurer\'s files' },
                { type: 'escape', dist: 160, text: 'Walk out like the night cleaner you were' },
                { type: 'goto', at: { landmark: 'city_mb_diner' }, text: 'Take the copies to Hazel at the diner', r: 14, label: 'The Silo Diner', checkpoint: true },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [[3, 'The treasurer has been paid twenty thousand a farm. And Maddox has a buyer lined up: a feedlot company, for the whole bottomland.'], ['cp_mb_hazel', 'A feedlot. On the river.'], [3, 'They sign in two weeks. Then he is gone.']] }],
        },
        {
            id: 'cp_mb_longlens', name: 'Long Lens', kind: 'setup', who: [2], giver: 'cp_mb_toller',
            at: { district: 'old', pick: 2 },
            blurb: 'The sheriff believes it now, but he needs a picture of Maddox paying the treasurer. They meet at the covered bridge at dusk. Heidi can hold a camera as steady as a shotgun.',
            ring: 'Ms. Brenneman, Sheriff Toller. I have seen Hazel\'s papers. I need a photograph of Maddox and the treasurer together, from a long way off. Can you do that?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_mb_toller', 'They meet in the covered bridge. Nobody drives that road after dark.'], [2, 'From the sycamores on the bank I can see both ends.'], ['cp_mb_toller', 'Just the camera, Ms. Brenneman.'], [2, 'The camera does not need a license.']]),
                { type: 'photo', at: { landmark: 'city_mb_bridge' }, person: 'cp_mb_maddox', range: 70, near: 11, text: 'Photograph Maddox at the covered bridge (do not get close)', label: 'The covered bridge', checkpoint: true },
                { type: 'goto', at: { landmark: 'city_mb_church' }, text: 'Get the camera to the church at Cedar Corners before Maddox\'s men find you', r: 14, label: 'Cedar Corners Church', checkpoint: true },
            ],
            outro: [{ lines: [['cp_mb_toller', 'That is the treasurer. And that is a very fat envelope.'], [2, 'Is it enough?'], ['cp_mb_toller', 'For a judge, yes. But Maddox is moving the money tonight, storm or no storm.']] }],
        },
        {
            id: 'cp_mb_cellar', name: 'Storm Cellar', kind: 'story', who: null, giver: 'cp_mb_toller',
            at: { district: 'old', pick: 3 },
            blurb: 'A line of storms is coming across the county and Maddox is running for the state line with the farmers\' money. All four are needed.',
            ring: 'Storm warning for the whole county and Maddox picked tonight to run. I have two deputies and both are out on a wreck. I need the four of you.',
            reward: { tier: 'finale' },
            steps: [
                sc([['cp_mb_toller', 'He is in a grey SUV on Route 9 with a deputy\'s worth of lawyers behind him. If he crosses the county line, I lose him.'], [0, 'Then he does not cross it.'], [1, 'His men will be in the truck behind.'], [2, 'I will see them first.'], [3, 'And I will get the money off the books before he can move it.']]),
                { type: 'switch', to: 0, at: { same: 'start' }, text: 'Switch to Letty (hold Z): she drives', onStart: [['disaster', 'cloudburst']] },
                { type: 'chase', at: { from: 'start', dist: [200, 400] }, car: 'suv', paint: 0x8a8e94, speed: 17, hp: 0.9, text: 'Run Maddox\'s SUV off Route 9', label: 'Maddox', checkpoint: true },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [40, 70] }, text: 'Switch to Heidi (hold Z): Maddox\'s men are getting out' },
                { type: 'kill', at: { same: 'prev' }, n: 3, accuracy: 0.15, spread: 6, text: 'Stop Maddox\'s men', label: 'Maddox\'s men', checkpoint: true },
                { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Switch to Barney (hold Z): the strongbox' },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Lift the strongbox out of the SUV', label: 'The strongbox' },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Lem (hold Z): the co-op books' },
                { type: 'goto', at: { landmark: 'city_mb_elevator', or: { district: 'industry', from: 'prev', dist: [300, 900] } }, text: 'Get to the co-op office at the elevator and stop the transfer', r: 16, label: 'The co-op office', checkpoint: true },
                sc([['cp_mb_maddox', 'You people. Take half of it. Take a farm, take two. In ten years this county is a feedlot either way.'], [0, 'Not this year.'], ['cp_mb_maddox', 'Every year somebody says not this year.']]),
                { type: 'choice', key: 'cp_mb_end', text: 'Choose', prompt: 'The strongbox and the photographs. The sheriff is waiting on the courthouse steps; Maddox is offering the Lindquist farm.', options: [{ v: 'deeds', label: 'Give it all to Sheriff Toller' }, { v: 'farm', label: 'Take the farm and the money' }] },
                { type: 'lose', stars: 2, why: 'A car chase on Route 9 in a thunderstorm', text: 'Lose the state patrol in the rain' },
            ],
            outro: [
                { if: { cp_mb_end: 'deeds' }, lines: [['cp_mb_toller', 'The judge voided every one of those sales this morning. Eleven families get their land back.'], ['me', 'And Maddox?'], ['cp_mb_toller', 'Maddox is in my jail eating Hazel\'s meatloaf. He says it is the best thing that has happened to him all year.']] },
                { if: { cp_mb_end: 'farm' }, lines: [['cp_mb_hazel', 'So you own the Lindquist farm now.'], ['me', 'Mrs. Lindquist lives in the house. Rent free. Forever.'], ['cp_mb_hazel', 'Well. That is something, I suppose.']] },
            ],
        },
        // ---- races and odd jobs
        {
            id: 'cp_mb_sectionline', name: 'Section Line Sprint', kind: 'race', who: null, giver: 'cp_mb_earl',
            at: { district: 'civic', pick: 1 },
            blurb: 'Earl\'s Saturday race on the township roads: straight lines, square corners, three legs against the clock.',
            ring: 'Sprint is on. Three legs on the section roads, gates at the corners. Square corners out here, so brake before them, not in them.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_mb_earl', 'Every road a mile long and dead straight. The corners are what get you.'], ['me', 'And the record?'], ['cp_mb_earl', 'Letty Dorn, in a co-op grain truck. Do not ask me how.']]),
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 3, pace: 16, late: 'Too slow for the section line', text: 'Through the gates before the clock runs out', key: 'mb_section' },
            ],
            outro: [{ lines: [['cp_mb_earl', 'Not bad. You took that last corner like you meant it.']] }],
        },
        {
            id: 'cp_mb_fairnight', name: 'Fair Night Shootout', kind: 'race', who: null, giver: 'cp_mb_earl', needs: ['cp_mb_sectionline'],
            at: { district: 'civic', pick: 2 },
            blurb: 'The night of the county fair: four legs from the fairground out round the farms and back, against two local boys in pickups.',
            ring: 'Fair night race. Two of the Rummel brothers want a go at you. Four legs. Loser buys the funnel cakes.',
            reward: { tier: 'medium' },
            steps: [
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 4, pace: 16, rivals: 2, late: 'The Rummels were back at the fair first', text: 'Beat the Rummel brothers round the farms', key: 'mb_fair' },
            ],
            outro: [{ lines: [['cp_mb_earl', 'The Rummels have not lost on fair night since the tractor pull burned down. They will want a rematch.']] }],
        },
        {
            id: 'cp_mb_seedcorn', name: 'Fell Off the Wagon', kind: 'job', who: null, giver: 'cp_mb_vern',
            at: { district: 'villas', pick: 2 },
            blurb: 'Vern\'s hired man drove the seed wagon home with the tailgate down. Six sacks of seed corn are lying along the township road.',
            ring: 'Afternoon. My hired man brought the seed wagon home with the gate open. Six sacks along the road somewhere. Planting is Monday.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_mb_vern', 'Six sacks. Fifty pounds each. Somewhere between here and the co-op.'], ['me', 'He did not notice?'], ['cp_mb_vern', 'He had the radio on. Ball game.']]),
                { type: 'hunt', at: { district: 'villas', from: 'start', dist: [200, 500] }, n: 6, r: 70, item: 'parcel', text: 'Find the six sacks of seed corn along the road', label: 'The seed sacks', checkpoint: true },
                { type: 'goto', at: { same: 'start' }, text: 'Bring them back to Vern', r: 10, label: 'Vern' },
            ],
            outro: [{ lines: [['cp_mb_vern', 'All six. The hired man is walking to work for a week.']] }],
        },
        {
            id: 'cp_mb_archrun', name: 'Welcome to Millbrook', kind: 'job', who: null, giver: 'cp_mb_earl', needs: ['cp_mb_sectionline'],
            at: { district: 'villas', pick: 3 },
            blurb: 'State Route 9 runs dead flat past the welcome arch. Earl keeps a radar gun and a chalkboard at the diner.',
            ring: 'Route 9 is dry and empty. Go through the arch at a hundred and twenty and your name goes on Hazel\'s board.',
            reward: { tier: 'small' },
            steps: [
                { type: 'stunt', at: { landmark: 'city_mb_arch' }, speed: 120, r: 90, secs: 120, late: 'No speed on the board today', text: 'Hit 120 km/h through the welcome arch on Route 9', label: 'The welcome arch' },
            ],
            outro: [{ lines: [['cp_mb_earl', 'On the board, right under the pie prices. Do not tell the sheriff.']] }],
        },
        {
            id: 'cp_mb_judgeride', name: 'Her Honor Is Late', kind: 'job', who: null, giver: 'cp_mb_cordelia',
            at: { district: 'villas', pick: 4 },
            blurb: 'Judge Haines is judging the pies at the fair at two, and her Buick will not start. Somebody has to drive her.',
            ring: 'Hello? This is Cordelia Haines. My car has died in the driveway and I am judging the pie contest at two o\'clock. Could you possibly?',
            reward: { tier: 'small' },
            steps: [
                { type: 'goto', at: { district: 'villas', from: 'start', dist: [200, 500] }, text: 'Drive to Judge Haines\'s farmhouse', car: true, r: 16, label: 'Judge Haines', checkpoint: true },
                { type: 'pickup', at: { same: 'prev' }, person: 'cp_mb_cordelia', text: 'Pick up the judge', label: 'The judge' },
                sc([['cp_mb_cordelia', 'Forty-one years on the bench and I have never once been late. Do not let today be the first.'], ['me', 'Hold on to something.'], ['cp_mb_cordelia', 'I have been holding on to something since the Carter years.']]),
                { type: 'dash', at: { landmark: 'city_mb_fair' }, pace: 11, late: 'The pies were judged without her', text: 'Get the judge to the fairground before two', car: true, r: 18, label: 'The fairground', checkpoint: true },
            ],
            outro: [{ lines: [['cp_mb_cordelia', 'One minute to spare. Thank you, dear. The rhubarb is going to lose, and I want to see her face.']] }],
        },
        {
            id: 'cp_mb_pierun', name: 'Blue Ribbon Run', kind: 'side', who: null, giver: 'cp_mb_hazel',
            at: { district: 'old', pick: 4 },
            blurb: 'Hazel\'s cherry pie is entered at the fair, the fair is in ten minutes, and her delivery van has a flat. The pie must arrive whole.',
            ring: 'It is Hazel. My pie is due at the fair and the van has a flat. I need somebody with a steady foot and no potholes in their soul.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_mb_hazel', 'Four years second place to Dot Rummel. Not this year.'], ['me', 'It is a pie, Hazel.'], ['cp_mb_hazel', 'It is a cherry lattice with lard crust, and it is going in the front seat with a seat belt on.']]),
                { type: 'steal', at: { from: 'start', dist: [30, 90] }, car: 'van', paint: 0xd8d4cc, text: 'Take the diner\'s spare van out back (Hazel said yes)', label: 'The diner van' },
                { type: 'pickup', at: { same: 'start' }, item: 'gear', text: 'Collect the pie from the diner kitchen', label: 'The pie' },
                { type: 'deliver', at: { landmark: 'city_mb_fair' }, what: 'car', secs: 240, maxDamage: 1.2, text: 'Get the pie to the fairground without a scratch', label: 'The pie tent' },
            ],
            outro: [{ lines: [['cp_mb_hazel', 'Blue ribbon! Dot Rummel looked like she swallowed a lemon. Free coffee for life, and I mean it.']] }],
        },
    ],
};
