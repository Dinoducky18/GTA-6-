// Cape Harbor's design for web/tools/city/synth.mjs (round 31, Content pack): an original stretch of the Oregon coast, not
// a copy of any real place. Metres in the area (x east, z south; about 7.9 x 8 km). The Pacific along the whole west edge
// (the shore walked from south to north, land on the right); a basalt cape in the north with cliffs rising straight out of
// the sea, its lighthouse at the tip; the bay behind a long thin breakwater with the harbour town at its head and the
// wharves and the cannery on its south shore; the Salmonberry River from the coast range to its mouth, under the highway
// bridge; the long beach of Seafoam with its boardwalk, pier and motels; the southern bluffs with their lookout; sea stacks
// offshore; inland the ground rises into spruce hills (heights by the distance to the nearest water, cliffs where the
// shore is a cliff), the logging road, the lumber yard on the river, a flat airfield and the ranch roads.
import { lotRules, byDistrict, rect, disc, hill, spread } from './common.mjs';

export default function capeharbor(S) {
    const { W, H } = S;
    // ---- the sea: the shore from the south edge to the north edge, the bay cut into it behind the breakwater
    const shore = S.smooth([[1850, 8100], [1900, 7600], [1950, 7100], [2000, 6600], [2050, 6000], [2100, 5400], [2150, 4900], [2200, 4550], [2230, 4250], [2300, 3960],
        [2600, 3830], [3000, 3770], [3400, 3710], [3700, 3510], [3810, 3200], [3700, 2900], [3350, 2730], [2900, 2660], [2500, 2600], [2200, 2430],
        [1900, 2200], [1720, 1900], [1680, 1600], [1820, 1300], [2050, 950], [2250, 550], [2350, 100], [2400, -100]], 50);
    S.coast(shore);
    // the breakwater across the bay's mouth (a thin island; the boats go round either end) and the sea stacks offshore
    S.island([[2360, 2870], [2425, 2870], [2445, 3550], [2380, 3550]]);
    for (const [x, z, r] of [[1450, 1500, 42], [1530, 1790, 30], [1560, 1180, 26], [1640, 2420, 24], [1880, 5850, 30], [1660, 7280, 46], [1730, 7700, 30], [1760, 6900, 24], [1600, 6600, 20]]) S.island(disc(x, z, r, 14));
    // the Salmonberry River out of the coast range to its mouth
    const river = S.smooth([[1980, 4420], [2600, 4400], [3200, 4440], [3800, 4560], [4500, 4700], [5200, 4650], [5900, 4800], [6600, 4700], [7300, 4900], [8060, 4850]], 40);
    S.river(river, 70, 'the Salmonberry River');

    // ---- the ground: cliffs on the cape and the southern bluffs, low by the bay, the river and the beach; the hills inland
    const smoothstep = (a, b, t) => { const u = Math.max(0, Math.min(1, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
    const cliffAt = (z) => 1 - smoothstep(1800, 2800, z) + smoothstep(6750, 7600, z);
    const gentle = (d) => (d < 40 ? d * 0.1 : d < 700 ? 4 + (d - 40) * 0.03 : 23.8 + (d - 700) * 0.042);
    const cliff = (d) => Math.max(gentle(d), d < 80 ? d * 0.55 : 44 + (d - 80) * 0.03);
    const hills = [hill(6600, 1300, 1800, 40), hill(7100, 7000, 1700, 40), hill(4900, 6900, 1500, 30)];
    const field = rect(5300, 5180, 6700, 5460), F0 = 20;
    const distRect = (x, z, r) => Math.hypot(Math.max(r[0][0] - x, 0, x - r[1][0]), Math.max(r[0][1] - z, 0, z - r[2][1]));
    S.heights((x, z) => {
        const d = S.shoreDist(x, z), c = cliffAt(z);
        let h = gentle(d) * (1 - c) + cliff(d) * c;
        for (const f of hills) h += f(x, z) * smoothstep(500, 1500, d);
        h = Math.min(190, h);
        // the airfield is level
        const fd = distRect(x, z, field);
        if (fd < 260) { const w = 1 - fd / 260; h = h + (F0 - h) * w; }
        return h;
    });

    // ---- land: the forests on the hills (no lots there), the parks, the dunes, the airfield, the yards
    S.zone([[4800, 0], [7934, 0], [7934, 1900], [7000, 2300], [5900, 1500], [5200, 900]], { landuse: 'forest', name: 'Spruce Hills Forest' });
    S.zone([[6900, 5900], [7934, 5700], [7934, 8001], [6200, 8001], [6300, 7200]], { landuse: 'forest', name: 'Coast Range Forest' });
    S.zone([[3700, 6900], [4600, 6700], [4800, 8001], [3600, 8001]], { landuse: 'forest', name: 'Haystack Woods' });
    S.zone([[2150, 2050], [2500, 1900], [2550, 2350], [2250, 2420]], { landuse: 'forest', name: 'Cape Woods' });
    S.zone(field, { landuse: 'grass', name: 'Cape Harbor Airfield' });
    S.zone(rect(4250, 3020, 4420, 3180), { leisure: 'park', name: 'Anchor Square' });
    S.zone(rect(2700, 5450, 2850, 5560), { leisure: 'park', name: 'Pier Park' });
    S.zone([[2380, 2870], [2425, 2870], [2445, 3550], [2380, 3550]], { landuse: 'grass', name: 'The Breakwater' });
    S.zone(rect(4900, 4250, 5500, 4520), { landuse: 'industrial', name: 'Tidewater Log Yard', builtOk: true });

    // ---- streets
    // (a branch road's end is pulled onto the nearest street already laid within 150 m and carried 15 m past it, so the
    // two cross and the converter joins them)
    const laid = [];
    const nearest = (p) => {
        let best = null;
        for (const l of laid) for (let k = 0; k + 1 < l.length; k++) {
            const [ax, az] = l[k], [bx, bz] = l[k + 1], vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((p[0] - ax) * vx + (p[1] - az) * vz) / L2));
            const q = [ax + vx * t, az + vz * t], d = Math.hypot(p[0] - q[0], p[1] - q[1]);
            if (!best || d < best.d) best = { q, d };
        }
        return best;
    };
    const pull = (end, prev) => { const n = nearest(end); if (!n || n.d > 150) return end; const dx = n.q[0] - prev[0], dz = n.q[1] - prev[1], L = Math.hypot(dx, dz) || 1; return [n.q[0] + dx / L * 15, n.q[1] + dz / L * 15]; };
    const road = (line, o, a = true, b = true) => {
        const l = line.map((p) => p.slice());
        if (a && l.length > 1) l[0] = pull(l[0], l[1]);
        if (b && l.length > 1) l[l.length - 1] = pull(l[l.length - 1], l[l.length - 2]);
        S.road(l, o); laid.push(l);
    };
    // the Cape Highway: along the cliff tops of the cape, round the head of the bay, over the river and down the beach town
    const hwy = S.smooth([[3050, -40], [2950, 500], [2760, 1100], [2720, 1600], [2860, 2080], [3300, 2420], [3900, 2600], [4120, 3000], [4130, 3500], [3850, 3980], [3350, 4180], [3150, 4440], [2980, 4800], [2700, 5200], [2600, 5800], [2560, 6400], [2520, 7000], [2520, 7600], [2620, 8045]], 40);
    road(hwy, { hw: 'primary', name: 'Cape Highway', span: 200 }, false, false);
    // the river roads: the mill road on the north bank, the airfield road on the south bank, the bridges between them
    road(S.offsetLine(river.filter(([x]) => x > 2350), -160), { hw: 'secondary', name: 'Mill Road' }, false, false);
    road(S.offsetLine(river.filter(([x]) => x > 2950 && x < 7600), 180), { hw: 'tertiary', name: 'Airfield Road' }, false, false);
    road([[5600, 4480], [5620, 4980]], { hw: 'tertiary', name: 'Mill Bridge', span: 120 }, false, false);
    road([[7000, 4580], [7020, 5060]], { hw: 'residential', name: 'Elk Ford Bridge', span: 120 }, false, false);
    // the bay: the waterfront road round its shore, 75 m inland (from the south jetty round the head to the north shore)
    const bay = S.smooth([[2420, 3920], [2600, 3830], [3000, 3770], [3400, 3710], [3700, 3510], [3810, 3200], [3700, 2900], [3350, 2730], [2900, 2660], [2620, 2630]], 40);
    road(S.offsetLine(bay, 75), { hw: 'secondary', name: 'Bayfront Road' }, false, false);
    road([[3300, 3800], [3330, 4150]], { hw: 'tertiary', name: 'Cannery Lane' });
    road([[3600, 3700], [3950, 3880]], { hw: 'residential', name: 'Wharf Street' });
    // the pull-outs on the cliff tops and the lighthouse road
    road(S.smooth([[2930, 620], [2600, 600], [2370, 590]], 30), { hw: 'residential', name: 'Gull Point Pull-out' }, true, false);
    road(S.smooth([[2750, 1150], [2400, 1130], [2140, 1080]], 30), { hw: 'residential', name: 'Whale Watch Pull-out' }, true, false);
    road(S.smooth([[2720, 1600], [2350, 1620], [2050, 1650], [1960, 1660]], 30), { hw: 'tertiary', name: 'Lighthouse Road' }, true, false);
    road(S.smooth([[2520, 7300], [2300, 7340], [2180, 7360]], 30), { hw: 'residential', name: 'Haystack Bluff Pull-out' }, true, false);
    // the cape's houses: lanes off the highway
    road(S.smooth([[2780, 900], [3300, 950], [3700, 1150]], 30), { hw: 'residential', name: 'Spindrift Lane' }, true, false);
    road(S.smooth([[2720, 1350], [3200, 1450], [3600, 1650], [3900, 2000]], 30), { hw: 'residential', name: 'Kittiwake Road' }, true, false);
    road(S.smooth([[2730, 1850], [2450, 2050], [2350, 2300]], 30), { hw: 'residential', name: 'Cape Woods Lane' }, true, false);
    // Bluff Heights over the bay: lanes along the slope and the steps between them
    road(S.smooth([[2650, 2520], [3000, 2560], [3400, 2620], [3650, 2560]], 30), { hw: 'residential', name: 'Captains Row' }, false, true);
    road(S.smooth([[3100, 2300], [3600, 2200], [4100, 2250], [4600, 2450]], 30), { hw: 'residential', name: 'Bluff Heights Road' }, true, false);
    road(S.smooth([[3050, 2580], [3170, 2280]], 30), { hw: 'residential', name: 'Lookout Steps' });
    road(S.smooth([[3600, 2600], [3720, 2440]], 30), { hw: 'residential', name: 'Mast Lane' }, false, true);
    // Harbor Town: a small grid at the head of the bay
    const town = [[3860, 2650], [4720, 2650], [4720, 3620], [4250, 3800], [3900, 3620], [3930, 3080]];
    const NS = ['Front', 'Bay', 'Net', 'Anchor', 'Keel', 'Mast', 'Rudder', 'Tiller', 'Spar', 'Hawser'];
    const EW = ['Halibut', 'Chinook', 'Coho', 'Sockeye', 'Albacore', 'Dungeness', 'Rockfish', 'Lingcod', 'Smelt', 'Sculpin', 'Herring', 'Cod'];
    S.grid({ x0: 3950, z0: 2680, dx: 110, dz: 95, inside: town, exclude: [rect(4250, 3020, 4420, 3180)], bridge: false,
        ns: (i) => ({ hw: i === 0 ? 'secondary' : 'residential', name: `${NS[((i % 10) + 10) % 10]} Street` }),
        ew: (j) => ({ hw: j % 4 === 0 ? 'tertiary' : 'residential', name: `${EW[((j % 12) + 12) % 12]} Avenue` }) });
    // Courthouse Hill and on up the north bank (from the highway; the clerk's street down to the mill road)
    road(S.smooth([[4000, 3680], [4500, 3800], [4900, 3900], [5300, 3950], [5900, 3900], [6600, 4100], [7300, 4200], [7980, 4250]], 30), { hw: 'tertiary', name: 'Upper Mill Road' }, true, false);
    road(S.smooth([[4400, 3650], [4450, 4000], [4400, 4400]], 30), { hw: 'residential', name: 'Clerk Street' }, false, true);
    // Seafoam: the boardwalk 75 m in from the sand, the beach town's grid between it and the hill
    const beach = S.smooth([[2000, 6600], [2050, 6000], [2100, 5400], [2150, 4900], [2200, 4560]], 40);
    road(S.offsetLine(beach, 75).filter(([, z]) => z < 6550 && z > 4640), { hw: 'residential', name: 'The Boardwalk' }, false, false);
    const strip = [[2220, 4640], [3150, 4700], [3200, 6600], [2120, 6600], [2150, 5400]];
    const STR = ['Sandpiper', 'Plover', 'Kelp', 'Agate', 'Driftwood', 'Tidepool', 'Starfish', 'Sand Dollar', 'Clamshell', 'Breaker', 'Curlew', 'Murre', 'Dune', 'Spray', 'Sea Lion', 'Puffin', 'Surf', 'Shell', 'Wrack', 'Fogbank', 'Sunset'];
    S.grid({ x0: 2260, z0: 4690, dx: 120, dz: 105, inside: strip, exclude: [rect(2700, 5450, 2850, 5560)], bridge: false,
        ns: (i) => ({ hw: i === 4 ? 'secondary' : 'residential', name: `${['Ocean', 'Beach', 'Main', 'Pine', 'Alder', 'Cedar', 'Spruce', 'Hemlock', 'Fir', 'Laurel', 'Myrtle', 'Salal', 'Fern', 'Huckleberry'][((i % 14) + 14) % 14]} Avenue` }),
        ew: (j) => ({ hw: j % 6 === 0 ? 'tertiary' : 'residential', name: `${STR[((j % 21) + 21) % 21]} Street` }) });
    // Surfside behind the beach town and the southern bluffs
    road(S.smooth([[3450, 4840], [3500, 5500], [3450, 6300], [3520, 7000]], 30), { hw: 'residential', name: 'Shore Pine Lane' });
    road(S.smooth([[2520, 6900], [3000, 6950], [3500, 7050], [3700, 7300]], 30), { hw: 'residential', name: 'Bluff Road' }, true, false);
    road(S.smooth([[2520, 7550], [3000, 7650], [3400, 7800], [3500, 8045]], 30), { hw: 'residential', name: 'Haystack Lane' }, true, false);
    // inland: the logging road up the Spruce Hills to the north edge, the ridge spur, Elk Creek Road east, the coast range
    road(S.smooth([[4600, 2810], [5300, 2500], [5800, 2350], [6300, 2000], [6700, 1500], [7100, 1000], [7500, 500], [7650, -40]], 30), { hw: 'tertiary', name: 'Big Spruce Logging Road' }, false, false);
    road(S.smooth([[4600, 2450], [5100, 2300], [5400, 1700], [5600, 900], [5800, 400], [5900, -40]], 30), { hw: 'residential', name: 'Ridge Spur' }, true, false);
    road(S.smooth([[4600, 3300], [5500, 3380], [6500, 3300], [7400, 3500], [7980, 3420]], 30), { hw: 'tertiary', name: 'Elk Creek Road' }, false, false);
    road(S.smooth([[5800, 2350], [6000, 2900], [6200, 3330]], 30), { hw: 'residential', name: 'Stump Hollow Road' });
    road(S.smooth([[7100, 3420], [7200, 2600], [7500, 2100], [7980, 1900]], 30), { hw: 'residential', name: 'North Fork Road' }, true, false);
    road(S.smooth([[3000, 5000], [3600, 5150], [4300, 5400], [5000, 5600], [5600, 5700], [6400, 5800], [7000, 6100], [7500, 6500], [7980, 6700]], 30), { hw: 'tertiary', name: 'Coast Range Road' }, false, false);
    road(S.smooth([[5000, 5600], [5100, 6200], [5300, 6900], [5250, 7500], [5400, 8045]], 30), { hw: 'residential', name: 'Ranch Road' }, true, false);
    road(S.smooth([[3100, 6100], [3650, 6120], [4300, 6200], [5100, 6200]], 30), { hw: 'residential', name: 'Fernwood Road' }, false, true);
    road(S.smooth([[6400, 5800], [6500, 6600], [6700, 7400], [6800, 8045]], 30), { hw: 'residential', name: 'Elk Ridge Road' }, true, false);
    road(S.smooth([[5300, 6900], [6000, 7000], [6500, 6600]], 30), { hw: 'residential', name: 'Burnt Stump Lane' });
    road(S.smooth([[5100, 6200], [5800, 6300], [6450, 6200]], 30), { hw: 'residential', name: 'Hayfield Lane' });

    // ---- the buildings
    const R = lotRules({
        old: { w: [8, 12], d: [14, 20], setback: 0.5, gap: 0, infill: false, tags: (r) => ({ building: r < 0.65 ? 'commercial' : 'apartments', 'building:levels': r < 0.7 ? '2' : '3' }) },
        deco: { w: [14, 24], d: [12, 20], setback: 5, gap: 6, tags: (r) => ({ building: r < 0.45 ? 'hotel' : r < 0.75 ? 'house' : 'commercial', 'building:levels': r < 0.6 ? '2' : '1' }) },
        villas: { w: [10, 15], d: [10, 15], setback: 8, gap: 12, tags: (r) => ({ building: 'house', 'building:levels': r < 0.55 ? '2' : '1' }) },
        marina: { w: [9, 14], d: [9, 14], setback: 6, gap: 10, tags: (r) => ({ building: r < 0.7 ? 'house' : 'commercial', 'building:levels': '1' }) },
        port: { w: [24, 50], d: [18, 32], setback: 4, gap: 6, tags: (r) => ({ building: r < 0.7 ? 'warehouse' : 'industrial', 'building:levels': '1' }) },
        industry: { w: [30, 60], d: [24, 44], setback: 8, gap: 10, tags: (r) => ({ building: r < 0.6 ? 'industrial' : 'warehouse', 'building:levels': '1' }) },
        civic: { w: [20, 40], d: [18, 34], setback: 8, gap: 16 },
    });
    S.build(byDistrict(S, R, { skip: (d, x, z, r) => (d.kind === 'villas' && r < 0.3) || S.inPoly(x, z, field) }));

    // ---- named places (original names)
    const pick = (l, i) => l[i % l.length];
    S.poi(4600, 3900, { amenity: 'hospital', name: 'Cape Harbor Clinic', building: 'hospital' });
    S.poi(3000, 5900, { amenity: 'hospital', name: 'Seafoam Urgent Care', building: 'hospital' });
    S.poi(4350, 3300, { amenity: 'police', name: 'Sheriff\'s Office' });
    S.poi(2800, 5300, { amenity: 'police', name: 'Seafoam Sheriff Post' });
    spread(S, 6, ['old', 'deco'], 51, (i) => ({ amenity: 'cafe', name: pick(['Foghorn Coffee', 'The Drip Line', 'Low Tide Espresso', 'Breakwater Beans', 'Kelp and Kettle', 'Salt Spray Cafe'], i) }));
    spread(S, 8, ['old', 'deco', 'marina', 'port'], 52, (i) => ({ amenity: 'restaurant', cuisine: ['seafood', 'american', 'seafood', 'pizza'][i % 4], name: pick(['The Chowder Pot', 'Crab Shack', 'Tidewater Grill', 'Driftwood Pizza', 'Fish and Fog', 'The Salty Dog', 'Netshed Oyster Bar', 'Rock Cod Kitchen'], i) }));
    spread(S, 4, ['old', 'deco', 'port'], 53, (i) => ({ amenity: i % 2 ? 'bar' : 'pub', name: pick(['The Barnacle', 'Last Cast Tavern', 'The Bilge', 'Rip Current Taproom'], i) }));
    spread(S, 4, ['old', 'villas', 'industry', 'deco'], 54, (i) => ({ amenity: 'fuel', name: pick(['Cape Fuel', 'Seafoam Gas', 'Tidewater Fuel', 'Coast Range Gas'], i) }));
    spread(S, 2, ['old'], 55, (i) => ({ amenity: 'bank', name: pick(['Cape Harbor Savings', 'Fishermen\'s Credit Union'], i) }));
    spread(S, 10, ['old', 'deco', 'port', 'marina'], 56, (i) => ({ shop: pick(['outdoor', 'supermarket', 'hardware', 'sports', 'convenience', 'clothes', 'bakery', 'gift', 'pharmacy', 'convenience'], i), name: pick(['Cape Outfitters', 'Harbor Grocery', 'Marine Hardware', 'Swell Surf Shop', 'Fog Mart', 'Slicker and Wool', 'Sea Salt Bakery', 'Agate Gifts', 'Bayside Pharmacy', 'Bait and Tackle'], i) }));
    spread(S, 3, ['port', 'industry'], 57, (i) => ({ shop: 'car_repair', name: pick(['Bayfront Garage', 'Mill Road Repair', 'Salt Rust Auto'], i) }));
    for (const [x, z, n] of [[4200, 2900, 'The Harbor Hotel'], [2350, 5700, 'Breakers Lodge'], [2400, 4700, 'Rivermouth Inn']]) S.poi(x, z, { tourism: 'hotel', name: n });
    S.poi(3600, 4150, { amenity: 'marketplace', name: 'Rivermouth Fish Market' });
    S.poi(5950, 5250, { aeroway: 'aerodrome', name: 'Cape Harbor Airfield' });
    // spruce and shore pine in the yards and on the slopes
    for (let k = 0; k < 2600; k++) {
        const x = S.rnd(91, k) * W, z = S.rnd(92, k) * H, d = S.district(x, z);
        if (!d || S.isWater(x, z) || S.inPoly(x, z, field)) continue;
        if (d.kind === 'villas' || d.kind === 'marina' || (d.kind === 'civic' && S.rnd(93, k) < 0.4)) S.tree(x, z);
    }
}
