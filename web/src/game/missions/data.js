// The missions, as data. Each one:
//
//   { id, name, county (0 Meridian, 1 Brightwater, 2 Cedar Fork), who: [characters who can
//     take it] (null: any of the four), kind: 'story' | 'side' | 'setup', giver (cast.js),
//     at (where it starts: a rule of where.js), needs: [missions done first], hours: [from, to],
//     blurb, reward: { money, rep, unlock, tool }, steps: [...] }
//
// A step is { type (steps.js), text (the HUD's line), at (a rule), checkpoint (a retry
// starts here), onStart / onDone: [actions] } and the fields of its type. Actions:
// ['wanted', stars, why], ['clear'], ['alarm'], ['outage', radius, secs], ['disaster', kind],
// ['roadblocks', 'on' | 'auto'], ['heli', 'on' | 'auto'], ['hour', h], ['money', n].
// In lines of speech, who is a key of cast.js, 0..3 for the four, or 'me' (whoever is played).
//
// To add a mission: add an entry to MISSIONS (a new id), give it a start rule and steps;
// it turns up on the maps and in the mission list. web/README.md says more.

import { usd } from '../prices.js';
import { CREW_HEISTS } from '../heists/data.js';
import { FOUR_HEISTS } from '../crew4/data.js';

const sc = (lines, at) => ({ type: 'scene', lines, at });
const go = (at, text, o = {}) => ({ type: 'goto', at, text, ...o });

// (round 31: 2026 dollars, prices.js)
export const MISSIONS = [
    // ------------------------------------------------------------------ Meridian County
    {
        id: 'fare_game', name: 'Fare Game', county: 0, who: [0], kind: 'story', giver: 'odile',
        at: { district: 'downtown', zone: 'centre', pick: 2 },
        blurb: 'Someone who rammed Mara\'s old taxi is back in town, in the same car. Odile wants a word with him, and so does Mara.',
        reward: { money: usd('reward', 1500), rep: 10 },
        steps: [
            sc([['odile', 'Black coupe. The one that put your cab through the harbour wall.'], [0, 'Every night. Mostly the noise.'], ['odile', 'It is parked outside a club two streets from here. He owes me too. Bring him to a stop. Gently, or not.']]),
            go({ district: 'downtown', zone: 'centre', from: 'start', dist: [250, 450] }, 'Drive to the club', { car: true, r: 18, checkpoint: true }),
            { type: 'chase', at: { same: 'prev' }, car: 'muscle', paint: 0x0d0d10, speed: 21, hp: 0.9, text: 'Stop the black coupe', label: 'Black coupe' },
            sc([[0, 'That is for the cab. The tip was bad, too.'], ['odile', 'Leave him. He has read the message.']]),
            { type: 'escape', dist: 220, text: 'Get clear before anyone looks too closely' },
        ],
    },
    {
        id: 'crane_shift', name: 'Crane Shift', county: 0, who: [1], kind: 'story', giver: 'ines',
        at: { district: 'docks', zone: 'industrial', pick: 1 },
        blurb: 'A tractor unit that is not on the manifest is parked at the quay. Ines wants it driven out before the morning count.',
        reward: { money: usd('reward', 2200), rep: 10 },
        steps: [
            sc([['ines', 'Same quay, same night shift, Dez. You still know which gate sticks.'], [1, 'Last time I knew the gates, I lost the job.'], ['ines', 'This time you get paid. The truck by the stacks, out to the yard in the Rustbelt. Nobody counts it until morning.']]),
            { type: 'steal', at: { district: 'docks', zone: 'industrial', from: 'start', dist: [120, 300] }, car: 'cascadia', paint: 0x8a1c1c, text: 'Take the truck by the container stacks', checkpoint: true },
            { type: 'deliver', at: { district: 'industry', zone: 'industrial' }, what: 'car', leave: true, maxDamage: 1.6, text: 'Drive it to the yard in the Rustbelt', label: 'The yard' },
        ],
    },
    {
        id: 'long_shot', name: 'Long Shot', county: 0, who: [2], kind: 'story', giver: 'hester',
        at: { district: 'old', zone: 'old town', pick: 3 },
        blurb: 'A stakeout in the Old Quarter: Hester needs a clear picture of who meets Councillor Marsh, and where they go afterwards.',
        reward: { money: usd('reward', 1800), rep: 12 },
        steps: [
            sc([['hester', 'Marsh meets someone in the square every Thursday. I have the time and the place. I need the face.'], [2, 'How far?'], ['hester', 'Far enough that he never knows you were there.'], [2, 'That is my favourite distance.']]),
            { type: 'photo', at: { district: 'old', zone: 'old town', from: 'start', dist: [150, 300] }, person: 'gideon', person2: 'abel', range: 70, near: 12, text: 'Photograph the councillor and his visitor (do not get close)', label: 'The meeting', checkpoint: true, keepPeople: false },
            { type: 'follow', at: { same: 'prev' }, to: { district: 'industry', zone: 'industrial' }, car: 'saloon', paint: 0x3a3f46, speed: 12, near: 14, lose: 150, text: 'Follow the visitor\'s car without being seen', label: 'Grey saloon' },
            { type: 'photo', at: { same: 'prev' }, range: 60, near: 8, text: 'Photograph the warehouse he goes into', label: 'The warehouse' },
            sc([['hester', 'A shell company with a nice postbox. Lovely work. Now I only need one more thing.']]),
        ],
    },
    {
        id: 'ledger', name: 'Lock, Stock and Ledger', county: 0, who: [3], kind: 'story', giver: 'odile',
        at: { district: 'midtown', zone: 'centre', pick: 1 },
        blurb: 'An accountant in Midtown keeps two sets of books. Odile wants the second one out of his office safe, and nobody the wiser.',
        reward: { money: usd('reward', 2600), rep: 12 },
        steps: [
            sc([['odile', 'Third floor, the corner office. The safe is old, Tomas, which I understand is your favourite kind.'], [3, 'Old safes and new alarms. Nobody ever pays for both. Somebody is going to be disappointed.']]),
            { type: 'enter', at: { district: 'midtown', zone: 'centre', from: 'start', dist: [120, 260] }, text: 'Get into the office building', label: 'The office', checkpoint: true },
            { type: 'crack', at: { same: 'prev' }, secs: 9, text: 'Find the safe and crack it', verb: 'crack the safe' },
            { type: 'escape', dist: 160, text: 'Walk away calmly' },
            { type: 'deliver', at: { district: 'old', zone: 'old town' }, what: 'foot', clean: true, text: 'Bring the ledger to Odile', label: 'Odile' },
        ],
        fails: ['dead', 'arrested', 'stars:3'],
    },
    {
        id: 'chop_classics', name: 'Chop Order: Classics', county: 0, who: null, kind: 'side', giver: 'bram',
        at: { district: 'industry', zone: 'industrial', pick: 4 },
        blurb: 'Bram has a buyer for an old car, the older the better. No immobiliser, no tracker, no fuss.',
        reward: { money: usd('reward', 1600), rep: 6 },
        steps: [
            sc([['bram', 'Something from before the nineties. The kind you open with a strip of metal and a little patience.'], ['me', 'And if it has an alarm?'], ['bram', 'Then you are holding it wrong. And do not scratch the paint. Collectors notice.']]),
            { type: 'steal', tier: 'Classic', at: { district: ['old', 'villas'], zone: 'old town' }, text: 'Steal a classic car (a parked one: shim the door, cross the wires)', label: 'Where the old cars park', checkpoint: true },
            { type: 'deliver', at: { crime: 'chop', or: { same: 'start' } }, what: 'car', clean: true, leave: true, maxDamage: 1.2, text: 'Bring it to Bram\'s chop shop, without the police behind you', label: 'Chop shop' },
        ],
    },
    {
        id: 'chop_modern', name: 'Chop Order: Push to Start', county: 0, who: null, kind: 'side', giver: 'bram', needs: ['chop_classics'],
        at: { district: 'industry', zone: 'industrial', pick: 4 },
        blurb: 'Now Bram wants a modern car with keyless start: copy the owner\'s key or programme one under the wheel.',
        reward: { money: usd('reward', 3200), rep: 8, tool: 'cloner' },
        steps: [
            sc([['bram', 'The buyer wants a car with a start button. Luxury, sports, something with a badge on the nose.'], ['bram', 'Take this signal cloner. Stand near the owner, hold steady, and it opens like a fridge. Do not hum.']]),
            { type: 'steal', tier: ['Luxury', 'Supercar'], minSec: 3, at: { district: ['downtown', 'midtown', 'villas'], zone: 'centre' }, text: 'Steal a keyless luxury or sports car', label: 'Where the money parks', checkpoint: true },
            { type: 'deliver', at: { crime: 'chop', or: { same: 'start' } }, what: 'car', clean: true, leave: true, maxDamage: 1.0, text: 'Bring it to Bram, clean and unscratched', label: 'Chop shop' },
        ],
    },
    {
        id: 'boardwalk_drop', name: 'Boardwalk Drop', county: 0, who: [0], kind: 'side', giver: 'ro',
        at: { district: 'beach', zone: 'centre', pick: 0 },
        blurb: 'A package goes over the side of a freighter off the beach. Mara takes a boat out from the pier and brings it to the quay.',
        reward: { money: usd('reward', 2000), rep: 8 },
        steps: [
            sc([['ro', 'They drop it over the side at eleven. Orange float. You cannot miss it, and neither can the gulls.'], [0, 'I drive cars, Ro. They stay on the road.'], ['ro', 'A boat is a car that forgives you less. Take one from the pier.']]),
            go({ spot: 'boats', from: 'start', dist: [0, 50] }, 'Take a boat from the pier', { boat: true, r: 60, checkpoint: true, label: 'Boats' }),
            { type: 'pickup', at: { water: true, landmark: 'pier' }, item: 'parcel', text: 'Pick up the floating package', label: 'Orange float' },
            { type: 'deliver', at: { district: 'docks', water: true }, what: 'boat', r: 30, text: 'Bring it round to the Harborside quay', label: 'Quay' },
        ],
    },
    {
        id: 'rooftop_exit', name: 'Rooftop Exit', county: 0, who: [3], kind: 'story', giver: 'hester', needs: ['long_shot'],
        at: { district: 'downtown', zone: 'centre', pick: 5 },
        blurb: 'Tomas has to get a drive out of an office that is being watched from the street. The way out is up. Lena covers the roofs.',
        reward: { money: usd('reward', 3000), rep: 14 },
        steps: [
            sc([['hester', 'They are watching the doors. Nobody is watching the roof.'], [3, 'Then I will need somebody on the roof across the street. Somebody who does not miss.'], ['hester', 'Lena is already there. She says it is a good view.']]),
            { type: 'enter', at: { district: 'downtown', zone: 'centre', from: 'start', dist: [80, 200] }, text: 'Get into the building', label: 'The office', checkpoint: true },
            { type: 'pickup', at: { same: 'prev' }, item: 'case', text: 'Take the drive from the desk' },
            { type: 'enter', at: { same: 'prev' }, roof: true, text: 'Get up to the roof (the stairs go all the way)', onStart: [['wanted', 2, 'Security saw the drive go']] },
            { type: 'switch', to: 2, at: { same: 'prev', }, text: 'Switch to Lena (hold Z) to cover him', pose: 'stand' },
            { type: 'kill', at: { from: 'prev', dist: [30, 60] }, n: 3, accuracy: 0.15, text: 'Take out the men waiting in the street', label: 'Street' },
            { type: 'switch', to: 3, at: { same: 'start' }, text: 'Back to Tomas (hold Z)' },
            { type: 'lose', text: 'Get away from the building' },
        ],
    },
    {
        id: 'hard_shoulder', name: 'Hard Shoulder', county: 0, who: [1], kind: 'story', giver: 'pell', needs: ['crane_shift'],
        at: { district: 'industry', zone: 'industrial', pick: 2 },
        blurb: 'An armoured car with an escort carries Pell\'s seized guns to the evidence store. Dez stops it on the highway; Lena keeps the escort off him.',
        reward: { money: usd('reward', 5200), rep: 18 },
        steps: [
            sc([['pell', 'Armoured truck, one escort. They take Route 9 at the top of the hour. Never late. Never early.'], [1, 'And they shoot back.'], ['pell', 'That is why Lena is coming. You stand next to her and look heavy.']]),
            go({ district: ['blocks', 'midtown'], zone: 'old town', from: 'start', dist: [500, 900] }, 'Get to the highway', { car: true, r: 25, checkpoint: true, label: 'Route 9' }),
            { type: 'chase', at: { same: 'prev' }, car: 'swat', paint: 0x1d2024, speed: 17, hp: 0.7, armoured: true, shooters: true, text: 'Ram the armoured car until it stops', label: 'Armoured car' },
            { type: 'switch', to: 2, at: { from: 'prev', dist: [40, 70] }, text: 'Switch to Lena (hold Z): the guards are getting out' },
            { type: 'kill', at: { same: 'prev' }, n: 3, accuracy: 0.2, hp: 70, text: 'Take out the guards', label: 'Guards', checkpoint: true },
            { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Back to Dez (hold Z) to take the crates' },
            { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Take the crates from the truck' },
            { type: 'lose', stars: 3, why: 'An armoured car was hit', gun: true, text: 'Lose the police' },
        ],
    },
    {
        id: 'return_fire', name: 'Return Fire', county: 0, who: [1], kind: 'side', giver: 'ines', needs: ['crane_shift'],
        at: { district: 'docks', zone: 'industrial', pick: 3 },
        blurb: 'The Tidewater crew shot up the union office. Dez drives past their corner in Northgate and answers.',
        reward: { money: usd('reward', 2400), rep: 10 },
        steps: [
            sc([['ines', 'Six rounds through the union office window. People were inside. Nobody was hurt, which is luck, not manners.'], [1, 'Where do they stand?'], ['ines', 'The corner by the water tower. Every night, like a shift.']]),
            go({ district: 'blocks', zone: 'old town' }, 'Drive to Northgate', { car: true, r: 40, checkpoint: true, label: 'Northgate' }),
            { type: 'kill', at: { same: 'prev' }, n: 4, accuracy: 0.18, spread: 5, fromCar: true, text: 'Drive past and take out the crew on the corner', label: 'Tidewater corner' },
            { type: 'lose', stars: 2, why: 'Shots fired from a car', gun: true, text: 'Lose the police' },
        ],
    },
    {
        id: 'night_class', name: 'Night Class', county: 0, who: [2], kind: 'side', giver: 'noor',
        at: { district: 'blocks', zone: 'old town', pick: 6 },
        blurb: 'A student who saw too much is hiding in College Park. Lena holds the street until the car comes for him.',
        reward: { money: usd('reward', 2100), rep: 10 },
        steps: [
            sc([['noor', 'He is in the flat above the launderette. They know where he is, and they are not delivering flowers.'], [2, 'How long do I have?'], ['noor', 'A minute. Maybe two, if the stairs are slow.']]),
            { type: 'defend', at: { district: 'blocks', zone: 'old town', from: 'start', dist: [150, 350] }, secs: 70, waves: 3, per: 3, text: 'Hold the street until the car comes', label: 'The flat', checkpoint: true },
            sc([['noor', 'He is out. Thank you, Lena. I will say you were a nurse.'], [2, 'Please do not.']]),
        ],
    },
    {
        id: 'hot_property', name: 'Hot Property', county: 0, who: [0], kind: 'side', giver: 'bram',
        at: { district: 'foundry', zone: 'industrial', pick: 2 },
        blurb: 'A car with something in the boot has to be across Foundry Row and into Ironworks in a hurry, and in one piece.',
        reward: { money: usd('reward', 1900), rep: 6 },
        steps: [
            sc([['bram', 'Do not open the boot. Do not dent the car. Do not be late.'], [0, 'Anything else?'], ['bram', 'Do not ask. That is the whole list.']]),
            { type: 'steal', at: { district: 'foundry', zone: 'industrial', from: 'start', dist: [40, 120] }, car: 'saloon', paint: 0x223a5e, text: 'Get into the blue saloon', checkpoint: true },
            { type: 'deliver', at: { district: 'foundry', zone: 'industrial', from: 'start', dist: [900, 1400] }, what: 'car', secs: 150, maxDamage: 0.9, leave: true, text: 'Deliver it before the time runs out, without damage', label: 'Drop-off' },
        ],
    },

    // ------------------------------------------------------------------ Brightwater County
    {
        id: 'gull_race', name: 'Gulls\' Run', county: 1, who: [0], kind: 'side', giver: 'sunny',
        at: { district: 'suburb', zone: 'suburb', county: 1, pick: 1 },
        blurb: 'The Gulls race the cul-de-sacs of Maple Glen at night. Beat their time and they will drive for you.',
        reward: { money: usd('reward', 1800), rep: 10, unlock: 'driver' },
        hours: [19, 5],
        steps: [
            sc([['sunny', 'You are the taxi driver? Taxis are slow. And yellow. And slow.'], [0, 'Taxis are on time. That is the point of a taxi.'], ['sunny', 'Then be on time through every gate. I will be watching your mirrors.']]),
            { type: 'race', at: { same: 'start' }, legs: 3, pace: 17, rivals: 2, text: 'Go through every gate before the time runs out', checkpoint: true },
            sc([['sunny', 'Fine. Fine! The Gulls will drive for you when you need it. Do not tell anyone I said that.']]),
        ],
    },
    {
        id: 'garden_party', name: 'Garden Party', county: 1, who: [3], kind: 'side', giver: 'odile',
        at: { district: 'suburb', zone: 'suburb', county: 1, pick: 3 },
        blurb: 'A jewellery box in a house in Oakmont, while the owners are at their own party out the back.',
        reward: { money: usd('reward', 2400), rep: 8 },
        steps: [
            sc([['odile', 'They will be in the garden, with a band and forty guests. Everyone will be looking at the cake.'], [3, 'So nobody is listening for a door. How considerate of them.']]),
            { type: 'enter', at: { district: 'suburb', county: 1, zone: 'suburb', from: 'start', dist: [150, 350] }, text: 'Get into the house', label: 'The house', checkpoint: true },
            { type: 'pickup', at: { same: 'prev' }, item: 'case', text: 'Find the jewellery box' },
            { type: 'escape', dist: 120, text: 'Leave without being seen' },
        ],
        fails: ['dead', 'arrested', 'stars:1'],
    },
    {
        id: 'greens_fees', name: 'Greens Fees', county: 1, who: [2], kind: 'story', giver: 'hester', needs: ['long_shot'],
        at: { district: 'golf', county: 1 },
        blurb: 'Councillor Marsh takes his envelopes on the golf course. Hester wants the picture; the club\'s security will want the camera.',
        reward: { money: usd('reward', 2600), rep: 12 },
        steps: [
            sc([['hester', 'The fourteenth hole. He always loses a ball there, and finds an envelope.'], [2, 'And security?'], ['hester', 'Golf carts. Even you will outrun them.']]),
            { type: 'photo', at: { district: 'golf', county: 1, from: 'start', dist: [100, 260] }, person: 'gideon', person2: 'abel', range: 80, near: 10, text: 'Photograph the councillor taking the envelope', label: 'Fourteenth hole', checkpoint: true },
            { type: 'escape', dist: 350, chasers: 2, car: 'suv', text: 'Get away from the club\'s security', onStart: [['wanted', 1, 'Trespassing on the course']] },
        ],
    },
    {
        id: 'lighthouse', name: 'The Lighthouse Parcel', county: 1, who: [0], kind: 'side', giver: 'ro',
        at: { district: 'suburb', county: 1, zone: 'suburb', pick: 5 },
        blurb: 'A parcel waits at the Northshore lighthouse; a courier got there first and ran. Catch him, take it back, deliver it.',
        reward: { money: usd('reward', 2200), rep: 8 },
        steps: [
            sc([['ro', 'Abel was meant to wait for you. He has decided to sell it himself, which is a very Abel thing to do.'], [0, 'Where is he?'], ['ro', 'Northshore. He drives like a man who is guilty, which helps.']]),
            go({ district: 'suburb', county: 1, from: 'start', dist: [700, 1300] }, 'Drive towards Northshore', { car: true, r: 30, checkpoint: true, label: 'Northshore' }),
            { type: 'chase', at: { same: 'prev' }, car: 'hatch', paint: 0xd0d0d0, speed: 18, hp: 0.8, text: 'Stop the courier\'s hatchback', label: 'Courier' },
            { type: 'pickup', at: { from: 'player', dist: [3, 6] }, item: 'parcel', text: 'Take the parcel from his car' },
            { type: 'deliver', at: { same: 'start' }, what: 'foot', text: 'Bring the parcel back to Ro', label: 'Ro' },
        ],
    },
    {
        id: 'stormchaser', name: 'Stormchaser', county: 1, who: null, kind: 'side', giver: 'noor',
        at: { district: 'suburb', county: 1, zone: 'suburb', pick: 7 },
        blurb: 'The creek is over its banks in Willow Creek and the roads are closing. A neighbour who will not leave needs fetching to the medical center.',
        reward: { money: usd('reward', 1500), rep: 15 },
        steps: [
            sc([['noor', 'The creek is coming up fast. Mrs. Abernathy will not leave without her cat.'], ['me', 'Then I will bring them both.'], ['noor', 'Brightwater Medical. And hurry. The cat is a Persian and it knows.']]),
            { type: 'pickup', at: { district: 'suburb', county: 1, from: 'start', dist: [250, 500] }, person: 'noor', text: 'Get to the neighbour before the water does', label: 'Neighbour', checkpoint: true, onStart: [['disaster', 'flood']] },
            { type: 'deliver', at: { spot: 'hospitals', from: 'prev' }, what: 'car', secs: 240, text: 'Get her to the medical center', label: 'Medical center' },
        ],
    },
    {
        id: 'mall_rats', name: 'Mall Rats', county: 1, who: [1], kind: 'side', giver: 'pell', needs: ['crane_shift'],
        at: { district: 'suburb', county: 1, zone: 'suburb', pick: 9 },
        blurb: 'Someone at the Fairview strip mall is selling Pell\'s stock. Put a tracker on his van and see where it goes.',
        reward: { money: usd('reward', 2000), rep: 8 },
        steps: [
            sc([['pell', 'White van behind the mall. The tracker goes under the back bumper. Do not let him see your face.'], [1, 'And then?'], ['pell', 'Then you follow it, and you do not get seen. Which, Dez, is going to be the hard part.']]),
            { type: 'plant', at: { district: 'suburb', county: 1, from: 'start', dist: [150, 300] }, secs: 4, verb: 'fit the tracker', bar: 'Fitting the tracker', text: 'Fit the tracker to the van behind the mall', label: 'White van', checkpoint: true },
            { type: 'follow', at: { same: 'prev' }, to: { district: 'suburb', county: 1, from: 'prev', dist: [700, 1200] }, car: 'van', paint: 0xf2f2f0, speed: 12, text: 'Follow the van', label: 'White van' },
            { type: 'kill', at: { same: 'prev' }, n: 2, accuracy: 0.2, text: 'Deal with the sellers', label: 'Sellers' },
        ],
    },

    // ------------------------------------------------------------------ Cedar Fork County
    {
        id: 'harvest_moon', name: 'Harvest Moon', county: 2, who: [1], kind: 'side', giver: 'cass',
        at: { district: 'farm', county: 2, zone: 'farmland', pick: 2 },
        blurb: 'A new tractor stands in a shed at Amber Fields. A buyer two farms over will pay well and not ask whose it was.',
        reward: { money: usd('reward', 2600), rep: 8 },
        steps: [
            sc([['cass', 'The green one. Big wheels, still has the plastic on the seat. Somebody loves it.'], [1, 'How fast does it go?'], ['cass', 'Fast enough, if nobody chases it. Nobody chases a tractor. That is its charm.']]),
            { type: 'steal', at: { district: 'farm', county: 2, from: 'start', dist: [200, 500] }, car: 'tractor', text: 'Take the tractor from the farm', label: 'The tractor', checkpoint: true },
            { type: 'deliver', at: { district: 'farm', county: 2, from: 'prev', dist: [900, 1500] }, what: 'car', leave: true, text: 'Drive it to the buyer\'s barn', label: 'Buyer\'s barn' },
        ],
    },
    // the Everglades (world/everglades/): the drug lab on its hammock, the smugglers' airstrip
    {
        id: 'glades_cookout', name: 'Glades Cookout', county: 2, who: null, kind: 'side', giver: 'cass',
        at: { landmark: 'swampdock' },
        blurb: 'Somebody is cooking on a hammock out in Big Cypress, and selling it in Cedar Fork. Cass wants their cash box before the sheriff finds the place.',
        reward: { money: usd('reward', 3500), rep: 10 },
        steps: [
            sc([['cass', 'There is no road out there. Take an airboat. Loud, but nobody hears anything in the swamp anyway.'], ['me', 'And the gators?'], ['cass', 'They have eaten better people than you. They are not interested.']]),
            go({ spot: 'airboats', from: 'start', dist: [0, 120] }, 'Take an airboat from the dock', { boat: true, r: 30, checkpoint: true, label: 'Airboats' }),
            go({ landmark: 'druglab', road: 'none' }, 'Find the lab on its hammock', { r: 22, label: 'The lab' }),
            { type: 'pickup', at: { same: 'prev' }, item: 'case', text: 'Take the cash box from the shack', onDone: [['wanted', 2, 'Drug lab raided']] },
            { type: 'lose', text: 'Lose the police in the swamp' },
            { type: 'deliver', at: { landmark: 'tradingpost' }, what: 'any', r: 14, clean: true, text: 'Bring it to the old trading post', label: 'Trading post' },
        ],
    },
    {
        id: 'night_drop', name: 'Night Drop', county: 2, who: null, kind: 'side', giver: 'cass', hours: [20, 5],
        at: { landmark: 'swampvisitor' },
        blurb: 'A light aircraft lands on a strip of fill out in the sawgrass, unloads and is gone in four minutes. Somebody has to be there to collect.',
        reward: { money: usd('reward', 3000), rep: 9 },
        steps: [
            sc([['cass', 'The strip is in the glades, south of the trail. No lights. You will hear the plane before you see it.'], ['me', 'Who is flying?'], ['cass', 'Nobody you will ever meet. That is the arrangement.']]),
            go({ landmark: 'swampstrip', road: 'none' }, 'Get to the airstrip in the sawgrass', { r: 40, checkpoint: true, label: 'Airstrip' }),
            { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Load the crates from the shed', onDone: [['wanted', 1, 'Smuggling']] },
            { type: 'lose', text: 'Get clear of the police' },
            { type: 'deliver', at: { landmark: 'fishcamp' }, what: 'any', r: 16, clean: true, text: 'Take the crates to the fish camp', label: 'Fish camp' },
        ],
    },
    {
        id: 'grain_truth', name: 'Grain of Truth', county: 2, who: [3], kind: 'story', giver: 'hester', needs: ['greens_fees'],
        at: { district: 'town', county: 2 },
        blurb: 'The grain elevator\'s office keeps the books that tie Marsh to a land deal. Tomas copies them; somebody else wants them gone.',
        reward: { money: usd('reward', 3000), rep: 14 },
        steps: [
            sc([['hester', 'The office at the elevator. Copy the files and get out. Do not read them there.'], [3, 'Computers. I miss locks. Locks never needed updating.']]),
            { type: 'hack', at: { district: 'town', county: 2, from: 'start', dist: [60, 220] }, len: 6, secs: 15, text: 'Get into the office computer', label: 'Elevator office', checkpoint: true },
            { type: 'defend', at: { same: 'prev' }, secs: 50, waves: 2, per: 3, text: 'They have come to burn the office: survive', label: 'Elevator office' },
            { type: 'deliver', at: { district: 'town', county: 2, from: 'prev', dist: [500, 900] }, what: 'foot', text: 'Get the copies to Hester\'s contact', label: 'Contact' },
        ],
    },
    {
        id: 'quarry_rules', name: 'Quarry Rules', county: 2, who: [2], kind: 'side', giver: 'pell',
        at: { district: 'quarry', county: 2 },
        blurb: 'The Tidewater crew have moved into Pell\'s store at the Stonecut quarry. Lena clears them out and brings back the charges.',
        reward: { money: usd('reward', 2800), rep: 10 },
        steps: [
            sc([['pell', 'They are in the pit with my charges. Five of them. Six, if one is hiding.'], [2, 'Five. I will count the sixth.']]),
            { type: 'kill', at: { district: 'quarry', county: 2, from: 'start', dist: [80, 220] }, n: 5, accuracy: 0.2, spread: 9, text: 'Clear the quarry', label: 'The pit', checkpoint: true },
            { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Take the box of charges' },
            { type: 'escape', dist: 400, chasers: 1, car: 'pickup', text: 'Get away from the quarry', onStart: [['wanted', 2, 'Gunfire at the quarry']] },
        ],
    },
    {
        id: 'sawdust', name: 'Sawdust', county: 2, who: [0], kind: 'side', giver: 'cass',
        at: { district: 'woods', county: 2, pick: 1 },
        blurb: 'Mara collects an envelope at the Millbrook sawmill, and two cars collect her on the way out.',
        reward: { money: usd('reward', 2100), rep: 8 },
        steps: [
            sc([['cass', 'Pick up the money at the mill. Do not stop for anybody. Not even for pie.'], [0, 'Who would stop me?'], ['cass', 'People who know it is money. They will be very polite about it.']]),
            { type: 'pickup', at: { district: 'woods', county: 2, from: 'start', dist: [150, 350] }, item: 'bag', text: 'Collect the envelope at the sawmill', label: 'Sawmill', checkpoint: true },
            { type: 'escape', dist: 500, chasers: 2, car: 'pickup', text: 'Lose the cars that followed you out' },
            { type: 'deliver', at: { same: 'start' }, what: 'foot', text: 'Bring the money to Cass', label: 'Cass' },
        ],
    },
    {
        id: 'covered_bridge', name: 'The Covered Bridge', county: 2, who: [2], kind: 'story', giver: 'odile', needs: ['grain_truth'],
        at: { district: 'woods', county: 2, pick: 4 },
        blurb: 'A stakeout at the North Hollow bridge: Lena watches for the car that pays Marsh, then Tomas puts a tracker on it.',
        reward: { money: usd('reward', 3400), rep: 14 },
        steps: [
            sc([['odile', 'The bridge, after dark. A car stops and someone takes a bag. Picture first, questions after.'], [2, 'And then Tomas.'], [2, 'And then Tomas.']]),
            { type: 'wait', secs: 8, show: true, text: 'Wait for the car to come', checkpoint: true },
            { type: 'photo', at: { district: 'woods', county: 2, from: 'start', dist: [80, 180] }, person: 'abel', range: 90, near: 12, text: 'Photograph the man at the car', label: 'The bridge', keepPeople: true },
            { type: 'switch', to: 3, at: { from: 'prev', dist: [25, 40] }, text: 'Switch to Tomas (hold Z)' },
            { type: 'plant', at: { same: 'prev' }, secs: 4, verb: 'fit the tracker', bar: 'Fitting the tracker', text: 'Fit the tracker to the car', label: 'The car' },
            { type: 'escape', dist: 150, text: 'Slip away before he comes back' },
        ],
    },
    {
        id: 'blackpine', name: 'Blackpine Pursuit', county: 2, who: [1], kind: 'side', giver: 'cass',
        at: { district: 'forest', county: 2 },
        blurb: 'A poacher shot one of Cass\'s dogs and is running for the county line in his pickup through the forest.',
        reward: { money: usd('reward', 1700), rep: 8 },
        steps: [
            sc([['cass', 'Red pickup, heading north through Blackpine. He thinks he is being clever.'], [1, 'I will bring it back. Him too, if he behaves.']]),
            { type: 'chase', at: { district: 'forest', county: 2, from: 'start', dist: [150, 300] }, car: 'pickup', paint: 0xa01818, speed: 18, hp: 0.9, text: 'Catch the poacher\'s red pickup', label: 'Red pickup', checkpoint: true },
            { type: 'escape', dist: 150, text: 'Leave him for the sheriff' },
        ],
    },
    {
        id: 'route27', name: 'Route 27 Express', county: 2, who: null, kind: 'side', giver: 'cass',
        at: { district: 'town', county: 2, pick: 2 },
        blurb: 'A crate of very old whisky from a Cedar Fork cellar to a restaurant in Ironworks: fast, and without breaking a bottle.',
        reward: { money: usd('reward', 2300), rep: 8 },
        steps: [
            sc([['cass', 'Forty bottles. Every one worth more than your car.'], ['me', 'Then why are you giving it to me?'], ['cass', 'Because you will be careful. People who are not careful have already been, and gone.']]),
            { type: 'steal', at: { district: 'town', county: 2, from: 'start', dist: [30, 100] }, car: 'van', paint: 0x6b3a2a, text: 'Get into the delivery van', checkpoint: true },
            { type: 'deliver', at: { district: 'foundry', zone: 'industrial', county: 0 }, what: 'car', secs: 420, maxDamage: 1.0, leave: true, text: 'Deliver the crate to Ironworks in time, gently', label: 'Restaurant' },
        ],
    },
];

// ---------------------------------------------------------------------- heists
// A heist is planned on Odile's board: an approach (quiet or loud), who of the four plays
// which part, and hired hands (a driver, a hacker, a gunman: cast.js SPECIALISTS) who
// take a cut. Set-up missions bring the tools; some are needed only for one approach.
// The job itself is built from the heist's steps: a step with `only: 'quiet'` or
// `only: 'loud'` is used for that approach alone, and `role: 'inside'` in a switch step
// means "the character chosen for that part". Payout: the take (base for the approach,
// times what was carried out) less the hired hands' cuts, less the share of anyone lost on
// the way out; the rest split between the characters who took part.

// (round 31: 2026 dollars, prices.js)
export const HEISTS = [
    {
        id: 'glasshouse', name: 'The Glasshouse Vault', county: 0, giver: 'odile', needs: ['ledger'],
        at: { district: 'old', zone: 'old town', pick: 8 },
        target: { crime: 'bank', or: { district: 'downtown', zone: 'centre', pick: 1 } },
        blurb: 'The strongroom of the biggest bank among the towers. Quietly, with a keycard and the cameras off; or loudly, through the door with a charge.',
        base: { quiet: usd('reward', 120000), loud: usd('reward', 95000) },
        roles: { inside: 'into the vault', wheel: 'the getaway car' },
        crew: ['driver', 'hacker', 'gunman'],
        setups: [
            { id: 'gh_van', name: 'Glasshouse: Security Van', for: 'both', reward: { money: usd('reward', 500) },
                blurb: 'A van in the bank\'s security firm\'s colours, to park outside without anyone looking twice.',
                at: { district: 'industry', zone: 'industrial', pick: 6 },
                steps: [
                    sc([['odile', 'The security firm keeps its spare vans in a yard in the Rustbelt. Take one.']]),
                    { type: 'steal', at: { district: 'industry', zone: 'industrial', from: 'start', dist: [150, 350] }, car: 'stepvan', paint: 0x1c3d6e, text: 'Take a security van from the yard', checkpoint: true },
                    { type: 'deliver', at: { same: 'start' }, what: 'car', clean: true, leave: true, text: 'Bring it to the lock-up', label: 'Lock-up' },
                ] },
            { id: 'gh_card', name: 'Glasshouse: The Keycard', for: 'quiet', reward: { money: usd('reward', 500) },
                blurb: 'The assistant manager carries a keycard to the strongroom corridor. Follow her home and lift it from her car.',
                at: { district: 'downtown', zone: 'centre', pick: 3 },
                steps: [
                    sc([['odile', 'She drives home at six. Follow her, and when she parks, the card is in the glovebox.']]),
                    { type: 'follow', at: { same: 'start' }, to: { district: 'villas', zone: 'residential' }, car: 'saloon', paint: 0x8a8a90, speed: 12, text: 'Follow the assistant manager home', label: 'Silver saloon', checkpoint: true },
                    { type: 'plant', at: { same: 'prev' }, secs: 3, verb: 'take the keycard', bar: 'Taking the keycard', text: 'Take the keycard from her car', label: 'Her car' },
                    { type: 'escape', dist: 120, text: 'Walk away' },
                ] },
            { id: 'gh_charges', name: 'Glasshouse: Shaped Charges', for: 'loud', reward: { money: usd('reward', 500) },
                blurb: 'Pell has shaped charges for a vault door, if someone collects them from the quarry country.',
                at: { district: 'quarry', county: 2 },
                steps: [
                    sc([['pell', 'Three charges. Do not drive like Mara.']]),
                    { type: 'pickup', at: { district: 'quarry', county: 2, from: 'start', dist: [60, 160] }, item: 'gear', text: 'Collect the charges', checkpoint: true },
                    { type: 'deliver', at: { district: 'old', zone: 'old town' }, what: 'car', maxDamage: 1.2, text: 'Bring them to Odile without a hard knock', label: 'Odile' },
                ] },
        ],
        steps: [
            sc([['odile', 'Everyone knows the plan. Nobody improvises.'], ['me', 'Somebody always improvises.']]),
            go({ same: 'target' }, 'Drive to the bank', { car: true, r: 25, checkpoint: true, label: 'The bank' }),
            { type: 'hack', only: 'quiet', at: { same: 'target' }, len: 6, secs: 16, text: 'Loop the cameras from the box outside', label: 'Junction box', onDone: [['outage', 120, 90]] },
            { type: 'switch', role: 'inside', at: { same: 'target' }, text: 'Switch to the one going in (hold Z)' },
            { type: 'enter', at: { same: 'target' }, text: 'Into the bank', label: 'The bank', checkpoint: true },
            { type: 'plant', only: 'loud', at: { from: 'player', dist: [2, 3] }, secs: 4, verb: 'set the charge on the vault door', bar: 'Setting the charge', text: 'Set the charge on the strongroom door', onDone: [['alarm'], ['wanted', 4, 'The bank vault was blown'], ['roadblocks', 'on'], ['heli', 'on']] },
            { type: 'crack', at: { same: 'target' }, secs: 10, verb: 'open the strongroom safe', bar: 'Working the safe', text: 'Empty the strongroom', checkpoint: true },
            { type: 'escape', only: 'quiet', dist: 90, text: 'Walk out to the van as if you work there' },
            { type: 'switch', role: 'wheel', at: { from: 'player', dist: [10, 20] }, text: 'Switch to the getaway driver (hold Z)', only: 'quiet' },
            { type: 'lose', only: 'loud', stars: 5, why: 'The bank job', gun: true, text: 'Get away: lose the police', checkpoint: true },
            { type: 'deliver', at: { same: 'start' }, what: 'any', clean: true, text: 'Get to the lock-up with the money', label: 'Lock-up' },
        ],
    },
    {
        id: 'sparkle', name: 'Saltwater Sparkle', county: 0, giver: 'odile', needs: ['boardwalk_drop'],
        at: { district: 'beach', zone: 'centre', pick: 4 },
        target: { crime: 'store', or: { district: 'beach', zone: 'centre', pick: 2 }, district: 'beach' },
        blurb: 'The jewellers on the Boardwalk, all glass and diamonds. Knock-out gas in the vents and a clean walk out; or masks, hammers and a fast car.',
        base: { quiet: usd('reward', 70000), loud: usd('reward', 55000) },
        roles: { inside: 'into the shop', wheel: 'the car on the promenade' },
        crew: ['driver', 'hacker', 'gunman'],
        setups: [
            { id: 'sp_gas', name: 'Sparkle: Gas Canisters', for: 'quiet', reward: { money: usd('reward', 400) },
                blurb: 'A crate of anaesthetic gas from a vet\'s supplier van in Brightwater.',
                at: { district: 'suburb', county: 1, zone: 'suburb', pick: 11 },
                steps: [
                    sc([['odile', 'A supplier van does its rounds in the suburbs. Stop it; the canisters are in the back.']]),
                    { type: 'chase', at: { same: 'start' }, car: 'van', paint: 0xe0e0e0, speed: 14, hp: 0.6, text: 'Stop the supplier\'s van', label: 'Supplier van', checkpoint: true },
                    { type: 'pickup', at: { from: 'player', dist: [3, 6] }, item: 'gear', text: 'Take the canisters' },
                    { type: 'lose', text: 'Lose anyone who saw' },
                ] },
            { id: 'sp_car', name: 'Sparkle: A Fast Car', for: 'both', reward: { money: usd('reward', 400) },
                blurb: 'Something that leaves the promenade before the alarm stops ringing.',
                at: { district: 'villas', zone: 'residential', pick: 2 },
                steps: [
                    sc([['odile', 'Sunset Hills. Rich people buy fast cars and never drive them.']]),
                    { type: 'steal', tier: 'Supercar', at: { district: 'villas', zone: 'residential' }, text: 'Steal a supercar', label: 'The hills', checkpoint: true },
                    { type: 'deliver', at: { same: 'start' }, what: 'car', clean: true, leave: true, maxDamage: 0.8, text: 'Hide it in the garage', label: 'Garage' },
                ] },
        ],
        steps: [
            sc([['odile', 'Ninety seconds inside. Not one more.']]),
            go({ same: 'target' }, 'Drive to the Boardwalk', { car: true, r: 25, checkpoint: true, label: 'The jewellers' }),
            { type: 'switch', role: 'inside', at: { same: 'target' }, text: 'Switch to the one going in (hold Z)' },
            { type: 'plant', only: 'quiet', at: { from: 'player', dist: [3, 6] }, secs: 4, verb: 'feed the gas into the vent', bar: 'Feeding the gas', text: 'Put the gas into the air vent', checkpoint: true },
            { type: 'enter', at: { same: 'target' }, text: 'Into the shop', label: 'The jewellers', onStart: [['loudAlarm']] },
            { type: 'crack', at: { same: 'target' }, secs: 6, verb: 'empty the cases', bar: 'Emptying the cases', text: 'Empty the display cases' },
            { type: 'switch', role: 'wheel', at: { from: 'player', dist: [8, 15] }, text: 'Switch to the driver (hold Z)', only: 'quiet' },
            { type: 'lose', only: 'loud', stars: 4, why: 'The jewellers were robbed', gun: true, text: 'Lose the police', checkpoint: true },
            { type: 'deliver', at: { same: 'start' }, what: 'any', clean: true, text: 'To the safe house', label: 'Safe house' },
        ],
    },
    {
        id: 'route40', name: 'The Route 40 Haul', county: 2, giver: 'pell', needs: ['hard_shoulder'],
        at: { district: 'quarry', county: 2 },
        target: { district: 'farm', county: 2, zone: 'farmland', pick: 5 },
        blurb: 'An armoured van carries the casinos\' takings along the highway across the north. Stop it with a heavy truck, open it, and run.',
        base: { quiet: usd('reward', 90000), loud: usd('reward', 85000) },
        roles: { inside: 'the truck that stops the van', wheel: 'overwatch with the rifle' },
        crew: ['driver', 'gunman'],
        setups: [
            { id: 'r40_truck', name: 'Route 40: The Dump Truck', for: 'both', reward: { money: usd('reward', 500) },
                blurb: 'Something heavy enough to stop an armoured van: a dump truck from the quarry.',
                at: { district: 'quarry', county: 2 },
                steps: [
                    sc([['pell', 'The quarry\'s dump trucks weigh twenty tonnes empty. Borrow one.']]),
                    { type: 'steal', at: { district: 'quarry', county: 2, from: 'start', dist: [60, 200] }, car: 'dump', text: 'Take a dump truck from the quarry', checkpoint: true },
                    { type: 'deliver', at: { district: 'farm', county: 2, from: 'start', dist: [700, 1200] }, what: 'car', leave: true, text: 'Park it in the barn by the highway', label: 'Barn' },
                ] },
            { id: 'r40_spikes', name: 'Route 40: Stinger and Thermite', for: 'both', reward: { money: usd('reward', 500) },
                blurb: 'A stinger strip and a thermite pack from a sheriff\'s supply truck.',
                at: { district: 'town', county: 2 },
                steps: [
                    sc([['pell', 'The sheriff gets supplies on Tuesdays. Today is Tuesday.']]),
                    { type: 'chase', at: { same: 'start' }, car: 'boxtruck', paint: 0xd8d8d0, speed: 14, hp: 0.7, text: 'Stop the supply truck', label: 'Supply truck', checkpoint: true },
                    { type: 'pickup', at: { from: 'player', dist: [3, 6] }, item: 'gear', text: 'Take the stinger and the thermite' },
                    { type: 'lose', stars: 2, why: 'A sheriff\'s truck was robbed', text: 'Lose the sheriff' },
                ] },
        ],
        steps: [
            sc([['pell', 'It comes along Route 40 at noon. One van, two guards, a tracker.'], ['me', 'And the tracker?'], ['pell', 'Your hacker kills it, or you are quick.']]),
            go({ same: 'target' }, 'Get into position by the highway', { car: true, r: 30, checkpoint: true, label: 'Ambush point' }),
            { type: 'switch', role: 'inside', at: { same: 'target' }, text: 'Switch to the truck driver (hold Z)' },
            { type: 'chase', at: { same: 'target' }, car: 'swat', paint: 0x30343a, speed: 16, hp: 0.6, armoured: true, shooters: true, text: 'Ram the armoured van off the road', label: 'Armoured van', checkpoint: true },
            { type: 'switch', role: 'wheel', at: { from: 'prev', dist: [40, 70] }, text: 'Switch to overwatch (hold Z)' },
            { type: 'kill', at: { same: 'prev' }, n: 2, accuracy: 0.18, hp: 70, text: 'Take out the guards', label: 'Guards' },
            { type: 'switch', role: 'inside', at: { same: 'prev' }, text: 'Back to the van (hold Z)' },
            { type: 'plant', at: { same: 'prev' }, secs: 5, verb: 'burn the rear doors open', bar: 'Thermite on the doors', text: 'Burn the doors open and take the cash', onDone: [['loot', 1]] },
            { type: 'lose', stars: 4, why: 'An armoured van was robbed on Route 40', gun: true, text: 'Lose the police', checkpoint: true },
            { type: 'deliver', at: { same: 'start' }, what: 'any', clean: true, text: 'Back to Pell\'s place', label: 'Pell' },
        ],
    },
    {
        id: 'counting', name: 'The Counting House', county: 0, giver: 'ines', needs: ['crane_shift', 'boardwalk_drop'],
        at: { district: 'docks', zone: 'industrial', pick: 5 },
        target: { district: 'docks', zone: 'industrial', pick: 7 },
        blurb: 'Behind the container port\'s offices the Tidewater crew counts a week of money in a room with one safe. In dock workers\' overalls, or through the gate in a truck. Out by boat.',
        base: { quiet: usd('reward', 100000), loud: usd('reward', 80000) },
        roles: { inside: 'into the counting room', wheel: 'the boat at the quay' },
        crew: ['hacker', 'gunman', 'driver'],
        setups: [
            { id: 'ch_overalls', name: 'Counting House: Overalls', for: 'quiet', reward: { money: usd('reward', 400) },
                blurb: 'Dock workers\' overalls and passes from the laundry van.',
                at: { district: 'docks', zone: 'industrial', pick: 2 },
                steps: [
                    sc([['ines', 'The laundry van parks by the canteen. Overalls and passes in the back.']]),
                    { type: 'plant', at: { district: 'docks', zone: 'industrial', from: 'start', dist: [100, 250] }, secs: 3, verb: 'take the overalls', bar: 'Taking the overalls', text: 'Take overalls and passes from the laundry van', label: 'Laundry van', checkpoint: true },
                    { type: 'escape', dist: 150, text: 'Leave the port' },
                ] },
            { id: 'ch_boat', name: 'Counting House: The Boat', for: 'both', reward: { money: usd('reward', 400) },
                blurb: 'Ro\'s boat has to be at the port\'s quay. Bring it round from the pier.',
                at: { district: 'beach', zone: 'centre', pick: 6 },
                steps: [
                    sc([['ro', 'Bring her round to the container quay and leave her there. I will not be.']]),
                    go({ spot: 'boats', from: 'start', dist: [0, 50] }, 'Take a boat from the pier', { boat: true, r: 60, checkpoint: true, label: 'Boats' }),
                    { type: 'deliver', at: { district: 'docks', water: true }, what: 'boat', r: 30, text: 'Leave it at the container quay', label: 'Container quay' },
                ] },
        ],
        steps: [
            sc([['ines', 'They count on Fridays. Today is Friday.'], ['me', 'It always is.']]),
            go({ same: 'target' }, 'Get to the container port', { r: 30, checkpoint: true, label: 'Container port' }),
            { type: 'switch', role: 'inside', at: { same: 'target' }, text: 'Switch to the one going in (hold Z)' },
            { type: 'kill', only: 'loud', at: { same: 'target' }, n: 4, accuracy: 0.22, spread: 7, text: 'Deal with the guards at the gate', label: 'Gate', onStart: [['wanted', 3, 'Shooting at the container port']] },
            { type: 'hack', only: 'quiet', at: { same: 'target' }, len: 5, secs: 14, text: 'Open the office door with the stolen pass', label: 'Office door' },
            { type: 'enter', at: { same: 'target' }, text: 'Into the counting room', label: 'Counting room', checkpoint: true },
            { type: 'crack', at: { same: 'target' }, secs: 9, text: 'Crack the safe', verb: 'crack the safe' },
            { type: 'switch', role: 'wheel', at: { district: 'docks', water: true }, text: 'Switch to the one at the boat (hold Z)', only: 'quiet' },
            { type: 'lose', only: 'loud', stars: 4, why: 'The port was robbed', gun: true, text: 'Lose the police', checkpoint: true },
            { type: 'deliver', at: { landmark: 'pier', water: true }, what: 'any', r: 30, clean: true, text: 'Away to the pier', label: 'The pier' },
        ],
    },
];

// The crew heists (heists/data.js: Cyrus Bellwether's seven jobs) are heists of the same kind.
HEISTS.push(...CREW_HEISTS);
HEISTS.push(...FOUR_HEISTS);      // "The Four": all four characters on one job (crew4/)
