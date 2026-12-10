// Near-field instancing. A category of things (trees, lamps, buildings...) is one
// InstancedMesh holding only the instances within a radius of the camera. One draw call
// per category, however big the map.
//
// The land is built region by region as the player moves (world/stream.js), so a field
// does not own a fixed list: it is given the things of a region as a chunk when the
// region comes up and loses it when the region is released. A chunk carries its items'
// matrices (and colours) ready to copy, so refreshing a field is a copy per instance.

import * as THREE from 'three';

const _m = new THREE.Matrix4(), _c = new THREE.Color();

// The ready-to-copy data of a list of items. cx, cz, rad: a circle that holds them all.
export function chunkData(items, matrixOf, colorOf, cx, cz, rad) {
    const n = items.length;
    const mats = new Float32Array(n * 16), cols = colorOf ? new Float32Array(n * 3) : null;
    for (let i = 0; i < n; i++) {
        matrixOf(items[i], _m);
        _m.toArray(mats, i * 16);
        if (cols) { colorOf(items[i], _c); cols[i * 3] = _c.r; cols[i * 3 + 1] = _c.g; cols[i * 3 + 2] = _c.b; }
    }
    return { items, mats, cols, cx, cz, rad };
}

// (round 20) a utility pole knocked down (or stood up again) takes the wire spans it holds with it (world/roadside.js):
// a span is drawn only while both of its poles stand
function hangWires(pole, down) {
    for (const w of pole.wires) {
        w._down = (w._down || 0) + (down ? 1 : -1);
        if (w._down < 0) w._down = 0;
        w._hid = w._down > 0 ? 1 : 0;
        if (w.field) { w.field.dirty = true; w.field.wait = 99; }
    }
}

export class NearField {
    // opts: radius or radiusFn(quality); extra: [{ name, size, fill(item, array, offset) }]
    // (per-instance attributes, written when an instance is copied in).
    constructor(mesh, opts = {}) {
        this.mesh = mesh;
        this.radiusFn = opts.radiusFn || null;
        this.radius = this.radiusFn ? this.radiusFn(opts.quality) : (opts.radius ?? 300);
        this.builtRadius = this.radius;
        this.chunks = new Map();
        this.n = 0;
        this.extra = opts.extra || [];
        this.hasColor = !!mesh.instanceColor;
        this.capacity = mesh.instanceMatrix.count;
        this.lastX = 1e9; this.lastZ = 1e9;
        this.blank = null;          // items not drawn for the moment (a Set), see blankItem
        this.wait = 0;
        mesh.count = 0;
        mesh.visible = false;
        mesh.frustumCulled = true;
        mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), this.radius + 250);
        this.dirty = true;
    }

    add(key, data) {
        if (!data.items.length) return;
        // the per-instance attributes of the chunk, worked out once here (a refresh copies them)
        if (this.extra.length && !data.ex) data.ex = this.extra.map((e) => { const a = new Float32Array(data.items.length * e.size); data.items.forEach((it, i) => e.fill(it, a, i * e.size)); return a; });
        this.chunks.set(key, data); this.n += data.items.length; this.dirty = true;
    }
    // The items of a chunk changed what their per-instance attributes say (a building's
    // style or tint): worked out again at the next refresh.
    restamp(key) { const d = this.chunks.get(key); if (d) { d.ex = null; this.chunks.delete(key); this.n -= d.items.length; this.add(key, d); } }
    remove(key) { const d = this.chunks.get(key); if (!d) return; this.n -= d.items.length; this.chunks.delete(key); this.dirty = true; }

    // An item that is gone for good (a lamp knocked over) or back again. The argument is
    // the item itself.
    hide(item) { if (item) { item._hid = 1; this.dirty = true; this.wait = 99; if (item.wires) hangWires(item, 1); } }
    show(item) { if (item) { item._hid = 0; this.dirty = true; this.wait = 99; if (item.wires) hangWires(item, 0); } }
    // Not drawn for the moment (a tree crown the camera is inside).
    blankItem(item) { (this.blank || (this.blank = new Set())).add(item); this.dirty = true; this.wait = 99; }
    restoreItem(item) { if (this.blank && this.blank.delete(item)) { this.dirty = true; this.wait = 99; } }
    // Left out of this field only, until undrop (a tree's crown burnt off: the trunk, in
    // another field with the same item, stays).
    drop(item) { (this.dropped || (this.dropped = new Set())).add(item); this.dirty = true; this.wait = 99; }
    undrop(item) { if (this.dropped && this.dropped.delete(item)) { this.dirty = true; this.wait = 99; } }

    // Would a refresh be due now? (A change of what is there, a chunk come or gone, is
    // picked up within a few frames, not in the same one: while the land is being built
    // that would be every frame.) The city asks every field once a frame and refreshes
    // only a few of those that answer yes (City.update), so that they do not all fall in
    // the same frame.
    wants(cx, cz) {
        const dx = cx - this.lastX, dz = cz - this.lastZ, t = Math.max(8, this.radius * 0.08);
        return dx * dx + dz * dz >= t * t || (this.dirty && ++this.wait >= 6);
    }
    update(cx, cz, force = false) { return force || this.wants(cx, cz) ? this.refresh(cx, cz) : 0; }

    // Copy the instances in range into the mesh. Returns the number of items looked at
    // (the cost of the call).
    refresh(cx, cz) {
        this.lastX = cx; this.lastZ = cz; this.dirty = false; this.wait = 0;
        let seen = 0;
        const r = this.radius, r2 = r * r;
        this.mesh.boundingSphere.center.set(cx, 40, cz);
        this.mesh.boundingSphere.radius = r + 250;
        const dst = this.mesh.instanceMatrix.array;
        const dc = this.hasColor ? this.mesh.instanceColor.array : null;
        const cap = this.capacity, blank = this.blank && this.blank.size ? this.blank : null, dropped = this.dropped && this.dropped.size ? this.dropped : null;
        // (round 20: the extra attributes' arrays in a list kept from call to call)
        const extra = this.extra;
        let attrs = null;
        if (extra.length) { attrs = this._attrs || (this._attrs = []); for (let e = 0; e < extra.length; e++) attrs[e] = this.mesh.geometry.attributes[extra[e].name].array; }
        let count = 0;
        // (round 12: an item marked onPlain (a roof on walls of the plain boxes' field) is drawn only while those walls are: its
        // chunk's plain boxes attached (a chunk in full detail) and within that field's radius)
        const capF = this.capField, capR = capF ? capF.radius : Infinity, cap2 = capR * capR;
        for (const [key, d] of this.chunks) {
            const ddx = d.cx - cx, ddz = d.cz - cz, reach = r + d.rad;
            const capOk = !capF || capF.chunks.has(key);
            if (ddx * ddx + ddz * ddz > reach * reach) continue;
            const items = d.items, src = d.mats, sc = d.cols, ex = d.ex;
            seen += items.length;
            // (round 22: the items' places from a typed array made once a chunk. The items are objects of many layouts
            // (every kind of prop), and reading x and z from each made two new number objects an item, thousands a refresh)
            const P = d.xz && d.xz.length === items.length * 2 ? d.xz : (d.xz = packXZ(items));
            for (let i = 0; i < items.length && count < cap; i++) {
                const dx = P[i * 2] - cx, dz = P[i * 2 + 1] - cz;
                if (dx * dx + dz * dz > r2) continue;
                const it = items[i];
                if (it._hid) continue;
                if (it.onPlain && (!capOk || dx * dx + dz * dz > cap2)) continue;
                if (blank && blank.has(it)) continue;
                if (dropped && dropped.has(it)) continue;
                const so = i * 16, to = count * 16;
                for (let k = 0; k < 16; k++) dst[to + k] = src[so + k];
                if (dc && sc) { dc[count * 3] = sc[i * 3]; dc[count * 3 + 1] = sc[i * 3 + 1]; dc[count * 3 + 2] = sc[i * 3 + 2]; }
                if (attrs) for (let e = 0; e < extra.length; e++) { const z = extra[e].size, a = attrs[e], x = ex[e]; for (let k = 0; k < z; k++) a[count * z + k] = x[i * z + k]; }
                count++;
            }
            if (count >= cap) break;
        }
        this.mesh.count = count;
        this.mesh.visible = count > 0;
        // only what is in use goes to the graphics card
        upload(this.mesh.instanceMatrix, count * 16);
        if (dc) upload(this.mesh.instanceColor, count * 3);
        if (attrs) for (let e = 0; e < extra.length; e++) upload(this.mesh.geometry.attributes[extra[e].name], count * extra[e].size);
        return seen + 1;
    }
}

// A near field that shows only items between an inner and an outer radius (the far
// trees). When more are in range than the mesh holds, every item is kept or left out by
// a number of its own, so the ring thins evenly instead of ending where the slots run out.
export class RingField extends NearField {
    constructor(mesh, opts) {
        super(mesh, opts);
        this.innerFn = opts.innerFn || null;
        this.inner = this.innerFn ? this.innerFn(opts.quality) : opts.inner;
    }
    wants(cx, cz) {
        const dx = cx - this.lastX, dz = cz - this.lastZ;
        return dx * dx + dz * dz >= 144 || (this.dirty && ++this.wait >= 6);
    }
    refresh(cx, cz) {
        this.wait = 0;
        let seen = 0;
        const r = this.radius, r2 = r * r, ri = Math.max(0, this.inner - 6), ri2 = ri * ri;
        this.lastX = cx; this.lastZ = cz; this.dirty = false;
        this.mesh.boundingSphere.center.set(cx, 40, cz);
        this.mesh.boundingSphere.radius = r + 100;
        const dst = this.mesh.instanceMatrix.array, cap = this.capacity;
        let total = 0;
        for (const d of this.chunks.values()) {
            const bd = Math.hypot(d.cx - cx, d.cz - cz);
            if (bd - d.rad > r) continue;
            if (bd + d.rad < r && bd - d.rad > ri) { total += d.items.length; continue; }
            const items = d.items;
            seen += items.length;
            const P = d.xz && d.xz.length === items.length * 2 ? d.xz : (d.xz = packXZ(items));
            for (let i = 0; i < items.length; i++) { const dx = P[i * 2] - cx, dz = P[i * 2 + 1] - cz, d2 = dx * dx + dz * dz; if (d2 <= r2 && d2 >= ri2) total++; }
        }
        const keep = total > cap ? Math.floor(cap / total * 0.97 * 1024) : 1024;
        let count = 0;
        for (const d of this.chunks.values()) {
            const bd = Math.hypot(d.cx - cx, d.cz - cz);
            if (bd - d.rad > r) continue;
            const items = d.items, src = d.mats;
            seen += items.length;
            const P = d.xz && d.xz.length === items.length * 2 ? d.xz : (d.xz = packXZ(items));
            for (let i = 0; i < items.length && count < cap; i++) {
                const ix = P[i * 2], iz = P[i * 2 + 1];
                if (keep < 1024 && ((Math.imul((ix * 8) | 0, 2654435761) ^ Math.imul((iz * 8) | 0, 40503)) >>> 10 & 1023) >= keep) continue;
                const dx = ix - cx, dz = iz - cz, d2 = dx * dx + dz * dz;
                if (d2 > r2 || d2 < ri2) continue;
                const so = i * 16, to = count * 16;
                for (let k = 0; k < 16; k++) dst[to + k] = src[so + k];
                count++;
            }
        }
        this.mesh.count = count;
        this.mesh.visible = count > 0;
        upload(this.mesh.instanceMatrix, count * 16);
        return seen + 1;
    }
}

// The places of a chunk's items as plain numbers (x, z, x, z ...): Float64, so that they are exactly the items' own.
function packXZ(items) {
    const a = new Float64Array(items.length * 2);
    for (let i = 0; i < items.length; i++) { a[i * 2] = items[i].x; a[i * 2 + 1] = items[i].z; }
    return a;
}

// Mark the first n numbers of an attribute for upload.
// (round 20, drive: the attribute keeps one range object of its own. addUpdateRange() makes a new object every call,
// and this is called for every instanced attribute that changed in a frame)
// (round 25) A list emptied with `length = 0` loses its backing store, and the next push makes a new one. three.js empties
// every attribute's update ranges that way after each upload, and the game pushes a range again before the next: upload()
// below for every attribute of every culled view, every frame, and a score of other places (about 55 KB of garbage a frame
// at High while driving, the culler's share of round 25's allocation profile). Emptied by popping instead, which keeps the
// store: the same behaviour, nothing made. (Set on three.js's classes from here: the vendor file is not changed.)
function clearKeep() { const U = this.updateRanges; while (U.length) U.pop(); }
THREE.BufferAttribute.prototype.clearUpdateRanges = clearKeep;
if (THREE.InterleavedBuffer) THREE.InterleavedBuffer.prototype.clearUpdateRanges = clearKeep;
export function upload(attr, n) {
    if (attr.updateRanges) {
        let r = attr._nhRange;
        if (!r) r = attr._nhRange = { start: 0, count: 0 };
        r.start = 0; r.count = Math.max(n, attr.itemSize);
        const U = attr.updateRanges;
        if (U.length !== 1 || U[0] !== r) { while (U.length) U.pop(); U.push(r); }
    }
    attr.needsUpdate = true;
}

export function makeInstanced(geometry, material, capacity, withColor = false, extra = []) {
    for (const e of extra) {
        geometry.setAttribute(e.name, new THREE.InstancedBufferAttribute(new Float32Array(capacity * e.size), e.size));
    }
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, capacity));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (withColor) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, capacity) * 3), 3);
    mesh.count = 0;
    return mesh;
}
