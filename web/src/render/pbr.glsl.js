// The game's shared lighting: a Cook-Torrance microfacet model (GGX distribution,
// height-correlated Smith visibility, Schlick Fresnel, energy kept when light bounces
// between facets), metal / roughness inputs, a second smooth layer on top (the clear
// coat of car paint; the film of water on a wet road), metallic flake under the coat,
// image-based light from the environment map (render/envprobe.js) and, where a material
// asks for it, the planar mirror image of the scene (render/wetroad.js).
//
// How a material adopts it. The game's materials are three.js MeshStandardMaterials
// whose onBeforeCompile hooks put their own GLSL in (world/pbr/inject.js, the car
// material, the figures). They keep doing that, and add ONE call at the end of the hook:
//
//     import { adoptPbr } from '../render/pbr.glsl.js';
//     mat.onBeforeCompile = (sh) => {
//         ...the material's own replacements...
//         adoptPbr(sh, { coat: true, planar: 'vPW' });
//     };
//     mat.customProgramCacheKey = () => 'my-key' + pbrKey({ coat: true, planar: 'vPW' });
//
// adoptPbr replaces three.js's lighting model in that one shader by the chunk below.
// Everything before the lighting stays as the material wrote it: it still fills
// diffuseColor, roughnessFactor, metalnessFactor and normal (view space). To drive the
// extra layers it sets these globals anywhere before the lighting (all optional):
//
//     nhCoat        0..1   how much coat there is (1: lacquer everywhere)
//     nhCoatRough   0..1   the coat's roughness (0.04 fresh lacquer, 0.3 worn)
//     nhCoatF0      float  the coat's reflectance head-on (0.04 lacquer, 0.02 water)
//     nhCoatN       vec3   the coat's normal in view space (default: the surface without its normal map)
//     nhFlake       0..1   metallic flake under the coat (it glitters in direct light)
//     nhFlakeN      vec3   the flake's normal in view space
//     nhPlanar      0..1   how much of the planar mirror image the surface shows (needs planar)
//     nhOcclusion   0..1   ambient occlusion from the material's own maps (1: none)
//
// Options of adoptPbr / pbrKey:
//     coat     true: the coat layer is compiled in (otherwise nhCoat does nothing and costs nothing)
//     flake    true: flake glitter
//     wet      true: nhWetSurface() and nhRainRipples() (rain on a surface, see below) and the
//              uniform nhWeather can be used in the material's own code that runs after
//              "#include <lights_physical_pars_fragment>" (needs coat)
//     planar   the name of the fragment shader's world-position varying (vec3), e.g. 'vPW':
//              the mirror image is read where nhPlanar > 0
// Sun, lamps and spot lights, the three shadow cascades, fog, tone mapping and the
// environment map all keep arriving the way three.js delivers them: the chunk is the
// BRDF and the layers, not a second light system. Shaders that are not three.js
// materials (the sea) use NH_BRDF_GLSL, the same functions without three.js around them.

import * as THREE from 'three';
import { POTATO } from '../core/edition.js';

// Uniforms shared by every material that adopts the chunk (one object each: updating a
// value here updates all of them).
export const PBR_UNIFORMS = {
    nhPlanarMap: { value: null },                       // the mirror image (render/wetroad.js)
    nhPlanarMatrix: { value: new THREE.Matrix4() },     // world position -> its place in the image
    nhPlanarK: { value: new THREE.Vector4(0, 0, 4, 0) },  // plane height, strength 0..1, blur levels, unused
    nhWeather: { value: new THREE.Vector4(0, 0, 0, 0) },  // how wet the ground is, how hard it rains, time (s), wind
    // (round 19) specular anti-aliasing (0..1), the extra lights in use, 0, 0 (render/xlights.js, world/pbr/post.js)
    nhLook: { value: new THREE.Vector4(0, 0, 0, 0) },
    // (round 19) the extra lights: per light three vec4 (view space): position and reach; colour and the cone's outer cosine (-2: all round); direction and inner cosine
    nhXL: { value: Array.from({ length: 36 }, () => new THREE.Vector4()) },
    // (round 19) the local reflection probe (render/localprobe.js): its cube, strength and mip levels, its point, its box
    nhProbeMap: { value: null },
    nhProbeK: { value: new THREE.Vector4(0, 6, 0, 0) },
    nhProbeC: { value: new THREE.Vector4() },
    nhProbeMin: { value: new THREE.Vector3(-1, -1, -1) },
    nhProbeMax: { value: new THREE.Vector3(1, 1, 1) },
};
// (round 19) how many extra lights the list holds (render/xlights.js): part of every adopted program, never changed
export const XLIGHTS_MAX = 12;

// The BRDF on its own (GLSL ES 1 or 3; needs nothing from three.js).
export const NH_BRDF_GLSL = /* glsl */`
float nhD_GGX(float alpha, float NoH) { float a2 = alpha * alpha; float d = NoH * NoH * (a2 - 1.0) + 1.0; return 0.31830988618 * a2 / (d * d); }
float nhV_Smith(float alpha, float NoL, float NoV) {
    float a2 = alpha * alpha;
    float gv = NoL * sqrt(a2 + (1.0 - a2) * NoV * NoV), gl = NoV * sqrt(a2 + (1.0 - a2) * NoL * NoL);
    return 0.5 / max(gv + gl, 1e-5);
}
vec3 nhF_Schlick(vec3 f0, float f90, float VoH) { float x = clamp(1.0 - VoH, 0.0, 1.0); float x2 = x * x; return f0 + (vec3(f90) - f0) * (x2 * x2 * x); }
float nhF_Schlick1(float f0, float VoH) { float x = clamp(1.0 - VoH, 0.0, 1.0); float x2 = x * x; return f0 + (1.0 - f0) * (x2 * x2 * x); }
// the specular lobe for one light: N, V, L unit vectors, roughness as authored (0..1)
vec3 nhSpecularGGX(vec3 N, vec3 V, vec3 L, vec3 f0, float f90, float roughness) {
    float alpha = roughness * roughness;
    vec3 H = normalize(L + V);
    float NoL = clamp(dot(N, L), 0.0, 1.0), NoV = clamp(dot(N, V), 0.0, 1.0), NoH = clamp(dot(N, H), 0.0, 1.0), VoH = clamp(dot(V, H), 0.0, 1.0);
    return nhF_Schlick(f0, f90, VoH) * (nhV_Smith(alpha, NoL, NoV) * nhD_GGX(alpha, NoH));
}
// (round 15) a cheap highlight for weak graphics chips (the Mini edition): Blinn-Phong with
// the exponent that matches the roughness, normalised, Schlick Fresnel on the half vector
vec3 nhSpecularCheap(vec3 N, vec3 V, vec3 L, vec3 f0, float roughness) {
    vec3 H = normalize(L + V);
    float a2 = max(roughness * roughness * roughness * roughness, 0.0016);
    float n = 2.0 / a2 - 2.0;
    float NoH = clamp(dot(N, H), 0.0, 1.0);
    return nhF_Schlick(f0, 1.0, clamp(dot(V, H), 0.0, 1.0)) * (0.31830988618 * (n * 0.5 + 1.0) * pow(NoH, n) * 0.25);
}
// how much of the environment a surface of this roughness reflects towards the eye,
// as a scale and a bias on its head-on reflectance (the split-sum integral, fitted)
vec2 nhEnvBRDF(float NoV, float roughness) {
    const vec4 c0 = vec4(-1.0, -0.0275, -0.572, 0.022), c1 = vec4(1.0, 0.0425, 1.04, -0.04);
    vec4 r = roughness * c0 + c1;
    float a004 = min(r.x * r.x, exp2(-9.28 * NoV)) * r.x + r.y;
    return vec2(-1.04, 1.04) * a004 + r.zw;
}
`;

// Rain on a surface (option { wet: true }; needs coat). See render/wetroad.js.
export const NH_WET_GLSL = /* glsl */`
uniform vec4 nhWeather;       // how wet the ground is 0..1, how hard it rains 0..1, time in seconds, wind 0..1
// one layer of rings: cells of a grid, a drop in each at its own moment
vec2 nhRingLayer(vec2 p, float t, float density) {
    vec2 id = floor(p), f = fract(p) - 0.5;
    vec2 h = fract(sin(vec2(dot(id, vec2(127.1, 311.7)), dot(id, vec2(269.5, 183.3)))) * 43758.5453);
    float life = fract(t * (0.7 + 0.5 * h.y) + h.x * 13.0);
    vec2 c = (h - 0.5) * 0.45;
    vec2 d = f - c;
    float r = length(d), ring = life * 0.42;
    float w = sin((r - ring) * 46.0) * smoothstep(0.065, 0.0, abs(r - ring)) * (1.0 - life) * step(h.x, density);
    return d / max(r, 1e-3) * w;
}
// the slope (x, z) that rain drops give standing water at this place
vec2 nhRainRipples(vec2 xz, float time, float rain) {
    if (rain < 0.02) return vec2(0.0);
    return (nhRingLayer(xz * 2.3, time, rain) + nhRingLayer(xz * 3.7 + 11.3, time * 1.13, rain * 0.8)) * 0.22;
}
// wet: 0..1 how wet the surface is; puddle: 0..1 standing water here; porosity: 1 for
// asphalt and concrete that drink water and darken, 0 for paint and metal.
void nhWetSurface(inout vec3 albedo, inout float roughness, float wet, float puddle, float porosity) {
    albedo *= mix(1.0, 0.56, wet * porosity);
    albedo = mix(albedo, albedo * 0.72, puddle);
    roughness = mix(roughness, roughness * 0.62, wet);
    nhCoat = max(nhCoat, mix(wet * 0.5, 1.0, puddle));
    nhCoatRough = mix(0.26, 0.03, puddle);
    nhCoatF0 = 0.02;
    nhPlanar = max(nhPlanar, mix(wet * 0.55, 1.0, puddle));
}
`;


const pars = (o) => /* glsl */`
// ---- render/pbr.glsl.js: the game's lighting model (in place of three.js's)
struct PhysicalMaterial {
    vec3 diffuseColor; float roughness; vec3 specularColor; float specularF90; float dispersion;
    float coat; float coatRoughness; float coatF0; vec3 coatNormal; float flake; vec3 flakeNormal;
};
float nhCoat = 0.0; float nhCoatRough = 0.045; float nhCoatF0 = 0.04; vec3 nhCoatN = vec3(0.0);
float nhFlake = 0.0; vec3 nhFlakeN = vec3(0.0); float nhPlanar = 0.0; float nhOcclusion = 1.0;
float nhDust = 0.0;      // (round 20) 0..1 dry, dusty ground (earth, gravel, sand, grass): no glossy sheen at grazing angles
float nhSsrMask = 0.0; float nhSsrRough = 1.0;      // (round 19) how much of a mirror this pixel is, for the screen-space reflections
uniform vec4 nhLook;
${POTATO ? '' : 'uniform vec4 nhXL[36]; uniform samplerCube nhProbeMap; uniform vec4 nhProbeK; uniform vec4 nhProbeC; uniform vec3 nhProbeMin; uniform vec3 nhProbeMax;'}
${POTATO ? '' : /* glsl */`
// (round 19) the local probe (render/localprobe.js), box-projected: the reflected ray followed to the side of the probe's box,
// the cube read towards that point; alpha says whether the probe saw anything there (else the sky probe stays)
vec3 nhLocalProbe( vec3 radiance, vec3 nv, float rough ) {
    if ( nhProbeK.x <= 0.0 ) return radiance;
    vec3 pw = ( vec4( - vViewPosition, 1.0 ) * viewMatrix ).xyz;
    vec3 rd = inverseTransformDirection( reflect( normalize( vViewPosition ), nv ), viewMatrix );
    vec3 inside = step( nhProbeMin, pw ) * step( pw, nhProbeMax );
    float inBox = inside.x * inside.y * inside.z;
    if ( inBox < 0.5 ) return radiance;
    vec3 f1 = ( nhProbeMax - pw ) / rd, f2 = ( nhProbeMin - pw ) / rd, fm = max( f1, f2 );
    float t = min( min( fm.x, fm.y ), fm.z );
    vec3 dir = pw + rd * t - nhProbeC.xyz;
    vec4 lp = textureLod( nhProbeMap, dir, rough * nhProbeK.y );
    vec3 e = min( pw - nhProbeMin, nhProbeMax - pw );
    float w = smoothstep( 0.25, 0.7, lp.a ) * smoothstep( 0.0, 8.0, min( e.x, e.z ) ) * nhProbeK.x;
    return mix( radiance, lp.rgb / max( lp.a, 0.25 ), w * 0.85 );
}`}
${o.planar ? 'uniform sampler2D nhPlanarMap; uniform mat4 nhPlanarMatrix; uniform vec4 nhPlanarK;' : ''}
${NH_BRDF_GLSL}
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
    return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}
void RE_Direct_NH( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
    float NoL = saturate( dot( geometryNormal, directLight.direction ) );
    vec3 irradiance = NoL * directLight.color;
    ${POTATO ? /* glsl */`
    // (round 15, Mini: a Blinn-Phong highlight of the same width stands in for the full microfacet lobe)
    vec3 spec = nhSpecularCheap( geometryNormal, geometryViewDir, directLight.direction, material.specularColor, material.roughness );` : /* glsl */`
    vec3 spec = nhSpecularGGX( geometryNormal, geometryViewDir, directLight.direction, material.specularColor, material.specularF90, material.roughness );
    // light that bounced between facets before leaving is not lost (rough metals stay bright)
    vec2 dfg = nhEnvBRDF( saturate( dot( geometryNormal, geometryViewDir ) ), material.roughness );
    spec *= 1.0 + material.specularColor * ( 1.0 / max( dfg.x + dfg.y, 0.1 ) - 1.0 );`}
    float through = 1.0;
    ${o.flake ? /* glsl */`
    if ( material.flake > 0.0 ) {
        // flakes: tiny mirrors, each tilted its own way, that flash when one faces the half vector
        vec3 fs = nhSpecularGGX( material.flakeNormal, geometryViewDir, directLight.direction, material.specularColor, 1.0, 0.16 );
        spec = mix( spec, spec * 0.7 + fs * 0.5, material.flake );
    }` : ''}
    ${o.coat ? /* glsl */`
    if ( material.coat > 0.0 ) {
        vec3 H = normalize( directLight.direction + geometryViewDir );
        float Fc = nhF_Schlick1( material.coatF0, saturate( dot( geometryViewDir, H ) ) ) * material.coat;
        float NoLc = saturate( dot( material.coatNormal, directLight.direction ) );
        vec3 cs = nhSpecularGGX( material.coatNormal, geometryViewDir, directLight.direction, vec3( 1.0 ), 1.0, material.coatRoughness );
        reflectedLight.directSpecular += NoLc * directLight.color * cs * Fc;
        through = 1.0 - Fc;         // what the coat reflects never reaches the layer below
    }` : ''}
    reflectedLight.directSpecular += irradiance * spec * through;
    reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor ) * through;
}
void RE_IndirectDiffuse_NH( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
    float through = 1.0;
    ${o.coat ? 'through = 1.0 - material.coat * nhF_Schlick1( material.coatF0, saturate( dot( material.coatNormal, geometryViewDir ) ) );' : ''}
    reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor ) * through * nhOcclusion;
}
void RE_IndirectSpecular_NH( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
    float NoV = saturate( dot( geometryNormal, geometryViewDir ) );
    vec2 dfg = nhEnvBRDF( NoV, material.roughness );
    vec3 FssEss = material.specularColor * dfg.x + material.specularF90 * dfg.y;
    float Ess = dfg.x + dfg.y, Ems = 1.0 - Ess;
    vec3 Favg = material.specularColor + ( 1.0 - material.specularColor ) * 0.047619;
    vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
    vec3 multi = Fms * Ems;
    vec3 cosIrr = irradiance * RECIPROCAL_PI;
    vec3 diffuse = material.diffuseColor * ( 1.0 - max( max( FssEss.r + multi.r, FssEss.g + multi.g ), FssEss.b + multi.b ) );
    float through = 1.0;
    // occlusion from the material's maps: all of it on ambient light, less on sharp reflections
    float so = saturate( pow( NoV + nhOcclusion, exp2( - 16.0 * material.roughness - 1.0 ) ) - 1.0 + nhOcclusion );
    ${o.coat ? /* glsl */`
    if ( material.coat > 0.0 ) {
        float NoVc = saturate( dot( material.coatNormal, geometryViewDir ) );
        vec2 cd = nhEnvBRDF( NoVc, material.coatRoughness );
        float Fc = ( material.coatF0 * cd.x + cd.y ) * material.coat;
        reflectedLight.indirectSpecular += clearcoatRadiance * Fc;
        through = 1.0 - material.coat * nhF_Schlick1( material.coatF0, NoVc );
    }` : ''}
    reflectedLight.indirectSpecular += ( radiance * FssEss + multi * cosIrr ) * through * so;
    reflectedLight.indirectDiffuse += diffuse * cosIrr * through * nhOcclusion;
}
#define RE_Direct RE_Direct_NH
#define RE_IndirectDiffuse RE_IndirectDiffuse_NH
#define RE_IndirectSpecular RE_IndirectSpecular_NH
${o.wet ? NH_WET_GLSL : ''}
`;

const setup = () => /* glsl */`
PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb * ( 1.0 - metalnessFactor );
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = min( max( roughnessFactor, 0.0525 ) + geometryRoughness, 1.0 );
${POTATO ? '' : /* glsl */`
// (round 19) specular anti-aliasing: where the normal (with its normal map) turns a lot within one pixel, the
// highlight would sparkle and crawl; the lobe is widened by that spread instead (Kaplanyan and Hoffman's kernel)
if ( nhLook.x > 0.0 ) {
    vec3 nhDn = fwidth( normal );
    float nhVar = min( 2.0 * 0.25 * dot( nhDn, nhDn ), 0.18 ) * nhLook.x;
    float nhA2 = material.roughness * material.roughness; nhA2 = min( nhA2 * nhA2 + nhVar, 1.0 );
    material.roughness = sqrt( sqrt( nhA2 ) );
}`}
material.specularColor = mix( vec3( 0.04 ), diffuseColor.rgb, metalnessFactor );
material.specularF90 = 1.0;
// (round 20) dry dusty ground scatters light from its loose grains: it does not turn into a mirror at a low sun
if ( nhDust > 0.0 ) { material.roughness = max( material.roughness, mix( material.roughness, 0.95, nhDust ) ); material.specularF90 = 1.0 - 0.75 * nhDust; material.specularColor *= 1.0 - 0.4 * nhDust; }
material.dispersion = 0.0;
material.coat = saturate( nhCoat );
material.coatRoughness = min( max( nhCoatRough, 0.03 ) + geometryRoughness, 1.0 );
material.coatF0 = nhCoatF0;
material.coatNormal = dot( nhCoatN, nhCoatN ) > 0.0 ? normalize( nhCoatN ) : nonPerturbedNormal;
material.flake = saturate( nhFlake );
material.flakeNormal = dot( nhFlakeN, nhFlakeN ) > 0.0 ? normalize( nhFlakeN ) : normal;
`;

const maps = (o) => /* glsl */`
#if defined( RE_IndirectDiffuse )
    #ifdef USE_LIGHTMAP
        vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
        irradiance += lightMapTexel.rgb * lightMapIntensity;
    #endif
    #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
        iblIrradiance += getIBLIrradiance( geometryNormal );
    #endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
    ${POTATO ? /* glsl */`
    // (round 15, Mini: one look into the environment map instead of two or three: the reflection is
    // the sky's average light, tinted by the material's reflectance below; no sharp mirror image)
    radiance += iblIrradiance * RECIPROCAL_PI;
    ${o.coat ? 'clearcoatRadiance += iblIrradiance * RECIPROCAL_PI;' : ''}` : /* glsl */`
    radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
    ${o.coat ? 'if ( material.coat > 0.0 ) clearcoatRadiance += getIBLRadiance( geometryViewDir, material.coatNormal, material.coatRoughness );' : ''}
    radiance = nhLocalProbe( radiance, geometryNormal, material.roughness );
    ${o.coat ? 'if ( material.coat > 0.0 ) clearcoatRadiance = nhLocalProbe( clearcoatRadiance, material.coatNormal, material.coatRoughness );' : ''}`}
#endif

${POTATO ? '' : /* glsl */`
// (round 19) the extra lights of the night (render/xlights.js): neon signs, cars' headlights; a fixed list, as many in
// use as the level allows (a uniform): the loop ends at the first unused one
for ( int nhI = 0; nhI < ${XLIGHTS_MAX}; nhI ++ ) {
    if ( float( nhI ) >= nhLook.y ) break;
    vec4 nhP = nhXL[ nhI * 3 ], nhC = nhXL[ nhI * 3 + 1 ], nhD = nhXL[ nhI * 3 + 2 ];
    vec3 nhL = nhP.xyz - geometryPosition;
    float nhDist = length( nhL );
    if ( nhDist >= nhP.w ) continue;
    IncidentLight nhIL;
    nhIL.direction = nhL / max( nhDist, 1e-4 );
    float nhR = nhDist / nhP.w, nhR2 = nhR * nhR;
    // (round 23: a city's screen, cone -3, is a board metres across, not a point: its light falls off far more slowly, so the
    // road and the pavement in front of it take its colour and not only a car's shiny paint)
    float nhAtt = ( 1.0 - nhR2 * nhR2 ) * ( 1.0 - nhR2 * nhR2 ) / ( nhDist * nhDist * ( nhC.w < -2.5 ? 0.04 : 1.0 ) + 1.0 );
    if ( nhC.w > -1.5 ) nhAtt *= smoothstep( nhC.w, nhD.w, dot( -nhIL.direction, nhD.xyz ) );
    nhIL.color = nhC.rgb * nhAtt;
    nhIL.visible = true;
    if ( nhAtt > 0.0 ) RE_Direct_NH( nhIL, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
}
// (round 19) how much of a mirror this pixel is (screen-space reflections, render/ssr.js): its reflectance at this angle,
// faded out for rough surfaces; where the wet-road mirror already shows the scene it is left to the mirror
{
    float nhNoV = saturate( dot( geometryNormal, geometryViewDir ) );
    float nhF0 = max( max( material.specularColor.r, material.specularColor.g ), material.specularColor.b );
    float nhF = nhF_Schlick1( nhF0, nhNoV );
    float nhRr = material.roughness;
    ${o.coat ? `if ( material.coat > 0.0 ) { float nhFc = material.coat * nhF_Schlick1( material.coatF0, saturate( dot( material.coatNormal, geometryViewDir ) ) ); if ( nhFc > nhF * ( 1.0 - smoothstep( 0.1, 0.5, nhRr ) ) ) { nhF = nhFc; nhRr = material.coatRoughness; } }` : ''}
    nhSsrRough = nhRr;
    nhSsrMask = nhF * ( 1.0 - smoothstep( 0.18, 0.6, nhRr ) );
}`}
${o.planar ? /* glsl */`
if ( nhPlanar > 0.0 && nhPlanarK.y > 0.0 ) {
    // the scene mirrored in the road plane, read where this point sees it; the surface's
    // normal pushes the lookup about (ripples), roughness reads a blurrier level
    vec3 nw = inverseTransformDirection( ${o.coat ? 'mix( geometryNormal, material.coatNormal, material.coat )' : 'geometryNormal'}, viewMatrix );
    vec4 pc = nhPlanarMatrix * vec4( ${o.planar}.x + nw.x * 0.45, nhPlanarK.x, ${o.planar}.z + nw.z * 0.45, 1.0 );
    vec2 puv = pc.xy / max( pc.w, 1e-4 );
    float rr = ${o.coat ? 'mix( material.roughness, material.coatRoughness, material.coat )' : 'material.roughness'};
    vec3 mirror = textureLod( nhPlanarMap, clamp( puv, 0.002, 0.998 ), rr * nhPlanarK.z ).rgb;
    // not at the picture's edge, not on ground that is not at the plane's height, not at steep looks down
    vec2 e = smoothstep( 0.0, 0.06, puv ) * smoothstep( 0.0, 0.06, 1.0 - puv );
    float k = nhPlanar * nhPlanarK.y * e.x * e.y * step( 0.0, pc.w ) * ( 1.0 - smoothstep( 0.25, 0.9, abs( ${o.planar}.y - nhPlanarK.x ) ) );
    ${o.coat ? 'clearcoatRadiance = mix( clearcoatRadiance, mirror, k * step( 0.001, material.coat ) ); radiance = mix( radiance, mirror, k * ( 1.0 - 0.5 * material.coat ) );' : 'radiance = mix( radiance, mirror, k );'}
    ${POTATO ? '' : 'nhSsrMask *= 1.0 - k;'}
}` : ''}
`;

// A string for customProgramCacheKey: two materials with different options are different programs.
export function pbrKey(o = {}) { return `|nh${o.coat ? 'c' : ''}${o.flake ? 'f' : ''}${o.wet ? 'w' : ''}${o.planar ? `p${o.planar}` : ''}`; }

// Puts the chunk into a shader that three.js built for a MeshStandardMaterial. Call it
// last in onBeforeCompile. Returns false (and changes nothing) if the shader is not
// laid out as expected, so a material keeps three.js's lighting rather than breaking.
export function adoptPbr(sh, o = {}) {
    const f = sh.fragmentShader;
    const need = ['#include <lights_physical_pars_fragment>', '#include <lights_physical_fragment>', '#include <lights_fragment_maps>'];
    if (!need.every((n) => f.includes(n))) { console.warn('render/pbr.glsl.js: not a standard material shader, three.js lighting kept'); return false; }
    sh.fragmentShader = f
        .replace(need[0], pars(o))
        .replace(need[1], setup(o))
        .replace(need[2], maps(o));
    // (round 19) the mirror mask into the scene target's alpha (render/ssr.js): opaque pixels only, never where the alpha
    // is coverage (leaves and fences with multisampling) or where a bake reads the alpha back (world/bakelight.js)
    if (!POTATO && sh.fragmentShader.includes('#include <dithering_fragment>')) {
        sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
#if defined( OPAQUE ) && !defined( ALPHA_TO_COVERAGE ) && !defined( NH_BAKE )
    gl_FragColor.a = 1.0 - 0.5 * ( floor( saturate( nhSsrMask ) * 15.0 + 0.5 ) + 0.05 + 0.85 * saturate( nhSsrRough ) ) / 16.0;
#endif`);
    }
    sh.uniforms.nhLook = PBR_UNIFORMS.nhLook;
    if (!POTATO) for (const k of ['nhXL', 'nhProbeMap', 'nhProbeK', 'nhProbeC', 'nhProbeMin', 'nhProbeMax']) sh.uniforms[k] = PBR_UNIFORMS[k];
    if (o.wet) sh.uniforms.nhWeather = PBR_UNIFORMS.nhWeather;
    if (o.planar) { sh.uniforms.nhPlanarMap = PBR_UNIFORMS.nhPlanarMap; sh.uniforms.nhPlanarMatrix = PBR_UNIFORMS.nhPlanarMatrix; sh.uniforms.nhPlanarK = PBR_UNIFORMS.nhPlanarK; }
    return true;
}

// (round 15) The Mini edition (POTATO): three.js's own physical lighting made cheaper too, for the
// standard materials that keep it (props, terrain, kit pieces): the same Blinn-Phong highlight in
// place of the GGX lobe, and the environment map read once (its average light) instead of twice.
if (POTATO) {
    const C = THREE.ShaderChunk;
    const lp = C.lights_physical_pars_fragment, call = 'BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material )';
    if (lp.includes(call) && lp.includes('void RE_Direct_Physical')) {
        C.lights_physical_pars_fragment = lp
            .replace('void RE_Direct_Physical', `${NH_BRDF_GLSL}
vec3 nhSpecularCheapStd(vec3 N, vec3 V, vec3 L, vec3 f0, float roughness) {
    vec3 H = normalize(L + V);
    float a2 = max(roughness * roughness * roughness * roughness, 0.0016);
    float n = 2.0 / a2 - 2.0;
    return nhF_Schlick(f0, 1.0, clamp(dot(V, H), 0.0, 1.0)) * (0.31830988618 * (n * 0.5 + 1.0) * pow(clamp(dot(N, H), 0.0, 1.0), n) * 0.25);
}
void RE_Direct_Physical`)
            .replace(call, 'nhSpecularCheapStd( geometryNormal, geometryViewDir, directLight.direction, material.specularColor, material.roughness )');
    }
    const lm = C.lights_fragment_maps, ibl = 'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );';
    if (lm.includes(ibl)) C.lights_fragment_maps = lm.replace(ibl, 'radiance += iblIrradiance * RECIPROCAL_PI;');
}

// (r15 polish, every edition) A light that gives nothing at this pixel is not shaded. The game keeps a fixed set of
// lights so that no shader is ever rebuilt in play (four street-lamp lights, the police light bar, the player's two
// headlights, the cascade carriers): by day, and away from a lamp at night, most of them give nothing, yet each one
// still ran the whole lighting model for every pixel of every lit material, seven times over by day. Now the
// lighting model runs only where the light's colour at that pixel (its colour x intensity x falloff) is above zero:
// a branch on a uniform for a light that is off, which a graphics chip skips for all pixels together.
{
    const C = THREE.ShaderChunk, call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
    if (C.lights_fragment_begin.includes(call)) C.lights_fragment_begin = C.lights_fragment_begin.split(call).join(`if ( directLight.color.r + directLight.color.g + directLight.color.b > 0.0 ) ${call}`);
}
