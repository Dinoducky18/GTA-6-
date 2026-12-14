// Car models from files. If the build finds web/assets/cars/<id>.glb it embeds it in the
// page (build.mjs), and here it takes the place of the body the generator would grow for
// that id (the ids are the keys of the catalogue in carprofiles.js: saloon, mustang,
// p911...). Naming and conventions are in web/README.md ("Car models from files").
//
//   - the model is turned so that its longest side lies along the car, scaled so that it
//     is as long as the catalogue says, and stood on the road
//   - wheels are found by name (wheel, tire, tyre, rim in a node's name) or, failing
//     that, by shape and place (four round things at the corners, touching the ground);
//     they are hung on the car's own suspension so they spin, steer and ride the bumps
//   - materials are kept; the paint colour goes on the material called body, paint or
//     carpaint, or else on the one that covers the most of the car
//   - simpler copies for the mid and far levels of detail are made by merging vertices
//     on a grid; they wear the materials' flat colours
//
// (round 29) A game-ready file, made by web/tools/carglb_slim.mjs from a downloaded model, is
// read differently (see prepareReady): its meshes carry the game's own per-vertex surface code
// (_AMAT: paint mask, roughness, metalness, lamp code) and colour, so the car wears the game's
// car material: paint, head, tail and brake lamps, indicators, sirens, dirt all as on a
// generated body. Its wheels are named, its mid copy is in the file (node lod1), and it is
// placed by its wheels on the catalogue's axles. The build gzips the files (gz: prefix): they
// are unpacked here with the browser's own DecompressionStream.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PROFILES } from './carprofiles.js';
import { makeCage } from './cage.js';

const models = new Map();       // id -> prepared model
const credits = new Map();      // (round 29) id -> { title, author, url, licence }: what the file says of where it came from
const _box = new THREE.Box3(), _v = new THREE.Vector3(), _m = new THREE.Matrix4();

function bytes(b64) {
    const bin = atob(b64), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out.buffer;
}

async function gunzip(buf) {
    if (typeof DecompressionStream !== 'function') throw new Error('this browser cannot unpack it (no DecompressionStream)');
    return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

// Parse every embedded model before the game starts. Resolves at once if there are none.
export async function loadCarModels(source = (typeof window !== 'undefined' && window.__NH_CAR_GLB) || {}) {
    const loader = new GLTFLoader();
    for (const [name, data] of Object.entries(source)) {
        const id = name.replace(/\.rev$/, '');
        if (!PROFILES[id]) { console.warn(`car model ${name}.glb: no such id in the catalogue`); continue; }
        try {
            const buf = typeof data !== 'string' ? data : data.startsWith('gz:') ? await gunzip(bytes(data.slice(3))) : bytes(data);
            const gltf = await new Promise((res, rej) => loader.parse(buf, '', res, rej));
            const ready = gltf.scene.getObjectByName('body');
            const x = gltf.userData || {};
            if (x.title && x.author) credits.set(id, { id, title: String(x.title), author: String(x.author), url: String(x.url || ''), licence: String(x.licence || '') });
            models.set(id, ready && ready.isMesh && ready.geometry.attributes._amat ? prepareReady(id, gltf.scene) : prepare(id, gltf.scene, /\.rev$/.test(name)));
        } catch (e) { console.warn(`car model ${name}.glb could not be read: ${e && e.message}`); }
    }
    return models.size;
}
export function hasGlb(id) { return models.has(id); }
// (round 29) The credits of the car models in this copy (CC BY asks for the title, the author, a link and the
// licence): read from the files themselves, shown on the Guide's credits page (ui/guide.js).
export function carCredits() { return [...credits.values()]; }

function prepare(id, scene, reversed) {
    const P = PROFILES[id];
    const root = new THREE.Group();
    root.add(scene);
    scene.updateMatrixWorld(true);
    _box.setFromObject(scene);
    const size = _box.getSize(new THREE.Vector3());
    // the long side along z, the nose to +z
    if (size.x > size.z * 1.15) { scene.rotation.y = Math.PI / 2; }
    if (reversed) scene.rotation.y += Math.PI;
    scene.updateMatrixWorld(true);
    _box.setFromObject(scene);
    _box.getSize(size);
    const k = P.L / size.z;
    scene.scale.multiplyScalar(k);
    scene.updateMatrixWorld(true);
    _box.setFromObject(scene);
    const c = _box.getCenter(new THREE.Vector3());
    const xMid = P.fo + P.wb / 2;
    scene.position.x -= c.x; scene.position.y -= _box.min.y; scene.position.z += (xMid - P.L / 2) - c.z;
    root.updateMatrixWorld(true);
    // wheels: by name, else by shape and place
    const named = [];
    scene.traverse((o) => { if (/wheel|tire|tyre|rim/i.test(o.name) && !named.some((n) => { for (let p = o.parent; p; p = p.parent) if (p === n) return true; return false; })) named.push(o); });
    let cand = named.map((o) => ({ o, box: new THREE.Box3().setFromObject(o) }));
    if (cand.length < 4) {
        cand = [];
        scene.traverse((o) => {
            if (!o.isMesh) return;
            const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), ctr = b.getCenter(new THREE.Vector3());
            const round = Math.abs(s.y - s.z) < 0.25 * s.y, thin = s.x < s.y * 0.75, low = b.min.y < 0.08, side = Math.abs(ctr.x) > P.W * 0.25, sized = s.y > 0.4 && s.y < 1.3;
            if (round && thin && low && side && sized) cand.push({ o, box: b });
        });
    }
    // one for each corner: rear right, rear left, front right, front left (the order of the car's wheels)
    const wheels = [null, null, null, null];
    for (const w of cand) {
        const ctr = w.box.getCenter(new THREE.Vector3());
        const i = (ctr.z > xMid - P.fo - P.wb / 2 + 0 ? 2 : 0) + (ctr.x > 0 ? 1 : 0);
        const j = (ctr.z > 0 ? 2 : 0) + (ctr.x > 0 ? 1 : 0);
        void i;
        if (!wheels[j]) wheels[j] = { node: w.o, centre: ctr, r: (w.box.max.y - w.box.min.y) / 2 };
    }
    const haveWheels = wheels.every(Boolean);
    // the paint: a material named for it, or the one that covers most
    const area = new Map();
    let paint = null;
    scene.traverse((o) => {
        if (!o.isMesh) return;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
            if (/body|paint|carpaint|exterior/i.test(m.name) && !paint) paint = m;
            const pos = o.geometry.attributes.position;
            area.set(m, (area.get(m) || 0) + pos.count);
        }
    });
    if (!paint) { let best = 0; for (const [m, a] of area) if (a > best && !(m.transparent && m.opacity < 0.9)) { best = a; paint = m; } }
    const out = { id, root, wheels: haveWheels ? wheels : null, paint, lods: {} };
    // the simpler copies (wheels left out when the car has its own to turn)
    const skip = new Set();
    if (haveWheels) for (const w of wheels) w.node.traverse((o) => skip.add(o));
    out.lods[0] = cluster(root, skip, P.L / 110, paint);
    out.lods[1] = cluster(root, skip, P.L / 44, paint);
    out.lods[2] = cluster(root, new Set(), P.L / 16, paint);
    return out;
}

// (round 29) A game-ready file (web/tools/carglb_slim.mjs): turned nose to +z and in metres already.
// Its attributes become the game's car format (colour, aMat, uv, float normals); it is scaled so
// that its wheelbase is the catalogue's and placed with its axles on the game's (body z = 0 is
// the middle between the axles, y = 0 the ground, the wheels' centres at the tyre's radius).
const WHEEL_NAMES = /^wheel_(rl|rr|fl|fr)$/;
function gameAttributes(g, m) {
    const p = g.attributes.position, n = p.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), mat = new Float32Array(n * 4), uv = new Float32Array(n * 2);
    // (_amat: the file's bytes, roughness and metalness out of 255; aMat: a geometry already in the game's format)
    const N = g.attributes.normal, C = g.attributes.color, A = g.attributes._amat || g.attributes.aMat, k = g.attributes._amat ? 1 / 255 : 1;
    for (let i = 0; i < n; i++) {
        _v.fromBufferAttribute(p, i);
        if (m) _v.applyMatrix4(m);
        pos[i * 3] = _v.x; pos[i * 3 + 1] = _v.y; pos[i * 3 + 2] = _v.z;
        // planar uv: the lamps' patterns (carmaterial.js) and the glass's cracks read it
        uv[i * 2] = _v.x + _v.z * 0.35; uv[i * 2 + 1] = _v.y;
        if (N) { nor[i * 3] = N.getX(i); nor[i * 3 + 1] = N.getY(i); nor[i * 3 + 2] = N.getZ(i); }
        if (C) { col[i * 3] = C.getX(i); col[i * 3 + 1] = C.getY(i); col[i * 3 + 2] = C.getZ(i); } else col.fill(1, i * 3, i * 3 + 3);
        if (A) { mat[i * 4] = A.getX(i) * k; mat[i * 4 + 1] = A.getY(i) * k; mat[i * 4 + 2] = A.getZ(i) * k; mat[i * 4 + 3] = A.getW(i); }
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setAttribute('aMat', new THREE.BufferAttribute(mat, 4));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (g.index) out.setIndex(new THREE.BufferAttribute(Uint32Array.from(g.index.array), 1));
    if (m) { const nm = new THREE.Matrix3().getNormalMatrix(m); const a = out.attributes.normal; for (let i = 0; i < n; i++) { _v.fromBufferAttribute(a, i).applyMatrix3(nm).normalize(); a.setXYZ(i, _v.x, _v.y, _v.z); } }
    out.computeBoundingSphere();
    return out;
}
function prepareReady(id, scene) {
    const P = PROFILES[id];
    const lod1 = scene.getObjectByName('lod1');
    if (lod1) lod1.removeFromParent();
    scene.updateMatrixWorld(true);
    const view = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.3 });
    const glassView = new THREE.MeshStandardMaterial({ color: 0x161d22, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide });
    scene.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry = gameAttributes(o.geometry, null);
        o.material = o.name === 'glass' ? glassView : view;
        o.userData.glbGlass = o.name === 'glass';
    });
    // the wheels: by name, in the game's order (0 rear right, 1 rear left, 2 front right, 3 front left; left is +x)
    const wheels = [null, null, null, null];
    scene.traverse((o) => {
        if (!o.isMesh || !WHEEL_NAMES.test(o.name)) return;
        const j = (o.position.z > 0 ? 2 : 0) + (o.position.x > 0 ? 1 : 0);
        o.geometry.computeBoundingBox();
        const s = o.geometry.boundingBox.getSize(new THREE.Vector3());
        wheels[j] = { node: o, at: o.position.clone(), r: Math.max(s.y, s.z) / 2 };
    });
    const haveWheels = wheels.every(Boolean);
    let k = 1, dy = 0, dz = 0;
    if (haveWheels) {
        const zf = (wheels[2].at.z + wheels[3].at.z) / 2, zr = (wheels[0].at.z + wheels[1].at.z) / 2, y = wheels.reduce((s, w) => s + w.at.y, 0) / 4;
        const wb = zf - zr;
        if (Math.abs(wb / P.wb - 1) < 0.08) k = P.wb / wb;
        dz = -(zf + zr) / 2 * k; dy = P.wr - y * k;
    } else {
        _box.setFromObject(scene);
        dy = -_box.min.y; dz = P.fo + P.wb / 2 - P.L / 2 - (_box.max.z + _box.min.z) / 2;
    }
    const root = new THREE.Group();
    root.add(scene);
    scene.scale.setScalar(k);
    scene.position.set(0, dy, dz);
    root.updateMatrixWorld(true);
    for (const w of wheels) if (w) { w.centre = new THREE.Vector3().setFromMatrixPosition(w.node.matrixWorld); w.r *= k; }
    // the traffic's copies: the full body and glass (near), the mid copy from the file; far: the generated one
    const near = [], glass = [];
    scene.traverse((o) => { if (o.isMesh && !WHEEL_NAMES.test(o.name)) (o.userData.glbGlass ? glass : near).push(o); });
    const bake = (list) => { if (!list.length) return null; const gs = list.map((o) => gameAttributes(o.geometry, o.matrixWorld)); return gs.length === 1 ? gs[0] : mergeGeometries(gs); };
    const lods = { 0: bake(near), 1: null, 2: null };
    if (lod1 && lod1.isMesh) {
        lod1.position.multiplyScalar(k); lod1.position.add(new THREE.Vector3(0, dy, dz)); lod1.scale.multiplyScalar(k);
        lod1.updateMatrixWorld(true);
        lods[1] = gameAttributes(lod1.geometry, lod1.matrixWorld);
    }
    return { id, root, ready: true, wheels: haveWheels ? wheels : null, paint: null, lods, nearGlass: bake(glass) };
}
function mergeGeometries(list) {
    let nv = 0, ni = 0;
    for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const out = new THREE.BufferGeometry(), idx = new Uint32Array(ni);
    for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['aMat', 4], ['uv', 2]]) {
        const a = new Float32Array(nv * size);
        let o = 0;
        for (const g of list) { a.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
        out.setAttribute(name, new THREE.BufferAttribute(a, size));
    }
    let o = 0, base = 0;
    for (const g of list) {
        const n = g.attributes.position.count;
        if (g.index) for (let i = 0; i < g.index.count; i++) idx[o++] = g.index.array[i] + base; else for (let i = 0; i < n; i++) idx[o++] = i + base;
        base += n;
    }
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    out.computeBoundingSphere();
    return out;
}

// Merge vertices that fall in the same cell of a grid; drop the triangles that collapse.
function cluster(root, skip, cell, paint) {
    const pos = [], col = [], mat = [];
    const acc = new Map();
    const key = (v) => Math.round(v.x / cell) + ',' + Math.round(v.y / cell) + ',' + Math.round(v.z / cell);
    const tris = [];
    root.traverse((o) => {
        if (!o.isMesh || skip.has(o)) return;
        const g = o.geometry, p = g.attributes.position, idx = g.index;
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        const glass = m.transparent && m.opacity < 0.9;
        const c = m.color ? [m.color.r, m.color.g, m.color.b] : [0.5, 0.5, 0.5];
        const hint = m === paint ? [1, 0.3, 0.6, 0] : glass ? [0, 0.05, 0.9, 7] : [0, m.roughness ?? 0.6, m.metalness ?? 0, 0];
        const cc = m === paint ? [1, 1, 1] : glass ? [0.13, 0.17, 0.2] : c;
        const n = idx ? idx.count : p.count;
        const ks = [null, null, null];
        for (let i = 0; i < n; i += 3) {
            for (let k = 0; k < 3; k++) {
                _v.fromBufferAttribute(p, idx ? idx.getX(i + k) : i + k).applyMatrix4(o.matrixWorld);
                const kk = key(_v);
                let a = acc.get(kk);
                if (!a) acc.set(kk, a = [0, 0, 0, 0]);
                a[0] += _v.x; a[1] += _v.y; a[2] += _v.z; a[3]++;
                ks[k] = a;
            }
            if (ks[0] !== ks[1] && ks[1] !== ks[2] && ks[0] !== ks[2]) tris.push([ks[0], ks[1], ks[2], cc, hint]);
        }
    });
    for (const [a, b, c, cc, hint] of tris) for (const q of [a, b, c]) { pos.push(q[0] / q[3], q[1] / q[3], q[2] / q[3]); col.push(cc[0], cc[1], cc[2]); mat.push(hint[0], hint[1], hint[2], hint[3]); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(mat, 4));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
    g.computeVertexNormals();
    return g;
}

// The stand-in for an instanced car at a level of detail, or null if the id has no file.
export function glbBody(id, lod) {
    const m = models.get(id);
    if (!m || !m.lods[lod]) return null;      // (a game-ready file has no far copy: the generated far body is drawn)
    return { geometry: m.lods[lod], glass: lod === 0 && m.nearGlass ? m.nearGlass : null, noWheels: !m.wheels || lod === 2 };
}

// Dress a physics car in its model: the generated body, panels and wheels are hidden
// (they still take the dents' arithmetic and carry the physics), the model is shown.
export function applyGlb(car) {
    const m = models.get(car.kind);
    if (!m) return false;
    const inst = m.root.clone(true);
    // (round 29) a game-ready file wears the car's own material (paint, lamps, dirt) and the car's glass
    if (m.ready) {
        const glassMat = car.glassMat || new THREE.MeshStandardMaterial({ color: 0x161d22, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide });
        inst.traverse((o) => {
            if (!o.isMesh) return;
            if (o.userData.glbGlass) { o.material = glassMat; o.renderOrder = 3; o.castShadow = false; } else { o.material = car.material; o.castShadow = true; }
            o.receiveShadow = true;
            // the body and the glass bend with the soft-body solver's cage (cage.js bindSoftCage: they get a copy of
            // their own then); srcGeo, the shared shape, puts them back on a repair (carparts.js repairParts)
            o.userData.srcGeo = o.geometry;
            o.userData.glbSoft = !WHEEL_NAMES.test(o.name);
        });
    }
    // this car's own paint
    const paints = new Map();
    inst.traverse((o) => {
        if (m.ready) return;
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        const swap = (mt) => { if (mt !== m.paint) return mt; if (!paints.has(mt)) { const c = mt.clone(); paints.set(mt, c); car.glbPaint = c; } return paints.get(mt); };
        o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
    });
    if (car.glbPaint) car.glbPaint.color.copy(car.material.userData.uPaint.value);
    car.body.material = car.body.material.clone();
    car.body.material.visible = false;
    for (const ch of car.body.children) ch.visible = false;
    inst.position.y = -car.cg;
    car.group.add(inst);
    car.glb = inst;
    // wheels on the car's own suspension
    if (m.wheels) {
        const src = [], dst = [];
        m.root.traverse((o) => src.push(o)); inst.traverse((o) => dst.push(o));
        // (round 29) the whole copy's matrices first: the first wheel was measured against the stale ones it was
        // cloned with, so it came out off its axle and swung round it as it turned
        inst.updateMatrixWorld(true);
        m.wheels.forEach((w, i) => {
            const node = dst[src.indexOf(w.node)], wm = car.wheelMeshes[i];
            if (!node || !wm) return;
            node.updateMatrixWorld(true);
            _m.copy(node.matrixWorld);
            inst.updateMatrixWorld(true);
            // keep its shape, put its centre on the axle
            const holder = new THREE.Group();
            holder.applyMatrix4(_m.premultiply(new THREE.Matrix4().copy(inst.matrixWorld).invert()));
            holder.position.sub(w.centre);
            node.parent.remove(node);
            node.position.set(0, 0, 0); node.quaternion.identity(); node.scale.set(1, 1, 1);
            holder.add(node);
            for (const ch of wm.spin.children) ch.visible = false;
            wm.spin.add(holder);
        });
    }
    // dents: the model's own meshes follow a cage of control points (cage.js)
    car.dentGlb = (lp, ld, amount) => {
        const cage = car.glbCage || (car.glbCage = makeCage(inst));
        const n = cage.nodes, R = 0.9 + amount * 2;
        for (let i = 0; i < cage.count; i++) {
            const d = Math.hypot(cage.rest[i * 3] - lp.x, cage.rest[i * 3 + 1] - lp.y, cage.rest[i * 3 + 2] - lp.z);
            if (d > R) continue;
            const push = amount * 1.6 * (1 - d / R) ** 2;
            n[i * 3] += ld.x * push; n[i * 3 + 1] -= push * 0.1; n[i * 3 + 2] += ld.z * push;
        }
        cage.apply(n);
    };
    return true;
}
