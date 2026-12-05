// Los Angeles (round 21): Hollywood to Downtown. Everything the game needs to know about the city that is
// not in its map data (web/models/cities/losangeles.bin.gz, made from OpenStreetMap by web/tools/city/).
// docs/ADDING-A-CITY.md explains every field. Plain data: node.js reads it too. No imports.
//
// The area: La Brea Avenue in the west to the Los Angeles River and the edge of Boyle Heights in the east,
// the Convention Center in the south to the Hollywood Sign in the north (a box of about 11 km x 10.8 km, of
// which about 70 square km are built streets; the rest is Griffith Park and the hills). The beach (Santa
// Monica, Venice) is 15 km further west and is not in this area.

export default {
    id: 'losangeles',
    name: 'Los Angeles',
    state: 'California',
    ready: true,
    blurb: 'Hollywood to Downtown: the Sign and the Observatory on their hills, Silver Lake, Echo Park, Koreatown, the towers and the river.',
    area: { w: -118.346, e: -118.226, s: 34.041, n: 34.138 },
    // the ground's heights are heights above the local water (the river, the lakes), not above the sea: the basin is
    // 60 to 120 m up and the game's water is one level (web/tools/city/convert.mjs)
    heights: 'above-water',
    // footprints under 42 square metres (the back-yard garages and sheds behind nearly every house) are left out: about
    // 15,000 of 115,000, a quarter of a megabyte
    minBuilding: 42,
    // expressways are kept, on the ground (the 101, the 110, the 5, the 2 and their ramps)
    freeways: true,
    districts: [
        // Downtown
        { name: 'Financial District', lat: 34.0503, lon: -118.2565, kind: 'towers', color: '#3f6fb8', landmark: 'the round-topped tower', rise: 'high' },
        { name: 'Bunker Hill', lat: 34.0545, lon: -118.2505, kind: 'towers', color: '#5f86c4', landmark: 'the concert hall of curved steel', rise: 'high' },
        { name: 'Civic Center', lat: 34.0545, lon: -118.2432, kind: 'midtown', color: '#8a9ac8', landmark: "City Hall's white tower", rise: 'mid' },
        { name: 'Historic Core', lat: 34.0468, lon: -118.2508, kind: 'midtown', color: '#b08a60', landmark: 'the Broadway picture palaces', rise: 'mid' },
        { name: 'South Park', lat: 34.0432, lon: -118.2625, kind: 'towers', color: '#4a7fc0', landmark: 'the arena', rise: 'high' },
        { name: 'Fashion District', lat: 34.0428, lon: -118.2535, kind: 'old', color: '#c86f9c', landmark: 'Santee Alley', rise: 'low' },
        { name: 'Toy District', lat: 34.0452, lon: -118.2445, kind: 'industry', color: '#8e6a52', landmark: 'the wholesale rows', rise: 'low' },
        { name: 'Little Tokyo', lat: 34.0500, lon: -118.2400, kind: 'old', color: '#d4605a', landmark: 'the Japanese Village Plaza', rise: 'low' },
        { name: 'Arts District', lat: 34.0440, lon: -118.2345, kind: 'foundry', color: '#86705e', landmark: 'the painted warehouses' },
        { name: 'El Pueblo', lat: 34.0572, lon: -118.2378, kind: 'civic', color: '#c8805a', landmark: 'Union Station' },
        { name: 'Chinatown', lat: 34.0640, lon: -118.2378, kind: 'old', color: '#d8704a', landmark: 'the Central Plaza gate', rise: 'low' },
        { name: 'Boyle Heights', lat: 34.0470, lon: -118.2268, kind: 'blocks', color: '#b89a6a', landmark: 'Mariachi Plaza', more: [[34.0560, -118.2268]], rise: 'low' },
        { name: 'Lincoln Heights', lat: 34.0700, lon: -118.2270, kind: 'blocks', color: '#a8a060', landmark: 'the old brewery', rise: 'low' },
        // west of Downtown
        { name: 'Westlake', lat: 34.0590, lon: -118.2760, kind: 'blocks', color: '#a8906a', landmark: 'MacArthur Park', more: [[34.0560, -118.2660]] },
        { name: 'Pico-Union', lat: 34.0455, lon: -118.2830, kind: 'blocks', color: '#b0705a', landmark: 'the bakeries on Pico', rise: 'low' },
        { name: 'Historic Filipinotown', lat: 34.0715, lon: -118.2720, kind: 'blocks', color: '#98b078', landmark: 'the Temple Street murals', rise: 'low' },
        { name: 'Koreatown', lat: 34.0610, lon: -118.3000, kind: 'midtown', color: '#c8508c', landmark: 'the neon of 6th Street', more: [[34.0625, -118.3090], [34.0560, -118.2930]], rise: 'mid' },
        { name: 'Harvard Heights', lat: 34.0465, lon: -118.3040, kind: 'villas', color: '#9cc083', landmark: 'the Craftsman porches' },
        { name: 'Arlington Heights', lat: 34.0440, lon: -118.3220, kind: 'blocks', color: '#a09070', landmark: 'the Washington Boulevard shops', more: [[34.0440, -118.3400]], rise: 'low' },
        { name: 'Mid-Wilshire', lat: 34.0605, lon: -118.3390, kind: 'midtown', color: '#9a7fb8', landmark: 'the Wilshire office blocks', more: [[34.0540, -118.3370]], rise: 'mid' },
        { name: 'Windsor Square', lat: 34.0680, lon: -118.3200, kind: 'villas', color: '#8fc0a0', landmark: 'the wide lawns' },
        { name: 'Hancock Park', lat: 34.0720, lon: -118.3360, kind: 'villas', color: '#80c890', landmark: 'the mansions behind hedges' },
        { name: 'Larchmont', lat: 34.0790, lon: -118.3235, kind: 'old', color: '#c89a70', landmark: 'the village street', rise: 'low' },
        // Hollywood
        { name: 'Melrose', lat: 34.0838, lon: -118.3380, kind: 'old', color: '#d07a9a', landmark: 'the vintage shops', rise: 'low' },
        { name: 'Studio District', lat: 34.0858, lon: -118.3190, kind: 'industry', color: '#7c8a96', landmark: 'the sound stages', rise: 'low' },
        { name: 'Hollywood', lat: 34.1010, lon: -118.3330, kind: 'deco', color: '#e0b040', landmark: 'the stars in the pavement', more: [[34.1010, -118.3200], [34.0965, -118.3420], [34.0950, -118.3270]], rise: 'mid', dense: true },
        { name: 'Thai Town', lat: 34.1015, lon: -118.3050, kind: 'old', color: '#d4905a', landmark: 'the night noodle shops', rise: 'low' },
        { name: 'East Hollywood', lat: 34.0900, lon: -118.2960, kind: 'blocks', color: '#b0a070', landmark: 'the city college', more: [[34.0810, -118.2900]], rise: 'low' },
        { name: 'Hollywood Hills', lat: 34.1130, lon: -118.3370, kind: 'villas', color: '#b8c070', landmark: 'the houses on stilts', more: [[34.1210, -118.3420], [34.1290, -118.3400]] },
        { name: 'Beachwood Canyon', lat: 34.1190, lon: -118.3215, kind: 'villas', color: '#a8b868', landmark: 'the road up to the Sign' },
        { name: 'Mount Lee', lat: 34.1335, lon: -118.3215, kind: 'civic', color: '#c8b060', landmark: 'the Hollywood Sign', more: [[34.1340, -118.3080]] },
        // the east side
        { name: 'Griffith Park', lat: 34.1230, lon: -118.2950, kind: 'civic', color: '#b4a85a', landmark: 'the Observatory', more: [[34.1320, -118.2850], [34.1250, -118.2760], [34.1180, -118.3010]] },
        { name: 'Los Feliz', lat: 34.1070, lon: -118.2880, kind: 'villas', color: '#98c088', landmark: 'the old film-star houses', more: [[34.1090, -118.2760]] },
        { name: 'Silver Lake', lat: 34.0900, lon: -118.2740, kind: 'villas', color: '#78b4c0', landmark: 'the reservoir', more: [[34.0985, -118.2650], [34.0850, -118.2680]], dense: false },
        { name: 'Echo Park', lat: 34.0775, lon: -118.2600, kind: 'old', color: '#c0855f', landmark: 'the lake with the lotus beds', more: [[34.0700, -118.2560]], rise: 'low' },
        { name: 'Elysian Park', lat: 34.0790, lon: -118.2420, kind: 'civic', color: '#8fb878', landmark: 'Dodger Stadium', more: [[34.0850, -118.2480]] },
        { name: 'Elysian Valley', lat: 34.0965, lon: -118.2440, kind: 'industry', color: '#8a8070', landmark: 'the workshops along the river', more: [[34.1050, -118.2545]], rise: 'low' },
        { name: 'Atwater Village', lat: 34.1170, lon: -118.2600, kind: 'blocks', color: '#b8a878', landmark: 'the bridle path', more: [[34.1270, -118.2660]], rise: 'low' },
        { name: 'Glassell Park', lat: 34.1130, lon: -118.2340, kind: 'blocks', color: '#a8986a', landmark: 'the rail yard', more: [[34.0980, -118.2290]], rise: 'low' },
        { name: 'Glendale', lat: 34.1330, lon: -118.2520, kind: 'blocks', color: '#98a8c0', landmark: 'the Brand Boulevard shops', more: [[34.1310, -118.2350]], rise: 'low' },
    ],
    // round the real area: the basin runs on east, south and west as plain low city; the hills go on north
    belt: {
        depth: 1800,
        n: { name: 'Cahuenga Pass', kind: 'woods', color: '#b0a060', landmark: 'the dry ridges', rim: 'mountains' },
        e: { name: 'East Los Angeles', kind: 'suburb', color: '#b0a880', landmark: 'the long boulevards' },
        // (round 23) the south side is deeper and holds the airport, brought near at 1:1 (`airport` below), with Westchester,
        // Inglewood and El Segundo round it
        s: {
            name: 'South Los Angeles', kind: 'suburb', color: '#a89878', landmark: 'the bungalow streets',
            depth: 3500,
            parts: [
                { name: 'Westchester', kind: 'suburb', color: '#b0a880', landmark: 'the streets under the approach', at: [0.14, 0.03] },
                { name: 'Los Angeles International Airport', kind: 'airport', color: '#d4c6a0', landmark: 'the runways by the sea', at: [0.332, 0.45] },
                { name: 'Inglewood', kind: 'suburb', color: '#b4a47c', landmark: 'the stadium lots', at: [0.6, 0.3] },
                { name: 'South Los Angeles', kind: 'suburb', color: '#a89878', landmark: 'the bungalow streets', at: [0.86, 0.3] },
                { name: 'El Segundo', kind: 'industry', color: '#8a8070', landmark: 'the refinery and the hangars', at: [0.12, 0.92] },
            ],
        },
        w: { name: 'Fairfax', kind: 'suburb', color: '#a8b080', landmark: 'the basin running on to the sea',
            // (round 23) the coast: the real beach is 15 km further west than this map reaches, so the game lays one of its
            // own in the west belt, 1,150 m beyond La Brea: sand 120 m deep, the sea beyond to the world's edge, from a
            // little south of the Hollywood Hills (0.36 of the way down the map) to the map's south edge (0.93); the shore
            // bends out to sea past both ends. The 200 m of shore is the beach's own (world/cities/losangeles/beach.js):
            // no belt street or lot there. (shared code: world/miami/region.js applyCity)
            coast: { out: 1150, from: 0.36, to: 0.93, beach: 120, top: 3.2, keep: 200 },
            parts: [
                { name: 'Fairfax', kind: 'suburb', color: '#a8b080', landmark: 'the basin running on to the sea', at: [0.3, 0.3] },
                { name: 'Mid-City', kind: 'suburb', color: '#b0a878', landmark: 'the long streets down to the coast', at: [0.88, 0.28] },
                // (midtown: the shore's own cells are left to the beach's builder; a 'deco' district would lay the Miami land's
                // beach on them as well)
                { name: 'Sunset Shores', kind: 'midtown', color: '#e8c87a', landmark: 'the beach, the boardwalk and Starlight Pier', at: [0.55, 0.62] },
            ],
        },
        // mountains to the north (the side's own rim, above); the flat basin fading into haze on the other three
        rim: 'plain',
    },
    waters: [
        { name: 'Los Angeles River', lat: 34.0501, lon: -118.2291 }, { name: 'Los Angeles River', lat: 34.0805, lon: -118.2271 }, { name: 'Los Angeles River', lat: 34.1000, lon: -118.2429 }, { name: 'Los Angeles River', lat: 34.1180, lon: -118.2690 },
        { name: 'Silver Lake Reservoir', lat: 34.0975, lon: -118.2625 }, { name: 'Echo Park Lake', lat: 34.0730, lon: -118.2605 }, { name: 'MacArthur Park Lake', lat: 34.0585, lon: -118.2775 }, { name: 'Hollywood Reservoir', lat: 34.1200, lon: -118.3310 },
    ],
    police: 'LAPD',
    // palms stay palms (the tall thin ones of the avenues); the wet-country trees become live oaks; dry golden ground
    biome: {
        trees: 'dry', ground: 'dry', beyond: 'mountains',
        // tall thin palms stay; pines become Italian cypress, the wet-country trees live oak
        treeMap: { MANGROVE: 'LIVEOAK', BALDCYPRESS: 'LIVEOAK', SABAL: 'PALM', PINE: 'CYPRESS' },
        // the ground by kind of district: golden dry grass on the parks' hills and in the belt, pale lawns and dust in town
        groundColors: {
            civic: [186, 164, 100], woods: [178, 156, 96], villas: [160, 156, 100], suburb: [156, 150, 106],
            blocks: [150, 144, 124], old: [152, 142, 122], industry: [140, 126, 100], foundry: [138, 124, 98], deco: [160, 152, 130],
        },
        // (kinds of ground: the scrub of the map's woods is chaparral, not forest floor)
        grounds: { forest: [164, 150, 92], dirt: [150, 128, 96] },
        // the hills stay golden to their tops: bare rock only on the highest ridges
        scree: [330, 480],
    },
    // dry and sunny: rain rare, hot winds from the desert in autumn, fire possible in the hills, no hurricanes, no snow
    weather: { climate: 'dry', tmeanYear: 19, tswing: 5, snow: false, hurricanes: false, tornado: false, rain: 0.3, hotWind: true, wildfire: true, quake: true },      // (round 22: quake: earthquakes are likelier here, game/disasters)
    // (round 22) the city at night (render/citynight.js; the fields are described in data/cities/newyork.js)
    night: {
        glows: [
            // (round 23: the letters themselves are lit, world/cities/losangeles/runtime.js; only a soft glow of the
            // floodlights on the hillside round them is left here, the wash that read as a white bar is gone)
            { at: 'la_sign', off: [0, 7, 8], w: 150, h: 30, color: '#ffeccc', k: 0.05 },
            { at: 'la_cityhall', off: [0, 118, 0], w: 42, h: 64, color: '#fff0d0', k: 1.0 },
            { at: 'la_tower', off: [0, 300, 0], w: 50, h: 44, color: '#e2f0ff', k: 1.15 },
            { at: 'la_sail', off: [0, 322, 0], w: 40, h: 74, color: '#9fd0ff', k: 1.05 },
            { at: 'la_capitol', off: [0, 58, 0], w: 12, h: 12, color: '#ff4a38', k: 1.3 },
            { at: 'la_observatory', off: [0, 13, 0], w: 96, h: 30, color: '#fff0d8', k: 0.7, mode: 'wash' },
            { at: 'la_stadium', off: [0, 46, 0], w: 330, h: 120, color: '#eef4ff', k: 0.3, until: 0.5 },
        ],
        screens: [
            { at: 'la_chinese', off: [0, 7, 16], reach: 36, colors: ['#ff3a2a', '#ffc040', '#ff6a30'], pace: 3.2 },
            { at: 'la_pantages', off: [0, 7, 14], reach: 36, colors: ['#ffd060', '#ff5aa0', '#fff0c0'], pace: 2.6 },
            { at: 'la_egyptian', off: [0, 7, 16], reach: 34, colors: ['#ffb040', '#40c0ff', '#fff0c0'], pace: 3.6 },
            { at: 'la_boulevard', off: [0, 9, 0], reach: 40, colors: ['#ff40a0', '#40e0ff', '#ffd040', '#ff5030'], pace: 2.4 },
        ],
        windows: { tall: [1.2, 0.72, 0.36], low: [0.62, 0.6, 0.3], nightlife: 0.6 },
    },
    // green street-name signs (blue in Downtown in life; one colour here), yellow taxis, black and white police cars
    colors: { sign: '#1a4f9a', taxi: '#f2c200', police: ['#101012', '#f4f4f4'] },
    // no airport lies inside the area: flights leave from heliports, the main one Downtown
    // (round 23) flights leave from the airport (`airport` below: its terminal's kerb is the first flight point) and the heliports
    flights: [{ name: 'Los Angeles International Airport', lat: 34.0365, lon: -118.3127 }, { name: 'Downtown Heliport, Bunker Hill', lat: 34.0527, lon: -118.2520 }, { name: 'Hollywood Heliport', lat: 34.0985, lon: -118.3262 }],
    // (round 23) the airport: built from the map's own runways, taxiways, aprons and terminals (data/cities/airports/losangeles.js,
    // web/tools/city/airport.mjs) by world/cities/airport/. It lies 15 km south-west of the area in life; here it is brought near, at
    // 1:1 and with its real orientation, into the south belt: `at` is where its reference point stands. docs/ADDING-A-CITY.md 3.6
    airport: { data: 'losangeles', name: 'Los Angeles International Airport', sign: 'LAX', at: { lat: 34.0247, lon: -118.3127 }, district: 'Los Angeles International Airport', hubLandmark: true },
    start: { lat: 34.1016, lon: -118.3267 },
    // the places people know (world/cities/losangeles/landmarks.js builds each at its real position)
    landmarks: [
        // (round 23) the airport (world/cities/airport/ builds it from `airport` below; the hook stands at its landside)
        { id: 'la_airport', name: 'Los Angeles International Airport', lat: 34.0365, lon: -118.3127, build: 'airport', onRoad: true },
        { id: 'la_sign', name: 'Hollywood Sign', lat: 34.13410, lon: -118.32165, build: 'hollywoodSign' },
        { id: 'la_observatory', name: 'Griffith Observatory', lat: 34.11825, lon: -118.30036, build: 'observatory' },
        { id: 'la_tower', name: 'U.S. Bank Tower', lat: 34.05106, lon: -118.25444, build: 'crownTower' },
        { id: 'la_sail', name: 'Wilshire Grand Center', lat: 34.05001, lon: -118.26021, build: 'sailTower' },
        { id: 'la_cityhall', name: 'Los Angeles City Hall', lat: 34.05371, lon: -118.24276, build: 'cityHall' },
        { id: 'la_concert', name: 'Walt Disney Concert Hall', lat: 34.05540, lon: -118.24990, build: 'concertHall' },
        { id: 'la_capitol', name: 'Capitol Records Tower', lat: 34.10316, lon: -118.32626, build: 'recordTower' },
        { id: 'la_boulevard', name: 'Hollywood Boulevard', lat: 34.10165, lon: -118.33350, build: 'boulevard' },
        { id: 'la_chinese', name: 'Chinese Theatre', lat: 34.10154, lon: -118.34100, build: 'chineseTheatre' },
        { id: 'la_egyptian', name: 'Egyptian Theatre', lat: 34.10120, lon: -118.33660, build: 'egyptianTheatre', yaw: 3.14159 },
        { id: 'la_pantages', name: 'Pantages Theatre', lat: 34.10198, lon: -118.32578, build: 'pantages' },
        { id: 'la_stadium', name: 'Dodger Stadium', lat: 34.07334, lon: -118.24033, build: 'stadium', yaw: -0.454 },
        { id: 'la_union', name: 'Union Station', lat: 34.05600, lon: -118.23640, build: 'unionStation', yaw: -1.746 },
        // (round 22: the Four Level Interchange is now the map's own roads, each level a road that can be driven: the
        // scenery that stood for its upper levels is no longer built; its builder, `stack`, stays in world/cities/losangeles/landmarks.js)
        { id: 'la_river', name: 'Los Angeles River channel', lat: 34.04900, lon: -118.22870, build: 'riverChannel' },
        { id: 'la_helipad', name: 'Downtown Heliport', lat: 34.05270, lon: -118.25200, build: 'heliport' },
        // (round 23) the beach on the game's own coast in the west belt (belt.w.coast): only the latitude counts, the pier's
        // root stands on the shore level with it (world/cities/losangeles/beach.js). An original beach and pier.
        { id: 'la_beach', name: 'Sunset Shores and Starlight Pier', lat: 34.0870, lon: -118.3585, build: 'beach' },
    ],
    // the four people of Los Angeles (the shape of game/roster.js CAST; the game's order: a driver, a strong man, a
    // shot, a quiet hand; the first and third are women, the second and fourth men: the voices follow)
    cast: [
        {
            id: 'la_sol', name: 'Marisol Quintero', short: 'Sol',
            story: 'Twelve years of car work for the studios, rolling saloons down Bunker Hill for other people\'s close-ups, until a rig failed on a night shoot and the insurers wrote her off with the car.',
            face: 'A woman of thirty-four, tan skin, sun-streaked brown hair in a high ponytail, a small scar on the chin, crow\'s feet from squinting into low sun; wiry, medium height.',
            // (round 22: the person they are, as the other cities' four: game/citycast.js makes the place's figure over)
            person: { height: 0.965, body: { age: 0.17, muscle: 0.68, weight: 0.38, race: [0.68, 0.07, 0.25] }, tone: [0.84, 0.67, 0.5], hairStyle: 'ponytail', hairColor: 0x5a3a20, browColor: 0x3a2414, brow: 1, beard: 'none', stubble: 0, scar: true, voice: 1.12,
                wear: { top: 'tee_white', legs: 'jeans_blue', shoes: 'canvas_red' },
                face: { shape: 'diamond', jaw: 0.15, chin: 0.4, cheekbones: 0.55, cheeks: -0.35, noseBridge: 0.3, noseLength: 0.15, noseWidth: -0.1, eyeShape: 0.15, eyeSize: -0.15, eyeLids: 0.3, lips: 0.05, mouthWidth: 0.35, brow: 0.2, scar: 'chin', eyebrows: 'soft', ageLines: 0.5, freckles: 0.15 } },
            look: { skin: 0xc08a5c, shirt: 0xe8e2d0, pants: 0x2a3550, hair: 0x5a3a20, height: 1.0, width: 0.96, build: 1.05, belly: 0.96, female: true, hairStyle: 1, sleeves: 0, shorts: false, shoes: 0x8a2a20 },
            own: { name: 'Cream racing tee and faded jeans' },
            voice: { pitch: 1.04, rate: 1.08, tone: 'dry, quick, a Valley drawl' },
            skills: { driving: 0.9, shooting: 0.3, stealth: 0.4, strength: 0.35 },
            money: 700, car: { kind: 'muscle', paint: 0xd8601a, finish: 'matte', rim: 'five', rimColor: 0x1c1c1c, tint: 0.3, tune: {} },
            kit: [['glock17', 2]], home: 0, haunt: 'taxi', doing: 'by the taxi rank, timing the lights down the boulevard',
        },
        {
            id: 'la_oso', name: 'Hector Villalobos', short: 'Oso',
            story: 'Built lowriders in his uncle\'s yard off Whittier Boulevard since he was fourteen; the shop went when the block was sold, and the candy-red saloon is all that came with him.',
            face: 'A heavy man of forty-six, brown skin, shaved head, a thick black moustache going grey, forearms inked from wrist to elbow; very broad, not tall.',
            // (round 22: the person they are, as the other cities' four: game/citycast.js makes the place's figure over)
            person: { height: 1.0, body: { age: 0.36, muscle: 0.8, weight: 0.86, race: [0.56, 0.16, 0.28] }, tone: [0.8, 0.63, 0.48], hairStyle: 'bald', hairColor: 0x2a2624, browColor: 0x1a1612, brow: 0, beard: 'moustache', stubble: 0.5, scar: false, tattoo: true, voice: 0.8,
                wear: { top: 'tee_black', legs: 'work_tan', shoes: 'boots_black' },
                face: { shape: 'round', fat: 0.7, cheeks: 0.6, jaw: 0.35, chinWidth: 0.5, doubleChin: 0.5, noseWidth: 0.45, noseSize: 0.35, noseTip: -0.2, lips: 0.3, eyeSize: -0.35, eyeSpacing: 0.2, brow: 0.3, ears: 0.2, neck: 0.85, eyebrows: 'heavy', ageLines: 0.45 } },
            look: { skin: 0x9a6844, shirt: 0x24262c, pants: 0x8a7a5a, hair: 0x14100c, height: 1.02, width: 1.16, build: 1.34, belly: 1.2, female: false, hairStyle: 2, sleeves: 0, shorts: false, shoes: 0x1a1a1a },
            own: { name: 'Black work shirt and pressed khakis' },
            voice: { pitch: 0.82, rate: 0.9, tone: 'slow, warm, East LA' },
            skills: { driving: 0.5, shooting: 0.3, stealth: 0.2, strength: 0.95 },
            money: 1000, car: { kind: 'saloon', paint: 0x8a0e1a, finish: 'metallic', rim: 'five', rimColor: 0xd8c070, tint: 0.2, tune: {} },
            kit: [['crowbar', 0], ['bat', 0]], home: 3, haunt: 'chop', doing: 'outside the breakers, pricing a set of wire wheels',
        },
        {
            id: 'la_june', name: 'Eunji Bak', short: 'June',
            story: 'Shot air pistol for a national squad at nineteen, then came over and has run a karaoke bar on 6th Street for twenty years; the landlord tripled the rent and she has stopped being polite about it.',
            face: 'A woman of fifty-one, light skin, black hair with one grey streak cut in a sharp bob, reading glasses pushed up, very steady hands; small, straight-backed.',
            // (round 22: the person they are, as the other cities' four: game/citycast.js makes the place's figure over)
            person: { height: 0.93, body: { age: 0.42, muscle: 0.38, weight: 0.42, race: [0.1, 0.9, 0] }, tone: [0.99, 0.9, 0.79], hairStyle: 'bob', hairColor: 0x121214, browColor: 0x121214, brow: 1, beard: 'none', stubble: 0, scar: false, voice: 1.03,
                wear: { top: 'stripe_burgundy', legs: 'trousers_black', shoes: 'loafers_black', glasses: 'specs_plain' },
                face: { shape: 'heart', cheekbones: 0.45, jaw: -0.25, chinWidth: -0.35, chin: 0.05, noseBridge: -0.5, noseLength: -0.1, noseWidth: 0.15, noseSize: -0.35, eyeShape: 0.4, eyeLids: 0.6, eyeBags: 0.35, lips: -0.15, mouthWidth: -0.2, mouthCorners: -0.2, brow: 0, forehead: 0.25, eyebrows: 'fine', ageLines: 0.6 } },
            look: { skin: 0xe6c8a4, shirt: 0x7a1e3a, pants: 0x16161a, hair: 0x121214, height: 0.95, width: 0.94, build: 0.92, belly: 1.04, female: true, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x101010 },
            own: { name: 'Wine silk blouse and black slacks' },
            voice: { pitch: 0.96, rate: 0.94, tone: 'level, exact, amused' },
            skills: { driving: 0.45, shooting: 0.95, stealth: 0.5, strength: 0.2 },
            money: 2600, car: { kind: 'suv', paint: 0xe8e8ea, finish: 'metallic', rim: 'five', rimColor: 0x2a2a2a, tint: 0.5, tune: {} },
            kit: [['glock17', 2], ['r700', 2]], home: 2, haunt: 'gunshop', doing: 'outside the gun shop, reading the range board',
        },
        {
            id: 'la_cal', name: 'Caleb Ashworth', short: 'Cal',
            story: 'Came out from Ohio to act, has played "Burglar No. 2" in three pilots nobody bought, and parks other people\'s supercars outside the clubs on Cahuenga; every key in Hollywood has been through his hands.',
            face: 'A man of twenty-seven, fair skin with a valet\'s tan line at the collar, floppy sandy hair, a wide easy smile he can switch off; tall and slim.',
            // (round 22: the person they are, as the other cities' four: game/citycast.js makes the place's figure over)
            person: { height: 1.045, body: { age: 0.05, muscle: 0.42, weight: 0.3, race: [0.95, 0, 0.05] }, tone: [1.0, 0.9, 0.82], hairStyle: 'fringe', hairColor: 0xb89050, browColor: 0x8a6a3a, brow: 1, beard: 'none', stubble: 0.1, scar: false, voice: 1.0,
                wear: { top: 'shirt_white', legs: 'trousers_black', shoes: 'oxfords_black' },
                face: { shape: 'long', jaw: 0.2, chin: 0.5, cleft: 0.5, cheekbones: 0.3, cheeks: -0.25, noseLength: 0.45, noseBridge: 0.15, noseWidth: -0.35, noseTip: 0.15, eyeSize: 0.15, eyeSpacing: -0.2, lips: -0.1, mouthWidth: 0.7, mouthCorners: 0.45, brow: -0.15, ears: 0.2, neck: -0.2, eyes: 'blue', eyebrows: 'soft', ageLines: 0.05, freckles: 0.1 } },
            look: { skin: 0xe8b890, shirt: 0xf4f4f0, pants: 0x141418, hair: 0xb89050, height: 1.06, width: 0.92, build: 0.88, belly: 0.94, female: false, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x0c0c0c },
            own: { name: 'White valet shirt, black waistcoat and trousers' },
            voice: { pitch: 1.1, rate: 1.05, tone: 'bright, Midwestern, always auditioning' },
            skills: { driving: 0.6, shooting: 0.25, stealth: 0.95, strength: 0.3 },
            money: 400, car: { kind: 'hatch', paint: 0x4a6a8a, finish: 'gloss', rim: 'five', rimColor: 0x8a8e92, tint: 0.15, tune: {} },
            kit: [['knife', 0], ['lockpick', 0]], home: 1, haunt: 'hardware', doing: 'at the hardware shop, trying keys in a display lock',
        },
    ],
    // the ordinary people of the street (who walks where, what they wear, what they say) and the radio hosts' lines about
    // the city are in web/src/world/cities/losangeles/people.js
};
