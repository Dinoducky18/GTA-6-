// Atlanta's story (round 22): "Second Unit". Five missions for Dee, Otis, June and Zay.
//
// A film that never finishes shooting closes streets with its permits; behind the closed streets real money
// moves, in picture trucks, out to the counties. The turn: the last scene on the call sheet is a real robbery,
// and the four are cast as the ones who did it. The end, out in the county: the footage goes to a deputy
// who cannot be bought, or the four keep the trucks. Every place is a rule. Plain data: only prices.js is imported.

import { usd } from '../../prices.js';

const sc = (lines, at) => ({ type: 'scene', lines, at });

// (round 31: 2026 dollars, prices.js)
export default {
    city: 'atlanta', title: 'Second Unit', endingFlag: 'atl_end',
    blurb: '"Peachtree Burning" has been shooting for two years and nobody has seen a frame. Its trucks leave the city heavy and come back light.',
    cast: {
        atl_lottie: { name: 'Lottie Greenaway', roster: 'office_02', role: 'locations manager on "Peachtree Burning", who signs the street closures', color: '#ffc837', bye: 'I am scouting a real film now. It has an ending and everything.' },
        atl_varnell: { name: 'Hollis Varnell', roster: 'office_10', role: 'the producer: two years of shooting and not one frame shown', color: '#ff7a3d' },
        atl_cricket: { name: 'Cricket Dunlavy', roster: 'biker_04', role: 'runs the second unit: the stunt men, the trucks, the things that happen off camera', color: '#9aa3ad' },
        atl_pruitt: { name: 'Deputy Carol-Ann Pruitt', roster: 'police_03', role: 'a Cobb County deputy who counts the trucks that pass her speed trap', color: '#00abeb', bye: 'Drive careful. I know every one of your plates now.' },
    },
    endings: {
        burn: { name: 'Roll Credits', text: 'Deputy Pruitt walks the footage into a courtroom herself. Varnell\'s picture closes, the street closures stop, and a note in a studio file says the wreck on the Connector was never Dee\'s fault. Nobody makes a film about it.' },
        wrap: { name: 'That Is a Wrap', text: 'The picture trucks keep their paint and change their drivers. Varnell leaves the state with his name on nothing. Out in the counties four people own a film company that has never shot a frame, and does very well.' },
    },
    missions: [
        {
            id: 'atl_picture', name: 'Picture Car', who: [0], giver: 'atl_lottie',
            at: { district: 'towers', pick: 1 },
            blurb: 'Lottie needs a driver who can hit a mark on a closed street. The studio says Dee is uninsurable. Lottie did not ask the studio.',
            ring: 'Delphine Whitlow? Lottie Greenaway, locations. I have a closed street, a picture car and nobody who can drive it. Come downtown.',
            reward: { money: usd('reward', 1800), rep: 10 },
            steps: [
                sc([['atl_lottie', 'One run, one take. Down the closed street and onto the mark before the light goes.'], [0, 'The last time I drove for a studio they hung a wreck on me.'], ['atl_lottie', 'I read the file. It did not add up, which is why I called you and not somebody cheaper.'], [0, 'What is the picture?'], ['atl_lottie', 'Two years and I could not tell you. Drive.']]),
                { type: 'steal', at: { from: 'start', dist: [60, 150] }, car: 'muscle', paint: 0x7a1016, text: 'Get in the picture car', label: 'The picture car', checkpoint: true },
                { type: 'dash', at: { district: 'old', from: 'start', dist: [700, 1100] }, pace: 13, late: 'The light went: no take', text: 'Hit the mark at the end of the closed street before the light goes', car: true, r: 14, label: 'The mark' },
                sc([[0, 'Cut? Anybody? There is no camera on this street, Lottie.'], ['atl_lottie', 'There never is. Bring the car to base camp. And Dee: look in the trunk before you hand over the keys.']]),
                { type: 'deliver', at: { district: 'foundry', pick: 1 }, what: 'car', leave: true, maxDamage: 1.4, text: 'Drive the picture car to base camp', label: 'Base camp', checkpoint: true },
            ],
            outro: [{ lines: [[0, 'Four prop bags in the trunk. Bank straps on the bills. Real ones.'], ['atl_lottie', 'I close the streets. I never asked what for. I am asking now.']] }],
        },
        {
            id: 'atl_ramp', name: 'Ground Stop', who: [1], giver: 'atl_lottie',
            at: { district: 'industry', pick: 0 },
            blurb: 'The grip trucks load at the rail yards and are never weighed. Otis threw bags for twenty-two years: he knows what a heavy one looks like.',
            ring: 'Mr Greer, Lottie Greenaway. Dee says you can tell what is in a truck by how it sits. I have a truck for you to look at.',
            reward: { money: usd('reward', 2400), rep: 12 },
            steps: [
                sc([['atl_lottie', 'That grip truck goes out tonight. Cable and stands, the manifest says.'], [1, 'Cable does not sit a truck down on its springs like that. That is paper. A lot of paper.'], ['atl_lottie', 'Can you stop it?'], [1, 'Ma\'am, I stopped a seven-thirty-seven once. It was an accident, but I did it.']]),
                { type: 'goto', at: { district: 'industry', from: 'start', dist: [250, 500] }, text: 'Get to the yard gate before the truck leaves', car: true, r: 20, checkpoint: true, label: 'The yard gate' },
                { type: 'chase', at: { same: 'prev' }, car: 'stepvan', paint: 0xe8e4da, speed: 17, hp: 0.9, text: 'Stop the grip truck', label: 'Grip truck' },
                { type: 'pickup', at: { same: 'prev' }, item: 'bag', text: 'Take one of the bags from the back', checkpoint: true },
                { type: 'kill', at: { from: 'prev', dist: [20, 35] }, n: 3, accuracy: 0.14, hp: 55, text: 'Cricket\'s stunt men have caught up: get through them', label: 'The second unit' },
                { type: 'lose', stars: 2, why: 'A truck was run off the road', text: 'Lose the police' },
            ],
            outro: [{ lines: [[1, 'Deposit slips. A cash depot on the south side, every date a day they closed a street.'], ['atl_lottie', 'My closures. I signed every one of them.']] }],
        },
        {
            id: 'atl_smoke', name: 'Smoke Point', who: [2], giver: 'atl_lottie',
            at: { landmark: 'city_atl_beltline' },
            blurb: 'Varnell takes his meetings by the market on the BeltLine. June\'s barbecue truck is parked there every day, and nobody looks at the cook.',
            ring: 'June? Lottie. Hollis Varnell meets someone by the market at noon. You are already parked there. I need a picture, not brisket.',
            reward: { money: usd('reward', 2600), rep: 12 },
            steps: [
                sc([['atl_lottie', 'He meets Cricket by the market. Whatever the last scene is, they plan it there.'], [2, 'Two tours watching men through glass. I can watch one more over a smoker.'], ['atl_lottie', 'Do not get close. Cricket hires people who used to do your job.'], [2, 'Nobody used to do my job.']]),
                { type: 'photo', at: { landmark: 'city_atl_pcm' }, person: 'atl_varnell', person2: 'atl_cricket', range: 70, near: 11, text: 'Photograph Varnell and Cricket at the market (do not get close)', label: 'The meeting', checkpoint: true },
                { type: 'pickup', at: { from: 'prev', dist: [25, 50] }, item: 'case', text: 'They left a call sheet on the table: take it' },
                { type: 'kill', at: { from: 'prev', dist: [25, 45] }, n: 3, accuracy: 0.15, text: 'You were seen: put down the second unit', label: 'The second unit', checkpoint: true },
                { type: 'lose', stars: 2, why: 'Shots fired on the BeltLine', gun: true, text: 'Lose the police' },
            ],
            outro: [{ lines: [[2, 'Friday. Scene eighty-eight: an armoured car on the Connector. Doubles wanted: a woman who drives, a big man off the airport ramp, a cook who shoots, a boy with a laptop.'], ['atl_lottie', 'That is not a cast list.'], [2, 'No. That is who the police will be told to look for.']] }],
        },
        {
            id: 'atl_tone', name: 'Room Tone', who: [3], giver: 'atl_lottie',
            at: { district: 'midtown', pick: 2 },
            blurb: 'Every rehearsal of scene eighty-eight was filmed. The footage is in the production office, on a machine Zay wired himself last spring.',
            ring: 'Zay, Lottie. You did the sound install at the production office. I need what is on the edit machine, and I need it before Friday.',
            reward: { money: usd('reward', 3000), rep: 14 },
            steps: [
                sc([['atl_lottie', 'They shot every rehearsal: the trucks, the route, their own faces. Varnell likes to watch his dailies.'], [3, 'I put the speakers in that room. The door sensor is a prop and the camera over the desk is not even plugged in.'], ['atl_lottie', 'Deputy Pruitt, out in Cobb, has been counting those trucks for a year. Take it to her. Nobody in town.'], [3, 'The county. All right. I will bring a jacket.']]),
                { type: 'enter', at: { district: 'midtown', from: 'start', dist: [150, 320] }, text: 'Get into the production office', label: 'Production office', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 6, secs: 16, text: 'Copy the rehearsal footage from the edit machine', label: 'The edit machine' },
                { type: 'escape', dist: 180, text: 'Walk out like the sound guy' },
                { type: 'deliver', at: { district: ['village', 'suburb'], county: 1 }, what: 'any', clean: true, r: 14, text: 'Take the footage out to Deputy Pruitt in the county', label: 'Deputy Pruitt', checkpoint: true },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [['atl_pruitt', 'Forty trucks a month past my radar gun and every one of them doing exactly the limit. Nobody drives the limit.'], [3, 'You going to arrest them?'], ['atl_pruitt', 'On Friday. On my side of the county line, where his friends downtown cannot answer the phone for him.']] }],
        },
        {
            id: 'atl_martini', name: 'The Martini Shot', who: null, giver: 'atl_pruitt',
            at: { district: 'towers', pick: 4 },
            blurb: 'Friday: scene eighty-eight, the last shot of the picture. The armoured car is real, and so is the money. All four are needed.',
            ring: 'It is Friday. Varnell\'s trucks roll at noon. If you four want your names kept off that call sheet, you had best be on the Connector before he is.',
            reward: { money: usd('reward', 9000), rep: 30 },
            steps: [
                sc([['atl_pruitt', 'He hits the armoured car on the Connector and runs the money north, to my county. I will be at the line.'], [0, 'Then the money has to get to the line. With us behind it, not in front.'], [2, 'Cricket\'s people will be on the overpass.'], [1, 'And the cases?'], ['atl_pruitt', 'Evidence. Every one, Mr Greer. Count them twice.'], [3, 'I will put his dailies on every screen he owns. Call it a premiere.']]),
                { type: 'switch', to: 0, at: { same: 'start' }, text: 'Switch to Dee (hold Z): she drives' },
                { type: 'dash', at: { landmark: 'city_atl_connector' }, pace: 13, late: 'Scene eighty-eight was shot without you', text: 'Get to the Connector before the armoured car does', car: true, r: 24, checkpoint: true, label: 'The Connector' },
                { type: 'chase', at: { same: 'prev' }, car: 'swat', paint: 0x20242a, speed: 18, hp: 0.8, armoured: true, text: 'Varnell\'s crew has the armoured car: run it down', label: 'Armoured car' },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [40, 70] }, text: 'Switch to June (hold Z): the second unit is getting out' },
                { type: 'kill', at: { same: 'prev' }, n: 4, accuracy: 0.17, spread: 6, text: 'Put down the second unit', label: 'The second unit', checkpoint: true },
                { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Switch to Otis (hold Z): the cases' },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Haul the cash cases out of the armoured car' },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Zay (hold Z): the playback truck' },
                { type: 'hack', at: { same: 'prev' }, len: 5, secs: 16, text: 'Put the rehearsal footage on the playback truck\'s screens', label: 'Playback truck', checkpoint: true },
                sc([['atl_varnell', 'You are standing next to two million dollars and a truck with my company\'s name on it. Take both. Drive north and do not stop. I will even sign the transfer.'], [0, 'You signed my accident report too.'], ['atl_varnell', 'And I can sign another. Or you can own a film company. Nobody ever checks what a film company carries.']]),
                { type: 'choice', key: 'atl_end', text: 'Choose', prompt: 'The cases, the footage and the picture trucks. Deputy Pruitt is waiting at the county line; Varnell is offering the company.', options: [{ v: 'burn', label: 'Take it all to Deputy Pruitt' }, { v: 'wrap', label: 'Keep the trucks and the company' }] },
                { type: 'switch', to: 0, at: { same: 'prev' }, text: 'Switch to Dee (hold Z): out to the county' },
                { type: 'goto', at: { district: ['village', 'woods', 'suburb'], county: 1 }, text: 'Run for the county line', car: true, r: 30, checkpoint: true, label: 'The county line', onStart: [['wanted', 3, 'An armoured car was hit on the Connector']] },
                { type: 'lose', text: 'Lose the Atlanta police' },
            ],
            outro: [
                { if: { atl_end: 'burn' }, lines: [['atl_pruitt', 'Eleven cases, counted twice. And a film. I have not been to the pictures in years.'], ['me', 'It has a good ending.']] },
                { if: { atl_end: 'wrap' }, lines: [['atl_lottie', 'So I still close streets for a picture nobody is making.'], ['me', 'You close them for us now. And you get paid like a producer.']] },
            ],
        },
    ],
};
