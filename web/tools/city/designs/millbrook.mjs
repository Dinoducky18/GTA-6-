// Millbrook's design for web/tools/city/synth.mjs (round 31, Content pack): original Ohio farm country, not a copy of any
// real place. Metres in the area (x east, z south; 8 km a side). A square grid of township roads every 800 m over gently
// rolling fields (heights rise slowly from the river and roll in long low swells: no slope steeper than a few per cent);
// the Sugarloaf River winding from the north-west to the south-east in a band of woods, bridged by every road that meets
// it, the mill pond behind its dam on the Township Road and the covered bridge on Covered Bridge Road; the town on its own
// small grid where State Route 9 crosses County Road 12, the courthouse on its square, Rail Street to the depot and the
// grain elevator; the fairground; Heron Lake with a lane round it for the cabins.
import { lotRules, byDistrict, rect, spread } from './common.mjs';

export default function millbrook(S) {
    const { W, H } = S;
    // ---- the water: the river, the mill pond above the dam, Heron Lake
    const river = S.smooth([[1300, -60], [1250, 500], [1550, 1100], [1750, 1800], [2050, 2350], [2550, 2850], [2700, 3300], [3050, 3950], [3500, 4650], [4150, 5050], [4900, 5000], [5600, 5250], [6200, 5750], [6900, 5950], [7500, 6250], [8060, 6450]], 40);
    const riv = S.river(river, 30, 'Sugarloaf River');
    // (the pond: a wide bend of the river above the dam, which stands where Township Road 30 crosses it at z 3200)
    S.water([[2560, 2900], [2640, 2870], [2730, 2900], [2780, 2980], [2790, 3080], [2740, 3170], [2700, 3186], [2630, 3186], [2580, 3140], [2545, 3050]], 'Mill Pond');
    S.water([[5810, 1830], [5900, 1800], [6020, 1815], [6150, 1840], [6195, 1930], [6180, 2060], [6120, 2170], [6000, 2195], [5880, 2170], [5815, 2090], [5800, 1950]], 'Heron Lake');
    // ---- the ground: low by the water, rising slowly, long low swells on top (all gentle)
    S.heights((x, z) => {
        const d = S.shoreDist(x, z);
        const base = d < 30 ? d * 0.08 : 2.4 + Math.min(d - 30, 700) * 0.011;
        const roll = 5 + 4 * Math.sin(x / 1300 + 0.7) * Math.sin(z / 1100 + 1.3) + 1.6 * Math.sin(x / 530 + 2.1) * Math.cos(z / 610 + 0.4);
        // (low and level towards the area's edges, so the belt's fields beyond stay low too)
        const e = Math.min(x, z, W - x, H - z);
        return Math.min(base + roll * Math.min(1, Math.max(0, d - 30) / 300), 3 + Math.max(0, e) * 0.02);
    });
    // ---- land: the woods along the river, a few woodlots, the fairground, the courthouse lawn, the cemetery
    // (in two pieces: none round the mill and its pond)
    const nearMill = ([x, z]) => x > 2400 && x < 2900 && z > 2750 && z < 3350;
    const k0 = riv.findIndex(nearMill), k1 = riv.length - 1 - [...riv].reverse().findIndex(nearMill);
    for (const piece of [riv.slice(0, k0), riv.slice(k1 + 1)]) if (piece.length > 2) S.zone(S.band(piece, 300), { landuse: 'forest', name: 'Sugarloaf Woods' });
    S.zone(rect(2700, 5000, 3000, 5300), { landuse: 'forest', name: 'Haskins Woodlot' });
    S.zone(rect(6700, 3350, 6950, 3600), { landuse: 'forest', name: 'Kuehl Woodlot' });
    S.zone(rect(900, 6900, 1200, 7150), { landuse: 'forest', name: 'Pawpaw Woods' });
    S.zone(rect(4880, 2480, 5520, 3120), { leisure: 'park', name: 'County Fairgrounds' });
    S.zone(rect(4008, 4008, 4092, 4092), { leisure: 'park', name: 'Courthouse Square' });
    S.zone(rect(1670, 5660, 1760, 5740), { landuse: 'cemetery', name: 'Cedar Corners Cemetery' });
    S.zone(rect(6500, 7180, 7300, 7250), { landuse: 'grass', name: 'Millbrook Ag Strip' });

    // ---- streets: the township grid (one road every 800 m), the state route and the county road through town
    const town = [[3450, 3450], [4650, 3450], [4650, 4500], [3800, 4500], [3450, 4150]];
    const G = [800, 1600, 2400, 3200, 4000, 4800, 5600, 6400, 7200];
    const TWP = ['Township Road 10', 'Township Road 20', 'Township Road 30', 'Township Road 40', '', 'Township Road 60', 'Township Road 70', 'Township Road 80', 'Township Road 90'];
    const CR = ['Vossler Road', 'Hollis Road', 'Pettibone Road', 'Fairview Road', '', 'Covered Bridge Road', 'Heron Lake Road', 'Orchard Road', 'County Line Road'];
    G.forEach((v, i) => {
        if (v === 4000) return;
        S.road([[v, -40], [v, H + 40]], { hw: i % 2 ? 'tertiary' : 'residential', name: CR[i], span: 90 });
        S.road([[-40, v], [W + 40, v]], { hw: i % 2 ? 'tertiary' : 'residential', name: TWP[i], span: 90 });
    });
    // (the two through roads: their pieces in town are Main Street and Court Street)
    S.road([[-40, 4000], [3450, 4000]], { hw: 'primary', name: 'State Route 9', span: 90 });
    S.road([[3450, 4000], [4650, 4000]], { hw: 'secondary', name: 'Main Street' });
    S.road([[4650, 4000], [W + 40, 4000]], { hw: 'primary', name: 'State Route 9', span: 90 });
    S.road([[4000, -40], [4000, 3450]], { hw: 'secondary', name: 'County Road 12', span: 90 });
    S.road([[4000, 3450], [4000, 4500]], { hw: 'secondary', name: 'Court Street' });
    S.road([[4000, 4500], [4000, H + 40]], { hw: 'secondary', name: 'County Road 12', span: 90 });
    // the town: a grid of 100 m blocks round the square
    const TREES = ['Elm', 'Maple', 'Walnut', 'Chestnut', 'Hickory', 'Buckeye', 'Sycamore', 'Locust', 'Linden', 'Ash', 'Oak', 'Cherry', 'Willow'];
    S.grid({ x0: 4000, z0: 4000, dx: 100, dz: 100, inside: town, bridge: false,
        ns: (i) => (i === 0 ? null : { hw: 'residential', name: `${TREES[((i + 6) % 13 + 13) % 13]} Street` }),
        ew: (j) => (j === 0 ? null : { hw: 'residential', name: `${['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'][Math.abs(j) - 1] || 'Sixth'} Street ${j < 0 ? 'North' : 'South'}` }) });
    // Rail Street: from the town to the depot and the elevator, on to Covered Bridge Road
    S.road([[4650, 3700], [5600, 3700]], { hw: 'tertiary', name: 'Rail Street' });
    // the fairground's gate road and the lake lane round Heron Lake
    S.road([[5200, 3200], [5200, 2880]], { hw: 'residential', name: 'Fairgrounds Drive' });
    S.road(S.smooth([[5700, 1700], [6000, 1690], [6300, 1720], [6320, 2000], [6290, 2290], [6000, 2310], [5700, 2290], [5690, 2000], [5700, 1700]], 30), { hw: 'residential', name: 'Heron Lake Lane' });
    S.road([[5600, 2000], [5692, 2000]], { hw: 'residential', name: 'Heron Lake Lane' });
    S.road([[6000, 1600], [6000, 1692]], { hw: 'residential', name: 'Heron Lake Lane' });

    // ---- the buildings
    const R = lotRules({
        old: { w: [8, 12], d: [14, 20], setback: 0.5, gap: 0, infill: false, tags: (r) => ({ building: r < 0.7 ? 'commercial' : 'apartments', 'building:levels': r < 0.6 ? '2' : '3' }) },
        villas: { w: [10, 14], d: [10, 14], setback: 7, gap: 7, tags: (r) => ({ building: 'house', 'building:levels': r < 0.5 ? '2' : '1' }) },
        farm: { w: [12, 18], d: [12, 20], setback: 20, gap: 80, tags: (r) => (r < 0.35 ? { building: 'shed', 'building:levels': '2' } : { building: 'house', 'building:levels': r < 0.75 ? '2' : '1' }) },
        marina: { w: [8, 11], d: [8, 11], setback: 9, gap: 16, tags: () => ({ building: 'house', 'building:levels': '1' }) },
        industry: { w: [24, 50], d: [20, 36], setback: 8, gap: 12, tags: (r) => ({ building: r < 0.6 ? 'warehouse' : 'industrial', 'building:levels': '1' }) },
        civic: { w: [22, 40], d: [18, 30], setback: 10, gap: 24, tags: (r) => (r < 0.6 ? { building: r < 0.2 ? 'public' : 'shed', 'building:levels': '1' } : null) },
    });
    // (farms thin out along the roads; the town's houses, the cabins, the fair's barns and the elevator's sheds stay near
    // their own place, whatever the nearest seed says)
    const lake = rect(5650, 1650, 6350, 2350), fair = rect(4700, 2400, 5700, 3250), rail = rect(4650, 3450, 5650, 3950);
    S.build(byDistrict(S, R, { skip: (d, x, z, r) => (d.lot === 'farm' && r < 0.64) || (d.kind === 'villas' && !d.lot && !S.inPoly(x, z, town))
        || (d.kind === 'marina' && !S.inPoly(x, z, lake)) || (d.kind === 'civic' && !S.inPoly(x, z, fair)) || (d.kind === 'industry' && !S.inPoly(x, z, rail)) }));

    // ---- named places (original names)
    const pick = (l, i) => l[i % l.length];
    S.poi(3700, 3560, { amenity: 'hospital', name: 'Millbrook County Hospital', building: 'hospital' });
    S.poi(3880, 4060, { amenity: 'police', name: 'County Sheriff\'s Office' });
    S.poi(6020, 4060, { amenity: 'police', name: 'Sheriff\'s Substation' });
    spread(S, 4, ['old'], 41, (i) => ({ amenity: 'cafe', name: pick(['Square Deal Coffee', 'The Feed Bag', 'Courthouse Cup', 'Grange Hall Cafe'], i) }));
    spread(S, 5, ['old', 'villas'], 42, (i) => ({ amenity: 'restaurant', cuisine: ['american', 'pizza', 'mexican', 'american', 'steak_house'][i % 5], name: pick(['Lutz Family Restaurant', 'Pizza on the Square', 'La Cosecha', 'The Buckeye Grill', 'Fairview Steaks'], i) }));
    spread(S, 3, ['old'], 43, (i) => ({ amenity: i % 2 ? 'bar' : 'pub', name: pick(['The Tractor Tavern', 'Gristmill Taproom', 'Last Furrow'], i) }));
    spread(S, 3, ['old', 'industry', 'villas'], 44, (i) => ({ amenity: 'fuel', name: pick(['Co-op Fuel', 'Route 9 Gas', 'Corners Fuel and Bait'], i) }));
    spread(S, 2, ['old'], 45, (i) => ({ amenity: 'bank', name: pick(['Farmers and Merchants Bank', 'Millbrook Savings'], i) }));
    spread(S, 9, ['old', 'industry'], 46, (i) => ({ shop: pick(['supermarket', 'hardware', 'farm', 'clothes', 'convenience', 'bakery', 'pharmacy', 'outdoor', 'gift'], i), name: pick(['Kroeger Brothers Market', 'Millbrook Hardware', 'County Farm Supply', 'Main Street Mercantile', 'Quik Stop', 'Dutch Oven Bakery', 'Square Pharmacy', 'Field and Stream Outfitters', 'Quilts and Things'], i) }));
    spread(S, 3, ['industry', 'villas'], 47, (i) => ({ shop: 'car_repair', name: pick(['Tractor and Truck Repair', 'Route 9 Garage', 'Elevator Row Auto'], i) }));
    for (const [x, z, n] of [[4150, 3950, 'The Commercial Hotel'], [6150, 1660, 'Heron Lake Cabins']]) S.poi(x, z, { tourism: 'hotel', name: n });
    S.poi(4400, 4200, { amenity: 'library', name: 'Millbrook Carnegie Library' });
    S.poi(3900, 3950, { amenity: 'cinema', name: 'The Rialto' });
    // shade trees in the town's yards and windbreaks round the farmsteads
    for (let k = 0; k < 1800; k++) {
        const x = S.rnd(91, k) * W, z = S.rnd(92, k) * H, d = S.district(x, z);
        if (!d || S.isWater(x, z)) continue;
        if ((d.kind === 'villas' && !d.lot) || d.kind === 'marina' || (d.lot === 'farm' && S.rnd(93, k) < 0.25)) S.tree(x, z);
    }
}
