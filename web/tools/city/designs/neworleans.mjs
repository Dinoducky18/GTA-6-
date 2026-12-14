// New Orleans' design for web/tools/city/synth.mjs (round 30): an original, stylised New Orleans, not a copy of its map.
// Metres in the area (x east, z south). The river crosses the area in a crescent; on its north side the streets run
// out from the bank like a fan (rays square to the river) and the long avenues follow its curve (lines parallel to it);
// further from the river a plain grid; the old quarter is the fan's tightest part by the bend; across the river the
// west bank's own grid. The levee walk along the north bank, the industrial canal, the bayou and the big park, tombs.
import { lotRules, byDistrict, rect, disc, spread } from './common.mjs';

export default function neworleans(S) {
    const { W, H } = S;
    // ---- the river (about 520 m wide) and its banks
    const river = S.river([[-400, 2700], [500, 3650], [1400, 4380], [2600, 4800], [3700, 4700], [4500, 4150], [5050, 3450], [5600, 2950], [6300, 2750], [7200, 2880]], 520, 'the Mississippi');
    const RB = 260;
    // the river's line with its arc length, and the north-side normal at any station
    const cum = [0]; for (let k = 1; k < river.length; k++) cum.push(cum[k - 1] + Math.hypot(river[k][0] - river[k - 1][0], river[k][1] - river[k - 1][1]));
    const L = cum[cum.length - 1];
    // the station of the river nearest to a point
    const nearS = (x, z) => { let b = 0, bd = Infinity; for (let k = 0; k < river.length; k++) { const d = Math.hypot(river[k][0] - x, river[k][1] - z); if (d < bd) { bd = d; b = cum[k]; } } return b; };
    const station = (s) => {
        let k = 0; while (k < river.length - 2 && cum[k + 1] < s) k++;
        const a = river[k], b = river[k + 1], l = cum[k + 1] - cum[k] || 1, f = (s - cum[k]) / l, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
        return { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, dx, dz, nx: dz, nz: -dx };      // (n: to the left, the north bank)
    };
    const northOff = (d) => S.offsetLine(river, -d), southOff = (d) => S.offsetLine(river, d);
    // the levee: a grassy bank between the river and the first street, with the river walk
    S.zone([...northOff(RB - 6), ...northOff(RB + 70).reverse()], { leisure: 'park', name: 'The Levee' });
    S.zone([...southOff(RB - 6), ...southOff(RB + 60).reverse()], { leisure: 'park', name: 'West Bank Levee' });
    // the industrial canal north from the river, the bayou in the north, the park's lagoons
    S.river([[6680, 2750], [6680, 1800], [6700, 900], [6720, -300]], 150, 'the Industrial Canal');
    S.river([[3350, 2050], [3300, 1600], [3420, 1100], [3300, 700], [3250, 300]], 60, 'Bayou Saint John');
    S.zone(rect(1900, -10, 3800, 1000), { leisure: 'park', name: 'City Park' });
    S.water([[2400, 300], [2900, 260], [3100, 420], [2700, 520], [2400, 470]], 'the Big Lagoon');
    S.water(disc(2200, 760, 70, 14), 'Goldfish Pond');
    S.zone([[0, 3000], [900, 3050], [1100, 3700], [700, 3800], [200, 3400]], { leisure: 'park', name: 'Audubon Park' });
    S.water([[450, 3300], [700, 3330], [760, 3450], [520, 3470]], 'Audubon Lagoon');
    // the cities of the dead: tombs above the ground
    S.zone(rect(2450, 1350, 2780, 1600), { landuse: 'cemetery', name: 'Cypress Grove Cemetery' });
    S.zone(rect(2820, 1350, 3100, 1560), { landuse: 'cemetery', name: 'Greenwood Tombs' });
    S.zone(rect(4050, 2700, 4230, 2830), { landuse: 'cemetery', name: 'Saint Louis Cemetery' });
    S.zone(rect(1450, 2950, 1650, 3120), { landuse: 'cemetery', name: 'Lafayette Cemetery' });
    S.zone(rect(4380, 2480, 4600, 2620), { leisure: 'park', name: 'Congo Square' });
    S.zone(rect(6300, 1600, 6600, 2300), { landuse: 'industrial', name: 'Canal Shipyards' });

    // ---- streets
    // where the fan ends and the plain grid begins: 1700 m from the river on the north side
    const FAN = 1700;
    const fanEdge = northOff(FAN);
    const northGridArea = [[-6, -6], [W + 6, -6], ...fanEdge.slice().reverse().map((p) => [Math.max(-6, Math.min(W + 6, p[0])), Math.max(-6, p[1])])];
    // (the fan's own area: between the levee and the fan's edge, and west of the canal)
    const fanArea = [...northOff(RB + 72), ...fanEdge.slice().reverse()];
    const canal = rect(6600, -20, 6760, 2900);
    // (the great dome's plaza in the business district: no street through it; data/cities/neworleans.js nola_dome)
    const domeAt = station(5560), domePlot = disc(domeAt.x + domeAt.nx * 1302, domeAt.z + domeAt.nz * 1302, 140, 28);
    // the avenues along the river (the first one on the levee's edge)
    const ALONG = ['Levee Road', 'Tchoupitoulas Street', 'Magazine Street', 'Constance Street', 'Laurel Street', 'Annunciation Street', 'Prytania Street', 'Coliseum Street', 'Saint Charles Avenue', 'Carondelet Street', 'Baronne Street', 'Dryades Street', 'Freret Street', 'Claiborne Avenue', 'Galvez Street', 'Johnson Street', 'Broad Street'];
    ALONG.forEach((name, k) => {
        const d = RB + 82 + k * 96;
        if (d >= FAN) return;
        const hw = k === 0 || k === 8 || k === 13 ? 'primary' : k % 3 === 2 ? 'secondary' : 'residential';
        S.clipRoad(northOff(d), { hw, name }, null, [canal, domePlot]);
    });
    // the rays out from the river, every 110 m of the bank
    const RAYN = ['Canal', 'Bienville', 'Conti', 'Saint Louis', 'Toulouse', 'Saint Peter', 'Orleans', 'Saint Ann', 'Dumaine', 'Saint Philip', 'Ursulines', 'Governor Nicholls', 'Barracks', 'Esplanade', 'Frenchmen', 'Elysian Fields', 'Mandeville', 'Spain', 'Press', 'Piety', 'Desire', 'Poland', 'Common', 'Gravier', 'Poydras', 'Lafayette', 'Girod', 'Julia', 'Saint Joseph', 'Howard', 'Calliope', 'Erato', 'Thalia', 'Melpomene', 'Felicity', 'Saint Mary', 'Saint Andrew', 'Jackson', 'Josephine', 'Washington', 'Sixth', 'Seventh', 'Eighth', 'Louisiana', 'Toledano', 'Pleasant', 'Napoleon', 'Jena', 'Cadiz', 'Valence', 'Bordeaux', 'Upperline', 'Robert', 'Jefferson', 'Octavia', 'Joseph', 'Nashville', 'State', 'Webster', 'Henry Clay', 'Calhoun', 'Broadway', 'Audubon', 'Walnut', 'Leake', 'Carrollton', 'Oak', 'Hampson', 'Maple', 'Burthe', 'Willow'];
    let ri = 0;
    for (let s = 60; s < L - 40; s += 110, ri++) {
        const p = station(s), x0 = p.x + p.nx * (RB + 80), z0 = p.z + p.nz * (RB + 80), x1 = p.x + p.nx * FAN, z1 = p.z + p.nz * FAN;
        const name = RAYN[(RAYN.length * 4 - ri) % RAYN.length];
        S.clipRoad([[x0, z0], [x1, z1]], { hw: ri % 9 === 0 ? 'primary' : ri % 3 === 0 ? 'secondary' : 'residential', name: `${name} ${ri % 9 === 0 ? 'Avenue' : 'Street'}` }, [[-6, -6], [W + 6, -6], [W + 6, H + 6], [-6, H + 6]], [canal, domePlot]);
    }
    void fanArea;
    // the plain grid beyond the fan (Mid-City, Gentilly, Lakeview), and the boulevard to the lake
    const NN = ['Carrollton', 'Bienville', 'Orleans', 'Lafitte', 'Saint Bernard', 'Gentilly', 'Paris', 'Mirabeau', 'Filmore', 'Harrison', 'Robert E', 'Allen', 'Pratt', 'Lakeshore'];
    S.grid({ x0: 30, z0: 40, dx: 120, dz: 150, inside: northGridArea, exclude: [rect(1900, -10, 3800, 1000), canal],
        ns: (i) => ({ hw: i % 8 === 0 ? 'primary' : i % 4 === 0 ? 'secondary' : 'residential', name: `${['Bayou', 'Moss', 'Wisner', 'Marconi', 'Canal', 'Pontchartrain', 'Elysian', 'Franklin', 'Paris', 'Saint Roch', 'Music', 'Arts', 'Painters', 'Pauger', 'Dauphine', 'Royal', 'Chartres', 'Decatur', 'Burgundy', 'Rampart', 'Villere', 'Marais', 'Treme', 'Robertson', 'Derbigny', 'Roman', 'Prieur', 'Johnson', 'Galvez', 'Miro', 'Tonti', 'Rocheblave', 'Dorgenois', 'Broad', 'White', 'Dupre', 'Lopez', 'Rendon', 'Salcedo', 'Gayoso', 'Clark', 'Scott', 'Murat', 'Pierce', 'Bernadotte', 'Hennessey', 'Olympia', 'Alexander', 'Cortez', 'Telemachus', 'Jefferson Davis', 'Pierce', 'Solomon', 'Hamilton', 'Fig'][((i % 55) + 55) % 55]} Street` }),
        ew: (j) => ({ hw: j % 6 === 0 ? 'primary' : j % 3 === 0 ? 'secondary' : 'residential', name: `${NN[((j % NN.length) + NN.length) % NN.length]} ${j % 6 === 0 ? 'Boulevard' : 'Avenue'}` }) });
    // the park's roads, and the canal's bridges carry the grid over it
    S.road(S.smooth([[1900, 1000], [2300, 900], [2900, 1000], [3800, 1000]], 40), { hw: 'secondary', name: 'City Park Avenue' });
    S.road(S.smooth([[2600, 1000], [2550, 600], [2650, 100], [2700, -10]], 30), { hw: 'tertiary', name: 'Lelong Drive' });
    S.road(S.smooth([[1900, 450], [2400, 640], [3200, 600], [3800, 450]], 30), { hw: 'tertiary', name: 'Marconi Drive' });
    // the diagonal avenue of the Creole villas, from the old quarter's back up to the park
    S.clipRoad(S.smooth([[4700, 2500], [4400, 1900], [3900, 1300], [3600, 1000]], 30), { hw: 'primary', name: 'Esplanade Avenue' }, null, []);
    // the west bank: its own grid south of the river, and its riverside road
    const southArea = [...southOff(RB + 72), [W + 6, H + 6], [-6, H + 6]];
    S.clipRoad(southOff(RB + 82), { hw: 'primary', name: 'Patterson Road' }, [[-6, -6], [W + 6, -6], [W + 6, H + 6], [-6, H + 6]], []);
    S.grid({ x0: 0, z0: 0, dx: 115, dz: 135, inside: southArea, exclude: [],
        ns: (i) => ({ hw: i % 8 === 4 ? 'primary' : i % 4 === 0 ? 'secondary' : 'residential', name: `${['Opelousas', 'Teche', 'Atlantic', 'Pacific', 'Elmira', 'Belleville', 'Vallette', 'Delaronde', 'Pelican', 'Bermuda', 'Verret', 'Seguin', 'Lavergne', 'Diana', 'Wagner', 'Sumner', 'Hendee', 'Brooklyn', 'Huntlee', 'Kabel', 'Holiday', 'Behrman', 'Newton', 'Whitney', 'Monroe', 'Lamarque', 'Franklin', 'Huey', 'De Gaulle', 'Shirley', 'Garden Oaks', 'Burmaster', 'Woodland', 'Tullis', 'Odeon', 'Sullen', 'Rex', 'Comus', 'Zulu', 'Proteus', 'Momus', 'Orpheus', 'Bacchus', 'Endymion', 'Hermes', 'Thoth', 'Iris', 'Muses', 'Nyx', 'Babylon', 'Chaos', 'Pandora', 'Tucks', 'Alla', 'Choctaw', 'Okeanos', 'Carrollton', 'Mid-City', 'Pygmalion', 'Cleopatra'][((i % 60) + 60) % 60]} Street` }),
        ew: (j) => ({ hw: j % 6 === 0 ? 'primary' : j % 3 === 0 ? 'secondary' : 'residential', name: `${['Sixth', 'Fifth', 'Fourth', 'Third', 'Second', 'First', 'Gen Meyer', 'Kabel', 'Wall', 'Lennox', 'Tall Timbers', 'Woodland', 'Behrman', 'Holmes', 'Sandra', 'Mardi Gras', 'Carol Sue', 'Lapalco', 'Belle Chasse', 'Manhattan', 'Stumpf', 'Gretna', 'Huey P', 'Lafayette', 'Franklin', 'Weyer', 'Hancock', 'Amelia', 'Bayou Barataria', 'Cousins', 'Ames', 'Wilty', 'Destrehan', 'Ehret', 'Avenue C', 'Avenue D', 'Avenue E', 'Avenue F', 'Avenue G', 'Avenue H', 'Avenue I', 'Avenue J', 'Avenue K', 'Avenue L', 'Avenue M', 'Avenue N'][((j % 46) + 46) % 46]} Street` }) });
    // the long bridge over the river from the business district to the west bank (two spans side by side in life: one
    // road here)
    { const p = station(nearS(4150, 4450)); S.road([[p.x + p.nx * (RB + 150), p.z + p.nz * (RB + 150)], [p.x - p.nx * (RB + 150), p.z - p.nz * (RB + 150)]], { hw: 'primary', name: 'Crescent Span', span: 800 }); }

    // ---- the buildings
    const R = lotRules({
        // the old quarter: two and three storeys wall to wall on the street, courtyards behind
        old: { w: [7, 12], d: [14, 22], setback: 0.4, gap: 0, infill: true, tags: (r) => ({ building: r < 0.5 ? 'commercial' : 'apartments', 'building:levels': r < 0.55 ? '2' : r < 0.9 ? '3' : '4' }) },
        // the shotgun houses: one storey, narrow and deep, close together, raised a little
        blocks: { w: [5.5, 8], d: [16, 22], setback: 3.5, gap: 1.4, tags: (r) => ({ building: r < 0.9 ? 'house' : 'commercial', 'building:levels': r < 0.75 ? '1' : '2' }) },
        villas: { w: [11, 18], d: [14, 22], setback: 8, gap: 4, tags: (r) => ({ building: 'house', 'building:levels': r < 0.5 ? '2' : r < 0.9 ? '3' : '1' }) },
        towers: { tags: (r, x, z) => {
            const near = Math.max(0.25, Math.min(1.3, 1.4 - Math.hypot(x - 3950, z - 3650) / 800)), t = r * r, tall = t < 0.07 * near;
            return { building: ['office', 'office', 'hotel', 'commercial', 'apartments'][Math.floor(r * 37) % 5], height: (tall ? 110 + 100 * (t / (0.07 * near)) : r < 0.55 ? 30 + 70 * r : 18 + 24 * r).toFixed(0) };
        } },
    });
    S.build(byDistrict(S, R));

    // ---- named places (original names)
    const pick = (l, i) => l[i % l.length];
    for (const [x, z, name] of [[3700, 3200, 'Charity General Hospital'], [2300, 3300, 'Touro Street Infirmary'], [5000, 1500, 'Gentilly Medical Center'], [4800, 5100, 'West Bank Hospital']]) S.poi(x, z, { amenity: 'hospital', name, building: 'hospital' });
    for (const [x, z, name] of [[4600, 2900, 'Eighth District Police'], [3400, 3700, 'First District Police'], [2000, 3600, 'Sixth District Police'], [5800, 1800, 'Fifth District Police'], [4500, 5300, 'Fourth District Police'], [2500, 1900, 'Third District Police']]) S.poi(x, z, { amenity: 'police', name });
    spread(S, 12, ['old', 'blocks', 'midtown'], 31, (i) => ({ amenity: i % 3 ? 'music_venue' : 'bar', name: pick(['Preservation Jazz Hall', 'The Spotted Cat Club', 'Blue Nile Room', 'Snug Harbor Jazz', 'Maple Leaf Bar', 'Tipitina\'s Hall', 'Candlelight Lounge', 'Mother-in-Law Lounge', 'Apple Barrel', 'd.b.a. on Frenchmen', 'Bacchanal Wine', 'Saturn Bar'], i) }));
    spread(S, 12, ['old', 'blocks', 'villas', 'midtown', 'towers'], 32, (i) => ({ amenity: 'restaurant', cuisine: ['cajun', 'creole', 'seafood', 'sandwich'][i % 4], name: pick(['Gumbo Pot', 'Crawfish Shack', 'Po-Boy Palace', 'Commander\'s Table', 'Red Beans Kitchen', 'Muffuletta Market', 'Jambalaya Joe\'s', 'Oyster Bar on Royal', 'Etouffee House', 'Dooky\'s Kitchen', 'Boiled Crab Corner', 'Remoulade Room'], i) }));
    spread(S, 6, ['old', 'blocks', 'towers'], 33, (i) => ({ amenity: 'cafe', name: pick(['Cafe Beignet', 'Chicory Coffee House', 'Morning Call Cafe', 'Praline Corner', 'Sno-Ball Stand', 'Levee Coffee'], i) }));
    spread(S, 8, ['towers', 'old', 'blocks', 'villas', 'industry'], 34, (i) => ({ amenity: 'fuel', name: pick(['Bayou Fuel', 'Crescent Gas', 'Delta Petrol', 'Pelican Fuel', 'Levee Gas'], i) }));
    spread(S, 5, ['towers', 'old', 'blocks'], 35, (i) => ({ amenity: 'bank', name: pick(['Crescent City Bank', 'Delta Savings', 'Pelican State Bank', 'Hibernia Trust', 'Gulf Coast Bank'], i) }));
    spread(S, 12, ['old', 'blocks', 'villas', 'towers'], 36, (i) => ({ shop: pick(['supermarket', 'convenience', 'clothes', 'convenience', 'hardware', 'pharmacy', 'gift', 'music', 'bakery', 'convenience', 'antiques', 'clothes'], i), name: pick(['Rouses Grocery', 'Corner Store', 'Magazine Street Outfitters', 'Quarter Market', 'Bywater Hardware', 'Crescent Pharmacy', 'Voodoo Gifts', 'Louisiana Music Factory', 'King Cake Bakery', 'Night Market', 'Royal Street Antiques', 'Mardi Gras Costumes'], i) }));
    spread(S, 4, ['industry', 'blocks'], 37, (i) => ({ shop: 'car_repair', name: pick(['Gentilly Auto', 'West Bank Motors', 'Canal Street Garage', 'Bywater Brakes'], i) }));
    for (const [x, z, n, a] of [[4400, 3300, 'The Saenger Stage', 'theatre'], [4300, 2550, 'Tremé Music Hall', 'theatre'], [4700, 3100, 'Hotel Monteleone Royal', 'hotel'], [4000, 3800, 'Poydras Grand Hotel', 'hotel'], [3950, 3550, 'Riverfront Casino', 'casino']]) S.poi(x, z, a === 'hotel' ? { tourism: 'hotel', name: n } : { amenity: a, name: n });
    { const p = station(nearS(4750, 3700)); S.poi(p.x + p.nx * (RB + 40), p.z + p.nz * (RB + 40), { amenity: 'ferry_terminal', name: 'Canal Street Ferry', free: true }); }
    // live oaks over the avenues and the parks
    for (let k = 0; k < 2600; k++) {
        const x = S.rnd(61, k) * W, z = S.rnd(62, k) * H, d = S.district(x, z);
        if (!d || S.isWater(x, z)) continue;
        if (d.kind === 'civic' || d.kind === 'villas' || (d.kind === 'blocks' && S.rnd(63, k) < 0.3)) S.tree(x, z);
    }
}
