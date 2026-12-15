// Gull Isles' design for web/tools/city/synth.mjs (round 31, Content pack): an original chain of barrier islands, not a
// copy of any real place. Metres in the area (x east, z south; 8 km a side). The mainland along the west (its shore
// walked from the west edge round to the west edge again, with the harbour of Mullet Cove cut into it), Gull Sound behind
// the islands with three marsh hammocks, Kittle Island and Gannet Island in a line along the Atlantic with the inlet
// between them, and Pelican Key in the sound. The ground is low everywhere: a few metres on the mainland, dunes along
// the ocean side of the barrier islands. Two causeways hop over the marsh to the islands (bridges with a long `span`),
// a bridge crosses the inlet, a narrow one reaches the key; a grid of lanes on the mainland reaches the west edge for
// the belt.
import { lotRules, byDistrict, rect, spread } from './common.mjs';

export default function gullisles(S) {
    const { W, H } = S;
    // ---- the mainland's shore: walked from the west edge east along the north shore, south down the sound shore (the
    // harbour cut in), and west along the south shore back to the west edge (the land on the right all the way)
    const shore = [[-80, 260], [600, 280], [1300, 360], [1900, 470], [2400, 680], [2560, 1100], [2640, 1700], [2660, 2140],
        [2400, 2170], [2220, 2230], [2160, 2450], [2220, 2700], [2450, 2760], [2720, 2780],
        [2800, 3400], [2760, 4200], [2880, 5000], [2860, 5900], [2720, 6800], [2350, 7350], [1600, 7650], [700, 7760], [-80, 7800]];
    S.coast(S.smooth(shore, 30));
    // ---- the islands (each walked clockwise seen from above)
    const kittle = S.smooth([[4480, 300], [4880, 480], [5180, 1150], [5380, 2150], [5440, 3100], [5400, 3780], [4950, 3860], [4520, 3620], [4300, 2800], [4200, 1800], [4240, 900], [4480, 300]], 30);
    const gannet = S.smooth([[5000, 4260], [5560, 4250], [5720, 5000], [5800, 6000], [5760, 6800], [5560, 7400], [5320, 7720], [5080, 7320], [4900, 6500], [4800, 5500], [4740, 4700], [5000, 4260]], 30);
    const key = S.smooth([[3700, 5600], [4150, 5550], [4350, 5900], [4300, 6400], [3900, 6600], [3540, 6320], [3500, 5900], [3700, 5600]], 30);
    const reedy = S.smooth([[3050, 1500], [3700, 1450], [3850, 1800], [3760, 2300], [3100, 2350], [2950, 1900], [3050, 1500]], 30);
    const sedge = S.smooth([[3100, 3300], [3600, 3200], [3720, 3800], [3250, 4000], [3000, 3650], [3100, 3300]], 30);
    const blackrush = S.smooth([[3300, 4420], [3900, 4450], [4020, 5000], [3350, 5060], [3200, 4720], [3300, 4420]], 30);
    for (const p of [kittle, gannet, key, reedy, sedge, blackrush]) S.island(p);

    // the west and east edge of an island at a given z (the polygon's crossings)
    const across = (poly, z) => { const xs = []; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xa, za] = poly[j], [xb, zb] = poly[i]; if ((za > z) !== (zb > z)) xs.push(xa + (z - za) / (zb - za) * (xb - xa)); } return xs.length ? [Math.min(...xs), Math.max(...xs)] : null; };
    // a line along an island at a fraction f of its width (plus dx metres), from z0 to z1
    const along = (poly, f, dx, z0, z1, step = 60) => { const out = []; for (let z = z0; z <= z1 + 1e-6; z += step) { const a = across(poly, z); if (a) out.push([a[0] + (a[1] - a[0]) * f + dx, z]); } return out; };
    const fromEast = (poly, d, z0, z1, step = 60) => { const out = []; for (let z = z0; z <= z1 + 1e-6; z += step) { const a = across(poly, z); if (a) out.push([a[1] - d, z]); } return out; };
    const fromWest = (poly, d, z0, z1, step = 60) => { const out = []; for (let z = z0; z <= z1 + 1e-6; z += step) { const a = across(poly, z); if (a) out.push([a[0] + d, z]); } return out; };
    // the ocean beaches: a strip along the east side of each barrier island
    const beach = (poly, z0, z1) => { const e = fromEast(poly, -30, z0, z1, 40), w = fromEast(poly, 70, z0, z1, 40); return [...e, ...w.reverse()]; };
    const beaches = [beach(kittle, 520, 3760), beach(gannet, 4300, 7300)];
    // ---- the ground: low; dunes along the ocean side of the barrier islands (lower in the beach town)
    const town = (x, z) => z > 1400 && z < 3200;
    S.heights((x, z) => {
        const d = S.shoreDist(x, z);
        let h = d < 1 ? 0.5 : 1.2 + Math.min(4.2, d * 0.009);
        if (x > 4100 && d > 20 && d < 200) {
            const k = across(z < 4050 ? kittle : gannet, z);
            if (k && x > (k[0] + k[1]) / 2 && x < k[1] + 10) h += (town(x, z) && z < 4050 ? 2 : 9) * Math.sin(Math.PI * (d - 20) / 180);
        }
        return h;
    });
    // ---- land: the marsh, the beaches, the maritime forest, the airstrip
    for (const [p, n] of [[reedy, 'Reedy Hammock Marsh'], [sedge, 'Sedge Islands'], [blackrush, 'Black Rush Marsh']]) S.zone(p, { landuse: 'meadow', natural: 'grassland', name: n });
    for (const b of beaches) S.zone(b, { natural: 'beach', name: 'the beach' });
    const forest = [...fromWest(gannet, -20, 5450, 6900, 60), ...along(gannet, 0.5, -40, 5450, 6900, 60).reverse()];
    S.zone(forest, { landuse: 'forest', name: 'Live Oak Woods' });
    S.zone([[200, 4300], [700, 4200], [900, 4700], [500, 5000], [150, 4800]], { landuse: 'forest', name: 'Loblolly Woods' });
    const runway = rect(450, 6440, 2050, 6540);
    S.zone(runway, { leisure: 'airstrip', place: 'square', name: 'Wingate Field' });
    S.zone(rect(1050, 2290, 1250, 2420), { leisure: 'park', name: 'Shad Crossing Green' });

    // ---- streets on the mainland
    S.road(S.smooth([[1400, 430], [1450, 1300], [1450, 1950], [1500, 2600], [1550, 3500], [1500, 4500], [1600, 5400], [1650, 6200], [1550, 6700], [1400, 7550]], 40), { hw: 'primary', name: 'Sound Road', bridge: false });
    // the causeways: over the marsh to the islands
    S.road([[-40, 1900], [1450, 1900]], { hw: 'secondary', name: 'Causeway Road', bridge: false });
    const km = across(kittle, 1900);
    S.road([[1450, 1900], [(km[0] + km[1]) / 2, 1900]], { hw: 'primary', name: 'Gull Causeway', span: 700 });
    S.road([[-40, 4750], [1530, 4750]], { hw: 'tertiary', name: 'Black Rush Road', bridge: false });
    S.road([[1530, 4750], [5240, 4750]], { hw: 'secondary', name: 'Gannet Causeway', span: 900 });
    // the lanes: a loose grid over the mainland, out to the west edge
    const village = [[1640, 1980], [2700, 1980], [2700, 3150], [1640, 3150]];
    const packers = [[1700, 600], [2600, 600], [2600, 1820], [1700, 1820]];
    const LANES = ['Yaupon', 'Cedar', 'Bayberry', 'Teal', 'Heron', 'Egret', 'Crab Pot', 'Oyster Shell', 'Mullet', 'Menhaden', 'Fiddler', 'Marsh Hen', 'Spartina', 'Sweetgum', 'Turpentine', 'Tar Kiln', 'Possum', 'Holly', 'Croaker', 'Flounder', 'Drum', 'Bluefish', 'Sheepshead', 'Spot', 'Pigfish', 'Pinfish', 'Shad'];
    // (the lines fall on the two causeways' roads, which are drawn by themselves, and keep clear of Sound Road)
    const dz = 356.25;
    S.grid({ x0: 170, z0: 1900, dx: 340, dz, inside: [[-40, 200], [2600, 200], [2600, 7900], [-40, 7900]], exclude: [village, packers, rect(400, 6400, 2100, 6640), rect(1050, 2290, 1250, 2420)], bridge: false,
        ns: (i) => (i % 2 === 0 && Math.abs(170 + i * 340 - 1500) > 300 ? { hw: 'residential', name: `${LANES[((i * 3) % LANES.length + LANES.length) % LANES.length]} Lane` } : null),
        ew: (j) => (j === 0 || j === 8 || j === 13 ? null : { hw: j % 4 === 1 ? 'tertiary' : 'residential', name: `${LANES[((j * 5 + 40) % LANES.length + LANES.length) % LANES.length]} Road` }) });
    // the village: a tight grid round the harbour; the plant's roads
    const STREETS = ['Front', 'Water', 'Net', 'Anchor', 'Hull', 'Keel', 'Rudder', 'Mast', 'Bow', 'Stern', 'Tide', 'Wharf', 'Ice House'];
    S.grid({ x0: 1640, z0: 1990, dx: 125, dz: 112, inside: village, bridge: false,
        ns: (i) => ({ hw: i === 3 ? 'tertiary' : 'residential', name: `${STREETS[((i % 13) + 13) % 13]} Street` }),
        ew: (j) => ({ hw: j === 4 ? 'secondary' : 'residential', name: j === 4 ? 'Harbor Street' : `${STREETS[((j * 7 + 4) % 13 + 13) % 13]} Lane` }) });
    S.road([[1450, 1180], [2420, 1180]], { hw: 'tertiary', name: 'Plant Road', bridge: false });
    S.road([[1380, 800], [2420, 800]], { hw: 'residential', name: 'Packer\'s Lane', bridge: false });
    S.road([[2380, 800], [2450, 1700], [2500, 1900]], { hw: 'residential', name: 'Ice House Road', bridge: false });
    S.road([[1640, 6000], [2815, 6000]], { hw: 'tertiary', name: 'Ferry Landing Road', bridge: false });
    S.road(S.smooth([[2400, 5100], [2650, 5450], [2700, 5800], [2650, 6000]], 30), { hw: 'residential', name: 'Landing Lane', bridge: false });
    S.road([[-40, 6600], [2500, 6600]], { hw: 'tertiary', name: 'Airstrip Road', bridge: false });

    // ---- streets on Kittle Island
    const spineK = along(kittle, 0.5, 0, 420, 3800);
    S.road(spineK, { hw: 'secondary', name: 'Kittle Beach Road', bridge: false });
    S.road(fromWest(kittle, 140, 800, 3560), { hw: 'tertiary', name: 'Soundside Drive', bridge: false });
    S.road(fromEast(kittle, 170, 1150, 3500), { hw: 'tertiary', name: 'Ocean Boulevard', bridge: false });
    const BIRDS = ['Sandpiper', 'Tern', 'Plover', 'Willet', 'Skimmer', 'Pelican', 'Osprey', 'Gannet', 'Kittiwake', 'Dunlin', 'Sanderling', 'Curlew', 'Godwit', 'Oystercatcher', 'Knot', 'Turnstone', 'Whimbrel', 'Petrel', 'Shearwater', 'Loon', 'Grebe', 'Brant', 'Scoter', 'Eider', 'Merganser', 'Bufflehead', 'Wigeon', 'Gadwall', 'Pintail'];
    let nb = 0;
    for (let z = 640; z <= 3620; z += (z > 1450 && z < 3150 ? 120 : 170)) {
        const a = across(kittle, z); if (!a || a[1] - a[0] < 300) continue;
        S.road([[a[0] + 50, z], [a[1] - 170, z]], { hw: 'residential', name: `${BIRDS[nb++ % BIRDS.length]} Street`, bridge: false });
    }
    // the inlet bridge to Gannet Island
    S.road([[5150, 3700], [5150, 4450]], { hw: 'secondary', name: 'Kittle Inlet Bridge', span: 700 });
    S.road([spineK[spineK.length - 1], [5150, 3700]], { hw: 'secondary', name: 'Kittle Beach Road', bridge: false });
    // ---- streets on Gannet Island
    const spineG = along(gannet, 0.5, 0, 4320, 7300);
    S.road([[5150, 4450], ...spineG.filter(([, z]) => z > 4460)], { hw: 'secondary', name: 'Point Road', bridge: false });
    S.road([spineG[spineG.length - 1], [5300, 7400]], { hw: 'residential', name: 'Lighthouse Lane', bridge: false });
    S.road(fromEast(gannet, 190, 4420, 6900), { hw: 'residential', name: 'Dune Lane', bridge: false });
    S.road(fromWest(gannet, 110, 4500, 5380), { hw: 'residential', name: 'Live Oak Lane', bridge: false });
    for (let z = 4500; z <= 6900; z += 210) {
        const a = across(gannet, z); if (!a) continue;
        const x0 = z > 5420 ? (a[0] + a[1]) / 2 : a[0] + 60;
        S.road([[x0, z], [a[1] - 190, z]], { hw: 'residential', name: `${BIRDS[nb++ % BIRDS.length]} Street`, bridge: false });
    }
    // ---- Pelican Key: the ferry slip's lane, the narrow bridge to Gannet Island, one lane up the key
    const gm = across(gannet, 6000);
    S.road([[3545, 6000], [(gm[0] + gm[1]) / 2, 6000]], { hw: 'residential', name: 'Pelican Lane', span: 600 });
    S.road([[3900, 5700], [3900, 6450]], { hw: 'residential', name: 'Key Lane', bridge: false });

    // ---- the buildings
    const R = lotRules({
        old: { w: [9, 15], d: [12, 18], setback: 1.5, gap: 6, infill: false, tags: (r) => ({ building: r < 0.6 ? 'commercial' : 'house', 'building:levels': r < 0.8 ? '2' : '1' }) },
        deco: { w: [14, 26], d: [14, 22], setback: 4, gap: 4, infill: false, tags: (r) => ({ building: r < 0.45 ? 'hotel' : r < 0.75 ? 'commercial' : 'apartments', 'building:levels': String(2 + Math.floor(r * 3)) }) },
        // the holiday houses on stilts: tall for their size, far apart
        villas: { w: [10, 14], d: [10, 14], setback: 8, gap: 12, tags: (r) => ({ building: 'house', 'building:levels': r < 0.6 ? '3' : '2' }) },
        marina: { w: [9, 13], d: [9, 13], setback: 7, gap: 10, tags: (r) => ({ building: 'house', 'building:levels': r < 0.5 ? '2' : '3' }) },
        civic: { w: [18, 34], d: [16, 30], setback: 8, gap: 16, tags: (r) => (r < 0.5 ? { building: ['civic', 'public', 'church', 'school'][Math.floor(r * 8)], 'building:levels': '2' } : null) },
        port: { w: [24, 50], d: [18, 32], setback: 4, gap: 6, tags: (r) => ({ building: r < 0.7 ? 'warehouse' : 'commercial', 'building:levels': '1' }) },
        industry: { w: [30, 64], d: [24, 44], setback: 8, gap: 10, tags: (r) => ({ building: r < 0.6 ? 'industrial' : 'warehouse', 'building:levels': '1' }) },
        foundry: { w: [20, 36], d: [18, 30], setback: 6, gap: 8, infill: false, tags: (r) => ({ building: r < 0.6 ? 'warehouse' : 'commercial', 'building:levels': '1' }) },
    });
    const onIsland = (x, z) => x > 2950;
    S.build(byDistrict(S, R, { kind: (d, x, z) => (d.kind === 'old' && !onIsland(x, z) && !S.inPoly(x, z, village) ? 'villas' : null), skip: (d, x, z, r) => ((d.kind === 'villas' || (d.kind === 'old' && !onIsland(x, z) && !S.inPoly(x, z, village))) && (onIsland(x, z) ? r < 0.25 : r < 0.8)) || (d.kind === 'marina' && !onIsland(x, z) && r < 0.55) || (d.name === 'Live Oak Woods' && r < 0.6) || (d.name === 'Pelican Key' && r < 0.4) || S.shoreDist(x, z) < 14 }));

    // ---- named places (original names)
    const pick = (l, i) => l[i % l.length];
    S.poi(1750, 3000, { amenity: 'hospital', name: 'Gull Isles Medical Center', building: 'hospital' });
    S.poi(4600, 1600, { amenity: 'clinic', name: 'Kittle Beach Urgent Care', building: 'hospital' });
    S.poi(1500, 2300, { amenity: 'police', name: 'Sheriff\'s Office' });
    S.poi(4650, 2950, { amenity: 'police', name: 'Kittle Beach Police' });
    spread(S, 6, ['old', 'deco'], 31, (i) => ({ amenity: 'cafe', name: pick(['Low Tide Coffee', 'The Salt Box', 'Sea Oats Espresso', 'Morning Catch Cafe', 'Sound Side Beans', 'Driftwood Cup'], i) }));
    spread(S, 8, ['old', 'deco', 'marina'], 32, (i) => ({ amenity: 'restaurant', cuisine: ['seafood', 'seafood', 'american', 'pizza'][i % 4], name: pick(['The Shrimp Shack', 'Captain Ivey\'s Fish House', 'Fried Flounder', 'Boardwalk Pizza', 'Oyster Roast', 'Steamer Pot', 'Hush and Slaw', 'Crab Claw Grill'], i) }));
    spread(S, 4, ['old', 'deco'], 33, (i) => ({ amenity: i % 2 ? 'bar' : 'pub', name: pick(['The Barnacle', 'Last Cast Tavern', 'The Low Water Bar', 'Salty Dog Saloon'], i) }));
    spread(S, 4, ['old', 'villas', 'industry', 'deco'], 34, (i) => ({ amenity: 'fuel', name: pick(['Causeway Fuel', 'Island Gas', 'Sound Petrol', 'Tidewater Fuel'], i) }));
    spread(S, 2, ['old'], 35, (i) => ({ amenity: 'bank', name: pick(['Gull Isles Savings', 'Coastal Plain Bank'], i) }));
    spread(S, 12, ['old', 'deco', 'marina', 'port'], 36, (i) => ({ shop: pick(['supermarket', 'convenience', 'hardware', 'outdoor', 'gift', 'clothes', 'seafood', 'convenience', 'bakery', 'pharmacy', 'sports', 'convenience'], i), name: pick(['Island Grocery', 'Pelican Pantry', 'Mullet Cove Hardware', 'Tackle and Bait', 'Shell Shop', 'Beach Threads', 'Dockside Seafood Market', 'Sandbar Mart', 'Sweet Tea Bakery', 'Sound Pharmacy', 'Surf and Kite', 'Corner Store'], i) }));
    spread(S, 3, ['foundry', 'industry', 'port'], 37, (i) => ({ shop: 'car_repair', name: pick(['Salt Air Auto', 'Wingate Garage', 'Packer\'s Point Repair'], i) }));
    for (const [x, z, n] of [[5150, 1850, 'The Kittle Inn'], [5150, 2950, 'Breakers Hotel'], [2000, 2350, 'Harbor House Inn']]) S.poi(x, z, { tourism: 'hotel', name: n });
    S.poi(1200, 2550, { amenity: 'school', name: 'Shad Crossing Community College' });
    S.poi(1250, 6620, { aeroway: 'aerodrome', name: 'Wingate Field' });
    // palmettos, live oaks and pines in the yards and along the sound
    for (let k = 0; k < 2600; k++) {
        const x = S.rnd(81, k) * W, z = S.rnd(82, k) * H, d = S.district(x, z);
        if (!d || S.isWater(x, z) || S.inPoly(x, z, runway)) continue;
        if (beaches.some((b) => S.inPoly(x, z, b))) continue;
        if (d.kind === 'villas' || d.kind === 'marina' || (d.kind === 'civic' && S.rnd(83, k) < 0.4)) S.tree(x, z);
    }
}
