// Many copies of one model with three levels of detail. Like world/nearfield.js, the
// full list is bucketed on a grid and only what is near the camera is drawn: the
// nearest copies with the detailed mesh, the next ring with the middle one, the rest
// (out to the draw radius) with the coarse one. Three instanced draw calls per model
// at most, none when nothing is near.

import * as THREE from 'three';
import { WORLD } from '../plan.js';

const BUCKET = 64;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();

export class LodField {
    // items: [{ x, y, z, rot, s?, tilt? }]. radii: [r0, r1, r2] in metres. caps: instances per level.
    constructor(scene, model, items, opts) {
        this.items = items;
        this.n = items.length;
        this.radii = opts.radii;
        this.x0 = WORLD.x0 - 100; this.z0 = WORLD.z0 - 100;
        this.nx = Math.ceil((WORLD.x1 - WORLD.x0 + 200) / BUCKET); this.nz = Math.ceil((WORLD.z1 - WORLD.z0 + 200) / BUCKET);
        this.buckets = new Map();
        this.mats = new Float32Array(this.n * 16);
        this.hidden = new Uint8Array(this.n);
        const yOff = opts.yOffset || 0;
        for (let i = 0; i < this.n; i++) {
            const it = items[i], s = it.s || 1;
            _e.set(it.tilt || 0, it.rot || 0, it.roll || 0, 'YXZ');
            _m.compose(_p.set(it.x, it.y + yOff * s, it.z), _q.setFromEuler(_e), _s.set(s * (it.sx || 1), s * (it.sy || 1), s * (it.sz || 1)));
            _m.toArray(this.mats, i * 16);
            const k = Math.floor((it.z - this.z0) / BUCKET) * this.nx + Math.floor((it.x - this.x0) / BUCKET);
            let b = this.buckets.get(k);
            if (!b) { b = []; this.buckets.set(k, b); }
            b.push(i);
        }
        this.meshes = model.lods.map((lod, l) => {
            const cap = Math.max(1, Math.min(this.n, opts.caps[l]));
            const mesh = new THREE.InstancedMesh(lod.geometry, lod.material, cap);
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            mesh.count = 0;
            mesh.visible = false;
            mesh.castShadow = !!opts.shadows && l < 2;
            mesh.receiveShadow = true;
            mesh.frustumCulled = true;
            mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1);
            mesh.matrixAutoUpdate = false;
            scene.add(mesh);
            return mesh;
        });
        while (this.meshes.length < 3) this.meshes.push(this.meshes[this.meshes.length - 1]);
        this.lastX = 1e9; this.lastZ = 1e9;
        this.dirty = true;
        this.count = [0, 0, 0];
    }

    // the same calls world/nearfield.js answers, for things a car can knock away
    hide(i) { this.hidden[i] = 1; this.dirty = true; }
    show(i) { this.hidden[i] = 0; this.dirty = true; }

    update(cx, cz, force = false) {
        const dx0 = cx - this.lastX, dz0 = cz - this.lastZ;
        if (!force && !this.dirty && dx0 * dx0 + dz0 * dz0 < 16) return;
        this.lastX = cx; this.lastZ = cz; this.dirty = false;
        const [r0, r1, r2] = this.radii;
        const q0 = r0 * r0, q1 = r1 * r1, q2 = r2 * r2;
        const i0 = Math.floor((cx - r2 - this.x0) / BUCKET), i1 = Math.floor((cx + r2 - this.x0) / BUCKET);
        const j0 = Math.floor((cz - r2 - this.z0) / BUCKET), j1 = Math.floor((cz + r2 - this.z0) / BUCKET);
        const M = this.meshes, cnt = this.count;
        cnt[0] = cnt[1] = cnt[2] = 0;
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const b = this.buckets.get(j * this.nx + i);
            if (!b) continue;
            for (let k = 0; k < b.length; k++) {
                const id = b[k];
                if (this.hidden[id]) continue;
                const dx = this.mats[id * 16 + 12] - cx, dz = this.mats[id * 16 + 14] - cz, d2 = dx * dx + dz * dz;
                if (d2 > q2) continue;
                let l = d2 < q0 ? 0 : d2 < q1 ? 1 : 2;
                // a full level passes its overflow down
                while (l < 2 && cnt[l] >= M[l].instanceMatrix.count) l++;
                if (cnt[l] >= M[l].instanceMatrix.count) continue;
                const dst = M[l].instanceMatrix.array, so = id * 16, to = cnt[l] * 16;
                for (let c = 0; c < 16; c++) dst[to + c] = this.mats[so + c];
                cnt[l]++;
            }
        }
        for (let l = 0; l < 3; l++) {
            const mesh = M[l];
            if (l > 0 && mesh === M[l - 1]) continue;
            mesh.count = cnt[l];
            mesh.visible = cnt[l] > 0;
            mesh.instanceMatrix.needsUpdate = true;
            mesh.boundingSphere.center.set(cx, 20, cz);
            mesh.boundingSphere.radius = this.radii[l] + 60;
        }
    }
}
