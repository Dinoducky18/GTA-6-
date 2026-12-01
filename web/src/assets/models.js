// The embedded 3D props (.glb, three levels of detail each) read with three.js's
// GLTFLoader straight from memory. Every model comes back as
//   { id, size: [x, y, z], cut, lods: [{ geometry, material }, x3] }
// with plain float geometry standing on the ground at the origin, ready to instance.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assetIndex, assetBytesAsync } from './store.js';
import { TEXTURE_TIERS, noteTexture, releaseOnUpload } from './textures.js';
import { loadGlb } from './glb.js';

function shrink(tex, max) {
    const im = tex && tex.image;
    if (!im) return tex;
    const w = im.width, h = im.height;
    if (w > max || h > max) {
        const c = document.createElement('canvas');
        c.width = Math.min(w, max); c.height = Math.min(h, max);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        if (im.close) im.close();
        const t = new THREE.CanvasTexture(c);
        t.flipY = tex.flipY; t.colorSpace = tex.colorSpace; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT;
        t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
        tex.dispose();
        tex = t;
    }
    noteTexture(tex.image.width, tex.image.height);
    return releaseOnUpload(tex);           // (PERF r12: the decoded picture goes once the card has it)
}

function floatGeometry(mesh, node) {
    const parts = [];
    const add = (m) => {
        const g = m.geometry, n = g.attributes.position.count;
        const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
        const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
        const s = node.scale, t = node.position;
        for (let i = 0; i < n; i++) {
            pos[i * 3] = P.getX(i) * s.x + t.x; pos[i * 3 + 1] = P.getY(i) * s.y + t.y; pos[i * 3 + 2] = P.getZ(i) * s.z + t.z;
            const x = N.getX(i), y = N.getY(i), z = N.getZ(i), l = Math.hypot(x, y, z) || 1;
            nor[i * 3] = x / l; nor[i * 3 + 1] = y / l; nor[i * 3 + 2] = z / l;
            if (U) { uv[i * 2] = U.getX(i); uv[i * 2 + 1] = U.getY(i); }
        }
        parts.push({ pos, nor, uv, idx: g.index ? g.index.array : null, material: m.material, n });
    };
    if (mesh.isMesh) add(mesh); else mesh.traverse((o) => { if (o.isMesh) add(o); });
    const nv = parts.reduce((a, p) => a + p.n, 0), ni = parts.reduce((a, p) => a + (p.idx ? p.idx.length : p.n), 0);
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const geo = new THREE.BufferGeometry();
    const materials = [];
    let vo = 0, io = 0;
    for (const p of parts) {
        pos.set(p.pos, vo * 3); nor.set(p.nor, vo * 3); uv.set(p.uv, vo * 2);
        const cnt = p.idx ? p.idx.length : p.n;
        for (let i = 0; i < cnt; i++) idx[io + i] = (p.idx ? p.idx[i] : i) + vo;
        geo.addGroup(io, cnt, materials.length);
        materials.push(p.material);
        vo += p.n; io += cnt;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere(); geo.computeBoundingBox();
    if (materials.length === 1) geo.clearGroups();
    return { geometry: geo, material: materials.length === 1 ? materials[0] : materials };
}

// Every model of the index but the lazy ones (round 10: they are read after the game has
// started, by loadLazyModel, a few a frame; world/pbr/stream.js).
export async function loadModels(tier, step) {
    const ix = assetIndex();
    const out = {};
    for (const m of ix.models) {
        if (m.lazy) continue;
        await loadOne(m, tier, out);
        if (step) step();
    }
    return out;
}
// The ids of the models left for later.
export function lazyModelIds() { const ix = assetIndex(); return ix ? ix.models.filter((m) => m.lazy).map((m) => m.id) : []; }
// One lazy model: its objects added to out ({ name: model }).
export async function loadLazyModel(id, tier, out) {
    const m = assetIndex().models.find((x) => x.id === id);
    if (m) await loadOne(m, tier, out);
    return out;
}

let loader = null;
// (HD edition: src/assets/hdstream.js reads its own models with this, from bytes it fetched)
export async function loadModelBytes(m, bytes, tier, out) { return loadOne(m, tier, out, bytes); }
async function loadOne(m, tier, out, given = null) {
    const T = TEXTURE_TIERS[tier];
    {
        const bytes = given || await assetBytesAsync(`${m.id}.glb`);
        // the project's own .glb reader (assets/glb.js); three.js's loader only if it cannot read a file
        let gltf;
        try { gltf = await loadGlb(bytes); } catch (e) {
            console.warn(`${m.id}.glb: ${e.message}; read with the bundled loader instead`);
            loader = loader || new GLTFLoader();
            gltf = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
        }
        const seen = new Set();
        // materials of one .glb may share a texture: it is shrunk once (the first shrink
        // closes the image, so a second would be left holding an empty one)
        const done = new Map();
        const once = (t, max) => { if (!done.has(t)) done.set(t, shrink(t, max)); return done.get(t); };
        gltf.scene.traverse((o) => {
            if (!o.isMesh) return;
            for (const mat of [].concat(o.material)) {
                if (seen.has(mat)) continue;
                seen.add(mat);
                // (at the middle tier a prop's textures are halved: there are many of them)
                const cap = (t) => Math.max(64, Math.min(T.model, (t.image ? t.image.width : T.model) / (T.modelDiv || 1)));
                if (mat.map) { mat.map = once(mat.map, cap(mat.map)); mat.map.anisotropy = T.aniso; }
                if (mat.normalMap) {
                    if (T.modelMaps) mat.normalMap = once(mat.normalMap, Math.max(64, cap(mat.normalMap) / 2));
                    else { const im = mat.normalMap.image; if (im && im.close) im.close(); mat.normalMap.dispose(); mat.normalMap = null; }       // (PERF r12: closed, not left to the collector)
                }
                // occlusion, roughness and metalness share one image
                const arm = mat.roughnessMap || mat.metalnessMap || mat.aoMap;
                if (arm) {
                    if (T.modelMaps) { const t = once(arm, cap(arm)); if (mat.roughnessMap) mat.roughnessMap = t; if (mat.metalnessMap) mat.metalnessMap = t; if (mat.aoMap) mat.aoMap = t; }
                    else { const im = arm.image; if (im && im.close && im !== (mat.map && mat.map.image)) im.close(); arm.dispose(); mat.roughnessMap = mat.metalnessMap = mat.aoMap = null; mat.roughness = 0.8; mat.metalness = 0.05; }
                }
                mat.envMapIntensity = 0.7;
                if (mat.alphaTest > 0) { mat.alphaTest = 0.4; mat.side = THREE.DoubleSide; }
            }
        });
        for (const obj of m.objects) {
            const lods = [];
            for (let l = 0; l < 3; l++) {
                const node = gltf.scene.getObjectByName(`${obj.name}_lod${l}`);
                if (node) lods.push(floatGeometry(node, node));
            }
            if (!lods.length) continue;
            const name = m.objects.length > 1 ? `${m.id}:${obj.name}` : m.id;
            out[name] = { id: name, size: obj.size, cut: !!obj.cut, lods, lazy: !!m.lazy };
        }
    }
}
