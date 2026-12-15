// The story that ties the missions together: "Last Light over Port Meridian".
//
// Four people who owe the city something (Mara, Dez, Lena, Tomas) are brought together by
// Odile Fairweather, who plans jobs from the back of a laundrette in the Old Quarter. The
// jobs lead to Councillor Gideon Marsh, who sells the county's land and its police to the
// highest bidder; Hester Quill, a reporter, wants him exposed; Odile wants him paying her.
//
//   Act 1  Strangers        Meridian County: the four meet and earn Odile's trust
//   Act 2  Paper Trail      Brightwater and Cedar Fork: Marsh's money; who gets the files?
//   Act 3  The Big Score    the heists, and the bridge where Marsh's money changes hands
//   Act 4  Last Light       Odile sells the crew to Marsh. Who goes back for whom?
//
// Story missions of an act open when the act opens (in their order: each needs the one
// before); side missions open with their act and stay open. Choices that matter:
//   trust     (end of Act 2, "Grain of Truth"): the files go to Hester, or to Odile
//   approach  (the Glasshouse heist's approach, chosen on the board)
//   tomas     (the finale): go back for Tomas when Odile's men have him, or take the money and run
// Endings: Clean Break (Hester trusted, Tomas saved), Kingpins (Odile trusted, Tomas
// saved: the crew takes over her network), Last Light (Tomas left behind).

import { usd } from '../prices.js';

export const ACTS = [
    { n: 1, name: 'Strangers', blurb: 'Odile brings four strangers together and finds out what each of them is good for.',
        story: ['prologue', 'fare_game', 'crane_shift', 'long_shot', 'ledger'],
        side: ['chop_classics', 'boardwalk_drop', 'hot_property', 'night_class', 'return_fire'] },
    { n: 2, name: 'Paper Trail', blurb: 'The ledger points out of the city, to golf courses and grain elevators, and to Councillor Marsh.',
        story: ['greens_fees', 'rooftop_exit', 'hard_shoulder', 'grain_truth'],
        side: ['gull_race', 'garden_party', 'lighthouse', 'stormchaser', 'mall_rats', 'harvest_moon', 'quarry_rules', 'sawdust', 'blackpine', 'route27', 'chop_modern'] },
    { n: 3, name: 'The Big Score', blurb: 'Marsh\'s money moves through a bank, a jeweller\'s, a highway and a port. Odile wants all of it.',
        story: ['covered_bridge'], heists: ['glasshouse', 'sparkle', 'route40', 'counting'], side: [] },
    { n: 4, name: 'Last Light', blurb: 'Someone has sold the crew. It ends at the port, one way or another.',
        story: ['last_light'], side: [] },
];
export const ENDINGS = {
    clean: { name: 'Clean Break', text: 'Hester\'s story runs on every front page; Marsh resigns before the police can ask him to. The four split what they have and go their own ways, and the city never learns their names.' },
    kingpins: { name: 'Kingpins', text: 'With Odile gone, her laundrette, her contacts and her debts pass to the four. Marsh pays them now. Port Meridian has new owners, and they are not going anywhere.' },
    lastlight: { name: 'Last Light', text: 'Tomas did not come back from the port. The others count the money in silence, and one by one they leave the city by its different roads.' },
};

// The two missions the campaign adds to the twenty-five: its opening and its end.
const sc = (lines, at) => ({ type: 'scene', lines, at });
// (round 31: 2026 dollars, prices.js)
export const STORY_MISSIONS = [
    {
        id: 'prologue', name: 'Four Strangers', county: 0, who: [0], kind: 'story', giver: 'odile',
        at: { district: 'old', zone: 'old town', pick: 0 },
        blurb: 'A note under the wiper of Mara\'s car: an address in the Old Quarter and a time. Three other people got the same note.',
        reward: { money: usd('reward', 500), rep: 5 },
        steps: [
            sc([['odile', 'Thank you for coming. All four of you, which I did not expect. I had a bet with myself.'], [1, 'Your note said you knew about the container.'], [2, 'Mine said you knew about the last target.'], [3, 'Mine was about a lock I fitted in ninety-eight. A very good lock.'], [0, 'Mine just had my plate number on it. That is how I knew you were serious.'], ['odile', 'I know a little about everyone. That is my trade. Yours is about to change.']]),
            { type: 'goto', at: { district: 'old', zone: 'old town', from: 'start', dist: [200, 400] }, text: 'Follow Odile\'s directions to the lock-up', car: true, r: 16, checkpoint: true, label: 'The lock-up' },
            sc([['odile', 'This is where we keep the things we have not stolen yet.'], [0, 'And what do you need me for?'], ['odile', 'You drive. The others will hear from me. Start with the man who wrecked your taxi.']]),
        ],
    },
    {
        id: 'last_light', name: 'Last Light', county: 0, who: null, kind: 'story', giver: 'hester',
        at: { district: 'docks', zone: 'industrial', pick: 9 },
        blurb: 'Odile calls everyone to the container port for the last split. Somebody else has been told to be there too.',
        reward: { money: usd('reward', 10000), rep: 40 },
        steps: [
            sc([['hester', 'Before you go to the port. Marsh has been buying people all week. Somebody close to you.'], ['me', 'Odile.'], ['hester', 'I did not say that. I would never say that. Out loud.']], undefined),
            { type: 'goto', at: { district: 'docks', zone: 'industrial', from: 'start', dist: [250, 450] }, text: 'Go to the container port for the split', car: true, r: 22, checkpoint: true, label: 'The split' },
            { ...sc([['odile', 'I am sorry. Marsh offered me the whole county, and you were the price. It is a very good county.'], ['me', 'Where is Tomas?'], ['odile', 'In a container on the quay, with two of Marsh\'s men. The money is in my car. You will not have time for both.']]) },
            { type: 'choice', key: 'tomas', text: 'Choose', prompt: 'Odile\'s men have Tomas on the quay. The money is driving away.', options: [{ v: 'save', label: 'Go back for Tomas' }, { v: 'run', label: 'Take the money and run' }] },
            { type: 'kill', if: { tomas: 'save' }, at: { from: 'prev', dist: [60, 120] }, n: 4, accuracy: 0.2, spread: 6, text: 'Get Tomas out: take down Marsh\'s men on the quay', label: 'The quay', checkpoint: true },
            { type: 'chase', if: { tomas: 'run' }, at: { from: 'prev', dist: [40, 80] }, car: 'escalade', paint: 0x0d0d10, speed: 20, hp: 0.9, text: 'Catch Odile\'s car and the money', label: 'Odile\'s car', checkpoint: true },
            { type: 'lose', stars: 3, why: 'Shooting at the container port', gun: true, text: 'Lose the police' },
        ],
        outro: [
            { if: { tomas: 'save' }, lines: [[3, 'You came back. Nobody ever comes back.'], ['me', 'We are not nobody.']] },
            { if: { tomas: 'run' }, lines: [['me', 'Tomas...'], ['hester', 'I am sorry. I heard it on the scanner. I wish I had not.']] },
            { if: { trust: 'hester' }, lines: [['hester', 'The files went out this morning. Marsh is finished. He does not know yet. That is the best part.']] },
            { if: { trust: 'odile' }, lines: [['me', 'Odile is gone. Her people are ours now, whether we like it or not.']] },
        ],
    },
];

// Short scenes after a mission is passed (before the end screen), some of them only for
// the choices made. { lines, if }.
export const OUTROS = {
    fare_game: [{ lines: [['odile', 'You did not kill him. Good. Dead men pay nobody.'], [0, 'What next?'], ['odile', 'Next, you meet the others properly. Wear something you can run in.']] }],
    crane_shift: [{ lines: [['ines', 'They will look for that truck for a week. They will not look in the right place.'], [1, 'Let them look. It is good for them.']] }],
    long_shot: [{ lines: [['hester', 'His visitor is a courier, Abel Strand. And the warehouse belongs to a company Marsh\'s brother runs.'], [2, 'You are going to print it?'], ['hester', 'Not yet. I need the money, not just the faces.']] }],
    ledger: [{ lines: [['odile', 'Two sets of books, and Marsh\'s name in both. Hester would kill for this.'], [3, 'Then do not give it to her.'], ['odile', 'I did not say I would. I never say I would.']] }],
    greens_fees: [{ lines: [['hester', 'An envelope on the fourteenth hole. It is a start. It is never the end.']] }],
    hard_shoulder: [{ lines: [['pell', 'You got my guns back from the police. Marsh will not like that. He sold them to me.']] }],
    covered_bridge: [{ lines: [['odile', 'The tracker leads to every place Marsh keeps his cash. A bank, a jeweller\'s, a van, a port.'], ['me', 'All four?'], ['odile', 'One at a time. We are not animals.']] }],
    glasshouse: [{ if: { approach: 'quiet' }, lines: [['odile', 'Not a shot fired. They will not even know until Monday. Take Monday off.']] }, { if: { approach: 'loud' }, lines: [['odile', 'Every channel in the county is showing that bank. Lie low. And stay off the balcony.']] }],
    counting: [{ lines: [['ines', 'The Tidewater crew counted it for a week. We took it in ten minutes. Less, if they had stayed home.']] }],
};

// The choice at the end of Act 2.
export const TRUST_CHOICE = { type: 'choice', key: 'trust', text: 'Choose', prompt: 'Two copies of Marsh\'s books. Hester will print them; Odile will sell them back to him.', options: [{ v: 'hester', label: 'Give the files to Hester' }, { v: 'odile', label: 'Give the files to Odile' }] };
