// The sea all round the island (and the lake): rolling waves in the vertex shader, fine
// ripples from a tiling normal map, the sky reflected by Fresnel's law, the sun's glint,
// turquoise shallows over sand, and foam where the waves meet the shore.

import * as THREE from 'three';
import { SKY_GLSL } from './sky.js';
import { WORLD, HM_NX, HM_NZ, LAKE } from './plan.js';
import { makeWaterNormals } from './textures.js';

// Waves: direction (x,z), wavelength, amplitude, steepness. Shared with the boats.
export const WAVES = [
    [0.86, 0.5, 38, 0.32, 0.55],
    [0.3, 0.95, 21, 0.18, 0.5],
    [-0.6, 0.8, 13, 0.1, 0.45],
    [0.95, -0.3, 7.5, 0.05, 0.4],
];

export function waveHeight(x, z, t, amp = 1) {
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
    const tex = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.HalfFloatType);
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
    return g;
}

export class Water {
    constructor(plan, scene, skyUniforms, quality) {
        this.normals = makeWaterNormals(256);
        this.heightTex = heightTexture(plan);
        const wavesU = WAVES.map(([dx, dz, L, A, Q]) => new THREE.Vector4(dx, dz, L, A * Q));
        const wavesA = WAVES.map(([, , , A]) => A);
        this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
            uTimeW: { value: 0 },
            uWaves: { value: wavesU },
            uWaveA: { value: wavesA },
            uAmp: { value: 1 },
            uNormals: { value: this.normals },
            uHeight: { value: this.heightTex },
            uWorld: { value: new THREE.Vector4(WORLD.x0, WORLD.z0, WORLD.x1 - WORLD.x0, WORLD.z1 - WORLD.z0) },
            uWaterY: { value: 0 },
            uSunCol: { value: new THREE.Color(1, 1, 1) },
            uLightDir: { value: new THREE.Vector3(0, 1, 0) },
            uLightI: { value: 1 },
            uDeep: { value: new THREE.Color(0x0a3a5a) },
            uShallow: { value: new THREE.Color(0x2fb0b8) },
            uDay: { value: 1 },
        }]);
        // the sky uniforms are shared objects so the reflections follow the sky
        for (const k of Object.keys(skyUniforms)) this.uniforms[k] = skyUniforms[k];
        this.mat = new THREE.ShaderMaterial({
            uniforms: this.uniforms,
            vertexShader: VERT,
            fragmentShader: FRAG,
            transparent: true,
            fog: true,
            depthWrite: true,
            extensions: {},
        });
        const segs = quality.waterDetail;
        this.mesh = new THREE.Mesh(radialGrid(Math.round(segs * 0.6), segs, 1.5, 9000), this.mat);
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 2;
        scene.add(this.mesh);
        // the lake: a disc at its own level with gentle ripples
        this.lakeMat = this.mat.clone();
        this.lakeMat.uniforms = { ...this.uniforms, uWaterY: { value: LAKE.level }, uAmp: { value: 0.08 }, uDeep: { value: new THREE.Color(0x173f3a) }, uShallow: { value: new THREE.Color(0x4a8a70) } };
        const lakeGeo = new THREE.CircleGeometry(LAKE.r + 30, 64); lakeGeo.rotateX(-Math.PI / 2);
        this.lake = new THREE.Mesh(lakeGeo, this.lakeMat);
        this.lake.position.set(LAKE.x, 0, LAKE.z);
        this.lake.renderOrder = 2;
        scene.add(this.lake);
    }

    update(dt, time, camPos, sky, weather) {
        const u = this.uniforms;
        u.uTimeW.value = time;
        u.uAmp.value = 0.7 + weather.wind * 0.9 + (weather.mode === 'storm' ? 0.6 : 0);
        const snap = 8;
        this.mesh.position.set(Math.round(camPos.x / snap) * snap, 0, Math.round(camPos.z / snap) * snap);
        u.uLightDir.value.copy(sky.lightDir || sky.sunDir);
        u.uSunCol.value.copy(sky.sun.color);
        u.uLightI.value = sky.sun.intensity;
        u.uDay.value = 1 - sky.night;
        this.lakeMat.uniforms.uTimeW = u.uTimeW;
        this.lakeMat.uniforms.uLightDir = u.uLightDir;
        this.lakeMat.uniforms.uSunCol = u.uSunCol;
        this.lakeMat.uniforms.uLightI = u.uLightI;
        this.lakeMat.uniforms.uDay = u.uDay;
    }
}

const VERT = /* glsl */`
uniform float uTimeW; uniform vec4 uWaves[4]; uniform float uWaveA[4]; uniform float uAmp; uniform float uWaterY;
varying vec3 vWP; varying vec3 vN; varying float vDist;
#include <fog_pars_vertex>
void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float dist = length(wp.xz - cameraPosition.xz);
    float fade = 1.0 - smoothstep(300.0, 1600.0, dist);
    vec3 p = wp.xyz;
    vec3 nrm = vec3(0.0, 1.0, 0.0);
    float y = 0.0;
    for (int i = 0; i < 4; i++) {
        vec4 w = uWaves[i];
        float k = 6.2831853 / w.z;
        float c = sqrt(9.81 / k);
        float ph = k * (w.x * wp.x + w.y * wp.z) - k * c * uTimeW;
        float a = uWaveA[i] * uAmp * fade;
        float q = w.w * uAmp * fade;
        p.x += w.x * q * cos(ph);
        p.z += w.y * q * cos(ph);
        y += a * sin(ph);
        nrm.x -= w.x * k * a * cos(ph);
        nrm.z -= w.y * k * a * cos(ph);
    }
    p.y = uWaterY + y;
    vWP = p;
    vN = normalize(nrm);
    vDist = dist;
    vec4 mvPosition = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
}`;

const FRAG = /* glsl */`
${SKY_GLSL}
uniform float uTimeW; uniform sampler2D uNormals; uniform sampler2D uHeight; uniform vec4 uWorld; uniform float uWaterY;
uniform vec3 uSunCol; uniform vec3 uLightDir; uniform float uLightI; uniform vec3 uDeep; uniform vec3 uShallow; uniform float uDay; uniform float uAmp;
varying vec3 vWP; varying vec3 vN; varying float vDist;
#include <fog_pars_fragment>
void main() {
    vec2 hv = (vWP.xz - uWorld.xy) / uWorld.zw;
    float ground = (hv.x < 0.0 || hv.y < 0.0 || hv.x > 1.0 || hv.y > 1.0) ? -40.0 : texture2D(uHeight, hv).r;
    float depth = uWaterY - ground;
    if (depth < -0.3) discard;
    // ripples: two scrolling layers of the normal map
    vec2 uv1 = vWP.xz / 23.0 + vec2(uTimeW * 0.021, uTimeW * 0.013);
    vec2 uv2 = vWP.xz / 9.0 - vec2(uTimeW * 0.017, -uTimeW * 0.027);
    vec3 n1 = texture2D(uNormals, uv1).xyz * 2.0 - 1.0;
    vec3 n2 = texture2D(uNormals, uv2).xyz * 2.0 - 1.0;
    float rip = (0.35 + 0.25 * uAmp) * (1.0 - smoothstep(150.0, 900.0, vDist));
    vec3 N = normalize(vN + vec3(n1.x + n2.x, 0.0, n1.y + n2.y) * rip);
    vec3 V = normalize(cameraPosition - vWP);
    float NdV = max(dot(N, V), 0.0);
    float F = 0.02 + 0.98 * pow(1.0 - NdV, 5.0);
    vec3 R = reflect(-V, N);
    R.y = abs(R.y);
    vec3 refl = skyColor(R, false);
    // the water body: deep blue far out, turquoise over sand
    float shallow = 1.0 - smoothstep(0.5, 9.0, depth);
    vec3 body = mix(uDeep, uShallow, shallow) * (0.12 + 0.88 * uDay) * (0.45 + 0.55 * clamp(uLightDir.y * 2.0 + 0.3, 0.0, 1.0));
    float diff = max(dot(N, uLightDir), 0.0);
    body *= 0.55 + 0.6 * diff;
    vec3 col = mix(body, refl, F);
    // sun glint
    vec3 H = normalize(uLightDir + V);
    float spec = pow(max(dot(N, H), 0.0), 380.0) * 6.0 + pow(max(dot(N, H), 0.0), 60.0) * 0.12;
    col += uSunCol * spec * uLightI * (1.0 - uOvercast * 0.9);
    // foam along the shore and on wave crests in rough weather
    float fn = texture2D(uNormals, vWP.xz / 6.0 + uTimeW * 0.03).x;
    float band = 0.5 + 0.5 * sin(depth * 5.0 - uTimeW * 1.6 + fn * 3.0);
    float foam = (1.0 - smoothstep(0.0, 1.4, depth)) * smoothstep(0.35, 0.75, band * (0.6 + 0.6 * fn));
    foam += smoothstep(0.62, 0.9, fn) * smoothstep(1.2, 2.0, uAmp) * (vWP.y - uWaterY) * 0.8;
    foam = clamp(foam, 0.0, 1.0);
    col = mix(col, vec3(0.9, 0.94, 0.96) * (0.2 + 0.8 * uDay) * (0.6 + 0.4 * diff), foam * 0.85);
    float alpha = clamp(smoothstep(-0.3, 2.2, depth) * 0.85 + F * 0.3 + foam, 0.0, 1.0);
    alpha = mix(alpha, 1.0, smoothstep(6.0, 14.0, depth));
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
}`;
