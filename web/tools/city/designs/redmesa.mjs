// Red Mesa's design for web/tools/city/synth.mjs (round 31, Content pack): an original high-desert town, not a copy of
// any real place. Metres in the area (x east, z south; 8 km a side). Coyote Wash, a dry arroyo with a thin thread of
// water, winds down from the north to the south-east; the Old Mesa Highway crosses the plain west to east and runs
// straight through the plaza town; the ground is a red plain a few metres above the wash, with flat-topped mesas and
// buttes rising steeply out of it (Red Mesa north-east of town, Owl Butte, Coyote Mesa, Sentinel Butte, the Three
// Sisters), the open pit of the closed Blue Vein copper mine in the north-west sunk into its own tailings, and Paloma
// Reservoir behind its dam in the north-east corner. Streets keep to the plain; the mesas carry no lots.
import { lotRules, byDistrict, rect, hill, spread } from './common.mjs';

export default function redmesa(S) {
    const { W, H } = S;
    // ---- the water: the wash (narrow) and the reservoir
    const wash = S.smooth([[1800, -60], [2050, 600], [2550, 1300], [3000, 2100], [3550, 2850], [4000, 3450], [4150, 4150], [4350, 4950], [4850, 5800], [5350, 6600], [5750, 7400], [6050, 8060]], 40);
    S.river(wash, 16, 'Coyote Wash');
    const lake = Array.from({ length: 28 }, (_, k) => { const a = k / 28 * Math.PI * 2; return [6850 + Math.cos(a) * 560 * (1 + 0.06 * Math.sin(3 * a)), 700 + Math.sin(a) * 430]; });
    S.water(lake, 'Paloma Reservoir');

    // ---- the ground: a plain rising gently from the wash; flat-topped mesas with steep sides; the mine pit in its tailings
    const BUTTES = [[5600, 2350, 720, 95, 1], [4300, 1100, 280, 65, 2], [650, 3450, 330, 70, 3], [3000, 6600, 260, 75, 4], [7250, 5350, 180, 60, 5], [7600, 5450, 150, 50, 6], [7450, 5700, 120, 45, 7]];
    const rOf = (b, x, z) => { const a = Math.atan2(z - b[1], x - b[0]); return b[2] * (1 + 0.12 * Math.sin(3 * a + b[4]) + 0.06 * Math.sin(7 * a + 2 * b[4])); };
    const butteH = (x, z) => {
        let h = 0;
        for (const b of BUTTES) {
            const d = Math.hypot(x - b[0], z - b[1]); if (d > b[2] * 1.2) continue;
            const t = d / rOf(b, x, z); if (t >= 1) continue;
            const u = t <= 0.62 ? 1 : (1 - t) / 0.38;
            h = Math.max(h, b[3] * u * u * (3 - 2 * u));
        }
        return h;
    };
    const nearButte = (x, z, pad) => BUTTES.some((b) => Math.hypot(x - b[0], z - b[1]) < rOf(b, x, z) + pad);
    const PIT = [1300, 1850, 430];
    const tailings = hill(1300, 1850, 950, 20);
    const swells = [hill(1500, 6800, 1400, 8), hill(6500, 5600, 1200, 6), hill(7200, 2600, 1100, 14), hill(500, 1200, 1300, 10)];
    const ground = (x, z) => {
        const d = S.shoreDist(x, z);
        let h = d < 30 ? 1 + d * 0.2 : 7 + Math.min(d - 30, 2500) * 0.005;
        for (const f of swells) h += f(x, z);
        h += tailings(x, z);
        const pd = Math.hypot(x - PIT[0], z - PIT[1]);
        if (pd < PIT[2]) { const t = Math.max(0, (pd - PIT[2] * 0.4) / (PIT[2] * 0.6)), s = t * t * (3 - 2 * t); h = 2 + (h - 2) * s; }
        return h + butteH(x, z);
    };
    S.heights(ground);
    const steep = (x, z) => Math.max(Math.abs(ground(x + 8, z) - ground(x - 8, z)), Math.abs(ground(x, z + 8) - ground(x, z - 8))) / 16;

    // ---- land
    S.zone(rect(3272, 3532, 3548, 3688), { leisure: 'park', name: 'The Plaza' });
    S.zone(rect(2872, 3262, 2948, 3328), { landuse: 'cemetery', name: 'Boot Hill' });
    S.zone(rect(4970, 4950, 5250, 5320), { leisure: 'park', name: 'Red Mesa Fairground' });
    S.zone(rect(5900, 6250, 6800, 6400), { landuse: 'grass', name: 'Red Mesa Airstrip' });
    S.zone(rect(2050, 1250, 2450, 1700), { landuse: 'industrial', name: 'Blue Vein Mill Yard', builtOk: true });

    // ---- streets
    const xAt = (line, z) => { for (let k = 0; k + 1 < line.length; k++) { const [ax, az] = line[k], [bx, bz] = line[k + 1]; if ((az - z) * (bz - z) <= 0 && az !== bz) return ax + (bx - ax) * (z - az) / (bz - az); } return null; };
    // the Old Mesa Highway: curving across the plain, dead straight through town (z 4150)
    const hwy = [...S.smooth([[-40, 4250], [1500, 4250], [2300, 4180], [2700, 4150]], 40), ...S.smooth([[3900, 4150], [4300, 4170], [5000, 4200], [5800, 4200], [6800, 4150], [8040, 4100]], 40)];
    S.road(hwy, { hw: 'primary', name: 'Old Mesa Highway', span: 60 });
    // the roads along both banks of the wash (west bank: not through the old town's grid)
    const westBank = S.offsetLine(wash, 140), eastBank = S.offsetLine(wash, -150);
    const wb1 = westBank.filter(([x, z]) => z > 500 && z < 3150), wb2 = westBank.filter(([x, z]) => z > 4700 && z < 7700);
    S.road(wb1, { hw: 'residential', name: 'Arroyo Road' });
    S.road(wb2, { hw: 'residential', name: 'Arroyo Road' });
    S.road(eastBank.filter(([x, z]) => z < 7850), { hw: 'tertiary', name: 'Wash Road' });
    // low bridges: cross roads from bank to bank
    const CROSS = ['Ocotillo', 'Yucca', 'Cholla', 'Agave', 'Paloverde', 'Creosote'];
    [1000, 1800, 2500, 5300, 6700, 7550].forEach((Z, n) => {
        let k = 1; while (k + 2 < wash.length && wash[k][1] < Z) k++;
        const [x, z] = wash[k], a = wash[k - 1], b = wash[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
        S.road(Array.from({ length: 35 }, (_, q) => { const t = -175 + q * 10; return [x + nx * t, z + nz * t]; }), { hw: 'tertiary', name: `${CROSS[n]} Crossing`, span: 60 });
    });
    // the plaza town: a grid of adobe streets round the plaza; the highway is its main street; the depot yard to the south
    const town = [[2845, 3245], [3765, 3245], [3765, 4700], [3150, 4700], [3150, 4200], [2845, 4200]];
    const AVES = ['Alamo', 'Mission', 'Plaza', 'Cerro', 'Padre', 'Placita', 'Kiva', 'Adobe', 'Socorro', 'Tejas'];
    const STS = ['Canyon', 'Sage', 'Piñon', 'North Plaza', 'Plaza', 'South Plaza', 'Church', 'Copper', 'Ore', 'Cattle', 'Old Mesa Highway', 'Depot', 'Rail', 'Siding', 'Freight', 'Yard'];
    S.grid({ x0: 2860, z0: 3250, dx: 100, dz: 90, inside: town, exclude: [rect(3272, 3532, 3548, 3688), rect(2800, 4147, 3800, 4153), rect(3360, 4520, 3740, 4710), rect(2872, 3262, 2948, 3328)], bridge: false,
        ns: (i) => ({ hw: i % 3 === 0 ? 'tertiary' : 'residential', name: `${AVES[((i % 10) + 10) % 10]} Street` }),
        ew: (j) => ({ hw: j === 4 ? 'secondary' : 'residential', name: `${STS[((j % 16) + 16) % 16]} ${j === 4 ? 'Street' : 'Avenue'}` }) });
    // Red Mesa Road: from the town over the wash and east under the mesa to the ridge
    S.road([[3760, 3430], [4400, 3450], [5500, 3450], [6800, 3450], [7500, 3400], [8040, 3350]], { hw: 'secondary', name: 'Red Mesa Road', span: 60 });
    // the strip and Mesa View: streets crossing the highway, two either side of it
    const eastStart = (z) => (xAt(eastBank, z) ?? 4300) - 25;
    for (const [z, n] of [[3650, 'Sunset Lane'], [3850, 'Mesa View Drive'], [4400, 'Motor Court Road'], [4600, 'Rodeo Road']]) S.road([[eastStart(z), z], [6800, z]], { hw: 'residential', name: n });
    const NS = ['Cactus', 'Route', 'Saddle', 'Bronco', 'Lariat', 'Spur', 'Mustang', 'Wagon', 'Stage'];
    for (let i = 0, X = 4700; X <= 6700; X += 250, i++) S.road([[X, 3450], [X, i === 1 ? 5400 : 4600]], { hw: i === 1 ? 'tertiary' : 'residential', name: `${NS[i]} Street` });
    // the pit town: company streets on the rim of the pit, the mine road down from the highway and on to the mine head
    S.grid({ x0: 1450, z0: 2350, dx: 110, dz: 100, inside: rect(1440, 2340, 2120, 2960), bridge: false,
        ns: (i) => ({ hw: 'residential', name: `${['Azurite', 'Malachite', 'Chalco', 'Cuprite', 'Bornite', 'Tenor', 'Covel'][((i % 7) + 7) % 7]} Street` }),
        ew: (j) => ({ hw: 'residential', name: `${['A', 'B', 'C', 'D', 'E', 'F', 'G'][((j % 7) + 7) % 7]} Row` }) });
    S.road([[1780, 4300], [1780, 2960]], { hw: 'tertiary', name: 'Mine Road' });
    S.road(S.smooth([[1890, 2340], [1950, 2050], [2000, 1700], [2000, 1200], [1600, 500], [1250, -40]], 30), { hw: 'tertiary', name: 'Mine Road' });
    S.road(S.smooth([[-40, 2700], [800, 2680], [1450, 2650]], 40), { hw: 'residential', name: 'Pit Road' });
    S.road([[1780, 3610], [2845, 3610]], { hw: 'residential', name: 'Juniper Lane' });
    S.road([[2000, 1450], [2560, 1450]], { hw: 'residential', name: 'Mill Lane' });
    // north: Owl Butte Road out of town over the wash to the flats
    S.road(S.smooth([[3560, 3250], [3600, 2850], [3750, 2400], [4000, 1700], [3800, 900], [3650, -40]], 30), { hw: 'tertiary', name: 'Owl Butte Road', span: 60 });
    // the reservoir: up from the highway past the radio ridge, over the dam and out to the north
    const res = [...S.smooth([[7500, 4110], [7550, 3300], [7600, 2400], [7500, 1600], [7300, 1175]], 40), ...S.smooth([[6400, 1175], [6180, 950], [6100, 500], [6150, -40]], 40)];
    S.road(res, { hw: 'tertiary', name: 'Reservoir Road' });
    S.road([[7560, 2500], [7720, 2500]], { hw: 'residential', name: 'Mast Lane' });
    // the ranch country to the south
    S.road(S.smooth([[-40, 6000], [2200, 6000], [4000, 6050], [6000, 6050], [8040, 6100]], 60), { hw: 'secondary', name: 'Ranch Road', span: 60 });
    S.road(S.smooth([[-40, 7200], [2600, 7200], [5000, 7250], [8040, 7300]], 60), { hw: 'tertiary', name: 'Mesquite Road', span: 60 });
    S.road([[2200, 4150], [2250, 8040]], { hw: 'tertiary', name: 'Sentinel Road' });
    S.road([[6900, 4100], [6900, 8040]], { hw: 'tertiary', name: 'Airstrip Road' });
    S.road([[2230, 5300], [600, 5300]], { hw: 'residential', name: 'Coyote Lane' });
    S.road([[2250, 6700], [800, 6700]], { hw: 'residential', name: 'Windmill Lane' });
    S.road([[6880, 6800], [7900, 6800]], { hw: 'residential', name: 'Cattle Pen Lane' });
    S.road([[6920, 6180], [6200, 6180]], { hw: 'residential', name: 'Hangar Road' });
    S.road([[2215, 4800], [500, 4800]], { hw: 'residential', name: 'Trading Post Road' });
    S.road([[6880, 4900], [8040, 4900]], { hw: 'residential', name: 'Three Sisters Road' });

    // ---- the buildings
    const R = lotRules({
        old: { w: [9, 14], d: [12, 18], setback: 0.5, gap: 1, infill: false, tags: (r) => ({ building: r < 0.6 ? 'commercial' : 'house', 'building:levels': r < 0.8 ? '1' : '2' }) },
        midtown: { w: [18, 34], d: [16, 26], setback: 14, gap: 10, infill: false, tags: (r) => ({ building: r < 0.35 ? 'hotel' : 'commercial', 'building:levels': r < 0.7 ? '1' : '2' }) },
        blocks: { w: [9, 12], d: [10, 13], setback: 5, gap: 6, infill: false, tags: () => ({ building: 'house', 'building:levels': '1' }) },
        villas: { w: [12, 18], d: [10, 15], setback: 10, gap: 22, tags: (r) => ({ building: 'house', 'building:levels': r < 0.85 ? '1' : '2' }) },
        marina: { w: [9, 13], d: [9, 13], setback: 10, gap: 30, tags: () => ({ building: 'house', 'building:levels': '1' }) },
        foundry: { w: [20, 40], d: [16, 30], setback: 4, gap: 6, infill: false, tags: (r) => ({ building: r < 0.7 ? 'warehouse' : 'commercial', 'building:levels': '1' }) },
        industry: { w: [30, 60], d: [20, 40], setback: 10, gap: 14, tags: (r) => ({ building: r < 0.6 ? 'industrial' : 'warehouse', 'building:levels': '1' }) },
        civic: { w: [20, 36], d: [18, 30], setback: 10, gap: 20 },
    });
    const SPARSE = new Set(['Coyote Ranches', 'Sentinel Ranches', 'Mesquite Flats', 'East Highway', 'West Highway', 'North Wash', 'Radio Ridge']);
    S.build(byDistrict(S, R, { skip: (d, x, z, r) => (SPARSE.has(d.name) && r < 0.55) || nearButte(x, z, 40) || Math.hypot(x - PIT[0], z - PIT[1]) < PIT[2] + 40 || steep(x, z) > 0.12 }));

    // ---- named places (original names)
    const pick = (l, i) => l[i % l.length];
    S.poi(3100, 3920, { amenity: 'hospital', name: 'Red Mesa Community Hospital', building: 'hospital' });
    S.poi(3600, 3740, { amenity: 'police', name: 'County Sheriff Substation' });
    S.poi(5900, 4300, { amenity: 'police', name: 'Highway Patrol Post' });
    spread(S, 5, ['old', 'midtown'], 41, (i) => ({ amenity: 'cafe', name: pick(['Caliche Coffee', 'The Thirsty Burro', 'Monsoon Cafe', 'Two Mesas Espresso', 'Prickly Pear Cafe'], i) }));
    spread(S, 6, ['old', 'midtown', 'blocks'], 42, (i) => ({ amenity: 'restaurant', cuisine: ['mexican', 'steak_house', 'american', 'pizza'][i % 4], name: pick(['La Placita Cocina', 'Branding Iron Steaks', 'The Copper Kettle', 'Mesa Pizza', 'Green Chile Shack', 'Frybread and More'], i) }));
    spread(S, 4, ['old', 'midtown', 'blocks'], 43, (i) => ({ amenity: i % 2 ? 'bar' : 'pub', name: pick(['The Dusty Spur', 'Tailings Saloon', 'Last Water Bar', 'Rattler Lounge'], i) }));
    spread(S, 4, ['midtown', 'villas', 'foundry'], 44, (i) => ({ amenity: 'fuel', name: pick(['Mesa Fuel', 'Last Gas for 60 Miles', 'Wash Road Fuel', 'Red Rock Gas'], i) }));
    spread(S, 2, ['old'], 45, (i) => ({ amenity: 'bank', name: pick(['Red Mesa Cattlemens Bank', 'First Copper Savings'], i) }));
    spread(S, 10, ['old', 'midtown', 'blocks', 'foundry'], 46, (i) => ({ shop: pick(['supermarket', 'hardware', 'outdoor', 'convenience', 'clothes', 'gift', 'pharmacy', 'convenience', 'farm', 'bakery'], i), name: pick(['Mesa Mercantile', 'Wash Road Hardware', 'High Desert Outfitters', 'Pit Stop Market', 'Western Wear', 'Turquoise Trading Post', 'Plaza Drug', 'Corner Market', 'Tafoya Feed and Seed', 'Sopaipilla Bakery'], i) }));
    spread(S, 3, ['foundry', 'industry', 'midtown'], 47, (i) => ({ shop: 'car_repair', name: pick(['Rattletrap Garage', 'Depot Auto', 'Blue Vein Truck Repair'], i) }));
    for (const [x, z, n] of [[5000, 4100, 'El Rancho Motor Inn'], [6400, 4290, 'Kachina Court'], [3300, 4060, 'The Plaza Hotel']]) S.poi(x, z, { tourism: 'hotel', name: n });
    S.poi(3600, 3960, { amenity: 'cinema', name: 'The Rialto' });
    // yard trees (the biome makes them cactus, palms and cottonwoods)
    for (let k = 0; k < 1800; k++) {
        const x = S.rnd(91, k) * W, z = S.rnd(92, k) * H, d = S.district(x, z);
        if (!d || S.isWater(x, z) || nearButte(x, z, 20) || Math.hypot(x - PIT[0], z - PIT[1]) < PIT[2]) continue;
        if (d.kind === 'villas' || d.kind === 'blocks' || (d.kind === 'old' && S.rnd(93, k) < 0.3)) S.tree(x, z);
    }
}
