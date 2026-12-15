// Red Mesa (round 31, Content pack): an original high-desert town on an old two-lane highway in northern Arizona.
// Everything the game needs to know about the region that is not in its map data. The map data
// (web/models/regions/redmesa.bin.gz, made by web/tools/city/synth.mjs from web/tools/city/designs/redmesa.mjs and the
// shared converter) is in the Content pack only: without the pack the region is listed as "with the Content pack" and
// cannot be chosen.
//
// The place: the Old Mesa Highway runs west to east across a red plain; Coyote Wash, a dry arroyo with a thread of
// water after the rains, winds down from the north under a few low bridges. A small plaza town of adobe and stone with
// its mission church and the rail depot on the highway; east of the wash the motel-and-diner strip; red mesas and
// buttes rising from the plain (Red Mesa itself north-east of town); the closed Blue Vein copper mine and its pit town
// in the north-west; Paloma Reservoir behind a small dam in the north-east corner; the radio mast on the ridge; ranches
// with windmills, the rodeo ground and a dirt airstrip to the south. Every name is invented.
// docs/ADDING-A-CITY.md explains every field. Plain data (node.js reads it too). No imports.

const A = { w: -110.70, e: -110.612, s: 34.86, n: 34.932 };
const P = (A.s + A.n) / 2 * Math.PI / 180, KX = 111412.84 * Math.cos(P) - 93.5 * Math.cos(3 * P), KZ = 111132.92 - 559.82 * Math.cos(2 * P) + 1.175 * Math.cos(4 * P);
const at = (x, z) => ({ lat: +(A.n - z / KZ).toFixed(6), lon: +(A.w + x / KX).toFixed(6) });
const pt = (x, z) => { const p = at(x, z); return [p.lat, p.lon]; };

export default {
    id: 'redmesa',
    name: 'Red Mesa',
    state: 'Arizona',
    ready: true,
    pack: 'content',
    kind: 'desert',
    blurb: 'A high-desert town on the old highway: a plaza of adobe, a motel-and-diner strip, red mesas, a dry wash, a closed copper mine and ranches with windmills.',
    area: A,
    minArea: 30,
    districts: [
        { name: 'Old Town', ...at(3300, 3800), kind: 'old', color: '#c8805a', landmark: 'the plaza, the mission church and the adobe shops', rise: 'low', more: [pt(3000, 3500), pt(3600, 4000)] },
        { name: 'Depot Row', ...at(3500, 4500), kind: 'foundry', color: '#86705e', landmark: 'the rail depot and the ore wagons on the siding', rise: 'low' },
        { name: 'Highway Strip', ...at(5400, 4250), kind: 'midtown', color: '#e0704a', landmark: 'the motels, the diner and the neon', rise: 'low', more: [pt(4800, 4300), pt(6300, 4200)] },
        { name: 'Mesa View', ...at(5600, 3650), kind: 'villas', color: '#b89a70', landmark: 'the stucco houses under Red Mesa', more: [pt(4700, 3650), pt(6500, 3700)] },
        { name: 'Blue Vein', ...at(1800, 2650), kind: 'blocks', color: '#6a8aa0', landmark: 'the company houses of the old copper mine', rise: 'low', more: [pt(1550, 2500)] },
        { name: 'Mill Yard', ...at(2250, 1500), kind: 'industry', color: '#8e6a52', landmark: 'the shut ore mill and the tailings', more: [pt(2200, 1000)] },
        { name: 'Arroyo Heights', ...at(2400, 3650), kind: 'villas', color: '#c0a070', landmark: 'the adobe houses above the wash', more: [pt(2100, 3950)] },
        { name: 'North Wash', ...at(3000, 1200), kind: 'villas', color: '#b8a074', landmark: 'the homesteads up the arroyo', more: [pt(2500, 500), pt(3700, 600)] },
        { name: 'Paloma Reservoir', ...at(6400, 1450), kind: 'marina', color: '#5aa0c0', landmark: 'the dam and the boat ramp', more: [pt(7500, 1000)] },
        { name: 'Radio Ridge', ...at(7700, 2700), kind: 'villas', color: '#a89070', landmark: 'the radio mast on the ridge', more: [pt(7600, 3400)] },
        { name: 'Fairgrounds', ...at(5050, 4900), kind: 'civic', color: '#80b4a0', landmark: 'the rodeo arena', rise: 'low' },
        { name: 'Coyote Ranches', ...at(1300, 5600), kind: 'villas', color: '#c4a878', landmark: 'the ranches and their windmills', more: [pt(800, 6500), pt(1500, 7400), pt(2700, 5300)] },
        { name: 'Sentinel Ranches', ...at(3600, 7000), kind: 'villas', color: '#b8a070', landmark: 'the ranches under Sentinel Butte', more: [pt(3400, 5500), pt(4200, 6200)] },
        { name: 'Mesquite Flats', ...at(5600, 7200), kind: 'villas', color: '#c0a46c', landmark: 'the mesquite and the cattle pens', more: [pt(6600, 7400), pt(7600, 7300)] },
        { name: 'Airstrip', ...at(6400, 6200), kind: 'industry', color: '#9a8a78', landmark: 'the dirt airstrip and its hangar' },
        { name: 'East Highway', ...at(7500, 4700), kind: 'villas', color: '#b49c74', landmark: 'the Three Sisters buttes', more: [pt(7700, 5100)] },
        { name: 'West Highway', ...at(800, 4600), kind: 'villas', color: '#bca478', landmark: 'the trading post and the old road west', more: [pt(1200, 3600)] },
    ],
    belt: {
        depth: 1700,
        roll: 0.8,
        n: { name: 'Painted Flats', kind: 'forest', color: '#c89868', landmark: 'the open desert north of the mesas', desert: true },
        e: { name: 'Juniper Plateau', kind: 'forest', color: '#c4a070', landmark: 'the open range to the east', desert: true },
        s: { name: 'Sand Hollow', kind: 'forest', color: '#cca870', landmark: 'the grazing land south of the ranches', desert: true },
        w: { name: 'Coyote Flats', kind: 'forest', color: '#c89060', landmark: 'the open desert west of town', desert: true },
        rim: 'desert',
    },
    waters: [
        { name: 'Coyote Wash', ...at(2050, 600) }, { name: 'Coyote Wash', ...at(3550, 2850) }, { name: 'Coyote Wash', ...at(4350, 4950) }, { name: 'Coyote Wash', ...at(5350, 6600) },
        { name: 'Paloma Reservoir', ...at(6850, 700) },
    ],
    flights: [{ name: 'Red Mesa Airstrip', ...at(6880, 6320) }],
    start: at(3250, 3610),
    police: 'Red Mesa County Sheriff',
    // trees and ground: desert. Saguaro and prickly pear on the open ground, a few palms and cottonwoods where they are planted
    biome: { trees: 'desert', ground: 'red desert and caliche', beyond: 'the painted desert', canopy: 0.6,
        treeMap: { BROAD: 'CACTUS', PINE: 'CACTUS', CYPRESS: 'CYPRESS', MANGROVE: 'CACTUS', BALDCYPRESS: 'CACTUS', LIVEOAK: 'BROAD', SABAL: 'PALM' },
        groundColors: { villas: [182, 128, 88], old: [176, 134, 100], midtown: [168, 132, 104], civic: [176, 142, 98], industry: [158, 124, 98], foundry: [156, 126, 102], marina: [178, 136, 96], blocks: [172, 128, 94], forest: [188, 124, 82], woods: [184, 128, 88], farm: [182, 140, 96] },
        // (round 31: the yards and verges the lots lay as 'lawn' are gravel and dust here, as in Las Vegas's xeriscape, not green grass)
        grounds: { dirt: [178, 112, 74], path: [196, 160, 124], gravel: [160, 140, 124], lawn: [176, 138, 96], green: [150, 140, 92], fairway: [140, 136, 90] }, scree: [40, 75] },
    // hot and dry: dust storms in spring, summer monsoon cloudbursts that flood the wash in minutes, cold clear winter nights
    weather: { climate: 'desert', rain: 0.18, tmeanYear: 15, tswing: 11, snow: false, hurricanes: false, tornado: false, quake: false, wildfire: true, flood: true, dust: true, cloudburst: true, hotWind: true,
        seasons: { leaf: 0, snow: 0, light: true } },
    night: {
        glows: [
            { at: 'rm_diner', off: [0, 10, 12], w: 12, h: 8, color: '#ff4a3a', k: 1.0 },
            { at: 'rm_motel', off: [-24, 10, 16], w: 10, h: 8, color: '#40e0ff', k: 1.0 },
            { at: 'rm_motel2', off: [-24, 10, 16], w: 10, h: 8, color: '#ff4a8a', k: 0.9 },
            { at: 'rm_gas', off: [0, 6, 0], w: 18, h: 6, color: '#fff0c0', k: 0.6, mode: 'wash' },
            { at: 'rm_radio', off: [0, 80, 0], w: 6, h: 6, color: '#ff2020', k: 1.2 },
            { at: 'rm_church', off: [0, 12, 0], w: 16, h: 14, color: '#ffd8a0', k: 0.5, mode: 'wash' },
            { at: 'rm_rodeo', off: [0, 14, 26], w: 70, h: 14, color: '#f4f0d8', k: 0.5, mode: 'wash', until: 23 },
        ],
        windows: { tall: [0.8, 0.45, 0.15], low: [0.65, 0.4, 0.12], nightlife: 0.3 },
    },
    colors: { sign: '#7a3a22', taxi: '#e8c060', taxis: ['#e8c060', '#f2f2ee'], police: ['#e8e0cc', '#6a3a1c', '#c8a040'] },
    landmarks: [
        { id: 'rm_arch', name: 'The Red Mesa Arch', ...at(800, 4254.9), yaw: 1.5708, build: 'arch', sign: 'WELCOME TO RED MESA', width: 30, onRoad: true },
        { id: 'rm_church', name: 'Mission Santa Brigida', ...at(3410, 3600), yaw: 0, build: 'church', sign: 'SANTA BRIGIDA', clear: 18, r: 12 },
        { id: 'rm_watertower', name: 'The Town Water Tank', ...at(3710, 3835), build: 'watertower', sign: 'RED MESA', clear: 10, r: 6 },
        { id: 'rm_depot', name: 'Red Mesa Depot', ...at(3550, 4620), yaw: 0, build: 'depot', sign: 'RED MESA', clear: 34, flat: 32, flatEdge: 20, r: 30 },
        { id: 'rm_motel', name: 'The Starlite Motor Court', ...at(5325, 4110), yaw: 0, build: 'motel', sign: 'STARLITE', clear: 30, r: 24 },
        { id: 'rm_motel2', name: 'Painted Desert Motel', ...at(6075, 4095), yaw: 0, build: 'motel', sign: 'PAINTED DESERT', clear: 30, r: 24 },
        { id: 'rm_diner', name: 'The Hubcap Diner', ...at(5575, 4290), yaw: Math.PI, build: 'diner', sign: 'HUBCAP DINER', clear: 22, r: 16 },
        { id: 'rm_gas', name: 'Mesa Fuel and Supply', ...at(4830, 4290), yaw: Math.PI, build: 'gasstation', sign: 'MESA FUEL', clear: 18, r: 14 },
        { id: 'rm_mine', name: 'Blue Vein Mine', ...at(1880, 1800), yaw: 0.4, build: 'mine', sign: 'BLUE VEIN MINE', clear: 26, flat: 22, flatEdge: 20, r: 18 },
        { id: 'rm_rodeo', name: 'Red Mesa Rodeo Ground', ...at(5080, 5150), build: 'grandstand', sign: 'RED MESA RODEO', clear: 50, flat: 44, flatEdge: 30, r: 40 },
        { id: 'rm_radio', name: 'KRMS Radio Mast', ...at(7760, 2500), build: 'radiotower', height: 80, clear: 10, r: 6 },
        { id: 'rm_dam', name: 'Paloma Dam', ...at(6850, 1175), yaw: 0, build: 'dam', sign: 'PALOMA DAM 1938', length: 180, height: 16, onRoad: true },
        { id: 'rm_hangar', name: 'Red Mesa Air Service', ...at(6500, 6115), yaw: 0, build: 'barn', sign: 'RED MESA AIR', clear: 30, r: 22 },
        { id: 'rm_barn', name: 'Lazy J Ranch', ...at(1350, 5450), yaw: 0.3, build: 'barn', sign: 'LAZY J RANCH', clear: 30, r: 22 },
        { id: 'rm_windmill1', name: 'Coyote Ranch Windmill', ...at(1000, 6550), build: 'ranchmill', clear: 8, r: 6 },
        { id: 'rm_windmill2', name: 'Sentinel Windmill', ...at(3700, 7350), build: 'ranchmill', clear: 8, r: 6 },
        { id: 'rm_windmill3', name: 'Mesquite Flats Windmill', ...at(6400, 7550), build: 'ranchmill', clear: 8, r: 6 },
        { id: 'rm_chimney', name: 'Chimney Rock', ...at(2650, 5350), build: 'mesa', size: 1.2, clear: 60, r: 45 },
        { id: 'rm_anvil', name: 'Anvil Butte', ...at(6950, 3750), build: 'mesa', size: 1.5, clear: 70, r: 55 },
        { id: 'rm_saddle', name: 'Saddle Rock', ...at(4550, 6750), build: 'mesa', size: 1.1, clear: 55, r: 42 },
    ],
    lines: {
        'ped.greet': ['Hot one today.', 'Afternoon. Watch the wash if it starts to rain.', 'The diner has green chile on Thursdays.', 'You lost? Most folks are just passing through.'],
        'ped.weather': [{ t: 'Here comes the monsoon. Stay out of the wash.', w: 'rain' }, { t: 'Dust coming in off the flats. Roll your windows up.', w: 'fog' }],
        'driver.honk': ['It is a two-lane road, partner!', 'Pass on the straight, not the curve!'],
        'shop.thanks': ['Thanks. Drink some water out there.', 'Come back through anytime.'],
    },
    radio: { all: ['KRMS, the voice of the high desert: rodeo Saturday at the fairground, gates at four, and the Hubcap is doing pie at cost.', 'Road report: a cattle guard is out on Ranch Road, and the county says flash flood watch for Coyote Wash after three.'] },
    // the four of Red Mesa (the order is the game's: a driver, a strong man, a shot, a quiet hand; the first and third are
    // women, the second and fourth men). All invented: no real person's name or likeness.
    cast: [
        {
            id: 'rm_araceli', name: 'Araceli Benavidez', short: 'Celi', age: 34,
            story: 'Drove the big haul trucks down the switchbacks of the Blue Vein pit for eight years and won the dirt track at the fairground three summers running; the mine shut, the track went quiet, and she still knows every washboard road in the county by feel.',
            face: 'A woman of thirty-four, warm brown skin, black hair cut to the jaw, dark eyes with sun lines at the corners, a silver stud in one ear; quick, wiry and always moving.',
            look: { skin: 0xb88a64, shirt: 0xc8642a, pants: 0x2a3a5a, hair: 0x18120c, height: 0.98, width: 0.95, build: 0.98, belly: 1, female: true, hairStyle: 1, sleeves: 0, shorts: false, shoes: 0x6a4a2a },
            own: { name: 'Burnt-orange tee, blue jeans and tan boots' },
            person: { wear: { top: 'tee_orange', legs: 'jeans_blue', shoes: 'boots_tan', hat: 'cap_white', glasses: 'shades_aviator' }, height: 0.97, body: { age: 0.18, muscle: 0.55, weight: 0.38, race: [0.55, 0.1, 0.35], cup: 0.45 }, tone: [0.88, 0.72, 0.56], hairStyle: 'bob', hairColor: 0x18120c, browColor: 0x18120c, voice: 1 },
            skills: { driving: 0.96, shooting: 0.3, stealth: 0.4, strength: 0.45 },
            money: 800, car: { kind: 'pickup', paint: 0xc8642a, finish: 'matte', rim: 'five', rimColor: 0x1a1a1a, tint: 0.3, tune: {} },
            kit: [['glock17', 2]], home: 0, haunt: 'taxi', doing: 'by the fuel pumps, checking the air in a dusty tyre',
        },
        {
            id: 'rm_lucius', name: 'Lucius Tafoya', short: 'Lute', age: 45,
            story: 'Rode bulls for twelve seasons and then hauled hay and fence posts for every ranch from the wash to the county line; a bad fall ended the riding and the drought ended the hauling, but he can still throw a hay bale over a pickup.',
            face: 'A big man of forty-five, sun-dark brown skin, a black moustache going grey, a crooked nose broken twice, hair cropped short under a straw hat; a chest like a water barrel.',
            look: { skin: 0xa8784e, shirt: 0x3a5a8a, pants: 0x3a3028, hair: 0x1a1410, height: 1.07, width: 1.16, build: 1.3, belly: 1.1, female: false, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x5a3a22 },
            own: { name: 'Denim work shirt, canvas trousers and roper boots' },
            person: { wear: { top: 'jacket_denim', legs: 'work_tan', shoes: 'boots_brown', hat: 'cap_olive' }, height: 1.06, body: { age: 0.34, muscle: 0.9, weight: 0.74, race: [0.5, 0.15, 0.35] }, tone: [0.82, 0.64, 0.48], hairStyle: 'short', hairColor: 0x1a1410, browColor: 0x1a1410, beard: 'moustache', stubble: 0.7, scar: true, voice: 0.9 },
            skills: { driving: 0.45, shooting: 0.4, stealth: 0.2, strength: 0.97 },
            money: 1100, car: { kind: 'pickup', paint: 0x3a5a8a, finish: 'gloss', rim: 'five', rimColor: 0xc8ccd0, tint: 0.2, tune: {} },
            kit: [['bat', 0], ['crowbar', 0]], home: 3, haunt: 'chop', doing: 'at the feed store, loading sacks two at a time',
        },
        {
            id: 'rm_zenaida', name: 'Zenaida Orozco', short: 'Zen', age: 39,
            story: 'Won the long-range match at the county fair so many years in a row they named the trophy after her; she guides elk hunters up on the plateau in the autumn and runs the range behind the gun shop the rest of the year.',
            face: 'A woman of thirty-nine, olive skin freckled by the sun, long dark-brown hair in a single braid, grey-green eyes that do not blink much, a thin scar along the jaw; lean and very still.',
            look: { skin: 0xc89a72, shirt: 0x6a5a3a, pants: 0x3a3a30, hair: 0x2a1a10, height: 1.0, width: 0.94, build: 0.95, belly: 1, female: true, hairStyle: 3, sleeves: 1, shorts: false, shoes: 0x4a3222 },
            own: { name: 'Olive field shirt, cargo trousers and hiking boots' },
            person: { wear: { top: 'field_olive', legs: 'cargo_olive', shoes: 'hikers_brown', hat: 'cap_navy' }, height: 1.0, body: { age: 0.26, muscle: 0.58, weight: 0.34, race: [0.7, 0.05, 0.25], cup: 0.4 }, tone: [0.92, 0.76, 0.6], hairStyle: 'ponytail', hairColor: 0x2a1a10, browColor: 0x2a1a10, freckles: 0.5, scar: true, voice: 1 },
            skills: { driving: 0.5, shooting: 0.97, stealth: 0.55, strength: 0.45 },
            money: 1600, car: { kind: 'suv', paint: 0x6a5a3a, finish: 'matte', rim: 'five', rimColor: 0x2a2a2a, tint: 0.3, tune: {} },
            kit: [['glock17', 2], ['r700', 2]], home: 2, haunt: 'gunshop', doing: 'outside the gun shop, cleaning a scope in the shade',
        },
        {
            id: 'rm_cyprian', name: 'Cyprian Ashdown', short: 'Cy', age: 54,
            story: 'Was the last electrician at the Blue Vein mine and the one who switched the lights off when it closed; he still has the keys to half the county, and the ones he does not have he can make in an afternoon.',
            face: 'A thin man of fifty-four, pale sun-spotted skin, a grey crew cut, a long jaw, reading glasses on a cord, a pencil in his shirt pocket; quiet, patient and easy to forget.',
            look: { skin: 0xe0bc9c, shirt: 0xc8b48a, pants: 0x4a4a44, hair: 0xa0a0a0, height: 0.95, width: 0.9, build: 0.88, belly: 0.98, female: false, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x2a2a2a },
            own: { name: 'Sand work shirt, grey trousers and black boots' },
            person: { wear: { top: 'shirt_sand', legs: 'work_black', shoes: 'boots_black', hat: 'cap_white', glasses: 'specs_plain' }, height: 0.94, body: { age: 0.44, muscle: 0.34, weight: 0.32, race: [1, 0, 0] }, tone: [1.0, 0.88, 0.8], hairStyle: 'short', hairColor: 0xa0a0a0, browColor: 0x8a8a8a, beard: 'none', stubble: 0.3, voice: 1.04 },
            skills: { driving: 0.5, shooting: 0.3, stealth: 0.95, strength: 0.3 },
            money: 2100, car: { kind: 'van', paint: 0xd8ccb0, finish: 'gloss', rim: 'five', rimColor: 0x2a2a2a, tint: 0.4, tune: {} },
            kit: [['knife', 0], ['lockpick', 0]], home: 1, haunt: 'hardware', doing: 'at the hardware store, filing a key at the counter',
        },
    ],
};
