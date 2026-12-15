// Pine Crest's design for web/tools/city/synth.mjs (round 31, Content pack): an original mountain valley, not a copy of
// any real place. Metres in the area (x east, z south; 8 km a side). Clearwater Creek winds down the valley from the
// north-west to the south-east; the ground rises gently from it for 700 m and then steeply into the mountains (heights
// by the distance to the nearest water, so the side valley of Silver Lake is low too); the old town on the flats with
// its grid and two bridges, Route 24 along the south bank and River Road along the north, cabins on contour roads either
// side (each keeps to one height, so they are gentle), cross roads every 700 m with their bridges, the Eagle Pass road
// switchbacking up to the lookout, the ski village under Crest Peak, the lake road to the dam, the mill and the airstrip.
import { lotRules, byDistrict, rect, hill, spread } from './common.mjs';

export default function pinecrest(S) {
    const { W, H } = S;
    // ---- the water: the creek, Silver Lake in its side valley and the creek from its dam
    const creek = [[-60, 1400], [500, 1550], [900, 1800], [1500, 2300], [2000, 2700], [2500, 3000], [3000, 3300], [3600, 3500], [4200, 3700], [4800, 3950], [5400, 4300], [6000, 4750], [6500, 5300], [6900, 5850], [7300, 6400], [7700, 6900], [8060, 7300]];
    const river = S.smooth(creek, 40);
    S.river(river, 34, 'Clearwater Creek');
    const lake = [[5450, 1750], [5900, 1520], [6400, 1480], [6950, 1700], [7150, 2150], [6900, 2480], [6450, 2560], [6150, 2560], [5750, 2420], [5400, 2150]];
    S.water(lake, 'Silver Lake');
    const silver = S.smooth([[6300, 2640], [6250, 3050], [6100, 3500], [5900, 3950], [5650, 4330]], 40);
    S.river(silver, 20, 'Silver Creek');
    // ---- the ground: low by the water, rising gently for 700 m, then steeply; the peaks on top
    const peaks = [hill(1800, 5900, 1900, 420), hill(3800, 300, 1500, 110), hill(7500, 3500, 1300, 260), hill(4600, 7700, 1700, 260), hill(600, 3900, 1300, 160), hill(8000, 900, 1500, 220), hill(2300, 600, 1300, 180)];
    // the valleys the roads out of the region follow (to the forests round it): low ground along each, so their grades stay gentle
    const passes = [S.smooth([[6900, 1400], [7300, 900], [7600, 400], [7700, -300]], 40), S.smooth([[7000, 5450], [7600, 5300], [8300, 5300]], 40), S.smooth([[6150, 4950], [6100, 6200], [5900, 7000], [6000, 8300]], 40), S.smooth([[3700, 790], [3850, 450], [3800, -300]], 40), S.smooth([[1300, 2200], [500, 1800], [0, 1650], [-300, 1620]], 40)];
    const segD = (x, z, l) => { let b = 1e9; for (let k = 0; k + 1 < l.length; k++) { const [ax, az] = l[k], [bx, bz] = l[k + 1], vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L2)); b = Math.min(b, Math.hypot(x - ax - vx * t, z - az - vz * t)); } return b; };
    S.heights((x, z) => {
        let d = S.shoreDist(x, z);
        for (const l of passes) d = Math.min(d, 260 + segD(x, z, l) * 0.8);
        let h = d < 40 ? d * 0.15 : d < 700 ? 6 + (d - 40) * 0.05 : 39 + (d - 700) * 0.12;
        // (the peaks fade out towards the area's edges, so the forests round the region meet gentle ground and keep their roads)
        const fade = Math.min(1, Math.min(x, z, W - x, H - z) / 1100);
        for (const f of peaks) h += f(x, z) * Math.min(1, Math.max(0, d - 300) / 500) * fade;
        return Math.min(600, h);
    });
    // ---- land: the forests on the mountainsides (no lots there), the ski runs, the meadows
    S.zone([[0, 0], [2600, 0], [2900, 900], [2100, 1500], [900, 1200], [0, 900]], { landuse: 'forest', name: 'Headwaters Forest' });
    S.zone([[4300, 0], [8000, 0], [8000, 1200], [7200, 1300], [5400, 1300], [4500, 900]], { landuse: 'forest', name: 'Eagle Ridge Forest' });
    S.zone([[0, 4400], [1200, 4300], [1600, 5000], [2600, 5300], [3600, 6000], [4200, 7000], [3800, 8000], [0, 8000]], { landuse: 'forest', name: 'Crest Peak Forest' });
    S.zone([[7500, 2600], [8000, 2600], [8000, 4600], [7400, 4300], [7300, 3300]], { landuse: 'forest', name: 'Silver Ridge Forest' });
    S.zone([[1950, 4250], [2350, 4150], [2000, 5300], [1600, 5250]], { landuse: 'grass', name: 'Crest Peak Ski Runs' });
    S.zone([[2450, 4250], [2800, 4300], [2350, 5400], [2050, 5350]], { landuse: 'grass', name: 'Lower Bowl Runs' });
    S.zone(rect(4700, 4450, 5200, 4900), { leisure: 'park', name: 'Fairgrounds Park' });
    S.zone(rect(7150, 5050, 7950, 5230), { landuse: 'grass', name: 'Pine Crest Airstrip' });
    S.zone(rect(3500, 3180, 3700, 3320), { leisure: 'park', name: 'Silver Square' });
    S.zone(rect(5700, 4800, 6300, 5150), { landuse: 'industrial', name: 'Clearwater Mill Yard', builtOk: true });

    // ---- streets
    const rt24 = S.offsetLine(river, 150), riverRd = S.offsetLine(river, -170);
    S.road(rt24, { hw: 'primary', name: 'Route 24', span: 60 });
    S.road(riverRd.filter(([x]) => x < 7600), { hw: 'secondary', name: 'River Road', span: 60 });
    // the contour roads: one height each, cabins along both sides
    const south = S.offsetLine(river, 440).filter(([x, z]) => x > 300 && x < 7700 && !S.inPoly(x, z, rect(4700, 4450, 5200, 4900))), north = S.offsetLine(river, -460).filter(([x, z]) => x > 200 && x < 5300);
    S.road(south, { hw: 'residential', name: 'Timberline Drive' });
    S.road(north, { hw: 'residential', name: 'Aspen Ridge Road' });
    S.road(S.offsetLine(river, 760).filter(([x]) => x > 900 && x < 3000), { hw: 'residential', name: 'High Timber Lane' });
    S.road(S.offsetLine(river, -780).filter(([x]) => x > 2400 && x < 4600), { hw: 'residential', name: 'Upper Aspen Road' });
    // the cross roads: every 700 m along the creek, from the north contour road to the south one, over the creek
    const NAMES = ['Gold', 'Silver', 'Copper', 'Ore', 'Miner', 'Assay', 'Claim', 'Nugget', 'Lode', 'Placer', 'Sluice'];
    for (let X = 700, n = 0; X <= 7300; X += 650, n++) {
        let k = 1; while (k + 2 < river.length && river[k][0] < X) k++;
        const [x, z] = river[k], a = river[k - 1], b = river[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
        if (x > 2950 && x < 4550) continue;      // (the old town has its own grid and bridges)
        const far = x > 5200 ? 180 : 460, near = x > 7650 ? 150 : 440;
        S.road([[x - nx * far, z - nz * far], [x, z], [x + nx * near, z + nz * near]], { hw: 'tertiary', name: `${NAMES[n % NAMES.length]} Street`, span: 60 });
    }
    // the old town: a small grid on the flats, its two bridges over the creek
    const town = [[2900, 2950], [3500, 2980], [4300, 3300], [4600, 3700], [4500, 4150], [3900, 4000], [3200, 3800], [2850, 3500]];
    const band = [...S.offsetLine(river, -40), ...S.offsetLine(river, 40).reverse()];
    S.grid({ x0: 2900, z0: 2950, dx: 95, dz: 85, inside: town, exclude: [band, rect(3500, 3180, 3700, 3320)], bridge: false,
        ns: (i) => ({ hw: i % 3 === 0 ? 'tertiary' : 'residential', name: `${['Ute', 'Pitkin', 'Teller', 'Ouray', 'Gunnison', 'Hinsdale', 'Mineral', 'Lake', 'Chaffee', 'Saguache', 'Custer', 'Fremont', 'Park', 'Summit', 'Eagle', 'Routt', 'Grand'][((i % 17) + 17) % 17]} Avenue` }),
        ew: (j) => ({ hw: j === 3 ? 'secondary' : 'residential', name: j === 3 ? 'Main Street' : `${['First', 'Second', 'Third', 'Main', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth', 'Thirteenth', 'Fourteenth'][((j % 15) + 15) % 15]} Street` }) });
    S.road([[3420, 3150], [3460, 3650]], { hw: 'secondary', name: 'Bridge Street', span: 60 });
    S.road([[3990, 3420], [4040, 3900]], { hw: 'tertiary', name: 'Mill Street', span: 60 });
    // Eagle Pass: up from River Road in switchbacks to the lookout on the ridge
    S.road(S.smooth([[3300, 3000], [3250, 2700], [3900, 2450], [3950, 2250], [3050, 1950], [3000, 1750], [3950, 1450], [4000, 1250], [3200, 1050], [3250, 880], [3700, 790]], 25), { hw: 'tertiary', name: 'Eagle Pass Road' });
    // the ski village: up from Timberline Drive to the lodge and round the lift
    S.road(S.smooth([[2650, 3560], [2620, 3780], [2560, 3980], [2400, 4120], [2250, 4040], [2300, 3820], [2500, 3700]], 25), { hw: 'tertiary', name: 'Ski Hill Road' });
    // the lake: up Silver Creek to the dam, over its top and round the north shore
    S.road(S.offsetLine(silver, 90), { hw: 'tertiary', name: 'Dam Road', span: 40 });
    S.road(S.smooth([[6420, 2710], [6200, 2700], [5650, 2600], [5250, 2350], [5150, 1900], [5450, 1450], [6100, 1300], [6900, 1400], [7350, 1900], [7300, 2500], [6950, 2750], [6420, 2710]], 40), { hw: 'residential', name: 'Lakeshore Loop' });
    // the old mine road and the head of the valley
    S.road(S.smooth([[1550, 2550], [1350, 2700], [1180, 2620], [1000, 2350], [700, 2100], [400, 1950]], 25), { hw: 'residential', name: 'Glory Gulch Road' });
    // the hot springs lane and the airstrip road
    S.road(S.smooth([[4700, 3700], [4900, 3400], [5200, 3250], [5500, 3300]], 25), { hw: 'residential', name: 'Springs Lane' });
    S.road(S.smooth([[6750, 5650], [7000, 5450], [7200, 5300], [7900, 5300], [8040, 5300]], 30), { hw: 'tertiary', name: 'Airstrip Road' });
    // out of the valley to the forests round it (the belt's own roads join these at the area's edge)
    S.road(S.smooth([[3700, 790], [3850, 450], [3800, -40]], 30), { hw: 'residential', name: 'Ridge Road' });
    S.road(S.smooth([[6150, 4950], [6100, 6200], [5900, 7000], [6000, 8040]], 30), { hw: 'residential', name: 'Forest Service Road' });
    S.road(S.smooth([[6900, 1400], [7300, 900], [7600, 400], [7700, -40]], 30), { hw: 'residential', name: 'North Fork Road' });
    S.road(S.smooth([[6800, 6100], [7300, 6000], [7800, 5800]], 30), { hw: 'residential', name: 'Elk Meadow Lane' });

    // ---- the buildings
    const R = lotRules({
        old: { w: [8, 12], d: [14, 20], setback: 0.5, gap: 0, infill: false, tags: (r) => ({ building: r < 0.65 ? 'commercial' : 'apartments', 'building:levels': r < 0.75 ? '2' : '3' }) },
        midtown: { w: [16, 30], d: [16, 26], setback: 4, gap: 4, infill: false, tags: (r) => ({ building: r < 0.5 ? 'hotel' : r < 0.8 ? 'apartments' : 'commercial', 'building:levels': String(2 + Math.floor(r * 3)) }) },
        blocks: { w: [14, 22], d: [14, 20], setback: 5, gap: 4, tags: (r) => ({ building: 'apartments', 'building:levels': r < 0.6 ? '3' : '2' }) },
        villas: { w: [10, 15], d: [10, 15], setback: 8, gap: 14, tags: (r) => ({ building: 'house', 'building:levels': r < 0.55 ? '2' : '1' }) },
        marina: { w: [9, 13], d: [9, 13], setback: 8, gap: 18, tags: () => ({ building: 'house', 'building:levels': '1' }) },
        foundry: { w: [20, 40], d: [18, 34], setback: 3, gap: 3, infill: false },
        industry: { w: [30, 70], d: [24, 50], setback: 8, gap: 10, tags: (r) => ({ building: r < 0.6 ? 'industrial' : 'warehouse', 'building:levels': '1' }) },
    });
    S.build(byDistrict(S, R, { skip: (d, x, z, r) => (d.kind === 'villas' && r < 0.25) || S.shoreDist(x, z) > 1500 }));

    // ---- named places (original names)
    const pick = (l, i) => l[i % l.length];
    S.poi(3700, 3700, { amenity: 'hospital', name: 'Pine Crest Medical Center', building: 'hospital' });
    S.poi(3550, 3420, { amenity: 'police', name: 'Marshal\'s Office' });
    S.poi(2500, 3850, { amenity: 'police', name: 'Ski Patrol and Marshal Post' });
    spread(S, 6, ['old', 'midtown'], 31, (i) => ({ amenity: 'cafe', name: pick(['Powder Day Coffee', 'Ore Cart Espresso', 'The Thawing Cup', 'Lift Line Cafe', 'Assay Office Coffee', 'Bluebird Beans'], i) }));
    spread(S, 6, ['old', 'midtown', 'blocks'], 32, (i) => ({ amenity: 'restaurant', cuisine: ['steak_house', 'pizza', 'mexican', 'american'][i % 4], name: pick(['Silver Spur Steakhouse', 'Tailings Pizza', 'Cantina del Pico', 'Miners Kitchen', 'Elk Horn Grill', 'Trout and Trestle'], i) }));
    spread(S, 4, ['old', 'midtown'], 33, (i) => ({ amenity: i % 2 ? 'bar' : 'pub', name: pick(['The Rusty Pick Saloon', 'Apres Bar', 'The Last Chair', 'Gold Dust Tavern'], i) }));
    spread(S, 4, ['old', 'foundry', 'villas', 'industry'], 34, (i) => ({ amenity: 'fuel', name: pick(['Crest Fuel', 'Pass Gas and Go', 'Valley Petrol', 'High Country Fuel'], i) }));
    spread(S, 2, ['old'], 35, (i) => ({ amenity: 'bank', name: pick(['Pine Crest Savings and Loan', 'First Silver Bank'], i) }));
    spread(S, 10, ['old', 'midtown', 'blocks', 'foundry'], 36, (i) => ({ shop: pick(['outdoor', 'supermarket', 'hardware', 'sports', 'convenience', 'clothes', 'bakery', 'gift', 'pharmacy', 'convenience'], i), name: pick(['Summit Outfitters', 'Valley Grocery', 'Pine Crest Hardware', 'Edge Ski and Board', 'Night Owl Market', 'Flannel and Down', 'Sourdough Bakery', 'Nugget Gifts', 'Crest Pharmacy', 'Corner Store'], i) }));
    spread(S, 3, ['foundry', 'industry'], 37, (i) => ({ shop: 'car_repair', name: pick(['Chains and Tires', 'Pass Garage', 'Mill Flats Repair'], i) }));
    for (const [x, z, n] of [[2600, 3800, 'Crest Peak Inn'], [3700, 3550, 'The Silver King Hotel'], [2300, 3950, 'Powder House Lodge']]) S.poi(x, z, { tourism: 'hotel', name: n });
    S.poi(4900, 4400, { amenity: 'school', name: 'Pine Crest School' });
    S.poi(3900, 3500, { amenity: 'cinema', name: 'The Bijou' });
    // pines in the yards and on the slopes
    for (let k = 0; k < 2600; k++) {
        const x = S.rnd(81, k) * W, z = S.rnd(82, k) * H, d = S.district(x, z);
        if (!d || S.isWater(x, z)) continue;
        if (d.kind === 'villas' || d.kind === 'marina' || (d.kind === 'civic' && S.rnd(83, k) < 0.4)) S.tree(x, z);
    }
}
