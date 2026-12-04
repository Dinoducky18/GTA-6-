// Atlanta (round 21): the city in a forest. Everything the game needs to know about the city that is
// not in its map data (web/models/cities/atlanta.bin.gz, made from OpenStreetMap by web/tools/city/).
// docs/ADDING-A-CITY.md explains every field. Plain data: node.js reads it too. No imports.
//
// Two parts (the owner's wish):
//   - the city itself at 1:1 from the map: Grant Park and Summerhill in the south to Buckhead in the
//     north, Georgia Tech and the Westside rail yards in the west to Inman Park and Virginia-Highland
//     in the east (about 6.7 km x 13.3 km)
//   - the counties to the north (Cobb, Cherokee with Woodstock, Gwinnett): far too large and too far
//     away for 1:1, so they are the city's outer belt on its north side, brought near: generated
//     land carrying the real names (`belt.n.parts`), not surveyed maps

export default {
    id: 'atlanta',
    name: 'Atlanta',
    state: 'Georgia',
    ready: true,
    blurb: 'Downtown, Midtown and Buckhead along Peachtree Street under the trees; Cobb, Cherokee and Gwinnett to the north.',
    area: { w: -84.418, e: -84.345, s: 33.730, n: 33.850 },
    // every expressway of the map is kept (the Downtown Connector, I-20, the Buford Highway spur, GA 400)
    freeways: true,
    // real ground heights: the lowest ground of the area (Peachtree Creek) is the game's ground level,
    // the hills stand above it at their real height; ponds and reservoirs are not cut down to the sea's
    // level (they would be pits on these hills): the city's own module draws the lakes people know
    heights: { base: 'min' },
    inlandWater: false,
    districts: [
        // Downtown and round it
        { name: 'Downtown', lat: 33.7545, lon: -84.3895, kind: 'towers', color: '#3f6fb8', landmark: 'Five Points', more: [[33.7600, -84.3870], [33.7640, -84.3850]] },
        { name: 'Centennial Park', lat: 33.7625, lon: -84.3945, kind: 'civic', color: '#78b46e', landmark: 'the Fountain of Rings' },
        { name: 'South Downtown', lat: 33.7485, lon: -84.3925, kind: 'old', color: '#c8805a', landmark: 'the gold dome', more: [[33.7480, -84.3870]], rise: 'low' },
        { name: 'Castleberry Hill', lat: 33.7490, lon: -84.4010, kind: 'foundry', color: '#86705e', landmark: 'the brick lofts by the rail gulch', more: [[33.7553, -84.4006]] },
        { name: 'Vine City', lat: 33.7590, lon: -84.4110, kind: 'blocks', color: '#a8866a', landmark: 'the Westside porches', more: [[33.7660, -84.4120]], rise: 'house' },
        { name: 'University Center', lat: 33.7495, lon: -84.4120, kind: 'civic', color: '#80c890', landmark: 'the college quads' },
        { name: 'Mechanicsville', lat: 33.7400, lon: -84.4000, kind: 'blocks', color: '#a09070', landmark: 'the rail shops', more: [[33.7330, -84.4080]], rise: 'house' },
        { name: 'Summerhill', lat: 33.7380, lon: -84.3860, kind: 'blocks', color: '#b0a070', landmark: 'the old ballpark lots', more: [[33.7320, -84.3870]], rise: 'low' },
        { name: 'Grant Park', lat: 33.7390, lon: -84.3710, kind: 'villas', color: '#8fb878', landmark: 'the zoo in the park', more: [[33.7340, -84.3720]] },
        { name: 'Ormewood Park', lat: 33.7340, lon: -84.3540, kind: 'villas', color: '#9cc083', landmark: 'the bungalow streets' },
        { name: 'Cabbagetown', lat: 33.7495, lon: -84.3640, kind: 'old', color: '#b08a60', landmark: 'the cotton mill lofts', rise: 'low' },
        { name: 'Reynoldstown', lat: 33.7490, lon: -84.3520, kind: 'villas', color: '#a8b080', landmark: 'the shotgun houses' },
        { name: 'Sweet Auburn', lat: 33.7555, lon: -84.3760, kind: 'old', color: '#d4605a', landmark: 'Auburn Avenue', rise: 'low' },
        { name: 'Old Fourth Ward', lat: 33.7640, lon: -84.3690, kind: 'midtown', color: '#c86f9c', landmark: 'Ponce City Market', more: [[33.7725, -84.3680]] },
        { name: 'Inman Park', lat: 33.7575, lon: -84.3545, kind: 'villas', color: '#8fc0a0', landmark: 'the painted Victorians' },
        { name: 'Little Five Points', lat: 33.7645, lon: -84.3495, kind: 'old', color: '#c0855f', landmark: 'the record shops and bars', rise: 'low' },
        { name: 'Poncey-Highland', lat: 33.7725, lon: -84.3530, kind: 'old', color: '#b88f6f', landmark: 'the neon on Ponce', rise: 'low' },
        { name: 'Virginia-Highland', lat: 33.7830, lon: -84.3540, kind: 'villas', color: '#98b078', landmark: 'the bungalows and patios', more: [[33.7900, -84.3530]] },
        // Midtown and the Westside
        { name: 'Midtown', lat: 33.7830, lon: -84.3835, kind: 'towers', color: '#2f5fa8', landmark: 'Peachtree Street', more: [[33.7740, -84.3850], [33.7900, -84.3845]] },
        { name: 'Piedmont Park', lat: 33.7860, lon: -84.3735, kind: 'civic', color: '#6fb46a', landmark: 'Lake Clara Meer' },
        { name: 'Georgia Tech', lat: 33.7760, lon: -84.3990, kind: 'civic', color: '#80b4a0', landmark: 'the campus on the hill' },
        { name: 'Home Park', lat: 33.7840, lon: -84.4020, kind: 'blocks', color: '#b0a880', landmark: 'the student porches', rise: 'house' },
        { name: 'Atlantic Station', lat: 33.7925, lon: -84.3975, kind: 'midtown', color: '#9a7fb8', landmark: 'the old steel mill site' },
        { name: 'West Midtown', lat: 33.7790, lon: -84.4110, kind: 'foundry', color: '#8a705e', landmark: 'the brick warehouses on Marietta Street', more: [[33.7720, -84.4070]] },
        { name: 'Howell Yards', lat: 33.7900, lon: -84.4130, kind: 'industry', color: '#8e6a52', landmark: 'the rail yards', more: [[33.7990, -84.4150]] },
        { name: 'Ansley Park', lat: 33.7950, lon: -84.3770, kind: 'villas', color: '#86b070', landmark: 'the winding lanes' },
        { name: 'Morningside', lat: 33.7960, lon: -84.3570, kind: 'villas', color: '#94bc7c', landmark: 'the Tudor houses' },
        { name: 'Brookwood', lat: 33.8040, lon: -84.3930, kind: 'villas', color: '#8cb474', landmark: 'where the two interstates part', more: [[33.7990, -84.4010]] },
        { name: 'Piedmont Heights', lat: 33.8060, lon: -84.3690, kind: 'blocks', color: '#a8a060', landmark: 'the storefronts on Piedmont', rise: 'low' },
        { name: 'Armour Yard', lat: 33.8110, lon: -84.3780, kind: 'industry', color: '#7c8a96', landmark: 'the breweries by the tracks' },
        { name: 'Collier Hills', lat: 33.8110, lon: -84.4060, kind: 'villas', color: '#7fae72', landmark: 'the creek and the golf course', more: [[33.8090, -84.4150]] },
        // Buckhead
        { name: 'Peachtree Hills', lat: 33.8170, lon: -84.3840, kind: 'villas', color: '#9cc890', landmark: 'the design showrooms' },
        { name: 'Lindbergh', lat: 33.8220, lon: -84.3680, kind: 'midtown', color: '#b06f9c', landmark: 'the rail station', more: [[33.8170, -84.3560]] },
        { name: 'Peachtree Battle', lat: 33.8240, lon: -84.3990, kind: 'villas', color: '#84b87c', landmark: 'the lawns on the creek', more: [[33.8250, -84.4120]] },
        { name: 'Garden Hills', lat: 33.8310, lon: -84.3780, kind: 'villas', color: '#a4c48c', landmark: 'the pool in the park' },
        { name: 'Peachtree Park', lat: 33.8330, lon: -84.3570, kind: 'villas', color: '#98c088', landmark: 'the quiet streets by the mall' },
        { name: 'Buckhead Village', lat: 33.8390, lon: -84.3800, kind: 'midtown', color: '#c88f6f', landmark: 'the bars and boutiques' },
        { name: 'Buckhead', lat: 33.8465, lon: -84.3640, kind: 'towers', color: '#5f86c4', landmark: 'the towers at Lenox', more: [[33.8430, -84.3710]] },
        { name: 'Tuxedo Park', lat: 33.8430, lon: -84.3990, kind: 'villas', color: '#78b080', landmark: 'the mansions on West Paces Ferry', more: [[33.8440, -84.4120]] },
    ],
    // what the game makes round the real area (world/plan.js). The north side is deep and holds the
    // three counties, each one or two districts of its own kind (`parts`: where each stands on that side,
    // [along 0..1 from west to east, out 0..1 from the city's edge]; a spot takes the nearest); the other
    // sides are a shallower belt of wooded hills with a few roads that carry on and loop back.
    belt: {
        depth: 1100,
        roll: 3.2,
        n: {
            depth: 4200,
            parts: [
                { name: 'Duluth', kind: 'suburb', color: '#8fb878', landmark: 'the big mall', at: [0.8, 0.55], county: 1, countyName: 'Gwinnett County' },
                { name: 'Marietta', kind: 'village', color: '#c8b48a', landmark: 'the town square', at: [0.2, 0.6], county: 1, countyName: 'Cobb County' },
                { name: 'Norcross', kind: 'suburb', color: '#9cc083', landmark: 'the strip centres on the highway', at: [0.86, 0.2], county: 1, countyName: 'Gwinnett County' },
                { name: 'Lawrenceville', kind: 'suburb', color: '#a4c48c', landmark: 'the courthouse lawn', at: [0.9, 0.86], county: 1, countyName: 'Gwinnett County', dens: 0.6 },
                { name: 'Cumberland', kind: 'civic', color: '#7fb0c8', landmark: 'the ballpark district', at: [0.14, 0.2], county: 1, countyName: 'Cobb County' },
                { name: 'Kennesaw Woods', kind: 'woods', color: '#5f8a50', landmark: 'the mountain trail', at: [0.06, 0.92], county: 2, countyName: 'Cobb County' },
                { name: 'Sope Creek Woods', kind: 'woods', color: '#6f8f55', landmark: 'the paper mill ruins', at: [0.42, 0.3], county: 2, countyName: 'Cobb County' },
                { name: 'Woodstock', kind: 'town', color: '#b88a6a', landmark: 'Main Street by the rail line', at: [0.47, 0.6], county: 2, countyName: 'Cherokee County' },
                { name: 'Lake Allatoona', kind: 'forest', color: '#3f6f45', landmark: 'the lake beyond the town', at: [0.5, 0.88], county: 2, countyName: 'Cherokee County' },
                { name: 'Chattahoochee Woods', kind: 'woods', color: '#648c58', landmark: 'the river shoals', at: [0.64, 0.22], county: 2, countyName: 'Gwinnett County' },
            ],
        },
        e: { name: 'Druid Hills', kind: 'woods', color: '#5f8a50', landmark: 'the parkway under the oaks' },
        s: { name: 'South River Woods', kind: 'woods', color: '#6f8f55', landmark: 'the pines by the old prison farm' },
        w: { name: 'Westside Woods', kind: 'forest', color: '#527a4a', landmark: 'the quarry woods' },
        rim: 'hills',
    },
    // no open water in the area (the creeks are a few metres wide; the lakes are drawn by the city's own module)
    waters: [],
    police: 'Atlanta Police Department',
    // trees and ground: oaks and pines, no palms; red clay where the ground is bare
    biome: { trees: 'temperate', treeMap: { PALM: 'LIVEOAK', SABAL: 'PINE', MANGROVE: 'LIVEOAK', BALDCYPRESS: 'PINE', CACTUS: 'PINE', CYPRESS: 'PINE' }, ground: 'redclay', beyond: 'hills', canopy: 0.5 },
    // hot humid summers, heavy thunderstorms, a tornado now and then; no hurricanes; ice or snow rare
    weather: { climate: 'humid', tmeanYear: 17, tswing: 10, snow: false, snowRare: true, hurricanes: false, tornadoes: true, storms: 1.4, humidity: 0.75 },
    // colours: street-name signs, taxis (white or yellow), police cars (white with blue and red)
    colors: { sign: '#0a6a3a', taxi: '#f4f4f0', taxis: ['#f4f4f0', '#f7c400'], police: ['#ffffff', '#1f4fa8', '#c8202a'] },
    // flights: the airport lies about 12 km south of the area, off the map; a flight point by rule stands
    // for it at the area's south edge on the freeway to it, and the heliports of the map are found too
    flights: [{ name: 'Airport Connector (to Atlanta International)', lat: 33.7325, lon: -84.3920 }, { name: 'Peachtree Center Helistop', lat: 33.7605, lon: -84.3865 }],
    start: { lat: 33.7590, lon: -84.3875 },
    // the places people know: world/cities/atlanta/ builds each at its real place. `clear`: the map's own
    // buildings within that many metres of the spot are left out (the landmark stands there instead)
    landmarks: [
        { id: 'atl_plaza', name: 'Bank of America Plaza', lat: 33.77085, lon: -84.38625, build: 'plaza', clear: 48, flat: 46 },
        { id: 'atl_westin', name: 'Westin Peachtree Plaza', lat: 33.75945, lon: -84.38825, build: 'westin', clear: 40, flat: 44 },
        { id: 'atl_capitol', name: 'Georgia State Capitol', lat: 33.74900, lon: -84.38820, build: 'capitol', clear: 66, flat: 70 },
        { id: 'atl_stadium', name: 'Atlanta Stadium', lat: 33.75535, lon: -84.40060, build: 'stadium', clear: 165, flat: 150 },
        { id: 'atl_fountain', name: 'Centennial Olympic Park', lat: 33.76030, lon: -84.39330, build: 'fountain', clear: 44, flat: 56 },
        { id: 'atl_wheel', name: 'The Big Wheel', lat: 33.75905, lon: -84.39170, build: 'wheel', clear: 30, flat: 26, flatEdge: 30 },
        { id: 'atl_fox', name: 'Fox Theatre', lat: 33.77260, lon: -84.38560, build: 'fox', clear: 46, flat: 46, flatEdge: 30 },
        { id: 'atl_aquarium', name: 'Georgia Aquarium', lat: 33.76340, lon: -84.39510, build: 'aquarium', clear: 95, flat: 96 },
        { id: 'atl_pcm', name: 'Ponce City Market', lat: 33.77260, lon: -84.36560, build: 'pcm', clear: 118, flat: 120 },
        { id: 'atl_lake', name: 'Lake Clara Meer', lat: 33.78470, lon: -84.37450, build: 'lake', clear: 0, flat: 140, dig: 1.6 },
        { id: 'atl_beltline', name: 'BeltLine Eastside Trail', lat: 33.76650, lon: -84.36420, build: 'beltline', clear: 0,
            path: [[33.7566, -84.3640], [33.7610, -84.3643], [33.7665, -84.3642], [33.7705, -84.3648], [33.7735, -84.3652], [33.7775, -84.3660], [33.7815, -84.3675], [33.7855, -84.3690]] },
        { id: 'atl_connector', name: 'Downtown Connector', lat: 33.76650, lon: -84.38950, build: 'connector', clear: 0 },
        { id: 'atl_marta', name: 'King Memorial MARTA Station', lat: 33.74995, lon: -84.37570, build: 'marta', clear: 44, flat: 60, flatEdge: 40 },
        { id: 'atl_o4wpond', name: 'Historic Fourth Ward Park', lat: 33.76900, lon: -84.36520, build: 'pond', clear: 0, w: 70, d: 46, flat: 46, flatEdge: 30, dig: 1.5 },
        { id: 'atl_reservoir', name: 'Waterworks Reservoir', lat: 33.78350, lon: -84.41480, build: 'pond', clear: 0, w: 230, d: 170, flat: 150, dig: 1.5 },
        // the counties (generated places with real names): built round the seeds of the belt's districts
        { id: 'atl_marietta', name: 'Marietta Square', build: 'mariettaSquare', district: 'Marietta', lat: 33.868, lon: -84.404 },
        { id: 'atl_ballpark', name: 'The Ballpark at Cumberland', build: 'ballpark', district: 'Cumberland', lat: 33.856, lon: -84.408 },
        { id: 'atl_woodstock', name: 'Woodstock Depot', build: 'woodstock', district: 'Woodstock', lat: 33.874, lon: -84.384 },
        { id: 'atl_allatoona', name: 'Lake Allatoona', build: 'allatoona', district: 'Lake Allatoona', lat: 33.88535, lon: -84.37432, flat: 165, flatEdge: 70, dig: 2 },
        { id: 'atl_gwinnett', name: 'Gwinnett Place', build: 'gwinnett', district: 'Duluth', lat: 33.866, lon: -84.357 },
    ],
    // the people of the street (world/cities/atlanta/people.js reads the same table: looks, clothes and
    // lines by kind of district); the names of the made-up local teams on the sports shirts
    teams: ['Atlanta Firebirds', 'Peachtree Rails', 'Georgia Kudzu', 'ATL Thrashers United'],
    // the four people of Atlanta (the shape of game/roster.js CAST; the order is the game's: a driver, a
    // strong man, a shot, a quiet hand; the first and third are women, the second and fourth men)
    cast: [
        {
            id: 'atl_dee', name: 'Delphine Whitlow', short: 'Dee',
            story: 'Drove picture cars for the film sets south of town, the chase scenes the stars took the credit for, until a stunt went wrong on a closed stretch of the Connector and the studio needed someone to blame.',
            face: 'A woman of thirty-one, deep brown skin, long braids tied back under a headset band, a small gap in a quick grin; wiry, restless hands.',
            look: { skin: 0x7a4a30, shirt: 0xd8442c, pants: 0x23262c, hair: 0x120c08, height: 1.0, width: 0.95, build: 0.95, belly: 1, female: true, hairStyle: 2, sleeves: 0, shorts: false, shoes: 0xe8e8e8 },
            own: { name: 'Red crew tee, black jeans and white trainers' },
            skills: { driving: 0.9, shooting: 0.35, stealth: 0.4, strength: 0.3 },
            money: 700, car: { kind: 'muscle', paint: 0xd8a018, finish: 'gloss', rim: 'five', rimColor: 0x1c1c1c, tint: 0.45, tune: {} },
            kit: [['glock17', 2]], home: 0, haunt: 'taxi', doing: 'by the taxi rank, timing the lights on Peachtree with a stopwatch',
        },
        {
            id: 'atl_otis', name: 'Otis Greer', short: 'Otis',
            story: 'Twenty-two years throwing bags on the ramp at the world\'s busiest airport, on nights, in every thunderstorm; the contract changed hands and his badge stopped opening the gate.',
            face: 'A big man of fifty-two, dark skin, shaved head, a grey beard kept short, reading glasses pushed up on his forehead; barrel chest, forearms like fence posts.',
            look: { skin: 0x4a3020, shirt: 0xe07818, pants: 0x2c3440, hair: 0x8a8a8a, height: 1.07, width: 1.16, build: 1.34, belly: 1.2, female: false, hairStyle: 0, sleeves: 0, shorts: false, shoes: 0x3a2a1a },
            own: { name: 'Orange ramp vest over a grey tee, work trousers and boots' },
            skills: { driving: 0.45, shooting: 0.3, stealth: 0.2, strength: 0.95 },
            money: 1300, car: { kind: 'pickup', paint: 0x1f3a2a, finish: 'gloss', rim: 'five', rimColor: 0x8a8a8a, tint: 0.2, tune: {} },
            kit: [['crowbar', 0], ['bat', 0]], home: 3, haunt: 'chop', doing: 'outside the breakers, pricing a tailgate for the truck',
        },
        {
            id: 'atl_june', name: 'June Ashby', short: 'June',
            story: 'Grew up shooting pecans off fence rails in south Georgia, did two tours as an Army marksman, and came home to run a smoked-peach barbecue truck on the BeltLine; the permit office keeps finding new fees.',
            face: 'A woman of thirty-eight, sun-freckled fair skin, copper hair in a short ponytail under a faded cap, pale level eyes; compact and unhurried.',
            look: { skin: 0xe6b894, shirt: 0x3f6a4a, pants: 0x6a5a40, hair: 0xa8501c, hat: 0x2a3a2a, height: 0.97, width: 0.98, build: 1.02, belly: 1, female: true, hairStyle: 1, sleeves: 1, shorts: false, shoes: 0x4a3a2a },
            own: { name: 'Green field shirt, canvas trousers and a faded cap' },
            skills: { driving: 0.5, shooting: 0.95, stealth: 0.5, strength: 0.35 },
            money: 1900, car: { kind: 'van', paint: 0xc85a3a, finish: 'gloss', rim: 'five', rimColor: 0xc8ccd0, tint: 0.25, tune: {} },
            kit: [['glock17', 2], ['r700', 2]], home: 2, haunt: 'gunshop', doing: 'outside the gun shop, reading the wind off the flags',
        },
        {
            id: 'atl_zay', name: 'Xavier Tolliver', short: 'Zay',
            story: 'Makes beats in a Westside studio behind a tyre shop and wires the sound for half the clubs in Buckhead; he knows which doors have a sensor, which cameras are props, and when the bass covers a drill.',
            face: 'A slim man of twenty-four, light brown skin, short twists with a fade, round wire glasses, headphones round his neck; soft-spoken, always listening.',
            look: { skin: 0xa87850, shirt: 0x2a2a34, pants: 0x9a8a70, hair: 0x14100c, height: 0.98, width: 0.9, build: 0.86, belly: 0.95, female: false, hairStyle: 1, sleeves: 1, shorts: false, shoes: 0xd03838 },
            own: { name: 'Black studio hoodie, khaki trousers and red high-tops' },
            skills: { driving: 0.5, shooting: 0.3, stealth: 0.95, strength: 0.3 },
            money: 1500, car: { kind: 'hatch', paint: 0x5a2a7a, finish: 'metallic', rim: 'five', rimColor: 0xd0b040, tint: 0.5, tune: {} },
            kit: [['knife', 0], ['lockpick', 0]], home: 1, haunt: 'hardware', doing: 'at the hardware shop, testing a reel of speaker wire',
        },
    ],
};
