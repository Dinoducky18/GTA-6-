// Las Vegas' story (round 22): "The Soft Count". Five missions for Jaz, Otis, Wren and Theo.
//
// A casino lets its people go a week before their pensions and sends a laundry truck into the desert every
// night. The four mean to take the counting room. The turn: the counting room is empty, and has been for a month;
// what goes to the desert is the staff's own pension fund. The end, out on the sand: the fund goes back to the
// people it belongs to, or the four become the house. The casino floors are the playable ones (game.casino).
// Every place is a rule. Plain data: only prices.js is imported.

import { usd } from '../../prices.js';

const sc = (lines, at) => ({ type: 'scene', lines, at });

// (round 31: 2026 dollars, prices.js)
export default {
    city: 'lasvegas', title: 'The Soft Count', endingFlag: 'lv_end',
    blurb: 'The Roman palace lets its people go the week before their pensions. Every night at four a laundry truck leaves for the desert, heavier than towels.',
    cast: {
        lv_goldie: { name: 'Goldie Fontaine', roster: 'shop_02', role: 'thirty years on the floor with a tray, and now the shop steward for everyone who carries one', color: '#ffc837', bye: 'Sit down, have one on me. No, really: I can afford it now.' },
        lv_kell: { name: 'Leland Kell', roster: 'office_08', role: 'the palace\'s head of surveillance: the eye in the sky', color: '#ff7a3d' },
        lv_dutch: { name: 'Dutch Abernathy', roster: 'office_14', role: 'runs the count room on the graveyard shift', color: '#9aa3ad' },
        lv_ruth: { name: 'Ruth Calderon', roster: 'office_07', role: 'an investigator for the state gaming board, eighteen months from her own pension', color: '#00abeb' },
    },
    endings: {
        fund: { name: 'Paid in Full', text: 'Six hundred people who carried trays, dealt cards and stood by doors get a letter from the gaming board and a cheque that is thirty years late. The palace changes hands. Otis frames his letter and hangs it over the bar where he drinks for free.' },
        house: { name: 'The House Wins', text: 'The fund never comes back from the desert; a casino with new owners does. The four take their seats in the counting room, and the staff get their pensions out of the profits, a little each month, and never learn who pays them.' },
    },
    missions: [
        {
            id: 'lv_towels', name: 'Hot Towels', who: [0], giver: 'lv_goldie',
            at: { landmark: 'city_lv_palace' },
            blurb: 'A laundry truck leaves the palace at four every morning and comes back at six, clean. Goldie wants to know where it goes in between.',
            ring: 'Jaz, honey, it is Goldie from the palace. That laundry truck I told you about goes out tonight. You still drive like you are being paid to?',
            reward: { money: usd('reward', 1800), rep: 10 },
            steps: [
                sc([['lv_goldie', 'Four o\'clock, every night, out of the service dock. Towels, they say.'], [0, 'Towels do not need two men up front and one in the back.'], ['lv_goldie', 'They let Otis go a week before his thirty years. Eleven others this spring. Somebody is saving money and I want to know where they keep it.'], [0, 'I will stay off his bumper. Desert trucks taught me that much: let the other one find the hole.']]),
                { type: 'follow', at: { from: 'start', dist: [60, 140] }, to: { district: 'industry' }, car: 'stepvan', paint: 0xf0f0ec, speed: 13, near: 13, lose: 180, text: 'Follow the laundry truck without being seen', label: 'Laundry truck', checkpoint: true },
                { type: 'photo', at: { same: 'prev' }, range: 65, near: 9, text: 'Photograph the bags being moved to a desert truck', label: 'The transfer', checkpoint: true },
                { type: 'escape', dist: 420, chasers: 2, car: 'pickup', text: 'They saw the flash: lose their pickups' },
            ],
            outro: [{ lines: [[0, 'They move the bags to a truck with long-travel shocks and sand tyres. That one is not going to any laundry.'], ['lv_goldie', 'Where, then?'], [0, 'Out past the last street light. I will know the track when I see it.']] }],
        },
        {
            id: 'lv_rounds', name: 'Eleven Rounds', who: [1], giver: 'lv_goldie',
            at: { landmark: 'city_lv_fountains' },
            blurb: 'The count sheets say what the truck carries. A pit boss who owes Otis will hand them over on the floor, under the eye in the sky.',
            ring: 'Otis, it is Goldie. Ray on the high-limit pit says he will give you the count sheets, but only to you, and only on the floor where it looks like nothing.',
            reward: { money: usd('reward', 2400), rep: 12 },
            steps: [
                sc([['lv_goldie', 'Ray will have the sheets under a rack of chips. You walk past, you say hello, you keep walking.'], [1, 'Twenty years I walked that floor. Kell watched me do it on forty screens.'], ['lv_goldie', 'So he will see an old doorman come to say goodbye.'], [1, 'He will see what he always saw. A blazer. That was his mistake then, too.']]),
                { type: 'enter', at: { landmark: 'city_lv_palace' }, text: 'Walk onto the casino floor of the palace', label: 'The palace', checkpoint: true },
                { type: 'table', game: 'roulette', n: 2, unit: 'spins', label: 'Ray\'s table', text: 'Play two spins at the roulette table while Ray finds the sheets', onStart: [['money', usd('reward', 150)]] },
                { type: 'pickup', at: { from: 'prev', dist: [6, 14], road: 'none' }, item: 'case', text: 'Take the count sheets from under the chip rack' },
                { type: 'kill', at: { from: 'prev', dist: [18, 30] }, n: 3, accuracy: 0.13, hp: 55, text: 'Kell\'s floor men have made you: get through them', label: 'Floor security', checkpoint: true },
                { type: 'lose', stars: 2, why: 'A fight on a casino floor', text: 'Lose the police' },
            ],
            outro: [{ lines: [[1, 'A month of count sheets, Goldie. The drop, the fill, the win. Every line is the same number as the night before.'], ['lv_goldie', 'Nobody wins the same every night.'], [1, 'Nobody counts the same every night either. Somebody is copying the sheet.']] }],
        },
        {
            id: 'lv_edge', name: 'Edge On', who: [2], giver: 'lv_goldie',
            at: { district: 'old', pick: 1 },
            blurb: 'Jaz found the track. At the end of it Kell meets a plane, and Wren can see a playing card edge-on at eighty yards.',
            ring: 'Wren? Goldie. Jaz says the truck meets somebody out on the sand at sunrise. I need to know who, and you are the only one of us who can see that far.',
            reward: { money: usd('reward', 2600), rep: 12 },
            steps: [
                sc([['lv_goldie', 'Kell rides out with the truck himself. Whatever is in those bags, he does not trust anyone else to hand it over.'], [2, 'Twice a night for nine years I split a card at eighty yards. A man holding a bag is not a hard thing to look at.'], ['lv_goldie', 'Just look. Do not split him.'], [2, 'You always spoil the second act.']]),
                { type: 'goto', at: { district: 'forest', county: 2 }, text: 'Drive out along the desert track', car: true, r: 30, checkpoint: true, label: 'The desert track' },
                { type: 'photo', at: { from: 'prev', dist: [120, 200], road: 'none' }, person: 'lv_kell', person2: 'lv_dutch', range: 90, near: 14, text: 'Photograph Kell and the bags from a long way off', label: 'The hand-over', checkpoint: true },
                { type: 'chase', at: { from: 'prev', dist: [80, 160] }, car: 'pickup', paint: 0xb8a070, speed: 19, hp: 0.8, text: 'One bag fell off their truck: stop it before it reaches the road', label: 'Desert truck' },
                { type: 'pickup', at: { same: 'prev' }, item: 'bag', text: 'Take the bag', checkpoint: true },
                { type: 'goto', at: { landmark: 'city_lv_welcome' }, text: 'Drive back to the lights of the Strip', car: true, r: 26, label: 'The welcome sign' },
            ],
            outro: [{ lines: [[2, 'It is not chips and it is not cash. It is bearer bonds, Goldie, with a seal on the band: "Palace Employees\' Retirement Trust".'], ['lv_goldie', 'That is ours. That is thirty years of mine.'], [2, 'Then what is in the counting room?']] }],
        },
        {
            id: 'lv_count', name: 'The Soft Count', who: [3], giver: 'lv_goldie',
            at: { landmark: 'city_lv_palace' },
            blurb: 'Theo dealt in that building for eleven years. He sits down at a table, watches the drop boxes go, and follows them to the count room door.',
            ring: 'Theo, it is Goldie. You know the count room. I need somebody to stand in it and tell me what is there. Play a few hands first; make it look like you came to lose.',
            reward: { money: usd('reward', 3200), rep: 14 },
            steps: [
                sc([['lv_goldie', 'Play a little. When the boxes come off the tables, the cart goes down the back hall to the count room.'], [3, 'Keypad on the door, two cameras, Dutch asleep in the chair after three.'], ['lv_goldie', 'You remember all that?'], [3, 'I remember every shoe I ever dealt. A door is nothing.']]),
                { type: 'enter', at: { landmark: 'city_lv_palace' }, text: 'Walk onto the casino floor of the palace', label: 'The palace', checkpoint: true },
                { type: 'table', game: 'blackjack', n: 3, unit: 'hands', label: 'A blackjack table', text: 'Play three hands of blackjack until the drop boxes are collected', onStart: [['money', usd('reward', 200)]] },
                { type: 'hack', at: { from: 'prev', dist: [8, 18], road: 'none' }, len: 6, secs: 16, text: 'Open the count room\'s keypad', label: 'Count room door', checkpoint: true },
                { type: 'crack', at: { same: 'prev' }, secs: 8, text: 'Open the count room safe', verb: 'open the safe' },
                { type: 'deliver', at: { landmark: 'city_lv_fountains' }, what: 'foot', clean: true, text: 'Walk out across the floor and tell Goldie what is in the count room', label: 'Goldie' },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [[3, 'Nothing. Racks of blank paper cut to size. The count room has been empty for a month.'], ['lv_goldie', 'Then the casino is broke.'], [3, 'The casino is being sold on Friday, on the strength of a count that is copied out every night. And the only real money left in the building was your pension fund.'], ['lv_goldie', 'Which is in the desert.']] }],
        },
        {
            id: 'lv_house', name: 'House Money', who: null, giver: 'lv_ruth',
            at: { landmark: 'city_lv_welcome' },
            blurb: 'The last of the fund flies out at sunrise from a strip in the desert. Ruth Calderon will be on the Strip with a warrant, if anything is left to serve it on. All four are needed.',
            ring: 'My name is Ruth Calderon, state gaming board. Mrs Fontaine says you four know where the trust\'s money goes. The last load flies at sunrise. I cannot be seen out there; you can.',
            reward: { money: usd('reward', 9500), rep: 30 },
            steps: [
                sc([['lv_ruth', 'If that plane leaves, six hundred pensions leave with it and I have a warrant for an empty room.'], [0, 'It is twenty minutes on the track if you know where the washouts are.'], [2, 'I will want the ridge above the strip.'], [1, 'And somebody has to carry it. Bonds are heavier than they look.'], [3, 'There will be a ledger. There is always a ledger; the people who steal from a count cannot stop counting.']]),
                { type: 'switch', to: 0, at: { same: 'start' }, text: 'Switch to Jaz (hold Z): she drives' },
                { type: 'dash', at: { district: 'forest', county: 2, pick: 3 }, pace: 14, late: 'The plane was gone when you got there', text: 'Get out to the desert strip before the plane leaves', car: true, r: 30, checkpoint: true, label: 'The strip' },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [50, 90], road: 'none' }, text: 'Switch to Wren (hold Z): the ridge' },
                { type: 'kill', at: { from: 'prev', dist: [45, 70], road: 'none' }, n: 4, accuracy: 0.16, spread: 7, text: 'Kell\'s men are loading the plane: stop them', label: 'The strip', checkpoint: true },
                { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Switch to Otis (hold Z): the cases' },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Carry the trust\'s cases off the plane' },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Theo (hold Z): the strongbox' },
                { type: 'crack', at: { same: 'prev' }, secs: 7, text: 'Open Kell\'s strongbox', verb: 'open the strongbox', checkpoint: true },
                sc([['lv_kell', 'Thirty-one million. And on Friday a casino is sold to whoever holds these papers; I had a buyer. You could be the buyer.'], [1, 'You watched me on forty screens for twenty years, and you never once looked.'], ['lv_kell', 'I am looking now. Six hundred pensions, or a casino. The house always wins, Mr Brannigan. Be the house.']]),
                { type: 'choice', key: 'lv_end', text: 'Choose', prompt: 'The retirement trust\'s bonds, and the papers that decide who owns the palace on Friday.', options: [{ v: 'fund', label: 'Take the fund back to Ruth Calderon and the staff' }, { v: 'house', label: 'Keep the papers: become the house' }] },
                { type: 'switch', to: 0, at: { same: 'prev' }, text: 'Switch to Jaz (hold Z): back to the lights' },
                { type: 'goto', at: { landmark: 'city_lv_welcome' }, text: 'Drive back to the welcome sign', car: true, r: 26, checkpoint: true, label: 'The welcome sign', onStart: [['wanted', 3, 'Gunfire reported in the desert']] },
                { type: 'lose', text: 'Lose the police' },
            ],
            outro: [
                { if: { lv_end: 'fund' }, lines: [['lv_ruth', 'Thirty-one million, and a ledger in Mr Kell\'s own hand. I may retire early after all.'], ['me', 'Check your own fund first.']] },
                { if: { lv_end: 'house' }, lines: [['lv_goldie', 'New owners, they tell me. And the pensions are being paid, a little late, out of somewhere.'], ['me', 'Out of the count, Goldie. The real one.']] },
            ],
        },
    ],
};
