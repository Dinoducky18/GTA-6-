// Near surface detail (round 9): what the ground, the roads, the pavements and the walls show only close to the
// camera, faded out with distance so that it costs nothing further away and never appears at an edge.
//
//   detail normals   a small tiling texture array made here at load (4 layers of 128 x 128: asphalt aggregate,
//                    concrete and paving pores with hairline cracks, plaster and brick grain, soil and pebbles:
//                    xy the normal, z the height, w the cavity), read a second time at a much finer scale than
//                    the surface's own textures and blended into its normal, with a little cavity darkening.
//                    Read with an explicit level of detail from the distance (no derivatives: safe inside the
//                    materials' branches); its weight is 0 beyond uDetK.y (the shader skips the read there).
//   parallax         parallax occlusion mapping on paving, cobbles and pavers within uDetK.w metres: the
//   occlusion        surface's texture is looked up along the view ray until it meets the height the
//                    occlusion map gives (dark joints are low), 6 to 10 steps and a refinement: stones stand up
//                    from their joints at a low angle. High and Ultra only (render/settings: PASSES detail).
// One set of uniforms for every material (DETAIL.uniforms), set per quality and by the frame floor.

import * as THREE from 'three';

function tileNoise(N, f, seed) {
    // periodic value noise of f cells over N texels
    const g = new Float32Array(f * f);
    let s = seed >>> 0;
    const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    for (let i = 0; i < g.length; i++) g[i] = rnd();
    const out = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const fx = x / N * f, fy = y / N * f, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const a = g[(iy % f) * f + (ix % f)], b = g[(iy % f) * f + ((ix + 1) % f)], c = g[((iy + 1) % f) * f + (ix % f)], d = g[((iy + 1) % f) * f + ((ix + 1) % f)];
        out[y * N + x] = (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
    }
    return out;
}
// Worley-like bumps: pebbles of aggregate (periodic)
function pebbles(N, count, rmin, rmax, seed) {
    const h = new Float32Array(N * N);
    let s = seed >>> 0;
    const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < count; i++) {
        const cx = rnd() * N, cy = rnd() * N, r = rmin + (rmax - rmin) * rnd(), k = 0.5 + 0.5 * rnd();
        for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
            const d = Math.hypot(x - cx, y - cy) / r;
            if (d >= 1) continue;
            const X = ((x % N) + N) % N, Y = ((y % N) + N) % N, v = Math.sqrt(1 - d * d) * k;
            if (v > h[Y * N + X]) h[Y * N + X] = v;
        }
    }
    return h;
}

// The four layers' pixels (N x N x 4 bytes each, one after the other), made once.
let detailCache = null;
export function detailData(N = 128) {
    if (detailCache && detailCache.N === N) return detailCache;
    const layers = [];
    // 0 asphalt: aggregate pebbles in a binder, fine grain
    { const p = pebbles(N, 900, 1.2, 3.2, 7), n = tileNoise(N, 32, 11); layers.push(p.map((v, i) => v * 0.8 + n[i] * 0.2)); }
    // 1 concrete and paving: pores and a few hairline cracks
    { const n1 = tileNoise(N, 16, 21), n2 = tileNoise(N, 64, 23), cr = tileNoise(N, 6, 29); layers.push(n1.map((v, i) => 0.55 + 0.25 * v + 0.2 * n2[i] - 0.5 * Math.max(0, 0.04 - Math.abs(cr[i] - 0.5)) / 0.04 * 0.6 - (n2[i] > 0.86 ? 0.35 : 0))); }
    // 2 plaster and brick: a slow undulation and sand grain
    { const n1 = tileNoise(N, 4, 31), n2 = tileNoise(N, 64, 37); layers.push(n1.map((v, i) => 0.5 + 0.3 * v + 0.2 * n2[i])); }
    // 3 soil: clumps and small stones
    { const p = pebbles(N, 160, 1.5, 4.5, 41), n = tileNoise(N, 12, 43); layers.push(p.map((v, i) => Math.max(v * 0.9, n[i] * 0.6))); }
    const data = new Uint8Array(N * N * 4 * layers.length);
    layers.forEach((h, l) => {
        const o = l * N * N * 4;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
            const at = (xx, yy) => h[(((yy % N) + N) % N) * N + (((xx % N) + N) % N)];
            const dx = (at(x + 1, y) - at(x - 1, y)) * 2.2, dy = (at(x, y + 1) - at(x, y - 1)) * 2.2;
            const len = Math.hypot(dx, dy, 1), v = at(x, y);
            const cav = Math.min(1, Math.max(0, v * 1.4 - 0.1));
            const i = o + (y * N + x) * 4;
            data[i] = Math.round((-dx / len * 0.5 + 0.5) * 255); data[i + 1] = Math.round((-dy / len * 0.5 + 0.5) * 255);
            data[i + 2] = Math.round(v * 255); data[i + 3] = Math.round(cav * 255);
        }
    });
    detailCache = { N, data, layers: layers.length };
    return detailCache;
}

export function makeDetailArray(N = 128) {
    const D = detailData(N);
    const tex = new THREE.DataArrayTexture(D.data, N, N, D.layers);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
}

// x: where the detail starts to fade (m), y: where it is gone, z: its strength (0 off), w: parallax range (m, 0 off)
export const DETAIL = { uniforms: { uDetTex: { value: null }, uDetK: { value: new THREE.Vector4(30, 45, 1, 0) } } };
export function detailUniforms() {
    if (!DETAIL.uniforms.uDetTex.value) DETAIL.uniforms.uDetTex.value = makeDetailArray(128);
    return DETAIL.uniforms;
}
// Per quality (and the frame floor): fade start, end, strength, parallax range.
export const DETAIL_Q = { verylow: [0, 0, 0, 0], low: [0, 0, 0, 0], medium: [20, 30, 0.8, 0], high: [28, 40, 1, 18], ultra: [34, 50, 1, 26] };
export function setDetailQuality(level, on = true) {
    const q = DETAIL_Q[level] || DETAIL_Q.high;
    DETAIL.uniforms.uDetK.value.set(q[0], Math.max(q[1], q[0] + 1), on ? q[2] : 0, on ? q[3] : 0);
}

export const DETAIL_GLSL = /* glsl */`
// (NH_ND: the detail's four layers are layers 2 to 5 of the one array the noise and the detail masks share, world/pbr/inject.js:
// Direct3D lets a material read 16 textures and no more)
#ifndef NH_ND
uniform highp sampler2DArray uDetTex;
#endif
uniform vec4 uDetK;
// the detail's weight at a world position (0 beyond the range)
float nhDetW(vec3 pw) { return uDetK.z * (1.0 - smoothstep(uDetK.x, uDetK.y, distance(cameraPosition, pw))); }
// a tangent-space normal n with the detail of layer at uv (uv in detail tiles; metres: the tile's size) blended in;
// cav: darkening of the cavities (multiply the occlusion by it)
vec3 nhDetailN(vec3 n, vec2 uv, float layer, float metres, float w, vec3 pw, out float cav) {
    cav = 1.0;
    if (w < 0.01) return n;
    float d = distance(cameraPosition, pw);
    float lod = clamp(log2(max(1.0, d * 0.0012 * 128.0 / metres)), 0.0, 7.0);
    #ifdef NH_ND
        vec4 t = textureLod(uND, vec3(uv * uNDK.y, layer + 2.0), lod);
    #else
        vec4 t = textureLod(uDetTex, vec3(uv, layer), lod);
    #endif
    vec2 dn = (t.xy * 2.0 - 1.0) * w;
    cav = mix(1.0, 0.82 + 0.18 * t.w, w);
    return normalize(vec3(n.xy + dn, n.z));
}
`;

// Parallax occlusion on a level surface (ground material). Needs the occlusion array (PBR_NOR) as the height.
export const POM_GLSL = /* glsl */`
#ifdef PBR_NOR
vec2 nhPom(int layer, vec2 uv, vec2 gdx, vec2 gdy, float tile, vec3 pw) {
    float dist = distance(cameraPosition, pw);
    float w = (1.0 - smoothstep(uDetK.w * 0.6, uDetK.w, dist));
    if (uDetK.w <= 0.0 || w < 0.01) return uv;
    vec3 V = normalize(cameraPosition - pw);
    float vy = max(V.y, 0.25);
    // 4 cm deep at most, less with distance; in this surface's uv per metre of depth
    float depth = 0.035 * w;
    vec2 dir = -V.xz / vy / tile;
    float steps = mix(10.0, 6.0, smoothstep(0.3, 0.9, V.y));
    float stepD = 1.0 / steps, cur = 0.0;
    vec2 prevUv = uv; float prevH = 0.0, prevD = 0.0;
    vec3 at = vec3(uv, float(layer));
    float h = textureGrad(uSAr, at, gdx, gdy).SURF_CH.r;
    for (int i = 0; i < 10; i++) {
        if (float(i) >= steps) break;
        float surf = (1.0 - h);           // how far below the top this texel's surface lies (0..1)
        if (cur >= surf) break;
        prevD = cur; prevH = surf; prevUv = at.xy;
        cur += stepD;
        at.xy = uv + dir * depth * cur;
        h = textureGrad(uSAr, at, gdx, gdy).SURF_CH.r;
    }
    // between the last two steps
    float a = (1.0 - h) - cur, b = prevH - prevD;
    float t = clamp(b / max(b - a, 1e-4), 0.0, 1.0);
    return mix(prevUv, at.xy, t);
}
#else
vec2 nhPom(int layer, vec2 uv, vec2 gdx, vec2 gdy, float tile, vec3 pw) { return uv; }
#endif
`;
