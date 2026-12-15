// Chicago's missions for the Content pack (round 31): the source of missions/chicago.json. Plain data, checked by
// web/src/game/content/validate.js. Every place is a rule (a kind of district, a landmark by id, the map's own spots),
// never a coordinate; the pay is a tier. The four are the city's own (data/cities/chicago.js cast: 0 Kasia, 1 Oz,
// 2 Inge, 3 Iggy). Original story and names; it sits beside the city's own story ("Lake Effect") and does not repeat it.
//
// "Bootleg Summer": Euphemia Starks is ninety-one and owns the Blue Lantern, the last of the old Bronzeville supper
// clubs, and the club is three months from the bank. Her grandfather ran rye whiskey for a living and, the family
// says, buried the profits somewhere in the city the summer of the big raid. An antiques dealer from the Gold Coast,
// Lucius Vandermolen, has been buying up the old man's things at estate sales, and he is closer to the money than
// she is. Four clues: a trunk, a plate under the elevated, a meeting by the lake, a clock. The end, on a hot night at
// the pier: the money saves the club, or the four keep it.
const sc = (lines, at) => (at ? { type: 'scene', lines, at } : { type: 'scene', lines });

export default {
    format: 1,
    city: 'chicago',
    cast: {
        cp_chi_euphemia: { name: 'Euphemia Starks', roster: 'pensioner_05', role: 'ninety-one years old and owner of the Blue Lantern, the last supper club in Bronzeville', color: '#ffc837', bye: 'The band plays at nine. Wear a jacket.' },
        cp_chi_lucius: { name: 'Lucius Vandermolen', roster: 'office_08', role: 'an antiques dealer on the Gold Coast who buys dead men\'s things and listens to their stories', color: '#b27aff' },
        cp_chi_pazdan: { name: 'Thurgood Pazdan', roster: 'office_12', role: 'Euphemia\'s lawyer, nephew of her late bandleader, who has not been paid since spring', color: '#00abeb', bye: 'Do nothing I would have to defend.' },
        cp_chi_barnaby: { name: 'Barnaby Kowalczyk', roster: 'mechanic_02', role: 'runs midnight races on the lower streets under the Loop and sells oil changes by day', color: '#7fd07a', bye: 'Watch the pillars. The pillars do not move.' },
        cp_chi_augustina: { name: 'Augustina Reyes-Hart', roster: 'office_03', role: 'dispatches cabs from a desk in the West Loop and has opinions about everybody\'s driving', color: '#c8a0e0', bye: 'Meter is running. Mine, not yours.' },
        cp_chi_leopold: { name: 'Leopold Hruby', roster: 'chef_01', role: 'has sold hot dogs with everything but ketchup from the same Pilsen stand for thirty years', color: '#e0a030', bye: 'No ketchup. I am serious.' },
        cp_chi_nadezhda: { name: 'Nadezhda Kowal', roster: 'street_09', role: 'plans the kind of jobs that need a quiet car and a long look first', color: '#9aa3ad', bye: 'You were never in Canal Yards.' },
        cp_chi_guard: { name: 'Ferris Mulcahy', roster: 'police_07', role: 'the senior guard on the armoured van out of the Canal Yards depot', color: '#8a8e94' },
        cp_chi_bride: { name: 'Rosalind Achebe-Nowak', roster: 'office_11', role: 'a bride whose limousine went to the wrong church', color: '#f4f0e8', bye: 'If you ever marry, I owe you a cake.' },
    },
    chains: [
        { id: 'cp_chi_story', title: 'Bootleg Summer', blurb: 'A Bronzeville supper club is three months from the bank, and its owner\'s grandfather buried his whiskey money somewhere in the city in the summer of the big raid. A Gold Coast dealer is closer to it than she is.', missions: ['cp_chi_estatesale', 'cp_chi_underthel', 'cp_chi_bandshell', 'cp_chi_clockworks', 'cp_chi_lastcall'] },
    ],
    missions: [
        {
            id: 'cp_chi_estatesale', name: 'Estate Sale', kind: 'story', who: [0], giver: 'cp_chi_euphemia',
            at: { district: 'blocks', pick: 3 },
            blurb: 'Euphemia\'s cousin\'s house in Bridgeport is being cleared, and the old man\'s steamer trunk is in the movers\' van. A dealer from the Gold Coast has already paid for it. Kasia knows every alley between here and there.',
            ring: 'Miss Wojcik? Euphemia Starks, from the Blue Lantern. My cousin\'s house is being cleared and Granddaddy\'s trunk is on a van to the Gold Coast. That trunk is mine by any decent law.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_chi_euphemia', 'A steamer trunk with brass corners and his initials, E.S. Nobody opened it for seventy years because the key was lost.'], [0, 'And the van?'], ['cp_chi_euphemia', 'White, with a man in a bow tie riding up front. Mr Vandermolen does not trust movers.'], [0, 'Smart man. Neither do I.']]),
                { type: 'chase', at: { district: 'villas', from: 'start', dist: [300, 700] }, car: 'stepvan', paint: 0xf2f2ee, speed: 16, hp: 0.85, text: 'Stop the movers\' van before it reaches the Gold Coast', label: 'The van', checkpoint: true },
                { type: 'pickup', at: { same: 'prev' }, item: 'case', text: 'Take the steamer trunk out of the back', label: 'The trunk' },
                { type: 'deliver', at: { district: 'blocks', from: 'start', dist: [100, 600] }, what: 'any', r: 14, text: 'Bring the trunk to the Blue Lantern', label: 'The Blue Lantern', checkpoint: true },
            ],
            outro: [{ lines: [[0, 'Old suits, a trumpet with no mouthpiece, and a ledger in a code I cannot read.'], ['cp_chi_euphemia', 'That is not code, dear. That is how Granddaddy wrote numbers. Rivets. He counted everything in rivets.'], [0, 'Rivets of what?'], ['cp_chi_euphemia', 'Of the elevated. He worked on it before he worked on whiskey.']] }],
        },
        {
            id: 'cp_chi_underthel', name: 'Under the El', kind: 'story', who: [1], giver: 'cp_chi_euphemia',
            at: { district: 'old', pick: 2 },
            blurb: 'The ledger counts rivets along the elevated loop to one plate that was bolted on, not riveted. Oz riveted that steel for twenty-two years.',
            ring: 'Mr Gaines, Euphemia Starks. The ledger points to a plate on the elevated, a bolted one. My grandfather left something behind it. You would know a bolt from a rivet, I am told.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_chi_euphemia', 'Four hundred and twelve rivets from the corner, it says. Then a plate with six bolts.'], [1, 'Twenty-two years I re-riveted that loop. Never saw a bolted plate on it.'], ['cp_chi_euphemia', 'Granddaddy said nobody ever looks closely at the El. They just complain about it.'], [1, 'He was right about that.']]),
                { type: 'goto', at: { landmark: 'city_chi_loop' }, text: 'Find the bolted plate on the elevated loop', r: 18, label: 'The elevated', checkpoint: true },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Unbolt the plate and take what is behind it', label: 'The plate' },
                { type: 'kill', at: { from: 'prev', dist: [20, 40] }, n: 2, accuracy: 0.12, hp: 55, text: 'Vandermolen had you followed: deal with them', label: 'Vandermolen\'s men' },
                { type: 'lose', stars: 1, why: 'A fight under the elevated', text: 'Lose the police' },
            ],
            outro: [{ lines: [[1, 'A tin box. A photograph of a bandstand by the lake, and a ticket stub for a concert in nineteen thirty-one.'], ['cp_chi_euphemia', 'The bandshell. He proposed to my grandmother there.'], [1, 'Vandermolen\'s men knew where I was going. He has a copy of the ledger.']] }],
        },
        {
            id: 'cp_chi_bandshell', name: 'Lakefront Bandshell', kind: 'setup', who: [2], giver: 'cp_chi_pazdan',
            at: { district: 'civic', pick: 2 },
            blurb: 'Vandermolen is meeting a buyer at the lakefront bandshell, and Euphemia\'s lawyer wants a photograph of who. Inge watched boats on this lake for eight years.',
            ring: 'Ms Solberg, Thurgood Pazdan, Mrs Starks\'s attorney. Vandermolen is meeting someone at the bandshell tonight. If he has partners I need a face. From a distance, please.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_chi_pazdan', 'He likes the concerts. Third row, aisle seat. The buyer will come to him.'], [2, 'Eight years on the lake, I learned to watch a man\'s hands, not his face.'], ['cp_chi_pazdan', 'Photograph both, if it is all the same.']]),
                { type: 'photo', at: { landmark: 'city_chi_bandshell' }, person: 'cp_chi_lucius', range: 70, near: 10, text: 'Photograph Vandermolen at the bandshell (keep your distance)', label: 'The bandshell', checkpoint: true },
                { type: 'goto', at: { landmark: 'city_chi_fountain' }, text: 'Lose yourself in the crowd at the great fountain', r: 18, label: 'The fountain', checkpoint: true },
            ],
            outro: [{ lines: [[2, 'He gave the buyer a drawing of a clock face. The hands set at a quarter past nine.'], ['cp_chi_pazdan', 'The terracotta clock. It has said a quarter past nine since the war.'], [2, 'Then that is not a broken clock. That is a note.']] }],
        },
        {
            id: 'cp_chi_clockworks', name: 'A Quarter Past Nine', kind: 'story', who: [3], giver: 'cp_chi_euphemia',
            at: { district: 'old', pick: 3 },
            blurb: 'The terracotta clock stopped at a quarter past nine in the summer of the raid and nobody has wound it since. Iggy knows the locks in every old basement in the Loop.',
            ring: 'Mr Moy, Euphemia Starks. The clock on the old terracotta building. Granddaddy set it and stopped it. Whatever is left, it is in the works.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_chi_euphemia', 'The building is offices now. The clock room has an electric lock somebody put in for the insurance.'], [3, 'Those locks went in the same year as the bridge panels I wired. Same relays. Same lazy man.'], ['cp_chi_euphemia', 'You make it sound easy.'], [3, 'It is never easy. It is only familiar.']]),
                { type: 'enter', at: { landmark: 'city_chi_clocktower' }, text: 'Get into the terracotta clock building', label: 'The Terracotta Clock', checkpoint: true },
                { type: 'hack', at: { same: 'prev' }, len: 6, secs: 18, text: 'Open the clock room\'s electric lock', label: 'The clock room' },
                { type: 'escape', dist: 160, text: 'Leave before the night watchman finishes his round' },
                { type: 'goto', at: { landmark: 'city_chi_gate', or: { district: 'old', from: 'prev', dist: [200, 800] } }, text: 'Meet Euphemia at the Chinatown gate', r: 14, label: 'Chinatown Gate', checkpoint: true },
            ],
            fails: ['dead', 'arrested', 'stars:2'],
            outro: [{ lines: [[3, 'A brass key behind the pendulum and a note: "Under the ice house at the end of the pier."'], ['cp_chi_euphemia', 'The pier had an ice house in those days. They store the festival rides in it now.'], [3, 'And Vandermolen bought the festival\'s storage contract last week.']] }],
        },
        {
            id: 'cp_chi_lastcall', name: 'Last Call at the Pier', kind: 'story', who: null, giver: 'cp_chi_euphemia',
            at: { district: 'blocks', pick: 4 },
            blurb: 'Vandermolen\'s men have dug out the old ice house under the pier and are loading a safe onto a truck tonight. Euphemia has the key. All four are needed.',
            ring: 'They found it. Lord help me, they found it, and they are putting it on a truck at the pier. I have the key and the four of you. That will have to be enough.',
            reward: { tier: 'finale' },
            steps: [
                sc([['cp_chi_euphemia', 'A green safe, as tall as me. They are driving it off the pier tonight while the fireworks keep everybody looking up.'], [0, 'Then the truck does not leave the lakefront.'], [1, 'A safe like that needs two men to lift. Or me.'], [2, 'His men will be on the promenade.'], [3, 'And Vandermolen keeps the paperwork that says the pier is his. I want that too.']]),
                { type: 'switch', to: 0, at: { same: 'start' }, text: 'Switch to Kasia (hold Z): she drives', onStart: [['hour', 21]] },
                { type: 'chase', at: { landmark: 'city_chi_pier', or: { district: 'civic', from: 'start', dist: [300, 800] } }, car: 'boxtruck', paint: 0x2a3a4a, speed: 15, hp: 0.9, text: 'Stop the truck with the safe before it leaves the lakefront', label: 'The truck', checkpoint: true },
                { type: 'switch', to: 2, at: { from: 'prev', dist: [40, 70] }, text: 'Switch to Inge (hold Z): his men are coming' },
                { type: 'kill', at: { same: 'prev' }, n: 3, accuracy: 0.15, spread: 6, text: 'Stop Vandermolen\'s men', label: 'Vandermolen\'s men', checkpoint: true },
                { type: 'switch', to: 1, at: { same: 'prev' }, text: 'Switch to Oz (hold Z): the safe' },
                { type: 'pickup', at: { same: 'prev' }, item: 'case', text: 'Get the safe\'s contents out of the truck' },
                { type: 'switch', to: 3, at: { same: 'prev' }, text: 'Switch to Iggy (hold Z): the papers' },
                { type: 'goto', at: { landmark: 'city_chi_beachhouse', or: { district: 'civic', from: 'prev', dist: [300, 800] } }, text: 'Catch Vandermolen at the beach house with the pier papers', r: 16, label: 'The beach house', checkpoint: true },
                sc([['cp_chi_lucius', 'Bundles of old notes, a few gold coins, and nobody alive to say whose. Half to you, half to me. Or all of it, and I forget your faces.'], [0, 'It belongs to Euphemia.'], ['cp_chi_lucius', 'It belongs to a bootlegger who died in nineteen fifty. History is for sale, Ms Wojcik. I should know.']]),
                { type: 'choice', key: 'cp_chi_end', text: 'Choose', prompt: 'The bootlegger\'s money. Euphemia is waiting at the Blue Lantern; Vandermolen is offering to look the other way.', options: [{ v: 'lantern', label: 'Give it all to Euphemia' }, { v: 'bootleg', label: 'Keep the bootleg money' }] },
                { type: 'lose', stars: 2, why: 'A gunfight on the lakefront in the fireworks', text: 'Lose the police' },
            ],
            outro: [
                { if: { cp_chi_end: 'lantern' }, lines: [['cp_chi_euphemia', 'The bank is paid. The band is paid. Mr Pazdan is paid, which he says is a first.'], ['me', 'And your grandfather?'], ['cp_chi_euphemia', 'He gets a toast every night at nine fifteen. For as long as the Lantern is lit.']] },
                { if: { cp_chi_end: 'bootleg' }, lines: [['cp_chi_pazdan', 'Mrs Starks has asked me to tell you that she is not angry. She is disappointed. Which, from her, is worse.'], ['me', 'Tell her the first round at the Lantern is on us. Every night.']] },
            ],
        },
        // ---- races, set-ups and odd jobs
        {
            id: 'cp_chi_lowerwacker', name: 'Lower Streets', kind: 'race', who: null, giver: 'cp_chi_barnaby',
            at: { district: 'towers', pick: 1 },
            blurb: 'Barnaby\'s midnight race on the streets under the Loop: pillars, puddles and orange light.',
            ring: 'Lower streets are empty after midnight. Three legs. Watch the pillars, they have been there since before your grandmother.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_chi_barnaby', 'Three legs. The lights down there make everything orange, so you will not see the puddles till you are in them.'], ['me', 'Any tips?'], ['cp_chi_barnaby', 'Do not hit a pillar. That is the whole tip.']]),
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 3, pace: 16, late: 'Too slow under the Loop', text: 'Through the gates before the clock runs out', key: 'chi_lower' },
            ],
            outro: [{ lines: [['cp_chi_barnaby', 'Clean run. My oil-change customers would never believe it.']] }],
        },
        {
            id: 'cp_chi_lakeshore', name: 'Lakeshore Rivals', kind: 'race', who: null, giver: 'cp_chi_barnaby', needs: ['cp_chi_lowerwacker'],
            at: { district: 'civic', pick: 3 },
            blurb: 'Up the lakefront past the museums against two of Barnaby\'s regulars, with the wind coming off the water.',
            ring: 'You did the lower streets. Now try the lake drive with company. Two of my regulars think you got lucky.',
            reward: { tier: 'medium' },
            steps: [
                { type: 'trial', at: { from: 'start', dist: [0, 60] }, legs: 4, pace: 17, rivals: 2, late: 'The regulars beat you up the lake', text: 'Beat the regulars along the lakefront', key: 'chi_lake' },
            ],
            outro: [{ lines: [['cp_chi_barnaby', 'They want a rematch. They always want a rematch. Tell them to bring money.']] }],
        },
        {
            id: 'cp_chi_canalyards', name: 'Canal Yards Depot', kind: 'setup', who: null, giver: 'cp_chi_nadezhda',
            at: { district: 'foundry', pick: 1 },
            blurb: 'An armoured van leaves the Canal Yards depot at six every morning. Nadezhda needs the senior guard\'s face and a car that can take a pothole at speed.',
            ring: 'There is a van that leaves the Canal Yards at six. I need its guard on camera and a car with a heavy foot under it. Coffee at the bakery on Halsted, after.',
            reward: { tier: 'medium' },
            steps: [
                sc([['cp_chi_nadezhda', 'The guard buys a coffee across from the gate every morning. Big man, moustache, south side ball cap.'], ['me', 'A south sider guarding money on the north side of the river?'], ['cp_chi_nadezhda', 'Brave man. Get his face anyway.']]),
                { type: 'photo', at: { district: 'industry', from: 'start', dist: [150, 500] }, person: 'cp_chi_guard', range: 60, near: 8, text: 'Photograph the guard at the depot gate', label: 'The depot gate', checkpoint: true },
                { type: 'steal', at: { from: 'prev', dist: [100, 250] }, car: 'muscle', paint: 0x1a1a1e, text: 'Take a black muscle car from the body shop', label: 'The muscle car', checkpoint: true },
                { type: 'deliver', at: { district: 'old', from: 'start', dist: [200, 800] }, what: 'car', leave: true, maxDamage: 1.5, text: 'Leave it in the lock-up behind the bakery', label: 'The lock-up' },
            ],
            outro: [{ lines: [['cp_chi_nadezhda', 'Good face. Good car. Now we wait for a day game at the ballpark, when the whole north side is looking the other way.']] }],
        },
        {
            id: 'cp_chi_wrongchurch', name: 'The Wrong Church', kind: 'job', who: null, giver: 'cp_chi_augustina',
            at: { district: 'midtown', pick: 2 },
            blurb: 'A bride is standing on the steps of the wrong church in Wicker Park, and the right one is across town. Augustina has no cabs free.',
            ring: 'I have a bride on the wrong church steps, a limo driver who cannot read, and not one cab on the board. You have a car. Go.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_chi_augustina', 'Her name is Rosalind. White dress, flowers, not happy. The ceremony starts when she gets there, the priest says, but he does not mean it.'], ['me', 'How long do I have?'], ['cp_chi_augustina', 'Less than you think. Mind the train.']]),
                { type: 'pickup', at: { district: 'old', from: 'start', dist: [150, 450] }, person: 'cp_chi_bride', text: 'Pick up the bride from the church steps', label: 'The bride' },
                { type: 'dash', at: { district: 'blocks', from: 'prev', dist: [700, 1400] }, pace: 11, late: 'The guests went home', text: 'Get her to the right church before the guests give up', car: true, r: 16, label: 'The right church', checkpoint: true },
            ],
            outro: [{ lines: [['cp_chi_augustina', 'She made it. The limo driver did not, and I fired him. Want a job?']] }],
        },
        {
            id: 'cp_chi_deepdish', name: 'Deep Dish', kind: 'job', who: null, giver: 'cp_chi_augustina',
            at: { district: 'towers', pick: 2 },
            blurb: 'The pizzeria\'s delivery driver quit mid-shift and left the pies on the roof of his car. Augustina\'s cousin runs the pizzeria.',
            ring: 'My cousin\'s driver quit and left six pies on the roof of his car. On the roof. Somewhere between River North and the river. Find them while they are warm.',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_chi_augustina', 'Six deep dish pies in boxes. He drove off and they slid off one by one, the cook says.'], ['me', 'A deep dish pizza weighs as much as a brick.'], ['cp_chi_augustina', 'So they did not go far.']]),
                { type: 'hunt', at: { district: 'midtown', from: 'start', dist: [150, 500] }, n: 6, r: 80, item: 'parcel', text: 'Find the six pizza boxes along the street', label: 'The pizzas', checkpoint: true },
                { type: 'goto', at: { same: 'start' }, text: 'Bring them back to the pizzeria', r: 10, label: 'The pizzeria' },
            ],
            outro: [{ lines: [['cp_chi_augustina', 'All six, and only one upside down. My cousin says you can eat that one.']] }],
        },
        {
            id: 'cp_chi_redhots', name: 'No Ketchup', kind: 'side', who: null, giver: 'cp_chi_leopold',
            at: { district: 'old', pick: 4 },
            blurb: 'Leopold\'s hot-dog cart has gone missing from Pilsen, and a new place in Fulton Market has started selling a dog that tastes very like his.',
            ring: 'My cart is gone. Thirty years, the cart and the recipe. And now some place in Fulton Market sells my dog for nine dollars. Nine dollars! With ketchup on the menu!',
            reward: { tier: 'small' },
            steps: [
                sc([['cp_chi_leopold', 'The cart is on a trailer behind a grey van. The van is from that place with the long name and no chairs.'], ['me', 'And the recipe?'], ['cp_chi_leopold', 'In my head. They only took the cart. But the cart is family.']]),
                { type: 'chase', at: { district: 'foundry', from: 'start', dist: [300, 700] }, car: 'van', paint: 0x6a6e74, speed: 15, hp: 0.8, text: 'Stop the grey van towing Leopold\'s cart', label: 'The grey van', checkpoint: true },
                { type: 'pickup', at: { same: 'prev' }, item: 'gear', text: 'Unhitch the cart\'s umbrella and the steamer', label: 'The cart' },
                { type: 'deliver', at: { same: 'start' }, what: 'any', r: 12, text: 'Bring it all back to Leopold\'s corner', label: 'Leopold\'s corner' },
            ],
            outro: [{ lines: [['cp_chi_leopold', 'Mustard, onions, relish, tomato, pickle, peppers, celery salt. Never ketchup. Eat. You have earned it.']] }],
        },
    ],
};
