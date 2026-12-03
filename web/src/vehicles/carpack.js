// A car body as plain data: what the worker that grows bodies sends to the page, and the
// page turns back into geometries. Also the welding of a body's triangles into an indexed
// mesh (a third of the vertices to upload), used for the bodies that are drawn instanced.

import * as THREE from 'three';

// Weld a geometry's identical vertices and give it an index.
export function indexed(g) {
    const names = Object.keys(g.attributes), n = g.attributes.position.count;
    const arrs = names.map((k) => g.attributes[k].array), sizes = names.map((k) => g.attributes[k].itemSize);
    const stride = sizes.reduce((a, b) => a + b, 0);
    const map = new Map(), index = new Uint32Array(n), keep = [];
    const buf = new Float32Array(stride), bytes = new Uint8Array(buf.buffer);
    for (let i = 0; i < n; i++) {
        let o = 0;
        for (let a = 0; a < arrs.length; a++) for (let c = 0; c < sizes[a]; c++) buf[o++] = arrs[a][i * sizes[a] + c];
        // a string of the vertex's bytes is its key
        let key = '';
        for (let b = 0; b < bytes.length; b += 2) key += String.fromCharCode(bytes[b] | (bytes[b + 1] << 8));
        let id = map.get(key);
        if (id === undefined) { id = keep.length; map.set(key, id); keep.push(i); }
        index[i] = id;
    }
    const out = new THREE.BufferGeometry();
    names.forEach((k, a) => {
        const s = sizes[a], src = arrs[a], dst = new Float32Array(keep.length * s);
        for (let j = 0; j < keep.length; j++) for (let c = 0; c < s; c++) dst[j * s + c] = src[keep[j] * s + c];
        out.setAttribute(k, new THREE.BufferAttribute(dst, s));
    });
    out.setIndex(new THREE.BufferAttribute(keep.length > 65535 ? index : Uint16Array.from(index), 1));
    out.userData = { ...g.userData };
    return out;
}

// Round 20 (drive): which of a body's first n vertices are one point (the key: the position in millimetres), for
// the normals of bent metal (Car.smoothNormals). Worked out where the body is grown (the worker), not in the frame
// of a car's first crash, where it was 20 to 30 ms. Returns { weld: Int32Array(n), count }.
export function weldOf(pos, n) {
    const map = new Map(), w = new Int32Array(n);
    for (let i = 0; i < n; i++) {
        const key = ((Math.round(pos[i * 3] * 1000) + 32768) * 65536 + (Math.round(pos[i * 3 + 1] * 1000) + 32768)) * 65536 + (Math.round(pos[i * 3 + 2] * 1000) + 32768);
        let id = map.get(key);
        if (id === undefined) { id = map.size; map.set(key, id); }
        w[i] = id;
    }
    return { weld: w, count: map.size };
}

function sphereOf(g) {
    if (!g.boundingSphere) g.computeBoundingSphere();
    const s = g.boundingSphere;
    return [s.center.x, s.center.y, s.center.z, s.radius];
}

// model (from carbody.js buildBody) and, optionally, its whole body for instancing -> { data, transfer }
export function packModel(m, whole) {
    const geos = [], transfer = [];
    const G = (g) => {
        if (!g) return -1;
        const attrs = {};
        for (const [k, a] of Object.entries(g.attributes)) { attrs[k] = { array: a.array, itemSize: a.itemSize }; transfer.push(a.array.buffer); }
        const e = { attrs, index: g.index ? g.index.array : null, skinVerts: g.userData.skinVerts, sphere: sphereOf(g) };
        // (round 20: a panel's welding goes with it, like the shell's: carparts.js smoothSkin found it missing at the
        // first crash of a model and worked it out there, for every panel, in one frame: 20 to 55 ms)
        if (m.lod === 0 && g.userData.skinVerts && !g.index) { const wd = weldOf(g.attributes.position.array, g.userData.skinVerts); e.weld = wd.weld; e.weldCount = wd.count; transfer.push(wd.weld.buffer); }
        if (g.index) transfer.push(g.index.array.buffer);
        geos.push(e);
        return geos.length - 1;
    };
    const data = { id: m.id, lod: m.lod, xMid: m.xMid, bodyVerts: m.bodyVerts, panes: m.panes, lamps: m.lamps, wheels: m.wheels, extraWheels: m.extraWheels, lights: m.lights, seats: m.seats, steer: m.steer, engineAt: m.engineAt, exhaustAt: m.exhaustAt, bonnetCam: m.bonnetCam, eyeCam: m.eyeCam, plateAt: m.plateAt, points: m.points };
    // (round 20: the full body's welding goes with it)
    if (m.lod === 0 && m.bodyVerts && m.geometry && !m.bodyWeld) { const wd = weldOf(m.geometry.attributes.position.array, m.bodyVerts); data.bodyWeld = wd.weld; data.bodyWeldCount = wd.count; transfer.push(wd.weld.buffer); }
    data.geometry = G(m.geometry); data.glass = G(m.glass);
    data.parts = {};
    for (const [name, p] of Object.entries(m.parts || {})) { const { geometry, glass, ...rest } = p; data.parts[name] = { ...rest, geometry: G(geometry), glass: G(glass) }; }
    data.moving = {};
    for (const [name, p] of Object.entries(m.moving || {})) { const { geometry, ...rest } = p; data.moving[name] = { ...rest, geometry: G(geometry) }; }
    data.whole = whole ? { geometry: G(whole.geometry), glass: G(whole.glass) } : null;
    data.geos = geos;
    return { data, transfer: [...new Set(transfer)] };
}

// the page's side: geometries again. Returns { model, whole }.
export function unpackModel(data) {
    const geos = data.geos.map((e) => {
        const g = new THREE.BufferGeometry();
        for (const [k, a] of Object.entries(e.attrs)) g.setAttribute(k, new THREE.BufferAttribute(a.array, a.itemSize));
        if (e.index) g.setIndex(new THREE.BufferAttribute(e.index, 1));
        if (e.skinVerts !== undefined) g.userData.skinVerts = e.skinVerts;
        if (e.weld) { g.userData.weld = e.weld; g.userData.weldN = new Float32Array(e.weldCount * 3); }
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(e.sphere[0], e.sphere[1], e.sphere[2]), e.sphere[3]);
        return g;
    });
    const G = (i) => (i >= 0 ? geos[i] : null);
    const { geos: _g, whole, parts, moving, geometry, glass, ...rest } = data;
    const model = { ...rest, geometry: G(geometry), glass: G(glass), parts: {}, moving: {}, spec: null };
    for (const [name, p] of Object.entries(parts)) model.parts[name] = { ...p, geometry: G(p.geometry), glass: G(p.glass) };
    for (const [name, p] of Object.entries(moving)) model.moving[name] = { ...p, geometry: G(p.geometry) };
    return { model, whole: whole ? { geometry: G(whole.geometry), glass: G(whole.glass) } : null };
}
