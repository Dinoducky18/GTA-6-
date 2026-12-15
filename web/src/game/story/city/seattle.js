// Seattle's story (round 30): "Slack Water". Five missions for Noni, Dag, Hetty and Bram.
//
// A crab boat goes down off the locks in the fog with its skipper, Lars Ellingsen, and by morning the police say he was
// running something. His sister Ruth, who runs the Ballard crab-boat co-op, says he was running from something. The
// Strand family's cold-storage company holds the cold rooms under half the waterfront and the leases at the market,
// and it would like everybody to stop asking. The turn: the boat was scuttled by Strand's own dock crew; Lars had found
// what goes out of the city packed in ice among the salmon (crates of chips from the glass offices by the lake), and
// had written it all in his log. The end, at slack water on a foggy night: the proof goes to a harbor patrol sergeant, or
// the four keep the cold rooms and everything in them. Every place is a rule (a kind of district, a landmark by its id,
// the map's own spots). Plain data: only prices.js is imported.

import { usd } from '../../prices.js';

const sc = (lines, at) => ({ type: 'scene', lines, at });

// (round 31: 2026 dollars, prices.js)
export default {
    city: 'seattle', title: 'Slack Water', endingFlag: 'sea_end',
    blurb: 'A crab boat went down off the locks in the fog with its skipper aboard. The police say he was running something. His sister says he was running from something, and Strand Cold Storage would like everybody to stop asking.',
    cast: {
        sea_ruth: { name: 'Ruth Ellingsen', roster: 'office_05', role: 'runs the crab-boat co-op in Ballard; her brother Lars skippered the boat that went down', color: '#ffc837', bye: 'If you are ever on the locks at dawn, look for the green boat. That one is mine now.' },
        sea_halvard: { name: 'Halvard Strand', roster: 'office_10', role: 'heir to Strand Cold Storage, who owns the cold rooms under the waterfront and every lease at the market', color: '#ff7a3d' },
        sea_kerrigan: { name: 'Boyd Kerrigan', roster: 'mechanic_03', role: 'Strand\'s dock boss: the reefer trucks, the night crews, the men who never clock in', color: '#9aa3ad' },
        sea_halloway: { name: 'Sergeant Ines Halloway', roster: 'police_03', role: 'a harbor patrol sergeant who works the bay and the canal in a fast grey boat', color: '#00abeb', bye: 'Keep off the water after dark. The fog does not care who you are.' },
    },
    endings: {
        clear: { name: 'Clear Water', text: 'Sergeant Halloway walks Lars Ellingsen\'s log, the cases and the shipping records into the federal building on a bright cold morning. The Strand name comes off the cold rooms and the market\'s leases go back to the stallholders. A new crab boat goes out through the locks at dawn, painted green, with Ruth at the wheel.' },
        cold: { name: 'Cold Storage', text: 'The fog takes the blame for the boat, and the cases are written off as spoiled fish. Down on the waterfront four people own a cold-storage company with one cold room, very good locks and no questions. Every stall at the market pays its rent on time.' },
    },
    missions: [
        {
            id: 'sea_fog', name: 'Fog Bank', who: [0], giver: 'sea_ruth',
            at: { district: 'old', pick: 1 },
            blurb: 'Lars Ellingsen\'s crab boat went down in the fog off the locks last night. His sister Ruth wants his things off the lock wall before Strand\'s men find them, and the co-op\'s pickup is in a tow yard.',
            ring: 'Winona? It is Ruth Ellingsen, from the co-op. Lars is gone. They say his bag washed up on the lock wall and I want it before anyone else does. The pickup is impounded. You still drive, yes?',
            reward: { money: usd('reward', 1800), rep: 10 },
            steps: [
                sc([['sea_ruth', 'The harbor police say he was carrying something. Lars carried crab pots and bad jokes. That is all.'], [0, 'And the pickup?'], ['sea_ruth', 'Towed from the market on a meter ticket the morning after. Somebody wanted me walking.'], [0, 'Then somebody is going to be disappointed.']]),
                { type: 'steal', at: { from: 'start', dist: [60, 150] }, car: 'pickup', paint: 0x2a5a3a, text: 'Get the co-op\'s pickup out of the tow yard', label: 'The pickup', checkpoint: true },
                { type: 'dash', at: { landmark: 'city_sea_locks' }, pace: 12, late: 'The tide took his bag out to the sound', text: 'Get to the locks before Strand\'s men do', car: true, r: 16, label: 'The locks' },
                { type: 'pickup', at: { same: 'prev' }, item: 'bag', text: 'Take Lars\'s waterproof bag off the lock wall', checkpoint: true },
                { type: 'chase', at: { from: 'prev', dist: [40, 90] }, car: 'stepvan', paint: 0xe8e8e4, speed: 16, hp: 0.9, text: 'A refrigerated van was waiting for the bag: stop it', label: 'The reefer van' },
                { type: 'deliver', at: { landmark: 'city_sea_market' }, what: 'any', r: 14, text: 'Bring the bag to Ruth at the market', label: 'Bluff Market', checkpoint: true },
            ],
            outro: [{ lines: [[0, 'A logbook in a freezer bag. Dates, boat names, and "Strand pier, cold room four" on every page.'], ['sea_ruth', 'Cold room four. Lars rented the room next to it for his bait. He told me it hummed all night like something was alive in there.']] }],
        },
        {
            id: 'sea_coldroom', name: 'Cold Room Four', who: [1], giver: 'sea_ruth',
            at: { district: 'port' },
            blurb: 'The log names a cold room on the Strand quay. Dag ran those cold rooms until the week he asked what was in number four.',
            ring: 'Mr Arneson, Ruth Ellingsen. My brother\'s log says cold room four, on the Strand quay. You had the keys once. I need someone who knows the door.',
            reward: { money: usd('reward', 2400), rep: 12 },
            steps: [
                sc([['sea_ruth', 'The trucks load at shift change on the island. Number four is the one they never open in daylight.'], [1, 'Twenty-two winters on the boats, and I never saw ice packed as careful as that room\'s.'], ['sea_ruth', 'Then open it.'], [1, 'With pleasure. It owes me a job.']]),
                { type: 'goto', at: { landmark: 'city_sea_cranes' }, text: 'Get to the Strand quay on Harbor Island at shift change', car: true, r: 20, checkpoint: true, label: 'The quay' },
                { type: 'kill', at: { from: 'prev', dist: [20, 40] }, n: 3, accuracy: 0.14, hp: 55, text: 'Kerrigan\'s night crew is on the door: get through them', label: 'The night crew' },
                { type: 'pickup', at: { same: 'prev' }, item: 'case', text: 'Break open cold room four and take a case from under the salmon', checkpoint: true },
                { type: 'lose', stars: 2, why: 'A fight on the Harbor Island quay', text: 'Lose the police' },
            ],
            outro: [{ lines: [[1, 'Salmon on top. Under it, in foam, little boxes of chips. Each one with a campus asset tag scratched off.'], ['sea_ruth', 'From the glass offices by the lake. They go out of the city packed in ice.'], [1, 'And Lars saw it. So they sank him in the fog and called him the smuggler.']] }],
        },
        {
            id: 'sea_raindelay', name: 'Rain Delay', who: [2], giver: 'sea_ruth',
            at: { landmark: 'city_sea_stadium' },      // (the other stadium, along the street: the meeting is not to see her arrive)
            blurb: 'Halvard Strand watches every home game from a box at the ballpark, and Boyd Kerrigan meets him outside before the first pitch. Hetty can hold still in a crowd for as long as it takes.',
            ring: 'Henrietta? Ruth. Halvard Strand is at the ballpark tonight with his dock boss. I need a picture of the two of them together, taken from a long way off.',
            reward: { money: usd('reward', 2600), rep: 12 },
            steps: [
                sc([['sea_ruth', 'Strand says he has never met Kerrigan. Kerrigan says he works for a staffing agency.'], [2, 'I spent eight winters watching a slope for the one second it moves. I can watch two men.'], ['sea_ruth', 'Do not get close. Kerrigan\'s men watch the crowd.'], [2, 'So do I.']]),
                { type: 'photo', at: { landmark: 'city_sea_diamond' }, person: 'sea_halvard', person2: 'sea_kerrigan', range: 70, near: 11, text: 'Photograph Strand and Kerrigan outside the ballpark (do not get close)', label: 'The meeting', checkpoint: true },
                { type: 'pickup', at: { from: 'prev', dist: [25, 50] }, item: 'case', text: 'Kerrigan left a folder on the seat of his truck: take it' },
                { type: 'kill', at: { from: 'prev', dist: [25, 45] }, n: 3, accuracy: 0.15, text: 'You were seen: put down Kerrigan\'s men', label: 'Kerrigan\'s men', checkpoint: true },
                { type: 'lose', stars: 2, why: 'Shots fired outside the ballpark', gun: true, text: 'Lose the police' },
            ],
            outro: [{ lines: [[2, 'A shipping plan. The last load goes out on the next foggy night, on a freighter off the island, and the insurance claim on Lars\'s boat pays for the fuel.'], ['sea_ruth', 'And who do they blame when the chips are missed?'], [2, 'Four names. A truck driver, a crab man, an avalanche gunner, and a boy who makes door badges. They wrote us in, Ruth.']] }],
        },
        {
            id: 'sea_badge', name: 'Badge In', who: [3], giver: 'sea_ruth',
            at: { district: 'midtown', pick: 2 },
            blurb: 'Strand Cold Storage keeps its real shipping records on a server in a glass office by the lake. Bram built the badge readers on those doors and kept a drawer full of blanks.',
            ring: 'Ambrose, it is Ruth Ellingsen. You fitted the doors at the Strand offices by the lake. I need what is on their server before the next fog comes in.',
            reward: { money: usd('reward', 3000), rep: 14 },
            steps: [
                sc([['sea_ruth', 'The records are on their own machine. Every load, every boat, every name they put in the claim.'], [3, 'The badge readers on that floor still take the cards I made for the installers. Nobody ever changed them.'], ['sea_ruth', 'There is a harbor patrol sergeant, Ines Halloway. She pulled Lars out of the water. Take it to her. Nobody downtown.'], [3, 'The ferry terminal, then. I will bring a raincoat.']]),
                { type: 'enter', at: { district: 'midtown', from: 'start', dist: [150, 320] }, text: 'Badge into the Strand offices by the lake', label: 'The offices', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 6, secs: 16, text: 'Copy the shipping records from the server', label: 'The server' },
                { type: 'escape', dist: 180, text: 'Walk out like the man who fixes the doors' },
                { type: 'deliver', at: { landmark: 'city_sea_ferrydock' }, what: 'any', clean: true, r: 14, text: 'Take the records to Sergeant Halloway at the ferry terminal', label: 'Sergeant Halloway', checkpoint: true },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [['sea_halloway', 'I pulled Lars Ellingsen out of the water myself. His seacocks were open. Boats do not open their own seacocks.'], [3, 'Are you going to arrest them?'], ['sea_halloway', 'On the water. On the foggy night, when Strand thinks nobody can see him load.']] }],
        },
        {
            id: 'sea_slack', name: 'Slack Water', who: null, giver: 'sea_halloway',
            at: { district: 'towers', pick: 4 },
            blurb: 'The fog is down on the bay and the last load is leaving: Strand\'s armoured reefer truck is taking the cases off the waterfront to a freighter by the island. All four are needed.',
            ring: 'The fog is in. Strand moves his last load tonight. If you four want your names off his insurance claim, be on the waterfront before his truck is.',
            reward: { money: usd('reward', 9000), rep: 30 },
            steps: [
                sc([['sea_halloway', 'His truck runs down the waterfront, past the stadiums and over to the island. I will be on the water with my boat.'], [0, 'Then the truck has to stop on the waterfront. With us behind it.'], [2, 'Kerrigan\'s men will be on the piers.'], [1, 'And the cases?'], ['sea_halloway', 'Evidence. Every one, Mr Arneson. Count them twice.'], [3, 'I will put Lars\'s log on every screen in the Strand offices. Call it a weather report.']]),
                { type: 'switch', to: 0, at: { same: 'start' }, text: 'Switch to Noni (hold Z): she drives' },
                { type: 'dash', at: { landmark: 'city_sea_wheel' }, pace: 13, late: 'The truck got off the waterfront without you', text: 'Get to the waterfront before the armoured truck does', car: true, r: 24, checkpoint: true, label: 'The waterfront' },
                { type: 'chase', at: { same: 'prev' }, car: 'swat', paint: 0xe8e8e4, speed: 18, hp: 0.8, armoured: true, text: 'Strand\'s armoured reefer truck: run it down', label: 'Armoured truck' },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [40, 70] }, text: 'Switch to Hetty (hold Z): Kerrigan\'s men are getting out' },
                { type: 'kill', at: { same: 'prev' }, n: 4, accuracy: 0.17, spread: 6, text: 'Put down Kerrigan\'s men', label: 'Kerrigan\'s men', checkpoint: true },
                { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Switch to Dag (hold Z): the cases' },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Haul the cases out of the truck' },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Bram (hold Z): the screens' },
                { type: 'hack', at: { same: 'prev' }, len: 5, secs: 16, text: 'Put Lars\'s log on every screen in the Strand offices', label: 'The screens', checkpoint: true },
                sc([['sea_halvard', 'Look at you. Wet through, standing round a truck full of my fish. Keep it. Keep the cold rooms, the trucks, the quay. I will sign it all over and file the claim for the boat myself.'], [0, 'You put our names on a smuggling report.'], ['sea_halvard', 'And I can take them off. Or you can own a cold-storage company. Nobody looks under the salmon.']]),
                { type: 'choice', key: 'sea_end', text: 'Choose', prompt: 'The cases, the log and the shipping records. Sergeant Halloway is waiting on the water; Strand is offering the cold rooms.', options: [{ v: 'clear', label: 'Take it all to Sergeant Halloway' }, { v: 'cold', label: 'Keep the cases and the cold rooms' }] },
                { type: 'switch', to: 0, at: { same: 'prev' }, text: 'Switch to Noni (hold Z): out to the island' },
                { type: 'goto', at: { district: 'port' }, text: 'Run for Harbor Island through the fog', car: true, r: 30, checkpoint: true, label: 'Harbor Island', onStart: [['wanted', 3, 'An armoured truck was hit on the waterfront']] },
                { type: 'lose', text: 'Lose the Seattle police' },
            ],
            outro: [
                { if: { sea_end: 'clear' }, lines: [['sea_halloway', 'Forty cases, counted twice, and a log with a city councilman\'s brother-in-law in it. I am going to need a bigger boat.'], ['me', 'The fog is lifting.']] },
                { if: { sea_end: 'cold' }, lines: [['sea_ruth', 'So the cold rooms still hum all night, and the Strands still do not answer the phone.'], ['me', 'They answer to us now. And the co-op gets room four for its bait, rent free.']] },
            ],
        },
    ],
};
