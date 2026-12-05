// New York: the first city of the registry after Miami (round 21). Everything the game needs to know
// about the city that is not in its map data (web/models/cities/newyork.bin.gz, made from
// OpenStreetMap by web/tools/city/). docs/ADDING-A-CITY.md explains every field.
// This file is plain data: node.js reads it too (the converter and the tests). No imports.

export default {
    id: 'newyork',
    name: 'New York',
    state: 'New York',
    ready: true,
    blurb: 'Lower and Midtown Manhattan up to the south end of Central Park, and the Brooklyn waterfront under the bridges.',
    // the real area (about 40 square km, land and the rivers between it): the Battery in the south to 62nd Street
    // and the south end of Central Park in the north, the middle of the Hudson in the west to the Brooklyn
    // waterfront (Brooklyn Heights, DUMBO, the Navy Yard, the Williamsburg shore) in the east: 4.8 km x 8.0 km
    area: { w: -74.0185, e: -73.962, s: 40.698, n: 40.770 },
    // (round 22) the expressways and the tunnels are kept, each on its own level (docs/ADDING-A-CITY.md 3.2.6)
    freeways: true,
    // the neighbourhoods as the game's districts. kind: one of the game's district kinds (world/plan.js),
    // so every rule treats the real place like the made-up one it is most like. rise: how tall the
    // buildings without a height on the map are guessed (high, mid, low, flat, house).
    districts: [
        // Manhattan
        { name: 'Financial District', lat: 40.7075, lon: -74.0100, kind: 'towers', color: '#3f6fb8', landmark: 'Wall Street' },
        { name: 'Battery Park City', lat: 40.7125, lon: -74.0160, kind: 'towers', color: '#5f86c4', landmark: 'the esplanade' },
        { name: 'Tribeca', lat: 40.7180, lon: -74.0085, kind: 'midtown', color: '#8a7fb8', landmark: 'the cast-iron lofts' },
        { name: 'Chinatown', lat: 40.7155, lon: -73.9975, kind: 'old', color: '#d4605a', landmark: 'Canal Street', rise: 'low' },
        { name: 'Lower East Side', lat: 40.7170, lon: -73.9850, kind: 'old', color: '#c8805a', landmark: 'the tenements', rise: 'low' },
        { name: 'SoHo', lat: 40.7235, lon: -74.0010, kind: 'midtown', color: '#c86f9c', landmark: 'the boutiques' },
        { name: 'Greenwich Village', lat: 40.7330, lon: -74.0020, kind: 'old', color: '#b08a60', landmark: 'Washington Square', more: [[40.7355, -74.0065]], rise: 'low' },
        { name: 'East Village', lat: 40.7270, lon: -73.9830, kind: 'old', color: '#a8705a', landmark: 'Tompkins Square', rise: 'low' },
        { name: 'Chelsea', lat: 40.7465, lon: -74.0010, kind: 'midtown', color: '#9a7fb8', landmark: 'the High Line' },
        { name: 'Gramercy', lat: 40.7370, lon: -73.9850, kind: 'blocks', color: '#a8906a', landmark: 'Union Square', more: [[40.7325, -73.9775]] },
        { name: 'Hudson Yards', lat: 40.7540, lon: -74.0010, kind: 'towers', color: '#4a7fc0', landmark: 'the new towers' },
        { name: 'Midtown', lat: 40.7560, lon: -73.9830, kind: 'towers', color: '#2f5fa8', landmark: 'Times Square', more: [[40.7520, -73.9760], [40.7610, -73.9760]] },
        { name: 'Murray Hill', lat: 40.7470, lon: -73.9760, kind: 'blocks', color: '#7aa0a8', landmark: 'the brownstones' },
        { name: "Hell's Kitchen", lat: 40.7640, lon: -73.9920, kind: 'blocks', color: '#b0705a', landmark: 'Restaurant Row' },
        { name: 'Lincoln Square', lat: 40.7685, lon: -73.9850, kind: 'blocks', color: '#8fb878', landmark: 'Columbus Circle' },
        { name: 'Central Park', lat: 40.7675, lon: -73.9760, kind: 'civic', color: '#78b46e', landmark: 'the Pond' },
        { name: 'Midtown East', lat: 40.7575, lon: -73.9690, kind: 'towers', color: '#4a6fb0', landmark: 'the United Nations' },
        { name: 'Kips Bay', lat: 40.7410, lon: -73.9770, kind: 'blocks', color: '#98a888', landmark: 'the hospitals on First Avenue' },
        { name: 'Two Bridges', lat: 40.7110, lon: -73.9940, kind: 'blocks', color: '#b89070', landmark: 'the bridge approaches' },
        { name: 'Garment District', lat: 40.7535, lon: -73.9900, kind: 'midtown', color: '#a070a8', landmark: 'the showrooms' },
        // Brooklyn
        { name: 'Brooklyn Heights', lat: 40.6995, lon: -73.9950, kind: 'old', color: '#c0855f', landmark: 'the Promenade', rise: 'low' },
        { name: 'DUMBO', lat: 40.7030, lon: -73.9890, kind: 'midtown', color: '#b06f9c', landmark: 'the bridge arches' },
        { name: 'Downtown Brooklyn', lat: 40.6995, lon: -73.9840, kind: 'towers', color: '#5a6fc0', landmark: 'the Manhattan Bridge plaza' },
        { name: 'Navy Yard', lat: 40.7020, lon: -73.9715, kind: 'port', color: '#7c8a96', landmark: 'the dry docks' },
        { name: 'Williamsburg', lat: 40.7135, lon: -73.9650, kind: 'midtown', color: '#c88f6f', landmark: 'the bridge', more: [[40.7200, -73.9635]] },
    ],
    // what the game makes round the real area (world/plan.js): on each side the land goes on for `depth`
    // metres as a district of the given kind with the game's own streets (they join the real ones and
    // loop back), where the area's edge is land; water at the edge goes on as water. Beyond the belt:
    // `rim` (low wooded hills here; the sea carries on where the bay is)
    belt: {
        depth: 1500,
        n: { name: 'Uptown', kind: 'blocks', color: '#8a9a78' },
        e: { name: 'Brooklyn', kind: 'blocks', color: '#a89878' },
        s: { name: 'South Brooklyn', kind: 'blocks', color: '#a09070' },
        rim: 'hills',
    },
    // the names of the waters: the nearest of these to a spot in the water
    waters: [
        { name: 'Hudson River', lat: 40.7400, lon: -74.0150 }, { name: 'Hudson River', lat: 40.7650, lon: -74.0050 }, { name: 'Hudson River', lat: 40.7150, lon: -74.0175 },
        { name: 'East River', lat: 40.7080, lon: -73.9950 }, { name: 'East River', lat: 40.7300, lon: -73.9690 }, { name: 'East River', lat: 40.7480, lon: -73.9670 },
        { name: 'Upper New York Bay', lat: 40.6995, lon: -74.0170 }, { name: 'Wallabout Bay', lat: 40.7068, lon: -73.9745 },
    ],
    police: 'NYPD',
    // (round 23) New York's words for the places the shared job texts name in Miami's invented terms (docs/ADDING-A-CITY.md
    // 4.1.18): {District} is the New York district that stands for that Miami one, as the missions' where-rules choose it
    names: [
        ['Seaglass & Pearl on the beachfront', 'Seaglass & Pearl in {Coral Beach}'], ['the car on the beachfront', 'the car in {Coral Beach}'], ['on the beachfront', 'in {Coral Beach}'],
        ['Club Sirocco on the strip', 'Club Sirocco in {Bayfront}'], ['on the strip', 'in {Bayfront}'],
        ['Villa Brisa on the islands', 'Villa Brisa in {Palm Isles}'], ['on the islands', 'in {Palm Isles}'], ['Palm Isles marina', '{Palm Isles} piers'],
        ['Boardwalk Drop', 'Waterfront Drop'], ['Glades Cookout', 'Rooftop Cookout'], ['the airport highway', 'the expressway'], ['past the airport', 'along the river'],
    ],
    // trees and ground (world/cities/biome.js reads these): temperate, deciduous; no palms
    biome: { trees: 'temperate', ground: 'temperate', beyond: 'hills' },
    // the weather table (world/weather/): four real seasons, snow in winter, no hurricanes
    weather: { climate: 'temperate', tmeanYear: 13, tswing: 12, rain: 0.55, snow: true, hurricanes: false, tornado: false, wildfire: false },
    // (round 22) the city at night (render/citynight.js): lit landmarks seen from far, screens that light the street, and
    // how many windows stay lit (tall and low buildings: in the evening, late, in the small hours). `at` is a landmark's
    // id, `off` metres from its foot [right, up, front]; `until`: the hour its lights are switched off
    night: {
        glows: [
            { at: 'empire', off: [0, 366, 0], w: 74, h: 120, color: '#ffe9c4', k: 1.5, until: 2 },
            { at: 'empire', off: [0, 300, 0], w: 96, h: 150, color: '#ffd9a0', k: 0.45, mode: 'wash', until: 2 },
            { at: 'chrysler', off: [0, 286, 0], w: 46, h: 86, color: '#eef3ff', k: 1.3, until: 2 },
            { at: 'oneworld', off: [0, 470, 0], w: 40, h: 150, color: '#cfe2ff', k: 1.2 },
            { at: 'oneworld', off: [0, 800, 0], w: 22, h: 560, color: '#bcd4ff', k: 0.3, mode: 'beam' },
            { at: 'timessquare', off: [0, 46, 0], w: 300, h: 130, color: '#ff8fd0', k: 0.22 },
            { at: 'grandcentral', off: [0, 20, 36], w: 96, h: 30, color: '#ffe2b0', k: 0.55, mode: 'wash' },
            { at: 'flatiron', off: [0, 60, 20], w: 30, h: 90, color: '#ffe6c0', k: 0.35, mode: 'wash', until: 1 },
        ],
        screens: [
            { at: 'timessquare', off: [-13, 11, -95], reach: 44, colors: ['#e8322c', '#18a0e0', '#f2c200', '#f0f0f0'], pace: 2.6 },
            { at: 'timessquare', off: [13, 12, -45], reach: 44, colors: ['#1fb85a', '#e84aa0', '#18a0e0', '#f07818'], pace: 3.4 },
            { at: 'timessquare', off: [-13, 11, 5], reach: 44, colors: ['#7a4ae0', '#f2c200', '#e8322c', '#18a0e0'], pace: 2.2 },
            { at: 'timessquare', off: [13, 12, 55], reach: 44, colors: ['#f07818', '#f0f0f0', '#1fb85a', '#e84aa0'], pace: 3.0 },
            { at: 'timessquare', off: [-13, 11, 100], reach: 44, colors: ['#18a0e0', '#e8322c', '#7a4ae0', '#f2c200'], pace: 2.8 },
        ],
        windows: { tall: [1.3, 1.12, 0.85], low: [0.6, 0.66, 0.45], nightlife: 0.66 },
    },
    // colours: street-name signs, taxis, police cars
    colors: { sign: '#0a6a3a', taxi: '#f7b500', taxis: ['#f7b500', '#f7b500', '#f7b500', '#8cc63f'], police: ['#ffffff', '#1a4fa0', '#1a4fa0'] },
    // where flights leave from when the map has no airport of its own (the map's heliports are found by the converter too)
    flights: [{ name: 'Downtown Manhattan Heliport', lat: 40.7012, lon: -74.0090 }, { name: 'East 34th Street Heliport', lat: 40.7425, lon: -73.9720 }, { name: 'West 30th Street Heliport', lat: 40.7545, lon: -74.0070 }],
    // where a new game starts (a street corner is found near it)
    start: { lat: 40.7580, lon: -73.9855 },
    // the people of the street (game/humanroster.js, game/people.js): the class of place of each kind of district, who
    // is about in each class, and how some of them dress (dark coats and suits in Midtown, black in the lofts)
    people: {
        where: { towers: 'downtown', midtown: 'lofts', old: 'old', blocks: '', civic: 'park', port: 'industry' },
        places: {
            downtown: { office: 7, street: 3, tourist: 2.6, shop: 1.2, student: 1, nightlife: 0.8, chef: 0.5, builder: 0.6, pensioner: 0.5, jogger: 0.4 },
            lofts: { street: 3.4, student: 2.2, nightlife: 2, shop: 1.6, office: 1.6, tourist: 1.6, chef: 0.8, jogger: 0.6 },
            old: { street: 3.6, pensioner: 1.8, student: 1.8, shop: 1.5, chef: 1.2, nightlife: 1.4, tourist: 1, builder: 0.6 },
            '': { street: 4, office: 1.6, pensioner: 1.5, student: 1.2, shop: 1, builder: 0.9, jogger: 0.7, mechanic: 0.4 },
            park: { jogger: 3.4, tourist: 3, street: 2, pensioner: 1.4, student: 1.4 },
            industry: { builder: 3.2, mechanic: 2.6, street: 2, office: 0.5 },
        },
        dress: [
            { jobs: ['office'], where: ['downtown'], p: 0.85, shirt: [0x1c1e24, 0x2a2e3a, 0x40444c, 0xe8e8e4, 0x1a2644, 0x8a8e96], pants: [0x15161a, 0x1c1e24, 0x2e3034] },
            { jobs: ['street', 'student', 'nightlife', 'shop'], where: ['lofts', 'old'], p: 0.55, shirt: [0x15161a, 0x1c1e24, 0x3a3a40, 0x5a1a22, 0xe8e8e4, 0x2a3a2a], pants: [0x15161a, 0x1a2030, 0x2e3034] },
            { jobs: ['builder', 'mechanic'], p: 0.7, shirt: [0xe07818, 0xd8d020, 0x2c3a4a, 0x4a4436], pants: [0x4a4436, 0x1a2644, 0x2e3034] },
            { jobs: ['jogger'], p: 0.6, shirt: [0xe8442c, 0x2ab0c0, 0xd8e020, 0xe8e8e4, 0x15161a], pants: [0x15161a, 0x2e3034] },
            { jobs: ['tourist'], p: 0.35, shirt: [0xe8e8e4, 0xc8202a, 0x1a4fa0, 0x15161a], pants: [0x1a2644, 0x8a7a58, 0x2e3034] },
        ],
    },
    // what they say (original lines; p: the kind of person, d: the kind of district, w: the weather, h: the part of the day)
    lines: {
        'ped.greet': [
            "How you doin'.", "Hey. Keep it moving.", "Morning.", "'Scuse me, coming through.", "You good?", "Take it easy.",
            { t: "You lost? Avenues go up and down, streets go across. That's the whole trick.", p: ['local', 'elder'] },
            { t: "Don't stop in the middle of the sidewalk, pal. Pull over like a car.", d: ['towers', 'midtown'] },
            { t: "Welcome to New York. Walk fast and look like you know.", p: ['tourist', 'local'] },
            { t: "Best slice is two blocks that way. Don't tell anybody.", d: ['old', 'blocks'] },
            { t: "Rent went up again. Of course it did.", p: ['local', 'student', 'worker'] },
            { t: "The train's delayed. The train is always delayed.", p: ['suit', 'student', 'worker'] },
            { t: "Used to be all printers down here. Now it's coffee for nine dollars.", d: ['midtown', 'old'], p: ['elder', 'local'] },
            { t: "Lunch is fifteen minutes. Walk and eat.", d: 'towers', h: 'day', p: 'suit' },
            { t: "Nice day for the park, if you can find a bench.", d: 'civic', w: 'clear' },
            { t: "Bridge traffic's backed up to Canal. Walk it, it's faster.", d: ['old', 'blocks'] },
            { t: "Crane's been up there two years. Tower's never finished.", d: ['towers', 'midtown'], p: ['worker', 'local'] },
            { t: "Evening. City looks good from here, doesn't it.", h: ['evening', 'night'], d: ['old', 'port', 'midtown'] },
        ],
        'ped.weather': [
            { t: "Wind off the river goes right through you.", w: ['clear', 'overcast'], h: ['morning', 'evening'] },
            { t: "Steam's coming out of every manhole. Winter's here.", w: 'snow' },
            { t: "Snow's pretty for an hour. Then it's grey slush till March.", w: 'snow' },
            { t: "August in the subway. Don't ask.", w: ['clear', 'hazy'], h: 'day' },
            { t: "Rain. Now watch every cab in the city disappear.", w: ['rain', 'storm'] },
            { t: "Umbrella lasted one block. One.", w: 'storm' },
            { t: "Can't see the tops of the towers. Fog ate them.", w: 'fog' },
            { t: "First warm day. Everybody's outside pretending it's summer.", w: 'clear', h: 'day' },
        ],
        'ped.bumped': ["Hey! I'm walking here!", "Watch it!", "Excuse you.", "Eyes up, buddy.", { t: "This coat cost more than your car.", p: 'suit' }],
        'ped.speeding': ["It's a street, not a runway!", "Slow down! There's a school on this block!", "Where's the fire?"],
        'driver.honk': ["Move! The light's not getting any greener!", "Come on, come on, come on!", "It's the pedal on the right!", "You're blocking the box!"],
        'driver.cutoff': ["Nice signal! Oh wait, there wasn't one!", "Jersey plates. Figures.", "You drive like you're double-parked!"],
        'driver.crash': ["Are you kidding me? I just got out of the shop!", "You hit me! On a one-way street!", "That's it. I'm taking the train."],
        'taxi.chat': [
            "Crosstown's a parking lot. I'm going down the river side.",
            "Twenty years driving. Never once made the light at Canal.",
            "Bridge or tunnel? Trick question. They're both jammed.",
            "You want fast or you want the meter low? Pick one.",
        ],
        'shop.thanks': ["Next!", "Have a good one.", "Thanks, boss.", "Stay warm out there."],
    },
    // a few lines for each radio host about this city (original; said among the station's own)
    radio: {
        all: ["Good evening, New York. Eight million stories and one working elevator.", "Traffic on the bridges is what you think it is. Stay in, turn this up.", "From the Battery to the park, this one's for everybody still awake."],
    },
    // landmark hooks: world/cities/newyork/landmarks.js builds them (lat, lon, the builder's name)
    // (yaw: Manhattan's grid lies 29 degrees off north; 2.636 turns a landmark's front up the avenues, -0.506 down them.
    // clear: the map's own buildings within that many metres are left out, the landmark stands there instead)
    landmarks: [
        { id: 'empire', name: 'Empire State Building', lat: 40.74844, lon: -73.98566, build: 'empire', yaw: 2.636, clear: 62 },
        { id: 'chrysler', name: 'Chrysler Building', lat: 40.75162, lon: -73.97545, build: 'chrysler', yaw: -0.506, clear: 36 },
        { id: 'oneworld', name: 'One World Trade Center', lat: 40.71300, lon: -74.01318, build: 'oneworld', yaw: -0.506, clear: 46 },
        { id: 'flatiron', name: 'Flatiron Building', lat: 40.74105, lon: -73.98965, build: 'flatiron', yaw: 2.636, clear: 30 },
        { id: 'timessquare', name: 'Times Square', lat: 40.75800, lon: -73.98550, build: 'timessquare', yaw: 2.636 },
        { id: 'grandcentral', name: 'Grand Central Terminal', lat: 40.75273, lon: -73.97723, build: 'grandcentral', yaw: -0.506, clear: 62 },
        { id: 'brooklynbridge', name: 'Brooklyn Bridge', lat: 40.70610, lon: -73.99690, build: 'bridgeTowers', bridge: 'Brooklyn Bridge', height: 84 },
        { id: 'manhattanbridge', name: 'Manhattan Bridge', lat: 40.70750, lon: -73.99080, build: 'bridgeTowers', bridge: 'Manhattan Bridge', stone: false, color: 0x4a6a8c, height: 98 },
        { id: 'williamsburgbridge', name: 'Williamsburg Bridge', lat: 40.71370, lon: -73.97240, build: 'bridgeTowers', bridge: 'Williamsburg Bridge', stone: false, color: 0x7c8084, height: 94 },
        // (she stands 2.6 km south-west of the Battery, outside this map; brought in to 1.1 km so that she is seen from it)
        // (round 23: the island is walkable, with a pier; `to`: the Battery, which the pier faces. The ferry runs between it and
        // the terminal below: world/cities/newyork/runtime.js)
        { id: 'liberty', name: 'Statue of Liberty', lat: 40.69350, lon: -74.02500, build: 'liberty', yaw: 0.785, to: [40.7030, -74.0170] },
        { id: 'batteryferry', name: 'Battery Ferry Terminal', lat: 40.70300, lon: -74.01700, build: 'ferryTerminal', to: [40.6935, -74.0250], onRoad: true },
        { id: 'pond', name: 'The Pond, Central Park', lat: 40.76590, lon: -73.97420, build: 'pond', yaw: 2.636 },
    ],
    // the four people of New York (the shape of game/roster.js CAST; the order is the game's: a driver, a strong
    // man, a shot, a quiet hand; the first and third are women, the second and fourth men: the voices follow)
    cast: [
        {
            id: 'ny_rosa', name: 'Rosa Delgado', short: 'Rosa',
            story: 'Drove a yellow cab on the night shift out of Long Island City until the medallion was sold from under her; she still knows which avenue is moving.',
            face: 'A woman in her mid thirties, warm brown skin, dark curly hair cut to the jaw, a watchful half-smile; medium height, quick hands.',
            look: { skin: 0xb07850, shirt: 0xf7b500, pants: 0x20242c, hair: 0x15100c, height: 1, width: 1, build: 1, belly: 1, female: true, hairStyle: 1, sleeves: 0, shorts: false, shoes: 0x202020 },
            own: { name: 'Cab-yellow top and dark jeans' },
            skills: { driving: 0.85, shooting: 0.35, stealth: 0.4, strength: 0.3 },
            money: 600, car: { kind: 'saloon', paint: 0x1a1a1e, finish: 'gloss', rim: 'five', rimColor: 0xc8ccd0, tint: 0.4, tune: {} },
            person: { face: { shape: 'round', cheekbones: 0.3, cheeks: 0.5, jaw: 0.15, chin: -0.2, chinWidth: 0.3, noseWidth: 0.5, noseBridge: -0.3, noseTip: 0.3, noseLength: -0.25, eyeSize: 0.4, eyeShape: 0.3, eyeSpacing: 0.2, lips: 0.6, mouthWidth: 0.35, mouthCorners: 0.4, brow: -0.1, browTilt: 0.2, forehead: -0.2, eyebrows: 'full', ageLines: 0.15 },
                height: 0.96, body: { age: 0.2, muscle: 0.5, weight: 0.45, race: [0.6, 0.05, 0.35] }, tone: [0.78, 0.6, 0.45], hairStyle: 'bob', hairColor: 0x15100c, browColor: 0x15100c, brow: 1, beard: 'none', stubble: 0, scar: false, voice: 1.05,
                wear: { top: 'tee_mustard', legs: 'jeans_black', shoes: 'trainers_black' } },
            kit: [['glock17', 2]], home: 0, haunt: 'taxi', doing: 'by the taxi rank, counting the off-duty lights',
        },
        {
            id: 'ny_book', name: 'Booker Halloran', short: 'Book',
            story: 'Walked the high steel on the West Side towers for fifteen years, until a fight that was not his cost him his union card.',
            face: 'A broad man of about forty, dark brown skin, close-cropped hair going grey at the temples, a scar through one eyebrow; tall, heavy arms.',
            look: { skin: 0x5a3a28, shirt: 0xc8502a, pants: 0x4a4436, hair: 0x1a1612, height: 1.09, width: 1.12, build: 1.32, belly: 1.1, female: false, hairStyle: 2, sleeves: 0, shorts: false, shoes: 0x5a4020 },
            own: { name: 'Rust work shirt and canvas trousers' },
            skills: { driving: 0.4, shooting: 0.3, stealth: 0.2, strength: 0.95 },
            money: 1100, car: { kind: 'pickup', paint: 0x5a1a1a, finish: 'gloss', rim: 'five', rimColor: 0x2a2a2a, tint: 0.25, tune: {} },
            person: { face: { shape: 'square', jaw: 0.7, chin: 0.35, chinWidth: 0.5, brow: 0.6, noseWidth: 0.6, noseSize: 0.3, noseBridge: 0.1, lips: 0.55, eyeSize: -0.2, eyeDepth: 0.4, neck: 0.7, ears: 0.1, fat: 0.2, scar: 'brow', eyebrows: 'heavy', ageLines: 0.3 },
                height: 1.06, body: { age: 0.3, muscle: 0.85, weight: 0.7, race: [0.05, 0, 0.95] }, tone: [0.42, 0.3, 0.22], hairStyle: 'short', hairColor: 0x2a2624, browColor: 0x1a1612, brow: 0, beard: 'shortbeard', stubble: 0.4, scar: true, voice: 0.82,
                wear: { top: 'check_red', legs: 'work_tan', shoes: 'boots_brown' } },
            kit: [['crowbar', 0], ['bat', 0]], home: 3, haunt: 'chop', doing: 'outside the breakers, arguing about a transmission',
        },
        {
            id: 'ny_yuna', name: 'Yuna Sato', short: 'Yuna',
            story: 'Six years a transit officer with the best score on the range, gone the week her partner\'s report went missing from the file.',
            face: 'A woman of about thirty, light skin, straight black hair in a low knot, steady dark eyes; lean, stands very still.',
            look: { skin: 0xe8c4a0, shirt: 0x2a3a5a, pants: 0x18181c, hair: 0x101014, height: 0.99, width: 0.93, build: 0.9, belly: 1, female: true, hairStyle: 1, sleeves: 1, shorts: false, shoes: 0x141414 },
            own: { name: 'Navy jacket and black trousers' },
            skills: { driving: 0.5, shooting: 0.95, stealth: 0.5, strength: 0.25 },
            money: 2200, car: { kind: 'hatch', paint: 0x3a5a7a, finish: 'metallic', rim: 'five', rimColor: 0x2a2a2a, tint: 0.4, tune: {} },
            person: { face: { shape: 'oval', cheekbones: 0.35, cheeks: -0.25, jaw: -0.35, chinWidth: -0.4, chin: -0.1, noseBridge: -0.45, noseWidth: 0.05, noseLength: -0.2, noseSize: -0.3, eyeShape: 0.5, eyeLids: 0.55, eyeSpacing: 0.15, lips: 0.1, mouthWidth: -0.25, brow: -0.2, eyebrows: 'fine', ageLines: 0 },
                height: 0.97, body: { age: 0.12, muscle: 0.5, weight: 0.35, race: [0.05, 0.95, 0] }, tone: [0.98, 0.88, 0.76], hairStyle: 'ponytail', hairColor: 0x101014, browColor: 0x101014, brow: 1, beard: 'none', stubble: 0, scar: false, voice: 1.0,
                wear: { top: 'long_navy', legs: 'trousers_black', shoes: 'oxfords_black' } },
            kit: [['glock17', 2], ['r700', 2]], home: 2, haunt: 'gunshop', doing: 'outside the gun shop, reading the range times',
        },
        {
            id: 'ny_sal', name: 'Sal Ferrante', short: 'Sal',
            story: 'Superintendent of the same Lower East Side building for thirty years: a key for every door, and he knows which alarms were never wired.',
            face: 'A man of sixty, olive skin, thin white hair under a flat cap, heavy glasses, a ring of keys on his belt; short and unhurried.',
            look: { skin: 0xb08058, shirt: 0x4a4a3a, pants: 0x2c2c30, hair: 0xd0d0d0, hat: 0x3a3428, height: 0.94, width: 1, build: 1, belly: 1.12, female: false, hairStyle: 3, sleeves: 1, shorts: false, shoes: 0x1c1c1c },
            own: { name: 'Olive work jacket and flat cap' },
            skills: { driving: 0.45, shooting: 0.3, stealth: 0.95, strength: 0.4 },
            money: 950, car: { kind: 'van', paint: 0x6a6e72, finish: 'gloss', rim: 'five', rimColor: 0xc8ccd0, tint: 0.2, tune: {} },
            person: { face: { shape: 'round', noseLength: 0.55, noseBridge: 0.6, noseSize: 0.5, noseTip: -0.4, ears: 0.6, lobes: 0.6, earsOut: 0.3, eyeBags: 0.7, eyeSize: -0.3, eyeLids: 0.4, lips: -0.4, mouthCorners: -0.25, jaw: 0.1, cheeks: 0.25, doubleChin: 0.4, brow: 0.2, eyebrows: 'heavy', ageLines: 0.85 },
                height: 0.93, body: { age: 0.7, muscle: 0.35, weight: 0.6, race: [0.9, 0, 0.1] }, tone: [0.86, 0.68, 0.52], hairStyle: 'short', hairColor: 0xd0d0d0, browColor: 0xa0a0a0, brow: 1, beard: 'none', stubble: 0.3, scar: false, voice: 0.9,
                wear: { top: 'field_olive', legs: 'trousers_charcoal', shoes: 'loafers_black', hat: 'cap_olive', glasses: 'specs_tortoise' } },
            kit: [['knife', 0], ['lockpick', 0]], home: 1, haunt: 'hardware', doing: 'at the hardware shop, weighing up a deadbolt',
        },
    ],
};
