// Seattle's design for web/tools/city/synth.mjs (round 30): an original, stylised Seattle, not a copy of its map.
// Metres in the area (x east, z south). The bay in the west and south-west with the waterfront's piers, Harbor Island,
// the ship canal from the west edge to the lake in the north, hills, the downtown grid turned to the shore and the plain
// grid elsewhere, the freeway crossing the lake on a high bridge, a few bridges over the canal.
import { lotRules, byDistrict, rect, disc, hill, spread } from './common.mjs';

export default function seattle(S) {
    const { W, H } = S;
    // ---- the bay: the shore walked from south to north (land on the right, the east), piers off the waterfront
    const shore = [[2500, 8100], [2450, 7300], [2470, 6600], [2600, 6050], [2880, 5650]];
    const wf = [[2900, 5560], [2860, 5100], [2700, 4600], [2420, 4250], [2050, 3950], [1500, 3600], [900, 3420], [300, 3370], [-300, 3360]];
    // the downtown waterfront with piers every 230 m pointing west (each 60 m wide, 260 m long)
    const piers = [5400, 5170, 4940, 4710];
    const lerpX = (z) => { for (let k = 0; k + 1 < wf.length; k++) { const a = wf[k], b = wf[k + 1]; if (z <= a[1] && z >= b[1]) return a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]); } return wf[wf.length - 1][0]; };
    shore.push(wf[0]);
    for (const z of piers) { const x = lerpX(z); shore.push([x, z], [x - 260, z], [x - 260, z - 60], [lerpX(z - 60), z - 60]); }
    for (const p of wf.slice(2)) shore.push(p);
    S.coast(shore);
    S.island([[1300, 6300], [2150, 6280], [2200, 7480], [1350, 7500]]);
    // ---- the ship canal and the lake
    S.river([[-300, 920], [800, 950], [1800, 1000], [2780, 960]], 110, 'the Ship Canal');
    const lake = [[2750, 450], [3500, 300], [4000, 650], [3900, 1500], [3300, 1700], [2800, 1300], [2700, 900]];
    S.water(lake, 'Lake Union');
    // ---- hills (heights above the water), falling to the shore over 160 m
    const hills = [hill(1500, 2200, 1300, 140), hill(4900, 3600, 1700, 120), hill(4100, 5000, 1200, 85), hill(4800, 7000, 1400, 100), hill(300, 2300, 1000, 90), hill(2500, 0, 1500, 55), hill(5600, 400, 1500, 60), hill(3400, 4400, 900, 40)];
    S.heights((x, z) => { let h = 4; for (const f of hills) h += f(x, z); return h * Math.min(1, Math.max(0.05, S.shoreDist(x, z) / 160)); });
    // ---- parks
    S.zone(rect(1750, 2950, 2350, 3350), { leisure: 'park', name: 'Seattle Center' });
    S.zone(rect(5200, 3000, 5560, 3420), { leisure: 'park', name: 'Volunteer Park' });
    S.zone(rect(2900, 180, 3280, 430), { leisure: 'park', name: 'Gas Works Park' });
    S.zone(rect(1350, 2420, 1560, 2520), { leisure: 'park', name: 'Kerry Lookout' });
    S.zone(rect(2560, 4880, 2700, 5000), { place: 'square', name: 'Market Square' });
    S.zone(rect(500, 1300, 1200, 2100), { landuse: 'railway', name: 'Interbay Yards' });
    S.zone([[1300, 6300], [2150, 6280], [2200, 7480], [1350, 7500]], { landuse: 'industrial', name: 'Harbor Island Terminal' });
    S.zone(rect(4300, 2600, 4500, 2800), { leisure: 'park', name: 'Cal Anderson Park' });
    // the landmarks' own ground (world/cities/seattle/): the two stadiums' plazas in SoDo (no street through them) and
    // the crane quay along Harbor Island's east shore (no lots on it)
    const stadiums = [rect(2690, 5920, 3030, 6215), rect(2690, 6235, 3030, 6530)];
    for (const [k, p] of stadiums.entries()) S.zone(p, { leisure: 'stadium', name: ['Rainfield Stadium', 'Sound Diamond'][k] });
    S.zone([[2092, 6300], [2152, 6300], [2199, 7460], [2092, 7460]], { leisure: 'quay', place: 'square', name: 'Harbor Island Quay' });

    // ---- streets
    // the waterfront road, 60 m inland of the shore (without the piers)
    S.road(S.offsetLine(S.smooth([[2500, 8100], [2450, 7300], [2470, 6600], [2600, 6050], [2880, 5650], ...wf.slice(0, -1)], 40), 60), { hw: 'primary', name: 'Alaskan Way' });
    // downtown: a grid turned to the shore, between the waterfront and the freeway
    const d0 = [2880, 5560], d1 = [2050, 3950], rot = Math.atan2(d1[1] - d0[1], d1[0] - d0[0]);
    const downtown = [[2950, 5700], [2950, 5500], [2880, 5100], [2730, 4620], [2450, 4280], [2050, 3980], [1700, 3720], [2400, 3300], [3500, 3700], [3700, 4500], [3650, 5700]];
    S.grid({ x0: d0[0] + 70, z0: d0[1], rot, dx: 120, dz: 100, inside: downtown,
        ns: (i) => ({ hw: i % 4 === 0 ? 'secondary' : 'tertiary', name: `${['Yesler', 'Jefferson', 'James', 'Cherry', 'Columbia', 'Marion', 'Madison', 'Spring', 'Seneca', 'University', 'Union', 'Pike', 'Pine', 'Olive', 'Stewart', 'Virginia', 'Lenora', 'Blanchard', 'Bell', 'Battery', 'Wall', 'Vine', 'Cedar', 'Clay', 'Broad', 'Denny'][Math.abs(i) % 26]} Street` }),
        ew: (j) => ({ hw: j % 3 === 0 ? 'primary' : 'secondary', name: `${['Western', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Terry', 'Boren', 'Minor'][Math.abs(j) % 13]} Avenue` }) });
    // the plain grid everywhere else (the canal and the lake are crossed only by the bridges below)
    const canalBand = rect(-20, 830, 2700, 1080), lakeBand = [[2650, 380], [3520, 230], [4100, 640], [3980, 1560], [3300, 1790], [2720, 1360], [2600, 900]];
    const all = [[-6, -6], [W + 6, -6], [W + 6, H + 6], [-6, H + 6]];
    S.grid({ x0: 40, z0: 30, dx: 120, dz: 105, inside: all, exclude: [downtown, canalBand, lakeBand, ...stadiums, rect(1750, 2950, 2350, 3350), rect(5200, 3000, 5560, 3420), rect(500, 1300, 1200, 2100), rect(2900, 180, 3280, 430)], bridge: false,
        ns: (i) => ({ hw: i % 8 === 3 ? 'primary' : i % 4 === 1 ? 'secondary' : 'residential', name: `${['Thirty-Fourth', 'Thirty-Second', 'Thirtieth', 'Twenty-Eighth', 'Twenty-Sixth', 'Twenty-Fourth', 'Twenty-Second', 'Twentieth', 'Eighteenth', 'Sixteenth', 'Fourteenth', 'Twelfth', 'Tenth', 'Eighth', 'Sixth', 'Fourth', 'Second', 'Queen Anne', 'Taylor', 'Dexter', 'Aurora', 'Westlake', 'Fairview', 'Eastlake', 'Yale', 'Harvard', 'Broadway', 'Tenth East', 'Federal', 'Fifteenth', 'Seventeenth', 'Nineteenth', 'Twenty-Third', 'Martin Luther King', 'Thirty-First', 'Lake Washington', 'Rainier', 'Beacon', 'Swift', 'Airport'][((i % 40) + 40) % 40]} Avenue` }),
        ew: (j) => ({ hw: j % 8 === 2 ? 'primary' : j % 4 === 0 ? 'secondary' : 'residential', name: `${['Market', 'Fiftieth', 'Forty-Fifth', 'Fortieth', 'Thirty-Ninth', 'Thirty-Sixth', 'Leary', 'Nickerson', 'Dravus', 'Halladay', 'McGraw', 'Garfield', 'Galer', 'Highland', 'Prospect', 'Comstock', 'Lee', 'Aloha', 'Ward', 'Valley', 'Roy', 'Mercer', 'Republican', 'Harrison', 'Thomas', 'John', 'Denny', 'Howell', 'Olive', 'Pine', 'Pike', 'Union', 'Madison', 'Marion', 'Cherry', 'James', 'Jefferson', 'Yesler', 'Washington', 'Main', 'Jackson', 'King', 'Weller', 'Dearborn', 'Charles', 'Plum', 'Holgate', 'Lander', 'Hanford', 'Spokane', 'Columbian', 'Alaska', 'Orcas', 'Graham', 'Myrtle', 'Othello', 'Kenyon', 'Cloverdale', 'Henderson', 'Director', 'Trenton', 'Barton', 'Roxbury', 'Cambridge', 'Elmgrove', 'Thistle', 'Holden', 'Austin', 'Monroe', 'Webster', 'Juneau', 'Brandon', 'Findlay', 'Hudson', 'Edmunds'][((j % 75) + 75) % 75]} Street` }) });
    // the bridges over the canal, each on a line of the grid (from the band's north edge to its south edge)
    for (const [i, name] of [[2, 'Ballard Bridge'], [9, 'Fremont Bridge'], [15, 'Locks Bridge']]) { const x = 40 + 120 * i; S.road([[x, 830], [x, 1080]], { hw: 'primary', name, span: 400 }); }
    // the freeway: north to south east of downtown, over the lake on its high bridge
    S.road(S.smooth([[3760, -6], [3650, 400], [3560, 1100], [3520, 1900], [3600, 2700], [3640, 3500], [3780, 4400], [3820, 5300], [3800, 6200], [3760, 7100], [3700, H + 6]], 60), { hw: 'primary', name: 'Cascade Freeway', span: 1500 });
    // Harbor Island's bridge from SoDo
    S.road([[1700, 6855], [2560, 6855]], { hw: 'secondary', name: 'Spokane Street Bridge', span: 500 });
    S.road([[1700, 6400], [1700, 7400]], { hw: 'tertiary', name: 'Harbor Island Road' });

    // ---- the buildings
    const R = lotRules({
        towers: { tags: (r, x, z) => {
            const near = Math.max(0.25, Math.min(1.4, 1.5 - Math.hypot(x - 3150, z - 4700) / 1000)), t = r * r, tall = t < 0.08 * near;
            return { building: ['office', 'office', 'commercial', 'hotel', 'apartments'][Math.floor(r * 37) % 5], height: (tall ? 140 + 150 * (t / (0.08 * near)) : r < 0.55 ? 40 + 90 * r : 22 + 30 * r).toFixed(0) };
        } },
        // the craftsman houses: two storeys, deep porches, yards with tall evergreens
        villas: { w: [10, 14], d: [12, 17], setback: 6, gap: 3.5, tags: (r) => ({ building: 'house', 'building:levels': r < 0.7 ? '2' : '1' }) },
        blocks: { w: [9, 14], d: [14, 22], setback: 3, gap: 1.8, tags: (r) => ({ building: r < 0.85 ? 'apartments' : 'commercial', 'building:levels': r < 0.5 ? '3' : r < 0.8 ? '4' : '2' }) },
    });
    const dt = { ...R.towers, rot }, dm = { ...R.midtown, rot }, dold = { ...R.old, rot };
    // (nothing is built on the piers themselves: they are the wheel's, the terminal's and the market's own)
    S.build(byDistrict(S, R, { skip: (d, x, z) => z > 4600 && z < 5420 && x < lerpX(z) - 12, rule: (d, rule, x, z) => (S.inPoly(x, z, downtown) ? (d.kind === 'towers' ? dt : d.kind === 'midtown' ? dm : d.kind === 'old' ? dold : rule) : rule) }));

    // ---- named places (original names)
    const pick = (l, i) => l[i % l.length];
    for (const [x, z, name] of [[3950, 4950, 'First Hill Medical Center'], [4100, 5250, 'Bayside Trauma Hospital'], [1700, 2700, 'Queen Anne Clinic Hospital'], [4900, 2400, 'Capitol Hill General']]) S.poi(x, z, { amenity: 'hospital', name, building: 'hospital' });
    for (const [x, z, name] of [[3300, 5200, 'West Precinct'], [4700, 4100, 'East Precinct'], [2900, 7100, 'South Precinct'], [1500, 1000, 'North Precinct'], [2300, 3700, 'Belltown Station']]) S.poi(x, z, { amenity: 'police', name });
    spread(S, 10, ['towers', 'midtown', 'old', 'blocks'], 41, (i) => ({ amenity: 'cafe', name: pick(['Drizzle Roasters', 'Rain City Coffee', 'Pike Espresso', 'Sound Brew', 'Evergreen Beans', 'Ferry Dock Coffee', 'Grey Sky Cafe', 'Needle Cafe', 'Ballard Grind', 'Fremont Pour'], i) }));
    spread(S, 10, ['old', 'midtown', 'blocks'], 42, (i) => ({ amenity: 'restaurant', cuisine: ['seafood', 'asian', 'seafood', 'american'][i % 4], name: pick(['Salmon Smokehouse', 'Chowder Pier', 'Teriyaki Corner', 'Pho on Jackson', 'Dungeness Shack', 'Market Fish Bar', 'Geoduck Grill', 'Totem Diner', 'Lake Union Oysters', 'Ballard Fish House'], i) }));
    spread(S, 8, ['old', 'blocks', 'midtown'], 43, (i) => ({ amenity: i % 2 ? 'bar' : 'music_venue', name: pick(['The Alligator Room', 'Nine Lives Hall', 'Rainy Day Tavern', 'Feedback Garage', 'Capitol Hill Taproom', 'Fremont Brewing Hall', 'The Lantern Stage', 'Ballard Smokehouse Bar'], i) }));
    spread(S, 8, ['towers', 'midtown', 'old', 'blocks', 'villas', 'industry'], 44, (i) => ({ amenity: 'fuel', name: pick(['Cascade Fuel', 'Rainier Gas', 'Sound Petrol', 'Evergreen Fuel', 'Puget Gas'], i) }));
    spread(S, 5, ['towers', 'midtown'], 45, (i) => ({ amenity: 'bank', name: pick(['Puget Sound Bank', 'Cascade Savings', 'Evergreen Trust', 'Klondike Bank', 'Rainier Mercantile'], i) }));
    spread(S, 12, ['towers', 'midtown', 'old', 'blocks', 'villas'], 46, (i) => ({ shop: pick(['supermarket', 'convenience', 'outdoor', 'convenience', 'hardware', 'pharmacy', 'books', 'music', 'bakery', 'convenience', 'clothes', 'second_hand'], i), name: pick(['Puget Grocers', 'Corner Market', 'Basecamp Outfitters', 'Bluff Fish Market', 'Fremont Hardware', 'Rainy Day Pharmacy', 'Wet Pages Books', 'Drip Records', 'Ballard Bakery', 'Night Owl Mart', 'Flannel and Fleece', 'Capitol Hill Vintage'], i) }));
    spread(S, 4, ['industry', 'foundry', 'port'], 47, (i) => ({ shop: 'car_repair', name: pick(['SoDo Auto', 'Interbay Motors', 'Georgetown Garage', 'Harbor Island Repair'], i) }));
    for (const [x, z, n, a] of [[3200, 4600, 'Hillside Stage', 'theatre'], [2200, 3100, 'Center Opera House', 'theatre'], [3100, 4850, 'Rainier Grand Hotel', 'hotel'], [2700, 4400, 'Waterfront Inn', 'hotel'], [3300, 4300, 'Big Screen Seven', 'cinema']]) S.poi(x, z, a === 'hotel' ? { tourism: 'hotel', name: n } : { amenity: a, name: n });
    S.poi(2820, 5270, { amenity: 'ferry_terminal', name: 'Bay Ferry Dock', free: true });
    // evergreens: firs and cedars in the yards, the parks and on the slopes
    for (let k = 0; k < 3200; k++) {
        const x = S.rnd(71, k) * W, z = S.rnd(72, k) * H, d = S.district(x, z);
        if (!d || S.isWater(x, z)) continue;
        if (d.kind === 'civic' || d.kind === 'villas' || (d.kind === 'blocks' && S.rnd(73, k) < 0.35)) S.tree(x, z);
    }
}
