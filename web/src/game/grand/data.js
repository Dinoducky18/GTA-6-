// The five grand heists (round 23f), as data in the missions' heist format (missions/data.js HEISTS) with a few fields
// of their own. Each is in one of the game's cities, for a reason the player is told; every place is a rule of
// missions/where.js (a kind of district, a zone, a pick; the rendezvous a distance from the target), never coordinates.
// The buildings are original (props.js Pavilion): no real museum or bank is named; the objects are named as asked.
//
//   track: 'grand'         one of these
//   city                   the city it happens in (the others show it as "in <city>: fly there")
//   prize                  props.js prize kind: 'document', 'gem', 'painting', 'press', 'gold'
//   object                 what is taken, as the player reads it
//   hall                   the building: title and line on its banner, its colours
//   why                    why the object is in this city (the phone's invitation and the list say it)
//   take                   the whole take, shared out between all twenty-four
//   car                    the getaway car;  air: the air team leaves by helicopter
//   lines                  what is said at the start, at the big moment, at the split and at the end (by team: tech,
//                          inside, muscle, wheel: the lead of that team says it)

import { usd } from '../prices.js';

const T = { same: 'target' };

// the parts of every grand heist (steps.js has the kinds that start with g)
function grandSteps(h) {
    return [
        { type: 'gather', checkpoint: true, text: 'All twenty-four are on their way: wait by the hall', label: h.hall.title },
        { type: 'switch', role: 'tech', at: { same: 'hallBox' }, text: 'Switch to the tech team\'s lead (hold Z)' },
        { type: 'ghack', at: { same: 'hallBox' }, len: 6, secs: 18, checkpoint: true, text: 'The tech team: loop the cameras and kill the lasers', label: 'Control box' },
        { type: 'switch', role: 'inside', at: { same: 'hallDoor' }, text: 'Switch to the inside team\'s lead (hold Z)' },
        { type: 'gprize', checkpoint: true, secs: 9, text: `The inside team: lift ${h.object}`, label: h.object },
        { type: 'switch', role: 'muscle', at: { same: 'hallDoor' }, text: 'Switch to the muscle at the doors (hold Z)' },
        { type: 'ghold', secs: 25, checkpoint: true, text: 'The muscle: hold the doors while everyone loads up', label: 'The doors' },
        { type: 'switch', role: 'wheel', at: { same: 'carPt' }, text: 'Switch to the wheels team\'s lead: the escape (hold Z)' },
        { type: 'gsplit', checkpoint: true, text: 'Into the getaway car: the teams split up across the city', label: 'Getaway car' },
        { type: 'lose', text: 'Lose the police: the decoys are drawing some of them off' },
        { type: 'gfinale', at: h.drop, checkpoint: true, r: 14, text: 'To the rendezvous: everyone meets there', label: 'The rendezvous' },
    ];
}

const ROLES = { tech: 'the tech team: hackers and lookouts', inside: 'the inside team', muscle: 'the muscle at the doors', wheel: 'the wheels and the air team' };

// (round 31: 2026 dollars, prices.js)
const DEFS = [
    {
        id: 'gh_declaration', city: 'newyork', name: 'The Founding Pages', prize: 'document', object: 'the Declaration of Independence',
        hall: { title: 'THE HOLLISTER HALL', sub: 'The Founding Pages: on loan for one week only', wall: 0xe6dfcf, trim: 0x2e3440, bannerBg: '#051a53', bannerFg: '#ffc837' },
        why: 'While its own hall in the capital is restored, the Declaration of Independence is on a one-week loan to the Hollister Hall, a new exhibition pavilion in New York.',
        target: { district: 'civic', pick: 2, or: { district: ['towers', 'midtown'], zone: 'centre', pick: 3 } },
        drop: { from: 'target', dist: [1000, 1700], district: ['port', 'blocks', 'old'], or: { from: 'target', dist: [800, 1500] } },
        take: usd('reward', 36000000), car: 'super', air: true,
        lines: {
            start: [['tech', 'Twenty-four of us on one job. Somebody should have brought name tags.'], ['inside', 'One page of parchment. How hard can it be?'], ['wheel', 'Very, if you fold it. Nobody fold it.']],
            moment: [['inside', 'It is lighter than I thought. History usually is heavier.'], ['tech', 'Alarm in three, two... there it is.']],
            split: [['wheel', 'Decoys left and right. We go straight down the middle.'], ['muscle', 'Everybody out. See you at the rendezvous.']],
            end: [['tech', 'All twenty-four, all here. Nobody lost, nothing folded.'], ['inside', 'We will send it back in a year. Maybe. With a nice frame.']],
        },
    },
    {
        id: 'gh_kohinoor', city: 'miami', name: 'The Mountain of Light', prize: 'gem', object: 'the Koh-i-Noor',
        hall: { title: 'CORAL CROWN JEWEL SHOW', sub: 'The great diamonds of the world, by the sea, for three nights', wall: 0xf3efe6, trim: 0x00abeb, bannerBg: '#00abeb', bannerFg: '#051a53' },
        why: 'The Koh-i-Noor is the star of the Coral Crown Jewel Show, a three-night exhibition in a pavilion on the Miami beachfront, flown in under guard for it.',
        target: { district: 'deco', pick: 6, or: { district: 'beach', zone: 'centre', pick: 2 } },
        drop: { from: 'target', dist: [1100, 1800], district: ['industry', 'old', 'docks'], or: { from: 'target', dist: [900, 1600] } },
        take: usd('reward', 48000000), car: 'super', air: true,
        lines: {
            start: [['inside', 'One stone. Very shiny. In a very big box of guards.'], ['tech', 'And twenty of our friends flew in for it. No pressure.'], ['muscle', 'I came for the beach, honestly.']],
            moment: [['inside', 'Got it. It is looking at me. Diamonds should not look at people.'], ['tech', 'And now everyone in the building knows.']],
            split: [['wheel', 'The air team takes the sky, the decoys take the causeways. We take the fun way.'], ['muscle', 'Go, go, go.']],
            end: [['wheel', 'Twenty-four people, one diamond and not one parking ticket.'], ['tech', 'Somebody count heads. Then count the diamond. Just one. Good.']],
        },
    },
    {
        id: 'gh_monalisa', city: 'losangeles', name: 'The Smile on Tour', prize: 'painting', object: 'the Mona Lisa',
        hall: { title: 'THE MARLOWE PAVILION', sub: 'Masterpieces on Tour: the most famous smile in the world', wall: 0xe9e3d8, trim: 0x6a1a2a, bannerBg: '#6a1a2a', bannerFg: '#ffc837' },
        why: 'For the first time in fifty years the Mona Lisa is touring: its one stop on the West Coast is the Marlowe Pavilion, a temporary gallery in Los Angeles.',
        target: { district: 'civic', pick: 1, or: { district: ['midtown', 'deco'], zone: 'centre', pick: 4 } },
        drop: { from: 'target', dist: [1100, 1800], district: ['industry', 'foundry', 'blocks'], or: { from: 'target', dist: [900, 1600] } },
        take: usd('reward', 60000000), car: 'super', air: true,
        lines: {
            start: [['tech', 'Cameras, lasers, a guard who has not blinked since Tuesday.'], ['inside', 'And a very small painting behind a very big piece of glass.'], ['wheel', 'Smaller than you think. Everyone says that.']],
            moment: [['inside', 'She is smiling at me. I think she approves.'], ['tech', 'The alarm does not approve.']],
            split: [['wheel', 'Three cars out the front, the air team off the lot. Hold on to her.'], ['muscle', 'Rendezvous. Nobody stops for photos.']],
            end: [['inside', 'Five hundred years old and still the calmest one here.'], ['muscle', 'Twenty-four of us. That has to be some kind of record.']],
        },
    },
    {
        id: 'gh_printworks', city: 'atlanta', name: 'The Money Machines', prize: 'press', object: 'the government\'s money-printing machines',
        hall: { title: 'PEACHLINE PRINTING WORKS', sub: 'A new federal note plant: the presses run tonight', wall: 0xc8ccd0, trim: 0x2a4a3a, bannerBg: '#2a4a3a', bannerFg: '#ffffff' },
        why: 'The government has opened a new note-printing plant in Atlanta, the Peachline Printing Works. Its first night run starts tonight, and the presses and their plates are there.',
        target: { district: 'industry', zone: 'industrial', pick: 3, or: { district: ['foundry', 'blocks'], pick: 2 } },
        drop: { from: 'target', dist: [1100, 1900], district: ['woods', 'suburb', 'forest'], or: { from: 'target', dist: [900, 1600] } },
        take: usd('reward', 72000000), car: 'van', air: true,
        lines: {
            start: [['tech', 'We are not robbing a bank. We are robbing where banks come from.'], ['inside', 'The plates, the night\'s run and anything that fits in a van.'], ['muscle', 'Good. I hate banks.']],
            moment: [['inside', 'Plates out, pallets on the dollies. That is a lot of very fresh money.'], ['tech', 'And there goes every siren in the state.']],
            split: [['wheel', 'The vans go three ways. Only one of them has the plates.'], ['muscle', 'Move it. Move it now.']],
            end: [['wheel', 'Twenty-four people and a printing plate. Nobody has ever done that.'], ['tech', 'We could print our own shares. We will not. Probably.']],
        },
    },
    {
        id: 'gh_goldvault', city: 'lasvegas', name: 'The Desert Reserve', prize: 'gold', object: 'the federal gold reserve',
        hall: { title: 'SAGEBRUSH FEDERAL DEPOSITORY', sub: 'Reserve vault: no visitors, no exceptions', wall: 0xc9b48a, trim: 0x4a3a22, bannerBg: '#4a3a22', bannerFg: '#ffc837' },
        why: 'Out past the edge of Las Vegas the government keeps a reserve of gold in the Sagebrush Federal Depository, a vault building on its own in the desert, while the main one is rebuilt.',
        target: { district: 'forest', pick: 2, or: { district: ['industry', 'foundry'], pick: 1 } },
        drop: { from: 'target', dist: [1000, 1800], district: ['towers', 'midtown', 'old'], or: { from: 'target', dist: [800, 1500] } },
        take: usd('reward', 96000000), car: 'pickup', air: true,
        lines: {
            start: [['muscle', 'A gold vault in the middle of nowhere. Somebody wanted to be robbed.'], ['tech', 'Somebody built a very good alarm. I built a better one.'], ['wheel', 'It is heavy, so drive like your grandmother is in the back.']],
            moment: [['inside', 'Gold. All of it. It is heavier than it looks on the films.'], ['tech', 'Alarm. They heard that in town.']],
            split: [['wheel', 'The trucks fan out across the desert. The helicopter takes the bars that fit.'], ['muscle', 'Rendezvous in town. Last one there buys the dinner.']],
            end: [['muscle', 'The biggest job any of us will ever do, and we did it with all twenty-four.'], ['inside', 'My back hurts. I am rich, and my back hurts.']],
        },
    },
];

export const GRAND_HEISTS = DEFS.map((h) => ({
    ...h, track: 'grand', kind: 'heist', tier: 9, county: 0, giver: 'brisk', needs: ['prologue'], goAt: true, noCrewIn: true,
    // (the target is the marker itself: missions.js resolves `start` from `at`, and the hall goes up beside it)
    at: h.target, target: { same: 'start' }, rule: h.target,
    blurb: `${h.why} All twenty-four of you, from every city, as one crew.`,
    base: { quiet: h.take, loud: h.take }, stars: { quiet: 3, loud: 4 },
    roles: ROLES, crew: [], setups: [],
    getaway: [h.car], paths: [{ id: 'city', name: 'Across the city', note: 'the teams split up', heat: 0 }],
    steps: grandSteps(h),
}));
export const GRAND_IDS = GRAND_HEISTS.map((h) => h.id);
export const FIXER = { name: 'Ottoline Brisk', roster: 'office_07', role: 'arranges the jobs too big for one city', color: '#ffc837' };
void T;
