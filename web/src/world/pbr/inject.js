// One way of putting photographic materials into three.js's standard material. A material
// made here computes, per pixel and in its own GLSL, the colour and these globals:
//   pbrN      the surface normal in world space (after the normal map)
//   pbrRough  roughness      pbrMetal  metalness      pbrAO  ambient occlusion
//   pbrEmis   light given off (lit windows)
// and the standard lighting, shadows, fog, reflections and tone mapping carry on from
// there. The vertex stage provides vPW (world position) and vNW (world normal).
//
// surf(layer, uv, dx, dy) reads one texture set from the shared arrays: colour, the
// tangent-space normal, roughness and occlusion (derived from the colour on devices
// that load no such maps).

import { adoptPbr, pbrKey } from '../../render/pbr.glsl.js';
import { SURFQ } from './surfq.js';
import { MINI } from '../../core/edition.js';
const NOR_K = MINI ? '1.0' : '1.3';

export const SURF_GLSL = /* glsl */`
    uniform highp sampler2DArray uSCol; uniform highp sampler2DArray uSHero;
    #ifdef PBR_NOR
        uniform highp sampler2DArray uSNor; uniform highp sampler2DArray uSAr;
    #endif
    #ifndef SURF_CH
        #define SURF_CH rg
    #endif
    uniform vec4 uSI[NSETS];
    #ifdef NH_ND
        // (Direct3D lets a material read 16 textures and no more, and the ground, the roads and the walls read more:
        // the noise, the detail masks and the near detail's normals are the layers of ONE array here, world/pbr/pbr.js
        // makeNd: layer 0 the noise, tiled; 1 the detail masks; 2 to 5 the detail normals, tiled. uNDK: x the share of
        // the array's width one tile of the noise takes, y one tile of the detail normals. pbrInject() turns every
        // texture2D(uPN, uv) of a material into nhPN(uv) and every texture2D(uDet, uv) into nhDT(uv))
        uniform highp sampler2DArray uND; uniform vec2 uNDK;
        vec4 nhPN(vec2 uv) { return texture(uND, vec3(uv * uNDK.x, 0.0)); }
        vec4 nhDT(vec2 uv) { return texture(uND, vec3(uv, 1.0)); }
    #else
        uniform sampler2D uPN;
        #ifdef HAS_DET
            // round 10: detail masks (red leaks, green grime, blue cracks), world/pbr/pbr.js
            uniform sampler2D uDet;
        #endif
    #endif
    #ifdef HD_SURF
        // the HD edition (assets/hdstream.js): sets streamed into slots of these arrays; uSI[layer].w says
        // where: bits 0-7 the slot + 1 (0: not in), bit 8 an HD normal map, bit 9 HD occlusion + roughness,
        // bits 10-12 the 4096 px colour slot + 1
        uniform highp sampler2DArray uHCol;
        #ifdef HD_NOR
            uniform highp sampler2DArray uHNor;
        #endif
        #ifdef HD_AR
            uniform highp sampler2DArray uHAr;
        #endif
        #ifdef HD_HERO
            uniform highp sampler2DArray uHHero;
        #endif
        #ifndef HD_CH
            #define HD_CH rg
        #endif
        int hdCode(int layer) { return int(uSI[layer].w + 0.5); }
    #endif
    struct Surf { vec3 c; vec3 n; float r; float ao; };
    // (round 19) the mip bias while the scene is drawn smaller than the screen (temporal upscaling): a sharper texture
    // level, as many pixels' worth as the upscaler rebuilds (2^bias times the gradients; 0, unchanged, where not set)
    uniform float uLodBias;
    float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
    // the colour of a set: the first NHERO sets live in their own, larger array
    vec3 surfCol(int layer, vec2 uv, vec2 dx, vec2 dy) {
        float lk = exp2(uLodBias); dx *= lk; dy *= lk;
        #ifdef HD_SURF
            int hc = hdCode(layer);
            #ifdef HD_HERO
                if ((hc >> 10) > 0) return textureGrad(uHHero, vec3(uv, float((hc >> 10) - 1)), dx, dy).rgb;
            #endif
            if ((hc & 255) > 0) return textureGrad(uHCol, vec3(uv, float((hc & 255) - 1)), dx, dy).rgb;
        #endif
        if (layer < NHERO) return textureGrad(uSHero, vec3(uv, float(layer)), dx, dy).rgb;
        return textureGrad(uSCol, vec3(uv, float(layer - NHERO)), dx, dy).rgb;
    }
    Surf surf(int layer, vec2 uv, vec2 dx, vec2 dy) {
        Surf s;
        s.c = surfCol(layer, uv, dx, dy);
        #ifdef PBR_NOR
            float lk = exp2(uLodBias); dx *= lk; dy *= lk;
            vec3 at = vec3(uv, float(layer));
            // (SURF_CH: the two channels' places; 'ra' when the arrays are KTX2 without BC5)
            vec2 xy, ar;
            #ifdef HD_SURF
                int hc2 = hdCode(layer);
                vec3 hat = vec3(uv, float((hc2 & 255) - 1));
                #ifdef HD_NOR
                    if ((hc2 & 256) != 0) xy = textureGrad(uHNor, hat, dx, dy).HD_CH * 2.0 - 1.0; else
                #endif
                xy = textureGrad(uSNor, at, dx, dy).SURF_CH * 2.0 - 1.0;
                #ifdef HD_AR
                    if ((hc2 & 512) != 0) ar = textureGrad(uHAr, hat, dx, dy).HD_CH; else
                #endif
                ar = textureGrad(uSAr, at, dx, dy).SURF_CH;
            #else
                xy = textureGrad(uSNor, at, dx, dy).SURF_CH * 2.0 - 1.0;
                ar = textureGrad(uSAr, at, dx, dy).SURF_CH;
            #endif
            xy *= ${NOR_K};      // (round 30: Light and Full, the photographed relief a little deeper: cracks, joints, worn kerbs)
            s.n = vec3(xy, sqrt(max(0.05, 1.0 - dot(xy, xy))));
            s.ao = ar.r; s.r = ar.g;
        #else
            // no maps on weak devices: crevices are darker than the set's average, and rougher
            vec4 si = uSI[layer];
            float rel = lum(s.c) / max(si.z, 0.02);
            s.ao = 0.4 + 0.6 * smoothstep(0.2, 0.85, rel);
            s.r = clamp(si.y + (1.0 - rel) * 0.3, 0.12, 1.0);
            s.n = vec3(0.0, 0.0, 1.0);
        #endif
        return s;
    }
    Surf surfMix(Surf a, Surf b, float t) {
        Surf s; s.c = mix(a.c, b.c, t); s.n = mix(a.n, b.n, t); s.r = mix(a.r, b.r, t); s.ao = mix(a.ao, b.ao, t);
        return s;
    }
    // a tangent-space normal on a surface with u along T, image-up along U
    vec3 surfWorld(vec3 n, vec3 T, vec3 U, vec3 N, float k) { return normalize(n.x * k * T + n.y * k * U + n.z * N); }
    // (round 19) anti-repetition: hex-tile sampling (world/pbr/surfq.js). The plane is cut into hexagonal cells; each
    // cell reads the set shifted and turned by its own random amount, and a pixel blends the three cells round it
    // with sharp weights (the cells' borders are narrow, so the blend does not wash the picture out). Gradients are
    // turned with the uv, and the normal is turned back. Cells under 4 % of the weight are not read (with weights to the
    // sixth power most pixels read one cell, the borders two, only the corners three).
    uniform vec4 uAntiRep;
    // (a hash with no sine, the same pattern as the cars' carHash, and a quarter turn per cell: no trigonometry at all,
    // which is most of the cost on a weak chip; quarter turns of a ground texture hide its repeats as well as any angle)
    vec2 nhHexH(vec2 p) {
        vec3 q = fract(vec3(p.xy, p.x + p.y) * 0.3183099 + 0.1) * 17.0;
        float a = fract(q.x * q.y * q.z * (q.x + q.y + q.z));
        return vec2(a, fract(a * 61.7 + q.x * 0.137));
    }
    void nhHexTap(inout Surf acc, int layer, vec2 uv, vec2 dx, vec2 dy, vec2 vtx, float w) {
        if (w < 0.04) return;
        vec2 h = nhHexH(vtx);
        float k = floor(h.x * 4.0);
        vec2 cs = k < 1.0 ? vec2(1.0, 0.0) : k < 2.0 ? vec2(0.0, 1.0) : k < 3.0 ? vec2(-1.0, 0.0) : vec2(0.0, -1.0);
        mat2 R = mat2(cs.x, cs.y, -cs.y, cs.x);
        Surf s = surf(layer, R * uv + vec2(h.y, fract(h.y * 7.31 + h.x)) * vec2(7.31, 5.17), R * dx, R * dy);
        s.n.xy = transpose(R) * s.n.xy;
        acc.c += s.c * w; acc.n += s.n * w; acc.r += s.r * w; acc.ao += s.ao * w;
    }
    Surf surfHex(int layer, vec2 uv, vec2 dx, vec2 dy, float cells) {
        // the triangle of the skewed grid this point lies in, its three corners (the cells' centres) and the weights
        vec2 sk = mat2(1.0, 0.0, -0.57735027, 1.15470054) * (uv * cells * 3.4641016);
        vec2 b = floor(sk);
        vec3 t = vec3(fract(sk), 0.0); t.z = 1.0 - t.x - t.y;
        float s = step(0.0, -t.z), s2 = 2.0 * s - 1.0;
        vec3 w = vec3(-t.z * s2, s - t.y * s2, s - t.x * s2);
        w = w * w * w; w = w * w; w /= dot(w, vec3(1.0));
        Surf acc; acc.c = vec3(0.0); acc.n = vec3(0.0); acc.r = 0.0; acc.ao = 0.0;
        nhHexTap(acc, layer, uv, dx, dy, b + vec2(s), w.x);
        nhHexTap(acc, layer, uv, dx, dy, b + vec2(s, 1.0 - s), w.y);
        nhHexTap(acc, layer, uv, dx, dy, b + vec2(1.0 - s, s), w.z);
        float sum = (w.x >= 0.04 ? w.x : 0.0) + (w.y >= 0.04 ? w.y : 0.0) + (w.z >= 0.04 ? w.z : 0.0);
        acc.c /= sum; acc.r /= sum; acc.ao /= sum; acc.n = normalize(acc.n);
        return acc;
    }
    // surf() or, when k is on (a uniform: the same branch for every pixel), its hex-tiled version
    Surf surfAR(int layer, vec2 uv, vec2 dx, vec2 dy, float k) {
        if (k > 0.5) return surfHex(layer, uv, dx, dy, uAntiRep.w);
        return surf(layer, uv, dx, dy);
    }
`;

let serial = 0;

// Every read of the noise and of the detail masks as a read of the shared array (SURF_GLSL, NH_ND).
export function ndRewrite(src) {
    return src.replace(/texture(?:2D)?\(\s*uPN\s*,/g, 'nhPN(').replace(/texture(?:2D)?\(\s*uDet\s*,/g, 'nhDT(');
}

// Where what stands on the land ends: between these two distances from the camera
// (metres) everything drawn with these materials thins out by dither instead of ending
// at an edge. world/city.js sets it from the streaming radius.
export const FADE = { value: [1e6, 1e6 + 1] };
// (round 19) the texture mip bias (negative: sharper) the pipeline sets while upscaling (world/pbr/post.js)
export const LOD_BIAS = { value: 0 };

// The uniforms every material that calls surf() needs.
export function surfUniforms(P) {
    const u = { uSCol: { value: P.surf.col }, uSHero: { value: P.surf.hero }, uSNor: { value: P.surf.nor }, uSAr: { value: P.surf.ar }, uSI: { value: P.surf.info }, uPN: { value: P.noise }, uDet: { value: P.detail || P.noise }, uAntiRep: SURFQ.uniforms.uAntiRep };
    // (the noise, the detail masks and the detail normals in one array where the build has it: see SURF_GLSL NH_ND;
    // a shader made with NH_ND reads only the array, one made without it only the two above)
    if (P.nd) Object.assign(u, { uND: { value: P.nd.tex }, uNDK: { value: P.nd.k } });
    // (HD edition: the slot arrays of assets/hdstream.js)
    if (P.hd) { const A = P.hd.arrays; Object.assign(u, { uHCol: { value: A.col }, uHNor: { value: A.nor || null }, uHAr: { value: A.ar || null }, uHHero: { value: A.hero || null } }); }
    return u;
}
export function surfDefines(P) {
    const d = { NSETS: P.surf.info.length, NHERO: P.surf.heroCount, PBR_NOR: !!P.surf.nor, SURF_CH: P.surf.channels || 'rg', HAS_DET: !!P.detail, NH_ND: !!P.nd };
    if (P.hd) Object.assign(d, { HD_SURF: true, HD_NOR: !!(P.hd.arrays.nor && P.surf.nor), HD_AR: !!(P.hd.arrays.ar && P.surf.nor), HD_HERO: !!P.hd.arrays.hero, HD_CH: P.hd.channels || 'rg' });
    return d;
}

// The layer of the first of these sets the build holds (round 10: the full build has more
// sets; the standard one falls back to the set it always used).
export function lay(P, ...names) { const L = P.surf.L; for (const n of names) if (L[n] !== undefined) return L[n]; return 0; }
// Does this build hold the sets of round 10?
export function hasR10(P) { return P.surf.L.sandWet !== undefined; }

// opts: { key, uniforms, defines, vertDecl, vertCode, fragDecl, fragCode, patch, lighting }
// lighting: options of the game's shared lighting chunk (render/pbr.glsl.js: { coat, flake,
// wet, planar }); given, the material is lit by that chunk instead of three.js's own model
// and its fragCode may set nhCoat, nhCoatRough, nhPlanar and call nhWetSurface().
export function pbrInject(mat, opts) {
    const key = `nh-pbr-${opts.key || serial++}-${JSON.stringify(opts.defines || {})}${opts.lighting ? pbrKey(opts.lighting) : ''}`;
    mat.userData.pbr = opts.uniforms || {};
    const defs = Object.entries(opts.defines || {}).filter(([, v]) => v !== false && v !== undefined).map(([k, v]) => `#define ${k} ${v === true ? '' : v}`).join('\n');
    mat.customProgramCacheKey = () => key;
    mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, opts.uniforms || {});
        sh.uniforms.uFade = FADE;
        sh.uniforms.uLodBias = LOD_BIAS;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>\n${defs}\nvarying vec3 vPW; varying vec3 vNW;\n${opts.vertDecl || ''}`)
            .replace('#include <project_vertex>', `#include <project_vertex>
                {
                    vec4 pw = vec4(transformed, 1.0);
                    vec3 nw = objectNormal;
                    #ifdef USE_INSTANCING
                        pw = instanceMatrix * pw;
                        mat3 im = mat3(instanceMatrix);
                        nw = im * (nw / vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2])));
                    #endif
                    vPW = (modelMatrix * pw).xyz;
                    vNW = normalize(mat3(modelMatrix) * nw);
                    ${opts.vertCode || ''}
                }`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>\n${defs}\nvarying vec3 vPW; varying vec3 vNW;
                vec3 pbrN; float pbrRough; float pbrMetal; float pbrAO; vec3 pbrEmis; uniform vec2 uFade;
                ${SURF_GLSL}\n${opts.fragDecl || ''}`)
            .replace('#include <map_fragment>', `
                pbrN = normalize(vNW); pbrRough = 0.8; pbrMetal = 0.0; pbrAO = 1.0; pbrEmis = vec3(0.0);
                ${opts.fade === false ? '' : `{
                    float fadeK = 1.0 - smoothstep(uFade.x, uFade.y, distance(cameraPosition.xz, vPW.xz));
                    if (fadeK < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= fadeK) discard;
                }`}
                #ifdef DOUBLE_SIDED
                    if (!gl_FrontFacing) pbrN = -pbrN;
                #endif
                ${opts.fragCode || ''}`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(pbrRough, 0.03, 1.0);')
            .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(pbrMetal, 0.0, 1.0);')
            .replace('#include <normal_fragment_maps>', 'normal = normalize(mat3(viewMatrix) * pbrN);')
            .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += pbrEmis;')
            .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= pbrAO; reflectedLight.indirectSpecular *= mix(1.0, pbrAO, 0.6);');
        if (opts.lighting) {
            // the material's own occlusion goes to the chunk, which knows what it may dim
            sh.fragmentShader = sh.fragmentShader
                .replace('reflectedLight.indirectDiffuse *= pbrAO; reflectedLight.indirectSpecular *= mix(1.0, pbrAO, 0.6);', '')
                .replace('#include <lights_physical_fragment>', 'nhOcclusion = pbrAO;\n#include <lights_physical_fragment>');
            adoptPbr(sh, opts.lighting);
        }
        if (opts.patch) opts.patch(sh);
        // (NH_ND: the one array in place of the noise and the detail masks, see SURF_GLSL)
        if (opts.defines && opts.defines.NH_ND) sh.fragmentShader = ndRewrite(sh.fragmentShader);
    };
    return mat;
}
