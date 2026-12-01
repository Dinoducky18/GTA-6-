// The 3D props on the island: the scattered ones (world/pbr/dressing.js decides where)
// and the street furniture the island already had as box shapes (hydrants, bins,
// benches), which the models take over, keeping their place and their collision.

import { LodField } from './lodfield.js';
import { dress, MODEL_FIT } from './dressing.js';
import { dressExtra, EXTRA_FIT, EXTRA_SOLID } from './dressing_extra.js';
import { PROP } from '../lots.js';
import { hdVariants, hdWantVariants } from '../../assets/hdstream.js';

const QK = { low: 0.5, medium: 0.75, high: 1, ultra: 1.5, hd: 2 };

// The field of one model, made when the first copy turns up.
function fieldFor(city, P, id) {
    const fields = city.pbrFields || (city.pbrFields = new Map());
    let lf = fields.get(id);
    if (lf) return lf;
    const model = P.models[id], q = city.quality;
    const fit = MODEL_FIT[id] || EXTRA_FIT[id] || MODEL_FIT[model.hdOf] || EXTRA_FIT[model.hdOf] || {};
    const size = Math.max(0.3, Math.min(3, Math.max(...model.size) * (fit.s || 1)));
    const k = QK[q.level] || QK[q.name] || 1;
    const far = Math.min(q.propRadius * 1.15, 70 + 95 * size);
    lf = new LodField(city.scene, model, {
        radii: [(10 + 9 * size) * Math.min(1.2, k + 0.2), Math.min(far, 34 + 24 * size), far],
        caps: [Math.round(60 * k), Math.round(220 * k), Math.round(1400 * k)],
        shadows: true,      // (whether a shadow pass runs is the sun's and the renderer's business)
    });
    city.fields.push(lf);
    fields.set(id, lf);
    if (P.hd && hdVariants(id.split(':')[0])) hdWrap(city, P, id, lf);
    return lf;
}

// ---- HD edition (assets/hdstream.js): variants of a model, streamed in by need ----
// The field of a model that has HD variants keeps every chunk's full list of places; a share of them (the
// variant's `share`, picked by a hash of the place, so the same places every time) is drawn by the
// variant's own field once that variant is on the card. A chunk near the camera that holds the model asks
// for its variants. When a variant arrives or leaves, the live chunks' places are split again.
const hash = (x, z) => { let h = Math.imul(Math.round(x * 10) | 0, 73856093) ^ Math.imul(Math.round(z * 10) | 0, 19349663); h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
function hdWrap(city, P, id, lf) {
    const base = id.split(':')[0];
    const full = new Map();         // key -> [items, cx, cz, rad]
    const add = lf.add.bind(lf), remove = lf.remove.bind(lf);
    const vfields = new Map();      // variant model name -> its field
    const split = (key) => {
        const f = full.get(key);
        if (!f) return;
        const [items, cx, cz, rad] = f;
        remove(key);
        for (const vf of vfields.values()) vf.remove(key);
        const variants = (hdVariants(base) || []).filter((m) => m.state === 'in');
        const mine = [], theirs = new Map();
        for (const it of items) {
            const r = hash(it.x, it.z);
            let acc = 0, to = null;
            for (const m of variants) { acc += m.share || 0.3; if (r < acc) { to = m; break; } }
            // (a set of several objects: the variant's first object stands for the base model)
            const name = to && to.names[0];
            if (name && P.models[name]) (theirs.get(name) || theirs.set(name, []).get(name)).push({ ...it, s: (it.s || 1) * hdScale(P.models[id], P.models[name]) });
            else mine.push(it);
        }
        if (mine.length) add(key, mine, cx, cz, rad);
        for (const [name, list] of theirs) {
            let vf = vfields.get(name);
            if (!vf) { P.models[name].hdOf = base; vf = fieldFor(city, P, name); vfields.set(name, vf); }
            vf.add(key, list, cx, cz, rad);
        }
    };
    lf.add = (key, items, cx, cz, rad) => {
        if (!items.length) return;
        full.set(key, [items, cx, cz, rad]);
        const cam = city.hdCam;
        if (!cam || Math.hypot(cx - cam.x, cz - cam.z) < (city.quality.propRadius || 200) + rad) hdWantVariants(base);
        split(key);
    };
    lf.remove = (key) => { full.delete(key); remove(key); for (const vf of vfields.values()) vf.remove(key); };
    lf.hdResplit = () => { for (const key of full.keys()) split(key); };
    lf.hdDrop = (name) => { const vf = vfields.get(name); if (!vf) return; vfields.delete(name); for (const key of full.keys()) vf.remove(key); dropField(city, name, vf); };
    lf.hdNeed = (cx, cz, r) => { for (const f of full.values()) if (Math.hypot(f[1] - cx, f[2] - cz) < r + f[3]) return true; return false; };
    (city.hdBase || (city.hdBase = new Map())).set(id, lf);
    if (!P.hdOnArrive) {
        P.hdOnArrive = (m) => { for (const [bid, f] of city.hdBase) if ((m.of || []).includes(bid.split(':')[0])) f.hdResplit(); };
        // (every two seconds: the models with variants in chunks near the camera ask again; that is what keeps a variant "needed")
        P.hdNeedTick = (cam) => { const r = (city.quality.propRadius || 200); for (const [bid, f] of city.hdBase) if (f.hdNeed(cam.x, cam.z, r)) hdWantVariants(bid.split(':')[0]); };
        P.hdOnEvict = (m) => { for (const [bid, f] of city.hdBase) if ((m.of || []).includes(bid.split(':')[0])) { for (const name of m.names) f.hdDrop(name); f.hdResplit(); } };
    }
}
// the variant drawn at about the size of the model it stands in for
function hdScale(a, b) {
    const sa = Math.max(...a.size), sb = Math.max(...b.size);
    return sb > 0.01 ? Math.max(0.5, Math.min(2, sa / sb)) : 1;
}
function dropField(city, name, lf) {
    const i = city.fields.indexOf(lf);
    if (i >= 0) city.fields.splice(i, 1);
    for (const mesh of new Set(lf.meshes)) { city.scene.remove(mesh); mesh.dispose(); }
    if (city.pbrFields) city.pbrFields.delete(name);
}

// Every model's field made at the start, and its textures sent to the graphics card then:
// a field made, or a texture uploaded, or a shader compiled for the first copy of a model
// met on the road would be a long frame during play.
export function prewarmFields(city, P) {
    const r = city.renderer;
    for (const id of Object.keys(P.models)) {
        const m = P.models[id];
        if (!m || !m.lods || !m.lods.length || m.lazy) continue;
        fieldFor(city, P, id);
        if (r && r.initTexture) for (const lod of m.lods) for (const mat of [].concat(lod.material)) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap']) if (mat && mat[k]) { try { r.initTexture(mat[k]); } catch (e) { /* uploaded on first use */ } }
    }
}

const SWAP = { [PROP.HYDRANT]: 'fire_hydrant', [PROP.BIN]: 'metal_trash_can', [PROP.BENCH]: 'painted_wooden_bench' };

// The land's own hydrants, bins and benches drawn with the models, chunk by chunk.
export function swapField(city, P, type) {
    const id = SWAP[type];
    if (!id || !P.models[id]) return false;
    const fit = MODEL_FIT[id] || {}, s = fit.s || 1;
    const lf = fieldFor(city, P, id);
    const lod = P.models[id].lods[Math.min(1, P.models[id].lods.length - 1)];
    let geo = null;
    const geoFn = () => { if (!geo) { geo = lod.geometry.clone(); geo.scale(s, s, s); if (fit.yaw) geo.rotateY(fit.yaw); } return geo; };
    const mat = Array.isArray(lod.material) ? lod.material[0] : lod.material;
    return {
        attach(key, items, cx, cz, rad) {
            const list = items.map((p) => ({ x: p.x, y: p.y, z: p.z, rot: (p.rot || 0) + (fit.yaw || 0), s, _hid: p._hid }));
            lf.add(`s${key}`, list, cx, cz, rad);
            items.forEach((p, i) => { p.field = lf; p.index = list[i]; p.geoFn = geoFn; p.mat = mat; });
        },
        detach(key) { lf.remove(`s${key}`); },
    };
}

// What a car cannot drive through.
const SOLID = { covered_car: [1.6, 1.4], concrete_road_barrier: [0.7, 0.8], wooden_picnic_table: [1.1, 0.8], quiver_tree_02: [0.35, 4], portable_generator: [0.5, 0.7] };

// Everything the rules scatter in one chunk of the land.
export function scatterChunk(city, P, ch) {
    const q = city.quality;
    const placed = dress(city.plan, ch, P.zones, P.baseHave || P.models, { low: 0.45, medium: 0.75, high: 1, ultra: 1 }[q.name] || 1, P.masks);
    ch.pbrIds = [];
    for (const id of Object.keys(placed)) {
        if (!P.models[id]) continue;
        fieldFor(city, P, id).add(ch.key, placed[id], ch.cx, ch.cz, ch.rad);
        ch.pbrIds.push(id);
        const base = id.split(':')[0];
        const rock = /boulder|rock_moss/.test(base);
        if (!SOLID[base] && !rock) continue;
        for (const it of placed[id]) {
            const size = P.models[id].size;
            const r = rock ? Math.max(size[0], size[2]) * 0.38 * it.s : SOLID[base][0] * (base === 'quiver_tree_02' ? it.s / 3 : 1);
            if (r < 0.45 && rock) continue;
            const c = city.colliders.addCircle(it.x, it.z, r, it.y - 0.5, it.y + (rock ? size[1] * it.s : SOLID[base][1]), {});
            if (ch.colRefs) ch.colRefs.push(c);
        }
    }
    extraChunk(city, P, ch, placed);
}
// The props of round 10 in one chunk (world/pbr/dressing_extra.js), once their models have
// arrived (world/pbr/stream.js says so with P.extrasReady). Given what dress() placed, so
// nothing stands in the same spot; their colliders go with the chunk's own.
export function extraChunk(city, P, ch, placed) {
    if (ch.pbrExtraDone || !P.extrasReady || !ch.pbrIds) return;
    ch.pbrExtraDone = true;
    const q = city.quality;
    if (!placed) placed = dress(city.plan, ch, P.zones, P.baseHave || P.models, { low: 0.45, medium: 0.75, high: 1, ultra: 1 }[q.name] || 1, P.masks);
    const extra = dressExtra(city.plan, ch, P.zones, P.models, { low: 0.4, medium: 0.7, high: 1, ultra: 1 }[q.name] || 1, P.masks, placed);
    for (const id of Object.keys(extra)) {
        if (!P.models[id]) continue;
        const key = `x${ch.key}`;
        fieldFor(city, P, id).add(key, extra[id], ch.cx, ch.cz, ch.rad);
        (ch.pbrExtraIds || (ch.pbrExtraIds = [])).push(id);
        const base = id.split(':')[0], rock = /boulder|rock_0|stone_01/.test(base), solid = EXTRA_SOLID[base];
        if (!solid && !rock) continue;
        const size = P.models[id].size;
        for (const it of extra[id]) {
            const r = rock ? Math.max(size[0], size[2]) * 0.38 * it.s : solid[0];
            if (r < 0.45 && rock) continue;
            const c = city.colliders.addCircle(it.x, it.z, r, it.y - 0.5, it.y + (rock ? size[1] * it.s : solid[1]), {});
            if (ch.colRefs) ch.colRefs.push(c);
        }
    }
}

export function unscatterChunk(city, ch) {
    for (const id of ch.pbrExtraIds || []) { const lf = city.pbrFields.get(id); if (lf) lf.remove(`x${ch.key}`); }
    ch.pbrExtraIds = null; ch.pbrExtraDone = false;
    for (const id of ch.pbrIds || []) { const lf = city.pbrFields.get(id); if (lf) lf.remove(ch.key); }
    ch.pbrIds = null;
}
