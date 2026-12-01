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

export const SURF_GLSL = /* glsl */`
    uniform highp sampler2DArray uSCol; uniform highp sampler2DArray uSHero;
    #ifdef PBR_NOR
        uniform highp sampler2DArray uSNor; uniform highp sampler2DArray uSAr;
    #endif
    #ifndef SURF_CH
        #define SURF_CH rg
    #endif
    uniform vec4 uSI[NSETS];
    uniform sampler2D uPN;
    #ifdef HAS_DET
        // round 10: detail masks (red leaks, green grime, blue cracks), world/pbr/pbr.js
        uniform sampler2D uDet;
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
    float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
    // the colour of a set: the first NHERO sets live in their own, larger array
    vec3 surfCol(int layer, vec2 uv, vec2 dx, vec2 dy) {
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
`;

let serial = 0;

// Where what stands on the land ends: between these two distances from the camera
// (metres) everything drawn with these materials thins out by dither instead of ending
// at an edge. world/city.js sets it from the streaming radius.
export const FADE = { value: [1e6, 1e6 + 1] };

// The uniforms every material that calls surf() needs.
export function surfUniforms(P) {
    const u = { uSCol: { value: P.surf.col }, uSHero: { value: P.surf.hero }, uSNor: { value: P.surf.nor }, uSAr: { value: P.surf.ar }, uSI: { value: P.surf.info }, uPN: { value: P.noise }, uDet: { value: P.detail || P.noise } };
    // (HD edition: the slot arrays of assets/hdstream.js)
    if (P.hd) { const A = P.hd.arrays; Object.assign(u, { uHCol: { value: A.col }, uHNor: { value: A.nor || null }, uHAr: { value: A.ar || null }, uHHero: { value: A.hero || null } }); }
    return u;
}
export function surfDefines(P) {
    const d = { NSETS: P.surf.info.length, NHERO: P.surf.heroCount, PBR_NOR: !!P.surf.nor, SURF_CH: P.surf.channels || 'rg', HAS_DET: !!P.detail };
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
    };
    return mat;
}
