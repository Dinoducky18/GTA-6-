// The environment map: what the sky (and the photographed sky under it, when the build
// has one) looks like in every direction, blurred in steps for rougher and rougher
// surfaces. Reflections and ambient light of every material come from it.
//
// It is laid out exactly as three.js lays out its own prefiltered environment maps
// (a "CubeUV" atlas: six cube faces per level, sharp levels stacked upwards, the
// blurriest ones side by side), so three.js's materials and the project's own lighting
// chunk read it with the sampling code they already have, and scene.environment is set
// once and never changes.
//
// What is different is how it is made: never in one frame. A refresh is a cycle of
// small steps, one per frame:
//   step 0        the sky is drawn into a 512 x 256 panorama with mip levels
//   step 1        level 0 (mirror-sharp): the sky function itself, per texel
//   steps 2 ...   one blurred level each: a Gaussian lobe of that level's width, 24
//                 samples from the panorama at a mip level that matches their spacing
// 12 or 13 frames for a whole refresh, each costing one small full-screen pass. While
// a cycle runs, some levels are a few seconds of game time older than others, which
// cannot be seen. start() begins a cycle, step() does the next step, complete() runs
// one to its end at once (behind the loading screen).

import * as THREE from 'three';

const LOD_MIN = 4;
const EXTRA_LOD_SIGMA = [0.125, 0.215, 0.35, 0.446, 0.526, 0.582];     // three.js's own widths (radians)

const VERT = 'precision highp float;\nin vec3 position;\nout vec2 vUv;\nvoid main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const DIR_GLSL = /* glsl */`
// the direction a texel of a face stands for (three.js's cube layout)
vec3 faceDirection(vec2 uv, float face) {
    uv = 2.0 * uv - 1.0;
    vec3 d = vec3(uv, 1.0);
    if (face == 0.0) d = d.zyx;
    else if (face == 1.0) { d = d.xzy; d.xz *= -1.0; }
    else if (face == 2.0) d.x *= -1.0;
    else if (face == 3.0) { d = d.zyx; d.xz *= -1.0; }
    else if (face == 4.0) { d = d.xzy; d.xy *= -1.0; }
    else d.z *= -1.0;
    return normalize(d);
}
// this pixel of a level's 3 x 2 block of faces -> direction (each face has a one-texel border)
vec3 texelDirection(vec2 uv, float size) {
    vec2 p = uv * vec2(3.0, 2.0) * size;
    vec2 cell = min(floor(p / size), vec2(2.0, 1.0));
    vec2 f = (p - cell * size - 1.0) / (size - 2.0);
    return faceDirection(f, cell.x + 3.0 * cell.y);
}
vec2 panoUv(vec3 d) { return vec2(atan(d.z, d.x) / 6.2831853 + 0.5, acos(clamp(d.y, -1.0, 1.0)) / 3.14159265); }
vec3 panoDir(vec2 uv) { float a = (uv.x - 0.5) * 6.2831853, t = uv.y * 3.14159265; return vec3(sin(t) * cos(a), cos(t), sin(t) * sin(a)); }
`;

// GLSL that reads the atlas: `vec3 nhEnvSample(sampler2D env, vec3 dir, float roughness)`.
// For shaders that are not three.js materials (the sea); size: the probe's size.
export function envSampleGlsl(size) {
    const W = 3 * Math.max(size, 16 * 7), H = 4 * size, lodMax = Math.log2(size);
    return /* glsl */`
float nhEnvFace(vec3 d) {
    vec3 a = abs(d);
    if (a.x > a.z) return a.x > a.y ? (d.x > 0.0 ? 0.0 : 3.0) : (d.y > 0.0 ? 1.0 : 4.0);
    return a.z > a.y ? (d.z > 0.0 ? 2.0 : 5.0) : (d.y > 0.0 ? 1.0 : 4.0);
}
vec2 nhEnvFaceUv(vec3 d, float face) {
    vec2 uv;
    if (face == 0.0) uv = vec2(d.z, d.y) / abs(d.x);
    else if (face == 1.0) uv = vec2(-d.x, -d.z) / abs(d.y);
    else if (face == 2.0) uv = vec2(-d.x, d.y) / abs(d.z);
    else if (face == 3.0) uv = vec2(-d.z, d.y) / abs(d.x);
    else if (face == 4.0) uv = vec2(-d.x, d.z) / abs(d.y);
    else uv = vec2(d.x, d.y) / abs(d.z);
    return 0.5 * (uv + 1.0);
}
// lod: log2 of the face size; below 4 the six blurriest levels, side by side
vec3 nhEnvTap(sampler2D env, vec3 dir, float lod) {
    float face = nhEnvFace(dir);
    float extra = max(4.0 - lod, 0.0);
    float faceSize = exp2(max(lod, 4.0));
    vec2 uv = nhEnvFaceUv(dir, face) * (faceSize - 2.0) + 1.0;
    if (face > 2.0) { uv.y += faceSize; face -= 3.0; }
    uv.x += face * faceSize + extra * 48.0;
    uv.y += 4.0 * (${size.toFixed(1)} - faceSize);
    return texture2D(env, uv * vec2(${(1 / W).toFixed(8)}, ${(1 / H).toFixed(8)})).rgb;
}
vec3 nhEnvSample(sampler2D env, vec3 dir, float roughness) {
    float lod;
    if (roughness >= 0.8) lod = (1.0 - roughness) * 5.0 - 2.0;
    else if (roughness >= 0.4) lod = (0.8 - roughness) * 7.5 - 1.0;
    else if (roughness >= 0.305) lod = (0.4 - roughness) / 0.095 + 2.0;
    else if (roughness >= 0.21) lod = (0.305 - roughness) / 0.095 + 3.0;
    else lod = -2.0 * log2(1.16 * max(roughness, 1e-4));
    lod = clamp(lod, -2.0, ${lodMax.toFixed(1)});
    float f = fract(lod), i = floor(lod);
    vec3 a = nhEnvTap(env, dir, i);
    return f == 0.0 ? a : mix(a, nhEnvTap(env, dir, i + 1.0), f);
}`;
}

export class EnvProbe {
    // radiance: GLSL that defines `vec3 nhEnvRadiance(vec3 dir)` (three.js style: texture2D),
    // uniforms: what it needs. size: the cube face of the sharpest level (128 or 256).
    constructor(renderer, { size = 256, radiance, uniforms }) {
        this.renderer = renderer;
        this.size = size;
        const lodMax = Math.log2(size);
        // levels: face size, blur width, where in the atlas
        this.levels = [];
        const total = lodMax - LOD_MIN + 1 + EXTRA_LOD_SIGMA.length;
        for (let i = 0, lod = lodMax; i < total; i++) {
            const s = 2 ** lod;
            const extra = i - (lodMax - LOD_MIN);       // 1.. for the side-by-side levels
            const sigma = extra > 0 ? EXTRA_LOD_SIGMA[extra - 1] : i === 0 ? 0 : 1 / s;
            this.levels.push({ size: s, sigma, x: extra > 0 ? 3 * s * extra : 0, y: 4 * (size - s) });
            if (lod > LOD_MIN) lod--;
        }
        const W = 3 * Math.max(size, 16 * 7), H = 4 * size;
        this.target = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
        this.target.texture.name = 'nh.environment';
        this.target.texture.mapping = THREE.CubeUVReflectionMapping;
        this.target.texture.colorSpace = THREE.LinearSRGBColorSpace;
        this.target.scissorTest = true;
        this.texture = this.target.texture;
        this.pano = new THREE.WebGLRenderTarget(size * 2, size, { type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true });
        this.pano.texture.name = 'nh.environment panorama';
        this.pano.texture.wrapS = THREE.RepeatWrapping;
        const head = `precision highp float;\nprecision highp int;\n#define texture2D texture\nin vec2 vUv;\nout vec4 o;\n${DIR_GLSL}`;
        const mat = (name, body, extra) => new THREE.RawShaderMaterial({ name, glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: head + body, uniforms: { ...uniforms, ...extra }, depthTest: false, depthWrite: false, toneMapped: false });
        this.mPano = mat('nh.env panorama', `${radiance}\nvoid main() { o = vec4(min(nhEnvRadiance(panoDir(vUv)), vec3(64.0)), 1.0); }`, {});
        this.mSharp = mat('nh.env level 0', `${radiance}\nuniform float uSize;\nvoid main() { o = vec4(min(nhEnvRadiance(texelDirection(vUv, uSize)), vec3(64.0)), 1.0); }`, { uSize: { value: size } });
        this.mBlur = mat('nh.env blur', /* glsl */`
            uniform sampler2D tPano; uniform float uSize; uniform float uSigma; uniform float uPanoH;
            void main() {
                vec3 n = texelDirection(vUv, uSize);
                vec3 t = normalize(abs(n.y) < 0.99 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0)));
                vec3 b = cross(n, t);
                const int K = 24;
                // the spacing of the samples decides which mip level of the panorama to read
                float spacing = uSigma * 2.5 / sqrt(float(K));
                float lod = max(0.0, log2(max(spacing, 1.0 / uSize) * uPanoH / 3.14159265));
                vec3 sum = vec3(0.0);
                for (int i = 0; i < K; i++) {
                    // a Gaussian of width uSigma round n: the golden-angle spiral, radii by the inverse of its distribution
                    float u = (float(i) + 0.5) / float(K);
                    float r = uSigma * sqrt(-2.0 * log(1.0 - u * 0.989));
                    float a = float(i) * 2.399963;
                    vec3 d = normalize(n + tan(min(r, 1.4)) * (cos(a) * t + sin(a) * b));
                    sum += textureLod(tPano, panoUv(d), lod).rgb;
                }
                o = vec4(sum / float(K), 1.0);
            }`, { tPano: { value: this.pano.texture }, uSize: { value: size }, uSigma: { value: 0.1 }, uPanoH: { value: size } });
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
        this.mesh = new THREE.Mesh(g, this.mPano);
        this.mesh.frustumCulled = false;
        this.scene = new THREE.Scene();
        this.scene.add(this.mesh);
        this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        this.at = -1;               // the next step of the running cycle (-1: none)
        this.cycles = 0;
        this.steps = this.levels.length + 1;
        this.filled = false;
    }

    get busy() { return this.at >= 0; }
    start() { if (this.at < 0) this.at = 0; }

    // One step of the running cycle. Returns true while there is more to do.
    step() {
        if (this.at < 0) return false;
        const r = this.renderer, prev = r.getRenderTarget(), auto = r.autoClear;
        r.autoClear = false;
        if (this.at === 0) {
            this.mesh.material = this.mPano;
            r.setRenderTarget(this.pano);
            r.render(this.scene, this.camera);
        } else {
            const L = this.levels[this.at - 1];
            const m = this.at === 1 ? this.mSharp : this.mBlur;
            m.uniforms.uSize.value = L.size;
            if (m === this.mBlur) m.uniforms.uSigma.value = L.sigma;
            this.mesh.material = m;
            this.target.viewport.set(L.x, L.y, 3 * L.size, 2 * L.size);
            this.target.scissor.set(L.x, L.y, 3 * L.size, 2 * L.size);
            r.setRenderTarget(this.target);
            r.render(this.scene, this.camera);
        }
        r.autoClear = auto;
        r.setRenderTarget(prev);
        this.at++;
        if (this.at > this.levels.length) { this.at = -1; this.cycles++; this.filled = true; }
        return this.at >= 0;
    }

    // A whole cycle now (start-up, tests).
    complete() {
        this.at = 0;
        while (this.step()) { /* every step */ }
    }

    bytes() { return this.target.width * this.target.height * 8 + Math.round(this.pano.width * this.pano.height * 8 * 4 / 3); }

    dispose() {
        this.target.dispose(); this.pano.dispose();
        this.mPano.dispose(); this.mSharp.dispose(); this.mBlur.dispose();
        this.mesh.geometry.dispose();
    }
}
