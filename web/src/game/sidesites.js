// Where the more things to do go (sidelife.js plays them): the beaches, the off-road park,
// the raceway, street life and odd jobs. As actsites.js: chosen by rule from the plan of the
// land (the height of the ground and the water, the kind of district, the class of road,
// the places of world/districts/), plain data, no meshes, so node.js can run it.
//
//   planSide(plan, C, existing) -> sites [{ id, kind, x, z, name, county, district, ... }]
//
// Ids start at 7000 (actsites.js's own places keep theirs; the saved bests are per id).
// The same seed gives the same places. Nothing names a coordinate.
//
//   beaches     sand with the sea in front: surfing, a lifeguard tower (callouts and
//               shifts), beach volleyball, sunbathing, parasailing (up to four beaches,
//               1.6 km apart, the beach and Art Deco districts first)
//   off-road    an open, nearly flat field in Cedar Fork by a road: the off-road park
//               (free riding over jumps), a motocross race, a mud pit for trucks
//   raceway     a bigger flat open field in Brightwater or Cedar Fork: a speedway oval and
//               a road course with grandstands
//   street      food trucks and hot dog stands, car washes by petrol stations, buskers,
//               pick-up basketball by the courts there are
//   odd jobs    pizza delivery, pool cleaning, valet parking outside the hotels

import { DISTRICTS, ROAD, ROAD_BY_ID, WORLD, NO_TREES, oldView } from '../world/plan.js';
import { Rng } from '../core/rng.js';

export const SIDE_FOOT = new Set(['surf', 'lifeguard', 'volley', 'sunbathe', 'parasail', 'food', 'busker', 'pickup', 'poolclean', 'valet']);
const ZONE = { downtown: 'centre', midtown: 'centre', beach: 'beach', old: 'old', blocks: 'old', villas: 'res', docks: 'ind', industry: 'ind', foundry: 'ind', suburb: 'sub',
    village: 'sub', town: 'sub', farm: 'farm', airfield: 'open', ridge: 'open', forest: 'open', woods: 'open', golf: 'open', quarry: 'open', deco: 'beach', towers: 'centre', civic: 'centre', marina: 'res', port: 'ind', airport: 'open' };
const FOODS = [['Lupe\'s Tacos', 'truck'], ['Bayside Dogs', 'cart'], ['Cafecito Cart', 'cart'], ['Smoke & Brisket', 'truck'], ['Frita Shack', 'truck'], ['Coco Frio', 'cart'], ['Arepa Wagon', 'truck'], ['Dog Days', 'cart'], ['Gyro Go', 'truck'], ['Paleta Pete', 'cart']];
const PIZZA = ['Slice of Bay Pizza', 'Nonna Rosa\'s', 'Crust & Co.', 'Pie Hole Pizza', 'Sunset Slice', 'Brick Oven Bros'];
const POOLS = ['Crystal Blue Pools', 'Splash Pool Care', 'Clearwater Pool Co.', 'Lagoon Pool Service'];
const BUSK = ['A guitar player', 'A steel drummer', 'A juggler', 'A breakdancer', 'A saxophone player', 'A living statue'];

// a rectangle of a place's frame (across a, along b, half sizes) kept free of trees (its box on the map)
function clearOf(cx, cz, yaw, ha, hb) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw), xs = [], zs = [];
    for (const [a, b] of [[-ha, -hb], [ha, -hb], [-ha, hb], [ha, hb]]) { xs.push(cx + fz * a + fx * b); zs.push(cz - fx * a + fz * b); }
    const r = { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
    if (!NO_TREES.some((q) => q.x0 === r.x0 && q.z0 === r.z0)) NO_TREES.push(r);
}

export function planSide(plan, C, existing = [], area = null) {
    // (HD map) the land the pass covers: the map as it was (south to z 14200), then the HD edition's new
    // land in a pass of its own (ids from 7800), so that every place there was keeps its place and id
    const Z0 = area ? area.z0 : WORLD.z0, Z1 = area ? area.z1 : Math.min(WORLD.z1, 14200);
    const realPlan = plan;
    if (!area) plan = oldView(plan);
    const nodes = plan.nodes, rng = new Rng(area ? 708 : 707);
    const sites = [];
    let nextId = area ? area.id0 : 7000;
    const all = existing.map((s) => ({ x: s.x, z: s.z }));
    const free = (x, z, r) => { for (const p of all) if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r) return false; for (const p of sites) if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r) return false; return true; };
    const isLand = (x, z) => plan.heightRaw(x, z) > 0.4;
    const kindAt = (x, z) => { const d = plan.district(x, z), ds = DISTRICTS[d]; return ds ? ds : null; };
    const add = (kind, x, z, extra = {}) => {
        const ds = kindAt(x, z);
        const s = { id: nextId++, kind, x, z, edge: -1, t: 0, yaw: 0, county: ds ? ds.county : plan.county(x, z), district: ds ? ds.name : '', ...extra };
        sites.push(s);
        return s;
    };
    // a spot beside the nearest road: at the kerb (driven to) or on the pavement (walked to)
    const kerb = (x, z, foot, r = 120, okCls = null) => {
        const nr = plan.nearestRoad(x, z, r);
        if (!nr) return null;
        const e = nr.edge;
        if (okCls && !okCls(e.cls)) return null;
        const A = nodes[e.a], B = nodes[e.b], cls = ROAD_BY_ID[e.cls];
        const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, t = Math.max(0.2, Math.min(0.8, nr.t));
        const side = ((x - A.x) * -dz + (z - A.z) * dx) >= 0 ? -1 : 1;
        const off = (foot ? cls.width / 2 + (cls.walk > 0 ? Math.max(1.2, cls.walk * 0.5) : 3.2) : cls.width / 2 - (cls.park > 0 ? 1.2 : 1.6)) * side;
        return { x: A.x + (B.x - A.x) * t - dz * off, z: A.z + (B.z - A.z) * t + dx * off, edge: e.id, t, yaw: Math.atan2(dx, dz), cls: e.cls, walk: cls.walk > 0 };
    };

    // ---------------------------------------------------------------- beaches
    {
        const cands = [];
        for (let z = Z0 + 40; z < Z1; z += 70) for (let x = WORLD.x0 + 40; x < WORLD.x1; x += 70) {
            const h = plan.heightRaw(x, z);
            if (h < 0.6 || h > 2.8) continue;
            const ds = kindAt(x, z);
            if (!ds || ds.county < 0 || ['docks', 'port', 'industry', 'foundry', 'marina', 'airport'].includes(ds.kind)) continue;
            let wx = 0, wz = 0, n = 0;
            for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; if (plan.heightRaw(x + Math.cos(a) * 50, z + Math.sin(a) * 50) < -1.2) { wx += Math.cos(a); wz += Math.sin(a); n++; } }
            if (n < 2 || n > 5) continue;
            // open sea a long way out, not a pond or a canal
            const l = Math.hypot(wx, wz) || 1, ux = wx / l, uz = wz / l;
            if (plan.heightRaw(x + ux * 160, z + uz * 160) > -2.5 || plan.heightRaw(x + ux * 320, z + uz * 320) > -3) continue;
            // sand behind: land that stays low for 40 m inland, a road within 300 m
            if (!(plan.heightRaw(x - ux * 30, z - uz * 30) > 0.5)) continue;
            const nr = plan.nearestRoad(x, z, 300);
            if (!nr) continue;
            const pri = ds.kind === 'beach' ? 0 : ds.kind === 'deco' ? 1 : ds.kind === 'villas' ? 2 : 3;
            cands.push({ x, z, ux, uz, pri, county: ds.county, h });
        }
        cands.sort((a, b) => a.pri - b.pri || a.h - b.h || a.x - b.x || a.z - b.z);
        const beaches = [];
        for (const c of cands) {
            if (beaches.length >= 4) break;
            if (beaches.some((b) => Math.hypot(b.x - c.x, b.z - c.z) < 1600)) continue;
            // the along-shore line must be sand both ways (somewhere for the tower and the net)
            const ax = -c.uz, az = c.ux;
            if (!isLand(c.x + ax * 70, c.z + az * 70) || !isLand(c.x - ax * 70, c.z - az * 70)) continue;
            beaches.push(c);
        }
        beaches.forEach((b, bi) => {
            const ax = -b.uz, az = b.ux, ds = kindAt(b.x, b.z), name = ds ? ds.name : 'The beach';
            const onSand = (x, z) => { for (let k = 0; k < 8; k++) { if (isLand(x, z) && plan.heightRaw(x, z) < 6) return { x, z }; x -= b.ux * 5; z -= b.uz * 5; } return null; };
            const beach = { beach: bi, wx: b.ux, wz: b.uz, yaw: Math.atan2(b.ux, b.uz) };
            const put = (kind, along, inland, nm) => { const p = onSand(b.x + ax * along - b.ux * inland, b.z + az * along - b.uz * inland); if (p && free(p.x, p.z, 12)) add(kind, p.x, p.z, { ...beach, name: nm }); };
            put('surf', 0, 4, `${name} surf break`);
            put('lifeguard', 45, 14, `${name} lifeguard tower`);
            put('volley', -40, 22, `${name} volleyball court`);
            put('sunbathe', 85, 18, `${name} sun loungers`);
            put('parasail', -95, 4, `${name} parasailing`);
        });
    }

    // ---------------------------------------------------------------- open flat fields
    // the flattest square of open land of the size wanted, near a road (county: which ones)
    const flatField = (half, counties, uses, step, maxRange, avoid, avoidD = 2500) => {
        let best = null;
        for (let z = Z0 + half; z < Z1 - half; z += step) for (let x = WORLD.x0 + half; x < WORLD.x1 - half; x += step) {
            const c = plan.county(x, z);
            if (!counties.includes(c)) continue;
            const d = C.describe(x, z);
            if (!uses.includes(d.landUse) || !d.road || d.road.dist < half * 0.7 || d.road.dist > half + 260) continue;
            if (avoid.some((p) => Math.hypot(p.x - x, p.z - z) < avoidD)) continue;
            let lo = 1e9, hi = -1e9, ok = true;
            for (let j = -3; j <= 3 && ok; j++) for (let i = -3; i <= 3; i++) {
                const px = x + i * half / 3, pz = z + j * half * 0.62 / 3, h = plan.heightRaw(px, pz);
                if (h < 1.5) { ok = false; break; }
                const u = C.describe(px, pz).landUse;
                if (u === 'road' || u === 'water' || u === 'lot' || u === 'yard') { ok = false; break; }
                lo = Math.min(lo, h); hi = Math.max(hi, h);
            }
            if (!ok || hi - lo > maxRange) continue;
            const score = hi - lo + d.road.dist * 0.01;
            if (!best || score < best.score) best = { x, z, score, range: hi - lo, road: d.road };
        }
        return best;
    };
    const OPEN = ['field', 'pasture', 'scrub', 'open', 'park', 'golf'];
    {
        const parks = [];
        for (let k = 0; k < 2; k++) {
            const f = flatField(150, [2], OPEN, 110, 9, parks.concat(sites.filter((s) => s.kind === 'speedway')));
            if (!f) break;
            parks.push(f);
            const ds = kindAt(f.x, f.z), name = ds ? ds.name : 'Cedar Fork';
            // the gate: on the side of the field nearest its road
            const nr = plan.nearestRoad(f.x, f.z, 600);
            const gx = nr ? f.x + (nodes[nr.edge.a].x - f.x) * 0 : f.x, gz = f.z;
            let ux = 0, uz = -1;
            if (nr) { const A = nodes[nr.edge.a], B = nodes[nr.edge.b], px = A.x + (B.x - A.x) * nr.t, pz = A.z + (B.z - A.z) * nr.t, l = Math.hypot(px - f.x, pz - f.z) || 1; ux = (px - f.x) / l; uz = (pz - f.z) / l; }
            const yaw = Math.atan2(ux, uz), park = { park: k, cx: f.x, cz: f.z, yaw, size: 150 };
            const gate = { x: gx + ux * 125, z: gz + uz * 125 };
            const ax = -uz, az = ux;
            clearOf(f.x, f.z, yaw, 118, 82);
            add('mxpark', gate.x, gate.z, { ...park, name: `${name} Off-Road Park` });
            add('motocross', gate.x + ax * 16, gate.z + az * 16, { ...park, name: `${name} Motocross` });
            add('mudpit', gate.x - ax * 18, gate.z - az * 18, { ...park, name: `${name} Mud Pit` });
        }
    }
    {
        const mx = sites.filter((s) => s.kind === 'mxpark').map((s) => ({ x: s.cx, z: s.cz }));
        // (the Everglades and the Keys took much of the open country: if no field is flat enough,
        // a rougher one nearer the off-road parks, graded flat by clearOf below)
        const f = flatField(300, [1, 2], OPEN.concat(['forest']), 150, 14, mx) || flatField(300, [1, 2], OPEN.concat(['forest']), 120, 26, mx, 1200);
        if (f) {
            const ds = kindAt(f.x, f.z), name = ds ? ds.name : 'County';
            const nr = plan.nearestRoad(f.x, f.z, 800);
            let ux = 0, uz = -1;
            if (nr) { const A = nodes[nr.edge.a], B = nodes[nr.edge.b], px = A.x + (B.x - A.x) * nr.t, pz = A.z + (B.z - A.z) * nr.t, l = Math.hypot(px - f.x, pz - f.z) || 1; ux = (px - f.x) / l; uz = (pz - f.z) / l; }
            // the oval's long way across the line to the road; the gate on that side
            const yaw = Math.atan2(-uz, ux), ray = { cx: f.x, cz: f.z, yaw, len: 420, wid: 190 };
            const gx = f.x + ux * 130, gz = f.z + uz * 130;
            clearOf(f.x, f.z, yaw, ray.wid / 2 + 34, ray.len / 2 + 16);
            add('speedway', gx - uz * 12, gz + ux * 12, { ...ray, name: `${name} Speedway` });
            add('roadcourse', gx + uz * 12, gz - ux * 12, { ...ray, name: `${name} Road Course` });
        }
    }

    // ---------------------------------------------------------------- street life and odd jobs
    const KM = 1000, NX = Math.ceil((WORLD.x1 - WORLD.x0) / KM), NZ = Math.ceil((Z1 - WORLD.z0) / KM), J0 = area ? Math.floor((Z0 - WORLD.z0) / KM) : 0;
    const tries = (cx, cz, n, fn) => { for (let k = 0; k < n; k++) { const r = fn(cx + rng.float(-420, 420), cz + rng.float(-420, 420)); if (r) return r; } return null; };
    const limit = { carwash: 8, busker: 12, pizza: 6, poolclean: 4, valet: 3 };
    const count = {};
    let foodN = 0;
    for (let j = J0; j < NZ; j++) for (let i = 0; i < NX; i++) {
        const cx = WORLD.x0 + i * KM + 500, cz = WORLD.z0 + j * KM + 500;
        const c = plan.county(cx, cz);
        if (c < 0 || c > 1) continue;
        const want = [];
        if ((c === 0 && (i + j) % 2 === 0) || (c === 1 && (i + j) % 3 === 0)) want.push('food');
        if ((i * 3 + j) % 4 === 1) want.push('busker');
        if ((i + j * 2) % 5 === 2) want.push('pizza');
        if ((i * 2 + j) % 5 === 3) want.push('poolclean');
        if ((i + j) % 3 === 1) want.push('valet');
        if ((i * 2 + j * 3) % 7 === 4) want.push('carwash');
        for (const kind of want) {
            if (count[kind] >= limit[kind] || (count[kind + c] || 0) >= Math.ceil(limit[kind] * (c === 0 ? 0.6 : 0.5))) continue;
            const got = tries(cx, cz, 14, (x, z) => {
                if (!isLand(x, z)) return null;
                const ds = kindAt(x, z);
                if (!ds || ds.county !== c) return null;
                const zone = ZONE[ds.kind] || 'open';
                if (kind === 'busker' && !(zone === 'centre' || zone === 'old' || zone === 'beach')) return null;
                if (kind === 'food' && !(zone === 'centre' || zone === 'old' || zone === 'beach' || zone === 'sub' || zone === 'res')) return null;
                if (kind === 'pizza' && !(zone === 'centre' || zone === 'old' || zone === 'sub')) return null;
                if (kind === 'poolclean' && !(ds.kind === 'villas' || zone === 'sub' || zone === 'res')) return null;
                if (kind === 'valet' && !(ds.kind === 'deco' || ds.kind === 'beach' || ds.kind === 'towers' || ds.kind === 'downtown')) return null;
                if (kind === 'carwash' && !(zone === 'sub' || zone === 'centre' || zone === 'ind' || zone === 'old')) return null;
                const foot = SIDE_FOOT.has(kind);
                const k = kerb(x, z, foot, 120, (cls) => cls !== ROAD.HIGHWAY.id && cls !== ROAD.DIRT.id && ((kind !== 'valet' && kind !== 'carwash') || cls === ROAD.AVENUE.id || cls === ROAD.STREET.id));
                if (!k || (foot && !k.walk && c === 0) || !isLand(k.x, k.z) || !free(k.x, k.z, kind === 'food' ? 90 : 160)) return null;
                if (sites.some((s) => s.kind === kind && Math.hypot(s.x - k.x, s.z - k.z) < (kind === 'food' ? 600 : 1200))) return null;
                return { ...k, ds };
            });
            if (!got) continue;
            count[kind] = (count[kind] || 0) + 1; count[kind + c] = (count[kind + c] || 0) + 1;
            const n = count[kind] - 1, extra = { edge: got.edge, t: got.t, yaw: got.yaw };
            if (kind === 'food') { const f = FOODS[foodN++ % FOODS.length]; add('food', got.x, got.z, { ...extra, name: f[0], cart: f[1] === 'cart' }); }
            else if (kind === 'busker') add('busker', got.x, got.z, { ...extra, name: `${BUSK[n % BUSK.length]} in ${got.ds.name}`, act: n % BUSK.length });
            else if (kind === 'pizza') add('pizza', got.x, got.z, { ...extra, name: PIZZA[n % PIZZA.length] });
            else if (kind === 'poolclean') add('poolclean', got.x, got.z, { ...extra, name: POOLS[n % POOLS.length] });
            else if (kind === 'valet') add('valet', got.x, got.z, { ...extra, name: `Valet stand, ${got.ds.name}` });
            else if (kind === 'carwash') add('carwash', got.x, got.z, { ...extra, name: `${got.ds.name} car wash` });
        }
    }
    // car washes: at the petrol stations of the city and the suburbs
    for (const p of (C.places || []).filter((q) => q.name === 'petrol')) {
        if ((count.carwash || 0) >= limit.carwash) break;
        const c = plan.county(p.x, p.z);
        if (c < 0 || c > 1) continue;
        const k = kerb(p.x + 25, p.z + 25, false, 160, (cls) => cls !== ROAD.HIGHWAY.id && cls !== ROAD.DIRT.id && cls !== ROAD.LANE.id);
        if (!k || !free(k.x, k.z, 120) || sites.some((s) => s.kind === 'carwash' && Math.hypot(s.x - k.x, s.z - k.z) < 1200)) continue;
        count.carwash = (count.carwash || 0) + 1;
        const ds = kindAt(k.x, k.z);
        add('carwash', k.x, k.z, { edge: k.edge, t: k.t, yaw: k.yaw, name: `${ds ? ds.name : 'Suds'} car wash` });
    }
    // pick-up basketball: by the courts that are there (ten metres along)
    let pick = 0;
    for (const h of existing.filter((s) => s.kind === 'hoops')) {
        if (pick >= 12) break;
        const x = h.x + Math.sin(h.yaw || 0) * 10, z = h.z + Math.cos(h.yaw || 0) * 10;
        if (!isLand(x, z)) continue;
        pick++;
        add('pickup', x, z, { edge: h.edge, t: h.t, yaw: h.yaw, court: h.id, name: `${h.district || 'Street'} pick-up game` });
    }
    if (!area && WORLD.z1 > 14200) sites.push(...planSide(realPlan, C, existing.concat(sites), { z0: 14200, z1: WORLD.z1, id0: 7800 }));
    return sites;
}
