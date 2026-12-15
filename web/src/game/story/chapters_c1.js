// Wave C, piece 1: the story after "Last Light" — five new chapters and the final heist.
//
//   Act 5  Afterlight          five chapters, one after each of the four crew heists of
//                              "The Four" (crew4/: Corbel Savings, the Larkspur Transfer,
//                              Halvard & Crane, the Port Meridian Central Bank) and one to
//                              plan the last job
//   Act 6  The Meridian Job    four prep jobs (each opens a way in or a way out) and the
//                              final heist, planned on its own board (finale/)
//
// The story. The money the four took from the banks was marked. Not by the police: by
// Corwin Ashgrove, chairman of the Port Meridian Central Bank, who washed Councillor
// Marsh's money for years and now wants the crew to wash his. Silas Venn, a fixer who
// cleans money for a living, offers to help; Inspector Delphine Hale of the county
// fraud squad offers a deal of her own. One of them sells the crew. The last job is
// Ashgrove's private vault under the Civic Centre, the Meridian Reserve.
//
// Every chapter: a setup (a phone call or a meeting, with subtitles), one or two missions
// of different play, and a choice the ending remembers (missions' state.flags):
//   c1_wash   ch.1  the marked bills: washed by Silas (keep them) or burned (clean)
//   c1_split  ch.2  the Larkspur money: an even split, or a heavier cut for whoever is played
//   c1_trust  ch.3  who tipped off the police: believe Delphine, or believe Silas
//   c1_mercy  ch.4  the one who sold the crew: let them go, or hand them to Hester
//   c1_lead   ch.5  loud or quiet: what the crew wants the last job to be
// The final heist's own choices (its board): fplan (tunnel | loud | inside) and fesc
// (car | boat | heli). The ending (fending) comes from the crew's loyalty (finale/index.js).
//
// All names, places and lines are invented for this game.

import { usd } from '../prices.js';

export const C1_CAST = {
    ashgrove: { name: 'Corwin Ashgrove', roster: 'office_12', role: 'chairman of the Port Meridian Central Bank, who washed Marsh\'s money', color: '#c9b37e' },
    silas: { name: 'Silas Venn', roster: 'nightlife_03', role: 'a fixer who cleans money for a living, for a fifth of it', color: '#b07cff' },
    delphine: { name: 'Inspector Delphine Hale', roster: 'police_02', role: 'county fraud squad: wants Ashgrove more than she wants the crew', color: '#5fb0ff' },
    perrin: { name: 'Perrin Locke', roster: 'office_13', role: 'a bank courier who carries more than paper', color: '#e0a060' },
    marguerite: { name: 'Marguerite Sol', roster: 'office_05', role: 'night auditor at the Meridian Reserve', color: '#ff9ecb' },
};

// The acts this piece adds after the four of the campaign (missions/campaign.js ACTS).
export const C1_ACTS = [
    { n: 5, name: 'Afterlight', blurb: 'The bank money was marked, and the man who marked it wants the crew working for him. Two people offer a way out. One of them is lying.',
        story: ['c1_marked', 'c1_tide', 'c1_glass', 'c1_blood', 'c1_board'], side: [] },
    { n: 6, name: 'The Meridian Job', blurb: 'Ashgrove\'s private vault under the Civic Centre. Prep the ways in and out, choose the plan on the board, and end it.',
        story: ['fin_meridian'], side: ['fp_tunnel', 'fp_noise', 'fp_inside', 'fp_wheels'] },
];

// The crew heist each chapter follows (the chapter opens once it is done).
export const CHAPTER_HEIST = { c1_marked: 'f4_branch', c1_tide: 'f4_armoured', c1_glass: 'f4_vault', c1_blood: 'f4_central' };

const sc = (lines, at) => ({ type: 'scene', lines, at });
const call = (from, lines, o = {}) => ({ type: 'call', from, lines, ...o });
const go = (at, text, o = {}) => ({ type: 'goto', at, text, ...o });

// The bank under the Civic Centre (the final heist's target) and the safehouse.
export const RESERVE = { district: 'civic', zone: 'centre', pick: 3, or: { district: 'downtown', zone: 'centre', pick: 7 } };
export const SAFEHOUSE = { district: 'old', zone: 'old town', pick: 14, or: { district: 'old', pick: 4 } };

// ---------------------------------------------------------------------- the five chapters
// (round 31: 2026 dollars, prices.js)
export const CHAPTERS = [
    {
        id: 'c1_marked', chapter: 1, name: 'Chapter 1: Marked Money', county: 0, who: null, kind: 'story', giver: 'hester',
        at: { district: 'old', zone: 'old town', pick: 12, or: { district: 'old', pick: 2 } },
        blurb: 'After Corbel Savings: the bills the four took are turning up with a pattern of tiny ink dots. Hester knows who prints dots like that.',
        tip: 'Stay back for the pictures: the zoom on the camera is better than your legs.',
        reward: { money: usd('reward', 4000), rep: 15 },
        steps: [
            call('hester', [['hester', 'Your Corbel money. Somebody dotted the serial numbers in invisible ink. Not the police. The police cannot afford ink.'], ['me', 'Then who?'], ['hester', 'The Central Bank\'s own courier is moving a case of the same notes tonight, at the market square. Bring me his face and whoever takes the case.']], { text: 'Hester is calling' }),
            { type: 'photo', at: { district: 'old', zone: 'old town', from: 'start', dist: [160, 320] }, person: 'perrin', person2: 'ashgrove', range: 70, near: 10, text: 'Photograph the courier and the man he meets (stay back)', label: 'The handover', checkpoint: true },
            { type: 'follow', at: { same: 'prev' }, to: { district: 'civic', zone: 'centre', or: { district: 'downtown', zone: 'centre' } }, car: 'saloon', paint: 0x23262b, speed: 12, near: 14, lose: 160, text: 'Follow the courier\'s car without being seen', label: 'Courier' },
            { type: 'photo', at: { same: 'prev' }, range: 60, near: 8, spotted: false, text: 'Photograph the building he drives into', label: 'The building' },
            call('hester', [['hester', 'Corwin Ashgrove. Chairman of the Central Bank. He washed Marsh\'s money for eleven years and never once got his hands wet.'], ['me', 'And now he wants ours.'], ['hester', 'Now he wants you. Marked money is a leash. Somebody called Silas Venn has been asking for your number. He says he can cut the leash.']], { text: 'Hester calls back' }),
            { type: 'choice', key: 'c1_wash', text: 'Choose', prompt: 'The marked Corbel money. Silas Venn will wash it for a fifth. Or you burn it and nobody can follow it to you.', options: [{ v: 'silas', label: 'Let Silas wash it (keep the money)' }, { v: 'burn', label: 'Burn the marked notes (stay clean)' }] },
            { type: 'escape', dist: 180, text: 'Leave the area' },
        ],
        outro: [
            { if: { c1_tomas: 'back' }, lines: [['hester', 'One more thing. The port, that night. Tomas was not in the water. Ashgrove\'s people pulled him out and kept him. He walked out of their boathouse this morning.'], [3, 'I told you I am good with locks.']] },
            { if: { c1_wash: 'silas' }, lines: [['silas', 'Clean as a hospital sheet by Friday. My fee is a fifth, and my discretion is free. Mostly.']] },
            { if: { c1_wash: 'burn' }, lines: [[1, 'Over a million dollars in a barrel. I will dream about that smell.'], [0, 'Better than dreaming about handcuffs.']] },
        ],
    },
    {
        id: 'c1_tide', chapter: 2, name: 'Chapter 2: Low Tide', county: 0, who: null, kind: 'story', giver: 'silas',
        at: { district: 'marina', or: { district: 'beach', zone: 'centre', pick: 1 } },
        blurb: 'After the Larkspur Transfer: Larkspur\'s route sheets came from a yacht moored off the marina. Silas wants the book they were copied from. So does Ashgrove.',
        tip: 'Take a boat from the pier. The float is orange, and it drifts.',
        reward: { money: usd('reward', 6000), rep: 15 },
        steps: [
            sc([['silas', 'You did the Larkspur truck. Lovely work. The route sheets came off that white yacht, the one pretending to be a hotel.'], ['me', 'And you want them back?'], ['silas', 'I want the book they came from. The skipper drops it over the side in a float if anyone boards. So nobody boards. You just wait for him to panic.'], [0, 'And how do we make him panic?'], ['silas', 'Drive a boat at him very fast and look like the coastguard.']]),
            go({ spot: 'boats', from: 'start', dist: [0, 400] }, 'Take a boat from the pier', { boat: true, r: 60, checkpoint: true, label: 'Boats' }),
            { type: 'pickup', at: { water: true, from: 'start', dist: [150, 500] }, item: 'parcel', text: 'Run at the yacht and grab the float he drops', label: 'Orange float' },
            { type: 'deliver', at: { district: ['docks', 'marina'], water: true }, what: 'boat', r: 30, text: 'Bring the book to the quay', label: 'Quay', checkpoint: true },
            sc([[2, 'Someone on the quay took a picture of us. Green jacket, running for a car.'], ['me', 'Then he does not get to the car.']]),
            { type: 'chase', at: { from: 'prev', dist: [30, 80] }, car: 'hatch', paint: 0x2f6b3a, speed: 19, hp: 0.85, text: 'Stop the car with the photographer in it', label: 'Green hatchback', checkpoint: true },
            sc([['silas', 'The Larkspur book. Every truck, every route, every guard\'s name. And the take from your truck job, sitting in my office. How do we cut it?']]),
            { type: 'choice', key: 'c1_split', text: 'Choose', prompt: 'The Larkspur money. The others did as much as you did.', options: [{ v: 'even', label: 'Split it evenly, four ways' }, { v: 'heavy', label: 'Take a heavier cut for yourself' }] },
        ],
        outro: [
            { if: { c1_split: 'even' }, lines: [[1, 'Four ways. Even. You do not know how rare that is.'], [2, 'He does now.']] },
            { if: { c1_split: 'heavy' }, lines: [[3, 'A heavier cut. I see.'], [0, 'Nobody said anything.'], [3, 'Nobody had to.']] },
        ],
    },
    {
        id: 'c1_glass', chapter: 3, name: 'Chapter 3: Glass Ceiling', county: 0, who: null, kind: 'story', giver: 'delphine',
        at: { district: 'downtown', zone: 'centre', pick: 8, or: { district: 'midtown', pick: 3 } },
        blurb: 'After Halvard & Crane: a police inspector knows exactly who opened that vault. She does not want an arrest. She wants Ashgrove\'s server, from the roof of his tower.',
        tip: 'Tomas goes in by the roof; Lena covers him from across the street (hold Z to switch).',
        reward: { money: usd('reward', 7500), rep: 18 },
        steps: [
            call('delphine', [['delphine', 'This is Inspector Hale, fraud squad. Do not hang up. If I wanted you arrested you would be in the back of a van, not on the phone.'], ['me', 'What do you want?'], ['delphine', 'Ashgrove keeps his real books on a server on the top floor of his tower. I cannot get a warrant. You can get a ladder.']], { text: 'An inspector is calling' }),
            { type: 'steal', at: { district: ['industry', 'foundry'], zone: 'industrial', or: { district: 'industry', pick: 3 } }, car: 'van', paint: 0xd8d8d0, text: 'Steal the window cleaners\' van (the rope gear is inside)', label: 'Cleaners\' van', checkpoint: true },
            { type: 'deliver', at: { same: 'start' }, what: 'car', leave: true, maxDamage: 1.5, text: 'Drive it to the tower', label: 'The tower' },
            { type: 'switch', to: 3, at: { same: 'start' }, text: 'Switch to Tomas (hold Z): he goes in' },
            { type: 'enter', at: { same: 'start' }, roof: true, text: 'Get up to the roof of the tower', label: 'The roof', checkpoint: true },
            { type: 'switch', to: 2, at: { from: 'start', dist: [30, 60] }, text: 'Switch to Lena (hold Z) on the roof across the street', pose: 'stand' },
            { type: 'kill', at: { from: 'start', dist: [20, 50] }, n: 3, accuracy: 0.15, text: 'Take out the security team coming up the stairs', label: 'Security', checkpoint: true },
            { type: 'switch', to: 3, at: { same: 'start' }, text: 'Back to Tomas (hold Z)' },
            { type: 'pickup', at: { same: 'start' }, item: 'case', text: 'Pull the drive from the server' },
            sc([[3, 'Sirens. A lot of sirens. Somebody told them we would be here.'], [2, 'Only two people knew the night. Hale, and Silas.']]),
            { type: 'lose', stars: 3, why: 'A break-in at the Ashgrove tower', gun: true, text: 'Lose the police' },
            { type: 'choice', key: 'c1_trust', text: 'Choose', prompt: 'Someone tipped off the police. Hale says it was Silas. Silas says it was Hale.', options: [{ v: 'delphine', label: 'Believe Inspector Hale' }, { v: 'silas', label: 'Believe Silas Venn' }] },
        ],
        outro: [
            { if: { c1_trust: 'delphine' }, lines: [['delphine', 'Thank you. Keep the drive somewhere safe. Somewhere Silas has never been.']] },
            { if: { c1_trust: 'silas' }, lines: [['silas', 'An inspector who calls thieves at midnight. Of course it was her. Bring me the drive, and I will keep you all safe.']] },
        ],
    },
    {
        id: 'c1_blood', chapter: 4, name: 'Chapter 4: Blood Money', county: 0, who: null, kind: 'story', giver: 'hester',
        at: { district: 'industry', zone: 'industrial', pick: 11, or: { district: 'industry', pick: 5 } },
        blurb: 'After the Central Bank: six bags in a lock-up, and one person outside the crew who knows where. The one you trusted.',
        tip: 'Hold the lock-up, then catch the car. A bag in a boot is still your bag.',
        reward: { money: usd('reward', 9000), rep: 20 },
        steps: [
            call('hester', [['hester', 'The Central Bank job is on every screen in the county. Where is the money?'], ['me', 'In a lock-up nobody knows about.'], ['hester', 'Somebody knows. I just watched a car full of Ashgrove\'s men turn into your street.']], { text: 'Hester is calling' }),
            go({ district: 'industry', zone: 'industrial', from: 'start', dist: [200, 450] }, 'Get to the lock-up', { car: true, r: 20, checkpoint: true, label: 'The lock-up' }),
            { ...sc([['silas', 'I am sorry, truly. Ashgrove pays better than gratitude does.'], ['me', 'Silas.'], ['silas', 'The bags are in my car. His men are at your door. Choose which you like less.']]), if: { c1_trust: 'silas' } },
            { ...sc([['delphine', 'Fraud squad pay is not what it was. Ashgrove made me an offer, and he made it in cash.'], ['me', 'Hale.'], ['delphine', 'The bags are in my car. His men are at your door. I would not stand by the window.']]), if: { c1_trust: 'delphine' } },
            { type: 'defend', at: { same: 'prev' }, secs: 60, waves: 2, per: 3, accuracy: 0.18, text: 'Hold the lock-up against Ashgrove\'s men', label: 'The lock-up', checkpoint: true },
            { type: 'chase', at: { from: 'prev', dist: [50, 120] }, car: 'saloon', paint: 0x3a2f5a, speed: 21, hp: 0.9, text: 'Catch the car with the bags in it', label: 'The traitor\'s car', checkpoint: true },
            sc([[1, 'Bags are all here. Six of six.'], [0, 'And the driver?']]),
            { type: 'choice', key: 'c1_mercy', text: 'Choose', prompt: 'The one who sold you, on their knees by a ditch, with nothing left to sell.', options: [{ v: 'spare', label: 'Let them walk away' }, { v: 'hand', label: 'Hand them to Hester, with the evidence' }] },
            { type: 'lose', stars: 2, why: 'Shots fired in the industrial district', gun: true, text: 'Lose the police' },
        ],
        outro: [
            { if: { c1_mercy: 'spare' }, lines: [[2, 'You let them go.'], ['me', 'Everyone gets one. That was theirs.']] },
            { if: { c1_mercy: 'hand' }, lines: [['hester', 'A full confession and a bank transfer with Ashgrove\'s name on it. Front page. Thank you.']] },
        ],
    },
    {
        id: 'c1_board', chapter: 5, name: 'Chapter 5: The Last Board', county: 0, who: null, kind: 'story', giver: 'ines',
        at: SAFEHOUSE,
        blurb: 'All four at the old laundrette, and a board with one name on it: the Meridian Reserve, Ashgrove\'s vault under the Civic Centre. Look at it first.',
        tip: 'Photograph the vents, the guard post and the loading bay: each one becomes a way in.',
        reward: { money: usd('reward', 5000), rep: 20 },
        steps: [
            sc([[0, 'Ashgrove keeps his own money in a vault under the Civic Centre. No customers. No tellers. Just him.'], [1, 'And guards.'], [3, 'And a vault door older than me. I have met its grandmother.'], [2, 'Then we look at it properly before anybody touches anything.']]),
            go(RESERVE, 'Go and look at the Meridian Reserve', { r: 30, checkpoint: true, label: 'Meridian Reserve' }),
            { type: 'photo', at: { same: 'prev' }, range: 70, near: 6, spotted: false, text: 'Photograph the guard post at the front', label: 'Guard post' },
            { type: 'photo', at: { from: 'prev', dist: [30, 60] }, range: 60, near: 5, spotted: false, text: 'Photograph the storm drain grating (a way under)', label: 'Storm drain' },
            { type: 'photo', at: { from: 'prev', dist: [30, 60] }, range: 60, near: 5, spotted: false, text: 'Photograph the loading bay (a way in by the staff door)', label: 'Loading bay' },
            { type: 'deliver', at: SAFEHOUSE, what: 'foot', clean: true, text: 'Back to the laundrette with the pictures', label: 'The laundrette', checkpoint: true },
            sc([['ines', 'Three ways in on the board. Under it, through it, or past it with a smile.'], [1, 'And what does the crew want?']]),
            { type: 'choice', key: 'c1_lead', text: 'Choose', prompt: 'The crew wants to hear it from you: how should the last job feel?', options: [{ v: 'quiet', label: 'Quiet: nobody hears a thing' }, { v: 'loud', label: 'Loud: the whole city watches' }] },
        ],
        outro: [
            { lines: [['ines', 'Prep jobs are on your phone. Each one opens a way in or a way out. When you are ready, the board is here.']] },
        ],
    },
];

// ---------------------------------------------------------------------- the prep jobs (Act 6)
// Each opens part of the final heist's board: an approach (tunnel, loud, inside) or a way out (boat).
// (round 31: 2026 dollars, prices.js)
export const PREP = [
    {
        id: 'fp_tunnel', name: 'Prep: Under the Avenue', county: 0, who: null, kind: 'side', giver: 'ines', opens: { plan: 'tunnel' },
        at: SAFEHOUSE,
        blurb: 'The storm drain under the avenue runs past the Reserve\'s floor. Borrow a utility truck and set the survey charges.',
        tip: 'Utility trucks park by the works; nobody questions a man in a hard hat.',
        reward: { money: usd('reward', 1500), rep: 6 },
        steps: [
            call('ines', [['ines', 'The city surveys the storm drains every spring. This year, it is surveying early. In a borrowed truck.']], { text: 'Ines is calling' }),
            { type: 'steal', at: { district: ['industry', 'foundry'], zone: 'industrial', or: { district: 'industry', pick: 8 } }, car: 'pickup', paint: 0xe8a020, text: 'Steal the utility truck', label: 'Utility truck', checkpoint: true },
            { type: 'deliver', at: RESERVE, what: 'car', leave: true, maxDamage: 2, text: 'Park it over the storm drain by the Reserve', label: 'Storm drain' },
            { type: 'plant', at: { from: 'prev', dist: [8, 20] }, secs: 4, verb: 'set the survey charges', bar: 'Setting the charges', text: 'Go down and set the survey charges in the drain' },
            { type: 'escape', dist: 150, text: 'Walk away before the next patrol' },
        ],
    },
    {
        id: 'fp_noise', name: 'Prep: Smoke and Mirrors', county: 0, who: null, kind: 'side', giver: 'ines', opens: { plan: 'loud' },
        at: SAFEHOUSE,
        blurb: 'A loud job needs every police car looking the wrong way. A lorry of festival fireworks and two substations will do it.',
        tip: 'The charges go on the substations; the fireworks go off on the night.',
        reward: { money: usd('reward', 1500), rep: 6 },
        steps: [
            call(1, [[1, 'Festival lorry, full of rockets, parked at the depot. They will not miss it until the festival.'], ['me', 'When is the festival?'], [1, 'Tuesday. We will have done it by Monday.']], { text: 'Dez is calling' }),
            { type: 'steal', at: { district: ['docks', 'industry'], zone: 'industrial', or: { district: 'industry', pick: 10 } }, car: 'cascadia', paint: 0xb02a2a, text: 'Steal the fireworks lorry', label: 'Fireworks lorry', checkpoint: true },
            { type: 'deliver', at: { district: 'midtown', zone: 'centre', or: { district: 'downtown', pick: 4 } }, what: 'car', leave: true, maxDamage: 1.8, text: 'Hide it near the Civic Centre', label: 'Hiding place' },
            { type: 'plant', at: { from: 'prev', dist: [60, 140] }, secs: 4, verb: 'fix the charge', bar: 'Fixing the charge', text: 'Fix a charge to the first substation', checkpoint: true },
            { type: 'plant', at: { from: 'prev', dist: [80, 160] }, secs: 4, verb: 'fix the charge', bar: 'Fixing the charge', text: 'Fix a charge to the second substation' },
            { type: 'escape', dist: 150, text: 'Leave before anyone looks' },
        ],
    },
    {
        id: 'fp_inside', name: 'Prep: The Night Auditor', county: 0, who: [2], kind: 'side', giver: 'hester', opens: { plan: 'inside' },
        at: SAFEHOUSE,
        blurb: 'The Reserve\'s night auditor walks in past every guard with a badge. Lena needs her face, her route, and a copy of the badge.',
        tip: 'Follow at a distance; copy the badge at the print shop terminal (arrow keys).',
        reward: { money: usd('reward', 1500), rep: 6 },
        steps: [
            call('hester', [['hester', 'Marguerite Sol. Night auditor. Nobody looks at her twice, which is why I looked at her three times.'], [2, 'And she has a badge.'], ['hester', 'She has the only badge that opens the vault corridor after midnight.']], { text: 'Hester is calling' }),
            { type: 'photo', at: { district: 'midtown', zone: 'centre', or: { district: 'midtown', pick: 5 } }, person: 'marguerite', range: 60, near: 8, text: 'Photograph the auditor (her face goes on the copy)', label: 'The auditor', checkpoint: true },
            { type: 'follow', at: { same: 'prev' }, to: { district: ['suburb', 'villas', 'old'], or: { district: 'old', pick: 9 } }, car: 'hatch', paint: 0x8a6a9a, speed: 11, near: 12, lose: 150, text: 'Follow her home without being seen', label: 'Lilac hatchback' },
            { type: 'pickup', at: { from: 'prev', dist: [6, 14] }, item: 'case', text: 'Lift the badge from her bag in the car', label: 'The badge' },
            { type: 'hack', at: { district: 'old', zone: 'old town', or: { district: 'old', pick: 7 } }, len: 6, secs: 16, text: 'Copy the badge at the print shop terminal', label: 'Print shop', checkpoint: true },
        ],
    },
    {
        id: 'fp_wheels', name: 'Prep: Wheels and Water', county: 0, who: [0], kind: 'side', giver: 'ines', opens: { esc: 'boat' },
        at: SAFEHOUSE,
        blurb: 'A way out the police will not expect: a fast boat left in a canal near the Civic Centre. Mara drives it there.',
        tip: 'Any boat from the pier will do; leave it at the canal mouth.',
        reward: { money: usd('reward', 1200), rep: 5 },
        steps: [
            call(0, [[0, 'Every getaway in this city goes by road. So every police car in this city waits on the road.'], ['ines', 'So you will go by water.'], [0, 'So I will go by water.']], { text: 'Mara thinks it over' }),
            go({ spot: 'boats', from: 'start', dist: [0, 600] }, 'Take a fast boat from the pier', { boat: true, r: 60, checkpoint: true, label: 'Boats' }),
            { type: 'deliver', at: { district: ['docks', 'marina', 'beach'], water: true, from: 'prev', dist: [200, 900] }, what: 'boat', r: 30, text: 'Leave it at the canal mouth', label: 'Canal mouth' },
        ],
    },
];

// ---------------------------------------------------------------------- the final heist
// Planned on its own board (finale/board.js): the plan and the way out are flags the steps read.
// Stages: the approach (location 1), the vault (location 2), Ashgrove's men, the escape (location 3).
const T = { same: 'target' };
// (round 31: 2026 dollars, prices.js)
export const FINALE = {
    id: 'fin_meridian', name: 'The Meridian Job', county: 0, who: null, kind: 'story', giver: 'ines', finale: true,
    at: SAFEHOUSE, target: RESERVE,
    blurb: 'Ashgrove\'s private vault under the Civic Centre. Three ways in (each opened by a prep job), a car or a boat out, and all four of you. The last job.',
    tip: 'The plan is chosen on the board at the laundrette. Follow the yellow marker; hold Z when the crew needs you to switch.',
    reward: { money: usd('reward', 25000), rep: 60, property: 'home' },
    steps: [
        sc([['ines', 'Last time on the board. Everybody knows their part?'], [0, 'I drive.'], [1, 'I carry.'], [2, 'I watch.'], [3, 'I open.'], ['ines', 'Then go and get rich, and do not come back here. I mean that kindly.']]),
        // ---- stage 1: the way in
        // the tunnel: under the avenue, Tomas drills up into the vault floor while Dez keeps the truck
        { ...go({ from: 'target', dist: [15, 30] }, 'To the storm drain by the avenue', { r: 30, checkpoint: true, label: 'Storm drain' }), if: { fplan: 'tunnel' } },
        { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Tomas (hold Z): he goes down', if: { fplan: 'tunnel' } },
        { type: 'plant', at: { from: 'prev', dist: [6, 14] }, secs: 8, verb: 'drill up through the floor', bar: 'Drilling', text: 'Drill up through the vault floor from the drain', label: 'Under the vault', if: { fplan: 'tunnel' }, checkpoint: true },
        // loud: Dez lights the city up, then the front door goes
        { type: 'switch', to: 1, at: { from: 'target', dist: [60, 120] }, text: 'Switch to Dez (hold Z): he starts the show', if: { fplan: 'loud' } },
        { type: 'plant', at: { district: 'midtown', zone: 'centre', or: { district: 'downtown', pick: 4 } }, secs: 3, verb: 'set off the substations', bar: 'Wiring the trigger', text: 'Trigger the substations and the fireworks', label: 'Trigger', if: { fplan: 'loud' }, onDone: [['outage', 260, 90], ['wanted', 3, 'Explosions across the Civic Centre']], checkpoint: true },
        { type: 'kill', at: T, n: 4, accuracy: 0.16, spread: 6, text: 'Take the front door: put the guards down', label: 'Front door', if: { fplan: 'loud' } },
        // inside: Lena walks in as the auditor and opens the corridor
        { type: 'switch', to: 2, at: { from: 'target', dist: [40, 80] }, text: 'Switch to Lena (hold Z): she walks in with the badge', if: { fplan: 'inside' } },
        { type: 'enter', at: T, text: 'Walk in past the guard post (the badge does the talking)', label: 'Staff door', if: { fplan: 'inside' }, checkpoint: true },
        { type: 'hack', at: { same: 'prev' }, len: 7, secs: 16, text: 'Open the vault corridor from the security desk', label: 'Security desk', if: { fplan: 'inside' } },
        // ---- stage 2: the vault
        { type: 'switch', to: 3, at: T, text: 'Switch to Tomas (hold Z): the vault is his', if: { fplan: 'loud' } },
        { type: 'switch', to: 3, at: T, text: 'Switch to Tomas (hold Z): the vault is his', if: { fplan: 'inside' } },
        { type: 'crack', at: T, secs: 10, verb: 'open the vault', bar: 'Opening the vault', text: 'Open the vault door', label: 'The vault', checkpoint: true },
        { type: 'slowmo', kind: 'vault', text: 'The vault door swings open' },
        { type: 'pickup', at: { from: 'prev', dist: [3, 8] }, item: 'case', text: 'Take the bearer bonds from the vault', label: 'Bonds' },
        // ---- stage 3: Ashgrove arrives
        sc([['ashgrove', 'Do you know whose vault this is?'], [3, 'Yes. That was the point.'], ['ashgrove', 'Then you know I do not let things go.']]),
        { type: 'defend', at: { from: 'prev', dist: [0, 10] }, secs: 50, waves: 2, per: 3, accuracy: 0.17, text: 'Hold off Ashgrove\'s private guard', label: 'The vault', checkpoint: true },
        { type: 'slowmo', kind: 'lastEnemy', text: 'The last of his guard goes down' },
        // ---- stage 4: the way out
        { type: 'heli', if: { fesc: 'heli' }, text: 'The helicopter' },
        { type: 'switch', to: 0, at: { from: 'prev', dist: [30, 60] }, text: 'Switch to Mara (hold Z): she has the wheel', if: { fesc: 'car' } },
        { type: 'steal', at: { from: 'prev', dist: [20, 50] }, car: 'super', paint: 0x051a53, text: 'Get in the getaway car', label: 'Getaway car', if: { fesc: 'car' }, checkpoint: true },
        { type: 'lose', stars: 4, why: 'The Meridian Reserve has been robbed', gun: true, text: 'Lose the police', if: { fesc: 'car' } },
        { type: 'deliver', at: { district: 'ridge', or: { district: 'industry', pick: 17 } }, what: 'car', clean: true, text: 'Get to the drop in the hills', label: 'The drop', if: { fesc: 'car' } },
        { type: 'switch', to: 0, at: { from: 'prev', dist: [30, 60] }, text: 'Switch to Mara (hold Z): she has the boat', if: { fesc: 'boat' } },
        { ...go({ district: ['docks', 'marina', 'beach'], water: true }, 'Get to the boat at the canal mouth', { boat: true, r: 40, label: 'The boat', checkpoint: true }), if: { fesc: 'boat' } },
        { type: 'lose', stars: 3, why: 'The Meridian Reserve has been robbed', gun: true, text: 'Lose the police boats', if: { fesc: 'boat' } },
        { type: 'deliver', at: { water: true, from: 'prev', dist: [500, 1200] }, what: 'boat', r: 35, text: 'Out to the open water and the pick-up', label: 'The pick-up', if: { fesc: 'boat' } },
        // ---- the ending (worked out from the choices and the crew's loyalty)
        { type: 'ending', text: 'The split' },
    ],
    outro: [
        { if: { fending: 'together' }, lines: [[1, 'Four bags. Four of us. Nobody shot, nobody sold.'], [2, 'Nobody even argued.'], [3, 'I argued. Quietly. In my head.'], [0, 'Then let\'s go and be rich somewhere warm.']] },
        { if: { fending: 'apart' }, lines: [[0, 'So this is where we split up.'], [1, 'It was always going to be.'], [3, 'Send a postcard. No return address.']] },
        { if: { fending: 'fault' }, lines: [[1, 'I took my bag and one of yours. You took a heavier cut first. Call it even.'], ['me', 'Dez...'], [1, 'Do not come looking for me. It would only be awkward for both of us.']] },
        { if: { c1_mercy: 'hand' }, lines: [['hester', 'Ashgrove was arrested at the airport an hour ago. My story runs in the morning. You are not in it. You are welcome.']] },
        { if: { c1_mercy: 'spare' }, lines: [['hester', 'Ashgrove is on a plane. Without his vault he is just a man with a nice coat. Let him run.']] },
    ],
};

// The endings of the final heist (fending), by the crew's loyalty.
export const C1_ENDINGS = {
    together: { name: 'Open Water', text: 'The four leave Port Meridian together on the same tide and buy a bar on an island with no extradition and very bad wifi. The city remembers the job and never the faces.' },
    apart: { name: 'Four Roads', text: 'The money is split four ways at the drop, and the four go four ways with it. Now and then a postcard arrives with no name on it, and everybody knows who sent it.' },
    fault: { name: 'Fault Lines', text: 'The job worked and the crew did not. Dez walks off with more than his share, and nobody goes after him. The rest of the money is enough. It never quite feels like it.' },
};

// What each choice does to the crew's loyalty (added up; the crew's own skills can add to it).
export const LOYALTY = {
    c1_wash: { burn: 1, silas: 0 },
    c1_split: { even: 2, heavy: -3 },
    c1_trust: { delphine: 0, silas: 0 },
    c1_mercy: { spare: 1, hand: 1 },
    c1_lead: { quiet: 0, loud: 0 },
};

// The take of the final heist by plan (before the split), and the unique car it pays for.
// (round 31: 2026 dollars, prices.js)
export const FINALE_TAKE = { tunnel: usd('reward', 1600000), loud: usd('reward', 1300000), inside: usd('reward', 1800000) };
export const UNIQUE_CAR = { kind: 'super', name: 'Afterlight GT', paint: 0xffc837, finish: 'pearl', rim: 'five', rimColor: 0x051a53, tint: 0.55, tune: { engine: 3, gearbox: 3, turbo: 3, suspension: 3, super: 2, brakes: 2, tyres: 2 }, bought: true };

// Every mission this piece adds, in story order.
export const C1_IDS = [...CHAPTERS.map((d) => d.id), ...PREP.map((d) => d.id), FINALE.id];
