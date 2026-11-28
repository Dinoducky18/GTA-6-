// Many copies of one model with three levels of detail. Like world/nearfield.js, only
// what is near the camera is drawn: the nearest copies with the detailed mesh, the next
// ring with the middle one, the rest (out to the draw radius) with the coarse one. Three
// instanced draw calls per model at most, none when nothing is near. The copies come and
// go by region of the land (add / remove), as the regions are built and released.

import * as THREE from 'three';
import { upload } from '../nearfield.js';
import { lodK } from '../lod.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();

export class LodField {
    // radii: [r0, r1, r2] in metres. caps: instances per level.
    constructor(scene, model, opts) {
        this.radii = opts.radii;
        this.yOff = opts.yOffset || 0;
        this.chunks = new Map();
        this.n = 0;
        this.meshes = model.lods.map((lod, l) => {
            const cap = Math.max(1, opts.caps[l]);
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
        this.wait = 0;
        this.k = 1;
    }

    // items: [{ x, y, z, rot, s?, tilt? }] of one region; cx, cz, rad: a circle that holds them.
    add(key, items, cx, cz, rad) {
        if (!items.length) return;
        const mats = new Float32Array(items.length * 16);
        for (let i = 0; i < items.length; i++) {
            const it = items[i], s = it.s || 1;
            _e.set(it.tilt || 0, it.rot || 0, it.roll || 0, 'YXZ');
            _m.compose(_p.set(it.x, it.y + this.yOff * s, it.z), _q.setFromEuler(_e), _s.set(s * (it.sx || 1), s * (it.sy || 1), s * (it.sz || 1)));
            _m.toArray(mats, i * 16);
        }
        this.chunks.set(key, { items, mats, cx, cz, rad });
        this.n += items.length;
        this.dirty = true;
    }
    remove(key) { const d = this.chunks.get(key); if (!d) return; this.n -= d.items.length; this.chunks.delete(key); this.dirty = true; }

    // the same calls world/nearfield.js answers, for things a car can knock away
    hide(item) { if (item) { item._hid = 1; this.dirty = true; this.wait = 99; } }
    show(item) { if (item) { item._hid = 0; this.dirty = true; this.wait = 99; } }

    // (as world/nearfield.js: wants() says whether a refresh is due, refresh() does it and
    // returns how many items it looked at)
    wants(cx, cz) {
        const dx0 = cx - this.lastX, dz0 = cz - this.lastZ;
        return dx0 * dx0 + dz0 * dz0 >= 16 || (this.dirty && ++this.wait >= 6) || lodK() !== this.k;
    }
    update(cx, cz, force = false) { return force || this.wants(cx, cz) ? this.refresh(cx, cz) : 0; }
    refresh(cx, cz) {
        this.lastX = cx; this.lastZ = cz; this.dirty = false; this.wait = 0;
        let seen = 0;
        // (round 9) the rings by the size things have on the screen and the frame floor (world/lod.js)
        const k = this.k = lodK(), r0 = this.radii[0] * k, r1 = this.radii[1] * k, r2 = this.radii[2] * k;
        const q0 = r0 * r0, q1 = r1 * r1, q2 = r2 * r2;
        const M = this.meshes, cnt = this.count;
        cnt[0] = cnt[1] = cnt[2] = 0;
        for (const d of this.chunks.values()) {
            const ddx = d.cx - cx, ddz = d.cz - cz, reach = r2 + d.rad;
            if (ddx * ddx + ddz * ddz > reach * reach) continue;
            const items = d.items, src = d.mats;
            seen += items.length;
            for (let i = 0; i < items.length; i++) {
                if (items[i]._hid) continue;
                const so = i * 16;
                const dx = src[so + 12] - cx, dz = src[so + 14] - cz, d2 = dx * dx + dz * dz;
                if (d2 > q2) continue;
                let l = d2 < q0 ? 0 : d2 < q1 ? 1 : 2;
                // a full level passes its overflow down
                while (l < 2 && cnt[l] >= M[l].instanceMatrix.count) l++;
                if (cnt[l] >= M[l].instanceMatrix.count) continue;
                const dst = M[l].instanceMatrix.array, to = cnt[l] * 16;
                for (let c = 0; c < 16; c++) dst[to + c] = src[so + c];
                cnt[l]++;
            }
        }
        for (let l = 0; l < 3; l++) {
            const mesh = M[l];
            if (l > 0 && mesh === M[l - 1]) continue;
            mesh.count = cnt[l];
            mesh.visible = cnt[l] > 0;
            upload(mesh.instanceMatrix, cnt[l] * 16);
            mesh.boundingSphere.center.set(cx, 20, cz);
            mesh.boundingSphere.radius = this.radii[l] * k + 60;
        }
        return seen + 1;
    }
}
