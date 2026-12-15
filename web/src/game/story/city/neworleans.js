// New Orleans' story (round 30): "Second Line". Five missions for Dally, Laz, Vangie and Chill.
//
// The Vasseur family has crowned the king of the city's grandest parade krewe for a hundred years and owns the riverboat
// at the levee. Every Carnival the krewe's float fund, money given by half the city, goes up the river on the boat and
// comes back clean. This year the family means to lose it for good in a fire at the float den, buy up the old social
// clubs of Tremé with it, and put the theft on four people nobody would believe. The turn: the money never left the
// boat. The end, on parade night with a storm on the city and the streets filling: the krewe's books go to a sergeant
// of the harbour police on the river, or the four keep the boat. Every place is a rule (a kind of district, a landmark
// by its id, the map's own spots). Plain data: only prices.js is imported.

import { usd } from '../../prices.js';

const sc = (lines, at) => ({ type: 'scene', lines, at });

// (round 31: 2026 dollars, prices.js)
export default {
    city: 'neworleans', title: 'Second Line', endingFlag: 'nola_end',
    blurb: 'The krewe\'s float fund is missing, the float den has burned, and the Vasseur family says four people took it. Somebody has to march it back.',
    cast: {
        nola_josette: { name: 'Josette Batiste', roster: 'office_05', role: 'runs the Tremé Steppers, a social club and brass band older than the streetcar', color: '#ffc837', bye: 'When you hear the tuba coming round the corner, that is us. Get out of the way or join in.' },
        nola_armand: { name: 'Armand Vasseur IV', roster: 'office_10', role: 'king of the krewe and owner of the riverboat, who has never paid for a drink in his own city', color: '#b27aff' },
        nola_beau: { name: 'Beau Guidry', roster: 'mechanic_03', role: 'the Vasseurs\' fixer on the wharves: deckhands, gate men and men with no names', color: '#9aa3ad' },
        nola_pellerin: { name: 'Sergeant Marguerite Pellerin', roster: 'police_03', role: 'a sergeant of the harbour police who runs a patrol boat on the river', color: '#00abeb', bye: 'Stay off my river after dark. And stay out of my reports.' },
    },
    endings: {
        river: { name: 'Down the River', text: 'Sergeant Pellerin walks the krewe\'s books, the photographs and the boat\'s manifests into a federal courthouse on Ash Wednesday. The Vasseur name comes off a parade, a hospital wing and a riverboat. The Tremé Steppers keep their clubhouse, and the float fund goes back to the people who gave it, a dollar at a time.' },
        krewe: { name: 'King of Carnival', text: 'The storm takes the blame for the den, the floats and the fund. Nobody asks where the money went. Next Carnival a new krewe rolls for the first time, with a brass band out front, a riverboat at the end of the route and four very quiet people on the top float, throwing beads.' },
    },
    missions: [
        {
            id: 'nola_jitney', name: 'Jitney Night', who: [0], giver: 'nola_josette',
            at: { district: 'old', pick: 1 },
            blurb: 'Dally\'s jitney van sits in the city pound on a permit nobody can explain. The Tremé Steppers need a ride to a parade, and there is something in the van that should not be there.',
            ring: 'Odalie? Josette. The band has a parade at noon and no van. Yours is in the pound. Do not ask me how I know which row. Come to the Quarter.',
            reward: { money: usd('reward', 1800), rep: 10 },
            steps: [
                sc([['nola_josette', 'They took your van the same week they took our clubhouse lease. Same lawyer on both papers.'], [0, 'Vasseur money. Everything in this town that gets taken is Vasseur money.'], ['nola_josette', 'Then take something back. The band is waiting on the avenue with a tuba and no patience.'], [0, 'Nobody waits on the avenue with patience, Josette.']]),
                { type: 'steal', at: { from: 'start', dist: [60, 150] }, car: 'van', paint: 0x2a7a4a, text: 'Get your jitney van out of the city pound', label: 'The jitney', checkpoint: true },
                { type: 'dash', at: { district: 'villas', from: 'start', dist: [700, 1100] }, pace: 13, late: 'The parade rolled without the band', text: 'Get to the band on the avenue before the parade rolls', car: true, r: 14, label: 'The band' },
                sc([[0, 'Josette, there is a strongbox under my back seat. It was not there when they towed it.'], ['nola_josette', 'Do not open it on the avenue, baby. Bring it to the clubhouse.']]),
                { type: 'deliver', at: { district: 'blocks', pick: 1 }, what: 'car', leave: true, maxDamage: 1.4, text: 'Take the van to the Steppers\' clubhouse in Tremé', label: 'The clubhouse', checkpoint: true },
            ],
            outro: [{ lines: [[0, 'Doubloons with the krewe\'s crest, a cash count, and a riverboat ticket for every night of Carnival.'], ['nola_josette', 'The krewe moves its money in towed vans so nobody looks twice. They used yours, Odalie. And they will want it back.']] }],
        },
        {
            id: 'nola_wharf', name: 'Pianos on the Wharf', who: [1], giver: 'nola_josette',
            at: { district: 'port' },
            blurb: 'The riverboat takes on crates at the wharves marked as pianos. Laz has carried a thousand pianos up the Quarter\'s stairs; he knows what one weighs, and these do not.',
            ring: 'Lazare, it is Josette. The Vasseur boat is loading pianos at the wharves tonight. Pianos. Come and tell me if they are pianos.',
            reward: { money: usd('reward', 2400), rep: 12 },
            steps: [
                sc([['nola_josette', 'Six crates, six pianos, on a riverboat that has one piano already and nobody to play it.'], [1, 'A baby grand needs four men and a prayer. If two deckhands are lifting it, it is not a piano.'], ['nola_josette', 'Then what is it?'], [1, 'Paper. Heavy paper. Let me go and look.']]),
                { type: 'goto', at: { district: 'port', from: 'start', dist: [250, 500] }, text: 'Get to the wharf gate before the truck leaves', car: true, r: 20, checkpoint: true, label: 'The wharf gate' },
                { type: 'chase', at: { same: 'prev' }, car: 'stepvan', paint: 0x5a2a8a, speed: 17, hp: 0.9, text: 'Stop the truck with the light pianos', label: 'The piano truck' },
                { type: 'pickup', at: { same: 'prev' }, item: 'bag', text: 'Take the driver\'s bag of papers', checkpoint: true },
                { type: 'kill', at: { from: 'prev', dist: [20, 35] }, n: 3, accuracy: 0.14, hp: 55, text: 'Beau\'s gate men have caught up: get through them', label: 'The gate men' },
                { type: 'lose', stars: 2, why: 'A truck was run off the road at the wharves', text: 'Lose the police' },
            ],
            outro: [{ lines: [[1, 'Bills of lading. The crates go up the river full on Monday and come back empty on Friday, every week of Carnival.'], ['nola_josette', 'The float fund. The whole city puts a dollar in a bucket for the parade, and it goes up the river in a piano.'], [1, 'And comes back as a deed to our clubhouse.']] }],
        },
        {
            id: 'nola_parade', name: 'Night Parade', who: [2], giver: 'nola_josette',
            at: { landmark: 'city_nola_square' },
            blurb: 'Armand Vasseur meets his fixer on the riverboat\'s top deck every parade night, in front of ten thousand people who are all looking at the floats. Vangie can watch a gator from a rocking boat; she can watch a man from a levee.',
            ring: 'Evangeline? Josette. Armand Vasseur and Beau Guidry are on the riverboat tonight while the parade goes by. I need a picture of the two of them, and I need it from far off.',
            reward: { money: usd('reward', 2600), rep: 12 },
            steps: [
                sc([['nola_josette', 'Armand meets Beau on the top deck when the big floats pass the square. Everybody is watching the floats.'], [2, 'Not everybody.'], ['nola_josette', 'Do not get close. Beau hires men who used to be police.'], [2, 'I used to hunt things that bite. I will stay on the levee.']]),
                { type: 'photo', at: { landmark: 'city_nola_riverboat' }, person: 'nola_armand', person2: 'nola_beau', range: 70, near: 11, text: 'Photograph Armand and Beau on the riverboat (do not get close)', label: 'The meeting', checkpoint: true },
                { type: 'pickup', at: { from: 'prev', dist: [25, 50] }, item: 'case', text: 'Beau left a folder on the gangway: take it' },
                { type: 'kill', at: { from: 'prev', dist: [25, 45] }, n: 3, accuracy: 0.15, text: 'You were seen: put down Beau\'s men', label: 'Beau\'s men', checkpoint: true },
                { type: 'lose', stars: 2, why: 'Shots fired by the parade route', gun: true, text: 'Lose the police' },
            ],
            outro: [{ lines: [[2, 'A fire plan. The float den burns on Fat Tuesday with the fund "inside it", the insurance pays the krewe, and the money stays on the boat.'], ['nola_josette', 'And the people who set the fire?'], [2, 'Four names. A jitney driver, a piano mover, a swamp guide and a boy who sews beads. They wrote us in, Josette.']] }],
        },
        {
            id: 'nola_vault', name: 'The Krewe\'s Vault', who: [3], giver: 'nola_josette',
            at: { district: 'villas', pick: 2 },
            blurb: 'The krewe keeps its real books in the old mansion where its captains meet. Chill has sewn the king\'s cape in that house for six years, and knows which lock on the back stair nobody has changed since the war.',
            ring: 'Achille, it is Josette. You sew in the krewe\'s house. I need their books, the real ones, before Fat Tuesday.',
            reward: { money: usd('reward', 3000), rep: 14 },
            steps: [
                sc([['nola_josette', 'The books are in the captains\' room. Every crate, every cheque, every name they meant to blame.'], [3, 'The back stair has a lock older than my grandfather. I could open it with a hat pin. I will use a hat pin.'], ['nola_josette', 'There is a sergeant on the river, Marguerite Pellerin. She has been counting that boat\'s crossings. Take it to her at the ferry. Nobody in a suit.'], [3, 'The ferry. I will bring a raincoat.']]),
                { type: 'enter', at: { district: 'villas', from: 'start', dist: [150, 320] }, text: 'Get into the krewe\'s house by the back stair', label: 'The krewe\'s house', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 6, secs: 16, text: 'Copy the krewe\'s books from the captains\' computer', label: 'The captains\' room' },
                { type: 'escape', dist: 180, text: 'Walk out like the man who sews the capes' },
                { type: 'deliver', at: { landmark: 'city_nola_ferry' }, what: 'any', clean: true, r: 14, text: 'Take the books to Sergeant Pellerin at the ferry landing', label: 'Sergeant Pellerin', checkpoint: true },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [['nola_pellerin', 'Forty crossings a Carnival, and that boat never once sits low going up the river. Pianos weigh something, son.'], [3, 'Are you going to arrest him?'], ['nola_pellerin', 'On parade night. On the water, where his friends at City Hall have no say, and when he thinks the storm is hiding him.']] }],
        },
        {
            id: 'nola_secondline', name: 'Second Line', who: null, giver: 'nola_pellerin',
            at: { district: 'towers', pick: 4 },
            blurb: 'Fat Tuesday, and a storm on top of the city: the streets are filling, and the family\'s armoured car is taking the float fund across the river before the den burns. All four are needed.',
            ring: 'The storm is on us. Vasseur moves the fund tonight while the city is watching the parade and the rain. If you four want your names off his fire, be at the bridge before he is.',
            reward: { money: usd('reward', 9000), rep: 30 },
            steps: [
                sc([['nola_pellerin', 'He runs it over the bridge in an armoured car, out to the wharves on the west bank and onto the riverboat. I will be on the water.'], [0, 'Then the car has to stop before the bridge. With us behind it.'], [2, 'Beau\'s men will be on the levee.'], [1, 'And the money?'], ['nola_pellerin', 'Evidence. Every bundle, Mr Charbonnet. Count it twice.'], [3, 'I will put the krewe\'s books on every screen at the dome. Call it a parade.']]),
                { type: 'switch', to: 0, at: { same: 'start' }, text: 'Switch to Dally (hold Z): she drives', onStart: [['disaster', 'cloudburst']] },
                { type: 'dash', at: { landmark: 'city_nola_span' }, pace: 13, late: 'The armoured car got onto the bridge without you', text: 'Get to the bridge before the armoured car does (mind the flooded streets)', car: true, r: 24, checkpoint: true, label: 'The bridge' },
                { type: 'chase', at: { same: 'prev' }, car: 'swat', paint: 0x20242a, speed: 18, hp: 0.8, armoured: true, text: 'The family\'s armoured car: run it down', label: 'Armoured car' },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [40, 70] }, text: 'Switch to Vangie (hold Z): Beau\'s men are getting out' },
                { type: 'kill', at: { same: 'prev' }, n: 4, accuracy: 0.17, spread: 6, text: 'Put down Beau\'s men', label: 'Beau\'s men', checkpoint: true },
                { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Switch to Laz (hold Z): the strongboxes' },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Haul the strongboxes out of the armoured car' },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Chill (hold Z): the dome\'s screens' },
                { type: 'hack', at: { same: 'prev' }, len: 5, secs: 16, text: 'Put the krewe\'s books on the dome\'s screens', label: 'The screens', checkpoint: true },
                sc([['nola_armand', 'Look at you. Soaked to the skin, standing by a car full of my money. Keep it. Take the boat, take the krewe. I will crown one of you king myself.'], [0, 'You put my name on a fire.'], ['nola_armand', 'And I can take it off. Or you can own a riverboat. Nobody counts what a riverboat carries in a hurricane.']]),
                { type: 'choice', key: 'nola_end', text: 'Choose', prompt: 'The strongboxes, the books and the boat\'s manifests. Sergeant Pellerin is waiting on the river; Armand is offering the riverboat and the crown.', options: [{ v: 'river', label: 'Take it all to Sergeant Pellerin' }, { v: 'krewe', label: 'Keep the money and the boat' }] },
                { type: 'switch', to: 0, at: { same: 'prev' }, text: 'Switch to Dally (hold Z): out to the wharves' },
                { type: 'goto', at: { district: 'port' }, text: 'Run for the wharves through the storm', car: true, r: 30, checkpoint: true, label: 'The wharves', onStart: [['wanted', 3, 'An armoured car was hit by the bridge']] },
                { type: 'lose', text: 'Lose the New Orleans police' },
            ],
            outro: [
                { if: { nola_end: 'river' }, lines: [['nola_pellerin', 'Eleven strongboxes, counted twice, and a book with a judge\'s cousin in it. I am going to need a bigger boat.'], ['me', 'It stopped raining. Somebody\'s playing a trumpet.']] },
                { if: { nola_end: 'krewe' }, lines: [['nola_josette', 'So the Vasseur boat still sails, and the Vasseurs are not on it.'], ['me', 'It sails for us now. And the Steppers lead every parade it meets.']] },
            ],
        },
    ],
};
