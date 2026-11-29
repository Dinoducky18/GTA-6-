// What stands in the Everglades, built with lots.js's own primitives so it streams with the
// chunks and draws in the same instanced fields as everything else:
//
//   the marsh    by rule, cell by cell, from the ground (world/everglades/swamp.js): bald
//                cypress in the domes (tallest in the middle) and in strands, hardwood
//                hammocks of live oak and cabbage palm, red mangroves at the coast and on
//                the keys, a lone palm or cypress out in the sawgrass (the sawgrass, lily
//                pads and the far marsh are world/everglades/flora.js)
//   the canals   culverts where a road crosses a canal, locks along the Tamiami Trail's
//   the places   on fill pads beside US-41 and the levees: the airboat tour dock and its
//                cafe ("AIRBOAT RIDES"), the gator park, the visitor centre and ranger
//                station, a craft village of thatched stalls, the old trading post, fish
//                camps, a boardwalk trail through a cypress dome, the shell of an abandoned
//                theme park; and away from every road a drug lab on a hammock, a smugglers'
//                airstrip, stilt shacks out in the water
//
// For other code: content.everglades = { places: { dock, gatorpark, ... each { x, z, y, yaw,
// ... } }, shacks: [...], airboats: [spots], buggies: [spots] }.

import { GRID, DISTRICTS, ROAD, ROAD_BY_ID, SWAMP_KINDS } from '../plan.js';
import { hash2, fbm2 } from '../../core/rng.js';
import { US41, LEVEES, domeAt, hammockAt, sloughAt } from './swamp.js';
import { kitTint } from '../kit/names.js';

const STYLE = { WOOD: 19, RANCH: 20, BARN: 22, FARM_SHED: 26, METAL_SHED: 8, CONCRETE: 18, STUCCO: 6, SHOP: 13, HANGAR: 17, DECO: 27 };
const PAD = 0xb8ae94, PLANK = 0x7a6248, CONC = 0xa8a49a, RUST = 0x8a5a3a, THATCH = 0xb09a62;

export function swampGenerators(G) {
    const { plan, H, box, plain, cyl, gable, tree, prop, sign, signOf, TREE, PROP, special, cellAt } = G;
    const C0 = G.C;     // (the static content: G.C is the chunk being built later on)
    const EV = C0.everglades = { places: {}, shacks: [], airboats: [], buggies: [], culverts: [], locks: [] };
    const platforms = C0.platforms || (C0.platforms = []);
    const platKeys = new Set();
    // a deck to walk and drive on (world.groundAt): added once however often its chunk is built
    const deck = (x0, z0, x1, z1, y) => {
        const k = `${Math.round(x0)},${Math.round(z0)},${Math.round(x1)},${Math.round(z1)}`;
        if (platKeys.has(k)) return;
        platKeys.add(k);
        platforms.push({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), y0: y, y1: y, swamp: true });
    };
    const rnd = () => G.rng.next();
    const rf = (a, b) => a + (b - a) * rnd();
    const P = GRID.pitch;
    const cellIJ = (x, z) => [Math.floor((x - GRID.x0) / P), Math.floor((z - GRID.z0) / P)];

    // ------------------------------------------------------------ where the places go
    // (decided once, at the start, by rule: lots beside the Tamiami Trail, beside a levee,
    // or far from every road)
    const want = (name, i, j, extra = 0, data = {}) => {
        const r = cellAt(i, j);
        if (!r || special.has(r.lot) || !SWAMP_KINDS.has(r.kind)) return null;
        special.set(r.lot, 'sw:' + name);
        for (let k = 1; k <= extra; k++) { const q = cellAt(i + k, j); if (q && !special.has(q.lot)) special.set(q.lot, 'sw:' + name + '+'); }
        const p = { name, i, j, lot: r.lot, x: r.cx, z: r.cz, ...data };
        EV.places[name] = p;
        G.places && G.places.push({ name, x: r.cx, z: r.cz, district: r.d0, lot: r.lot });
        return p;
    };
    // beside the Tamiami Trail, on its east side (the canal is on the west), a fraction of
    // the way from where the swamp begins to Route 9
    const trailCells = [];
    for (let j = US41.j0; j < US41.j1; j++) { const r = cellAt(US41.idx, j); if (r && SWAMP_KINDS.has(r.kind) && r.W && plan.swampAt(r.cx, r.cz) > 0.8) trailCells.push(j); }
    const onTrail = (name, t, extra, data) => {
        if (!trailCells.length) return null;
        let k = Math.round(t * (trailCells.length - 1));
        for (let d = 0; d < trailCells.length; d++) {
            for (const s of [k + d, k - d]) {
                const j = trailCells[s]; if (j === undefined) continue;
                let ok = true;
                for (let e = 0; e <= extra && ok; e++) { const r = cellAt(US41.idx + e, j); if (!r || special.has(r.lot) || !SWAMP_KINDS.has(r.kind)) ok = false; }
                if (ok) return want(name, US41.idx, j, extra, data);
            }
        }
        return null;
    };
    // beside a levee: the levee lot nearest a spot in a district of a kind
    const onLevee = (name, kind, x, z, extra = 0) => {
        let best = null, bd = 1e18;
        const [ci, cj] = cellIJ(x, z);
        for (let dj = -40; dj <= 40; dj++) for (let di = -40; di <= 40; di++) {
            const r = cellAt(ci + di, cj + dj);
            if (!r || r.kind !== kind || special.has(r.lot)) continue;
            const lev = (e) => e && e.cls === ROAD.DIRT.id;
            // (the lot south of an east-west levee: its canal runs on the north side)
            const side = lev(r.N) ? 'N' : null;
            if (!side) continue;
            const d = (r.cx - x) ** 2 + (r.cz - z) ** 2;
            if (d < bd) { bd = d; best = { r, side }; }
        }
        if (!best) return null;
        return want(name, best.r.i, best.r.j, extra, { side: best.side });
    };
    // far from every road, on a hammock if there is one
    const deep = (name, kind, x, z, extra = 0) => {
        let best = null, bd = 1e18;
        const [ci, cj] = cellIJ(x, z);
        for (let dj = -30; dj <= 30; dj += 2) for (let di = -30; di <= 30; di += 2) {
            const r = cellAt(ci + di, cj + dj);
            if (!r || r.kind !== kind || special.has(r.lot)) continue;
            const nr = plan.nearestRoad(r.cx, r.cz, 300);
            if (nr && nr.dist < 170) continue;
            if (plan.swampAt(r.cx, r.cz) < 0.9 || sloughAt(r.cx, r.cz) > 0.2) continue;
            const d = (r.cx - x) ** 2 + (r.cz - z) ** 2 - hammockAt(r.cx, r.cz) * 4e4;
            if (d < bd) { bd = d; best = r; }
        }
        return best ? want(name, best.i, best.j, extra) : null;
    };
    function places() {
        const S = (id) => DISTRICTS[id].seed;
        onTrail('visitor', 0.08, 2);
        onTrail('gatorpark', 0.3, 2);
        onTrail('dock', 0.52, 2);
        onTrail('village', 0.72, 1);
        onTrail('themepark', 0.93, 2);
        const cyp = DISTRICTS.find((d) => d.kind === 'cypress'), man = DISTRICTS.find((d) => d.kind === 'mangrove'), gl = DISTRICTS.find((d) => d.kind === 'glades');
        onLevee('tradingpost', 'cypress', cyp.seed[0] + 200, cyp.seed[1] + 500);
        onLevee('boardwalk', 'cypress', cyp.seed[0] - 300, cyp.seed[1] - 200);
        onLevee('fishcamp', 'mangrove', man.seed[0] + 500, man.seed[1] - 800);
        onLevee('fishcamp2', 'glades', gl.seed[0] + 700, gl.seed[1] + 200);
        deep('druglab', 'cypress', cyp.seed[0] + 400, cyp.seed[1] + 100) || deep('druglab', 'glades', cyp.seed[0] + 900, cyp.seed[1] + 600);
        deep('smugstrip', 'glades', gl.seed[0] + 500, gl.seed[1] + 900, 9);
        void S;
        // stilt shacks out in the water, here and there (by the lattice's own numbers)
        for (let j = 0; j < GRID.nz - 1; j++) for (let i = 0; i < GRID.nx - 1; i++) {
            if (hash2(i, j, 7071) > 0.006) continue;
            const r = cellAt(i, j);
            if (!r || !SWAMP_KINDS.has(r.kind) || special.has(r.lot) || r.N || r.S || r.E || r.W) continue;
            const h = H(r.cx, r.cz);
            if (h > 0.2 || h < -1.6) continue;
            special.set(r.lot, 'sw:shack');
            EV.shacks.push({ x: r.cx, z: r.cz, lot: r.lot });
        }
        // where each place's things are (the same numbers its builder uses), known from the start
        for (const [name, p] of Object.entries(EV.places)) { const r = cellAt(p.i, p.j); if (r) Object.assign(p, info(name, r, p)); }
        // (and as landmarks and spots, for the missions' rules: where.js)
        const L = C0.landmarks || (C0.landmarks = {});
        for (const [k, name] of [['dock', 'swampdock'], ['druglab', 'druglab'], ['smugstrip', 'swampstrip'], ['tradingpost', 'tradingpost'], ['fishcamp', 'fishcamp'], ['visitor', 'swampvisitor']]) { const p = EV.places[k]; if (p && Number.isFinite(p.x)) L[name] = { x: p.x, z: p.z, y: p.y }; }
        if (C0.spots) C0.spots.airboats = EV.airboats.map((b) => ({ x: b.x, z: b.z, yaw: b.yaw, name: 'Airboat' }));
        // the canals' culverts and locks, by the lot they stand in
        EV.culverts = plan.culverts || []; EV.locks = plan.locks || [];
    }
    const byLot = new Map();
    const lotOf = (x, z) => { const [i, j] = cellIJ(x, z); return j * GRID.nx + i; };
    const lotList = (lot) => byLot.get(lot) || [];
    function index() {
        byLot.clear();
        for (const c of EV.culverts) { const k = lotOf(c.x + 0.3, c.z + 0.3); (byLot.get(k) || byLot.set(k, []).get(k)).push({ t: 'culvert', c }); }
        for (const c of EV.locks) { const k = lotOf(c.x + 0.3, c.z + 0.3); (byLot.get(k) || byLot.set(k, []).get(k)).push({ t: 'lock', c }); }
    }

    // ------------------------------------------------------------ the marsh, cell by cell
    function cell(r, ds) {
        for (const it of lotList(r.lot)) it.t === 'culvert' ? culvert(it.c) : lock(it.c);
        const sp = special.get(r.lot);
        if (sp && sp.startsWith('sw:')) {
            const name = sp.slice(3);
            if (name === 'shack') { build(name, r); vegetation(r, ds); return; }
            // (the further lots of a place are built with its first)
            if (!name.endsWith('+')) build(name, r);
            return;
        }
        vegetation(r, ds);
    }
    function vegetation(r, ds) {
        const kind = ds.kind;
        const cypressy = kind === 'cypress' ? 0.75 : kind === 'glades' ? 0.35 : 0;
        const step = kind === 'mangrove' ? 7 : 8;
        // (not on the embankment of a road along the lot)
        const m = 13;
        const x0 = r.x0 + (r.W ? m : 0), x1 = r.x1 - (r.E ? m : 0), z0 = r.z0 + (r.N ? m : 0), z1 = r.z1 - (r.S ? m : 0);
        for (let z = z0 + step / 2; z < z1; z += step) {
            for (let x = x0 + step / 2; x < x1; x += step) {
                const jx = x + (rnd() - 0.5) * step * 0.8, jz = z + (rnd() - 0.5) * step * 0.8;
                const h = H(jx, jz), p = rnd(), s = rnd();
                if (h > 1.6 || h < -1.7) continue;
                if (G.isOcc(jx, jz) >= 2) continue;
                const coast = plan.inland(jx, jz);
                if (kind === 'mangrove' || coast < 260) {
                    // red mangroves: thick on the flats and the keys, none in the creeks
                    const thick = coast < 0 ? 0.6 : 0.45 + 0.25 * fbm2(jx / 80, jz / 80, 2, 641);
                    if (h > -0.9 && h < 0.5 && p < thick) tree(jx, jz, TREE.MANGROVE, 0.75 + 0.6 * s, s < 0.5);
                    else if (h >= 0.5 && p < 0.15) tree(jx, jz, TREE.SABAL, 0.85 + 0.35 * s);
                    continue;
                }
                const d = domeAt(jx, jz, cypressy);
                if (d && d.k < 0.98) {
                    // a cypress dome: the tallest trees in the middle, smaller to the edge
                    if (p < 0.8) tree(jx, jz, TREE.BALDCYPRESS, (1.25 - 0.6 * d.k) * (0.85 + 0.3 * s), s < 0.4);
                    continue;
                }
                if (h > 0.55) {
                    // a hammock: live oaks and cabbage palms
                    if (p < 0.3) tree(jx, jz, TREE.LIVEOAK, 0.75 + 0.5 * s, true);
                    else if (p < 0.62) tree(jx, jz, TREE.SABAL, 0.8 + 0.5 * s, s < 0.3);
                    else if (p < 0.68) tree(jx, jz, TREE.BROAD, 0.8 + 0.4 * s, true);
                    continue;
                }
                if (sloughAt(jx, jz) > 0.3) continue;
                // the open prairie: a lone palm or cypress, and cypress strands in Big Cypress
                const strand = kind === 'cypress' ? Math.max(0, fbm2(jx / 160, jz / 300, 2, 643)) * 0.35 : 0;
                if (p < 0.006) tree(jx, jz, TREE.SABAL, 0.8 + 0.5 * s);
                else if (p < 0.012 + strand) tree(jx, jz, TREE.BALDCYPRESS, 0.6 + 0.5 * s, s < 0.3);
            }
        }
    }

    // ------------------------------------------------------------ canal works
    function culvert(c) {
        // two concrete headwalls either side of the road over the canal, with the pipe mouths
        const ew = c.yaw !== 0;      // the canal runs east-west: the road crossing it runs north-south
        for (const sgn of [-1, 1]) {
            plain(ew ? c.x + sgn * 13 : c.x, -1.6, ew ? c.z : c.z + sgn * 13, ew ? 0.6 : 7, 3.4, ew ? 7 : 0.6, CONC);
            for (const q of [-1.4, 1.4]) plain(ew ? c.x + sgn * 13.32 : c.x + q, -0.6, ew ? c.z + q : c.z + sgn * 13.32, ew ? 0.06 : 1.3, 1.1, ew ? 1.3 : 0.06, 0x16181a);
        }
    }
    function lock(c) {
        // a lock: concrete walls down both sides of the canal, open steel gates folded back
        // into them, a control house on the bank (the canal runs north-south beside the trail)
        const L = 30, W = 18;
        for (const sgn of [-1, 1]) {
            plain(c.x + sgn * (W / 2 + 0.6), -2.6, c.z, 1.2, 5.1, L, CONC, { collide: true });
            for (const e of [-1, 1]) plain(c.x + sgn * (W / 2 - 0.3), -1.8, c.z + e * (L / 2 - 2), 0.4, 3.6, 3.6, 0x4a5258);
        }
        box(c.x - W / 2 - 4.5, c.z, 3.4, 3.4, 2.5, 2.8, STYLE.CONCRETE);
        prop(PROP.BARRIER, c.x + W / 2 + 1.5, c.z - L / 2, 0);
    }

    // ------------------------------------------------------------ the places
    // A pad of fill (crushed limestone) from the road out into the marsh, level with the road.
    const fill = (x0, z0, x1, z1, y) => {
        plain((x0 + x1) / 2, -1.4, (z0 + z1) / 2, Math.abs(x1 - x0), y + 1.4, Math.abs(z1 - z0), PAD);
        deck(x0, z0, x1, z1, y);
        G.mark(x0, z0, x1, z1, 2);
    };
    // a raised plank walk (and its deck), axis-aligned; railings each side
    const walk = (x0, z0, x1, z1, y, wdt = 2.2, rails = true) => {
        const ew = Math.abs(x1 - x0) > Math.abs(z1 - z0);
        const len = ew ? Math.abs(x1 - x0) : Math.abs(z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        plain(cx, y - 0.18, cz, ew ? len : wdt, 0.18, ew ? wdt : len, PLANK);
        if (rails) for (const s of [-1, 1]) plain(ew ? cx : cx + s * wdt / 2, y + 0.9, ew ? cz + s * wdt / 2 : cz, ew ? len : 0.08, 0.08, ew ? 0.08 : len, PLANK);
        for (let u = 0; u <= len; u += 4) for (const s of [-1, 1]) {
            const px = ew ? Math.min(x0, x1) + u : cx + s * wdt / 2, pz = ew ? cz + s * wdt / 2 : Math.min(z0, z1) + u;
            cyl(px, Math.min(H(px, pz), -0.2) - 0.4, pz, 0.1, y - Math.min(H(px, pz), -0.2) + (rails ? 1.3 : 0.2), PLANK, { collide: false });
        }
        G.mark(ew ? Math.min(x0, x1) : cx - wdt / 2, ew ? cz - wdt / 2 : Math.min(z0, z1), ew ? Math.max(x0, x1) : cx + wdt / 2, ew ? cz + wdt / 2 : Math.max(z0, z1), 2);
        deck(ew ? Math.min(x0, x1) : cx - wdt / 2, ew ? cz - wdt / 2 : Math.min(z0, z1), ew ? Math.max(x0, x1) : cx + wdt / 2, ew ? cz + wdt / 2 : Math.max(z0, z1), y);
    };
    // a chickee: a thatched roof on four posts
    const chickee = (x, z, y, w = 4.4, d = 3.6, rot = 0) => {
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) cyl(x + a * (w / 2 - 0.2), y, z + b * (d / 2 - 0.2), 0.1, 2.4, 0x8a7458);
        gable(x, z, w + 0.8, d + 0.8, y + 2.4, 1.6, rot, THATCH);
    };
    // a stilt shack: a cabin up on posts over the water, a deck round it, a ladder
    const shack = (x, z, rot = 0) => {
        const y = 1.7;
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1]]) cyl(x + a * 3.4, -1.8, z + b * 3.1, 0.13, y + 1.9, 0x5a4a38);
        plain(x, y - 0.2, z, 7.6, 0.2, 7, PLANK);
        deck(x - 3.8, z - 3.5, x + 3.8, z + 3.5, y);
        box(x, z - 0.4, 4.6, 4.2, y, 2.6, STYLE.WOOD, 0, { bury: 0 });
        gable(x, z - 0.4, 5.2, 4.8, y + 2.6, 1.2, rot, RUST);
        plain(x + 3.9, -0.6, z + 2.4, 0.5, y + 0.6, 0.08, PLANK);
        for (let k = 0; k < 4; k++) plain(x + 3.9, 0 + k * 0.45, z + 2.4, 0.5, 0.05, 0.3, PLANK);
        // (kit2) plank walls, a tin roof, a rail round three sides of the deck (the ladder's side open)
        tinRoof();
        planks(x, y, z - 0.4, 4.6, 2.6, 4.2);
        const grp = { x, z, rad: 7 };
        rail(x - 3.8, z - 3.5, x + 3.8, z - 3.5, y, grp); rail(x - 3.8, z + 3.5, x + 3.8, z + 3.5, y, grp); rail(x - 3.8, z - 3.5, x - 3.8, z + 3.5, y, grp);
    };
    const bench = (x, z, rot) => prop(PROP.BENCH, x, z, rot, { dy: 0 });
    // ---- near the player (world/kit/, the second file kit2.glb); no random number is drawn for any of these
    const KP = G.KP;
    const kit = (r) => G.kit({ on: false, ...r });
    // a corrugated tin roof with its trim in place of the last gable drawn (rusted)
    const tinRoof = (color = RUST) => { const gb = G.C.gables[G.C.gables.length - 1]; kit({ p: KP.tinRoof, x: gb.x, y: gb.y, z: gb.z, yaw: gb.rot || 0, sx: gb.w, sy: gb.h, sz: gb.d, tint: kitTint(color, 0.71), hideG: [gb], rad: Math.max(gb.w, gb.d) / 2 + 2 }); };
    // lapped plank walls with a ledged door and shuttered windows round a box (modelled round 4.6 x 2.6 x 4.2 m)
    const planks = (x, y, z, w, h, d, shutters = 0x4a6a5a) => kit({ p: KP.shackWalls, x, y, z, sx: w / 4.6, sy: h / 2.6, sz: d / 4.2, tint: kitTint(shutters, 0.75), rad: Math.max(w, d) / 2 + 2 });
    // a handrail along a run (axis-aligned), in 4 m sections
    const rail = (x0, z0, x1, z1, y, grp) => {
        const ew = Math.abs(x1 - x0) > Math.abs(z1 - z0), len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 4));
        for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; kit({ p: KP.dockRail, x: x0 + (x1 - x0) * t, y, z: z0 + (z1 - z0) * t, yaw: ew ? 0 : Math.PI / 2, sx: len / n / 4, group: grp }); }
    };
    // places beside the trail: the lot east of the road; u: metres east of its kerb, v: along it
    const trailFrame = (r, y) => ({ x: (u) => r.x0 + 1 + u, z: (v) => r.z0 + v, y });
    const roadY = (r) => { const nr = plan.nearestRoad(r.x0 - 4, r.cz, 30); return nr ? plan.roadHeightOnEdge(nr.edge, nr.x, nr.z) - 0.04 : 1.95; };
    const carAt = (x, z, y, rot, kind) => G.C.parked.push({ x, z, y, rot, kind, color: 0xd8d4c8 });

    // The spots of a place for the game (rentals, missions, markers), before it is built.
    function info(name, r, p) {
        const north = p.side === 'N', fs = north ? -1 : 1;
        const lv = (zz) => levelNear(r.cx, zz);
        switch (name) {
            case 'dock': {
                const y = roadY(r), x0 = r.x0 + 34, zc = r.z0 + 26, x1 = x0 + 46;
                for (let k = 0; k < 4; k++) EV.airboats.push({ x: x0 + 10 + k * 9, z: zc + (k % 2 ? 5.5 : -5.5), yaw: Math.PI / 2, kind: 'rental' });
                EV.buggies.push({ x: r.x0 + 27, z: r.z0 + 38, yaw: Math.PI, y });
                return { y, yaw: Math.PI / 2, x: r.x0 + 13, z: r.z0 + 14, front: { x: r.x0 - 2, z: r.z0 + 14 }, end: { x: x1 + 6, z: zc }, gate: { x: x0 + 4, z: zc } };
            }
            case 'gatorpark': { const y = roadY(r); return { y, x: r.x0 + 10, z: r.z0 + 12, front: { x: r.x0 - 2, z: r.z0 + 12 }, pen: { x: r.x0 + 56, z: (r.z0 + r.z1) / 2, r: 14 } }; }
            case 'visitor': { const y = roadY(r); EV.buggies.push({ x: r.x0 + 36, z: r.z0 + 36, yaw: 0, y }); return { y, x: r.x0 + 15, z: r.z0 + 14, front: { x: r.x0 - 2, z: r.z0 + 14 }, ranger: { x: r.x0 + 31, z: r.z0 + 32 } }; }
            case 'village': { const y = roadY(r); return { y, x: r.x0 + 23, z: r.z0 + 22, front: { x: r.x0 - 2, z: r.z0 + 22 } }; }
            case 'themepark': { const y = roadY(r); return { y, x: r.x0 + 49, z: r.z0 + 22, front: { x: r.x0 - 2, z: r.z0 + 22 } }; }
            case 'tradingpost': { const fz = north ? r.z0 + 16 : r.z1 - 16; return { y: lv(north ? r.z0 - 6 : r.z1 + 6), x: r.cx, z: fz + fs * 7, yaw: north ? Math.PI : 0 }; }
            case 'boardwalk': { const zs = north ? r.z0 + 1 : r.z1 - 1, dir = north ? 1 : -1, a = zs + dir * 10; return { y: lv(north ? r.z0 - 6 : r.z1 + 6), x: r.cx, z: zs + dir * 5, end: { x: r.cx - 20, z: a + dir * 132, y: 0.95 } }; }
            case 'fishcamp': case 'fishcamp2': {
                const z0 = north ? r.z0 : r.z1 - 18, z1 = north ? r.z0 + 18 : r.z1, fz = north ? r.z0 + 9 : r.z1 - 9, dz = north ? z1 : z0;
                EV.airboats.push({ x: r.cx + 13, z: dz - fs * 20, yaw: north ? 0 : Math.PI, kind: 'camp' });
                return { y: lv(north ? r.z0 - 6 : r.z1 + 6), x: r.cx - 6, z: fz + fs * 5, water: { x: r.cx + 8, z: dz - fs * 44 } };
            }
            case 'druglab': { EV.airboats.push({ x: r.cx + 18, z: r.cz + 14, yaw: 0.5, kind: 'crook' }); return { y: Math.max(H(r.cx, r.cz), 0.3) + 0.3, x: r.cx, z: r.cz, crime: 'druglab' }; }
            case 'smugstrip': { const len = 9 * P + 30; return { y: 1.2, x: r.x0 + len / 2, z: r.cz, x0: r.x0, x1: r.x0 + len, crime: 'airstrip', plane: { x: r.x0 + 40, z: r.cz, yaw: Math.PI / 2 } }; }
        }
        return {};
    }
    function build(name, r) {
        const p = EV.places[name];
        switch (name) {
            case 'dock': return dock(r, p);
            case 'gatorpark': return gatorPark(r, p);
            case 'visitor': return visitor(r, p);
            case 'village': return village(r, p);
            case 'themepark': return themePark(r, p);
            case 'tradingpost': return tradingPost(r, p);
            case 'boardwalk': return boardwalk(r, p);
            case 'fishcamp': case 'fishcamp2': return fishCamp(r, p);
            case 'druglab': return drugLab(r, p);
            case 'smugstrip': return smugStrip(r, p);
            case 'shack': return shack(r.cx, r.cz, hash2(r.i, r.j, 3) * 6.28);
        }
    }
    // The airboat tour dock: a cafe with its lettering to the road, a ticket window, picnic
    // tables, a long dock out over the sawgrass with the airboats along it.
    function dock(r, p) {
        const y = roadY(r), F = trailFrame(r, y);
        fill(r.x0, r.z0 + 2, r.x0 + 34, r.z1 - 2, y);
        box(F.x(12), F.z(14), 12, 10, y, 3.6, STYLE.WOOD, 1, { bury: 0 });
        gable(F.x(12), F.z(14), 13.4, 11.4, y + 3.6, 2.2, Math.PI / 2, RUST);
        tinRoof();
        sign(F.x(5.6), y + 3.2, F.z(14), -Math.PI / 2, 9, 1.6, signOf('AIRBOAT RIDES'));
        sign(F.x(12), y + 2.9, F.z(8.8), Math.PI, 6, 1.1, signOf('SWAMP CAFE'));
        // a tall roadside sign on two posts
        const c0 = G.C.cyl.length;
        for (const s of [-1.8, 1.8]) cyl(r.x0 + 1.5, y, F.z(30) + s, 0.12, 6, 0x5a5a5a);
        sign(r.x0 + 1.3, y + 5, F.z(30), -Math.PI / 2, 6, 2, signOf('AIRBOAT RIDES'));
        kit({ p: KP.woodSignFrame, x: r.x0 + 1.5, y, z: F.z(30), yaw: -Math.PI / 2, hideC: G.C.cyl.slice(c0), rad: 5 });       // (kit2) its timber frame with lamps
        for (let k = 0; k < 3; k++) { chickee(F.x(24), F.z(8 + k * 7), y, 4, 4); bench(F.x(24), F.z(8 + k * 7), 0); }
        // the dock: out east over the water, a T at the end
        const x0 = r.x0 + 34, x1 = x0 + 46, zc = F.z(26);
        walk(x0, zc, x1, zc, 0.9, 3.4, false);
        walk(x1, zc - 14, x1, zc + 14, 0.9, 3.4, false);
        // (kit2) a floating dock beside each rental airboat's berth, a rail along the T's far side, a fuel pump on the T
        const grp = { x: (x0 + x1) / 2, z: zc, rad: 32 };
        for (let k = 0; k < 4; k++) kit({ p: KP.floatDock, x: x0 + 10 + k * 9, y: 0, z: zc + (k % 2 ? 2.55 : -2.55), group: grp });
        rail(x1 + 1.65, zc - 14, x1 + 1.65, zc + 14, 0.9, grp);
        kit({ p: KP.fuelPump, x: x1 + 0.6, y: 0.9, z: zc + 10, yaw: -Math.PI / 2, group: grp });
        carAt(F.x(4), F.z(4), y, 0, 'pickup');
    }
    // The gator park: a low building with its name, a pond of gators behind a fence, stands.
    function gatorPark(r, p) {
        const y = roadY(r), F = trailFrame(r, y);
        fill(r.x0, r.z0 + 2, r.x0 + 30, r.z1 - 2, y);
        box(F.x(9), F.z(12), 14, 9, y, 3.4, STYLE.STUCCO, 1, { bury: 0 });
        sign(F.x(1.9), y + 3.0, F.z(12), -Math.PI / 2, 9, 1.6, signOf('GATOR PARK'));
        // the pen: a fence round a piece of marsh east of the pad, a viewing platform
        const px0 = r.x0 + 30, px1 = px0 + 40, pz0 = r.z0 + 4, pz1 = r.z1 - 4;
        for (let u = px0; u < px1; u += 2.5) for (const zz of [pz0, pz1]) plain(u + 1.25, -0.6, zz, 2.5, 1.9, 0.06, 0x6a6a64);
        for (let v = pz0; v < pz1; v += 2.5) plain(px1, -0.6, v + 1.25, 0.06, 1.9, 2.5, 0x6a6a64);
        walk(px0 - 2, (pz0 + pz1) / 2, px0 + 12, (pz0 + pz1) / 2, y - 0.2, 3, true);
        for (let k = 0; k < 3; k++) plain(F.x(22) + k * 1.2, y, F.z(30), 1.2, 0.5 + k * 0.5, 8, 0x8a8a84);
    }
    // The visitor centre and the ranger station, a flag, a ranger's pickup, the start of a boardwalk.
    function visitor(r, p) {
        const y = roadY(r), F = trailFrame(r, y);
        fill(r.x0, r.z0 + 1, r.x0 + 40, r.z1 - 1, y);
        box(F.x(14), F.z(14), 18, 12, y, 4.4, STYLE.WOOD, 1, { bury: 0 });
        gable(F.x(14), F.z(14), 19.6, 13.6, y + 4.4, 2.6, Math.PI / 2, 0x4a5a4a);
        sign(F.x(4.9), y + 3.6, F.z(14), -Math.PI / 2, 10, 1.7, signOf('VISITOR CENTER'));
        box(F.x(30), F.z(32), 8, 7, y, 3.2, STYLE.WOOD, 0, { bury: 0 });
        sign(F.x(25.9), y + 2.7, F.z(32), -Math.PI / 2, 7, 1.2, signOf('RANGER STATION'));
        cyl(F.x(4), y, F.z(30), 0.08, 9, 0xd0d0d0, { collide: false });
        plain(F.x(4), y + 7.8, F.z(30) + 0.8, 0.04, 1.0, 1.6, 0x2a4a8a);
        carAt(F.x(30), F.z(24), y, Math.PI / 2, 'pickup');
        walk(r.x0 + 40, F.z(20), r.x0 + 70, F.z(20), 0.9, 2.2, true);
        bench(F.x(36), F.z(8), Math.PI / 2);
    }
    // A craft village: thatched stalls round a yard (generic shops: crafts, carvings,
    // patchwork, food), a sign, a parking strip.
    function village(r, p) {
        const y = roadY(r), F = trailFrame(r, y);
        fill(r.x0, r.z0 + 1, r.x0 + 44, r.z1 - 1, y);
        sign(F.x(1.5), y + 2.6, F.z(4), -Math.PI / 2, 6, 1.2, signOf('CRAFTS'));
        cyl(F.x(1.6), y, F.z(4), 0.1, 2.6, 0x5a4a38);
        const spots = [[12, 10], [22, 8], [32, 10], [36, 22], [32, 34], [22, 36], [12, 34]];
        for (const [u, v] of spots) {
            chickee(F.x(u), F.z(v), y, 4.6, 3.8);
            plain(F.x(u), y, F.z(v), 3.2, 0.9, 0.7, 0x7a6248);              // a counter
            plain(F.x(u), y + 0.9, F.z(v), 3.0, 0.15, 0.5, [0xc84a2a, 0x2a7ac8, 0xe8c040, 0x3a8a4a][Math.floor(rnd() * 4)]);
        }
        chickee(F.x(22), F.z(22), y, 7, 6);
        for (let k = 0; k < 3; k++) bench(F.x(20 + k * 2), F.z(22), 0);
    }
    // The shell of a theme park that closed: a castle front with its towers, a gate arch,
    // the bones of a roller coaster, ticket booths, a faded sign.
    function themePark(r, p) {
        const y = roadY(r), F = trailFrame(r, y);
        fill(r.x0, r.z0 + 1, r.x0 + 110, r.z1 - 1, y);
        for (const s of [-1, 1]) { box(F.x(8), F.z(22) + s * 7, 2.4, 2.4, y, 7, STYLE.CONCRETE, 0, { bury: 0 }); }
        plain(F.x(8), y + 5.4, F.z(22), 2.2, 1.6, 12, 0x9a7a8a);
        sign(F.x(6.7), y + 6.2, F.z(22), -Math.PI / 2, 10, 1.4, signOf('SWAMP KINGDOM'));
        for (const v of [10, 34]) box(F.x(12), F.z(v), 2.2, 2.2, y, 2.6, STYLE.WOOD, 0, { bury: 0 });
        // the castle
        box(F.x(48), F.z(22), 26, 14, y, 11, STYLE.STUCCO, 0, { bury: 0, tint: 0.7 });
        for (const [u, v] of [[35, 15], [61, 15], [35, 29], [61, 29], [48, 22]]) {
            cyl(F.x(u), y, F.z(v), u === 48 ? 3.2 : 2.4, u === 48 ? 19 : 15, 0xb0a4a8);
            cyl(F.x(u), y + (u === 48 ? 19 : 15), F.z(v), u === 48 ? 2.2 : 1.6, 0.6, 0x5a3a4a, { collide: false });
        }
        // the coaster: bents of two legs and a cross beam, the track along their tops
        for (let k = 0; k < 14; k++) {
            const u = 70 + k * 3, hh = 4 + 6 * Math.abs(Math.sin(k * 0.45)), v = 10 + k * 1.5;
            for (const s of [-1.2, 1.2]) plain(F.x(u), y, F.z(v) + s, 0.25, hh, 0.25, RUST);
            plain(F.x(u), y + hh, F.z(v), 3.2, 0.25, 2.8, 0x6a4a3a);
        }
        for (let k = 0; k < 8; k++) { const t = rnd() * 6.28; plain(F.x(20 + rnd() * 80), y, F.z(4 + rnd() * 36), 1 + rnd() * 2, 0.4, 1 + rnd() * 2, 0x8a8678, { rot: t }); }
    }
    // An old trading post: a weatherboard store with a porch and a tin roof, a fuel pump.
    function tradingPost(r, p) {
        const north = p.side === 'N';
        const yy = levelNear(r.cx, north ? r.z0 - 6 : r.z1 + 6);
        const z0 = north ? r.z0 : r.z1 - 30, z1 = north ? r.z0 + 30 : r.z1;
        fill(r.x0 + 4, z0, r.x1 - 4, z1, yy);
        const fz = north ? r.z0 + 16 : r.z1 - 16, face = north ? Math.PI : 0, fs = north ? -1 : 1;
        box(r.cx, fz, 14, 9, yy, 3.8, STYLE.WOOD, 1, { bury: 0, tint: 0.75 });
        gable(r.cx, fz, 15, 10.4, yy + 3.8, 1.8, 0, RUST);
        tinRoof();
        plain(r.cx, yy + 2.8, fz + fs * 5.6, 14, 0.12, 2.6, RUST);
        for (const s of [-6, -2, 2, 6]) cyl(r.cx + s, yy, fz + fs * 6.6, 0.1, 2.8, PLANK);
        sign(r.cx, yy + 3.2, fz + fs * 4.56, face, 9, 1.4, signOf('TRADING POST'));
        plain(r.cx + 9, yy, fz + fs * 6, 0.6, 1.6, 0.5, 0xb83a2a);
        kit({ p: KP.fuelPump, x: r.cx + 9, y: yy, z: fz + fs * 6, yaw: north ? Math.PI : 0, hide: [G.lastPlain()], rad: 3 });      // (kit2) the pump, near
        bench(r.cx - 4, fz + fs * 6, face);
    }
    // A boardwalk trail from a levee into the cypress: a pad and a sign at the levee, then
    // plank walks north-south and east-west through the trees to an overlook.
    function boardwalk(r, p) {
        const north = p.side === 'N';
        const yy = levelNear(r.cx, north ? r.z0 - 6 : r.z1 + 6);
        const zs = north ? r.z0 + 1 : r.z1 - 1, dir = north ? 1 : -1;
        fill(r.cx - 8, zs, r.cx + 8, zs + dir * 10, yy);
        sign(r.cx, yy + 2.2, zs + dir * 0.3, north ? Math.PI : 0, 6, 1.1, signOf('BOARDWALK'));
        for (const s of [-2.8, 2.8]) cyl(r.cx + s, yy, zs + dir * 0.5, 0.1, 2.4, PLANK);
        const y = 0.95, a = zs + dir * 10;
        const legs = [[r.cx, a, r.cx, a + dir * 70], [r.cx, a + dir * 70, r.cx + 60, a + dir * 70], [r.cx + 60, a + dir * 70, r.cx + 60, a + dir * 130], [r.cx + 60, a + dir * 130, r.cx - 20, a + dir * 130]];
        for (const [x0, z0, x1, z1] of legs) walk(x0, z0, x1, z1, y, 2.2, true);
        // the overlook, and the cypress round it
        walk(r.cx - 20, a + dir * 124, r.cx - 20, a + dir * 140, y, 7, true);
        chickee(r.cx - 20, a + dir * 132, y, 5, 5);
        for (let k = 0; k < 40; k++) { const tx = r.cx + 20 + (rnd() - 0.5) * 120, tz = a + dir * (20 + rnd() * 120); if (Math.abs(tx - r.cx) > 3 && Math.abs(tx - r.cx - 60) > 3) tree(tx, tz, TREE.BALDCYPRESS, 0.8 + 0.5 * rnd(), false); }
    }
    // A fish camp: a bait shop on the levee, stilt shacks out on the water, a dock with skiffs.
    function fishCamp(r, p) {
        const north = p.side === 'N';
        const yy = levelNear(r.cx, north ? r.z0 - 6 : r.z1 + 6);
        const z0 = north ? r.z0 : r.z1 - 18, z1 = north ? r.z0 + 18 : r.z1, fz = north ? r.z0 + 9 : r.z1 - 9, face = north ? Math.PI : 0, fs = north ? -1 : 1;
        fill(r.x0 + 6, z0, r.x1 - 6, z1, yy);
        box(r.cx - 6, fz, 9, 7, yy, 3.2, STYLE.WOOD, 1, { bury: 0 });
        gable(r.cx - 6, fz, 10, 8, yy + 3.2, 1.4, 0, RUST);
        tinRoof();
        sign(r.cx - 6, yy + 2.6, fz + fs * 3.56, face, 7, 1.2, signOf('FISH CAMP'));
        sign(r.cx - 6, yy + 1.7, fz + fs * 3.56, face, 5, 0.7, signOf('BAIT & TACKLE'));
        const dz = north ? z1 : z0;
        walk(r.cx + 8, dz, r.cx + 8, dz + -fs * 40, 0.8, 2.4, false);
        // (kit2) a rail down the walk's east side, a floating dock at its end, a fuel pump on the fill by the walk
        const grp = { x: r.cx + 8, z: dz - fs * 20, rad: 24 };
        rail(r.cx + 9.25, dz - fs * 2, r.cx + 9.25, dz - fs * 34, 0.8, grp);
        kit({ p: KP.floatDock, x: r.cx + 10.1, y: 0, z: dz - fs * 35, yaw: Math.PI / 2, group: grp });
        kit({ p: KP.fuelPump, x: r.cx + 11, y: yy, z: dz + fs * 2, yaw: fs > 0 ? Math.PI : 0, group: grp });
        shack(r.cx - 14, dz - fs * 36, 0); shack(r.cx + 26, dz - fs * 52, 1.2);
    }
    // A drug lab on a hammock far from any road: a shack, a camper with its windows boarded,
    // drums, a generator, a skiff pulled up.
    function drugLab(r, p) {
        const y = Math.max(H(r.cx, r.cz), 0.3) + 0.3;
        plain(r.cx, -1.2, r.cz, 22, y + 1.2, 18, 0x6a5e48);
        deck(r.cx - 11, r.cz - 9, r.cx + 11, r.cz + 9, y);
        box(r.cx - 4, r.cz, 7, 5, y, 2.6, STYLE.WOOD, 0, { bury: 0, tint: 0.6 });
        gable(r.cx - 4, r.cz, 7.6, 5.6, y + 2.6, 0.9, 0, RUST);
        tinRoof(); planks(r.cx - 4, y, r.cz, 7, 2.6, 5, 0x3a3a34);
        plain(r.cx + 5, y + 0.3, r.cz + 1, 6.4, 2.3, 2.4, 0xd8d0b8, { collide: true });
        plain(r.cx + 5, y, r.cz + 1, 6, 0.4, 2, 0x2a2a2a);
        for (let k = 0; k < 6; k++) cyl(r.cx - 9 + k * 0.7, y, r.cz + 6 + (k % 2) * 0.7, 0.3, 0.9, k % 2 ? 0x2a5a8a : 0x8a2a1a);
        plain(r.cx + 2, y, r.cz - 6, 1.2, 0.8, 0.8, 0x3a6a3a);
        for (let k = 0; k < 10; k++) tree(r.cx + (rnd() - 0.5) * 50, r.cz + (rnd() - 0.5) * 44, rnd() < 0.5 ? TREE.LIVEOAK : TREE.SABAL, 0.8 + 0.4 * rnd());
    }
    // A smugglers' airstrip: a long strip of fill through the sawgrass, a shed, drums, a windsock.
    function smugStrip(r, p) {
        const y = 1.2, len = 9 * P + 30;
        const x0 = r.x0, x1 = r.x0 + len, zc = r.cz;
        plain((x0 + x1) / 2, -1.4, zc, len, y + 1.4, 26, 0xa89c7a);
        deck(x0, zc - 13, x1, zc + 13, y);
        G.mark(x0, zc - 13, x1, zc + 13, 2);
        box(x0 + 30, zc + 22, 10, 8, y, 4, STYLE.METAL_SHED, 0, { bury: 0 });
        plain(x0 + 30, -1.4, zc + 22, 14, y + 1.4, 12, 0xa89c7a);
        deck(x0 + 23, zc + 16, x0 + 37, zc + 28, y);
        for (let k = 0; k < 5; k++) cyl(x0 + 40 + k * 0.8, y, zc + 18, 0.3, 0.9, 0x6a2a1a);
        cyl(x1 - 20, y, zc - 15, 0.06, 5, 0xd0d0d0, { collide: false });
        plain(x1 - 19, y + 4.4, zc - 15, 1.6, 0.4, 0.4, 0xff7a1a);
    }
    // the height of the levee's crown near a spot
    function levelNear(x, z) {
        const nr = plan.nearestRoad(x, z, 40);
        return nr ? plan.roadHeightOnEdge(nr.edge, nr.x, nr.z) - 0.04 : Math.max(1.2, H(x, z));
    }

    return { places: () => { places(); index(); }, cell, EV };
}

// (the road classes, for code that reads the swamp's roads)
export const SWAMP_ROADS = { trail: US41, levees: LEVEES, cls: ROAD_BY_ID };
