// New Orleans (round 30): the city in the river's crescent. Everything the game needs to know about the city that is
// not in its map data (web/models/cities/neworleans.bin.gz). docs/ADDING-A-CITY.md explains every field.
//
// The map is not a copy of the real one: it is an original, stylised New Orleans laid out by rule
// (web/tools/city/designs/neworleans.mjs, web/tools/city/synth.mjs) and made into map data by the shared converter:
// the wide river bending round the city in a crescent with the levee and its walk along the bank, streets running out
// from the river like the ribs of a fan and the long avenues following its curve, the old quarter's tight grid of
// two-storey houses with iron balconies by the bend, the business district's towers upriver, the wharves, the
// industrial canal, a big park with its lagoons and a bayou in the north, cemeteries of tombs above the ground, and the
// west bank across the river reached by a long bridge and a ferry.
// Plain data (node.js reads it too). No imports.

// (the area, and metres in it to degrees: x east from its west edge, z south from its north edge; the converter's frame)
const A = { w: -90.11, e: -90.04, s: 29.92, n: 29.975 };
const P = (A.s + A.n) / 2 * Math.PI / 180, KX = 111412.84 * Math.cos(P) - 93.5 * Math.cos(3 * P), KZ = 111132.92 - 559.82 * Math.cos(2 * P) + 1.175 * Math.cos(4 * P);
const at = (x, z) => ({ lat: +(A.n - z / KZ).toFixed(6), lon: +(A.w + x / KX).toFixed(6) });
const pt = (x, z) => { const p = at(x, z); return [p.lat, p.lon]; };

export default {
    id: 'neworleans',
    name: 'New Orleans',
    state: 'Louisiana',
    ready: true,
    blurb: 'Iron balconies in the old quarter, streetcars under the oaks, brass bands, tombs above the ground and the great river bending round it all.',
    area: A,
    minArea: 25,
    districts: [
        // by the bend
        { name: 'French Quarter', ...at(4560, 3080), kind: 'old', color: '#c8805a', landmark: 'the iron balconies and the cathedral on the square', rise: 'low', more: [pt(4880, 2800), pt(4280, 3330)] },
        { name: 'Faubourg Marigny', ...at(5450, 2430), kind: 'old', color: '#d4605a', landmark: 'the music clubs on the little street', rise: 'low', more: [pt(5150, 2600)] },
        { name: 'Bywater', ...at(6150, 2250), kind: 'blocks', color: '#c09060', landmark: 'the painted shotgun houses', rise: 'house', more: [pt(5900, 2000)] },
        { name: 'Industrial Canal', ...at(6680, 1500), kind: 'industry', color: '#7c8a96', landmark: 'the lock and the shipyards', more: [pt(6650, 500), pt(6700, 2300)] },
        { name: 'Central Business District', ...at(3950, 3700), kind: 'towers', color: '#3f6fb8', landmark: 'the towers by the river', more: [pt(4150, 3450)] },
        { name: 'Warehouse District', ...at(3800, 4100), kind: 'foundry', color: '#86705e', landmark: 'the galleries in the old cotton warehouses' },
        { name: 'The Dome', ...at(3480, 3380), kind: 'civic', color: '#80b4a0', landmark: 'the great dome and the arena' },
        { name: 'Tchoupitoulas Wharves', ...at(3150, 4400), kind: 'port', color: '#8c8a88', landmark: 'the wharves and the container cranes', more: [pt(2500, 4500)] },
        { name: 'Lower Garden District', ...at(3250, 3900), kind: 'blocks', color: '#b0a070', landmark: 'the coffee shops on the old houses\' ground floors', rise: 'low' },
        { name: 'Garden District', ...at(2550, 3850), kind: 'villas', color: '#8fb878', landmark: 'the mansions behind the iron fences' },
        { name: 'Irish Channel', ...at(2350, 4280), kind: 'blocks', color: '#a8a070', landmark: 'the corner bars and the shotgun rows', rise: 'house' },
        { name: 'Uptown', ...at(1550, 3500), kind: 'villas', color: '#98b078', landmark: 'the oaks over the avenue and the streetcar', more: [pt(1300, 2900), pt(2100, 3300)] },
        { name: 'Audubon Park', ...at(600, 3300), kind: 'civic', color: '#6fb46a', landmark: 'the oaks, the lagoon and the zoo' },
        { name: 'Carrollton', ...at(500, 2400), kind: 'old', color: '#b88f6f', landmark: 'the end of the streetcar line', rise: 'low', more: [pt(900, 1900)] },
        { name: 'Central City', ...at(3100, 3000), kind: 'blocks', color: '#a09070', landmark: 'the second-line clubs', rise: 'house', more: [pt(2700, 2700)] },
        { name: 'Tremé', ...at(4150, 2450), kind: 'blocks', color: '#a8866a', landmark: 'the oldest black neighbourhood and its brass bands', rise: 'house', more: [pt(3800, 2700)] },
        { name: 'Mid-City', ...at(2700, 1900), kind: 'blocks', color: '#b4a07e', landmark: 'the cemeteries and the long canal boulevard', rise: 'house', more: [pt(3300, 1500), pt(2100, 2200)] },
        { name: 'Esplanade Ridge', ...at(4300, 1650), kind: 'villas', color: '#84b87c', landmark: 'the Creole villas on the avenue', more: [pt(4800, 1900)] },
        { name: 'Gentilly', ...at(5400, 1100), kind: 'blocks', color: '#a8a880', landmark: 'the raised cottages', rise: 'house', more: [pt(5700, 600)] },
        { name: 'City Park', ...at(2800, 500), kind: 'civic', color: '#5f9a5a', landmark: 'the oak groves, the lagoons and the museum', more: [pt(3500, 700)] },
        { name: 'Lakeview', ...at(1200, 800), kind: 'villas', color: '#8fc0a0', landmark: 'the brick ranch houses on the lake side', more: [pt(700, 1300)] },
        { name: 'Broadmoor', ...at(1700, 2300), kind: 'blocks', color: '#b0a880', landmark: 'the stucco houses on the boulevards', rise: 'house' },
        // across the river
        { name: 'Algiers Point', ...at(5500, 3900), kind: 'villas', color: '#9cc083', landmark: 'the ferry landing and the Victorian cottages' },
        { name: 'Algiers', ...at(4600, 5400), kind: 'blocks', color: '#a8986a', landmark: 'the long streets of the west bank', rise: 'house', more: [pt(5900, 5000)] },
        { name: 'West Bank Yards', ...at(6500, 3900), kind: 'industry', color: '#8e6a52', landmark: 'the dry docks and the rail yard', more: [pt(6600, 4700)] },
        { name: 'Gretna', ...at(2600, 5700), kind: 'blocks', color: '#a8a070', landmark: 'the old courthouse town', rise: 'house', more: [pt(1500, 5500)] },
    ],
    belt: {
        depth: 1400,
        roll: 0.3,
        n: { name: 'Lake Shore', kind: 'suburb', color: '#a8b080', landmark: 'the houses along the lake' },
        e: { name: 'Lower Ninth Ward', kind: 'blocks', color: '#a09070', landmark: 'the raised houses by the canal' },
        s: { name: 'Harvey', kind: 'suburb', color: '#a89878', landmark: 'the canal town on the west bank' },
        w: { name: 'Metairie', kind: 'suburb', color: '#a4b080', landmark: 'the long suburban boulevards' },
        rim: 'plain',
    },
    waters: [
        { name: 'the Mississippi', ...at(1400, 4400) }, { name: 'the Mississippi', ...at(3700, 4700) }, { name: 'the Mississippi', ...at(5050, 3450) },
        { name: 'the Mississippi', ...at(6300, 2750) }, { name: 'the Mississippi', ...at(500, 3700) },
        { name: 'the Industrial Canal', ...at(6680, 1200) },
        { name: 'Bayou Saint John', ...at(3300, 700) },
        { name: 'the Big Lagoon', ...at(2700, 380) },
    ],
    flights: [{ name: 'Lakefront Seaplane Ramp', ...at(2400, 80) }, { name: 'Airline Highway (to the airport)', ...at(100, 1500) }],
    start: at(4560, 3080),
    police: 'New Orleans Police Department',
    // live oaks hung with moss over the avenues, magnolias and crape myrtles in the yards, a palm here and there, bald
    // cypress by the water; deep green lawns, the ground soaked most of the year
    biome: { trees: 'temperate', treeMap: { PALM: 'LIVEOAK', MANGROVE: 'BALDCYPRESS', BALDCYPRESS: 'BALDCYPRESS', CACTUS: 'LIVEOAK', CYPRESS: 'LIVEOAK', SABAL: 'SABAL', PINE: 'LIVEOAK' }, ground: 'river silt', beyond: 'the delta\'s marsh and the lake', canopy: 0.62,
        groundColors: { industry: [124, 120, 100], port: [118, 116, 106], foundry: [128, 118, 100], blocks: [104, 138, 78], old: [122, 120, 98], woods: [66, 110, 56], civic: [84, 148, 66], villas: [88, 146, 66], suburb: [98, 144, 72] },
        grounds: { dirt: [116, 100, 80], path: [178, 166, 140], gravel: [154, 148, 136] } },
    // hot and wet: thunder most summer afternoons, a cloudburst that fills the low streets (the city lies below the
    // river), hurricanes late in the summer, mild winters with no snow; fog off the river at dawn
    weather: { climate: 'humid', rain: 0.8, tmeanYear: 21, tswing: 7, hurricanes: true, cloudburst: true, flood: true, tornado: false, wildfire: false, snow: false, fogs: 0.5,
        seasons: { leaf: 0, snow: 0, light: true } },
    // (round 22) the city at night (render/citynight.js; the fields are described in data/cities/newyork.js): the
    // cathedral's white front washed in light, the dome's rim, the bridge's trusses lit along their tops, the riverboat's
    // decks, the neon of the music street, and the old quarter's windows lit late
    night: {
        glows: [
            { at: 'nola_cathedral', off: [0, 30, 18], w: 40, h: 36, color: '#fff4e0', k: 0.9, mode: 'wash' },
            { at: 'nola_cathedral', off: [0, 48, 0], w: 10, h: 14, color: '#ffe8c0', k: 1.1 },
            { at: 'nola_square', off: [0, 8, 0], w: 70, h: 16, color: '#ffd890', k: 0.5, mode: 'wash' },
            { at: 'nola_dome', off: [0, 52, 0], w: 190, h: 40, color: '#f0f4ff', k: 0.6 },
            { at: 'nola_dome', off: [0, 20, 0], w: 200, h: 30, color: '#ffc060', k: 0.35, mode: 'wash' },
            { at: 'nola_span', off: [0, 70, 0], w: 60, h: 30, color: '#ffe0a0', k: 0.8 },
            { at: 'nola_riverboat', off: [0, 10, 78], w: 70, h: 18, color: '#ffd070', k: 0.8 },
            { at: 'nola_market', off: [0, 6, 0], w: 90, h: 14, color: '#ffd8a0', k: 0.45, mode: 'wash', until: 0.5 },
            { at: 'nola_jazzhall', off: [0, 6, 10], w: 22, h: 10, color: '#ffb060', k: 0.7 },
            { at: 'nola_frenchmen', off: [0, 7, 0], w: 80, h: 16, color: '#ff60c0', k: 0.6, mode: 'wash' },
            { at: 'nola_museum', off: [0, 14, 20], w: 60, h: 20, color: '#f4f0ff', k: 0.6, mode: 'wash' },
            { at: 'nola_ferry', off: [0, 8, 40], w: 30, h: 12, color: '#fff0c8', k: 0.6 },
        ],
        screens: [
            { at: 'nola_frenchmen', off: [0, 5, 0], reach: 46, colors: ['#ff3ab0', '#30e0ff', '#ffd040', '#9a5aff'], pace: 2.4 },
            { at: 'nola_riverboat', off: [0, 6, 70], reach: 40, colors: ['#ffcc60', '#ff6a3a', '#fff4d8'], pace: 3.2 },
            { at: 'nola_jazzhall', off: [0, 3, 14], reach: 22, colors: ['#ff9a3a', '#ffd070', '#c04a2a'], pace: 3.8 },
        ],
        windows: { tall: [1.1, 0.72, 0.4], low: [0.7, 0.66, 0.42], nightlife: 0.78 },
    },
    // colours: street-name signs (blue tiles in the old quarter: a deep blue), taxis (a few liveries), police cars (white
    // with blue and a gold stripe)
    colors: { sign: '#1a3c78', taxi: '#2a7a4a', taxis: ['#2a7a4a', '#f4f4f0', '#f7c400', '#2a7a4a', '#7a2a6a'], police: ['#f4f4f0', '#1a3a7a', '#d4a62a'] },
    // the places people know: world/cities/neworleans/ builds each, an original model of the game's own primitives, on a
    // plot the map's layout leaves for it (positions in the design's metres: the old quarter's squares are whole blocks of
    // the fan by the river; `yaw` turns a front to the river). Names are descriptive or invented; nothing carries a real
    // company's mark. `clear`: the map's own buildings within that many metres are left out. The streetcar lines, the
    // bridge's trusses and the tombs are laid by rule along the map's own avenue, bridge and cemetery grounds.
    landmarks: [
        { id: 'nola_square', name: 'Cathedral Square', ...at(4749, 3202), yaw: 0.836, build: 'square', clear: 44, flat: 44, flatEdge: 20, r: 30 },
        { id: 'nola_cathedral', name: 'Cathedral of the Three Spires', ...at(4677, 3138), yaw: 0.836, build: 'cathedral', clear: 44, flat: 40, flatEdge: 20, r: 30 },
        { id: 'nola_market', name: 'The Old Market Arcades', ...at(4901, 3035), yaw: 0.821, build: 'market', clear: 44, flat: 40, flatEdge: 20, r: 30 },
        { id: 'nola_riverboat', name: 'The Magnolia Belle', ...at(4892, 3181), yaw: 0.831, build: 'riverboat', clear: 0, r: 8 },
        { id: 'nola_ferry', name: 'Canal Street Ferry Landing', ...at(4573, 3585), yaw: 0.965, build: 'ferry', clear: 0, r: 8 },
        { id: 'nola_ferry2', name: 'Algiers Point Ferry Landing', ...at(5066, 3926), yaw: -2.176, build: 'ferry', clear: 0, r: 8 },
        { id: 'nola_jazzhall', name: 'Old Rampart Jazz Hall', ...at(4682, 2989), yaw: 0.831, build: 'jazzhall', clear: 30, r: 18 },
        { id: 'nola_frenchmen', name: 'Frenchmen Street Clubs', ...at(5235, 2606), yaw: 0.604, build: 'frenchmen', clear: 44, r: 30 },
        { id: 'nola_congo', name: 'Congo Square', ...at(4490, 2550), build: 'congo', clear: 0, onRoad: true, zone: [pt(4380, 2480), pt(4600, 2620)] },
        { id: 'nola_stlouis', name: 'Saint Louis Cemetery', ...at(4140, 2765), build: 'tombs', clear: 0, onRoad: true, zone: [pt(4050, 2700), pt(4230, 2830)], chapel: true },
        { id: 'nola_cypress', name: 'Cypress Grove Cemetery', ...at(2615, 1475), build: 'tombs', clear: 0, onRoad: true, zone: [pt(2450, 1350), pt(2780, 1600)], chapel: true },
        { id: 'nola_greenwood', name: 'Greenwood Tombs', ...at(2960, 1455), build: 'tombs', clear: 0, onRoad: true, zone: [pt(2820, 1350), pt(3100, 1560)] },
        { id: 'nola_lafayette', name: 'Lafayette Cemetery', ...at(1550, 3035), build: 'tombs', clear: 0, onRoad: true, zone: [pt(1450, 2950), pt(1650, 3120)], chapel: true },
        { id: 'nola_dome', name: 'The Crescent Dome', ...at(3447, 3346), yaw: 0.705, build: 'dome', clear: 130, flat: 130, flatEdge: 40, r: 100 },
        { id: 'nola_span', name: 'Crescent Span', ...at(4135, 4445), build: 'span', clear: 0, onRoad: true, road: 'Crescent Span' },
        { id: 'nola_stcharles', name: 'Saint Charles Streetcar', ...at(2840, 3710), build: 'streetcar', clear: 0, onRoad: true, road: 'Saint Charles Avenue', line: 'stcharles' },
        { id: 'nola_riverfront', name: 'Riverfront Streetcar', ...at(4567, 3519), build: 'streetcar', clear: 0, onRoad: true, road: 'Levee Road', line: 'riverfront', reach: 1500 },
        { id: 'nola_carbarn', name: 'Carrollton Car Barn', ...at(756, 2389), yaw: 2.315, build: 'carbarn', clear: 44, flat: 40, flatEdge: 20, r: 30 },
        { id: 'nola_oakalley', name: 'City Park Oak Alley', ...at(2860, 800), yaw: 1.571, build: 'oakalley', clear: 0, r: 12 },
        { id: 'nola_museum', name: 'City Park Museum of Art', ...at(3150, 800), yaw: -1.571, build: 'museum', clear: 0, flat: 50, flatEdge: 30, r: 30 },
        { id: 'nola_mansion', name: 'The Colonnade House', ...at(2501, 3892), yaw: -0.264, build: 'mansion', clear: 40, r: 26 },
        { id: 'nola_snoball', name: 'Corner Sno-Ball Stand', ...at(1522, 3506), yaw: -0.682, build: 'snoball', clear: 10, r: 4 },
    ],
    // THE PEOPLE OF THE STREET. Who walks where, what they wear here (seersucker and linen in the business district and
    // the Garden District, the brass bands' white shirts and black trousers, purple, green and gold in parade season,
    // hi-vis on the wharves and in the yards, the shirts of made-up local teams, light cotton for the heat), and what
    // they say. No real person, no real team.
    teams: ['Crescent City Kings (black and gold)', 'Bayou Brass FC (purple and green)', 'New Orleans Pelicans Club (navy and red)', 'Levee Rollers (gold and white)'],
    people: {
        where: { towers: 'downtown', midtown: 'downtown', old: 'old', villas: 'hills', blocks: '', foundry: 'old', industry: 'industry', port: 'industry', civic: 'park', suburb: 'burb', woods: 'forest' },
        places: {
            downtown: { office: 5, street: 3, tourist: 2.6, nightlife: 1.4, shop: 1, chef: 0.8, pensioner: 0.5, student: 0.8, jogger: 0.5, builder: 0.6 },
            old: { tourist: 3.6, street: 3, nightlife: 3.2, shop: 1.6, chef: 1.4, pensioner: 1.0, student: 0.8, biker: 0.5, office: 0.4 },
            hills: { street: 2.6, pensioner: 2.2, jogger: 2.2, office: 1.4, student: 1.2, tourist: 0.8, shop: 0.4, builder: 0.6 },
            '': { street: 4.4, pensioner: 1.8, student: 1.0, builder: 1.0, mechanic: 0.9, shop: 0.8, nightlife: 0.6, jogger: 0.3, office: 0.5 },
            industry: { builder: 3.0, mechanic: 3.0, street: 1.6, chef: 0.4, student: 0.3, biker: 0.6, office: 0.4 },
            park: { jogger: 3.2, tourist: 2.4, student: 2.0, street: 2, pensioner: 1.4, shop: 0.4 },
            burb: { street: 3, pensioner: 2, office: 1.4, jogger: 1.2, shop: 1, student: 1, mechanic: 0.6 },
            forest: { jogger: 3, tourist: 1.2, street: 1.2, biker: 1, pensioner: 0.6 },
        },
        dress: [
            // seersucker, linen and pale suits in the business district and on the avenue: pale blue, cream, stone, white
            { jobs: ['office'], where: ['downtown', 'hills'], p: 0.8, shirt: [0xb8cce0, 0xece4d0, 0xe8e8e4, 0x8ab0d8, 0xd8ceb8, 0x2e3a50], pants: [0xd8ceb8, 0xb8cce0, 0x2e3034, 0x1a2644, 0xece4d0] },
            // the brass bands: white shirts, black trousers
            { jobs: ['street', 'nightlife'], where: ['old', ''], p: 0.12, shirt: [0xf2f2ee, 0xf2f2ee, 0x15161a], pants: [0x15161a, 0x15161a, 0x2e3034] },
            // parade season: purple, green and gold
            { jobs: ['street', 'tourist', 'student', 'nightlife', 'shop', 'pensioner'], p: 0.24, shirt: [0x5a2a8a, 0x2a8a3a, 0xd4a62a, 0x6a2a9a, 0x1a7a3a, 0xe0b830], pants: [0x15161a, 0x2a3a5a, 0x5a2a8a, 0xd8ceb8] },
            // hi-vis and coveralls on the wharves, in the yards and at the canal's shipyards
            { jobs: ['builder', 'mechanic'], where: ['industry', ''], p: 0.72, shirt: [0xe07818, 0xd8d020, 0x2c3a4a, 0x1c2c58, 0xe07818, 0x8a8a80], pants: [0x2c3a4a, 0x1a2644, 0x4a4436, 0x8a8a80] },
            // game day: the made-up local teams (Kings black and gold, Bayou Brass purple and green, Rollers gold)
            { jobs: ['street', 'student', 'tourist', 'pensioner', 'shop'], p: 0.18, shirt: [0x15161a, 0xd4a62a, 0x5a2a8a, 0x2a8a3a, 0x1c2c58, 0xc8202a], pants: [0x15161a, 0x2e3034, 0x8a7a58, 0x1a2644] },
            // the runners on the levee and round the park's lagoons
            { jobs: ['jogger'], p: 0.6, shirt: [0xe8442c, 0x2ab0c0, 0xd8e020, 0xe86aa0, 0xe8e8e4, 0x7a3ac0], pants: [0x15161a, 0x2e3034, 0x1a2644] },
            // the heat: everyone else in light cotton, pale and bright
            { jobs: ['street', 'pensioner', 'tourist', 'shop', 'chef'], p: 0.34, shirt: [0xe8e8e4, 0xf0c0a0, 0xb8d8e0, 0xe0c8a0, 0xc8d8b0, 0xf0e0a0, 0xf0a0b8], pants: [0xd8ceb8, 0x8a7a58, 0x6c7076, 0xa08460] },
        ],
    },
    // what they say (original lines; p: the kind of person, d: the kind of district, w: the weather, h: the part of the day)
    lines: {
        'ped.greet': [
            "Where y'at?", "How's your mama and them?", "Alright, baby.", "Hey now.", "Have a good one, darlin'.", "Morning. Hot already.",
            "You lost? Follow the music.", "Take it slow. Nothing here is in a hurry.", "Bless your heart.", "Y'all eat yet?",
            { t: "Welcome to New Orleans. Pace yourself.", p: ['tourist', 'local'] },
            { t: "Beignets are better at three in the morning. Don't ask me why.", p: ['local', 'student', 'worker'] },
            { t: "Mind your shoes, there's powdered sugar on every step of this street.", d: 'old' },
            { t: "Second line coming through at two. Bring a handkerchief.", d: ['old', 'blocks'], h: ['morning', 'day'] },
            { t: "Streetcar's running late again. It's always running late. It's lovely.", d: ['villas', 'towers'] },
            { t: "Crawfish season! Boil's at my cousin's on Sunday.", p: ['local', 'worker', 'elder'] },
            { t: "Don't step in that pothole, it's got its own zip code.", d: ['blocks', 'villas', 'old'] },
            { t: "They say the river's higher than the houses here. They're right.", p: ['tourist', 'student'] },
            { t: "I can hear a trumpet from three blocks off. Must be Tuesday.", d: ['old', 'blocks'], h: ['evening', 'night'] },
            { t: "My grandmother's buried above ground in that cemetery. Says hello.", p: ['elder', 'local'] },
            { t: "Throw me something, mister! Oh, it's not a parade. Sorry.", p: ['student', 'tourist'] },
            { t: "That's a live oak. Older than the country, and it knows it.", d: ['villas', 'civic'] },
            { t: "Kings play at the Dome on Sunday. Whole town goes black and gold.", d: ['towers', 'civic'], p: ['local', 'worker'] },
            { t: "The ferry's the best ride in town and it costs you two dollars.", d: ['old', 'towers', 'villas'] },
            { t: "Ships come round that bend so close you could hand them a po-boy.", d: ['port', 'old'] },
            { t: "Evening. Somebody's porch has music on it, always.", h: 'evening', d: ['blocks', 'villas'] },
        ],
        'ped.weather': [
            { t: "It's not the heat. Fine, it's the heat. And the wet. And the heat.", w: ['clear', 'hazy'] },
            { t: "You could cut this air with a knife and spread it on toast.", w: 'hazy' },
            { t: "Four o'clock rain, right on time. Get under a balcony.", w: ['rain', 'storm'], h: 'day' },
            { t: "Streets flood in ten minutes. Park on the neutral ground like everyone else.", w: ['rain', 'storm'] },
            { t: "Hurricane in the Gulf. I've got the water, the batteries and a cooler of beer.", w: ['storm', 'rain'] },
            { t: "The pumps can only do so much, baby. Get to high ground.", w: 'storm' },
            { t: "Fog's on the river this morning. Hear the ships before you see them.", w: 'fog' },
            { t: "A cold front! It's sixty! Get the coats out!", w: 'clear', h: ['morning', 'evening'] },
            { t: "Snow? Here? I'd sell tickets.", w: 'snow' },
            { t: "Breeze off the river tonight. That's as good as it gets in August.", w: 'clear', h: 'evening' },
            { t: "Rain's so warm you don't even mind it.", w: 'rain' },
        ],
        'ped.bumped': ["Hey, watch it!", "Easy, baby.", "Whoa, slow down!", "Excuse you!", { t: "Careful! That's a fresh sno-ball!", p: ['student', 'tourist'] }, { t: "Mind the linen, I've got a lunch on the avenue.", p: 'suit' }],
        'ped.speeding': ["This ain't a racetrack!", "Slow down, there's a second line!", "Watch the streetcar tracks, fool!"],
        'driver.honk': ["Move it, the light's green!", "Get off the neutral ground!", "Come on, it's not a parade float!", "Pick a lane, any lane!"],
        'driver.cutoff': ["Use your signal, it came with the car!", "That's how you get a pothole named after you!", "Lord, give me patience with this one."],
        'driver.crash': ["Oh, come on! My car!", "You hit me in front of the streetcar! Everybody saw!", "My insurance man is going to cry."],
        'taxi.chat': [
            "Canal Street's closed for a parade. There's always a parade. I'll go round by the river.",
            "You want the best po-boy in town? Ask three people, get five answers.",
            "Hold on, this underpass floods if somebody spills a drink.",
            "I've been driving this town thirty years and the potholes still surprise me.",
        ],
        'shop.thanks': ["Thank you, baby.", "Y'all come back now.", "Appreciate you.", "Stay cool out there, darlin'."],
    },
    // two or three lines for each radio host about this city (original; said among the station's own)
    radio: {
        pop: ["Neon Daydream FM, shining over the Crescent City. Windows down on the avenue.", "Good evening, French Quarter! The balconies are full and so is this playlist.", "From the Marigny to the Garden District, turn it up and roll slow."],
        boom: ["Dusty Crates. Shout out to every porch in the Seventh Ward with a speaker on it.", "This one's for Central City. Lean back, y'all.", "Dusty Crates, live from under the overpass where the second lines gather."],
        trap: ["Night Shift eight oh eight, riding slow under the oaks with the trunk rattling.", "Three in the morning on the bridge, the river black under you. This is your soundtrack.", "Night Shift. Gold paint and a summer storm."],
        cloud: ["Velvet Haze. The rain's coming down on the Marigny and nobody's in a hurry.", "Slow one for the balconies of the old quarter.", "Velvet Haze. New Orleans after midnight, warm as gumbo."],
        indie: ["Cherry Pillow Radio, for everybody sitting on the levee with one earbud in.", "This goes out to the shotgun houses of the Bywater.", "Cherry Pillow. Songs for a slow Sunday under the oaks in the park."],
        synth: ["Laser Lagoon FM. The dome's glowing, the bridge is a string of lights. Drive.", "Synths for the Crescent City. Laser Lagoon.", "From the top of the bridge the whole bend of the river looks like a circuit board."],
        rage: ["Voltage Riot one five seven! Loud enough to wake the cemeteries!", "This one shakes the dome. Voltage Riot!", "New Orleans, make some noise. The brass bands can take it."],
        melo: ["Blue Smoke Radio. Long drive across the bridge tonight, the river wide and dark under you.", "For everyone heading home past the tombs.", "Blue Smoke. Summer thunder over the lake, and this song."],
        plugg: ["Sugarpop Plugg. Sweet as a sno-ball in July.", "Bells for the Quarter, bounce for the Bywater. Sugarpop Plugg.", "Hot outside, cold in here. Stay tuned."],
        'Pier Lounge': ["Pier Lounge. The riverboat's calliope is playing and so is this horn section.", "Slow tunes for the slow crawl down Frenchmen Street.", "Pier Lounge, late in Tremé, where this music was born."],
        'Rust Radio': ["Rust Radio! Wharves, shipyards and guitars. Welcome to the canal.", "Stuck behind a freight train by the river? Turn it up till it's gone.", "Rust Radio. Mud on the tyres, pedal on the floor."],
        'Low Tide': ["Low Tide. The cicadas are louder than the traffic tonight. Breathe.", "Easy listening for the long way home along the levee.", "Low Tide, drifting over the park's lagoons."],
    },
    // the four people of New Orleans (the shape of game/roster.js CAST; the order is the game's: a driver, a strong man,
    // a shot, a quiet hand; the first and third are women, the second and fourth men)
    cast: [
        {
            id: 'nola_dally', name: 'Odalie Thibodeaux', short: 'Dally',
            story: 'Pedalled a pedicab through the Quarter at nineteen, then ran a jitney van across the river for the night-shift crowd for twelve years, knowing every street that floods and every one that does not, until the city\'s new permits went to a company with an app and her van went to the pound.',
            face: 'A woman of thirty-six, deep brown skin, short natural curls dyed copper at the tips, gold hoop earrings, a gap between her front teeth when she grins; compact and quick, always half turned towards the street.',
            person: { face: { shape: 'heart', cheekbones: 0.5, cheeks: 0.2, jaw: -0.1, chin: -0.05, chinWidth: 0.05, noseWidth: 0.55, noseBridge: -0.3, noseTip: 0.2, lips: 0.65, mouthWidth: 0.4, mouthCorners: 0.55, eyeSize: 0.2, eyeSpacing: 0.15, eyeShape: 0.1, brow: -0.05, forehead: 0.2, eyebrows: 'full', ageLines: 0.15 },
                height: 0.96, tone: [0.56, 0.42, 0.34], hairStyle: 'short', hairColor: 0x5a2a14, browColor: 0x1a1210, beard: 'none', stubble: 0, voice: 1.02,
                body: { age: 0.2, muscle: 0.5, weight: 0.42, race: [0.08, 0, 0.92] },
                wear: { top: 'tee_mustard', legs: 'jeans_black', shoes: 'trainers_white', hat: 'cap_black' } },
            look: { skin: 0x6a4630, shirt: 0xd4a62a, pants: 0x15161a, hair: 0x5a2a14, hat: 0x15161a, height: 0.96, width: 0.96, build: 0.98, belly: 1, female: true, hairStyle: 0, sleeves: 0, shorts: false, shoes: 0xf0f0ec },
            own: { name: 'Mustard tee, black jeans, white trainers and a black cap' },
            skills: { driving: 0.93, shooting: 0.35, stealth: 0.4, strength: 0.38 },
            money: 900, car: { kind: 'van', paint: 0x2a7a4a, finish: 'gloss', rim: 'five', rimColor: 0xc8ccd0, tint: 0.4, tune: {} },
            kit: [['glock17', 2]], home: 0, haunt: 'taxi', doing: 'at the cab stand, trading stories with the drivers about which streets flooded last night',
        },
        {
            id: 'nola_laz', name: 'Lazare Charbonnet', short: 'Laz',
            story: 'Thirty years a piano mover up the narrow stairs of the old quarter and the sousaphone in a brass band on Sundays; carried a baby grand to a third-floor balcony on his own once, and the crowd still talks about it. The band\'s club was sold out from under them, and the movers went with it.',
            face: 'A huge man of fifty-two, very dark brown skin, a grey-flecked beard cut close, a shaved head that shines in the sun, a scar across the chin from a dropped piano lid; a deep, easy laugh and hands like shovels.',
            person: { face: { shape: 'round', jaw: 0.3, chinWidth: 0.2, chin: -0.3, cheekbones: -0.2, cheeks: 0.8, noseWidth: 0.85, noseSize: 0.8, noseLength: 0.1, noseTip: 0.4, lips: 0.95, mouthWidth: 0.7, mouthCorners: 0.75, eyeSpacing: -0.2, brow: 0.05, browTilt: 0.3, eyeDepth: -0.2, eyeSize: 0.35, ears: 0.6, earsOut: 0.3, neck: 1.0, fat: 0.7, forehead: -0.35, eyebrows: 'soft', ageLines: 0.75, scar: 'chin' },
                height: 1.1, tone: [0.44, 0.34, 0.3], hairStyle: 'bald', hairColor: 0x3a3836, browColor: 0x2a2826, beard: 'shortbeard', stubble: 0.6, voice: 0.88,
                body: { age: 0.38, muscle: 0.9, weight: 0.78, race: [0.04, 0, 0.96] },
                wear: { top: 'shirt_white', legs: 'trousers_black', shoes: 'boots_black' } },
            look: { skin: 0x4a3024, shirt: 0xf2f2ee, pants: 0x15161a, hair: 0x3a3836, height: 1.1, width: 1.22, build: 1.36, belly: 1.15, female: false, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x1a1a1a },
            own: { name: 'A white band shirt, black trousers and black boots' },
            skills: { driving: 0.45, shooting: 0.3, stealth: 0.2, strength: 0.97 },
            money: 1300, car: { kind: 'pickup', paint: 0x5a2a8a, finish: 'gloss', rim: 'five', rimColor: 0x8a8a8a, tint: 0.2, tune: {} },
            kit: [['crowbar', 0], ['bat', 0]], home: 3, haunt: 'chop', doing: 'outside the breakers, bargaining for a ramp for the moving truck',
        },
        {
            id: 'nola_vangie', name: 'Evangeline Landry', short: 'Vangie',
            story: 'Grew up on a houseboat in the bayou parishes, hunted alligators with her father from a flat boat and guided swamp tours for a decade; she can put a round through a bottle cap from a rocking boat. A developer bought the marsh to drain it, and her tour licence lapsed on a technicality nobody could explain.',
            face: 'A lean woman of thirty-nine, sun-browned fair skin with freckles, long dark-blonde hair in a thick braid, pale green-grey eyes, a thin white scar on one eyebrow from a fishing hook; says little and misses nothing.',
            person: { face: { shape: 'diamond', jaw: -0.35, chin: 0.65, chinWidth: -0.5, cheekbones: 0.95, cheeks: -0.7, noseLength: 0.55, noseBridge: 0.6, noseWidth: -0.55, noseTip: -0.4, eyeSpacing: -0.35, eyeShape: 0.7, eyeSize: 0.4, eyeLids: -0.3, lips: 0.3, mouthWidth: -0.4, mouthCorners: 0.1, brow: -0.25, browTilt: -0.3, forehead: -0.4, freckles: 0.85, eyes: 'grey', eyebrows: 'full', ageLines: 0.3, scar: 'brow' },
                height: 1.0, tone: [0.94, 0.8, 0.66], hairStyle: 'ponytail', hairColor: 0x9a7a48, browColor: 0x6a5232, beard: 'none', stubble: 0, voice: 0.95,
                body: { age: 0.23, muscle: 0.58, weight: 0.32, race: [0.95, 0, 0.05] },
                wear: { top: 'field_olive', legs: 'cargo_olive', shoes: 'hikers_brown', hat: 'cap_olive' } },
            look: { skin: 0xd0a07a, shirt: 0x5a6a3a, pants: 0x4a5232, hair: 0x9a7a48, hat: 0x4a5a32, height: 1.0, width: 0.94, build: 0.97, belly: 1, female: true, hairStyle: 1, sleeves: 1, shorts: false, shoes: 0x5a3a22 },
            own: { name: 'An olive field shirt, olive cargo trousers, brown hikers and an olive cap' },
            skills: { driving: 0.55, shooting: 0.96, stealth: 0.6, strength: 0.38 },
            money: 1700, car: { kind: 'suv', paint: 0x3a4a2a, finish: 'matte', rim: 'five', rimColor: 0x4a4a4a, tint: 0.3, tune: {} },
            kit: [['glock17', 2], ['r700', 2]], home: 2, haunt: 'gunshop', doing: 'outside the gun shop, cleaning a rifle on the tailgate',
        },
        {
            id: 'nola_chill', name: 'Achille Delacroix', short: 'Chill',
            story: 'The son of a Tremé locksmith and a seamstress, he sews beads and feathers onto parade suits all year and opens locks for anyone who asks politely; he has been inside half the old houses of the Garden District and none of their owners know it.',
            face: 'A slight man of thirty, light brown skin, a neat high-top fade and a pencil moustache, small round tortoiseshell glasses, a gold stud in one ear; soft-spoken, with long careful fingers.',
            person: { face: { shape: 'long', jaw: -0.6, chinWidth: -0.55, chin: 0.5, cheeks: -0.5, cheekbones: 0.75, noseWidth: -0.15, noseBridge: 0.45, noseLength: 0.5, noseTip: 0.3, lips: 0.6, mouthWidth: 0.35, mouthCorners: 0.45, eyeSize: 0.5, eyeLids: -0.2, eyeShape: -0.4, eyeSpacing: 0.4, brow: -0.6, browTilt: 0.4, ears: 0.55, earsOut: 0.45, neck: -0.6, forehead: 0.65, eyebrows: 'fine', ageLines: 0 },
                height: 0.97, tone: [0.74, 0.58, 0.46], hairStyle: 'fringe', hairColor: 0x0c0a08, browColor: 0x0c0a08, beard: 'moustache', stubble: 0.1, voice: 1.06,
                body: { age: 0.12, muscle: 0.34, weight: 0.28, race: [0.3, 0, 0.7] },
                wear: { top: 'velvet_burgundy', legs: 'chinos_stone', shoes: 'loafers_black', glasses: 'specs_tortoise' } },
            look: { skin: 0x9a6a4a, shirt: 0x6a1a2a, pants: 0xb8ab90, hair: 0x0c0a08, height: 0.97, width: 0.9, build: 0.85, belly: 0.95, female: false, hairStyle: 1, sleeves: 1, shorts: false, shoes: 0x1a1a1a },
            own: { name: 'A burgundy velvet jacket, stone chinos, black loafers and tortoiseshell glasses' },
            skills: { driving: 0.5, shooting: 0.3, stealth: 0.96, strength: 0.28 },
            money: 1500, car: { kind: 'hatch', paint: 0x6a1a2a, finish: 'metallic', rim: 'five', rimColor: 0x1c1c1c, tint: 0.5, tune: {} },
            kit: [['knife', 0], ['lockpick', 0]], home: 1, haunt: 'hardware', doing: 'at the hardware shop, sorting a tray of old skeleton keys',
        },
    ],
};
