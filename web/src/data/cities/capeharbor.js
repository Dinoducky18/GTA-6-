// Cape Harbor (round 31, Content pack): an original fishing harbour on a rugged stretch of the Oregon coast. Everything
// the game needs to know about the region that is not in its map data. The map data (web/models/regions/capeharbor.bin.gz,
// made by web/tools/city/synth.mjs from web/tools/city/designs/capeharbor.mjs and the shared converter) is in the Content
// pack only: without the pack the region is listed as "with the Content pack" and cannot be chosen.
//
// The place: the Pacific along the whole west edge; a basalt cape in the north with its lighthouse and the cliff-top Cape
// Highway with its pull-outs; a sheltered bay behind a long breakwater with the fishing harbour, the wharves and the
// cannery; the Salmonberry River coming out of the coast range to its mouth under the highway bridge; south of it the
// long beach town of Seafoam with its boardwalk, pier, surf shacks and motels; the bluffs and their lookout further south;
// sea stacks offshore; inland the spruce hills with the logging road, the lumber yard on the river and a small airfield.
// Every name is invented. docs/ADDING-A-CITY.md explains every field. Plain data (node.js reads it too). No imports.

const A = { w: -124.12, e: -124.02, s: 44.60, n: 44.672 };
const P = (A.s + A.n) / 2 * Math.PI / 180, KX = 111412.84 * Math.cos(P) - 93.5 * Math.cos(3 * P), KZ = 111132.92 - 559.82 * Math.cos(2 * P) + 1.175 * Math.cos(4 * P);
const at = (x, z) => ({ lat: +(A.n - z / KZ).toFixed(6), lon: +(A.w + x / KX).toFixed(6) });
const pt = (x, z) => { const p = at(x, z); return [p.lat, p.lon]; };

export default {
    id: 'capeharbor',
    name: 'Cape Harbor',
    state: 'Oregon',
    ready: true,
    pack: 'content',
    kind: 'coast',
    blurb: 'A fishing harbour behind a breakwater, a cliff-top highway to the lighthouse, a beach town with a pier and surf shacks, and spruce hills inland.',
    area: A,
    minArea: 30,
    districts: [
        { name: 'Harbor Town', ...at(4150, 3050), kind: 'old', color: '#c8805a', landmark: 'Front Street, the chapel and the water tower', rise: 'low', more: [pt(4450, 2800), pt(4400, 3350)] },
        { name: 'Netshed Row', ...at(3100, 3930), kind: 'port', color: '#86705e', landmark: 'the wharves, the net sheds and the cannery', more: [pt(2700, 3980), pt(3550, 3870)] },
        { name: 'Courthouse Hill', ...at(4600, 3800), kind: 'civic', color: '#80b4a0', landmark: 'the county courthouse and the clinic', rise: 'low' },
        { name: 'Cape Head', ...at(2500, 1500), kind: 'villas', color: '#98b078', landmark: 'the lighthouse and the cliff pull-outs', more: [pt(2850, 800), pt(2300, 1900)] },
        { name: 'Bluff Heights', ...at(3350, 2250), kind: 'villas', color: '#8fb878', landmark: 'the captains\' houses above the bay', more: [pt(3900, 2350), pt(2950, 2400)] },
        { name: 'Rivermouth', ...at(2900, 4200), kind: 'marina', color: '#5aa0c0', landmark: 'the bridge and the bait shops on the estuary', more: [pt(3700, 4300)] },
        { name: 'Seafoam Beach', ...at(2330, 5300), kind: 'deco', color: '#e0b080', landmark: 'the boardwalk, the motels and the surf shacks', rise: 'low', more: [pt(2330, 4800), pt(2280, 5900), pt(2250, 6400)] },
        { name: 'Driftwood', ...at(2780, 5650), kind: 'old', color: '#c89a6a', landmark: 'the beach town\'s main street and the pier', rise: 'low', more: [pt(2800, 5100), pt(2750, 6200)] },
        { name: 'Surfside', ...at(3300, 5500), kind: 'villas', color: '#a4c48c', landmark: 'the beach houses in the shore pines', more: [pt(3350, 6200), pt(3300, 4850)] },
        { name: 'South Bluffs', ...at(2750, 7300), kind: 'villas', color: '#9cc083', landmark: 'the cliff-side lookout over the stacks', more: [pt(3150, 7700), pt(3300, 7000)] },
        { name: 'Tidewater Mill', ...at(4950, 4400), kind: 'industry', color: '#8e6a52', landmark: 'the lumber yard and its log decks', more: [pt(5700, 4450)] },
        { name: 'Spruce Hills', ...at(5400, 2600), kind: 'villas', color: '#7faa70', landmark: 'the logging road into the coast range', more: [pt(6200, 2100), pt(6900, 1200)] },
        { name: 'Elk Creek', ...at(6500, 3400), kind: 'villas', color: '#8fc0a0', landmark: 'the farms in the creek valley', more: [pt(7400, 3550)] },
        { name: 'Cape Airfield', ...at(6000, 5330), kind: 'civic', color: '#6f8fe0', landmark: 'the airstrip and the hangars', rise: 'low' },
        { name: 'Coast Range', ...at(5500, 6500), kind: 'villas', color: '#a8b878', landmark: 'the ranches under the spruce ridges', more: [pt(6800, 6300), pt(5200, 7500)] },
    ],
    belt: {
        depth: 1700,
        roll: 1.1,
        n: { name: 'Headland Forest', kind: 'forest', color: '#4f7a4a', landmark: 'the spruce forest north of the cape' },
        e: { name: 'Coast Range Forest', kind: 'forest', color: '#557a4a', landmark: 'the logging country of the coast range' },
        s: { name: 'Haystack Woods', kind: 'woods', color: '#5a7e4e', landmark: 'the woods behind the southern bluffs' },
        rim: 'mountains',
    },
    waters: [
        { name: 'the Pacific', ...at(700, 1500) }, { name: 'the Pacific', ...at(800, 4500) }, { name: 'the Pacific', ...at(900, 7200) },
        { name: 'Cape Harbor Bay', ...at(3100, 3200) }, { name: 'Cape Harbor Bay', ...at(2700, 2900) },
        { name: 'the Salmonberry River', ...at(3200, 4430) }, { name: 'the Salmonberry River', ...at(5900, 4790) },
    ],
    flights: [{ name: 'Cape Harbor Airfield', ...at(5900, 5240) }],
    start: at(4120, 3050),
    police: 'Cape Harbor Sheriff\'s Office',
    biome: { trees: 'temperate', treeMap: { PALM: 'PINE', SABAL: 'PINE', MANGROVE: 'BROAD', BALDCYPRESS: 'CYPRESS', CACTUS: 'PINE', LIVEOAK: 'BROAD', CYPRESS: 'CYPRESS' }, ground: 'salal, moss and spruce needles', beyond: 'the coast range under cloud', canopy: 0.8,
        groundColors: { villas: [80, 116, 66], old: [110, 108, 96], civic: [86, 124, 70], industry: [116, 110, 98], port: [112, 108, 100], marina: [86, 118, 72], deco: [150, 140, 112], forest: [48, 78, 46], woods: [54, 86, 50] },
        grounds: { dirt: [108, 94, 76], path: [150, 142, 124], gravel: [138, 136, 130] }, scree: [200, 300], beach: 4 },
    // mild and very wet: rain most of the winter, sea fog on summer mornings, the odd winter gale, no snow to speak of
    weather: { climate: 'temperate', rain: 0.9, fogs: 1.2, tmeanYear: 11, tswing: 5, snow: false, hurricanes: false, tornado: false, quake: false, wildfire: false, flood: true, cloudburst: false,
        seasons: { leaf: 0.4, snow: 0, light: true } },
    night: {
        glows: [
            { at: 'ch_light', off: [0, 30, 0], w: 8, h: 8, color: '#fff4c8', k: 1.4, mode: 'beam' },
            { at: 'ch_light', off: [0, 30, 0], w: 18, h: 10, color: '#fff0c0', k: 0.9 },
            { at: 'ch_diner', off: [0, 10, 12], w: 12, h: 8, color: '#40d0ff', k: 1.0 },
            { at: 'ch_motel', off: [-24, 10, 16], w: 10, h: 8, color: '#ff4a8a', k: 0.9 },
            { at: 'ch_motel2', off: [-24, 10, 16], w: 10, h: 8, color: '#ffb040', k: 0.9 },
            { at: 'ch_pier', off: [0, 4, 70], w: 30, h: 10, color: '#ffd8a0', k: 0.6, mode: 'wash' },
            { at: 'ch_cannery', off: [0, 10, 0], w: 70, h: 16, color: '#f4f0d8', k: 0.45, mode: 'wash' },
            { at: 'ch_coastguard', off: [0, 9, 0], w: 6, h: 6, color: '#ff3030', k: 1.1 },
        ],
        windows: { tall: [0.8, 0.45, 0.15], low: [0.7, 0.4, 0.12], nightlife: 0.3 },
    },
    colors: { sign: '#2a4a5a', taxi: '#f2f2ee', taxis: ['#2a4a6a', '#f2f2ee'], police: ['#2a3a2a', '#e8dcc0', '#c8a040'] },
    landmarks: [
        { id: 'ch_light', name: 'Cape Harbor Light', ...at(1880, 1640), yaw: -1.4, build: 'lighthouse', sign: 'CAPE HARBOR LIGHT', clear: 26, flat: 20, flatEdge: 24, r: 16 },
        { id: 'ch_lookout', name: 'Haystack Bluff Lookout', ...at(2120, 7380), yaw: -1.5, build: 'lookout', clear: 14, flat: 12, flatEdge: 16, r: 10 },
        { id: 'ch_pier', name: 'Seafoam Pier', ...at(2150, 5560), yaw: -Math.PI / 2, build: 'pier', length: 150, sign: 'SEAFOAM PIER', clear: 0, onRoad: true },
        { id: 'ch_wharf', name: 'Fishermen\'s Wharf', ...at(2960, 3790), yaw: Math.PI, build: 'pier', length: 90, sign: 'WHARF 1', clear: 0, onRoad: true },
        { id: 'ch_wharf2', name: 'Crab Dock', ...at(3420, 3720), yaw: Math.PI, build: 'pier', length: 80, sign: 'CRAB DOCK', clear: 0, onRoad: true },
        { id: 'ch_cannery', name: 'Gray Gull Cannery', ...at(3150, 3866), yaw: Math.PI, build: 'cannery', sign: 'GRAY GULL CANNERY', clear: 32, r: 26 },
        { id: 'ch_ferry', name: 'Harbor Boat Slip', ...at(3830, 3250), yaw: -Math.PI / 2, build: 'ferrydock', sign: 'BOAT SLIP', clear: 30, r: 20 },
        { id: 'ch_coastguard', name: 'Cape Harbor Coast Guard Station', ...at(2470, 3930), yaw: Math.PI, build: 'ranger', sign: 'COAST GUARD STATION', clear: 22, r: 14 },
        { id: 'ch_diner', name: 'The Gull\'s Rest Diner', ...at(4005, 2822), yaw: -1.57, build: 'diner', sign: 'GULL\'S REST', clear: 22, r: 16 },
        { id: 'ch_motel', name: 'Tidepool Motel', ...at(2320, 4952), yaw: -Math.PI / 2, build: 'motel', sign: 'TIDEPOOL MOTEL', clear: 30, r: 24 },
        { id: 'ch_motel2', name: 'Sand Dollar Inn', ...at(2320, 6212), yaw: -Math.PI / 2, build: 'motel', sign: 'SAND DOLLAR INN', clear: 30, r: 24 },
        { id: 'ch_surf', name: 'Seafoam Surf Shacks', ...at(2148, 5262), yaw: -Math.PI / 2, build: 'surfshack', sign: 'SURF RENTALS', clear: 20, r: 16 },
        { id: 'ch_gas', name: 'Cape Fuel', ...at(2805, 1900), yaw: 1.4, build: 'gasstation', sign: 'CAPE FUEL', clear: 18, r: 14 },
        { id: 'ch_watertower', name: 'The Harbor Water Tower', ...at(4555, 2917), build: 'watertower', sign: 'CAPE HARBOR', clear: 10, r: 6 },
        { id: 'ch_church', name: 'Mariners\' Chapel', ...at(4335, 3487), yaw: 0, build: 'church', sign: 'MARINERS CHAPEL', clear: 18, r: 12 },
        { id: 'ch_ranger', name: 'Spruce Hills Ranger Station', ...at(6090, 2250), yaw: 0.4, build: 'ranger', sign: 'SPRUCE HILLS RANGERS', clear: 20, r: 14 },
        { id: 'ch_lumber', name: 'Tidewater Lumber Yard', ...at(5150, 4380), yaw: 0.1, build: 'barn', sign: 'TIDEWATER LUMBER', clear: 30, r: 22 },
    ],
    lines: {
        'ped.greet': ['Morning. Fog\'s lifting by noon, they say.', 'Crab boats came in heavy today.', 'You see the whales off the cape?', 'Mind the log trucks on the hill road.'],
        'ped.weather': [{ t: 'Sideways rain again. Welcome to the coast.', w: 'rain' }, { t: 'Can\'t see the end of the pier in this fog.', w: 'fog' }],
        'driver.honk': ['It\'s a cliff road, not a racetrack!', 'Use the pull-out if you want to sightsee!'],
        'shop.thanks': ['Thanks. Stay dry out there.', 'Come back when the chowder\'s on.'],
    },
    radio: { all: ['Cape Harbor community radio: small craft advisory past the breakwater, fog until ten, and the chowder cook-off is Saturday at the wharf.', 'Road report: log trucks on the Spruce Hills road all morning. Slow down on the cape, the pull-outs are full of whale watchers.'] },
    // the four of Cape Harbor (the order is the game's: a driver, a strong man, a shot, a quiet hand; the first and third
    // are women, the second and fourth men). All invented: no real person's name or likeness.
    cast: [
        {
            id: 'ch_philippa', name: 'Philippa Strand', short: 'Pip', age: 31,
            story: 'Drove the cannery\'s refrigerated truck down the Cape Highway every night for eight years, fog or no fog, and knows each bend of the cliff road by the sound of the tyres; the cannery cut the night run and her with it.',
            face: 'A woman of thirty-one, pale sea-weathered skin, short dark-auburn hair blown about, grey-green eyes, a chipped front tooth; wiry and quick.',
            look: { skin: 0xe4c0a2, shirt: 0xd8b830, pants: 0x2a3440, hair: 0x6a2e1a, height: 0.98, width: 0.95, build: 0.96, belly: 1, female: true, hairStyle: 1, sleeves: 1, shorts: false, shoes: 0x2a2a2a },
            own: { name: 'Yellow rain jacket, dark jeans and deck boots' },
            person: { wear: { top: 'jumper_mustard', legs: 'jeans_indigo', shoes: 'boots_black', hat: 'beanie_navy' }, height: 0.97, body: { age: 0.14, muscle: 0.55, weight: 0.36, race: [1, 0, 0], cup: 0.4 }, tone: [1.02, 0.9, 0.82], hairStyle: 'bob', hairColor: 0x6a2e1a, browColor: 0x5a2a18, freckles: 0.4, voice: 1 },
            skills: { driving: 0.95, shooting: 0.3, stealth: 0.4, strength: 0.45 },
            money: 900, car: { kind: 'pickup', paint: 0x2a4a6a, finish: 'gloss', rim: 'five', rimColor: 0x1a1a1a, tint: 0.3, tune: {} },
            kit: [['glock17', 2]], home: 0, haunt: 'taxi', doing: 'at the wharf, hosing down a truck bed',
        },
        {
            id: 'ch_lorcan', name: 'Lorcan Teague', short: 'Lorcan', age: 44,
            story: 'Hauled crab pots on the winter boats for twenty seasons, three hundred pounds at a time in a swell that would throw a smaller man overboard; his skipper sold the boat and the permit to a fleet from up north.',
            face: 'A big man of forty-four, red wind-burned skin, a short salt-and-pepper beard, a flattened nose, a knitted cap pushed back; hands like shovels.',
            look: { skin: 0xd8a888, shirt: 0xc85a1a, pants: 0x2a3a4a, hair: 0x4a3a2a, height: 1.07, width: 1.16, build: 1.3, belly: 1.1, female: false, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x1a1a1a },
            own: { name: 'Orange bib overalls over a thermal top, black deck boots' },
            person: { wear: { top: 'overalls_orange', legs: 'work_black', shoes: 'boots_black', hat: 'beanie_grey' }, height: 1.06, body: { age: 0.33, muscle: 0.9, weight: 0.74, race: [1, 0, 0] }, tone: [1.04, 0.86, 0.78], hairStyle: 'short', hairColor: 0x4a3a2a, browColor: 0x4a3a2a, beard: 'shortbeard', stubble: 0.9, scar: true, voice: 0.9 },
            skills: { driving: 0.45, shooting: 0.4, stealth: 0.2, strength: 0.97 },
            money: 1200, car: { kind: 'van', paint: 0x8a8a84, finish: 'matte', rim: 'five', rimColor: 0xc8ccd0, tint: 0.2, tune: {} },
            kit: [['bat', 0], ['crowbar', 0]], home: 3, haunt: 'chop', doing: 'on the crab dock, mending a pot with wire',
        },
        {
            id: 'ch_ottilie', name: 'Ottilie Rask', short: 'Tillie', age: 36,
            story: 'Shot smallbore for the state team for years and now guides elk hunters through the coast range every autumn; she can hold a rifle still on a wet log in a downpour and still put it where she means to.',
            face: 'A woman of thirty-six, light-brown skin, black hair in a long plait under a cap, dark steady eyes, a small scar on her chin; lean and quiet.',
            look: { skin: 0xb88e6a, shirt: 0x4a5236, pants: 0x3a3a2a, hair: 0x14100c, height: 1.0, width: 0.94, build: 0.95, belly: 1, female: true, hairStyle: 3, sleeves: 1, shorts: false, shoes: 0x4a3222 },
            own: { name: 'Olive field jacket, cargo trousers and hiking boots' },
            person: { wear: { top: 'field_olive', legs: 'cargo_olive', shoes: 'hikers_brown', hat: 'cap_olive' }, height: 1.0, body: { age: 0.24, muscle: 0.6, weight: 0.32, race: [0.5, 0.2, 0.3], cup: 0.4 }, tone: [0.86, 0.72, 0.58], hairStyle: 'ponytail', hairColor: 0x14100c, browColor: 0x14100c, scar: true, voice: 1 },
            skills: { driving: 0.5, shooting: 0.97, stealth: 0.55, strength: 0.45 },
            money: 1700, car: { kind: 'suv', paint: 0x3a4a2a, finish: 'matte', rim: 'five', rimColor: 0x2a2a2a, tint: 0.3, tune: {} },
            kit: [['glock17', 2], ['r700', 2]], home: 2, haunt: 'gunshop', doing: 'outside the outfitters, oiling a rifle under the awning',
        },
        {
            id: 'ch_evander', name: 'Evander Holt', short: 'Van', age: 54,
            story: 'Grew up in the keeper\'s cottage under the light, then kept the lamp, the radios and the cannery\'s freezers running for thirty years; he has a key, or a way, into every locked door on the waterfront.',
            face: 'A thin man of fifty-four, pale lined skin, white hair cut close, round glasses, a pencil behind the ear; slight, soft-spoken and easy to forget.',
            look: { skin: 0xe0c0a4, shirt: 0x1c2c48, pants: 0x3a3a3a, hair: 0xd0d0d0, height: 0.95, width: 0.9, build: 0.88, belly: 0.98, female: false, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x2a2a2a },
            own: { name: 'Navy work jumper, grey trousers and a quilted gilet' },
            person: { wear: { top: 'gilet_quilted', legs: 'trousers_grey', shoes: 'boots_black', hat: 'cap_navy', glasses: 'specs_plain' }, height: 0.94, body: { age: 0.45, muscle: 0.34, weight: 0.34, race: [1, 0, 0] }, tone: [1.0, 0.9, 0.84], hairStyle: 'short', hairColor: 0xd0d0d0, browColor: 0xa0a0a0, beard: 'none', stubble: 0.5, voice: 1.05 },
            skills: { driving: 0.5, shooting: 0.3, stealth: 0.95, strength: 0.3 },
            money: 2200, car: { kind: 'hatch', paint: 0xd8d4cc, finish: 'gloss', rim: 'five', rimColor: 0x2a2a2a, tint: 0.4, tune: {} },
            kit: [['knife', 0], ['lockpick', 0]], home: 1, haunt: 'hardware', doing: 'at the marine hardware store, sorting brass keys into a tin',
        },
    ],
};
