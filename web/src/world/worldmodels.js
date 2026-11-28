// The street furniture and tree models made in Blender (web/tools/blender/world/, the
// files in web/models/world/, embedded by web/build.mjs as window.__NH_WORLD_GLB).
//
// Each model comes in two levels of detail, `<name>_l0` (Medium and up) and `<name>_l1`
// (Low and Very low). A model's materials carry five numbers (colour, roughness,
// metalness, glow, paint mask; the glTF material's extras.hint) and its vertices the
// occlusion baked in Blender; both are turned here into the per-vertex colour and
// material hints of core/geom.js, so every model draws with the shared prop material
// (world/props.js's hinted material): the same shader program and the same one draw
// call per kind of thing as the box shapes it replaces.
//
//   await loadWorldModels()       before the city is built (main.js); resolves at once if
//                                 the build has no models (the game keeps its box shapes)
//   setWorldLod(quality)          the level of detail for the quality the land is built at
//   worldGeometry(name)           a new merged geometry at that level, or null
//   worldExtras(name)             the node's extras (e.g. a tree's crown clusters), or null

import * as THREE from 'three';
import { loadGlb } from '../assets/glb.js';

const MODELS = new Map();        // name -> [lod0 geometry, lod1 geometry]
const EXTRAS = new Map();
let LOD = 0;

function bytesOf(b64) {
    const bin = atob(b64), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color();

// One node's primitives as one geometry with position, normal, color, aMat, uv (the
// layout of core/geom.js's merge), in metres.
function convert(glb, node, prims) {
    const mats = glb.json.materials || [];
    const parts = [];
    const nm = new THREE.Matrix3().getNormalMatrix(node.matrixWorld);
    for (const { geometry: g, material } of prims) {
        const mi = glb.materials.indexOf(material);
        const def = mi >= 0 ? mats[mi] : {};
        const pbr = def.pbrMetallicRoughness || {};
        const hint = (def.extras && def.extras.hint) || [0, pbr.roughnessFactor ?? 0.7, pbr.metallicFactor ?? 0, def.emissiveFactor ? 1 : 0];
        const base = pbr.baseColorFactor || [1, 1, 1, 1];
        const idx = g.index ? g.index.array : null;
        const P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color;
        const n = idx ? idx.length : P.count;
        const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), mat = new Float32Array(n * 4);
        for (let k = 0; k < n; k++) {
            const i = idx ? idx[k] : k;
            _v.fromBufferAttribute(P, i).applyMatrix4(node.matrixWorld);
            pos[k * 3] = _v.x; pos[k * 3 + 1] = _v.y; pos[k * 3 + 2] = _v.z;
            if (N) { _n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[k * 3] = _n.x; nor[k * 3 + 1] = _n.y; nor[k * 3 + 2] = _n.z; }
            const ao = C ? C.getX(i) : 1;
            col[k * 3] = base[0] * ao; col[k * 3 + 1] = base[1] * (C ? C.getY(i) : 1); col[k * 3 + 2] = base[2] * (C ? C.getZ(i) : 1);
            mat[k * 4] = hint[0]; mat[k * 4 + 1] = hint[1]; mat[k * 4 + 2] = hint[2]; mat[k * 4 + 3] = hint[3];
        }
        parts.push({ pos, nor, col, mat, n, hasN: !!N });
    }
    let total = 0;
    for (const p of parts) total += p.n;
    const out = new THREE.BufferGeometry();
    const A = { position: new Float32Array(total * 3), normal: new Float32Array(total * 3), color: new Float32Array(total * 3), aMat: new Float32Array(total * 4) };
    let o = 0;
    for (const p of parts) { A.position.set(p.pos, o * 3); A.normal.set(p.nor, o * 3); A.color.set(p.col, o * 3); A.aMat.set(p.mat, o * 4); o += p.n; }
    out.setAttribute('position', new THREE.BufferAttribute(A.position, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(A.normal, 3));
    out.setAttribute('color', new THREE.BufferAttribute(A.color, 3));
    out.setAttribute('aMat', new THREE.BufferAttribute(A.aMat, 4));
    out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(total * 2), 2));
    if (parts.some((p) => !p.hasN)) out.computeVertexNormals();
    out.computeBoundingSphere();
    out.computeBoundingBox();
    return out;
}

export async function loadWorldModels(source = (typeof window !== 'undefined' && window.__NH_WORLD_GLB) || {}) {
    for (const [file, b64] of Object.entries(source)) {
        try {
            const glb = await loadGlb(typeof b64 === 'string' ? bytesOf(b64) : b64, {});
            glb.scene.updateMatrixWorld(true);
            (glb.json.nodes || []).forEach((def, i) => {
                if (def.mesh === undefined || !def.name) return;
                const m = /^(.*)_l([01])$/.exec(def.name);
                const name = m ? m[1] : def.name, lod = m ? Number(m[2]) : 0;
                const geo = convert(glb, glb.nodes[i], glb.meshes[def.mesh]);
                const slot = MODELS.get(name) || [];
                slot[lod] = geo;
                MODELS.set(name, slot);
                if (def.extras && Object.keys(def.extras).length) EXTRAS.set(`${name}_l${lod}`, def.extras);
            });
        } catch (e) { console.warn(`world model ${file}.glb could not be read: ${e && e.message}`); }
    }
    return MODELS.size;
}

// Low and Very low get the lighter level of every model; Medium and High the lighter level
// of the kinds that are drawn a long way off (street lamps out to 380-420 m, billboards: a
// hundred or more in view in a city street), the detailed level of the rest; Ultra the
// detailed level of all. (The traffic lights' model is drawn only near the camera,
// world/city.js TLIGHT_NEAR.)
const FAR_REACH = new Set(['lamp', 'billboard']);
let MEDIUM = false;
export function setWorldLod(q) { LOD = q && (q.level === 'low' || q.level === 'verylow' || q.name === 'low') ? 1 : 0; MEDIUM = !!q && (q.name === 'medium' || q.name === 'high'); }
export function worldLod() { return LOD; }
export function hasWorldModel(name) { return MODELS.has(name); }
export function worldGeometry(name, lod = MEDIUM && FAR_REACH.has(name) ? 1 : LOD) {
    const slot = MODELS.get(name);
    if (!slot) return null;
    const g = slot[lod] || slot[0] || slot[1];
    return g ? g.clone() : null;
}
export function worldExtras(name, lod = LOD) { return EXTRAS.get(`${name}_l${lod}`) || EXTRAS.get(`${name}_l0`) || null; }
