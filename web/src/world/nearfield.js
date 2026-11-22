// Near-field instancing. A category of things (trees, lamps, parked cars...) is one
// InstancedMesh holding only the instances within a radius of the camera. The full list
// is bucketed on a grid; when the camera has moved far enough the visible ones are
// copied into the mesh. One draw call per category, however big the island.

import * as THREE from 'three';

const BUCKET = 64;

export class NearField {
    // items: array of objects with x, z; matrixOf(item, m4) and colorOf(item, color) fill
    // per-instance data once. extra: [{ name, size, fill(item, array, offset) }].
    constructor(mesh, items, opts = {}) {
        this.mesh = mesh;
        this.radiusFn = opts.radiusFn || null;
        this.radius = this.radiusFn ? this.radiusFn(opts.quality) : (opts.radius ?? 300);
        this.builtRadius = this.radius;
        this.items = items;
        this.n = items.length;
        this.x0 = opts.x0 ?? -2300; this.z0 = opts.z0 ?? -1700;
        this.nx = Math.ceil(4600 / BUCKET); this.nz = Math.ceil(3400 / BUCKET);
        this.buckets = Array.from({ length: this.nx * this.nz }, () => []);
        this.mats = new Float32Array(this.n * 16);
        this.cols = opts.colorOf ? new Float32Array(this.n * 3) : null;
        this.extra = (opts.extra || []).map((e) => ({ ...e, data: new Float32Array(this.n * e.size) }));
        const m = new THREE.Matrix4(), c = new THREE.Color();
        for (let i = 0; i < this.n; i++) {
            const it = items[i];
            opts.matrixOf(it, m);
            m.toArray(this.mats, i * 16);
            if (this.cols) { opts.colorOf(it, c); this.cols[i * 3] = c.r; this.cols[i * 3 + 1] = c.g; this.cols[i * 3 + 2] = c.b; }
            for (const e of this.extra) e.fill(it, e.data, i * e.size);
            const bi = Math.max(0, Math.min(this.nx - 1, Math.floor((it.x - this.x0) / BUCKET)));
            const bj = Math.max(0, Math.min(this.nz - 1, Math.floor((it.z - this.z0) / BUCKET)));
            this.buckets[bj * this.nx + bi].push(i);
        }
        this.capacity = mesh.instanceMatrix.count;
        this.lastX = 1e9; this.lastZ = 1e9;
        this.hidden = new Uint8Array(this.n);
        this.slotOf = new Int32Array(this.n).fill(-1);
        this.itemAt = new Int32Array(this.capacity).fill(-1);
        mesh.count = 0;
        mesh.frustumCulled = true;
        mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), this.radius + 250);
        this.dirty = true;
    }

    hide(i) {
        this.hidden[i] = 1;
        const s = this.slotOf[i];
        if (s >= 0) {
            // zero scale in place: no full refresh needed
            const a = this.mesh.instanceMatrix.array;
            for (let k = 0; k < 16; k++) a[s * 16 + k] = 0;
            this.mesh.instanceMatrix.needsUpdate = true;
        }
    }
    show(i) { this.hidden[i] = 0; this.dirty = true; }

    // Blank / restore the slot an item has this frame, without a refresh (used to hide
    // something for a moment, such as a tree crown the camera is inside).
    blankSlot(i) {
        const s = this.slotOf[i];
        if (s < 0) return;
        const a = this.mesh.instanceMatrix.array;
        for (let k = 0; k < 16; k++) a[s * 16 + k] = 0;
        this.mesh.instanceMatrix.needsUpdate = true;
    }
    restoreSlot(i) {
        const s = this.slotOf[i];
        if (s < 0 || this.hidden[i]) return;
        this.mesh.instanceMatrix.array.set(this.mats.subarray(i * 16, i * 16 + 16), s * 16);
        this.mesh.instanceMatrix.needsUpdate = true;
    }

    update(cx, cz, force = false) {
        const moved = Math.hypot(cx - this.lastX, cz - this.lastZ);
        if (!force && !this.dirty && moved < Math.max(8, this.radius * 0.08)) return false;
        this.lastX = cx; this.lastZ = cz; this.dirty = false;
        const r = this.radius, r2 = r * r;
        this.mesh.boundingSphere.center.set(cx, 40, cz);
        this.mesh.boundingSphere.radius = r + 250;
        const i0 = Math.max(0, Math.floor((cx - r - this.x0) / BUCKET)), i1 = Math.min(this.nx - 1, Math.floor((cx + r - this.x0) / BUCKET));
        const j0 = Math.max(0, Math.floor((cz - r - this.z0) / BUCKET)), j1 = Math.min(this.nz - 1, Math.floor((cz + r - this.z0) / BUCKET));
        const dst = this.mesh.instanceMatrix.array;
        const dc = this.cols ? this.mesh.instanceColor.array : null;
        let count = 0;
        const cap = this.capacity;
        // clear previous slots
        for (let s = 0; s < cap && this.itemAt[s] >= 0; s++) { this.slotOf[this.itemAt[s]] = -1; this.itemAt[s] = -1; }
        for (let j = j0; j <= j1 && count < cap; j++) {
            for (let i = i0; i <= i1 && count < cap; i++) {
                const b = this.buckets[j * this.nx + i];
                for (let k = 0; k < b.length && count < cap; k++) {
                    const id = b[k];
                    if (this.hidden[id]) continue;
                    const it = this.items[id];
                    const dx = it.x - cx, dz = it.z - cz;
                    if (dx * dx + dz * dz > r2) continue;
                    dst.set(this.mats.subarray(id * 16, id * 16 + 16), count * 16);
                    if (dc) { dc[count * 3] = this.cols[id * 3]; dc[count * 3 + 1] = this.cols[id * 3 + 1]; dc[count * 3 + 2] = this.cols[id * 3 + 2]; }
                    for (const e of this.extra) {
                        const attr = this.mesh.geometry.attributes[e.name];
                        attr.array.set(e.data.subarray(id * e.size, id * e.size + e.size), count * e.size);
                    }
                    this.slotOf[id] = count;
                    this.itemAt[count] = id;
                    count++;
                }
            }
        }
        this.mesh.count = count;
        this.mesh.instanceMatrix.needsUpdate = true;
        if (dc) this.mesh.instanceColor.needsUpdate = true;
        for (const e of this.extra) this.mesh.geometry.attributes[e.name].needsUpdate = true;
        return true;
    }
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
