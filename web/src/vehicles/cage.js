// Deforming a vehicle with a cage of control points: the interface for the soft-body
// solver (web/src/physics/softbody*.js). The solver moves a lattice of nodes; every
// visible vertex follows the eight nodes of the lattice cell it sits in (trilinear
// weights, worked out once per mesh when the cage is made).
//
//   const cage = vehicleCage(vehicle)          // made on first use, then kept
//   cage.dims                                  // [5, 4, 5]: nodes across (x), up (y), along (z)
//   cage.rest                                  // Float32Array, 3 numbers a node: where the nodes start
//   cage.index(ix, iy, iz)                     // node number: ix + nx * (iy + ny * iz)
//   cage.hubs                                  // node number of the first wheel hub; hubs follow the lattice
//   cage.apply(nodes)                          // nodes: Float32Array like rest, the nodes' present positions
//   cage.reset()                               // back to the undamaged shape
//
// Positions are in the vehicle's body frame: x to the left, y up, z forwards. For a car
// the origin is on the road midway between the axles; for other vehicles it is the
// origin of their `group`. The solver keeps the frame (the rigid motion of the whole
// vehicle stays in vehicle.group); it hands over node positions relative to it.
//
// Lattice: ix = 0 is the right-hand side (-x), ix = nx-1 the left; iy = 0 the underside;
// iz = 0 the tail, iz = nz-1 the nose. The box the lattice spans is cage.box.
// Wheel hubs come after the lattice, in the order of vehicle.model.wheels (cars: rear
// right, rear left, front right, front left). Moving a hub node moves that wheel.
//
// Parts that can come off stay separate objects: vehicle.parts[name].pivot is an
// Object3D that holds the part's mesh (and its glass); attachments(vehicle) names
// where each is fixed. detachPart(vehicle, name) (carparts.js) takes one off.

import * as THREE from 'three';
import { floorCar, liftPanel } from './groundfit.js';

const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _v = new THREE.Vector3(), _n3 = new THREE.Matrix3();

// A cage over everything under `root` (an Object3D), in root's own coordinates.
// opts: { dims, box: Box3, hubs: [[x, y, z]...], skip: (object) => bool }
export function makeCage(root, opts = {}) {
    const [nx, ny, nz] = opts.dims || [5, 4, 5];
    root.updateMatrixWorld(true);
    _inv.copy(root.matrixWorld).invert();
    const skip = opts.skip || (() => false);
    const meshes = [];
    const box = opts.box ? opts.box.clone() : new THREE.Box3();
    root.traverse((o) => {
        if (!o.isMesh || o.isInstancedMesh || !o.geometry || !o.geometry.attributes.position) return;
        for (let p = o; p && p !== root; p = p.parent) if (skip(p)) return;
        meshes.push(o);
        if (!opts.box) {
            const pos = o.geometry.attributes.position;
            _m.multiplyMatrices(_inv, o.matrixWorld);
            for (let i = 0; i < pos.count; i += 7) box.expandByPoint(_v.fromBufferAttribute(pos, i).applyMatrix4(_m));
        }
    });
    const min = box.min, size = box.getSize(new THREE.Vector3());
    const count = nx * ny * nz, hubs = opts.hubs || [];
    const rest = new Float32Array((count + hubs.length) * 3);
    for (let iz = 0; iz < nz; iz++) for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
        const o = (ix + nx * (iy + ny * iz)) * 3;
        rest[o] = min.x + size.x * ix / (nx - 1); rest[o + 1] = min.y + size.y * iy / (ny - 1); rest[o + 2] = min.z + size.z * iz / (nz - 1);
    }
    hubs.forEach((h, i) => rest.set(h, (count + i) * 3));
    // weights: for each mesh, eight node numbers and eight weights a vertex
    const skins = meshes.map((mesh) => {
        // a mesh that shares its geometry with other vehicles gets its own copy to deform
        if (!mesh.geometry.userData.own) { mesh.geometry = mesh.geometry.clone(); mesh.geometry.userData.own = true; }
        const pos = mesh.geometry.attributes.position, n = pos.count;
        _m.multiplyMatrices(_inv, mesh.matrixWorld);
        const toLocal = new THREE.Matrix3().setFromMatrix4(_m).invert();
        const idx = new Uint8Array(n * 8), w = new Float32Array(n * 8);
        for (let i = 0; i < n; i++) {
            _v.fromBufferAttribute(pos, i).applyMatrix4(_m);
            const fx = Math.min(nx - 1.001, Math.max(0, (_v.x - min.x) / (size.x || 1) * (nx - 1)));
            const fy = Math.min(ny - 1.001, Math.max(0, (_v.y - min.y) / (size.y || 1) * (ny - 1)));
            const fz = Math.min(nz - 1.001, Math.max(0, (_v.z - min.z) / (size.z || 1) * (nz - 1)));
            const ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz), tx = fx - ix, ty = fy - iy, tz = fz - iz;
            for (let c = 0; c < 8; c++) {
                const dx = c & 1, dy = (c >> 1) & 1, dz = (c >> 2) & 1;
                idx[i * 8 + c] = (ix + dx) + nx * ((iy + dy) + ny * (iz + dz));
                w[i * 8 + c] = (dx ? tx : 1 - tx) * (dy ? ty : 1 - ty) * (dz ? tz : 1 - tz);
            }
        }
        return { mesh, idx, w, base: Float32Array.from(pos.array), toLocal: toLocal.elements.slice() };
    });
    const disp = new Float32Array(count * 3);
    const cage = {
        dims: [nx, ny, nz], count, hubs: count, hubCount: hubs.length, rest, nodes: Float32Array.from(rest), box, skins,
        index: (ix, iy, iz) => ix + nx * (iy + ny * iz),
        onApply: null,
        apply(nodes) {
            if (nodes !== cage.nodes) cage.nodes.set(nodes);
            for (let i = 0; i < count * 3; i++) disp[i] = nodes[i] - rest[i];
            for (const s of skins) {
                const pos = s.mesh.geometry.attributes.position.array, b = s.base, e = s.toLocal, n = b.length / 3;
                for (let i = 0; i < n; i++) {
                    let dx = 0, dy = 0, dz = 0;
                    for (let c = 0; c < 8; c++) {
                        const wt = s.w[i * 8 + c];
                        if (wt === 0) continue;
                        const o = s.idx[i * 8 + c] * 3;
                        dx += disp[o] * wt; dy += disp[o + 1] * wt; dz += disp[o + 2] * wt;
                    }
                    pos[i * 3] = b[i * 3] + e[0] * dx + e[3] * dy + e[6] * dz;
                    pos[i * 3 + 1] = b[i * 3 + 1] + e[1] * dx + e[4] * dy + e[7] * dz;
                    pos[i * 3 + 2] = b[i * 3 + 2] + e[2] * dx + e[5] * dy + e[8] * dz;
                }
                s.mesh.geometry.attributes.position.needsUpdate = true;
            }
            if (cage.onApply) cage.onApply(cage);
        },
        reset() { cage.apply(rest); },
        // the offset of wheel i's hub from where it started
        hubOffset(i, out) { const o = (count + i) * 3; return out.set(cage.nodes[o] - rest[o], cage.nodes[o + 1] - rest[o + 1], cage.nodes[o + 2] - rest[o + 2]); },
    };
    return cage;
}

// The cage of a vehicle of any kind (made on first use).
export function vehicleCage(v) {
    if (v.cage) return v.cage;
    if (v.type === 'car' && v.model && v.model.profile) {
        const P = v.model.profile, S = v.model.shape;
        const top = P.box ? P.box.y1 : P.H, hw = (P.box ? Math.max(P.W, P.box.w) : P.W) / 2 + 0.02;
        const box = new THREE.Box3(new THREE.Vector3(-hw, P.clr, S.xMid - P.L), new THREE.Vector3(hw, top, S.xMid));
        v.body.traverse((o) => { if (o.geometry) o.geometry.userData.own = true; });     // a car's meshes are already its own
        const cage = makeCage(v.body, { box, hubs: v.model.wheels.map((w) => [w.x, w.y, w.z]) });
        cage.onApply = () => {
            v.smoothNormals();
            if (v.smoothParts) v.smoothParts();
            keepPanesOut(v);
            v.hubMoved = true;
        };
        v.cage = cage;
    } else {
        const wheels = v.wheelMeshes || [];
        v.cage = makeCage(v.group, { skip: (o) => o.userData && o.userData.rigid, hubs: wheels.map((w) => { const p = (w.pivot || w).position; return [p.x, p.y, p.z]; }) });
    }
    return v.cage;
}

// After the glass has been moved with the body (its vertices are placed again from where they were built):
// panes that were broken out stay out, and (sag) a windscreen that had sagged into the car sags again.
export function keepPanesOut(v, sag = false) {
    const st = v.paneState;
    if (!st || !v.model.panes) return;
    for (const name in st) {
        const level = st[name], pane = v.model.panes[name];
        if (!pane || level < 2) continue;
        const out = name !== 'ws' || level >= 3;
        if (!out && !sag) continue;
        for (let q = 0; q < pane.ranges.length; q++) {
            const r = pane.ranges[q], m = v.paneMesh[r.panel];
            if (!m) continue;
            const p = m.geometry.attributes.position.array;
            if (out) { for (let k = r.at; k < r.at + r.n; k++) { p[k * 3] = p[r.at * 3]; p[k * 3 + 1] = p[r.at * 3 + 1]; p[k * 3 + 2] = p[r.at * 3 + 2]; } continue; }
            // (as carparts.crackPane does it at level 2: most in the middle, none at the frame)
            const c = pane.c, s = pane.size || [1, 0.5, 0.5], hx = Math.max(0.2, s[0] / 2), hy = Math.max(0.1, s[1] / 2);
            for (let k = r.at; k < r.at + r.n; k++) {
                const o = k * 3, u = (p[o] - c[0]) / hx, w = (p[o + 1] - c[1]) / hy;
                const f = Math.max(0, 1 - u * u) * Math.max(0, 1 - w * w);
                p[o + 1] -= 0.05 * f; p[o + 2] -= 0.07 * f;
            }
        }
    }
}

// Move a vehicle's visible mesh to follow displaced cage nodes.
export function deformByCage(v, nodes) { vehicleCage(v).apply(nodes); }

// Where the separate parts of a vehicle are fixed to it (body frame).
export function attachments(v) {
    const out = { wheels: [] };
    const m = v.model;
    if (m && m.wheels) m.wheels.forEach((w, i) => out.wheels.push({ name: 'wheel' + (w.front ? 'F' : 'R') + (w.left ? 'L' : 'R'), index: i, hub: [w.x, w.y, w.z], object: v.wheelMeshes && v.wheelMeshes[i] ? v.wheelMeshes[i].pivot : null }));
    for (const [name, p] of Object.entries(v.parts || {})) {
        const d = p.def, a = { object: p.pivot };
        if (d.hinge) { a.hinge = d.hinge.slice(); a.axis = d.axis.slice(); a.latch = (d.handle || d.centre).slice(); }
        else { a.mount = d.centre.slice(); if (name.startsWith('bumper')) a.mounts = [[-m.profile.W * 0.3, d.centre[1], d.centre[2]], [m.profile.W * 0.3, d.centre[1], d.centre[2]]]; }
        out[name] = a;
    }
    return out;
}

void _n3;

// ------------------------------------------------------------------ the soft-body solver's cage
// The solver in web/src/physics/ (branch web-softbody) has its own lattice: 3 nodes
// across, 4 up and 8 or 9 along, unevenly spaced (it follows the body's outline), node
// (i, j, k) at i + nx * (j + ny * k). Its game hook calls car.setCage(cage, handle) when
// the shape has changed: `cage` are the nodes now, handle.cageRest the nodes undamaged,
// handle.dims the lattice's size, all in the car's body frame. Nothing here assumes the
// sizes: they are read from handle.dims, and the spacing from handle.cageRest.

// Eight nodes and weights for each point, from the lattice's undamaged shape.
export function bindLattice(dims, rest, positions) {
    const [nx, ny, nz] = dims, n = positions.length / 3;
    const idx = new Uint16Array(n * 8), w = new Float32Array(n * 8);
    const at = (i, j, k, c) => rest[(i + nx * (j + ny * k)) * 3 + c];
    // where each slice sits along the car, each row in height and each column across (means over the slice)
    const zs = new Float64Array(nz), ys = new Float64Array(nz * ny), xs = new Float64Array(nz * nx);
    for (let k = 0; k < nz; k++) {
        let z = 0;
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { z += at(i, j, k, 2); ys[k * ny + j] += at(i, j, k, 1) / nx; xs[k * nx + i] += at(i, j, k, 0) / ny; }
        zs[k] = z / (nx * ny);
    }
    // the cell of a sorted (either way) list that holds v, and how far across it
    const seg = (get, m, v, out) => {
        const up = get(m - 1) >= get(0);
        let c = 0;
        while (c < m - 2 && (up ? v > get(c + 1) : v < get(c + 1))) c++;
        const a = get(c), b = get(c + 1);
        out[0] = c; out[1] = Math.min(1, Math.max(0, Math.abs(b - a) < 1e-9 ? 0 : (v - a) / (b - a)));
    };
    const sk = [0, 0], sj = [0, 0], si = [0, 0];
    for (let v = 0; v < n; v++) {
        const x = positions[v * 3], y = positions[v * 3 + 1], z = positions[v * 3 + 2];
        seg((k) => zs[k], nz, z, sk);
        const k0 = sk[0], tz = sk[1];
        seg((j) => ys[k0 * ny + j] * (1 - tz) + ys[(k0 + 1) * ny + j] * tz, ny, y, sj);
        seg((i) => xs[k0 * nx + i] * (1 - tz) + xs[(k0 + 1) * nx + i] * tz, nx, x, si);
        for (let c = 0; c < 8; c++) {
            const di = c & 1, dj = (c >> 1) & 1, dk = (c >> 2) & 1;
            idx[v * 8 + c] = (si[0] + di) + nx * ((sj[0] + dj) + ny * (k0 + dk));
            w[v * 8 + c] = (di ? si[1] : 1 - si[1]) * (dj ? sj[1] : 1 - sj[1]) * (dk ? tz : 1 - tz);
        }
    }
    return { idx, w };
}

// The mesh follows a change of the cage: each vertex moves by what its eight nodes have moved since the mesh last
// followed them (from: the cage then; cage: now). moved: one byte a node, 1 where the node has moved; a vertex
// whose eight nodes have all stayed is left as it is (a crash at the front moves a third of the car). Adding
// the change, not placing the vertex afresh from where it was built, keeps what else has bent the mesh (a fold
// the car took on the cheap model, a windscreen that has sagged). Returns how many vertices were moved.
function skinBy(bind, out, cage, from, moved) {
    const { idx, w } = bind, n = out.length / 3;
    let done = 0;
    for (let v = 0; v < n; v++) {
        const q = v * 8;
        if (!(moved[idx[q]] | moved[idx[q + 1]] | moved[idx[q + 2]] | moved[idx[q + 3]] | moved[idx[q + 4]] | moved[idx[q + 5]] | moved[idx[q + 6]] | moved[idx[q + 7]])) continue;
        done++;
        let dx = 0, dy = 0, dz = 0;
        for (let c = 0; c < 8; c++) {
            const wt = w[q + c];
            if (wt === 0) continue;
            const o = idx[q + c] * 3;
            dx += (cage[o] - from[o]) * wt; dy += (cage[o + 1] - from[o + 1]) * wt; dz += (cage[o + 2] - from[o + 2]) * wt;
        }
        out[v * 3] += dx; out[v * 3 + 1] += dy; out[v * 3 + 2] += dz;
    }
    return done;
}

// car.bindCage(handle, count): the binding of the car's meshes to the solver's lattice, a
// piece at a time. A car has 30,000 to 50,000 vertices and binding them takes 15 to 25 ms
// in one go: a frame lost when it happened inside the first setCage(). The soft-body hook
// calls this every frame with the number of vertices to bind until it returns true;
// setCage() finishes whatever is left.
export function bindSoftCage(car, h, count = Infinity) {
    const key = h.dims.join('x') + ':' + h.cageRest.length;
    let sb = car.softBind;
    if (!sb || sb.key !== key) {
        const list = [];
        // (words: a set of the lattice's nodes takes this many 16-bit words; blocks: for every SKIN_BLOCK
        // vertices of the mesh, the set of nodes they hang on: see applySoftCage)
        const nodes = h.cageRest.length / 3, words = Math.ceil(nodes / 16);      // (round 20: 16-bit words. A 32-bit word with its top bits set is not a small integer to the engine: read back, it was a new number object each time, 22-33 KB a frame while a car was being reshaped)
        const add = (mesh, base, part) => { if (mesh) list.push({ mesh, base, part: part || null, bind: { idx: new Uint16Array(base.length / 3 * 8), w: new Float32Array(base.length / 3 * 8) }, blocks: new Uint16Array(Math.ceil(base.length / 3 / SKIN_BLOCK) * words) }); };
        add(car.body, car.basePos);
        if (car.shellGlass) add(car.shellGlass, Float32Array.from(car.model.glass.attributes.position.array));
        for (const p of Object.values(car.parts || {})) { add(p.mesh, p.base, p); if (p.glass) add(p.glass, Float32Array.from(p.def.glass.attributes.position.array), p); }
        // (round 29) a body from a model file (carglb.js): its body and glass follow the cage too, on a copy of their own.
        // Bound where they are in the car's body frame (the model sits where the generated body sits); the solver's moves
        // are added to them as they are (the model's own scale is within a per cent of 1)
        if (car.glb) {
            car.glb.updateMatrixWorld(true);
            const toCar = new THREE.Matrix4().copy(car.glb.matrixWorld).invert(), off = car.glb.position;
            car.glb.traverse((o) => {
                if (!o.isMesh || !o.userData.glbSoft) return;
                if (!o.geometry.userData.own) { o.geometry = o.geometry.clone(); o.geometry.userData.own = true; }
                const m = new THREE.Matrix4().multiplyMatrices(toCar, o.matrixWorld), a = o.geometry.attributes.position, base = new Float32Array(a.count * 3);
                for (let i = 0; i < a.count; i++) { _c.fromBufferAttribute(a, i).applyMatrix4(m).add(off); base[i * 3] = _c.x; base[i * 3 + 1] = _c.y; base[i * 3 + 2] = _c.z; }
                add(o, base);
                list[list.length - 1].glb = true;
            });
            // its panels (carglb.js hangPieces): in the body frame already, on their panels (a loose one keeps its shape)
            for (const p of Object.values(car.parts || {})) for (const piece of [p.glbBody, p.glbGlass]) {
                if (!piece) continue;
                if (!piece.geometry.userData.own) { piece.geometry = piece.geometry.clone(); piece.geometry.userData.own = true; }
                add(piece, Float32Array.from(piece.geometry.attributes.position.array), p);
                list[list.length - 1].glb = true;
            }
        }
        sb = car.softBind = { key, list, mesh: 0, vert: 0, done: false, words, delta: new Float32Array(nodes * 3), moved: new Uint16Array(words), handle: null, queued: false, again: false, at: -1, sv: 0, cage: null, want: null, touched: false, parts: false };
    }
    if (sb.done) return true;
    const words = sb.words;
    while (sb.mesh < sb.list.length && count > 0) {
        const s = sb.list[sb.mesh], n = s.base.length / 3, m = Math.min(count, n - sb.vert);
        if (m > 0) {
            const part = bindLattice(h.dims, h.cageRest, s.base.subarray(sb.vert * 3, (sb.vert + m) * 3));
            s.bind.idx.set(part.idx, sb.vert * 8); s.bind.w.set(part.w, sb.vert * 8);
            for (let v = 0; v < m; v++) {
                const b = ((sb.vert + v) / SKIN_BLOCK | 0) * words;
                for (let c = 0; c < 8; c++) if (part.w[v * 8 + c] !== 0) { const node = part.idx[v * 8 + c]; s.blocks[b + (node >> 4)] |= 1 << (node & 15); }
            }
            sb.vert += m; count -= m;
        }
        if (sb.vert >= n) { sb.mesh++; sb.vert = 0; }
    }
    sb.done = sb.mesh >= sb.list.length;
    return sb.done;
}

// car.setCage(cage, handle): every full-detail piece of the body (shell with its
// interior, each panel, all the glass) follows the solver's cage.
//
// Moving all 30,000 to 50,000 vertices of a car and smoothing every normal is 4 to 25 ms,
// asked for up to 30 times a second by each soft car during a crash, and by several cars
// in the same frame in a pile-up: the longest frames of a drive. So:
// - the work is queued and done a few thousand vertices a frame by flushSoftCages()
//   (the game calls it once a frame; the car the player is in goes first). A car's shape
//   on screen is then a few frames behind the solver's, in a crash that lasts longer;
// - only what moved is moved: the vertices are taken in blocks of SKIN_BLOCK, each block
//   knowing which of the lattice's nodes it hangs on, and a block none of whose nodes
//   moved (by SKIN_EPS or more since it was last placed) is left as it is, as are the
//   normals of a mesh no block of which moved.
// Without a caller of flushSoftCages() (the studio, a test of this file alone) the work
// is done at once, as before.
const SKIN_BLOCK = 96, SKIN_EPS = 0.0006, SKIN_SLICE = 9000;
const queue = [];
let pumped = false, lastDone = null;

// The vertices are moved by what their nodes have moved since the mesh last followed them (added, not placed
// afresh from where they were built): that keeps what else has bent the mesh (a fold the car took on the cheap
// model, a windscreen that has sagged). A panel that has come loose keeps the shape it had (applySoftState).
// car.softSkin marks that the mesh is following a cage; Car.repair clears it (the mesh is as built again).
// normals: kept for the callers; the normals are smoothed by the queue when a mesh's pass is done.
// Returns how many vertices the last finished pass moved.
export function applySoftCage(car, cage, h, normals = true) {
    bindSoftCage(car, h);
    const sb = car.softBind;
    car.softHandle = h;
    sb.cage = cage; sb.want = h;
    if (sb.queued) { sb.again = true; return sb.lastVerts || 0; }
    sb.queued = true; sb.again = false; sb.at = -1;
    queue.push(car);
    if (!pumped) { while (queue.length) skinStep(queue[0], Infinity); }
    return sb.lastVerts || 0;
}

// What a frame may spend on it: `verts` vertices moved (about a millisecond for 9,000),
// one car at a time, `first` (the player's car) before the others.
export function flushSoftCages(first = null, verts = SKIN_SLICE) {
    pumped = true;
    if (!queue.length) return;
    // (a car half done is finished before the player's car jumps the queue: it is a frame or two)
    // (not twice running: a car that keeps changing shape would keep every other car waiting)
    if (first && lastDone !== first && queue[0] !== first && queue[0].softBind.at < 0) { const i = queue.indexOf(first); if (i > 0) { queue.splice(i, 1); queue.unshift(first); } }
    while (queue.length && verts > 0) verts = skinStep(queue[0], verts);
}

// One slice of a car's pass: returns what is left of the vertex allowance.
// (round 18) the furthest a cage node may move the mesh, metres: more than the deepest crush of a 110 km/h crash
const MAX_NODE_OFF = 1.6;

function skinStep(car, verts) {
    const sb = car.softBind, h = sb.want, d = sb.delta, moved = sb.moved, words = sb.words;
    const diff = sb.diff || (sb.diff = new Float32Array(d.length));
    if (!sb.skin || car.softSkin !== sb.skin) {
        // repaired (or never followed): the mesh is as built, so the cage it last followed is the cage at rest
        sb.skin = car.softSkin = car.softSkin && car.softSkin.key === sb.key ? car.softSkin : { key: sb.key };
        d.fill(0); sb.at = -1;
    }
    if (car.softHandle !== h) {
        // no longer that soft body (repaired, or back on the cheap model): the meshes are not this pass's any more
        sb.at = -1; sb.handle = null; sb.queued = false; sb.again = false;
        queue.shift();
        return verts;
    }
    if (sb.at < 0) {
        // the start of a pass: which nodes moved since the vertices were last placed
        const cage = sb.cage, rest = h.cageRest;
        sb.handle = h;
        moved.fill(0); diff.fill(0);
        let any = false;
        for (let i = 0, n = d.length / 3; i < n; i++) {
            const o = i * 3;
            let x = cage[o] - rest[o], y = cage[o + 1] - rest[o + 1], z = cage[o + 2] - rest[o + 2];
            // (round 18: a cage node flung by a blast, or a broken value, drew the black body out into a long
            // dark spike or a triangle across the view: a node's own movement is never more than MAX_NODE_OFF,
            // and a value that is not a number is no movement)
            // (round 20: `s - s` is 0 only for a finite number; Number.isFinite() and hypot() are calls that box their numbers)
            const sm = x + y + z;
            if (sm - sm !== 0) { x = 0; y = 0; z = 0; }
            const ln = Math.sqrt(x * x + y * y + z * z);
            if (ln > MAX_NODE_OFF) { const k = MAX_NODE_OFF / ln; x *= k; y *= k; z *= k; }
            // (a node that has not moved far enough yet keeps its old place: its small steps add up until they count)
            if (Math.abs(x - d[o]) > SKIN_EPS || Math.abs(y - d[o + 1]) > SKIN_EPS || Math.abs(z - d[o + 2]) > SKIN_EPS) {
                diff[o] = x - d[o]; diff[o + 1] = y - d[o + 1]; diff[o + 2] = z - d[o + 2];
                d[o] = x; d[o + 1] = y; d[o + 2] = z;
                moved[i >> 4] |= 1 << (i & 15); any = true;
            }
        }
        sb.again = false;
        sb.at = any ? 0 : sb.list.length;
        sb.sv = 0; sb.touched = false; sb.parts = false; sb.count = 0; sb.anyTouched = false;
    }
    while (sb.at < sb.list.length && verts > 0) {
        const s = sb.list[sb.at];
        if (s.part && (s.part.softMoved || s.part.gone)) { sb.at++; sb.sv = 0; sb.touched = false; continue; }      // (a panel that has come loose keeps the shape it had: applySoftState)
        const { idx, w } = s.bind, base = s.base, a = s.mesh.geometry.attributes.position, out = a.array, n = base.length / 3;
        let v0 = sb.sv;
        for (; v0 < n && verts > 0; v0 += SKIN_BLOCK) {
            const b = v0 / SKIN_BLOCK;
            let hit = 0;
            for (let k = 0; k < words; k++) hit |= s.blocks[b * words + k] & moved[k];
            if (!hit) continue;
            sb.touched = true;
            const v1 = Math.min(n, v0 + SKIN_BLOCK);
            verts -= v1 - v0;
            sb.count += v1 - v0;
            for (let v = v0; v < v1; v++) {
                let dx = 0, dy = 0, dz = 0;
                for (let c = v * 8, e = c + 8; c < e; c++) {
                    const wt = w[c];
                    if (wt === 0) continue;
                    const o = idx[c] * 3;
                    dx += diff[o] * wt; dy += diff[o + 1] * wt; dz += diff[o + 2] * wt;
                }
                out[v * 3] += dx; out[v * 3 + 1] += dy; out[v * 3 + 2] += dz;
            }
        }
        sb.sv = v0;
        if (v0 < n) break;
        // the mesh is done: its normals (the shell's now, the panels' together at the end). Smoothing a
        // shell's normals is 3 to 8 ms in one piece: nothing more is done in that frame.
        if (sb.touched) {
            a.needsUpdate = true; sb.anyTouched = true;
            if (s.mesh === car.body) { car.smoothNormals(); verts = Math.min(verts, 0); } else if (s.part && s.mesh === s.part.mesh) sb.parts = true;
            else if (s.glb) { s.mesh.geometry.computeVertexNormals(); verts = Math.min(verts, 0); }      // (a model's body: its hard edges are split vertices, they stay hard)
        }
        sb.at++; sb.sv = 0; sb.touched = false;
    }
    if (sb.at >= sb.list.length) {
        // (the panels' normals in a frame of their own, unless this pass has done next to nothing so far)
        if (sb.parts && verts <= 0) return verts;
        if (sb.parts && car.smoothParts) { car.smoothParts(); verts = Math.min(verts, 0); }
        sb.parts = false; sb.at = -1;
        if (sb.anyTouched) { floorCar(car); keepPanesOut(car); }       // (no metal left in the road: groundfit.js)
        sb.lastVerts = sb.count;
        queue.shift(); lastDone = car;
        if (sb.again) queue.push(car); else sb.queued = false;
    }
    return verts;
}

// Once a car's mesh is bound to the cage: one pass over the shell with a cage that has not moved, so that the
// first update of a crash does not run as cold code (17 ms for the first, 2 to 5 ms for the following ones).
export function warmSoftCage(car, h) {
    const sb = car.softBind;
    if (!sb || !sb.done || sb.warm) return;
    sb.warm = true;
    const ones = new Uint8Array(h.cageRest.length / 3).fill(1);
    skinBy(sb.list[0].bind, sb.list[0].mesh.geometry.attributes.position.array, h.cageRest, h.cageRest, ones);
}

// (carparts.smoothSkin, reached through the car so that this file does not import carparts.js, which imports it)
let smoothSkinOf = () => {};
export function setSmoothSkin(f) { smoothSkinOf = f; }

export const SOFT_PARTS = { door_fl: 'doorFL', door_fr: 'doorFR', door_rl: 'doorRL', door_rr: 'doorRR', bonnet: 'bonnet', boot: 'boot', bumper_f: 'bumperF', bumper_r: 'bumperR' };
const _c = new THREE.Vector3(), _h = new THREE.Vector3(), _pq = new THREE.Quaternion(), _q0 = new THREE.Quaternion(), _ax = new THREE.Vector3();

// Every frame while a car is a soft body: its panels take the solver's partState (8
// numbers a part: state 0 attached, 1 open or loose, 2 detached; centroid in the body
// frame; quaternion from its rest attitude), so a door whose latch has broken swings on
// its hinge and one whose hinge has broken falls away; the wheels take camber and toe
// from the axle direction in wheelState (14 numbers a wheel), and a burst tyre shows.
//
// A panel that is still attached is drawn by the cage alone (its vertices follow the cage like the rest of the
// body). From the moment it comes loose it keeps the shape it had then (applySoftCage leaves it alone) and
// moves as the solver's part has moved since that moment: so the crush is not shown twice.
// A bonnet, boot or door whose latch has gone but which the solver holds almost shut (its props and its strap
// keep it within a degree or two) is shown ajar, lifting with the speed and bouncing with the car, so that
// a broken latch can be seen from the driver's seat and from behind.
export function applySoftState(car, dt = 1 / 60) {
    const h = car.softHandle;
    if (!h || !h.parts || !car.parts) return;
    const names = h.partNames || [];
    const vF = car.vel.x * Math.sin(car.yaw) + car.vel.z * Math.cos(car.yaw);
    const aF = dt > 0 && car._swF !== undefined ? Math.max(-30, Math.min(30, (vF - car._swF) / dt)) : 0;
    car._swF = vF;
    for (let i = 0; i < names.length; i++) {
        const p = car.parts[SOFT_PARTS[names[i]]];
        if (!p || p.gone) continue;
        const o = i * 8, state = h.parts[o];
        _c.set(h.parts[o + 1], h.parts[o + 2], h.parts[o + 3]);
        _pq.set(h.parts[o + 4], h.parts[o + 5], h.parts[o + 6], h.parts[o + 7]);
        const hp = p.def.hinge || p.def.centre;
        p.softState = state;        // (what the solver says of it: 0 on, 1 its latch broken and swinging, 2 torn off; carseq.js reads it)
        if (state < 0.5) {
            // attached: remember where the solver has it; the panel stays the game's (a door opened by hand)
            (p.softC0 || (p.softC0 = new THREE.Vector3())).copy(_c);
            (p.softQ0 || (p.softQ0 = new THREE.Quaternion())).copy(_pq);
            if (p.softMoved) { p.softMoved = false; p.swing = 0; p.swingV = 0; p.pivot.quaternion.identity(); p.pivot.position.set(hp[0], hp[1], hp[2]); }
            p.liftStamp = undefined; p.liftPen = 0;
            continue;
        }
        if (!p.softC0) { p.softC0 = new THREE.Vector3(...(p.def.centre || hp)); p.softQ0 = new THREE.Quaternion(); }
        // how it has turned since it came loose
        _pq.multiply(_q0.copy(p.softQ0).invert());
        p.pivot.quaternion.copy(_pq);
        p.pivot.position.copy(_h.set(hp[0], hp[1], hp[2]).sub(p.softC0).applyQuaternion(_pq).add(_c));
        if (state < 1.5 && p.def.hinge && p.def.max) {
            const turned = 2 * Math.acos(Math.min(1, Math.abs(_pq.w)));
            let want = 0, jolt = 0;
            if (turned < 0.15) {
                if (p.name === 'bonnet') { want = Math.min(p.def.max, 0.16 + Math.abs(vF) * 0.035); jolt = -aF * 0.5; }
                else if (p.name === 'boot') { want = 0.22; jolt = aF * 0.45; }
                else { want = 0.14; jolt = Math.abs(aF) * 0.2; }
                want = Math.max(0, want - turned);
            }
            const sw = p.swing || 0, sv = p.swingV || 0, k = Math.min(dt, 0.05);
            p.swingV = sv + ((want - sw) * 40 - sv * 5 + jolt * 3) * k;
            p.swing = sw + p.swingV * k;
            if (p.swing < 0) { p.swing = 0; p.swingV = Math.abs(p.swingV) * 0.3; }
            if (p.swing > p.def.max) { p.swing = p.def.max; p.swingV = -Math.abs(p.swingV) * 0.3; }
            if (p.swing > 1e-4) p.pivot.quaternion.multiply(_q0.setFromAxisAngle(p.def.axis[0] ? _ax.set(1, 0, 0) : _ax.set(0, 1, 0), p.swing * p.def.sign));
        }
        liftPanel(car, p);       // (a panel that hangs or lies in the road is lifted out of it: groundfit.js)
        p.softMoved = true; p.latched = true; p.target = 0; p.angle = 0;
        p.pivot.visible = true;
    }
    if (!h.wheels || !car.wheelMeshes) return;
    const WS = 14;
    for (let i = 0; i < car.wheelMeshes.length; i++) {
        const w = car.model.wheels[i];
        let s = 0;
        for (let k = 0; k < h.nw; k++) if (h.wheelFront[k] === !!w.front && h.wheelLeft[k] === !!w.left) { s = k; break; }
        const o = s * WS, piv = car.wheelMeshes[i].pivot;
        let ax = h.wheels[o + 3], ay = h.wheels[o + 4], az = h.wheels[o + 5];
        if (ax < 0) { ax = -ax; ay = -ay; az = -az; }
        if (Math.hypot(ax, ay, az) > 1e-6) {
            const steer = h.wheels[o + 6], yaw = Math.atan2(-az, ax), camber = Math.atan2(ay, Math.hypot(ax, az));
            // the axle's direction carries steering, toe and camber together (or, if it is given unsteered, toe and camber only)
            piv.rotation.y = Math.abs(yaw - steer) < 0.5 ? yaw : steer + yaw;
            piv.rotation.z = camber;
        }
        if (h.wheels[o + 13] > 1.5 && car.burst && !car.burst[i] && car.burstTyre) car.burstTyre(i);
    }
}
