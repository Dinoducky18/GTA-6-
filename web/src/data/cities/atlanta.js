// Atlanta (round 21): the city in a forest. Everything the game needs to know about the city that is
// not in its map data (web/models/cities/atlanta.bin.gz, made from OpenStreetMap by web/tools/city/).
// docs/ADDING-A-CITY.md explains every field. Plain data: node.js reads it too. No imports.
//
// Two parts (the owner's wish):
//   - the city itself at 1:1 from the map: Grant Park and Summerhill in the south to Buckhead in the
//     north, Georgia Tech and the Westside rail yards in the west to Inman Park and Virginia-Highland
//     in the east (about 6.8 km x 13.3 km, 90 square km: the smallest box that holds every neighbourhood the owner named)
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
    // (round 23: `along` measured over the wider world the deep west side makes; every place stands where it stood)
    // [along 0..1 from west to east, out 0..1 from the city's edge]; a spot takes the nearest); the other
    // sides are a shallower belt of wooded hills with a few roads that carry on and loop back.
    belt: {
        depth: 1100,
        roll: 3.2,
        n: {
            depth: 4200,
            // (the order matters to the rules that hand out one-off places: every third suburb or village gets the mall)
            parts: [
                { name: 'Norcross', kind: 'suburb', color: '#9cc083', landmark: 'the strip centres on the highway', at: [0.898, 0.2], county: 1, countyName: 'Gwinnett County' },
                { name: 'Marietta', kind: 'village', color: '#c8b48a', landmark: 'the town square', at: [0.42, 0.6], county: 1, countyName: 'Cobb County' },
                { name: 'Duluth', kind: 'suburb', color: '#8fb878', landmark: 'the big mall', at: [0.855, 0.55], county: 1, countyName: 'Gwinnett County' },
                { name: 'Lawrenceville', kind: 'suburb', color: '#a4c48c', landmark: 'the courthouse lawn', at: [0.927, 0.86], county: 1, countyName: 'Gwinnett County', dens: 0.6 },
                { name: 'Cumberland', kind: 'civic', color: '#7fb0c8', landmark: 'the ballpark district', at: [0.376, 0.2], county: 1, countyName: 'Cobb County' },
                { name: 'Kennesaw Woods', kind: 'woods', color: '#5f8a50', landmark: 'the mountain trail', at: [0.318, 0.92], county: 2, countyName: 'Cobb County' },
                { name: 'Sope Creek Woods', kind: 'woods', color: '#6f8f55', landmark: 'the paper mill ruins', at: [0.579, 0.3], county: 2, countyName: 'Cobb County' },
                { name: 'Woodstock', kind: 'town', color: '#b88a6a', landmark: 'Main Street by the rail line', at: [0.616, 0.6], county: 2, countyName: 'Cherokee County' },
                { name: 'Lake Allatoona', kind: 'forest', color: '#3f6f45', landmark: 'the lake beyond the town', at: [0.637, 0.88], county: 2, countyName: 'Cherokee County' },
                { name: 'Chattahoochee Woods', kind: 'woods', color: '#648c58', landmark: 'the river shoals', at: [0.739, 0.22], county: 2, countyName: 'Gwinnett County' },
            ],
        },
        e: { name: 'Druid Hills', kind: 'woods', color: '#5f8a50', landmark: 'the parkway under the oaks' },
        // (round 23) the south side is deep and holds the airport, brought near at 1:1 (`airport` below) with the
        // airport towns round it
        s: {
            name: 'South River Woods', kind: 'woods', color: '#6f8f55', landmark: 'the pines by the old prison farm',
            depth: 5600,
            parts: [
                { name: 'East Point', kind: 'suburb', color: '#a8b07c', landmark: 'the old main street', at: [0.449, 0.05], county: 1 },
                { name: 'Hapeville', kind: 'suburb', color: '#b0a87c', landmark: 'the airport hotels', at: [0.753, 0.05], county: 1 },
                { name: 'Hartsfield-Jackson Airport', kind: 'airport', color: '#d4c6a0', landmark: 'the runways', at: [0.627, 0.52], county: 1 },
                { name: 'College Park', kind: 'village', color: '#c8b48a', landmark: 'the town square by the airport', at: [0.311, 0.6], county: 1 },
                { name: 'South River Woods', kind: 'woods', color: '#6f8f55', landmark: 'the pines by the old prison farm', at: [0.964, 0.6], county: 2 },
            ],
        },
        // (round 23) the west side is deep enough for the Chattahoochee at its real place (`creeks` below)
        w: { name: 'Westside Woods', kind: 'forest', color: '#527a4a', landmark: 'the quarry woods and the river', depth: 4500 },
        rim: 'hills',
    },
    // (round 23) the Chattahoochee River runs through the west side of the belt at its real place; the creeks of the map are
    // water in their channels (world/cities/creeks.js, from data/cities/creeks/atlanta.js); the lakes are drawn by the city's own module
    waters: [{ name: 'Chattahoochee River', lat: 33.8753, lon: -84.4486 }, { name: 'Chattahoochee River', lat: 33.8562, lon: -84.4570 }, { name: 'Chattahoochee River', lat: 33.8351, lon: -84.4587 }, { name: 'Chattahoochee River', lat: 33.8250, lon: -84.4571 }],
    creeks: { data: 'atlanta' },
    police: 'Atlanta Police Department',
    // trees and ground: oaks and pines, no palms; red clay where the ground is bare
    // (round 23: beach: the sand of a shore reaches only 0.9 m over the water: the river and the creeks have grassy banks)
    biome: { beach: 0.9, trees: 'temperate', treeMap: { PALM: 'LIVEOAK', SABAL: 'PINE', MANGROVE: 'LIVEOAK', BALDCYPRESS: 'PINE', CACTUS: 'PINE', CYPRESS: 'PINE' }, ground: 'redclay', beyond: 'hills', canopy: 0.62,
        // red clay where the ground is bare: the yards, the rail land, the dirt roads and paths; deep green under the trees
        groundColors: { industry: [152, 98, 68], foundry: [148, 104, 78], blocks: [126, 132, 96], old: [140, 122, 104], woods: [76, 108, 58], forest: [68, 98, 54], civic: [98, 148, 70], villas: [100, 146, 70] },
        grounds: { dirt: [166, 90, 56], plough: [152, 86, 56], path: [188, 142, 106], gravel: [160, 140, 126] } },
    // hot humid summers, heavy thunderstorms, a tornado now and then; no hurricanes; ice or snow rare
    weather: { climate: 'humid', rain: 0.64, tmeanYear: 17, tswing: 10, hurricanes: false, tornado: true, flood: true, wildfire: false, snow: false },
    // (round 22) the city at night (render/citynight.js; the fields are described in data/cities/newyork.js)
    night: {
        glows: [
            { at: 'atl_plaza', off: [0, 286, 0], w: 40, h: 84, color: '#ffc860', k: 1.35 },
            { at: 'atl_westin', off: [0, 216, 0], w: 38, h: 30, color: '#e2ecff', k: 0.9 },
            { at: 'atl_capitol', off: [0, 52, 0], w: 40, h: 44, color: '#ffd470', k: 1.1 },
            { at: 'atl_wheel', off: [0, 32, 0], w: 74, h: 74, color: '#60c0ff', k: 0.45 },
            { at: 'atl_stadium', off: [0, 44, 0], w: 330, h: 110, color: '#f4f6ff', k: 0.3, until: 0.5 },
            { at: 'atl_fountain', off: [0, 6, 0], w: 64, h: 22, color: '#70b0ff', k: 0.5 },
            { at: 'atl_aquarium', off: [0, 14, 30], w: 110, h: 30, color: '#4aa0ff', k: 0.5, mode: 'wash' },
        ],
        screens: [
            { at: 'atl_fox', off: [0, 7, 16], reach: 36, colors: ['#ffb030', '#ff4030', '#fff0c0'], pace: 2.4 },
            { at: 'atl_fountain', off: [0, 5, 0], reach: 40, colors: ['#4090ff', '#60e0c0', '#a060ff', '#ffffff'], pace: 3.2 },
            { at: 'atl_wheel', off: [0, 8, 12], reach: 38, colors: ['#60c0ff', '#ff60c0', '#ffe060'], pace: 2.0 },
        ],
        windows: { tall: [1.22, 0.76, 0.4], low: [0.6, 0.6, 0.32], nightlife: 0.6 },
    },
    // colours: street-name signs, taxis (white or yellow), police cars (white with blue and red)
    colors: { sign: '#0a6a3a', taxi: '#f4f4f0', taxis: ['#f4f4f0', '#f7c400'], police: ['#ffffff', '#1f4fa8', '#c8202a'] },
    // flights: the airport lies about 12 km south of the area, off the map; a flight point by rule stands
    // for it at the area's south edge on the freeway to it, and the heliports of the map are found too
    // flights: (round 23) from the airport (`airport` below: its terminal's kerb is the first flight point), and the heliports
    flights: [{ name: 'Atlanta International Airport', lat: 33.7244, lon: -84.3830 }, { name: 'Peachtree Center Helistop', lat: 33.7605, lon: -84.3865 }],
    // (round 23) the airport: built from the map's own runways, taxiways, aprons and terminals (data/cities/airports/atlanta.js,
    // web/tools/city/airport.mjs) by world/cities/airport/. It lies 12 km south of the area in life; here it is brought near, at
    // 1:1 and with its real orientation, into the south belt: `at` is where its reference point stands. docs/ADDING-A-CITY.md 3.6
    airport: { data: 'atlanta', name: 'Atlanta International Airport', sign: 'ATL', at: { lat: 33.7035, lon: -84.3830 }, district: 'Hartsfield-Jackson Airport' },
    start: { lat: 33.7590, lon: -84.3875 },
    // the places people know: world/cities/atlanta/ builds each at its real place. `clear`: the map's own
    // buildings within that many metres of the spot are left out (the landmark stands there instead)
    landmarks: [
        // (round 23) the airport (world/cities/airport/ builds it from `airport` below; the hook stands at its landside)
        { id: 'atl_airport', name: 'Atlanta International Airport', lat: 33.7244, lon: -84.3830, build: 'airport', onRoad: true },
        // (round 23) the creeks as water (world/cities/creekbanks.js: their bridge walls and the trees on their banks); the hook stands on Peachtree Creek
        { id: 'atl_creeks', name: 'Peachtree Creek', lat: 33.8165, lon: -84.4000, build: 'creeks', onRoad: true },
        { id: 'atl_plaza', name: 'Bank of America Plaza', lat: 33.77085, lon: -84.38625, build: 'plaza', clear: 48, flat: 46 },
        { id: 'atl_westin', name: 'Westin Peachtree Plaza', lat: 33.75945, lon: -84.38825, build: 'westin', clear: 40, flat: 44 },
        { id: 'atl_capitol', name: 'Georgia State Capitol', lat: 33.74900, lon: -84.38820, build: 'capitol', clear: 66, flat: 70, yaw: -1.5708 },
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
        { id: 'atl_allatoona', name: 'Lake Allatoona', build: 'allatoona', district: 'Lake Allatoona', lat: 33.88035, lon: -84.37362, flat: 165, flatEdge: 70, dig: 2 },
        { id: 'atl_gwinnett', name: 'Gwinnett Place', build: 'gwinnett', district: 'Duluth', lat: 33.866, lon: -84.357 },
    ],
    // THE PEOPLE OF THE STREET. Who walks where (the share of each kind of person in each class of place), what they
    // wear here (suits in the towers' streets, the shirts of made-up local teams, hi-vis and work clothes by the yards,
    // light colours for the heat), and what they say. No real person, no real team.
    teams: ['Atlanta Firebirds (red and black)', 'Peachtree Rails (navy and gold)', 'Georgia Kudzu (green and white)', 'Five Points United (red and gold stripes)'],
    people: {
        // the class of place of each kind of district
        where: { towers: 'downtown', midtown: 'downtown', old: 'old', villas: 'hills', blocks: '', foundry: 'industry', industry: 'industry', civic: 'park', suburb: 'burb', village: 'burb', town: 'old', woods: 'forest', forest: 'forest' },
        places: {
            downtown: { office: 6, street: 3, student: 2.2, tourist: 2, nightlife: 1.4, shop: 1, chef: 0.5, pensioner: 0.5, jogger: 0.6, builder: 0.5 },
            old: { street: 3.5, nightlife: 2.2, student: 1.6, shop: 1.5, chef: 0.9, pensioner: 1.4, tourist: 1.2, biker: 0.6, office: 0.8 },
            hills: { jogger: 3.2, pensioner: 2, street: 2.6, office: 1.6, student: 0.7, shop: 0.4, builder: 0.5 },
            '': { street: 4.2, pensioner: 1.6, student: 1.1, builder: 1, mechanic: 0.7, shop: 0.8, jogger: 0.5, office: 0.6, biker: 0.3 },
            industry: { builder: 3.2, mechanic: 2.8, street: 2, chef: 0.5, student: 0.8, biker: 0.8, office: 0.4 },
            park: { student: 3.6, jogger: 3.2, tourist: 2.2, street: 2, pensioner: 1.1, shop: 0.4 },
            burb: { street: 3, pensioner: 2, office: 1.6, jogger: 1.6, shop: 1, student: 1, mechanic: 0.5, farmer: 0.4 },
            forest: { jogger: 2.2, farmer: 2, tourist: 1.6, street: 1.2, biker: 1, pensioner: 0.6 },
        },
        dress: [
            // suits in the financial streets: navy, charcoal, pale blue and white shirts over dark trousers
            { jobs: ['office'], where: ['downtown'], p: 0.85, shirt: [0x1e2a44, 0x2e3034, 0x8ab0d8, 0xe8e8e4, 0x3a3f4a, 0xc8d4e4], pants: [0x15161a, 0x1a2644, 0x2e3034, 0x3a3a40] },
            // work clothes by the yards and the warehouses: hi-vis orange and lime over brown and navy canvas
            { jobs: ['builder', 'mechanic'], where: ['industry', ''], p: 0.7, shirt: [0xe07818, 0xd8d020, 0x2c3a4a, 0x6a5a40, 0xe07818], pants: [0x4a4436, 0x1a2644, 0x3a2a24] },
            // game day, any day: the shirts of the local teams (Firebirds red, Rails navy, Kudzu green, United red and gold)
            { jobs: ['street', 'student', 'tourist', 'pensioner', 'shop'], p: 0.2, shirt: [0xb8202a, 0x1c2c58, 0x2a7a3a, 0x8a1a22, 0xb8202a, 0x15161a, 0xd4a62a], pants: [0x15161a, 0x2e3034, 0x8a7a58, 0x1a2644] },
            // the campuses: college colours (old gold, white, navy, red)
            { jobs: ['student'], where: ['park', 'downtown'], p: 0.4, shirt: [0xb3a369, 0xe8e8e4, 0x1c2c58, 0x8a1a22, 0xb3a369], pants: [0x8a7a58, 0x15161a, 0xd8ceb8] },
            // the runners on the trails and round the park: bright tops, dark shorts
            { jobs: ['jogger'], p: 0.6, shirt: [0xe8442c, 0x2ab0c0, 0xd8e020, 0xe86aa0, 0xe8e8e4, 0x7a3ac0], pants: [0x15161a, 0x2e3034, 0x1a2644] },
            // the heat: everyone else leans to light cotton, peach and seersucker blue
            { jobs: ['street', 'pensioner', 'tourist', 'shop', 'office'], p: 0.3, shirt: [0xe8e8e4, 0xf0c0a0, 0xb8d8e0, 0xe0c8a0, 0xc8d8b0, 0xf0a890], pants: [0xd8ceb8, 0x8a7a58, 0x6c7076, 0xa08460] },
        ],
    },
    // what they say (original lines; p: the kind of person, d: the kind of district, w: the weather, h: the part of the day)
    lines: {
        'ped.greet': [
            "Hey, how y'all doing?", "Hey now.", "How you doing today?", "Alright now.", "Y'all take care.", "What's good?",
            "You good? You look turned around.", "Appreciate you.", "Have a blessed one.", "Morning. It's already sticky out.",
            { t: "Welcome to Atlanta. Every street is Peachtree, you'll get used to it.", p: ['tourist', 'local'] },
            { t: "Peachtree Street, Peachtree Road or Peachtree Circle? Makes a difference.", d: ['towers', 'midtown'] },
            { t: "City in a forest, they say. I say city in a traffic jam.", p: ['local', 'suit'] },
            { t: "If you're looking for the BeltLine, follow the strollers.", d: ['midtown', 'old', 'villas'] },
            { t: "Don't call it Hotlanta. Nobody here calls it that.", p: ['local', 'student', 'tough'] },
            { t: "You ever see the gold dome when the sun hits it? Go look.", d: ['old', 'towers'] },
            { t: "Market's packed tonight. Get the hot chicken, thank me later.", d: 'midtown', h: ['evening', 'night'] },
            { t: "Train's running late again. Smart people drive, and then they sit.", p: ['suit', 'student'] },
            { t: "Game's on at the stadium. Firebirds by ten, I can feel it.", p: ['local', 'tough', 'student'] },
            { t: "Rails lost again. Wait till next year, like every year.", p: ['elder', 'local'] },
            { t: "Nice out here under the oaks, isn't it?", d: ['villas', 'civic'], w: 'clear' },
            { t: "Mind the roots. These sidewalks belong to the trees.", d: 'villas' },
            { t: "Used to be a mill, all this. Now it's lofts and oat milk.", d: ['foundry', 'old'], p: ['elder', 'worker', 'local'] },
            { t: "Shift change at the yard. Watch the trucks.", d: ['industry', 'foundry'], p: 'worker' },
            { t: "Buckhead prices, I tell you what.", d: ['towers', 'midtown'], p: ['suit', 'local', 'elder'] },
            { t: "You're a long way out. This is the county, sugar.", d: ['suburb', 'village', 'town'] },
            { t: "Square's got a concert Friday. Bring a chair.", d: 'village' },
            { t: "Freight comes through at noon. Whole town stops for it.", d: 'town' },
            { t: "Mall's right down the highway. Everything's right down the highway.", d: 'suburb' },
            { t: "Evening. Lightning bugs are out.", h: 'evening', d: ['villas', 'suburb', 'town', 'village', 'woods', 'forest'] },
        ],
        'ped.weather': [
            { t: "It's not the heat, it's the humidity. It's also the heat.", w: ['clear', 'hazy'] },
            { t: "Air's so thick you could spread it on a biscuit.", w: 'hazy' },
            { t: "Ninety degrees and it isn't even lunch.", w: ['clear', 'hazy'], h: ['morning', 'day'] },
            { t: "Pollen's turned my car yellow. Whole city's yellow.", w: 'clear', h: ['morning', 'day'] },
            { t: "That sky's going green. Get inside.", w: 'storm' },
            { t: "Hear the sirens? That's a tornado watch. Stay off the Connector.", w: 'storm' },
            { t: "Four o'clock thunderstorm, right on time.", w: ['rain', 'storm'], h: 'day' },
            { t: "It'll pour for twenty minutes and steam for two hours.", w: 'rain' },
            { t: "One snowflake and this whole city shuts down. Get your bread and milk.", w: 'snow' },
            { t: "Ice on the overpasses. Nobody here can drive in it, me included.", w: 'snow' },
            { t: "Fog in the trees this morning. Pretty, till you have to merge.", w: 'fog' },
            { t: "Nice breeze for once. Enjoy it, it won't last.", w: 'clear', h: 'evening' },
        ],
        'ped.bumped': ["Excuse you!", "Watch it now.", "Bless your heart.", "Hey, I'm walking here, shug.", { t: "Easy! This is a pressed shirt.", p: 'suit' }],
        'ped.speeding': ["This ain't the Connector!", "Slow down, it's a neighbourhood!", "Somebody's late for the airport."],
        'driver.honk': ["Move it! Light's been green since Tuesday!", "Come on, it's Peachtree, not a parking lot!", "Let me over! That's my exit!", "Y'all merge like it's a surprise every day!"],
        'driver.cutoff': ["Four lanes over for one exit? Really?", "Use a blinker! They come free with the car!", "This is why the Connector's always backed up!"],
        'driver.crash': ["Oh, come on! I just got this out of the shop!", "You hit me! In this traffic, how were you even moving?", "That's it, I'm taking the train."],
        'taxi.chat': [
            "Traffic's backed up from the Connector to the moon. I know a way down Piedmont.",
            "Airport run's my favourite. Straight shot, if nothing's on fire.",
            "Everybody's moving here. Nobody brought a road with them.",
            "You want the scenic route? Every route's scenic. It's all trees.",
        ],
        'shop.thanks': ["Thank you kindly.", "Y'all come back now.", "Appreciate your business.", "Stay cool out there."],
    },
    // two or three lines for each radio host about this city (original; said among the station's own)
    radio: {
        pop: ["Neon Daydream FM, shining over Atlanta. If you're stuck on the Connector, at least you're stuck with us.", "Good evening, Midtown! The skyline's glowing and so is this next one.", "From Buckhead to Grant Park, windows down, volume up."],
        boom: ["Dusty Crates, ninety-one seven. Shout out to every record shop in Little Five Points still open past ten.", "This one's for the Westside. Dig in the crates, y'all.", "Dusty Crates. Head nods from Castleberry Hill to the county line."],
        trap: ["Night Shift eight oh eight, live from the Westside, where the bass was born and raised.", "Three in the morning on the Connector and the lanes are finally empty. This is your soundtrack.", "Night Shift. The studio lights in this town never go out."],
        cloud: ["Velvet Haze. The rain's coming down on Ponce and nobody's in a hurry.", "Slow one for the rooftops of the Old Fourth Ward.", "Velvet Haze. Atlanta after midnight, soft as the air."],
        indie: ["Cherry Pillow Radio, for everybody walking the BeltLine with one earbud in.", "This goes out to the porches of Cabbagetown.", "Cherry Pillow. Songs for a slow Sunday in Piedmont Park."],
        synth: ["Laser Lagoon FM. The gold spire's lit, the freeway's a river of tail lights. Drive.", "Synths over the city in a forest. Laser Lagoon.", "From the top of the round tower, the whole town looks like a circuit board."],
        rage: ["Voltage Riot one five seven! Loud enough to hear in Gwinnett!", "This one shakes the pinwheel roof. Voltage Riot!", "Atlanta, make some noise. The neighbours in Cobb County can complain later."],
        melo: ["Blue Smoke Radio. Long drive up seventy-five tonight, nothing but pines and tail lights.", "For everyone leaving the city on the last train north.", "Blue Smoke. Summer thunder over the skyline, and this song."],
        plugg: ["Sugarpop Plugg. Sweet as peach tea, twice as bouncy.", "Bells for Buckhead, bounce for the Bluff. Sugarpop Plugg.", "Hot outside, cool in here. Stay tuned."],
        'Pier Lounge': ["Pier Lounge. No pier in this town, just a good horn section and a thunderstorm on the way.", "Slow tunes for the slow crawl past the gold dome.", "Pier Lounge, late on Auburn Avenue, where this music has always lived."],
        'Rust Radio': ["Rust Radio! Brick warehouses, freight trains and guitars. Welcome to the Westside.", "Stuck at the rail crossing in Woodstock? Turn it up till the train's gone.", "Rust Radio. Red clay on the tyres, pedal on the floor."],
        'Low Tide': ["Low Tide. The cicadas are louder than the traffic tonight. Breathe.", "Easy listening for the long way home through the trees.", "Low Tide, drifting over Lake Clara Meer."],
    },
    // the four people of Atlanta (the shape of game/roster.js CAST; the order is the game's: a driver, a
    // strong man, a shot, a quiet hand; the first and third are women, the second and fourth men)
    cast: [
        {
            id: 'atl_dee', name: 'Delphine Whitlow', short: 'Dee',
            story: 'Drove picture cars for the film sets south of town, the chase scenes the stars took the credit for, until a stunt went wrong on a closed stretch of the Connector and the studio needed someone to blame.',
            face: 'A woman of thirty-one, deep brown skin, long braids tied back under a headset band, a small gap in a quick grin; wiry, restless hands.',
            // (the person she is: game/citycast.js makes the place's figure over; her starting clothes are items of game/styledata.js)
            person: { face: { shape: 'diamond', cheekbones: 0.7, cheeks: -0.3, jaw: -0.1, chin: 0.3, noseWidth: 0.5, noseBridge: -0.35, noseTip: 0.3, lips: 0.7, mouthWidth: 0.55, mouthCorners: 0.5, eyeSize: 0.35, eyeSpacing: 0.3, forehead: 0.3, eyebrows: 'soft', ageLines: 0.05 },
                height: 0.96, tone: [0.52, 0.39, 0.3], hairStyle: 'braids', hairColor: 0x0c0a09, browColor: 0x0c0a09, beard: 'none', stubble: 0,
                body: { age: 0.13, muscle: 0.5, weight: 0.36, race: [0.05, 0, 0.95] },
                wear: { top: 'tee_red', legs: 'jeans_black', shoes: 'trainers_white' } },
            look: { skin: 0x7a4a30, shirt: 0xd8442c, pants: 0x23262c, hair: 0x120c08, height: 1.0, width: 0.95, build: 0.95, belly: 1, female: true, hairStyle: 2, sleeves: 0, shorts: false, shoes: 0xe8e8e8 },
            own: { name: 'Red crew tee, black jeans and white trainers' },
            skills: { driving: 0.9, shooting: 0.35, stealth: 0.4, strength: 0.3 },
            money: 700, car: { kind: 'muscle', paint: 0xd8a018, finish: 'gloss', rim: 'five', rimColor: 0x1c1c1c, tint: 0.45, tune: {} },
            kit: [['glock17', 2]], home: 0, haunt: 'taxi', doing: 'by the taxi rank, timing the lights on Peachtree with a stopwatch',
        },
        {
            id: 'atl_otis', name: 'Amos Greer', short: 'Amos',      // (round 22: was Otis, the name of Las Vegas's second; the id stays, saves carry it)
            story: 'Twenty-two years throwing bags on the ramp at the world\'s busiest airport, on nights, in every thunderstorm; the contract changed hands and his badge stopped opening the gate.',
            face: 'A big man of fifty-two, dark skin, shaved head, a grey beard kept short, reading glasses pushed up on his forehead; barrel chest, forearms like fence posts.',
            person: { face: { shape: 'long', jaw: 0.5, chinWidth: 0.6, chin: 0.15, noseWidth: 0.75, noseSize: 0.55, noseLength: 0.2, lips: 0.5, brow: 0.45, eyeBags: 0.5, eyeDepth: 0.3, ears: 0.4, neck: 0.9, fat: 0.45, doubleChin: 0.35, forehead: 0.35, eyebrows: 'full', ageLines: 0.6 },
                height: 1.07, tone: [0.8, 0.78, 0.76], hairStyle: 'bald', hairColor: 0x8a8a88, browColor: 0x5a5a58, beard: 'shortbeard', stubble: 0.8, voice: 0.94,
                body: { age: 0.36, muscle: 0.8, weight: 0.8, race: [0, 0.02, 0.98] },
                wear: { top: 'hivis_jacket', legs: 'work_black', shoes: 'boots_brown' } },
            look: { skin: 0x4a3020, shirt: 0xe07818, pants: 0x2c3440, hair: 0x8a8a8a, height: 1.07, width: 1.16, build: 1.34, belly: 1.2, female: false, hairStyle: 0, sleeves: 0, shorts: false, shoes: 0x3a2a1a },
            own: { name: 'Hi-vis ramp jacket, black work trousers and brown boots' },
            skills: { driving: 0.45, shooting: 0.3, stealth: 0.2, strength: 0.95 },
            money: 1300, car: { kind: 'pickup', paint: 0x1f3a2a, finish: 'gloss', rim: 'five', rimColor: 0x8a8a8a, tint: 0.2, tune: {} },
            kit: [['crowbar', 0], ['bat', 0]], home: 3, haunt: 'chop', doing: 'outside the breakers, pricing a tailgate for the truck',
        },
        {
            id: 'atl_june', name: 'Faye Ashby', short: 'Faye',      // (round 22: was June, the name Los Angeles's third goes by; the id stays)
            story: 'Grew up shooting pecans off fence rails in south Georgia, did two tours as an Army marksman, and came home to run a smoked-peach barbecue truck on the BeltLine; the permit office keeps finding new fees.',
            face: 'A woman of thirty-eight, sun-freckled fair skin, copper hair in a short ponytail under a faded cap, pale level eyes; compact and unhurried.',
            person: { face: { shape: 'square', jaw: 0.3, chin: 0.25, cheekbones: 0.2, noseLength: -0.3, noseTip: 0.5, noseWidth: -0.3, eyeSpacing: -0.1, eyeShape: -0.25, eyeSize: -0.1, lips: -0.35, mouthWidth: 0.1, mouthCorners: -0.1, brow: 0.25, browTilt: -0.2, freckles: 0.6, eyes: 'blue', eyebrows: 'fine', ageLines: 0.4 },
                height: 0.95, tone: [1.0, 0.92, 0.86], hairStyle: 'ponytail', hairColor: 0xa8501c, browColor: 0x8a4a20, beard: 'none', stubble: 0, voice: 0.96,
                body: { age: 0.2, muscle: 0.6, weight: 0.46, race: [0.92, 0, 0.08] },
                wear: { top: 'field_olive', legs: 'work_tan', shoes: 'hikers_brown', hat: 'cap_olive' } },
            look: { skin: 0xe6b894, shirt: 0x3f6a4a, pants: 0x6a5a40, hair: 0xa8501c, hat: 0x2a3a2a, height: 0.97, width: 0.98, build: 1.02, belly: 1, female: true, hairStyle: 1, sleeves: 1, shorts: false, shoes: 0x4a3a2a },
            own: { name: 'Olive field shirt, tan work trousers, hiking boots and an olive cap' },
            skills: { driving: 0.5, shooting: 0.95, stealth: 0.5, strength: 0.35 },
            money: 1900, car: { kind: 'van', paint: 0xc85a3a, finish: 'gloss', rim: 'five', rimColor: 0xc8ccd0, tint: 0.25, tune: {} },
            kit: [['glock17', 2], ['r700', 2]], home: 2, haunt: 'gunshop', doing: 'outside the gun shop, reading the wind off the flags',
        },
        {
            id: 'atl_zay', name: 'Xavier Tolliver', short: 'Zay',
            story: 'Makes beats in a Westside studio behind a tyre shop and wires the sound for half the clubs in Buckhead; he knows which doors have a sensor, which cameras are props, and when the bass covers a drill.',
            face: 'A slim man of twenty-four, light brown skin, short twists with a fade, round wire glasses, headphones round his neck; soft-spoken, always listening.',
            person: { face: { shape: 'oval', jaw: -0.3, chinWidth: -0.2, chin: -0.2, cheeks: -0.2, noseWidth: 0.35, noseBridge: -0.2, noseLength: 0.1, lips: 0.45, mouthWidth: -0.1, eyeSize: 0.4, eyeLids: -0.2, brow: -0.3, browTilt: 0.35, ears: 0.3, earsOut: 0.45, neck: -0.4, forehead: 0.2, eyebrows: 'soft', ageLines: 0 },
                height: 0.98, tone: [0.72, 0.56, 0.42], hairStyle: 'curls', hairColor: 0x14100c, browColor: 0x14100c, beard: 'none', stubble: 0.12, voice: 1.06,
                body: { age: 0.02, muscle: 0.36, weight: 0.3, race: [0.25, 0, 0.75] },
                wear: { top: 'jumper_charcoal', legs: 'chinos_stone', shoes: 'canvas_red', glasses: 'specs_gold' } },
            look: { skin: 0xa87850, shirt: 0x2a2a34, pants: 0x9a8a70, hair: 0x14100c, height: 0.98, width: 0.9, build: 0.86, belly: 0.95, female: false, hairStyle: 1, sleeves: 1, shorts: false, shoes: 0xd03838 },
            own: { name: 'Charcoal jumper, stone chinos, red canvas shoes and gold wire glasses' },
            skills: { driving: 0.5, shooting: 0.3, stealth: 0.95, strength: 0.3 },
            money: 1500, car: { kind: 'hatch', paint: 0x5a2a7a, finish: 'metallic', rim: 'five', rimColor: 0xd0b040, tint: 0.5, tune: {} },
            kit: [['knife', 0], ['lockpick', 0]], home: 1, haunt: 'hardware', doing: 'at the hardware shop, testing a reel of speaker wire',
        },
    ],
};
