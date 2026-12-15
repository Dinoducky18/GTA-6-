// Chicago's story (round 30): "Lake Effect". Five missions for Kasia, Oz, Inge and Iggy.
//
// Alderman Cornelius Dwyer has held his ward, the city's snow contracts and the river's bridge crews for twenty-six
// winters. His ploughs are paid for every snowy night and most of them never leave the yard; the money comes back
// through a towing company, a pizza-oven supplier and a box at the ballpark. A diner owner under the tracks who
// counts the ploughs that do not pass her window starts asking questions, and the four end up holding the proof.
// The turn: Dwyer already knows; he has had the four written into the contracts as the ones who took the money. The
// end, in the first blizzard of the winter, with the bridges up and the lake drive closed: the ledgers go to an
// investigator of the city's own inspector, or the four keep the alderman's winter money. Every place is a rule (a
// kind of district, a landmark by its id, the map's own spots). Plain data: only prices.js is imported.

import { usd } from '../../prices.js';

const sc = (lines, at) => ({ type: 'scene', lines, at });

// (round 31: 2026 dollars, prices.js)
export default {
    city: 'chicago', title: 'Lake Effect', endingFlag: 'chi_end',
    blurb: 'The ward\'s snow ploughs are paid for every winter night and hardly any of them move. Alderman Dwyer has run the snow, the tows and the river bridges for twenty-six years, and he does not like people who count.',
    cast: {
        chi_teddy: { name: 'Teodora Brzezinski', roster: 'office_05', role: 'drove the elevated for thirty years and now runs the all-night diner under its tracks', color: '#ffc837', bye: 'Pie is on the house. Information costs extra.' },
        chi_dwyer: { name: 'Alderman Cornelius Dwyer', roster: 'office_10', role: 'alderman of the river ward for twenty-six winters, who decides whose street gets ploughed', color: '#ff7a3d' },
        chi_szabo: { name: 'Lonnie Szabo', roster: 'mechanic_03', role: 'runs the alderman\'s tow yards and his plough crews, and the men who do the rest', color: '#9aa3ad' },
        chi_abara: { name: 'Investigator Celeste Abara', roster: 'police_03', role: 'an investigator for the city\'s inspector general, who has been after the snow money for three winters', color: '#00abeb', bye: 'Keep your heads down and your receipts. I will be in touch.' },
    },
    endings: {
        chi_thaw: { name: 'The Thaw', text: 'Investigator Abara walks the ledgers, the plough logs and the ballpark photographs into a grand jury room in the spring. The alderman resigns "to spend more time with his family" and the ward\'s streets are ploughed in the order they were meant to be. Kasia gets her medallion back. Teddy puts a picture of the four of them behind the counter.' },
        chi_snowed: { name: 'Snowed In', text: 'The blizzard takes the blame for everything: a lost truck, a closed drive, a bridge stuck open for an hour. Nobody asks where the alderman\'s winter money went. Out by the canal four people own a towing company with six ploughs, all of them running, and a standing order for the ward\'s contract.' },
    },
    missions: [
        {
            id: 'chi_plough', name: 'Plough Route', who: [0], giver: 'chi_teddy',
            at: { district: 'towers', pick: 1 },
            blurb: 'Teddy counts the ploughs that pass her diner on a snowy night. The ward pays for forty. She has seen six. Kasia drove those ploughs for nine winters and knows the yard.',
            ring: 'Kasia? It is Teddy, at the diner. Forty ploughs on the ward\'s bill last night and I counted six out my window. You still know the way into that yard?',
            reward: { money: usd('reward', 1800), rep: 10 },
            steps: [
                sc([['chi_teddy', 'Every plough has a box on the dashboard that records where it went. The ward bills the city for every mile.'], [0, 'And the ones that stay in the yard still bill the miles. I wrote the numbers down once. They took my medallion for it.'], ['chi_teddy', 'So write them down again. With the box.'], [0, 'I will bring you the whole truck.']]),
                { type: 'steal', at: { from: 'start', dist: [60, 150] }, car: 'pickup', paint: 0xe07a1a, text: 'Take one of the ward\'s ploughs that never leaves the yard', label: 'The plough', checkpoint: true },
                { type: 'dash', at: { district: 'midtown', from: 'start', dist: [700, 1100] }, pace: 13, late: 'The yard boss phoned it in stolen', text: 'Get it across the river before the yard boss counts his trucks', car: true, r: 14, label: 'Across the river' },
                sc([[0, 'Three hundred miles on the box since Christmas. The tyres still have the paint marks from the factory.'], ['chi_teddy', 'Bring it somewhere they do not look. My cousin has a garage on the island.']]),
                { type: 'deliver', at: { district: 'industry', pick: 1 }, what: 'car', leave: true, maxDamage: 1.4, text: 'Drive the plough to the garage on the island', label: 'The garage', checkpoint: true },
            ],
            outro: [{ lines: [[0, 'Three hundred miles billed and not one of them driven. And a towing company\'s name on the fuel card.'], ['chi_teddy', 'Szabo Towing. Lonnie Szabo. He tows half the ward and ploughs the other half, and he has never once ploughed my street.']] }],
        },
        {
            id: 'chi_yards', name: 'Under the Tracks', who: [1], giver: 'chi_teddy',
            at: { district: 'industry' },
            blurb: 'Szabo\'s men swap the ploughs\' record boxes at the canal yards before anyone can read them. Oz riveted those yards\' cranes for twenty years and knows which trucks come in heavy.',
            ring: 'Mr Gaines, it is Teddy from the diner under the tracks. Szabo is swapping out the record boxes tonight at the canal yards. You know those yards. Can you be there before they are?',
            reward: { money: usd('reward', 2400), rep: 12 },
            steps: [
                sc([['chi_teddy', 'A van goes round the yards and changes the boxes before the city\'s auditors come. The old boxes go in a bag.'], [1, 'I worked these yards twenty years. A van that comes out heavier than it went in, you can hear it on the tracks.'], ['chi_teddy', 'Then listen for it.'], [1, 'I am going to do more than listen.']]),
                { type: 'goto', at: { district: 'industry', from: 'start', dist: [250, 500] }, text: 'Get to the canal yards before the van leaves', car: true, r: 20, checkpoint: true, label: 'The canal yards' },
                { type: 'chase', at: { same: 'prev' }, car: 'stepvan', paint: 0x2a3a5a, speed: 17, hp: 0.9, text: 'Stop Szabo\'s van', label: 'The van' },
                { type: 'pickup', at: { same: 'prev' }, item: 'bag', text: 'Take the bag of record boxes', checkpoint: true },
                { type: 'kill', at: { from: 'prev', dist: [20, 35] }, n: 3, accuracy: 0.14, hp: 55, text: 'Szabo\'s yard men have caught up: get through them', label: 'The yard men' },
                { type: 'lose', stars: 2, why: 'A van was run off the road at the canal yards', text: 'Lose the police' },
            ],
            outro: [{ lines: [[1, 'Forty boxes. Every one of them says the plough sat in the yard all night. And on the bottom of the bag, an envelope with the alderman\'s seal.'], ['chi_teddy', 'Season tickets. Two seats behind home plate. Why would a man who never goes outside need season tickets?'], [1, 'So he has somewhere to meet people where nobody can hear him.']] }],
        },
        {
            id: 'chi_bleachers', name: 'Bleacher Seats', who: [2], giver: 'chi_teddy',
            at: { district: 'villas', pick: 1 },      // (a street of the north side, a walk from the ballpark: the meeting is not to see her arrive)
            blurb: 'The alderman meets Szabo at the ballpark on game days, in the seats behind home plate. Inge can hit a moving target at four hundred metres in a wind off the lake; a photograph is easier.',
            ring: 'Inge? Teddy. Dwyer and Szabo are at the ballpark this afternoon. I need a picture of the two of them, together, from far enough that nobody turns round.',
            reward: { money: usd('reward', 2600), rep: 12 },
            steps: [
                sc([['chi_teddy', 'They meet at the gate under the red sign before the first pitch. Whatever they settle, they settle there.'], [2, 'I spent eight summers on the lake looking through glass at people who did not want to be seen. I can stand in a crowd.'], ['chi_teddy', 'Szabo hires men who used to be policemen.'], [2, 'So did the marine unit, once.']]),
                { type: 'photo', at: { landmark: 'city_chi_ballpark' }, person: 'chi_dwyer', person2: 'chi_szabo', range: 70, near: 11, text: 'Photograph Dwyer and Szabo outside the ballpark (do not get close)', label: 'The meeting', checkpoint: true },
                { type: 'pickup', at: { from: 'prev', dist: [25, 50] }, item: 'case', text: 'Szabo left a folder on the roof of his car: take it' },
                { type: 'kill', at: { from: 'prev', dist: [25, 45] }, n: 3, accuracy: 0.15, text: 'You were seen: put down Szabo\'s men', label: 'Szabo\'s men', checkpoint: true },
                { type: 'lose', stars: 2, why: 'Shots fired outside the ballpark', gun: true, text: 'Lose the police' },
            ],
            outro: [{ lines: [[2, 'A new contract for the winter, already signed. The ploughing for the whole ward, to a company I have never heard of, with four directors.'], ['chi_teddy', 'And the directors?'], [2, 'A cab driver, an ironworker, a ski instructor and a bridge electrician. He has put us on his paper, Teddy. When the money is found, it is found on us.']] }],
        },
        {
            id: 'chi_bridgehouse', name: 'Bridge House', who: [3], giver: 'chi_teddy',
            at: { district: 'towers', pick: 2 },
            blurb: 'The alderman keeps the real ledgers on a machine in his ward office in the Loop, behind doors whose relays Iggy wired. An investigator has been waiting three winters for them.',
            ring: 'Ignatius, it is Teddy. You did the wiring in the alderman\'s office building. The real books are on his own machine, and there is a woman from the inspector who wants them badly.',
            reward: { money: usd('reward', 3000), rep: 14 },
            steps: [
                sc([['chi_teddy', 'The ledgers are on the alderman\'s own computer: every plough, every tow, every name he wrote in.'], [3, 'I put the relays in that building. The basement door off the loading dock has not locked properly since the flood.'], ['chi_teddy', 'Investigator Abara will meet you at a bridge house on the river. Nobody from the ward goes near the river at night.'], [3, 'I know the bridge houses. I have the keys to two of them still.']]),
                { type: 'enter', at: { district: 'towers', from: 'start', dist: [150, 320] }, text: 'Get into the alderman\'s ward office by the loading dock', label: 'The ward office', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 6, secs: 16, text: 'Copy the ledgers from the alderman\'s machine', label: 'The machine' },
                { type: 'escape', dist: 180, text: 'Walk out like the electrician' },
                { type: 'deliver', at: { landmark: 'city_chi_bridge1' }, what: 'any', clean: true, r: 14, text: 'Take the ledgers to Investigator Abara at the bridge house', label: 'Investigator Abara', checkpoint: true },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [['chi_abara', 'Three winters I have been trying to prove a plough did not move. You brought me the alderman\'s own diary of it.'], [3, 'Are you going to arrest him?'], ['chi_abara', 'When he moves the money. He will move it in the first big snow, when every policeman in the city is pushing cars out of drifts and the drive is closed.']] }],
        },
        {
            id: 'chi_hawk', name: 'The Hawk', who: null, giver: 'chi_abara',
            at: { district: 'towers', pick: 4 },
            blurb: 'The first blizzard of the winter is coming in off the lake. The alderman\'s armoured car is taking his winter money out of the Loop while the city digs out. All four are needed.',
            ring: 'The snow is here. Dwyer is moving his money tonight, under the tracks and across the river. If you four want your names off his contract, be under the elevated before he is.',
            reward: { money: usd('reward', 9000), rep: 30 },
            steps: [
                sc([['chi_abara', 'An armoured car leaves his office, runs under the elevated round the Loop and across the river. I will be at the pier with a boat and a warrant.'], [0, 'Then the car has to stop before the river. With us behind it.'], [2, 'Szabo\'s men will be on the street with the snow shovels.'], [1, 'And the money?'], ['chi_abara', 'Evidence. Every bag, Mr Gaines. Count them twice.'], [3, 'And I will put his ledgers on the boards over the stations. Call it a service announcement.']]),
                { type: 'switch', to: 0, at: { same: 'start' }, text: 'Switch to Kasia (hold Z): she drives', onStart: [['disaster', 'snowstorm']] },
                { type: 'dash', at: { landmark: 'city_chi_loop' }, pace: 13, late: 'The armoured car got away under the tracks', text: 'Get under the elevated before the armoured car does (mind the snow)', car: true, r: 24, checkpoint: true, label: 'The elevated' },
                { type: 'chase', at: { same: 'prev' }, car: 'swat', paint: 0x20242a, speed: 18, hp: 0.8, armoured: true, text: 'The alderman\'s armoured car: run it down', label: 'Armoured car' },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [40, 70] }, text: 'Switch to Inge (hold Z): Szabo\'s men are getting out' },
                { type: 'kill', at: { same: 'prev' }, n: 4, accuracy: 0.17, spread: 6, text: 'Put down Szabo\'s men', label: 'Szabo\'s men', checkpoint: true },
                { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Switch to Oz (hold Z): the bags' },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Haul the money bags out of the armoured car' },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Iggy (hold Z): the station boards' },
                { type: 'hack', at: { same: 'prev' }, len: 5, secs: 16, text: 'Put the ledgers on the boards of every station on the loop', label: 'The station boards', checkpoint: true },
                sc([['chi_dwyer', 'Look at you. Four snowmen standing round my car. Keep the bags. Keep the contract, it has your names on it already. I will sign the ploughing over to you myself.'], [0, 'You put my name on your stolen money.'], ['chi_dwyer', 'And I can take it off. Or you can plough the ward for the next twenty years. Nobody in this city asks where the snow money goes, as long as the street is clear.']]),
                { type: 'choice', key: 'chi_end', text: 'Choose', prompt: 'The bags, the ledgers and the photographs. Investigator Abara is waiting at the pier; the alderman is offering the ward\'s ploughing.', options: [{ v: 'chi_thaw', label: 'Take it all to Investigator Abara' }, { v: 'chi_snowed', label: 'Keep the money and the contract' }] },
                { type: 'switch', to: 0, at: { same: 'prev' }, text: 'Switch to Kasia (hold Z): out to the pier' },
                { type: 'goto', at: { landmark: 'city_chi_pier' }, text: 'Run for the pier through the blizzard', car: true, r: 30, checkpoint: true, label: 'Festival Pier', onStart: [['wanted', 3, 'An armoured car was hit under the elevated']] },
                { type: 'lose', text: 'Lose the Chicago police' },
            ],
            outro: [
                { if: { chi_end: 'chi_thaw' }, lines: [['chi_abara', 'Eleven bags, counted twice, and a ledger with half the ward\'s precinct captains in it. I am going to need a bigger office.'], ['me', 'It stopped snowing.']] },
                { if: { chi_end: 'chi_snowed' }, lines: [['chi_teddy', 'So the alderman still decides whose street gets ploughed.'], ['me', 'Not any more. We do. And yours is first.']] },
            ],
        },
    ],
};
