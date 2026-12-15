// Gull Isles (round 31, Content pack): an original chain of barrier islands off the North Carolina coast and the strip of
// mainland behind them. Everything the game needs to know about the region that is not in its map data. The map data
// (web/models/regions/gullisles.bin.gz, made by web/tools/city/synth.mjs from web/tools/city/designs/gullisles.mjs and
// the shared converter) is in the Content pack only: without the pack the region is listed as "with the Content pack"
// and cannot be chosen.
//
// The place: the mainland along the west with the fishing village of Mullet Cove round its little harbour, the seafood
// plant on Packer's Point, the crossroads, the pinewoods and a grass airstrip; Gull Sound behind the islands with its
// marsh hammocks; the Gull Causeway hopping over Reedy Hammock to Kittle Island (the beach town, its boardwalk and
// motels, holiday houses on stilts, a sound-side marina); the inlet bridge to Gannet Island (dunes, live-oak woods and
// the lighthouse on its point); a second causeway over Black Rush Marsh; and Pelican Key in the sound, reached by the
// ferry from the mainland (and by one narrow bridge). The Atlantic is open to the east. Every name is invented.
// docs/ADDING-A-CITY.md explains every field. Plain data (node.js reads it too). No imports.

const A = { w: -76.70, e: -76.612, s: 34.66, n: 34.732 };
const P = (A.s + A.n) / 2 * Math.PI / 180, KX = 111412.84 * Math.cos(P) - 93.5 * Math.cos(3 * P), KZ = 111132.92 - 559.82 * Math.cos(2 * P) + 1.175 * Math.cos(4 * P);
const at = (x, z) => ({ lat: +(A.n - z / KZ).toFixed(6), lon: +(A.w + x / KX).toFixed(6) });
const pt = (x, z) => { const p = at(x, z); return [p.lat, p.lon]; };

export default {
    id: 'gullisles',
    name: 'Gull Isles',
    state: 'North Carolina',
    ready: true,
    pack: 'content',
    kind: 'islands',
    blurb: 'Barrier islands and a fishing coast: causeways over the marsh, a beach town with a boardwalk and motels, a lighthouse on the point, a ferry to a quiet key.',
    area: A,
    minArea: 30,
    districts: [
        { name: 'Mullet Cove', ...at(1950, 2450), kind: 'old', color: '#c8805a', landmark: 'the fishing village round the harbour', rise: 'low', more: [pt(1750, 2150), pt(2000, 2950)] },
        { name: 'Cove Docks', ...at(2420, 2020), kind: 'port', color: '#86705e', landmark: 'the fish docks and the net sheds', rise: 'low', more: [pt(2450, 2880)] },
        { name: 'Packer\'s Point', ...at(2200, 1250), kind: 'industry', color: '#8e6a52', landmark: 'the seafood plant and its ice house', more: [pt(1900, 900)] },
        { name: 'Shad Crossing', ...at(1250, 1950), kind: 'civic', color: '#80b4a0', landmark: 'the crossroads, the chapel and the water tower', rise: 'low' },
        { name: 'Needlerush Shore', ...at(700, 1000), kind: 'villas', color: '#9cc083', landmark: 'the houses along the north shore', more: [pt(1300, 750), pt(300, 1500)] },
        { name: 'Sound Haven', ...at(1100, 3600), kind: 'villas', color: '#8fb878', landmark: 'the quiet lanes behind the sound', more: [pt(500, 2800), pt(1900, 3800), pt(600, 4200)] },
        { name: 'Loblolly', ...at(900, 5300), kind: 'villas', color: '#7faa70', landmark: 'the pinewoods and the farm stands', more: [pt(400, 4700), pt(1600, 5000), pt(500, 6000), pt(700, 7350), pt(1700, 7300)] },
        { name: 'Ferry Landing', ...at(2450, 5900), kind: 'marina', color: '#5aa0c0', landmark: 'the ferry slip to Pelican Key', more: [pt(2400, 5200)] },
        { name: 'Wingate Field', ...at(1300, 6750), kind: 'foundry', color: '#a09070', landmark: 'the grass airstrip and its hangars', more: [pt(2000, 6800)] },
        { name: 'Reedy Hammock', ...at(3400, 1800), kind: 'villas', color: '#a8b880', landmark: 'the marsh island under the causeway' },
        { name: 'Kittle Beach', ...at(5130, 2300), kind: 'deco', color: '#e0a070', landmark: 'the boardwalk, the pier and the motels', rise: 'low', more: [pt(5100, 1750), pt(5150, 2850)] },
        { name: 'Kittle Village', ...at(4550, 2150), kind: 'old', color: '#c09060', landmark: 'the shops on the sound side', rise: 'low', more: [pt(4600, 2750)] },
        { name: 'Stilt Row', ...at(4750, 1050), kind: 'villas', color: '#d0b890', landmark: 'the holiday houses up on stilts', more: [pt(4600, 600), pt(4950, 1400)] },
        { name: 'Soundside Marina', ...at(4750, 3450), kind: 'marina', color: '#6ab0c8', landmark: 'the boat slips on the sound', more: [pt(5200, 3550)] },
        { name: 'Gannet Dunes', ...at(5250, 4800), kind: 'villas', color: '#d8c890', landmark: 'the beach houses behind the dunes', more: [pt(5350, 5400)] },
        { name: 'Live Oak Woods', ...at(5250, 6200), kind: 'villas', color: '#6a9a5a', landmark: 'the maritime forest', more: [pt(5100, 5800), pt(5450, 6700)] },
        { name: 'Lighthouse Point', ...at(5300, 7250), kind: 'civic', color: '#e0e0d0', landmark: 'the striped lighthouse on the point' },
        { name: 'Pelican Key', ...at(3900, 6150), kind: 'marina', color: '#78b8a8', landmark: 'the car-free key and its ferry slip' },
    ],
    // the mainland's side only: the north, east and south edges are open water
    belt: {
        depth: 1700,
        roll: 0.4,
        w: { name: 'Juniper Pocosin', kind: 'woods', color: '#557a4a', landmark: 'the pine flats and the tobacco barns inland' },
        rim: 'forest',
    },
    waters: [
        { name: 'the Atlantic', ...at(7000, 2500) }, { name: 'the Atlantic', ...at(7000, 6000) }, { name: 'the Atlantic', ...at(6500, 300) },
        { name: 'Gull Sound', ...at(3400, 900) }, { name: 'Gull Sound', ...at(3400, 2800) }, { name: 'Gull Sound', ...at(3200, 5300) }, { name: 'Gull Sound', ...at(3700, 7300) },
        { name: 'Kittle Inlet', ...at(5250, 4050) },
        { name: 'Mullet Cove Harbor', ...at(2420, 2450) },
    ],
    flights: [{ name: 'Wingate Field', ...at(1300, 6600) }],
    start: at(1950, 2450),
    police: 'Gull Isles Sheriff',
    // sabal palmettos and wind-bent live oaks by the water, loblolly pines inland, wax myrtle and sea oats on the dunes
    biome: { trees: 'temperate', treeMap: { PALM: 'SABAL', SABAL: 'SABAL', MANGROVE: 'LIVEOAK', BALDCYPRESS: 'BALDCYPRESS', CACTUS: 'SABAL', CYPRESS: 'PINE', BROAD: 'LIVEOAK' }, ground: 'sand and marsh mud', beyond: 'the pine flats inland and the open Atlantic', canopy: 0.55,
        groundColors: { villas: [112, 136, 82], old: [128, 124, 100], deco: [150, 140, 108], marina: [118, 134, 90], civic: [96, 138, 72], industry: [124, 118, 102], port: [122, 118, 106], foundry: [126, 120, 100], woods: [66, 100, 58], forest: [60, 96, 54] },
        grounds: { dirt: [140, 124, 96], path: [196, 184, 156], gravel: [160, 156, 144] }, beach: 4.2 },
    // hot, damp summers with thunder in the afternoons, mild winters, fog on the sound at dawn; hurricanes come up the
    // coast late in the summer and the low roads flood
    weather: { climate: 'humid', rain: 0.75, fogs: 0.45, tmeanYear: 17.5, tswing: 9, snow: false, hurricanes: true, tornado: false, quake: false, wildfire: false, flood: true, cloudburst: true,
        seasons: { leaf: 0.3, snow: 0, light: true } },
    night: {
        glows: [
            { at: 'gi_lighthouse', off: [0, 30, 0], w: 8, h: 8, color: '#fff4c0', k: 1.4, mode: 'beam' },
            { at: 'gi_boardwalk', off: [0, 5, 0], w: 40, h: 12, color: '#ffd8a0', k: 0.7, mode: 'wash' },
            { at: 'gi_diner', off: [0, 10, 12], w: 12, h: 8, color: '#ff4a3a', k: 1.0 },
            { at: 'gi_motel_seaoats', off: [-24, 10, 16], w: 10, h: 8, color: '#40e0d0', k: 0.9 },
            { at: 'gi_motel_dolphin', off: [-24, 10, 16], w: 10, h: 8, color: '#ff4a8a', k: 0.9 },
            { at: 'gi_pier', off: [0, 4, 70], w: 10, h: 6, color: '#ffe8b0', k: 0.6 },
            { at: 'gi_plant', off: [0, 12, 0], w: 50, h: 14, color: '#e8f0ff', k: 0.5, mode: 'wash' },
        ],
        windows: { tall: [0.8, 0.45, 0.15], low: [0.7, 0.4, 0.12], nightlife: 0.3 },
    },
    colors: { sign: '#1f4e6a', taxi: '#f4e8c8', taxis: ['#f4e8c8', '#2a7a9a'], police: ['#f0ece0', '#1f4e6a', '#c8a040'] },
    landmarks: [
        { id: 'gi_arch', name: 'The Gull Causeway Sign', ...at(2250, 1900), yaw: Math.PI / 2, build: 'arch', sign: 'WELCOME TO THE GULL ISLES', width: 30, onRoad: true },
        { id: 'gi_lighthouse', name: 'Gannet Point Light', ...at(5300, 7470), build: 'lighthouse', sign: 'GANNET POINT 1872', clear: 22, flat: 18, flatEdge: 20, r: 12 },
        { id: 'gi_boardwalk', name: 'Kittle Beach Boardwalk', ...at(5345, 2350), yaw: 0.067, build: 'boardwalk', sign: 'KITTLE BEACH BOARDWALK', length: 640, clear: 20, r: 20 },
        { id: 'gi_pier', name: 'Kittle Beach Fishing Pier', ...at(5400, 2600), yaw: Math.PI / 2, build: 'pier', sign: 'KITTLE PIER', length: 150, r: 10 },
        { id: 'gi_dock', name: 'Mullet Cove Fish Dock', ...at(2400, 2175), yaw: 0, build: 'pier', sign: 'FISH DOCK', length: 80, r: 8 },
        { id: 'gi_coop', name: 'The Fishermen\'s Co-op Dock', ...at(2480, 2790), yaw: Math.PI, build: 'pier', sign: 'CO-OP', length: 70, r: 8 },
        { id: 'gi_marina', name: 'Soundside Marina Docks', ...at(4410, 3250), yaw: -Math.PI / 2, build: 'pier', sign: 'SOUNDSIDE MARINA', length: 90, r: 8 },
        { id: 'gi_ferry', name: 'Mainland Ferry Landing', ...at(2830, 6000), yaw: Math.PI / 2, build: 'ferrydock', sign: 'PELICAN KEY FERRY', clear: 20, r: 16 },
        { id: 'gi_keyferry', name: 'Pelican Key Ferry Slip', ...at(3530, 6000), yaw: -Math.PI / 2, build: 'ferrydock', sign: 'PELICAN KEY', clear: 20, r: 16 },
        { id: 'gi_plant', name: 'Tarrow Seafood Company', ...at(2100, 1240), yaw: Math.PI, build: 'fishplant', sign: 'TARROW SEAFOOD CO', clear: 40, flat: 36, flatEdge: 20, r: 30 },
        { id: 'gi_motel_seaoats', name: 'Sea Oats Motel', ...at(5110, 2030), yaw: Math.PI / 2, build: 'motel', sign: 'SEA OATS', clear: 30, r: 24 },
        { id: 'gi_motel_dolphin', name: 'Dolphin Court Motel', ...at(5110, 2750), yaw: Math.PI / 2, build: 'motel', sign: 'DOLPHIN COURT', clear: 30, r: 24 },
        { id: 'gi_diner', name: 'Hush Puppy Diner', ...at(1250, 1945), yaw: Math.PI, build: 'diner', sign: 'HUSH PUPPY', clear: 22, r: 16 },
        { id: 'gi_church', name: 'Chapel of the Fishers', ...at(1150, 2210), yaw: 0, build: 'church', sign: 'CHAPEL OF THE FISHERS', clear: 18, r: 12 },
        { id: 'gi_watertower', name: 'Kittle Beach Water Tower', ...at(4700, 2510), build: 'watertower', sign: 'KITTLE BEACH', clear: 10, r: 6 },
        { id: 'gi_gas', name: 'Causeway Fuel', ...at(1600, 2120), yaw: 0, build: 'gasstation', sign: 'CAUSEWAY FUEL', clear: 18, r: 14 },
        { id: 'gi_radio', name: 'Wingate Radio Mast', ...at(700, 6900), build: 'radiotower', height: 60, clear: 10, r: 6 },
        { id: 'gi_hangar', name: 'Wingate Field Hangar', ...at(1700, 6650), yaw: Math.PI, build: 'hangar', sign: 'WINGATE FIELD', clear: 30, r: 22 },
    ],
    lines: {
        'ped.greet': ['Morning. Fish are running off the pier.', 'You come over the causeway? Traffic bad?', 'Mind the sand on the road by the dunes.', 'Ferry is late again. It is always late.', 'Hey there. Hot one today.'],
        'ped.weather': [{ t: 'Storm coming off the water. Pull the boats up.', w: 'rain' }, { t: 'Fog on the sound so thick you could fillet it.', w: 'fog' }, { t: 'Not a cloud. Beach day.', w: 'clear' }],
        'driver.honk': ['It is an island, there is nowhere to rush to!', 'Watch the causeway, it is one lane each way!'],
        'shop.thanks': ['Thank you, hon. Come back now.', 'Thanks. Mind the gulls, they steal fries.'],
    },
    radio: { all: ['Gull Isles radio: the Pelican Key ferry runs on the hour, small craft advisory on the sound after four, and the hush puppies at the diner are hot.', 'Tide report: high water at the inlet a little after two. Drive slow on the causeway, the herons do not move for anybody.'] },
    // the four of the Gull Isles (the order is the game's: a driver, a strong man, a shot, a quiet hand; the first and third
    // are women, the second and fourth men). All invented: no real person's name or likeness.
    cast: [
        {
            id: 'gi_corisande', name: 'Corisande Tull', short: 'Cori', age: 36,
            story: 'Drove the county wrecker across the causeway in every hurricane evacuation for twelve years, towing the stalled and the stuck off the low road with the water coming up; the county gave the contract to an outfit from Raleigh that will not cross in a blow.',
            face: 'A woman of thirty-six, sun-browned freckled skin, sandy hair cut short and bleached at the ends, grey-green eyes with deep laugh lines; wiry and quick.',
            look: { skin: 0xd8b090, shirt: 0x2a6a8a, pants: 0x3a3a40, hair: 0xc8a870, height: 0.98, width: 0.96, build: 0.98, belly: 1, female: true, hairStyle: 1, sleeves: 0, shorts: false, shoes: 0x4a3222 },
            own: { name: 'Teal T-shirt, black work trousers and boots' },
            person: { wear: { top: 'tee_teal', legs: 'work_black', shoes: 'boots_brown', hat: 'cap_navy' }, height: 0.97, body: { age: 0.2, muscle: 0.55, weight: 0.38, race: [1, 0, 0], cup: 0.4 }, tone: [0.98, 0.86, 0.74], hairStyle: 'bob', hairColor: 0xc8a870, browColor: 0x9a7a48, freckles: 0.7, voice: 1 },
            skills: { driving: 0.95, shooting: 0.3, stealth: 0.4, strength: 0.5 },
            money: 900, car: { kind: 'pickup', paint: 0x2a6a8a, finish: 'gloss', rim: 'five', rimColor: 0xc8ccd0, tint: 0.3, tune: {} },
            kit: [['glock17', 2]], home: 0, haunt: 'taxi', doing: 'by the causeway, hosing salt off a tow hook',
        },
        {
            id: 'gi_ransom', name: 'Ransom Pettigrew', short: 'Ranse', age: 44,
            story: 'Hauled shrimp nets and oyster cages off the boats of Mullet Cove since he was nineteen and can lift a full ice chest onto a truck by himself; the plant bought the boats, then sold them, and nobody bought him.',
            face: 'A huge man of forty-four, deep brown skin, a shaved head, a grey-flecked short beard, a gold tooth at the side, rope scars across both palms; broad as a doorway.',
            look: { skin: 0x6a4630, shirt: 0xe8e0c8, pants: 0x2a3a4a, hair: 0x1a1410, height: 1.07, width: 1.18, build: 1.32, belly: 1.1, female: false, hairStyle: 0, sleeves: 0, shorts: false, shoes: 0x2a2a2a },
            own: { name: 'Bib overalls over a vest and white fishing boots' },
            person: { wear: { top: 'overalls_navy', legs: 'work_tan', shoes: 'boots_black', hat: 'cap_white' }, height: 1.07, body: { age: 0.32, muscle: 0.92, weight: 0.74, race: [0, 0, 1] }, tone: [0.5, 0.36, 0.26], hairStyle: 'bald', hairColor: 0x1a1410, browColor: 0x1a1410, beard: 'shortbeard', stubble: 0.8, scar: true, voice: 0.9 },
            skills: { driving: 0.45, shooting: 0.4, stealth: 0.2, strength: 0.97 },
            money: 1200, car: { kind: 'van', paint: 0xe8e4dc, finish: 'gloss', rim: 'five', rimColor: 0x8a8a8a, tint: 0.2, tune: {} },
            kit: [['bat', 0], ['crowbar', 0]], home: 3, haunt: 'chop', doing: 'on the fish dock, mending a net',
        },
        {
            id: 'gi_temperance', name: 'Temperance Oakes', short: 'Tempe', age: 40,
            story: 'Grew up poling a skiff through the marsh and guided duck hunters out of a blind on Black Rush for twenty winters; she can drop a bird at sixty yards in a crosswind, and the season keeps getting shorter.',
            face: 'A woman of forty, warm tan skin, long dark-auburn hair in a loose braid, brown eyes narrowed against glare, a white scar across one knuckle; tall, lean and patient.',
            look: { skin: 0xc8946a, shirt: 0x4a5236, pants: 0x3a3a2a, hair: 0x5a2a1a, height: 1.01, width: 0.95, build: 0.96, belly: 1, female: true, hairStyle: 3, sleeves: 1, shorts: false, shoes: 0x4a3222 },
            own: { name: 'Olive field jacket, cargo trousers and hiking boots' },
            person: { wear: { top: 'field_olive', legs: 'cargo_olive', shoes: 'hikers_brown', hat: 'cap_olive' }, height: 1.01, body: { age: 0.28, muscle: 0.58, weight: 0.36, race: [0.7, 0, 0.3], cup: 0.45 }, tone: [0.86, 0.7, 0.56], hairStyle: 'ponytail', hairColor: 0x5a2a1a, browColor: 0x4a2414, scar: true, voice: 1 },
            skills: { driving: 0.5, shooting: 0.97, stealth: 0.55, strength: 0.45 },
            money: 1700, car: { kind: 'suv', paint: 0x4a5236, finish: 'matte', rim: 'five', rimColor: 0x2a2a2a, tint: 0.3, tune: {} },
            kit: [['glock17', 2], ['r700', 2]], home: 2, haunt: 'gunshop', doing: 'at the bait shop, cleaning a shotgun on the porch',
        },
        {
            id: 'gi_fenwick', name: 'Fenwick Lusk', short: 'Fen', age: 55,
            story: 'Kept the lighthouse lamp, the marine radios and every bilge pump on the islands working for thirty years, mostly on his back in the dark; he has a key, or a way, into every shed from the plant to the point.',
            face: 'A thin man of fifty-five, pale weathered skin, white hair in a short ponytail, half-moon glasses on a cord, a screwdriver in the shirt pocket; small, quiet and easy to miss.',
            look: { skin: 0xe4c4a8, shirt: 0x1c2c48, pants: 0x4a4a4a, hair: 0xe0e0e0, height: 0.94, width: 0.9, build: 0.88, belly: 0.98, female: false, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x2a2a2a },
            own: { name: 'Navy work shirt, grey trousers and deck boots' },
            person: { wear: { top: 'long_navy', legs: 'trousers_grey', shoes: 'boots_black', hat: 'beanie_navy', glasses: 'specs_plain' }, height: 0.93, body: { age: 0.46, muscle: 0.32, weight: 0.32, race: [1, 0, 0] }, tone: [1.0, 0.9, 0.84], hairStyle: 'ponytail', hairColor: 0xe0e0e0, browColor: 0xb0b0b0, beard: 'none', stubble: 0.5, voice: 1.05 },
            skills: { driving: 0.5, shooting: 0.3, stealth: 0.95, strength: 0.3 },
            money: 2200, car: { kind: 'hatch', paint: 0x8a9a8a, finish: 'gloss', rim: 'five', rimColor: 0x2a2a2a, tint: 0.4, tune: {} },
            kit: [['knife', 0], ['lockpick', 0]], home: 1, haunt: 'hardware', doing: 'at the hardware store, testing a radio on the counter',
        },
    ],
};
