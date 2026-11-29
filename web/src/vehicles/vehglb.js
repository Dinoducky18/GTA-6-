// The modelled vehicles made in Blender (web/tools/blender/cars/build_vehicles.py): the
// police helicopter, the light aircraft and the boats (vehicles/boat.js BOAT_TYPES[].model:
// boat, jetski, pontoon, sportfish, sailboat, skiff, cruiser). The build embeds
// web/models/cars/<name>.glb as window.__NH_VEH_GLB; each file holds three levels of
// detail as nodes LOD0_<part>, LOD1_<part>, LOD2_<part> (parts: body, and the turning
// pieces rotor, tailrotor, prop with their origin at the hub).
//
// Every mesh is turned into the vertex format of the one car material (carkit.js:
// position, normal, colour, aMat, uv), so a vehicle is drawn by the shader that already
// draws every car: no new shader program, one draw call per part and level. The material
// name of each surface says what it is (PAINT takes the vehicle's paint; GLASS; GLOW_R,
// GLOW_G, GLOW_W always lit; SIREN_R, SIREN_B flash with the siren; LAMP_HEAD a lamp;
// anything else is a plain surface with the material's roughness and metalness), its base
// colour is the colour, and the vertex colour baked in Blender (ambient occlusion)
// darkens it.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const models = new Map();          // name -> { lods: [{ part: { geometry, hub } }] }
const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();

const KIND = { GLASS: [0, 0.05, 0.9, 7], GLOW_R: [0, 0.2, 0, 5], GLOW_G: [0, 0.2, 0, 5], GLOW_W: [0, 0.2, 0, 5], SIREN_R: [0, 0.2, 0, 3], SIREN_B: [0, 0.2, 0, 4], LAMP_HEAD: [0, 0.05, 0.6, 1] };

function bytes(b64) {
    const bin = atob(b64), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out.buffer;
}

export async function loadVehicleModels(source = (typeof window !== 'undefined' && window.__NH_VEH_GLB) || {}) {
    const loader = new GLTFLoader();
    for (const [name, b64] of Object.entries(source)) {
        try {
            const gltf = await new Promise((res, rej) => loader.parse(typeof b64 === 'string' ? bytes(b64) : b64, '', res, rej));
            models.set(name, prepare(gltf.scene));
        } catch (e) { console.warn(`vehicle model ${name}.glb could not be read: ${e && e.message}`); }
    }
    return models.size;
}
export function vehModel(name) { return models.get(name) || null; }

function prepare(scene) {
    scene.updateMatrixWorld(true);
    const lods = [{}, {}, {}];
    for (const node of scene.children) {
        const m = /^LOD(\d)_(\w+?)(\.\d+)?$/.exec(node.name);
        if (!m) continue;
        const lod = +m[1], part = m[2];
        if (!lods[lod]) continue;
        // the hub: the node's own position (the meshes are relative to it)
        const hub = node.position.clone();
        _m.copy(node.matrixWorld).invert();
        const list = [];
        node.traverse((o) => { if (o.isMesh) list.push(o); });
        lods[lod][part] = { geometry: convert(list, _m.clone()), hub };
    }
    return { lods };
}

// meshes (with their materials) -> one geometry in the car format, relative to `toLocal`
function convert(meshes, toLocal) {
    let n = 0;
    for (const o of meshes) n += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), mat = new Float32Array(n * 4);
    let w = 0;
    for (const o of meshes) {
        const g = o.geometry, mt = Array.isArray(o.material) ? o.material[0] : o.material;
        const name = (mt.name || '').replace(/\.\d+$/, '');
        const M = new THREE.Matrix4().multiplyMatrices(toLocal, o.matrixWorld);
        _nm.getNormalMatrix(M);
        const paint = name === 'PAINT';
        const aMat = KIND[name] || (paint ? [1, 0.3, 0.6, 0] : [0, mt.roughness ?? 0.5, mt.metalness ?? 0, 0]);
        const base = paint ? [1, 1, 1] : [mt.color.r, mt.color.g, mt.color.b];
        const lit = aMat[3] > 0;
        const P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, idx = g.index;
        const cnt = idx ? idx.count : P.count;
        for (let i = 0; i < cnt; i++, w++) {
            const v = idx ? idx.getX(i) : i;
            _v.fromBufferAttribute(P, v).applyMatrix4(M);
            pos[w * 3] = _v.x; pos[w * 3 + 1] = _v.y; pos[w * 3 + 2] = _v.z;
            if (N) { _n.fromBufferAttribute(N, v).applyMatrix3(_nm).normalize(); nor[w * 3] = _n.x; nor[w * 3 + 1] = _n.y; nor[w * 3 + 2] = _n.z; }
            const ao = C && !lit ? C.getX(v) : 1;
            col[w * 3] = base[0] * ao; col[w * 3 + 1] = base[1] * ao; col[w * 3 + 2] = base[2] * ao;
            mat[w * 4] = aMat[0]; mat[w * 4 + 1] = aMat[1]; mat[w * 4 + 2] = aMat[2]; mat[w * 4 + 3] = aMat[3];
        }
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setAttribute('aMat', new THREE.BufferAttribute(mat, 4));
    out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    out.computeBoundingSphere();
    return out;
}

// A part at its three levels of detail as one THREE.LOD (placed at the part's hub, so
// that turning it turns the piece about its hub). dist: the distances at which the mid
// and far levels take over.
export function vehLod(name, part, material, dist = [60, 160], shadow = true) {
    const M = models.get(name);
    if (!M || !M.lods[0][part]) return null;
    const lod = new THREE.LOD();
    lod.position.copy(M.lods[0][part].hub);
    [0, dist[0], dist[1]].forEach((d, i) => {
        const p = M.lods[i][part] || M.lods[0][part];
        const mesh = new THREE.Mesh(p.geometry, material);
        mesh.castShadow = shadow; mesh.receiveShadow = false;
        // (each level relative to the LOD0 hub)
        mesh.position.copy(p.hub).sub(M.lods[0][part].hub);
        lod.addLevel(mesh, d);
    });
    return lod;
}

// triangles per level of each part, for the report and the tests
export function vehStats() {
    const out = {};
    for (const [name, M] of models) out[name] = M.lods.map((l) => Object.fromEntries(Object.entries(l).map(([k, p]) => [k, p.geometry.attributes.position.count / 3])));
    return out;
}
