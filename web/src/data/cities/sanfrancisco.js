// San Francisco (round 30): the city of hills on the bay. Everything the game needs to know about the city that is not
// in its map data (web/models/cities/sanfrancisco.bin.gz). docs/ADDING-A-CITY.md explains every field.
//
// The map is not a copy of the real one: it is an original, stylised San Francisco laid out by rule
// (web/tools/city/designs/sanfrancisco.mjs, web/tools/city/synth.mjs) and made into map data by the shared converter:
// the bay on the north and east, a red suspension bridge over the strait in the north-west to the wooded headlands,
// a long suspension span from the waterfront out to an island in the bay, steep hills (Telegraph, Russian, Nob,
// Pacific Heights, the twin summits, Potrero, Bernal) with the streets running straight over them, the small grid north
// of the main diagonal street and the big blocks south of it turned with it, piers along the waterfront, a crooked
// street, a long park, the wooded old fort by the bridge, Victorian row houses.
// Plain data (node.js reads it too). No imports.

// (the area, and metres in it to degrees: x east from its west edge, z south from its north edge; the converter's frame)
const A = { w: -122.475, e: -122.39, s: 37.752, n: 37.815 };
const P = (A.s + A.n) / 2 * Math.PI / 180, KX = 111412.84 * Math.cos(P) - 93.5 * Math.cos(3 * P), KZ = 111132.92 - 559.82 * Math.cos(2 * P) + 1.175 * Math.cos(4 * P);
const at = (x, z) => ({ lat: +(A.n - z / KZ).toFixed(6), lon: +(A.w + x / KX).toFixed(6) });
const pt = (x, z) => { const p = at(x, z); return [p.lat, p.lon]; };

export default {
    id: 'sanfrancisco',
    name: 'San Francisco',
    state: 'California',
    ready: true,
    blurb: 'Cable cars over steep hills, two great suspension bridges, painted row houses, the piers and the fog coming in through the strait.',
    area: A,
    minArea: 30,
    districts: [
        // the waterfront and the centre
        { name: 'Financial District', ...at(5050, 2550), kind: 'towers', color: '#3f6fb8', landmark: 'the pyramid tower and the canyons of offices', more: [pt(5450, 2750), pt(4750, 2750)] },
        { name: 'Union Square', ...at(4500, 2950), kind: 'midtown', color: '#7f6fb8', landmark: 'the department stores and the cable car turntable' },
        { name: 'Chinatown', ...at(4520, 2400), kind: 'old', color: '#d83a2a', landmark: 'the dragon gate and the lanterns' },
        { name: 'North Beach', ...at(4450, 1880), kind: 'old', color: '#c8805a', landmark: 'the cafes and the old bookshops' },
        { name: 'Telegraph Hill', ...at(4780, 1520), kind: 'villas', color: '#8fb878', landmark: 'the white tower on the hilltop', rise: 'low' },
        { name: 'Fisherman\'s Wharf', ...at(3900, 1150), kind: 'old', color: '#e0a030', landmark: 'the piers, the crab stands and the sea lions', more: [pt(3450, 1180)] },
        { name: 'Russian Hill', ...at(3450, 1850), kind: 'blocks', color: '#a8a060', landmark: 'the crooked street', rise: 'low' },
        { name: 'Nob Hill', ...at(4000, 2480), kind: 'blocks', color: '#b0a070', landmark: 'the grand hotels at the top of the cable car', rise: 'mid' },
        { name: 'Tenderloin', ...at(4000, 3150), kind: 'blocks', color: '#a09070', landmark: 'the old hotels and the neon', rise: 'mid' },
        { name: 'Civic Center', ...at(3550, 3600), kind: 'civic', color: '#80b4a0', landmark: 'the domed city hall' },
        { name: 'SoMa', ...at(4900, 3850), kind: 'foundry', color: '#86705e', landmark: 'the lofts and the start-ups', more: [pt(5450, 3350), pt(4300, 4300)] },
        { name: 'Mission Bay', ...at(5750, 4600), kind: 'midtown', color: '#5f86c4', landmark: 'the ballpark and the new labs', more: [pt(5450, 4250)] },
        { name: 'Dogpatch', ...at(6050, 5700), kind: 'industry', color: '#7c8a96', landmark: 'the old shipyards', more: [pt(6150, 6500)] },
        { name: 'Potrero Hill', ...at(5100, 5450), kind: 'villas', color: '#98b078', landmark: 'the view down to the bay' },
        { name: 'The Mission', ...at(3800, 5300), kind: 'old', color: '#d4605a', landmark: 'the murals and the taquerias', more: [pt(3750, 6000), pt(4200, 4750)] },
        { name: 'Castro', ...at(2900, 5100), kind: 'blocks', color: '#c86f9c', landmark: 'the old cinema and the rainbow crossings', rise: 'low' },
        { name: 'Haight', ...at(2200, 4350), kind: 'blocks', color: '#b88f6f', landmark: 'the Victorians and the vintage shops', rise: 'low' },
        { name: 'Western Addition', ...at(2750, 3350), kind: 'blocks', color: '#a8866a', landmark: 'the painted ladies on the square', rise: 'low', more: [pt(3150, 2900), pt(3050, 3550)] },
        { name: 'Pacific Heights', ...at(2400, 2250), kind: 'villas', color: '#84b87c', landmark: 'the mansions on the ridge', more: [pt(3000, 2400)] },
        { name: 'Marina', ...at(2650, 1520), kind: 'villas', color: '#8fc0a0', landmark: 'the rotunda by the lagoon and the yachts', rise: 'low' },
        { name: 'Presidio', ...at(700, 1950), kind: 'civic', color: '#5f8a50', landmark: 'the old fort in the eucalyptus woods' },
        { name: 'Richmond', ...at(700, 3100), kind: 'blocks', color: '#b0a880', landmark: 'the dim sum and the long avenues', rise: 'house', more: [pt(1300, 3200)] },
        { name: 'Hayes Valley', ...at(3250, 3950), kind: 'old', color: '#c09060', landmark: 'the boutiques under the old freeway', rise: 'low' },
        { name: 'Headlands', ...at(1200, 230), kind: 'civic', color: '#6f9a5a', landmark: 'the bluffs across the strait' },
        { name: 'Golden Park', ...at(1100, 3720), kind: 'civic', color: '#6fb46a', landmark: 'the long park, the lake and the glass house', more: [pt(2100, 3720)] },
        { name: 'Sunset', ...at(600, 4900), kind: 'blocks', color: '#b4a07e', landmark: 'the stucco houses in the fog', rise: 'house', more: [pt(500, 6100), pt(800, 4200)] },
        { name: 'Twin Summits', ...at(1800, 5650), kind: 'villas', color: '#8a9a6a', landmark: 'the two summits and the radio mast' },
        { name: 'Excelsior', ...at(2700, 6600), kind: 'blocks', color: '#a8a070', landmark: 'the houses down the long slopes', rise: 'house' },
        { name: 'Bernal Heights', ...at(4400, 6550), kind: 'villas', color: '#9cc083', landmark: 'the bald hill with the swing' },
        { name: 'Gull Island', ...at(7100, 2950), kind: 'civic', color: '#e0a030', landmark: 'the island under the bay span' },
        { name: 'The Rock', ...at(4430, 430), kind: 'civic', color: '#9a8a80', landmark: 'the old prison on the island' },
    ],
    belt: {
        depth: 1500,
        roll: 1,
        n: { name: 'Marin Hills', kind: 'village', color: '#5f8a50', landmark: 'the dark hills over the strait', rim: 'hills' },
        s: {
            parts: [
                { name: 'Daly Hills', kind: 'suburb', color: '#a8a880', landmark: 'the boxes of little houses over the hills', at: [0.3, 0.5] },
                { name: 'Bayview', kind: 'blocks', color: '#a09070', landmark: 'the old shipyard streets', at: [0.8, 0.4] },
            ],
        },
        w: {
            depth: 2200,
            // (the ocean: the outer Sunset runs down to a long beach, the sea beyond to the world's edge)
            coast: { out: 1500, from: 0.42, to: 1.2, beach: 110, top: 5, keep: 0 },
            parts: [
                { name: 'Outer Sunset', kind: 'suburb', color: '#b4a07e', landmark: 'the long avenues down to the ocean', at: [0.7, 0.3] },
                { name: 'Sea Cliff', kind: 'villas', color: '#84b87c', landmark: 'the houses on the cliffs', at: [0.2, 0.3] },
            ],
        },
        rim: 'hills',
    },
    waters: [
        { name: 'San Francisco Bay', ...at(6900, 1400) }, { name: 'San Francisco Bay', ...at(7000, 5200) }, { name: 'San Francisco Bay', ...at(4000, 700) },
        { name: 'the Strait', ...at(1500, 900) }, { name: 'the Strait', ...at(300, 950) },
        { name: 'Spreckels Lake', ...at(1300, 3720) },
    ],
    flights: [{ name: 'Bay Heliport', ...at(6080, 4950) }, { name: 'Bayshore Road (to the airport)', ...at(5600, 6900) }],
    start: at(4560, 2970),
    police: 'San Francisco Police Department',
    // cypress and eucalyptus in the old fort's woods, on the headlands and in the long park; street trees down the
    // avenues; a few palms along the waterfront and on the main street (the rules' palms become street trees, their
    // shore palms stay palms); cool green-grey ground, fog-damp lawns
    biome: { trees: 'temperate', treeMap: { PALM: 'BROAD', SABAL: 'PALM', MANGROVE: 'CYPRESS', BALDCYPRESS: 'CYPRESS', CACTUS: 'PINE', LIVEOAK: 'BROAD' }, ground: 'sand and serpentine under the fog', beyond: 'the dark hills over the strait and the ocean', canopy: 0.42,
        groundColors: { industry: [124, 120, 110], port: [118, 116, 110], foundry: [128, 120, 108], blocks: [118, 132, 98], old: [126, 124, 106], woods: [70, 104, 64], civic: [96, 140, 80], villas: [100, 138, 84], suburb: [112, 134, 92] },
        grounds: { dirt: [126, 112, 92], path: [182, 170, 146], gravel: [154, 150, 142] } },
    // cool all year, the fog banks coming in through the strait from the evening to the late morning (and in a summer
    // breeze); a little rain in winter, no snow, no hurricanes or tornadoes, the ground that moves now and then
    weather: { climate: 'temperate', rain: 0.5, tmeanYear: 14.5, tswing: 3.5, fogs: 1.4, hurricanes: false, cloudburst: false, flood: false, tornado: false, wildfire: false, snow: false, quake: true,
        seasons: { leaf: 0.3, snow: 0, light: true } },
    // (round 22) the city at night (render/citynight.js; the fields are described in data/cities/newyork.js)
    night: {
        glows: [
            { at: 'sf_redbridge', off: [0, 150, 0], w: 60, h: 40, color: '#ff8a5a', k: 0.7 },
            { at: 'sf_redbridge', off: [0, 40, 0], w: 120, h: 50, color: '#ffb070', k: 0.45, mode: 'wash' },
            { at: 'sf_bayspan', off: [0, 70, 0], w: 140, h: 50, color: '#e8f0ff', k: 0.6 },
            { at: 'sf_pyramid', off: [0, 255, 0], w: 14, h: 30, color: '#fff4d8', k: 1.3 },
            { at: 'sf_pyramid', off: [0, 262, 0], w: 6, h: 6, color: '#ff4030', k: 1.4, mode: 'beam' },
            { at: 'sf_hilltower', off: [0, 58, 0], w: 18, h: 30, color: '#f4f0e8', k: 1.0, mode: 'wash' },
            { at: 'sf_ferry', off: [0, 60, 0], w: 18, h: 24, color: '#fff0c0', k: 1.0 },
            { at: 'sf_cityhall', off: [0, 70, 0], w: 50, h: 50, color: '#ffd890', k: 0.9 },
            { at: 'sf_ballpark', off: [0, 40, 0], w: 200, h: 70, color: '#f4f6ff', k: 0.35, until: 0.5 },
            { at: 'sf_rotunda', off: [0, 20, 0], w: 70, h: 40, color: '#ffc890', k: 0.6, mode: 'wash' },
            { at: 'sf_mast', off: [0, 150, 0], w: 30, h: 60, color: '#ff4030', k: 0.8 },
            { at: 'sf_dragongate', off: [0, 8, 0], w: 18, h: 12, color: '#ff5030', k: 0.7, mode: 'wash' },
            { at: 'sf_wharf', off: [0, 10, 0], w: 30, h: 16, color: '#ffb040', k: 0.8 },
            { at: 'sf_conservatory', off: [0, 10, 0], w: 60, h: 20, color: '#c0ffd8', k: 0.5, mode: 'wash' },
        ],
        screens: [
            { at: 'sf_ballpark', off: [0, 12, 0], reach: 40, colors: ['#f07020', '#f4f4f0', '#1c1c24'], pace: 2.2 },
            { at: 'sf_wharf', off: [0, 4, 6], reach: 26, colors: ['#ffb040', '#ff5030', '#40c0ff'], pace: 3.0 },
            { at: 'sf_dragongate', off: [0, 4, 0], reach: 24, colors: ['#ff3020', '#ffc040', '#ff6040'], pace: 4.0 },
        ],
        windows: { tall: [1.12, 0.7, 0.4], low: [0.66, 0.6, 0.34], nightlife: 0.58 },
    },
    // colours: street-name signs (white on green), taxis (yellow, a few green and blue), police cars (black and white)
    colors: { sign: '#0a5a34', taxi: '#f4c020', taxis: ['#f4c020', '#f4c020', '#2a8a4a', '#2a5ab0', '#f4f4f0'], police: ['#15161a', '#f4f4f0', '#c8a040'] },
    // the places people know: world/cities/sanfrancisco/ builds each, an original model of the game's own primitives.
    // Positions are metres in the design's frame (at(x, z): x east, z south; web/tools/city/designs/sanfrancisco.mjs).
    // `clear`: the map's own buildings within that many metres are left out (synth.mjs keeps its own lots off the plot
    // too); `flat`: the ground made level; `r`: the half-width kept clear of the streets; `onRoad`: on or over a street.
    landmarks: [
        // the two bridges: the map's own decks, with the towers, cables, hangers and railings built over them
        { id: 'sf_redbridge', name: 'The Red Bridge', ...at(1500, 910), build: 'redbridge', clear: 0, onRoad: true },
        { id: 'sf_bayspan', name: 'The Bay Span', ...at(6380, 2730), build: 'bayspan', clear: 0, onRoad: true },
        // the Financial District, Telegraph Hill and the waterfront
        { id: 'sf_pyramid', name: 'Needle Pyramid', ...at(5122, 2600), build: 'pyramid', clear: 34, flat: 34, flatEdge: 30, r: 20 },
        { id: 'sf_hilltower', name: 'Hilltop Tower', ...at(4622, 1588), build: 'hilltower', clear: 26, flat: 26, flatEdge: 30, r: 12 },
        { id: 'sf_ferry', name: 'The Ferry Hall', ...at(5885, 2820), build: 'ferry', clear: 50, flat: 55, flatEdge: 25, r: 14 },
        { id: 'sf_wharf', name: 'The Wharf and the Sea Lions', ...at(3750, 1250), build: 'wharf', clear: 0, r: 6 },
        { id: 'sf_rock', name: 'The Rock', ...at(4440, 430), build: 'rock', clear: 0, r: 10 },
        // the civic centre, the square of painted houses, Chinatown, Russian Hill
        { id: 'sf_cityhall', name: 'City Hall', ...at(3590, 3600), build: 'cityhall', clear: 70, flat: 70, flatEdge: 30, r: 40 },
        { id: 'sf_ladies', name: 'The Painted Row', ...at(2985, 3265), build: 'ladies', clear: 40, r: 8 },
        { id: 'sf_dragongate', name: 'The Dragon Gate', ...at(4560, 2600), build: 'dragongate', clear: 0, onRoad: true },
        { id: 'sf_lombard', name: 'The Crooked Street', ...at(3485, 2140), build: 'lombard', clear: 0, onRoad: true },
        // the cable cars: the two lines over Nob Hill (tracks and cars: runtime.js), the turntable at the foot of the
        // first, and the barn where the cables are wound
        { id: 'sf_cablecar', name: 'Cable Car Turntable', ...at(4060, 4112), build: 'cablecar', clear: 0, onRoad: true,
            lines: [[pt(4060, 4112), pt(4060, 1300)], [pt(5790, 2462), pt(3300, 2462)]] },
        { id: 'sf_carbarn', name: 'The Cable Car Barn', ...at(4122, 2416), build: 'carbarn', clear: 30, flat: 30, flatEdge: 24, r: 18 },
        // the Marina, the long park, the twin summits, the bay shore
        { id: 'sf_rotunda', name: 'Rotunda of the Fine Arts', ...at(1810, 1530), build: 'rotunda', clear: 90, flat: 100, flatEdge: 40, r: 50 },
        { id: 'sf_conservatory', name: 'The Glass Conservatory', ...at(2350, 3570), build: 'conservatory', clear: 0, flat: 40, flatEdge: 30, r: 30 },
        { id: 'sf_windmill', name: 'The Park Windmill', ...at(150, 3560), build: 'windmill', clear: 0, flat: 20, flatEdge: 20, r: 10 },
        { id: 'sf_mast', name: 'The Summit Mast', ...at(1760, 5560), build: 'mast', clear: 20, r: 10 },
        { id: 'sf_ballpark', name: 'Bayside Ballpark', ...at(5950, 4880), build: 'ballpark', clear: 100, flat: 100, flatEdge: 30, r: 85 },
    ],
    // THE PEOPLE OF THE STREET. Who walks where, what they wear here (suits and good coats downtown, hoodies, fleece vests
    // and backpacks in SoMa, layers for the fog everywhere, the shirts of made-up local teams, runners and dog walkers on
    // the green), and what they say. No real person, no real team.
    teams: ['San Francisco Seals (black and orange)', 'Bay City Gold Rush (red and gold)', 'Fog City Foghorns (navy and grey)', 'Strait FC (red and white)'],
    people: {
        where: { towers: 'downtown', midtown: 'downtown', old: 'old', villas: 'hills', blocks: '', foundry: 'tech', industry: 'industry', port: 'industry', civic: 'park', suburb: 'burb', woods: 'forest', village: 'burb' },
        places: {
            downtown: { office: 6, street: 3, tourist: 2.2, student: 1.2, nightlife: 1.0, shop: 1, chef: 0.6, pensioner: 0.5, jogger: 0.6, builder: 0.5 },
            tech: { office: 5, student: 2.0, street: 2.4, biker: 1.2, nightlife: 1.2, chef: 0.6, builder: 0.8, mechanic: 0.5, jogger: 0.6 },
            old: { street: 3.6, tourist: 2.0, nightlife: 2.0, student: 1.4, shop: 1.6, chef: 1.0, pensioner: 1.4, biker: 0.6, office: 0.8 },
            hills: { jogger: 2.8, pensioner: 2, street: 2.6, office: 1.8, student: 0.6, shop: 0.4, builder: 0.6, tourist: 0.6 },
            '': { street: 4.2, pensioner: 1.8, student: 1.2, builder: 1.0, mechanic: 0.6, shop: 0.8, jogger: 0.8, office: 0.8, biker: 0.5 },
            industry: { builder: 3.0, mechanic: 3.0, street: 1.8, chef: 0.5, student: 0.4, biker: 0.8, office: 0.6 },
            park: { jogger: 3.6, tourist: 2.6, student: 2.6, street: 2.2, pensioner: 1.4, shop: 0.4, biker: 0.6 },
            burb: { street: 3, pensioner: 2, office: 1.6, jogger: 1.4, shop: 1, student: 1, mechanic: 0.6 },
            forest: { jogger: 3.4, tourist: 1.6, street: 1.2, biker: 1.4, pensioner: 0.6 },
        },
        dress: [
            // suits and good wool coats downtown: charcoal, navy, camel; white and pale blue shirts
            { jobs: ['office'], where: ['downtown'], p: 0.75, shirt: [0x2e3034, 0x1e2a44, 0x8a6a48, 0xe8e8e4, 0x3a3f4a, 0xc8d4e4, 0x2e3034], pants: [0x15161a, 0x1a2644, 0x2e3034, 0x4a4a50] },
            // the start-ups in SoMa: grey and black hoodies, navy and olive fleece vests over checked shirts, dark jeans
            { jobs: ['office', 'student', 'street', 'biker'], where: ['tech', 'downtown'], p: 0.6, shirt: [0x6a6c70, 0x15161a, 0x1c2c48, 0x4a5a3a, 0x3a3f4a, 0x8a8c90, 0x1c2c48], pants: [0x1a2644, 0x15161a, 0x2a3a5a, 0x6a6a5a] },
            // layers for the fog: everyone else in a jacket or a jumper, in the city's greys, navies and mossy greens
            { jobs: ['street', 'pensioner', 'tourist', 'shop', 'student'], p: 0.45, shirt: [0x3a3f4a, 0x5a6a5a, 0x2a3a5a, 0x7a6a58, 0x4a4a50, 0x8a2a2a, 0x2e4a4a], pants: [0x1a2644, 0x2e3034, 0x4a4436, 0x6a6a5a] },
            // the tourists who believed it was summer: bright windbreakers bought at the wharf, shorts, goose-pimpled knees
            { jobs: ['tourist'], p: 0.4, shirt: [0xe0402a, 0xf0c020, 0x2a8ac0, 0xe8e8e4, 0xd85a9a], pants: [0xc8b898, 0x8a7a58, 0x3a5a8a] },
            // game day, any day: the made-up local teams (Seals black and orange, Gold Rush red and gold, Foghorns navy)
            { jobs: ['street', 'student', 'tourist', 'pensioner', 'shop'], p: 0.16, shirt: [0x15161a, 0xe0702a, 0xb02a2a, 0xd4a62a, 0x1c2c58, 0x8a8c90], pants: [0x15161a, 0x2e3034, 0x8a7a58, 0x1a2644] },
            // hi-vis and coveralls by the old shipyards and the piers
            { jobs: ['builder', 'mechanic'], where: ['industry', '', 'tech'], p: 0.7, shirt: [0xe07818, 0xd8d020, 0x2c3a4a, 0x1c2c58, 0xe07818, 0x8a8a80], pants: [0x2c3a4a, 0x1a2644, 0x4a4436, 0x8a8a80] },
            // the runners and the dog walkers on the green: bright tops, dark leggings
            { jobs: ['jogger'], p: 0.6, shirt: [0xe8442c, 0x2ab0c0, 0xd8e020, 0xe86aa0, 0xe8e8e4, 0x7a3ac0, 0x3a8a5a], pants: [0x15161a, 0x2e3034, 0x1a2644] },
        ],
    },
    // what they say (original lines; p: the kind of person, d: the kind of district, w: the weather, h: the part of the day)
    lines: {
        'ped.greet': [
            "Hey, how's it going?", "Morning.", "Hey there.", "Have a good one.", "Take care now.", "What's up?",
            "Mind the hill, it's steeper than it looks.", "Stay warm.", "Nice day for it. For now.", "Hi. Don't mind the dog.",
            { t: "Welcome to San Francisco. You'll want a jacket. Even in July. Especially in July.", p: ['tourist', 'local'] },
            { t: "Ding ding! You hear that? Cable car coming down. Step back off the rails.", d: ['blocks', 'midtown', 'old'] },
            { t: "Rent on my one-bedroom went up again. I'm thinking of living in the car. The car's going up too.", p: ['local', 'student', 'worker'] },
            { t: "Sourdough's not bread here, it's a religion. The starter in my kitchen is older than I am.", p: ['local', 'elder'] },
            { t: "Every second person on this block has a start-up. The other one has a better start-up.", d: ['foundry', 'midtown'] },
            { t: "Heard the sea lions from the pier this morning. Sounds like a hundred tubas warming up.", d: ['old', 'civic'] },
            { t: "That bridge is not gold, whatever the postcards say. It's red. A lovely rusty red.", p: ['local', 'elder', 'tourist'] },
            { t: "I walk the dog up to the summits every morning. My knees and I are not on speaking terms.", d: ['villas', 'civic'], h: ['morning', 'day'] },
            { t: "Chinatown's best dumplings are behind a door with no sign. That's how you know.", d: ['old', 'towers'] },
            { t: "These houses came through the big one in nineteen-oh-six. They'll see the next one too.", d: ['blocks', 'villas'], p: ['elder', 'local'] },
            { t: "Park on a hill, turn your wheels to the kerb. The city tickets you if you don't.", p: ['local', 'elder'] },
            { t: "Burrito the size of a newborn, four dollars more than last year. Still worth it.", d: ['old', 'blocks'] },
            { t: "Evening. You can watch the fog pour over the hills like milk from here.", h: 'evening', d: ['villas', 'civic', 'blocks'] },
            { t: "The parrots are back in the trees on the hill. Nobody knows whose they were.", d: ['villas', 'civic'] },
            { t: "Twenty minutes to find parking. Two hours on the meter. Welcome to the city.", p: ['local', 'suit'] },
            { t: "Got the ferry in this morning. Best commute in the country, if you don't mind the wind.", d: ['towers', 'midtown'], h: ['morning', 'day'] },
        ],
        'ped.weather': [
            { t: "Fog's rolling in. Old Karl the Grey, right on time.", w: ['fog', 'cloud'] },
            { t: "Can't see the top of the bridge today. Karl ate it.", w: 'fog' },
            { t: "Coldest winter I ever had was a summer in this town. Somebody said that and they were right.", w: ['fog', 'cloud', 'clear'] },
            { t: "Sun on one side of the hill, fog on the other. Pick your microclimate.", w: ['clear', 'fog'] },
            { t: "Layers. Always layers. It'll be twenty degrees at noon and twelve at three.", w: ['clear', 'cloud'], h: ['morning', 'day'] },
            { t: "Hear the foghorns? Two notes, all night. You stop hearing them after a year.", w: 'fog', h: ['evening', 'night'] },
            { t: "A warm day! Everybody's on the grass with their shirts off. It won't last.", w: 'clear', h: 'day' },
            { t: "Rain's sideways off the ocean. The umbrella's no use, it's just a sail.", w: ['rain', 'storm'] },
            { t: "Wind's howling through the strait. Hold onto your hat on the bridge.", w: ['storm', 'rain', 'clear'] },
            { t: "Did you feel that? Just a little one. Shook the cups in the cupboard.", w: ['clear', 'cloud', 'fog'] },
            { t: "Snow? On the summits? I'll put it on the fridge, it'll never happen again.", w: 'snow' },
            { t: "Clear night. You can see all the way across the bay to the lights on the other side.", w: 'clear', h: 'night' },
        ],
        'ped.bumped': ["Hey, careful!", "Whoa, excuse me!", "Watch it, friend.", "Easy there.", { t: "Mind the coffee, it's oat milk and it cost seven dollars.", p: ['suit', 'local'] }, { t: "Careful, the dog's on a long lead!", p: ['local', 'elder'] }],
        'ped.speeding': ["Slow down! It's a hill, not a ski jump!", "This isn't a car chase movie!", "Brakes! You have them!"],
        'driver.honk': ["Go! The light's green!", "Come on, hill start, you can do it!", "Move it, there's a cable car behind me!", "Pick a lane, any lane!"],
        'driver.cutoff': ["Use your signal!", "That's a bike lane, buddy!", "And you wonder why nobody drives here!"],
        'driver.crash': ["Oh no! My clutch, my bumper, my day!", "You rolled back into me on a hill!", "My insurance is going to love this."],
        'taxi.chat': [
            "I'll take the long way round. Not to cheat you. The short way is a forty percent grade.",
            "Bridge is fogged in. Can't see the towers, can hear the horns. Nice, really.",
            "My clutch is on its third life. These hills eat clutches for breakfast.",
            "See that little house? Two million. The garage alone is more than my rent for ten years.",
            "Cable car tracks, wet road, and a tourist with a map. That's my whole shift.",
        ],
        'shop.thanks': ["Thanks, have a good one.", "Thank you!", "Stay warm out there.", "Come back soon."],
    },
    // two or three lines for each radio host about this city (original; said among the station's own)
    radio: {
        pop: ["Neon Daydream FM, shining through the fog over San Francisco. Can't see the bridge? We can still hear you.", "Good evening, Union Square! The lights are on and so is this one.", "From the Marina to the Mission, windows down, heater on, volume up."],
        boom: ["Dusty Crates. Shout out to every record shop on Haight Street still digging through the boxes.", "This one's for the Fillmore. Slow it down.", "Dusty Crates. Head nods from the Excelsior to the Western Addition."],
        trap: ["Night Shift eight oh eight, riding slow down Mission Street with the trunk rattling.", "Three in the morning on the Bay Span and the lanes are empty. This is your soundtrack.", "Night Shift. Fog on the windscreen, bass in the doors."],
        cloud: ["Velvet Haze. The fog's sitting on the summits and nobody's in a hurry.", "Slow one for the rooftops of North Beach.", "Velvet Haze. San Francisco after midnight, foghorns in the distance."],
        indie: ["Cherry Pillow Radio, for everybody walking the long park with one earbud in.", "This goes out to the painted houses on the square.", "Cherry Pillow. Songs for a slow Sunday by the windmill."],
        synth: ["Laser Lagoon FM. The towers downtown are glowing through the fog. Drive.", "Synths for the city by the bay. Laser Lagoon.", "From the top of the pyramid the whole town looks like a circuit board under a blanket."],
        rage: ["Voltage Riot one five seven! Loud enough to shake the cable cars off their rails!", "This one rattles the ballpark's seats. Voltage Riot!", "San Francisco, make some noise. The sea lions can take it."],
        melo: ["Blue Smoke Radio. Long drive over the red bridge tonight, nothing but fog and tail lights.", "For everyone heading home up the hill.", "Blue Smoke. Foghorns, a little rain, and this song."],
        plugg: ["Sugarpop Plugg. Sweet as a waffle cone on the wharf.", "Bells for the cable cars, bounce for the bay. Sugarpop Plugg.", "Cold outside, warm in here. Stay tuned."],
        'Pier Lounge': ["Pier Lounge. The ferries come right up to the hall, and so does this horn section.", "Slow tunes for the slow crawl down the Embarcadero.", "Pier Lounge, late in North Beach, where the poets used to read."],
        'Rust Radio': ["Rust Radio! Old shipyards, dry docks and guitars. Welcome to Dogpatch.", "Stuck behind a cable car on the hill? Turn it up till it moves.", "Rust Radio. Burnt clutch on the hill, pedal on the floor."],
        'Low Tide': ["Low Tide. The fog's coming in through the strait. Breathe.", "Easy listening for the long way home along the ocean.", "Low Tide, drifting over the lagoon by the rotunda."],
    },
    // the four people of San Francisco (the shape of game/roster.js CAST; the order is the game's: a driver, a strong
    // man, a shot, a quiet hand; the first and third are women, the second and fourth men)
    cast: [
        {
            id: 'sf_espie', name: 'Esperanza Lacuesta', short: 'Espie',
            story: 'Grew up over her family\'s bakery in the Excelsior and learned to drive on the steepest streets in the country, then nine years at the wheel of a delivery van that never once rolled back on a hill; the company was bought by an app, her route went to a robot car, and her last pay cheque bounced.',
            face: 'A woman of thirty-one, warm light-brown skin, a round face with high cheekbones, black hair pulled into a short high ponytail, a small gold stud in one ear, a scar across the back of her right hand from a van door; quick dark eyes that never stop checking the mirrors.',
            person: { face: { shape: 'oval', cheekbones: 0.7, cheeks: -0.3, jaw: -0.2, chin: 0.35, chinWidth: -0.3, noseWidth: -0.3, noseBridge: 0.45, noseTip: 0.35, lips: 0.6, mouthWidth: -0.1, mouthCorners: 0.2, eyeSize: 0.45, eyeSpacing: -0.2, eyeShape: -0.4, brow: -0.2, forehead: 0.2, eyebrows: 'full', ageLines: 0.1 },
                height: 0.93, tone: [0.86, 0.7, 0.55], hairStyle: 'ponytail', hairColor: 0x0c0a08, browColor: 0x0c0a08, beard: 'none', stubble: 0,
                body: { age: 0.13, muscle: 0.5, weight: 0.42, race: [0.25, 0.7, 0.05] },
                wear: { top: 'hood_grey', legs: 'jeans_black', shoes: 'trainers_white', hat: 'cap_black' } },
            look: { skin: 0xc09068, shirt: 0x8a8c90, pants: 0x15161a, hair: 0x0c0a08, hat: 0x15161a, height: 0.93, width: 0.96, build: 0.96, belly: 1, female: true, hairStyle: 1, sleeves: 1, shorts: false, shoes: 0xf0f0f0 },
            own: { name: 'Grey zip-up jacket, black jeans, white trainers and a black cap' },
            skills: { driving: 0.93, shooting: 0.35, stealth: 0.4, strength: 0.35 },
            money: 800, car: { kind: 'hatch', paint: 0xb02a2a, finish: 'gloss', rim: 'five', rimColor: 0xc8ccd0, tint: 0.35, tune: {} },
            kit: [['glock17', 2]], home: 0, haunt: 'taxi', doing: 'by the cab stand, parked on a hill with the wheels turned to the kerb',
        },
        {
            id: 'sf_sefa', name: 'Sefa Leiataua', short: 'Sefa',
            story: 'Fifteen years an ironworker on the painting crew of the red bridge, hanging off the cables in the wind with a scraper and a bucket, the man the crew sent up when a hanger had to be jacked by hand; the bridge district gave the painting to a contractor with drones, and his harness went in a locker he no longer has the key to.',
            face: 'A huge man of forty-four, deep golden-brown skin, a broad calm face, thick black hair going grey at the temples tied in a short knot, a full black beard trimmed close, a traditional tattoo band round the right forearm; hands like shovels.',
            person: { face: { shape: 'round', jaw: 0.3, chinWidth: 0.6, chin: -0.35, cheekbones: -0.1, cheeks: 0.65, noseWidth: 0.6, noseSize: 0.5, noseLength: 0.2, lips: 0.65, mouthWidth: 0.55, mouthCorners: 0.45, eyeSpacing: -0.3, brow: 0.2, browTilt: 0.3, eyeDepth: -0.2, eyeSize: 0.3, ears: -0.25, neck: 1.0, fat: 0.3, forehead: 0.05, eyebrows: 'heavy', ageLines: 0.3 },
                height: 1.1, tone: [0.74, 0.58, 0.44], hairStyle: 'ponytail', hairColor: 0x1a1612, browColor: 0x1a1612, beard: 'shortbeard', stubble: 0.7, voice: 0.88, tattoo: true,
                body: { age: 0.29, muscle: 0.94, weight: 0.78, race: [0.1, 0.5, 0.4] },
                wear: { top: 'hivis_jacket', legs: 'work_black', shoes: 'boots_black', hat: 'beanie_navy' } },
            look: { skin: 0x9a6a44, shirt: 0xe0d020, pants: 0x1a1a1e, hair: 0x1a1612, hat: 0x1c2c48, height: 1.1, width: 1.22, build: 1.4, belly: 1.1, female: false, hairStyle: 2, sleeves: 1, shorts: false, shoes: 0x1a1a1a },
            own: { name: 'Hi-vis jacket, black work trousers, steel-toe boots and a navy beanie' },
            skills: { driving: 0.45, shooting: 0.35, stealth: 0.2, strength: 0.96 },
            money: 1400, car: { kind: 'pickup', paint: 0xc0362c, finish: 'gloss', rim: 'five', rimColor: 0x8a8a8a, tint: 0.2, tune: {} },
            kit: [['crowbar', 0], ['bat', 0]], home: 3, haunt: 'chop', doing: 'outside the breakers, haggling over a chain hoist',
        },
        {
            id: 'sf_ondine', name: 'Ondine Marchetti', short: 'Ondine',
            story: 'A crab skipper\'s daughter from the wharf who shot clays off the bluffs before she could drive, then eight years a marksman with the harbour patrol; she put a round through the outboard of the wrong man\'s yacht during a chase, and his lawyers had her badge before the boat was towed in.',
            face: 'A lean woman of thirty-eight, fair weathered skin, a long narrow face with a strong nose, dark auburn hair cut short and swept back, green-grey eyes with sun lines, a few freckles; still as a heron until she moves.',
            person: { face: { shape: 'heart', jaw: -0.4, chinWidth: -0.35, chin: 0.45, cheekbones: 0.2, cheeks: 0.2, noseLength: -0.35, noseBridge: -0.3, noseWidth: 0.1, noseTip: 0.45, eyeSpacing: 0.35, eyeShape: 0.45, eyeSize: 0.4, lips: 0.45, mouthWidth: -0.35, mouthCorners: 0.4, brow: -0.35, browTilt: 0.35, freckles: 0.35, eyes: 'grey', eyebrows: 'fine', ageLines: 0.4 },
                height: 1.0, tone: [0.98, 0.86, 0.76], hairStyle: 'short', hairColor: 0x6a2a1a, browColor: 0x5a2416, beard: 'none', stubble: 0, voice: 0.95,
                body: { age: 0.21, muscle: 0.52, weight: 0.32, race: [0.96, 0, 0.04] },
                wear: { top: 'waxed_brown', legs: 'jeans_indigo', shoes: 'boots_brown', hat: 'beanie_grey' } },
            look: { skin: 0xe0b494, shirt: 0x5a3a22, pants: 0x1a2644, hair: 0x6a2a1a, hat: 0x8a8c90, height: 1.0, width: 0.93, build: 0.94, belly: 1, female: true, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x5a3a22 },
            own: { name: 'Brown waxed jacket, dark indigo jeans, brown boots and a grey beanie' },
            skills: { driving: 0.55, shooting: 0.95, stealth: 0.55, strength: 0.35 },
            money: 1800, car: { kind: 'suv', paint: 0x2e4a4a, finish: 'gloss', rim: 'five', rimColor: 0x8a8a8a, tint: 0.3, tune: {} },
            kit: [['glock17', 2], ['r700', 2]], home: 2, haunt: 'gunshop', doing: 'outside the gun shop, cleaning a scope with a lens cloth',
        },
        {
            id: 'sf_anselm', name: 'Anselm Oduya-Park', short: 'Anselm',
            story: 'Raised in Japantown by a Korean grandmother and a Nigerian father who fixed lifts in the towers; built door-badge systems for a dozen start-ups in SoMa before one of them took his code, put its name on it and laid him off by email on a Sunday. He still has a badge that opens every door he ever installed.',
            face: 'A slight man of twenty-nine, medium brown skin, a narrow face, close-cropped black hair with a neat side part shaved in, a thin moustache, round wire glasses; soft-spoken, always listening.',
            person: { face: { shape: 'long', jaw: 0.35, chinWidth: 0.1, chin: 0.5, cheeks: -0.45, cheekbones: 0.6, noseWidth: -0.45, noseBridge: 0.5, noseLength: 0.45, lips: -0.4, mouthWidth: -0.3, eyeSize: -0.35, eyeLids: 0.1, eyeShape: -0.45, brow: 0.35, browTilt: 0.4, ears: 0.4, earsOut: 0.45, neck: -0.4, forehead: 0.25, eyebrows: 'soft', ageLines: 0 },
                height: 0.96, tone: [0.7, 0.56, 0.46], hairStyle: 'short', hairColor: 0x0c0a08, browColor: 0x0c0a08, beard: 'moustache', stubble: 0.2, voice: 1.06,
                body: { age: 0.09, muscle: 0.34, weight: 0.27, race: [0, 0.5, 0.5] },
                wear: { top: 'gilet_navy', legs: 'chinos_olive', shoes: 'trainers_black', glasses: 'specs_gold' } },
            look: { skin: 0x8a603e, shirt: 0x1c2c48, pants: 0x4a5a3a, hair: 0x0c0a08, height: 0.96, width: 0.9, build: 0.85, belly: 0.95, female: false, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x1a1a1a },
            own: { name: 'Navy gilet, olive chinos, black trainers and gold wire glasses' },
            skills: { driving: 0.5, shooting: 0.3, stealth: 0.96, strength: 0.28 },
            money: 1500, car: { kind: 'hatch', paint: 0x2a6a8a, finish: 'metallic', rim: 'five', rimColor: 0x1c1c1c, tint: 0.5, tune: {} },
            kit: [['knife', 0], ['lockpick', 0]], home: 1, haunt: 'hardware', doing: 'at the hardware shop, reading the back of a box of door strikes',
        },
    ],
};
