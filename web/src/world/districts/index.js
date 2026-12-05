// What the three counties have beyond their first content, and the few hooks lots.js
// calls to build it (all chosen by rule from the kind of district, the roads and the
// land, and built with lots.js's own primitives, so it streams with the chunks and draws
// in the same instanced fields):
//
//   places(place)      the one-off places, each on the lot nearest where it belongs that a
//                      rule accepts (lots.js place()); some take a whole block of lots
//   claim(r, ds)       before lots.js builds a lot: the airport's field, the canal lots,
//                      the blocks taken by a stadium, a mall, an airstrip; and the lots
//                      chosen by rule at corners (fast food, churches, truck stops)
//   build(r, ds)       a lot of one of the coastal city's kinds (meridian.js)
//   coast(r, kind)     a lot at the water's edge in those districts (beach, marina, quay)
//   after(r, ds)       after a lot is built: garden things, farm clutter, turbines
//   street(e, s)       along a street: power lines in the country, the elevated railway
//                      along Route 12, kerbside clutter in the city
//   spots(spots, add)  garages, gun shops, rentals, taxi ranks, hospitals and police
//                      stations in every county (by the places above)

import { DISTRICTS, ROAD, ROAD_BY_ID, HIGHWAYS, GRID, HARLOW_LAKE, AIRPORT } from '../plan.js';
import { hash2 } from '../../core/rng.js';
import { meridianGenerators } from './meridian.js';
import { suburbanGenerators } from './suburban.js';
import { ruralGenerators } from './rural.js';
import { keysGenerators } from './keys.js';
import { hdGenerators } from '../hd/hdcontent.js';
import { HD } from '../../core/edition.js';

import { FLAG } from './local.js';
import { inField as inCityField } from '../cities/airfield.js';
import { CREEKS_ON, creekWet } from '../cities/creeks.js';
export { FLAG };

const ROUTE12 = (HIGHWAYS.find((h) => h.name === 'Route 12') || { idx: -9999 }).idx;      // (round 21: another city has no Route 12)
const NEW_KINDS = new Set(['deco', 'marina', 'towers', 'port', 'airport', 'civic', 'key', 'keytown']);

export function districtGenerators(G) {
    const { plan, rng, H, seed, special, cellAt, prop, plain, cyl, PROP } = G;
    G.lakeLevel = () => 0;
    const M = meridianGenerators(G), S = suburbanGenerators(G), R = ruralGenerators(G);
    const blocks = new Map();       // lot of the block's first lot -> { x0, z0, x1, z1, face, lots }
    const K = keysGenerators(G, { M, S, R, blocks });       // the Florida Keys (keys.js)
    const HDG = HD ? hdGenerators(G, { M, S, R }) : null;  // (HD map) the new land (world/hd/hdcontent.js)

    // ------------------------------------------------------------ blocks of lots
    // The lots joined to r by sides with no road, up to `max` of them in a rectangle of
    // at most ni by nj lattice cells.
    const block = (r, ni, nj) => {
        const seen = new Map([[r.lot, r]]), q = [r];
        while (q.length) {
            const c = q.pop();
            const nb = [[c.N, 0, -1], [c.S, 0, 1], [c.W, -1, 0], [c.E, 1, 0]];
            for (const [e, di, dj] of nb) {
                if (e) continue;
                const n = cellAt(c.i + di, c.j + dj);
                if (!n || seen.has(n.lot) || Math.abs(n.i - r.i) >= ni || Math.abs(n.j - r.j) >= nj) continue;
                if (special.has(n.lot)) continue;
                seen.set(n.lot, n); q.push(n);
            }
        }
        const cells = [...seen.values()];
        const q2 = { x0: Math.min(...cells.map((c) => c.x0)), x1: Math.max(...cells.map((c) => c.x1)), z0: Math.min(...cells.map((c) => c.z0)), z1: Math.max(...cells.map((c) => c.z1)), cells };
        q2.w = q2.x1 - q2.x0; q2.d = q2.z1 - q2.z0; q2.cx = (q2.x0 + q2.x1) / 2; q2.cz = (q2.z0 + q2.z1) / 2;
        // the block's sides that have a road (for frame(): N, E, S, W)
        const side = (pred) => cells.find(pred);
        q2.N = (side((c) => c.N && Math.abs(c.z0 - q2.z0) < 3) || {}).N || null;
        q2.S = (side((c) => c.S && Math.abs(c.z1 - q2.z1) < 3) || {}).S || null;
        q2.W = (side((c) => c.W && Math.abs(c.x0 - q2.x0) < 3) || {}).W || null;
        q2.E = (side((c) => c.E && Math.abs(c.x1 - q2.x1) < 3) || {}).E || null;
        return q2;
    };
    const takeBlock = (c, name, ni, nj, minCells = 2) => {
        if (!c) return null;
        const q = block(c, ni, nj);
        if (q.cells.length < minCells) return null;
        for (const cc of q.cells) special.set(cc.lot, cc === c ? name : name + '-part');
        q.face = (() => { let f = -1, bw = -1; const fs = []; if (q.N) fs.push(0); if (q.E) fs.push(1); if (q.S) fs.push(2); if (q.W) fs.push(3); for (const k of fs) { const e = [q.N, q.E, q.S, q.W][k]; const w = ROAD_BY_ID[e.cls].width; if (w > bw) { bw = w; f = k; } } return f < 0 ? 2 : f; })();
        blocks.set(c.lot, q);
        return q;
    };

    // ------------------------------------------------------------ one-off places
    function places(place) {
        const near = (d, dx, dz) => [DISTRICTS[d].seed[0] + dx, DISTRICTS[d].seed[1] + dz];
        const kindIs = (k) => (r) => r.kind === k;
        const inD = (id) => (r) => r.d0 === id;
        for (const ds of DISTRICTS) {
            const [sx, sz] = ds.seed, k = inD(ds.id);
            if (ds.kind === 'civic') takeBlock(place('stadium', sx, sz, k), 'stadium', 4, 4, 6);
            if (ds.kind === 'suburb' || ds.kind === 'village') {
                place('church', sx - 260, sz + 200, k);
                if (ds.kind === 'suburb' && (ds.dens ?? 1) > 0.55) place('pond', sx + 300, sz + 380, k);
            }
        }
        // Brightwater: a mall, a hospital, police and fire stations, an office park
        const bw = DISTRICTS.filter((d) => d.county === 1 && (d.kind === 'suburb' || d.kind === 'village'));
        bw.forEach((ds, n) => {
            const [sx, sz] = ds.seed, k = inD(ds.id);
            if (n % 3 === 0) takeBlock(place('mall', sx + 420, sz - 150, k), 'mall', 2, 4, 4);
            if (n % 3 === 1) takeBlock(place('office', sx - 380, sz - 260, k), 'office', 2, 3, 2);
            if (n % 2 === 0) place('fire', sx - 60, sz + 420, k);
            if (n % 2 === 1) place('police2', sx + 160, sz + 330, k);
            if (n === 2 || n === 5) place('hospital2', sx + 520, sz + 120, k);
        });
        // Cedar Fork: the main street's diner, motel and store, a drive-in, an airstrip,
        // campsites in the forest, a truck stop on each highway out of town
        const town = DISTRICTS.find((d) => d.kind === 'town');
        if (town) {
            const [tx, tz] = town.seed, onMain = (r) => r.kind === 'town' && [r.N, r.S, r.E, r.W].some((e) => e && e.cls === ROAD.AVENUE.id);
            place('diner', tx + 20, tz - 120, onMain); place('motel', tx - 30, tz + 260, onMain); place('store', tx + 10, tz + 80, onMain);
            place('drivein', tx + 600, tz + 300, kindIs('farm'));
        }
        const farms = DISTRICTS.filter((d) => d.kind === 'farm' && d.county === 2);
        if (farms[0]) takeBlock(place('airstrip', farms[0].seed[0] + 300, farms[0].seed[1] + 500, kindIs('farm')), 'airstrip', 8, 1, 5);
        for (const ds of DISTRICTS.filter((d) => d.kind === 'forest' || d.kind === 'woods')) {
            place('campsite', ds.seed[0] + 260, ds.seed[1] - 200, inD(ds.id));
            place('campsite', ds.seed[0] - 400, ds.seed[1] + 300, inD(ds.id));
        }
        // Meridian's outer ring: a hospital, a police station and a fire station of its own
        place('hospital2', ...near(32, 300, 200), inD(32));
        place('police2', ...near(30, 200, -420), inD(30));
        place('fire', ...near(35, 400, 250), inD(35));
        K.places(place, takeBlock);
        if (HDG) HDG.places(place, takeBlock);
    }

    // ------------------------------------------------------------ before a lot is built
    const majorRoad = (e) => e && (e.cls === ROAD.STREET.id || e.cls === ROAD.AVENUE.id || e.cls === ROAD.HIGHWAY.id || e.cls === ROAD.RURAL.id);
    const corner = (r) => (majorRoad(r.N) || majorRoad(r.S)) && (majorRoad(r.W) || majorRoad(r.E)) && r.w > 28 && r.d > 28;
    const onHighway = (r) => [r.N, r.S, r.E, r.W].some((e) => e && e.cls === ROAD.HIGHWAY.id);
    function claim(r, ds) {
        if (ds.keys && K.claim(r, ds)) return true;
        if (HDG && ds.hd && HDG.claim(r, ds)) return true;
        // the airport's field, whatever the district (its edge may cross into the next)
        if (M.inField(r.cx, r.cz)) { M.airfield(r); return true; }
        // (round 23) a city's airport field (world/cities/airfield.js): its own builder lays everything on it
        if (inCityField(r.cx, r.cz, 22)) { G.ground(r.x0 - 0.6, r.z0 - 0.6, r.x1 + 0.6, r.z1 + 0.6, 'grass'); return true; }
        // (round 23) a lot a creek runs through (world/cities/creeks.js) is left as a green strip by the water
        if (CREEKS_ON) for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) if (creekWet(r.x0 + (r.x1 - r.x0) * a / 4, r.z0 + (r.z1 - r.z0) * b / 4, 5)) { G.ground(r.x0 - 0.6, r.z0 - 0.6, r.x1 + 0.6, r.z1 + 0.6, 'park'); return true; }
        const sp = special.get(r.lot);
        if (sp) {
            if (sp.endsWith('-part')) { G.ground(r.x0, r.z0, r.x1, r.z1, sp.startsWith('airstrip') ? 'pasture' : sp.startsWith('stadium') ? 'plaza' : 'concrete'); return true; }
            const q = blocks.get(r.lot);
            switch (sp) {
                case 'stadium': M.stadium(q); return true;
                case 'mall': S.mall(q); return true;
                case 'office': S.office(q); return true;
                case 'airstrip': R.airstrip(q); return true;
                case 'church': S.church(r); return true;
                case 'pond': S.pond(r); return true;
                case 'fire': S.fire(r); return true;
                case 'police2': S.police(r); return true;
                case 'hospital2': S.hospital(r); return true;
                case 'diner': R.diner(r); return true;
                case 'motel': R.motel(r); return true;
                case 'store': R.store(r); return true;
                case 'drivein': R.drivein(r); return true;
                case 'campsite': R.campsite(r); return true;
                case 'fastfood': S.fastfood(r); return true;
                case 'truckstop': R.truckstop(r); return true;
            }
            return false;
        }
        // the canal lots of the finger islands decide for themselves what is dry land
        if (ds.kind === 'marina') { M.marina(r, ds); return true; }
        // the Airfield's desert beyond the old island: the airport's hotels, car parks and
        // rental lots spread into it
        if (ds.kind === 'airfield' && G.cellLand(r) && !isOldIsland(r) && hash2(r.i, r.j, seed + 79) < 0.7) { M.airportTown(r, ds); return true; }
        // by rule at corners: a drive-in restaurant now and then where collector streets
        // cross in the suburbs, a truck stop where a country road meets a highway
        if (corner(r)) {
            const h = hash2(r.i, r.j, seed + 71);
            if ((ds.kind === 'suburb' || ds.kind === 'village') && h < 0.05) { special.set(r.lot, 'fastfood'); S.fastfood(r); return true; }
            if (ds.kind === 'farm' && onHighway(r) && h < 0.12) { special.set(r.lot, 'truckstop'); R.truckstop(r); return true; }
            if ((ds.kind === 'blocks' || ds.kind === 'midtown') && h < 0.04) { special.set(r.lot, 'fastfood'); S.fastfood(r); return true; }
        }
        return false;
    }

    // ------------------------------------------------------------ the coastal city's lots
    function build(r, ds) {
        switch (ds.kind) {
            case 'deco': return M.deco(r, ds);
            case 'towers': return M.towers(r, ds);
            case 'port': return M.port(r, ds);
            case 'airport': return M.airportTown(r, ds);
            case 'civic': return M.civic(r, ds);
            case 'marina': return M.marina(r, ds);
            case 'key': return K.key(r, ds);
            case 'keytown': return K.keytown(r, ds);
        }
    }
    function coast(r, kind) {
        if (kind === 'key' || kind === 'keytown') return K.coast(r);
        if (HDG && HDG.coast(r, kind)) return true;
        if (kind === 'deco' || kind === 'beach' && !isOldIsland(r)) { M.beach(r); return true; }
        if (kind === 'marina') { M.marinaShore(r); return true; }
        if (kind === 'port') { M.quay(r); return true; }
        if (kind === 'towers' || kind === 'civic' || kind === 'airport') return true;
        if (kind === 'farm' || kind === 'woods' || kind === 'forest') {
            // the lake shore: docks now and then
            const dl = Math.hypot(r.cx - HARLOW_LAKE.x, r.cz - HARLOW_LAKE.z);
            if (dl < HARLOW_LAKE.r + 260 && hash2(r.i, r.j, seed + 73) < 0.18) return R.lakeDock(r);
        }
        return false;
    }
    const isOldIsland = (r) => plan.shoreOld(r.cx, r.cz) > -50;

    // ------------------------------------------------------------ after a lot is built
    function after(r, ds) {
        const sp = special.get(r.lot);
        if (sp) return;
        const k = ds.kind;
        if (k === 'suburb' || k === 'village' || k === 'town') S.garden(r);
        else if (k === 'farm') {
            const h = hash2(r.i, r.j, seed + 75);
            if (h < 0.12) R.yard(r);
            // wind turbines on the high fields, in rows across the wind (south-west)
            const hh = H(r.cx, r.cz);
            if (hh > 26 && h > 0.9 && (r.i + r.j) % 3 === 0 && !G.isOcc(r.cx, r.cz)) R.turbine(r.cx, r.cz, -0.8);
        }
    }

    // ------------------------------------------------------------ along the streets
    // power poles along country roads (one side, every 40 m, three wires), the elevated
    // railway along Route 12 in Meridian and Brightwater (pillars on the verge, the deck
    // over the outer lane, a station every 1.2 km with a train standing in some), and
    // planters, news boxes and bike racks on the city's pavements
    function street(e, s) {
        const { A, B, cls, dx, dz, rx, rz, startPad, endPad, ds } = s;
        const at = (t, off) => [A.x + dx * t + rx * off, A.z + dz * t + rz * off];
        const k = ds.kind, county = ds.county;
        const poles = e.cls === ROAD.RURAL.id || (e.cls === ROAD.HIGHWAY.id && county === 2) || (e.cls === ROAD.RESID.id && (county === 2 || hash2(A.gi + 7, A.gj, seed + 78) < 0.4));
        if (poles && county >= 1) {
            const side = hash2(A.gi, A.gj, seed + 77) < 0.5 ? -1 : 1, off = side * (cls.width / 2 + cls.walk + 2.2);
            const yaw = Math.atan2(dx, dz);
            // (round 22, a city: no pole in the roadway of a street that crosses or runs beside this one, and no wires to a pole that is not there)
            const poleOk = (t) => { const [x, z] = at(t, off); return !(H(x, z) < 1 || G.isOcc(x, z) > 1 || !G.tidy.clearOf(x, z, 0.5)); };
            for (let t = 4; t < e.len; t += 40) {
                const [x, z] = at(t, off), g = H(x, z);
                if (g < 1 || G.isOcc(x, z) > 1) continue;
                if (G.cityTidy && (!poleOk(t) || (t + 40 < e.len && !poleOk(t + 40)))) { if (poleOk(t)) { cyl(x, g, z, 0.14, 9.5, 0x6a5040, { kind: 3 }); plain(x, g + 8.9, z, 2.2, 0.14, 0.14, 0x5a4434, { rot: yaw }); } continue; }
                cyl(x, g, z, 0.14, 9.5, 0x6a5040, { kind: 3 });
                plain(x, g + 8.9, z, 2.2, 0.14, 0.14, 0x5a4434, { rot: yaw });
                // the wires to the next pole
                const t2 = Math.min(t + 40, e.len + 4), [x2, z2] = at(t2, off), g2 = H(x2, z2);
                const mx = (x + x2) / 2, mz = (z + z2) / 2, len = Math.hypot(x2 - x, z2 - z);
                for (const w of [-0.9, 0, 0.9]) plain(mx + Math.cos(yaw) * w * 0 + rx * w, (g + g2) / 2 + 8.75, mz + rz * w, len, 0.04, 0.04, 0x2a2a2a, { rot: Math.atan2(-dz, dx) });
            }
        }
        if (e.cls === ROAD.HIGHWAY.id && e.ew && A.gj === ROUTE12 && county <= 1) elevated(e, s);
        if ((k === 'deco' || k === 'towers' || k === 'midtown' || k === 'downtown' || k === 'blocks' || k === 'civic') && cls.walk >= 3) {
            for (const side of [-1, 1]) {
                const off = side * (cls.width / 2 + cls.walk - 0.5), faceRoad = side > 0 ? Math.atan2(-rx, -rz) : Math.atan2(rx, rz);
                for (let t = startPad + 6; t < e.len - endPad - 4; t += rng.float(9, 16)) {
                    const [x, z] = at(t, off), g = H(x, z), roll = rng.next();
                    if (G.isOcc(x, z) > 1) continue;
                    if (roll < 0.25) { plain(x, g, z, 1.6, 0.7, 0.9, 0x8a8478, { rot: faceRoad }); }
                    else if (roll < 0.4) { plain(x, g, z, 0.45, 1.1, 0.45, rng.pick([0x2a5aa0, 0xc1121f, 0xffc837, 0x31b36b]), { rot: faceRoad }); }
                    // (a board on two legs: it was the board alone, 0.4 m up in the air)
                    else if (roll < 0.52) { plain(x, g + 0.4, z, 1.8, 0.8, 0.06, 0x8a9096, { rot: faceRoad }); for (const a of [-0.8, 0.8]) plain(x + a * Math.cos(faceRoad), g, z - a * Math.sin(faceRoad), 0.06, 0.42, 0.06, 0x5a6066, { rot: faceRoad }); }
                }
            }
        }
    }
    function elevated(e, s) {
        const { A, B, cls, dx, dz, rx, rz } = s;
        const at = (t, off) => [A.x + dx * t + rx * off, A.z + dz * t + rz * off];
        const off = cls.width / 2 + 0.9, Hd = 9.5, rot = Math.atan2(-dz, dx);
        const y0 = plan.edgeHeight(e, 0), y1 = plan.edgeHeight(e, 1);
        // the deck in one piece per street, the pillars every 22 m on the south verge
        const [mx, mz] = at(e.len / 2, off - 3.4);
        plain(mx, (y0 + y1) / 2 + Hd, mz, e.len + 0.3, 1.1, 7.2, 0xc8c4bc, { rot });
        for (const w of [-2.1, 2.1]) { const [qx, qz] = at(e.len / 2, off - 3.4 + w); plain(qx, (y0 + y1) / 2 + Hd + 1.1, qz, e.len + 0.3, 0.16, 0.16, 0x6a6e72, { rot }); }
        for (const w of [-3.5, 3.5]) { const [qx, qz] = at(e.len / 2, off - 3.4 + w); plain(qx, (y0 + y1) / 2 + Hd + 1.1, qz, e.len + 0.3, 1.0, 0.2, 0xb8b4ac, { rot }); }
        for (let t = 11; t < e.len; t += 22) {
            const [x, z] = at(t, off), g = H(x, z);
            cyl(x, g, z, 0.75, plan.edgeHeight(e, t / e.len) + Hd - g, 0xbab6ae, { kind: 1 });
            const [hx, hz] = at(t, off - 3.4);
            plain(hx, plan.edgeHeight(e, t / e.len) + Hd - 0.9, hz, 1.2, 0.9, 8, 0xbab6ae, { rot: rot + Math.PI / 2 });
        }
        // a station every 27 lattice steps: platforms, a canopy, stairs down to the verge,
        // and in every other one a train of three cars standing at the platform
        if (A.gi % 27 === 0) {
            const [sx, sz] = at(e.len / 2, off - 3.4), y = (y0 + y1) / 2 + Hd + 1.1;
            // (the canopy stands on a row of columns down the middle of each platform: it was a roof in the air)
            for (const w of [-5.2, 5.2]) {
                const [px, pz] = at(e.len / 2, off - 3.4 + w); plain(px, y - 0.2, pz, 40, 0.3, 3.2, 0xd8d4cc, { rot }); plain(px, y + 3.2, pz, 40, 0.25, 3.6, 0x2a6a8a, { rot });
                for (let t = -16; t <= 16; t += 8) { const [cx, cz] = at(e.len / 2 + t, off - 3.4 + w); plain(cx, y + 0.1, cz, 0.22, 3.1, 0.22, 0x5a6a74, { rot }); }
            }
            const [tx, tz] = at(e.len / 2 + 22, off + 1.5);
            plain(tx, H(tx, tz), tz, 3, y - H(tx, tz), 3, 0xb8b4ac, { rot, collide: true });
            if ((A.gi / 27) % 2 === 0) for (let c = -1; c <= 1; c++) { const [cx, cz] = at(e.len / 2 + c * 13.4, off - 3.4); plain(cx, y, cz, 13, 3.3, 3.0, 0xd8dce0, { rot }); plain(cx, y + 1.4, cz, 12.6, 1.0, 3.04, 0x2a4a6a, { rot }); }
            (G.C.landmarks.stations || (G.C.landmarks.stations = [])).push({ x: sx, z: sz, y });
        }
        void B;
    }

    // ------------------------------------------------------------ the things to do's places
    // Garages, gun shops, motorbike dealers, boats, aircraft, taxi ranks, hospitals and
    // police stations in every county (chosen by rule: the busiest roads of a district,
    // the places above); add(list, x, z, extra) puts a spot at the nearest kerb.
    function spots(C, add) {
        const D = (id) => DISTRICTS[id], sd = (id, dx = 0, dz = 0) => [D(id).seed[0] + dx, D(id).seed[1] + dz];
        const byKind = (k) => DISTRICTS.filter((d) => d.kind === k);
        // Meridian's outer ring
        add(C.spots.garages, ...sd(32, -120, 60), { name: 'Bayfront Speed Shop' });
        add(C.spots.garages, ...sd(33, -200, -150), { name: 'Seaport Customs' });
        add(C.spots.gunshops, ...sd(30, 150, -260), { name: 'Harbor Arms Coral Beach' });
        add(C.spots.gunshops, ...sd(8, 80, 60), { name: 'Harbor Arms Midtown' });
        add(C.spots.bikes, ...sd(30, -100, -330), { name: 'Ocean Drive Scooters', count: 3 });
        add(C.spots.taxi, ...sd(30, 40, -200), { name: 'Coral Beach taxi rank' });
        add(C.spots.taxi, ...sd(34, 0, -360), { name: 'Airport taxi rank' });
        add(C.spots.taxi, ...sd(32, 60, -60), { name: 'Bayfront taxi rank' });
        add(C.spots.hospitals, ...sd(32, 300, 200), { name: 'Bayfront Memorial' });
        add(C.spots.police, ...sd(30, 200, -420), { name: 'Coral Beach precinct' });
        // Brightwater
        const sub = byKind('suburb');
        add(C.spots.garages, ...sd(sub[1].id, 100, -60), { name: `${sub[1].name} Auto Body` });
        add(C.spots.gunshops, ...sd(sub[0].id, -120, 180), { name: `Harbor Arms ${sub[0].name}` });
        add(C.spots.gunshops, ...sd(sub[3].id, 140, -100), { name: `Harbor Arms ${sub[3].name}` });
        add(C.spots.bikes, ...sd(sub[2].id, -80, 120), { name: `${sub[2].name} Cycles & Motorbikes`, count: 3 });
        add(C.spots.taxi, ...sd(sub[0].id, 60, 40), { name: `${sub[0].name} taxi rank` });
        add(C.spots.taxi, ...sd(sub[4].id, -60, 40), { name: `${sub[4].name} taxi rank` });
        // Cedar Fork
        const farm = byKind('farm'), wood = byKind('woods');
        add(C.spots.garages, ...sd(farm[1].id, 120, 80), { name: `${farm[1].name} Farm Garage` });
        add(C.spots.gunshops, ...sd(byKind('forest')[0].id, -150, 260), { name: 'Harbor Arms Outfitters' });
        add(C.spots.bikes, ...sd(wood[0].id, 200, 150), { name: 'Trail Bikes of Millbrook', count: 3 });
        add(C.spots.taxi, ...sd(byKind('town')[0].id, -60, 80), { name: 'Cedar Fork taxi rank' });
        add(C.spots.hospitals, ...sd(farm[2] ? farm[2].id : farm[0].id, 0, 0), { name: 'Golden Plains Clinic' });
        add(C.spots.police, ...sd(wood[1] ? wood[1].id : wood[0].id, 0, 0), { name: 'Ranger and sheriff post' });
        // boats at the marina, the seaport and on Harlow Lake; a light aircraft at the
        // airport and at the airstrip (found where those places are)
        const water = (x, z, dx, dz) => { for (let k = 0; k < 120; k++) { if (H(x, z) < -2.5) return [x, z]; x += dx * 6; z += dz * 6; } return null; };
        const canal = (plan.canals || []).filter((c) => { const d = DISTRICTS[plan.district((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2)] || {}; return d.kind === 'marina' && !d.hd; })
            .sort((a, b) => plan.inland((a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2) - plan.inland((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2))[0];
        if (canal) { C.spots.boats.push({ x: (canal.x0 + canal.x1) / 2, z: (canal.z0 + canal.z1) / 2, kind: 0 }); C.spots.boats.push({ x: (canal.x0 + canal.x1) / 2, z: (canal.z0 + canal.z1) / 2 - 30, kind: 1 }); }
        const sp = water(...sd(33, 0, 0), 0, 1);
        if (sp) C.spots.boats.push({ x: sp[0], z: sp[1] + 30, kind: 1 });
        const cb = water(...sd(30, 0, 0), 0, 1);
        if (cb) C.spots.boats.push({ x: cb[0] + 20, z: cb[1] + 40, kind: 0 });
        const ns = water(...sd(16, 0, 0), 0, -1);       // Northshore: on the north coast
        if (ns) C.spots.boats.push({ x: ns[0], z: ns[1] - 30, kind: 1 });
        C.spots.boats.push({ x: HARLOW_LAKE.x, z: HARLOW_LAKE.z + HARLOW_LAKE.r * 0.55, kind: 0 }, { x: HARLOW_LAKE.x + 60, z: HARLOW_LAKE.z + HARLOW_LAKE.r * 0.5, kind: 1 });
        // (round 10: a motor yacht at the seaport, a sloop off district 30, a party pontoon and a
        // skiff on Harlow Lake: boat.js types 6, 4, 2, 5)
        if (sp) C.spots.boats.push({ x: sp[0] + 45, z: sp[1] + 45, kind: 6 });
        if (cb) C.spots.boats.push({ x: cb[0] - 30, z: cb[1] + 60, kind: 4 });
        C.spots.boats.push({ x: HARLOW_LAKE.x - 60, z: HARLOW_LAKE.z + HARLOW_LAKE.r * 0.5, kind: 2 }, { x: HARLOW_LAKE.x + 120, z: HARLOW_LAKE.z + HARLOW_LAKE.r * 0.4, kind: 5 });
        // a light aircraft on the airport's apron and one at the airstrip
        const ap = { x: AIRPORT.x - 260, z: AIRPORT.z - 150 };
        C.spots.planes.push({ x: ap.x, z: ap.z, y: H(ap.x, ap.z), yaw: Math.PI / 2, kind: 0 });
        for (const q of blocks.values()) if (special.get(q.cells[0].lot) === 'airstrip' || q.cells.some((c) => special.get(c.lot) === 'airstrip')) {
            const along = q.x1 - q.x0 > q.z1 - q.z0, x = along ? q.x0 + 40 : q.cx, z = along ? q.cz : q.z0 + 40;
            C.spots.planes.push({ x, z, y: H(x, z), yaw: along ? Math.PI / 2 : 0, kind: 0 });
            (C.spots.strips || (C.spots.strips = [])).push({ x0: along ? q.x0 + 10 : q.cx, z0: along ? q.cz : q.z0 + 10, x1: along ? q.x1 - 10 : q.cx, z1: along ? q.cz : q.z1 - 10 });
        }
        K.spots(C, add);
        if (HDG) HDG.spots(C, add);
        void GRID;
    }

    return { places, claim, build, coast, after, street, spots, NEW_KINDS, blocks, M, S, R };
}
