// Houston (round 23): the city on the bayous. Everything the game needs to know about the city that is not in
// its map data (web/models/cities/houston.bin.gz, made from OpenStreetMap by web/tools/city/).
// docs/ADDING-A-CITY.md explains every field. Plain data: node.js reads it too. No imports.
//
// Two parts (the brief asked for about 60 square km; see the round's report, "Needs Discussion"):
//   - the city itself at 1:1 from the map: the Medical Center and Hermann Park in the south to the Heights in the
//     north, Montrose and Rice Military in the west to the East End in the east (about 8.7 km x 10.3 km, 89 square
//     km: the Medical Center to the Heights is ten kilometres by itself, so no smaller box holds every
//     neighbourhood the brief named)
//   - three places too far out for 1:1, brought near in the belt as generated land with their real names
//     (`belt.<side>.parts`, as Atlanta's counties): Uptown with the Galleria and its tower to the west, the Ship
//     Channel's wharves, cranes and tank farms to the east, and the stadium park with the old dome to the south

export default {
    id: 'houston',
    name: 'Houston',
    state: 'Texas',
    ready: true,
    blurb: 'Downtown on Buffalo Bayou, the Heights, Montrose and the Medical Center under a thundery sky; the Ship Channel and the old dome close by.',
    area: { w: -95.414, e: -95.3245, s: 29.704, n: 29.797 },
    // every expressway of the map is kept: the Pierce Elevated, the Gulf Freeway, the Katy Freeway, the Eastex,
    // the Southwest Freeway and their interchanges round Downtown
    freeways: true,
    // the coastal plain is flat: the real heights (a few metres between the bayous and the Heights) are kept above
    // the bayous' water, so the bayous lie at level 0 and the land stands a little above them
    heights: 'above-water',
    // (a street along a bayou's concrete channel can have its kerb over the water's edge: what would stand in the water
    // there, a lamp, a bin, a hydrant, a tree, is left out; world/lots.js)
    kerbsDry: true,
    // (a freeway's open cutting is always dry, even where it runs out beside a bayou's crossing; world/plan.js lowAt)
    cutsDry: true,
    districts: [
        // Downtown and round it
        { name: 'Downtown', lat: 29.7575, lon: -95.3650, kind: 'towers', color: '#3f6fb8', landmark: 'the towers on Louisiana Street', more: [[29.7535, -95.3655], [29.7610, -95.3625], [29.7560, -95.3610]] },
        { name: 'Theater District', lat: 29.7630, lon: -95.3690, kind: 'midtown', color: '#7f6fb8', landmark: 'the stages by the bayou' },
        { name: 'Market Square', lat: 29.7630, lon: -95.3610, kind: 'old', color: '#c8805a', landmark: 'the old cotton-exchange streets', rise: 'low' },
        { name: 'Discovery Green', lat: 29.7530, lon: -95.3585, kind: 'civic', color: '#78b46e', landmark: 'the lawn by the convention centre' },
        { name: 'EaDo', lat: 29.7500, lon: -95.3500, kind: 'foundry', color: '#86705e', landmark: 'the warehouses and the soccer stadium', more: [[29.7445, -95.3530], [29.7545, -95.3455]] },
        { name: 'Second Ward', lat: 29.7560, lon: -95.3370, kind: 'blocks', color: '#a8866a', landmark: 'the taquerias on Navigation', more: [[29.7510, -95.3290]], rise: 'house' },
        { name: 'East End', lat: 29.7400, lon: -95.3360, kind: 'old', color: '#c09060', landmark: 'the murals and the old rail shops', more: [[29.7330, -95.3290]], rise: 'low' },
        { name: 'Eastwood', lat: 29.7290, lon: -95.3330, kind: 'villas', color: '#9cc083', landmark: 'the bungalows under the oaks' },
        { name: 'Bayou Wharves', lat: 29.7520, lon: -95.3285, kind: 'industry', color: '#7c8a96', landmark: 'where the bayou turns into the channel' },
        { name: 'Third Ward', lat: 29.7290, lon: -95.3630, kind: 'blocks', color: '#b0a070', landmark: 'the shotgun houses and the churches', more: [[29.7350, -95.3540], [29.7220, -95.3570]], rise: 'house' },
        { name: 'University', lat: 29.7205, lon: -95.3430, kind: 'civic', color: '#80c890', landmark: 'the campus quads', more: [[29.7240, -95.3390]] },
        { name: 'MacGregor', lat: 29.7110, lon: -95.3420, kind: 'villas', color: '#8fb878', landmark: 'the mansions on the bayou bend', more: [[29.7080, -95.3300]] },
        { name: 'Riverside Terrace', lat: 29.7150, lon: -95.3610, kind: 'villas', color: '#98b078', landmark: 'the brick houses by Brays Bayou', more: [[29.7090, -95.3700]] },
        // Midtown, Montrose and the museums
        { name: 'Midtown', lat: 29.7430, lon: -95.3780, kind: 'midtown', color: '#c86f9c', landmark: 'the bars on Main Street', more: [[29.7380, -95.3830], [29.7470, -95.3720]] },
        { name: 'Fourth Ward', lat: 29.7560, lon: -95.3790, kind: 'blocks', color: '#a09070', landmark: 'the brick streets of Freedmen\'s Town', rise: 'low' },
        { name: 'Montrose', lat: 29.7445, lon: -95.3950, kind: 'old', color: '#b88f6f', landmark: 'the bungalows, shops and art houses', more: [[29.7390, -95.4040], [29.7510, -95.3990], [29.7350, -95.3920]], rise: 'low' },
        { name: 'Museum District', lat: 29.7255, lon: -95.3895, kind: 'civic', color: '#80b4a0', landmark: 'the art museums and the fountain', more: [[29.7300, -95.3850]] },
        { name: 'Hermann Park', lat: 29.7155, lon: -95.3895, kind: 'civic', color: '#6fb46a', landmark: 'the reflecting pool', more: [[29.7110, -95.3920]] },
        { name: 'Rice', lat: 29.7175, lon: -95.4035, kind: 'civic', color: '#7fae72', landmark: 'the campus behind the hedges', more: [[29.7120, -95.4080]] },
        { name: 'Medical Center', lat: 29.7075, lon: -95.3990, kind: 'towers', color: '#5f86c4', landmark: 'the tall hospitals', more: [[29.7065, -95.4050], [29.7090, -95.3940]] },
        // the bayou, the Heights and the north side
        { name: 'Buffalo Bayou Park', lat: 29.7610, lon: -95.3870, kind: 'civic', color: '#5f9a5a', landmark: 'the trails along the bayou', more: [[29.7615, -95.4000], [29.7625, -95.3770]] },
        { name: 'Rice Military', lat: 29.7680, lon: -95.4060, kind: 'blocks', color: '#a8a060', landmark: 'the townhouse rows', rise: 'low' },
        { name: 'Washington Avenue', lat: 29.7695, lon: -95.3920, kind: 'old', color: '#d4605a', landmark: 'the bars on Washington Avenue', rise: 'low' },
        { name: 'Sixth Ward', lat: 29.7660, lon: -95.3770, kind: 'old', color: '#c0855f', landmark: 'the Victorian cottages', rise: 'low' },
        { name: 'First Ward', lat: 29.7730, lon: -95.3720, kind: 'foundry', color: '#8a705e', landmark: 'the artists\' warehouses', more: [[29.7700, -95.3820]] },
        { name: 'The Heights', lat: 29.7905, lon: -95.3985, kind: 'villas', color: '#8fc0a0', landmark: 'the porches on the boulevard', more: [[29.7830, -95.3960], [29.7940, -95.4070], [29.7880, -95.4090]] },
        { name: 'Woodland Heights', lat: 29.7840, lon: -95.3740, kind: 'villas', color: '#86b070', landmark: 'the quiet streets by the bayou', more: [[29.7910, -95.3750]] },
        { name: 'Near Northside', lat: 29.7850, lon: -95.3560, kind: 'blocks', color: '#b0a880', landmark: 'the light-rail street', more: [[29.7780, -95.3600], [29.7930, -95.3530]], rise: 'house' },
        { name: 'Hardy Yards', lat: 29.7720, lon: -95.3530, kind: 'industry', color: '#8e6a52', landmark: 'the rail yards north of Downtown', more: [[29.7660, -95.3560]] },
        { name: 'Fifth Ward', lat: 29.7740, lon: -95.3380, kind: 'blocks', color: '#a8a070', landmark: 'the porches and the old theatre', more: [[29.7820, -95.3300], [29.7680, -95.3300]], rise: 'house' },
        { name: 'Lyons Avenue', lat: 29.7900, lon: -95.3330, kind: 'industry', color: '#7c8a96', landmark: 'the freight sidings' },
    ],
    // what the game makes round the real area (world/plan.js): three sides carry the places brought near (`parts`:
    // where each stands on that side, [along 0..1 from its north or west end, out 0..1 from the map's edge]; a spot
    // takes the nearest); the north is plain suburbs that carry the streets on and loop them back; the coastal
    // plain fades into haze all round
    belt: {
        depth: 1400,
        roll: 0.6,
        n: { name: 'Independence Heights', kind: 'suburb', color: '#a8b080', landmark: 'the ranch houses north of the loop' },
        e: {
            depth: 2200,
            // (the side next to the map is houses and small blocks; the wharves and the refinery road lie further out, so no
            // yard of containers comes up against a street of the map where it crosses the edge)
            parts: [
                { name: 'Ship Channel', kind: 'port', color: '#8c8a88', landmark: 'the turning basin, the cranes and the tank farms', at: [0.47, 0.75] },
                { name: 'Magnolia Park', kind: 'blocks', color: '#b0a070', landmark: 'the little houses by the channel', at: [0.5, 0.12] },
                { name: 'Denver Harbor', kind: 'blocks', color: '#a8986a', landmark: 'the rail yards and the porches', at: [0.18, 0.2] },
                { name: 'Pecan Park', kind: 'suburb', color: '#a4b080', landmark: 'the ranch houses under the pecans', at: [0.82, 0.15] },
                { name: 'Harrisburg', kind: 'industry', color: '#8e6a52', landmark: 'the oldest streets in town, now the refinery road', at: [0.78, 0.62] },
            ],
        },
        s: {
            depth: 2400,
            parts: [
                { name: 'Dome Park', kind: 'blocks', color: '#b8a088', landmark: 'the old dome and the big stadium', at: [0.21, 0.7] },
                { name: 'South Union', kind: 'suburb', color: '#a89878', landmark: 'the brick ranch houses', at: [0.66, 0.45] },
                { name: 'Braeswood', kind: 'suburb', color: '#9cc083', landmark: 'the houses on the bayou', at: [0.04, 0.3] },
            ],
        },
        w: {
            depth: 2200,
            parts: [
                { name: 'Uptown', kind: 'towers', color: '#a08ab8', landmark: 'the Galleria and its tower', at: [0.56, 0.72] },
                { name: 'River Oaks', kind: 'villas', color: '#84b87c', landmark: 'the mansions on the boulevard', at: [0.48, 0.18] },
                { name: 'Memorial Park', kind: 'woods', color: '#5f8a50', landmark: 'the pines and the running trail', at: [0.28, 0.5] },
                { name: 'Bellaire', kind: 'suburb', color: '#a4c48c', landmark: 'the leafy town in the city', at: [0.85, 0.5] },
            ],
        },
        rim: 'plain',
    },
    // the bayous (a long one is given several points: a spot on the water takes the name of the nearest)
    waters: [
        { name: 'Buffalo Bayou', lat: 29.76184, lon: -95.40949 }, { name: 'Buffalo Bayou', lat: 29.76284, lon: -95.39542 }, { name: 'Buffalo Bayou', lat: 29.76232, lon: -95.37986 },
        { name: 'Buffalo Bayou', lat: 29.76449, lon: -95.36400 }, { name: 'Buffalo Bayou', lat: 29.76200, lon: -95.35344 }, { name: 'Buffalo Bayou', lat: 29.76150, lon: -95.33500 },
        { name: 'Buffalo Bayou', lat: 29.75958, lon: -95.32650 },
        { name: 'White Oak Bayou', lat: 29.77880, lon: -95.38155 }, { name: 'White Oak Bayou', lat: 29.77884, lon: -95.38937 },
        { name: 'Brays Bayou', lat: 29.71100, lon: -95.38492 }, { name: 'Brays Bayou', lat: 29.71060, lon: -95.35839 }, { name: 'Brays Bayou', lat: 29.71476, lon: -95.33748 },
        { name: 'the Ship Channel', lat: 29.74800, lon: -95.29644 },
    ],
    police: 'Houston Police Department',
    // live oaks, pines and crape myrtles; palms along the boulevards and in the yards (a few stay palms); deep green lawns
    biome: { trees: 'temperate', treeMap: { MANGROVE: 'LIVEOAK', BALDCYPRESS: 'BALDCYPRESS', CACTUS: 'PINE', CYPRESS: 'LIVEOAK', SABAL: 'SABAL' }, ground: 'gumbo clay', beyond: 'the coastal plain', canopy: 0.55,
        groundColors: { industry: [128, 120, 100], port: [120, 116, 108], foundry: [130, 118, 100], blocks: [112, 136, 84], old: [128, 124, 100], woods: [72, 112, 60], civic: [92, 150, 72], villas: [96, 148, 72], suburb: [104, 146, 76] },
        grounds: { dirt: [120, 100, 80], path: [176, 160, 132], gravel: [150, 146, 136] } },
    // hot, humid and thundery: an afternoon storm most summer days, a flash flood in the underpasses when one stalls
    // (the cloudburst: the flood sheet in the lowest street), hurricanes in the late summer (Miami's, reused), no
    // snow to speak of; the seasons move the light and little else
    weather: { climate: 'humid', rain: 0.72, tmeanYear: 21, tswing: 8, hurricanes: true, cloudburst: true, flood: true, tornado: false, wildfire: false, snow: false,
        seasons: { leaf: 0, snow: 0, light: true } },
    // (round 22) the city at night (render/citynight.js; the fields are described in data/cities/newyork.js)
    night: {
        glows: [
            { at: 'hou_pentad', off: [0, 300, 0], w: 44, h: 40, color: '#f2f4ff', k: 1.0 },
            { at: 'hou_gables', off: [0, 226, 0], w: 40, h: 46, color: '#ffc870', k: 1.2 },
            { at: 'hou_bluetower', off: [0, 296, 0], w: 40, h: 30, color: '#7ab8ff', k: 1.1 },
            { at: 'hou_galtower', off: [0, 274, 0], w: 34, h: 30, color: '#e8f0ff', k: 1.2 },
            { at: 'hou_galtower', off: [0, 290, 0], w: 8, h: 8, color: '#ffffff', k: 1.4, mode: 'beam' },
            { at: 'hou_waterwall', off: [0, 12, 10], w: 70, h: 26, color: '#7ac8ff', k: 0.6, mode: 'wash' },
            { at: 'hou_ballpark', off: [0, 40, 0], w: 220, h: 80, color: '#f4f6ff', k: 0.35, until: 0.5 },
            { at: 'hou_stadium', off: [0, 54, 0], w: 300, h: 110, color: '#f4f6ff', k: 0.3, until: 0.5 },
            { at: 'hou_olddome', off: [0, 40, 0], w: 200, h: 60, color: '#ffe0a0', k: 0.3 },
            { at: 'hou_fountain', off: [0, 8, 0], w: 50, h: 18, color: '#70b0ff', k: 0.5 },
            { at: 'hou_pool', off: [0, 4, 0], w: 120, h: 20, color: '#80c0ff', k: 0.3, mode: 'wash' },
            { at: 'hou_hospital', off: [0, 150, 0], w: 40, h: 30, color: '#e2ecff', k: 0.8 },
            { at: 'hou_cranes', off: [0, 50, 0], w: 120, h: 40, color: '#ffb050', k: 0.5 },
            { at: 'hou_tanks', off: [0, 24, 0], w: 160, h: 30, color: '#ffc060', k: 0.45, mode: 'wash' },
        ],
        screens: [
            { at: 'hou_ballpark', off: [0, 12, 0], reach: 40, colors: ['#ff8030', '#f4f4f0', '#1c2c58'], pace: 2.2 },
            { at: 'hou_waterwall', off: [0, 5, 14], reach: 34, colors: ['#5ab0ff', '#a0e0ff', '#ffffff'], pace: 3.4 },
            { at: 'hou_greenlawn', off: [0, 6, 0], reach: 40, colors: ['#60e0a0', '#ffd060', '#ff6aa0', '#60a0ff'], pace: 2.6 },
        ],
        windows: { tall: [1.18, 0.74, 0.42], low: [0.6, 0.58, 0.32], nightlife: 0.62 },
    },
    // colours: street-name signs (green), taxis (yellow and white), police cars (navy and white)
    colors: { sign: '#0a5a34', taxi: '#f7c400', taxis: ['#f7c400', '#f7c400', '#f4f4f0', '#2a5ab0'], police: ['#1a2a52', '#f4f4f0', '#c8202a'] },
    // flights: both airports lie far outside the area (one 13 km south-east, the other 30 km north). Until the
    // airport session's builder lands, a flight point by rule stands for the southern field where the Gulf Freeway
    // leaves the area; the heliports of the map (the hospitals' and Downtown's) are found too
    flights: [{ name: 'Gulf Freeway (to Hobby Field)', lat: 29.7275, lon: -95.3265 }, { name: 'Downtown Helipad', lat: 29.7540, lon: -95.3620 }],
    start: { lat: 29.7585, lon: -95.3655 },
    // the places people know: world/cities/houston/ builds each, an original model of the game's own primitives. Names
    // are descriptive or invented; nothing carries a real company's mark. `clear`: the map's own buildings within that
    // many metres are left out (the landmark stands there instead). The Galleria, the Ship Channel and the dome park
    // stand in the belt's places brought near (above).
    landmarks: [
        { id: 'hou_pentad', name: 'Pentad Tower', lat: 29.75935, lon: -95.36345, build: 'pentad', clear: 40, flat: 40, flatEdge: 30, r: 26 },
        { id: 'hou_gables', name: 'Gable Crown Center', lat: 29.75790, lon: -95.36640, build: 'gables', clear: 38, flat: 38, flatEdge: 30, r: 26 },
        { id: 'hou_bluetower', name: 'Bluewater Plaza', lat: 29.75790, lon: -95.36920, build: 'bluetower', clear: 38, flat: 38, flatEdge: 30, r: 26 },
        { id: 'hou_twins', name: 'Twin Wedges', lat: 29.76000, lon: -95.36560, build: 'twins', clear: 34, flat: 34, flatEdge: 30, r: 24 },
        { id: 'hou_cityhall', name: 'City Hall and the Reflecting Lawn', lat: 29.76020, lon: -95.36920, build: 'cityhall', clear: 60, flat: 60, flatEdge: 30, r: 30 },
        { id: 'hou_ballpark', name: 'Union Station Ballpark', lat: 29.75700, lon: -95.35540, build: 'ballpark', clear: 130, flat: 130, r: 95 },
        { id: 'hou_arena', name: 'The Bayou Arena', lat: 29.75080, lon: -95.36210, build: 'arena', clear: 80, flat: 80, r: 60 },
        { id: 'hou_soccer', name: 'EaDo Stadium', lat: 29.75220, lon: -95.35240, build: 'soccer', clear: 100, flat: 100, r: 75 },
        { id: 'hou_greenlawn', name: 'Discovery Green', lat: 29.75330, lon: -95.35920, build: 'greenlawn', clear: 0, flat: 70, flatEdge: 30, onRoad: false },
        { id: 'hou_fountain', name: 'Museum Circle Fountain', lat: 29.72560, lon: -95.39050, build: 'fountain', clear: 30, flat: 40, flatEdge: 30, onRoad: true },
        { id: 'hou_museum', name: 'The Fine Arts Halls', lat: 29.72570, lon: -95.39030, build: 'museum', clear: 70, flat: 70, flatEdge: 40, r: 50 },
        { id: 'hou_pool', name: 'Hermann Park Reflecting Pool', lat: 29.71940, lon: -95.38950, build: 'pool', clear: 0, flat: 120, flatEdge: 40, dig: 1.2 },
        { id: 'hou_hospital', name: 'Medical Center Tower', lat: 29.70830, lon: -95.39940, build: 'hospital', clear: 60, flat: 60, flatEdge: 30, r: 40 },
        { id: 'hou_hospital2', name: 'Bayou Children\'s Hospital', lat: 29.70720, lon: -95.40230, build: 'hospital2', clear: 55, flat: 55, flatEdge: 30, r: 36 },
        { id: 'hou_cistern', name: 'Bayou Trail and the Old Cistern', lat: 29.76150, lon: -95.38800, build: 'bayoutrail', clear: 0, onRoad: true,
            path: [[29.7614, -95.4020], [29.7608, -95.3960], [29.7612, -95.3910], [29.7618, -95.3860], [29.7622, -95.3810], [29.7628, -95.3760], [29.7636, -95.3720]] },
        { id: 'hou_loopsigns', name: 'Downtown Interchange', lat: 29.75500, lon: -95.37500, build: 'loopsigns', clear: 0 },
        // brought near (the belt's places): the Galleria and its tower with the waterwall, the Ship Channel, the stadium park
        { id: 'hou_galtower', name: 'Transco-style Galleria Tower', lat: 29.73800, lon: -95.43050, build: 'galtower', clear: 0, r: 30 },
        { id: 'hou_waterwall', name: 'The Waterwall', lat: 29.73720, lon: -95.43050, build: 'waterwall', clear: 0, r: 34 },
        { id: 'hou_galleria', name: 'The Galleria', lat: 29.73950, lon: -95.43450, build: 'galleria', clear: 0, r: 80 },
        { id: 'hou_cranes', name: 'Turning Basin Wharves', lat: 29.75700, lon: -95.30800, build: 'cranes', clear: 0, r: 60 },
        { id: 'hou_tanks', name: 'Channel Tank Farm', lat: 29.75000, lon: -95.30400, build: 'tanks', clear: 0, r: 90 },
        { id: 'hou_stadium', name: 'Bayou City Stadium', lat: 29.68880, lon: -95.41100, build: 'stadium', clear: 0, r: 130 },
        { id: 'hou_olddome', name: 'The Old Dome', lat: 29.68950, lon: -95.40600, build: 'olddome', clear: 0, r: 110 },
    ],
    // THE PEOPLE OF THE STREET. Who walks where, what they wear here (suits and lanyards Downtown and in the Medical
    // Center, scrubs by the hospitals, hi-vis and coveralls by the wharves and the yards, boots and pearl-snap shirts
    // on rodeo days, the shirts of made-up local teams, light cotton for the heat), and what they say. No real
    // person, no real team.
    teams: ['Houston Gushers (navy and orange)', 'Bayou City Pelicans (teal and gold)', 'Space City Comets (blue and silver)', 'Ship Channel FC (orange and black)'],
    people: {
        where: { towers: 'downtown', midtown: 'downtown', old: 'old', villas: 'hills', blocks: '', foundry: 'industry', industry: 'industry', port: 'industry', civic: 'park', suburb: 'burb', woods: 'forest' },
        places: {
            downtown: { office: 6, street: 3, student: 1.6, tourist: 1.4, nightlife: 1.2, shop: 1, chef: 0.6, pensioner: 0.5, jogger: 0.7, builder: 0.7 },
            old: { street: 3.6, nightlife: 2.2, student: 1.4, shop: 1.6, chef: 1.0, pensioner: 1.4, tourist: 0.8, biker: 0.6, office: 0.8 },
            hills: { jogger: 3.0, pensioner: 2, street: 2.6, office: 1.6, student: 0.6, shop: 0.4, builder: 0.6 },
            '': { street: 4.2, pensioner: 1.6, student: 1.0, builder: 1.1, mechanic: 0.9, shop: 0.8, jogger: 0.4, office: 0.6, biker: 0.3 },
            industry: { builder: 3.0, mechanic: 3.0, street: 1.8, chef: 0.5, student: 0.4, biker: 0.8, office: 0.5 },
            park: { student: 3.0, jogger: 3.6, tourist: 2.2, street: 2, pensioner: 1.2, shop: 0.4 },
            burb: { street: 3, pensioner: 2, office: 1.6, jogger: 1.4, shop: 1, student: 1, mechanic: 0.6 },
            forest: { jogger: 3.4, tourist: 1.2, street: 1.2, biker: 1.2, pensioner: 0.6 },
        },
        dress: [
            // suits Downtown and in Uptown: navy, charcoal, pale blue and white shirts; the energy men's open collars
            { jobs: ['office'], where: ['downtown'], p: 0.8, shirt: [0x1e2a44, 0x2e3034, 0x8ab0d8, 0xe8e8e4, 0x3a3f4a, 0xc8d4e4, 0xe8e8e4], pants: [0x15161a, 0x1a2644, 0x2e3034, 0x8a7a58] },
            // scrubs round the hospitals: ceil blue, navy, teal, wine
            { jobs: ['office', 'street', 'student'], where: ['downtown', 'park'], p: 0.18, shirt: [0x5a8ab8, 0x1c2c58, 0x2a8a8a, 0x6a2a4a, 0x5a8ab8], pants: [0x5a8ab8, 0x1c2c58, 0x2a8a8a, 0x6a2a4a] },
            // coveralls and hi-vis by the wharves, the yards and the refinery road
            { jobs: ['builder', 'mechanic'], where: ['industry', ''], p: 0.72, shirt: [0xe07818, 0xd8d020, 0x2c3a4a, 0x1c2c58, 0xe07818, 0x8a8a80], pants: [0x2c3a4a, 0x1a2644, 0x4a4436, 0x8a8a80] },
            // game day, any day: the made-up local teams (Gushers navy and orange, Pelicans teal, Comets blue)
            { jobs: ['street', 'student', 'tourist', 'pensioner', 'shop'], p: 0.2, shirt: [0x1c2c58, 0xe0702a, 0x2a8a9a, 0x2a5ab0, 0x1c2c58, 0xd4a62a, 0x15161a], pants: [0x15161a, 0x2e3034, 0x8a7a58, 0x1a2644] },
            // rodeo season: pearl-snap check shirts, denim, a few hats
            { jobs: ['street', 'pensioner', 'tourist', 'shop'], p: 0.14, shirt: [0x8a2a2a, 0x2a4a8a, 0xe8e8e4, 0x6a4a2a, 0x3a6a4a], pants: [0x2a3a5a, 0x1a2644, 0x2a3a5a] },
            // the runners on the bayou trails and round the park: bright tops, dark shorts
            { jobs: ['jogger'], p: 0.6, shirt: [0xe8442c, 0x2ab0c0, 0xd8e020, 0xe86aa0, 0xe8e8e4, 0x7a3ac0], pants: [0x15161a, 0x2e3034, 0x1a2644] },
            // the heat: everyone else leans to light cotton
            { jobs: ['street', 'pensioner', 'tourist', 'shop', 'office'], p: 0.32, shirt: [0xe8e8e4, 0xf0c0a0, 0xb8d8e0, 0xe0c8a0, 0xc8d8b0, 0xf0e0a0], pants: [0xd8ceb8, 0x8a7a58, 0x6c7076, 0xa08460] },
        ],
    },
    // what they say (original lines; p: the kind of person, d: the kind of district, w: the weather, h: the part of the day)
    lines: {
        'ped.greet': [
            "Hey, how's it going?", "Howdy.", "Y'all doing alright?", "Morning. Already ninety out.", "Take it easy now.", "What's up?",
            "You lost? Everybody's lost here, it's a big town.", "Have a good one.", "Stay cool.", "Appreciate you.",
            { t: "Welcome to Houston. Bring a towel, you'll sweat through your shirt by noon.", p: ['tourist', 'local'] },
            { t: "Inside the Loop or outside the Loop? Folks here will ask.", d: ['towers', 'midtown', 'old'] },
            { t: "Take the tunnel under Downtown. Air conditioning the whole way.", d: 'towers', h: ['day', 'morning'] },
            { t: "Best tacos in town are in a gas station. I'm serious.", p: ['local', 'student', 'worker'] },
            { t: "Bayou's high today. Stay off the trail by the water.", d: ['civic', 'villas'], w: ['rain', 'storm'] },
            { t: "Ten minutes away. Everything in Houston is ten minutes away, with no traffic.", p: ['local', 'suit'] },
            { t: "Gushers are up two in the seventh. I can hear the roof from here.", d: ['towers', 'foundry'], h: ['evening', 'night'] },
            { t: "Shift change at the hospital. Watch the crosswalks.", d: 'towers', p: ['suit', 'local'] },
            { t: "My cousin works the channel. Says you can smell the money.", p: ['worker', 'local', 'tough'] },
            { t: "Rodeo's in town. Every bank teller's wearing boots.", p: ['local', 'elder'] },
            { t: "These oaks are older than the city. Mind the roots.", d: ['villas', 'civic'] },
            { t: "Used to be a warehouse. Now it's a brewery and a climbing gym.", d: ['foundry', 'old'], p: ['elder', 'worker', 'local'] },
            { t: "Ships come right up the bayou to the basin. Big as buildings.", d: ['port', 'industry'] },
            { t: "Trains block this crossing every afternoon. Bring a book.", d: ['industry', 'blocks'] },
            { t: "Mall's got its own ice rink. In Houston. In August.", d: ['towers'], p: ['tourist', 'local'] },
            { t: "Evening. Bats come out from under the bridge about now.", h: 'evening', d: ['civic', 'old'] },
        ],
        'ped.weather': [
            { t: "It's not the heat. Okay, it's the heat. And the wet.", w: ['clear', 'hazy'] },
            { t: "Air's so thick you could swim to work.", w: 'hazy' },
            { t: "Ninety-five at nine in the morning. Lord.", w: ['clear', 'hazy'], h: ['morning', 'day'] },
            { t: "Four o'clock storm, every day, like the city's on a timer.", w: ['rain', 'storm'], h: 'day' },
            { t: "Turn around, don't drown. The underpass fills up fast.", w: ['rain', 'storm'] },
            { t: "Streets are rivers again. Park on the high side.", w: 'storm' },
            { t: "That's a tropical storm out in the Gulf. Get your water and your batteries.", w: ['storm', 'rain'] },
            { t: "Two inches in an hour. The bayous'll be over the trails by dark.", w: 'rain' },
            { t: "A cold front! It's sixty-eight! Get the jackets out!", w: 'clear', h: ['morning', 'evening'] },
            { t: "Fog off the bayou this morning. Couldn't see the towers.", w: 'fog' },
            { t: "Snow? Here? I'll believe it when I touch it.", w: 'snow' },
            { t: "Nice breeze off the Gulf tonight. Enjoy it.", w: 'clear', h: 'evening' },
        ],
        'ped.bumped': ["Hey, watch it!", "Excuse me!", "Easy, partner.", "Whoa there.", { t: "Careful! These are new boots.", p: ['local', 'elder'] }, { t: "Mind the suit, I've got a meeting on the forty-fifth floor.", p: 'suit' }],
        'ped.speeding': ["This ain't the Katy Freeway!", "Slow down, there's kids!", "Save it for the feeder road!"],
        'driver.honk': ["Move it! The light's green!", "Come on, it's the frontage road, not a parking lot!", "Let me in, that's my exit!", "Merge like you mean it!"],
        'driver.cutoff': ["Five lanes and you need all of them?", "Use your signal! It came with the truck!", "And that's why the Loop's jammed every day!"],
        'driver.crash': ["Oh, come on! My truck!", "You hit me! In this traffic, how?", "My insurance is going to love this."],
        'taxi.chat': [
            "Freeway's backed up from the Galleria to Downtown. I'll take Allen Parkway.",
            "Airport run's an hour if the Gulf Freeway's kind. It's never kind.",
            "This city's bigger than some states. I've driven every mile of it.",
            "Hold on, this underpass floods. We'll go around.",
        ],
        'shop.thanks': ["Thank you kindly.", "Y'all come back.", "Appreciate it.", "Stay cool out there."],
    },
    // two or three lines for each radio host about this city (original; said among the station's own)
    radio: {
        pop: ["Neon Daydream FM, shining over Houston. Stuck on the Loop? At least you're stuck with us.", "Good evening, Montrose! The towers are lit and so is this one.", "From the Heights to the Medical Center, windows up, air on, volume up."],
        boom: ["Dusty Crates. Shout out to every record store on Westheimer still open past ten.", "This one's for the Third Ward. Slow it down, y'all.", "Dusty Crates. Head nods from the East End to the Fifth Ward."],
        trap: ["Night Shift eight oh eight, riding slow down Main Street with the trunk rattling.", "Three in the morning on the Pierce Elevated and the lanes are finally empty. This is your soundtrack.", "Night Shift. Candy paint and a summer storm."],
        cloud: ["Velvet Haze. The rain's coming down on Montrose and nobody's in a hurry.", "Slow one for the rooftops of Midtown.", "Velvet Haze. Houston after midnight, warm as bathwater."],
        indie: ["Cherry Pillow Radio, for everybody walking the bayou trail with one earbud in.", "This goes out to the porches of the Heights.", "Cherry Pillow. Songs for a slow Sunday in Hermann Park."],
        synth: ["Laser Lagoon FM. The towers are glowing, the freeway's a river of tail lights. Drive.", "Synths for the Space City. Laser Lagoon.", "From the top of the five-sided tower the whole town looks like a circuit board."],
        rage: ["Voltage Riot one five seven! Loud enough to hear in Pasadena!", "This one rattles the ballpark roof. Voltage Riot!", "Houston, make some noise. The refinery can't hear you anyway."],
        melo: ["Blue Smoke Radio. Long drive down the Gulf Freeway tonight, nothing but tail lights and flare stacks.", "For everyone heading home past the old dome.", "Blue Smoke. Summer thunder over the bayou, and this song."],
        plugg: ["Sugarpop Plugg. Sweet as a snow cone in July.", "Bells for the Galleria, bounce for the bayou. Sugarpop Plugg.", "Hot outside, cold in here. Stay tuned."],
        'Pier Lounge': ["Pier Lounge. The ships come right up the channel, and so does this horn section.", "Slow tunes for the slow crawl past Downtown.", "Pier Lounge, late in the Fourth Ward, where this music grew up."],
        'Rust Radio': ["Rust Radio! Cranes, tank farms and guitars. Welcome to the East End.", "Stuck behind a freight train on the north side? Turn it up till it's gone.", "Rust Radio. Gumbo mud on the tyres, pedal on the floor."],
        'Low Tide': ["Low Tide. The cicadas are louder than the freeway tonight. Breathe.", "Easy listening for the long way home along the bayou.", "Low Tide, drifting over the reflecting pool."],
    },
    // the four people of Houston (the shape of game/roster.js CAST; the order is the game's: a driver, a strong man,
    // a shot, a quiet hand; the first and third are women, the second and fourth men)
    cast: [
        {
            id: 'hou_lulu', name: 'Lourdes Cantu', short: 'Lulu',
            story: 'Drove a heavy wrecker on the freeway loops for eleven years, first to every crash and first to every fight over the tow, until a rival outfit bought the city\'s rotation and her truck was impounded on a parking ticket.',
            face: 'A woman of thirty-four, warm olive-brown skin, thick black hair cut to the jaw with a blunt fringe, a chipped front tooth, laugh lines; sturdy shoulders and quick hands.',
            person: { face: { shape: 'round', cheekbones: 0.45, cheeks: 0.35, jaw: 0.2, chin: -0.1, chinWidth: 0.2, noseWidth: 0.3, noseBridge: 0.1, noseTip: -0.2, lips: 0.4, mouthWidth: 0.45, mouthCorners: 0.6, eyeSize: -0.3, eyeSpacing: 0.15, eyeShape: 0.2, brow: 0.1, forehead: 0.3, eyebrows: 'full', ageLines: 0.2 },
                height: 0.95, tone: [0.82, 0.66, 0.52], hairStyle: 'bob', hairColor: 0x0e0a08, browColor: 0x0e0a08, beard: 'none', stubble: 0,
                body: { age: 0.17, muscle: 0.55, weight: 0.5, race: [0.72, 0.18, 0.1] },
                wear: { top: 'overalls_navy', legs: 'jeans_indigo', shoes: 'boots_black' } },
            look: { skin: 0xb88a62, shirt: 0x1c2c58, pants: 0x1a2644, hair: 0x0e0a08, height: 0.96, width: 1.0, build: 1.0, belly: 1, female: true, hairStyle: 2, sleeves: 0, shorts: false, shoes: 0x1a1a1a },
            own: { name: 'Navy overalls, dark indigo jeans and black steel-toe boots' },
            skills: { driving: 0.92, shooting: 0.35, stealth: 0.35, strength: 0.4 },
            money: 800, car: { kind: 'pickup', paint: 0xd84a1a, finish: 'gloss', rim: 'five', rimColor: 0xc8ccd0, tint: 0.35, tune: {} },
            kit: [['glock17', 2]], home: 0, haunt: 'taxi', doing: 'by the cab stand, listening to the police scanner for a wreck on the Loop',
        },
        {
            id: 'hou_tad', name: 'Thaddeus Broussard', short: 'Tad',
            story: 'Twenty years a longshoreman at the turning basin, the man the crews sent for when a crane jammed or a container sat wrong on its chassis; the terminal went to automated gantries and his union card went in a drawer.',
            face: 'A huge man of forty-eight, deep brown skin, a shaved head under a knit cap, a thick salt-and-pepper moustache, a scar through the left eyebrow; shoulders like a door frame.',
            person: { face: { shape: 'square', jaw: 0.7, chinWidth: 0.5, chin: 0.3, cheekbones: 0.3, cheeks: 0.4, noseWidth: 0.65, noseSize: 0.45, noseLength: -0.35, lips: 0.8, mouthWidth: 0.3, mouthCorners: -0.4, eyeSpacing: 0.3, brow: 0.6, browTilt: -0.15, eyeDepth: 0.4, eyeSize: -0.2, ears: 0.2, neck: 1.0, fat: 0.25, forehead: 0.1, eyebrows: 'heavy', ageLines: 0.45, scar: 'brow' },
                height: 1.09, tone: [0.62, 0.54, 0.5], hairStyle: 'bald', hairColor: 0x2a2826, browColor: 0x2a2826, beard: 'moustache', stubble: 0.5, voice: 0.9,
                body: { age: 0.32, muscle: 0.92, weight: 0.72, race: [0.1, 0, 0.9] },
                wear: { top: 'check_red', legs: 'work_tan', shoes: 'boots_tan', hat: 'beanie_orange' } },
            look: { skin: 0x5a3a26, shirt: 0x8a2a2a, pants: 0x6a5a40, hair: 0x2a2826, hat: 0xd86a1a, height: 1.09, width: 1.2, build: 1.38, belly: 1.1, female: false, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x8a6a3a },
            own: { name: 'Red work shirt, tan canvas trousers, tan boots and an orange watch cap' },
            skills: { driving: 0.45, shooting: 0.35, stealth: 0.2, strength: 0.96 },
            money: 1400, car: { kind: 'pickup', paint: 0x2a3a5a, finish: 'gloss', rim: 'five', rimColor: 0x8a8a8a, tint: 0.2, tune: {} },
            kit: [['crowbar', 0], ['bat', 0]], home: 3, haunt: 'chop', doing: 'outside the breakers, haggling over a winch for the truck',
        },
        {
            id: 'hou_laurel', name: 'Laurel Dupree', short: 'Laurel',
            story: 'A barrel racer from the coastal ranches who shot trick targets from the saddle at county fairs, then six years a game warden on the Gulf marshes; she wrote up the wrong hunting lease and the oil family that owned it had her badge in a week.',
            face: 'A rangy woman of forty-one, tanned fair skin, sun lines at the eyes, long straw-blonde hair in a low braid under a felt hat, grey eyes; very still until she moves.',
            person: { face: { shape: 'long', jaw: 0.1, chin: 0.35, cheekbones: 0.55, cheeks: -0.35, noseLength: 0.3, noseBridge: 0.35, noseWidth: -0.35, noseTip: -0.1, eyeSpacing: 0.05, eyeShape: -0.35, eyeSize: -0.25, lips: -0.2, mouthWidth: 0.25, mouthCorners: -0.2, brow: 0.2, browTilt: 0.1, freckles: 0.25, eyes: 'grey', eyebrows: 'fine', ageLines: 0.5 },
                height: 0.99, tone: [0.98, 0.86, 0.74], hairStyle: 'ponytail', hairColor: 0xc8a868, browColor: 0x9a7a48, beard: 'none', stubble: 0, voice: 0.94,
                body: { age: 0.24, muscle: 0.55, weight: 0.34, race: [0.95, 0, 0.05] },
                wear: { top: 'shirt_blue', legs: 'jeans_blue', shoes: 'boots_brown', hat: 'fedora_camel' } },
            look: { skin: 0xd8a882, shirt: 0x8ab0d8, pants: 0x3a5a8a, hair: 0xc8a868, hat: 0x9a7a4a, height: 0.99, width: 0.94, build: 0.96, belly: 1, female: true, hairStyle: 1, sleeves: 1, shorts: false, shoes: 0x5a3a22 },
            own: { name: 'Pale blue shirt, blue jeans, brown boots and a camel felt hat' },
            skills: { driving: 0.55, shooting: 0.95, stealth: 0.55, strength: 0.35 },
            money: 1800, car: { kind: 'suv', paint: 0xe8e2d0, finish: 'gloss', rim: 'five', rimColor: 0x8a8a8a, tint: 0.3, tune: {} },
            kit: [['glock17', 2], ['r700', 2]], home: 2, haunt: 'gunshop', doing: 'outside the gun shop, oiling a lever action on the tailgate',
        },
        {
            id: 'hou_bao', name: 'Bao Lam', short: 'Bao',
            story: 'Grew up behind his parents\' nail salon on Bellaire, studied petroleum engineering for two years and dropped out to run the alarm and camera installs for half the office towers Downtown; he knows the tunnel under the city better than its guards.',
            face: 'A slight man of twenty-seven, light golden skin, black hair long on top and shaved at the sides, a thin moustache he keeps trying, wire-framed glasses; watchful, always half smiling.',
            person: { face: { shape: 'heart', jaw: -0.35, chinWidth: -0.3, chin: 0.1, cheeks: -0.1, cheekbones: 0.35, noseWidth: 0.05, noseBridge: -0.45, noseLength: -0.15, lips: 0.05, mouthWidth: -0.2, eyeSize: -0.1, eyeLids: 0.45, eyeShape: 0.55, brow: -0.4, browTilt: 0.2, ears: 0.15, earsOut: 0.2, neck: -0.45, forehead: 0.3, eyebrows: 'soft', ageLines: 0 },
                height: 0.95, tone: [0.96, 0.86, 0.7], hairStyle: 'fringe', hairColor: 0x0c0a08, browColor: 0x0c0a08, beard: 'moustache', stubble: 0.15, voice: 1.08,
                body: { age: 0.06, muscle: 0.34, weight: 0.26, race: [0.05, 0.95, 0] },
                wear: { top: 'jacket_dark', legs: 'chinos_navy', shoes: 'trainers_black', glasses: 'specs_tortoise' } },
            look: { skin: 0xd8b48a, shirt: 0x2a2a30, pants: 0x1c2c48, hair: 0x0c0a08, height: 0.95, width: 0.9, build: 0.84, belly: 0.95, female: false, hairStyle: 1, sleeves: 1, shorts: false, shoes: 0x1a1a1a },
            own: { name: 'Dark casual jacket, navy chinos, black trainers and tortoiseshell glasses' },
            skills: { driving: 0.5, shooting: 0.3, stealth: 0.96, strength: 0.28 },
            money: 1500, car: { kind: 'hatch', paint: 0x2a8a8a, finish: 'metallic', rim: 'five', rimColor: 0x1c1c1c, tint: 0.5, tune: {} },
            kit: [['knife', 0], ['lockpick', 0]], home: 1, haunt: 'hardware', doing: 'at the hardware shop, sorting a box of door contacts',
        },
    ],
};
