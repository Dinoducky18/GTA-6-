// Las Vegas (round 21): the Strip and what touches it, from the welcome sign in the south to the tall
// observation tower in the north, the freeway on its west side and the airport's terminals at its
// south-east corner. Everything the game needs to know about the city that is not in its map data
// (web/models/cities/lasvegas.bin.gz, made from OpenStreetMap by web/tools/city/).
// docs/ADDING-A-CITY.md explains every field. Plain data: node.js reads it too. No imports.

export default {
    id: 'lasvegas',
    name: 'Las Vegas',
    state: 'Nevada',
    ready: true,
    // the least its real area must be, in square km (the shared plan test; the owner chose a small map for this city)
    minArea: 25,
    blurb: 'The Strip from the welcome sign to the tall tower, the freeway, Paradise and the airport, with open desert all round.',
    // the real area: about 4.1 km x 7.8 km (the smallest map of the game, as the owner chose)
    area: { w: -115.190, e: -115.1445, s: 36.080, n: 36.150 },
    // the freeway (Interstate 15) and its ramps are kept, as highways on the ground
    freeways: true,
    districts: [
        // the Strip, south to north
        { name: 'South Strip', lat: 36.0935, lon: -115.1745, kind: 'deco', color: '#e0a03c', landmark: 'the pyramid and the castle', more: [[36.0990, -115.1740], [36.0885, -115.1745]], rise: 'mid', dense: true },
        { name: 'Tropicana Corner', lat: 36.1020, lon: -115.1705, kind: 'towers', color: '#d4605a', landmark: 'the little skyline and its coaster', more: [[36.1030, -115.1760]], rise: 'mid' },
        { name: 'CityCenter', lat: 36.1075, lon: -115.1755, kind: 'towers', color: '#4a7fc0', landmark: 'the glass towers', more: [[36.1095, -115.1715]], rise: 'high' },
        { name: 'Center Strip', lat: 36.1140, lon: -115.1735, kind: 'towers', color: '#c86f9c', landmark: 'the fountains, the iron tower and the Roman palace', more: [[36.1165, -115.1745], [36.1125, -115.1705]], rise: 'mid' },
        { name: 'The Promenade', lat: 36.1178, lon: -115.1690, kind: 'midtown', color: '#b06fd0', landmark: 'the big wheel', rise: 'mid' },
        { name: 'Volcano Row', lat: 36.1220, lon: -115.1725, kind: 'deco', color: '#e07848', landmark: 'the volcano and the canal', more: [[36.1215, -115.1690], [36.1250, -115.1720]], rise: 'mid', dense: true },
        { name: 'Sphere District', lat: 36.1205, lon: -115.1625, kind: 'civic', color: '#6f8fe0', landmark: 'the giant sphere of screens', rise: 'low' },
        { name: 'North Strip', lat: 36.1290, lon: -115.1670, kind: 'towers', color: '#c8a050', landmark: 'the bronze towers and the mall', more: [[36.1345, -115.1665], [36.1380, -115.1640]], rise: 'mid' },
        { name: 'Convention Center', lat: 36.1310, lon: -115.1535, kind: 'civic', color: '#78a8b8', landmark: 'the exhibition halls', more: [[36.1355, -115.1540]], rise: 'low' },
        { name: 'Sahara Corner', lat: 36.1415, lon: -115.1580, kind: 'midtown', color: '#d09058', landmark: 'the old casino corner', rise: 'mid' },
        { name: 'Gateway', lat: 36.1465, lon: -115.1570, kind: 'old', color: '#b0705a', landmark: 'the tall tower, the chapels and the pawn shops', more: [[36.1480, -115.1530]], rise: 'low' },
        // east of the Strip
        { name: 'Paradise', lat: 36.1095, lon: -115.1600, kind: 'blocks', color: '#a8906a', landmark: 'the apartment courts', more: [[36.1030, -115.1620], [36.1150, -115.1640]], rise: 'low' },
        { name: 'Hughes Center', lat: 36.1150, lon: -115.1555, kind: 'midtown', color: '#7a8fc0', landmark: 'the office park', more: [[36.1085, -115.1535]], rise: 'mid' },
        { name: 'Winchester', lat: 36.1255, lon: -115.1560, kind: 'villas', color: '#98b078', landmark: 'the low houses behind the Strip', more: [[36.1400, -115.1520]], rise: 'house' },
        { name: 'Airport', lat: 36.0860, lon: -115.1560, kind: 'port', color: '#8e98a4', landmark: 'the terminals and the runways', more: [[36.0900, -115.1640], [36.0940, -115.1540], [36.0830, -115.1650]], rise: 'flat' },
        { name: 'Welcome Sign', lat: 36.0825, lon: -115.1740, kind: 'old', color: '#e8c040', landmark: 'the welcome sign and the little chapel', rise: 'flat' },
        // west of the freeway
        { name: 'Stadium District', lat: 36.0905, lon: -115.1840, kind: 'civic', color: '#707890', landmark: 'the black stadium', more: [[36.0850, -115.1840]], rise: 'flat' },
        { name: 'Dean Martin Drive', lat: 36.1010, lon: -115.1840, kind: 'industry', color: '#8e6a52', landmark: 'the warehouses by the freeway', more: [[36.1080, -115.1830]], rise: 'flat' },
        { name: 'Rio District', lat: 36.1165, lon: -115.1870, kind: 'midtown', color: '#a05ac0', landmark: 'the purple hotel across the freeway', more: [[36.1140, -115.1830]], rise: 'mid' },
        { name: 'Chinatown', lat: 36.1262, lon: -115.1870, kind: 'old', color: '#d4484a', landmark: 'Spring Mountain Road', more: [[36.1240, -115.1820]], rise: 'flat' },
        { name: 'Industrial Road', lat: 36.1330, lon: -115.1780, kind: 'foundry', color: '#86705e', landmark: 'the workshops and the sign yards', more: [[36.1290, -115.1790], [36.1400, -115.1720]], rise: 'flat' },
        { name: 'Rancho Oakey', lat: 36.1450, lon: -115.1800, kind: 'villas', color: '#a8b880', landmark: 'the ranch houses', more: [[36.1400, -115.1860], [36.1470, -115.1700]], rise: 'house' },
    ],
    // round the real area: desert on every side, with a few highways that run out and loop back; the
    // belt ends in bare mountains all round
    belt: {
        depth: 1900,
        n: { name: 'North Desert', kind: 'forest', color: '#c8a878', landmark: 'the open desert', county: 2, desert: true },
        e: { name: 'East Desert', kind: 'forest', color: '#c4a070', landmark: 'the open desert', county: 2, desert: true },
        s: { name: 'South Desert', kind: 'forest', color: '#cca870', landmark: 'the open desert', county: 2, desert: true },
        w: { name: 'Red Rock Desert', kind: 'forest', color: '#c89868', landmark: 'the open desert', county: 2, desert: true },
        rim: 'mountains',
    },
    waters: [{ name: 'the fountain lake', lat: 36.1131, lon: -115.1739 }],
    police: 'Las Vegas Metropolitan Police',
    // trees and ground: desert. Palms where they are planted, the rest cactus and Joshua trees (the city's own module)
    biome: { trees: 'desert', ground: 'desert', beyond: 'mountains', treeMap: { BROAD: 'CACTUS', PINE: 'CACTUS', CYPRESS: 'CYPRESS', MANGROVE: 'CACTUS', BALDCYPRESS: 'CACTUS', LIVEOAK: 'PALM', SABAL: 'PALM' } },
    // very hot and dry; dust storms; a rare cloudburst with flash floods; no hurricanes, no snow
    weather: { climate: 'desert', tmeanYear: 23, tswing: 11, snow: false, hurricanes: false, dust: true, cloudburst: true },
    // (round 22) the city at night (render/citynight.js; the fields are described in data/cities/newyork.js). The Strip's
    // sign towers light the street by rule (their neon lights are big ones); the resorts stay lit all night
    night: {
        glows: [
            { at: 'lv_pyramid', off: [0, 108, 0], w: 64, h: 64, color: '#e8eeff', k: 1.7 },
            { at: 'lv_tower', off: [0, 300, 0], w: 54, h: 80, color: '#ff5a8a', k: 1.2 },
            { at: 'lv_sphere', off: [0, 50, 0], w: 220, h: 170, color: '#7fb0ff', k: 0.26 },
            { at: 'lv_wheel', off: [0, 88, 0], w: 200, h: 200, color: '#ff60d0', k: 0.2 },
            { at: 'lv_irontower', off: [0, 84, 0], w: 60, h: 180, color: '#ffd890', k: 0.4 },
            { at: 'lv_fountains', off: [0, 10, 0], w: 240, h: 50, color: '#ffe8c0', k: 0.3 },
            { at: 'lv_welcome', off: [0, 6, 0], w: 22, h: 14, color: '#fff0c8', k: 0.3 },
        ],
        screens: [
            { at: 'lv_welcome', off: [0, 6, 6], reach: 30, colors: ['#fff0c0', '#ff4040', '#fff0c0', '#40a0ff'], pace: 1.6 },
            { at: 'lv_volcano', off: [0, 8, 30], reach: 46, colors: ['#ff5a20', '#ff9a30', '#ff3010'], pace: 1.8 },
            { at: 'lv_fountains', off: [0, 8, 60], reach: 48, colors: ['#ffe8c0', '#80c0ff', '#ffffff'], pace: 3.0 },
        ],
        windows: { tall: [1.4, 1.36, 1.2], low: [0.56, 0.56, 0.4], nightlife: 0.72 },
    },
    // street-name signs, taxis (several bright colours: the first is the default), police cars black and white
    colors: { sign: '#0a6a3a', taxi: '#f4d21c', taxis: ['#f4d21c', '#e8362c', '#28a84a', '#f07818', '#e84a9c', '#2a8fe0', '#f2f2f0'], police: ['#101012', '#f4f4f2'] },
    // flights leave from the airport's terminals at the area's south-east corner
    flights: [{ name: 'Harry Reid International, Terminal 1', lat: 36.0852, lon: -115.1512 }],
    // a new game starts on the Strip, by the fountain lake
    start: { lat: 36.1118, lon: -115.1726 },
    // landmark hooks: world/cities/lasvegas/ builds each as an original model at its real place. `clear`: the map's
    // own building(s) on the plot are left out (true: the one the hook stands in; a number: within that many metres).
    // `face: 'road'`: turned to the nearest street and set back from it. yaw: which way its front looks
    // (1.5708 east, -1.5708 west, 0 south, 3.1416 north).
    landmarks: [
        { id: 'lv_pyramid', name: 'The pyramid (Luxor)', lat: 36.09554, lon: -115.17590, build: 'pyramid', yaw: 1.5708, clear: true },
        { id: 'lv_castle', name: 'The castle (Excalibur)', lat: 36.0986, lon: -115.1750, build: 'castle', yaw: 1.5708, clear: 75 },
        { id: 'lv_skyline', name: 'The little skyline and its coaster (New York-New York)', lat: 36.10200, lon: -115.17440, build: 'skyline', yaw: 1.5708, clear: true },
        { id: 'lv_fountains', name: 'The fountain lake (Bellagio)', lat: 36.11313, lon: -115.17292, build: 'fountains', yaw: 1.5708 },
        { id: 'lv_irontower', name: 'The iron tower (Paris)', lat: 36.11243, lon: -115.17216, build: 'irontower', yaw: -1.5708, clear: true },
        { id: 'lv_palace', name: 'The Roman palace (Caesars Palace)', lat: 36.1166, lon: -115.1737, build: 'palace', yaw: 1.5708, clear: 45 },
        { id: 'lv_wheel', name: 'The big wheel (High Roller)', lat: 36.11754, lon: -115.16816, build: 'wheel', yaw: -1.5708, clear: 40 },
        { id: 'lv_volcano', name: 'The volcano (The Mirage)', lat: 36.1213, lon: -115.1731, build: 'volcano', yaw: 1.5708, clear: 50 },
        { id: 'lv_canal', name: 'The canal and the bell tower (The Venetian)', lat: 36.1211, lon: -115.1715, build: 'canal', yaw: -1.5708, clear: 60 },
        { id: 'lv_sphere', name: 'The Sphere', lat: 36.12124, lon: -115.16210, build: 'sphere', yaw: -1.5708, clear: true },
        { id: 'lv_tower', name: 'The tall tower (The Strat)', lat: 36.14742, lon: -115.15550, build: 'tower', yaw: 1.5708, clear: true },
        { id: 'lv_welcome', name: 'The welcome sign', lat: 36.08206, lon: -115.17277, build: 'welcome', kerb: 9, face: 'along' },
        { id: 'lv_chapel1', name: 'Chapel of the Bells', lat: 36.14515, lon: -115.15602, build: 'chapel', face: 'road', setback: 17, clear: 14, sign: 'Chapel of the Bells' },
        { id: 'lv_chapel2', name: 'Little Vegas Chapel', lat: 36.14571, lon: -115.15583, build: 'chapel', face: 'road', setback: 17, clear: 14, sign: 'Little Vegas Chapel' },
        { id: 'lv_chapel3', name: 'The little chapel by the sign', lat: 36.0850, lon: -115.1722, build: 'chapel', face: 'road', setback: 17, clear: 14, sign: 'Wedding Chapel' },
        { id: 'lv_pawn1', name: 'Gateway Pawn', lat: 36.1489, lon: -115.1541, build: 'pawn', face: 'road', setback: 16, clear: 16, sign: 'GOLD · GUITARS · LOANS' },
        { id: 'lv_pawn2', name: 'Boulevard Pawn', lat: 36.1440, lon: -115.1566, build: 'pawn', face: 'road', setback: 16, clear: 16, sign: 'JEWELLERY · TOOLS · CASH' },
        // by rule, not by place: the sign towers along Las Vegas Boulevard, and the desert round the city
        // (round 23) Fremont Street: at the real street's place; downtown is north of the map, so the game lays the street on
        // the level open ground of the belt nearest it (world/cities/lasvegas/fremont.js). Original casino names.
        { id: 'lv_fremont', name: 'Fremont Street', lat: 36.1705, lon: -115.1445, build: 'fremont' },
        { id: 'lv_stripsigns', name: 'The Strip', lat: 36.1100, lon: -115.1727, build: 'stripsigns' },
        { id: 'lv_desert', name: 'The desert', lat: 36.1150, lon: -115.1670, build: 'desert' },
    ],
    // the four people of Las Vegas (the shape of game/roster.js CAST; the order is the game's: a driver, a strong
    // man, a shot, a quiet hand; the first and third are women, the second and fourth men: the voices follow).
    // All four are invented for this game: no real person's name or likeness.
    cast: [
        {
            id: 'lv_jaz', name: 'Jacinta Verdugo', short: 'Jaz', age: 29,
            story: 'Raced desert trucks from the dry lake to the state line until her sponsor folded mid-season; she still reads a dirt road the way the dealers read a table.',
            face: 'A woman of twenty-nine, sun-browned skin, a long dark braid under a faded cap, squint lines from the glare, a small scar on the chin; lean and wiry, quick on her feet.',
            look: { skin: 0xb8804e, shirt: 0xe07020, pants: 0x4a5a68, hair: 0x1c1410, hat: 0xc8b890, height: 0.98, width: 0.95, build: 0.96, belly: 1, female: true, hairStyle: 3, sleeves: 0, shorts: false, shoes: 0x6a4a2a },
            own: { name: 'Orange race jersey, dusty jeans and a sun-bleached cap' },
            // the person as the game's people are made (game/humanroster.js: body, face, skin, hair): world/cities/lasvegas/people.js gives it to the figure
            person: { wear: { top: 'tee_orange', legs: 'jeans_blue', shoes: 'boots_tan', hat: 'cap_white' }, height: 0.95, body: { age: 0.1, muscle: 0.62, weight: 0.34, race: [0.5, 0.12, 0.38], cup: 0.4 }, skin: 4, tone: [0.8, 0.6, 0.44], freckles: 0.2, scar: true, hairStyle: 'braids', hairColor: 0x1c1410, browColor: 0x1c1410, eye: 0, hat: 'cap', props: [{ kind: 'cap', c: [0xc8b890, 0xc8b890, 0x8a7a58] }], outfit: 'female_casualsuit01', top: 0xe07020, bottom: 0x4a5a68, shoes: 'shoes03', shoeColor: 0x6a4a2a, voice: 1.18, mood: 'cheerful', face: { ageLines: 0.35, scar: 'chin', eyebrows: 'soft', 'head-oval': 0.3, 'head-diamond': 0.4, 'cheek-bones': 0.6, 'cheek-volume': -0.3, 'chin-prominent': 0.35, 'chin-width': -0.1, 'nose-scale-horiz': 0.1, 'nose-point': 0.1, 'eye-scale': -0.1, 'eye-corner2': 0.15, 'eyebrows-angle': 0.2, 'mouth-scale-horiz': 0.25, 'head-age': 0.05 } },
            skills: { driving: 0.95, shooting: 0.3, stealth: 0.35, strength: 0.4 },
            money: 700, car: { kind: 'pickup', paint: 0xe07020, finish: 'matte', rim: 'five', rimColor: 0x1a1a1a, tint: 0.3, tune: {} },
            kit: [['glock17', 2]], home: 0, haunt: 'taxi', doing: 'by the taxi rank, timing the lights down the Strip',
        },
        {
            id: 'lv_otis', name: 'Otis Brannigan', short: 'Otis', age: 54,
            story: 'Fought eleven years on the undercards in the hotel ballrooms, then twenty more on the casino floor in a blazer with an earpiece; the house let him go the week before his pension.',
            face: 'A heavy man of fifty-four, dark brown skin, a shaved head, a flattened nose and a thick grey moustache, scar tissue over both brows; very broad, slow and sure.',
            look: { skin: 0x5c3c28, shirt: 0x7a1c24, pants: 0x1c1c20, hair: 0x888888, height: 1.07, width: 1.16, build: 1.36, belly: 1.2, female: false, hairStyle: 2, sleeves: 1, shorts: false, shoes: 0x101010 },
            own: { name: 'Burgundy security blazer and black slacks' },
            // the person as the game's people are made (game/humanroster.js: body, face, skin, hair): world/cities/lasvegas/people.js gives it to the figure
            person: { wear: { top: 'velvet_burgundy', legs: 'trousers_black', shoes: 'oxfords_black' }, height: 1.05, body: { age: 0.44, muscle: 0.8, weight: 0.8, race: [0.04, 0, 0.96] }, skin: 7, tone: [0.82, 0.76, 0.72], scar: true, hairStyle: 'bald', hairColor: 0x888888, browColor: 0x4a4a4a, beard: 'moustache', stubble: 0.5, eye: 0, hat: null, props: [], outfit: 'male_elegantsuit01', top: 0x7a1c24, bottom: 0x1c1c20, shoes: 'shoes04', shoeColor: 0x101010, voice: 0.82, mood: 'calm', face: { ageLines: 0.7, scar: 'brow', eyebrows: 'heavy', 'head-square': 0.5, 'head-fat': 0.5, 'nose-hump': -0.4, 'nose-scale-horiz': 0.75, 'nose-flaring': 0.6, 'nose-point': -0.5, 'asym-nose-1': -0.5, 'chin-width': 0.6, 'eye-bag': 0.7, 'eye-scale': -0.2, 'eyebrows-angle': -0.2, 'mouth-lowerlip-volume': 0.4, 'mouth-laugh-lines': 0.6, 'neck-scale-horiz': 0.8, 'neck-double': 0.4, 'ear-scale': 0.35, 'head-age': 0.3 } },
            skills: { driving: 0.4, shooting: 0.35, stealth: 0.2, strength: 0.97 },
            money: 1300, car: { kind: 'saloon', paint: 0x2a2018, finish: 'metallic', rim: 'five', rimColor: 0xc8ccd0, tint: 0.45, tune: {} },
            kit: [['bat', 0], ['crowbar', 0]], home: 3, haunt: 'chop', doing: 'outside the breakers, shadow-boxing while he waits on a part',
        },
        {
            id: 'lv_wren', name: 'Wren Hadley', short: 'Wren', age: 41,
            story: 'Split playing cards edge-on with a rifle twice a night in a frontier dinner show until the room was torn down for a parking garage; she never once missed, and nobody is paying for that any more.',
            face: 'A woman of forty-one, pale freckled skin, cropped copper-red hair going silver at the front, grey eyes that do not blink much; tall, spare and straight-backed.',
            look: { skin: 0xecc8a8, shirt: 0x3a4a3a, pants: 0x2a2420, hair: 0xa8502a, height: 1.04, width: 0.94, build: 0.92, belly: 1, female: true, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x3a2a1c },
            own: { name: 'Sage shirt with pearl snaps and brown trousers' },
            // the person as the game's people are made (game/humanroster.js: body, face, skin, hair): world/cities/lasvegas/people.js gives it to the figure
            person: { wear: { top: 'long_olive', legs: 'work_tan', shoes: 'boots_brown' }, height: 1.0, body: { age: 0.3, muscle: 0.5, weight: 0.3, race: [1, 0, 0], cup: 0.35 }, skin: 0, tone: [1.0, 0.94, 0.88], freckles: 0.75, scar: false, hairStyle: 'cropped', hairColor: 0xa8502a, browColor: 0x8a4a2a, eye: 3, hat: null, props: [], outfit: 'male_casualsuit01', top: 0x5a6a52, bottom: 0x3a2e24, shoes: 'shoes03', shoeColor: 0x3a2a1c, voice: 1.08, mood: 'calm', face: { ageLines: 0.5, eyebrows: 'fine', 'head-rectangular': 0.4, 'cheek-bones': 0.6, 'cheek-volume': -0.4, 'chin-prominent': 0.3, 'chin-height': 0.25, 'nose-scale-vert': 0.2, 'nose-scale-horiz': -0.2, 'nose-greek': 0.2, 'eye-scale': -0.05, 'eyebrows-angle': -0.1, 'mouth-scale-horiz': -0.05, 'mouth-upperlip-volume': -0.25, 'mouth-laugh-lines': 0.35, 'forehead-scale-vert': 0.2, 'head-age': 0.15 } },
            skills: { driving: 0.45, shooting: 0.97, stealth: 0.5, strength: 0.3 },
            money: 1900, car: { kind: 'muscle', paint: 0x1c3a2a, finish: 'metallic', rim: 'five', rimColor: 0xc8ccd0, tint: 0.3, tune: {} },
            kit: [['glock17', 2], ['r700', 2]], home: 2, haunt: 'gunshop', doing: 'outside the gun shop, looking over the range card',
        },
        {
            id: 'lv_theo', name: 'Theo Nakagawa', short: 'Theo', age: 36,
            story: 'Dealt blackjack on the graveyard shift and counted every shoe in his head, first for the house and then against it; before that he carried the props for a stage illusionist, and he kept the hands.',
            face: 'A slight man of thirty-six, light tan skin, neat black hair with a side parting, round wire glasses, long careful fingers; short, narrow and easy to overlook.',
            look: { skin: 0xd8b088, shirt: 0xe8e4dc, pants: 0x18181c, hair: 0x0c0c10, height: 0.93, width: 0.9, build: 0.88, belly: 0.96, female: false, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x0c0c0c },
            own: { name: 'White dealer shirt, black waistcoat trousers' },
            // the person as the game's people are made (game/humanroster.js: body, face, skin, hair): world/cities/lasvegas/people.js gives it to the figure
            person: { wear: { top: 'shirt_white', legs: 'trousers_black', shoes: 'patent_black', glasses: 'specs_plain' }, height: 0.92, body: { age: 0.18, muscle: 0.34, weight: 0.36, race: [0.12, 0.88, 0] }, skin: 9, tone: [0.98, 0.86, 0.72], freckles: 0, scar: false, hairStyle: 'short', hairColor: 0x0c0c10, browColor: 0x0c0c10, beard: 'none', stubble: 0.05, eye: 0, hat: null, glasses: true, props: [{ kind: 'glasses', c: [0x202024, 0x202024, 0x0a0a0c] }], outfit: 'male_casualsuit01', top: 0xe8e4dc, bottom: 0x18181c, shoes: 'shoes04', shoeColor: 0x0c0c0c, voice: 0.96, mood: 'calm', face: { ageLines: 0.15, eyebrows: 'fine', 'head-oval': 0.5, 'head-invertedtriangular': 0.2, 'cheek-bones': 0.3, 'chin-width': -0.3, 'nose-scale-horiz': 0.05, 'nose-point': -0.1, 'nose-hump': -0.2, 'eye-scale': -0.15, 'eye-corner1': -0.2, 'eyebrows-angle': 0.05, 'mouth-scale-horiz': -0.1, 'neck-scale-horiz': -0.4, 'ear-scale': 0.1, 'head-age': 0 } },
            skills: { driving: 0.5, shooting: 0.3, stealth: 0.96, strength: 0.25 },
            money: 2400, car: { kind: 'hatch', paint: 0x8a8e94, finish: 'gloss', rim: 'five', rimColor: 0x2a2a2a, tint: 0.5, tune: {} },
            kit: [['knife', 0], ['lockpick', 0]], home: 1, haunt: 'hardware', doing: 'at the hardware shop, turning a padlock over in his fingers',
        },
    ],
};
