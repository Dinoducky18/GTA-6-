// Ambient occlusion from the depth buffer, at half resolution.
//
//   1. occlusion: for every half-resolution pixel the view-space position and normal are
//      rebuilt from depth (the normal from the nearer of the two neighbours on each
//      axis, so it does not bend across silhouettes), then a spiral of samples in the
//      hemisphere over the surface is tested against the depth buffer. The spiral is
//      turned per pixel by a fixed screen pattern (interleaved gradient noise): it does
//      not change from frame to frame, so the result does not crawl when the camera
//      stands still and does not swim when it moves.
//   2. two blur passes (across, then down) that weigh each tap by how close its depth is
//      to the centre's: the pattern goes, edges stay.
//   3. the final pass (grade.js) reads it with a depth-aware upsample to full resolution.
// The target holds occlusion in red and the linear depth (distance / far) in green.

import * as THREE from 'three';
import { Target } from './fsq.js';

const DEPTH_GLSL = /* glsl */`
uniform highp sampler2D tDepth;
uniform vec4 uD;            // the depth texture's used region (scale xy, clamp zw)
uniform vec4 uProj;         // projection [0][0], [1][1], near, far
float linZ(float d) { float n = uProj.z, f = uProj.w; return (2.0 * n * f) / (f + n - (d * 2.0 - 1.0) * (f - n)); }
float rawDepth(vec2 uv) { return texture(tDepth, min(uv * uD.xy, uD.zw)).x; }
vec3 posAt(vec2 uv, float dist) { return vec3((uv * 2.0 - 1.0) / uProj.xy * dist, -dist); }
`;

const SSAO_FRAG = /* glsl */`
${DEPTH_GLSL}
uniform vec2 uTexel;        // one pixel of this pass in vUv units
uniform float uRadius; uniform int uSamples; uniform float uFar;
uniform vec3 uNear;         // (round 9) short-range occlusion near the camera: samples (0 off), up to this distance (m), radius (m)
uniform float uSpin;        // (round 9) the pattern turned per frame where temporal upscaling averages it (0 otherwise)
void main() {
    float d = rawDepth(vUv);
    if (d >= 0.99999) { o = vec4(1.0, 1.0, 0.0, 1.0); return; }
    float dist = linZ(d);
    float zn = dist / uProj.w;
    if (dist > uFar) { o = vec4(1.0, zn, 0.0, 1.0); return; }
    vec3 p = posAt(vUv, dist);
    vec2 ex = vec2(uTexel.x, 0.0), ey = vec2(0.0, uTexel.y);
    vec3 px1 = posAt(vUv + ex, linZ(rawDepth(vUv + ex))), px0 = posAt(vUv - ex, linZ(rawDepth(vUv - ex)));
    vec3 py1 = posAt(vUv + ey, linZ(rawDepth(vUv + ey))), py0 = posAt(vUv - ey, linZ(rawDepth(vUv - ey)));
    vec3 dx = abs(px1.z - p.z) < abs(p.z - px0.z) ? px1 - p : p - px0;
    vec3 dy = abs(py1.z - p.z) < abs(p.z - py0.z) ? py1 - p : p - py0;
    vec3 n = normalize(cross(dx, dy));
    vec3 t = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0)));
    vec3 b = cross(n, t);
    float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uSpin);
    // the radius in metres grows with distance so that it stays a few pixels wide
    float r = uRadius * clamp(dist / 9.0, 0.55, 3.0);
    float occ = 0.0, fs = float(uSamples);
    for (int i = 0; i < uSamples; i++) {
        float fi = float(i);
        float a = (fi + noise) * 2.399963;
        float rr = sqrt((fi + 0.5) / fs);
        vec3 sp = p + (t * cos(a) * rr + b * sin(a) * rr + n * (0.1 + 0.8 * (1.0 - rr))) * r;
        vec2 suv = (sp.xy * uProj.xy / -sp.z) * 0.5 + 0.5;
        float sd = linZ(rawDepth(suv));
        float sdist = -sp.z;
        // nearer than the sample by more than the bias: in the way; far nearer: something else in front
        float range = smoothstep(0.0, 1.0, r / max(abs(dist - sd), 1e-3));
        occ += step(sd, sdist - 0.025 - dist * 0.0025) * range;
    }
    float ao = 1.0 - occ / fs;
    // (round 9) contact occlusion: a few samples a hand's width round the point, near the camera only (where a wheel
    // meets the road, a bin the pavement, a sill the wall), faded out before uNear.y
    if (uNear.x > 0.5 && dist < uNear.y) {
        float rn = uNear.z * clamp(dist / 6.0, 0.6, 1.6), occN = 0.0;
        for (int i = 0; i < 6; i++) {
            if (float(i) >= uNear.x) break;
            float fi = float(i);
            float a = (fi + noise) * 2.399963 + 1.1;
            float rr = sqrt((fi + 0.5) / uNear.x);
            vec3 sp = p + (t * cos(a) * rr + b * sin(a) * rr + n * (0.15 + 0.6 * (1.0 - rr))) * rn;
            vec2 suv = (sp.xy * uProj.xy / -sp.z) * 0.5 + 0.5;
            float sd = linZ(rawDepth(suv));
            float range = smoothstep(0.0, 1.0, rn / max(abs(dist - sd), 1e-3));
            occN += step(sd, -sp.z - 0.01 - dist * 0.0012) * range;
        }
        float aoN = 1.0 - occN / uNear.x;
        ao = min(ao, mix(1.0, aoN, 0.8 * (1.0 - smoothstep(uNear.y * 0.6, uNear.y, dist))));
    }
    ao = mix(1.0, ao, smoothstep(uFar, uFar * 0.55, dist));
    o = vec4(ao, zn, 0.0, 1.0);
}`;

const BLUR_FRAG = /* glsl */`
uniform sampler2D tAO; uniform vec4 uA; uniform vec2 uDir;
vec2 tap(vec2 uv) { return texture(tAO, min(uv * uA.xy, uA.zw)).rg; }
void main() {
    vec2 c = tap(vUv);
    if (c.g >= 0.9999) { o = vec4(1.0, c.g, 0.0, 1.0); return; }
    float sum = c.r * 0.30, w = 0.30;
    // a difference of 2 % of the distance (plus a few centimetres) is another surface
    float tol = 1.0 / (c.g * 0.02 + 0.00002);
    for (int i = 1; i <= 3; i++) {
        float k = i == 1 ? 0.22 : i == 2 ? 0.10 : 0.03;
        vec2 off = uDir * float(i);
        vec2 a = tap(vUv + off), b = tap(vUv - off);
        float wa = k * exp(-pow((a.g - c.g) * tol, 2.0)), wb = k * exp(-pow((b.g - c.g) * tol, 2.0));
        sum += a.r * wa + b.r * wb; w += wa + wb;
    }
    o = vec4(sum / w, c.g, 0.0, 1.0);
}`;

export class Ssao {
    constructor(fs) {
        this.fs = fs;
        this.a = null; this.b = null;
        this.samples = 8;
        this.radius = 0.7;
        this.far = 110;
        this.near = 0;              // (round 9) contact samples (0 off): render/pipeline.js sets it from fx.contact
        this.spin = false;          // (round 9) turn the pattern every frame (temporal upscaling averages it)
        this.frame = 0;
        this.div = 2;               // (round 16) 2: half the scene's size, 3: a third (High), from fx.ssaoDiv
        this.mSsao = fs.material('ssao', SSAO_FRAG, {
            tDepth: { value: null }, uD: { value: null }, uProj: { value: new THREE.Vector4() }, uTexel: { value: new THREE.Vector2() },
            uRadius: { value: this.radius }, uSamples: { value: 8 }, uFar: { value: this.far },
            uNear: { value: new THREE.Vector3(0, 25, 0.18) }, uSpin: { value: 0 },
        });
        this.mBlur = fs.material('ssao blur', BLUR_FRAG, { tAO: { value: null }, uA: { value: null }, uDir: { value: new THREE.Vector2() } });
    }

    // Targets at half the (allocated) size of the scene.
    allocate(W, H) {
        this.release();
        const o = { format: THREE.RGFormat, type: THREE.HalfFloatType, filter: THREE.NearestFilter };
        this.a = new Target('ssao', Math.ceil(W / 2), Math.ceil(H / 2), o);
        this.b = new Target('ssao blur', Math.ceil(W / 2), Math.ceil(H / 2), o);
    }
    release() {
        if (this.a) { this.a.dispose(); this.b.dispose(); this.a = this.b = null; }
    }
    get targets() { return this.a ? [this.a, this.b] : []; }

    // scene: the Target with the depth texture; w, h: the used size of the scene.
    render(scene, camera, w, h) {
        const a = this.a, b = this.b, fs = this.fs;
        const dv = Math.max(2, this.div || 2);
        a.use(Math.ceil(w / dv), Math.ceil(h / dv)); b.use(a.w, a.h);
        const u = this.mSsao.uniforms, pm = camera.projectionMatrix.elements;
        u.tDepth.value = scene.depth; u.uD.value = scene.st;
        u.uProj.value.set(pm[0], pm[5], camera.near, camera.far);
        u.uTexel.value.set(1 / a.w, 1 / a.h);
        u.uSamples.value = this.samples; u.uRadius.value = this.radius; u.uFar.value = this.far;
        u.uNear.value.x = this.near;
        u.uSpin.value = this.spin ? ((this.frame++ * 0.618034) % 1) : 0;
        fs.draw(this.mSsao, a);
        const m = this.mBlur.uniforms;
        m.tAO.value = a.texture; m.uA.value = a.st; m.uDir.value.set(1 / a.w, 0);
        fs.draw(this.mBlur, b);
        m.tAO.value = b.texture; m.uA.value = b.st; m.uDir.value.set(0, 1 / a.h);
        fs.draw(this.mBlur, a);
        return a;
    }
}
