// Pine Crest's missions for the Content pack (round 31): the source of missions/pinecrest.json. Plain data, checked by
// web/src/game/content/validate.js when the pack is collected and again when the game reads it. Every place is a rule of
// missions/where.js (a kind of district, a landmark of the region by id, the map's own spots), never a coordinate; the
// pay is a tier (game/content/pay.js). The four are the region's own (data/cities/pinecrest.js cast: 0 Greta, 1 Bo,
// 2 Mena, 3 Dell). Original story and names.
//
// "Thin Ice": a developer from the city, Preston Vale, has bought the ski hill, the mill and the water rights of Silver
// Lake with money borrowed against a dam inspection he paid to have faked. When the spring melt comes the dam will not
// hold, and he means to be gone with the town's water money before it does.
const sc = (lines, at) => (at ? { type: 'scene', lines, at } : { type: 'scene', lines });

export default {
    format: 1,
    city: 'pinecrest',
    cast: {
        cp_pc_hattie: { name: 'Hattie Lindqvist', roster: 'chef_02', role: 'runs the Switchback Diner and knows everything that happens in the valley', color: '#ffc837', bye: 'Coffee is on the pot. Come by when you are cold.' },
        cp_pc_ruiz: { name: 'Captain Tomas Ruiz-Abbott', roster: 'medic_02', role: 'chief of the Crest Peak ski patrol, thirty winters on the mountain', color: '#ff4a3a' },
        cp_pc_vale: { name: 'Preston Vale', roster: 'office_07', role: 'the developer from the city who bought the ski hill, the mill and the lake', color: '#9aa3ad' },
        cp_pc_okafor: { name: 'Marshal Ada Okonkwo', roster: 'police_04', role: 'the town marshal, two deputies and a snowmobile', color: '#00abeb', bye: 'Drive slow on the pass. I mean it.' },
        cp_pc_jory: { name: 'Jory Fairweather', roster: 'jogger_02', role: 'runs the hill climb and the mountain races for the outfitters', color: '#7fd07a', bye: 'Next race when the road is dry.' },
        cp_pc_nan: { name: 'Nan Whitcombe', roster: 'pensioner_03', role: 'the retired postmistress who still knows every mailbox in the valley', color: '#c8a0e0', bye: 'Bless you. Mind the ice.' },
    },
    chains: [
        { id: 'cp_pc_story', title: 'Thin Ice', blurb: 'A developer has bought the ski hill, the mill and the lake. The dam inspection that made it possible was a lie.', missions: ['cp_pc_chains', 'cp_pc_logdeck', 'cp_pc_liftline', 'cp_pc_assay', 'cp_pc_whiteout'] },
    ],
    missions: [
        {
            id: 'cp_pc_chains', name: 'Chains On', kind: 'story', who: [0], giver: 'cp_pc_ruiz',
            at: { district: 'midtown', pick: 1 },
            blurb: 'A skier is down on the lower bowl and the new owner has parked the patrol\'s snowcat behind a locked gate. Greta drove the county ambulance for nine winters.',
            ring: 'Greta, it is Ruiz at the patrol hut. We have a skier down with a bad leg and Vale has our snowcat locked in his yard. You still drive like you did?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_pc_ruiz', 'She came off the lower bowl into the trees. Leg is broken, maybe worse. The snowcat is behind Vale\'s new gate.'], [0, 'Then I take a truck up the service road and bring her down myself.'], ['cp_pc_ruiz', 'The road is ice from the second bend.'], [0, 'It always was.']]),
                { type: 'goto', at: { district: 'villas', from: 'start', dist: [300, 600] }, text: 'Drive up the service road to the injured skier', car: true, r: 16, label: 'The skier', checkpoint: true },
                { type: 'pickup', at: { same: 'prev' }, person: 'cp_pc_ruiz', text: 'Stop for Ruiz and the skier on the stretcher', label: 'The stretcher' },
                { type: 'dash', at: { spot: 'hospitals' }, pace: 11, late: 'The skier needed a doctor sooner', text: 'Get them to the medical center before the cold does', car: true, r: 16, label: 'Medical center', checkpoint: true },
            ],
            outro: [{ lines: [['cp_pc_ruiz', 'She will keep the leg. Thank you.'], [0, 'Why does a man who bought a ski hill lock up the snowcat?'], ['cp_pc_ruiz', 'Ask Hattie at the diner. She says he is not here for the skiing.']] }],
        },
        {
            id: 'cp_pc_logdeck', name: 'Log Deck', kind: 'story', who: [1], giver: 'cp_pc_hattie',
            at: { district: 'industry' },
            blurb: 'Vale\'s men are hauling the mill\'s papers out of town on a log truck tonight. Bo ran those log decks for twenty-five years.',
            ring: 'Bo, it is Hattie. One of Vale\'s drivers ate here an hour ago and said they are moving the mill office out on a log truck tonight. Boxes of paper, he said. Why would anybody move paper at night?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_pc_hattie', 'A flatbed with the mill\'s filing cabinets chained on under a tarp. Heading for the pass.'], [1, 'I know every truck in that yard. The old green one has no lock on the cab.'], ['cp_pc_hattie', 'Then go and borrow it before they do.']]),
                { type: 'steal', at: { from: 'start', dist: [40, 120] }, car: 'pickup', paint: 0x2a5a3a, text: 'Take the mill\'s old green truck from the yard', label: 'The truck', checkpoint: true },
                { type: 'deliver', at: { landmark: 'city_pc_rodeo' }, what: 'car', leave: true, maxDamage: 1.6, text: 'Drive the truck and the cabinets to the rodeo grounds barn', label: 'The rodeo barn', checkpoint: true },
                { type: 'kill', at: { from: 'prev', dist: [20, 40] }, n: 2, accuracy: 0.12, hp: 55, text: 'Vale\'s drivers followed you: stop them', label: 'Vale\'s drivers' },
                { type: 'lose', stars: 1, why: 'A fight at the rodeo grounds', text: 'Lose the marshal\'s deputies' },
            ],
            outro: [{ lines: [[1, 'Twelve drawers of paper. Most of it is wages he never paid.'], ['cp_pc_hattie', 'And the rest?'], [1, 'A survey of the dam. Stamped and signed. Says the wall is sound. I helped pour that wall in eighty-nine, Hattie. It was never sound.']] }],
        },
        {
            id: 'cp_pc_liftline', name: 'Lift Line', kind: 'story', who: [3], giver: 'cp_pc_hattie',
            at: { district: 'midtown', pick: 2 },
            blurb: 'The inspector who signed the dam survey is booked on the morning flight out. The flight list is on the lift company\'s machine, and Dell kept that machine running for twenty years.',
            ring: 'Dell? Hattie. The man who signed the dam survey is leaving in the morning, and Vale paid for the ticket from the lift company. You still have keys to that office?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_pc_hattie', 'The lift company office is under the lodge. Vale\'s accounts are on the machine in the back.'], [3, 'The back door sticks in the cold. Has done since ninety-four. I never fixed it, on purpose.'], ['cp_pc_hattie', 'You are a strange man, Wendell.'], [3, 'I am a careful one.']]),
                { type: 'enter', at: { landmark: 'city_pc_lodge' }, text: 'Get into the lift company office under the lodge', label: 'The lodge', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 5, secs: 18, text: 'Copy Vale\'s accounts from the lift company machine', label: 'The machine' },
                { type: 'escape', dist: 160, text: 'Walk out the way a lift mechanic would' },
                { type: 'goto', at: { landmark: 'city_pc_diner' }, text: 'Take the copy to Hattie at the diner', r: 14, label: 'The diner', checkpoint: true },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [[3, 'He paid the inspector forty thousand dollars. And he has a charter plane booked for the first warm day of spring.'], ['cp_pc_hattie', 'The first warm day is when the snow melts.'], [3, 'And the lake fills. And the dam goes.']] }],
        },
        {
            id: 'cp_pc_assay', name: 'Assay Office', kind: 'setup', who: [2], giver: 'cp_pc_okafor',
            at: { district: 'old', pick: 1 },
            blurb: 'The marshal believes it now, but she needs a picture of Vale paying off the inspector. They meet on the dam at dusk. Mena can hold a camera as still as a rifle.',
            ring: 'Ms Ybarra, Marshal Okonkwo. I have read Hattie\'s papers. I need a photograph of Vale and his inspector together, from a long way off. Can you do that without being seen?',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_pc_okafor', 'They meet on the dam road. Vale does not like to be seen in town with him.'], [2, 'From the trees above the spillway I can see the whole road.'], ['cp_pc_okafor', 'No shooting, Ms Ybarra. Just the camera.'], [2, 'The camera is quieter.']]),
                { type: 'photo', at: { landmark: 'city_pc_dam' }, person: 'cp_pc_vale', range: 70, near: 11, text: 'Photograph Vale on the dam (do not get close)', label: 'The dam', checkpoint: true },
                { type: 'goto', at: { landmark: 'city_pc_ranger' }, text: 'Get the camera to the ranger station before Vale\'s men find you', r: 14, label: 'The ranger station', checkpoint: true },
            ],
            outro: [{ lines: [['cp_pc_okafor', 'That is him. And that is an envelope.'], [2, 'Is it enough?'], ['cp_pc_okafor', 'For a judge, yes. For Vale, no. He leaves tomorrow, storm or not.']] }],
        },
        {
            id: 'cp_pc_whiteout', name: 'Whiteout', kind: 'story', who: null, giver: 'cp_pc_okafor',
            at: { district: 'old', pick: 2 },
            blurb: 'A blizzard is coming down off Crest Peak and Vale is running for the airstrip with the town\'s water money. All four are needed.',
            ring: 'The storm is early and so is Vale. He is driving for the airstrip with everything. I have one deputy and a snowmobile. I need the four of you.',
            reward: { tier: 'finale' },
            steps: [
                sc([['cp_pc_okafor', 'He is in a grey SUV on Route 24. If he reaches the airstrip, the plane takes off whatever the weather.'], [0, 'Then he does not reach it.'], [1, 'His men will be on the road.'], [2, 'I will see them before they see you.'], [3, 'And I will make sure the plane is not going anywhere.']]),
                { type: 'switch', to: 0, at: { same: 'start' }, text: 'Switch to Greta (hold Z): she drives', onStart: [['disaster', 'snowstorm']] },
                { type: 'chase', at: { from: 'start', dist: [200, 400] }, car: 'suv', paint: 0x8a8e94, speed: 17, hp: 0.9, text: 'Run Vale\'s SUV off Route 24', label: 'Vale', checkpoint: true },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [40, 70] }, text: 'Switch to Mena (hold Z): Vale\'s men are getting out' },
                { type: 'kill', at: { same: 'prev' }, n: 3, accuracy: 0.15, spread: 6, text: 'Stop Vale\'s men', label: 'Vale\'s men', checkpoint: true },
                { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Switch to Bo (hold Z): the cases' },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Carry the cases of money out of the SUV' },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Dell (hold Z): the plane' },
                { type: 'goto', at: { landmark: 'city_pc_lookout', or: { district: 'villas', from: 'prev', dist: [300, 700] } }, text: 'Get to the radio at the lookout and ground the charter', r: 16, label: 'The radio', checkpoint: true },
                sc([['cp_pc_vale', 'You are all very brave in the snow. Take half. Take the mill. Nobody in this valley will thank you for the truth.'], [2, 'The dam will thank us.'], ['cp_pc_vale', 'The dam is a wall of old concrete. Walls fall down.']]),
                { type: 'choice', key: 'cp_pc_end', text: 'Choose', prompt: 'The money and the photographs. The marshal is waiting at the depot; Vale is offering the mill.', options: [{ v: 'thaw', label: 'Give it all to Marshal Okonkwo' }, { v: 'mill', label: 'Take the mill and the money' }] },
                { type: 'lose', stars: 2, why: 'A car chase on Route 24 in a blizzard', text: 'Lose the deputies in the storm' },
            ],
            outro: [
                { if: { cp_pc_end: 'thaw' }, lines: [['cp_pc_okafor', 'The state engineers are draining the lake down tonight. The wall would have gone in May.'], ['me', 'And Vale?'], ['cp_pc_okafor', 'Vale is in a cell with a very good view of the snow.']] },
                { if: { cp_pc_end: 'mill' }, lines: [['cp_pc_hattie', 'So you own a lumber mill now.'], ['me', 'And the first thing it does is fix the dam.']] },
            ],
        },
        // ---- races and odd jobs
        {
            id: 'cp_pc_hillclimb', name: 'Eagle Pass Hill Climb', kind: 'race', who: null, giver: 'cp_pc_jory',
            at: { district: 'old', pick: 3 },
            blurb: 'The outfitters\' race over the valley roads, three legs against the clock.',
            ring: 'Hill climb is on. Three legs, the clock does the rest. Bring something with grip.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_pc_jory', 'Three legs, gates on the road. Ice on the shady bends, so do not be a hero there.'], ['me', 'And the record?'], ['cp_pc_jory', 'The record is held by a woman who drove the ambulance. Nobody has touched it.']]),
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 3, pace: 15, late: 'Too slow for the hill climb', text: 'Through the gates before the clock runs out', key: 'pc_hill' },
            ],
            outro: [{ lines: [['cp_pc_jory', 'Not bad for a flatlander. Same time next week?']] }],
        },
        {
            id: 'cp_pc_downhill', name: 'Valley Downhill', kind: 'race', who: null, giver: 'cp_pc_jory', needs: ['cp_pc_hillclimb'],
            at: { district: 'midtown', pick: 3 },
            blurb: 'From the ski village down the valley against two rival trucks.',
            ring: 'You did the hill climb. Now try it with company. Two rivals, four legs.',
            reward: { tier: 'medium' },
            steps: [
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 4, pace: 16, rivals: 2, late: 'The rivals were home before you', text: 'Beat the rivals down the valley', key: 'pc_down' },
            ],
            outro: [{ lines: [['cp_pc_jory', 'Those two have been winning for six years. They will want a rematch.']] }],
        },
        {
            id: 'cp_pc_mailround', name: 'Snowed-In Mail', kind: 'job', who: null, giver: 'cp_pc_nan',
            at: { district: 'old', pick: 4 },
            blurb: 'The snowplough is late and the cabins on Timberline Drive have had no post for a week. Nan has the sacks.',
            ring: 'Dear, the post van is stuck at the depot and the cabins are snowed in. Would you take the parcels up? I have them all sorted.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_pc_nan', 'Six parcels. They fell off the van on the way up, I am afraid, so they will be in the snow along the road.'], ['me', 'All six?'], ['cp_pc_nan', 'The van has a very bad door.']]),
                { type: 'hunt', at: { district: 'villas', from: 'start', dist: [200, 500] }, n: 6, r: 70, item: 'parcel', text: 'Find the six parcels in the snow along the road', label: 'The parcels', checkpoint: true },
                { type: 'goto', at: { same: 'start' }, text: 'Bring them back to Nan', r: 10, label: 'Nan' },
            ],
            outro: [{ lines: [['cp_pc_nan', 'All six! Mr Pike\'s bulbs, the Larsens\' medicine, and a very heavy box for the ranger. Thank you, dear.']] }],
        },
        {
            id: 'cp_pc_damjump', name: 'Spillway Run', kind: 'job', who: null, giver: 'cp_pc_jory', needs: ['cp_pc_hillclimb'],
            at: { district: 'marina' },
            blurb: 'The dam road is straight for two hundred metres. Jory wants a speed trap time for the outfitters\' board.',
            ring: 'Dam road is clear and dry. Hit a hundred and ten over the top and you go on the board.',
            reward: { tier: 'small' },
            steps: [
                { type: 'stunt', at: { landmark: 'city_pc_dam' }, speed: 110, r: 90, secs: 120, late: 'No speed on the board today', text: 'Hit 110 km/h across the top of the dam', label: 'The dam road' },
            ],
            outro: [{ lines: [['cp_pc_jory', 'On the board. In chalk, but on the board.']] }],
        },
        {
            id: 'cp_pc_firewood', name: 'Firewood for the Lodge', kind: 'job', who: null, giver: 'cp_pc_hattie',
            at: { district: 'industry', pick: 1 },
            blurb: 'The lodge has run out of firewood the night before the first big weekend. The mill has a stack going spare.',
            ring: 'The lodge is out of wood and half the valley is booked in for the weekend. Can you fetch a load from the mill?',
            reward: { tier: 'small' },
            steps: [
                { type: 'steal', at: { from: 'start', dist: [30, 90] }, car: 'pickup', paint: 0x7a2a20, text: 'Take the mill\'s spare pickup (the foreman said yes)', label: 'The pickup' },
                { type: 'pickup', at: { same: 'start' }, item: 'gear', text: 'Load the firewood', label: 'The woodpile' },
                { type: 'deliver', at: { landmark: 'city_pc_lodge' }, what: 'car', secs: 240, maxDamage: 2, text: 'Get the wood to the lodge before the guests arrive', label: 'Summit Lodge' },
            ],
            outro: [{ lines: [['cp_pc_hattie', 'They lit the big fire the minute you drove in. Supper is on me.']] }],
        },
    ],
};
