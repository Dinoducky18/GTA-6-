// Motion vectors for what moves inside its own vertex shader (round 22): the wind in the trees' leaves, the far
// tree cards and the grass (the lawns' and the swamp's sawgrass), and the waves of the sea, the lake and a flood's sheet of water. The motion pass
// (render/motion.js) only sees matrices change; these stand still as objects and move per vertex, so until now
// they kept the camera's reprojection and smeared a little when the picture was rebuilt over several frames.
//
// How: each such mesh is drawn once more into the motion target with a small material whose vertex shader runs the
// colour material's own displacement twice: with this frame's wind or wave phase and with the last frame's (and
// the last frame's view-projection); the difference on the screen is the motion (rg), the last view depth (b),
// flag 1 (a): the format of motion.js.
//
// The displacement cannot drift apart from the colour pass, because it is not written a second time: it is taken
// from the colour material itself when the game loads.
//   leaves, cards, grass   a MeshStandardMaterial patched in onBeforeCompile: that function is run here on a stub
//                          shader of two includes, and what it puts after '#include <begin_vertex>' is the
//                          displacement (a block working on `transformed`), what it puts after '#include <common>'
//                          are its declarations; the uniforms it sets are the material's own (shared objects)
//   water                  a ShaderMaterial: its vertex shader up to 'vWP = p;' is the surface's position
//                          (world/water.js; a flood's sheet is the same text with one line changed)
// In that text the phase uniforms (uTime and uWindL, or uTimeW) become arguments, so the same lines give the
// position now and before. A material tells this file that it sways with one line where it is made:
//   material.userData.motionSway = { kind: 'leaf' | 'card' | 'grass' | 'water', from: <optional: metres, or a function
//                                    giving them: nothing of it is nearer than this>, speed: <optional, grass: the most
//                                    a vertex moves, in metres per unit of its uTime> }
// and the meshes that use such a material are found once, behind the loading screen (warm()).
//
// What it costs is kept small by drawing only where the motion can be seen:
//   reach      from the change of phase since the last frame and the size of the sway, an upper bound of how far
//              a vertex moved, and from it the distance within which that is more than a tenth of a pixel of the
//              picture drawn. Calm air: a few metres, and nothing is drawn. A gale: some tens of metres
//   instances  beyond the reach an instance's vertices leave the clip space in the vertex shader (no pixels); the
//              instances are the camera view's of the culler (render/instcull.js view 0): no culling is done here
//   the sea    only the rings of its mesh within the reach; a lake or a sheet of water only when the camera is near
//   pixels     a fragment is kept where the scene's depth is its own (the leaf cards' cut-out is not read: where a
//              card is cut away the scene's depth is of what is behind, and the fragment is dropped)
// Nothing is allocated per frame and nothing is compiled in play: one program per shader text (the leaves, the
// cards, the lawn's grass, the sawgrass near and far, the water, a flood's sheet: seven at most), compiled in
// warm(). Off below High (pipeline.js: fx.swayMv).

import * as THREE from 'three';

const THR = 0.25;               // pixels of the drawn picture a frame (the bound's: most vertices move a quarter of it): under this the camera's reprojection is kept
const MAX_DRAWS = 16;           // draw calls a frame at most
const KINDS = {
    //        the phase uniforms that become arguments          furthest reach (m), nearest worth drawing, depth tolerance (m, per m)
    leaf: { args: [['uTime', 'float'], ['uWindL', 'vec3']], max: 90, min: 4, tol: [0.05, 0.003] },
    card: { args: [['uTime', 'float'], ['uWindL', 'vec3']], max: 250, min: 4, tol: [0.08, 0.004] },
    grass: { args: [['uTime', 'float']], max: 60, min: 1.5, tol: [0.05, 0.003] },
    water: { args: [['uTimeW', 'float']], max: 150, min: 3, tol: [0.12, 0.004] },
};
const TREE_H = 16;              // metres: the tallest crown the bound is worked out for

const FRAG = /* glsl */`
uniform highp sampler2D tDepth; uniform vec4 uProj; uniform vec4 uSway;
in vec4 vCur; in vec4 vPrev; in float vZ;
layout(location = 0) out highp vec4 oMot;
float linZ(float d) { float n = uProj.x, f = uProj.y; return (2.0 * n * f) / (f + n - (d * 2.0 - 1.0) * (f - n)); }
void main() {
    if (vZ > uSway.y) discard;
    float sz = linZ(texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).x);
    if (abs(vZ - sz) > uSway.z + uSway.w * vZ) discard;
    oMot = vec4((vCur.xy / vCur.w - vPrev.xy / max(vPrev.w, 1e-4)) * 0.5, vPrev.w, 1.0);
}`;
const HEAD = /* glsl */`uniform mat4 uCurVP; uniform mat4 uPrevVP; uniform vec4 uSway; uniform float nhP0; uniform vec3 nhP1;\n`;
const OUTS = /* glsl */`\nout vec4 vCur; out vec4 vPrev; out float vZ;\n`;
const CUT = '\n//NH_SWAY_CUT\n';
const rename = (text, args) => { let t = text; args.forEach(([name], i) => { t = t.replace(new RegExp(`\\b${name}\\b`, 'g'), `nhA${i}`); }); return t; };
const sig = (args) => args.map(([, type], i) => `${type} nhA${i}`).join(', ');
const now = (args) => args.map(([name]) => name).join(', ');
const before = (args) => args.map((a, i) => `nhP${i}`).join(', ');

// The vertex shader of an instanced kind from its colour material's own patch, or null when the patch is not of the
// expected shape. uniforms: filled with the patch's (the material's shared objects).
function instancedVertex(mat, kind, uniforms, renderer) {
    if (typeof mat.onBeforeCompile !== 'function') return null;
    const stub = { uniforms, vertexShader: `#include <common>${CUT}#include <begin_vertex>`, fragmentShader: '#include <common>\n#include <color_fragment>\n#include <normal_fragment_begin>' };
    try { mat.onBeforeCompile(stub, renderer); } catch (e) { return null; }
    const parts = stub.vertexShader.split(CUT);
    if (parts.length !== 2 || !parts[1].includes('#include <begin_vertex>')) return null;
    const block = parts[1].replace('#include <begin_vertex>', '');
    const A = KINDS[kind].args;
    if (!block.trim() || !A.every(([name]) => block.includes(name) && uniforms[name])) return null;
    return `${HEAD}${parts[0]}${OUTS}
vec3 nhSwayPos(${sig(A)}) {
    vec3 transformed = vec3(position); vec3 objectNormal = vec3(normal);
    ${rename(block, A)}
    return transformed;
}
void main() {
    // (beyond the reach: no pixels)
    vec4 ic = modelMatrix * vec4(instanceMatrix[3].xyz, 1.0);
    if (distance(ic.xyz, cameraPosition) > uSway.x) { vCur = vec4(0.0); vPrev = vec4(0.0); vZ = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    mat4 m = modelMatrix * instanceMatrix;
    vCur = uCurVP * (m * vec4(nhSwayPos(${now(A)}), 1.0));
    vPrev = uPrevVP * (m * vec4(nhSwayPos(${before(A)}), 1.0));
    gl_Position = vCur; vZ = vCur.w;
}`;
}
// The water's: its vertex shader up to where the displaced point is handed on.
function waterVertex(mat) {
    const src = mat.vertexShader, A = KINDS.water.args;
    if (typeof src !== 'string') return null;
    const i = src.indexOf('void main() {'), j = src.indexOf('vWP = p;');
    if (i < 0 || j < i || !mat.uniforms || !mat.uniforms.uTimeW) return null;
    return `${HEAD}${src.slice(0, i)}${OUTS}
vec3 nhSwayPos(${sig(A)}) {
    ${rename(src.slice(i + 'void main() {'.length, j), A)}
    return p;
}
void main() {
    vCur = uCurVP * vec4(nhSwayPos(${now(A)}), 1.0);
    vPrev = uPrevVP * vec4(nhSwayPos(${before(A)}), 1.0);
    gl_Position = vCur; vZ = vCur.w;
}`;
}

export class Sway {
    constructor(motion) {
        this.motion = motion;
        this.enabled = false;           // set by the pipeline from the quality level (fx.swayMv)
        this.items = [];
        this.byMat = new Map();         // colour material -> its motion material (or null: not of the expected shape)
        this.stats = { draws: 0, reach: 0, triangles: 0 };
        this._grp = { start: 0, count: 0, materialIndex: 0 };
        this._sph = new THREE.Sphere(); this._cam = new THREE.Vector3();
    }

    _material(src, kind, renderer) {
        if (this.byMat.has(src)) return this.byMat.get(src);
        const M = this.motion.uniforms;
        const uniforms = kind === 'water' ? { ...src.uniforms } : {};
        const vs = kind === 'water' ? waterVertex(src) : instancedVertex(src, kind, uniforms, renderer);
        let m = null;
        if (vs) {
            Object.assign(uniforms, { uCurVP: M.uCurVP, uPrevVP: M.uPrevVP, tDepth: M.tDepth, uProj: M.uProj, uSway: { value: new THREE.Vector4(1e9, 1e9, 0.1, 0.004) }, nhP0: { value: 0 }, nhP1: { value: new THREE.Vector3() } });
            m = new THREE.ShaderMaterial({ name: `motion vectors (${kind})`, glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: FRAG, uniforms, depthTest: true, depthWrite: true, side: THREE.DoubleSide, blending: THREE.NoBlending });
        } else console.warn(`motion vectors: the ${kind} material is not of the shape render/motionsway.js reads; it keeps the camera's reprojection`);
        this.byMat.set(src, m);
        return m;
    }

    // A mesh whose material sways (material.userData.motionSway). view: the culler's camera view of it, if it has one.
    add(mesh, view = null, renderer = null) {
        const src = mesh && mesh.material, tag = src && !Array.isArray(src) && src.userData && src.userData.motionSway;
        if (!tag || !KINDS[tag.kind] || this.items.some((it) => it.src === mesh)) return null;
        if ((tag.kind === 'water') === !!mesh.isInstancedMesh) return null;
        const mat = this._material(src, tag.kind, renderer);
        if (!mat) return null;
        const K = KINDS[tag.kind], U = mat.uniforms;
        const it = { kind: tag.kind, K, src: mesh, view, mat, from: tag.from || 0, speed: tag.speed || 0, tU: U[K.args[0][0]], wU: K.args[1] ? U[K.args[1][0]] : null, tp: 0, wp: new THREE.Vector3(), frame: -9, rings: mesh.geometry.userData.rings || null };
        this.items.push(it);
        return it;
    }

    // Every swaying mesh of the scene (once, behind the loading screen; a mesh made later is given to add()).
    find(scene, renderer) {
        const c = this.motion.culler, views = new Map(), isView = new Set();
        if (c) for (const e of c.entries) { views.set(e.src, e.views[0]); for (const v of e.views) isView.add(v); }
        scene.traverse((o) => { if (o.isMesh && !isView.has(o) && o.material && !Array.isArray(o.material) && o.material.userData.motionSway) this.add(o, views.get(o) || null, renderer); });
    }

    // how far a vertex moved since the last frame at most (m): the change of phase times the size of the sway
    _moved(it, dT) {
        if (it.kind === 'water') {
            const u = it.mat.uniforms, W = u.uWaves.value, A = u.uWaveA.value, amp = u.uAmp.value, chop = u.uChop.value;
            let v = 0;
            for (let i = 0; i < W.length; i++) v += Math.sqrt(9.81 * 6.2831853 / W[i].z) * (A[i] + W[i].w * chop);
            return v * amp * dT;
        }
        // (the lawn's grass: its two sines and the gusts' wave, times the tuft's size; another grass gives its own bound: tag.speed)
        if (it.kind === 'grass') { const u = it.mat.uniforms; return (it.speed || (3.25 + 5.3 * (u.uGust ? u.uGust.value : 1)) * 0.085) * dT; }
        // the trees: the sway of the whole crown, the leaves' flutter (not the cards'), the bending in a storm; and a change of the wind itself
        const w = it.wU.value, s = w.y, k = (TREE_H - 2.5) * 0.022;
        let v = 1.325 * (0.5 + 0.9 * s) * k;
        if (it.kind === 'leaf') v += 7.3 * (0.012 + 0.045 * Math.min(s, 1.5));
        if (s > 1.2) v += 2.9 * 0.28 * 0.024 * TREE_H * TREE_H * Math.min(1, (s - 1.2) / 0.8);
        return v * dT + (Math.abs(s - it.wp.y) * 3 * Math.max(0.3, s) + (Math.abs(w.x - it.wp.x) + Math.abs(w.z - it.wp.z)) * 1.5 * s * s) * k;
    }

    // Called by the motion pass inside its render (after the rigid things). Returns the draw calls made.
    draw(renderer, camera, f) {
        const items = this.items, M = this.motion;
        this.stats.draws = 0; this.stats.triangles = 0;
        if (!this.enabled || !items.length) return 0;
        const px = camera.projectionMatrix.elements[5] * M.target.h * 0.5 / THR;        // metres moved -> the distance at which that is THR pixels
        const cam = camera.getWorldPosition(this._cam), useViews = !!(M.culler && M.culler.enabled);
        let n = 0, far = 0, tris = 0;
        for (let i = 0; i < items.length; i++) {
            const it = items[i], t = it.tU.value, K = it.K;
            const dT = it.frame === f - 1 ? Math.abs(t - it.tp) : 0;
            if (dT > 0 && dT < 2 && n < MAX_DRAWS) {
                const reach = Math.min(K.max, this._moved(it, dT) * px);
                const o = it.view && useViews ? it.view : it.src;
                if (reach >= K.min && reach > (typeof it.from === 'function' ? it.from() : it.from) && it.src.visible && it.src.parent && M._chain(it.src) && (!o.isInstancedMesh || o.count > 0) && this._near(it, o, cam, reach)) {
                    const U = it.mat.uniforms;
                    U.nhP0.value = it.tp; if (it.wU) U.nhP1.value.copy(it.wp);
                    // (an instance is measured at its foot)
                    U.uSway.value.set(reach + (it.kind === 'grass' ? 1 : 4), it.kind === 'water' ? reach : 1e9, K.tol[0], K.tol[1]);
                    o.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld);
                    it.mat.uniformsNeedUpdate = true;
                    const range = this._range(it, reach), g = o.geometry;
                    renderer.renderBufferDirect(camera, M._scene, g, it.mat, o, range);
                    n++;
                    tris += (range ? range.count : g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1);
                    if (reach > far) far = reach;
                }
            }
            it.tp = t; if (it.wU) it.wp.copy(it.wU.value); it.frame = f;
        }
        this.stats.draws = n; this.stats.reach = far; this.stats.triangles = tris;
        return n;
    }

    // water: is any of it within the reach of the camera
    _near(it, o, cam, reach) {
        if (it.kind !== 'water') return true;
        if (it.rings) return Math.abs(cam.y - it.mat.uniforms.uWaterY.value) < reach;      // (the sea: its mesh is round the camera)
        const g = o.geometry;
        if (!g.boundingSphere) g.computeBoundingSphere();
        const S = this._sph.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
        return S.center.distanceTo(cam) - S.radius < reach;
    }
    // the sea's mesh is rings round its middle, the nearest first in its index: only those within the reach
    _range(it, reach) {
        const R = it.rings;
        if (!R) return null;
        const bands = Math.min(R.rings - 1, Math.max(1, Math.ceil(Math.log((reach + 12) / R.r0) / Math.log(R.r1 / R.r0) * (R.rings - 1))));
        const G = this._grp;
        G.start = 0; G.count = R.segs * 3 + bands * R.segs * 6;
        return G;
    }

    // Behind the loading screen, inside the motion pass's own render: every swaying mesh drawn once (its program,
    // and the vertex layout the driver builds its shader for).
    warm(renderer, camera, scene) {
        if (scene) this.find(scene, renderer);
        for (const it of this.items) {
            it.mat.uniforms.uSway.value.set(1e9, 1e9, 1e9, 0);
            it.mat.uniformsNeedUpdate = true;
            for (const o of it.view ? [it.view, it.src] : [it.src]) {
                o.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld);
                renderer.renderBufferDirect(camera, this.motion._scene, o.geometry, it.mat, o, null);
            }
        }
    }
}
