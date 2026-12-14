// San Francisco's design for web/tools/city/synth.mjs (round 30): an original, stylised San Francisco, not a copy of its
// map. Metres in the area (x east, z south). The bay on the north and east, the strait in the north-west with the red
// bridge to the headlands, the bay span out to an island, piers, steep hills, two grids (the small one north of the
// main diagonal, the big one south of it turned with it), the long park, the wooded fort, the twin summits' ring roads.
import { lotRules, byDistrict, pw, rect, disc, hill, spread } from './common.mjs';

export default function sanfrancisco(S) {
    const { W, H } = S;
    // ---- the shores: the headlands (land on the right walking: north of the strait)
    S.coast([[2600, -300], [2600, 250], [2400, 470], [1600, 520], [800, 545], [-300, 560]]);
    // the city's shore: west to east along the strait and the north waterfront, then south down the bay
    const north = [[-300, 1420], [300, 1385], [900, 1330], [1500, 1300], [2200, 1265], [2700, 1300], [3200, 1255], [3550, 1235]];
    const wharfPiers = [3600, 3800, 4000];
    const shore = [...north];
    for (const x of wharfPiers) shore.push([x, 1228], [x + 15, 960], [x + 85, 960], [x + 100, 1222]);
    shore.push([4300, 1185], [4700, 1150], [5200, 1240], [5600, 1480], [5800, 1950], [5880, 2200]);
    const eastX = pw([[2200, 5880], [3000, 5930], [3900, 6000], [4600, 6100], [5400, 6300], [6200, 6450], [7400, 6600]]);
    const piers = [2250, 2480, 3300, 3530, 3760, 4000, 5800, 6050];
    for (let z = 2240; z <= 7400; z += 40) {
        const p = piers.find((q) => z >= q && z < q + 40);
        if (p !== undefined) { const x = eastX(p); shore.push([x, p], [x + 340, p + 2], [x + 340, p + 62], [x, p + 64]); z = p + 64; continue; }
        shore.push([eastX(z), z]);
    }
    S.coast(shore);
    // the islands: the one under the bay span, and the old prison's rock
    S.island([[6880, 2600], [7180, 2560], [7360, 2700], [7380, 3150], [7080, 3380], [6880, 3250], [6840, 2900]]);
    S.island([[4250, 340], [4620, 330], [4640, 520], [4300, 540]]);
    // ---- hills (heights above the bay), falling to the water's edge over 200 m
    const hills = [hill(4650, 1560, 700, 80), hill(3400, 1850, 800, 88), hill(4000, 2450, 900, 96), hill(2300, 2250, 1200, 105), hill(900, 1950, 1000, 55),
        hill(1650, 5600, 1100, 105), hill(1980, 5680, 1000, 95), hill(5150, 5400, 750, 72), hill(4350, 6550, 800, 95), hill(1200, 150, 1300, 130), hill(3000, 4300, 1300, 45), hill(700, 6200, 1500, 50)];
    S.heights((x, z) => {
        let h = 3 + 12 * Math.min(1, Math.max(0, (z - 1500) / 3000)) * Math.min(1, Math.max(0, (6000 - x) / 2500));
        for (const f of hills) h += f(x, z);
        return h * Math.min(1, Math.max(0.05, S.shoreDist(x, z) / 220));
    });
    // ---- parks, woods, the lake
    S.zone(rect(-10, 3480, 2620, 3960), { leisure: 'park', name: 'Golden Park' });
    S.water(disc(1300, 3720, 110, 18), 'Spreckels Lake');
    S.water([[1850, 3620], [2050, 3610], [2080, 3700], [1870, 3720]], 'Stow Pond');
    S.zone([[-10, 1340], [1380, 1300], [1420, 2720], [-10, 2780]], { natural: 'wood', name: 'Presidio Woods' });
    S.zone([[-10, -10], [2600, -10], [2600, 240], [2400, 460], [-10, 550]], { natural: 'wood', name: 'Headlands' });
    S.zone(rect(4400, 380, 4560, 500), { leisure: 'park', name: 'The Rock' });
    S.zone(disc(1810, 5640, 330, 24), { natural: 'scrub', name: 'Twin Summits' });
    S.zone(rect(2390, 1360, 2900, 1460), { leisure: 'park', name: 'Marina Green' });
    S.zone(rect(4580, 1450, 4760, 1620), { leisure: 'park', name: 'Pioneer Park' });
    S.zone(rect(2770, 3200, 2960, 3330), { leisure: 'park', name: 'Alamo Square' });
    S.zone(rect(3640, 5300, 3910, 5480), { leisure: 'park', name: 'Dolores Park' });
    S.zone(disc(4350, 6550, 170, 18), { natural: 'scrub', name: 'Bernal Hilltop' });
    S.zone(rect(3480, 3480, 3700, 3720), { place: 'square', name: 'Civic Center Plaza' });
    S.zone(rect(6050, 5450, 6380, 6000), { landuse: 'industrial', name: 'Pier 70 Yards' });
    // (round 30, the landmarks' plots: the grid keeps out of them, world/cities/sanfrancisco/ builds on them)
    const plots = [rect(3480, 3480, 3700, 3720), rect(2770, 3205, 3010, 3330), rect(1690, 1415, 1930, 1645), rect(5860, 4795, 6040, 4965)];
    S.zone(rect(1690, 1415, 1930, 1645), { leisure: 'park', name: 'Fine Arts Lagoon' });

    // ---- streets
    // the waterfront: along the north shore and down the east side, 70 m inland
    const front = [[2700, 1360], [3200, 1320], [3600, 1305], [4300, 1255], [4700, 1220], [5150, 1300], [5500, 1520], [5700, 1960], ...[2200, 2700, 3300, 3900, 4600, 5400, 6200, 7000, 7420].map((z) => [eastX(z) - 75, z])];
    S.road(S.smooth(front, 40), { hw: 'primary', name: 'The Embarcadero' });
    S.road(S.smooth([[300, 1450], [1000, 1420], [1500, 1406], [1700, 1400], [2700, 1360]], 40), { hw: 'secondary', name: 'Marina Boulevard' });
    // the main diagonal and the two grids
    const M0 = [5800, 2780], M1 = [1900, 5850];
    S.road([M0, M1], { hw: 'primary', name: 'Market Street' });
    const mdx = M1[0] - M0[0], mdz = M1[1] - M0[1], mlen = Math.hypot(mdx, mdz), rot = Math.atan2(mdz, mdx);
    const onMarket = (z) => M0[0] + mdx * (z - M0[1]) / mdz;
    // south of the main street (SoMa): the big blocks turned with it, out to the bay and down to the Mission's edge
    const somaEnd = 4700;
    const soma = [M0, [eastX(2780) - 80, 2780], ...[3300, 3900, 4400, somaEnd].map((z) => [eastX(z) - 80, z]), [onMarket(somaEnd) + 80, somaEnd]];
    // (the main street turned as the grid's u axis; v across it, south-east positive)
    S.grid({ x0: M0[0], z0: M0[1], rot, dx: 125, dz: 210, inside: soma,
        ns: (i) => ({ hw: i % 4 === 0 ? 'secondary' : 'residential', name: `${['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth', 'Thirteenth', 'Fourteenth', 'Fifteenth', 'Sixteenth', 'Seventeenth', 'Eighteenth', 'Nineteenth', 'Twentieth', 'Twenty-First', 'Twenty-Second', 'Twenty-Third', 'Twenty-Fourth', 'Twenty-Fifth', 'Twenty-Sixth', 'Twenty-Seventh', 'Twenty-Eighth', 'Twenty-Ninth', 'Thirtieth', 'Thirty-First', 'Thirty-Second'][Math.abs(i) % 32]} Street` }),
        ew: (j) => (j <= 0 ? null : { hw: j % 2 ? 'secondary' : 'tertiary', name: `${['Mission', 'Howard', 'Folsom', 'Harrison', 'Bryant', 'Brannan', 'Townsend', 'King', 'Berry', 'Channel', 'Mariposa', 'Eighteenth'][j % 12]} Street` }) });
    // the small grid everywhere else (north of the main street, the Mission, the west): axis-aligned
    const land = [[-6, 1400], [2700, 1330], [3200, 1295], [3600, 1280], [4300, 1230], [4700, 1195], [5150, 1275], [5480, 1490], [5680, 1950], ...[2200, 2780].map((z) => [eastX(z) - 80, z]), M0, [onMarket(somaEnd) + 80, somaEnd], [eastX(somaEnd) - 80, somaEnd], ...[5400, 6200, H + 6].map((z) => [eastX(z) - 80, z]), [-6, H + 6]];
    const ring = disc(1810, 5640, 820, 48);
    const NSN = ['Gough', 'Octavia', 'Laguna', 'Buchanan', 'Webster', 'Fillmore', 'Steiner', 'Pierce', 'Scott', 'Divisadero', 'Broderick', 'Baker', 'Lyon', 'Masonic', 'Ashbury', 'Clayton', 'Cole', 'Shrader', 'Stanyan', 'Arguello', 'Funston', 'Leavenworth', 'Hyde', 'Larkin', 'Polk', 'Van Ness', 'Franklin', 'Jones', 'Taylor', 'Mason', 'Powell', 'Stockton', 'Grant', 'Kearny', 'Montgomery', 'Sansome', 'Battery', 'Front', 'Davis', 'Drumm', 'Steuart', 'Spear', 'Main', 'Beale', 'Fremont', 'Valencia', 'Guerrero', 'Dolores', 'Church', 'Sanchez', 'Noe', 'Castro', 'Diamond', 'Douglass', 'Hoffman'];
    const EWN = ['Jefferson', 'Beach', 'North Point', 'Bay', 'Francisco', 'Chestnut', 'Lombard', 'Greenwich', 'Filbert', 'Union', 'Green', 'Vallejo', 'Broadway', 'Pacific', 'Jackson', 'Washington', 'Clay', 'Sacramento', 'California', 'Pine', 'Bush', 'Sutter', 'Post', 'Geary', 'O\'Farrell', 'Ellis', 'Eddy', 'Turk', 'Golden Gate', 'McAllister', 'Fulton', 'Grove', 'Hayes', 'Fell', 'Oak', 'Page', 'Haight', 'Waller', 'Duboce', 'Hermann', 'Market', 'Fourteenth', 'Fifteenth', 'Sixteenth', 'Seventeenth', 'Eighteenth', 'Nineteenth', 'Twentieth', 'Liberty', 'Twenty-First', 'Twenty-Second', 'Twenty-Third', 'Twenty-Fourth', 'Twenty-Fifth', 'Twenty-Sixth', 'Cesar', 'Army', 'Precita', 'Bernal', 'Cortland', 'Crescent', 'Silver', 'Excelsior', 'Persia', 'Russia', 'France', 'Italy', 'Amazon', 'Geneva', 'Rolph', 'Ocean', 'Lakeview', 'Lobos'];
    S.grid({ x0: 60, z0: 1450, dx: 125, dz: 92, inside: land, exclude: [soma, ring, rect(-10, 1340, 1380, 2740), rect(-10, 3500, 2620, 3940), rect(5980, 5450, 6400, 6010), ...plots],
        ns: (i) => ({ hw: i % 8 === 2 ? 'primary' : i % 4 === 0 ? 'secondary' : 'residential', name: `${NSN[((i % NSN.length) + NSN.length) % NSN.length]} Street` }),
        ew: (j) => ({ hw: j % 9 === 4 ? 'primary' : j % 3 === 0 ? 'secondary' : 'residential', name: `${EWN[((j % EWN.length) + EWN.length) % EWN.length]} Street` }) });
    // the twin summits: two rings and the roads up between them
    S.road([...ring, ring[0]], { hw: 'tertiary', name: 'Summit Circle' });
    const inner = disc(1810, 5640, 470, 36);
    S.road([...inner, inner[0]], { hw: 'residential', name: 'Twin Peaks Boulevard' });
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + 0.2; S.road([[1810 + Math.cos(a) * 470, 5640 + Math.sin(a) * 470], [1810 + Math.cos(a) * 820, 5640 + Math.sin(a) * 820]], { hw: 'residential', name: `${['Clarendon', 'Portola', 'Burnett', 'Panorama', 'Woodside', 'Midcrest', 'Dellbrook', 'Glenview'][k]} Avenue` }); }
    // the fort's roads through the woods, the red bridge and its road over the headlands
    // (each road of the fort ends on a point of another, so the network is one)
    S.road(S.smooth([[1435, 2830], [1420, 2400], [1300, 2000], [1500, 1600], [1500, 1406]], 30), { hw: 'primary', name: 'Bridge Approach' });
    S.road([[1500, 1406], [1500, 470]], { hw: 'primary', name: 'Red Bridge', span: 1100 });
    S.road(S.smooth([[1500, 470], [1480, 250], [1300, 80], [1250, -10]], 30), { hw: 'primary', name: 'Headlands Road' });
    S.road(S.smooth([[-6, 1900], [500, 1950], [900, 2100], [1350, 2050]], 30), { hw: 'tertiary', name: 'Presidio Drive' });
    S.road(S.smooth([[300, 1450], [500, 1700], [800, 2250], [1420, 2400]], 30), { hw: 'tertiary', name: 'Fort Road' });
    // the long park's drive
    S.road(S.smooth([[-6, 3720], [600, 3640], [1300, 3860], [2000, 3780], [2620, 3658]], 30), { hw: 'tertiary', name: 'Park Drive' });
    // the bay span, from the foot of the main street out to the island
    S.road([[eastX(2730) - 75, 2730], [6980, 2730], [7150, 2800], [7300, 2900]], { hw: 'primary', name: 'Bay Span', span: 1300 });
    S.road(S.smooth([[7300, 2900], [7250, 3150], [7050, 3300], [6900, 3150], [6900, 2850], [6980, 2730]], 20), { hw: 'tertiary', name: 'Island Loop' });
    // the crooked street: down the east face of Russian Hill in tight bends (between two cross streets of the grid)
    { const x0 = 3485, z0 = 1450 + 92 * 7, z1 = z0 + 92, pts = []; for (let k = 0; k <= 8; k++) pts.push([x0 + (k % 2 ? 22 : -22) * (k > 0 && k < 8 ? 1 : 0), z0 + (z1 - z0) * k / 8]); S.road(pts, { hw: 'residential', name: 'Crooked Lombard' }); }

    // ---- the buildings
    const R = lotRules({
        // the Victorian row houses: narrow, three storeys, shoulder to shoulder
        blocks: { w: [6, 8.5], d: [17, 24], setback: 3, gap: 0.3, tags: (r) => ({ building: r < 0.9 ? 'apartments' : 'commercial', 'building:levels': r < 0.6 ? '3' : r < 0.85 ? '2' : '4' }) },
        villas: { w: [8, 12], d: [14, 19], setback: 4, gap: 1.6, tags: (r) => ({ building: 'house', 'building:levels': r < 0.6 ? '2' : '3' }) },
        towers: { tags: (r, x, z) => {
            const near = Math.max(0.25, Math.min(1.4, 1.5 - Math.hypot(x - 5150, z - 2650) / 1000)), t = r * r, tall = t < 0.08 * near;
            return { building: ['office', 'office', 'commercial', 'hotel', 'apartments'][Math.floor(r * 37) % 5], height: (tall ? 140 + 160 * (t / (0.08 * near)) : r < 0.55 ? 40 + 90 * r : 22 + 30 * r).toFixed(0) };
        } },
    });
    // (the SoMa grid's lots run square to its own streets)
    const somaRot = rot; void mlen;
    const somaFoundry = { ...R.foundry, rot: somaRot }, somaMid = { ...R.midtown, rot: somaRot };
    S.build(byDistrict(S, R, { rule: (d, rule, x, z) => (rule && (d.name === 'SoMa' || d.name === 'Mission Bay') && S.inPoly(x, z, soma) ? (d.kind === 'foundry' ? somaFoundry : somaMid) : rule) }));

    // ---- named places (original names)
    const pick = (l, i) => l[i % l.length];
    for (const [x, z, name] of [[3300, 3450, 'Golden Gate General Hospital'], [4300, 5650, 'Mission Bay Medical Center'], [2400, 2700, 'Pacific Heights Hospital'], [1300, 5050, 'Sunset Community Hospital']]) S.poi(x, z, { amenity: 'hospital', name, building: 'hospital' });
    for (const [x, z, name] of [[4600, 2250, 'Central Police Station'], [3700, 5650, 'Mission Police Station'], [5000, 3650, 'Southern Police Station'], [2400, 4400, 'Park Police Station'], [800, 5100, 'Taraval Police Station']]) S.poi(x, z, { amenity: 'police', name });
    spread(S, 10, ['old', 'midtown', 'blocks'], 21, (i) => ({ amenity: 'restaurant', cuisine: ['seafood', 'chinese', 'mexican', 'italian', 'seafood'][i % 5], name: pick(['Crab Pot Wharf', 'Jade Lantern Dim Sum', 'Taqueria Las Nubes', 'North Beach Trattoria', 'Sourdough Chowder House', 'Strait Side Diner', 'The Burrito Mission', 'Cliffside Oysters', 'Lucky Noodle', 'Cioppino Kitchen'], i) }));
    spread(S, 8, ['old', 'midtown', 'towers', 'blocks'], 22, (i) => ({ amenity: 'cafe', name: pick(['Fog Roasters', 'Hilltop Coffee', 'Cable Car Cafe', 'Sourdough Bakery', 'Painted Lady Coffee', 'Bay Brew', 'Strait Espresso', 'Beat Poet Cafe'], i) }));
    spread(S, 10, ['old', 'blocks', 'foundry'], 23, (i) => ({ amenity: i % 3 ? 'bar' : 'nightclub', name: pick(['The Tiki Deck Bar', 'Volcano Tap', 'Fog Horn Saloon', 'Mission Mezcal', 'Hilltop Tavern', 'Dogpatch Brewing', 'The Old Saloon', 'Haight Street Lounge', 'Castro Rainbow Bar', 'SoMa Warehouse Club'], i) }));
    spread(S, 8, ['towers', 'midtown', 'old', 'blocks', 'villas', 'industry', 'foundry'], 24, (i) => ({ amenity: 'fuel', name: pick(['Bay Fuel', 'Hilltop Gas', 'Golden State Petrol', 'Fog City Fuel', 'Cable Gas'], i) }));
    spread(S, 6, ['towers', 'midtown', 'old'], 25, (i) => ({ amenity: 'bank', name: pick(['Gold Rush Savings', 'Bay Mercantile Bank', 'Pacific Coast Trust', 'Hilltop Credit Union', 'Barbary Bank', 'Golden Gate Savings'], i) }));
    spread(S, 12, ['towers', 'midtown', 'old', 'blocks', 'villas'], 26, (i) => ({ shop: pick(['supermarket', 'convenience', 'clothes', 'convenience', 'hardware', 'pharmacy', 'books', 'music', 'bakery', 'convenience', 'clothes', 'second_hand'], i), name: pick(['Bay Grocers', 'Corner Market', 'Union Square Outfitters', 'Hill Market', 'Mission Hardware', 'Fog Pharmacy', 'Beat Books', 'Spiral Street Records', 'Sourdough Loaves', 'Night Market', 'Haight Threads', 'Vintage on Haight'], i) }));
    spread(S, 4, ['industry', 'foundry', 'blocks'], 27, (i) => ({ shop: 'car_repair', name: pick(['Dogpatch Auto', 'Hillclimb Brakes', 'SoMa Motors', 'Bayshore Garage'], i) }));
    for (const [x, z, n, a] of [[4450, 3000, 'The Hilltop Stage', 'theatre'], [3500, 3700, 'Opera House on the Plaza', 'theatre'], [2950, 5150, 'Rainbow Picture Palace', 'cinema'], [4700, 2900, 'Square Grand Hotel', 'hotel'], [4050, 2450, 'Nob Hill Crown Hotel', 'hotel'], [5300, 2900, 'Embarcadero Hotel', 'hotel']]) S.poi(x, z, a === 'hotel' ? { tourism: 'hotel', name: n } : { amenity: a, name: n });
    S.poi(eastX(2730) - 30, 2760, { amenity: 'ferry_terminal', name: 'Ferry Building', free: true });
    S.poi(3700, 1180, { amenity: 'ferry_terminal', name: 'Wharf Boats', free: true });
    // eucalyptus and cypress in the fort's woods and the park, street trees in the west
    for (let k = 0; k < 2400; k++) {
        const x = S.rnd(51, k) * W, z = S.rnd(52, k) * H, d = S.district(x, z);
        if (!d || S.isWater(x, z)) continue;
        if (d.kind === 'civic' || (d.kind === 'villas' && S.rnd(53, k) < 0.4)) S.tree(x, z);
    }
}
