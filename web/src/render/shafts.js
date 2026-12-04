// (round 19) Light shafts and sunlit haze ("volumetric fog"), from Medium up. (Round 20: also height fog and the
// light of lamps and headlights in the air, at High (lighter) and Ultra; see uV below.)
//
// At a quarter of the scene's size: for each pixel the view ray is walked from the camera to what it hits (at most
// uK.y metres) in a few steps, and at each step the sun's nearest shadow cascade (render/csm.js) says whether the
// sun reaches that point of the air. Lit air scatters sunlight towards the eye by the angle to the sun (a
// Henyey-Greenstein lobe: strongest looking towards the sun, a little all round), thicker near the ground (the
// haze thins with height) and in hazy weather, early and late in the day. So the sun through palms, between
// towers or under a bridge draws bright shafts with shadow between them, from any angle, not only when the sun
// is in the picture. The walk starts at a different place for every pixel and frame (the temporal upscaler
// averages it); where there are no shadows the air is lit everywhere (the haze, no shafts).
//
// The result is light added to the HDR scene in the composite (render/grade.js), before exposure and tone
// mapping, so it is exposed and tone mapped like everything else. One program, the number of steps a uniform.

import * as THREE from 'three';
import { Target } from './fsq.js';

const SHAFT_FRAG = /* glsl */`
uniform highp sampler2D tDepth; uniform vec4 uD;
uniform sampler2D tShadow;                     // the first cascade's map (depth packed in RGBA)
uniform mat4 uShadowM;                         // world -> its texture coordinates and depth
uniform vec4 uShadowR;                         // where the cascade lies in the map it shares with the others (render/csm.js): start, size, as shares of the map
uniform mat4 uInvVP;                           // clip -> world (this frame)
uniform vec3 uCam;                             // the camera's position
uniform vec3 uSunDir;                          // towards the sun (world)
uniform vec4 uK;                               // steps, longest walk (m), frame, shadows (1) or not (0)
uniform vec4 uF;                               // density, height falloff (1/m), ground height, phase g
// ---- (round 20) volumetric fog: the same walk also gathers height fog in low ground and over water, and the light of
// the nearest lamps and headlights scattered by the air. uV.x 0 switches all of it off (a uniform: no new program)
uniform vec3 uSunCol;                          // the sun's light (colour x strength x the shafts' k)
uniform vec4 uH;                               // height fog: density, the height it lies on (m), falloff (1/m), share lit by the sun
uniform vec3 uAmb;                             // the fog's own light (sky and city glow in it)
uniform vec4 uV;                               // on, the number of lights, the lights' strength, extinction on (1) / off (0)
uniform vec4 uVL[16];                          // per light: position, reach; colour x strength, cone cos (-2: all round); direction, 0
const vec4 UF4 = vec4(255.0 / 256.0 / vec3(1.0, 256.0, 65536.0), 1.0 / 16777216.0);
float shadowAt(vec3 wp) {
    vec4 sc = uShadowM * vec4(wp, 1.0);
    vec3 c = sc.xyz / sc.w;
    if (c.x < 0.0 || c.y < 0.0 || c.x > 1.0 || c.y > 1.0 || c.z > 1.0) return 1.0;
    float d = dot(texture(tShadow, uShadowR.xy + c.xy * uShadowR.zw), UF4);
    return step(c.z - 0.002, d);
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
    float d = texture(tDepth, min(vUv * uD.xy, uD.zw)).x;
    vec4 wh = uInvVP * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    vec3 wp = wh.xyz / wh.w;
    vec3 ray = wp - uCam;
    float len = length(ray);
    vec3 dir = ray / max(len, 1e-4);
    float L = min(len, uK.y);
    if (d >= 0.99999) L = uK.y;
    // the phase: how much of the sun's light the air sends this way
    float g = uF.w, mu = dot(dir, uSunDir);
    float ph = (1.0 - g * g) / (12.566 * pow(max(1.0 + g * g - 2.0 * g * mu, 1e-4), 1.5));
    ph = ph * 0.85 + 0.15 * 0.0796;
    int n = int(uK.x);
    float dt = L / uK.x, jit = ign(gl_FragCoord.xy + uK.z * 5.37);
    vec3 acc = vec3(0.0); float trans = 1.0;
    int nl = int(uV.y);
    for (int i = 0; i < 24; i++) {
        if (i >= n) break;
        float t = (float(i) + jit) * dt;
        vec3 q = uCam + dir * t;
        float dens = uF.x * exp(-max(q.y - uF.z, 0.0) * uF.y);
        float lit = uK.w > 0.5 ? shadowAt(q) : 1.0;
        float hd = 0.0;
        vec3 add = uSunCol * (lit * dens * ph);
        if (uV.x > 0.0) {
            hd = uH.x * exp(-max(q.y - uH.y, 0.0) * uH.z);
            add += uAmb * hd + uSunCol * (lit * hd * ph * uH.w);
            for (int k = 0; k < 5; k++) {
                if (k >= nl) break;
                vec4 lp = uVL[k * 3], lc = uVL[k * 3 + 1], ld = uVL[k * 3 + 2];
                vec3 dv = q - lp.xyz;
                float r2 = dot(dv, dv), R2 = lp.w * lp.w;
                if (r2 < R2) {
                    float fall = 1.0 - r2 / R2;
                    float cone = lc.w < -1.5 ? 1.0 : smoothstep(lc.w, mix(lc.w, 1.0, 0.35), dot(dv * inversesqrt(max(r2, 1e-4)), ld.xyz));
                    add += lc.rgb * (fall * fall * cone / (1.0 + r2 * 0.12)) * (dens + hd) * uV.z;
                }
            }
        }
        acc += add * dt * trans;
        trans *= exp(-(dens * 0.6 + hd) * dt);
    }
    o = vec4(acc, uV.w > 0.5 ? trans : 1.0);
}`;

const BLUR_FRAG = /* glsl */`
uniform sampler2D tSrc; uniform vec4 uA; uniform vec2 uDir;
void main() {
    vec4 c = texture(tSrc, min(vUv * uA.xy, uA.zw)) * 0.4;
    c += texture(tSrc, min((vUv + uDir) * uA.xy, uA.zw)) * 0.3;
    c += texture(tSrc, min((vUv - uDir) * uA.xy, uA.zw)) * 0.3;
    o = c;
}`;

export class Shafts {
    constructor(fs) {
        this.fs = fs;
        this.a = null; this.b = null;
        this.steps = 12;
        this.frame = 0;
        this.mShaft = fs.material('light shafts', SHAFT_FRAG, {
            tDepth: { value: null }, uD: { value: null }, tShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uShadowR: { value: new THREE.Vector4(0, 0, 1, 1) },
            uInvVP: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
            uK: { value: new THREE.Vector4(12, 90, 0, 0) }, uF: { value: new THREE.Vector4(0.01, 0.02, 0, 0.6) },
            uSunCol: { value: new THREE.Vector3() }, uH: { value: new THREE.Vector4() }, uAmb: { value: new THREE.Vector3() }, uV: { value: new THREE.Vector4() },
            uVL: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) },
        });
        this.mBlur = fs.material('light shafts blur', BLUR_FRAG, { tSrc: { value: null }, uA: { value: null }, uDir: { value: new THREE.Vector2() } });
        this._m = new THREE.Matrix4();
    }
    allocate(W, H) {
        this.release();
        const o = { filter: THREE.LinearFilter };
        this.a = new Target('light shafts (quarter)', Math.ceil(W / 4), Math.ceil(H / 4), o);
        this.b = new Target('light shafts blur', Math.ceil(W / 4), Math.ceil(H / 4), o);
    }
    release() { if (this.a) { this.a.dispose(); this.b.dispose(); this.a = this.b = null; } }
    get targets() { return this.a ? [this.a, this.b] : []; }
    get ready() { return !!this.a; }

    // f.sun: { dir (Vector3 towards the sun), density, falloff, ground, g }; sun: the cascade-0 light (or null)
    render(scene, camera, w, h, f, sunLight) {
        const a = this.a, b = this.b, fs = this.fs, u = this.mShaft.uniforms;
        a.use(Math.ceil(w / 4), Math.ceil(h / 4)); b.use(a.w, a.h);
        u.tDepth.value = scene.depth; u.uD.value = scene.st;
        const sh = sunLight && sunLight.castShadow && sunLight.shadow && sunLight.shadow.map ? sunLight.shadow : null;
        if (sh) {
            u.tShadow.value = sh.map.texture; u.uShadowM.value.copy(sh.matrix);
            // (the cascades share one map: this one's square in it; a map of its own is the whole of it)
            const vp = sh.getViewport(0), ex = sh.getFrameExtents();
            u.uShadowR.value.set(vp.x / ex.x, vp.y / ex.y, vp.z / ex.x, vp.w / ex.y);
        }
        u.uInvVP.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
        u.uCam.value.setFromMatrixPosition(camera.matrixWorld);
        const s = f.shaft;
        u.uSunDir.value.copy(s.dir);
        u.uK.value.set(this.steps, s.reach || 90, this.frame++ % 64, sh && s.shadows ? 1 : 0);
        u.uF.value.set(s.density, s.falloff, s.ground, s.g);
        u.uSunCol.value.copy(s.color).multiplyScalar(s.k);
        // (round 20) the volumetric fog's part (f.vol: world/pbr/post.js), or off
        const v = f.vol;
        if (v && v.on > 0) {
            u.uH.value.set(v.height, v.level, v.falloff, v.sunShare); u.uAmb.value.copy(v.amb);
            u.uV.value.set(1, Math.min(5, v.n), v.lightK, v.ext);
            for (let i = 0; i < 15; i++) u.uVL.value[i].copy(v.lights[i]);
        } else u.uV.value.set(0, 0, 0, 0);
        fs.draw(this.mShaft, a);
        const m = this.mBlur.uniforms;
        m.tSrc.value = a.texture; m.uA.value = a.st; m.uDir.value.set(1.5 / a.w, 0);
        fs.draw(this.mBlur, b);
        m.tSrc.value = b.texture; m.uA.value = b.st; m.uDir.value.set(0, 1.5 / a.h);
        fs.draw(this.mBlur, a);
        return a;
    }

    warm(scene, camera, f, sunLight) {
        if (this.ready) return;
        const keep = [this.a, this.b];
        this.a = new Target('shafts warm a', 4, 4); this.b = new Target('shafts warm b', 4, 4);
        try { this.render(scene, camera, 16, 16, f, sunLight); } finally { this.a.dispose(); this.b.dispose(); [this.a, this.b] = keep; }
    }
}
