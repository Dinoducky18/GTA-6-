// New Orleans' missions for the Content pack (round 31): the source of missions/neworleans.json. Plain data, checked
// by web/src/game/content/validate.js. Every place is a rule (a kind of district, a landmark by id, the map's own
// spots), never a coordinate; the pay is a tier. The four are the city's own (data/cities/neworleans.js cast: 0 Dally,
// 1 Laz, 2 Vangie, 3 Chill). Original story and names; it sits beside the city's own story ("Second Line") and does
// not repeat it.
//
// "Wrought Iron": the old quarter's cast-iron balconies are disappearing one night at a time, unbolted by men in
// hard hats with a city permit nobody issued. A ghost-tour guide who walks the same streets every night notices first.
// The turn: an architectural salvage dealer, Remy Fontanelle, sells the iron to hotels in other cities as "authentic
// New Orleans", and the next lot comes off the tombs of Saint Louis Cemetery on All Saints' night. The end, on that
// night at the wharves: the iron goes back to the quarter, or the four sell it on.
const sc = (lines, at) => (at ? { type: 'scene', lines, at } : { type: 'scene', lines });

export default {
    format: 1,
    city: 'neworleans',
    cast: {
        cp_no_honorine: { name: 'Honorine Mouton', roster: 'tourist_07', role: 'leads the midnight ghost tour through the quarter and knows the story behind every balcony', color: '#ffc837', bye: 'Walk with the dead, cher. They are better company than most.' },
        cp_no_fontanelle: { name: 'Remy Fontanelle', roster: 'office_07', role: 'an architectural salvage dealer on Magazine Street who sells the city by the pound', color: '#b27aff' },
        cp_no_aucoin: { name: 'Lieutenant Severine Aucoin', roster: 'police_05', role: 'a lieutenant of the quarter\'s police district who has been chasing missing iron for a year', color: '#00abeb', bye: 'Laissez les bons temps rouler. Somewhere else.' },
        cp_no_toussaint: { name: 'Toussaint Melancon', roster: 'biker_02', role: 'runs the levee road races on hot nights and fixes motorbikes in a Bywater yard', color: '#7fd07a', bye: 'Levee is open when the river is low.' },
        cp_no_clotilde: { name: 'Clotilde Rabalais', roster: 'chef_02', role: 'bakes the po\'boy bread for half the corner shops in the city and is never late', color: '#e0a030', bye: 'Crust that shatters, middle like a cloud. That is the rule.' },
        cp_no_aurelien: { name: 'Aurelien Badeaux', roster: 'nightlife_03', role: 'books the brass bands for weddings and drives a long white car when the band is late', color: '#c8a0e0', bye: 'Second line on Saturday. Wear white.' },
        cp_no_bride: { name: 'Celestine Arnaud-Boyd', roster: 'office_02', role: 'a bride whose brass band went to the wrong cathedral', color: '#f4f0e8', bye: 'You are invited. To everything. Forever.' },
        cp_no_ignace: { name: 'Ignace Thibault-Ward', roster: 'street_12', role: 'plans careful jobs from the back of a bar on Decatur Street', color: '#9aa3ad', bye: 'You were never on Decatur.' },
        cp_no_courier: { name: 'Fulbert Lacombe', roster: 'police_08', role: 'the armed courier who walks the casino\'s takings to the night safe', color: '#8a8e94' },
    },
    chains: [
        { id: 'cp_no_story', title: 'Wrought Iron', blurb: 'The quarter\'s iron balconies are vanishing one night at a time, and a ghost-tour guide is the first to notice. Somebody is selling the old city by the pound.', missions: ['cp_no_ghosttour', 'cp_no_westbank', 'cp_no_oakalley', 'cp_no_colonnade', 'cp_no_allsaints'] },
    ],
    missions: [
        {
            id: 'cp_no_ghosttour', name: 'The Midnight Tour', kind: 'story', who: [0], giver: 'cp_no_honorine',
            at: { district: 'old', pick: 1 },
            blurb: 'Honorine\'s ghost tour turned the corner onto Royal Street and found a crew unbolting a balcony off the haunted house. They drove off with it on a flatbed. Dally knows every street that floods and every one that does not.',
            ring: 'Odalie? Honorine, from the ghost tour. They just took the balcony off the Lalande house in front of twelve tourists. The tourists thought it was part of the show. It was not.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_no_honorine', 'Hard hats, a permit on a clipboard, and a flatbed truck with no name on the door. Two hundred years that balcony stood.'], [0, 'Which way?'], ['cp_no_honorine', 'Towards the river and the ferry. You know the short way.'], [0, 'Cher, I know the short way to everywhere.']]),
                { type: 'pickup', at: { from: 'start', dist: [40, 120] }, person: 'cp_no_honorine', text: 'Pick up Honorine on the corner: she saw the truck', label: 'Honorine' },
                { type: 'chase', at: { from: 'prev', dist: [200, 450] }, car: 'boxtruck', paint: 0x4a4e54, speed: 15, hp: 0.85, text: 'Catch the flatbed before it reaches the river', label: 'The flatbed', checkpoint: true },
                { type: 'dash', at: { landmark: 'city_nola_square' }, pace: 12, late: 'The tour went home without its guide', text: 'Get Honorine back to Cathedral Square for the last stop', car: true, r: 16, label: 'Cathedral Square', checkpoint: true },
            ],
            outro: [{ lines: [[0, 'The driver ran. He left his clipboard. "Fontanelle Salvage, West Bank Yards."'], ['cp_no_honorine', 'Fontanelle. He has a shop on Magazine Street full of iron gates. Every one of them has a story, and I know them all.'], [0, 'Then some of those stories are stolen.']] }],
        },
        {
            id: 'cp_no_westbank', name: 'Across the River', kind: 'story', who: [1], giver: 'cp_no_honorine',
            at: { district: 'old', pick: 2 },
            blurb: 'The stolen balcony is in Fontanelle\'s yard across the river, waiting to be cut up for crating. Laz carried a piano up a third-floor stair once. A balcony is a lighter thing.',
            ring: 'Lazare, Honorine. The Lalande balcony is in a yard on the West Bank. They cut them up and crate them on Thursdays. It is Wednesday. You understand me?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_no_honorine', 'Behind the corrugated fence by the railway. A dog, two men, and a torch they cut iron with.'], [1, 'Thirty years moving pianos up stairs built for mules. I can move a balcony.'], ['cp_no_honorine', 'Gently. It is older than both of us together.'], [1, 'Everything in this city is.']]),
                { type: 'goto', at: { district: 'industry', pick: 2, or: { district: 'industry' } }, text: 'Get into Fontanelle\'s yard on the West Bank', r: 18, label: 'The salvage yard', checkpoint: true },
                { type: 'kill', at: { same: 'prev' }, n: 2, accuracy: 0.12, hp: 55, text: 'Fontanelle\'s men are not letting it go', label: 'The yard men' },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Carry the balcony\'s cast-iron panels out of the yard', label: 'The balcony', checkpoint: true },
                { type: 'lose', stars: 1, why: 'A fight in a West Bank yard', text: 'Lose the police' },
            ],
            outro: [{ lines: [[1, 'Forty balconies in that yard. Gates, fences, tomb railings. Tags on every one with a hotel\'s name in another state.'], ['cp_no_honorine', 'He is selling New Orleans to people who have never been here.'], [1, 'At three hundred dollars a pound, the tags say.']] }],
        },
        {
            id: 'cp_no_oakalley', name: 'Under the Oaks', kind: 'setup', who: [2], giver: 'cp_no_aucoin',
            at: { district: 'civic', pick: 2 },
            blurb: 'The quarter\'s police lieutenant has heard about the yard and needs Fontanelle\'s buyer on camera. They meet under the oaks in City Park. Vangie can sit still in a boat for a whole night.',
            ring: 'Ms Landry, Lieutenant Aucoin. Honorine says you can take a photograph from a long way off. Fontanelle meets his buyer under the oaks at sunset. I need them together.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_no_aucoin', 'Linen suit, panama hat, a cane he does not need. The buyer will be the one who looks too hot.'], [2, 'Ten years on the swamp. I can wait for a gator for six hours. A man in a linen suit is easier.'], ['cp_no_aucoin', 'No shooting. I mean it.'], [2, 'Not even the gator?']]),
                { type: 'photo', at: { landmark: 'city_nola_oakalley' }, person: 'cp_no_fontanelle', range: 70, near: 10, text: 'Photograph Fontanelle under the oaks (keep your distance)', label: 'City Park Oak Alley', checkpoint: true },
                { type: 'goto', at: { landmark: 'city_nola_museum' }, text: 'Walk out past the museum like a visitor', r: 16, label: 'The museum', checkpoint: true },
            ],
            outro: [{ lines: [[2, 'He gave the buyer a list. All Saints\' Day: twelve tomb railings from Saint Louis Cemetery.'], ['cp_no_aucoin', 'On All Saints\' Day the families are in the cemeteries whitewashing the tombs. Nobody looks twice at a man with a toolbox.'], [2, 'We need his books.']] }],
        },
        {
            id: 'cp_no_colonnade', name: 'The Colonnade House', kind: 'story', who: [3], giver: 'cp_no_honorine',
            at: { district: 'villas', pick: 1 },
            blurb: 'Fontanelle keeps his showroom and his books in a grand old house in the Garden District. Chill has been inside half the old houses there and none of their owners know it.',
            ring: 'Achille, it is Honorine. Fontanelle keeps his books in the Colonnade House. You know the house. Of course you know the house. You know all the houses.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_no_honorine', 'He has a party there on Fridays. Champagne in the front, ledgers in the back.'], [3, 'My father fixed the lock on that back door in nineteen ninety-two. It still sticks on the third turn.'], ['cp_no_honorine', 'Your father was a careful man.'], [3, 'He was. I am a curious one.']]),
                { type: 'enter', at: { landmark: 'city_nola_mansion' }, text: 'Get into the Colonnade House through the back', label: 'The Colonnade House', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 6, secs: 18, text: 'Copy Fontanelle\'s sales books from the study', label: 'The study' },
                { type: 'escape', dist: 160, text: 'Leave through the garden like a guest who had enough champagne' },
                { type: 'goto', at: { landmark: 'city_nola_frenchmen' }, text: 'Meet Honorine on Frenchmen Street', r: 14, label: 'Frenchmen Street', checkpoint: true },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [[3, 'Six years of sales. Two thousand pieces of this city, sold to lobbies and steakhouses all over the country.'], ['cp_no_honorine', 'And the cemetery?'], [3, 'Tomorrow night. A barge at the wharves takes the lot down the river.']] }],
        },
        {
            id: 'cp_no_allsaints', name: 'All Saints\' Night', kind: 'story', who: null, giver: 'cp_no_aucoin',
            at: { district: 'old', pick: 3 },
            blurb: 'All Saints\' night: candles on the tombs, rain coming up the river, and Fontanelle\'s truck heading for a barge with a century of the city\'s iron. All four are needed.',
            ring: 'Lieutenant Aucoin. His truck is out of the cemetery and heading for the wharves, and my captain says it is a civil matter. I say it is not. I need the four of you.',
            reward: { tier: 'finale' },
            steps: [
                sc([['cp_no_aucoin', 'A grey truck with tomb railings under a tarp. The barge sails at midnight from the wharves.'], [0, 'Then it does not reach the wharves.'], [1, 'Those railings are heavy. They will not run fast.'], [2, 'His men will have guns. They always do.'], [3, 'And Fontanelle will be on the wharf with the barge papers. I want those.']]),
                { type: 'switch', to: 0, at: { same: 'start' }, text: 'Switch to Dally (hold Z): she drives', onStart: [['disaster', 'cloudburst']] },
                { type: 'chase', at: { from: 'start', dist: [200, 450] }, car: 'boxtruck', paint: 0x6a6e74, speed: 15, hp: 0.9, text: 'Stop the truck with the tomb railings before the wharves', label: 'The truck', checkpoint: true },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [40, 70] }, text: 'Switch to Vangie (hold Z): his men are out' },
                { type: 'kill', at: { same: 'prev' }, n: 3, accuracy: 0.15, spread: 6, text: 'Stop Fontanelle\'s men', label: 'Fontanelle\'s men', checkpoint: true },
                { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Switch to Laz (hold Z): the railings' },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Lift the tomb railings out of the truck' },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Chill (hold Z): the barge papers' },
                { type: 'goto', at: { district: 'port', or: { district: 'industry', from: 'prev', dist: [300, 900] } }, text: 'Catch Fontanelle on the wharf with the barge papers', r: 18, label: 'The wharf', checkpoint: true },
                sc([['cp_no_fontanelle', 'Rust and old bolts. The families cannot afford to keep them painted. A hotel in Dallas will polish them every week. I am saving them.'], [3, 'You are selling them.'], ['cp_no_fontanelle', 'In this city, mon ami, that has always been the same thing. Half the barge is yours.']]),
                { type: 'choice', key: 'cp_no_end', text: 'Choose', prompt: 'A century of the city\'s iron. Lieutenant Aucoin is waiting at the cemetery gate; Fontanelle is offering half the barge.', options: [{ v: 'quarter', label: 'Give it all back to the quarter' }, { v: 'barge', label: 'Take half the barge' }] },
                { type: 'lose', stars: 2, why: 'A gunfight on the wharves on All Saints\' night', text: 'Lose the police in the rain' },
            ],
            outro: [
                { if: { cp_no_end: 'quarter' }, lines: [['cp_no_aucoin', 'Every railing tagged, every balcony on a list. The ironworkers\' guild has offered to put them back for free.'], ['cp_no_honorine', 'The Lalande balcony goes up on Monday. I am adding you to the tour.'], ['me', 'As a ghost?'], ['cp_no_honorine', 'As a legend, cher.']] },
                { if: { cp_no_end: 'barge' }, lines: [['cp_no_honorine', 'Half of the old city on its way down the river. I will have to make up new stories for the empty walls.'], ['me', 'Make them good ones.']] },
            ],
        },
        // ---- races, set-ups and odd jobs
        {
            id: 'cp_no_leveerun', name: 'Levee Road', kind: 'race', who: null, giver: 'cp_no_toussaint',
            at: { district: 'blocks', pick: 3 },
            blurb: 'Toussaint\'s race along the river roads on a hot night, with the ships\' lights going by higher than the cars.',
            ring: 'River is low, levee is dry, the night is too hot to sleep. Three legs. Come on down to Bywater.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_no_toussaint', 'Three legs along the river roads. The ships go by up above you. Do not look at them.'], ['me', 'Why not?'], ['cp_no_toussaint', 'Everybody looks at them. That is how I win.']]),
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 3, pace: 15, late: 'Too slow on the levee', text: 'Through the gates before the clock runs out', key: 'no_levee' },
            ],
            outro: [{ lines: [['cp_no_toussaint', 'Not bad. You did not look at the ships. Come back when you want to race me for real.']] }],
        },
        {
            id: 'cp_no_crescentspan', name: 'Crescent Span', kind: 'job', who: null, giver: 'cp_no_toussaint', needs: ['cp_no_leveerun'],
            at: { district: 'towers', pick: 1 },
            blurb: 'The big bridge over the river has a long straight on the approach. Toussaint keeps a list of speeds on the wall of his yard.',
            ring: 'You know the approach to the big bridge? A hundred and twenty on the span and you go on my wall, next to the motorbikes.',
            reward: { tier: 'small' },
            steps: [
                { type: 'stunt', at: { landmark: 'city_nola_span' }, speed: 120, r: 120, secs: 150, late: 'Nothing for the wall tonight', text: 'Hit 120 km/h on the Crescent Span', label: 'Crescent Span' },
            ],
            outro: [{ lines: [['cp_no_toussaint', 'On the wall. Between an old police motorbike and a man who swears he did one fifty. He did not.']] }],
        },
        {
            id: 'cp_no_casinotake', name: 'Night Safe', kind: 'setup', who: null, giver: 'cp_no_ignace',
            at: { district: 'old', pick: 4 },
            blurb: 'An armed courier walks the casino\'s takings from the riverfront to a night safe every night at two. Ignace wants his face and a car that can lose itself in the Warehouse District.',
            ring: 'There is a man who walks a lot of money a short way every night. I would like his picture. And a car nobody will miss. Back of the bar on Decatur.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_no_ignace', 'He stops for a coffee and a beignet on the way back. Every night. Same table.'], ['me', 'A creature of habit.'], ['cp_no_ignace', 'The best kind. Then a dark saloon from a valet stand downtown. Valets never remember a car.']]),
                { type: 'photo', at: { district: 'towers', from: 'start', dist: [200, 700] }, person: 'cp_no_courier', range: 60, near: 8, text: 'Photograph the courier at his coffee table', label: 'The coffee stand', checkpoint: true },
                { type: 'steal', at: { from: 'prev', dist: [100, 250] }, car: 'saloon', paint: 0x2a2a30, text: 'Take a dark saloon from a valet stand', label: 'The saloon', checkpoint: true },
                { type: 'deliver', at: { district: 'foundry', from: 'start', dist: [200, 900] }, what: 'car', leave: true, maxDamage: 1.5, text: 'Leave it in a Warehouse District garage', label: 'The garage' },
            ],
            outro: [{ lines: [['cp_no_ignace', 'A good face and a good car. Now we wait for a rainy Tuesday. In this city, that is never long.']] }],
        },
        {
            id: 'cp_no_wrongcathedral', name: 'Here Comes the Bride', kind: 'job', who: null, giver: 'cp_no_aurelien',
            at: { district: 'villas', pick: 2 },
            blurb: 'The brass band went to the cathedral and the bride went to the church in Uptown. Aurelien\'s long white car has a flat tyre. Somebody has to get the bride to the band.',
            ring: 'Disaster! The band is on the cathedral steps, the bride is in Uptown, and my car has a flat. You have a car? You have a car. Go get the bride.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_no_aurelien', 'Celestine. White dress, a parasol, very angry. Do not mention the band.'], ['me', 'What do I mention?'], ['cp_no_aurelien', 'How beautiful she looks. Then drive.']]),
                { type: 'pickup', at: { from: 'start', dist: [80, 250] }, person: 'cp_no_bride', text: 'Pick up the bride from the wrong church', label: 'The bride' },
                { type: 'dash', at: { landmark: 'city_nola_cathedral' }, pace: 11, late: 'The band went to lunch', text: 'Get her to the cathedral before the band gives up', car: true, r: 16, label: 'The cathedral', checkpoint: true },
            ],
            outro: [{ lines: [['cp_no_aurelien', 'The band played her up the steps and the whole square joined in. You are invited to the reception. You are invited to everything.']] }],
        },
        {
            id: 'cp_no_poboy', name: 'Bread Before Noon', kind: 'job', who: null, giver: 'cp_no_clotilde',
            at: { district: 'blocks', pick: 4 },
            blurb: 'Clotilde\'s delivery van has died and two hundred loaves of po\'boy bread are going stale on the racks. The corner shops open for lunch at eleven.',
            ring: 'My van is dead, my driver is crying, and two hundred loaves are sitting here getting older by the minute. Can you take a load to the shops before lunch?',
            reward: { tier: 'small' },
            steps: [
                { type: 'steal', at: { from: 'start', dist: [30, 90] }, car: 'van', paint: 0xf0ece0, text: 'Take her neighbour\'s van (he said yes, mostly)', label: 'The van' },
                { type: 'pickup', at: { same: 'start' }, item: 'gear', text: 'Load the racks of bread', label: 'The bakery' },
                { type: 'deliver', at: { district: 'blocks', from: 'start', dist: [500, 1200] }, what: 'car', secs: 220, maxDamage: 2, text: 'Get the bread to the corner shops before lunch', label: 'The corner shops' },
            ],
            outro: [{ lines: [['cp_no_clotilde', 'Shrimp, roast beef with the gravy, fried oyster. Every shop had bread by eleven. Take one. Take two. Dressed, of course.']] }],
        },
        {
            id: 'cp_no_lostfound', name: 'Streetcar Lost and Found', kind: 'side', who: null, giver: 'cp_no_honorine',
            at: { district: 'villas', pick: 3 },
            blurb: 'A Carnival crowd on the streetcar line left half its belongings along the avenue. Honorine has promised the streetcar barn she will find the important ones.',
            ring: 'Cher, the streetcar barn called. After the parade, people left their things all along the avenue. Six of them matter. I said I knew someone.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_no_honorine', 'A trumpet case, a wallet, a wedding ring box, two hats with feathers, and a bag of somebody\'s grandmother\'s pralines.'], ['me', 'Which one matters most?'], ['cp_no_honorine', 'The pralines. Obviously.']]),
                { type: 'hunt', at: { landmark: 'city_nola_stcharles', or: { district: 'villas', from: 'start', dist: [200, 500] } }, n: 6, r: 90, item: 'bag', text: 'Find the six lost things along the streetcar avenue', label: 'The avenue', checkpoint: true },
                { type: 'goto', at: { landmark: 'city_nola_carbarn', or: { same: 'start' } }, text: 'Take them to the streetcar barn', r: 14, label: 'The car barn' },
            ],
            outro: [{ lines: [['cp_no_honorine', 'The barn says thank you, the trumpet player says thank you, and the grandmother says one praline is missing.'], ['me', 'Is it?'], ['cp_no_honorine', 'I am not saying.']] }],
        },
    ],
};
