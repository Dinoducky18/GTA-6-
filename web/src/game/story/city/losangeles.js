// Los Angeles' story (round 22): "The Gag". Five missions for Sol, Oso, June and Cal.
//
// A stunt that goes wrong pays better than a film that comes out: somebody insures pictures and arranges their
// wrecks. Sol's was one of them. The turn: the bolt that failed came from her own rigger's bench. The end, in the
// river channel: the same gag, done right, and the man who sold it standing where everyone can see him.
// Every place is a rule. Plain data: only prices.js is imported.

import { usd } from '../../prices.js';

const sc = (lines, at) => ({ type: 'scene', lines, at });

// (round 31: 2026 dollars, prices.js)
export default {
    city: 'losangeles', title: 'The Gag', endingFlag: 'la_end',
    blurb: 'A rig failed on a night shoot and the insurers wrote Sol off with the car. Somebody was paid that night, and it was not the driver.',
    cast: {
        la_dot: { name: 'Dot Okamura', roster: 'office_03', role: 'a claims adjuster who has paid out on eleven wrecked stunts and believes in two of them', color: '#ffc837', bye: 'My desk is clear. First time in nine years. Go and enjoy the weather.' },
        la_winnie: { name: 'Winnie Arroyo', roster: 'mechanic_01', role: 'a stunt rigger, thirty years of cannons, ramps and cables; she built Sol\'s rig', color: '#00abeb' },
        la_thorne: { name: 'Garrick Thorne', roster: 'office_11', role: 'Thorne Completion: he insures pictures against not being finished', color: '#ff7a3d' },
        la_benny: { name: 'Benny Lachance', roster: 'pilot_03', role: 'a second-unit director who shoots other people\'s crashes', color: '#9aa3ad' },
    },
    endings: {
        expose: { name: 'Print It', text: 'The bolt, the bond and the footage of a gag that did not fail go to every desk in town. Thorne Completion is finished before the week is. Sol\'s name comes off the insurers\' list, and Winnie rigs for her again, with somebody checking the bolts.' },
        payout: { name: 'The Payout', text: 'The gag is written up as a wreck after all, and the bond pays: to four people this time, and a rigger who needed it. Thorne signs because the other paper would put him away. The city never hears a word, which is how it likes its stunts.' },
    },
    missions: [
        {
            id: 'la_rig', name: 'Dead Rig', who: [0], giver: 'la_dot',
            at: { district: 'industry', pick: 1 },
            blurb: 'The car Sol crashed is still in a wrecker\'s yard, held as evidence nobody has looked at. Dot wants it looked at before it is crushed.',
            ring: 'Ms Quintero, my name is Dot Okamura. I paid the claim on your wreck. I should like to see the car before it is crushed on Monday. Unofficially.',
            reward: { money: usd('reward', 1800), rep: 10 },
            steps: [
                sc([['la_dot', 'Eleven stunts have failed on pictures Thorne Completion insured. Eleven payouts. I signed nine.'], [0, 'I know one of them. I was in it.'], ['la_dot', 'Your car is in a yard in the Arts District until Monday. After Monday it is a cube.'], [0, 'I rolled that car down Bunker Hill forty times before it ever went wrong.'], ['la_dot', 'Then you will know what looks different.']]),
                { type: 'goto', at: { district: 'foundry', from: 'start', dist: [400, 800] }, text: 'Drive to the wrecker\'s yard', car: true, r: 18, checkpoint: true, label: 'The yard' },
                { type: 'steal', at: { from: 'prev', dist: [30, 70] }, car: 'muscle', paint: 0x30343a, text: 'Take the wrecked stunt car (it still runs)', label: 'The stunt car', checkpoint: true },
                { type: 'escape', dist: 400, chasers: 2, car: 'suv', text: 'Thorne\'s repo men are behind you: lose them' },
                { type: 'deliver', at: { district: 'industry', pick: 3 }, what: 'car', leave: true, maxDamage: 1.8, text: 'Bring the car to Winnie\'s shop in the Studio District', label: 'Winnie\'s shop' },
            ],
            outro: [{ lines: [['la_winnie', 'Mija. I never thought I would see this car again.'], [0, 'The cannon mount, Winnie. One bolt is new. The other three are yours.'], ['la_winnie', 'Then somebody changed it after it left my bench. Leave it with me.']] }],
        },
        {
            id: 'la_candy', name: 'Candy Paint', who: [1], giver: 'la_dot',
            at: { district: 'blocks', pick: 2 },
            blurb: 'Benny Lachance films the wrecks and keeps the rigs that failed, up in the hills. Oso knows a cut bolt from a sheared one.',
            ring: 'Mr Villalobos? Dot Okamura. I am told you can tell a part that broke from a part that was helped. There is a house in the hills full of both.',
            reward: { money: usd('reward', 2400), rep: 12 },
            steps: [
                sc([['la_dot', 'Benny Lachance directed second unit on nine of the eleven. He keeps souvenirs.'], [1, 'Rigs.'], ['la_dot', 'In a garage under his house in the hills. I cannot ask for a warrant on a feeling.'], [1, 'I built cars for thirty years. I do not need a warrant to look at a bolt.']]),
                { type: 'enter', at: { district: 'villas', pick: 4 }, text: 'Get into Benny\'s place in the hills', label: 'The house in the hills', checkpoint: true },
                { type: 'pickup', at: { same: 'prev' }, item: 'case', text: 'Take the box of rig parts' },
                { type: 'kill', at: { from: 'prev', dist: [20, 35] }, n: 3, accuracy: 0.14, hp: 55, text: 'Benny\'s crew is coming up the drive: get through them', label: 'Benny\'s crew', checkpoint: true },
                { type: 'lose', stars: 2, why: 'Shots fired in the hills', gun: true, text: 'Lose the police' },
            ],
            outro: [{ lines: [[1, 'Nine rigs. Every one with one bolt sawn half through and painted over.'], ['la_dot', 'Can you say whose work?'], [1, 'The paint is a candy red I mixed myself. I sold one tin of it, ever. To a rigger.']] }],
        },
        {
            id: 'la_sixth', name: 'Sixth Street', who: [2], giver: 'la_dot',
            at: { district: 'midtown', pick: 3 },
            blurb: 'Thorne drinks at June\'s bar and takes one call a week outside it. This week June follows the car that comes for him.',
            ring: 'Ms Bak, Dot Okamura. Garrick Thorne drinks in your bar. On Thursdays a car collects him. I should very much like to know where it goes.',
            reward: { money: usd('reward', 2600), rep: 12 },
            steps: [
                sc([['la_dot', 'He meets whoever does the work, once before each job. Never on a phone.'], [2, 'He sings the same song every Thursday and tips ten per cent. I would follow him for nothing.'], ['la_dot', 'The driver checks the mirror.'], [2, 'I shot for a national squad. I can keep still for longer than he can look.']]),
                { type: 'follow', at: { from: 'start', dist: [60, 140] }, to: { landmark: 'city_la_observatory' }, car: 'saloon', paint: 0x101216, speed: 13, near: 13, lose: 180, text: 'Follow Thorne\'s car without being seen', label: 'Thorne\'s car', checkpoint: true },
                { type: 'photo', at: { same: 'prev' }, person: 'la_thorne', person2: 'la_winnie', range: 70, near: 10, text: 'Photograph whoever Thorne meets at the Observatory', label: 'The meeting', checkpoint: true },
                { type: 'escape', dist: 320, text: 'Get down off the hill' },
            ],
            outro: [{ lines: [[2, 'I have the picture. He is handing her an envelope.'], ['la_dot', 'Her?'], [2, 'The rigger. Sol\'s friend. Winnie.']] }],
        },
        {
            id: 'la_burglar', name: 'Burglar No. 2', who: [3], giver: 'la_winnie',
            at: { district: 'deco', pick: 1 },
            blurb: 'Winnie says she will put it right: Thorne keeps the bond for the next "accident" in his office downtown. Cal parks his car every Friday.',
            ring: 'Cal? It is Winnie. Yes. That Winnie. I did it and I will say so, but first I need what is in Garrick Thorne\'s safe, and you have his car keys every Friday.',
            reward: { money: usd('reward', 3000), rep: 14 },
            steps: [
                sc([['la_winnie', 'I cut the bolts. Nine times. He had the note on my shop and I told myself nobody would die.'], [3, 'Sol nearly did.'], ['la_winnie', 'And the next one will. A kid, in the river channel, a jump I am meant to rig to fail. The bond for it is in his safe.'], [3, 'He hands me his keys every Friday and calls me "chief". Three pilots I have played a burglar. I never once got to open anything.']]),
                { type: 'steal', at: { from: 'start', dist: [40, 120] }, car: 'super', paint: 0xd8d8dc, text: 'Take Thorne\'s car from the valet stand (his office keys are on the ring)', label: 'Thorne\'s car', checkpoint: true },
                { type: 'enter', at: { district: 'towers', pick: 2 }, text: 'Get into the Thorne Completion office downtown', label: 'Thorne Completion', checkpoint: true },
                { type: 'crack', at: { same: 'prev' }, secs: 9, text: 'Find the safe and open it', verb: 'open the safe' },
                { type: 'escape', dist: 170, text: 'Leave the way a valet would' },
                { type: 'deliver', at: { district: 'industry', pick: 3 }, what: 'any', clean: true, r: 12, text: 'Bring the bond to Winnie\'s shop', label: 'Winnie\'s shop' },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [['la_winnie', 'Four million if the driver does not walk away. Signed last week.'], [0, 'Then the driver walks away. I will do the jump.'], ['la_winnie', 'Sol...'], [0, 'You rig it. Oso checks every bolt. And then we will see who is insured.']] }],
        },
        {
            id: 'la_gag', name: 'The Gag', who: null, giver: 'la_winnie',
            at: { district: 'industry', pick: 3 },
            blurb: 'The river-channel jump, shot for real: Sol in the car, Winnie\'s rig, and Thorne watching for a wreck that will not come. All four are needed.',
            ring: 'It is today. The channel is dry, the ramp is built and Thorne is bringing his own camera. All four of you, at my shop.',
            reward: { money: usd('reward', 9000), rep: 30 },
            steps: [
                sc([['la_winnie', 'The ramp is under the bridge. He has men on it who expect a bolt to let go at sixty.'], [1, 'It will not. I am fitting my own.'], [2, 'His men on the bridge are mine.'], [3, 'And I am the insurance man from the bond company, come to witness. I have the jacket for it. I have had it since the second pilot.'], [0, 'Then all I have to do is drive.']]),
                { type: 'switch', to: 1, at: { landmark: 'city_la_river' }, text: 'Switch to Oso (hold Z): the ramp' },
                { type: 'plant', at: { landmark: 'city_la_river' }, secs: 6, verb: 'fit the new bolts', bar: 'Fitting four good bolts', text: 'Fit your own bolts to the ramp\'s cannon mount', checkpoint: true },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [50, 90] }, text: 'Switch to June (hold Z): Thorne\'s men are on the bridge' },
                { type: 'kill', at: { from: 'prev', dist: [35, 60] }, n: 4, accuracy: 0.16, spread: 6, text: 'Clear Thorne\'s men off the bridge', label: 'The bridge', checkpoint: true },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Cal (hold Z): the witness' },
                { type: 'hack', at: { same: 'prev' }, len: 5, secs: 16, text: 'Send Thorne\'s own camera feed to Dot Okamura', label: 'Thorne\'s camera' },
                { type: 'switch', to: 0, at: { district: 'industry', from: 'start', dist: [80, 200] }, text: 'Switch to Sol (hold Z): the car is ready' },
                { type: 'dash', at: { landmark: 'city_la_river' }, pace: 15, late: 'You lifted off: the gag needs sixty at the ramp', text: 'Run the channel and hit the ramp at speed', car: true, r: 16, checkpoint: true, label: 'The ramp' },
                sc([[0, 'Four wheels down. Rig held.'], ['la_thorne', 'That was not the stunt I paid for.'], ['la_dot', 'No, Mr Thorne. But I watched it on your camera, and I have your bond in my hand.'], ['la_thorne', 'Then let us be practical. Write it up as a wreck. The bond pays the five of you instead of me, and nobody says "fraud" out loud.']]),
                { type: 'choice', key: 'la_end', text: 'Choose', prompt: 'The cut bolt, the bond and the footage. Thorne will sign the payout over if it is all written up as one more wreck.', options: [{ v: 'expose', label: 'Give everything to Dot: let it be printed' }, { v: 'payout', label: 'Write it up as a wreck and take the payout' }] },
                { type: 'chase', at: { from: 'prev', dist: [50, 110] }, car: 'escalade', paint: 0x0d0d10, speed: 20, hp: 0.9, text: 'Thorne is leaving with the paper: stop his car', label: 'Thorne', checkpoint: true },
                { type: 'lose', stars: 2, why: 'A car was run off the road by the river', text: 'Lose the police' },
            ],
            outro: [
                { if: { la_end: 'expose' }, lines: [['la_dot', 'Eleven files reopened this morning. I have never enjoyed a Monday before.'], ['me', 'Start with number nine. That one is mine.']] },
                { if: { la_end: 'payout' }, lines: [['la_winnie', 'It pays off the shop. I do not deserve that.'], ['me', 'No. But the next kid deserves a rigger who owes nobody.']] },
            ],
        },
    ],
};
