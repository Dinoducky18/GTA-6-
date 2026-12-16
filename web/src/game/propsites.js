// Where the homes and businesses for sale stand (property.js sells and runs them).
// Everything is chosen by rule from the plan of the land, the way actsites.js chooses the
// things to do: the kind of district, the buildings that stand in it (the records of
// world/lots.js, built for the few chunks that are looked at and thrown away again), the
// places of world/districts/ (the diner, the motel, the sawmill, the boat house ...), the
// taxi ranks, the moorings and the aprons of the airfields, and the bars, clubs, gyms,
// bowling alleys, arcades and cinemas of actsites.js (the bar that is for sale is one of
// the bars you can drink in). Nothing names a coordinate; the same seed gives the same
// places and the same ids, which the saved games keep. Plain data, no meshes: node.js
// runs it (web/test/districts.mjs style; web/test/property.mjs --plan 1).
//
//   planProperty(plan, content, { existing, sites }) -> [site]
//
//   site  { id, type: 'home' | 'biz', kind, name, label, x, z, yaw (the sign faces the
//           road), kx, kz, kyaw (the kerb beside it: where a car stands), out: [x, z]
//           (from the road towards the lot), county, district, price, building (the id
//           of the building it belongs to, or -1), bx, bz,
//           homes: slots (cars the garage holds); businesses: income (a game day, before
//           upgrades), act (the id of the actsites place it is, or -1), vehicle ('car',
//           'boat', 'plane': what its job is done in) }
//
// Ids are 'h:<district>:<n>' and 'b:<kind>'.

import { DISTRICTS, ROAD, ROAD_BY_ID } from '../world/plan.js';
import { MIAMI_D0 } from '../world/miami/consts.js';
import { CITY, CITYMAP } from '../core/city.js';
import { classify, partStoreys } from '../world/interiors/layout.js';
import { HOME_USD, BIZ_USD, F, tidy } from './prices.js';

const R = ROAD;
const CHUNK = 200;
// street furniture a board must not stand in (lots.js PROP: bench, bus shelter, billboard, phone box);
// the bins and cones are not counted: they are small, and not the same in every build of a chunk
const BIG = { 1: true, 4: true, 12: true, 13: true };

// Homes by kind of district: [label, cars in the garage, price, the class of building
// wanted, how the building is chosen among those found ('tall', 'big', 'small' or any)].
// A second district of the same kind gets the next entry of its list (a kind with more
// districts than entries has homes in the first ones only).
const HOMES = {
    downtown: [['Penthouse', 6, 650000, 'flats', 'tall']],
    towers: [['High-rise flat', 4, 320000, 'flats', 'tall']],
    midtown: [['Flat', 3, 140000, 'flats', ''], ['Flat', 3, 120000, 'flats', '']],
    deco: [['Beach flat', 3, 210000, 'flats', '']],
    beach: [['Studio', 2, 85000, 'flats', 'small']],
    old: [['Old town flat', 2, 60000, 'flats', '']],
    blocks: [['Room', 2, 9000, 'flats', 'small'], ['Small flat', 2, 28000, 'flats', '']],
    docks: [['Loft', 3, 95000, 'flats', '']],
    industry: [['Room over a workshop', 2, 6000, 'any', 'small']],
    foundry: [['Foundry loft', 3, 45000, 'any', '']],
    villas: [['Villa', 6, 480000, 'house', 'big']],
    marina: [['Waterside villa', 5, 390000, 'house', 'big']],
    suburb: [['House', 3, 110000, 'house', ''], ['Bungalow', 2, 75000, 'house', 'small'], ['Family house', 4, 180000, 'house', 'big'], ['Shore house', 4, 240000, 'house', 'big'], ['House', 3, 130000, 'house', ''], ['Large house', 5, 290000, 'house', 'big']],
    village: [['Cottage', 2, 55000, 'house', 'small']],
    town: [['Town house', 2, 48000, 'house', '']],
    farm: [['Farmhouse', 4, 90000, 'house', 'big'], ['Lake house', 3, 150000, 'house', ''], ['Farmhouse', 3, 70000, 'house', '']],
    forest: [['Cabin', 2, 22000, 'cabin', '']],
    woods: [['Cabin', 2, 18000, 'cabin', ''], ['Hunting cabin', 2, 14000, 'cabin', 'small']],
};

// Businesses: price, income a game day before upgrades, the vehicle its job is done in,
// what one is called on the map. Cheapest first; the table is in the README.
export const BIZ = {
    carwash: { price: 12000, income: 1200, vehicle: 'car', label: 'Car wash' },
    store: { price: 15000, income: 1400, vehicle: 'car', label: 'General store' },
    diner: { price: 20000, income: 1750, vehicle: 'car', label: 'Diner' },
    campsite: { price: 24000, income: 2000, vehicle: 'car', label: 'Campsite' },
    boathouse: { price: 30000, income: 2300, vehicle: 'boat', label: 'Boat hire' },
    taxi: { price: 38000, income: 2800, vehicle: 'car', label: 'Taxi firm' },
    bar: { price: 45000, income: 3100, vehicle: 'car', label: 'Bar' },
    petrol: { price: 55000, income: 3600, vehicle: 'car', label: 'Petrol station' },
    bodyshop: { price: 65000, income: 4000, vehicle: 'car', label: 'Body shop' },
    scrapyard: { price: 72000, income: 4200, vehicle: 'car', label: 'Scrapyard' },
    arcade: { price: 80000, income: 4500, vehicle: 'car', label: 'Arcade' },
    gym: { price: 90000, income: 4800, vehicle: 'car', label: 'Gym' },
    farm: { price: 100000, income: 5100, vehicle: 'car', label: 'Farm' },
    bowling: { price: 110000, income: 5400, vehicle: 'car', label: 'Bowling alley' },
    sawmill: { price: 125000, income: 5800, vehicle: 'car', label: 'Sawmill' },
    motel: { price: 140000, income: 6200, vehicle: 'car', label: 'Motel' },
    drivein: { price: 150000, income: 6400, vehicle: 'car', label: 'Drive-in cinema' },
    warehouse: { price: 170000, income: 6900, vehicle: 'car', label: 'Warehouse' },
    cinema: { price: 190000, income: 7400, vehicle: 'car', label: 'Cinema' },
    vineyard: { price: 220000, income: 8000, vehicle: 'car', label: 'Vineyard' },
    clubhouse: { price: 260000, income: 8800, vehicle: 'car', label: 'Golf club' },
    airstrip: { price: 300000, income: 9500, vehicle: 'plane', label: 'Air freight hangar' },
    club: { price: 360000, income: 10500, vehicle: 'car', label: 'Night club' },
    marina: { price: 430000, income: 11500, vehicle: 'boat', label: 'Marina' },
    hangar: { price: 520000, income: 12500, vehicle: 'plane', label: 'Hangar' },
    // (round 11, the business empire: placed after the homes, so every older place stays where it was)
    foodtruck: { price: 9000, income: 900, vehicle: 'car', label: 'Food truck' },
    laundromat: { price: 18000, income: 1550, vehicle: 'car', label: 'Laundromat' },
    keysboat: { price: 42000, income: 3000, vehicle: 'boat', label: 'Boat rental' },
    airboat: { price: 85000, income: 4600, vehicle: 'boat', label: 'Airboat tours' },
    dealership: { price: 240000, income: 8400, vehicle: 'car', label: 'Car dealership' },
};
// (round 31) 2026 dollars, in one place (prices.js): a business costs what one of its kind sells for (BIZ_USD);
// its takings are the old ones x F.reward, like every other way of earning (so a business takes longer
// to pay for itself than before: Needs Discussion). A home costs HOME_USD for its kind; a second home of
// the same kind keeps the old difference between the two.
for (const [k, b] of Object.entries(BIZ)) { b.income = tidy(b.income * F.reward); b.price = BIZ_USD[k] ?? tidy(b.price * F.reward); }
{
    const ref = {};
    for (const list of Object.values(HOMES)) for (const e of list) if (ref[e[0]] === undefined) ref[e[0]] = e[2];
    for (const list of Object.values(HOMES)) for (const e of list) e[2] = HOME_USD[e[0]] ? tidy(HOME_USD[e[0]] * e[2] / ref[e[0]]) : tidy(e[2] * F.reward);
}

export function planProperty(plan, C, opts = {}) {
    const nodes = plan.nodes, edges = plan.edges;
    const out = [];
    const existing = opts.existing || [];
    const isLand = (x, z) => plan.heightRaw(x, z) > 0.4;
    // nothing within r of another property, nothing within m of a marker that was there
    const free = (x, z, r, m = 14) => {
        for (const p of out) if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r) return false;
        for (const p of existing) if ((p.x - x) ** 2 + (p.z - z) ** 2 < m * m) return false;
        return true;
    };
    // the roads of each district (by the middle of the edge), not motorways
    const byDistrict = new Map();
    for (const e of edges) {
        if (e.cls === R.HIGHWAY.id || e.len < 24) continue;
        const A = nodes[e.a], B = nodes[e.b];
        const d = plan.district((A.x + B.x) / 2, (A.z + B.z) / 2);
        if (!DISTRICTS[d]) continue;
        let l = byDistrict.get(d); if (!l) byDistrict.set(d, l = []);
        l.push(e);
    }
    const shuffled = (d, salt) => (byDistrict.get(d) || []).slice().sort((a, b) => hashE(a.id * 7 + salt) - hashE(b.id * 7 + salt));
    // the buildings of a chunk (built once here, kept while placing)
    const chunks = new Map();
    const boxesAt = (x, z) => {
        const ci = Math.floor(x / CHUNK), cj = Math.floor(z / CHUNK), key = ci * 4096 + cj;
        let b = chunks.get(key);
        if (b === undefined) {
            b = [];
            try {
                const ch = C.newChunk(ci, cj);
                if (ch) { for (let k = 0; k < 400; k++) if (C.stepChunk(ch)) break; b = (ch.boxes || []).filter((q) => q && q.id !== undefined && Math.min(q.w, q.d) >= 6); b.furniture = (ch.props || []).filter((q) => BIG[q.type]); }
            } catch (e) { b = []; }
            chunks.set(key, b);
        }
        return b;
    };
    const clsOf = (b) => { try { return classify(b, partStoreys(b).length); } catch (e) { return 'flats'; } };
    // The sign of a place: on the pavement (or the verge) of the nearest road, on the
    // place's side; the kerb beside it; which way is "in".
    const signAt = (bx, bz, reach = 170, highway = false) => {
        const nr = plan.nearestRoad(bx, bz, reach);
        if (!nr || (nr.edge.cls === R.HIGHWAY.id && !highway)) return null;
        const e = nr.edge, cls = ROAD_BY_ID[e.cls], A = nodes[e.a], B = nodes[e.b];
        const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len;
        const t = Math.max(0.12, Math.min(0.88, nr.t));
        const rx = A.x + (B.x - A.x) * t, rz = A.z + (B.z - A.z) * t;
        // the side of the road the place is on
        const side = ((bx - rx) * -dz + (bz - rz) * dx) >= 0 ? 1 : -1;
        const ox = -dz * side, oz = dx * side;
        const off = cls.width / 2 + (cls.walk > 0 ? Math.max(1.5, cls.walk * 0.72) : 3.4);
        const koff = cls.width / 2 - (cls.park > 0 ? 1.2 : 1.7);
        return { x: rx + ox * off, z: rz + oz * off, yaw: Math.atan2(-ox, -oz), kx: rx + ox * koff, kz: rz + oz * koff, kyaw: Math.atan2(dx * side, dz * side), out: [ox, oz], edge: e.id };
    };
    // the same spot, d metres along its road
    const along = (s, d) => { const ux = -s.out[1], uz = s.out[0]; return d ? { ...s, x: s.x + ux * d, z: s.z + uz * d, kx: s.kx + ux * d, kz: s.kz + uz * d } : s; };
    // street furniture in the way of a board (a bus shelter, a bench, a phone box ...)
    const blocked = (x, z) => {
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
            const f = boxesAt(x + i * 8, z + j * 8).furniture;
            if (f) for (const q of f) if ((q.x - x) ** 2 + (q.z - z) ** 2 < 3.2 * 3.2) return true;
        }
        for (const q of C.props || []) if (BIG[q.type] && (q.x - x) ** 2 + (q.z - z) ** 2 < 3.2 * 3.2) return true;
        return false;
    };
    const add = (o, s) => {
        // (the board steps along the pavement, clear of what stands there)
        if (blocked(s.x, s.z)) for (const d of [3.5, -3.5, 7, -7, 10.5, -10.5]) { const t = along(s, d); if (!blocked(t.x, t.z) && isLand(t.x, t.z)) { s = t; break; } }
        const d = plan.district(s.x, s.z), ds = DISTRICTS[d] || DISTRICTS[plan.districtNear ? plan.districtNear(s.x, s.z) : 0] || { name: '', county: 0 };
        const site = { building: -1, bx: s.x, bz: s.z, ...o, x: r1(s.x), z: r1(s.z), yaw: s.yaw, kx: r1(s.kx), kz: r1(s.kz), kyaw: s.kyaw, out: s.out, county: o.county !== undefined ? o.county : ds.county, district: o.district || ds.name };
        out.push(site);
        return site;
    };
    // A building of a district that suits (want(box, cls) -> true), chosen among those of
    // the first chunks looked at; pick: 'tall', 'big', 'small' or by its id.
    const building = (d, want, pick, salt, sep) => {
        const list = shuffled(d, salt);
        let found = [];
        const seen = new Set();
        for (let k = 0; k < list.length && k < 70; k++) {
            const e = list[k], A = nodes[e.a], B = nodes[e.b], mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
            for (const b of boxesAt(mx, mz)) {
                if (seen.has(b.id)) continue;
                seen.add(b.id);
                if (plan.district(b.x, b.z) !== d) continue;
                if (!want(b, clsOf(b))) continue;
                found.push(b);
            }
            if (found.length >= 14 || (k >= 9 && found.length >= 3)) break;
        }
        const score = (b) => (pick === 'tall' ? -(b.h - (b.bury || 0)) : pick === 'big' ? -(b.w * b.d) : pick === 'small' ? b.w * b.d : hashE(b.id + salt));
        found = found.sort((a, b) => score(a) - score(b) || a.id - b.id);
        for (const b of found) {
            const s = signAt(b.x, b.z);
            if (!s || !isLand(s.x, s.z) || !free(s.x, s.z, sep)) continue;
            return { b, s };
        }
        return null;
    };
    // A spot by a road of a district with nothing asked of the buildings (the fallback).
    const roadside = (d, salt, sep) => {
        const list = shuffled(d, salt + 5);
        for (let k = 0; k < list.length && k < 120; k++) {
            const e = list[k], A = nodes[e.a], B = nodes[e.b], mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
            const side = hashE(e.id + salt) < 0.5 ? 1 : -1;
            const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len;
            const s = signAt(mx - dz * side * 25, mz + dx * side * 25, 60);
            if (!s || !isLand(s.x, s.z) || !isLand(s.x + s.out[0] * 20, s.z + s.out[1] * 20) || !free(s.x, s.z, sep)) continue;
            return s;
        }
        return null;
    };
    const districtsOf = (...kinds) => { const l = []; DISTRICTS.forEach((ds, i) => { if (ds && !ds.hd && kinds.includes(ds.kind)) l.push(i); }); return l; };      // (HD map: the businesses stay where they were)

    // ---------------------------------------------------------------- businesses first
    // (they are tied to places there is one of; the homes go round them)
    const biz = (kind, s, extra = {}) => add({ id: `b:${kind}`, type: 'biz', kind, label: BIZ[kind].label, price: BIZ[kind].price, income: BIZ[kind].income, vehicle: BIZ[kind].vehicle, act: -1, ...extra }, s);
    const up = (t) => t.replace(/^(.)/, (m) => m.toUpperCase());
    const nameIn = (x, z, what) => { const ds = DISTRICTS[plan.district(x, z)] || DISTRICTS[plan.districtNear(x, z)]; return up(`${ds ? ds.name : ''} ${what}`.trim()); };

    // the places of world/districts/ there is one (or a few) of
    const places = C.places || [];
    const atPlace = (kind, placeName, what, n = 0) => {
        const l = places.filter((p) => p.name === placeName);
        for (let k = 0; k < l.length; k++) {
            const p = l[(k + n) % l.length];
            const s0 = signAt(p.x, p.z, 260);
            if (!s0) continue;
            // (a marker that stands there already: a few steps along the pavement)
            for (const d of [0, 9, -9, 16, -16, 24, -24]) {
                const s = along(s0, d);
                if (isLand(s.x, s.z) && free(s.x, s.z, 45)) return biz(kind, s, { name: nameIn(p.x, p.z, what), bx: p.x, bz: p.z });
            }
        }
        return null;
    };
    atPlace('petrol', 'petrol', 'Filling Station');
    atPlace('diner', 'diner', 'Diner');
    atPlace('motel', 'motel', 'Motel');
    atPlace('store', 'store', 'General Store');
    atPlace('boathouse', 'boathouse', 'Boat Hire');
    atPlace('sawmill', 'sawmill', 'Sawmill');
    atPlace('clubhouse', 'clubhouse', 'Golf Club');
    atPlace('drivein', 'drivein', 'Drive-In');
    atPlace('campsite', 'campsite', 'Campsite');

    // the bars, clubs, gyms ... of actsites.js: the first of each kind (in the order they
    // were dealt) that stands in the county asked for, or anywhere
    const sites = opts.sites || [];
    const atSite = (kind, county) => {
        const l = sites.filter((q) => q.kind === kind && q.edge >= 0);
        const pick = l.find((q) => q.county === county) || l[0];
        if (!pick) return null;
        // the sign stands a few steps along the pavement from the place's own marker
        const e = edges[pick.edge];
        if (!e) return null;
        const A = nodes[e.a], B = nodes[e.b], dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len;
        const s0 = signAt(pick.x, pick.z, 60);
        if (!s0) return null;
        for (const along of [9, -9, 13, -13]) {
            const s = { ...s0, x: s0.x + dx * along, z: s0.z + dz * along, kx: s0.kx + dx * along, kz: s0.kz + dz * along };
            if (isLand(s.x, s.z) && free(s.x, s.z, 60, 4.5)) return biz(kind, s, { name: pick.name, act: pick.id, bx: pick.x, bz: pick.z });
        }
        return null;
    };
    atSite('bar', 0); atSite('club', 0); atSite('gym', 0); atSite('arcade', 0); atSite('cinema', 0); atSite('bowling', 1);

    // the taxi firm at a rank in the middle of town
    {
        const ranks = (C.spots && C.spots.taxi) || [];
        const centre = new Set(['downtown', 'midtown', 'old', 'deco', 'towers', 'civic', 'beach']);
        const rank = ranks.find((q) => { const ds = DISTRICTS[plan.district(q.x, q.z)]; return ds && ds.county === 0 && centre.has(ds.kind); }) || ranks[0];
        if (rank) {
            const s = signAt(rank.x, rank.z, 80);
            if (s) {
                const e = edges[s.edge], A = nodes[e.a], B = nodes[e.b], dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len;
                for (const along of [9, -9, 14, -14]) {
                    const q = { ...s, x: s.x + dx * along, z: s.z + dz * along, kx: s.kx + dx * along, kz: s.kz + dz * along };
                    if (isLand(q.x, q.z) && free(q.x, q.z, 60, 5)) { biz('taxi', q, { name: 'Bluebird Cabs', bx: rank.x, bz: rank.z }); break; }
                }
            }
        }
    }
    // the marina at a mooring (a marina district's first, else the city's), the hangars
    // on the aprons (the city's airfield; the country airstrip)
    {
        const boats = (C.spots && C.spots.boats) || [];
        const kindAt = (q) => { const ds = DISTRICTS[plan.districtNear(q.x, q.z)]; return ds ? ds.kind : ''; };
        const countyAt = (q) => { const ds = DISTRICTS[plan.districtNear(q.x, q.z)]; return ds ? ds.county : -1; };
        const moor = boats.find((q) => kindAt(q) === 'marina') || boats.find((q) => countyAt(q) === 0) || boats[0];
        if (moor) { const s = signAt(moor.x, moor.z, 320); if (s && isLand(s.x, s.z) && free(s.x, s.z, 80)) { const ds = DISTRICTS[plan.districtNear(moor.x, moor.z)]; biz('marina', s, { name: nameIn(moor.x, moor.z, 'Marina'), bx: moor.x, bz: moor.z, ...(ds ? { county: ds.county, district: ds.name } : {}) }); } }
        const planes = (C.spots && C.spots.planes) || [];
        const apron = (pred) => planes.find(pred);
        const hang = (kind, p, what) => {
            if (!p) return;
            // (no road need run past an apron: the sign stands beside the aircraft then)
            let s = signAt(p.x, p.z, 140);
            if (!s || !free(s.x, s.z, 80)) s = { x: p.x - 9, z: p.z + 12, yaw: 0, kx: p.x - 9, kz: p.z + 18, kyaw: Math.PI / 2, out: [0, -1], edge: -1 };
            if (isLand(s.x, s.z)) biz(kind, s, { name: nameIn(p.x, p.z, what), bx: p.x, bz: p.z });
        };
        hang('hangar', apron((q) => kindAt(q) === 'airfield') || apron((q) => countyAt(q) === 0), 'Hangar');
        hang('airstrip', apron((q) => countyAt(q) === 2), 'Air Freight');
    }
    // the ones that are a building of a district of the right kind
    const inBuilding = (kind, dkinds, want, what, salt, pick = '') => {
        for (const d of districtsOf(...dkinds)) {
            const f = building(d, want, pick, salt, 260);
            if (f) return biz(kind, f.s, { name: up(`${DISTRICTS[d].name} ${what}`), building: f.b.id, bx: f.b.x, bz: f.b.z });
        }
        for (const d of districtsOf(...dkinds)) { const s = roadside(d, salt, 260); if (s) return biz(kind, s, { name: up(`${DISTRICTS[d].name} ${what}`) }); }
        return null;
    };
    const works = (b, c) => c === 'warehouse' || c === 'factory' || c === 'hangar';
    inBuilding('bodyshop', ['foundry', 'industry'], works, 'Body Shop', 11);
    inBuilding('scrapyard', ['industry', 'foundry'], works, 'Scrap & Salvage', 23, 'small');
    inBuilding('warehouse', ['docks', 'port', 'industry'], works, 'Bonded Warehouse', 37, 'big');
    inBuilding('carwash', ['suburb', 'village'], (b, c) => (b.flags & 1) === 1 || c === 'mall', 'Car Wash', 41, 'small');
    {
        const farms = districtsOf('farm');
        const barn = (b, c) => c === 'barn' || c === 'house';
        const tryFarm = (kind, d, what, salt) => {
            const f = building(d, barn, 'big', salt, 400);
            const s = f ? f.s : roadside(d, salt, 400);
            return s ? biz(kind, s, { name: `${DISTRICTS[d].name} ${what}`, building: f ? f.b.id : -1, bx: f ? f.b.x : s.x, bz: f ? f.b.z : s.z }) : null;
        };
        if (farms.length) tryFarm('farm', farms[0], 'Farm', 53);
        if (farms.length) tryFarm('vineyard', farms[farms.length - 1], 'Vineyard', 67);
    }

    // ---------------------------------------------------------------- homes
    const nth = {};
    const homeAt = (d, ds, entry, id, price) => {
        const [label, slots, , cls, pick] = entry;
        const want = cls === 'any' ? () => true : cls === 'cabin' ? (b, c) => c === 'cabin' || c === 'house' : cls === 'house' ? (b, c) => c === 'house' || c === 'cabin' : (b, c) => c === 'flats' || (c === 'house' && pick === 'small');
        const f = building(d, want, pick, 100 + d, 150) || (cls !== 'any' ? building(d, () => true, pick, 200 + d, 150) : null);
        const s = f ? f.s : roadside(d, 300 + d, 150);
        if (!s) return null;
        return add({ id, type: 'home', kind: 'home', label, name: `${label}, ${ds.name}`, price, slots, building: f ? f.b.id : -1, bx: f ? f.b.x : s.x, bz: f ? f.b.z : s.z, county: ds.county, district: ds.name }, s);
    };
    if (CITYMAP) {
        // (round 23) ANOTHER CITY: its own districts only (the Miami ones are `off` there, standing for the city's), a few homes
        // spread over the kinds of district it has: one from each kind in turn, up to CITY_HOMES, each kind's own entries of
        // HOMES in turn; the price is the kind's, times the city's level of prices, times a little of the district's own.
        // Ids name the district ('h:c:<district>'), so a district added to the city later does not move them.
        const byKind = new Map();
        DISTRICTS.forEach((ds, d) => { if (ds && !ds.off && d >= MIAMI_D0 && HOMES[ds.kind]) { let l = byKind.get(ds.kind); if (!l) byKind.set(ds.kind, l = []); l.push(d); } });
        for (const l of byKind.values()) l.sort((a, b) => hashE(a * 31 + 7) - hashE(b * 31 + 7));
        const kinds = [...byKind.keys()].sort((a, b) => HOMES[b][0][2] - HOMES[a][0][2] || (a < b ? -1 : 1));
        const level = CITY_PRICE[CITY] || 1, seen = new Set();
        let placed = 0;
        for (let round = 0; placed < CITY_HOMES && kinds.some((k) => byKind.get(k).length > round); round++) {
            for (const k of kinds) {
                if (placed >= CITY_HOMES) break;
                const d = byKind.get(k)[round];
                if (d === undefined) continue;
                const ds = DISTRICTS[d], e0 = HOMES[k][round % HOMES[k].length], entry = [CITY_LABEL[e0[0]] || e0[0], ...e0.slice(1)];
                let id = `h:c:${slug(ds.name)}`;
                if (seen.has(id)) id += `:${d}`;
                const price = Math.round(entry[2] * level * (0.85 + 0.3 * hashE(d * 13 + 5)) / 1000) * 1000;
                if (homeAt(d, ds, entry, id, price)) { seen.add(id); placed++; }
            }
        }
    }
    DISTRICTS.forEach((ds, d) => {
        if (CITYMAP) return;
        if (!ds || !HOMES[ds.kind]) return;
        const list = HOMES[ds.kind], n = (nth[ds.kind] = (nth[ds.kind] || 0) + 1) - 1;
        if (n >= list.length) return;
        const [label, slots, price, cls, pick] = list[n];
        const want = cls === 'any' ? () => true : cls === 'cabin' ? (b, c) => c === 'cabin' || c === 'house' : cls === 'house' ? (b, c) => c === 'house' || c === 'cabin' : (b, c) => c === 'flats' || (c === 'house' && pick === 'small');
        const f = building(d, want, pick, 100 + d, 150) || (cls !== 'any' ? building(d, () => true, pick, 200 + d, 150) : null);
        const s = f ? f.s : roadside(d, 300 + d, 150);
        if (!s) return;
        add({ id: `h:${d}:0`, type: 'home', kind: 'home', label, name: `${label}, ${ds.name}`, price, slots, building: f ? f.b.id : -1, bx: f ? f.b.x : s.x, bz: f ? f.b.z : s.z, county: ds.county, district: ds.name }, s);
    });

    // ---------------------------------------------------------------- round 11: more businesses
    // (after the homes: nothing placed before moves; game/business/ runs them)
    if (!atPlace('airboat', 'dock', 'Airboat Tours')) {
        // (the airboat dock stands on the Tamiami Trail, a highway: the sign on its verge)
        const p = places.find((q) => q.name === 'dock'), s0 = p && signAt(p.x, p.z, 260, true);
        if (s0) for (const d of [0, 12, -12, 24, -24]) { const s = along(s0, d); if (isLand(s.x, s.z) && free(s.x, s.z, 45)) { biz('airboat', s, { name: nameIn(p.x, p.z, 'Airboat Tours'), bx: p.x, bz: p.z }); break; } }
    }
    {
        // a boat rental at the first mooring of the Keys
        const boats = ((C.spots && C.spots.boats) || []).filter((q) => q.keys);
        for (const moor of boats) {
            const s = signAt(moor.x, moor.z, 320);
            if (!s || !isLand(s.x, s.z) || !free(s.x, s.z, 80)) continue;
            const ds = DISTRICTS[plan.districtNear(moor.x, moor.z)];
            biz('keysboat', s, { name: nameIn(moor.x, moor.z, 'Boat Rentals'), bx: moor.x, bz: moor.z, ...(ds ? { county: ds.county, district: ds.name } : {}) });
            break;
        }
    }
    inBuilding('laundromat', ['blocks', 'old'], () => true, 'Suds & Spin', 79, 'small');
    inBuilding('dealership', ['midtown', 'suburb'], (b, c) => c === 'mall' || (b.flags & 1) === 1 || c === 'warehouse', 'Motors', 83, 'big');
    {
        // the food truck stands at a pitch by the beach (else in the old town)
        for (const d of districtsOf('beach', 'deco', 'old')) { const s = roadside(d, 91, 200); if (s) { biz('foodtruck', s, { name: 'Taco Tide Food Truck' }); break; } }
    }
    return out;
}

// (round 23) homes in another city: how many, and each city's level of prices against Miami's
const CITY_HOMES = 9;
const CITY_PRICE = { newyork: 3.4, losangeles: 1.6, lasvegas: 0.52,      // (round 32, owner: New York's dearest about $3M, Las Vegas's about $1.2M)
    atlanta: 0.75, sanfrancisco: 2.0, seattle: 1.4, chicago: 1.0, neworleans: 0.7,
    // (round 31 integration) the Content pack's five regions, priced as small places, not as Miami (the old fallback of 1).
    // Proposed levels (Needs Discussion in the integration report): a farm-country county seat and a desert highway town
    // are among the cheapest home markets in the country; a mountain ski-and-mill town and an island beach strip carry a
    // resort premium but a small market; an Oregon fishing harbour sits between.
    millbrook: 0.4, redmesa: 0.4, capeharbor: 0.5, pinecrest: 0.55, gullisles: 0.55 };
// (labels that only fit Miami's coast and old town)
const CITY_LABEL = { 'Beach flat': 'Apartment', 'Old town flat': 'Walk-up flat', 'Waterside villa': 'Villa', 'Shore house': 'Large house', 'Lake house': 'Country house' };
const slug = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'home';
const r1 = (v) => Math.round(v * 10) / 10;
function hashE(n) { let h = Math.imul(n | 0, 2654435761) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; }
