// Pine Crest (round 31, Content pack): an original mountain town in a high valley of the Rockies. Everything the game
// needs to know about the region that is not in its map data. The map data (web/models/regions/pinecrest.bin.gz, made
// by web/tools/city/synth.mjs from web/tools/city/designs/pinecrest.mjs and the shared converter) is in the Content
// pack only: without the pack the region is listed as "with the Content pack" and cannot be chosen.
//
// The place: Clearwater Creek winds down the valley from the north-west to the south-east; an old silver-mining town
// on its flats (Main Street, the depot, the water tower), cabins on the contour roads either side, a ski village under
// Crest Peak with its chairlift, Silver Lake behind its dam in a side valley, a lumber mill, the rodeo grounds, hot
// springs, and the Eagle Pass road switchbacking up to a fire lookout. Every name is invented.
// docs/ADDING-A-CITY.md explains every field. Plain data (node.js reads it too). No imports.

const A = { w: -106.45, e: -106.357, s: 39.60, n: 39.672 };
const P = (A.s + A.n) / 2 * Math.PI / 180, KX = 111412.84 * Math.cos(P) - 93.5 * Math.cos(3 * P), KZ = 111132.92 - 559.82 * Math.cos(2 * P) + 1.175 * Math.cos(4 * P);
const at = (x, z) => ({ lat: +(A.n - z / KZ).toFixed(6), lon: +(A.w + x / KX).toFixed(6) });
const pt = (x, z) => { const p = at(x, z); return [p.lat, p.lon]; };

export default {
    id: 'pinecrest',
    name: 'Pine Crest',
    state: 'Colorado',
    ready: true,
    pack: 'content',
    kind: 'mountains',
    blurb: 'A silver-mining town in a high valley: Main Street, a ski hill and its chairlift, a lake behind a dam, cabins in the pines and a switchback pass.',
    area: A,
    minArea: 30,
    districts: [
        { name: 'Main Street', ...at(3650, 3450), kind: 'old', color: '#c8805a', landmark: 'the false-front shops and the water tower', rise: 'low', more: [pt(3300, 3300), pt(4000, 3600)] },
        { name: 'Depot Row', ...at(4350, 3950), kind: 'foundry', color: '#86705e', landmark: 'the railway depot and the freight sheds', rise: 'low' },
        { name: 'Riverbend', ...at(2850, 3250), kind: 'blocks', color: '#a8906a', landmark: 'the condos by the creek', rise: 'low' },
        { name: 'Aspen Heights', ...at(3500, 2600), kind: 'villas', color: '#8fb878', landmark: 'the big log houses above town', more: [pt(4300, 3000), pt(2800, 2500)] },
        { name: 'Ski Village', ...at(2450, 3900), kind: 'midtown', color: '#6f8fe0', landmark: 'the chairlift, the lodge and the rental shops', rise: 'mid' },
        { name: 'Timberline', ...at(1700, 3350), kind: 'villas', color: '#7faa70', landmark: 'the cabins in the pines', more: [pt(1100, 2900), pt(2100, 3700)] },
        { name: 'Glory Gulch', ...at(1100, 2300), kind: 'villas', color: '#b0a070', landmark: 'the old silver mine', more: [pt(700, 1700)] },
        { name: 'Eagle Pass', ...at(3600, 1500), kind: 'villas', color: '#98b078', landmark: 'the switchbacks to the fire lookout', more: [pt(3300, 900), pt(3900, 2000)] },
        { name: 'Silver Lake', ...at(5950, 2750), kind: 'marina', color: '#5aa0c0', landmark: 'the dam and the ranger station', more: [pt(5100, 2300), pt(6900, 2600)] },
        { name: 'Hot Springs', ...at(5000, 3550), kind: 'villas', color: '#c87a6a', landmark: 'the steaming pools', more: [pt(5200, 3200)] },
        { name: 'Fairgrounds', ...at(4900, 4550), kind: 'civic', color: '#80b4a0', landmark: 'the rodeo arena and the school', rise: 'low' },
        { name: 'Mill Flats', ...at(5900, 4900), kind: 'industry', color: '#8e6a52', landmark: 'the lumber mill and its log decks', more: [pt(6300, 5400)] },
        { name: 'Elk Meadow', ...at(7100, 5600), kind: 'villas', color: '#a4c48c', landmark: 'the ranches and the airstrip', more: [pt(7600, 6400), pt(6700, 6100)] },
        { name: 'Lower Valley', ...at(6600, 6600), kind: 'villas', color: '#9cc083', landmark: 'the river ranches', more: [pt(5800, 5900), pt(7300, 7300)] },
        { name: 'Clearwater West', ...at(800, 1900), kind: 'villas', color: '#8fc0a0', landmark: 'the trout ponds at the head of the valley', more: [pt(300, 1300)] },
    ],
    belt: {
        depth: 1700,
        roll: 1.2,
        n: { name: 'Eagle Ridge Forest', kind: 'forest', color: '#4f7a4a', landmark: 'the pine forest on the ridge' },
        e: { name: 'Silver Ridge', kind: 'forest', color: '#557a4a', landmark: 'the forest above the lake' },
        s: { name: 'Crest Peak Wilderness', kind: 'forest', color: '#4a6e46', landmark: 'the wilderness behind the ski hill' },
        w: { name: 'Clearwater Headwaters', kind: 'forest', color: '#5a7e4e', landmark: 'the forest at the head of the creek' },
        rim: 'mountains',
    },
    waters: [
        { name: 'Clearwater Creek', ...at(900, 1800) }, { name: 'Clearwater Creek', ...at(3600, 3500) }, { name: 'Clearwater Creek', ...at(6500, 5300) },
        { name: 'Silver Lake', ...at(6200, 2050) }, { name: 'Silver Creek', ...at(6250, 3050) },
    ],
    flights: [{ name: 'Pine Crest Airstrip', ...at(7350, 5150) }],
    start: at(3650, 3450),
    police: 'Pine Crest Marshal\'s Office',
    biome: { trees: 'temperate', treeMap: { PALM: 'PINE', SABAL: 'PINE', MANGROVE: 'PINE', BALDCYPRESS: 'PINE', CACTUS: 'PINE', LIVEOAK: 'BROAD', CYPRESS: 'PINE' }, ground: 'mountain meadow and pine needles', beyond: 'the high peaks', canopy: 0.85,
        groundColors: { villas: [84, 120, 66], old: [112, 108, 92], midtown: [104, 110, 96], civic: [90, 128, 70], industry: [118, 110, 96], foundry: [116, 108, 94], marina: [86, 122, 70], blocks: [92, 118, 76], forest: [52, 82, 48], woods: [56, 88, 50] },
        grounds: { dirt: [112, 96, 74], path: [150, 140, 120], gravel: [140, 138, 130] }, scree: [180, 260] },
    // high and cold: deep snow from November to April, bright cold days, summer thunderstorms, a hot dry wind can light
    // the forest in late summer
    weather: { climate: 'temperate', rain: 0.55, tmeanYear: 4, tswing: 11, snow: true, hurricanes: false, tornado: false, quake: false, wildfire: true, flood: false, cloudburst: true,
        seasons: { leaf: 0.5, snow: 30, light: true } },
    night: {
        glows: [
            { at: 'pc_lodge', off: [0, 8, 0], w: 50, h: 20, color: '#ffd8a0', k: 0.8, mode: 'wash' },
            { at: 'pc_diner', off: [0, 10, 12], w: 12, h: 8, color: '#ff4a3a', k: 1.0 },
            { at: 'pc_motel', off: [-24, 10, 16], w: 10, h: 8, color: '#ff4a8a', k: 0.9 },
            { at: 'pc_lookout', off: [0, 18, 0], w: 6, h: 6, color: '#ff3030', k: 1.2 },
            { at: 'pc_radio', off: [0, 70, 0], w: 6, h: 6, color: '#ff2020', k: 1.2 },
            { at: 'pc_dam', off: [0, 2, 0], w: 220, h: 10, color: '#f4f0d8', k: 0.4, mode: 'wash' },
        ],
        windows: { tall: [0.9, 0.5, 0.2], low: [0.7, 0.45, 0.15], nightlife: 0.35 },
    },
    colors: { sign: '#3a5a2a', taxi: '#f2f2ee', taxis: ['#2a5a3a', '#f2f2ee'], police: ['#3a2a1c', '#e8dcc0', '#c8a040'] },
    landmarks: [
        { id: 'pc_arch', name: 'The Welcome Arch', ...at(1105, 2161), yaw: 0.885, build: 'arch', sign: 'WELCOME TO PINE CREST', width: 30, onRoad: true },
        { id: 'pc_lift', name: 'Crest Peak Chairlift', ...at(2380, 4080), yaw: -0.6, build: 'chairlift', towers: 8, step: 70, sign: 'CREST PEAK LIFT', clear: 30, r: 14 },
        { id: 'pc_lodge', name: 'Summit Lodge', ...at(2620, 3960), yaw: 0.3, build: 'lodge', sign: 'SUMMIT LODGE', clear: 36, flat: 30, flatEdge: 24, r: 26 },
        { id: 'pc_dam', name: 'Silver Lake Dam', ...at(6300, 2640), yaw: 0, build: 'dam', sign: 'SILVER LAKE DAM 1931', length: 200, height: 20, onRoad: true },
        { id: 'pc_ranger', name: 'Silver Lake Ranger Station', ...at(5600, 2700), build: 'ranger', sign: 'SILVER LAKE RANGERS', clear: 20, r: 14 },
        { id: 'pc_lookout', name: 'Eagle Point Lookout', ...at(3700, 760), build: 'lookout', clear: 14, flat: 14, flatEdge: 20, r: 10 },
        { id: 'pc_mine', name: 'Old Glory Mine', ...at(1250, 2550), yaw: 0.6, build: 'mine', sign: 'OLD GLORY MINE', clear: 26, flat: 22, flatEdge: 20, r: 18 },
        { id: 'pc_springs', name: 'Clearwater Hot Springs', ...at(5050, 3400), build: 'hotsprings', sign: 'CLEARWATER HOT SPRINGS', clear: 30, flat: 26, flatEdge: 20, r: 24 },
        { id: 'pc_depot', name: 'Pine Crest Depot', ...at(4250, 3850), yaw: 0.45, build: 'depot', sign: 'PINE CREST', clear: 34, flat: 32, flatEdge: 20, r: 30 },
        { id: 'pc_watertower', name: 'The Town Water Tower', ...at(3800, 3300), build: 'watertower', sign: 'PINE CREST', clear: 10, r: 6 },
        { id: 'pc_church', name: 'St. Barbara\'s Chapel', ...at(3350, 3050), yaw: 0.5, build: 'church', sign: 'ST BARBARA', clear: 18, r: 12 },
        { id: 'pc_rodeo', name: 'Pine Crest Rodeo Grounds', ...at(4950, 4700), build: 'grandstand', sign: 'PINE CREST RODEO', clear: 50, flat: 44, flatEdge: 30, r: 40 },
        { id: 'pc_diner', name: 'Switchback Diner', ...at(3050, 3650), yaw: 0.5, build: 'diner', sign: 'SWITCHBACK', clear: 22, r: 16 },
        { id: 'pc_motel', name: 'Timberline Motel', ...at(2150, 3050), yaw: 0.6, build: 'motel', sign: 'TIMBERLINE', clear: 30, r: 24 },
        { id: 'pc_gas', name: 'Crest Fuel', ...at(4600, 4250), yaw: 0.5, build: 'gasstation', sign: 'CREST FUEL', clear: 18, r: 14 },
        { id: 'pc_radio', name: 'Silver Ridge Radio Mast', ...at(7500, 3500), build: 'radiotower', height: 70, clear: 10, r: 6 },
        { id: 'pc_mill', name: 'Clearwater Lumber Mill', ...at(5950, 5000), yaw: 0.7, build: 'barn', sign: 'CLEARWATER LUMBER', clear: 30, r: 22 },
    ],
    lines: {
        'ped.greet': ['Morning. Mind the ice on the bridge.', 'You up for the lift today?', 'Elk on the road by the lake again.', 'Fresh snow up top, they say.'],
        'ped.weather': [{ t: 'Snow is coming down hard. Chains on if you are going up the pass.', w: 'snow' }, { t: 'Afternoon storm. Always the afternoon up here.', w: 'rain' }],
        'driver.honk': ['It is a mountain road, not a racetrack!', 'Use a pull-out, would you?'],
        'shop.thanks': ['Thanks. Stay warm out there.', 'Come back when the powder is good.'],
    },
    radio: { all: ['Pine Crest community radio: the lift opens at nine, the pass is open with chains, and the diner has pie.', 'Road report: rock fall cleared on Eagle Pass. Drive slow by the lake, the elk are crossing.'] },
    // the four of Pine Crest (the order is the game's: a driver, a strong man, a shot, a quiet hand; the first and third are
    // women, the second and fourth men). All invented: no real person's name or likeness.
    cast: [
        {
            id: 'pc_greta', name: 'Greta Halvorsen', short: 'Greta', age: 33,
            story: 'Drove the county ambulance up and down Eagle Pass for nine winters, chains on, lights going, and never lost a patient on the road; the county sold the ambulance service to a company from the city that does not drive in snow.',
            face: 'A woman of thirty-three, wind-burned fair skin, straight wheat-blonde hair under a knitted band, pale blue eyes, freckles across the nose; strong and compact.',
            look: { skin: 0xe8c4a4, shirt: 0x2a5a3a, pants: 0x3a3a40, hair: 0xc8a868, height: 0.99, width: 0.97, build: 1.0, belly: 1, female: true, hairStyle: 1, sleeves: 1, shorts: false, shoes: 0x4a3222 },
            own: { name: 'Green fleece, dark work trousers and hiking boots' },
            person: { wear: { top: 'field_olive', legs: 'work_black', shoes: 'hikers_brown', hat: 'beanie_mustard' }, height: 0.98, body: { age: 0.16, muscle: 0.62, weight: 0.42, race: [1, 0, 0], cup: 0.45 }, tone: [1.02, 0.92, 0.84], hairStyle: 'long', hairColor: 0xc8a868, browColor: 0x9a7a48, freckles: 0.6, voice: 1 },
            skills: { driving: 0.95, shooting: 0.3, stealth: 0.4, strength: 0.5 },
            money: 900, car: { kind: 'suv', paint: 0x2a5a3a, finish: 'matte', rim: 'five', rimColor: 0x1a1a1a, tint: 0.3, tune: {} },
            kit: [['glock17', 2]], home: 0, haunt: 'taxi', doing: 'by the depot, scraping ice off a windscreen',
        },
        {
            id: 'pc_bo', name: 'Bodhan Kettleman', short: 'Bo', age: 47,
            story: 'Felled timber and ran the log decks at the mill for twenty-five years and can still lift the back of a pickup off the ground; the mill went to half shifts when the new owners came, and he was the first half to go.',
            face: 'A huge man of forty-seven, ruddy weathered skin, a thick red-brown beard going grey at the chin, a broken nose, hair cut short; enormous hands, broad as a door.',
            look: { skin: 0xd8a888, shirt: 0xa82a24, pants: 0x2a3a4a, hair: 0x6a3a22, height: 1.08, width: 1.18, build: 1.34, belly: 1.12, female: false, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x3a2a1c },
            own: { name: 'Red check shirt, braces and canvas work trousers' },
            person: { wear: { top: 'check_red', legs: 'work_tan', shoes: 'boots_brown', hat: 'cap_olive' }, height: 1.07, body: { age: 0.36, muscle: 0.9, weight: 0.76, race: [1, 0, 0] }, tone: [1.04, 0.86, 0.78], hairStyle: 'short', hairColor: 0x6a3a22, browColor: 0x6a3a22, beard: 'shortbeard', stubble: 0.9, scar: true, voice: 0.92 },
            skills: { driving: 0.45, shooting: 0.4, stealth: 0.2, strength: 0.97 },
            money: 1200, car: { kind: 'pickup', paint: 0x7a2a20, finish: 'gloss', rim: 'five', rimColor: 0xc8ccd0, tint: 0.2, tune: {} },
            kit: [['bat', 0], ['crowbar', 0]], home: 3, haunt: 'chop', doing: 'at the mill gate, sharpening a chain',
        },
        {
            id: 'pc_ximena', name: 'Ximena Ybarra', short: 'Mena', age: 38,
            story: 'Raced the biathlon for her country for six seasons, skiing hard and then holding a rifle still at the range with her heart going like a drum; now she guides hunters in the autumn and teaches beginners on the bunny slope in the winter.',
            face: 'A woman of thirty-eight, olive-brown skin, black hair in a thick plait, dark watchful eyes, a thin white scar through one eyebrow; lean, long-legged and very still.',
            look: { skin: 0xb8906a, shirt: 0x1c2c48, pants: 0x2a2a2a, hair: 0x14100c, height: 1.0, width: 0.94, build: 0.95, belly: 1, female: true, hairStyle: 3, sleeves: 1, shorts: false, shoes: 0x1a1a1a },
            own: { name: 'Navy racing jacket, black ski trousers' },
            person: { wear: { top: 'gilet_navy', legs: 'leggings_black', shoes: 'boots_black', hat: 'beanie_navy' }, height: 1.0, body: { age: 0.26, muscle: 0.6, weight: 0.32, race: [0.55, 0.05, 0.4], cup: 0.4 }, tone: [0.86, 0.72, 0.58], hairStyle: 'ponytail', hairColor: 0x14100c, browColor: 0x14100c, scar: true, voice: 1 },
            skills: { driving: 0.5, shooting: 0.97, stealth: 0.55, strength: 0.45 },
            money: 1700, car: { kind: 'hatch', paint: 0x1c2c48, finish: 'metallic', rim: 'five', rimColor: 0x2a2a2a, tint: 0.3, tune: {} },
            kit: [['glock17', 2], ['r700', 2]], home: 2, haunt: 'gunshop', doing: 'outside the outfitters, waxing a pair of skis',
        },
        {
            id: 'pc_wendell', name: 'Wendell Pike', short: 'Dell', age: 52,
            story: 'Kept the chairlift and every motor, relay and lock in the ski village running for twenty years, mostly at three in the morning in a snowstorm; he has a key, or a way, into every building on the mountain.',
            face: 'A thin man of fifty-two, pale lined skin, grey hair sticking out under a cap, wire glasses mended with tape, a pencil behind the ear; small, quiet and easy to forget.',
            look: { skin: 0xe0c0a4, shirt: 0xd86a1a, pants: 0x3a3a3a, hair: 0x9a9a9a, height: 0.94, width: 0.9, build: 0.88, belly: 0.98, female: false, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x2a2a2a },
            own: { name: 'Orange lift-crew jacket and grey work trousers' },
            person: { wear: { top: 'hivis_jacket', legs: 'work_black', shoes: 'boots_black', hat: 'cap_navy', glasses: 'specs_plain' }, height: 0.93, body: { age: 0.42, muscle: 0.34, weight: 0.34, race: [1, 0, 0] }, tone: [1.0, 0.9, 0.84], hairStyle: 'short', hairColor: 0x9a9a9a, browColor: 0x7a7a7a, beard: 'none', stubble: 0.4, voice: 1.05 },
            skills: { driving: 0.5, shooting: 0.3, stealth: 0.95, strength: 0.3 },
            money: 2200, car: { kind: 'van', paint: 0xd8d4cc, finish: 'gloss', rim: 'five', rimColor: 0x2a2a2a, tint: 0.4, tune: {} },
            kit: [['knife', 0], ['lockpick', 0]], home: 1, haunt: 'hardware', doing: 'at the hardware store, sorting keys into a tin',
        },
    ],
};
