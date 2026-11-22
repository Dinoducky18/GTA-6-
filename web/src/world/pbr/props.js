// The 3D props on the island: the scattered ones (world/pbr/dressing.js decides where)
// and the street furniture the island already had as box shapes (hydrants, bins,
// benches), which the models take over, keeping their place and their collision.

import { LodField } from './lodfield.js';
import { dress, MODEL_FIT } from './dressing.js';
import { PROP } from '../lots.js';

const QK = { low: 0.5, medium: 0.75, high: 1, ultra: 1.5 };

function fieldFor(city, P, id, items) {
    const model = P.models[id], q = city.quality;
    const size = Math.max(0.3, Math.min(3, Math.max(...model.size) * ((MODEL_FIT[id] || {}).s || 1)));
    const k = QK[q.name] || 1;
    const far = Math.min(q.propRadius * 1.15, 70 + 95 * size);
    const lf = new LodField(city.scene, model, items, {
        radii: [(10 + 9 * size) * Math.min(1.2, k + 0.2), Math.min(far, 34 + 24 * size), far],
        caps: [Math.round(60 * k), Math.round(220 * k), Math.round(1400 * k)],
        shadows: true,      // (whether a shadow pass runs is the sun's and the renderer's business)
    });
    city.fields.push(lf);
    return lf;
}

const SWAP = { [PROP.HYDRANT]: 'fire_hydrant', [PROP.BIN]: 'metal_trash_can', [PROP.BENCH]: 'painted_wooden_bench' };

// The island's own hydrants, bins and benches drawn with the models. True when taken.
export function swapProps(city, P, type, items) {
    const id = SWAP[type];
    if (!id || !P.models[id] || !items.length) return false;
    const fit = MODEL_FIT[id] || {}, s = fit.s || 1;
    const list = items.map((p) => ({ x: p.x, y: p.y, z: p.z, rot: (p.rot || 0) + (fit.yaw || 0), s }));
    const lf = fieldFor(city, P, id, list);
    const lod = P.models[id].lods[Math.min(1, P.models[id].lods.length - 1)];
    let geo = null;
    const geoFn = () => { if (!geo) { geo = lod.geometry.clone(); geo.scale(s, s, s); if (fit.yaw) geo.rotateY(fit.yaw); } return geo; };
    const mat = Array.isArray(lod.material) ? lod.material[0] : lod.material;
    items.forEach((p, i) => { p.field = lf; p.index = i; p.geoFn = geoFn; p.mat = mat; });
    return true;
}

// Everything the rules scatter. Returns the number of props placed.
export function scatterProps(city, P) {
    const q = city.quality;
    const placed = dress(city.plan, city.C, P.zones, P.models, { low: 0.45, medium: 0.75, high: 1, ultra: 1 }[q.name] || 1);
    let n = 0;
    for (const id of Object.keys(placed)) {
        if (!P.models[id]) continue;
        fieldFor(city, P, id, placed[id]);
        n += placed[id].length;
    }
    city.dressing = placed;
    // what a car cannot drive through
    const SOLID = { covered_car: [1.6, 1.4], concrete_road_barrier: [0.7, 0.8], wooden_picnic_table: [1.1, 0.8], quiver_tree_02: [0.35, 4], portable_generator: [0.5, 0.7] };
    for (const id of Object.keys(placed)) {
        const base = id.split(':')[0];
        const rock = /boulder|rock_moss/.test(base);
        if (!SOLID[base] && !rock) continue;
        for (const it of placed[id]) {
            const size = P.models[id].size;
            const r = rock ? Math.max(size[0], size[2]) * 0.38 * it.s : SOLID[base][0] * (base === 'quiver_tree_02' ? it.s / 3 : 1);
            if (r < 0.45 && rock) continue;
            city.colliders.addCircle(it.x, it.z, r, it.y - 0.5, it.y + (rock ? size[1] * it.s : SOLID[base][1]), {});
        }
    }
    return n;
}
