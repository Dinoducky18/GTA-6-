// Red Mesa's missions for the Content pack (round 31): the source of missions/redmesa.json. Plain data, checked by
// web/src/game/content/validate.js when the pack is collected and again when the game reads it. Every place is a rule of
// missions/where.js (a kind of district, a landmark of the region by id, the map's own spots), never a coordinate; the
// pay is a tier (game/content/pay.js). The four are the region's own (data/cities/redmesa.js cast: 0 Celi, 1 Lute,
// 2 Zen, 3 Cy). Original story and names.
//
// "Tailings": a mining syndicate's land agent, Garrick Stroud, means to reopen the Blue Vein pit. A copper pit drinks
// water, and the only water for sixty miles is behind Paloma Dam. He has been buying the ranches' water rights one
// drought at a time and forging the rest, with a county water clerk stamping whatever he brings in.
const sc = (lines, at) => (at ? { type: 'scene', lines, at } : { type: 'scene', lines });

export default {
    format: 1,
    city: 'redmesa',
    cast: {
        cp_rm_paz: { name: 'Pazita Olguin', roster: 'chef_03', role: 'owns the Hubcap Diner on the highway and hears every trucker\'s story', color: '#ffc837', bye: 'Pie is half price after nine. Drive safe.' },
        cp_rm_stroud: { name: 'Garrick Stroud', roster: 'office_09', role: 'the land agent of the syndicate that wants the Blue Vein pit open again', color: '#9aa3ad' },
        cp_rm_achter: { name: 'Sheriff Dolores Achterberg', roster: 'police_05', role: 'the county sheriff, three deputies and four hundred square miles', color: '#00abeb', bye: 'Keep it under sixty on the highway.' },
        cp_rm_rafe: { name: 'Rafe Okonjo-Banks', roster: 'biker_02', role: 'runs the dirt-road rallies out of the fuel station', color: '#7fd07a', bye: 'Next rally when the dust settles.' },
        cp_rm_wilma: { name: 'Wilma Pettibone', roster: 'pensioner_05', role: 'the night voice of KRMS radio for thirty-one years', color: '#c8a0e0', bye: 'You are listening to KRMS. Good night, high desert.' },
        cp_rm_klee: { name: 'Ferdinand Klee', roster: 'tourist_04', role: 'a rock collector from out of state who missed the train', color: '#e09050' },
    },
    chains: [
        { id: 'cp_rm_story', title: 'Tailings', blurb: 'Somebody is buying up the county\'s water to open the old copper pit. The ranchers who will not sell are finding their deeds were already signed.', missions: ['cp_rm_flashflood', 'cp_rm_watertruck', 'cp_rm_assay', 'cp_rm_longshot', 'cp_rm_duststorm'] },
    ],
    missions: [
        {
            id: 'cp_rm_flashflood', name: 'Flash Flood', kind: 'story', who: [0], giver: 'cp_rm_paz',
            at: { district: 'midtown', pick: 1 },
            blurb: 'A cloudburst has filled Coyote Wash and an old rancher is stuck on the wrong side of it. Celi drove the haul trucks down the pit for eight years.',
            ring: 'Celi, it is Paz at the Hubcap. The wash is running bank to bank and old Mrs Abeyta is stranded at her place with her bad hip. The county truck went to the reservoir and never came back.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_rm_paz', 'The low crossing is under water and the ranch road is mud. Somebody parked a syndicate truck across the high one.'], [0, 'Then I go round by the cattle guard and come in the back way.'], ['cp_rm_paz', 'In this?'], [0, 'I have driven worse in the pit, Paz. At night.']]),
                { type: 'goto', at: { district: 'villas', from: 'start', dist: [300, 650] }, text: 'Drive round the flooded crossing to the Abeyta ranch', car: true, r: 16, label: 'The ranch', checkpoint: true, onStart: [['disaster', 'cloudburst']] },
                { type: 'pickup', at: { same: 'prev' }, person: 'cp_rm_paz', text: 'Help Paz get Mrs Abeyta into the truck', label: 'Mrs Abeyta' },
                { type: 'dash', at: { spot: 'hospitals' }, pace: 11, late: 'Mrs Abeyta needed the doctor sooner', text: 'Get her to the hospital before the water rises again', car: true, r: 16, label: 'Hospital', checkpoint: true },
            ],
            outro: [{ lines: [['cp_rm_paz', 'She is fine. Cross, but fine.'], [0, 'Why was a syndicate truck parked across the only dry road?'], ['cp_rm_paz', 'Because her well is the last one on the wash that is not sold. She told me a man offered her money for it twice.']] }],
        },
        {
            id: 'cp_rm_watertruck', name: 'Water Truck', kind: 'story', who: [1], giver: 'cp_rm_paz',
            at: { district: 'foundry' },
            blurb: 'The syndicate is pumping the Abeyta well dry by night and hauling the water to the pit. Lute hauled hay to that ranch for fifteen years.',
            ring: 'Lute, Paz. A trucker ate here an hour ago and laughed about filling a tanker at a well that is not theirs. Abeyta\'s well. Tonight. You still remember the way in?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_rm_paz', 'They park the pickup with the pump on it by the depot and go for coffee. Every night at ten.'], [1, 'Then the coffee is about to get long.'], ['cp_rm_paz', 'Do not break it, Lute. It is evidence.'], [1, 'I only ever break things on purpose.']]),
                { type: 'steal', at: { from: 'start', dist: [40, 120] }, car: 'pickup', paint: 0x8a8e94, text: 'Take the syndicate\'s pump truck from the depot yard', label: 'The pump truck', checkpoint: true },
                { type: 'deliver', at: { landmark: 'city_rm_rodeo' }, what: 'car', leave: true, maxDamage: 1.6, text: 'Hide the truck in the stock pens at the rodeo ground', label: 'The rodeo ground', checkpoint: true },
                { type: 'kill', at: { from: 'prev', dist: [20, 40] }, n: 2, accuracy: 0.12, hp: 55, text: 'Stroud\'s drivers followed you: stop them', label: 'Stroud\'s drivers' },
                { type: 'lose', stars: 1, why: 'A brawl in the stock pens', text: 'Lose the deputies' },
            ],
            outro: [{ lines: [[1, 'Pump, hoses and a logbook. Eleven wells in a month.'], ['cp_rm_paz', 'Eleven? There are not eleven ranches left that would sell.'], [1, 'There are not. But the logbook says every one of them has a deed in the syndicate\'s name.']] }],
        },
        {
            id: 'cp_rm_assay', name: 'Assay Office', kind: 'story', who: [3], giver: 'cp_rm_paz',
            at: { district: 'old', pick: 1 },
            blurb: 'The syndicate has opened the old assay office at the mine head and keeps its deeds there. Cy switched the lights off at Blue Vein when it closed, and he kept the keys.',
            ring: 'Cy? Paz. Stroud keeps his papers in the old mine office now. Lute says the deeds are forged. Do you still have a key to that door?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_rm_paz', 'They put a new padlock on the gate and a guard in a lawn chair.'], [3, 'The gate is for show. The cable trench under the head frame comes up in the office floor.'], ['cp_rm_paz', 'How do you know that?'], [3, 'I dug it.']]),
                { type: 'enter', at: { landmark: 'city_rm_mine' }, text: 'Get into the assay office at the Blue Vein mine head', label: 'The mine office', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 5, secs: 18, text: 'Copy the deed files from Stroud\'s machine', label: 'The machine' },
                { type: 'escape', dist: 160, text: 'Walk out the way the last electrician would' },
                { type: 'goto', at: { landmark: 'city_rm_diner' }, text: 'Take the copies to Paz at the diner', r: 14, label: 'The Hubcap Diner', checkpoint: true },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [[3, 'Every deed is stamped by the same clerk at the county water office. Same day, same pen, same spelling mistake.'], ['cp_rm_paz', 'So the clerk is in on it.'], [3, 'And when the pit opens it takes the reservoir. All of it. The town gets what is left.']] }],
        },
        {
            id: 'cp_rm_longshot', name: 'Long Shot', kind: 'setup', who: [2], giver: 'cp_rm_achter',
            at: { district: 'old', pick: 2 },
            blurb: 'The sheriff needs a picture of Stroud paying the water clerk. They meet on Paloma Dam at sundown. Zen can hold a long lens as still as a rifle.',
            ring: 'Ms Orozco, Sheriff Achterberg. I have seen the copies. I need Stroud and the clerk together in one picture, from a long way off. Can you do that without being seen?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_rm_achter', 'They meet on the dam. Stroud likes to look at the water he thinks he owns.'], [2, 'From the rocks above the spillway I can see the whole wall.'], ['cp_rm_achter', 'No shooting, Ms Orozco. Just the camera.'], [2, 'The camera is the quieter of the two.']]),
                { type: 'photo', at: { landmark: 'city_rm_dam' }, person: 'cp_rm_stroud', range: 70, near: 11, text: 'Photograph Stroud on the dam (do not get close)', label: 'Paloma Dam', checkpoint: true },
                { type: 'goto', at: { landmark: 'city_rm_radio' }, text: 'Get the camera to Wilma at the radio mast before Stroud\'s men find you', r: 14, label: 'KRMS mast', checkpoint: true },
            ],
            outro: [{ lines: [['cp_rm_achter', 'That is the clerk. And that is a fat envelope.'], [2, 'Enough?'], ['cp_rm_achter', 'For a judge, yes. But Stroud has a plane waiting at the airstrip, and he is not going to wait for a judge.']] }],
        },
        {
            id: 'cp_rm_duststorm', name: 'Dust Storm', kind: 'story', who: null, giver: 'cp_rm_achter',
            at: { district: 'old', pick: 3 },
            blurb: 'A dust storm is rolling off the flats and Stroud is running for the airstrip with the original deeds. All four are needed.',
            ring: 'Stroud has cleared out the mine office and is driving for the airstrip with the deeds. You cannot see a hundred yards out there. I need all four of you.',
            reward: { tier: 'finale' },
            steps: [
                sc([['cp_rm_achter', 'A white SUV on the Old Mesa Highway. If he reaches that plane, the deeds go with him and we never prove a thing.'], [0, 'Then he does not reach it.'], [1, 'He has hired men in a second truck.'], [2, 'I will see them before they see you.'], [3, 'And I will make sure the plane is not going anywhere.']]),
                { type: 'switch', to: 0, at: { same: 'start' }, text: 'Switch to Celi (hold Z): she drives', onStart: [['disaster', 'duststorm']] },
                { type: 'chase', at: { from: 'start', dist: [200, 400] }, car: 'suv', paint: 0xe8e8e4, speed: 17, hp: 0.9, text: 'Run Stroud\'s SUV off the highway', label: 'Stroud', checkpoint: true },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [40, 70] }, text: 'Switch to Zen (hold Z): Stroud\'s men are getting out' },
                { type: 'kill', at: { same: 'prev' }, n: 3, accuracy: 0.15, spread: 6, text: 'Stop Stroud\'s hired men', label: 'The hired men', checkpoint: true },
                { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Switch to Lute (hold Z): the deed boxes' },
                { type: 'pickup', at: { same: 'prev' }, item: 'case', text: 'Carry the boxes of deeds out of the SUV' },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Cy (hold Z): the plane' },
                { type: 'goto', at: { landmark: 'city_rm_hangar', or: { district: 'industry', from: 'prev', dist: [300, 900] } }, text: 'Get to the hangar and pull the plane\'s fuel pump relay', r: 16, label: 'The hangar', checkpoint: true },
                sc([['cp_rm_stroud', 'You think this town wants its water back? It wants jobs. Take a share of the pit. Nobody here will thank you for the truth.'], [0, 'The ranches will.'], ['cp_rm_stroud', 'The ranches are dust. Look outside.']]),
                { type: 'choice', key: 'cp_rm_end', text: 'Choose', prompt: 'The deeds and the photographs. The sheriff is waiting at the depot; Stroud is offering a share of the pit.', options: [{ v: 'water', label: 'Give it all to Sheriff Achterberg' }, { v: 'pit', label: 'Take a share of the pit' }] },
                { type: 'lose', stars: 2, why: 'A car chase on the highway in a dust storm', text: 'Lose the deputies in the dust' },
            ],
            outro: [
                { if: { cp_rm_end: 'water' }, lines: [['cp_rm_achter', 'Every forged deed is void. The ranches have their wells back and the reservoir stays the town\'s.'], ['me', 'And Stroud?'], ['cp_rm_achter', 'Stroud is in my cell, complaining about the dust.']] },
                { if: { cp_rm_end: 'pit' }, lines: [['cp_rm_paz', 'So you own a piece of a copper pit now.'], ['me', 'And the first thing it does is pay for the wells it took.']] },
            ],
        },
        // ---- side story
        {
            id: 'cp_rm_deadair', name: 'Dead Air', kind: 'side', who: null, giver: 'cp_rm_wilma', needs: ['cp_rm_flashflood'],
            at: { district: 'old', pick: 4 },
            blurb: 'Somebody has been cutting the power to the KRMS mast every night Wilma reads the flood warnings. She wants to know who.',
            ring: 'This is Wilma at KRMS. Three nights now, the minute I read the flood watch, the mast goes dark. I have been on the air thirty-one years and I have never been cut off. Will you come and look?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_rm_wilma', 'The breaker box is at the foot of the mast. Somebody leaves the door open and the switch thrown, every night at nine.'], ['me', 'Who would want a flood warning off the air?'], ['cp_rm_wilma', 'Anybody who wants the ranchers to lose their stock and sell cheap.']]),
                { type: 'goto', at: { landmark: 'city_rm_radio' }, text: 'Drive up to the radio mast before nine', car: true, r: 16, label: 'KRMS mast', checkpoint: true },
                { type: 'wait', secs: 20, text: 'Watch the breaker box from the dark' },
                { type: 'kill', at: { landmark: 'city_rm_radio' }, n: 2, accuracy: 0.12, hp: 55, text: 'Two men with bolt cutters: stop them', label: 'The men at the box' },
                { type: 'goto', at: { landmark: 'city_rm_church', or: { district: 'old', from: 'start', dist: [100, 400] } }, text: 'Bring Wilma the bolt cutters with the syndicate\'s stencil on them', r: 14, label: 'The plaza', checkpoint: true },
            ],
            outro: [{ lines: [['cp_rm_wilma', 'Syndicate stencil, plain as day. Well. Tonight I read the flood watch twice.']] }],
        },
        // ---- races
        {
            id: 'cp_rm_highwayrun', name: 'Old Highway Run', kind: 'race', who: null, giver: 'cp_rm_rafe',
            at: { district: 'midtown', pick: 2 },
            blurb: 'Rafe\'s time trial down the old two-lane and back over the wash, three legs against the clock.',
            ring: 'Highway run is on. Three legs, the clock does the rest. Watch the cattle guard, it bites.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_rm_rafe', 'Three legs, gates on the road. Sand on the bends after a storm, so do not be a hero there.'], ['me', 'And the record?'], ['cp_rm_rafe', 'The record belongs to a woman who drove haul trucks in the pit. Nobody has touched it.']]),
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 3, pace: 15, late: 'Too slow for the highway run', text: 'Through the gates before the clock runs out', key: 'rm_hwy' },
            ],
            outro: [{ lines: [['cp_rm_rafe', 'Not bad for somebody from the city. Same time next week?']] }],
        },
        {
            id: 'cp_rm_washboard', name: 'Washboard Rally', kind: 'race', who: null, giver: 'cp_rm_rafe', needs: ['cp_rm_highwayrun'],
            at: { district: 'villas', pick: 2 },
            blurb: 'Out through the ranch country against two rival trucks, four legs on dirt and blacktop.',
            ring: 'You did the highway run. Now try it with company. Two rivals, four legs, ranch roads.',
            reward: { tier: 'medium' },
            steps: [
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 4, pace: 16, rivals: 2, late: 'The rivals were home before you', text: 'Beat the rivals through the ranch country', key: 'rm_wash' },
            ],
            outro: [{ lines: [['cp_rm_rafe', 'Those two have won every rally since the mine shut. They will want a rematch.']] }],
        },
        // ---- odd jobs
        {
            id: 'cp_rm_rockhound', name: 'Missed the Train', kind: 'job', who: null, giver: 'cp_rm_klee',
            at: { landmark: 'city_rm_depot', or: { district: 'foundry' } },
            blurb: 'A rock collector missed the only train of the day and has a charter waiting at the airstrip. He has a lot of rocks.',
            ring: 'Hello? I am at the depot. The train has gone with my luggage, and my plane leaves in a few minutes. Please, can somebody drive?',
            reward: { tier: 'small' },
            steps: [
                { type: 'pickup', at: { same: 'start' }, person: 'cp_rm_klee', text: 'Pick up Mr Klee and his crate of rocks at the depot', label: 'Mr Klee' },
                sc([['cp_rm_klee', 'That is jasper, that is agate, and this one I found at the foot of Chimney Rock. Please do not brake hard.'], ['me', 'Hold on to the crate.']]),
                { type: 'dash', at: { landmark: 'city_rm_hangar', or: { district: 'industry', from: 'start', dist: [800, 3000] } }, pace: 12, late: 'The charter left without him', text: 'Get him to the airstrip before the plane goes', car: true, r: 16, label: 'The airstrip', checkpoint: true },
            ],
            outro: [{ lines: [['cp_rm_klee', 'Made it! Here, take the agate. No, really. I have eleven more.']] }],
        },
        {
            id: 'cp_rm_strays', name: 'Strays', kind: 'job', who: null, giver: 'cp_rm_paz',
            at: { district: 'midtown', pick: 3 },
            blurb: 'A cattle truck lost its back gate on Ranch Road and the ear-tag boxes went with it. Paz is holding the rancher\'s pie until they are found.',
            ring: 'A ranch truck shed its load on the way past. Six boxes of ear tags and vaccine in the brush. Ed will not stop crying into his coffee. Would you go and look?',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_rm_paz', 'Six boxes, all along the road through the ranches. Watch for rattlers when you get out.'], ['me', 'And the cattle?'], ['cp_rm_paz', 'The cattle are fine. It is Ed who needs looking after.']]),
                { type: 'hunt', at: { district: 'villas', from: 'start', dist: [300, 700] }, n: 6, r: 80, item: 'parcel', text: 'Find the six boxes in the brush along the road', label: 'The boxes', checkpoint: true },
                { type: 'goto', at: { same: 'start' }, text: 'Bring them back to the Hubcap', r: 10, label: 'The diner' },
            ],
            outro: [{ lines: [['cp_rm_paz', 'All six. Ed is buying everybody pie. Well, Ed is buying you pie.']] }],
        },
        {
            id: 'cp_rm_damrun', name: 'Over the Top', kind: 'job', who: null, giver: 'cp_rm_rafe', needs: ['cp_rm_highwayrun'],
            at: { district: 'marina' },
            blurb: 'The road over Paloma Dam is dead straight. Rafe wants a speed-trap time for the board at the fuel station.',
            ring: 'Dam road is dry and empty. Hit a hundred and ten across the top and you go on the board.',
            reward: { tier: 'small' },
            steps: [
                { type: 'stunt', at: { landmark: 'city_rm_dam' }, speed: 110, r: 90, secs: 120, late: 'No speed on the board today', text: 'Hit 110 km/h across the top of the dam', label: 'The dam road' },
            ],
            outro: [{ lines: [['cp_rm_rafe', 'On the board. In grease pencil, but on the board.']] }],
        },
        {
            id: 'cp_rm_icerun', name: 'Ice Run', kind: 'job', who: null, giver: 'cp_rm_paz',
            at: { district: 'midtown', pick: 4 },
            blurb: 'The Hubcap\'s cold room has died on the hottest day of the year, rodeo weekend. The ice house is by the depot.',
            ring: 'My cold room just quit and the rodeo crowd comes in at six. Can you fetch ice from the depot before everything melts?',
            reward: { tier: 'small' },
            steps: [
                { type: 'steal', at: { from: 'start', dist: [30, 90] }, car: 'pickup', paint: 0xc8642a, text: 'Take the diner\'s delivery truck (Paz left the keys in it)', label: 'The truck' },
                { type: 'pickup', at: { landmark: 'city_rm_depot', or: { district: 'foundry' } }, item: 'gear', text: 'Load the ice at the depot ice house', label: 'The ice house' },
                { type: 'deliver', at: { landmark: 'city_rm_diner' }, what: 'car', secs: 240, maxDamage: 2, text: 'Get the ice to the Hubcap before it melts', label: 'The Hubcap Diner' },
            ],
            outro: [{ lines: [['cp_rm_paz', 'Still cold! You saved the rodeo crowd from warm lemonade. That is a riot avoided.']] }],
        },
    ],
};
