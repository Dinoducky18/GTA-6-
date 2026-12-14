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
import { BIKE_LIST, bikeSpec, bikeId } from './bikemodel.js';

const models = new Map();       // id -> prepared model
const bikes = new Map();        // (round 29) bike name -> prepared model (files bike_<id>.glb: bikemodel.js bikeId)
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
        const bike = id.startsWith('bike_') ? Object.keys(BIKE_LIST).find((n) => bikeId(n) === id) : null;
        if (!PROFILES[id] && !bike) { console.warn(`car model ${name}.glb: no such id in the catalogue`); continue; }
        try {
            const buf = typeof data !== 'string' ? data : data.startsWith('gz:') ? await gunzip(bytes(data.slice(3))) : bytes(data);
            const gltf = await new Promise((res, rej) => loader.parse(buf, '', res, rej));
            const ready = gltf.scene.getObjectByName('body');
            const x = gltf.userData || {};
            if (x.title && x.author) credits.set(id, { id, bike, title: String(x.title), author: String(x.author), url: String(x.url || ''), licence: String(x.licence || '') });
            if (bike) { if (ready && ready.geometry.attributes._amat) bikes.set(bike, prepareBike(bike, gltf.scene)); continue; }
            models.set(id, ready && ready.isMesh && ready.geometry.attributes._amat ? prepareReady(id, gltf.scene) : prepare(id, gltf.scene, /\.rev$/.test(name)));
            // (round 29) what of the generated car to keep inside the model (carglb_cars.mjs graft): 'cabin', 'engine'
            models.get(id).graft = Array.isArray(x.graft) ? x.graft.filter((g) => g === 'cabin' || g === 'engine') : [];
        } catch (e) { console.warn(`car model ${name}.glb could not be read: ${e && e.message}`); }
    }
    return models.size;
}
export function hasGlb(id) { return models.has(id); }
// (round 29) a motorbike's model, by its name in BIKE_LIST, or null
export function bikeGlb(name) { return bikes.get(name) || null; }
// A game-ready bike file: on the bike's own axles (bikemodel.js: front wheel at z = wb/2 + 0.02, rear at -wb/2 + 0.02, each
// centre at its tyre's radius), scaled so that its wheelbase is the bike's. Its two wheels apart, to turn on the bike's.
function prepareBike(name, scene) {
    const S = bikeSpec(name);
    const lod1 = scene.getObjectByName('lod1');
    if (lod1) lod1.removeFromParent();
    const glassView = new THREE.MeshStandardMaterial({ color: 0x161d22, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide });
    scene.traverse((o) => { if (!o.isMesh) return; o.geometry = gameAttributes(o.geometry, null); o.userData.glbGlass = o.name === 'glass'; if (o.userData.glbGlass) o.material = glassView; });
    const wf = scene.getObjectByName('wheel_f'), wr = scene.getObjectByName('wheel_r');
    if (!wf || !wr) return null;
    const k = S.wb / Math.max(0.3, wf.position.z - wr.position.z);
    const root = new THREE.Group();
    root.add(scene);
    scene.scale.setScalar(k);
    scene.position.set(0, (S.rF + S.rR) / 2 - (wf.position.y + wr.position.y) / 2 * k, 0.02 - (wf.position.z + wr.position.z) / 2 * k);
    wf.removeFromParent(); wr.removeFromParent();
    return { root, k, front: wf.geometry, rear: wr.geometry };
}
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
        const isGlass = o.name === 'glass' || o.name.startsWith('partglass_');
        o.material = isGlass ? glassView : view;
        o.userData.glbGlass = isGlass;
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

// ------------------------------------------------------------------ (round 29) the rig of a game-ready model
// The model's own doors, bonnet, boot, bumpers and mirrors: the triangles of its body and glass that lie inside the
// box of a generated panel (carbody.js: same frame, same size of car) are cut out into a piece of their own, hung on
// that panel's hinge. The generated panel's logic then works on them: they open and shut, swing when the latch goes,
// come off; the panes crack and break and the lamps go out where the generated ones would. Made once per model.
const LAMP_CODES = new Set([1, 2, 3, 4, 6, 8, 9, 10, 11, 12, 13, 14, 15]);
function partBoxes(model) {
    const out = [];
    // doors first (their skin is what matters most), then the lids, bumpers and mirrors
    const order = (n) => (n.startsWith('door') ? 0 : n === 'bonnet' || n === 'boot' || n === 'tailgate' ? 1 : n.startsWith('bumper') ? 2 : 3);
    for (const [name, d] of Object.entries(model.parts || {}).sort(([a], [b]) => order(a) - order(b))) {
        d.geometry.computeBoundingBox();
        const b = d.geometry.boundingBox.clone();
        if (name.startsWith('door')) {
            // the model's skin may stand a little proud of the generated one: further out, a little up and down
            const out = b.max.x > 0 ? 1 : -1;
            if (out > 0) b.max.x += 0.09; else b.min.x -= 0.09;
            b.min.y -= 0.03; b.max.y += 0.03; b.min.z -= 0.015; b.max.z += 0.015;
        } else if (name.startsWith('mirror')) b.expandByScalar(0.06);
        else { b.min.y -= 0.05; b.max.y += 0.05; b.min.x -= 0.03; b.max.x += 0.03; b.min.z -= 0.02; b.max.z += 0.02; }
        out.push({ name, box: b, h: d.hinge || d.centre || [0, 0, 0] });
    }
    return out;
}
// Split an indexed geometry (in the root's space through matrix m) by the boxes: { rest, [name]: geometry in the body frame }
function splitBy(geo, m, boxes) {
    const pos = geo.attributes.position, n = pos.count, idx = geo.index.array;
    const world = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { _v.fromBufferAttribute(pos, i).applyMatrix4(m); world[i * 3] = _v.x; world[i * 3 + 1] = _v.y; world[i * 3 + 2] = _v.z; }
    const inBox = (b, v) => world[v * 3] >= b.min.x && world[v * 3] <= b.max.x && world[v * 3 + 1] >= b.min.y && world[v * 3 + 1] <= b.max.y && world[v * 3 + 2] >= b.min.z && world[v * 3 + 2] <= b.max.z;
    const lists = new Map();
    for (let t = 0; t < idx.length; t += 3) {
        let key = 'rest';
        for (const B of boxes) if (inBox(B.box, idx[t]) && inBox(B.box, idx[t + 1]) && inBox(B.box, idx[t + 2])) { key = B.name; break; }
        let L = lists.get(key);
        if (!L) lists.set(key, L = []);
        L.push(idx[t], idx[t + 1], idx[t + 2]);
    }
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const out = {};
    for (const [key, L] of lists) {
        const map = new Map(), keep = [];
        const tri = L.map((v) => { let o = map.get(v); if (o === undefined) { o = keep.length; map.set(v, o); keep.push(v); } return o; });
        const g = new THREE.BufferGeometry();
        for (const name of ['position', 'normal', 'color', 'aMat', 'uv']) {
            const a = geo.attributes[name], k = a.itemSize, arr = new Float32Array(keep.length * k);
            keep.forEach((v, i) => { for (let c = 0; c < k; c++) arr[i * k + c] = a.array[v * k + c]; });
            g.setAttribute(name, new THREE.BufferAttribute(arr, k));
        }
        if (key !== 'rest') {
            // a piece in the body frame (it hangs on its panel's pivot, the generated panel's way)
            const P = g.attributes.position, N = g.attributes.normal;
            keep.forEach((v, i) => { P.setXYZ(i, world[v * 3], world[v * 3 + 1], world[v * 3 + 2]); _v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); N.setXYZ(i, _v.x, _v.y, _v.z); });
        }
        g.setIndex(new THREE.BufferAttribute(Uint32Array.from(tri), 1));
        g.computeBoundingSphere();
        out[key] = g;
    }
    return out;
}
function rigFor(m, model) {
    if (m.rig !== undefined) return m.rig;
    m.rig = null;
    if (!model || !model.parts || model.lod !== 0) return null;
    const body = m.root.getObjectByName('body'), glass = m.root.getObjectByName('glass');
    if (!body) return null;
    m.root.updateMatrixWorld(true);
    // the file's own panels (carglb_slim.mjs cut them: part_<name>, partglass_<name>), else cut here by the boxes
    const own = [];
    m.root.traverse((o) => { if (o.isMesh && /^part(glass)?_/.test(o.name)) own.push(o); });
    let rig;
    if (own.length) {
        rig = { body: body.geometry, glass: glass ? glass.geometry : null, pieces: {}, panes: {}, lamps: [], toRoot: { body: body.matrixWorld.clone(), glass: glass ? glass.matrixWorld.clone() : null }, own: true };
        for (const o of own) {
            const name = o.name.replace(/^part(glass)?_/, ''), d = model.parts[name];
            if (!d) continue;
            const pc = rig.pieces[name] || (rig.pieces[name] = { body: null, glass: null, h: d.hinge || d.centre || [0, 0, 0] });
            pc[o.name.startsWith('partglass_') ? 'glass' : 'body'] = gameAttributes(o.geometry, o.matrixWorld);
        }
    } else {
        const boxes = partBoxes(model);
        const B = splitBy(body.geometry, body.matrixWorld, boxes), G = glass ? splitBy(glass.geometry, glass.matrixWorld, boxes) : {};
        rig = { body: B.rest || new THREE.BufferGeometry(), glass: G.rest || null, pieces: {}, panes: {}, lamps: [], toRoot: { body: body.matrixWorld.clone(), glass: glass ? glass.matrixWorld.clone() : null } };
        for (const b of boxes) if (B[b.name] || G[b.name]) rig.pieces[b.name] = { body: B[b.name] || null, glass: G[b.name] || null, h: b.h };
    }
    // the panes: each glass vertex to the nearest of the generated panes (by its centre)
    const panes = Object.entries(model.panes || {});
    const glassOf = (key) => (key === 'rest' ? [rig.glass, rig.toRoot.glass] : [rig.pieces[key] && rig.pieces[key].glass, null]);
    for (const key of ['rest', ...Object.keys(rig.pieces)]) {
        const [g, mm] = glassOf(key);
        if (!g || !panes.length) continue;
        const P = g.attributes.position, lists = {};
        for (let i = 0; i < P.count; i++) {
            _v.fromBufferAttribute(P, i); if (mm) _v.applyMatrix4(mm);
            let best = null, bd = 1.6;
            for (const [name, pn] of panes) { const d = Math.hypot(pn.c[0] - _v.x, pn.c[1] - _v.y, pn.c[2] - _v.z); if (d < bd) { bd = d; best = name; } }
            if (best) (lists[best] || (lists[best] = [])).push(i);
        }
        for (const [name, L] of Object.entries(lists)) (rig.panes[name] || (rig.panes[name] = [])).push({ key, idx: Uint32Array.from(L) });
    }
    // the lamps: each lamp-coded vertex to the nearest generated lamp
    const lamps = model.lamps || [];
    rig.lamps = lamps.map(() => []);
    const bodyOf = (key) => (key === 'rest' ? [rig.body, rig.toRoot.body] : [rig.pieces[key] && rig.pieces[key].body, null]);
    for (const key of ['rest', ...Object.keys(rig.pieces)]) {
        const [g, mm] = bodyOf(key);
        if (!g || !g.attributes.aMat || !lamps.length) continue;
        const P = g.attributes.position, A = g.attributes.aMat, lists = {};
        for (let i = 0; i < P.count; i++) {
            if (!LAMP_CODES.has(Math.round(A.getW(i)) % 32)) continue;
            _v.fromBufferAttribute(P, i); if (mm) _v.applyMatrix4(mm);
            let best = -1, bd = 0.9;
            lamps.forEach((l, j) => { const d = Math.hypot(l.pos[0] - _v.x, l.pos[1] - _v.y, l.pos[2] - _v.z); if (d < bd) { bd = d; best = j; } });
            if (best >= 0) (lists[best] || (lists[best] = [])).push(i);
        }
        for (const [j, L] of Object.entries(lists)) rig.lamps[+j].push({ key, idx: Uint32Array.from(L) });
    }
    m.rig = rig;
    return rig;
}
// a mesh's own copy of its geometry, before this car changes it (dents, broken lamps and panes)
function own(mesh) { if (!mesh.geometry.userData.own) { mesh.geometry = mesh.geometry.clone(); mesh.geometry.userData.own = true; } return mesh.geometry; }

// (round 29) the model's panels on the generated panels' pivots, the generated ones hidden; the hooks for the
// panes, lamps and dents of the pieces (carparts.js crackPane, breakLamp, dentParts call them)
function hangPieces(car, m, inst) {
    const rig = rigFor(m, car.model);
    if (!rig || !car.parts) return;
    const bodyMesh = inst.getObjectByName('body'), glassMesh = inst.getObjectByName('glass');
    // (the file's own panel meshes stay in the copy only where the car has no such panel: they hang on the pivots instead)
    inst.traverse((o) => { if (o.isMesh && /^part(glass)?_/.test(o.name) && rig.pieces[o.name.replace(/^part(glass)?_/, '')]) { o.visible = false; o.userData.glbSoft = false; } });
    bodyMesh.geometry = rig.body; bodyMesh.userData.srcGeo = rig.body;
    if (glassMesh) { if (rig.glass) { glassMesh.geometry = rig.glass; glassMesh.userData.srcGeo = rig.glass; } else glassMesh.visible = false; }
    const meshes = { rest: { body: bodyMesh, glass: glassMesh } };
    for (const [name, pc] of Object.entries(rig.pieces)) {
        const p = car.parts[name];
        if (!p) continue;
        const h = pc.h;
        const add = (geo, glass) => {
            const mesh = new THREE.Mesh(geo, glass ? glassMesh.material : car.material);
            mesh.position.set(-h[0], -h[1], -h[2]);
            mesh.castShadow = !glass; mesh.receiveShadow = true;
            if (glass) mesh.renderOrder = 3;
            mesh.userData.srcGeo = geo; mesh.userData.glbPiece = name;
            mesh.name = (glass ? 'glbglass:' : 'glb:') + name;
            p.pivot.add(mesh);
            return mesh;
        };
        p.glbBody = pc.body ? add(pc.body, false) : null;
        p.glbGlass = pc.glass ? add(pc.glass, true) : null;
        p.glbBase = pc.body ? Float32Array.from(pc.body.attributes.position.array) : null;
        p.mesh.visible = false;
        if (p.glass) p.glass.visible = false;
        p.pivot.visible = !p.gone;
        meshes[name] = { body: p.glbBody, glass: p.glbGlass };
    }
    car.glbRig = { rig, meshes };
    // a pane: 1 cracked (the glass's crack picture: its uv moved, as on the generated panes), 2 broken out
    car.glbPane = (name, level, was) => {
        for (const { key, idx } of rig.panes[name] || []) {
            const mesh = meshes[key] && meshes[key].glass;
            if (!mesh) continue;
            const g = own(mesh);
            if (level === 1 || was === 0) { const uv = g.attributes.uv.array; for (const v of idx) uv[v * 2] += 0.5; g.attributes.uv.needsUpdate = true; }
            if (level >= 2 && (name !== 'ws' || level >= 3)) {
                const p = g.attributes.position.array, v0 = idx[0];
                for (const v of idx) { p[v * 3] = p[v0 * 3]; p[v * 3 + 1] = p[v0 * 3 + 1]; p[v * 3 + 2] = p[v0 * 3 + 2]; }
                g.attributes.position.needsUpdate = true;
            }
        }
    };
    // a lamp out: dark and no longer lit
    car.glbLamp = (i) => {
        for (const { key, idx } of rig.lamps[i] || []) {
            const mesh = meshes[key] && meshes[key].body;
            if (!mesh) continue;
            const g = own(mesh), mt = g.attributes.aMat.array, col = g.attributes.color.array;
            for (const v of idx) { mt[v * 4 + 3] = 0; mt[v * 4 + 1] = 0.5; col[v * 3] *= 0.25; col[v * 3 + 1] *= 0.25; col[v * 3 + 2] *= 0.25; }
            g.attributes.aMat.needsUpdate = true; g.attributes.color.needsUpdate = true;
        }
    };
    // a dent in a piece (the generated panels' dent: carparts.js dentGeometry's way, then its normals)
    car.dentGlbPiece = (p, lp, ld, amount) => {
        if (!p.glbBody || !p.glbBase) return;
        const g = own(p.glbBody), pos = g.attributes.position.array, base = p.glbBase;
        const R = 0.55 + amount * 2.2, R2 = R * R, maxIn = 0.3;
        let hit = false;
        for (let i = 0; i < pos.length; i += 3) {
            const dx = base[i] - lp.x, dy = base[i + 1] - lp.y, dz = base[i + 2] - lp.z, d2 = dx * dx + dy * dy * 1.6 + dz * dz;
            if (d2 > R2) continue;
            hit = true;
            const f = 1 - Math.sqrt(d2) / R, push = amount * f * f * (0.8 + 0.4 * Math.sin(base[i] * 37 + base[i + 2] * 23));
            const was = Math.max(maxIn, Math.hypot(pos[i] - base[i], pos[i + 1] - base[i + 1], pos[i + 2] - base[i + 2]));
            pos[i] += ld.x * push; pos[i + 1] += (ld.y - 0.25) * push * 0.4; pos[i + 2] += ld.z * push;
            const ox = pos[i] - base[i], oy = pos[i + 1] - base[i + 1], oz = pos[i + 2] - base[i + 2], ol = Math.hypot(ox, oy, oz);
            if (ol > was) { const k = was / ol; pos[i] = base[i] + ox * k; pos[i + 1] = base[i + 1] + oy * k; pos[i + 2] = base[i + 2] + oz * k; }
        }
        if (hit) { g.attributes.position.needsUpdate = true; g.computeVertexNormals(); }
    };
}

// (round 29) The generated cabin (seats, dashboard, console, the moving wheel and needles, the clutter) and engine
// bay, kept inside a model whose own are missing or poor (carglb_cars.mjs graft). Cut from the generated shell by
// boxes made from the generated car's own measures: the cabin from the rear window to the windscreen, under the
// roof, inside the sides; the engine bay from the front of the cabin to the nose, under the bonnet.
function graftGeometry(m, car) {
    m.grafted = m.grafted || {};
    if (m.grafted[car.model.id || car.kind] !== undefined) return m.grafted[car.model.id || car.kind];
    const model = car.model, P = car.profile || PROFILES[car.kind], src = car.bodyGeo;
    let out = null;
    if (src && model.panes && P) {
        const ws = model.panes.ws, rw = model.panes.rw, hw = P.W / 2;
        const boxes = [];
        if (m.graft.includes('cabin') && ws) boxes.push(new THREE.Box3(new THREE.Vector3(-hw + 0.1, 0.18, (rw ? rw.c[2] : -P.wb / 2) - 0.1), new THREE.Vector3(hw - 0.1, P.H - 0.07, ws.c[2] + 0.4)));
        if (m.graft.includes('engine') && ws && model.parts && model.parts.bonnet) {
            const bh = model.parts.bonnet.hinge || [0, P.H * 0.75, 0];
            boxes.push(new THREE.Box3(new THREE.Vector3(-hw + 0.14, 0.22, ws.c[2] + 0.4), new THREE.Vector3(hw - 0.14, bh[1] - 0.05, P.fo + P.wb / 2 - 0.3)));
        }
        const pos = src.attributes.position, idx = src.index ? src.index.array : null, nt = (idx ? idx.length : pos.count) / 3;
        const keep = [];
        const at = (t, k) => (idx ? idx[t * 3 + k] : t * 3 + k);
        for (let t = 0; t < nt; t++) {
            let inside = false;
            for (const b of boxes) { inside = [0, 1, 2].every((k) => b.containsPoint(_v.fromBufferAttribute(pos, at(t, k)))); if (inside) break; }
            if (inside) keep.push(at(t, 0), at(t, 1), at(t, 2));
        }
        if (keep.length) {
            const g = new THREE.BufferGeometry();
            for (const name of ['position', 'normal', 'color', 'aMat', 'uv']) {
                const a = src.attributes[name];
                if (!a) continue;
                const k = a.itemSize, arr = new Float32Array(keep.length * k);
                keep.forEach((v, i) => { for (let c = 0; c < k; c++) arr[i * k + c] = a.array[v * k + c]; });
                g.setAttribute(name, new THREE.BufferAttribute(arr, k));
            }
            g.computeBoundingSphere();
            out = g;
        }
    }
    m.grafted[car.model.id || car.kind] = out;
    return out;
}
function graft(car, m) {
    if (!m.graft || !m.graft.length) return;
    const g = graftGeometry(m, car);
    if (g) {
        const mesh = new THREE.Mesh(g, car.material);
        mesh.name = 'glb:graft'; mesh.castShadow = true; mesh.receiveShadow = true;
        car.body.add(mesh);
        car.glbGraft = mesh;
    }
    if (m.graft.includes('cabin')) {
        for (const c of Object.values(car.cockpit || {})) c.visible = true;
        for (const ch of car.body.children) if (ch.name === 'clutter') ch.visible = true;
    }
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
    if (m.ready) { hangPieces(car, m, inst); graft(car, m); }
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
