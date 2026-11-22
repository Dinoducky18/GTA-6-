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

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PROFILES } from './carprofiles.js';
import { makeCage } from './cage.js';

const models = new Map();       // id -> prepared model
const _box = new THREE.Box3(), _v = new THREE.Vector3(), _m = new THREE.Matrix4();

function bytes(b64) {
    const bin = atob(b64), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out.buffer;
}

// Parse every embedded model before the game starts. Resolves at once if there are none.
export async function loadCarModels(source = (typeof window !== 'undefined' && window.__NH_CAR_GLB) || {}) {
    const loader = new GLTFLoader();
    for (const [name, b64] of Object.entries(source)) {
        const id = name.replace(/\.rev$/, '');
        if (!PROFILES[id]) { console.warn(`car model ${name}.glb: no such id in the catalogue`); continue; }
        try {
            const gltf = await new Promise((res, rej) => loader.parse(typeof b64 === 'string' ? bytes(b64) : b64, '', res, rej));
            models.set(id, prepare(id, gltf.scene, /\.rev$/.test(name)));
        } catch (e) { console.warn(`car model ${name}.glb could not be read: ${e && e.message}`); }
    }
    return models.size;
}
export function hasGlb(id) { return models.has(id); }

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
    return m ? { geometry: m.lods[lod], glass: null, noWheels: !m.wheels || lod === 2 } : null;
}

// Dress a physics car in its model: the generated body, panels and wheels are hidden
// (they still take the dents' arithmetic and carry the physics), the model is shown.
export function applyGlb(car) {
    const m = models.get(car.kind);
    if (!m) return false;
    const inst = m.root.clone(true);
    // this car's own paint
    const paints = new Map();
    inst.traverse((o) => {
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
