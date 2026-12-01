// (round 19) Screen-space reflections at High and Ultra (and on wet ground at Medium).
//
// What is shiny is written by the materials themselves: the game's lighting chunk (render/pbr.glsl.js) puts into
// the scene target's alpha how much of a mirror each opaque pixel is (its Fresnel reflectance at this angle,
// faded out for rough surfaces) and its roughness, packed in one number; the sea writes 0 there (render/ssr.js
// works its Fresnel out from the depth). Everything else writes 1: not a mirror.
//
//   trace     at half the scene's size: for each shiny pixel the view-space position and normal come from the
//             depth (as the occlusion pass rebuilds them), the reflected ray is marched through the depth buffer
//             in growing steps (a different start for every pixel and every frame: the temporal upscaler
//             averages the noise away), the hit refined by halving, and the colour read there from the half-size
//             scene. Rough surfaces send their rays into a cone (a blurrier, weaker reflection)
//   confidence  a hit near the picture's edge, a ray that turns back towards the camera, a hit behind a thin
//             thing or nothing hit at all fades to nothing: there the material's own reflection (the sky
//             probe, the local probe, the wet-road mirror) is what shows - the fallback
//   composite (render/grade.js) the pixel keeps (1 - w) of its colour and takes w of the reflection
//
// One program, a number of steps from the quality level (uniform): nothing is compiled in play. The target is
// half size, 16-bit float, 8 bytes a pixel.

import * as THREE from 'three';
import { Target } from './fsq.js';

const SSR_FRAG = /* glsl */`
uniform highp sampler2D tDepth; uniform vec4 uD;          // the scene's depth, its used region (scale xy, clamp zw)
uniform sampler2D tScene;                                 // the HDR scene (its alpha: the mirror mask)
uniform sampler2D tCol; uniform vec4 uC;                  // the half-size scene (colour to reflect)
uniform vec4 uProj;                                       // projection [0][0], [1][1], near, far
uniform vec4 uK;                                          // steps, longest ray (m), frame (for the noise), wet only (1)
uniform vec3 uUpV;                                        // the world's up in view space (the sea's normal)
uniform vec2 uTexel;
float linZ(float d) { float n = uProj.z, f = uProj.w; return (2.0 * n * f) / (f + n - (d * 2.0 - 1.0) * (f - n)); }
float rawDepth(vec2 uv) { return texture(tDepth, min(uv * uD.xy, uD.zw)).x; }
vec3 posAt(vec2 uv, float dist) { return vec3((uv * 2.0 - 1.0) / uProj.xy * dist, -dist); }
vec2 toUv(vec3 p) { return (p.xy * uProj.xy / -p.z) * 0.5 + 0.5; }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
    o = vec4(0.0);
    float d = rawDepth(vUv);
    if (d >= 0.99999) return;
    float a = texture(tScene, min(vUv * uD.xy, uD.zw)).a;
    // decode: 1 not a mirror; 0 the sea; otherwise 1 - 0.5 * (level + 0.05 + 0.85 * roughness) / 16
    bool sea = a < 0.02;
    float enc = (1.0 - a) * 2.0;
    // (the roughness is stored between 0.05 and 0.9 of a level: a 16-bit float's rounding never carries it over)
    float mask = sea ? 1.0 : floor(enc * 16.0) / 15.0;
    float rough = sea ? 0.06 : clamp((fract(enc * 16.0) - 0.05) / 0.85, 0.0, 1.0);
    if (!sea && (a > 0.999 || mask < 0.04)) return;
    float dist = linZ(d);
    if (dist > 400.0) return;
    vec3 p = posAt(vUv, dist);
    vec3 n;
    if (sea) n = uUpV;
    else {
        vec2 ex = vec2(uTexel.x, 0.0), ey = vec2(0.0, uTexel.y);
        vec3 px1 = posAt(vUv + ex, linZ(rawDepth(vUv + ex))), px0 = posAt(vUv - ex, linZ(rawDepth(vUv - ex)));
        vec3 py1 = posAt(vUv + ey, linZ(rawDepth(vUv + ey))), py0 = posAt(vUv - ey, linZ(rawDepth(vUv - ey)));
        vec3 dx = abs(px1.z - p.z) < abs(p.z - px0.z) ? px1 - p : p - px0;
        vec3 dy = abs(py1.z - p.z) < abs(p.z - py0.z) ? py1 - p : p - py0;
        n = normalize(cross(dx, dy));
    }
    vec3 v = normalize(p);
    float NoV = clamp(dot(n, -v), 0.0, 1.0);
    if (sea) mask = 0.02 + 0.98 * pow(1.0 - NoV, 5.0);
    if (uK.w > 0.5 && !sea && mask < 0.2) return;     // (Medium, wet ground only: the puddles and the film of water)
    float nz = ign(gl_FragCoord.xy + uK.z * 7.13);
    vec3 r = reflect(v, n);
    // rough surfaces: the ray somewhere in a cone round the mirror direction (blurred over frames)
    if (rough > 0.02) {
        vec3 t = normalize(abs(r.y) < 0.9 ? cross(r, vec3(0.0, 1.0, 0.0)) : cross(r, vec3(1.0, 0.0, 0.0))), b = cross(r, t);
        float an = (nz + uK.z * 0.618) * 6.2831853, rad = rough * rough * 0.9 * sqrt(fract(nz * 3.7 + 0.31));
        r = normalize(r + (t * cos(an) + b * sin(an)) * rad);
        if (dot(r, n) < 0.0) r = reflect(r, n);
    }
    float maxL = min(uK.y, dist * 1.5 + 8.0);
    // (a ray that points at the camera leaves the picture's depth at once: fade it)
    float facing = 1.0 - smoothstep(-0.1, 0.6, r.z);
    if (facing <= 0.0) return;
    int steps = int(uK.x);
    float t = 0.0, prevT = 0.0;
    float stepL = maxL / (uK.x * uK.x * 0.5);
    bool hit = false;
    vec2 huv = vec2(0.0);
    float thick = 0.35 + dist * 0.02;
    for (int i = 1; i <= 32; i++) {
        if (i > steps) break;
        prevT = t;
        float fi = float(i) - 1.0 + nz;
        t = stepL * (fi * fi * 0.5 + fi) + 0.08 * dist * 0.01 + 0.05;
        if (t > maxL) break;
        vec3 q = p + r * t;
        if (q.z > -uProj.z) break;
        vec2 uv = toUv(q);
        if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
        float sz = linZ(rawDepth(uv));
        float dz = -q.z - sz;
        if (dz > 0.0 && dz < thick + t * 0.04) {
            // refine between the last two steps
            float lo = prevT, hi = t;
            for (int k = 0; k < 4; k++) {
                float m = 0.5 * (lo + hi);
                vec3 qm = p + r * m;
                vec2 um = toUv(qm);
                float szm = linZ(rawDepth(um));
                if (-qm.z - szm > 0.0) hi = m; else lo = m;
            }
            huv = toUv(p + r * hi);
            hit = true;
            break;
        }
    }
    if (!hit) return;
    // the hit is no good near the picture's edge, on the far plane (the sky: the probe has it), or on a back face
    vec2 e = smoothstep(0.0, 0.08, huv) * smoothstep(0.0, 0.08, 1.0 - huv);
    float hd = rawDepth(huv);
    if (hd >= 0.99999) return;
    float fade = e.x * e.y * facing * (1.0 - smoothstep(0.6, 1.0, t / maxL)) * (1.0 - smoothstep(0.35, 0.8, rough));
    vec3 col = texture(tCol, min(huv * uC.xy, uC.zw)).rgb;
    if (any(isnan(col)) || any(isinf(col))) return;
    col = min(col, vec3(32.0));
    float w = clamp(mask * fade, 0.0, 1.0) * (sea ? 0.9 : 1.0);
    o = vec4(col * w, w);
}`;

export class Ssr {
    constructor(fs) {
        this.fs = fs;
        this.t = null;
        this.steps = 16;
        this.wetOnly = false;
        this.frame = 0;
        this.mSsr = fs.material('ssr', SSR_FRAG, {
            tDepth: { value: null }, uD: { value: null }, tScene: { value: null }, tCol: { value: null }, uC: { value: null },
            uProj: { value: new THREE.Vector4() }, uK: { value: new THREE.Vector4(16, 80, 0, 0) }, uUpV: { value: new THREE.Vector3(0, 1, 0) }, uTexel: { value: new THREE.Vector2() },
        });
        this._up = new THREE.Vector3();
    }
    allocate(W, H) {
        this.release();
        this.t = new Target('ssr (half)', Math.ceil(W / 2), Math.ceil(H / 2), { filter: THREE.LinearFilter });
    }
    release() { if (this.t) { this.t.dispose(); this.t = null; } }
    get targets() { return this.t ? [this.t] : []; }
    get ready() { return !!this.t; }

    // scene: the HDR Target (depth, alpha mask); half: the half-size scene. Returns the target.
    render(scene, half, camera, w, h) {
        const t = this.t;
        t.use(Math.ceil(w / 2), Math.ceil(h / 2));
        const u = this.mSsr.uniforms, pm = camera.projectionMatrix.elements;
        u.tDepth.value = scene.depth; u.uD.value = scene.st; u.tScene.value = scene.texture;
        u.tCol.value = half.texture; u.uC.value = half.st;
        u.uProj.value.set(pm[0], pm[5], camera.near, camera.far);
        u.uK.value.set(this.steps, 90, (this.frame++ % 64), this.wetOnly ? 1 : 0);
        u.uUpV.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
        u.uTexel.value.set(2 / Math.max(8, w), 2 / Math.max(8, h));
        this.fs.draw(this.mSsr, t);
        return t;
    }

    // Behind the loading screen: the program, also when this level has no target.
    warm(scene, half, camera) {
        if (this.ready || !half) return;
        const tt = new Target('ssr warm', 4, 4);
        const keep = this.t; this.t = tt;
        try { this.render(scene, half, camera, 8, 8); } finally { this.t = keep; tt.dispose(); }
    }
}
