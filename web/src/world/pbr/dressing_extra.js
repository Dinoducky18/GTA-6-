// Where the props of round 10 go (the models marked x: 1 in web/tools/assets.config.mjs,
// only in the full build, read after the game has started: world/pbr/stream.js). The same
// way as world/pbr/dressing.js, by rule from what is at a spot, never from a coordinate:
//   pavements   coffee carts and street seating in the centre, plants in pots at the
//               shop fronts of the centre and the old town, bar stools at the cafe tables
//               and display stands out front in the old town,
//               barriers, barrels and crates in industry, plants at the kerb where people live
//   walls       a security camera high on the corners of the centre's buildings
//   parks       street seating, the second street lamp, shrubs; plants in pots on plazas
//   shores      rocks, stones and tufts of grass along the water line, leaning island
//               trees above the beaches and on the Keys (the Keys' own part of the map)
//   marinas     barrels, crates and life jackets on the quays, red and green channel
//               markers in the water off them (districts of the kinds marina, port, docks)
//   swamp       roots, fallen trunks, stumps, bark and tufts of grass on the Everglades'
//               hammocks and banks (where world/plan.js says the swamp is)
//   open land   the new shrubs, weeds and rocks among the old ones
// It is given what world/pbr/dressing.js placed in the chunk, so that nothing stands in
// the same spot, and its own seeded random numbers (the old layout does not move).
// Returns { modelId: [items] } like dress().

import { ROAD_BY_ID, DISTRICTS, D, inKeepClear } from '../plan.js';
import { inKeysZone } from '../keys/keysplan.js';
import { Rng } from '../../core/rng.js';
import { ZONE } from './zones.js';

// How each model sits (yaw to add so that its front faces +z, scale).
export const EXTRA_FIT = {
    modular_street_seating: { s: 1.0 }, street_lamp_02: { s: 1.0 }, concrete_road_barrier_02: { s: 1.1 }, CoffeeCart_01: { s: 1.0 },
    security_camera_01: { s: 1.4 }, life_jacket: { s: 1.0 }, lateral_sea_marker: { s: 0.8 }, wooden_barrels_01: { s: 1.0 }, barrel_03: { s: 1.0 },
    plastic_crate_02: { s: 1.0 }, wooden_display_shelves_01: { s: 1.0 }, potted_plant_02: { s: 1.0 }, potted_plant_04: { s: 1.2 }, planter_box_03: { s: 1.3 }, planter_pot_clay: { s: 1.6 },
    island_tree_01: { s: 1.0 }, island_tree_02: { s: 1.0 }, shrub_01: { s: 1.0 }, shrub_04: { s: 1.0 }, weed_plant_02: { s: 1.0 }, grass_medium_01: { s: 1.0 },
    root_cluster_01: { s: 1.0 }, dead_tree_trunk_02: { s: 1.0 }, tree_stump_02: { s: 1.0 }, bark_debris_01: { s: 1.0 },
    namaqualand_boulder_04: { s: 1.0 }, rock_09: { s: 1.0 }, rock_07: { s: 1.0 }, stone_01: { s: 1.0 }, bar_chair_round_01: { s: 1.0 },
};
// What a car cannot drive through (radius, height).
export const EXTRA_SOLID = { CoffeeCart_01: [0.9, 1.6], concrete_road_barrier_02: [0.7, 0.8], island_tree_01: [0.35, 4], island_tree_02: [0.35, 4], modular_street_seating: [0.8, 0.8], dead_tree_trunk_02: [0.5, 0.6], lateral_sea_marker: [0.9, 3] };

const WATERSIDE = new Set(['marina', 'port', 'docks']);
const ROCKS = ['namaqualand_boulder_04', 'rock_09', 'rock_07', 'stone_01'];

export function dressExtra(plan, C, zones, have, density = 1, masks, placed = {}) {
    const out = {};
    if (typeof C.key !== 'number') return out;
    const rng = new Rng((424242 + C.key * 104729) >>> 0);
    const H = (x, z) => plan.heightAt(x, z);
    const road = masks.road, cell = masks.cell;
    const taken = new Map();
    const tkey = (x, z) => Math.floor(x / 2) * 100003 + Math.floor(z / 2);
    const mark = (x, z) => taken.set(tkey(x, z), 1);
    for (const p of C.props) mark(p.x, p.z);
    for (const t of C.trees) mark(t.x, t.z);
    for (const id of Object.keys(placed)) for (const it of placed[id]) mark(it.x, it.z);
    const near = (x, z) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (taken.has(tkey(x + a * 2, z + b * 2))) return true; return false; };
    const offRoad = (x, z) => { const c = cell(x, z); return c >= 0 && !road[c] && C.occ[c] < 2; };
    const any = () => rng.float(0, Math.PI * 2);
    const KO = plan.keepOff || null;
    const put = (id, x, z, rot, opt = {}) => {
        if (Array.isArray(id)) { const ok = id.filter((k) => have[k]); if (!ok.length) return false; id = rng.pick(ok); }
        if (!have[id]) return false;
        if (inKeepClear(x, z)) return false;
        if (density < 1 && rng.next() > density) return false;
        const y = opt.y !== undefined ? opt.y : H(x, z) + (opt.lift || 0);
        if (y < (opt.minY ?? 0.6) && opt.y === undefined) return false;
        const fit = EXTRA_FIT[id] || {};
        // (round 31, hd look: the rule of world/keepoff.js, as in world/pbr/dressing.js)
        if (KO && !/sea_marker|life_jacket|security_camera/.test(id)) {
            const sc = (fit.s || 1) * (opt.s || 1), plant = /tree|shrub|plant|grass|weed|root|stump|bark|boulder|rock|stone|planter/.test(id);
            if (KO.test(x, z, y, (plant ? 0.45 : 0.3) * Math.min(sc, 2.5), plant ? 'tree' : 'prop')) return false;
        }
        (out[id] || (out[id] = [])).push({ x, y, z, rot: rot + (fit.yaw || 0), s: (fit.s || 1) * (opt.s || 1), tilt: 0 });
        if (!opt.soft) mark(x, z);
        return true;
    };
    const kindAt = (x, z) => { const d = plan.district(x, z); return d === D.SEA || !DISTRICTS[d] ? 'sea' : DISTRICTS[d].kind; };

    // ---------------------------------------------------------------- pavements
    for (const e of C.edges || []) {
        const cls = ROAD_BY_ID[e.cls];
        if (cls.walk < 1.5) continue;
        const A = plan.nodes[e.a], B = plan.nodes[e.b];
        const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, rx = -dz, rz = dx, yaw = Math.atan2(dx, dz), hw = cls.width / 2;
        for (const side of [-1, 1]) {
            const face = side > 0 ? yaw - Math.PI / 2 : yaw + Math.PI / 2;
            for (let s = 19; s < e.len - 19; s += 9) {
                const r = rng.next(), j = rng.float(-2.5, 2.5);
                const at = (o) => [A.x + dx * (s + j) + rx * o * side, A.z + dz * (s + j) + rz * o * side];
                const [kx, kz] = at(hw + 0.7), [bx, bz] = at(hw + cls.walk - 0.7);
                const zc = zones.classAt(bx, bz), y = plan.edgeHeight(e, (s + j) / e.len) + 0.18;
                const Bk = (id, o) => !near(bx, bz) && put(id, bx, bz, o === undefined ? face : o, { y });
                const K = (id, o) => !near(kx, kz) && put(id, kx, kz, o === undefined ? face : o, { y });
                if (zc === ZONE.CENTRE) {
                    if (r < 0.025 && cls.walk >= 3.5) Bk('CoffeeCart_01', yaw);
                    else if (r < 0.06 && cls.walk >= 3) Bk('modular_street_seating', yaw);
                    else if (r < 0.12) Bk(['potted_plant_02', 'potted_plant_04', 'planter_box_03'], any());
                } else if (zc === ZONE.OLD) {
                    if (r < 0.07) Bk(['potted_plant_04', 'planter_pot_clay', 'planter_box_03'], any());
                    else if (r < 0.09) Bk('bar_chair_round_01', any());
                    else if (r < 0.11) Bk('wooden_display_shelves_01', face);      // (a grocer's or a junk shop's stand out front, facing the street)
                } else if (zc === ZONE.INDUSTRIAL) {
                    if (r < 0.05) K('concrete_road_barrier_02', yaw);
                    else if (r < 0.09) Bk(['wooden_barrels_01', 'barrel_03', 'plastic_crate_02'], any());
                } else if (zc === ZONE.RESIDENTIAL || zc === ZONE.SUBURB) {
                    if (r < 0.03) Bk(['planter_pot_clay', 'potted_plant_04'], any());
                }
            }
        }
    }

    // ---------------------------------------------------------------- walls: cameras on the centre's corners
    for (const b of C.boxes) {
        if (b.h - b.bury < 6 || zones.classAt(b.x, b.z) !== ZONE.CENTRE || !rng.chance(0.18)) continue;
        const sx = rng.chance(0.5) ? 1 : -1, sz = rng.chance(0.5) ? 1 : -1;
        const x = b.x + sx * (b.w / 2 + 0.12), z = b.z + sz * (b.d / 2 - 0.4);
        put('security_camera_01', x, z, Math.atan2(sx, 0) + sz * 0.6, { y: b.y0 + b.bury + 3.4, soft: true });
    }

    // ---------------------------------------------------------------- parks and plazas
    for (const gr of C.ground) {
        const w = gr.x1 - gr.x0, d = gr.z1 - gr.z0, area = w * d;
        if (w < 8 || d < 8) continue;
        const tries = (n, fn) => { for (let k = 0; k < n; k++) { const x = rng.float(gr.x0 + 2, gr.x1 - 2), z = rng.float(gr.z0 + 2, gr.z1 - 2); if (offRoad(x, z) && !near(x, z)) fn(x, z); } };
        if (gr.type === 'park' || gr.type === 'grass') {
            tries(Math.min(5, Math.ceil(area / 2600)), (x, z) => put('modular_street_seating', x, z, rng.int(0, 3) * Math.PI / 2));
            tries(Math.min(6, Math.ceil(area / 2000)), (x, z) => put('street_lamp_02', x, z, any()));       // (unlit: it may arrive after the chunk's lights were made)
            tries(Math.min(20, Math.ceil(area / 500)), (x, z) => put(['shrub_01', 'shrub_04', 'grass_medium_01'], x, z, any(), { s: rng.float(0.8, 1.2) }));
        } else if (gr.type === 'plaza' || gr.type === 'cobble') {
            tries(Math.min(6, Math.ceil(area / 600)), (x, z) => put(['potted_plant_02', 'planter_box_03', 'planter_pot_clay'], x, z, any()));
        } else if (gr.type === 'lawn') {
            tries(Math.min(2, Math.ceil(area / 900)), (x, z) => put(['shrub_01', 'shrub_04', 'potted_plant_04'], x, z, any()));
        } else if (gr.type === 'dirt' || gr.type === 'concrete' || gr.type === 'apron') {
            tries(Math.min(6, Math.ceil(area / 900)), (x, z) => put(['wooden_barrels_01', 'barrel_03', 'plastic_crate_02', 'concrete_road_barrier_02'], x, z, any()));
        } else if (gr.type === 'sand') {
            tries(Math.min(5, Math.ceil(area / 900)), (x, z) => put(['island_tree_01', 'island_tree_02'], x, z, any(), { s: rng.float(0.8, 1.1) }));
        }
    }

    // ---------------------------------------------------------------- shores, marinas, swamp, open land
    const STEP = 16;
    const a0 = Math.floor(C.x0 / STEP), a1 = Math.floor((C.x0 + C.size) / STEP), b0 = Math.floor(C.z0 / STEP), b1 = Math.floor((C.z0 + C.size) / STEP);
    for (let b = b0; b < b1; b++) for (let a = a0; a < a1; a++) {
        const x = a * STEP + rng.float(1, STEP - 1), z = b * STEP + rng.float(1, STEP - 1), r = rng.next();
        if (near(x, z)) continue;
        const raw = plan.heightRaw(x, z);
        const keys = inKeysZone(x, z), sw = plan.swampAt ? plan.swampAt(x, z) : 0, kind = kindAt(x, z);
        // the water off a quay: channel markers
        if (raw < -2.5 && raw > -9) {
            if (r < 0.025 && (WATERSIDE.has(kindAt(x + 40, z)) || WATERSIDE.has(kindAt(x - 40, z)) || WATERSIDE.has(kindAt(x, z + 40)) || WATERSIDE.has(kindAt(x, z - 40)))) put('lateral_sea_marker', x, z, any(), { y: -0.6, soft: true });
            continue;
        }
        if (!offRoad(x, z)) continue;
        const h = H(x, z);
        if (sw > 0.4) {
            // the Everglades: hammocks and banks above the water
            if (h < 0.15) continue;
            if (r < 0.12) put(['root_cluster_01', 'tree_stump_02', 'dead_tree_trunk_02'], x, z, any(), { s: rng.float(0.8, 1.3), minY: 0.1 });
            else if (r < 0.3) put(['grass_medium_01', 'weed_plant_02', 'bark_debris_01'], x, z, any(), { s: rng.float(0.8, 1.3), minY: 0.1, soft: true });
            continue;
        }
        if (h < 0.7) continue;
        const zc = zones.classAt(x, z);
        const shore = raw < 3.2;
        if (WATERSIDE.has(kind) && zc !== ZONE.OPEN && h < 4) {
            // quays: barrels, crates and life jackets near the water
            if (r < 0.08) { put(['wooden_barrels_01', 'barrel_03', 'plastic_crate_02'], x, z, any()); if (rng.chance(0.4)) put('life_jacket', x + 0.8, z + 0.4, any(), { soft: true }); }
            continue;
        }
        if (keys) {
            if (r < 0.09) put(['island_tree_01', 'island_tree_02'], x, z, any(), { s: rng.float(0.8, 1.15) });
            else if (r < 0.17) put(ROCKS, x, z, any(), { s: rng.float(0.5, 1.4), lift: -0.12 });
            else if (r < 0.24) put(['grass_medium_01', 'weed_plant_02', 'shrub_04'], x, z, any(), { s: rng.float(0.8, 1.3), soft: true });
            continue;
        }
        if (shore) {
            if (r < 0.07) put(ROCKS, x, z, any(), { s: rng.float(0.4, 1.3), lift: -0.12 });
            else if (r < 0.12 && (kind === 'beach' || kind === 'deco' || zc === ZONE.OPEN)) put(['island_tree_01', 'island_tree_02'], x, z, any(), { s: rng.float(0.8, 1.1) });
            else if (r < 0.2) put(['grass_medium_01', 'weed_plant_02'], x, z, any(), { soft: true });
            continue;
        }
        if (zc === ZONE.OPEN) {
            const [pine, dry] = zones.vegAt(x, z);
            if (r < 0.04) put(ROCKS, x, z, any(), { s: rng.float(0.5, 1.6), lift: -0.12 });
            else if (r < 0.09) put(pine > 0.2 ? ['tree_stump_02', 'bark_debris_01'] : dry > 0.2 ? ['weed_plant_02', 'grass_medium_01'] : ['shrub_01', 'shrub_04', 'grass_medium_01'], x, z, any(), { s: rng.float(0.8, 1.3) });
        }
    }
    return out;
}
