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
            // panes that were broken out stay out
            for (const [name, st] of Object.entries(v.paneState || {})) {
                if (st < 2 || (name === 'ws' && st < 3)) continue;        // (a sagging windscreen is still there)
                for (const r of v.model.panes[name].ranges) {
                    const m = v.paneMesh[r.panel];
                    if (!m) continue;
                    const p = m.geometry.attributes.position.array;
                    for (let k = r.at; k < r.at + r.n; k++) { p[k * 3] = p[r.at * 3]; p[k * 3 + 1] = p[r.at * 3 + 1]; p[k * 3 + 2] = p[r.at * 3 + 2]; }
                }
            }
            v.hubMoved = true;
        };
        v.cage = cage;
    } else {
        const wheels = v.wheelMeshes || [];
        v.cage = makeCage(v.group, { skip: (o) => o.userData && o.userData.rigid, hubs: wheels.map((w) => { const p = (w.pivot || w).position; return [p.x, p.y, p.z]; }) });
    }
    return v.cage;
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

function skinTo(bind, base, out, cage, rest) {
    const { idx, w } = bind, n = base.length / 3;
    for (let v = 0; v < n; v++) {
        let dx = 0, dy = 0, dz = 0;
        for (let c = 0; c < 8; c++) {
            const wt = w[v * 8 + c];
            if (wt === 0) continue;
            const o = idx[v * 8 + c] * 3;
            dx += (cage[o] - rest[o]) * wt; dy += (cage[o + 1] - rest[o + 1]) * wt; dz += (cage[o + 2] - rest[o + 2]) * wt;
        }
        out[v * 3] = base[v * 3] + dx; out[v * 3 + 1] = base[v * 3 + 1] + dy; out[v * 3 + 2] = base[v * 3 + 2] + dz;
    }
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
        const add = (mesh, base) => { if (mesh) list.push({ mesh, base, bind: { idx: new Uint16Array(base.length / 3 * 8), w: new Float32Array(base.length / 3 * 8) } }); };
        add(car.body, car.basePos);
        if (car.shellGlass) add(car.shellGlass, Float32Array.from(car.model.glass.attributes.position.array));
        for (const p of Object.values(car.parts || {})) { add(p.mesh, p.base); if (p.glass) add(p.glass, Float32Array.from(p.def.glass.attributes.position.array)); }
        sb = car.softBind = { key, list, mesh: 0, vert: 0, done: false };
    }
    if (sb.done) return true;
    while (sb.mesh < sb.list.length && count > 0) {
        const s = sb.list[sb.mesh], n = s.base.length / 3, m = Math.min(count, n - sb.vert);
        if (m > 0) {
            const part = bindLattice(h.dims, h.cageRest, s.base.subarray(sb.vert * 3, (sb.vert + m) * 3));
            s.bind.idx.set(part.idx, sb.vert * 8); s.bind.w.set(part.w, sb.vert * 8);
            sb.vert += m; count -= m;
        }
        if (sb.vert >= n) { sb.mesh++; sb.vert = 0; }
    }
    sb.done = sb.mesh >= sb.list.length;
    return sb.done;
}

// car.setCage(cage, handle): every full-detail piece of the body (shell with its
// interior, each panel, all the glass) follows the solver's cage.
export function applySoftCage(car, cage, h) {
    bindSoftCage(car, h);
    for (const s of car.softBind.list) {
        const a = s.mesh.geometry.attributes.position;
        skinTo(s.bind, s.base, a.array, cage, h.cageRest);
        a.needsUpdate = true;
    }
    car.smoothNormals();
    if (car.smoothParts) car.smoothParts();
    car.softHandle = h;
}

export const SOFT_PARTS = { door_fl: 'doorFL', door_fr: 'doorFR', door_rl: 'doorRL', door_rr: 'doorRR', bonnet: 'bonnet', boot: 'boot', bumper_f: 'bumperF', bumper_r: 'bumperR' };
const _c = new THREE.Vector3(), _h = new THREE.Vector3(), _pq = new THREE.Quaternion();

// Every frame while a car is a soft body: its panels take the solver's partState (8
// numbers a part: state 0 attached, 1 open or loose, 2 detached; centroid in the body
// frame; quaternion from its rest attitude), so a door whose latch has broken swings on
// its hinge and one whose hinge has broken falls away; the wheels take camber and toe
// from the axle direction in wheelState (14 numbers a wheel), and a burst tyre shows.
export function applySoftState(car) {
    const h = car.softHandle;
    if (!h || !h.parts || !car.parts) return;
    const names = h.partNames || [];
    for (let i = 0; i < names.length; i++) {
        const p = car.parts[SOFT_PARTS[names[i]]];
        if (!p) continue;
        const o = i * 8, state = h.parts[o];
        _c.set(h.parts[o + 1], h.parts[o + 2], h.parts[o + 3]);
        const hp = p.def.hinge || p.def.centre;
        p.softState = state;        // (what the solver says of it: 0 on, 1 its latch broken and swinging, 2 torn off; carseq.js reads it)
        if (state < 0.5) {
            // attached: remember where the solver has its centre; the panel stays the game's (a door opened by hand)
            (p.softC0 || (p.softC0 = new THREE.Vector3())).copy(_c);
            if (p.softMoved) { p.softMoved = false; p.pivot.quaternion.identity(); p.pivot.position.set(hp[0], hp[1], hp[2]); }
            continue;
        }
        if (!p.softC0) p.softC0 = new THREE.Vector3(...(p.def.centre || hp));
        _pq.set(h.parts[o + 4], h.parts[o + 5], h.parts[o + 6], h.parts[o + 7]);
        p.pivot.quaternion.copy(_pq);
        p.pivot.position.copy(_h.set(hp[0], hp[1], hp[2]).sub(p.softC0).applyQuaternion(_pq).add(_c));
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
