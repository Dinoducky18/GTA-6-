// New York: the first city of the registry after Miami (round 21). Everything the game needs to know
// about the city that is not in its map data (web/models/cities/newyork.bin.gz, made from
// OpenStreetMap by web/tools/city/). docs/ADDING-A-CITY.md explains every field.
// This file is plain data: node.js reads it too (the converter and the tests). No imports.

export default {
    id: 'newyork',
    name: 'New York',
    state: 'New York',
    ready: true,
    blurb: 'Manhattan below 79th Street, the Brooklyn and Queens waterfront, Jersey City and Hoboken.',
    // the real area: Liberty Island and Jersey City in the west to Astoria and Bushwick in the east,
    // Brooklyn Heights in the south to 79th Street in the north (about 11.8 km x 10 km)
    area: { w: -74.060, e: -73.920, s: 40.685, n: 40.775 },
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
        { name: 'Upper West Side', lat: 40.7740, lon: -73.9820, kind: 'blocks', color: '#8fb878', landmark: 'Lincoln Center' },
        { name: 'Upper East Side', lat: 40.7690, lon: -73.9610, kind: 'blocks', color: '#9cc083', landmark: 'Museum Mile' },
        { name: 'Central Park', lat: 40.7700, lon: -73.9730, kind: 'civic', color: '#78b46e', landmark: 'the Sheep Meadow' },
        { name: 'Roosevelt Island', lat: 40.7610, lon: -73.9500, kind: 'blocks', color: '#66c8d0', landmark: 'the tramway' },
        { name: 'Governors Island', lat: 40.6890, lon: -74.0170, kind: 'civic', color: '#80c890', landmark: 'the old fort' },
        { name: 'Liberty Island', lat: 40.6895, lon: -74.0445, kind: 'civic', color: '#6fd0a8', landmark: 'the Statue of Liberty' },
        { name: 'Ellis Island', lat: 40.6990, lon: -74.0395, kind: 'civic', color: '#78d4b8', landmark: 'the immigration hall' },
        // Brooklyn
        { name: 'Brooklyn Heights', lat: 40.6960, lon: -73.9950, kind: 'old', color: '#c0855f', landmark: 'the Promenade', more: [[40.6880, -73.9960]], rise: 'low' },
        { name: 'DUMBO', lat: 40.7030, lon: -73.9890, kind: 'midtown', color: '#b06f9c', landmark: 'the bridge arches' },
        { name: 'Downtown Brooklyn', lat: 40.6925, lon: -73.9850, kind: 'towers', color: '#5a6fc0', landmark: 'Borough Hall' },
        { name: 'Fort Greene', lat: 40.6900, lon: -73.9730, kind: 'old', color: '#a87a5a', landmark: 'the park on the hill', more: [[40.6900, -73.9630]], rise: 'low' },
        { name: 'Navy Yard', lat: 40.7020, lon: -73.9700, kind: 'port', color: '#7c8a96', landmark: 'the dry docks' },
        { name: 'Williamsburg', lat: 40.7140, lon: -73.9590, kind: 'midtown', color: '#c88f6f', landmark: 'the bridge', more: [[40.7060, -73.9550]] },
        { name: 'Greenpoint', lat: 40.7290, lon: -73.9530, kind: 'blocks', color: '#b89a6a', landmark: 'the waterfront' },
        { name: 'Bushwick', lat: 40.7080, lon: -73.9330, kind: 'foundry', color: '#86705e', landmark: 'the warehouses', more: [[40.7200, -73.9330]] },
        { name: 'Bedford-Stuyvesant', lat: 40.6900, lon: -73.9450, kind: 'blocks', color: '#a8866a', landmark: 'the brownstone rows', more: [[40.6950, -73.9300]] },
        // Queens
        { name: 'Long Island City', lat: 40.7460, lon: -73.9500, kind: 'towers', color: '#5f96c4', landmark: 'the waterfront towers' },
        { name: 'Sunnyside', lat: 40.7430, lon: -73.9270, kind: 'blocks', color: '#b0a070', landmark: 'the rail yards' },
        { name: 'Astoria', lat: 40.7660, lon: -73.9300, kind: 'blocks', color: '#a8a060', landmark: 'the film studios' },
        { name: 'Maspeth', lat: 40.7290, lon: -73.9280, kind: 'industry', color: '#8e6a52', landmark: 'the creek' },
        // New Jersey
        { name: 'Jersey City', lat: 40.7170, lon: -74.0390, kind: 'towers', color: '#4f8fb0', landmark: 'Exchange Place', more: [[40.7260, -74.0380]] },
        { name: 'Bergen-Lafayette', lat: 40.7120, lon: -74.0570, kind: 'blocks', color: '#a09070', landmark: 'the canal' },
        { name: 'Liberty State Park', lat: 40.7030, lon: -74.0530, kind: 'civic', color: '#6fb46a', landmark: 'the old rail terminal' },
        { name: 'The Heights', lat: 40.7450, lon: -74.0500, kind: 'blocks', color: '#98b078', landmark: 'the cliff' },
        { name: 'Hoboken', lat: 40.7440, lon: -74.0320, kind: 'old', color: '#c89a70', landmark: 'the terminal', rise: 'low' },
        { name: 'Weehawken', lat: 40.7690, lon: -74.0200, kind: 'villas', color: '#8fc0a0', landmark: 'the duelling ground' },
    ],
    // what the game makes round the real area (world/plan.js): on each side the land goes on for `depth`
    // metres as a district of the given kind with the game's own streets (they join the real ones and
    // loop back), where the area's edge is land; water at the edge goes on as water. Beyond the belt:
    // `rim` (low wooded hills here; the sea carries on where the bay is)
    belt: {
        depth: 1800,
        n: { name: 'Uptown', kind: 'blocks', color: '#8a9a78' },
        e: { name: 'Queens', kind: 'suburb', color: '#a8b080' },
        s: { name: 'South Brooklyn', kind: 'blocks', color: '#a89878' },
        w: { name: 'Hudson County', kind: 'suburb', color: '#98a880' },
        rim: 'hills',
    },
    // the names of the waters: the nearest of these to a spot in the water
    waters: [
        { name: 'Hudson River', lat: 40.7400, lon: -74.0200 }, { name: 'Hudson River', lat: 40.7650, lon: -74.0050 }, { name: 'Hudson River', lat: 40.7150, lon: -74.0250 },
        { name: 'East River', lat: 40.7080, lon: -73.9950 }, { name: 'East River', lat: 40.7300, lon: -73.9680 }, { name: 'East River', lat: 40.7550, lon: -73.9580 }, { name: 'East River', lat: 40.7720, lon: -73.9400 },
        { name: 'Upper New York Bay', lat: 40.6920, lon: -74.0300 }, { name: 'Buttermilk Channel', lat: 40.6880, lon: -74.0080 },
        { name: 'Newtown Creek', lat: 40.7370, lon: -73.9480 }, { name: 'Wallabout Bay', lat: 40.7050, lon: -73.9720 },
    ],
    police: 'NYPD',
    // trees and ground (world/cities/biome.js reads these): temperate, deciduous; no palms
    biome: { trees: 'temperate', ground: 'temperate', beyond: 'hills' },
    // the weather table (world/weather/): four real seasons, snow in winter, no hurricanes
    weather: { climate: 'temperate', tmeanYear: 13, tswing: 12, snow: true, hurricanes: false },
    // colours: street-name signs, taxis, police cars
    colors: { sign: '#0a6a3a', taxi: '#f7b500', police: ['#ffffff', '#1a4fa0'] },
    // where flights leave from when the map has no airport of its own (the map's heliports are found by the converter too)
    flights: [{ name: 'Downtown Manhattan Heliport', lat: 40.7012, lon: -74.0090 }, { name: 'East 34th Street Heliport', lat: 40.7425, lon: -73.9720 }, { name: 'West 30th Street Heliport', lat: 40.7545, lon: -74.0070 }],
    // where a new game starts (a street corner is found near it)
    start: { lat: 40.7580, lon: -73.9855 },
    // landmark hooks: world/cities/newyork/landmarks.js builds them (lat, lon, the builder's name)
    landmarks: [],
    // the four people of New York (filled in below with the cast: game/roster.js shape)
    cast: [],
};
