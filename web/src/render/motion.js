// Motion vectors for the temporal upscaler (round 20): where each pixel of a thing that moves by itself was in the
// last frame, so that the resolve (render/taa.js) takes its history from the right place instead of guessing.
//
// A small pass after the scene pass, at the scene's internal size, into one RGBA half-float target:
//   rg   the screen motion in texture units (now - before, unjittered)
//   b    the view depth the point had in the last frame (the resolve checks the history's depth against it:
//        what was hidden last frame starts fresh)
//   a    0: nothing drawn here (static geometry: the resolve reprojects the depth with the camera's motion),
//        1: a moving thing, 2: do not accumulate (UI-like things in the world: always the new frame)
// Only moving things are drawn, each depth-tested against the scene's own depth (a fragment more than a little
// in front of or behind what is visible there is dropped), so the pass costs a few draw calls:
//   meshes      every single mesh the culler knows (render/instcull.js: its small and large lists) whose world
//               matrix changed since the last frame, and those given to track(): a car's body, wheels and
//               doors, a helicopter's rotors, debris. Drawn with their own geometry and both matrices
//   sets        the culler's small instanced sets (the traffic's and the parked cars, one per model and level)
//               whose instances moved: the last frame's instance matrices go in a small float texture
//   people      the people's renderer (game/humans.js) skins on the graphics chip: each person is drawn here as
//               eleven capsules between their joints (torso, neck and head, upper and lower arms and legs), now
//               and in the last frame, so walking limbs and ragdolls carry their own motion; a little thinner
//               than the limbs so the background round them keeps its own
//   swaying     (round 22) what moves inside its own vertex shader: the wind in leaves, far tree cards and grass,
//               the waves of the sea, the lake and a flood's sheet (render/motionsway.js), from High up
// Not here (they keep the depth reprojection and the resolve's colour checks): the block figures of the builds
// without the people pack.
//
// The hook for other code (the models and the look sessions): FRAME.motion
//   track(object)        an Object3D (its meshes) always considered, also when the culler does not list it
//   untrack(object)
//   noAccumulate(object) its pixels never keep history (a marker, a screen in the world)
//   object.userData.motion = 'none'   never drawn here
// Every mesh's last matrix is kept in its userData (_mvPrev, _mvFrame); nothing else needs to tell this pass
// anything: a matrix that changed is a moving thing.
//
// Three programs (meshes, instanced meshes, capsules) and the swaying kinds' (one each), compiled behind the loading screen (warm()). Nothing is
// allocated per frame: the lists, matrices and buffers are reused; a mesh's 16-number record is made once.

import * as THREE from 'three';
import { FRAME } from './frame.js';
import { Target } from './fsq.js';
import { Sway } from './motionsway.js';

const MAX_CAPS = 3200;          // capsules (eleven a person)
const MAX_MESHES = 160;         // moving meshes drawn a frame at most (the first found: the culler's lists are by distance only roughly)
const MIN_SIZE = 0.004;         // a moving mesh smaller than this on the screen (radius over distance, about 2 pixels at 1080 lines) keeps the camera's reprojection
const SEGS = [['pelvis', 'chest', 0.15], ['neck', 'head', 0.1, 1], ['uaL', 'faL', 0.05], ['faL', 'hL', 0.045], ['uaR', 'faR', 0.05], ['faR', 'hR', 0.045],
    ['thL', 'shL', 0.075], ['shL', 'ftL', 0.055], ['thR', 'shR', 0.075], ['shR', 'ftR', 0.055], ['chest', 'neck', 0.11]];

const VEL_VERT = /* glsl */`
uniform mat4 uPrevModel; uniform mat4 uCurVP; uniform mat4 uPrevVP; uniform highp sampler2D tPrevInst;
out vec4 vCur; out vec4 vPrev; out float vZ;
void main() {
    vec4 lp = vec4(position, 1.0);
#ifdef USE_INSTANCING
    int id = gl_InstanceID;
    mat4 pm = mat4(texelFetch(tPrevInst, ivec2(0, id), 0), texelFetch(tPrevInst, ivec2(1, id), 0), texelFetch(tPrevInst, ivec2(2, id), 0), texelFetch(tPrevInst, ivec2(3, id), 0));
    vec4 wc = modelMatrix * instanceMatrix * lp, wp = uPrevModel * pm * lp;
#else
    vec4 wc = modelMatrix * lp, wp = uPrevModel * lp;
#endif
    vCur = uCurVP * wc; vPrev = uPrevVP * wp;
    gl_Position = vCur; vZ = vCur.w;
}`;
const VEL_FRAG = /* glsl */`
uniform highp sampler2D tDepth; uniform vec4 uProj; uniform float uFlag; uniform float uPad;
in vec4 vCur; in vec4 vPrev; in float vZ;
layout(location = 0) out highp vec4 oMot;
float linZ(float d) { float n = uProj.x, f = uProj.y; return (2.0 * n * f) / (f + n - (d * 2.0 - 1.0) * (f - n)); }
void main() {
    float sz = linZ(texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).x);
    if (abs(vZ - sz) > uProj.z + uProj.w * vZ + uPad) discard;
    oMot = vec4((vCur.xy / vCur.w - vPrev.xy / max(vPrev.w, 1e-4)) * 0.5, vPrev.w, uFlag);
}`;
// capsules: a unit capsule (t 0 or 1 along the axis, a direction from it), placed per instance between two points
const CAP_VERT = /* glsl */`
precision highp float;
uniform mat4 uCurVP; uniform mat4 uPrevVP;
in vec3 position; in float aT; in vec3 aA; in vec3 aB; in vec3 aPA; in vec3 aPB; in float aR;
out vec4 vCur; out vec4 vPrev; out float vZ; out float vR;
vec3 place(vec3 a, vec3 b, float t, vec3 d, float r) {
    vec3 ax = b - a; float l = length(ax);
    vec3 n = l > 1e-4 ? ax / l : vec3(0.0, 1.0, 0.0);
    vec3 u = normalize(abs(n.y) < 0.95 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0)));
    vec3 v = cross(n, u);
    return mix(a, b, t) + (u * d.x + n * d.y + v * d.z) * r;
}
void main() {
    vec3 wc = place(aA, aB, aT, position, aR), wp = place(aPA, aPB, aT, position, aR);
    vCur = uCurVP * vec4(wc, 1.0); vPrev = uPrevVP * vec4(wp, 1.0);
    gl_Position = vCur; vZ = vCur.w; vR = aR;
}`;
const CAP_FRAG = /* glsl */`
precision highp float;
uniform highp sampler2D tDepth; uniform vec4 uProj;
in vec4 vCur; in vec4 vPrev; in float vZ; in float vR;
out vec4 o;
float linZ(float d) { float n = uProj.x, f = uProj.y; return (2.0 * n * f) / (f + n - (d * 2.0 - 1.0) * (f - n)); }
void main() {
    float sz = linZ(texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).x);
    if (abs(vZ - sz) > vR * 1.5 + 0.06 + 0.002 * vZ) discard;
    o = vec4((vCur.xy / vCur.w - vPrev.xy / max(vPrev.w, 1e-4)) * 0.5, vPrev.w, 1.0);
}`;

function capsuleGeometry(nLon = 8, nLat = 3) {
    // two hemispheres (t 0 below, t 1 above) whose equators are joined by the cylinder
    const pos = [], ts = [], idx = [];
    const ring = (lat, t) => { const y = Math.sin(lat), c = Math.cos(lat); const s = pos.length / 3; for (let i = 0; i < nLon; i++) { const a = i / nLon * Math.PI * 2; pos.push(Math.cos(a) * c, y, Math.sin(a) * c); ts.push(t); } return s; };
    const rings = [];
    for (let k = 0; k <= nLat; k++) rings.push(ring(-Math.PI / 2 + (k / nLat) * Math.PI / 2 * 0.999, 0));
    for (let k = 0; k <= nLat; k++) rings.push(ring((k / nLat) * Math.PI / 2 * 0.999, 1));
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < nLon; i++) {
        const a = rings[r] + i, b = rings[r] + (i + 1) % nLon, c = rings[r + 1] + i, d = rings[r + 1] + (i + 1) % nLon;
        idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aT', new THREE.Float32BufferAttribute(ts, 1));
    g.setIndex(idx);
    for (const [n, s] of [['aA', 3], ['aB', 3], ['aPA', 3], ['aPB', 3], ['aR', 1]]) {
        const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX_CAPS * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a);
    }
    g.instanceCount = 0;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    return g;
}

export class Motion {
    constructor() {
        this.target = null;                 // a fsq.js Target, set by the pipeline (allocated with the upscaler's)
        this.enabled = true;
        this.tracked = new Set(); this.noAcc = new Set();
        this.culler = null; this.humans = null;
        this.frame = 0;
        this.curVP = new THREE.Matrix4();
        const proj = new THREE.Vector4(0.3, 16000, 0.12, 0.004);
        this.uniforms = { uPrevModel: { value: new THREE.Matrix4() }, uCurVP: { value: this.curVP }, uPrevVP: { value: null }, tPrevInst: { value: null }, tDepth: { value: null }, uProj: { value: proj }, uFlag: { value: 1 }, uPad: { value: 0 } };
        this.mat = new THREE.ShaderMaterial({ name: 'motion vectors', glslVersion: THREE.GLSL3, vertexShader: VEL_VERT, fragmentShader: VEL_FRAG, uniforms: this.uniforms, depthTest: true, depthWrite: true, side: THREE.DoubleSide, blending: THREE.NoBlending });
        // (round 28) one material per kind of mesh it is drawn for (plain, instanced, skinned): one material drawn for both a
        // mesh and an instanced set made three.js look its program up again at every switch (its parameter list rebuilt, a
        // few kilobytes of garbage each time, every frame). Same shaders and uniforms: no new program is compiled.
        this.matI = this.mat.clone(); this.matI.uniforms = this.uniforms;
        this.matS = this.mat.clone(); this.matS.uniforms = this.uniforms;
        this.capGeo = capsuleGeometry();
        this.capMat = new THREE.RawShaderMaterial({ name: 'motion vectors (people)', glslVersion: THREE.GLSL3, vertexShader: CAP_VERT, fragmentShader: CAP_FRAG,
            uniforms: { uCurVP: this.uniforms.uCurVP, uPrevVP: this.uniforms.uPrevVP, tDepth: this.uniforms.tDepth, uProj: this.uniforms.uProj }, depthTest: true, depthWrite: true, side: THREE.DoubleSide, blending: THREE.NoBlending });
        this.caps = new THREE.Mesh(this.capGeo, this.capMat);
        this.caps.frustumCulled = false; this.caps.matrixAutoUpdate = false;
        this.list = []; this.sets = []; this._stack = [];
        this.fr = new THREE.Frustum(); this._sph = new THREE.Sphere(); this._cam = new THREE.Vector3();
        this._pm = new THREE.Matrix4(); this._v1 = new THREE.Vector3(); this._v2 = new THREE.Vector3(); this.halfW = 480;
        this.stats = { meshes: 0, sets: 0, people: 0, capsules: 0, ms: 0, sway: 0 };
        this.blank = new THREE.DataTexture(new Float32Array(16), 4, 1, THREE.RGBAFormat, THREE.FloatType); this.blank.needsUpdate = true;
        this.uniforms.tPrevInst.value = this.blank;
        // the draws are made from inside a render() of a private scene (three.js keeps its render state only there):
        // one degenerate triangle whose onBeforeRender draws this frame's list
        this._scene = new THREE.Scene();
        const tri = new THREE.BufferGeometry();
        tri.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3));
        this._disp = new THREE.Mesh(tri, this.mat);
        this._disp.frustumCulled = false;
        this._disp.onBeforeRender = (r, sc, cam) => { if (this._job) this._job(r, cam); };
        this._scene.add(this._disp);
        this._job = null;
        this.sway = new Sway(this);         // (round 22) leaves, grass and water: render/motionsway.js
        const self = this;
        FRAME.motion = {
            track(o) { if (o) self.tracked.add(o); },
            untrack(o) { self.tracked.delete(o); self.noAcc.delete(o); },
            noAccumulate(o) { if (o) self.noAcc.add(o); },
            sway(o) { return !!self.sway.add(o); },         // (round 22) a mesh made in play whose material sways (userData.motionSway)
            get stats() { return self.stats; },
        };
    }

    // The meshes to look at this frame: the culler's lists and the tracked ones (their meshes)
    _collect() {
        const L = this.list;
        L.length = 0;
        const c = this.culler;
        if (c) { for (const o of c.smalls) L.push(o); for (const o of c.bigs) L.push(o); }
        if (this.tracked.size) { const add = this._add || (this._add = (o) => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh) this.list.push(o); }); for (const t of this.tracked) t.traverse(add); }
    }

    // After the scene pass, with the camera's unjittered projection. prevVP: the last frame's (taa.js keeps it).
    render(renderer, camera, depth, prevVP) {
        const T = this.target;
        if (!T || !this.enabled) return false;
        const t0 = performance.now();
        ++this.frame;
        const U = this.uniforms;
        this.curVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        U.uPrevVP.value = prevVP; U.tDepth.value = depth;
        U.uProj.value.x = camera.near; U.uProj.value.y = camera.far;
        const was = renderer.getRenderTarget(), auto = renderer.autoClear, cc = renderer.getClearColor(this._cc || (this._cc = new THREE.Color())), ca = renderer.getClearAlpha();
        renderer.setRenderTarget(T.rt);
        renderer.setClearColor(0x000000, 0);
        renderer.clear(true, true, false);
        renderer.autoClear = false;
        const sm = renderer.shadowMap, smAuto = sm.autoUpdate;
        sm.autoUpdate = false;
        this._job = this._jobFn || (this._jobFn = (r, cam) => this._drawAll(r, cam));
        renderer.render(this._scene, camera);
        this._job = null;
        sm.autoUpdate = smAuto;
        renderer.setRenderTarget(was);
        renderer.setClearColor(cc, ca); renderer.autoClear = auto;
        this.stats.ms = this.stats.ms * 0.9 + (performance.now() - t0) * 0.1;
        return true;
    }

    _drawAll(renderer, camera) {
        const f = this.frame, U = this.uniforms;
        let nm = 0, ns = 0;
        this.fr.setFromProjectionMatrix(this.curVP);
        this.halfW = Math.max(this.target.w, this.target.h) * 0.5;
        camera.getWorldPosition(this._cam);
        this._collect();
        const L = this.list;
        for (let i = 0; i < L.length; i++) {
            const o = L[i];
            if (o.userData.motion === 'none') continue;
            const e = o.matrixWorld.elements;
            let p = o.userData._mvPrev;
            if (!p) { p = o.userData._mvPrev = new Float32Array(16); for (let k = 0; k < 16; k++) p[k] = e[k]; o.userData._mvFrame = f; continue; }
            let moved = false;
            if (o.userData._mvFrame === f - 1) for (let k = 0; k < 16; k++) if (p[k] !== e[k]) { moved = true; break; }
            if (moved && nm < MAX_MESHES && o.visible && o.parent && o.geometry && o.geometry.attributes.position && !this.noAcc.has(o) && this._seen(o) && this._moves(o, p)) {
                U.uPrevModel.value.fromArray(p);
                this._draw(renderer, camera, o, 1);
                nm++;
            }
            for (let k = 0; k < 16; k++) p[k] = e[k];
            o.userData._mvFrame = f;
        }
        // the small instanced sets (the cars of the traffic): those whose instances moved
        if (this.culler) for (const o of this.culler.sets) { if (this._set(renderer, camera, o, f)) ns++; }
        // the people
        const np = this.humans ? this._people(renderer, camera, f) : 0;
        // (round 22) what sways in the wind and the water's waves
        this.stats.sway = this.sway.draw(renderer, camera, f);
        // what must not keep history
        if (this.noAcc.size) {
            U.uPad.value = 0.5;
            this._naR = renderer; this._naC = camera;
            const na = this._na || (this._na = (o) => { if (o.isMesh && o.visible) { this.uniforms.uPrevModel.value.copy(o.matrixWorld); this._draw(this._naR, this._naC, o, 2); } });
            for (const t of this.noAcc) t.traverse(na);
            U.uPad.value = 0;
        }
        U.uFlag.value = 1;
        U.uPrevModel.value.identity();
        const st = this.stats; st.meshes = nm; st.sets = ns; st.people = np;
    }

    // its own movement on the screen since the last frame (four points of its sphere, now and before, both seen with
    // this frame's camera) over a quarter of a pixel: a mesh that only trembles keeps the camera's reprojection
    _moves(o, prev) {
        const g = o.geometry, c = g.boundingSphere.center, r = g.boundingSphere.radius, P = this._pm.fromArray(prev), V = this.curVP;
        let mx = 0;
        for (let k = 0; k < 4; k++) {
            const a = this._v1.set(c.x + (k === 1 ? r : 0), c.y + (k === 2 ? r : 0), c.z + (k === 3 ? r : 0));
            const b = this._v2.copy(a);
            a.applyMatrix4(o.matrixWorld).applyMatrix4(V); b.applyMatrix4(P).applyMatrix4(V);       // (applyMatrix4 divides by w)
            const d = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) * this.halfW;
            if (d > mx) mx = d;
        }
        return mx > 0.25;
    }
    _chain(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }
    // in the camera's view, big enough to matter, and shown (it and all above it)
    _seen(o) {
        const g = o.geometry;
        if (!g.boundingSphere) g.computeBoundingSphere();
        const S = this._sph.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
        const d = Math.max(0.5, S.center.distanceTo(this._cam));
        if (S.radius / d < MIN_SIZE || !this.fr.intersectsSphere(S)) return false;
        for (let p = o; p; p = p.parent) if (!p.visible) return false;
        return true;
    }

    _draw(renderer, camera, o, flag) {
        const U = this.uniforms;
        U.uFlag.value = flag;
        o.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld);
        o.normalMatrix.getNormalMatrix(o.modelViewMatrix);
        const m = o.isInstancedMesh ? this.matI : o.isSkinnedMesh ? this.matS : this.mat;
        m.uniformsNeedUpdate = true;
        const g = o.geometry;
        if (g.groups && g.groups.length && Array.isArray(o.material)) {
            for (const gr of g.groups) renderer.renderBufferDirect(camera, this._scene, g, m, o, gr);
        } else renderer.renderBufferDirect(camera, this._scene, g, m, o, null);
    }

    // an instanced set: its last instance matrices in a float texture of its own (made once, the set's capacity)
    _set(renderer, camera, o, f) {
        if (!o.count || o.userData.motion === 'none') return false;
        const m = o.instanceMatrix.array, n = Math.min(o.count, o.instanceMatrix.count);
        let r = o.userData._mvSet;
        if (!r || r.cap < o.instanceMatrix.count) {
            const cap = o.instanceMatrix.count, data = new Float32Array(cap * 16);
            const tex = new THREE.DataTexture(data, 4, cap, THREE.RGBAFormat, THREE.FloatType);
            r = o.userData._mvSet = { cap, data, tex, frame: -9 };
            data.set(m.subarray(0, cap * 16)); tex.needsUpdate = true; r.frame = f;
            return false;
        }
        let moved = false;
        const d = r.data;
        if (r.frame === f - 1) for (let k = 0, e = n * 16; k < e; k++) if (d[k] !== m[k]) { moved = true; break; }
        if (moved && o.visible && o.parent && this._chain(o)) {
            this.uniforms.tPrevInst.value = r.tex;
            this.uniforms.uPrevModel.value.copy(o.matrixWorld);
            this._draw(renderer, camera, o, 1);
        }
        // (the texture holds the last frame's: it is uploaded before this frame's matrices are copied in; a plain loop, no views made)
        for (let k = 0, e = n * 16; k < e; k++) d[k] = m[k];
        r.tex.needsUpdate = true;
        r.frame = f;
        this.uniforms.tPrevInst.value = this.blank;
        return moved;
    }

    // the people as capsules between their joints, now and before
    _people(renderer, camera, f) {
        const H = this.humans, list = H.list;
        if (!list || !list.length) return 0;
        const g = this.capGeo, A = g.attributes.aA.array, B = g.attributes.aB.array, PA = g.attributes.aPA.array, PB = g.attributes.aPB.array, R = g.attributes.aR.array;
        let c = 0, np = 0;
        const S = SEGS.length;
        for (let i = 0; i < list.length && c + S <= MAX_CAPS; i++) {
            const fig = list[i], J = fig.f;
            if (!J || !J.pelvis) continue;
            let pr = fig._mvJ;
            const fresh = !pr || fig._mvFrame !== f - 1;
            if (!pr) pr = fig._mvJ = new Float32Array(S * 6);
            for (let s = 0; s < S; s++) {
                const sg = SEGS[s], ja = J[sg[0]], jb = J[sg[1]];
                if (!ja || !jb) continue;
                const a = ja.p, b = jb.p, o3 = c * 3, q = s * 6;
                let bx = b.x, by = b.y, bz = b.z;
                if (sg[3]) { bx = b.x + (b.x - a.x) * 1.2; by = b.y + (b.y - a.y) * 1.2; bz = b.z + (b.z - a.z) * 1.2; }     // (past the head joint: the head)
                if (fresh) { pr[q] = a.x; pr[q + 1] = a.y; pr[q + 2] = a.z; pr[q + 3] = bx; pr[q + 4] = by; pr[q + 5] = bz; }
                A[o3] = a.x; A[o3 + 1] = a.y; A[o3 + 2] = a.z; B[o3] = bx; B[o3 + 1] = by; B[o3 + 2] = bz;
                PA[o3] = pr[q]; PA[o3 + 1] = pr[q + 1]; PA[o3 + 2] = pr[q + 2]; PB[o3] = pr[q + 3]; PB[o3 + 1] = pr[q + 4]; PB[o3 + 2] = pr[q + 5];
                R[c] = sg[2];
                pr[q] = a.x; pr[q + 1] = a.y; pr[q + 2] = a.z; pr[q + 3] = bx; pr[q + 4] = by; pr[q + 5] = bz;
                c++;
            }
            fig._mvFrame = f;
            np++;
        }
        if (!c) return 0;
        for (const n of ['aA', 'aB', 'aPA', 'aPB']) { const at = g.attributes[n]; at.clearUpdateRanges(); at.addUpdateRange(0, c * 3); at.needsUpdate = true; }
        g.attributes.aR.clearUpdateRanges(); g.attributes.aR.addUpdateRange(0, c); g.attributes.aR.needsUpdate = true;
        g.instanceCount = c;
        this.stats.capsules = c;
        renderer.renderBufferDirect(camera, this._scene, g, this.capMat, this.caps, null);
        return np;
    }

    // Behind the loading screen: the three programs (a mesh, an instanced mesh, the capsules) drawn once, and every
    // swaying mesh of the scene with its own.
    warm(renderer, camera, depth, prevVP, scene = null) {
        // (a level without the upscaler has no target: a small one for the compile, so that switching it on in play compiles nothing)
        const tmp = this.target ? null : new Target('motion vectors (warm)', 4, 4, { depthBuffer: true });
        const T = this.target || tmp;
        const box = new THREE.BoxGeometry(1, 1, 1);
        const m = new THREE.Mesh(box), im = new THREE.InstancedMesh(box, undefined, 1);
        m.updateMatrixWorld(); im.updateMatrixWorld();
        const U = this.uniforms, was = renderer.getRenderTarget(), auto = renderer.autoClear, sm = renderer.shadowMap, smAuto = sm.autoUpdate;
        U.uPrevVP.value = prevVP; U.tDepth.value = depth; U.tPrevInst.value = this.blank;
        this.curVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        renderer.setRenderTarget(T.rt);
        renderer.autoClear = false; sm.autoUpdate = false;
        this._job = (r, cam) => {
            this._draw(r, cam, m, 1);
            this._draw(r, cam, im, 1);
            this.capGeo.instanceCount = 1;
            r.renderBufferDirect(cam, this._scene, this.capGeo, this.capMat, this.caps, null);
            this.capGeo.instanceCount = 0;
            this.sway.warm(r, cam, scene);
        };
        renderer.render(this._scene, camera);
        this._job = null;
        sm.autoUpdate = smAuto; renderer.autoClear = auto;
        renderer.setRenderTarget(was);
        box.dispose(); im.dispose();
        if (tmp) tmp.dispose();
    }
}
