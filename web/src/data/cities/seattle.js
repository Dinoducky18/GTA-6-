// Seattle (round 30): the city of hills between the sound and the lake. Everything the game needs to know about the city
// that is not in its map data (web/models/cities/seattle.bin.gz). docs/ADDING-A-CITY.md explains every field.
//
// The map is not a copy of the real one: it is an original, stylised Seattle laid out by rule
// (web/tools/city/designs/seattle.mjs, web/tools/city/synth.mjs) and made into map data by the shared converter: the bay
// in the west with the waterfront, its piers and the ferry dock under the downtown bluff, the downtown grid turned to the
// shore, steep hills (Queen Anne, Capitol Hill, First Hill, Beacon Hill, Magnolia), the ship canal cutting west to the
// sound from the lake in the north with a few bridges over it, the high freeway bridge, the market on the bluff, the
// needle-like tower in its park, the stadiums and the island of cranes in the south, evergreens everywhere.
// Plain data (node.js reads it too). No imports.

// (the area, and metres in it to degrees: x east from its west edge, z south from its north edge; the converter's frame)
const A = { w: -122.385, e: -122.30, s: 47.585, n: 47.655 };
const P = (A.s + A.n) / 2 * Math.PI / 180, KX = 111412.84 * Math.cos(P) - 93.5 * Math.cos(3 * P), KZ = 111132.92 - 559.82 * Math.cos(2 * P) + 1.175 * Math.cos(4 * P);
const at = (x, z) => ({ lat: +(A.n - z / KZ).toFixed(6), lon: +(A.w + x / KX).toFixed(6) });
const pt = (x, z) => { const p = at(x, z); return [p.lat, p.lon]; };
// the downtown grid of the design is turned to the shore: the middle of its block (i, j) (i along the shore, j inland),
// and the turn that lines a landmark up with it (local x along the shore, the front inland)
const DR = Math.atan2(3950 - 5560, 2050 - 2880), DC = Math.cos(DR), DS = Math.sin(DR);
const blk = (i, j) => { const u = (i + 0.5) * 120, v = (j + 0.5) * 100; return at(2950 + u * DC - v * DS, 5560 + u * DS + v * DC); };
const DYAW = +(-DR).toFixed(4);

export default {
    id: 'seattle',
    name: 'Seattle',
    state: 'Washington',
    ready: true,
    blurb: 'Towers climbing up from the waterfront, ferries on the bay, the needle in its park, the market on the bluff, rain and evergreens.',
    area: A,
    minArea: 30,
    districts: [
        { name: 'Downtown', ...at(3100, 4750), kind: 'towers', color: '#3f6fb8', landmark: 'the towers stepping up from the bay', more: [pt(3350, 4400), pt(2900, 5100)] },
        { name: 'Pike Market', ...at(2750, 4650), kind: 'old', color: '#d4605a', landmark: 'the market on the bluff and its neon clock' },
        { name: 'Belltown', ...at(2250, 4050), kind: 'midtown', color: '#7f6fb8', landmark: 'the bars and the new flats', more: [pt(2550, 3800)] },
        { name: 'Pioneer Square', ...at(3050, 5500), kind: 'old', color: '#c8805a', landmark: 'the brick blocks and the iron pergola', rise: 'low' },
        { name: 'International District', ...at(3600, 5850), kind: 'old', color: '#d83a2a', landmark: 'the gate and the noodle houses' },
        { name: 'SoDo', ...at(2950, 6800), kind: 'industry', color: '#7c8a96', landmark: 'the stadiums and the warehouses', more: [pt(3000, 7500), pt(3100, 6300)] },
        { name: 'Harbor Island', ...at(1750, 6900), kind: 'port', color: '#8c8a88', landmark: 'the orange cranes and the containers' },
        { name: 'First Hill', ...at(3900, 5000), kind: 'midtown', color: '#5f86c4', landmark: 'the hospitals on the hill' },
        { name: 'Capitol Hill', ...at(4700, 3700), kind: 'blocks', color: '#c86f9c', landmark: 'the clubs on the avenue, the park with the water tower and the old mansions', rise: 'low', more: [pt(4600, 3000), pt(5300, 4200), pt(5400, 3200), pt(5800, 2600)] },
        { name: 'Central District', ...at(5000, 5300), kind: 'blocks', color: '#a8866a', landmark: 'the jazz history and the barbecue', rise: 'house', more: [pt(5600, 5800)] },
        { name: 'Beacon Hill', ...at(4800, 7000), kind: 'villas', color: '#98b078', landmark: 'the hill of gardens over the freeway', more: [pt(5500, 7400), pt(4300, 6600)] },
        { name: 'Mount Baker', ...at(5800, 6500), kind: 'villas', color: '#84b87c', landmark: 'the craftsman houses' },
        { name: 'South Lake Union', ...at(3300, 2450), kind: 'midtown', color: '#7fae72', landmark: 'the glass offices by the lake', more: [pt(3000, 2900)] },
        { name: 'Seattle Center', ...at(2050, 3150), kind: 'civic', color: '#80b4a0', landmark: 'the needle tower and the fairground', more: [pt(2250, 2950)] },
        { name: 'Lower Queen Anne', ...at(1650, 2850), kind: 'blocks', color: '#b0a070', landmark: 'the brick flats at the hill\'s foot', rise: 'low' },
        { name: 'Queen Anne', ...at(1500, 2100), kind: 'villas', color: '#8fc0a0', landmark: 'the view from the top of the hill', more: [pt(1300, 1500), pt(2000, 1700)] },
        { name: 'Magnolia', ...at(250, 2700), kind: 'villas', color: '#9cc083', landmark: 'the bluff over the sound', more: [pt(300, 1900)] },
        { name: 'Interbay', ...at(800, 1650), kind: 'industry', color: '#8e6a52', landmark: 'the rail yards between the hills' },
        { name: 'Eastlake', ...at(4300, 1600), kind: 'blocks', color: '#a8a070', landmark: 'the houseboats on the lake', rise: 'low', more: [pt(4200, 2200)] },
        { name: 'Fremont', ...at(2600, 450), kind: 'old', color: '#c09060', landmark: 'the troll under the bridge and the rocket', rise: 'low', more: [pt(2200, 600)] },
        { name: 'Wallingford', ...at(4500, 350), kind: 'villas', color: '#8fb878', landmark: 'the porches over the gasworks park', more: [pt(5400, 600)] },
        { name: 'Ballard', ...at(700, 400), kind: 'old', color: '#b88f6f', landmark: 'the fishing boats and the locks', rise: 'low', more: [pt(1400, 500)] },
        { name: 'Georgetown', ...at(3800, 7600), kind: 'foundry', color: '#86705e', landmark: 'the old brewery and the hangars' },
    ],
    belt: {
        depth: 1500,
        roll: 1,
        n: { name: 'Green Lake', kind: 'villas', color: '#8fb878', landmark: 'the lake ringed with joggers' },
        e: { name: 'Madison Park', kind: 'suburb', color: '#9cc083', landmark: 'the leafy streets down to the big lake' },
        s: { name: 'South Park', kind: 'suburb', color: '#a89878', landmark: 'the river town under the flight path' },
        w: { name: 'Magnolia Bluff', kind: 'suburb', color: '#a4c48c', landmark: 'the forest park on the bluff' },
        rim: 'forest',
    },
    waters: [
        { name: 'Elliott Bay', ...at(800, 5000) }, { name: 'Elliott Bay', ...at(1500, 4300) }, { name: 'Elliott Bay', ...at(700, 7600) },
        { name: 'the Ship Canal', ...at(800, 950) }, { name: 'the Ship Canal', ...at(1800, 1000) },
        { name: 'Lake Union', ...at(3350, 900) },
    ],
    flights: [{ name: 'Lake Union Seaplanes', ...at(3300, 1500) }, { name: 'Airport Way (to the airport)', ...at(3600, 7750) }],
    start: at(3150, 4750),
    police: 'Seattle Police Department',
    // firs, cedars and pines everywhere they can stand, big-leaf maples along the streets and in the yards; no palms;
    // the ground is moss-green and the lawns stay green all winter
    biome: { trees: 'temperate', treeMap: { PALM: 'PINE', SABAL: 'PINE', MANGROVE: 'BROAD', BALDCYPRESS: 'PINE', CACTUS: 'PINE', LIVEOAK: 'BROAD', CYPRESS: 'CYPRESS' }, ground: 'glacial till under moss', beyond: 'the evergreen forest and the mountains', canopy: 0.75,
        groundColors: { industry: [112, 114, 100], port: [110, 112, 106], foundry: [118, 112, 98], blocks: [86, 124, 72], old: [104, 112, 90], woods: [52, 92, 50], forest: [48, 86, 46], civic: [74, 132, 64], villas: [78, 130, 62], suburb: [82, 128, 64], midtown: [96, 116, 86], towers: [100, 110, 96] },
        grounds: { dirt: [96, 88, 70], path: [150, 146, 128], gravel: [132, 134, 128] } },
    // mild and damp: grey drizzle from October to June, fog banks rolling in off the sound in the mornings, a dry and
    // sunny summer; snow a few days in some winters (and the whole city stops); the ground can shake
    weather: { climate: 'temperate', rain: 0.85, fogs: 0.7, tmeanYear: 11.5, tswing: 7, snow: true, hurricanes: false, tornado: false, quake: true, wildfire: false, flood: false, cloudburst: false,
        seasons: { leaf: 0.6, snow: 3, light: true } },
    // the city at night (render/citynight.js; the fields are described in data/cities/newyork.js)
    night: {
        glows: [
            { at: 'sea_needle', off: [0, 152, 0], w: 52, h: 18, color: '#ffe8b0', k: 1.2 },
            { at: 'sea_needle', off: [0, 186, 0], w: 8, h: 8, color: '#ffffff', k: 1.4, mode: 'beam' },
            { at: 'sea_market', off: [0, 16, 0], w: 40, h: 14, color: '#ff4a3a', k: 1.1 },
            { at: 'sea_market', off: [0, 12, 0], w: 70, h: 18, color: '#ffb060', k: 0.5, mode: 'wash' },
            { at: 'sea_blacktower', off: [0, 288, 0], w: 30, h: 24, color: '#d8e4ff', k: 0.9 },
            { at: 'sea_library', off: [0, 30, 0], w: 60, h: 40, color: '#c8f0d8', k: 0.6, mode: 'wash' },
            { at: 'sea_wheel', off: [0, 32, 0], w: 60, h: 60, color: '#80c8ff', k: 0.7 },
            { at: 'sea_ferrydock', off: [0, 10, 0], w: 70, h: 16, color: '#f4f0d8', k: 0.5, mode: 'wash' },
            { at: 'sea_stadium', off: [0, 50, 0], w: 260, h: 90, color: '#f4f6ff', k: 0.3, until: 0.5 },
            { at: 'sea_diamond', off: [0, 52, 0], w: 240, h: 90, color: '#f4f6ff', k: 0.3, until: 0.5 },
            { at: 'sea_cranes', off: [0, 50, 0], w: 140, h: 40, color: '#ffb050', k: 0.45 },
            { at: 'sea_conservatory', off: [0, 8, 0], w: 50, h: 18, color: '#b8ffd0', k: 0.5 },
            { at: 'sea_gasworks', off: [0, 20, 0], w: 60, h: 30, color: '#ff9a60', k: 0.35, mode: 'wash' },
            { at: 'sea_fair', off: [0, 16, 0], w: 90, h: 30, color: '#ff80c0', k: 0.5, until: 0.25 },
        ],
        screens: [
            { at: 'sea_market', off: [0, 8, 46], reach: 36, colors: ['#ff4a3a', '#ffd060', '#ff4a3a', '#f4f0e0'], pace: 3.0 },
            { at: 'sea_fair', off: [0, 6, 0], reach: 40, colors: ['#ff6aa0', '#60e0a0', '#ffd060', '#60a0ff'], pace: 1.8 },
            { at: 'sea_diamond', off: [0, 14, 0], reach: 40, colors: ['#2a5a8a', '#f4f4f0', '#3aa08a'], pace: 2.4 },
        ],
        windows: { tall: [1.2, 0.76, 0.4], low: [0.66, 0.6, 0.34], nightlife: 0.6 },
    },
    // colours: street-name signs (green), taxis (white, teal-green and yellow), police cars (dark navy, white, sea green)
    colors: { sign: '#16553a', taxi: '#f2f2ee', taxis: ['#f2f2ee', '#2a7a5a', '#f2f2ee', '#f7c400'], police: ['#1a2236', '#ecece6', '#2a8a6a'] },
    // the places people know: world/cities/seattle/ builds each, an original model of the game's own primitives. Names are
    // descriptive or invented; nothing carries a real company's mark. Positions are metres of the design (web/tools/city/
    // designs/seattle.mjs); the downtown ones stand in the middle of a block of the turned grid (blk). `clear`: the map's
    // own buildings within that many metres are left out (the landmark stands there instead).
    landmarks: [
        // Seattle Center: the tower, the fun-fair and the fountain
        { id: 'sea_needle', name: 'The Needle Tower', ...at(2060, 3110), build: 'needle', clear: 40, flat: 36, flatEdge: 30, r: 24 },
        { id: 'sea_fair', name: 'Center Fairground', ...at(1860, 3245), build: 'fair', clear: 55, flat: 52, flatEdge: 30, r: 44 },
        { id: 'sea_fountain', name: 'The Dome Fountain', ...at(2240, 3210), build: 'fountain', clear: 30, flat: 30, flatEdge: 24, onRoad: true },
        // downtown and the waterfront
        { id: 'sea_market', name: 'Bluff Market', ...blk(6, 3), yaw: DYAW, build: 'market', clear: 48, flat: 44, flatEdge: 24, r: 40 },
        { id: 'sea_library', name: 'The Glass Library', ...blk(4, 5), yaw: DYAW, build: 'library', clear: 46, flat: 40, flatEdge: 24, r: 34 },
        { id: 'sea_blacktower', name: 'Columbia Black Tower', ...blk(3, 6), yaw: DYAW, build: 'blacktower', clear: 46, flat: 40, flatEdge: 24, r: 30 },
        { id: 'sea_pergola', name: 'Pioneer Pergola', ...blk(0, 1), yaw: DYAW, build: 'pergola', clear: 40, flat: 36, flatEdge: 24, r: 22 },
        { id: 'sea_wheel', name: 'The Pier Wheel', ...at(2700, 5140), build: 'wheel', clear: 32, r: 20 },
        { id: 'sea_ferrydock', name: 'Bay Ferry Terminal', ...at(2730, 5372), build: 'ferrydock', clear: 40, r: 22 },
        // SoDo: the two stadiums on their plazas
        { id: 'sea_stadium', name: 'Rainfield Stadium', ...at(2860, 6068), build: 'stadium', clear: 160, flat: 140, flatEdge: 40, r: 100 },
        { id: 'sea_diamond', name: 'Sound Diamond', ...at(2860, 6383), build: 'diamond', clear: 160, flat: 140, flatEdge: 40, r: 100 },
        // Harbor Island's quay
        { id: 'sea_cranes', name: 'Harbor Island Cranes', ...at(2138, 6907), build: 'cranes', clear: 30, r: 12 },
        // the north: the canal, the lake, Fremont
        { id: 'sea_locks', name: 'Ballard Locks', ...at(700, 855), build: 'locks', clear: 40, r: 14, onRoad: true },
        { id: 'sea_troll', name: 'The Bridge Troll', ...at(1170, 812), yaw: -Math.PI / 2, build: 'troll', clear: 20, r: 10 },
        { id: 'sea_rocket', name: 'The Fremont Rocket', ...at(2260, 607), build: 'rocket', clear: 16, r: 8 },
        { id: 'sea_gasworks', name: 'Gas Works Park', ...at(3120, 320), build: 'gasworks', clear: 60, flat: 46, flatEdge: 60, r: 30, onRoad: true },
        { id: 'sea_houseboats', name: 'Eastlake Houseboats', ...at(4020, 1020), build: 'houseboats', clear: 30, r: 10, onRoad: true },
        // the hills: the lookout on Queen Anne, Volunteer Park's water tower and glass house
        { id: 'sea_lookout', name: 'Queen Anne Lookout', ...at(1420, 2497), build: 'lookout', clear: 34, flat: 30, flatEdge: 24, r: 26 },
        { id: 'sea_watertower', name: 'Volunteer Park Water Tower', ...at(5270, 3070), build: 'watertower', clear: 30, flat: 24, flatEdge: 24, r: 12 },
        { id: 'sea_conservatory', name: 'The Glass Conservatory', ...at(5420, 3320), build: 'conservatory', clear: 40, flat: 34, flatEdge: 24, r: 26 },
    ],
    // THE PEOPLE OF THE STREET. Who walks where, what they wear here (rain shells and fleece over everything, flannel and
    // beanies, the badges on lanyards of the glass offices by the lake, hi-vis on the docks and in SoDo, the shirts of
    // made-up local teams), and what they say. No real person, no real team.
    teams: ['Puget Sound Steelheads (navy and sea green)', 'Emerald City Lumberjacks (forest green and grey)', 'Cascade Kingfishers (blue and silver)', 'Elliott Bay FC (bright green and blue)'],
    people: {
        where: { towers: 'downtown', midtown: 'downtown', old: 'old', villas: 'hills', blocks: '', foundry: 'industry', industry: 'industry', port: 'industry', civic: 'park', suburb: 'burb', woods: 'forest', forest: 'forest' },
        places: {
            downtown: { office: 6, street: 3, student: 1.2, tourist: 1.8, nightlife: 1.0, shop: 1, chef: 0.6, pensioner: 0.5, jogger: 0.8, builder: 0.7, biker: 0.5 },
            old: { street: 3.4, nightlife: 2.0, student: 1.6, shop: 1.6, chef: 1.0, pensioner: 1.2, tourist: 1.4, biker: 0.8, office: 0.8 },
            hills: { jogger: 3.0, pensioner: 2, street: 2.6, office: 1.6, student: 0.6, shop: 0.4, builder: 0.6 },
            '': { street: 4.0, student: 1.6, pensioner: 1.2, builder: 1.0, mechanic: 0.6, shop: 0.8, jogger: 0.8, office: 0.8, nightlife: 0.8, biker: 0.6 },
            industry: { builder: 3.0, mechanic: 3.0, street: 1.8, chef: 0.5, student: 0.3, biker: 0.6, office: 0.5 },
            park: { student: 2.4, jogger: 3.4, tourist: 2.6, street: 2, pensioner: 1.2, shop: 0.4 },
            burb: { street: 3, pensioner: 2, office: 1.6, jogger: 1.6, shop: 1, student: 1, mechanic: 0.6 },
            forest: { jogger: 3.0, tourist: 1.4, street: 1.2, biker: 1.6, pensioner: 0.6 },
        },
        dress: [
            // the offices by the lake and downtown: dark fleece vests over shirts, badges on lanyards, nobody in a tie
            { jobs: ['office'], where: ['downtown'], p: 0.8, shirt: [0x2a3a4a, 0x1e2a36, 0x6a7a8a, 0xc8d4e4, 0x3a4a3a, 0x8ab0d8, 0x2e3034], pants: [0x1a2230, 0x2e3034, 0x5a5444, 0x1c2c48] },
            // rain shells over everything (dark green, navy, black, a red or a yellow now and then)
            { jobs: ['street', 'student', 'tourist', 'shop', 'pensioner', 'office'], p: 0.45, shirt: [0x2a4a3a, 0x1c2c48, 0x1a1a1c, 0x3a4a5a, 0xb83a2a, 0xd8a020, 0x2a5a4a, 0x4a4a52], pants: [0x1a2230, 0x2e3034, 0x4a4436, 0x1a1a1c] },
            // flannel and fleece in the old streets and on Capitol Hill
            { jobs: ['street', 'student', 'nightlife', 'shop', 'chef'], where: ['old', '', 'hills'], p: 0.35, shirt: [0x8a2a2a, 0x2a4a2a, 0x3a3a5a, 0x6a4a2a, 0x8a6a3a, 0x5a2a3a], pants: [0x2a3a5a, 0x1a1a1c, 0x4a4436, 0x2a3a5a] },
            // hi-vis and coveralls on the docks, Harbor Island and SoDo
            { jobs: ['builder', 'mechanic'], where: ['industry', ''], p: 0.75, shirt: [0xe07818, 0xd8e020, 0x2c3a4a, 0x1c2c58, 0xe07818, 0x8a8a80], pants: [0x2c3a4a, 0x1a2644, 0x4a4436, 0x8a8a80] },
            // game day: the made-up local teams (Steelheads navy and sea green, Lumberjacks green, Elliott Bay FC bright green)
            { jobs: ['street', 'student', 'tourist', 'pensioner', 'shop'], p: 0.18, shirt: [0x1c2c48, 0x2a8a6a, 0x2a5a2a, 0x7ad040, 0x1c2c48, 0x8a9098], pants: [0x1a1a1c, 0x2e3034, 0x1a2644] },
            // the runners round the lakes and up the hills: bright tops, dark tights
            { jobs: ['jogger'], p: 0.6, shirt: [0xe8442c, 0x2ab0c0, 0xd8e020, 0xe86aa0, 0x7ad040, 0x7a3ac0], pants: [0x15161a, 0x2e3034, 0x1a2644] },
        ],
    },
    // what they say (original lines; p: the kind of person, d: the kind of district, w: the weather, h: the part of the day)
    lines: {
        'ped.greet': [
            "Hey.", "Morning.", "How's it going?", "Take care.", "Have a good one.", "Stay dry.",
            { t: "Mountain's out today. Go look at it before it changes its mind.", w: ['clear', 'partly'], h: ['morning', 'day'] },
            { t: "Welcome to Seattle. It's not raining, it's just the air being friendly.", p: ['tourist', 'local'] },
            { t: "Need coffee? There's three on this block. Pick the one with no line.", d: ['towers', 'midtown', 'old'] },
            { t: "Ferry's at the quarter hour. Run and you'll make it.", d: ['towers', 'old'], h: ['morning', 'evening'] },
            { t: "Every street here goes uphill. Both ways, somehow.", p: ['local', 'elder', 'student'] },
            { t: "Don't throw the fish yourself. They'll yell at you.", d: 'old', p: ['tourist', 'local'] },
            { t: "Salmon's running. My uncle's been on the locks since five.", p: ['local', 'elder', 'worker'] },
            { t: "Moved here for the job by the lake. Stayed for the trees.", p: ['suit', 'student'] },
            { t: "Steelheads won! I don't know how, but they won!", d: ['industry', 'towers', 'old'], h: ['evening', 'night'] },
            { t: "Shift's over at the cranes. Off to the tavern.", d: ['port', 'industry'], p: ['worker', 'tough'], h: ['evening', 'night'] },
            { t: "You can see the whole sound from the top of this hill. On a good day.", d: 'villas' },
            { t: "Evening. It's still light. In June it's light till ten.", h: 'evening', w: ['clear', 'partly'] },
            { t: "They built that tower for a fair. Now it's just the tower.", d: 'civic' },
            { t: "Seen the troll? Under the bridge. He ate a car.", d: 'old', p: ['local', 'student'] },
        ],
        'ped.weather': [
            { t: "Umbrella? No. Nobody here owns one. We just get a bit wet.", w: ['drizzle', 'rain'] },
            { t: "Drizzle again. Hood up, carry on.", w: 'drizzle' },
            { t: "That's the fortieth grey day in a row. Who's counting? Me.", w: ['overcast', 'drizzle'] },
            { t: "Fog's in off the sound. Can't see the needle from here.", w: ['fog', 'mist'] },
            { t: "Foghorns all night. You get used to it. Then you miss it.", w: ['fog', 'mist'], h: ['night', 'morning'] },
            { t: "Proper rain today. The real stuff, not the mist.", w: ['rain', 'storm'] },
            { t: "Sunshine! Everybody out! Phones down, faces up!", w: 'clear' },
            { t: "July here is the best weather on earth. Don't tell anyone.", w: 'clear', h: ['day', 'evening'] },
            { t: "Snow. Two centimetres and the whole city's shut. Stay off the hills.", w: ['snow', 'sleet'] },
            { t: "Dark at half four. Long winter. Get a lamp, get some fish oil.", w: ['overcast', 'drizzle', 'rain'], h: ['evening', 'night'] },
            { t: "Wind's up on the bay. The ferries will be rolling.", w: 'windy' },
            { t: "Felt that? Little shake. Check your shelves.", w: ['clear', 'overcast'] },
        ],
        'ped.bumped': ["Whoa, sorry. Wait, that was you.", "Excuse me.", "Easy there.", "Hey, watch the coffee!", { t: "Careful! That's a whole salmon.", p: ['local', 'elder'] }, { t: "Mind the laptop, I'm on a call.", p: 'suit' }],
        'ped.speeding': ["Slow down, it's a hill!", "Hey! There's people here!", "This isn't the freeway!", "Brakes! Use them on the hill!"],
        'driver.honk': ["Go, the light's green!", "Come on, merge already!", "Just pick a lane!", "It's a four-way stop, not a four-way chat!"],
        'driver.cutoff': ["Wow. Real polite.", "Signal! It's the stick by the wheel!", "And that's why the bridge is backed up!"],
        'driver.crash': ["Oh, come on. On a hill?", "My car! I just got it out of the shop!", "Great. Now I'll miss the ferry."],
        'taxi.chat': [
            "Freeway's stopped from the lake bridge to downtown. I'll go round by the water.",
            "Up this hill in the rain, you want a driver who knows where to brake.",
            "Thirty years driving here. The rain I don't mind. It's the hills in the snow.",
            "The bridges go up for the boats. You wait. Everybody waits.",
            "Best chowder is at the end of the pier. Don't tell the market I said so.",
        ],
        'shop.thanks': ["Thanks, have a good one.", "Stay dry out there.", "See you next time.", "Thanks, take care."],
    },
    // two or three lines for each radio host about this city (original; said among the station's own)
    radio: {
        pop: ["Neon Daydream FM, coming to you through the drizzle, Seattle.", "Good morning, Belltown! It's grey, it's gorgeous, it's Tuesday.", "From the market to the lake, windows wiped, volume up."],
        boom: ["Dusty Crates. Shout out to the record shops on Capitol Hill, open in the rain like always.", "This one's for the Central District. Slow it down.", "Dusty Crates. Head nods from Rainier Avenue to Ballard."],
        trap: ["Night Shift eight oh eight, rolling slow down the waterfront with the foghorns keeping time.", "Two in the morning on the freeway over the lake and the lanes are empty. This is yours.", "Night Shift. Wet streets, bright lights."],
        cloud: ["Velvet Haze. Rain on the skylight, nowhere to be.", "Slow one for the houseboats on the lake.", "Velvet Haze. Seattle after midnight, grey and soft."],
        indie: ["Cherry Pillow Radio, for everybody in a flannel shirt in a coffee shop right now. So, everybody.", "This goes out to the bridge troll. Stay weird.", "Cherry Pillow. Songs for a grey Sunday in Fremont."],
        synth: ["Laser Lagoon FM. The needle's lit, the ferries are lit, the bay's a mirror. Drive.", "Synths for the Emerald City. Laser Lagoon.", "From the top of the black tower the whole city looks like a circuit board in the fog."],
        rage: ["Voltage Riot! Loud enough to shake the rain off the trees!", "This one goes out to every basement show this city ever had. Voltage Riot!", "Seattle, make some noise. The sound can take it."],
        melo: ["Blue Smoke Radio. Last ferry home tonight, nothing but the lights on the water.", "For everyone heading home past the stadiums.", "Blue Smoke. Fog on the bay, and this song."],
        plugg: ["Sugarpop Plugg. Sweet as a market peach in August.", "Bells for the needle, bounce for the bay. Sugarpop Plugg.", "Grey outside, bright in here. Stay tuned."],
        'Pier Lounge': ["Pier Lounge. The ferries come and go, and so does this horn section.", "Slow tunes for the slow crawl along the waterfront.", "Pier Lounge, late in the jazz streets up the hill, where this music grew up."],
        'Rust Radio': ["Rust Radio! Cranes, containers and guitars. Welcome to SoDo.", "Stuck behind a freight train by the stadiums? Turn it up till it's gone.", "Rust Radio. Wet roads, worn tyres, pedal down."],
        'Low Tide': ["Low Tide. The rain on the lake is louder than the freeway tonight. Breathe.", "Easy listening for the ferry ride home.", "Low Tide, drifting over the sound."],
    },
    // the four people of Seattle (the shape of game/roster.js CAST; the order is the game's: a driver, a strong man,
    // a shot, a quiet hand; the first and third are women, the second and fourth men)
    cast: [
        {
            id: 'sea_noni', name: 'Winona Kettle', short: 'Noni',
            story: 'Drove log trucks down the mountain passes in snow and black ice from the age of nineteen, then the airport shuttle for six years; the shuttle company sold its routes to a rival and her licence was suspended on a speeding ticket nobody else remembers her getting.',
            face: 'A woman of thirty-six, pale freckled skin reddened by the wind, a mane of copper-red hair tied back, a scar on the chin from a cab door; broad shoulders, a quick crooked grin.',
            person: { face: { shape: 'oval', cheekbones: 0.4, cheeks: 0.1, jaw: 0.25, chin: 0.15, chinWidth: 0.1, noseWidth: 0.05, noseBridge: 0.2, noseTip: 0.1, lips: 0.2, mouthWidth: 0.45, mouthCorners: 0.5, eyeSize: -0.1, eyeSpacing: 0.1, eyeShape: -0.1, brow: 0.2, forehead: 0.2, freckles: 0.7, eyes: 'green', eyebrows: 'full', ageLines: 0.25, scar: 'chin' },
                height: 1.0, tone: [0.99, 0.86, 0.76], hairStyle: 'ponytail', hairColor: 0x8a3a1a, browColor: 0x6a2a12, beard: 'none', stubble: 0,
                body: { age: 0.2, muscle: 0.55, weight: 0.45, race: [0.96, 0.02, 0.02] },
                wear: { top: 'check_green', legs: 'jeans_blue', shoes: 'boots_brown', hat: 'beanie_mustard' } },
            look: { skin: 0xe8c0a0, shirt: 0x2a4a2a, pants: 0x3a5a8a, hair: 0x8a3a1a, hat: 0xd8a020, height: 1.0, width: 1.0, build: 1.0, belly: 1, female: true, hairStyle: 1, sleeves: 1, shorts: false, shoes: 0x5a3a22 },
            own: { name: 'Green check flannel, blue jeans, brown boots and a mustard beanie' },
            skills: { driving: 0.93, shooting: 0.35, stealth: 0.35, strength: 0.42 },
            money: 800, car: { kind: 'pickup', paint: 0x2a5a3a, finish: 'gloss', rim: 'five', rimColor: 0xc8ccd0, tint: 0.3, tune: {} },
            kit: [['glock17', 2]], home: 0, haunt: 'taxi', doing: 'by the cab stand with a thermos, reading the ferry timetable',
        },
        {
            id: 'sea_dag', name: 'Dagfinn Arneson', short: 'Dag',
            story: 'Twenty-two winters on crab boats out of Ballard, in seas that took two of his friends; came ashore to run the cold rooms on the waterfront, and was fired the week he asked why one of them was always locked.',
            face: 'A huge man of fifty, weathered ruddy skin, a broad flat nose broken twice, a grey-blond beard cut short, pale blue eyes in deep creases, a shaved head under a wool cap; hands like shovels.',
            person: { face: { shape: 'square', jaw: 0.75, chinWidth: 0.55, chin: 0.25, cheekbones: 0.35, cheeks: 0.3, noseWidth: 0.55, noseSize: 0.5, noseLength: -0.2, noseBridge: -0.3, lips: -0.1, mouthWidth: 0.35, mouthCorners: -0.35, eyeSpacing: 0.2, brow: 0.65, browTilt: -0.1, eyeDepth: 0.5, eyeSize: -0.3, ears: 0.25, neck: 1.0, fat: 0.2, forehead: 0.2, eyes: 'blue', eyebrows: 'heavy', ageLines: 0.6 },
                height: 1.1, tone: [0.95, 0.78, 0.68], hairStyle: 'bald', hairColor: 0xb8a07a, browColor: 0x9a845a, beard: 'shortbeard', stubble: 0.6, voice: 0.88,
                body: { age: 0.36, muscle: 0.9, weight: 0.7, race: [0.98, 0, 0.02] },
                wear: { top: 'waxed_brown', legs: 'rain_black', shoes: 'boots_black', hat: 'beanie_navy' } },
            look: { skin: 0xd8a88a, shirt: 0x5a3a22, pants: 0x1a1a1c, hair: 0xb8a07a, hat: 0x1c2c48, height: 1.1, width: 1.2, build: 1.36, belly: 1.1, female: false, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x1a1a1a },
            own: { name: 'Waxed brown jacket, black rain trousers, black boots and a navy watch cap' },
            skills: { driving: 0.45, shooting: 0.35, stealth: 0.2, strength: 0.96 },
            money: 1400, car: { kind: 'pickup', paint: 0x8a2a1e, finish: 'gloss', rim: 'five', rimColor: 0x8a8a8a, tint: 0.2, tune: {} },
            kit: [['crowbar', 0], ['bat', 0]], home: 3, haunt: 'chop', doing: 'outside the breakers, arguing over the price of a winch',
        },
        {
            id: 'sea_hetty', name: 'Henrietta Varga', short: 'Hetty',
            story: 'A biathlete who missed the national team by a tenth of a second, then eight years firing the avalanche guns on the mountain passes before dawn; she reported a ski-resort developer for blasting a slope that should have been closed, and was the one who lost her job.',
            face: 'A lean woman of thirty-nine, olive skin weathered by sun on snow, short dark hair going grey at the temples, dark eyes that do not blink much; a runner\'s build, very still until she moves.',
            person: { face: { shape: 'oval', jaw: -0.25, chin: -0.1, cheekbones: 0.25, cheeks: 0.3, noseLength: -0.2, noseBridge: -0.15, noseWidth: 0.25, noseTip: 0.3, eyeSpacing: 0.3, eyeShape: 0.35, eyeSize: 0.25, lips: 0.35, mouthWidth: -0.2, mouthCorners: 0.3, brow: -0.25, browTilt: -0.2, eyes: 'brown', eyebrows: 'fine', ageLines: 0.45 },
                height: 0.98, tone: [0.9, 0.76, 0.62], hairStyle: 'short', hairColor: 0x2a2420, browColor: 0x2a2420, beard: 'none', stubble: 0, voice: 0.95,
                body: { age: 0.23, muscle: 0.6, weight: 0.3, race: [0.9, 0.05, 0.05] },
                wear: { top: 'field_parka', legs: 'cargo_olive', shoes: 'hikers_brown', glasses: 'shades_aviator' } },
            look: { skin: 0xc8a080, shirt: 0x4a5a3a, pants: 0x4a5232, hair: 0x2a2420, height: 0.98, width: 0.92, build: 0.96, belly: 1, female: true, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x5a3a22 },
            own: { name: 'Olive field parka, olive cargo trousers, brown hiking boots and aviator shades' },
            skills: { driving: 0.55, shooting: 0.95, stealth: 0.55, strength: 0.38 },
            money: 1800, car: { kind: 'suv', paint: 0x3a4a3a, finish: 'matte', rim: 'five', rimColor: 0x1c1c1c, tint: 0.3, tune: {} },
            kit: [['glock17', 2], ['r700', 2]], home: 2, haunt: 'gunshop', doing: 'outside the gun shop, cleaning a scope with the hem of her shirt',
        },
        {
            id: 'sea_bram', name: 'Ambrose Nakamura-Pell', short: 'Bram',
            story: 'Built the door badges and the camera systems for the glass office campuses by the lake as a contractor, then wrote a report on how easy they were to copy; the contract went to someone cheaper and he kept a drawer full of blank badges.',
            face: 'A slim man of twenty-nine, light golden-brown skin, black hair in a short messy fringe, round tortoiseshell glasses, a small silver ring in one ear; quiet, polite, always watching the doors.',
            person: { face: { shape: 'round', jaw: 0.2, chinWidth: 0.35, chin: -0.3, cheeks: 0.45, cheekbones: -0.2, noseWidth: 0.45, noseBridge: 0.3, noseLength: 0.3, lips: 0.5, mouthWidth: 0.35, eyeSize: 0.35, eyeLids: -0.2, eyeShape: -0.3, brow: 0.45, browTilt: -0.35, ears: -0.3, earsOut: -0.2, neck: -0.4, forehead: 0.25, eyebrows: 'soft', ageLines: 0.05 },
                height: 0.97, tone: [0.93, 0.8, 0.66], hairStyle: 'fringe', hairColor: 0x0e0c0a, browColor: 0x0e0c0a, beard: 'none', stubble: 0.1, voice: 1.06,
                body: { age: 0.08, muscle: 0.32, weight: 0.28, race: [0.45, 0.55, 0] },
                wear: { top: 'hood_grey', legs: 'chinos_navy', shoes: 'trainers_black', glasses: 'specs_tortoise', bag: 'pack_grey' } },
            look: { skin: 0xd0a884, shirt: 0x8a8d92, pants: 0x1c2c48, hair: 0x0e0c0a, height: 0.97, width: 0.9, build: 0.84, belly: 0.95, female: false, hairStyle: 1, sleeves: 1, shorts: false, shoes: 0x1a1a1a },
            own: { name: 'Grey hoodie, navy chinos, black trainers, a grey pack and tortoiseshell glasses' },
            skills: { driving: 0.5, shooting: 0.3, stealth: 0.96, strength: 0.28 },
            money: 1500, car: { kind: 'hatch', paint: 0x2a4a6a, finish: 'metallic', rim: 'five', rimColor: 0x1c1c1c, tint: 0.5, tune: {} },
            kit: [['knife', 0], ['lockpick', 0]], home: 1, haunt: 'hardware', doing: 'at the hardware shop, reading the backs of door-lock boxes',
        },
    ],
};
