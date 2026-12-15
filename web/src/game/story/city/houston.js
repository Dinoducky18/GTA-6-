// Houston's story (round 23): "High Water". Five missions for Lulu, Tad, Laurel and Bao.
//
// The Vantrease family has run oil, money and favours through the city for ninety years. A container goes missing
// at the turning basin, and the family sends its tow trucks, its barge crews and its men without badges to find it
// before anyone else does. The turn: the container was never stolen; it was emptied by the family itself and
// written off, and the four have been lined up as the thieves. The end, on a storm night with the underpasses
// filling: the proof goes to a county deputy on the channel, or the four keep what was inside. Every place is a
// rule (a kind of district, a landmark by its id, the map's own spots). Plain data: only prices.js is imported.

import { usd } from '../../prices.js';

const sc = (lines, at) => ({ type: 'scene', lines, at });

// (round 31: 2026 dollars, prices.js)
export default {
    city: 'houston', title: 'High Water', endingFlag: 'hou_end',
    blurb: 'A container has gone missing at the turning basin, and every tow truck in Houston is looking for it. The Vantrease family wants it found before anyone opens it.',
    cast: {
        hou_marisela: { name: 'Marisela Ybarra', roster: 'office_05', role: 'runs Northside Wreckers, the last independent tow yard on the city\'s rotation', color: '#ffc837', bye: 'If you see one of my trucks on the Loop, wave. They will not stop. They never stop.' },
        hou_royce: { name: 'Royce Vantrease III', roster: 'office_10', role: 'heir to Vantrease Petroleum, who has never lost anything he could not buy back', color: '#ff7a3d' },
        hou_dutch: { name: 'Dutch Arceneaux', roster: 'mechanic_03', role: 'the family\'s fixer on the Ship Channel: barge crews, gate guards, men with no badges', color: '#9aa3ad' },
        hou_fontenot: { name: 'Deputy Odessa Fontenot', roster: 'police_03', role: 'a county marine-unit deputy who patrols the channel in a flat-bottomed boat', color: '#00abeb', bye: 'Stay off the channel after dark. And stay out of my reports.' },
    },
    endings: {
        dry: { name: 'Dry Land', text: 'Deputy Fontenot walks the manifests, the photographs and the ledgers into a federal courthouse on the morning after the storm. The Vantrease name comes off a hospital wing and a freeway sign. Lulu gets her truck back, and the city\'s rotation goes to the yards that answer the phone at three in the morning.' },
        flood: { name: 'High Water', text: 'The storm takes the blame for everything. The container is written off a second time, and nobody asks where its contents went. Out past the tank farms four people own a barge company with one barge, very good insurance, and no questions.' },
    },
    missions: [
        {
            id: 'hou_rotation', name: 'Wrecker Rotation', who: [0], giver: 'hou_marisela',
            at: { district: 'towers', pick: 1 },
            blurb: 'Marisela\'s best wrecker sits in an impound lot on a parking ticket. Lulu used to drive it. There is a wreck on the freeway with nobody coming for it.',
            ring: 'Lourdes? Marisela. They impounded the big wrecker on a meter ticket, can you believe it. There is a pile-up on the freeway and the family\'s trucks are not answering. Come Downtown.',
            reward: { money: usd('reward', 1800), rep: 10 },
            steps: [
                sc([['hou_marisela', 'The rotation calls go to the Vantrease yards now. Except tonight their trucks are all at the Ship Channel, and a car is on its roof by the interchange.'], [0, 'And my truck is behind a fence on a parking ticket.'], ['hou_marisela', 'Your truck. Listen to her. Get it out, get to the wreck before the family remembers it.'], [0, 'Somebody always remembers.']]),
                { type: 'steal', at: { from: 'start', dist: [60, 150] }, car: 'pickup', paint: 0xd84a1a, text: 'Get Marisela\'s wrecker out of the impound lot', label: 'The wrecker', checkpoint: true },
                { type: 'dash', at: { district: 'midtown', from: 'start', dist: [700, 1100] }, pace: 13, late: 'Another truck got the tow', text: 'Get to the wreck before the family\'s trucks do', car: true, r: 14, label: 'The wreck' },
                sc([[0, 'The driver walked off. Left the keys, left the engine running, left a briefcase.'], ['hou_marisela', 'Hook it and bring it in. Do not open the briefcase on the freeway, Lourdes.']]),
                { type: 'deliver', at: { district: 'industry', pick: 1 }, what: 'car', leave: true, maxDamage: 1.4, text: 'Tow the wreck to the Northside yard', label: 'Northside Wreckers', checkpoint: true },
            ],
            outro: [{ lines: [[0, 'A container seal and a bill of lading from the turning basin. Forty feet of something, signed out by Vantrease Petroleum.'], ['hou_marisela', 'And reported stolen yesterday. Now why would a man driving to report a theft be carrying the seal?']] }],
        },
        {
            id: 'hou_basin', name: 'Turning Basin', who: [1], giver: 'hou_marisela',
            at: { district: 'port' },
            blurb: 'The seal belongs to a container that went off the wharves on a family truck. Tad worked those wharves for twenty years; he knows which trucks leave heavy.',
            ring: 'Mr Broussard, Marisela Ybarra. I have a container seal from your old wharf and a feeling. Come down to the basin before the night shift.',
            reward: { money: usd('reward', 2400), rep: 12 },
            steps: [
                sc([['hou_marisela', 'Their trucks pull out at shift change. One of them is carrying what was in that container.'], [1, 'Twenty years I watched those gates. A chassis that heavy squats on its back axle like a dog sitting down.'], ['hou_marisela', 'Then follow the dog.'], [1, 'Lady, I am going to stop the dog.']]),
                { type: 'goto', at: { district: 'port', from: 'start', dist: [250, 500] }, text: 'Get to the wharf gate before the trucks leave', car: true, r: 20, checkpoint: true, label: 'The wharf gate' },
                { type: 'chase', at: { same: 'prev' }, car: 'stepvan', paint: 0x2a3a5a, speed: 17, hp: 0.9, text: 'Stop the heavy truck', label: 'The heavy truck' },
                { type: 'pickup', at: { same: 'prev' }, item: 'bag', text: 'Take the driver\'s bag of papers', checkpoint: true },
                { type: 'kill', at: { from: 'prev', dist: [20, 35] }, n: 3, accuracy: 0.14, hp: 55, text: 'Dutch\'s gate men have caught up: get through them', label: 'The gate men' },
                { type: 'lose', stars: 2, why: 'A truck was run off the road at the wharves', text: 'Lose the police' },
            ],
            outro: [{ lines: [[1, 'Barge tickets. The container went on a family barge at night, came back empty, and was reported stolen in the morning.'], ['hou_marisela', 'So nothing was stolen. It was moved. Who moves their own cargo and calls it a theft?'], [1, 'Somebody who wants the insurance and somebody else to blame.']] }],
        },
        {
            id: 'hou_rodeo', name: 'Rodeo Night', who: [2], giver: 'hou_marisela',
            at: { landmark: 'city_hou_olddome' },
            blurb: 'Royce Vantrease hosts his friends in a box at the rodeo every year. Laurel knows the grounds from the barrel-racing days, and nobody looks twice at a woman in boots there.',
            ring: 'Laurel? Marisela. Royce Vantrease is at the rodeo tonight with Dutch Arceneaux. I need a picture of the two of them together, and I need it from far away.',
            reward: { money: usd('reward', 2600), rep: 12 },
            steps: [
                sc([['hou_marisela', 'Royce meets Dutch outside the stadium before the bull riding. Whatever they are planning, they plan it there.'], [2, 'I raced barrels in that dome when it still had a roof worth the name. I can stand in a crowd.'], ['hou_marisela', 'Do not get close. Dutch hires men who used to wear badges.'], [2, 'So did I. Mine was greener.']]),
                { type: 'photo', at: { landmark: 'city_hou_stadium' }, person: 'hou_royce', person2: 'hou_dutch', range: 70, near: 11, text: 'Photograph Royce and Dutch outside the stadium (do not get close)', label: 'The meeting', checkpoint: true },
                { type: 'pickup', at: { from: 'prev', dist: [25, 50] }, item: 'case', text: 'Dutch left a folder on the hood of his truck: take it' },
                { type: 'kill', at: { from: 'prev', dist: [25, 45] }, n: 3, accuracy: 0.15, text: 'You were seen: put down Dutch\'s men', label: 'Dutch\'s men', checkpoint: true },
                { type: 'lose', stars: 2, why: 'Shots fired at the rodeo grounds', gun: true, text: 'Lose the police' },
            ],
            outro: [{ lines: [[2, 'A storm plan. When the next big one comes in, the family\'s terminal floods "by accident" and the empty container gets written off twice.'], ['hou_marisela', 'And the people who stole it?'], [2, 'Four names. A tow truck driver, a longshoreman, a game warden, and a boy who fits alarms. They wrote us in, Marisela.']] }],
        },
        {
            id: 'hou_tunnel', name: 'Under Downtown', who: [3], giver: 'hou_marisela',
            at: { district: 'towers', pick: 2 },
            blurb: 'The family keeps its real ledgers on a server in a tower Downtown. Bao fitted that tower\'s alarms and knows the tunnel under the city that the guards forget.',
            ring: 'Bao, Marisela. You did the alarm install at the Vantrease offices. I need what is on their server, and I need it before the next storm.',
            reward: { money: usd('reward', 3000), rep: 14 },
            steps: [
                sc([['hou_marisela', 'The ledgers are on the family\'s own machine. Every barge, every insurance claim, every name they wrote in.'], [3, 'I put the contacts on those doors. The one off the tunnel has been propped open for two years so the guards can smoke.'], ['hou_marisela', 'There is a deputy on the channel, Odessa Fontenot. She has been counting the family\'s barges. Take it to her. Nobody Downtown.'], [3, 'The bayou. All right. I will bring an umbrella.']]),
                { type: 'enter', at: { district: 'towers', from: 'start', dist: [150, 320] }, text: 'Get into the family\'s offices from the tunnel', label: 'The offices', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 6, secs: 16, text: 'Copy the ledgers from the family\'s server', label: 'The server' },
                { type: 'escape', dist: 180, text: 'Walk out like the alarm man' },
                { type: 'deliver', at: { landmark: 'city_hou_cistern' }, what: 'any', clean: true, r: 14, text: 'Take the ledgers to Deputy Fontenot on the bayou trail', label: 'Deputy Fontenot', checkpoint: true },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [['hou_fontenot', 'Sixty barges a year past my boat and not one of them ever sits low in the water. Barges are meant to sit low.'], [3, 'Are you going to arrest them?'], ['hou_fontenot', 'On the storm night. On the water, where his friends Downtown have no say, and when he thinks the rain is hiding him.']] }],
        },
        {
            id: 'hou_flood', name: 'High Water', who: null, giver: 'hou_fontenot',
            at: { district: 'towers', pick: 4 },
            blurb: 'The storm is here: the underpasses are filling, and the family\'s armoured car is taking the real cargo out of the city before its terminal floods. All four are needed.',
            ring: 'The storm is on top of us. Vantrease moves his cargo tonight while the city is under water. If you four want your names off his claim, be on the freeway before he is.',
            reward: { money: usd('reward', 9000), rep: 30 },
            steps: [
                sc([['hou_fontenot', 'He runs it down the freeway in an armoured car, out to the Ship Channel and onto a barge. I will be on the water.'], [0, 'Then the car has to stop before the water. With us behind it.'], [2, 'Dutch\'s men will be on the overpasses.'], [1, 'And the cargo?'], ['hou_fontenot', 'Evidence. Every crate, Mr Broussard. Count them twice.'], [3, 'I will put his ledgers on every screen in his own lobby. Call it a weather report.']]),
                { type: 'switch', to: 0, at: { same: 'start' }, text: 'Switch to Lulu (hold Z): she drives', onStart: [['disaster', 'cloudburst']] },
                { type: 'dash', at: { landmark: 'city_hou_loopsigns' }, pace: 13, late: 'The armoured car got onto the freeway without you', text: 'Get to the freeway before the armoured car does (mind the flooded underpasses)', car: true, r: 24, checkpoint: true, label: 'The freeway' },
                { type: 'chase', at: { same: 'prev' }, car: 'swat', paint: 0x20242a, speed: 18, hp: 0.8, armoured: true, text: 'The family\'s armoured car: run it down', label: 'Armoured car' },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [40, 70] }, text: 'Switch to Laurel (hold Z): Dutch\'s men are getting out' },
                { type: 'kill', at: { same: 'prev' }, n: 4, accuracy: 0.17, spread: 6, text: 'Put down Dutch\'s men', label: 'Dutch\'s men', checkpoint: true },
                { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Switch to Tad (hold Z): the crates' },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Haul the crates out of the armoured car' },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Bao (hold Z): the lobby screens' },
                { type: 'hack', at: { same: 'prev' }, len: 5, secs: 16, text: 'Put the ledgers on the screens in the family\'s lobby', label: 'The lobby screens', checkpoint: true },
                sc([['hou_royce', 'Look at you. Soaked, standing by a car full of my crates. Keep them. Take the barge, take the terminal. I will sign it over and file the storm claim myself.'], [0, 'You put my name on a theft report.'], ['hou_royce', 'And I can take it off. Or you can own a barge company. Nobody checks what a barge carries in a hurricane.']]),
                { type: 'choice', key: 'hou_end', text: 'Choose', prompt: 'The crates, the ledgers and the barge tickets. Deputy Fontenot is waiting on the channel; Royce is offering the barge company.', options: [{ v: 'dry', label: 'Take it all to Deputy Fontenot' }, { v: 'flood', label: 'Keep the crates and the barge' }] },
                { type: 'switch', to: 0, at: { same: 'prev' }, text: 'Switch to Lulu (hold Z): out to the Ship Channel' },
                { type: 'goto', at: { district: 'port' }, text: 'Run for the Ship Channel through the storm', car: true, r: 30, checkpoint: true, label: 'The Ship Channel', onStart: [['wanted', 3, 'An armoured car was hit on the freeway']] },
                { type: 'lose', text: 'Lose the Houston police' },
            ],
            outro: [
                { if: { hou_end: 'dry' }, lines: [['hou_fontenot', 'Fourteen crates, counted twice, and a ledger with a governor\'s cousin in it. I am going to need a bigger boat.'], ['me', 'It stopped raining.']] },
                { if: { hou_end: 'flood' }, lines: [['hou_marisela', 'So the family\'s trucks still answer the rotation, and the family still does not.'], ['me', 'They answer to us now. And your trucks get every call on the Loop.']] },
            ],
        },
    ],
};
