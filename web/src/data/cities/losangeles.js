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
        n: { name: 'Cahuenga Pass', kind: 'woods', color: '#b0a060', landmark: 'the dry ridges' },
        e: { name: 'East Los Angeles', kind: 'suburb', color: '#b0a880', landmark: 'the long boulevards' },
        s: { name: 'South Los Angeles', kind: 'suburb', color: '#a89878', landmark: 'the bungalow streets' },
        w: { name: 'Fairfax', kind: 'suburb', color: '#a8b080', landmark: 'the basin running on to the sea' },
        rim: 'plain',
        // (the optional per-side rim: mountains to the north, the flat basin fading into haze on the other three)
        rims: { n: 'mountains', e: 'plain', s: 'plain', w: 'plain' },
    },
    waters: [
        { name: 'Los Angeles River', lat: 34.0501, lon: -118.2291 }, { name: 'Los Angeles River', lat: 34.0805, lon: -118.2271 }, { name: 'Los Angeles River', lat: 34.1000, lon: -118.2429 }, { name: 'Los Angeles River', lat: 34.1180, lon: -118.2690 },
        { name: 'Silver Lake Reservoir', lat: 34.0975, lon: -118.2625 }, { name: 'Echo Park Lake', lat: 34.0730, lon: -118.2605 }, { name: 'MacArthur Park Lake', lat: 34.0585, lon: -118.2775 }, { name: 'Hollywood Reservoir', lat: 34.1200, lon: -118.3310 },
    ],
    police: 'LAPD',
    // palms stay palms (the tall thin ones of the avenues); the wet-country trees become live oaks; dry golden ground
    biome: { trees: 'dry', ground: 'dry', beyond: 'mountains', haze: 0.5 },
    // dry and sunny: rain rare, hot winds from the desert in autumn, fire possible in the hills, no hurricanes, no snow
    weather: { climate: 'dry', tmeanYear: 19, tswing: 5, snow: false, hurricanes: false, rain: 0.15, hotWind: true, wildfire: true },
    // green street-name signs (blue in Downtown in life; one colour here), yellow taxis, black and white police cars
    colors: { sign: '#1a4f9a', taxi: '#f2c200', police: ['#101012', '#f4f4f4'] },
    // no airport lies inside the area: flights leave from heliports, the main one Downtown
    flights: [{ name: 'Downtown Heliport, Bunker Hill', lat: 34.0527, lon: -118.2520 }, { name: 'Hollywood Heliport', lat: 34.0985, lon: -118.3262 }],
    start: { lat: 34.1016, lon: -118.3267 },
    // the places people know (world/cities/losangeles/landmarks.js builds each at its real position)
    landmarks: [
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
        { id: 'la_stack', name: 'Four Level Interchange', lat: 34.06240, lon: -118.24894, build: 'stack' },
        { id: 'la_river', name: 'Los Angeles River channel', lat: 34.04900, lon: -118.22870, build: 'riverChannel' },
        { id: 'la_helipad', name: 'Downtown Heliport', lat: 34.05270, lon: -118.25200, build: 'heliport' },
    ],
    // the four people of Los Angeles (the shape of game/roster.js CAST; the game's order: a driver, a strong man, a
    // shot, a quiet hand; the first and third are women, the second and fourth men: the voices follow)
    cast: [
        {
            id: 'la_sol', name: 'Marisol Quintero', short: 'Sol',
            story: 'Twelve years of car work for the studios, rolling saloons down Bunker Hill for other people\'s close-ups, until a rig failed on a night shoot and the insurers wrote her off with the car.',
            face: 'A woman of thirty-four, tan skin, sun-streaked brown hair in a high ponytail, a small scar on the chin, crow\'s feet from squinting into low sun; wiry, medium height.',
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
            look: { skin: 0xe8b890, shirt: 0xf4f4f0, pants: 0x141418, hair: 0xb89050, height: 1.06, width: 0.92, build: 0.88, belly: 0.94, female: false, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x0c0c0c },
            own: { name: 'White valet shirt, black waistcoat and trousers' },
            voice: { pitch: 1.1, rate: 1.05, tone: 'bright, Midwestern, always auditioning' },
            skills: { driving: 0.6, shooting: 0.25, stealth: 0.95, strength: 0.3 },
            money: 400, car: { kind: 'hatch', paint: 0x4a6a8a, finish: 'gloss', rim: 'five', rimColor: 0x8a8e92, tint: 0.15, tune: {} },
            kit: [['knife', 0], ['lockpick', 0]], home: 1, haunt: 'hardware', doing: 'at the hardware shop, trying keys in a display lock',
        },
    ],
    // the ordinary people of the street (read through the city's people hook; see world/cities/losangeles/people.js
    // for the mix of looks by kind of district)
    people: {
        lines: {
            greet: ['Hey, how\'s it going.', 'What\'s up.', 'Morning. Gonna be a hot one.', 'Hey there.', 'Buenos dias.', 'Hey, love the look.', 'How you doing, man.', 'Annyeong. Nice day, huh.'],
            traffic: ['The 101 is a parking lot again.', 'Forty minutes to go four miles. Forty.', 'I took Fountain. Always take Fountain.', 'Somebody jackknifed on the 110, the whole of Downtown is backed up.', 'You can not turn left on Sunset. Nobody ever has.', 'It is two in the afternoon, why is there traffic?', 'I left at six to beat it. Everybody left at six.', 'The 5 to the 2 to the 134, and I still missed the call time.'],
            weather: ['Seventy-five and sunny. Again.', 'Santa Anas are blowing. My skin feels like paper.', 'You smell smoke? Something is burning up in the hills.', 'It rained once in March. People still talk about it.', 'This haze, you can not even see the mountains today.', 'June gloom. Give it till noon.', 'It is a dry heat, they said. It is an oven, I said.', 'Clear day. You can see the Sign from all the way down here.'],
            place: ['I am not a waiter. I am an actor who waits.', 'My agent says pilot season is coming back. She has said it for three years.', 'Best tacos in the city are off a truck on Sunset, do not let anyone tell you different.', 'They are shooting something on Spring Street, half of Downtown is coned off.', 'Rent went up again. Everybody is moving to Glassell Park.', 'You hiking Griffith this weekend? Go early, the lot fills up.', 'Dodgers are home tonight, stay off Sunset after five.', 'I saw a coyote on Beachwood this morning. Just walking, like it paid rent.', 'Is that guy somebody? He looks like somebody.', 'The river? It is concrete. But they are putting the frogs back.', 'Koreatown at two in the morning is the only honest place in this town.', 'I have a script. Everybody has a script.'],
        },
    },
    // two or three lines per radio host about this city (read through the city's radio hook)
    radio: {
        lines: [
            'Seventy-four at the Observatory, eighty-one in the basin, and the Sign is out of the haze for the first time this week.',
            'Sig alert on the southbound 101 at the Four Level: a ladder in the number two lane. Somebody come and get your ladder.',
            'Red flag warning for the hills tonight: the Santa Anas are up, so park facing out and keep the brush off the roof.',
            'First pitch at Chavez Ravine is ten past seven; the lots open at five and Sunset is already slow from Echo Park.',
            'If you are stuck on the 110 through Downtown, look left: that is the river. Yes, that. Yes, it is a river.',
            'Karaoke on 6th goes till four, the taco trucks on Sunset go till the last customer, and this one goes out to everyone driving home on Fountain.',
            'A hawk over Griffith Park, a helicopter over Hollywood, and not one cloud over any of it.',
            'Street closures on Hollywood Boulevard tonight for a premiere: the stars are in the pavement, the rest of us go round by Franklin.',
            'No rain in the forecast. There is never rain in the forecast. Wash the car anyway.',
        ],
    },
};
