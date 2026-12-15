// Where the 3D props go. Everything is placed by rule from what is at a spot (the zone
// class, the surface type of a lot, the style of a building, what grows nearby), never
// from a district name or a coordinate, with its own seeded random numbers so that the
// island's own layout is not disturbed:
//   streets    along every pavement, by zone: planters, cafe tables and utility boxes
//              in the centre; rubbish, barrels and tables in the old town; planters
//              and bins where people live; barrels, crates, tyres, barriers and
//              generators in industry; boulders and stumps on open verges
//   buildings  air-conditioning units on flat roofs; shrubs, ferns and cars under
//              covers beside houses; clutter against factory walls
//   lots       picnic tables, benches, shrubs and boulders in parks; planters on
//              plazas; yard clutter on dirt and concrete; ferns and stumps in woods
//   open land  ferns and stumps under conifers, boulders and scrub on dry ground
//   suburbs    a bin or a planter at the kerb now and then, shrubs in the gardens
//   farmland   barrels, crates, tyres and carts against barns and sheds and in the yards
// Returns { modelId: [items] }; items are { x, y, z, rot, s }.

import { ROAD_BY_ID, WORLD, inKeepClear } from '../plan.js';
import { Rng } from '../../core/rng.js';
import { FAC } from '../styles.js';
import { ZONE } from './zones.js';

// How each model sits: yaw to add so that its front faces +z, scale, lift.
export const MODEL_FIT = {
    fire_hydrant: { s: 1.0 }, metal_trash_can: { s: 1.0 }, painted_wooden_bench: { s: 1.5 }, street_lamp_01: { s: 1.0 },
    concrete_road_barrier: { s: 1.25 }, utility_box_01: { s: 1.0 }, wooden_picnic_table: { s: 1.0 }, outdoor_table_chair_set_01: { s: 1.0 },
    planter_box_01: { s: 1.5 }, trashbag: { s: 1.0 }, cardboard_box_01: { s: 1.2 }, Barrel_01: { s: 1.0 }, wooden_crate_02: { s: 1.0 },
    old_tyre: { s: 1.0 }, portable_generator: { s: 1.2 }, covered_car: { s: 1.0 }, exterior_aircon_unit: { s: 1.0 },
    boulder_01: { s: 1.0 }, namaqualand_boulder_02: { s: 1.0 }, shrub_03: { s: 1.0 }, fern_02: { s: 1.0 }, tree_stump_01: { s: 1.0 },
    planter_box_02: { s: 1.3 }, potted_plant_01: { s: 0.9 }, quiver_tree_02: { s: 3.0 }, garden_gnome: { s: 1.0 }, wild_rooibos_bush: { s: 1.0 },
};

const NATURAL = /boulder|rock|stump|shrub|fern|rooibos|quiver|dead_tree/;
const PLANTY = /potted|planter|tree|plant|bush|grass/;
const WATERY = /buoy|lifebuoy/;
const GABLED = new Set([FAC.HOUSE, FAC.WOOD, FAC.STUCCO, FAC.BRICK_RED, FAC.BRICK_BROWN]);
const INDUSTRIAL = new Set([FAC.METAL_SHED, FAC.FACTORY, FAC.HANGAR, FAC.BARN, FAC.FARM_SHED]);
const HOMES = new Set([FAC.HOUSE, FAC.MODERN, FAC.WOOD, FAC.RANCH, FAC.HOUSE_BRICK]);
const BARE = new Set([FAC.SILO]);

// C: the content of one chunk of the land (or the static content). masks: the road and
// turf masks of world/pbr/clutter.js.
export function dress(plan, C, zones, have, density = 1, masks) {
    const chunk = typeof C.key === 'number';
    const rng = new Rng((90210 + (chunk ? C.key * 7919 : 0)) >>> 0);
    const out = {};
    const H = (x, z) => plan.heightAt(x, z);
    // cells taken by roads and pavements, and by what already stands somewhere
    const road = masks.road, cell = masks.cell;
    const taken = new Map();
    const tkey = (x, z) => Math.floor(x / 2) * 100003 + Math.floor(z / 2);
    const mark = (x, z) => taken.set(tkey(x, z), 1);
    for (const p of C.props) mark(p.x, p.z);
    for (const t of C.trees) mark(t.x, t.z);
    const near = (x, z) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (taken.has(tkey(x + a * 2, z + b * 2))) return true; return false; };
    const offRoad = (x, z) => { const c = cell(x, z); return c >= 0 && !road[c] && C.occ[c] < 2; };
    // the rocks of a set count as kinds of their own
    const ROCKS = Object.keys(have).filter((k) => /^(boulder_01|namaqualand_boulder_03|rock_moss_set_01:)/.test(k));
    const DRYROCKS = Object.keys(have).filter((k) => /^namaqualand_boulder/.test(k));
    const rock = () => (ROCKS.length ? rng.pick(ROCKS) : 'boulder_01');
    const dryRock = () => (DRYROCKS.length ? rng.pick(DRYROCKS) : 'namaqualand_boulder_02');
    const KO = plan.keepOff || null;
    const put = (id, x, z, rot, opt = {}) => {
        if (inKeepClear(x, z) && NATURAL.test(Array.isArray(id) ? id[0] : id)) return false;      // (the airfields stay clear of boulders, stumps and scrub: none on a runway or an apron; benches and the like stay)
        if (Array.isArray(id)) id = rng.pick(id.filter((k) => have[k]).length ? id.filter((k) => have[k]) : id);
        if (!have[id]) return false;
        if (density < 1 && rng.next() > density) return false;
        const y = opt.y !== undefined ? opt.y : H(x, z) + (opt.lift || 0);
        if (y < 0.6 && opt.y === undefined) return false;
        const fit = MODEL_FIT[id] || {};
        // (round 31, hd look: "trees in the middle of the road": nothing on a roadway or a junction, nothing on a pavement's
        // walking lane, and no plant, tree, rock or stump on a drive or a car park; a cluster's every piece is held to it.
        // world/keepoff.js)
        if (KO && !WATERY.test(id)) {
            const sc = (fit.s || 1) * (opt.s || 1), plant = NATURAL.test(id) || PLANTY.test(id);
            if (KO.test(x, z, y, (plant ? 0.45 : 0.3) * Math.min(sc, 2.5), plant ? 'tree' : 'prop')) return false;
        }
        (out[id] || (out[id] = [])).push({ x, y, z, rot: rot + (fit.yaw || 0), s: (fit.s || 1) * (opt.s || 1), tilt: opt.tilt || 0 });
        if (!opt.soft) mark(x, z);
        return true;
    };
    const any = () => rng.float(0, Math.PI * 2);
    const cluster = (ids, x, z, n, r, opt) => {
        for (let k = 0; k < n; k++) {
            const a = any(), d = Math.sqrt(rng.next()) * r;
            put(rng.pick(ids), x + Math.cos(a) * d, z + Math.sin(a) * d, any(), { ...opt, s: rng.float(0.9, 1.1), soft: true });
        }
        mark(x, z);
    };

    // ---------------------------------------------------------------- streets
    const KERB = 0.18;
    for (const e of C.edges || []) {
        const cls = ROAD_BY_ID[e.cls];
        if (cls.walk < 1.5) continue;
        const A = plan.nodes[e.a], B = plan.nodes[e.b];
        const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, rx = -dz, rz = dx;
        const yaw = Math.atan2(dx, dz);
        const hw = cls.width / 2;
        for (const side of [-1, 1]) {
            const face = side > 0 ? yaw - Math.PI / 2 : yaw + Math.PI / 2;      // towards the road
            for (let s = 16; s < e.len - 16; s += 6) {
                const r = rng.next(), j = rng.float(-2, 2);
                const at = (o) => [A.x + dx * (s + j) + rx * o * side, A.z + dz * (s + j) + rz * o * side];
                const [kx, kz] = at(hw + 0.6), [bx, bz] = at(hw + cls.walk - 0.6), [vx, vz] = at(hw + cls.walk + rng.float(2.5, 6));
                const z = zones.classAt(bx, bz);
                const y = plan.edgeHeight(e, (s + j) / e.len) + KERB;
                const K = (id, o) => !near(kx, kz) && put(id, kx, kz, o === undefined ? face : o, { y });
                const Bk = (id, o, opt) => !near(bx, bz) && put(id, bx, bz, o === undefined ? face : o, { y, ...opt });
                if (z === ZONE.CENTRE) {
                    if (r < 0.1) K(['planter_box_01', 'planter_box_02'], yaw);
                    else if (r < 0.125) Bk(['utility_box_01', 'utility_box_02', 'power_box_01']);
                    else if (r < 0.2 && cls.walk >= 3.5) { if (Bk('outdoor_table_chair_set_01', yaw + (rng.chance(0.5) ? 0 : Math.PI))) put('potted_plant_01', bx + dx * 1.6, bz + dz * 1.6, any(), { y, soft: true }); }
                    else if (r < 0.215) K('metal_trash_can');
                    else if (r < 0.225) Bk('WetFloorSign_01', face + rng.float(-0.5, 0.5));
                } else if (z === ZONE.OLD) {
                    if (r < 0.09 && !near(bx, bz)) cluster(['trashbag', 'trashbag', 'cardboard_box_01', 'plastic_crate_01', 'wooden_crate_01'], bx, bz, rng.int(2, 5), 0.8, { y });
                    else if (r < 0.15 && cls.walk >= 3) { if (Bk('outdoor_table_chair_set_01', yaw)) put('plastic_monobloc_chair_01', bx + dx * 1.5, bz + dz * 1.5, any(), { y, soft: true }); }
                    else if (r < 0.21) K(['planter_box_01', 'potted_plant_01'], yaw);
                    else if (r < 0.235) Bk(['Barrel_01', 'Barrel_02', 'plastic_crate_01'], any());
                    else if (r < 0.25) Bk(['utility_box_01', 'power_box_01']);
                } else if (z === ZONE.RESIDENTIAL) {
                    if (r < 0.07) Bk(['planter_box_01', 'planter_box_02', 'potted_plant_01'], yaw);
                    else if (r < 0.085) K('metal_trash_can');
                    else if (r < 0.1) Bk('utility_box_01');
                } else if (z === ZONE.SUBURB) {
                    if (r < 0.02) K('metal_trash_can');
                    else if (r < 0.03) Bk(['utility_box_01', 'power_box_01']);
                    else if (r < 0.045) Bk(['planter_box_01', 'potted_plant_01'], yaw);
                } else if (z === ZONE.INDUSTRIAL) {
                    if (r < 0.09 && !near(bx, bz)) cluster(['Barrel_01', 'Barrel_02', 'wooden_crate_02', 'old_tyre', 'metal_jerrycan', 'cement_bag', 'propane_tank'], bx, bz, rng.int(2, 5), 0.9, { y });
                    else if (r < 0.13) K('concrete_road_barrier', yaw);
                    else if (r < 0.16 && !near(bx, bz)) cluster(['trashbag', 'cardboard_box_01'], bx, bz, rng.int(2, 3), 0.6, { y });
                    else if (r < 0.175) Bk(['portable_generator', 'hand_truck', 'tool_cart'], any());
                } else if (offRoad(vx, vz) && !near(vx, vz)) {
                    const [pine, dry] = zones.vegAt(vx, vz);
                    if (r < 0.05) put(dry > 0.2 ? dryRock() : rock(), vx, vz, any(), { s: rng.float(0.6, 1.5), lift: -0.12 });
                    else if (r < 0.08) put(pine > 0.15 ? ['tree_stump_01', 'dead_tree_trunk'] : dry > 0.2 ? 'wild_rooibos_bush' : 'shrub_03', vx, vz, any(), { s: rng.float(0.8, 1.3) });
                }
            }
        }
    }

    // ---------------------------------------------------------------- buildings
    const gabled = new Set();
    for (const g of C.gables) gabled.add(tkey(g.x, g.z));
    for (const b of C.boxes) {
        const top = b.y0 + b.h, g = b.y0 + b.bury;
        if (b.h - b.bury < 2.5) continue;
        const flat = !gabled.has(tkey(b.x, b.z));
        // plant on flat roofs
        if (flat && !HOMES.has(b.style) && !BARE.has(b.style) && b.w > 8 && b.d > 8 && rng.chance(0.55)) {
            const n = Math.min(4, 1 + Math.floor(b.w * b.d / 260));
            const along = b.w > b.d;
            const ox = rng.float(-0.25, 0.25) * b.w, oz = rng.float(-0.25, 0.25) * b.d;
            for (let k = 0; k < n; k++) put('exterior_aircon_unit', b.x + ox + (along ? k * 2.3 : 0), b.z + oz + (along ? 0 : k * 2.3), along ? 0 : Math.PI / 2, { y: top, soft: true });
        }
        // against the walls
        const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (const [ax, az] of sides) {
            const len = ax ? b.d : b.w;
            const px = b.x + ax * (b.w / 2 + 1.1), pz = b.z + az * (b.d / 2 + 1.1);
            const o = rng.float(-0.4, 0.4) * len;
            const x = px + (ax ? 0 : o), z = pz + (ax ? o : 0);
            if (!offRoad(x, z) || near(x, z) || Math.abs(H(x, z) - g) > 0.8) continue;
            const wall = Math.atan2(ax, az);
            if (INDUSTRIAL.has(b.style)) {
                if (rng.chance(0.5)) cluster(['Barrel_01', 'Barrel_02', 'wooden_crate_02', 'old_military_crate', 'old_tyre', 'old_tyre', 'cardboard_box_01', 'cement_bag', 'propane_tank', 'metal_jerrycan'], x, z, rng.int(3, 7), 1.7, {});
                else if (rng.chance(0.3)) put(['portable_generator', 'industrial_pastic_container', 'tool_cart', 'hand_truck'], x, z, wall, {});
            } else if (HOMES.has(b.style)) {
                const r = rng.next();
                if (r < 0.1) { const cx = b.x + ax * (b.w / 2 + 2.2) + (ax ? 0 : o), cz = b.z + az * (b.d / 2 + 2.2) + (ax ? o : 0); if (offRoad(cx, cz) && offRoad(cx + az * 2, cz + ax * 2) && offRoad(cx - az * 2, cz - ax * 2)) put('covered_car', cx, cz, wall + Math.PI / 2, {}); }
                else if (r < 0.45) cluster(['shrub_03', 'shrub_03', 'fern_02'], x, z, rng.int(1, 3), 1.2, {});
                else if (r < 0.52) put(['planter_box_01', 'potted_plant_01', 'planter_box_02'], x, z, wall + Math.PI / 2, {});
                else if (r < 0.56) put('garden_gnome', x, z, wall, {});
            } else if (rng.chance(0.18)) cluster(['trashbag', 'trashbag', 'cardboard_box_01', 'Barrel_01', 'plastic_crate_01', 'wooden_crate_01'], x, z, rng.int(2, 4), 0.9, {});
        }
    }

    // ---------------------------------------------------------------- lots
    for (const gr of C.ground) {
        const w = gr.x1 - gr.x0, d = gr.z1 - gr.z0, area = w * d;
        const rnd = (m = 2) => [rng.float(gr.x0 + m, gr.x1 - m), rng.float(gr.z0 + m, gr.z1 - m)];
        const tries = (n, fn) => { for (let k = 0; k < n; k++) { const [x, z] = rnd(); if (offRoad(x, z) && !near(x, z)) fn(x, z); } };
        if (w < 6 || d < 6) continue;
        if (gr.type === 'park' || gr.type === 'grass') {
            tries(Math.min(10, Math.ceil(area / 1800)), (x, z) => put(rng.chance(0.5) ? 'wooden_picnic_table' : 'painted_wooden_bench', x, z, any(), {}));
            tries(Math.min(60, Math.ceil(area / 220)), (x, z) => cluster(['shrub_03', 'shrub_03', 'fern_02'], x, z, rng.int(1, 3), 1.5, { }));
            tries(Math.min(8, Math.ceil(area / 2500)), (x, z) => put(rock(), x, z, any(), { s: rng.float(0.5, 1.2), lift: -0.1 }));
            tries(Math.min(12, Math.ceil(area / 1200)), (x, z) => { if (put('street_lamp_01', x, z, any(), {})) C.lights.push({ x, y: H(x, z) + 3.55, z, kind: 'lamp', small: true, gy: H(x, z) }); });
        } else if (gr.type === 'lawn') {
            // a private garden: a few shrubs, now and then a gnome
            tries(Math.min(3, Math.ceil(area / 700)), (x, z) => cluster(['shrub_03', 'shrub_03', 'fern_02'], x, z, rng.int(1, 2), 1.2, {}));
            if (rng.chance(0.05)) tries(1, (x, z) => put('garden_gnome', x, z, any(), {}));
        } else if (gr.type === 'plaza' || gr.type === 'cobble') {
            tries(Math.min(12, Math.ceil(area / 300)), (x, z) => put(rng.chance(0.6) ? ['planter_box_01', 'planter_box_02', 'potted_plant_01'] : 'outdoor_table_chair_set_01', x, z, rng.int(0, 3) * Math.PI / 2, {}));
            tries(Math.min(8, Math.ceil(area / 700)), (x, z) => { if (put('street_lamp_01', x, z, any(), {})) C.lights.push({ x, y: H(x, z) + 3.55, z, kind: 'lamp', small: true, gy: H(x, z) }); });
        } else if (gr.type === 'dirt' || gr.type === 'concrete' || gr.type === 'apron') {
            tries(Math.min(14, Math.ceil(area / 500)), (x, z) => cluster(['Barrel_01', 'Barrel_02', 'wooden_crate_02', 'old_military_crate', 'old_tyre', 'concrete_road_barrier', 'cardboard_box_01', 'cement_bag', 'industrial_pastic_container'], x, z, rng.int(2, 5), 2.0, {}));
        } else if (gr.type === 'forest') {
            tries(Math.min(40, Math.ceil(area / 300)), (x, z) => put(rng.pick(['fern_02', 'fern_02', 'tree_stump_01', 'dead_tree_trunk', rock()]), x, z, any(), { s: rng.float(0.7, 1.3) }));
        } else if (gr.type === 'desert') {
            tries(Math.min(20, Math.ceil(area / 900)), (x, z) => put(rng.chance(0.6) ? dryRock() : rng.chance(0.5) ? 'wild_rooibos_bush' : 'quiver_tree_02', x, z, any(), { s: rng.float(0.7, 1.4), lift: -0.1 }));
        }
    }

    // ---------------------------------------------------------------- open land
    const STEP = 22;
    const gx0 = WORLD.x0 + 40, gz0 = WORLD.z0 + 40;
    const a0 = chunk ? Math.ceil((C.x0 - gx0) / STEP) : 0, a1 = chunk ? Math.ceil((C.x0 + C.size - gx0) / STEP) : 0;
    const b0 = chunk ? Math.ceil((C.z0 - gz0) / STEP) : 0, b1 = chunk ? Math.ceil((C.z0 + C.size - gz0) / STEP) : 0;
    for (let b = b0; b < b1; b++) for (let a = a0; a < a1; a++) {
        const x = gx0 + a * STEP, z = gz0 + b * STEP;
        const px = x + rng.float(-9, 9), pz = z + rng.float(-9, 9), r = rng.next();
        if (zones.classAt(px, pz) !== ZONE.OPEN || !offRoad(px, pz) || near(px, pz)) continue;
        const h = H(px, pz);
        if (h < 2.5) continue;
        const [pine, dry, broad] = zones.vegAt(px, pz);
        if (pine > 0.15) {
            if (r < 0.45) cluster(['fern_02'], px, pz, rng.int(1, 3), 1.8, { s: rng.float(0.9, 1.5) });
            else if (r < 0.55) put(['tree_stump_01', 'dead_tree_trunk'], px, pz, any(), { s: rng.float(0.8, 1.4) });
            else if (r < 0.68) put(rock(), px, pz, any(), { s: rng.float(0.6, 2.2), lift: -0.15 });
        } else if (dry > 0.15) {
            if (r < 0.3) put(dryRock(), px, pz, any(), { s: rng.float(0.5, 2.0), lift: -0.12 });
            else if (r < 0.5) put('wild_rooibos_bush', px, pz, any(), { s: rng.float(0.8, 1.6) });
            else if (r < 0.62) put('quiver_tree_02', px, pz, any(), { s: rng.float(0.8, 1.3) });
        } else if (r < 0.14) put('shrub_03', px, pz, any(), { s: rng.float(0.8, 1.4) });
        else if (r < 0.2 + broad * 0.2) put(rock(), px, pz, any(), { s: rng.float(0.5, 1.6), lift: -0.12 });
        else if (r < 0.26) put('fern_02', px, pz, any(), { s: rng.float(0.9, 1.4) });
    }

    // ---------------------------------------------------------------- water's edge
    // life rings along a pier's rail, marker buoys where the water is a few metres deep
    const pier = !chunk && C.landmarks && C.landmarks.pier;
    if (pier) {
        for (let z = pier.z0 + 6; z < pier.z1 - 2; z += 18) for (const sgn of [-1, 1]) put('lifebuoy', pier.x + sgn * (pier.w / 2 - 0.25), z, sgn > 0 ? Math.PI / 2 : -Math.PI / 2, { y: pier.y + 0.55, soft: true });
    }
    if (!chunk) for (let z = WORLD.z0 + 60; z < WORLD.z1 - 60; z += 110) for (let x = WORLD.x0 + 60; x < WORLD.x1 - 60; x += 110) {
        const px = x + rng.float(-40, 40), pz = z + rng.float(-40, 40), h = plan.heightRaw(px, pz);
        if (h < -3.5 && h > -9 && rng.chance(0.3)) put('ocean_buoy', px, pz, any(), { y: -0.75, soft: true });
    }
    return out;
}
