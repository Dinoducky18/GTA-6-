// Chicago (round 30): the city on the lake and the river. Everything the game needs to know about the city that is
// not in its map data (web/models/cities/chicago.bin.gz). docs/ADDING-A-CITY.md explains every field.
//
// The map is not a copy of the real one: it is an original, stylised Chicago laid out by rule
// (web/tools/city/designs/chicago.mjs, web/tools/city/synth.mjs) and made into map data by the shared converter: a
// tight grid of streets with a few long diagonals, the river coming in from the lake and splitting at the forks into a
// north and a south branch (with an island of warehouses in the north branch), a bridge at almost every street, the
// elevated railway's loop round the towers, Lake Shore Drive with the parks and the beaches between it and the lake, a
// pier, a museum campus on a point of land, brick three-flats and bungalows in the neighbourhoods.
// Plain data (node.js reads it too). No imports.

// (the area, and metres in it to degrees: x east from its west edge, z south from its north edge; the converter's frame)
const A = { w: -87.69, e: -87.605, s: 41.855, n: 41.92 };
const P = (A.s + A.n) / 2 * Math.PI / 180, KX = 111412.84 * Math.cos(P) - 93.5 * Math.cos(3 * P), KZ = 111132.92 - 559.82 * Math.cos(2 * P) + 1.175 * Math.cos(4 * P);
const at = (x, z) => ({ lat: +(A.n - z / KZ).toFixed(6), lon: +(A.w + x / KX).toFixed(6) });
const pt = (x, z) => { const p = at(x, z); return [p.lat, p.lon]; };

export default {
    id: 'chicago',
    name: 'Chicago',
    state: 'Illinois',
    ready: true,
    blurb: 'Towers on the river, the elevated loop, the lakefront parks and the pier; brick three-flats, hot-dog stands and deep-dish pizza.',
    area: A,
    minArea: 30,
    // (a street along the river can have its kerb over the water's edge by a bridge's foot: what would stand in the
    // water there, a bollard, a lamp, a tree, is left out; world/lots.js, as Houston's)
    kerbsDry: true,
    districts: [
        // the centre
        { name: 'The Loop', ...at(4250, 3700), kind: 'towers', color: '#3f6fb8', landmark: 'the towers inside the elevated loop', more: [pt(3800, 3350), pt(4750, 3400), pt(4700, 4050), pt(3850, 4050)] },
        { name: 'River North', ...at(3950, 2350), kind: 'midtown', color: '#7f6fb8', landmark: 'the galleries and the steakhouses', more: [pt(4400, 2500), pt(3600, 2200)] },
        { name: 'Streeterville', ...at(5150, 2350), kind: 'towers', color: '#5f86c4', landmark: 'the tall flats by the lake', more: [pt(5350, 2750)] },
        { name: 'Gold Coast', ...at(5000, 1350), kind: 'blocks', color: '#c8a85a', landmark: 'the old mansions and the water tower', rise: 'mid', more: [pt(4850, 1700)] },
        { name: 'Old Town', ...at(4050, 1150), kind: 'old', color: '#c8805a', landmark: 'the comedy clubs and the brick rows', more: [pt(3600, 1400)] },
        { name: 'Lincoln Park', ...at(4200, 350), kind: 'villas', color: '#8fb878', landmark: 'the greystones under the elms', more: [pt(3400, 450), pt(4700, 700)] },
        { name: 'North Lakefront', ...at(5150, 450), kind: 'civic', color: '#6fb46a', landmark: 'the zoo, the ponds and the beaches', more: [pt(5250, 900)] },
        { name: 'Goose Island', ...at(2760, 1350), kind: 'industry', color: '#7c8a96', landmark: 'the brewery and the yards on the island' },
        { name: 'Wicker Park', ...at(1350, 1500), kind: 'old', color: '#d4605a', landmark: 'the record shops under the elevated', more: [pt(1800, 1000)] },
        { name: 'Ukrainian Village', ...at(900, 2700), kind: 'blocks', color: '#a8a060', landmark: 'the onion domes and the three-flats', more: [pt(1700, 2500), pt(500, 2100)] },
        { name: 'Fulton Market', ...at(2350, 3050), kind: 'foundry', color: '#86705e', landmark: 'the meat-packing lofts turned restaurants', more: [pt(1900, 3150)] },
        { name: 'West Loop', ...at(2550, 3750), kind: 'midtown', color: '#c86f9c', landmark: 'the station and the new offices', more: [pt(2100, 3900)] },
        { name: 'Near West Side', ...at(1100, 4300), kind: 'blocks', color: '#b0a070', landmark: 'the hospitals and the little Italy street', more: [pt(700, 3600), pt(1600, 4700)] },
        { name: 'Canal Yards', ...at(2300, 5050), kind: 'industry', color: '#8e6a52', landmark: 'the freight yards along the south branch', more: [pt(2600, 4600)] },
        { name: 'Pilsen', ...at(1300, 6000), kind: 'old', color: '#c09060', landmark: 'the murals and the taquerias', more: [pt(700, 5500), pt(1900, 6400)] },
        { name: 'Printers Row', ...at(3750, 4650), kind: 'old', color: '#b88f6f', landmark: 'the old print houses and the station', rise: 'mid' },
        { name: 'South Loop', ...at(4400, 5000), kind: 'midtown', color: '#7fae72', landmark: 'the new towers by the park', more: [pt(4600, 5600)] },
        { name: 'Chinatown', ...at(3450, 5800), kind: 'old', color: '#d83a2a', landmark: 'the gate and the dim sum halls' },
        { name: 'Grant Park', ...at(5400, 4100), kind: 'civic', color: '#5f9a5a', landmark: 'the fountain, the bandshell and the mirror bean', more: [pt(5350, 3400), pt(5400, 4800)] },
        { name: 'Museum Campus', ...at(5950, 5350), kind: 'civic', color: '#80b4a0', landmark: 'the museums, the aquarium and the stadium', more: [pt(5750, 5900)] },
        { name: 'Festival Pier', ...at(6050, 2605), kind: 'civic', color: '#e0a030', landmark: 'the pier, the wheel and the boats' },
        { name: 'Bridgeport', ...at(3000, 6750), kind: 'villas', color: '#98b078', landmark: 'the bungalows and the corner taverns', more: [pt(2200, 6900)] },
        { name: 'Bronzeville', ...at(4800, 6650), kind: 'blocks', color: '#a8866a', landmark: 'the greystones and the jazz rooms', more: [pt(4100, 6400), pt(5300, 6900)] },
    ],
    belt: {
        depth: 1500,
        roll: 0.4,
        n: { name: 'Lakeview', kind: 'blocks', color: '#a8a070', landmark: 'the three-flats north of the park' },
        w: {
            parts: [
                { name: 'Humboldt Park', kind: 'blocks', color: '#a09070', landmark: 'the lagoon and the boathouse', at: [0.25, 0.4] },
                { name: 'Garfield Park', kind: 'suburb', color: '#9cb080', landmark: 'the glass conservatory', at: [0.7, 0.45] },
            ],
        },
        s: {
            parts: [
                { name: 'Back of the Yards', kind: 'industry', color: '#8e7a66', landmark: 'the old stockyards\' gate', at: [0.25, 0.5] },
                { name: 'Hyde Park', kind: 'villas', color: '#8fc0a0', landmark: 'the university\'s grey towers', at: [0.75, 0.5] },
            ],
        },
        rim: 'plain',
    },
    waters: [
        { name: 'Lake Michigan', ...at(6700, 1200) }, { name: 'Lake Michigan', ...at(6800, 4000) }, { name: 'Lake Michigan', ...at(6700, 6600) },
        { name: 'the Chicago River', ...at(4500, 2930) }, { name: 'the Chicago River', ...at(3400, 2915) },
        { name: 'the North Branch', ...at(2780, 1900) }, { name: 'the North Branch', ...at(2600, 700) },
        { name: 'the South Branch', ...at(3085, 3600) }, { name: 'the South Branch', ...at(2750, 5900) },
    ],
    // flights: the lakefront airstrip on the museum point, and the road to the big airport out west
    flights: [{ name: 'Lakefront Airstrip', ...at(5900, 5150) }, { name: 'Midway Road (to the airport)', ...at(300, 6400) }],
    start: at(4120, 3590),
    police: 'Chicago Police Department',
    // elms along the streets, oaks in the parks and the yards, honey locusts in the Loop's planters, a few pines by
    // the lake; no palms anywhere. Lawns go brown-green in the long winter and the ground under the trees is dark
    biome: { trees: 'temperate', treeMap: { PALM: 'BROAD', SABAL: 'BROAD', MANGROVE: 'BROAD', BALDCYPRESS: 'BROAD', CACTUS: 'PINE', CYPRESS: 'PINE' }, ground: 'black prairie loam on lake clay', beyond: 'the flat prairie and the lake', canopy: 0.5,
        groundColors: { industry: [122, 118, 104], foundry: [126, 116, 102], blocks: [104, 130, 82], old: [118, 120, 98], civic: [88, 142, 70], villas: [92, 140, 72], suburb: [100, 138, 76], midtown: [118, 122, 104], towers: [120, 122, 112] },
        grounds: { dirt: [112, 96, 78], path: [170, 162, 140], gravel: [146, 144, 136] } },
    // four real seasons: hot thundery summers, a wind off the lake all year ("the Hawk" in winter), lake-effect snow
    // and blizzards from December to March, fog on the shore in spring. No hurricanes, no tornadoes in the city itself
    weather: { climate: 'temperate', rain: 0.55, tmeanYear: 10.5, tswing: 14, hurricanes: false, snow: true, tornado: false, wildfire: false, flood: false, cloudburst: false,
        windy: true, lakeEffect: true,
        seasons: { leaf: 1, snow: 12, light: true } },
    // the city at night (render/citynight.js; the fields are described in data/cities/newyork.js): the two antennas of
    // the black tower and the white tips of the X-braced one, the clock tower floodlit white, the wheel on the pier in
    // colours, the fountain lit from under its water, the ballpark's lights after a night game
    night: {
        glows: [
            { at: 'chi_ninefold', off: [0, 446, 0], w: 52, h: 40, color: '#f2f4ff', k: 0.9 },
            { at: 'chi_ninefold', off: [-4, 524, -6], w: 6, h: 6, color: '#ff3020', k: 1.4, mode: 'beam' },
            { at: 'chi_xtower', off: [0, 346, 0], w: 36, h: 30, color: '#ffffff', k: 1.1 },
            { at: 'chi_xtower', off: [7, 446, 0], w: 6, h: 6, color: '#ff3020', k: 1.3, mode: 'beam' },
            { at: 'chi_clocktower', off: [0, 40, 0], w: 40, h: 70, color: '#fff4e0', k: 0.9, mode: 'wash' },
            { at: 'chi_corncobs', off: [0, 30, 0], w: 70, h: 60, color: '#ffe4b0', k: 0.4, mode: 'wash' },
            { at: 'chi_pier', off: [150, 40, -28], w: 70, h: 70, color: '#ff70c0', k: 0.8 },
            { at: 'chi_fountain', off: [0, 8, 0], w: 70, h: 24, color: '#ff9ad0', k: 0.6 },
            { at: 'chi_bean', off: [0, 6, 0], w: 40, h: 14, color: '#d8e8ff', k: 0.35, mode: 'wash' },
            { at: 'chi_bandshell', off: [0, 20, 0], w: 60, h: 40, color: '#e0ecff', k: 0.4, until: 0.5 },
            { at: 'chi_stadium', off: [0, 50, 0], w: 260, h: 90, color: '#f4f6ff', k: 0.3, until: 0.5 },
            { at: 'chi_ballpark', off: [0, 40, 0], w: 200, h: 70, color: '#f4f6ff', k: 0.35, until: 0.5 },
            { at: 'chi_watertower', off: [0, 20, 0], w: 26, h: 44, color: '#ffe8b8', k: 0.7, mode: 'wash' },
            { at: 'chi_gate', off: [0, 9, 0], w: 30, h: 14, color: '#ff4030', k: 0.6 },
            { at: 'chi_aquarium', off: [0, 12, 0], w: 70, h: 30, color: '#60b0ff', k: 0.4, mode: 'wash' },
            { at: 'chi_museum', off: [0, 16, 0], w: 160, h: 40, color: '#fff0d0', k: 0.35, mode: 'wash' },
        ],
        screens: [
            { at: 'chi_pier', off: [150, 4, -28], reach: 40, colors: ['#ff70c0', '#70d0ff', '#ffe060', '#a070ff'], pace: 2.4 },
            { at: 'chi_ballpark', off: [0, 10, 0], reach: 40, colors: ['#1c4a2a', '#f4f4f0', '#c8202a'], pace: 3.0 },
            { at: 'chi_bandshell', off: [0, 6, 0], reach: 36, colors: ['#ffffff', '#70a0ff', '#ffb060'], pace: 2.0 },
        ],
        windows: { tall: [1.2, 0.86, 0.5], low: [0.62, 0.6, 0.36], nightlife: 0.6 },
    },
    // colours: street-name signs (green), taxis (cream, yellow, the odd blue and orange), police cars (white with a
    // blue band and a checked band)
    colors: { sign: '#0b5a32', taxi: '#f3c51a', taxis: ['#f3c51a', '#f3c51a', '#f0eadc', '#2a5ab0', '#e07a1a'], police: ['#f2f2f0', '#1c3a8a', '#2a2e34'] },
    // the places people know: world/cities/chicago/ builds each, an original model of the game's own primitives. Names
    // are descriptive or invented; nothing carries a real company's mark. Positions are metres of the design (`at`, x
    // east, z south). `clear`: the lots of the map within that many metres are left out (synth.mjs and the converter);
    // `flat`: the ground is levelled; `onRoad`: the thing stands over a street or on the pier's promenade on purpose.
    landmarks: [
        // the towers
        { id: 'chi_ninefold', name: 'Ninefold Tower', ...at(3872, 3515), build: 'ninefold', clear: 50, flat: 50, flatEdge: 30, r: 34 },
        { id: 'chi_xtower', name: 'The Crossbrace', ...at(5122, 1975), build: 'xtower', clear: 44, flat: 44, flatEdge: 30, r: 30 },
        { id: 'chi_clocktower', name: 'The Terracotta Clock', ...at(4997, 2868), build: 'clocktower', clear: 30, flat: 30, flatEdge: 20, r: 14 },
        { id: 'chi_corncobs', name: 'Twin Cob Towers', ...at(4747, 2868), build: 'corncobs', clear: 32, flat: 32, flatEdge: 20, r: 14 },
        { id: 'chi_watertower', name: 'The Old Water Tower', ...at(4997, 1645), build: 'watertower', clear: 36, flat: 36, flatEdge: 20, r: 18 },
        // Grant Park, the lakefront and the pier
        { id: 'chi_bean', name: 'The Mirror Bean', ...at(5290, 3330), build: 'bean', clear: 0, flat: 40, flatEdge: 30, r: 26 },
        { id: 'chi_bandshell', name: 'The Lakefront Bandshell', ...at(5430, 3445), build: 'bandshell', clear: 0, flat: 70, flatEdge: 30, r: 40 },
        { id: 'chi_fountain', name: 'The Great Tiered Fountain', ...at(5380, 3790), build: 'fountain', clear: 0, flat: 60, flatEdge: 30, onRoad: true },
        { id: 'chi_pier', name: 'Festival Pier', ...at(6000, 2610), build: 'pier', clear: 0, onRoad: true },
        { id: 'chi_beachhouse', name: 'Sands Beach House', ...at(5282, 900), build: 'beachhouse', clear: 0, flat: 20, flatEdge: 15, onRoad: true },
        // the museum point
        { id: 'chi_museum', name: 'Lakeshore Museum of Natural History', ...at(5870, 5265), build: 'museum', clear: 0, flat: 90, flatEdge: 30, onRoad: true },
        { id: 'chi_aquarium', name: 'The Inland Sea Aquarium', ...at(6045, 5330), build: 'aquarium', clear: 0, flat: 40, flatEdge: 20, onRoad: true },
        { id: 'chi_stadium', name: 'Colonnade Field', ...at(5885, 5585), build: 'stadium', clear: 0, flat: 110, flatEdge: 30, onRoad: true },
        // the neighbourhoods
        { id: 'chi_gate', name: 'Chinatown Gate', ...at(3435, 5715), build: 'gate', clear: 0, onRoad: true },
        // the ballpark stands in the belt's Lakeview, north of the map: its builder finds a block of lots with no street
        // through it near the hook (as Houston's places brought near do)
        { id: 'chi_ballpark', name: 'Ivy Wall Park', ...at(3700, -650), build: 'ballpark', clear: 0, onRoad: true, r: 90 },
        // the river: the tender houses of two bascule bridges (each found by rule: the street that crosses the river
        // nearest the hook; `clear` keeps the lots off the four corners where the bridge meets the banks)
        { id: 'chi_bridge1', name: 'The Jefferson Street Bridge Houses', ...at(4435, 2945), build: 'bridgehouse', clear: 50, onRoad: true },
        { id: 'chi_bridge2', name: 'The Morgan Street Bridge Houses', ...at(4060, 2934), build: 'bridgehouse', clear: 50, onRoad: true },
        // THE ELEVATED LOOP: a steel railway on columns over the four streets round the towers, and one line out west
        // along Lake Street to the area's edge; stations on it by rule. `path` is the loop (its corners), `west` the
        // line out (its two ends): street centre lines of the design's grid
        { id: 'chi_loop', name: 'The Elevated Loop', ...at(4247, 3240), build: 'elevated', clear: 0, onRoad: true,
            path: [pt(3685, 3240), pt(4810, 3240), pt(4810, 4120), pt(3685, 4120)], west: [pt(3685, 3680), pt(30, 3680)] },
    ],
    // THE PEOPLE OF THE STREET. Who walks where, what they wear here (suits and long dark coats in the Loop, puffer
    // coats and knit hats on everybody from November to April, the shirts of made-up local teams, hi-vis and
    // coveralls by the yards and on Goose Island), and what they say. No real person, no real team.
    teams: ['Chicago Northsiders (blue and red)', 'Lakefront Gales (navy and orange)', 'Second City Stockyards (black and silver)', 'Prairie Wind FC (green and white)'],
    people: {
        where: { towers: 'downtown', midtown: 'downtown', old: 'old', villas: 'hills', blocks: '', foundry: 'industry', industry: 'industry', port: 'industry', civic: 'park', suburb: 'burb', woods: 'forest' },
        places: {
            downtown: { office: 6.5, street: 3, tourist: 1.8, student: 1.2, nightlife: 1, shop: 1, chef: 0.6, pensioner: 0.5, jogger: 0.6, builder: 0.8 },
            old: { street: 3.6, nightlife: 2.2, student: 1.6, shop: 1.6, chef: 1.1, pensioner: 1.4, tourist: 0.8, biker: 0.6, office: 0.8 },
            hills: { street: 2.8, jogger: 2.4, pensioner: 2, office: 1.6, student: 1, shop: 0.4, builder: 0.6 },
            '': { street: 4.2, pensioner: 1.8, student: 1.0, builder: 1.1, mechanic: 0.9, shop: 0.8, jogger: 0.4, office: 0.8, biker: 0.3 },
            industry: { builder: 3.0, mechanic: 3.0, street: 1.8, chef: 0.5, student: 0.4, biker: 0.6, office: 0.5 },
            park: { jogger: 3.8, student: 2.6, tourist: 2.6, street: 2, pensioner: 1.2, shop: 0.4 },
            burb: { street: 3, pensioner: 2, office: 1.6, jogger: 1.2, shop: 1, student: 1, mechanic: 0.6 },
            forest: { jogger: 3.4, tourist: 1.2, street: 1.2, biker: 1.2, pensioner: 0.6 },
        },
        dress: [
            // the Loop: charcoal, navy and black suits under long dark coats, white and pale blue shirts
            { jobs: ['office'], where: ['downtown'], p: 0.82, shirt: [0x1e2a44, 0x2e3034, 0x15161a, 0x3a3f4a, 0xe8e8e4, 0x8ab0d8, 0x2e3034], pants: [0x15161a, 0x1a2644, 0x2e3034, 0x2a2a30] },
            // the long winter: puffer coats in black, navy, olive, red and camel, everybody
            { jobs: ['street', 'student', 'pensioner', 'shop', 'tourist', 'office'], p: 0.34, shirt: [0x15161a, 0x1c2c48, 0x4a5236, 0x9a2424, 0x9a7a4a, 0x15161a, 0x3a3a40], pants: [0x15161a, 0x2a3a5a, 0x2e3034, 0x1a2030] },
            // knit hats and scarves in the team colours: navy, red, orange
            { jobs: ['street', 'student', 'pensioner', 'shop'], p: 0.2, shirt: [0x1c3a8a, 0xc8202a, 0xe0702a, 0x1c2c58, 0xe8e8e4, 0x1c3a8a], pants: [0x15161a, 0x2a3a5a, 0x1a2644] },
            // game day: the made-up local teams (Northsiders blue and red, Gales navy and orange, Stockyards black and silver)
            { jobs: ['street', 'student', 'tourist', 'nightlife'], p: 0.18, shirt: [0x1c3a8a, 0xc8202a, 0x1c2c58, 0xe0702a, 0x15161a, 0xb8bcc4], pants: [0x2a3a5a, 0x15161a, 0x2e3034] },
            // hi-vis and coveralls by the rail yards, on the island and in the canal yards; brown duck jackets
            { jobs: ['builder', 'mechanic'], where: ['industry', ''], p: 0.74, shirt: [0xe07818, 0xd8d020, 0x6a4a2a, 0x2c3a4a, 0xe07818, 0x8a6a3a], pants: [0x2c3a4a, 0x1a2644, 0x4a4436, 0x6a5a40] },
            // the runners on the lakefront trail: bright tops, dark tights
            { jobs: ['jogger'], p: 0.6, shirt: [0xe8442c, 0x2ab0c0, 0xd8e020, 0xe86aa0, 0xe8e8e4, 0x1c3a8a], pants: [0x15161a, 0x2e3034, 0x1a2644] },
            // the galleries and the bars of Wicker Park and River North: black, denim, a flannel shirt
            { jobs: ['street', 'student', 'nightlife', 'shop'], where: ['old', 'downtown'], p: 0.3, shirt: [0x15161a, 0x1c1e24, 0x8a2a2a, 0x3a4a6a, 0xe8e8e4, 0x4a5a3a], pants: [0x15161a, 0x2a3a5a, 0x1a2030] },
        ],
    },
    // what they say (original lines; p: the kind of person, d: the kind of district, w: the weather, h: the part of the day)
    lines: {
        'ped.greet': [
            "Hey, how ya doin'?", "Morning.", "Hiya.", "You have a good one.", "Stay warm out there.", "What's goin' on?",
            "Lost? The lake's east. Always east. Start there.", "Take 'er easy.", "Appreciate ya.",
            { t: "Welcome to Chicago. Get a hot dog. No ketchup. I'm serious.", p: ['tourist', 'local'] },
            { t: "Deep dish is for visitors. We eat the thin crust, cut in squares.", p: ['local', 'elder', 'worker'] },
            { t: "Deep dish is a pizza. Don't let anybody tell you it's a casserole.", p: ['local', 'student'] },
            { t: "Train's running late again. Walk under the tracks, it's quicker.", d: ['towers', 'midtown'], h: ['morning', 'day'] },
            { t: "Hear that? The L. You stop hearing it after a year.", d: ['towers', 'old'] },
            { t: "Bridge is up. Sailboats going out to the lake. Ten minutes, minimum.", d: ['towers', 'midtown'], h: 'day' },
            { t: "North side or south side? People here will ask.", p: ['local', 'elder'] },
            { t: "Lake's flat as glass today. Walk out to the end of the pier.", d: 'civic', w: 'clear' },
            { t: "My grandfather built half these three-flats. The other half he complained about.", d: ['blocks', 'villas'], p: ['elder', 'local'] },
            { t: "That was a meat-packing plant. Now it's a fourteen-dollar sandwich.", d: ['foundry', 'old'], p: ['elder', 'worker'] },
            { t: "Northsiders are up three in the eighth. You can hear the bleachers from here.", d: ['villas', 'blocks'], h: ['day', 'evening'] },
            { t: "The river runs backwards here. They turned it round a hundred years ago.", d: ['towers', 'midtown'], p: ['local', 'tourist'] },
            { t: "On the holiday in March they dye the river green. Greener than this, even.", d: ['towers', 'midtown'] },
            { t: "Twelve-thirty and the whole Loop's in line for a beef sandwich.", d: 'towers', h: 'day' },
            { t: "Evening. The lake's turning pink. Best view in town's free.", h: 'evening', d: ['civic', 'towers'] },
            { t: "Freight trains on the yards all night. You get used to it.", d: ['industry', 'foundry'] },
        ],
        'ped.weather': [
            { t: "That's the Hawk. Wind comes off the lake and goes straight through your coat.", w: ['clear', 'cloudy'] },
            { t: "Lake effect. Sunny here, a foot of snow ten blocks south.", w: 'snow' },
            { t: "Shovel your spot, put a chair in it. That's the law. Well, it's a law.", w: 'snow' },
            { t: "Minus twenty with the wind. Cover your ears or lose 'em.", w: ['snow', 'clear'], h: ['morning', 'night'] },
            { t: "Blizzard coming. Get your milk and your bread now.", w: ['snow', 'storm'] },
            { t: "Thunder off the lake. Get off the beach, it comes in fast.", w: ['storm', 'rain'] },
            { t: "Ninety degrees and the lake's still freezing. That's Chicago.", w: ['clear', 'hazy'], h: 'day' },
            { t: "Fog off the water. You can't see the top of the black tower.", w: 'fog' },
            { t: "Rain sideways. The wind brings it in from Indiana.", w: 'rain' },
            { t: "Sixty degrees in April and everybody's in shorts. Tomorrow it snows.", w: 'clear' },
            { t: "That wind's gonna take my hat into the river. Again.", w: ['clear', 'cloudy', 'rain'] },
            { t: "Ice on the lake out past the breakwater. Stay off it.", w: ['snow', 'clear'], h: 'day' },
        ],
        'ped.bumped': ["Hey, watch it!", "Excuse me!", "Whoa, easy.", "Come on, pal.", { t: "Careful, I got a pizza here! Six pounds!", p: ['local', 'worker'] }, { t: "Watch the coat. It's cashmere and it's my only one.", p: 'suit' }],
        'ped.speeding': ["This ain't the drive!", "Slow down, there's kids!", "Save it for the expressway!"],
        'driver.honk': ["Go! The light's green!", "Come on, it's a left turn, not a career!", "Move it or park it!", "Let me in, the bridge is coming down!"],
        'driver.cutoff': ["Nice signal. Oh wait, there wasn't one!", "You drive like the plough's chasing you!", "And that's why the drive's jammed every day!"],
        'driver.crash': ["Oh, come on! My car!", "You hit me! On a one-way street!", "My insurance is gonna love this."],
        'taxi.chat': [
            "Drive's backed up from the museums to the zoo. I'll go under the tracks.",
            "Airport run's an hour if the expressway's kind. It's never kind.",
            "Snow last night. Look at that, they ploughed the alderman's street first.",
            "Hold on, the bridge is going up. We'll go round by the next one.",
            "Thirty years driving and the potholes still surprise me.",
        ],
        'shop.thanks': ["Thanks a lot.", "Appreciate it.", "You have a good one.", "Stay warm."],
    },
    // two or three lines for each radio host about this city (original; said among the station's own)
    radio: {
        pop: ["Neon Daydream FM, shining over Chicago. Stuck on the drive? At least the lake looks good.", "Good evening, River North! The towers are lit and so is this one.", "From the pier to the zoo, windows up, heat on, volume up."],
        boom: ["Dusty Crates. Shout out to every record shop under the elevated still open past ten.", "This one's for Bronzeville. Slow it down.", "Dusty Crates. Head nods from Pilsen to the Gold Coast."],
        trap: ["Night Shift eight oh eight, rolling slow down the drive with the lake on the left.", "Three in the morning under the tracks and the train's the only thing moving. This is your soundtrack.", "Night Shift. Heated seats and a cold, cold town."],
        cloud: ["Velvet Haze. Snow coming down on Wicker Park and nobody's in a hurry.", "Slow one for the rooftops of the West Loop.", "Velvet Haze. Chicago after midnight, the radiators clanking."],
        indie: ["Cherry Pillow Radio, for everybody on the lakefront trail with one earbud in.", "This goes out to the porches of the three-flats.", "Cherry Pillow. Songs for a slow Sunday in the park by the zoo."],
        synth: ["Laser Lagoon FM. The towers are glowing, the drive's a river of tail lights. Drive.", "Synths for the city of big shoulders. Laser Lagoon.", "From the top of the black tower the whole grid looks like a circuit board."],
        rage: ["Voltage Riot one five seven! Loud enough to hear in Indiana!", "This one shakes the bleachers. Voltage Riot!", "Chicago, make some noise. The Hawk can't hear you anyway."],
        melo: ["Blue Smoke Radio. Long drive down the lake tonight, nothing but tail lights and the dark water.", "For everyone heading home past the museums.", "Blue Smoke. Summer thunder over the lake, and this song."],
        plugg: ["Sugarpop Plugg. Sweet as a caramel corn mix.", "Bells for the Mag Mile, bounce for the South Side. Sugarpop Plugg.", "Cold outside, warm in here. Stay tuned."],
        'Pier Lounge': ["Pier Lounge. This city wrote half the blues book, and we're reading from it tonight.", "Slow tunes for the slow crawl round the Loop.", "Pier Lounge, late on the South Side, where this music came up the river."],
        'Rust Radio': ["Rust Radio! Rail yards, steel and guitars. Welcome to the canal.", "Stuck behind a freight train on the west side? Turn it up till it's gone.", "Rust Radio. Salt on the tyres, pedal on the floor."],
        'Low Tide': ["Low Tide. The lake's quiet tonight. Breathe.", "Easy listening for the long way home along the shore.", "Low Tide, drifting over the harbour lights."],
    },
    // the four people of Chicago (the shape of game/roster.js CAST; the order is the game's: a driver, a strong man,
    // a shot, a quiet hand; the first and third are women, the second and fourth men)
    cast: [
        {
            id: 'chi_kasia', name: 'Kasimira Wojcik', short: 'Kasia',
            story: 'Nine winters driving a city snowplough on the lakefront drive, then a cab, until she wrote down the numbers of the ward\'s ploughs that were paid for every night and never left the yard; her medallion was pulled the same month.',
            face: 'A woman of thirty-six, fair windburned skin, pale blue eyes, ash-blonde hair in a thick plait, a small scar on the chin from a plough\'s blade chain; square-shouldered, quick to grin.',
            person: { face: { shape: 'square', cheekbones: 0.6, cheeks: -0.1, jaw: 0.35, chin: 0.1, chinWidth: 0.25, noseWidth: 0.1, noseBridge: 0.2, noseTip: 0.15, lips: 0.1, mouthWidth: 0.4, mouthCorners: 0.5, eyeSize: 0, eyeSpacing: 0.1, eyeShape: -0.1, brow: 0.15, forehead: 0.2, eyes: 'blue', freckles: 0.15, eyebrows: 'fine', ageLines: 0.25, scar: 'chin' },
                height: 1.0, tone: [0.98, 0.88, 0.8], hairStyle: 'ponytail', hairColor: 0xb8a888, browColor: 0x8a7a5a, beard: 'none', stubble: 0,
                body: { age: 0.2, muscle: 0.55, weight: 0.42, race: [0.98, 0.02, 0] },
                wear: { top: 'gilet_quilted', legs: 'jeans_indigo', shoes: 'boots_black', hat: 'beanie_navy' } },
            look: { skin: 0xe8c8b0, shirt: 0x2a3a5a, pants: 0x1a2644, hair: 0xb8a888, hat: 0x1d2a44, height: 1.0, width: 0.98, build: 1.0, belly: 1, female: true, hairStyle: 1, sleeves: 1, shorts: false, shoes: 0x1a1a1a },
            own: { name: 'Quilted body warmer, dark indigo jeans, black steel-toe boots and a navy watch cap' },
            skills: { driving: 0.93, shooting: 0.32, stealth: 0.36, strength: 0.42 },
            money: 800, car: { kind: 'pickup', paint: 0xe07a1a, finish: 'gloss', rim: 'five', rimColor: 0xc8ccd0, tint: 0.35, tune: {} },
            kit: [['glock17', 2]], home: 0, haunt: 'taxi', doing: 'by the cab stand, scraping ice off a windscreen with a library card',
        },
        {
            id: 'chi_ozell', name: 'Ozell Gaines', short: 'Oz',
            story: 'Twenty-two years an ironworker riveting and re-riveting the elevated\'s steel and the river bridges, the man the crews sent up when a girder would not seat; a fall that was not his fault and a foreman who said it was ended it.',
            face: 'A big man of fifty, deep brown skin, a grey-flecked short beard, a shaved head, a burn scar on the left forearm, kind heavy-lidded eyes; hands like shovels.',
            person: { face: { shape: 'square', jaw: 0.65, chinWidth: 0.5, chin: 0.2, cheekbones: 0.25, cheeks: 0.45, noseWidth: 0.6, noseSize: 0.4, noseLength: -0.2, lips: 0.7, mouthWidth: 0.35, mouthCorners: 0.1, eyeSpacing: 0.25, brow: 0.5, browTilt: -0.1, eyeDepth: 0.3, eyeSize: -0.25, eyeLids: 0.4, ears: 0.15, neck: 1.0, fat: 0.3, forehead: 0.15, eyebrows: 'heavy', ageLines: 0.5 },
                height: 1.08, tone: [0.58, 0.48, 0.42], hairStyle: 'bald', hairColor: 0x2a2826, browColor: 0x2a2826, beard: 'shortbeard', stubble: 0.6, voice: 0.88,
                body: { age: 0.36, muscle: 0.9, weight: 0.74, race: [0.05, 0, 0.95] },
                wear: { top: 'waxed_brown', legs: 'work_tan', shoes: 'boots_tan', hat: 'beanie_grey' } },
            look: { skin: 0x4e3424, shirt: 0x6a4a2a, pants: 0x6a5a40, hair: 0x2a2826, hat: 0x4a4a52, height: 1.08, width: 1.2, build: 1.36, belly: 1.1, female: false, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x8a6a3a },
            own: { name: 'Brown waxed jacket, tan canvas trousers, tan boots and a grey beanie' },
            skills: { driving: 0.45, shooting: 0.34, stealth: 0.22, strength: 0.96 },
            money: 1400, car: { kind: 'pickup', paint: 0x2a3a5a, finish: 'gloss', rim: 'five', rimColor: 0x8a8a8a, tint: 0.2, tune: {} },
            kit: [['crowbar', 0], ['bat', 0]], home: 3, haunt: 'chop', doing: 'outside the breakers\' yard, arguing over a set of snow chains',
        },
        {
            id: 'chi_ingrid', name: 'Ingrid Solberg', short: 'Inge',
            story: 'A biathlete from the north woods who skied and shot for her country twice and never quite won, then eight years on the lake with the marine unit; she boarded the wrong alderman\'s boat one summer night and was back in a ski shop by the autumn.',
            face: 'A lean woman of thirty-nine, very fair skin pinked by cold, grey-green eyes, white-blonde hair cut short at the neck, a long straight nose; she blinks less than other people.',
            person: { face: { shape: 'long', jaw: 0.05, chin: 0.3, cheekbones: 0.65, cheeks: -0.4, noseLength: 0.4, noseBridge: 0.4, noseWidth: -0.4, noseTip: 0, eyeSpacing: 0, eyeShape: -0.3, eyeSize: -0.2, lips: -0.25, mouthWidth: 0.15, mouthCorners: -0.25, brow: 0.2, browTilt: 0.05, freckles: 0.1, eyes: 'grey', eyebrows: 'fine', ageLines: 0.35 },
                height: 1.0, tone: [1.0, 0.9, 0.84], hairStyle: 'short', hairColor: 0xe0d8b8, browColor: 0xb0a080, beard: 'none', stubble: 0, voice: 0.95,
                body: { age: 0.22, muscle: 0.6, weight: 0.32, race: [1, 0, 0] },
                wear: { top: 'field_parka', legs: 'cargo_olive', shoes: 'hikers_brown', hat: 'beanie_mustard' } },
            look: { skin: 0xf0d4c4, shirt: 0x3a5a3a, pants: 0x4a5236, hair: 0xe0d8b8, hat: 0xd4a62a, height: 1.0, width: 0.92, build: 0.96, belly: 1, female: true, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x5a3a22 },
            own: { name: 'Green parka, olive cargo trousers, brown hiking shoes and a mustard beanie' },
            skills: { driving: 0.55, shooting: 0.95, stealth: 0.56, strength: 0.38 },
            money: 1800, car: { kind: 'suv', paint: 0xe8e2d0, finish: 'gloss', rim: 'five', rimColor: 0x8a8a8a, tint: 0.3, tune: {} },
            kit: [['glock17', 2], ['r700', 2]], home: 2, haunt: 'gunshop', doing: 'outside the gun shop, zeroing a rifle sight with a cup of coffee on the bonnet',
        },
        {
            id: 'chi_ignatius', name: 'Ignatius Moy', short: 'Iggy',
            story: 'Grew up over his uncle\'s bakery in Chinatown, wired signals for the elevated for six years and then ran the control panels of the river bridges from their little tender houses; he knows every relay, every lock and every key in the Loop\'s basements.',
            face: 'A slight man of thirty-one, light golden skin, black hair cut short with a side part, round wire-framed glasses, a thin careful moustache; quiet, with an electrician\'s nicked fingers.',
            person: { face: { shape: 'oval', jaw: -0.3, chinWidth: -0.25, chin: 0.15, cheeks: -0.05, cheekbones: 0.4, noseWidth: 0.0, noseBridge: -0.4, noseLength: -0.1, lips: 0.0, mouthWidth: -0.15, eyeSize: -0.15, eyeLids: 0.5, eyeShape: 0.5, brow: -0.35, browTilt: 0.1, ears: 0.2, earsOut: 0.15, neck: -0.4, forehead: 0.25, eyebrows: 'soft', ageLines: 0.05 },
                height: 0.96, tone: [0.95, 0.85, 0.7], hairStyle: 'short', hairColor: 0x0c0a08, browColor: 0x0c0a08, beard: 'moustache', stubble: 0.1, voice: 1.06,
                body: { age: 0.1, muscle: 0.36, weight: 0.28, race: [0.05, 0.95, 0] },
                wear: { top: 'coat_charcoal', legs: 'trousers_grey', shoes: 'trainers_black', glasses: 'specs_gold' } },
            look: { skin: 0xd8b48a, shirt: 0x3a3a40, pants: 0x5a5d62, hair: 0x0c0a08, height: 0.96, width: 0.9, build: 0.84, belly: 0.95, female: false, hairStyle: 1, sleeves: 1, shorts: false, shoes: 0x1a1a1a },
            own: { name: 'Charcoal car coat, grey trousers, black trainers and gold wire glasses' },
            skills: { driving: 0.5, shooting: 0.3, stealth: 0.96, strength: 0.28 },
            money: 1500, car: { kind: 'hatch', paint: 0x8a2a2a, finish: 'metallic', rim: 'five', rimColor: 0x1c1c1c, tint: 0.5, tune: {} },
            kit: [['knife', 0], ['lockpick', 0]], home: 1, haunt: 'hardware', doing: 'at the hardware shop, testing a box of old relays one by one',
        },
    ],
};
