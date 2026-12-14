// The sea all round the island (and the lake).
//   waves        four Gerstner waves in the vertex shader (crests sharpen, troughs widen),
//                their size and steepness driven by the wind; the same four are what the
//                boats ride (waveHeight). Four shorter ones and two layers of a normal map
//                give the surface its detail per pixel.
//   light        Cook-Torrance like everything else (render/pbr.glsl.js): the sky from
//                the environment map by Fresnel's law, and the sun as a GGX highlight
//                whose roughness grows with distance, which is the glitter path towards
//                the sun
//   under water  refraction: the picture behind the surface (render/frame.js: the scene
//                copied just before the sea is drawn), bent by the surface's slope and
//                dimmed and tinted by the depth of water it crossed; where there is no
//                copy (the lightest quality level) the water blends over what is behind
//   foam         along the shore from the depth of water (the terrain's height map),
//                in bands that roll in, and on breaking crests when it blows
// The interface is unchanged: WAVES, waveHeight(), Water.update(), .uniforms, .mesh, .lake.

import { MINI, POTATO } from '../core/edition.js';
import * as THREE from 'three';
import { NH_BRDF_GLSL } from '../render/pbr.glsl.js';
import { envSampleGlsl } from '../render/envprobe.js';
import { FRAME } from '../render/frame.js';
import { WORLD, HM_NX, HM_NZ, LAKE } from './plan.js';
import { makeWaterNormals } from './textures.js';

// Waves: direction (x,z), wavelength, amplitude, steepness. Shared with the boats.
export const WAVES = [
    [0.86, 0.5, 38, 0.32, 0.55],
    [0.3, 0.95, 21, 0.18, 0.5],
    [-0.6, 0.8, 13, 0.1, 0.45],
    [0.95, -0.3, 7.5, 0.05, 0.4],
];

// (the swamp's water is still: a spot's share of the swamp, set by Water; world/everglades/)
export const WAVE_DAMP = { fn: null };
export function waveHeight(x, z, t, amp = 1) {
    if (WAVE_DAMP.fn) { const m = WAVE_DAMP.fn(x, z); if (m > 0) amp *= 1 - 0.96 * m; }
    let h = 0;
    for (const [dx, dz, L, A] of WAVES) {
        const k = (2 * Math.PI) / L, c = Math.sqrt(9.81 / k);
        h += A * amp * Math.sin(k * (dx * x + dz * z) - k * c * t);
    }
    return h;
}

function heightTexture(plan) {
    const step = 2;
    const w = Math.ceil(HM_NX / step), h = Math.ceil(HM_NZ / step);
    const data = new Uint16Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const v = plan.hm[Math.min(HM_NZ - 1, j * step) * HM_NX + Math.min(HM_NX - 1, i * step)];
        data[j * w + i] = THREE.DataUtils.toHalfFloat(v);
    }
    // (round 22, a city) where a cutting or a tunnel was dug, the ground as it was before: no water is drawn in them
    if (plan.lowCells) for (let q = 0; q < plan.lowCells.length; q++) {
        const k = plan.lowCells[q], i = k % HM_NX, j = (k - i) / HM_NX, was = plan.lowWas[q], v = THREE.DataUtils.toHalfFloat(was > 0.3 ? Math.max(was, 0.5) : was);
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (was <= 0.3 && (a || b)) continue; const ti = Math.floor(i / step) + a, tj = Math.floor(j / step) + b; if (ti >= 0 && tj >= 0 && ti < w && tj < h) data[tj * w + ti] = v; }
    }
    const tex = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.HalfFloatType);
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
}

// How much of each 16 m cell is swamp (plan.swmap), for the water's shader: still, tea
// coloured water with no surf in the marsh.
function marshTexture(plan) {
    const w = plan.sW || 1, h = plan.sH || 1;
    const data = new Uint8Array(w * h);
    if (plan.swmap) data.set(plan.swmap);
    const tex = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.UnsignedByteType);
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
}

function radialGrid(rings, segs, r0, r1) {
    const pos = [];
    const idx = [];
    pos.push(0, 0, 0);
    for (let r = 0; r < rings; r++) {
        const rad = r0 * Math.pow(r1 / r0, r / (rings - 1));
        for (let s = 0; s < segs; s++) {
            const a = (s / segs) * Math.PI * 2;
            pos.push(Math.cos(a) * rad, 0, Math.sin(a) * rad);
        }
    }
    for (let s = 0; s < segs; s++) idx.push(0, 1 + ((s + 1) % segs), 1 + s);
    for (let r = 0; r < rings - 1; r++) {
        for (let s = 0; s < segs; s++) {
            const a = 1 + r * segs + s, b = 1 + r * segs + ((s + 1) % segs);
            const c = a + segs, d = b + segs;
            idx.push(a, b, d, a, d, c);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.userData.rings = { rings, segs, r0, r1 };       // (round 22: the motion pass draws only the nearest rings, render/motionsway.js)
    return g;
}

export class Water {
    constructor(plan, scene, skyUniforms, quality) {
        this.normals = makeWaterNormals(256);
        this.heightTex = heightTexture(plan);
        this.marshTex = marshTexture(plan);
        WAVE_DAMP.fn = plan.swampAt ? (x, z) => plan.swampAt(x, z) : null;
        const wavesU = WAVES.map(([dx, dz, L, A, Q]) => new THREE.Vector4(dx, dz, L, A * Q));
        const wavesA = WAVES.map(([, , , A]) => A);
        this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
            uTimeW: { value: 0 },
            uWaves: { value: wavesU },
            uWaveA: { value: wavesA },
            uAmp: { value: 1 },
            uChop: { value: 1 },
            uNormals: { value: this.normals },
            uHeight: { value: this.heightTex },
            uMarsh: { value: this.marshTex },
            uMarshW: { value: new THREE.Vector4(WORLD.x0, WORLD.z0, (plan.sW || 1) * 16, (plan.sH || 1) * 16) },
            uWorld: { value: new THREE.Vector4(WORLD.x0, WORLD.z0, WORLD.x1 - WORLD.x0, WORLD.z1 - WORLD.z0) },
            uWaterY: { value: 0 },
            uSurge: { value: 0 },           // (1 while a storm surge stands over the land: weather.js)
            uSunCol: { value: new THREE.Color(1, 1, 1) },
            uLightDir: { value: new THREE.Vector3(0, 1, 0) },
            uLightI: { value: 1 },
            uDeep: { value: new THREE.Color(0x0a3a5a) },
            uShallow: { value: new THREE.Color(0x2fb0b8) },
            uDay: { value: 1 },
            uRipS: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 1)) },
        }]);
        this.baseDeep = this.uniforms.uDeep.value.clone(); this.baseShallow = this.uniforms.uShallow.value.clone();
        this.piles = null; this.vehicles = null;
        // the sky uniforms are shared objects so the reflections follow the sky
        for (const k of Object.keys(skyUniforms)) this.uniforms[k] = skyUniforms[k];
        // the environment map and the scene behind the water (render/frame.js)
        for (const k of Object.keys(FRAME.uniforms)) this.uniforms[k] = FRAME.uniforms[k];
        const envSize = quality.fx && quality.fx.envSize ? quality.fx.envSize : quality.name === 'low' || quality.name === 'medium' ? 128 : 256;
        this.mat = new THREE.ShaderMaterial({
            uniforms: this.uniforms,
            vertexShader: VERT,
            fragmentShader: (MINI ? FRAG : natureFrag(FRAG)).replace('/*ENV*/', envSampleGlsl(envSize)),
            transparent: true,
            fog: true,
            depthWrite: true,
            extensions: {},
        });
        // (round 22) the motion pass moves the surface with the same waves, now and a frame ago: render/motionsway.js takes
        // the vertex shader below up to 'vWP = p;' as the surface's position by uTimeW (the lake's and a flood's copies too)
        this.mat.userData.motionSway = { kind: 'water' };
        // (round 19) the sea's colour blends as before; its alpha in the scene target becomes 0, which the screen-space
        // reflections (render/ssr.js) read as "the sea": they work its Fresnel out from the depth and reflect the
        // buildings, boats and the shore in it
        if (typeof window === 'undefined' || window.__NH_EDITION !== 'mini') {
            Object.assign(this.mat, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
                blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor });
        }
        const segs = quality.waterDetail;
        this.mesh = new THREE.Mesh(radialGrid(Math.round(segs * 0.6), segs, 1.5, 9000), this.mat);
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 2;
        // everything opaque has been drawn when the sea's turn comes: copy it for the refraction
        this.mesh.onBeforeRender = () => { if (FRAME.copyScene) FRAME.copyScene(); };
        scene.add(this.mesh);
        // the lake: a disc at its own level with gentle ripples
        this.lakeMat = this.mat.clone();
        this.lakeMat.uniforms = { ...this.uniforms, uWaterY: { value: LAKE.level }, uAmp: { value: 0.08 }, uChop: { value: 0.3 }, uDeep: { value: new THREE.Color(0x173f3a) }, uShallow: { value: new THREE.Color(0x4a8a70) } };
        const lakeGeo = new THREE.CircleGeometry(LAKE.r + 30, 64); lakeGeo.rotateX(-Math.PI / 2);
        this.lake = new THREE.Mesh(lakeGeo, this.lakeMat);
        this.lake.position.set(LAKE.x, 0, LAKE.z);
        this.lake.renderOrder = 2;
        this.lake.onBeforeRender = this.mesh.onBeforeRender;
        scene.add(this.lake);
        this.windAngle = null;
    }

    update(dt, time, camPos, sky, weather) {
        const u = this.uniforms;
        u.uTimeW.value = time;
        // the wind raises the waves and makes them steeper
        u.uAmp.value = 0.7 + weather.wind * 0.9 + (weather.mode === 'storm' ? 0.6 : 0);
        u.uChop.value = 0.75 + 0.5 * weather.wind;
        // (round 15: the Mini edition's sea is flat and still - no waves, no time moving its pattern)
        if (POTATO) { u.uAmp.value = 0; u.uChop.value = 0; u.uTimeW.value = 0; }
        // and turns them, where the weather says which way it blows (weather.windDir, radians)
        if (typeof weather.windDir === 'number' && weather.windDir !== this.windAngle) {
            const d = weather.windDir - BASE_WIND;
            const c = Math.cos(d), s = Math.sin(d);
            for (let i = 0; i < WAVES.length; i++) {
                const x = BASE_DIRS[i][0], z = BASE_DIRS[i][1];
                WAVES[i][0] = x * c - z * s; WAVES[i][1] = x * s + z * c;
                u.uWaves.value[i].x = WAVES[i][0]; u.uWaves.value[i].y = WAVES[i][1];
            }
            this.windAngle = weather.windDir;
        }
        const snap = 8;
        this.mesh.position.set(Math.round(camPos.x / snap) * snap, 0, Math.round(camPos.z / snap) * snap);
        u.uLightDir.value.copy(sky.lightDir || sky.sunDir);
        u.uSunCol.value.copy(sky.sun.color);
        u.uLightI.value = sky.sun.intensity;
        u.uDay.value = 1 - sky.night;
        if (sky.probe) { u.nhEnv.value = sky.probe.texture; u.nhEnvK.value = 0.14 + 0.66 * (1 - sky.night); }
        this.lakeMat.uniforms.uTimeW = u.uTimeW;
        this.lakeMat.uniforms.uLightDir = u.uLightDir;
        this.lakeMat.uniforms.uSunCol = u.uSunCol;
        this.lakeMat.uniforms.uLightI = u.uLightI;
        this.lakeMat.uniforms.uDay = u.uDay;
        if (!MINI) { this.tintByDay(sky, weather); this.ripples(camPos, time); }
    }

    // (round 30, nature) the sea's colour by the hour and the sky: greener and paler in the low sun of morning and
    // evening, a deep navy at night, greyer under cloud (the light on it was already dimmed; this is its hue)
    tintByDay(sky, weather) {
        const u = this.uniforms, night = sky.night || 0, sy = (sky.sunDir && sky.sunDir.y) || 0.5;
        const golden = (1 - night) * (1 - THREE.MathUtils.smoothstep(sy, 0.05, 0.35)), oc = Math.min(1, weather.overcast || 0);
        u.uDeep.value.copy(this.baseDeep).lerp(_c.setHex(0x16344c), golden * 0.5).lerp(_c.setHex(0x05182a), night * 0.6).lerp(_c.setHex(0x2c4a50), oc * 0.35);
        u.uShallow.value.copy(this.baseShallow).lerp(_c.setHex(0x5fa596), golden * 0.45).lerp(_c.setHex(0x113d48), night * 0.5).lerp(_c.setHex(0x4d7a78), oc * 0.35);
    }

    // (round 30, nature) the eight nearest sources of rings: boats first (their speed makes the wake), then the
    // piles of the pier; nothing is allocated
    ripples(cam, time) {
        const S = this.uniforms.uRipS.value;
        let n = 0;
        const add = (x, z, k, r) => { if (n < 8) S[n++].set(x, z, k, r); };
        if (this.vehicles) for (const v of this.vehicles) {
            if (!v || v.type !== 'boat' || !v.pos) continue;
            const dx = v.pos.x - cam.x, dz = v.pos.z - cam.z;
            if (dx * dx + dz * dz > 250 * 250 || v.pos.y < -3 || v.pos.y > 3) continue;
            const sp = v.vel ? Math.hypot(v.vel.x, v.vel.z) : 0;
            add(v.pos.x, v.pos.z, Math.min(1, 0.25 + sp / 14), ((v.T && v.T.L) || 6) * 0.42);
        }
        if (this.piles === null) this.piles = [];
        if (this.piles.length) {
            // the four piles nearest the camera
            const P = this.piles; let best = [];
            for (const p of P) { const d = (p[0] - cam.x) ** 2 + (p[1] - cam.z) ** 2; if (d < 200 * 200) best.push([d, p]); }
            best.sort((a, b) => a[0] - b[0]);
            for (let i = 0; i < best.length && i < 4; i++) add(best[i][1][0], best[i][1][1], 0.22 + 0.05 * Math.sin(time * 0.7 + i), 0.25);
        }
        for (let i = n; i < 8; i++) S[i].z = 0;
    }
    // the piles of a pier (world/roads.js pier(): a deck p.w wide from z0 to z1 at x), every 4 m down both sides
    setPier(p) {
        if (!p || !(p.z1 > p.z0)) return;
        this.piles = [];
        for (let z = p.z0 + 2; z < p.z1; z += 4) { this.piles.push([p.x - p.w / 2, z]); this.piles.push([p.x + p.w / 2, z]); }
    }
}
const _c = new THREE.Color();
// the shader with round 30's additions (not the Mini edition)
function natureFrag(f) {
    const r = (a, b) => { if (!f.includes(a)) throw new Error('water: shader text not found: ' + a.slice(0, 40)); f = f.replace(a, b); };
    r('uniform float uOvercast;', 'uniform float uOvercast;\n' + RIPPLE_DECL);
    // (no leading spaces in the text looked for: the Light and Mini builds take the indentation out)
    r('vec3 N = normalize(vN + vec3(n1.x + n2.x, 0.0, n1.y + n2.y) * rip', RIPPLE_SLOPE + '\nvec3 N = normalize(vN + vec3(rs.x, 0.0, rs.y) + vec3(n1.x + n2.x, 0.0, n1.y + n2.y) * rip');
    r('col = mix(col, vec3(0.9, 0.94, 0.96) * lightK', SWASH_FOAM + '\ncol = mix(col, vec3(0.9, 0.94, 0.96) * lightK');
    return f;
}

// the waves' directions as written above belong to the game's usual wind (from the south-west)
const BASE_DIRS = WAVES.map((w) => [w[0], w[1]]);
const BASE_WIND = Math.atan2(0.5, 0.86);

const VERT = /* glsl */`
uniform float uTimeW; uniform vec4 uWaves[4]; uniform float uWaveA[4]; uniform float uAmp; uniform float uChop; uniform float uWaterY;
uniform sampler2D uMarsh; uniform vec4 uMarshW;
uniform sampler2D uHeight; uniform vec4 uWorld; uniform float uSurge;
varying vec3 vWP; varying vec3 vN; varying float vDist; varying float vCrest; varying float vMarsh;
#include <fog_pars_vertex>
void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float dist = length(wp.xz - cameraPosition.xz);
    // the swamp's water barely moves
    vec2 mv = (wp.xz - uMarshW.xy) / uMarshW.zw;
    float marsh = (mv.x < 0.0 || mv.y < 0.0 || mv.x > 1.0 || mv.y > 1.0) ? 0.0 : texture2D(uMarsh, mv).r;
    vMarsh = marsh;
    float still = 1.0 - 0.96 * marsh;
    // (a hurricane's surge over the streets: the sea's waves die down where the ground is near the
    // surface, so a flooded street holds choppy water a few tens of centimetres deep, not the ocean's swell)
    if (uSurge > 0.5) {
        vec2 hv0 = (wp.xz - uWorld.xy) / uWorld.zw;
        float g0 = (hv0.x < 0.0 || hv0.y < 0.0 || hv0.x > 1.0 || hv0.y > 1.0) ? -40.0 : texture2D(uHeight, hv0).r;
        still *= 1.0 - 0.94 * smoothstep(-2.5, 0.3, g0);
    }
    vec3 p = wp.xyz;
    vec3 nrm = vec3(0.0, 1.0, 0.0);
    float y = 0.0, fold = 0.0;
    for (int i = 0; i < 4; i++) {
        vec4 w = uWaves[i];
        float k = 6.2831853 / w.z;
        float c = sqrt(9.81 / k);
        float ph = k * (w.x * wp.x + w.y * wp.z) - k * c * uTimeW;
        // each wave goes with distance by its own length: the sea's mesh is coarse far away (its rings are 20 % of the
        // distance apart) and a short wave drawn on it shows as rings that crawl; a long one stays further out
        float fade = 1.0 - smoothstep(w.z * 4.0, w.z * 14.0, dist);
        float a = uWaveA[i] * uAmp * fade * still;
        float q = w.w * uAmp * uChop * fade * still;
        p.x += w.x * q * cos(ph);
        p.z += w.y * q * cos(ph);
        y += a * sin(ph);
        nrm.x -= w.x * k * a * cos(ph);
        nrm.z -= w.y * k * a * cos(ph);
        fold += k * q * sin(ph);        // how far the surface is pulled together: crests about to break
    }
    p.y = uWaterY + y;
    vWP = p;
    vN = normalize(nrm);
    vDist = dist;
    vCrest = fold;
    vec4 mvPosition = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
}`;

// (round 30, nature; not the Mini edition) rings round what stands or moves in the water: up to eight sources
// (x, z, strength, radius) near the camera, set each frame by Water.update: boats (a wake ring that grows with their
// speed, a bow wave of foam) and the piles of the pier (small rings where the swell runs past them). And a second,
// thinner line of foam where the swash runs up the sand, and the wet sand's darker sheen just above it.
const RIPPLE_DECL = /* glsl */`uniform vec4 uRipS[8];`;
const RIPPLE_SLOPE = /* glsl */`
    vec2 rs = vec2(0.0); float rfoam = 0.0;
    if (vDist < 260.0) for (int i = 0; i < 8; i++) {
        vec4 S = uRipS[i];
        if (S.z <= 0.0) continue;
        vec2 d = vWP.xz - S.xy; float dl = length(d) + 1e-3, x = dl - S.w;
        if (x > 30.0) continue;
        float env = exp(-max(x, 0.0) / (2.5 + 5.0 * S.z)) * smoothstep(-0.6, 0.2, x);
        float ph = x * (3.2 - S.z) - uTimeW * 3.4;
        rs += d / dl * cos(ph) * env * 0.16 * S.z;
        rfoam = max(rfoam, env * smoothstep(0.55, 1.0, 0.5 + 0.5 * sin(ph)) * (1.0 - smoothstep(0.0, 1.0 + 2.5 * S.z, x)) * smoothstep(0.35, 0.8, S.z));
    }`;
const SWASH_FOAM = /* glsl */`
    if (uAmp > 0.0 && depth < 0.45) {
        float sw = 0.12 + 0.1 * sin(uTimeW * 0.55 + dot(vWP.xz, vec2(0.031, 0.047)));
        foam = max(foam, (1.0 - smoothstep(0.0, 0.07, abs(depth - sw))) * (0.55 + 0.45 * textureGrad(uNormals, f2, f2x, f2y).x) * (1.0 - vMarsh));
    }
    foam = max(foam, rfoam);`;
const FRAG = /* glsl */`
uniform float uOvercast;
${NH_BRDF_GLSL}
uniform float uTimeW; uniform sampler2D uNormals; uniform sampler2D uHeight; uniform vec4 uWorld; uniform float uWaterY;
uniform vec3 uSunCol; uniform vec3 uLightDir; uniform float uLightI; uniform vec3 uDeep; uniform vec3 uShallow; uniform float uDay; uniform float uAmp; uniform float uChop;
uniform sampler2D nhEnv; uniform float nhEnvK; uniform sampler2D nhSceneCopy; uniform vec4 nhSceneSt; uniform float nhRefract;
varying vec3 vWP; varying vec3 vN; varying float vDist; varying float vCrest; varying float vMarsh;
/*ENV*/
#include <fog_pars_fragment>
void main() {
    vec2 hv = (vWP.xz - uWorld.xy) / uWorld.zw;
    float ground = (hv.x < 0.0 || hv.y < 0.0 || hv.x > 1.0 || hv.y > 1.0) ? -40.0 : texture2D(uHeight, hv).r;
    float depth = uWaterY - ground;
    if (depth < -0.3) discard;
    float near = 1.0 - smoothstep(150.0, 900.0, vDist);
    // detail: four short Gerstner waves per pixel, and two scrolling layers of the normal map. Beyond 900 m none
    // of it shows (near is 0 there): not computed (a branch on the distance, which changes slowly over the screen;
    // the derivatives for the texture's level are taken outside it)
    vec2 slope = vec2(0.0);
    vec3 n1 = vec3(0.0), n2 = vec3(0.0);
    vec2 uv1 = vWP.xz / 23.0 + vec2(uTimeW * 0.021, uTimeW * 0.013);
    vec2 uv2 = vWP.xz / 9.0 - vec2(uTimeW * 0.017, -uTimeW * 0.027);
    vec2 g1x = dFdx(uv1), g1y = dFdy(uv1), g2x = dFdx(uv2), g2y = dFdy(uv2);
    // (a wave shorter than two pixels of the screen only shows as rings that crawl, a moire: each of the four goes
    // out as the ground under one pixel grows towards its length)
    float fp = length(fwidth(vWP.xz));
    if (near > 0.003) {
        for (int i = 0; i < 4; i++) {
            float fi = float(i);
            vec2 d = normalize(vec2(0.86, 0.5) + vec2(sin(fi * 2.4 + 0.7), cos(fi * 1.7)) * 0.9);
            float L = 4.6 / (1.0 + fi * 0.75), k = 6.2831853 / L, c = sqrt(9.81 / k);
            slope += d * (0.016 * L * uChop * k * cos(k * dot(d, vWP.xz) - k * c * uTimeW)) * (1.0 - smoothstep(0.12 * L, 0.45 * L, fp));
        }
        n1 = textureGrad(uNormals, uv1, g1x, g1y).xyz * 2.0 - 1.0;
        n2 = textureGrad(uNormals, uv2, g2x, g2y).xyz * 2.0 - 1.0;
    }
    float rip = (0.35 + 0.25 * uAmp) * near * (1.0 - 0.75 * vMarsh);
    vec3 N = normalize(vN + vec3(n1.x + n2.x, 0.0, n1.y + n2.y) * rip - vec3(slope.x, 0.0, slope.y) * near * smoothstep(0.3, 2.0, depth));
    vec3 V = normalize(cameraPosition - vWP);
    float NdV = max(dot(N, V), 0.0);
    // water: 2 % head-on, everything at a glancing angle
    float F = nhF_Schlick1(0.02, NdV);
    // far away many small waves share a pixel: the surface is rougher there
    float rough = 0.05 + 0.2 * smoothstep(30.0, 900.0, vDist) + 0.05 * (uAmp - 0.7);
    vec3 R = reflect(-V, N);
    R.y = abs(R.y);
    vec3 refl = nhEnvSample(nhEnv, R, rough) * nhEnvK;
    // ---- what is under the surface
    float shallow = 1.0 - smoothstep(0.5, 9.0, depth);
    float diff = max(dot(N, uLightDir), 0.0);
    float lightK = (0.12 + 0.88 * uDay) * (0.45 + 0.55 * clamp(uLightDir.y * 2.0 + 0.3, 0.0, 1.0));
    // (the swamp's water is the colour of tea over peat)
    vec3 body = mix(mix(uDeep, uShallow, shallow), mix(vec3(0.035, 0.04, 0.012), vec3(0.11, 0.12, 0.05), shallow), vMarsh) * lightK * (0.55 + 0.6 * diff);
    vec3 col; float alpha;
    float F2 = F;
    if (nhRefract > 0.5) {
        // the scene behind the surface, looked up where the bent ray comes out; the path
        // through the water takes the red first and hides the bottom in the end
        float path = max(depth, 0.0) / max(V.y, 0.25);
        vec2 suv = gl_FragCoord.xy * nhSceneSt.xy + N.xz * (0.035 * clamp(depth, 0.0, 2.0) / (1.0 + vDist * 0.04));
        vec3 under = texture2D(nhSceneCopy, min(suv, nhSceneSt.zw)).rgb;
        vec3 tr = exp(-path * mix(vec3(0.46, 0.13, 0.085), vec3(0.9, 1.1, 1.6), vMarsh));
        col = under * tr + body * (1.0 - tr.g);
        alpha = smoothstep(-0.3, 0.05, depth);
        F2 = F * smoothstep(-0.1, 0.4, depth);      // the wet sand at the very edge is not a mirror yet
    } else {
        col = body;
        alpha = clamp(smoothstep(-0.3, 2.2, depth) * 0.85 + F * 0.3, 0.0, 1.0);
        alpha = mix(alpha, 1.0, smoothstep(6.0, 14.0, depth));
        // (the swamp's shallows are still water to look at: tea over the bottom)
        alpha = mix(alpha, max(alpha, 0.5 * smoothstep(-0.05, 0.12, depth)), vMarsh);
    }
    // in the marsh the sawgrass stands out of the shallow water: far off it hides it
    float grass = vMarsh * (1.0 - smoothstep(0.15, 0.45, depth)) * smoothstep(25.0, 140.0, vDist);
    F2 *= 1.0 - 0.85 * grass;
    alpha *= 1.0 - 0.8 * grass;
    col = mix(col, refl, F2);
    // ---- the sun (or the moon) on the water: a GGX highlight, the glitter path
    vec3 spec = nhSpecularGGX(N, V, uLightDir, vec3(0.02), 1.0, max(rough, 0.07));
    col += uSunCol * spec * max(dot(N, uLightDir), 0.0) * uLightI * (1.0 - uOvercast * 0.9) * 0.6;
    // ---- foam: where the waves run out on the shore, and on crests that break when it blows
    // (the shore's foam needs shallow water, the crest foam a wind and a distance under 700 m: elsewhere nothing is computed)
    float foam = 0.0;
    vec2 f1 = vWP.xz / 6.0 + uTimeW * 0.03, f2 = vWP.xz / 2.7 - uTimeW * 0.021;
    vec2 f1x = dFdx(f1), f1y = dFdy(f1), f2x = dFdx(f2), f2y = dFdy(f2);
    if ((depth < 1.4 || (uAmp > 0.9 && vDist < 700.0)) && uAmp > 0.0) {      // (round 15: no foam on the Mini edition's flat sea, uAmp 0)
        float fn = textureGrad(uNormals, f1, f1x, f1y).x;
        float fn2 = textureGrad(uNormals, f2, f2x, f2y).y;
        float band = 0.5 + 0.5 * sin(depth * 5.0 - uTimeW * 1.6 + fn * 3.0);
        foam = (1.0 - smoothstep(0.0, 1.4, depth)) * smoothstep(0.35, 0.75, band * (0.6 + 0.6 * fn));
        foam += smoothstep(0.55, 0.95, vCrest * (0.55 + 0.9 * fn)) * smoothstep(0.9, 1.7, uAmp) * step(0.5, depth);
        foam = clamp(foam * (0.55 + 0.9 * fn2), 0.0, 1.0) * (1.0 - vMarsh);
    }
    col = mix(col, vec3(0.9, 0.94, 0.96) * lightK * (0.75 + 0.5 * diff), foam * 0.85);
    alpha = clamp(alpha + foam * step(-0.05, depth), 0.0, 1.0);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
}`;
