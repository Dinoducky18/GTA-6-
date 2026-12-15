// Millbrook (round 31, Content pack): an original county seat in the farm country of Ohio. Everything the game needs to
// know about the region that is not in its map data. The map data (web/models/regions/millbrook.bin.gz, made by
// web/tools/city/synth.mjs from web/tools/city/designs/millbrook.mjs and the shared converter) is in the Content pack
// only: without the pack the region is listed as "with the Content pack" and cannot be chosen.
//
// The place: a square grid of township roads, one every 800 m, over gently rolling fields; farmhouses, barns and
// windmills spread along them. The Sugarloaf River winds through from the north-west to the south-east in a band of
// sycamore woods, past the old mill and its pond behind a small dam and under the red covered bridge. The town sits
// where State Route 9 crosses County Road 12: the courthouse on its square, Main Street's brick shops, the water tower,
// and by the railway the depot and the grain elevator. The county fairground north-east of town, Heron Lake and its
// cabins beyond it, a white church at Cedar Corners. Every name is invented.
// docs/ADDING-A-CITY.md explains every field. Plain data (node.js reads it too). No imports.

const A = { w: -83.62, e: -83.526, s: 40.28, n: 40.352 };
const P = (A.s + A.n) / 2 * Math.PI / 180, KX = 111412.84 * Math.cos(P) - 93.5 * Math.cos(3 * P), KZ = 111132.92 - 559.82 * Math.cos(2 * P) + 1.175 * Math.cos(4 * P);
const at = (x, z) => ({ lat: +(A.n - z / KZ).toFixed(6), lon: +(A.w + x / KX).toFixed(6) });
const pt = (x, z) => { const p = at(x, z); return [p.lat, p.lon]; };

export default {
    id: 'millbrook',
    name: 'Millbrook',
    state: 'Ohio',
    ready: true,
    pack: 'content',
    kind: 'farm',
    blurb: 'A county seat in Ohio farm country: a courthouse square, a grain elevator by the tracks, a red covered bridge and a square mile of corn on every side.',
    area: A,
    minArea: 30,
    districts: [
        { name: 'Courthouse Square', ...at(4050, 3960), kind: 'old', color: '#c8805a', landmark: 'the courthouse, Main Street\'s brick shops and the water tower', rise: 'low', more: [pt(3850, 3950), pt(4250, 4050)] },
        { name: 'Elm Street', ...at(3750, 3650), kind: 'villas', color: '#9cc083', landmark: 'the porches and maples of the old town', more: [pt(4400, 3600), pt(3750, 4350), pt(4450, 4350)] },
        { name: 'Elevator Row', ...at(5100, 3760), kind: 'industry', color: '#8e6a52', landmark: 'the grain elevator, the depot and the feed mill', rise: 'low' },
        { name: 'Fairgrounds', ...at(5200, 3150), kind: 'civic', color: '#80b4a0', landmark: 'the county fair\'s grandstand and show barns', rise: 'low' },
        { name: 'Heron Lake', ...at(6000, 1745), kind: 'marina', color: '#5aa0c0', landmark: 'the cabins round the lake', more: [pt(6255, 2000), pt(5745, 2050)] },
        { name: 'Mill Pond', ...at(2900, 3050), kind: 'villas', lot: 'farm', color: '#7fa0a0', landmark: 'the old mill and its dam' },
        { name: 'North Township', ...at(2400, 900), kind: 'villas', lot: 'farm', color: '#b8c47a', landmark: 'the dairy farms', more: [pt(700, 1500), pt(3600, 1300)] },
        { name: 'Sugar Ridge', ...at(5200, 900), kind: 'villas', lot: 'farm', color: '#c4c080', landmark: 'the ridge farms and the windmills', more: [pt(4000, 400), pt(7300, 700)] },
        { name: 'West Township', ...at(900, 3250), kind: 'villas', lot: 'farm', color: '#a8bc78', landmark: 'the hog farms and the welcome arch', more: [pt(1700, 2700), pt(700, 2300)] },
        { name: 'Cedar Corners', ...at(1500, 5500), kind: 'villas', lot: 'farm', color: '#b4b47c', landmark: 'the white church at the crossroads', more: [pt(700, 4700), pt(2500, 6300)] },
        { name: 'South Township', ...at(4400, 6700), kind: 'villas', lot: 'farm', color: '#c0b884', landmark: 'the soybean fields', more: [pt(3300, 7400), pt(5600, 7300)] },
        { name: 'East Township', ...at(7000, 4100), kind: 'villas', lot: 'farm', color: '#acc07c', landmark: 'the orchards and the motel on the state route', more: [pt(6500, 3000), pt(7400, 2500)] },
        { name: 'River Bottoms', ...at(5600, 5900), kind: 'villas', lot: 'farm', color: '#90b070', landmark: 'the bottomland farms and the covered bridge', more: [pt(7200, 6900), pt(6900, 5300), pt(4600, 5300)] },
    ],
    belt: {
        depth: 1700,
        roll: 0.4,
        n: { name: 'Upper Sugarloaf', kind: 'farm', color: '#b8c47a', landmark: 'the farms up the river' },
        e: { name: 'Harlan County Line', kind: 'farm', color: '#c4c080', landmark: 'the grain farms to the east' },
        s: { name: 'Pawpaw Township', kind: 'farm', color: '#c0b884', landmark: 'the fields to the south' },
        w: { name: 'Tamsin Township', kind: 'farm', color: '#a8bc78', landmark: 'the fields to the west' },
        rim: 'plain',
    },
    waters: [
        { name: 'Sugarloaf River', ...at(1505, 1000) }, { name: 'Sugarloaf River', ...at(3260, 4300) }, { name: 'Sugarloaf River', ...at(6900, 5950) },
        { name: 'Mill Pond', ...at(2650, 3020) }, { name: 'Heron Lake', ...at(6000, 2000) },
    ],
    flights: [{ name: 'Millbrook Ag Strip', ...at(6800, 7215) }],
    start: at(4000, 3700),
    police: 'Millbrook County Sheriff',
    biome: { trees: 'temperate', treeMap: { PALM: 'BROAD', SABAL: 'BROAD', MANGROVE: 'BROAD', BALDCYPRESS: 'BROAD', CACTUS: 'BROAD', LIVEOAK: 'BROAD', CYPRESS: 'PINE' }, ground: 'corn and soybean fields, pasture and sycamore woods', beyond: 'the flat farmland to the horizon', canopy: 0.22,
        groundColors: { villas: [104, 132, 70], old: [112, 108, 96], civic: [96, 136, 72], industry: [120, 112, 98], marina: [92, 130, 74], woods: [62, 96, 52], forest: [58, 92, 50] },
        grounds: { dirt: [120, 100, 76], path: [156, 146, 124], gravel: [146, 142, 134] } },
    // four seasons: hot sticky summers with afternoon storms and tornado watches in spring, snow in winter
    weather: { climate: 'temperate', rain: 0.62, tmeanYear: 11, tswing: 13, snow: true, hurricanes: false, tornado: true, quake: false, wildfire: false, flood: true, cloudburst: true,
        seasons: { leaf: 1, snow: 12, light: false } },
    night: {
        glows: [
            { at: 'mb_courthouse', off: [0, 20, 0], w: 8, h: 8, color: '#ffe8b0', k: 0.9 },
            { at: 'mb_diner', off: [0, 10, 12], w: 12, h: 8, color: '#ff4a3a', k: 1.0 },
            { at: 'mb_motel', off: [-24, 10, 16], w: 10, h: 8, color: '#ff4a8a', k: 0.9 },
            { at: 'mb_elevator', off: [0, 41, -4], w: 6, h: 6, color: '#ff3030', k: 1.1 },
            { at: 'mb_fair', off: [0, 14, 26], w: 70, h: 16, color: '#f4f0d8', k: 0.5, mode: 'wash' },
            { at: 'mb_watertower', off: [0, 19, 0], w: 12, h: 6, color: '#fff0c8', k: 0.5, mode: 'wash' },
        ],
        windows: { tall: [0.8, 0.4, 0.12], low: [0.7, 0.35, 0.1], nightlife: 0.25 },
    },
    colors: { sign: '#2a5a3a', taxi: '#f2f2ee', taxis: ['#e8c020', '#f2f2ee'], police: ['#6a4a2a', '#e8dcc0', '#c8a040'] },
    landmarks: [
        { id: 'mb_courthouse', name: 'Millbrook County Courthouse', ...at(4050, 4050), yaw: Math.PI, build: 'courthouse', sign: 'MILLBROOK COUNTY COURTHOUSE', clear: 44, flat: 40, flatEdge: 20, r: 36 },
        { id: 'mb_watertower', name: 'The Millbrook Water Tower', ...at(4250, 3850), build: 'watertower', sign: 'MILLBROOK', clear: 12, r: 6 },
        { id: 'mb_depot', name: 'Millbrook Depot', ...at(4950, 3655), yaw: 0, build: 'depot', sign: 'MILLBROOK', clear: 34, flat: 32, flatEdge: 20, r: 30 },
        { id: 'mb_elevator', name: 'Farmers Co-op Grain Elevator', ...at(5250, 3645), yaw: 0, build: 'elevator', sign: 'FARMERS CO-OP', clear: 36, flat: 32, flatEdge: 20, r: 30 },
        { id: 'mb_bridge', name: 'Sugarloaf Covered Bridge', ...at(4800, 4995), yaw: 0, build: 'bridgecov', sign: 'SUGARLOAF BRIDGE 1874', length: 46, onRoad: true, r: 6 },
        { id: 'mb_dam', name: 'Old Mill Dam', ...at(2663, 3200), yaw: 0, build: 'dam', sign: 'MILL DAM 1851', length: 56, height: 7, onRoad: true },
        { id: 'mb_mill', name: 'Pettibone Grist Mill', ...at(2775, 3262), yaw: Math.PI, build: 'barn', sign: 'PETTIBONE MILL', clear: 26, r: 22 },
        { id: 'mb_fair', name: 'Millbrook County Fairgrounds', ...at(5200, 2800), yaw: 0, build: 'grandstand', sign: 'MILLBROOK COUNTY FAIR', clear: 50, flat: 44, flatEdge: 30, r: 40 },
        { id: 'mb_church', name: 'Cedar Corners Church', ...at(1640, 5630), yaw: -Math.PI / 2, build: 'church', sign: 'CEDAR CORNERS', clear: 20, r: 14 },
        { id: 'mb_diner', name: 'The Silo Diner', ...at(2300, 4034), yaw: Math.PI, build: 'diner', sign: 'SILO DINER', clear: 24, r: 18 },
        { id: 'mb_motel', name: 'Route 9 Motor Inn', ...at(6000, 3962), yaw: 0, build: 'motel', sign: 'ROUTE 9 MOTOR INN', clear: 32, r: 26 },
        { id: 'mb_gas', name: 'Co-op Fuel', ...at(2650, 3970), yaw: 0, build: 'gasstation', sign: 'CO-OP FUEL', clear: 20, r: 16 },
        { id: 'mb_arch', name: 'The Welcome Arch', ...at(1000, 4000), yaw: Math.PI / 2, build: 'arch', sign: 'WELCOME TO MILLBROOK', width: 30, onRoad: true },
        { id: 'mb_pier', name: 'Heron Lake Pier', ...at(5812, 2000), yaw: Math.PI / 2, build: 'pier', sign: 'HERON LAKE', length: 60, onRoad: true },
        { id: 'mb_barn_vossler', name: 'Vossler Dairy', ...at(1200, 858), yaw: Math.PI, build: 'barn', sign: 'VOSSLER DAIRY', clear: 26, r: 22 },
        { id: 'mb_barn_brandt', name: 'Brandt Farm', ...at(6800, 858), yaw: Math.PI, build: 'barn', sign: 'BRANDT FARM 1898', clear: 26, r: 22 },
        { id: 'mb_barn_twinelm', name: 'Twin Elm Farm', ...at(2000, 6458), yaw: Math.PI, build: 'barn', sign: 'TWIN ELM FARM', clear: 26, r: 22 },
        { id: 'mb_barn_rummel', name: 'Rummel Brothers Farm', ...at(5200, 7258), yaw: Math.PI, build: 'barn', sign: 'RUMMEL BROS', clear: 26, r: 22 },
        { id: 'mb_barn_kestrel', name: 'Kestrel Acres', ...at(7258, 3200 - 400), yaw: -Math.PI / 2, build: 'barn', sign: 'KESTREL ACRES', clear: 26, r: 22 },
        { id: 'mb_barn_hollis', name: 'Hollis Hog Farm', ...at(742, 2000), yaw: Math.PI / 2, build: 'barn', sign: 'HOLLIS FARM', clear: 26, r: 22 },
        { id: 'mb_windmill_n', name: 'Sugar Ridge Windmill', ...at(4830, 1200), build: 'windpump', clear: 10, r: 8 },
        { id: 'mb_windmill_w', name: 'West Township Windmill', ...at(1630, 3000), build: 'windpump', clear: 10, r: 8 },
        { id: 'mb_windmill_s', name: 'South Township Windmill', ...at(3230, 6200), build: 'windpump', clear: 10, r: 8 },
        { id: 'mb_windmill_e', name: 'East Township Windmill', ...at(7230, 5000), build: 'windpump', clear: 10, r: 8 },
    ],
    lines: {
        'ped.greet': ['Morning. Corn is knee high already.', 'You going to the fair this year?', 'Pie at the Silo Diner is cherry today.', 'Watch the grain trucks on Route 9.', 'Hey there. Hot enough for you?'],
        'ped.weather': [{ t: 'Snow on the township roads. Plows will not be out till noon.', w: 'snow' }, { t: 'Storm coming in from the west. You can smell it.', w: 'rain' }],
        'driver.honk': ['It is a tractor, not a race car! Go round!', 'Plenty of road out here, friend.'],
        'shop.thanks': ['Thanks, hon. Drive safe.', 'Come back for the Saturday market.'],
    },
    radio: { all: ['Millbrook County radio: corn at the co-op is up two cents, the fair opens Thursday, and the covered bridge is one lane, so take turns.', 'Weather desk: a tornado watch for the county until nine tonight. Know where your cellar is.', 'Courthouse news: the square\'s Christmas lights go on Friday, cocoa on the steps.'] },
    // the four of Millbrook (the order is the game's: a driver, a strong man, a shot, a quiet hand; the first and third
    // are women, the second and fourth men). All invented: no real person's name or likeness.
    cast: [
        {
            id: 'mb_arletta', name: 'Arletta Dorn', short: 'Letty', age: 29,
            story: 'Ran the dirt track at the fairground every Saturday night from the age of nineteen and drove the co-op\'s grain truck all week; the track closed when the county sold the land, and the co-op hired a driver from a staffing agency for less.',
            face: 'A woman of twenty-nine, sun-browned fair skin, a sandy-brown ponytail through the back of a cap, grey-green eyes, a chipped front tooth; wiry and quick.',
            look: { skin: 0xe4bc98, shirt: 0x2a4a7a, pants: 0x2a3a5a, hair: 0x9a7a50, height: 0.98, width: 0.95, build: 0.96, belly: 1, female: true, hairStyle: 3, sleeves: 0, shorts: false, shoes: 0x6a4a2a },
            own: { name: 'Blue work shirt, jeans and tan boots' },
            person: { wear: { top: 'shirt_blue', legs: 'jeans_blue', shoes: 'boots_tan', hat: 'cap_red' }, height: 0.97, body: { age: 0.12, muscle: 0.55, weight: 0.36, race: [1, 0, 0], cup: 0.4 }, tone: [1.0, 0.9, 0.8], hairStyle: 'ponytail', hairColor: 0x9a7a50, browColor: 0x7a5a38, freckles: 0.4, voice: 1 },
            skills: { driving: 0.96, shooting: 0.3, stealth: 0.4, strength: 0.45 },
            money: 800, car: { kind: 'pickup', paint: 0x2a4a7a, finish: 'gloss', rim: 'five', rimColor: 0xc8ccd0, tint: 0.2, tune: {} },
            kit: [['glock17', 2]], home: 0, haunt: 'taxi', doing: 'at the co-op scales, chewing a straw and reading a parts catalogue',
        },
        {
            id: 'mb_barnabas', name: 'Barnabas Kuehl', short: 'Barney', age: 44,
            story: 'Threw hay bales and hog feed for his family\'s farm until the bank took the last eighty acres; he still wrestles steers at the fair for the prize money and works the loading dock at the elevator when it is hiring.',
            face: 'A huge man of forty-four, red-cheeked fair skin, close-cropped blond hair going thin, a thick neck, a flattened ear; hands like shovels.',
            look: { skin: 0xe0b090, shirt: 0x4a5236, pants: 0x3a3a3a, hair: 0xc8a868, height: 1.08, width: 1.2, build: 1.34, belly: 1.14, female: false, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x3a2a1c },
            own: { name: 'Tan bib overalls and jeans' },
            person: { wear: { top: 'overalls_tan', legs: 'jeans_blue', shoes: 'boots_brown', hat: 'cap_olive' }, height: 1.07, body: { age: 0.34, muscle: 0.92, weight: 0.78, race: [1, 0, 0] }, tone: [1.04, 0.88, 0.8], hairStyle: 'short', hairColor: 0xc8a868, browColor: 0xa88a50, beard: 'none', stubble: 0.7, scar: true, voice: 0.9 },
            skills: { driving: 0.45, shooting: 0.4, stealth: 0.2, strength: 0.97 },
            money: 1100, car: { kind: 'pickup', paint: 0x8a2a20, finish: 'matte', rim: 'five', rimColor: 0x2a2a2a, tint: 0.2, tune: {} },
            kit: [['bat', 0], ['crowbar', 0]], home: 3, haunt: 'chop', doing: 'by the elevator\'s loading dock, stacking feed sacks',
        },
        {
            id: 'mb_adelheid', name: 'Adelheid Brenneman', short: 'Heidi', age: 36,
            story: 'Won the county trap-shooting title eleven years running and taught hunter safety at the sportsmen\'s club; now she culls coyotes for the sheep farms and keeps the club\'s range when it opens at all.',
            face: 'A woman of thirty-six, pale skin that freckles in the sun, auburn hair in a bob, light brown eyes behind shooting glasses pushed up on her head; tall and calm.',
            look: { skin: 0xecc8aa, shirt: 0x6a4a2a, pants: 0x4a5236, hair: 0x8a3a1c, height: 1.01, width: 0.95, build: 0.96, belly: 1, female: true, hairStyle: 2, sleeves: 1, shorts: false, shoes: 0x3a2a1c },
            own: { name: 'Waxed brown jacket, olive chinos and hiking boots' },
            person: { wear: { top: 'waxed_brown', legs: 'chinos_olive', shoes: 'hikers_brown', glasses: 'specs_safety' }, height: 1.01, body: { age: 0.24, muscle: 0.5, weight: 0.36, race: [1, 0, 0], cup: 0.45 }, tone: [1.03, 0.92, 0.85], hairStyle: 'bob', hairColor: 0x8a3a1c, browColor: 0x7a3a1c, freckles: 0.7, voice: 1 },
            skills: { driving: 0.5, shooting: 0.97, stealth: 0.55, strength: 0.45 },
            money: 1600, car: { kind: 'suv', paint: 0x4a5236, finish: 'matte', rim: 'five', rimColor: 0x2a2a2a, tint: 0.3, tune: {} },
            kit: [['glock17', 2], ['r700', 2]], home: 2, haunt: 'gunshop', doing: 'outside the farm store, loading a sack of feed and a case of shells',
        },
        {
            id: 'mb_lemuel', name: 'Lemuel Haskett', short: 'Lem', age: 58,
            story: 'Was the county\'s night janitor for thirty years, the courthouse, the bank, the co-op office and the high-school gym, with a ring of keys as big as a dinner plate; retired without a pension when the county hired a cleaning firm.',
            face: 'A slight man of fifty-eight, weathered brown skin, white hair cut close, a neat grey moustache, reading glasses on a cord; soft-spoken and easy to forget.',
            look: { skin: 0x8a5a3a, shirt: 0x1d2a44, pants: 0x3a3a3a, hair: 0xe0e0e0, height: 0.94, width: 0.9, build: 0.86, belly: 1.0, female: false, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x1a1a1a },
            own: { name: 'Navy overalls and grey trousers' },
            person: { wear: { top: 'overalls_navy', legs: 'trousers_grey', shoes: 'boots_black', hat: 'cap_navy', glasses: 'specs_plain' }, height: 0.93, body: { age: 0.5, muscle: 0.32, weight: 0.34, race: [0.1, 0, 0.9] }, tone: [0.95, 0.88, 0.84], hairStyle: 'short', hairColor: 0xe0e0e0, browColor: 0xc0c0c0, beard: 'moustache', stubble: 0.2, voice: 1.0 },
            skills: { driving: 0.5, shooting: 0.3, stealth: 0.95, strength: 0.3 },
            money: 2100, car: { kind: 'van', paint: 0xd8d4cc, finish: 'gloss', rim: 'five', rimColor: 0x2a2a2a, tint: 0.4, tune: {} },
            kit: [['knife', 0], ['lockpick', 0]], home: 1, haunt: 'hardware', doing: 'on a bench on the courthouse lawn, oiling a padlock',
        },
    ],
};
