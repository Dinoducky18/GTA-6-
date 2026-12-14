// Chicago's design for web/tools/city/synth.mjs (round 30): an original, stylised Chicago, not a copy of its map.
// Metres in the area (x east, z south). The lake fills the east; the river comes in from it, runs west to the forks and
// splits into the north branch (round an island of warehouses) and the south branch; a tight grid with three long
// diagonals; Lake Shore Drive along the water with parks and beaches outside it; the pier and the museum campus.
import { lotRules, byDistrict, lineZ, pw, rect, disc, spread } from './common.mjs';

export default function chicago(S) {
    const { W, H } = S;
    // ---- the lake: the shore walked from north to south (land on the right, the west)
    const lakeX = pw([[-300, 5300], [800, 5330], [1800, 5450], [2500, 5560], [3000, 5640], [4000, 5700], [4700, 5760], [6000, 5880], [7000, 5920], [7700, 5950]]);
    const shore = [];
    for (let z = -300; z <= 2540; z += 80) shore.push([lakeX(z), z]);
    shore.push([lakeX(2560), 2560], [6520, 2560], [6520, 2660], [lakeX(2660), 2660]);          // the pier
    for (let z = 2740; z <= 4880; z += 80) shore.push([lakeX(z), z]);
    shore.push([lakeX(4900), 4900], [6180, 5000], [6300, 5250], [6280, 5600], [6050, 5820], [lakeX(5960), 5960]);   // the museum point
    for (let z = 6040; z <= 7700; z += 80) shore.push([lakeX(z), z]);
    S.coast(shore);
    // ---- the river and its branches
    const main = S.river([[5800, 2938], [5000, 2930], [4400, 2946], [3700, 2922], [3050, 2900]], 78, 'the Chicago River');
    S.river([[3060, 2905], [2900, 2500], [2780, 1900], [2650, 1300], [2600, 700], [2450, 0], [2420, -300]], 62, 'the North Branch');
    S.river([[2780, 1940], [2985, 1500], [2930, 1000], [2610, 740]], 40, 'the North Branch Canal');
    S.river([[3050, 2895], [3085, 3600], [3060, 4400], [3000, 5200], [2750, 5900], [2300, 6600], [1900, 7300], [1780, 7700]], 72, 'the South Branch');
    void main;
    // ---- parks between the drive and the lake, the beaches, the big park downtown, the museum point
    const strip = (z0, z1, a, b, tags) => { const l = lineZ((z) => lakeX(z) + a, z0, z1, 80), r = lineZ((z) => lakeX(z) + b, z0, z1, 80).reverse(); S.zone([...l, ...r], tags); };
    strip(-200, 2480, -95, 600, { leisure: 'park', name: 'Lakefront Trail' });
    strip(2740, 7600, -95, 600, { leisure: 'park', name: 'Lakefront Trail' });
    strip(250, 1700, -40, 600, { natural: 'beach', name: 'Oak Street Sands' });
    strip(6200, 7300, -40, 600, { natural: 'beach', name: 'South Shore Sands' });
    // the north park (zoo, ponds) between the grid and the drive
    S.zone([...lineZ((z) => lakeX(z) - 480, -200, 1300, 80), ...lineZ((z) => lakeX(z) - 105, -200, 1300, 80).reverse()], { leisure: 'park', name: 'Lincoln Park' });
    S.water(disc(lakeX(300) - 300, 300, 70, 16), 'North Pond');
    S.water([[lakeX(800) - 330, 700], [lakeX(800) - 260, 700], [lakeX(1200) - 250, 1150], [lakeX(1200) - 320, 1150]], 'the South Lagoon');
    // Grant Park: from the river's mouth to the museum point, between the grid and the drive
    S.zone([[5190, 3080], ...lineZ((z) => lakeX(z) - 105, 3080, 4950, 80), [5190, 4950]], { leisure: 'park', name: 'Grant Park' });
    S.zone(rect(lakeX(5000) + 10, 4990, 6200, 5800), { leisure: 'park', name: 'Museum Point' });
    S.zone(rect(4100, 2990, 4500, 3060), { place: 'square', name: 'Riverwalk' });
    // (round 30) the pier is paved and kept free of lots: world/cities/chicago/landmarks.js builds its halls and its wheel
    S.zone(rect(5600, 2562, 6518, 2658), { leisure: 'promenade', place: 'square', name: 'Festival Pier' });
    // parks in the neighbourhoods
    S.zone(rect(560, 1000, 940, 1300), { leisure: 'park', name: 'Wicker Green' });
    S.zone(rect(1320, 3480, 1690, 3720), { leisure: 'park', name: 'Union Square Park' });
    S.zone(rect(560, 5560, 930, 5810), { leisure: 'park', name: 'Harrison Park' });
    S.zone(rect(3815, 6980, 4310, 7200), { leisure: 'park', name: 'Armour Square' });
    S.zone(rect(4440, 6120, 4690, 6370), { leisure: 'pitch', name: 'Bronzeville Fields' });
    S.zone(rect(2510, 3910, 2820, 4800), { landuse: 'railway', name: 'Union Yards' });
    S.zone(rect(3500, 5010, 3940, 5380), { landuse: 'railway', name: 'Polk Street Yards' });
    S.zone(rect(1880, 4880, 2700, 5600), { landuse: 'industrial', name: 'Canal Yards' });
    S.zone([[2640, 760], [2930, 1000], [2985, 1500], [2780, 1940], [2700, 1500]], { landuse: 'industrial', name: 'Goose Island' });

    // ---- streets: Lake Shore Drive, the grid, the diagonals
    S.road(lineZ((z) => lakeX(z) - 105 + (z > 4950 && z < 5960 ? -10 : 0), -300, 7700, 60), { hw: 'primary', name: 'Lake Shore Drive', span: 300 });
    const right = (z) => (z < 1300 ? lakeX(z) - 490 : z > 3060 && z < 4960 ? 5180 : lakeX(z) - 170);
    const inside = [[-6, -6], ...lineZ(right, -6, H + 6, 50), [-6, H + 6]];
    const NS = ['Halsted', 'Clybourn', 'Racine', 'Ashland', 'Paulina', 'Wood', 'Damen', 'Leavitt', 'Oakley', 'Western', 'Rockwell', 'Kedzie', 'Sacramento', 'Wells', 'Franklin', 'Orleans', 'Sedgwick', 'Larrabee', 'Dearborn', 'Clark', 'LaSalle', 'State', 'Wabash', 'Michigan', 'Rush', 'Fairbanks', 'Columbus', 'Peshtigo', 'Lakeview', 'Morgan', 'Sangamon', 'Peoria', 'Green', 'Union', 'Desplaines', 'Jefferson', 'Clinton', 'Canal', 'Lumber', 'Wentworth', 'Princeton', 'Wallace', 'Parnell', 'Normal', 'Indiana', 'Prairie', 'Calumet', 'King'];
    const EW = ['Fullerton', 'Belden', 'Webster', 'Dickens', 'Armitage', 'Willow', 'Wisconsin', 'North', 'Eugenie', 'Schiller', 'Goethe', 'Division', 'Elm', 'Oak', 'Chicago', 'Superior', 'Huron', 'Erie', 'Ontario', 'Ohio', 'Grand', 'Illinois', 'Hubbard', 'Kinzie', 'Carroll', 'Wacker', 'Lake', 'Randolph', 'Washington', 'Madison', 'Monroe', 'Adams', 'Jackson', 'Van Buren', 'Congress', 'Harrison', 'Balbo', 'Polk', 'Taylor', 'Roosevelt', 'Maxwell', 'Fourteenth', 'Sixteenth', 'Eighteenth', 'Cullerton', 'Cermak', 'Twenty-Second', 'Archer', 'Twenty-Fourth', 'Twenty-Sixth', 'Twenty-Eighth', 'Thirtieth', 'Thirty-First', 'Thirty-Third', 'Pershing', 'Thirty-Fifth', 'Thirty-Seventh', 'Thirty-Ninth', 'Fortieth', 'Forty-First', 'Forty-Third', 'Forty-Fifth', 'Forty-Seventh', 'Forty-Ninth', 'Fifty-First', 'Fifty-Third', 'Fifty-Fifth'];
    const NSX = (i) => 60 + 125 * i, EWZ = (j) => 50 + 110 * j;
    S.grid({ x0: 60, z0: 50, dx: 125, dz: 110, inside,
        ns: (i) => ({ hw: i % 8 === 5 ? 'primary' : i % 4 === 1 ? 'secondary' : i % 2 ? 'tertiary' : 'residential', name: `${NS[((i % NS.length) + NS.length) % NS.length]} ${i % 4 === 1 ? 'Avenue' : 'Street'}` }),
        ew: (j) => ({ hw: j % 8 === 2 ? 'primary' : j % 4 === 0 ? 'secondary' : j % 2 ? 'tertiary' : 'residential', name: `${EW[((j % EW.length) + EW.length) % EW.length]} ${j % 4 === 0 ? 'Avenue' : 'Street'}` }) });
    // (every fourth cross street carries on through the parks to the drive)
    for (let j = 0; j <= 66; j += 4) { const z = EWZ(j); if (z < 1300 || (z > 3060 && z < 4960)) S.road([[right(z), z], [lakeX(z) - 105, z]], { hw: 'secondary', name: `${EW[j % EW.length]} Avenue` }); }
    S.road([[NSX(28) + 2, 2800], [1600, 1180], [800, 380], [420, -6]], { hw: 'primary', name: 'Northwest Avenue' });
    S.road([[NSX(23), 3410], [1900, 4600], [700, 5800], [-6, 6510]], { hw: 'primary', name: 'Prairie Diagonal' });
    S.road([[NSX(30), 1820], [3350, 1300], [2980, 900], [2460, 390]], { hw: 'secondary', name: 'Clybourn Diagonal' });
    S.road([[NSX(24), 4890], [3420, 5500], [3060, 6000], [2500, 6560], [1650, H + 6]], { hw: 'secondary', name: 'Archer Diagonal' });
    // the pier's own street and the museum point's loop
    S.road([[lakeX(2610) - 105, 2610], [6440, 2610]], { hw: 'tertiary', name: 'Pier Promenade' });
    S.road([[lakeX(5100) - 115, 5100], [6050, 5160], [6170, 5420], [5990, 5700], [lakeX(5800) - 115, 5800]], { hw: 'tertiary', name: 'Museum Drive' });

    // ---- the buildings
    const R = lotRules({
        towers: { tags: (r, x, z) => {
            const near = Math.max(0.25, Math.min(1.6, 1.7 - Math.hypot(x - 4250, z - 3550) / 1300));
            const t = r * r, tall = t < 0.08 * near;
            const h = tall ? 150 + 280 * (t / (0.08 * near)) : r < 0.55 ? 45 + 110 * r : 24 + 36 * r;
            // the old towers (brick and terracotta, art deco) and the new (glass)
            return { building: ['office', 'office', 'commercial', 'hotel', 'apartments'][Math.floor(r * 37) % 5], height: h.toFixed(0) };
        } },
        // the three-flats: brick, three storeys, close together; the greystones of the north side
        blocks: { w: [7.5, 10], d: [16, 22], setback: 4, gap: 1.2, tags: (r) => ({ building: r < 0.9 ? 'apartments' : 'commercial', 'building:levels': r < 0.7 ? '3' : r < 0.9 ? '2' : '4' }) },
        // the bungalows: one and a half storeys, a little yard in front
        villas: { w: [8, 11], d: [13, 17], setback: 6, gap: 2.4, tags: (r) => ({ building: 'house', 'building:levels': r < 0.75 ? '1' : '2' }) },
    });
    S.build(byDistrict(S, R));

    // ---- named places (original names)
    const pick = (l, i) => l[i % l.length];
    for (const [x, z, name] of [[5150, 2150, 'Lakeside Memorial Hospital'], [1250, 4150, 'West Side General Hospital'], [4850, 6450, 'Bronzeville Community Hospital'], [3900, 800, 'Lincoln Children\'s Hospital']]) S.poi(x, z, { amenity: 'hospital', name, building: 'hospital' });
    for (const [x, z, name] of [[3950, 4400, 'Police District 1'], [3800, 1800, 'Police District 18'], [1500, 2900, 'Police District 12'], [2900, 6300, 'Police District 9'], [4700, 5600, 'Police District 2']]) S.poi(x, z, { amenity: 'police', name });
    const pizza = ['Deep Dish House', 'Lou\'s Deep Pan', 'The Crust Pit', 'Brothers Pan Pies', 'One More Slice', 'Caramel Crust Pizza', 'Tavern Cut Pizza', 'Lakeside Pan Pizza', 'Lakefront Pie Co.', 'Butter Crust Kitchen'];
    spread(S, 14, ['towers', 'midtown', 'old', 'blocks'], 11, (i) => ({ amenity: 'restaurant', cuisine: 'pizza', name: pick(pizza, i) }));
    const dogs = ['Poppy Seed Dogs', 'The Red Hot Stand', 'Dragged Through the Garden', 'Vienna Corner', 'Market Street Grill', 'Relish Shack', 'Sport Pepper Stand', 'Gus\'s Hot Dogs', 'The Wiener Window', 'Mustard Yellow Dogs'];
    spread(S, 14, ['towers', 'midtown', 'old', 'blocks', 'industry', 'villas'], 12, (i) => ({ amenity: 'fast_food', cuisine: 'hot_dog', name: pick(dogs, i) }));
    spread(S, 6, ['old', 'blocks', 'villas'], 13, (i) => ({ amenity: 'fast_food', cuisine: 'sandwich', name: pick(['Italian Beef Counter', 'Hot Giardiniera', 'Dipped and Juicy', 'Corner Beef Stand', 'Taylor Street Beef', 'The Gravy Boat'], i) }));
    spread(S, 10, ['old', 'midtown', 'blocks'], 14, (i) => ({ amenity: i % 3 === 0 ? 'music_venue' : 'bar', name: pick(['Blue Note Lounge', 'The Copper Mill Room', 'Kingsway Blues', 'Rita\'s Back Room', 'Lakeside Tap', 'Bleacher Bear Tavern', 'The Old Elevated', 'Red Line Tap', 'Lila\'s', 'Hide Away Tavern', 'Full Glass Bar', 'Southside Blues Room'], i) }));
    spread(S, 8, ['towers', 'midtown', 'old'], 15, (i) => ({ amenity: 'cafe', name: pick(['Steady Grounds', 'Loop Coffee', 'Bridge Brew', 'Windy Cup', 'Elevated Espresso', 'Lakeshore Roasters', 'Second City Coffee', 'Bean There'], i) }));
    spread(S, 8, ['towers', 'midtown', 'old', 'blocks', 'villas', 'industry'], 16, (i) => ({ amenity: 'fuel', name: pick(['Prairie Fuel', 'Lakeline Gas', 'Big Shoulders Gas', 'Midway Petrol', 'Windy City Fuel', 'Great Lakes Gas'], i) }));
    spread(S, 6, ['towers', 'midtown', 'old'], 17, (i) => ({ amenity: 'bank', name: pick(['First Lakes Bank', 'Prairie State Bank', 'Second City Savings', 'Union Stockyards Trust', 'Northern Shore Bank', 'Midwest Mercantile'], i) }));
    spread(S, 12, ['towers', 'midtown', 'old', 'blocks', 'villas'], 18, (i) => ({ shop: pick(['supermarket', 'convenience', 'clothes', 'convenience', 'hardware', 'pharmacy', 'shoes', 'books', 'music', 'deli', 'convenience', 'clothes'], i), name: pick(['Lakeview Grocery', 'Corner Mart', 'Mag Mile Outfitters', 'Lake Street Market', 'Northside Hardware', 'Lakeview Pharmacy', 'Shoe Loop', 'Printers Row Books', 'Spin Cycle Records', 'Pilsen Deli', 'Night Owl Mart', 'Windy Threads'], i) }));
    spread(S, 5, ['industry', 'foundry', 'blocks'], 19, (i) => ({ shop: 'car_repair', name: pick(['Ashland Auto Body', 'Goose Island Garage', 'Archer Motors', 'South Branch Repair', 'Kedzie Car Care'], i) }));
    for (const [x, z, n, a] of [[4400, 3350, 'The Chicagoan Theatre', 'theatre'], [4050, 3550, 'Oriental Hall', 'theatre'], [3700, 1150, 'Old Town Comedy Club', 'theatre'], [4200, 2600, 'River North Cinema', 'cinema'], [4560, 3830, 'Lakeline Hotel', 'hotel'], [4300, 3150, 'The Riverview Hotel', 'hotel'], [5100, 2550, 'Streeterville Grand Hotel', 'hotel']]) S.poi(x, z, a === 'hotel' ? { tourism: 'hotel', name: n } : { amenity: a, name: n });
    S.poi(6300, 2600, { amenity: 'ferry_terminal', name: 'Festival Pier Boats', free: true });
    // trees along the residential streets (the game plants its own too)
    for (let k = 0; k < 2600; k++) {
        const x = S.rnd(41, k) * W, z = S.rnd(42, k) * H;
        const d = S.district(x, z);
        if (!d || !['villas', 'blocks', 'civic'].includes(d.kind) || S.isWater(x, z)) continue;
        S.tree(x, z);
    }
}
