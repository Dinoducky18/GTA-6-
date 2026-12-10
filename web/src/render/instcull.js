// Instances culled per pass. The world draws each kind of thing (buildings, roof boxes,
// trees, lamps...) as one InstancedMesh holding every instance within a radius of the
// camera (world/nearfield.js): one draw call, but every instance in every pass, behind
// the camera as well as in front of it, and in each shadow cascade the whole radius of
// the island however small the cascade is. That was most of the triangles of a frame.
//
// Here each such mesh (the "source", still filled by its NearField as before) gets
// "views": InstancedMeshes that share its geometry buffers and material (so no new
// shader program and no new vertex buffer, only instance buffers) and hold only the
// instances a pass can see:
//   view 0       the camera, through a frustum widened by a few degrees and metres, so
//                it is rebuilt only every few metres or degrees, not every frame
//   views 1..3   the shadow cascades, each rebuilt only on the frames its cascade is
//                redrawn (render/csm.js), against the cascade's own box from the light,
//                and without instances too small to show in it (under a few texels)
//   view 4       the wet-road mirror (render/wetroad.js), rebuilt each time it is drawn,
//                without the smallest things (it is drawn at a third of the size or less)
//
// The instances are tested in runs of 64 consecutive slots first (a NearField fills its
// slots grid cell by grid cell, so a run lies in one or two 64 m cells): a run wholly
// outside is skipped, a run wholly inside is copied in one go. Sources keep their
// visibility as the world sets it; during a pass a source is hidden and its view shown,
// and afterwards it is as it was (raycasts, scene walks and the world see the source).
//
// Everything is allocated when a mesh is added (at load); a rebuild writes into the
// view's arrays and uploads only the part in use.
//
// [r9 view] Occlusion (world/visibility.js): in the camera's pass only, an instance (or a
// run of 64) wholly behind the nearest big buildings is left out too. Its answer is kept
// per instance until the occlusion picture is redrawn (the eye moved a few metres) or the
// source changed, so a view rebuilt because the camera turned costs no new tests.
//
// Small instanced sets that are not culled by three.js (frustumCulled false: the cars of
// the traffic and the parked cars, one InstancedMesh per model and level of detail, most
// holding one or two cars) are simply left out of a pass in which none of their
// instances can be seen; they are found by a walk of the scene every 60 frames.
//
// Round 20 (perf), the camera's pass only, everything with conservative bounds:
//   larger single meshes   meshes of 8 m to 400 m across (landmarks, the building kit's pieces, bridges, big
//               props, interiors' shells) that lie wholly behind walls or hills are left out like the small ones
//               (the walk every 60 frames lists them; they still cast their shadows)
//   a metre more           a single mesh's or a small set's sphere is grown by MOVE_PAD before the occlusion
//               test: their matrices may be a frame old when the culler runs (a car moves a metre in a frame)
//   camera-only counts     a renderer that draws many things in one instanced call (the people, game/humans.js)
//               writes those the camera can see first and gives `camOnly` an object with apply(on): the
//               culler calls apply(true) for the camera's pass and apply(false) for the shadow maps, the
//               mirror and after the frame. camTest() gives such a renderer its test, decided before the frame
//               (when its instances are written): a frustum widened by CAM_MARGIN and the occlusion picture;
//               its valid() is asked again at the camera's pass and when the camera turned or moved more than
//               the margins allow since, or the occlusion picture no longer holds for the eye, nothing is
//               left out that frame (a camera cut never shows a missing person).

import * as THREE from 'three';
import { MINI, POTATO } from '../core/edition.js';
import { upload } from '../world/nearfield.js';

const RUN = 64;
const MOVE_PAD = 1.0;       // (round 20) metres added to a single mesh's or a small set's sphere for the occlusion test
const CAM_MARGIN = THREE.MathUtils.degToRad(14), CAM_PAD = 4;      // (round 20) the camera-only test's widened frustum
const PASSES = 5;           // the camera, three cascades, the wet-road mirror
// (round 25) the six planes of the frustum being tested, as numbers (nx, ny, nz, constant): build() reads these instead of
// the plane objects, which come in more than one shape (the camera's frustum, the shadow cascades' own) and made the hot loops
// read boxed numbers from objects (with the view's own culling, 81 KB of garbage a frame at High while driving: the largest
// single source in round 25's allocation profile)
const PL = new Float64Array(24);
const noRaycast = () => {};
const _m = new THREE.Matrix4(), _cam = new THREE.PerspectiveCamera(), _f = new THREE.Frustum(), _f2 = new THREE.Frustum(), _v = new THREE.Vector3(), _q = new THREE.Quaternion();

class Entry {
    constructor(src) {
        this.src = src;
        const cap = src.instanceMatrix.count;
        this.cap = cap;
        const g0 = src.geometry;
        if (!g0.boundingSphere) g0.computeBoundingSphere();
        this.gs = g0.boundingSphere;
        this.extras = [];
        for (const name of Object.keys(g0.attributes)) if (g0.attributes[name].isInstancedBufferAttribute) this.extras.push(name);
        this.views = [];
        // [r9 view] a source that casts no shadow gets cascade views of one slot (they are never filled):
        // the far trees, signs, neon, the swamp's grass hold no copy of their instances for each cascade
        // (the Mini edition draws no shadows: no source keeps a copy of its instances for each cascade)
        this.shadowViews = !!src.castShadow && !POTATO;      // (round 26: the Mini edition's Modern look casts sun shadows from instanced things too)
        for (let p = 0; p < PASSES; p++) {
            const vcap = p >= 1 && p <= 3 && !this.shadowViews ? 1 : cap;
            const g = new THREE.BufferGeometry();
            g.setIndex(g0.index);
            for (const name of Object.keys(g0.attributes)) {
                const a = g0.attributes[name];
                if (a.isInstancedBufferAttribute) {
                    const b = new THREE.InstancedBufferAttribute(new a.array.constructor(Math.max(1, vcap) * a.itemSize), a.itemSize, a.normalized);
                    b.setUsage(THREE.DynamicDrawUsage);
                    g.setAttribute(name, b);
                } else g.setAttribute(name, a);     // shared: the same vertex buffer on the card
            }
            for (const gr of g0.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
            g.drawRange.start = g0.drawRange.start; g.drawRange.count = g0.drawRange.count;
            g.boundingSphere = g0.boundingSphere.clone();
            const v = new THREE.InstancedMesh(g, src.material, Math.max(1, vcap));
            v.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            if (src.instanceColor) { v.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, vcap) * 3), 3); v.instanceColor.setUsage(THREE.DynamicDrawUsage); }
            v.count = 0;
            v.name = `${src.name || 'instances'} (${p === 4 ? 'mirror' : p ? `cascade ${p}` : 'view'})`;
            v.frustumCulled = false;
            v.visible = false;
            v.raycast = noRaycast;
            v.matrixAutoUpdate = false;
            v.renderOrder = src.renderOrder;
            v.customDepthMaterial = src.customDepthMaterial;
            v.customDistanceMaterial = src.customDistanceMaterial;
            if (src.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) v.onBeforeRender = (...a) => src.onBeforeRender(...a);
            v.userData.nhCulled = true;
            this.views.push(v);
        }
        src.userData.nhCulled = true;
        // per instance: a bounding sphere (x, y, z, r; r 0: an empty slot); per run: the same
        this.sph = new Float32Array(Math.max(1, cap) * 4);
        this.runs = new Float32Array(Math.ceil(Math.max(1, cap) / RUN) * 4);
        this.seen = -1; this.seenCount = -1; this.seenColor = -1;
        this.built = new Int32Array(PASSES).fill(-1);       // the source version each view was built from
        // [r9 view] occlusion answers per instance: stamp (picture and source version) and hidden or not
        this.occStamp = new Int32Array(Math.max(1, cap)); this.occHid = new Uint8Array(Math.max(1, cap)); this.occNow = 0; this.occKey = -1;
        this.version = 0; this.count = 0;      // (round 25: every field made here, with numbers: one shape for every culled source)
        this.wasVisible = true;
        this.attached = false;
    }

    attach() {
        if (this.attached || !this.src.parent) return;
        for (const v of this.views) this.src.parent.add(v);
        this.attached = true;
    }

    // the source's instances as spheres, when its instances have changed
    measure() {
        const src = this.src, ver = src.instanceMatrix.version, cv = src.instanceColor ? src.instanceColor.version : 0;
        if (ver === this.seen && src.count === this.seenCount && cv === this.seenColor) return false;
        this.seen = ver; this.seenCount = src.count; this.seenColor = cv;
        this.version++;
        const m = src.instanceMatrix.array, S = this.sph, R = this.runs, n = Math.min(src.count, this.cap);
        const gx = this.gs.center.x, gy = this.gs.center.y, gz = this.gs.center.z, gr = this.gs.radius;
        for (let r = 0; r * RUN < n; r++) {
            let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9, any = false;
            const e = Math.min(n, (r + 1) * RUN);
            for (let i = r * RUN; i < e; i++) {
                const o = i * 16;
                const sx = m[o] * m[o] + m[o + 1] * m[o + 1] + m[o + 2] * m[o + 2];
                const sy = m[o + 4] * m[o + 4] + m[o + 5] * m[o + 5] + m[o + 6] * m[o + 6];
                const sz = m[o + 8] * m[o + 8] + m[o + 9] * m[o + 9] + m[o + 10] * m[o + 10];
                const rad = Math.sqrt(Math.max(sx, sy, sz)) * gr;
                const x = m[o] * gx + m[o + 4] * gy + m[o + 8] * gz + m[o + 12];
                const y = m[o + 1] * gx + m[o + 5] * gy + m[o + 9] * gz + m[o + 13];
                const z = m[o + 2] * gx + m[o + 6] * gy + m[o + 10] * gz + m[o + 14];
                S[i * 4] = x; S[i * 4 + 1] = y; S[i * 4 + 2] = z; S[i * 4 + 3] = rad;
                if (rad <= 0) continue;
                any = true;
                if (x - rad < x0) x0 = x - rad; if (x + rad > x1) x1 = x + rad;
                if (y - rad < y0) y0 = y - rad; if (y + rad > y1) y1 = y + rad;
                if (z - rad < z0) z0 = z - rad; if (z + rad > z1) z1 = z + rad;
            }
            if (!any) { R[r * 4 + 3] = -1; continue; }
            const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
            R[r * 4] = cx; R[r * 4 + 1] = cy; R[r * 4 + 2] = cz;
            R[r * 4 + 3] = Math.hypot(x1 - cx, y1 - cy, z1 - cz);
        }
        return true;
    }

    // k consecutive source slots from `from` to view p's slots from this.count
    copy(p, from, k) {
        // (round 20, drive: copied number by number. The subarray() views made here for set() were 130 KB of garbage a
        // frame while driving, the largest single source: a run is at most a few hundred numbers, as fast in a loop)
        const src = this.src, v = this.views[p], c = this.count;
        { const d = v.instanceMatrix.array, a = src.instanceMatrix.array; for (let i = from * 16, o = c * 16, e = (from + k) * 16; i < e; i++, o++) d[o] = a[i]; }
        if (v.instanceColor) { const d = v.instanceColor.array, a = src.instanceColor.array; for (let i = from * 3, o = c * 3, e = (from + k) * 3; i < e; i++, o++) d[o] = a[i]; }
        const ex = this.extras, sg = src.geometry.attributes, dg = v.geometry.attributes;
        for (let x = 0; x < ex.length; x++) { const at = sg[ex[x]], s = at.itemSize, d = dg[ex[x]].array, a = at.array; for (let i = from * s, o = c * s, e = (from + k) * s; i < e; i++, o++) d[o] = a[i]; }
        this.count = c + k;
    }

    // Fills view p with the instances inside the frustum's planes (moved out by pad
    // metres) whose radius is at least minR. Returns the number of instances.
    build(p, planes, pad, minR, occ = null) {
        const src = this.src, v = this.views[p], n = Math.min(src.count, this.cap);
        const S = this.sph, R = this.runs;
        const ex = this.extras, dg = v.geometry.attributes;
        this.count = 0;
        for (let k = 0; k < 6; k++) { const pl = planes[k], nn = pl.normal; PL[k * 4] = nn.x; PL[k * 4 + 1] = nn.y; PL[k * 4 + 2] = nn.z; PL[k * 4 + 3] = pl.constant + pad; }
        // [r9 view] occlusion: the answers kept since the picture and the source last changed
        let OS = null, OH = null, now = 0;
        if (occ) { const key = occ.version * 4194304 + this.version; if (key !== this.occKey) { this.occKey = key; this.occNow++; } OS = this.occStamp; OH = this.occHid; now = this.occNow; }
        for (let r = 0; r * RUN < n; r++) {
            const rr = R[r * 4 + 3];
            if (rr < 0) continue;
            const rx = R[r * 4], ry = R[r * 4 + 1], rz = R[r * 4 + 2];
            let inside = true, out = false;
            for (let k = 0; k < 24; k += 4) {
                const d = PL[k] * rx + PL[k + 1] * ry + PL[k + 2] * rz + PL[k + 3];
                if (d < -rr) { out = true; break; }
                if (d < rr) inside = false;
            }
            if (out) continue;
            if (occ && occ.hiddenAt(R, r * 4)) continue;      // [r9 view] the whole run behind walls (round 20: by array and index, no numbers boxed for the call)
            const e = Math.min(n, (r + 1) * RUN);
            if (inside && minR <= 0 && !occ) {
                // the whole run, empty slots and all (they draw nothing)
                this.copy(p, r * RUN, e - r * RUN);
                continue;
            }
            let start = -1;
            for (let i = r * RUN; i < e; i++) {
                const rad = S[i * 4 + 3];
                let ok = rad > 0 && rad >= minR;
                if (ok && !inside) {
                    const x = S[i * 4], y = S[i * 4 + 1], z = S[i * 4 + 2];
                    for (let k = 0; k < 24; k += 4) {
                        if (PL[k] * x + PL[k + 1] * y + PL[k + 2] * z + PL[k + 3] < -rad) { ok = false; break; }
                    }
                }
                if (ok && occ) { if (OS[i] !== now) { OS[i] = now; OH[i] = occ.hiddenAt(S, i * 4) ? 1 : 0; } if (OH[i]) ok = false; }      // [r9 view]
                if (ok) { if (start < 0) start = i; }
                else if (start >= 0) { this.copy(p, start, i - start); start = -1; }
            }
            if (start >= 0) this.copy(p, start, e - start);
        }
        const count = v.count = this.count;
        if (count) {
            // (round 20, drive: one range object kept per attribute, world/nearfield.js upload(): addUpdateRange() made a new
            // object for every attribute of every view of every field, every frame the camera moved)
            upload(v.instanceMatrix, count * 16);
            if (v.instanceColor) upload(v.instanceColor, count * 3);
            for (let e = 0; e < ex.length; e++) { const a = dg[ex[e]]; upload(a, count * a.itemSize); }
        }
        return count;
    }
}

export class InstanceCuller {
    constructor() {
        this.entries = [];
        this.enabled = true;
        this.margin = THREE.MathUtils.degToRad(7);     // the view's frustum is this much wider on every side
        this.pad = 6;                                   // and its planes this many metres further out
        this.lastPos = new THREE.Vector3(1e9, 0, 0);
        this.lastQuat = new THREE.Quaternion();
        this.lastFov = 0; this.lastAspect = 0;
        this.mode = null;               // during a pass: 'view' or 'source'
        this.scene = null;              // for the small sets (set by the game)
        this.sets = []; this.smalls = []; this._age = 1e9; this.viewHidden = []; this.shadowHidden = [];
        this.minPx = 2;                 // small meshes under this many pixels across (at 1080 lines) are not drawn
        this.warming = false;
        this.stats = { rebuilds: 0, instances: [0, 0, 0, 0, 0] };
        this.minR = [0, 1.5, 4];        // shadow casters smaller than this (m) are left out of cascade i
        this.mirrorMinR = 0.6;          // and things smaller than this out of the mirror
        this.occlusion = null;          // [r9 view] world/visibility.js Occlusion, set by the game (null: none)
        this.bigs = [];                 // (round 20) larger single meshes, for the occlusion test only
        this.camOnly = [];              // (round 20) { apply(on) }: counts for the camera's pass (see the top of the file)
        this.camOnlyOn = false;
        this._ct = null; this._camNow = null;
    }

    // (round 20) the camera-only counts: on for the camera's pass (when the answers still hold), off for every other
    _camOnly(on) {
        if (!this.camOnly.length || (!on && !this.camOnlyOn)) return;
        const ok = on && !!this._ct && this._ct.valid(this._camNow);
        this.camOnlyOn = ok;
        for (let i = 0; i < this.camOnly.length; i++) this.camOnly[i].apply(ok);
    }

    // (round 20) The test a renderer gives the things it draws in one call, decided before the frame: begin(camera)
    // once (it keeps the camera's pose and a widened frustum), then test(x, y, z, r) per thing (true: the camera's
    // pass may leave it out). At the camera's pass valid() says whether those answers still hold.
    camTest() {
        if (this._ct) return this._ct;
        const self = this, planes = [], cam = new THREE.PerspectiveCamera(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), p0 = new THREE.Vector3(), eye = new THREE.Vector3();
        const fr = new THREE.Frustum(), m = new THREE.Matrix4(), oe = new THREE.Vector3();
        let fov = 0, aspect = 0, ready = false, useOcc = false, occEps = 0, occVer = -1;
        const ct = this._ct = {
            hidden: 0, tested: 0,
            begin(camera) {
                ready = false;
                if (!self.enabled || self.warming || !camera || !camera.isPerspectiveCamera) return null;
                camera.updateMatrixWorld();
                camera.getWorldQuaternion(q0); camera.getWorldPosition(p0);
                fov = camera.fov; aspect = camera.aspect;
                const half = THREE.MathUtils.degToRad(camera.fov * 0.5) / (camera.zoom || 1), halfW = Math.atan(Math.tan(half) * camera.aspect);
                const nh = Math.min(1.5, half + CAM_MARGIN), nw = Math.min(1.5, halfW + CAM_MARGIN);
                cam.fov = THREE.MathUtils.radToDeg(nh * 2); cam.aspect = Math.tan(nw) / Math.tan(nh); cam.near = 0.1; cam.far = camera.far; cam.zoom = 1;
                cam.updateProjectionMatrix();
                m.multiplyMatrices(cam.projectionMatrix, camera.matrixWorldInverse);
                fr.setFromProjectionMatrix(m);
                for (let i = 0; i < 6; i++) planes[i] = fr.planes[i];
                const occ = self.occlusion;
                useOcc = !!(occ && occ.ready && occ.enabled);
                if (useOcc) { oe.copy(occ.eye); occEps = occ.eps; occVer = occ.version; }
                this.hidden = 0; this.tested = 0;
                ready = true;
                return this;
            },
            test(x, y, z, r) {
                if (!ready) return false;
                this.tested++;
                for (let i = 0; i < 6; i++) { const pl = planes[i]; if (pl.normal.x * x + pl.normal.y * y + pl.normal.z * z + pl.constant + CAM_PAD < -r) { this.hidden++; return true; } }
                const occ = self.occlusion;
                if (useOcc && occ.version === occVer && occ.hiddenFrom(p0, x, y, z, r + MOVE_PAD)) { this.hidden++; return true; }
                return false;
            },
            // at the camera's pass: the camera has not turned or moved past the margins, the lens is the same, and the
            // eye of this frame is inside the margin of the occlusion picture the answers came from
            valid(camera) {
                if (!ready || !camera) return false;
                camera.getWorldQuaternion(q1); camera.getWorldPosition(eye);
                if (camera.fov !== fov || camera.aspect !== aspect) return false;
                if (2 * Math.acos(Math.min(1, Math.abs(q1.dot(q0)))) > CAM_MARGIN * 0.8) return false;
                if (eye.distanceTo(p0) > CAM_PAD * 0.5) return false;
                if (useOcc && eye.distanceTo(oe) > occEps * 0.9) return false;
                return true;
            },
        };
        return ct;
    }


    // src: an InstancedMesh filled by a NearField (or anything that keeps its instances in
    // instanceMatrix / instanceColor / instanced attributes of its geometry).
    add(src) {
        if (!src || !src.isInstancedMesh || src.userData.nhCulled || src.isSkinnedMesh || src.morphTexture) return null;
        const e = new Entry(src);
        e.attach();
        this.entries.push(e);
        return e;
    }

    // Before the camera's pass: sources hidden, views shown (and rebuilt when due).
    beginView(camera) {
        if (!this.enabled || !this.entries.length) { this.mode = null; return; }
        camera.updateMatrixWorld();
        camera.getWorldQuaternion(_q);
        const moved = camera.position.distanceTo(this.lastPos) > this.pad * 0.6;
        const turned = 2 * Math.acos(Math.min(1, Math.abs(_q.dot(this.lastQuat)))) > this.margin * 0.6;
        const lens = camera.fov !== this.lastFov || camera.aspect !== this.lastAspect;
        let planes = null;
        // [r9 view] the occlusion picture, redrawn when the eye moved or the buildings drawn changed
        const occ = this.occlusion && !this.warming ? this.occlusion : null;
        const occNew = occ ? occ.prepare(camera, moved || lens) : false;
        const useOcc = occ && occ.ready ? occ : null;
        const all = moved || turned || lens || occNew;
        if (all) {
            this.lastPos.copy(camera.position); this.lastQuat.copy(_q); this.lastFov = camera.fov; this.lastAspect = camera.aspect;
        }
        let n = 0;
        for (const e of this.entries) {
            e.attach();
            const changed = e.measure();
            e.wasVisible = e.src.visible;
            const v = e.views[0];
            if (all || changed || e.built[0] < 0) {
                if (!planes) planes = this._viewPlanes(camera);
                e.build(0, planes, this.pad, 0, useOcc);
                e.built[0] = e.version;
                this.stats.rebuilds++;
            }
            n += v.count;
            v.visible = e.wasVisible && v.count > 0;      // (an empty view would still bind its program)
            v.castShadow = false;           // the cascades have their own views
            v.receiveShadow = e.src.receiveShadow;
            e.src.visible = false;
            this._warmView(v);
        }
        this.stats.instances[0] = n;
        if (useOcc && all) useOcc.endBuild();
        this._gather();
        if (!this.warming) {
            _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
            this._cullSets(_f2.setFromProjectionMatrix(_m).planes, 0, this.viewHidden, false, useOcc);
            this._cullSmall(camera, this.viewHidden, useOcc);
            if (useOcc) this._cullBig(this.viewHidden, useOcc);      // (round 20)
        }
        this.mode = 'view';
        this._camNow = camera; this._camOnly(true);         // (round 20) the people's camera-only counts
    }

    // Before the wet-road mirror is drawn, with the mirror's camera (its plain perspective:
    // the oblique near plane is the mirror's business).
    beginMirror(camera) {
        if (!this.enabled || !this.entries.length) { this.mode = null; return; }
        const m = this.margin;
        this.margin = 0;
        const planes = this._viewPlanes(camera);
        this.margin = m;
        let n = 0;
        for (const e of this.entries) {
            e.attach();
            e.measure();
            e.wasVisible = e.src.visible;
            const v = e.views[4];
            e.build(4, planes, 1, this.mirrorMinR);
            n += v.count;
            v.visible = e.wasVisible && v.count > 0;
            v.castShadow = false; v.receiveShadow = e.src.receiveShadow;
            e.src.visible = false;
            for (let p = 0; p < 4; p++) e.views[p].visible = false;
            this._warmView(v);
        }
        this.stats.instances[4] = n;
        this._camOnly(false);
        this._gather();
        if (!this.warming) { this._cullSets(planes, this.mirrorMinR, this.viewHidden, false); this._cullSmall(camera, this.viewHidden); }
        this.mode = 'mirror';
    }

    // Before a pass that draws the sources as they are.
    beginSource() {
        if (!this.enabled) { this.mode = null; return; }
        this._camOnly(false);
        for (const e of this.entries) { e.wasVisible = e.src.visible; for (const v of e.views) v.visible = false; }
        this.mode = 'source';
    }

    // After a pass: everything as the world left it.
    end() {
        this._camOnly(false);
        if (!this.mode) return;
        for (const e of this.entries) { e.src.visible = e.wasVisible; for (const v of e.views) v.visible = false; }
        this._restore(this.shadowHidden); this._restore(this.viewHidden);
        this.mode = null;
    }

    // Around one cascade's shadow map (called by render/csm.js with that cascade's light).
    // n: the cascades in use (the last of them, far from the camera, keeps only big casters)
    beginShadow(i, light, inUse = 3) {
        if (!this.mode || i > 2) return false;
        const shadow = light.shadow;
        shadow.updateMatrices(light);
        const planes = shadow.getFrustum().planes;
        const minR = (inUse > 1 && i === inUse - 1 ? this.minR[2] : this.minR[i]) || 0;
        let n = 0;
        for (const e of this.entries) {
            e.measure();
            const cast = e.wasVisible && e.src.castShadow && e.shadowViews;
            const v = e.views[i + 1];
            if (cast) { e.build(i + 1, planes, 0, minR); n += v.count; }
            v.visible = cast && v.count > 0;
            v.castShadow = true; v.receiveShadow = false;
            this._warmView(v);
            e.src.visible = false;
            e.views[0].visible = false; e.views[4].visible = false;
        }
        this.stats.instances[i + 1] = n;
        this._camOnly(false);
        // the small sets: what the camera did not see may still cast into the view
        for (const o of this.viewHidden) o.visible = true;
        if (!this.warming) this._cullSets(planes, minR, this.shadowHidden, true);
        return true;
    }
    endShadow() {
        if (!this.mode) return;
        for (const e of this.entries) {
            for (let p = 1; p < 4; p++) e.views[p].visible = false;
            if (this.mode === 'view') { e.views[0].visible = e.wasVisible && e.views[0].count > 0; e.src.visible = false; }
            else if (this.mode === 'mirror') { e.views[4].visible = e.wasVisible && e.views[4].count > 0; e.src.visible = false; }
            else e.src.visible = e.wasVisible;
        }
        this._restore(this.shadowHidden);
        for (const o of this.viewHidden) o.visible = false;
        if (this.mode === 'view') this._camOnly(true);
    }

    // Before the warm-up frame: every view drawn once, so that its buffers exist on the card.
    // (while warming, every view draws at least one slot, empty or not, and is shown)
    warm() {
        for (const e of this.entries) e.attach();
        this.warming = true;
    }
    _warmView(v) { if (this.warming) { v.count = Math.max(1, v.count); v.visible = true; } }

    // ---- small sets (see the top of the file)
    _gather() {
        if (!this.scene || ++this._age < 60) return;
        this._age = 0;
        const S = this.sets;
        S.length = 0;
        const M = this.smalls;
        M.length = 0;
        const Bg = this.bigs;
        Bg.length = 0;
        this.scene.traverse((o) => {
            if (o.isInstancedMesh) { if (!o.userData.nhCulled && !o.frustumCulled && o.instanceMatrix.count <= 1024) S.push(o); return; }
            // small single meshes, for leaving out what would be a pixel or two on the screen
            if (o.isMesh && o.frustumCulled && !o.userData.noCull && o.geometry && !o.isSkinnedMesh) {
                const g = o.geometry;
                if (!g.boundingSphere) g.computeBoundingSphere();
                const e = o.matrixWorld.elements;
                const r = g.boundingSphere.radius * Math.sqrt(Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10]));
                if (r < 8) M.push(o);
                // (round 20: the occlusion test only; not a mesh with children, whose own spheres its sphere does not hold, nor one
                // that does something when it is drawn)
                else if (r <= 400 && !o.userData.noOcclude && !o.children.length && o.onBeforeRender === THREE.Object3D.prototype.onBeforeRender) Bg.push(o);
            }
        });
    }
    // hides (into list) the small meshes whose picture would be under minPx pixels across
    // (in a 1080-line picture), seen from the camera
    _cullSmall(camera, list, occ = null) {
        if (!(this.minPx > 0)) return;
        let oh = 0;
        const k = 540 / Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) / this.minPx;     // pixels per metre at 1 m, over the threshold
        const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
        for (const o of this.smalls) {
            if (!o.visible || !o.parent) continue;
            const g = o.geometry, e = o.matrixWorld.elements, c = g.boundingSphere.center;
            const x = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12] - cx, y = e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13] - cy, z = e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14] - cz;
            const r = g.boundingSphere.radius * Math.sqrt(Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10]));
            const rk = 2 * r * k;
            if (x * x + y * y + z * z > rk * rk) { o.visible = false; list.push(o); }
            else if (occ && occ.hidden(x + cx, y + cy, z + cz, r + MOVE_PAD)) { o.visible = false; list.push(o); oh++; }     // [r9 view] behind walls (round 20: a metre for a matrix a frame old)
        }
        if (occ) occ.stats.smallHidden = oh;
    }
    // hides (into list) the sets of which no instance of radius >= minR touches the planes
    _cullSets(planes, minR, list, shadow, occ = null) {
        for (const o of this.sets) {
            if (!o.visible || !o.count || o.count > 256 || (shadow && !o.castShadow) || !o.parent) continue;
            const g = o.geometry;
            if (!g.boundingSphere) g.computeBoundingSphere();
            const gs = g.boundingSphere, m = o.instanceMatrix.array, gx = gs.center.x, gy = gs.center.y, gz = gs.center.z;
            let seen = false;
            for (let i = 0; i < o.count && !seen; i++) {
                const k = i * 16;
                const sc = Math.sqrt(Math.max(m[k] * m[k] + m[k + 1] * m[k + 1] + m[k + 2] * m[k + 2], m[k + 4] * m[k + 4] + m[k + 5] * m[k + 5] + m[k + 6] * m[k + 6], m[k + 8] * m[k + 8] + m[k + 9] * m[k + 9] + m[k + 10] * m[k + 10]));
                const r = sc * gs.radius;
                if (r <= 0 || r < minR) continue;
                const x = m[k] * gx + m[k + 4] * gy + m[k + 8] * gz + m[k + 12], y = m[k + 1] * gx + m[k + 5] * gy + m[k + 9] * gz + m[k + 13], z = m[k + 2] * gx + m[k + 6] * gy + m[k + 10] * gz + m[k + 14];
                seen = true;
                for (let p = 0; p < 6; p++) { const pl = planes[p]; if (pl.normal.x * x + pl.normal.y * y + pl.normal.z * z + pl.constant < -r) { seen = false; break; } }
                if (seen && occ && occ.hidden(x, y, z, r + MOVE_PAD)) seen = false;     // [r9 view] behind walls (round 20: + a metre)
            }
            if (!seen) { o.visible = false; list.push(o); }
        }
        this.stats.setsHidden = list.length;
        if (occ) occ.stats.setsHidden = list.length;
    }
    // (round 20) hides (into list) the larger single meshes wholly behind walls or hills
    _cullBig(list, occ) {
        let n = 0;
        for (const o of this.bigs) {
            if (!o.visible || !o.parent) continue;
            const g = o.geometry, e = o.matrixWorld.elements, c = g.boundingSphere.center;
            const x = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12], y = e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13], z = e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14];
            const r = g.boundingSphere.radius * Math.sqrt(Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10]));
            if (occ.hidden(x, y, z, r + MOVE_PAD)) { o.visible = false; list.push(o); n++; }
        }
        occ.stats.bigHidden = n;
    }
    _restore(list) { for (const o of list) o.visible = true; list.length = 0; }

    _viewPlanes(camera) {
        // the camera's frustum, wider by the margin on every side, to the camera's far plane
        _cam.copy(camera, false);
        const half = THREE.MathUtils.degToRad(camera.fov * 0.5) / (camera.zoom || 1);
        const halfW = Math.atan(Math.tan(half) * camera.aspect);
        const nh = Math.min(1.45, half + this.margin), nw = Math.min(1.45, halfW + this.margin);
        _cam.fov = THREE.MathUtils.radToDeg(nh * 2); _cam.aspect = Math.tan(nw) / Math.tan(nh); _cam.zoom = 1;
        _cam.near = 0.1;
        _cam.updateProjectionMatrix();
        _cam.matrixWorld.copy(camera.matrixWorld); _cam.matrixWorldInverse.copy(camera.matrixWorldInverse);
        _m.multiplyMatrices(_cam.projectionMatrix, _cam.matrixWorldInverse);
        _f.setFromProjectionMatrix(_m);
        // (the near plane through the eye pulled back with the rest: pad does it)
        return _f.planes;
    }

    report() {
        return { meshes: this.entries.length, instances: this.stats.instances.slice(), rebuilds: this.stats.rebuilds, smallSets: this.sets.length, setsHidden: this.stats.setsHidden || 0 };
    }
}
