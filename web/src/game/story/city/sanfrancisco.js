// San Francisco's story (round 30): "Fault Line". Five missions for Espie, Sefa, Ondine and Anselm.
//
// Corwin Ashgrove's start-up buys whole streets of the old row houses through a hundred little companies, then has the
// city condemn them as unsafe for the next earthquake and empties them. The four are hired one by one by a tenants'
// organiser to find out how the condemnations are signed. The turn: the survey that condemns the houses is forged, and
// the same company holds the city's contract to "make them safe"; and when a real quake comes, Ashgrove means to blame
// its damage on the four, whose names are already on his security reports. The end, on the morning the ground moves:
// the proof goes to a fraud inspector at City Hall, or the four keep the deeds. Every place is a rule (a kind of
// district, a landmark by its id, the map's own spots). Plain data: only prices.js is imported.

import { usd } from '../../prices.js';

const sc = (lines, at) => ({ type: 'scene', lines, at });

// (round 31: 2026 dollars, prices.js)
export default {
    city: 'sanfrancisco', title: 'Fault Line', endingFlag: 'sf_end',
    blurb: 'The old painted houses are being condemned one street at a time, and a start-up in SoMa is buying every one. A tenants\' organiser wants to know who signs the papers.',
    cast: {
        sf_honora: { name: 'Honora Quist', roster: 'office_05', role: 'runs a tenants\' union out of the back of a laundromat in the Mission', color: '#ffc837', bye: 'If they knock on your door with a clipboard, do not open it. Call me.' },
        sf_corwin: { name: 'Corwin Ashgrove', roster: 'office_10', role: 'founder of Keystone Habitat, a start-up that buys the city one row house at a time', color: '#ff7a3d' },
        sf_rudd: { name: 'Rudd Kessler', roster: 'mechanic_03', role: 'Ashgrove\'s head of "community safety": ex-police, private badges, no paperwork', color: '#9aa3ad' },
        sf_ishida: { name: 'Inspector Lorna Ishida', roster: 'police_03', role: 'a fraud inspector at City Hall who has been counting condemnation notices', color: '#00abeb', bye: 'Keep your heads down. And do not bring me anything you stole without telling me how.' },
    },
    endings: {
        sf_clear: { name: 'Clear Day', text: 'Inspector Ishida carries the forged surveys up the steps of City Hall the morning after the quake. The condemnations are torn up, street by street; Keystone Habitat\'s name comes off a tower in SoMa and a wing of the hospital. Honora\'s laundromat gets its lease back, and the painted row on the square is still painted.' },
        sf_fog: { name: 'Fogbound', text: 'The quake takes the blame for everything, the way the fog takes the bridge. The deeds go into a drawer in a warehouse in Dogpatch. Out in the Excelsior four people quietly own forty row houses, charge the old rents, and ask nobody\'s permission for anything.' },
    },
    missions: [
        {
            id: 'sf_hillstart', name: 'Hill Start', who: [0], giver: 'sf_honora',
            at: { district: 'midtown', pick: 1 },
            blurb: 'Honora needs the courier van that carries Keystone\'s condemnation notices. Espie drove vans on these hills for nine years and never once rolled back.',
            ring: 'Esperanza? Honora Quist, from the laundromat. Keystone sends its notices round in a van every morning, and three of my families got one yesterday. I want the next batch before it gets delivered. Come to Union Square.',
            reward: { money: usd('reward', 1800), rep: 10 },
            steps: [
                sc([['sf_honora', 'White van, no name on it. It parks by the square while the driver buys coffee. Inside are the notices for next week, and the survey every one is signed against.'], [0, 'And then?'], ['sf_honora', 'Then you get it over the hill and down to the Mission before his coffee is cold.'], [0, 'Over the hill. In a van. Fine. I have done it with a fridge in the back.']]),
                { type: 'steal', at: { from: 'start', dist: [60, 150] }, car: 'van', paint: 0xf0f0ec, text: 'Take Keystone\'s courier van', label: 'The van', checkpoint: true },
                { type: 'dash', at: { district: 'blocks', from: 'start', dist: [600, 1000] }, pace: 12, late: 'Keystone\'s men cut you off on the hill', text: 'Get over Nob Hill before Keystone\'s cars catch up', car: true, r: 14, label: 'Over the hill' },
                sc([[0, 'There is a box of notices in the back. And a survey folder with the same engineer\'s signature on every page.'], ['sf_honora', 'Bring it all. And do not stop on a hill, Esperanza. The handbrake on that van is a rumour.']]),
                { type: 'deliver', at: { district: 'old', pick: 2 }, what: 'car', leave: true, maxDamage: 1.4, text: 'Bring the van to Honora\'s laundromat in the Mission', label: 'The laundromat', checkpoint: true },
            ],
            outro: [{ lines: [[0, 'Two hundred houses on the list. Every one inspected on the same day by the same man.'], ['sf_honora', 'One engineer, two hundred houses, one afternoon. Either he can fly, or he never went inside any of them.']] }],
        },
        {
            id: 'sf_bridgecrew', name: 'Bridge Crew', who: [1], giver: 'sf_honora',
            at: { landmark: 'city_sf_redbridge' },
            blurb: 'The engineer who signs the surveys runs a crew on the red bridge. Sefa painted that bridge for fifteen years; he knows when a truck on the deck is carrying the wrong thing.',
            ring: 'Mr Leiataua, Honora Quist. The engineer who condemns our houses is on the red bridge today with a Keystone truck. You know that bridge better than anyone. Come and look.',
            reward: { money: usd('reward', 2400), rep: 12 },
            steps: [
                sc([['sf_honora', 'His name is on every survey. Today he is on the bridge with a truck full of filing boxes. Why does a man take his files out on a bridge?'], [1, 'To drop them in the strait. Fifteen years up there, you learn what goes over the rail. Paint tins. Ex-wives\' letters. Evidence.'], ['sf_honora', 'Then stop the truck before the middle.'], [1, 'Lady, I am going to stop the truck.']]),
                { type: 'goto', at: { from: 'start', dist: [200, 420] }, text: 'Get to the bridge approach before the truck goes out on the deck', car: true, r: 20, checkpoint: true, label: 'The approach' },
                { type: 'chase', at: { same: 'prev' }, car: 'stepvan', paint: 0xf0f0ec, speed: 16, hp: 0.9, text: 'Stop Keystone\'s truck', label: 'The truck' },
                { type: 'pickup', at: { same: 'prev' }, item: 'bag', text: 'Take the boxes of files out of the truck', checkpoint: true },
                { type: 'kill', at: { from: 'prev', dist: [20, 35] }, n: 3, accuracy: 0.14, hp: 55, text: 'Kessler\'s men have caught up: get through them', label: 'Kessler\'s men' },
                { type: 'lose', stars: 2, why: 'A truck was run off the road by the bridge', text: 'Lose the police' },
            ],
            outro: [{ lines: [[1, 'The real surveys. The engineer went to every house, and every house passed. Then somebody in an office typed them all again with the word UNSAFE.'], ['sf_honora', 'So the houses are fine. It is the paper that is condemned.'], [1, 'And a company with a contract to make them safe, at a price nobody can pay but Keystone.']] }],
        },
        {
            id: 'sf_gala', name: 'The Rotunda Gala', who: [2], giver: 'sf_honora',
            at: { district: 'villas', pick: 1 },      // (a street of the Marina's side, away from the rotunda: the meeting is not to see her arrive)
            blurb: 'Corwin Ashgrove gives a gala every year at the rotunda by the lagoon. Ondine can shoot a clay off the bluffs at a hundred metres; tonight she only has to take a photograph.',
            ring: 'Ondine? Honora. Ashgrove is at the rotunda tonight with Rudd Kessler. I need the two of them in one picture, and I need it from across the lagoon.',
            reward: { money: usd('reward', 2600), rep: 12 },
            steps: [
                sc([['sf_honora', 'Kessler is ex-police. He signs Keystone\'s "safety reports", the ones that say the tenants were threatening. I want him and Ashgrove together.'], [2, 'A lagoon, a crowd in black ties, and fog coming in off the strait. I have shot in worse light.'], ['sf_honora', 'Photograph, Ondine. Not shot.'], [2, 'I heard you the first time.']]),
                { type: 'photo', at: { landmark: 'city_sf_rotunda' }, person: 'sf_corwin', person2: 'sf_rudd', range: 70, near: 11, text: 'Photograph Ashgrove and Kessler at the gala (do not get close)', label: 'The gala', checkpoint: true },
                { type: 'pickup', at: { from: 'prev', dist: [25, 50] }, item: 'case', text: 'Kessler left a briefcase in his car: take it' },
                { type: 'kill', at: { from: 'prev', dist: [25, 45] }, n: 3, accuracy: 0.15, text: 'You were seen: put down Kessler\'s men', label: 'Kessler\'s men', checkpoint: true },
                { type: 'lose', stars: 2, why: 'Shots fired at a gala in the Marina', gun: true, text: 'Lose the police' },
            ],
            outro: [{ lines: [[2, 'Security reports. Dozens of them, written before anything happened. Four names come up on every one.'], ['sf_honora', 'Whose?'], [2, 'A van driver. A bridge painter. A harbour cop who lost her badge. And a boy who fits door locks. Ours, Honora. He has been writing us in for a month.']] }],
        },
        {
            id: 'sf_badge', name: 'Every Door', who: [3], giver: 'sf_honora',
            at: { district: 'towers', pick: 2 },
            blurb: 'Keystone keeps its real books on its own server in a tower downtown. Anselm built the badge system for that building, and his old badge still opens every door he ever fitted.',
            ring: 'Anselm, it is Honora. You fitted the doors at Keystone\'s tower. I need what is on their server, before the next notices go out.',
            reward: { money: usd('reward', 3000), rep: 14 },
            steps: [
                sc([['sf_honora', 'The forged surveys were typed somewhere. The money for the "safety" contract went somewhere. It is all on their own machine.'], [3, 'They never took my badge off the system. Nobody ever does. They just change the name on the door.'], ['sf_honora', 'There is an inspector at City Hall, Lorna Ishida. She has been counting the notices too. Take it to her, nobody else.'], [3, 'City Hall. I will wear a tie.']]),
                { type: 'enter', at: { district: 'towers', from: 'start', dist: [150, 320] }, text: 'Get into Keystone\'s offices with the old badge', label: 'The offices', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 6, secs: 16, text: 'Copy the books from Keystone\'s server', label: 'The server' },
                { type: 'escape', dist: 180, text: 'Walk out like the man who fits the locks' },
                { type: 'deliver', at: { landmark: 'city_sf_cityhall' }, what: 'any', clean: true, r: 14, text: 'Take the books to Inspector Ishida at City Hall', label: 'Inspector Ishida', checkpoint: true },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [['sf_ishida', 'Two hundred notices in a year, and every one of them cited the same fault line. There is no fault under the Mission. I checked.'], [3, 'Are you going to arrest him?'], ['sf_ishida', 'When the next quake comes he will move the real surveys out of the city and blame the damage on four people he has been writing up for a month. I want him moving them.']] }],
        },
        {
            id: 'sf_faultline', name: 'Fault Line', who: null, giver: 'sf_ishida',
            at: { district: 'towers', pick: 4 },
            blurb: 'The ground is moving: the quake is here, and Keystone\'s armoured car is taking the real surveys and the deeds out of the city while every siren is busy. All four are needed.',
            ring: 'That was a quake, and a big one. Ashgrove is moving his papers right now, while the city is counting its windows. If you four want your names off his reports, be at the ferry hall before he is.',
            reward: { money: usd('reward', 9000), rep: 30 },
            steps: [
                sc([['sf_ishida', 'He takes them down the Embarcadero in an armoured car, to a boat at the ferry hall. I will be on the water.'], [0, 'Then the car has to stop before the boat. With us behind it.'], [2, 'Kessler\'s men will be on the piers.'], [1, 'And the papers?'], ['sf_ishida', 'Evidence. Every deed, Mr Leiataua. Count them twice.'], [3, 'I will put the forged surveys on every screen in Keystone\'s lobby. Call it a seismic report.']]),
                { type: 'switch', to: 0, at: { same: 'start' }, text: 'Switch to Espie (hold Z): she drives', onStart: [['disaster', 'earthquake']] },
                { type: 'dash', at: { landmark: 'city_sf_ferry' }, pace: 13, late: 'The armoured car got to the waterfront without you', text: 'Get to the ferry hall before the armoured car does (mind the broken streets)', car: true, r: 24, checkpoint: true, label: 'The ferry hall' },
                { type: 'chase', at: { same: 'prev' }, car: 'swat', paint: 0x20242a, speed: 18, hp: 0.8, armoured: true, text: 'Keystone\'s armoured car: run it down', label: 'Armoured car' },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [40, 70] }, text: 'Switch to Ondine (hold Z): Kessler\'s men are getting out' },
                { type: 'kill', at: { same: 'prev' }, n: 4, accuracy: 0.17, spread: 6, text: 'Put down Kessler\'s men', label: 'Kessler\'s men', checkpoint: true },
                { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Switch to Sefa (hold Z): the boxes' },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Haul the boxes of deeds out of the armoured car' },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Anselm (hold Z): the lobby screens' },
                { type: 'hack', at: { same: 'prev' }, len: 5, secs: 16, text: 'Put the forged surveys on the screens in Keystone\'s lobby', label: 'The lobby screens', checkpoint: true },
                sc([['sf_corwin', 'Look at you. Dusty, standing by a car full of my deeds. Keep them. Forty houses, freehold, signed over this morning. I will file the quake claim myself.'], [0, 'You put my name on a report.'], ['sf_corwin', 'And I can take it off. Or you can own a street. Nobody asks who owns a house after an earthquake.']]),
                { type: 'choice', key: 'sf_end', text: 'Choose', prompt: 'The deeds, the forged surveys and Kessler\'s reports. Inspector Ishida is waiting at the water; Ashgrove is offering forty houses.', options: [{ v: 'sf_clear', label: 'Take it all to Inspector Ishida' }, { v: 'sf_fog', label: 'Keep the deeds' }] },
                { type: 'switch', to: 0, at: { same: 'prev' }, text: 'Switch to Espie (hold Z): out to the old shipyards' },
                { type: 'goto', at: { district: 'industry' }, text: 'Run for the old shipyards in Dogpatch', car: true, r: 30, checkpoint: true, label: 'The shipyards', onStart: [['wanted', 3, 'An armoured car was hit on the Embarcadero']] },
                { type: 'lose', text: 'Lose the San Francisco police' },
            ],
            outro: [
                { if: { sf_end: 'sf_clear' }, lines: [['sf_ishida', 'Two hundred forged surveys, counted twice, and a city supervisor\'s brother-in-law in the books. I am going to need a bigger office.'], ['me', 'The fog is lifting.']] },
                { if: { sf_end: 'sf_fog' }, lines: [['sf_honora', 'So Keystone still owns half the Mission on paper, and nobody can find the paper.'], ['me', 'It is in a drawer in Dogpatch. And the rents just went down.']] },
            ],
        },
    ],
};
