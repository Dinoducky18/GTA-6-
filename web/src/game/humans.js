// People as skinned human meshes. Every person is one of the roster's shapes (humanroster.js):
// the base mesh of the people pack shaped by weighted targets, with clothes, shoes, eyes,
// teeth, brows and lashes hung on it. All of that is worked out once, while the game
// loads, and kept in textures: a row of vertex positions and normals per shape for every
// piece of geometry. To draw a person is then one instance of each piece he is made of,
// which reads its shape's row and the person's bones (a row of a second texture) in the
// vertex shader. So the number of draw calls is the number of different pieces in view,
// not the number of people, and nothing is created when someone appears.
//
// Three levels of detail, chosen by distance every frame (LOD in this file):
//   0  the nearest few: the full mesh (27,000 triangles), real clothes, eyes, teeth,
//      expressions, fingers that move, strand hair (hair.js)
//   1  the base mesh's 1,600-polygon stand-in with simplified clothes, eyes and brows
//   2  a 741-polygon stand-in with its clothes painted on, no face parts
//
// Lighting: the materials are MeshStandardMaterial with their inputs (albedo, roughness,
// normal) set in marked blocks; the only lighting of their own is the block marked
// PEOPLE-LIGHT-EXTRA (soft terminator, light through ears, the wet highlight of an eye).

import * as THREE from 'three';
import { morph, macroTargets, detailTargets, jointOf, fit, normalsOf } from './humanpack.js';
import { hairCap } from './hair.js';
import { propMesh } from './props.js';
import { applyDetail, farCoverage } from './peoplemodels.js';
import { lodK, lodCamera } from '../world/lod.js';
import { FACE_AXES, FACE_AXIS_AMP } from './facedesc.js';
import { PeopleHD } from './peoplehd.js';

const W = 1024, NB = 64;               // shape texture width; bone slots per person
export const MAXFIG = 256;             // people drawn at once
export const EXPR_N = 8;               // jaw, smile, brow up, brow down, blink, squint, wide, purse
export const FACE_VAR_N = FACE_AXES.length;      // (round 22) the directions an ordinary person's face is moved in near the camera (facedesc.js)
export const INK_LAYERS = 4;           // one layer of ink (tattoos, gloves) for each character who can be played
const EXPR_MIX = [
    [['mouth-open', 1]],
    [['mouth-corner-puller', 1], ['mouth-upward-retraction', 0.25]],
    [['eyebrows-left-up', 1], ['eyebrows-right-up', 1], ['eyebrows-left-extern-up', 0.3], ['eyebrows-right-extern-up', 0.3]],
    [['eyebrows-left-down', 1], ['eyebrows-right-down', 1], ['nose-compression', 0.35]],
    [['eye-left-closure', 1], ['eye-right-closure', 1]],
    [['eye-left-slit', 0.8], ['eye-right-slit', 0.8], ['mouth-retraction', 0.5], ['nose-left-elevation', 0.7], ['nose-right-elevation', 0.7]],
    [['eye-left-opened-up', 1], ['eye-right-opened-up', 1], ['eyebrows-left-inner-up', 1], ['eyebrows-right-inner-up', 1], ['mouth-part-later', 0.4]],
    [['mouth-pursing', 0.8], ['mouth-protusion', 0.5]],
];
// how many people get which level, and to what distance, by quality
export const LOD = {
    verylow: { n0: 0, d0: 0, n1: 2, d1: 8, skin: 512, cloth: 512, strands: 0, strandN: 0 },      // (Very low: the painted level for two at most, blocks beyond)
    low: { n0: 1, d0: 5, n1: 4, d1: 12, skin: 512, cloth: 512, strands: 1, strandN: 0 },      // (Low: no strands, but the nearest head's cards are simulated: its hair hangs and swings)
    medium: { n0: 2, d0: 7, n1: 10, d1: 18, skin: 1024, cloth: 512, strands: 1, strandN: 2500 },
    high: { n0: 4, d0: 9, n1: 20, d1: 28, skin: 1024, cloth: 1024, strands: 2, strandN: 5000 },
    ultra: { n0: 6, d0: 11, n1: 30, d1: 36, skin: 1024, cloth: 1024, strands: 4, strandN: 5000 },
};
// what an outfit covers (for the painted level): sleeve and leg as a fraction of the limb
export const OUTFIT = {
    male_casualsuit01: { sleeve: 0.97, leg: 0.97, top: 0x2c3a5c, bottom: 0x3c5a80 },
    male_casualsuit02: { sleeve: 0.97, leg: 0.97, top: 0x2f62a8, bottom: 0x3c5a80 },
    male_casualsuit03: { sleeve: 0.97, leg: 0.97, top: 0x6a3040, bottom: 0x3c5a80 },
    male_casualsuit04: { sleeve: 0.3, leg: 0.97, top: 0x2f62a8, bottom: 0x3c5a80 },
    male_casualsuit05: { sleeve: 0.97, leg: 0.97, top: 0x3c4038, bottom: 0x3c5a80 },
    male_casualsuit06: { sleeve: 0.3, leg: 0.97, top: 0xe6e6e2, bottom: 0x3c5a80 },
    male_elegantsuit01: { sleeve: 0.97, leg: 0.97, top: 0x26282c, bottom: 0x26282c, formal: true },
    male_worksuit01: { sleeve: 0.3, leg: 0.97, top: 0x4878c0, bottom: 0x4878c0 },
    female_casualsuit01: { sleeve: 0.3, leg: 0.97, top: 0x2f62a8, bottom: 0x3c5a80 },
    female_casualsuit02: { sleeve: 0.3, leg: 0.3, top: 0x2f62a8, bottom: 0x4a62a0 },
    female_elegantsuit01: { sleeve: 0.97, leg: 0.5, top: 0x5a2c3c, bottom: 0x4a5048, skirt: true },
    female_sportsuit01: { sleeve: 0.12, leg: 0.97, top: 0x2f62a8, bottom: 0x2a2a2c },
    // round 10 (outfits_r10.glb): the far level paints these colours where they reach
    r10_beach_m: { sleeve: 0.05, leg: 0.42, top: 0xe8e4dc, bottom: 0x1f6aa0 },
    r10_swim_m: { sleeve: 0, leg: 0.2, top: null, bottom: 0x16324e, bare: true },
    r10_bikini_f: { sleeve: 0, leg: 0.04, top: 0xc83a5a, bottom: 0xc83a5a },      // (not bare: 'bare' drops a top's cloth)
    r10_tourist: { sleeve: 0.33, leg: 0.5, top: 0x2aa6b8, bottom: 0xb8a27a },
    r10_hivis: { sleeve: 0.32, leg: 0.97, top: 0xd8e020, bottom: 0x3a3e46 },
    r10_police: { sleeve: 0.34, leg: 0.97, top: 0x2a3c64, bottom: 0x1a2238 },
    r10_paramedic: { sleeve: 0.3, leg: 0.97, top: 0x1f4a7a, bottom: 0x22283a },
    r10_street: { sleeve: 0.45, leg: 0.97, top: 0xeeeeea, bottom: 0x3a5a8a },
    r10_track: { sleeve: 0.97, leg: 0.97, top: 0x1a1a20, bottom: 0x1a1a20 },
    r10_club_f: { sleeve: 0.05, leg: 0.14, top: 0xc8c8d8, bottom: 0x141416 },
    r10_club_m: { sleeve: 0.3, leg: 0.97, top: 0x5a1a2a, bottom: 0x16161a },
};
// (round 25) the fabric of each outfit's top and bottom: an index into web/tools/people_hd.py FABRICS (plain 0, twill 1,
// jersey 2, pique 3, rib 4, herringbone 5, satin 6, canvas 7, leather 8, suede 9, terry 10, ripstop 11, corduroy 12, linen 13,
// felt 14, mesh 15); the close-up weave of the cloth is that tile of the People HD fabric layer
export const FABRIC = {
    male_casualsuit01: [0, 1], male_casualsuit02: [0, 1], male_casualsuit03: [3, 1], male_casualsuit04: [2, 1], male_casualsuit05: [4, 12], male_casualsuit06: [2, 1],
    male_elegantsuit01: [5, 5], male_worksuit01: [7, 7], female_casualsuit01: [2, 1], female_casualsuit02: [2, 1], female_elegantsuit01: [6, 13], female_sportsuit01: [15, 11],
    r10_beach_m: [13, 11], r10_swim_m: [2, 11], r10_bikini_f: [2, 2], r10_tourist: [13, 7], r10_hivis: [11, 7], r10_police: [0, 1], r10_paramedic: [11, 11],
    r10_street: [2, 1], r10_track: [11, 11], r10_club_f: [6, 6], r10_club_m: [0, 5],
};
const FAB_SHOES = 8, FAB_HAT = 14;
// (round 10) what a new outfit is worn as when the build has no outfits_r10.glb in its people pack
export const R10_FALLBACK = { r10_beach_m: 'male_casualsuit06', r10_swim_m: 'male_casualsuit06', r10_bikini_f: 'female_casualsuit02', r10_tourist: 'male_casualsuit04', r10_hivis: 'male_worksuit01', r10_police: 'male_casualsuit01',
    r10_paramedic: 'male_casualsuit06', r10_street: 'male_casualsuit02', r10_track: 'male_casualsuit05', r10_club_f: 'female_casualsuit02', r10_club_m: 'male_casualsuit03' };

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _c = new THREE.Color();
const DOWN = new THREE.Vector3(0, -1, 0), _box = new THREE.Box2(), _at = new THREE.Vector2();
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
// (round 22) How far along each of the face's directions (facedesc.js FACE_AXES) a person with this number is: the same
// arithmetic as the vertex shader's (VERT_BODY), for the tests and for anything that wants to know. A number below 1:
// nobody's (the face as built).
export function faceVarWeights(seed, out = []) {
    for (let k = 0; k < FACE_AXES.length; k++) {
        if (!(seed >= 1)) { out[k] = 0; continue; }
        const x = Math.sin((seed % 1) * 91.7 + k * 12.9898 + 0.37) * 43758.5453;
        out[k] = ((x - Math.floor(x)) * 2 - 1) * FACE_AXIS_AMP;
    }
    return out;
}
const sstep = (a, b, v) => { const t = c01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ shaders
const VERT_DECL = /* glsl */`
uniform highp sampler2D uShape; uniform highp sampler2D uBones; uniform highp sampler2D uExpr; uniform float uExprRows;
attribute vec4 aSkinI; attribute vec4 aSkinW; attribute vec4 aMask; attribute vec4 aMask2;
#ifdef H_FACE
attribute vec4 aFace;
#endif
attribute vec4 aI0; attribute vec4 aI1; attribute vec4 aC0; attribute vec4 aC1; attribute vec4 aE0; attribute vec4 aE1; attribute vec4 aP;
varying vec4 vHu; varying vec4 vMask; varying vec4 vMask2; varying vec4 vI1; varying vec4 vC0; varying vec4 vC1; varying vec4 vE0; varying vec4 vE1; varying vec4 vP;
mat4 hBone(float b, int row) {
    int x = int(b + 0.5) * 3;
    vec4 r0 = texelFetch(uBones, ivec2(x, row), 0), r1 = texelFetch(uBones, ivec2(x + 1, row), 0), r2 = texelFetch(uBones, ivec2(x + 2, row), 0);
    return mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
}`;
// hPos and hNrm: the vertex in the world, from its shape row and its person's bones
const VERT_BODY = /* glsl */`
    int hVid = gl_VertexID; ivec2 hAt = ivec2(hVid & ${W - 1}, int(aI0.x + 0.5) + (hVid >> 10));
    vec4 hSh = texelFetch(uShape, hAt, 0);
    vec3 hPos = hSh.xyz;
    float hPk = hSh.w, hHide = floor(hPk / 4194304.0); hPk -= hHide * 4194304.0;
    float hNb = floor(hPk / 2048.0), hNa = hPk - hNb * 2048.0;
    vec3 hNrm = vec3(vec2(hNa, hNb) / 2047.0 * 2.0 - 1.0, 0.0); hNrm.z = 1.0 - abs(hNrm.x) - abs(hNrm.y);
    float hT = max(-hNrm.z, 0.0); hNrm.x += hNrm.x >= 0.0 ? -hT : hT; hNrm.y += hNrm.y >= 0.0 ? -hT : hT; hNrm = normalize(hNrm);
    #ifdef H_EXPR
    if (aMask2.w > 0.5) {
        int er = int(uExprRows + 0.5);
        hPos += aI1.w * (aE0.x * texelFetch(uExpr, ivec2(hAt.x, (hVid >> 10)), 0).xyz + aE0.y * texelFetch(uExpr, ivec2(hAt.x, (hVid >> 10) + er), 0).xyz
            + aE0.z * texelFetch(uExpr, ivec2(hAt.x, (hVid >> 10) + er * 2), 0).xyz + aE0.w * texelFetch(uExpr, ivec2(hAt.x, (hVid >> 10) + er * 3), 0).xyz
            + aE1.x * texelFetch(uExpr, ivec2(hAt.x, (hVid >> 10) + er * 4), 0).xyz + aE1.y * texelFetch(uExpr, ivec2(hAt.x, (hVid >> 10) + er * 5), 0).xyz
            + aE1.z * texelFetch(uExpr, ivec2(hAt.x, (hVid >> 10) + er * 6), 0).xyz + aE1.w * texelFetch(uExpr, ivec2(hAt.x, (hVid >> 10) + er * 7), 0).xyz);
        // (round 22) a face of their own for the ordinary people near the camera: a few directions of shape, each by an
        // amount from the person's own number (1 or more: such a person; the four who are played keep theirs below 1)
        if (aI1.z >= 1.0) {
            float fq = fract(aI1.z);
            for (int k = 0; k < ${FACE_AXES.length}; k++) {
                float fw = fract(sin(fq * 91.7 + float(k) * 12.9898 + 0.37) * 43758.5453) * 2.0 - 1.0;
                hPos += aI1.w * fw * ${FACE_AXIS_AMP.toFixed(2)} * texelFetch(uExpr, ivec2(hAt.x, (hVid >> 10) + er * (${8} + k)), 0).xyz;
            }
        }
    }
    #endif
    #ifdef H_PART
    // face parts: the brows not worn collapse to nothing
    if (aMask.x > 0.55 && abs(aMask.x * 255.0 - 160.0 - aP.y) > 0.5) hPos = vec3(0.0);
    #endif
    int hRow = int(aI0.y + 0.5);
    mat4 hM = aSkinW.x * hBone(aSkinI.x, hRow) + aSkinW.y * hBone(aSkinI.y, hRow) + aSkinW.z * hBone(aSkinI.z, hRow) + aSkinW.w * hBone(aSkinI.w, hRow);
    hPos = (hM * vec4(hPos, 1.0)).xyz; hNrm = normalize(mat3(hM) * hNrm);`;
const VERT_OUT = /* glsl */`
    // (aI0.w: 1 the far level; round 25: minus the pool's layer of a 2048 px skin)
    vHu = vec4(uv, hHide, aI0.w); vMask = aMask; vMask2 = aMask2; vI1 = aI1; vC0 = aC0; vC1 = aC1; vE0 = aE0; vE1 = aE1; vP = aP;
    #ifdef H_FACE
    vE0 = aFace;      // (where on the head, for what is drawn on a face: the expressions' amounts are not read after this stage)
    #endif`;
const FRAG_DECL = /* glsl */`
varying vec4 vHu; varying vec4 vMask; varying vec4 vMask2; varying vec4 vI1; varying vec4 vC0; varying vec4 vC1; varying vec4 vE0; varying vec4 vE1; varying vec4 vP;
#define vHuv vHu.xy
#define vHide vec2(vHu.z, max(vHu.w, 0.0))
#define vHd (-min(vHu.w, 0.0))
// (round 25) People HD (peoplehd.js): layer 0 the skin's fine detail, layer 1 the fabrics, 2.. a skin at 2048 px for the
// nearest (vHd: that layer, 0 none). uHDInfo: x the shared layers are there, y they are the large size, z the fabrics are there.
// uDith: a different offset every frame for cut-out edges (hair, brows, lashes) while the picture is rebuilt from several
// frames (temporal anti-aliasing): their edges then average out like coverage, z 1 when that is on
uniform highp sampler2DArray uHD; uniform vec4 uHDInfo; uniform vec3 uDith;
float hDetK = 0.0, hCav = 1.0, hThinT = 0.0, hSheen = 0.0; vec3 hDetN = vec3(0.0, 0.0, 1.0);
float hDither() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy + uDith.xy, vec2(0.06711056, 0.00583715)))); }
float hHdK() { return smoothstep(11.0, 7.5, length(vViewPosition)); }
vec3 hSrgb(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
// the directions of the texture on the surface, from how its coordinates change across the pixel (no tangents stored)
mat3 hTBN(vec3 N, vec3 p, vec2 uv) {
    vec3 dp1 = dFdx(p), dp2 = dFdy(p); vec2 du1 = dFdx(uv), du2 = dFdy(uv);
    vec3 d2p = cross(dp2, N), d1p = cross(N, dp1);
    vec3 T = d2p * du1.x + d1p * du2.x, B = d2p * du1.y + d1p * du2.y;
    float im = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
    return mat3(T * im, B * im, N);
}
uniform highp sampler2DArray uTexArr; uniform highp sampler2DArray uInk; uniform sampler2D uFar; uniform float uTime;
float hH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hN2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hH(i), hH(i + vec2(1.0, 0.0)), f.x), mix(hH(i + vec2(0.0, 1.0)), hH(i + vec2(1.0, 1.0)), f.x), f.y); }
// cells: x distance to the nearest cell point, y that cell's random number
vec2 hCell(vec2 p) { vec2 i = floor(p), f = fract(p); float d = 9.0, id = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); float r = hH(i + g); vec2 o = g + vec2(r, fract(r * 57.3)) - f; float l = dot(o, o); if (l < d) { d = l; id = r; } } return vec2(sqrt(d), id); }
vec3 hBump(vec3 N, vec3 vp, float h, float k) { vec3 dx = dFdx(vp), dy = dFdy(vp); float hx = dFdx(h), hy = dFdy(h); vec3 r1 = cross(dy, N), r2 = cross(N, dx); float det = dot(dx, r1); vec3 g = sign(det) * (hx * r1 + hy * r2); return normalize(abs(det) * N - k * g); }
// 1 while a pattern of that many cells to the texture's width is several pixels a cell, 0 when it would only shimmer
float hFade(float cells) { return smoothstep(1.6, 4.5, 1.0 / (cells * max(length(fwidth(vHuv)), 1e-7))); }
uniform vec4 uFaceLm;      // (round 22) the head's landmarks in its own measure: x the eyes' distance from the middle, y their height, z the mouth's height, w the nose's foot
float hHeight = 0.0, hBumpK = 0.0, hRough = 0.6, hSss = 0.0, hThin = 0.0, hWetSpec = 0.0, hInk = 0.0, hCatch = 0.0;
// (round 22) 1 within about 5 m of the camera, 0 beyond about 7: the close-up detail is worked out only there
float hNearK() { return smoothstep(7.0, 5.0, length(vViewPosition)); }
float hSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }`;

// --- skin: the body at every level
const SKIN_ALBEDO = /* glsl */`
    // PEOPLE-INPUT albedo
    if (vHide.x > 0.02) discard;
    vec4 skT = texture(uTexArr, vec3(vHuv, vI1.y));
    // (round 25) the nearest few: their skin at 2048 px from the pool (alpha: how thin the flesh is there, 0.5 .. 1)
    if (vHd > 1.5) { vec4 hc = texture(uHD, vec3(vHuv, vHd)); skT.rgb = hSrgb(hc.rgb); hThinT = clamp(hc.a * 2.0 - 1.0, 0.0, 1.0); }
    vec3 sk = skT.rgb * vC0.rgb;
    float wet = vI1.x, seed = vI1.z;
    // (round 25) the skin's fine detail near the camera: tilt, roughness and cavity from the People HD layer
    float hdk = uHDInfo.x > 0.5 ? hHdK() : 0.0, hRT = 0.5;
    if (hdk > 0.0) {
        vec4 dt = texture(uHD, vec3(vHuv, 0.0));
        hDetN = vec3(dt.xy * 2.0 - 1.0, 0.0); hDetN.z = sqrt(max(0.0, 1.0 - dot(hDetN.xy, hDetN.xy)));
        hDetK = hdk * 0.6; hRT = dt.b; hCav = mix(1.0, dt.a, hdk);
        sk *= mix(1.0, 0.8 + 0.2 * dt.a, hdk);
    }
    float armT = vMask.x, legT = vMask.y, headT = vMask.z, thin = vMask.w, torsoT = vMask2.x, scalp = vMask2.y, beard = vMask2.z;
    // colour variation: blotches, redness where the skin is thin, freckles and moles by the person's number
    float blot = hN2(vHuv * 9.0 + seed * 7.0);
    sk *= 0.94 + 0.12 * blot;
    sk = mix(sk, sk * vec3(1.12, 0.84, 0.8), clamp(thin * 0.75 + (blot - 0.55) * 0.5, 0.0, 0.6) * step(0.4, headT + thin));
    vec2 fr = hCell(vHuv * 260.0 + seed * 31.0);
    float freckle = smoothstep(0.34, 0.12, fr.x) * step(1.0 - vP.z * (1.0 - vHide.y), fr.y) * step(0.5, headT) * hFade(260.0);
    sk = mix(sk, sk * vec3(0.7, 0.52, 0.42), freckle * 0.55);
    vec2 mo = hCell(vHuv * 34.0 + seed * 13.0);
    sk = mix(sk, sk * vec3(0.34, 0.24, 0.2), smoothstep(0.09, 0.05, mo.x) * step(0.93, mo.y));
    // stubble and the cap of hair on the scalp
    vec3 hairC = vC1.rgb;
    float dotF = hFade(1100.0), dots = mix(0.4, smoothstep(0.42, 0.18, hCell(vHuv * 1100.0).x), dotF);
    float stub = beard * vC1.a;
    sk = mix(sk, mix(sk * 0.72, hairC, 0.45), stub * (0.3 + 0.55 * dots));
    float capT = fract(vP.w), capA = 0.93 - 0.55 * floor(vP.w + 0.001);      // (whole part: a faint shadow instead of a full head of hair)
    float cap = smoothstep(capT - 0.03, capT + 0.05, scalp + (hN2(vHuv * 150.0) - 0.5) * 0.05) * step(capT, 0.99) * step(0.01, capT);
    sk = mix(sk, hairC * (0.55 + 0.5 * mix(0.5, hN2(vHuv * vec2(900.0, 120.0)), hFade(600.0))), cap * capA);
    cap *= capA;
    // pores (cells), fine wrinkles (stretched noise, more with age)
    float age = vC0.a;
    float poreF = hFade(1400.0) * (1.0 - hDetK * (uHDInfo.y > 0.5 ? 1.0 : 0.45));      // (round 25: the texture's pores take over)
    if (poreF > 0.0) {
        vec2 pc = hCell(vHuv * 1400.0);
        hHeight = (smoothstep(0.0, 0.5, pc.x) * 0.7 + hN2(vHuv * vec2(1900.0, 420.0) + pc.y) * (0.3 + age * 1.2)) * poreF;
        sk *= 1.0 - 0.07 * poreF * smoothstep(0.3, 0.0, pc.x);
    }
    hBumpK = 0.00016 * (1.0 - cap);
    // (round 22) hands close up: the fine creases over knuckles and between them (the skin of a hand is never smooth)
    if (armT > 0.985) { float hn = hNearK(); if (hn > 0.0) { vec2 kc = hCell(vHuv * vec2(520.0, 300.0)); float kl = smoothstep(0.12, 0.0, abs(kc.x - 0.45)); hHeight += kl * 0.5 * hn * hFade(520.0); sk *= 1.0 - 0.02 * kl * hn * hFade(520.0); } }
    // oil on forehead and nose, sweat as a sheen and as beads that creep down
    hRough = mix(mix(0.52 - 0.1 * step(0.5, headT), hRT, hDetK), 0.72, cap);
    hDetK *= 1.0 - cap;
    float bead = 0.0;
    if (wet > 0.02) {
        float zone = clamp(0.35 + step(0.5, headT) * 0.65 + torsoT * 0.3, 0.0, 1.0);
        vec2 g = vHuv * vec2(210.0, 150.0); vec2 ci = floor(g); float r = hH(ci);
        g.y += uTime * (0.05 + r * 0.22) * step(0.6, r); g.x += (r - 0.5) * 0.6;
        vec2 f = fract(g) - 0.5; r = hH(floor(g) + 3.7);
        bead = smoothstep(0.3, 0.12, length(f * vec2(1.0, 0.7))) * step(1.0 - wet * zone * 0.5, r) * hFade(210.0) * (1.0 - cap);
        hHeight += bead * 6.0;
        sk *= 1.0 - wet * 0.07;
        hRough = mix(hRough, 0.2, wet * zone * 0.85);
        hRough = mix(hRough, 0.04, bead);
        hWetSpec = bead;
    }
    // a scar (a pale, slightly sunk line on the jaw or cheek) and a tattoo (ink in a band round the forearm), for those who have them
    if (vHide.y < 0.5) {
        float scarK = floor(vP.x + 0.001), faceLines = (vP.x - scarK) / 0.98;
        #ifdef H_FACE
        // (round 22) what is drawn on a face, near the camera only: the lines age leaves (across the forehead, between
        // the brows, at the corners of the eyes, under them, from the nose to the corners of the mouth), and a scar
        // where the person's description puts it. vE0: across the head (-1 .. 1 after scaling), up it (0 chin .. 1 top),
        // front to back (1 front), and how much this is the head at all.
        float fNear = hNearK() * vE0.w * step(0.52, vE0.z);
        if (fNear > 0.0 && (faceLines > 0.01 || scarK > 1.5)) {
            vec2 fp = vec2(vE0.x * 2.0 - 1.0, vE0.y), fa = vec2(abs(fp.x), fp.y);
            float eyeU = uFaceLm.x, eyeV = uFaceLm.y, mouV = uFaceLm.z, nosV = uFaceLm.w, fl = 0.0;
            if (faceLines > 0.01) {
                // the forehead: three or four long furrows, wavering
                float fh = smoothstep(eyeV + 0.11, eyeV + 0.15, fp.y) * smoothstep(eyeV + 0.36, eyeV + 0.3, fp.y) * smoothstep(0.62, 0.4, fa.x);
                fl += fh * smoothstep(0.55, 1.0, sin((fp.y + 0.01 * sin(fp.x * 7.0 + seed * 20.0) + 0.004 * sin(fp.x * 31.0)) * 96.0 + seed * 6.0)) * 0.6 * (0.6 + 0.4 * hN2(fp * vec2(9.0, 60.0) + seed));
                // between the brows: two short upright lines
                fl += smoothstep(0.012, 0.004, abs(fa.x - 0.055 - 0.02 * (fp.y - eyeV))) * smoothstep(eyeV + 0.04, eyeV + 0.07, fp.y) * smoothstep(eyeV + 0.17, eyeV + 0.13, fp.y) * 0.8;
                // crow's feet: a fan of fine lines out from the outer corner of each eye
                vec2 ce = fa - vec2(eyeU + 0.115, eyeV + 0.005); float cr = length(ce), ca = atan(ce.y, ce.x);
                fl += smoothstep(0.02, 0.035, cr) * smoothstep(0.15, 0.08, cr) * step(0.0, ce.x) * smoothstep(0.75, 0.95, sin(ca * 9.0 + 1.2)) * smoothstep(1.0, 0.6, abs(ca)) * 0.9;
                // under the eyes: a soft crease
                vec2 ue = fa - vec2(eyeU, eyeV - 0.035); float ur = length(ue * vec2(1.0, 2.6));
                fl += smoothstep(0.016, 0.004, abs(ur - 0.105)) * step(ue.y, -0.012) * 0.55;
                // from the wings of the nose to the corners of the mouth, and a little below
                float nl = hSeg(fa, vec2(0.17, nosV + 0.015), vec2(0.3, mouV + 0.02));
                fl += smoothstep(0.02, 0.005, nl) * 0.85 + smoothstep(0.014, 0.004, hSeg(fa, vec2(0.3, mouV - 0.01), vec2(0.33, mouV - 0.1))) * 0.5 * smoothstep(0.4, 0.8, faceLines);
                fl *= min(1.0, faceLines * 1.25);
            }
            sk = mix(sk, sk * vec3(0.74, 0.62, 0.58), clamp(fl, 0.0, 1.0) * 0.4 * fNear); hHeight -= fl * 5.0 * fNear;
            if (scarK > 1.5) {
                // a scar of its own place: through one eyebrow, down a cheek, on the chin, through the lip
                float sd = fract(seed) > 0.5 ? 1.0 : -1.0; vec2 sp = vec2(fp.x * sd, fp.y); float d = 1.0, w = 0.008;
                if (scarK < 2.5) d = hSeg(sp, vec2(eyeU - 0.07, eyeV + 0.04), vec2(eyeU + 0.03, eyeV + 0.2));
                else if (scarK < 3.5) { d = hSeg(sp, vec2(eyeU + 0.02, eyeV - 0.13), vec2(eyeU + 0.16, mouV + 0.03)); w = 0.01; }
                else if (scarK < 4.5) d = hSeg(sp, vec2(0.05, mouV - 0.15), vec2(0.17, mouV - 0.21));
                else d = hSeg(sp, vec2(0.1, mouV + 0.085), vec2(0.13, mouV - 0.03));
                float sl2 = smoothstep(w, w * 0.35, d + 0.003 * sin(fp.y * 240.0)) * fNear;
                sk = mix(sk, sk * vec3(1.2, 1.02, 1.0) + 0.05, sl2 * 0.8); hHeight -= sl2 * 2.5;
            }
        }
        #endif
        if (scarK > 0.5 && scarK < 1.5) {
            float ang = seed * 6.2832; vec2 dr = vec2(cos(ang), sin(ang)), su = vHuv * 55.0 + seed * 17.0;
            float along = dot(su, dr), across = dot(su, vec2(-dr.y, dr.x));
            float line = smoothstep(0.035, 0.0, abs(fract(across) - 0.5)) * smoothstep(0.5, 0.25, abs(fract(along * 0.25) - 0.5)) * step(0.4, beard + (1.0 - step(0.5, headT)) * 0.0) * step(0.86, hH(floor(vec2(across, along * 0.25))));
            sk = mix(sk, sk * vec3(1.18, 1.02, 1.0) + 0.04, line * 0.8); hHeight -= line * 2.0;
        }
        // (vP.y: 1 the band below; from 2 a layer of the ink texture, drawn for the four who
        // can be played: tattoos, and gloves where it is opaque; 16 more: no shirt on)
        if (vP.y > 1.5) {
            vec4 ink = texture(uInk, vec3(vHuv, floor(mod(vP.y, 16.0) - 1.5)));
            hInk = smoothstep(0.93, 1.0, ink.a);
            sk = mix(sk, mix(ink.rgb * (0.4 + 0.9 * dot(sk, vec3(0.3, 0.55, 0.15))) + sk * 0.1, ink.rgb, hInk), ink.a);
        } else
        if (vP.y > 0.5 && armT > 0.56 && armT < 0.84) {
            vec2 tu = vHuv * 420.0;
            float pat = smoothstep(0.25, 0.4, abs(sin(tu.x * 0.9 + sin(tu.y * 0.5) * 2.2) * sin(tu.y * 0.7 + seed * 9.0)));
            float band = smoothstep(0.56, 0.6, armT) * smoothstep(0.84, 0.8, armT);
            sk = mix(sk, sk * vec3(0.3, 0.38, 0.42), pat * band * 0.8);
        }
    }
    hSss = 1.0 - cap; hThin = thin;
    // clothes painted on (the far level), and never bare skin on the trunk at any level
    vec3 paint = sk; float cloth = 0.0;
    float trunk = step(armT, 0.02) * step(legT, 0.02) * step(headT, 0.02);
    if (vHide.y > 0.5) {
        // (where the clothes reach comes from the coverage texture, made from the dense base mesh,
        // so collars, sleeves and hems are smooth curves, not the zigzag of 741 polygons; edges are
        // a pixel soft; a hem or collar is a thin darker line; the cloth is shaded by the folds and
        // shadows baked in Blender, kept in the skin texture's alpha: peoplemodels.js)
        vec4 fm = texture(uFar, vHuv);
        float fA = fm.r, fL = fm.g, fH = fm.b, fT = fm.a;
        float wA = max(fwidth(fA), 0.004), wL = max(fwidth(fL), 0.004), wH = max(fwidth(fH), 0.004), wT = max(fwidth(fT), 0.004);
        float trunkF = step(fA, 0.02) * step(fL, 0.02) * step(fH, 0.02);
        float neck = clamp((vP.y - fH) / wH + 0.5, 0.0, 1.0);
        float sleeve = clamp((vP.x - fA) / wA + 0.5, 0.0, 1.0);
        float trouser = clamp((vP.z - fL) / wL + 0.5, 0.0, 1.0);
        float waist = clamp((fT - 0.36) / wT + 0.5, 0.0, 1.0);
        float top = max(sleeve * step(0.001, fA) * step(fL, 0.001), trunkF * waist) * neck;
        float bot = max(trouser * step(0.001, fL), trunkF * (1.0 - waist));
        float shoe = smoothstep(0.94, 0.96, fL);
        float hem = max(max(step(0.001, fA) * (1.0 - smoothstep(0.0, 1.8, (vP.x - fA) / wA)) * step(vP.x, 0.96), 1.0 - smoothstep(0.0, 1.8, (vP.y - fH) / wH)) * top,
            step(0.001, fL) * (1.0 - smoothstep(0.0, 1.8, (vP.z - fL) / wL)) * step(vP.z, 0.93) * bot);
        float belt = trunkF * (1.0 - smoothstep(0.0, 2.2, abs(fT - 0.36) / wT)) * step(0.5, top + bot) * step(vP.z, 0.93);
        paint = mix(paint, vE0.rgb, top); paint = mix(paint, vE1.rgb, bot * (1.0 - top)); paint = mix(paint, vec3(vE1.a), shoe);
        cloth = max(max(top, bot), shoe);
        paint *= mix(1.0, (0.35 + 0.65 * skT.a) * (1.0 - 0.32 * max(hem, belt)), cloth);
        // eyes and brows as shadows at this distance
        paint = mix(paint, paint * 0.35, vMask2.w * (1.0 - cloth));
    } else {
        cloth = trunk * step(headT, 0.001) * step(torsoT, 0.82) * step(vP.y, 15.5);
        paint = mix(paint, vec3(0.1, 0.1, 0.11), cloth);
        cloth = max(cloth, hInk);
    }
    hRough = mix(hRough, 0.85, cloth); hSss *= 1.0 - cloth; hBumpK *= 1.0 - cloth; hDetK *= 1.0 - cloth;
    diffuseColor.rgb = paint;`;

// --- cloth: outfits, shoes, hats
const CLOTH_ALBEDO = /* glsl */`
    // PEOPLE-INPUT albedo
    vec4 tx = texture(uTexArr, vec3(vHuv, vI1.y));
    vec3 ck = tx.rgb;
    float zone = vMask.x * 255.0;                   // 0 top, 1 bottom, 2 shoes, 3 other
    // (vE1: a sleeve and a leg worn shorter than they were cut, and the top left off; vMask.w is how
    // far along the arm or the leg the cloth is)
    if (zone < 0.5 ? (vE1.z > 0.5 || (vE1.x > 0.0 && vMask.w > vE1.x)) : (zone < 1.5 && vE1.y > 0.0 && vMask.w > vE1.y)) discard;
    vec4 tint = zone < 0.5 ? vC0 : zone < 1.5 ? vC1 : vE0;
    float lum = dot(ck, vec3(0.3, 0.55, 0.15));
    ck = mix(ck, tint.rgb * clamp(lum / max(vMask.y, 0.04), 0.0, 1.9), tint.a);
    // the weave (twill on trousers), and creases that follow the cloth
    float wf = hFade(700.0);
    // (round 25) the fabric itself near the camera (a tile of the People HD fabric layer: weave, knit, leather ...);
    // vE1.w, vP.x, vP.y, vP.z: the fabric of the top, the bottom, the shoes, the rest (+1; 0 none)
    float fab = zone < 0.5 ? vE1.w : zone < 1.5 ? vP.x : zone < 2.5 ? vP.y : vP.z, fk = uHDInfo.z > 0.5 && fab > 0.5 ? hHdK() : 0.0;
    if (fk > 0.0) {
        float fi = fab - 1.0; vec2 tc = vec2(mod(fi, 4.0), 3.0 - floor(fi / 4.0));
        vec2 ft = vHuv * (zone > 1.5 && zone < 2.5 ? 10.0 : 24.0), fu = (fract(ft) * 0.992 + 0.004 + tc) * 0.25;
        vec4 fd = textureGrad(uHD, vec3(fu, 1.0), dFdx(ft) * 0.25, dFdy(ft) * 0.25);
        hDetN = vec3(fd.xy * 2.0 - 1.0, 0.0); hDetN.z = sqrt(max(0.0, 1.0 - dot(hDetN.xy, hDetN.xy)));
        hDetK = fk * 0.8; ck *= mix(1.0, 0.72 + 0.34 * fd.b, fk); hSheen = clamp(fd.a * 2.0 - 1.0, 0.0, 1.0) * fk; hCav = mix(1.0, 0.6 + 0.4 * fd.b, fk);
        wf *= 1.0 - fk;
    }
    vec2 wv = vHuv * 700.0;
    float weave = wf > 0.0 ? (zone > 0.5 ? sin((wv.x + wv.y) * 6.2832) * 0.5 + 0.5 : (sin(wv.x * 6.2832) * sin(wv.y * 6.2832) * 0.5 + 0.5)) * wf : 0.0;
    float crease = hN2(vHuv * vec2(26.0, 9.0) + vI1.z) * hN2(vHuv * vec2(7.0, 31.0));
    hHeight = weave * 0.06 + crease * step(zone, 1.5);
    hBumpK = 0.0022;
    ck *= 0.95 + 0.08 * crease + 0.05 * (weave - 0.5 * wf);
    // soaked with sweat: darker from the chest and armpits outwards
    float soak = max(0.0, vI1.x - 0.3) * step(zone, 0.5);
    ck *= 1.0 - 0.3 * smoothstep(0.75 - soak * 0.7, 0.9 - soak * 0.5, vMask.z + (hN2(vHuv * 40.0) - 0.5) * 0.25) * step(0.02, soak);
    hRough = zone > 1.5 ? 0.48 : 0.86;
    // (round 30) grime (vP.w, 0 .. 1: the player's, game/body.js): blotches of dust and dirt, worse on the trousers and shoes
    if (vP.w > 0.004) {
        float gr = hN2(vHuv * 16.0 + vI1.z * 5.0) * 0.6 + hN2(vHuv * 64.0) * 0.4;
        float dz = clamp(vP.w * (0.4 + 1.1 * gr) * (zone > 0.5 ? 1.3 : 1.0), 0.0, 1.0);
        ck = mix(ck, ck * vec3(0.56, 0.48, 0.38) + vec3(0.03, 0.024, 0.016), dz * 0.85);
        hRough = mix(hRough, 0.95, dz * 0.6);
    }
    // (round 22) close up only (within about 6 m): seams and hems with their stitching, folds where a sleeve or a leg
    // bends, and on shoes the sole, the welt, the creases across the toes and the lines of stitching
    float cNear = hNearK();
    if (cNear > 0.0) {
        float sm = vMask2.x;                        // 1 on the edge of a piece of the pattern (a seam or a hem), falling to 0 a triangle in
        if (zone < 1.5 || zone > 2.5) {
            // (a narrow band just in from the edge: the measure is known at the mesh's points only, so a wide band would show the triangles)
            float ridge = smoothstep(0.78, 0.88, sm) * smoothstep(1.0, 0.95, sm);
            float stitch = smoothstep(0.84, 0.88, sm) * smoothstep(0.95, 0.91, sm) * step(0.42, fract((vHuv.x + vHuv.y * 1.7) * 380.0));
            hHeight += (ridge * 0.6 + stitch * 0.8) * cNear;
            ck *= 1.0 - 0.09 * stitch * cNear;
            if (zone < 1.5) {
                float w = vMask.w, wob = hN2(vHuv * 34.0 + vI1.z) * 3.2;
                float bend = exp(-pow((w - (zone > 0.5 ? 0.47 : 0.5)) / 0.1, 2.0)) + (zone > 0.5 ? exp(-pow((w - 0.9) / 0.06, 2.0)) * 1.2 : exp(-pow((w - 0.06) / 0.07, 2.0)) * 0.7);
                float fold = sin(w * 46.0 + wob) * step(0.02, w);      // (broad: the measure along a limb is known at the mesh's points only)
                hHeight += fold * bend * 0.55 * cNear;
                ck *= 1.0 + 0.04 * fold * bend * cNear;
            }
        } else if (zone > 1.5) {
            float al = vMask.w, up = vMask2.y;      // heel 0 .. toe 1; the ground 0 .. the top of the shoe 1
            float sole = smoothstep(0.2, 0.15, up), upper = 1.0 - sole;
            // the sole: darker, duller, ribbed along its side; the welt above it, stitched
            ck = mix(ck, ck * 0.78, sole * 0.6 * cNear); hRough = mix(hRough, 0.82, sole * cNear);
            hHeight += sole * (sin(al * 70.0) * 0.5 + 0.5) * 0.9 * cNear;
            float welt = smoothstep(0.035, 0.012, abs(up - 0.215)) * step(0.45, fract(al * 38.0 + vHuv.x * 60.0));
            // the upper: creases where the toes bend, a toe cap and a heel counter with their stitching, the grain of the leather
            float flex = exp(-pow((al - 0.64) / 0.075, 2.0)) * upper * smoothstep(0.24, 0.42, up);
            float capL = smoothstep(0.014, 0.005, abs(al - 0.8 - 0.06 * up)) + smoothstep(0.014, 0.005, abs(al - 0.17 + 0.03 * up));
            float capS = capL * upper * step(0.4, fract(up * 22.0 + vHuv.y * 90.0));
            vec2 gc = hCell(vHuv * 760.0);
            hHeight += (flex * sin(al * 64.0 + 2.5 * hN2(vHuv * 36.0)) * 0.8 + (welt + capS) * 1.1 - capL * upper * 0.5 + upper * gc.x * 0.35 * hFade(760.0)) * cNear;
            ck *= 1.0 - (0.14 * (welt + capS) + 0.05 * flex * (sin(al * 64.0) * 0.5 + 0.5)) * cNear;
            hRough = mix(hRough, 0.36, upper * 0.5 * cNear);
        }
    }
    diffuseColor.rgb = ck;`;

// --- face parts: eyes, teeth, tongue, brows, lashes in one piece
const PART_ALBEDO = /* glsl */`
    // PEOPLE-INPUT albedo
    float kind = vMask.x * 255.0;                   // 0 eye, 1 teeth, 2 tongue, 3 lashes, 160.. brows
    float layer = kind < 0.5 ? vP.x : kind < 1.5 ? 4.0 : kind < 2.5 ? 5.0 : kind < 3.5 ? 6.0 : 7.0 + kind - 160.0;
    vec2 puv = vHuv;
    // (round 25) the eye, near the camera: the iris lies behind the clear cornea, so it shifts against it as the eye is
    // seen from aside (the iris centres of the pack's eye picture are at 0.707, 0.703 and 0.289, 0.293, radius 0.111)
    vec2 ec = vHuv.x + vHuv.y > 1.0 ? vec2(0.707, 0.703) : vec2(0.289, 0.293), ed = (vHuv - ec) / 0.111;
    float er = length(ed), en = kind < 0.5 ? hNearK() : 0.0;
    mat3 eTB = mat3(1.0);
    if (en > 0.0) {
        eTB = hTBN(normalize(vNormal), -vViewPosition, vHuv);
        vec3 vt = normalize(transpose(eTB) * normalize(vViewPosition));
        puv -= vt.xy / max(vt.z, 0.35) * 0.018 * smoothstep(1.25, 0.9, er) * en;
    }
    vec4 tx = texture(uTexArr, vec3(puv, layer));
    vec3 pk = tx.rgb;
    hRough = 0.5;
    if (kind < 0.5) {
        if (tx.a < 0.5) discard;
        // the white in the shadow of the lids (darker towards its edges and under the upper lid), wet all over
        float occ = smoothstep(0.9, 2.7, length(ed * vec2(1.0, 1.35))) * 0.42 + smoothstep(0.3, 1.9, ed.y) * 0.3;
        pk *= (1.0 - occ) * vec3(1.0, 0.97, 0.95);
        if (en > 0.0) {
            // fibres of the iris and the dark ring at its edge; the cornea bulging over the iris (its highlight moves with it)
            float ang = atan(ed.y, ed.x), irisM = smoothstep(1.02, 0.95, er) * smoothstep(0.28, 0.36, er);
            float fib = hN2(vec2(ang * 38.0, er * 6.0)) * 0.6 + hN2(vec2(ang * 97.0, er * 14.0)) * 0.4;
            pk *= mix(1.0, 0.78 + 0.42 * fib, irisM * en);
            pk *= 1.0 - 0.45 * smoothstep(0.8, 0.98, er) * smoothstep(1.12, 0.98, er) * en;
            hDetN = normalize(vec3(-ed * 0.32 * smoothstep(1.3, 0.0, er), 1.0)); hDetK = en * smoothstep(1.4, 1.0, er);
        }
        hRough = mix(0.08, 0.03, smoothstep(1.2, 0.9, er)); hWetSpec = 1.0; hCatch = 1.0 - occ * 0.6;
    } else if (kind < 1.5) { pk *= 0.8; hRough = 0.25; if (tx.a < 0.5) discard; }
    else if (kind < 2.5) { pk *= 0.75; hRough = 0.3; }
    else {
        // brows and lashes: (round 25) with temporal anti-aliasing on, the cut-out edge moves every frame and the frames
        // average into soft coverage (as alpha to coverage would); without it, a fixed edge as before
        if (tx.a < (uDith.z > 0.5 ? 0.04 + 0.9 * hDither() : 0.2)) discard;
        pk = max(vC1.rgb, vec3(0.012, 0.009, 0.008)) * (0.55 + 0.6 * tx.r); hRough = 0.6;      // (round 25: the darkest brows not quite black: hairs catch some light)
    }
    diffuseColor.rgb = pk;`;

const FRAG_NORMAL = /* glsl */`
    // PEOPLE-INPUT normal
    // (round 25) the People HD tilt (skin, fabric, the cornea), in the texture's own directions
    if (hDetK > 0.0) { mat3 tb = hTBN(normal, -vViewPosition, vHuv); normal = normalize(mix(normal, tb * hDetN, hDetK)); }
    if (hBumpK > 0.0) normal = hBump(normal, -vViewPosition, hHeight, hBumpK);`;
const FRAG_ROUGH = /* glsl */`
    // PEOPLE-INPUT roughness
    roughnessFactor = hRough;`;
const FRAG_LIGHT = /* glsl */`
    // PEOPLE-LIGHT-EXTRA (the only lighting these materials add to the standard model)
    #if NUM_DIR_LIGHTS > 0
    {
        vec3 L = directionalLights[0].direction, Lc = directionalLights[0].color;
        float ndl = dot(geometryNormal, L);
        // light scattered under the skin: the terminator is soft and red. (round 25) Wider where the surface curves
        // tightly (nose, ears, lips, fingers: light crosses more of the flesh there), and read from the smooth surface,
        // not the pores, as light under the skin does not see them
        float sCurv = clamp(length(fwidth(nonPerturbedNormal)) / max(length(fwidth(vViewPosition)), 1e-5) * 0.01, 0.0, 1.0);
        float sndl = dot(nonPerturbedNormal, L), sw = 0.3 + 0.25 * sCurv;
        vec3 wrapC = clamp((vec3(sndl) + vec3(sw, sw * 0.45, sw * 0.32)) / (1.0 + vec3(sw, sw * 0.45, sw * 0.32)), 0.0, 1.0) - clamp(sndl, 0.0, 1.0);
        reflectedLight.directDiffuse += hSss * wrapC * Lc * diffuseColor.rgb * vec3(0.75, 0.3, 0.2) * 0.42;
        // light through ears, nostrils and fingers when the sun is behind them (round 25: how thin, from the 2048 px skin where there is one)
        float back = pow(clamp(dot(geometryViewDir, -L), 0.0, 1.0), 3.0) * clamp(0.3 - sndl, 0.0, 1.0);
        reflectedLight.directDiffuse += hSss * max(hThin, hThinT) * back * Lc * vec3(0.9, 0.22, 0.12) * 0.55;
        // (round 25) skin's second, sharper highlight (the thin oily film over the broad one), dulled in the pores
        vec3 Hs = normalize(L + geometryViewDir); float ndh = clamp(dot(geometryNormal, Hs), 0.0, 1.0), vdh = clamp(dot(geometryViewDir, Hs), 0.0, 1.0);
        float fr = 0.028 + 0.972 * pow(1.0 - vdh, 5.0);
        reflectedLight.directSpecular *= mix(1.0, hCav, hDetK);
        reflectedLight.directSpecular += hSss * hCav * Lc * clamp(ndl, 0.0, 1.0) * fr * pow(ndh, 160.0) * 2.4 * (1.0 - hRough * 0.6);
        // (round 25) cloth: a soft sheen of fibres at grazing angles
        reflectedLight.directSpecular += hSheen * Lc * clamp(ndl + 0.2, 0.0, 1.0) * pow(1.0 - clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0), 4.0) * 0.12;
        // the highlight on a cornea or a bead of sweat
        vec3 Hh = normalize(L + geometryViewDir);
        reflectedLight.directSpecular += hWetSpec * Lc * pow(clamp(dot(geometryNormal, Hh), 0.0, 1.0), 900.0) * 2.2 * step(0.0, ndl);
    }
    #endif
    reflectedLight.indirectSpecular *= mix(1.0, hCav, hDetK);
    // (round 22) the catch-light: the sky's window in a wet eye, there whatever way the sun stands (up and to one side of
    // whoever looks), as bright as the light about; near the camera only
    if (hCatch > 0.0) {
        float cn = hNearK();
        if (cn > 0.0) {
            vec3 Hc = normalize(normalize(vec3(-0.42, 0.62, 0.66)) + geometryViewDir);
            vec3 amb = vec3(0.04);
            #if defined( RE_IndirectDiffuse )
            amb += irradiance * 0.5;
            #endif
            reflectedLight.directSpecular += hCatch * cn * amb * (pow(clamp(dot(geometryNormal, Hc), 0.0, 1.0), 420.0) * 3.0 + pow(clamp(dot(geometryNormal, normalize(normalize(vec3(0.5, 0.3, 0.8)) + geometryViewDir)), 0.0, 1.0), 1400.0) * 1.2);
        }
    }`;

function humanMaterial(kind, uniforms, defines = {}) {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0, side: kind === 'skin' ? THREE.FrontSide : THREE.DoubleSide });
    mat.defines = { ...defines };
    const albedo = kind === 'skin' ? SKIN_ALBEDO : kind === 'cloth' ? CLOTH_ALBEDO : PART_ALBEDO;
    mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, uniforms);
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>\n${VERT_DECL}`)
            .replace('#include <beginnormal_vertex>', `${VERT_BODY}\n${VERT_OUT}\nvec3 objectNormal = hNrm;`)
            .replace('#include <begin_vertex>', 'vec3 transformed = hPos;')
            .replace('#include <project_vertex>', '#include <project_vertex>\nif (aI0.z > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>\n${FRAG_DECL}`)
            .replace('#include <map_fragment>', albedo)
            .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${FRAG_ROUGH}`)
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${FRAG_NORMAL}`)
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${FRAG_LIGHT}`);
    };
    mat.customProgramCacheKey = () => `human-${kind}-${Object.keys(defines).join('.')}`;
    return mat;
}
function humanDepthMaterial(uniforms, defines = {}) {
    const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    mat.defines = { ...defines };
    mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, uniforms);
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>\n${VERT_DECL}`)
            .replace('#include <begin_vertex>', `${VERT_BODY}\nvec3 transformed = hPos; vHu = vec4(0.0, 0.0, hHide, 0.0);`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec4 vHu;')
            .replace('#include <map_fragment>', 'if (vHu.z > 0.02) discard;');
    };
    mat.customProgramCacheKey = () => `human-depth-${Object.keys(defines).join('.')}`;
    return mat;
}

// ------------------------------------------------------------------ pieces
const STRIDE = 28;
class Piece {
    // geo: { nv, idx, uv, skinI, skinW, mask, mask2 }; cap: most instances drawn at once
    constructor(name, geo, cap, slots) {
        this.name = name; this.nv = geo.nv; this.cap = cap; this.rows = Math.ceil(geo.nv / W); this.slots = slots;
        this.data = new Float32Array(W * this.rows * slots * 4);
        this.tex = new THREE.DataTexture(this.data, W, this.rows * slots, THREE.RGBAFormat, THREE.FloatType);
        this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.generateMipmaps = false;
        this.used = 0; this.slotOf = new Map();
        const g = new THREE.InstancedBufferGeometry();
        g.setIndex(new THREE.BufferAttribute(geo.idx, 1));
        g.setAttribute('uv', new THREE.BufferAttribute(geo.uv, 2));
        g.setAttribute('aSkinI', new THREE.BufferAttribute(geo.skinI, 4));
        g.setAttribute('aSkinW', new THREE.BufferAttribute(geo.skinW, 4, true));
        g.setAttribute('aMask', new THREE.BufferAttribute(geo.mask, 4, true));
        g.setAttribute('aMask2', new THREE.BufferAttribute(geo.mask2, 4, true));
        if (geo.face) g.setAttribute('aFace', new THREE.BufferAttribute(geo.face, 4, true));      // (round 22: where on the head, for the lines of a face)
        this.inst = new Float32Array(cap * STRIDE);
        const ib = new THREE.InstancedInterleavedBuffer(this.inst, STRIDE, 1);
        ib.setUsage(THREE.DynamicDrawUsage);
        ['aI0', 'aI1', 'aC0', 'aC1', 'aE0', 'aE1', 'aP'].forEach((n, k) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(ib, 4, k * 4)));
        g.instanceCount = 0;
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
        this.ib = ib; this.geometry = g; this.n = 0; this.tris = geo.idx.length / 3;
    }
    // a row of positions (metres) and normals for one shape; hide marks vertices under clothes
    setShape(shape, pos, nrm, hide) {
        const slot = this.used++;
        if (slot >= this.slots) throw new Error(`people: piece ${this.name} has no room for another shape`);
        this.slotOf.set(shape, slot * this.rows);
        const d = this.data, o = slot * this.rows * W * 4;
        for (let i = 0; i < this.nv; i++) {
            const x = nrm[i * 3], y = nrm[i * 3 + 1], z = nrm[i * 3 + 2], s = 1 / (Math.abs(x) + Math.abs(y) + Math.abs(z) || 1);
            let ox = x * s, oy = y * s;
            if (z < 0) { const tx = (1 - Math.abs(oy)) * (ox >= 0 ? 1 : -1), ty = (1 - Math.abs(ox)) * (oy >= 0 ? 1 : -1); ox = tx; oy = ty; }
            const a = Math.round((ox * 0.5 + 0.5) * 2047), b = Math.round((oy * 0.5 + 0.5) * 2047);
            d[o + i * 4] = pos[i * 3]; d[o + i * 4 + 1] = pos[i * 3 + 1]; d[o + i * 4 + 2] = pos[i * 3 + 2];
            d[o + i * 4 + 3] = a + b * 2048 + (hide && hide[i] ? 4194304 : 0);
        }
    }
    add() { return this.n < this.cap ? this.n++ * STRIDE : -1; }
}

// ------------------------------------------------------------------ the renderer
const BY_D = (a, b) => a._d - b._d;      // (nearest first: humans.end)
export class Humans {
    constructor(scene, pack, renderer, quality = 'high') {
        this.pack = pack; this.scene = scene; this.q = LOD[quality] || LOD.high; this.quality = quality;
        this.uTime = { value: 0 };
        this.uDith = { value: new THREE.Vector3(0, 0, 0) };      // (round 25: the cut-out edges' offset this frame, hair.js too)
        this.temporal = null;      // (round 25: a function that says whether the picture is rebuilt from several frames; style.js)
        this.bones = new Float32Array(NB * 3 * MAXFIG * 4);
        this.boneTex = new THREE.DataTexture(this.bones, NB * 3, MAXFIG, THREE.RGBAFormat, THREE.FloatType);
        this.boneTex.minFilter = this.boneTex.magFilter = THREE.NearestFilter; this.boneTex.generateMipmaps = false;
        this.pieces = new Map(); this.meshes = [];
        this.shapes = [];
        this.list = []; this.nFig = 0;
        this.stats = { l0: 0, l1: 0, l2: 0, tris: 0, draws: 0 };
        this.bone = {};
        pack.bones.forEach((b, i) => { this.bone[b.name] = i; });
        this.bone.eye_l = pack.bones.length; this.bone.eye_r = pack.bones.length + 1;
        this.baseMasks();
        this.textures(renderer);
        this.frame = 0;
        this.renderer = renderer || null;      // (given later by the game: rows that change in play are sent on their own)
        this.pending = [];
    }

    setQuality(name) { if (LOD[name]) { this.q = LOD[name]; this.quality = name; if (this.hd) this.hd.setQuality(name); } }

    // -------------------------------------------------------------- textures
    array(names, size, alpha, details = null) {
        const cv = document.createElement('canvas'); cv.width = cv.height = size;
        const cx = cv.getContext('2d', { willReadFrequently: true });
        const data = new Uint8Array(size * size * 4 * names.length);
        names.forEach((n, k) => {
            const bmp = this.pack.images.get(n);
            cx.clearRect(0, 0, size, size);
            if (bmp) { cx.globalCompositeOperation = 'copy'; cx.drawImage(bmp, 0, 0, size, size); }
            data.set(cx.getImageData(0, 0, size, size).data, k * size * size * 4);
            if (details && details[k]) applyDetail(this.pack, details[k], data, k * size * size * 4, size);      // (baked folds and shadows, peoplemodels.js)
        });
        const t = new THREE.DataArrayTexture(data, size, size, names.length);
        t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace;
        t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 4; t.needsUpdate = true;
        void alpha;
        return t;
    }
    textures() {
        const P = this.pack, m = P.meta;
        this.skinArr = this.array(m.textures.skins, this.q.skin, false, m.textures.skins.map(() => ({ skin: true })));
        this.farTex = farCoverage(P, this.mask);
        this.clothNames = [...m.outfits, ...m.shoes, 'fedora'];
        this.clothLayer = {};
        this.clothNames.forEach((n, i) => { this.clothLayer[n] = i; });
        // shoes are 512 in the pack: drawn into the same array as the outfits
        this.clothArr = this.array(this.clothNames.map((n) => P.fitted[n].tex), this.q.cloth, false, this.clothNames.map((n) => (P.fitted[n].kind === 'outfit' ? { outfit: n } : null)));
        // face parts: eye colours 0..3, teeth 4, tongue 5, lashes 6, brows 7..
        // (round 25: the brows and lashes at their full 512 px where the build has People HD's copies)
        const sharp = (n, hd) => (P.images.has(hd) ? hd : n);
        this.partArr = this.array([...m.textures.eyes, P.fitted.teeth.tex, P.fitted.tongue.tex, sharp(P.fitted.lashes.tex, 'phd_lashes.webp'), ...m.brows.map((b) => sharp(P.fitted[b].tex, `phd_brow_${b}.webp`))], 512);
        // (round 25) People HD: the skin's detail, the fabrics and the pool of 2048 px skins (peoplehd.js)
        this.hd = new PeopleHD(P, this.quality);
        this.hd.onChange = () => { const t = this.hd.texture(); for (const p of this.meshes) if (p.uniforms.uHD) p.uniforms.uHD.value = t; };
        // the average brightness of every cloth texture's zones is found per piece (tinting keeps the folds)
        // ink on the skin of the four who can be played (tattoos, gloves): a layer each, drawn by game/tattoos.js
        const is = this.inkSize = this.q.skin;
        const ink = this.inkArr = new THREE.DataArrayTexture(new Uint8Array(is * is * 4 * INK_LAYERS), is, is, INK_LAYERS);
        ink.format = THREE.RGBAFormat; ink.type = THREE.UnsignedByteType; ink.colorSpace = THREE.SRGBColorSpace;
        ink.minFilter = THREE.LinearMipmapLinearFilter; ink.magFilter = THREE.LinearFilter; ink.generateMipmaps = true; ink.needsUpdate = true;
    }
    // A layer of ink has been drawn again (its pixels are in inkArr.image.data).
    inkChanged(layer) { this.inkArr.addLayerUpdate(layer); this.inkArr.needsUpdate = true; }

    // -------------------------------------------------------------- masks of the base mesh
    baseMasks() {
        const P = this.pack, V = P.base, n = P.nBase, B = this.bone, j = (name) => jointOf(P, V, name, [0, 0, 0]);
        const M = this.mask = { arm: new Float32Array(n), leg: new Float32Array(n), head: new Float32Array(n), thin: new Float32Array(n), torso: new Float32Array(n), scalp: new Float32Array(n), beard: new Float32Array(n), face: new Float32Array(n), pit: new Float32Array(n),
            fu: new Float32Array(n), fv: new Float32Array(n), fw: new Float32Array(n), fk: new Float32Array(n) };      // (round 22: across, up and through the head, and how much it is head)
        const isArm = new Uint8Array(P.bones.length), isLeg = new Uint8Array(P.bones.length), isFinger = new Uint8Array(P.bones.length), isHand = new Uint8Array(P.bones.length), isFoot = new Uint8Array(P.bones.length);
        P.bones.forEach((b, i) => {
            if (/^(upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/.test(b.name)) isArm[i] = 1;
            if (/^(thigh|calf|foot|ball)/.test(b.name)) isLeg[i] = 1;
            if (/^(thumb|index|middle|ring|pinky)/.test(b.name)) isFinger[i] = 1;
            if (/^(hand|thumb|index|middle|ring|pinky)/.test(b.name)) isHand[i] = 1;
            if (/^(foot|ball)/.test(b.name)) isFoot[i] = 1;
        });
        const sh = { 1: j('l-shoulder'), '-1': j('r-shoulder') }, wr = { 1: j('l-hand'), '-1': j('r-hand') }, hp = { 1: j('l-upper-leg'), '-1': j('r-upper-leg') }, an = { 1: j('l-ankle'), '-1': j('r-ankle') };
        const neck = j('spine-1'), top = j('head-2'), skull = j('head'), eyeL = j('l-eye'), eyeR = j('r-eye'), mouth = j('mouth'), jaw = j('jaw');
        // the head's box (vertices mostly on the head bone)
        let hx = 0, hz0 = 1e9, hz1 = -1e9, hy1 = -1e9, chin = 1e9;
        const wOf = (v, set) => { let s = 0; for (let k = 0; k < 4; k++) if (set[P.wI[v * 4 + k]]) s += P.wW[v * 4 + k]; return s / 255; };
        const wB = (v, b) => { let s = 0; for (let k = 0; k < 4; k++) if (P.wI[v * 4 + k] === b) s += P.wW[v * 4 + k]; return s / 255; };
        for (let v = 0; v < P.nBody; v++) if (wB(v, B.head) > 0.9) {
            hx = Math.max(hx, Math.abs(V[v * 3])); hz0 = Math.min(hz0, V[v * 3 + 2]); hz1 = Math.max(hz1, V[v * 3 + 2]); hy1 = Math.max(hy1, V[v * 3 + 1]);
            if (V[v * 3 + 2] > skull[2] + 0.4) chin = Math.min(chin, V[v * 3 + 1]);
        }
        const eyeY = (eyeL[1] + eyeR[1]) / 2, C = [0, eyeY + 0.25 * (hy1 - eyeY), (hz0 + hz1) / 2];
        this.headBase = { C, hx, hz0, hz1, hy1, eyeY, chin, mouth, top, eyeX: eyeL[0], eyeZ: eyeL[2] + 0.1 };
        // the back between the shoulder blades and the side of the hip (for bags), extremes of the head (for the size of hats)
        const hbx = this.headBase, by = neck[1] - 0.2, hy = (hp[1][1] + hp[-1][1]) / 2;
        let bz = 0, hipX = 0;
        const ext = { x0: 0, x1: 0, y0: 0, y1: 0, z0: 0, z1: 0 }, bodyRef = [0, 0];
        for (let v = 0; v < P.nBody; v++) {
            const x = V[v * 3], y = V[v * 3 + 1], z = V[v * 3 + 2];
            if (Math.abs(x) < 0.6 && Math.abs(y - (by - 1)) < 0.5) bz = Math.min(bz, z);
            if (Math.abs(y - hy) < 0.3 && wOf(v, isArm) < 0.05) hipX = Math.max(hipX, x);
            if (wB(v, B.head) > 0.9) {
                if (x < V[ext.x0 * 3]) ext.x0 = v; if (x > V[ext.x1 * 3]) ext.x1 = v;
                if (y > V[ext.y1 * 3 + 1] || ext.y1 === 0) ext.y1 = v;
                if (z < V[ext.z0 * 3 + 2]) ext.z0 = v; if (z > V[ext.z1 * 3 + 2]) ext.z1 = v;
            }
            if (wB(v, B.spine_03) > 0.5 && x > V[bodyRef[0] * 3]) bodyRef[0] = v;
            if (wB(v, B.spine_03) > 0.5 && x < V[bodyRef[1] * 3]) bodyRef[1] = v;
        }
        // (the lowest point of the head that is still head: under the chin)
        ext.y0 = ext.y1; for (let v = 0; v < P.nBody; v++) if (wB(v, B.head) > 0.9 && V[v * 3 + 1] < V[ext.y0 * 3 + 1]) ext.y0 = v;
        Object.assign(hbx, { backY: by, backZ: bz, hipX, hipY: hy, ext, bodyRef });
        const along = (v, a, b) => { let d = 0, l = 0; for (let k = 0; k < 3; k++) { d += (V[v * 3 + k] - a[k]) * (b[k] - a[k]); l += (b[k] - a[k]) ** 2; } return c01(d / l); };
        const crotch = Math.min(hp[1][1], hp[-1][1]) - 0.55;
        for (let v = 0; v < n; v++) {
            const x = V[v * 3], y = V[v * 3 + 1], z = V[v * 3 + 2], s = x >= 0 ? 1 : -1;
            const wa = wOf(v, isArm), wl = wOf(v, isLeg), wh = wB(v, B.head), wn = wB(v, B.neck_01);
            M.arm[v] = wOf(v, isHand) > 0.5 ? 1 : Math.max(wa > 0.5 ? 0.02 : 0, along(v, sh[s], wr[s])) * sstep(0.2, 0.6, wa);
            M.leg[v] = wOf(v, isFoot) > 0.5 ? 1 : Math.max(wl > 0.5 ? 0.02 : 0, along(v, hp[s], an[s]) * 0.93) * sstep(0.2, 0.6, wl);
            M.head[v] = c01((y - neck[1]) / (hy1 - neck[1])) * sstep(0.1, 0.5, wh + wn);
            M.torso[v] = c01((y - crotch) / (neck[1] - crotch));
            M.thin[v] = Math.max(wOf(v, isFinger) * 0.6, wh * Math.max(sstep(0.84, 0.97, Math.abs(x) / hx), sstep(0.93, 1.0, (z - C[2]) / (hz1 - C[2])) * (y < eyeY ? 1 : 0)));
            // armpits and the middle of the chest (where a shirt soaks first)
            const dp = Math.hypot(Math.abs(x) - sh[1][0] * 0.85, y - (sh[1][1] - 0.9), z * 0.5), dc = Math.hypot(x * 0.8, y - (sh[1][1] - 1.3), (z - 1) * 0.3);
            M.pit[v] = c01(1 - Math.min(dp / 1.6, dc / 1.8)) * (1 - c01(wa * 1.5)) * (1 - c01(wl * 2));
            if (wh + wn > 0.3) {
                M.fu[v] = c01(x / hx * 0.5 + 0.5); M.fv[v] = c01((y - chin) / (hy1 - chin)); M.fw[v] = c01((z - hz0) / (hz1 - hz0)); M.fk[v] = sstep(0.3, 0.8, wh);
                const dx = x - C[0], dy = y - C[1], dz = z - C[2], l = Math.hypot(dx, dy, dz) || 1;
                const el = Math.asin(dy / l), az = Math.atan2(Math.abs(dx), dz);       // 0 in front, PI behind
                // the hairline: high on the forehead, over the ear, low on the nape
                const hl = az < 0.7 ? 0.36 - 0.06 * (az / 0.7) : az < 1.35 ? 0.3 - 0.6 * ((az - 0.7) / 0.65) : az < 1.8 ? -0.3 - 0.1 * ((az - 1.35) / 0.45) : -0.4 - 0.42 * ((az - 1.8) / (Math.PI - 1.8));
                M.scalp[v] = c01(0.5 + (el - hl) * 1.4) * sstep(0.3, 0.8, wh);
                // the beard: jaw, chin, upper lip, a little of the throat; not the lips
                const front = sstep(-0.1, 0.5, dz / l), low = sstep(eyeY - 0.5 * (eyeY - chin), mouth[1] + 0.12, y) < 1 ? 1 : 0;
                const lip = Math.hypot(x * 0.7, (y - mouth[1]) * 1.6, 0) < 0.26 && z > mouth[2] - 0.25 ? 1 : 0;
                const up = sstep(eyeY - 0.42 * (eyeY - chin), eyeY - 0.62 * (eyeY - chin), y);        // 0 above the cheek line
                const side = sstep(0.55, 0.8, Math.abs(x) / hx);                                      // sideburns reach higher
                M.beard[v] = c01(Math.max(up, side * sstep(eyeY + 0.1, eyeY - 0.3, y) * (az > 0.9 && az < 1.7 ? 1 : 0)) * front * (1 - lip) * sstep(chin - 0.75, chin - 0.2, y) * (low ? 1 : 1));
                // eyes and brows (for the far level's shadows)
                const de = Math.min(Math.hypot(x - eyeL[0], (y - eyeL[1]) * 1.5), Math.hypot(x - eyeR[0], (y - eyeR[1]) * 1.5));
                M.face[v] = z > C[2] ? Math.max(c01(1.4 - de / 0.16), c01(1.3 - Math.hypot((Math.abs(x) - eyeL[0]) / 0.3, (y - eyeL[1] - 0.2) / 0.07))) : 0;
            }
        }
        // (round 22) the landmarks of a face in the head's own measure (the skin shader draws lines and scars by them)
        const fH = hy1 - chin, eV = (eyeY - chin) / fH, mV = (mouth[1] - chin) / fH;
        this.faceLm = new THREE.Vector4(eyeL[0] / hx, eV, mV, mV + (eV - mV) * 0.42);
        void jaw; void skull; void top;
    }

    // -------------------------------------------------------------- geometry of the pieces
    // skin weights and masks of a fitted mesh, from the base vertices it hangs on
    fittedGeo(f, idx, opts = {}) {
        const P = this.pack, M = this.mask, nv = f.map.length;
        const skinI = new Uint8Array(nv * 4), skinW = new Uint8Array(nv * 4), mask = new Uint8Array(nv * 4), mask2 = new Uint8Array(nv * 4), face = opts.face ? new Uint8Array(nv * 4) : null;
        const acc = new Map();
        const ptW = new Array(f.nv);
        for (let p = 0; p < f.nv; p++) {
            acc.clear();
            for (let k = 0; k < 3; k++) {
                const b = f.refs[p * 3 + k], w = Math.max(0, f.w[p * 3 + k]);
                for (let q = 0; q < 4; q++) { const bw = P.wW[b * 4 + q]; if (bw) acc.set(P.wI[b * 4 + q], (acc.get(P.wI[b * 4 + q]) || 0) + bw * w); }
            }
            ptW[p] = [...acc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
        }
        const m8 = (arr, p) => { let s = 0; for (let k = 0; k < 3; k++) s += arr[f.refs[p * 3 + k]] * Math.max(0, f.w[p * 3 + k]); return Math.round(c01(s) * 255); };
        for (let i = 0; i < nv; i++) {
            const p = f.map[i], l = ptW[p], s = l.reduce((t, e) => t + e[1], 0) || 1;
            let left = 255;
            l.forEach((e, k) => { const q = k === l.length - 1 ? left : Math.min(left, Math.round(e[1] / s * 255)); skinI[i * 4 + k] = e[0]; skinW[i * 4 + k] = q; left -= q; });
            if (opts.bone !== undefined) { skinI.fill(0, i * 4, i * 4 + 4); skinW.fill(0, i * 4, i * 4 + 4); skinI[i * 4] = opts.bone(p); skinW[i * 4] = 255; }
            if (opts.body) {
                mask[i * 4] = m8(M.arm, p); mask[i * 4 + 1] = m8(M.leg, p); mask[i * 4 + 2] = m8(M.head, p); mask[i * 4 + 3] = m8(M.thin, p);
                mask2[i * 4] = m8(M.torso, p); mask2[i * 4 + 1] = m8(M.scalp, p); mask2[i * 4 + 2] = m8(M.beard, p); mask2[i * 4 + 3] = m8(M.face, p);
                if (face) { face[i * 4] = m8(M.fu, p); face[i * 4 + 1] = m8(M.fv, p); face[i * 4 + 2] = m8(M.fw, p); face[i * 4 + 3] = m8(M.fk, p); }
            } else if (opts.kind !== undefined) { mask[i * 4] = opts.kind; mask2[i * 4 + 3] = 255; } else mask[i * 4 + 2] = m8(M.pit, p);
        }
        return { nv, idx: idx || f.idx, uv: f.uv, skinI, skinW, mask, mask2, face, f };
    }
    // keep only the vertices a list of triangles uses
    compact(geo, f) {
        const used = new Int32Array(geo.nv).fill(-1); let n = 0;
        const idx = new Uint16Array(geo.idx.length);
        for (let i = 0; i < geo.idx.length; i++) { const v = geo.idx[i]; if (used[v] < 0) used[v] = n++; idx[i] = used[v]; }
        const pick = (a, c) => { const o = new a.constructor(n * c); for (let v = 0; v < geo.nv; v++) if (used[v] >= 0) for (let k = 0; k < c; k++) o[used[v] * c + k] = a[v * c + k]; return o; };
        const map = pick(f.map, 1);
        return { nv: n, idx, uv: pick(geo.uv, 2), skinI: pick(geo.skinI, 4), skinW: pick(geo.skinW, 4), mask: pick(geo.mask, 4), mask2: pick(geo.mask2, 4), f: { ...f, map } };
    }
    // clothes: every piece the texture is cut into (a sleeve, a trouser leg, the front of a
    // shirt) is top, bottom or shoe by where it sits on the body. Also kept per vertex: how
    // far along the arm (top) or the leg (bottom) it is, for sleeves and legs worn short.
    clothZones(geo, kind, whole = false) {
        const f = geo.f, M = this.mask;
        const sets = (n) => new Int32Array(n).map((_, i) => i);
        const par = sets(geo.nv), par3 = sets(f.nv);
        const find = (q, a) => { while (q[a] !== a) { q[a] = q[q[a]]; a = q[a]; } return a; };
        for (let t = 0; t < geo.idx.length; t += 3) {
            const a = find(par, geo.idx[t]), b = find(par, geo.idx[t + 1]), c = find(par, geo.idx[t + 2]); par[b] = a; par[c] = a;
            const a3 = find(par3, f.map[geo.idx[t]]), b3 = find(par3, f.map[geo.idx[t + 1]]), c3 = find(par3, f.map[geo.idx[t + 2]]); par3[b3] = a3; par3[c3] = a3;
        }
        const sum = new Map(), sum3 = new Map();
        const mean = (arr, p) => { let s = 0; for (let k = 0; k < 3; k++) s += arr[f.refs[p * 3 + k]] * Math.max(0, f.w[p * 3 + k]); return c01(s); };
        const leg = new Float32Array(geo.nv), arm = new Float32Array(geo.nv), torso = new Float32Array(geo.nv);
        for (let i = 0; i < geo.nv; i++) {
            const p = f.map[i], r = find(par, i), s = sum.get(r) || { n: 0, leg: 0, legs: 0, chest: 0, arm: 0, torso: 0, foot: 0, top: 1 };
            leg[i] = mean(M.leg, p); arm[i] = mean(M.arm, p); torso[i] = mean(M.torso, p);
            const isLeg = leg[i] > 0.3 ? 1 : 0, isChest = torso[i] > 0.5 && leg[i] < 0.02 ? 1 : 0;
            s.n++; s.leg += leg[i]; s.arm += arm[i] > 0.05 ? 1 : 0; s.torso += torso[i]; s.foot += leg[i] > 0.96 ? 1 : 0; s.legs += isLeg; s.chest += isChest;
            if (leg[i] > 0.02) s.top = Math.min(s.top, leg[i]);
            sum.set(r, s);
            const r3 = find(par3, p), s3 = sum3.get(r3) || { legs: 0, chest: 0 };
            s3.legs += isLeg; s3.chest += isChest;
            sum3.set(r3, s3);
        }
        for (let i = 0; i < geo.nv; i++) {
            const s = sum.get(find(par, i)), s3 = sum3.get(find(par3, f.map[i]));
            const up = s.chest / s.n > 0.12 || s.arm / s.n > 0.3, down = s.legs / s.n > 0.12;
            let zone;
            if (kind === 'shoes') zone = 2;
            else if (kind === 'hat') zone = 3;
            else if (whole) zone = 0;                                               // (overalls are one garment)
            else if (s.foot / s.n > 0.5) zone = s.top < 0.8 ? 2 : 1;               // socks; or the frayed hem of a trouser leg
            else if (up && down) zone = torso[i] < 0.28 && arm[i] < 0.05 ? 1 : 0;  // a shirt and its trousers drawn as one piece: split at the waist
            else if (up) zone = 0;
            else if (down) zone = 1;
            // a pocket, a belt, a collar: what it is sewn to says (a jacket's pocket hangs at the hip), else its height
            else if (s3.chest > 0 && s3.legs === 0) zone = 0;
            else if (s3.legs > 0 && s3.chest === 0) zone = 1;
            else zone = s.torso / s.n < 0.3 && s.arm / s.n < 0.1 ? 1 : 0;
            geo.mask[i * 4] = zone;
            geo.mask[i * 4 + 3] = Math.round((zone === 0 ? (whole ? Math.max(arm[i], leg[i]) : arm[i]) : zone === 1 ? leg[i] : 0) * 255);
        }
        // (round 22) for the close-up detail: where the pieces of the pattern end (an edge used by one triangle only is a
        // seam, a hem or a welt), and on a shoe how far along the foot and how far up a point is
        const edge = new Map();
        for (let t = 0; t < geo.idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = geo.idx[t + k], b = geo.idx[t + (k + 1) % 3], key = a < b ? a * 65536 + b : b * 65536 + a; edge.set(key, (edge.get(key) || 0) + 1); }
        for (const [key, cnt] of edge) if (cnt === 1) { geo.mask2[Math.floor(key / 65536) * 4] = 255; geo.mask2[(key % 65536) * 4] = 255; }
        if (kind === 'shoes') {
            const P = this.pack, pts = fit(f, P.base, new Float32Array(f.nv * 3));
            let z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
            for (let p = 0; p < f.nv; p++) { const y = pts[p * 3 + 1], z = pts[p * 3 + 2]; if (z < z0) z0 = z; if (z > z1) z1 = z; if (y < y0) y0 = y; if (y > y1) y1 = y; }
            for (let i = 0; i < geo.nv; i++) { const p = f.map[i]; geo.mask[i * 4 + 3] = Math.round(c01((pts[p * 3 + 2] - z0) / (z1 - z0 || 1)) * 255); geo.mask2[i * 4 + 1] = Math.round(c01((pts[p * 3 + 1] - y0) / (y1 - y0 || 1)) * 255); }
        }
        return geo;
    }
    // the mean brightness of each zone of a cloth texture (a tint keeps folds: tint * brightness / mean)
    zoneLum(geo, layer, size) {
        const d = this.clothArr.image.data, o = layer * size * size * 4, s = [0, 0, 0, 0], c = [0, 0, 0, 0];
        for (let i = 0; i < geo.nv; i += 3) {
            const x = Math.min(size - 1, Math.floor(geo.uv[i * 2] * size)), y = Math.min(size - 1, Math.floor(geo.uv[i * 2 + 1] * size)), p = o + (y * size + x) * 4, z = geo.mask[i * 4];
            const lin = (v) => (v / 255) ** 2.2;
            s[z] += 0.3 * lin(d[p]) + 0.55 * lin(d[p + 1]) + 0.15 * lin(d[p + 2]); c[z]++;
        }
        for (let i = 0; i < geo.nv; i++) { const z = geo.mask[i * 4]; geo.mask[i * 4 + 1] = Math.round(c01(c[z] ? s[z] / c[z] : 0.5) * 255); }
    }

    // A hat, glasses or a bag (props.js) as a fitted mesh: every vertex rides on the nearest
    // vertex of the base mesh and keeps its offset, scaled with the head (or the trunk).
    propFitted(kind) {
        const P = this.pack, V = P.base, hb = this.headBase, pm = propMesh(kind, hb), nv = pm.zone.length, B = this.bone;
        const cand = [];
        for (let v = 0; v < P.nBody; v++) {
            let wh = 0, wt = 0;
            for (let k = 0; k < 4; k++) { const b = P.wI[v * 4 + k], w = P.wW[v * 4 + k]; if (b === B.head) wh += w; if (b === B.spine_03 || b === B.spine_02 || b === B.spine_01 || b === B.pelvis) wt += w; }
            if (pm.on === 'head' ? wh > 230 : wt > 200) cand.push(v);
        }
        const refs = new Uint16Array(nv * 3), w = new Float32Array(nv * 3), off = new Float32Array(nv * 3);
        for (let i = 0; i < nv; i++) {
            const x = pm.pos[i * 3], y = pm.pos[i * 3 + 1], z = pm.pos[i * 3 + 2];
            let best = cand[0], bd = 1e9;
            for (const v of cand) { const d = (V[v * 3] - x) ** 2 + (V[v * 3 + 1] - y) ** 2 + (V[v * 3 + 2] - z) ** 2; if (d < bd) { bd = d; best = v; } }
            refs[i * 3] = refs[i * 3 + 1] = refs[i * 3 + 2] = best; w[i * 3] = 1;
            off[i * 3] = x - V[best * 3]; off[i * 3 + 1] = y - V[best * 3 + 1]; off[i * 3 + 2] = z - V[best * 3 + 2];
        }
        const e = hb.ext, d = (a, b, c) => Math.abs(V[a * 3 + c] - V[b * 3 + c]);
        const scale = pm.on === 'head' ? [[e.x0, e.x1, d(e.x0, e.x1, 0)], [e.y0, e.y1, d(e.y0, e.y1, 1)], [e.z0, e.z1, d(e.z0, e.z1, 2)]]
            : [[hb.bodyRef[0], hb.bodyRef[1], d(hb.bodyRef[0], hb.bodyRef[1], 0)], [e.y0, e.y1, d(e.y0, e.y1, 1)], [hb.bodyRef[0], hb.bodyRef[1], d(hb.bodyRef[0], hb.bodyRef[1], 0)]];
        const map = new Uint16Array(nv).map((_, i) => i), uv = new Float32Array(nv * 2).fill(0.5);
        return { f: { name: kind, kind: 'prop', nv, refs, w, off, scale, map, uv, idx: Uint16Array.from(pm.idx), del: [] }, zone: pm.zone };
    }

    // Build every piece and every shape. `roster` is the list of entries (humanroster.js);
    // each gets .shape (an index). Called once while the game loads.
    build(roster, progress = () => {}) {
        const P = this.pack, q = this.q, n = roster.length;
        const uni = (tex, p) => ({ uShape: { value: p.tex }, uBones: { value: this.boneTex }, uExpr: { value: p.tex }, uExprRows: { value: p.rows }, uTexArr: { value: tex }, uInk: { value: this.inkArr }, uFar: { value: this.farTex }, uTime: this.uTime, uFaceLm: { value: this.faceLm },
            uHD: { value: this.hd.texture() }, uHDInfo: { value: this.hd.info }, uDith: this.uDith });
        const TEX = { skin: this.skinArr, cloth: this.clothArr, part: this.partArr };
        // a piece: its geometry, its shape rows, a material and a depth material of its own
        // (uniforms differ per piece; pieces of one kind share a compiled program)
        // below the full level the fingers ride on the hands (no finger bones are worked out for those figures)
        const rigid = new Uint8Array(NB).map((_, i) => i);
        P.bones.forEach((b, i) => { const m = /^(thumb|index|middle|ring|pinky)_\d+_(l|r)$/.exec(b.name); if (m) rigid[i] = this.bone[`hand_${m[2]}`]; });
        this.coarse = P.bones.map((b, i) => i).filter((i) => rigid[i] === i).concat([this.bone.eye_l, this.bone.eye_r]);
        const mk = (name, geo, cap, slots, kind, opts = {}) => {
            if (!opts.full) { geo = { ...geo, skinI: geo.skinI.map((b) => rigid[b]) }; }
            const p = new Piece(name, geo, cap, slots);
            p.map = geo.f.map; p.idx = geo.idx;
            const defines = { ...(opts.expr ? { H_EXPR: 1 } : {}), ...(kind === 'part' ? { H_PART: 1 } : {}), ...(geo.face ? { H_FACE: 1 } : {}) };
            p.uniforms = uni(TEX[kind], p);
            const mesh = new THREE.Mesh(p.geometry, humanMaterial(kind, p.uniforms, defines));
            mesh.frustumCulled = false; mesh.castShadow = opts.shadow !== false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
            mesh.customDepthMaterial = humanDepthMaterial(p.uniforms, opts.expr ? { H_EXPR: 1 } : {});
            p.mesh = mesh;
            this.scene.add(mesh);
            this.pieces.set(name, p); this.meshes.push(p);
            return p;
        };
        // the body at three levels
        const bodyF = { name: 'body', nv: P.nBody, map: P.body.map, uv: P.body.uv, idx: P.body.idx, refs: null };
        const body0 = this.bodyGeo(bodyF);
        const cap0 = LOD.ultra.n0 + 2, cap1 = LOD.ultra.n1 + 4, cap2 = MAXFIG;      // room for the highest quality: it can change in play
        mk('body0', body0, cap0, n, 'skin', { expr: true, full: true });
        mk('bodyM', this.fittedGeo(P.fitted.male1591, null, { body: true, face: true }), cap1, n, 'skin');
        mk('bodyF', this.fittedGeo(P.fitted.female1605, null, { body: true, face: true }), cap1, n, 'skin');
        mk('body2', this.fittedGeo(P.fitted.proxy741, null, { body: true }), cap2, n, 'skin');
        // clothes: how many shapes wear each
        const wear = new Map();
        // (round 10: a build without the new outfits wears the nearest of the pack's instead)
        for (const e of roster) {
            if (!P.fitted[e.outfit] && R10_FALLBACK[e.outfit]) e.outfit = R10_FALLBACK[e.outfit];
            if (e.own && !P.fitted[e.own.outfit] && R10_FALLBACK[e.own.outfit]) e.own.outfit = R10_FALLBACK[e.own.outfit];
            if (e.wearable) e.wearable = e.wearable.filter((c) => P.fitted[c]);
        }
        for (const e of roster) for (const c of this.wearOf(e)) wear.set(c, (wear.get(c) || 0) + 1);
        for (const [name, cnt] of wear) {
            const f = P.fitted[name];
            if (!f) throw new Error(`people: no clothes called ${name}`);
            const g0 = this.clothZones(this.fittedGeo(f), f.kind, name === 'male_worksuit01');
            this.zoneLum(g0, this.clothLayer[name], this.q.cloth);
            // (the round 5 shoes carry the near and the mid level's vertices: each piece keeps its own)
            mk(`${name}0`, f.r5 ? this.compact(g0, f) : g0, cap0, cnt, 'cloth', { full: true });
            mk(`${name}1`, this.compact({ ...g0, idx: f.idx1 || f.idx }, f), cap1, cnt, 'cloth');
        }
        // hats, glasses, bags
        const worn = new Map();
        for (const e of roster) for (const kind of this.propsOf(e)) worn.set(kind, (worn.get(kind) || 0) + 1);
        this.propF = {};
        for (const [kind, cnt] of worn) {
            const { f, zone } = this.propFitted(kind);
            this.propF[kind] = f;
            const g = this.fittedGeo(f);
            for (let i = 0; i < g.nv; i++) g.mask[i * 4] = zone[i];
            this.zoneLum(g, this.clothLayer.fedora, this.q.cloth);
            mk(`p_${kind}`, g, 96, cnt, 'cloth');
        }
        // face parts in one piece: eyes, teeth, tongue, lashes, every brow
        const eyeBone = (f) => (p) => (P.base[f.refs[p * 3] * 3] > 0 ? this.bone.eye_l : this.bone.eye_r);
        const parts0 = [this.fittedGeo(P.fitted.eyes, null, { kind: 0, bone: eyeBone(P.fitted.eyes) }), this.compact({ ...this.fittedGeo(P.fitted.teeth, null, { kind: 1 }), idx: P.fitted.teeth.idx1 }, P.fitted.teeth), this.fittedGeo(P.fitted.tongue, null, { kind: 2 }), this.fittedGeo(P.fitted.lashes, null, { kind: 3 }),
            ...P.meta.brows.map((b, k) => this.fittedGeo(P.fitted[b], null, { kind: 160 + k }))];
        const parts1 = [this.fittedGeo(P.fitted.eyes_low, null, { kind: 0, bone: eyeBone(P.fitted.eyes_low) }), ...P.meta.brows.map((b, k) => this.fittedGeo(P.fitted[b], null, { kind: 160 + k }))];
        const face0 = mk('face0', this.merge(parts0), cap0, n, 'part', { expr: true, shadow: false });
        const face1 = mk('face1', this.merge(parts1), cap1, n, 'part', { shadow: false });
        face0.parts = parts0; face1.parts = parts1;
        // expressions as rows of vertex offsets
        this.exprBase = EXPR_MIX.map((mix) => { const d = new Float32Array(P.nBase * 3); for (const [name, w] of mix) { const t = P.expr.get(name); if (!t) continue; for (let k = 0; k < t.i.length; k++) for (let c = 0; c < 3; c++) d[t.i[k] * 3 + c] += t.d[k * 3 + c] * t.s * w * P.unit; } return d; });
        // (round 22) and after them the directions an ordinary person's face is moved in (facedesc.js FACE_AXES)
        for (const ax of FACE_AXES) { const d = new Float32Array(P.nBase * 3); for (const [name, w] of detailTargets(P, ax)) { const t = P.targets.get(name); if (!t) continue; for (let k = 0; k < t.i.length; k++) for (let c = 0; c < 3; c++) d[t.i[k] * 3 + c] += t.d[k * 3 + c] * t.s * w * P.unit; } this.exprBase.push(d); }
        this.exprTex(this.pieces.get('body0'), (i) => [P.body.map[i], -1, -1, 1, 0, 0]);
        let o = 0;
        const refOf = [];
        for (const g of parts0) { for (let i = 0; i < g.nv; i++) { const p = g.f.map[i]; refOf[o + i] = [g.f.refs[p * 3], g.f.refs[p * 3 + 1], g.f.refs[p * 3 + 2], g.f.w[p * 3], g.f.w[p * 3 + 1], g.f.w[p * 3 + 2]]; } o += g.nv; }
        this.exprTex(face0, (i) => refOf[i]);
        // which vertices of the full body an expression moves
        const b0 = this.pieces.get('body0'), m2 = b0.geometry.attributes.aMask2;
        for (let i = 0; i < b0.nv; i++) { let mv = 0; for (const d of this.exprBase) { const v = P.body.map[i] * 3; mv += Math.abs(d[v]) + Math.abs(d[v + 1]) + Math.abs(d[v + 2]); } m2.array[i * 4 + 3] = mv > 1e-6 ? 255 : 0; }
        m2.needsUpdate = true;
        // the shapes
        this.scratch = { V: new Float32Array(P.nBase * 3), acc: new Float32Array(P.nBase * 3), pts: new Float32Array(20000 * 3), pos: new Float32Array(20000 * 3), nrm: new Float32Array(20000 * 3), hide: new Uint8Array(P.nBase) };
        roster.forEach((e, i) => { e.shape = i; this.shapes.push(this.buildShape(e, i)); if (i % 10 === 9) progress((i + 1) / n); });
        for (const p of this.meshes) p.tex.needsUpdate = true;
        P.images.clear();
    }
    // The clothes of the pack a shape has rows for: what it wears, or (the four who can be
    // played) everything it may wear; and the same for hats, glasses, bags and masks.
    wearOf(e) { return e.wearable ? [...e.wearable, ...e.shoesAll, 'fedora'] : [e.outfit, e.shoes, e.hat === 'fedora' ? 'fedora' : null].filter(Boolean); }
    // (round 28) every ordinary person also has rows for the glasses and bags any of them may be given when met (humanroster.js
    // varyLook): the same shape is then seen with or without glasses, sunglasses, a backpack or a shoulder bag
    propsOf(e) { return e.propsAll || [...new Set((e.props || []).map((pr) => pr.kind).concat(e.propExtra || []))]; }
    bodyGeo(f) {
        const P = this.pack, M = this.mask, nv = f.map.length;
        const skinI = new Uint8Array(nv * 4), skinW = new Uint8Array(nv * 4), mask = new Uint8Array(nv * 4), mask2 = new Uint8Array(nv * 4), face = new Uint8Array(nv * 4);
        for (let i = 0; i < nv; i++) {
            const b = f.map[i], m8 = (a) => Math.round(c01(a[b]) * 255);
            for (let k = 0; k < 4; k++) { skinI[i * 4 + k] = P.wI[b * 4 + k]; skinW[i * 4 + k] = P.wW[b * 4 + k]; }
            mask[i * 4] = m8(M.arm); mask[i * 4 + 1] = m8(M.leg); mask[i * 4 + 2] = m8(M.head); mask[i * 4 + 3] = m8(M.thin);
            mask2[i * 4] = m8(M.torso); mask2[i * 4 + 1] = m8(M.scalp); mask2[i * 4 + 2] = m8(M.beard);
            face[i * 4] = m8(M.fu); face[i * 4 + 1] = m8(M.fv); face[i * 4 + 2] = m8(M.fw); face[i * 4 + 3] = m8(M.fk);
        }
        return { nv, idx: f.idx, uv: f.uv, skinI, skinW, mask, mask2, face, f };
    }
    merge(list) {
        const nv = list.reduce((s, g) => s + g.nv, 0), ni = list.reduce((s, g) => s + g.idx.length, 0);
        const out = { nv, idx: new Uint16Array(ni), uv: new Float32Array(nv * 2), skinI: new Uint8Array(nv * 4), skinW: new Uint8Array(nv * 4), mask: new Uint8Array(nv * 4), mask2: new Uint8Array(nv * 4), f: { map: new Uint16Array(nv) } };
        let v = 0, i = 0;
        for (const g of list) {
            for (let k = 0; k < g.idx.length; k++) out.idx[i + k] = g.idx[k] + v;
            out.uv.set(g.uv.subarray(0, g.nv * 2), v * 2); out.skinI.set(g.skinI, v * 4); out.skinW.set(g.skinW, v * 4); out.mask.set(g.mask, v * 4); out.mask2.set(g.mask2, v * 4);
            g.at = v; v += g.nv; i += g.idx.length;
        }
        return out;
    }
    exprTex(p, refOf) {
        const EN = this.exprBase.length;
        const d = new Float32Array(W * p.rows * EN * 4);
        for (let e = 0; e < EN; e++) {
            const src = this.exprBase[e], o = e * p.rows * W * 4;
            for (let i = 0; i < p.nv; i++) {
                const r = refOf(i);
                for (let c = 0; c < 3; c++) d[o + i * 4 + c] = r[1] < 0 ? src[r[0] * 3 + c] : src[r[0] * 3 + c] * r[3] + src[r[1] * 3 + c] * r[4] + src[r[2] * 3 + c] * r[5];
            }
        }
        p.exprT = new THREE.DataTexture(d, W, p.rows * EN, THREE.RGBAFormat, THREE.FloatType);
        p.exprT.minFilter = p.exprT.magFilter = THREE.NearestFilter; p.exprT.generateMipmaps = false; p.exprT.needsUpdate = true;
        p.uniforms.uExpr.value = p.exprT;
    }

    // One shape: the base mesh shaped for a roster entry, in metres with the ground at
    // y = 0 under the hips; its joints; a row in every piece it wears.
    buildShape(e, index) {
        const P = this.pack, S = this.scratch, V = S.V;
        morph(P, [...macroTargets(e.body), ...detailTargets(P, e.face || {})], V);
        const J = {}, jp = [0, 0, 0];
        const g = jointOf(P, V, 'ground', [0, 0, 0]), hl = jointOf(P, V, 'l-upper-leg', [0, 0, 0]), hr = jointOf(P, V, 'r-upper-leg', [0, 0, 0]);
        let hipH = 0.92 * (e.height || 1);
        let s = hipH / ((hl[1] + hr[1]) / 2 - g[1]);
        // (round 29) a child is scaled to its standing height (the crown of the head), not to an adult's hips: its own short legs
        // and big head then come out as the child shape made them
        if (e.stature) { let top = -1e9; for (let i = 0; i < P.nBody; i++) if (V[i * 3 + 1] > top) top = V[i * 3 + 1]; s = e.stature / (top - g[1]); hipH = ((hl[1] + hr[1]) / 2 - g[1]) * s; }
        const ox = (hl[0] + hr[0]) / 2, oy = g[1], oz = (hl[2] + hr[2]) / 2;
        for (let i = 0; i < P.nBase; i++) { V[i * 3] = (V[i * 3] - ox) * s; V[i * 3 + 1] = (V[i * 3 + 1] - oy) * s; V[i * 3 + 2] = (V[i * 3 + 2] - oz) * s; }
        for (const name of Object.keys(P.joints)) { jointOf(P, V, name, jp); J[name] = new THREE.Vector3(jp[0], jp[1], jp[2]); }
        const shape = { index, entry: e, scale: s / P.unit * P.unit, k: s, J, hipH, rows: {} };
        // which base vertices the clothes cover
        const hide = this.hidden(e);
        const put = (piece, f, hideOf) => {
            const p = this.pieces.get(piece), map = p.map, pts = f.refs ? fit(f, V, S.pts) : V;
            normalsOf(pts, map, p.idx, S.acc, S.nrm);
            const pos = S.pos;
            for (let i = 0; i < map.length; i++) { const v = map[i] * 3; pos[i * 3] = pts[v]; pos[i * 3 + 1] = pts[v + 1]; pos[i * 3 + 2] = pts[v + 2]; }
            let hd = null;
            if (hideOf) { hd = new Uint8Array(map.length); for (let i = 0; i < map.length; i++) hd[i] = hideOf(map[i]); }
            p.setShape(index, pos, S.nrm, hd);
        };
        const bodyF = { map: P.body.map, idx: P.body.idx, refs: null };
        put('body0', bodyF, (v) => hide[v]);
        const prox = e.body.sex < 0.5 ? P.fitted.female1605 : P.fitted.male1591;
        shape.body1 = e.body.sex < 0.5 ? 'bodyF' : 'bodyM';
        put(shape.body1, prox, (p) => (hide[prox.refs[p * 3]] + hide[prox.refs[p * 3 + 1]] + hide[prox.refs[p * 3 + 2]] >= 3 ? 1 : 0));
        put('body2', P.fitted.proxy741, null);
        for (const c of this.wearOf(e)) { put(`${c}0`, P.fitted[c], null); put(`${c}1`, P.fitted[c], null); }
        for (const kind of this.propsOf(e)) put(`p_${kind}`, this.propF[kind], null);
        shape.worn = this.wornKey(e);
        // face parts
        for (const lv of ['face0', 'face1']) {
            const p = this.pieces.get(lv), pos = new Float32Array(p.nv * 3), nrm = new Float32Array(p.nv * 3);
            for (const gp of p.parts) {
                const f = gp.f, pts = fit(f, V, S.pts);
                normalsOf(pts, f.map, gp.idx, S.acc, S.nrm);
                for (let i = 0; i < gp.nv; i++) { const v = f.map[i] * 3; for (let c = 0; c < 3; c++) { pos[(gp.at + i) * 3 + c] = pts[v + c]; nrm[(gp.at + i) * 3 + c] = S.nrm[i * 3 + c]; } }
            }
            p.setShape(index, pos, nrm, null);
        }
        this.rig(shape);
        return shape;
    }
    // Which vertices of the base mesh an entry's clothes cover (S.hide). A sleeve or a leg
    // worn short uncovers the limb a little above where the cloth ends; no top uncovers
    // everything above the waist.
    hidden(e) {
        const P = this.pack, M = this.mask, hide = this.scratch.hide.fill(0);
        const cover = (c) => { if (!c) return; const d = P.fitted[c].del; for (let k = 0; k < d.length; k += 2) hide.fill(1, d[k], d[k + 1] + 1); };
        cover(e.outfit);
        const of = OUTFIT[e.outfit] || {}, sl = e.sleeve > 0 && e.sleeve < (of.sleeve || 1) ? e.sleeve : 0, lg = e.leg > 0 && e.leg < (of.leg || 1) ? e.leg : 0;
        if (sl || lg || e.bare) for (let v = 0; v < P.nBase; v++) {
            if (!hide[v]) continue;
            if (sl && M.arm[v] > sl - 0.05) hide[v] = 0;
            else if (lg && M.leg[v] > lg - 0.05) hide[v] = 0;
            else if (e.bare && M.leg[v] < 0.02 && M.torso[v] > 0.3) hide[v] = 0;
        }
        cover(e.shoes);
        return hide;
    }
    // What a look's style says one of the four has on is written to their entry (there is
    // one of each in the world): the cut, the colours, hat, glasses, bag and mask, hair and
    // beard, the layer of ink. The body's rows follow; the hair is grown again if it changed.
    dress(entry, st, hair) {
        const o = entry.own, sh = this.shapes[entry.shape];
        if (!o || !sh) return;
        entry.outfit = st.mesh && entry.wearable.includes(st.mesh) ? st.mesh : o.outfit;
        entry.shoes = st.shoes && entry.shoesAll.includes(st.shoes) ? st.shoes : o.shoes;
        if (st.plain) Object.assign(entry, o, { outfit: entry.outfit, shoes: entry.shoes, sleeve: 0, leg: st.leg || 0, bare: false, ink: undefined, hatColor: undefined, covered: 0 });
        else {
            entry.top = st.top ?? null; entry.bottom = st.bottom ?? null; entry.shoeColor = st.shoeColor ?? null;
            entry.sleeve = st.sleeve || 0; entry.leg = st.leg || 0; entry.bare = !!st.bare && !entry.female;
            entry.props = (st.props || []).filter((p) => entry.propsAll.includes(p.kind));
            entry.hat = st.hat || null; entry.hatColor = st.hatColor;
            entry.covered = st.covered || 0;      // 1: a mask over the mouth (no beard strands), 2: over the whole head (no hair)
            entry.hairStyle = st.hairStyle || o.hairStyle; entry.hairColor = st.hairColor ?? o.hairColor; entry.browColor = st.browColor ?? entry.hairColor;
            entry.brow = st.brow ?? o.brow; entry.beard = st.beard || o.beard; entry.stubble = st.stubble ?? o.stubble;
            entry.ink = st.ink;
        }
        this.redress(sh);
        if (hair) hair.restyle(sh);
    }
    wornKey(e) { return `${e.outfit}|${e.shoes}|${e.sleeve || 0}|${e.leg || 0}|${e.bare ? 1 : 0}`; }
    // One of the four who can be played has changed clothes (their entry says into what):
    // the body's rows are marked again with what the clothes now cover. Nothing is built;
    // the rows that changed are sent to the card on their own.
    redress(shape) {
        const e = shape.entry, key = this.wornKey(e);
        if (shape.worn === key) return false;
        shape.worn = key;
        const hide = this.hidden(e), P = this.pack;
        const mark = (name, of) => {
            const p = this.pieces.get(name), d = p.data, row = p.slotOf.get(shape.index), o = row * W * 4, map = p.map;
            for (let i = 0; i < p.nv; i++) { const w = d[o + i * 4 + 3], on = w >= 4194304, want = !!of(map[i]); if (on !== want) d[o + i * 4 + 3] = w + (want ? 4194304 : -4194304); }
            this.pending.push(p.tex, row, p.rows);
        };
        mark('body0', (v) => hide[v]);
        const prox = e.body.sex < 0.5 ? P.fitted.female1605 : P.fitted.male1591;
        mark(shape.body1, (p) => (hide[prox.refs[p * 3]] + hide[prox.refs[p * 3 + 1]] + hide[prox.refs[p * 3 + 2]] >= 3 ? 1 : 0));
        return true;
    }
    // Rows of a data texture that changed in play go to the card by themselves (the whole
    // texture is tens of megabytes); without a renderer to do it, the whole texture goes.
    flush() {
        const q = this.pending, r = this.renderer;
        for (let i = 0; i < q.length; i += 3) {
            const tex = q[i];
            if (r && r.copyTextureToTexture && this.frame > 4) { _box.min.set(0, q[i + 1]); _box.max.set(tex.image.width, q[i + 1] + q[i + 2]); _at.set(0, q[i + 1]); r.copyTextureToTexture(tex, tex, _box, _at); }
            else tex.needsUpdate = true;
        }
        q.length = 0;
    }
    // The skeleton of a shape at rest: where each bone starts and how it is turned, the
    // lengths the solver in figure.js needs, and landmarks of the head for hair and hats.
    rig(shape) {
        const P = this.pack, J = shape.J, nb = P.bones.length + 2;
        const rest = shape.rest = new Float32Array(nb * 7);      // position, quaternion
        const set = (b, p, q) => { rest[b * 7] = p.x; rest[b * 7 + 1] = p.y; rest[b * 7 + 2] = p.z; rest[b * 7 + 3] = q.x; rest[b * 7 + 4] = q.y; rest[b * 7 + 5] = q.z; rest[b * 7 + 6] = q.w; };
        const I = new THREE.Quaternion();
        const B = this.bone;
        const hipC = new THREE.Vector3().addVectors(J['l-upper-leg'], J['r-upper-leg']).multiplyScalar(0.5);
        set(B.Root, hipC, I); set(B.pelvis, hipC, I);
        set(B.spine_01, J['spine-4'], I); set(B.spine_02, J['spine-3'], I); set(B.spine_03, J['spine-2'], I);
        set(B.neck_01, J.neck, I); set(B.head, J.head, I);
        set(B.eye_l, J['l-eye'], I); set(B.eye_r, J['r-eye'], I);
        const d = shape.dims = { hipC, hipH: shape.hipH, sp1: J['spine-4'].clone().sub(hipC), sp2: J['spine-3'].clone().sub(J['spine-4']), sp3: J['spine-2'].clone().sub(J['spine-3']), neck: J.neck.clone().sub(J['spine-2']), head: J.head.clone().sub(J.neck),
            eye: [J['l-eye'].clone().sub(J.head), J['r-eye'].clone().sub(J.head)], headTop: J['head-2'].y - J.head.y, arm: {}, leg: {}, fingers: {} };
        // a chain: every bone's frame has -y along the bone, turned from its parent's by the smallest rotation
        const chain = (names, joints, q0, d0) => {
            const q = q0.clone(), dir = d0.clone(), out = [];
            names.forEach((n, k) => {
                const a = J[joints[k]], b = J[joints[k + 1]];
                _v.subVectors(b, a).normalize();
                q.premultiply(_q.setFromUnitVectors(dir, _v)); dir.copy(_v);
                if (n) set(B[n], a, q);
                out.push({ q: q.clone(), len: a.distanceTo(b), dir: dir.clone() });
            });
            return out;
        };
        for (const [sd, t] of [['l', 1], ['r', -1]]) {
            set(B[`clavicle_${sd}`], J[`${sd}-clavicle`], I);
            const arm = chain([`upperarm_${sd}`, `lowerarm_${sd}`, `hand_${sd}`], [`${sd}-shoulder`, `${sd}-elbow`, `${sd}-hand`, `${sd}-hand-3`], I, DOWN);
            d.arm[t] = { clav: J[`${sd}-clavicle`].clone().sub(J['spine-2']), sh: J[`${sd}-shoulder`].clone().sub(J[`${sd}-clavicle`]), upper: arm[0].len, fore: arm[1].len, palm: arm[2].len * 0.9, handQ: arm[1].q.clone().invert().multiply(arm[2].q) };
            const fn = ['thumb', 'index', 'middle', 'ring', 'pinky'];
            d.fingers[t] = fn.map((f, k) => {
                const js = [1, 2, 3, 4].map((m) => `${sd}-finger-${k + 1}-${m}`);
                const c = chain([`${f}_01_${sd}`, `${f}_02_${sd}`, `${f}_03_${sd}`], js, arm[2].q, arm[2].dir);
                // each joint in its parent's frame (the hand's for the first)
                const hp = J[`${sd}-hand`];
                return c.map((seg, m) => {
                    const pq = m === 0 ? arm[2].q : c[m - 1].q, pp = m === 0 ? hp : J[js[m - 1]];
                    return { bone: B[`${f}_0${m + 1}_${sd}`], off: J[js[m]].clone().sub(pp).applyQuaternion(pq.clone().invert()), q: pq.clone().invert().multiply(seg.q), axis: new THREE.Vector3(0, 0, 1).applyQuaternion(arm[2].q).applyQuaternion(seg.q.clone().invert()) };
                });
            });
            const leg = chain([`thigh_${sd}`, `calf_${sd}`], [`${sd}-upper-leg`, `${sd}-knee`, `${sd}-ankle`], I, DOWN);
            set(B[`foot_${sd}`], J[`${sd}-ankle`], I); set(B[`ball_${sd}`], J[`${sd}-foot-1`], I);
            d.leg[t] = { hip: J[`${sd}-upper-leg`].clone().sub(hipC), thigh: leg[0].len, shin: leg[1].len, ankle: J[`${sd}-ankle`].y, ball: J[`${sd}-foot-1`].clone().sub(J[`${sd}-ankle`]), toe: J[`${sd}-toe-2-4`].clone().sub(J[`${sd}-foot-1`]) };
        }
        return shape;
    }

    // -------------------------------------------------------------- every frame
    begin(time) {
        this.uTime.value = time; this.list.length = 0;
        // (round 25) a new offset for cut-out edges every frame while temporal anti-aliasing is on (R2 sequence)
        const on = this.temporal ? !!this.temporal() : false, d = this.uDith.value, k = (this.frame % 64) + 1;
        if (on) d.set((k * 0.7548776662 % 1) * 64, (k * 0.5698402910 % 1) * 64, 1); else d.set(0, 0, 0);
    }
    submit(fig) { this.list.push(fig); }

    // Choose levels, write bones and instances. cam: THREE.Camera (or null: everyone near).
    end(cam) {
        const q = this.q, list = this.list;
        for (const p of this.meshes) p.n = 0;
        const cp = cam ? cam.position : null;
        let n = 0;
        for (const f of list) { f._d = cp ? Math.hypot(f.f.pelvis.p.x - cp.x, f.f.pelvis.p.y - cp.y, f.f.pelvis.p.z - cp.z) : n++; }
        // the nearest get the most; a little stickiness so nobody flickers between levels
        list.sort(BY_D);
        let n0 = 0, n1 = 0, row = 0;
        const st = this.stats; st.l0 = st.l1 = st.l2 = 0;
        const hd = this.hd;
        if (hd) hd.begin(this.renderer);
        // (round 9) the distances by the size a person has on the screen: the camera's zoom and the frame floor (world/lod.js)
        if (cam && cam.isPerspectiveCamera) lodCamera(cam);
        const lk = lodK(), d0 = q.d0 * lk, d1 = q.d1 * lk;
        // (round 20) the camera's pass draws only the figures it can see (render/instcull.js camTest: a widened frustum
        // and the occlusion picture, checked again when the frame is drawn): those are written first, the rest after
        // them for the shadows (and their levels are chosen after the seen ones')
        const ct = this.camCull && cam ? this.camCull.begin(cam) : null, hid = this._hid || (this._hid = []);
        hid.length = 0;
        for (let pass = 0; pass < 2; pass++) {
        for (const f of pass ? hid : list) {
            if (row >= MAXFIG) break;
            if (!pass && ct && ct.test(f.f.pelvis.p.x, f.f.pelvis.p.y, f.f.pelvis.p.z, 2.2)) { hid.push(f); continue; }
            // (round 22: written out: a small function made for every person every frame, and a text made to count the
            // level, were two objects a person a frame for the collector)
            let lv = 2;
            if (f.detail > 0 && n0 < q.n0 && f._d < d0 * (f.lod === 0 ? 1.12 : 1) * (f.hero ? 3 : 1)) lv = 0;
            else if (f.detail > 0 && n1 < q.n1 && f._d < d1 * (f.lod === 1 ? 1.12 : 1)) lv = 1;
            if (lv === 0) n0++; else if (lv === 1) n1++;
            if (lv === 0 && f.lod !== 0) { f.lod = 0; f.bones(); }      // (its fingers were not worked out while it was further off)
            f.lod = lv; if (lv === 0) st.l0++; else if (lv === 1) st.l1++; else st.l2++;
            // (round 25) the 2048 px skin of the pool, for the nearest (seen) few only: the layer, or 0
            f.hdLayer = lv === 0 && hd && !pass ? hd.slotFor(f.h.skinLayer) : 0;
            this.writeBones(f, row);
            this.writeInstances(f, row, lv);
            f.row = row++;
        }
        if (!pass) { for (const p of this.meshes) p.nCam = ct ? p.n : -1; st.nCam = row; }
        }
        this.boneTex.needsUpdate = true;
        if (this.pending.length) this.flush();
        this.frame++;
        let tris = 0, draws = 0;
        for (const p of this.meshes) {
            p.geometry.instanceCount = p.n;
            p.mesh.visible = p.n > 0 || this.frame < 4;       // the first frames draw everything once so every program exists
            if (p.n) { p.ib.clearUpdateRanges(); p.ib.addUpdateRange(0, p.n * STRIDE); p.ib.needsUpdate = true; tris += p.n * p.tris; draws++; }
        }
        st.tris = tris; st.draws = draws; st.n = row; st.hd = hd ? hd.stats.used : 0;
    }
    // (round 20) the camera's pass (on) draws the seen figures only; the shadows and the mirror draw them all
    camApply(on) {
        for (const p of this.meshes) {
            const k = on && p.nCam >= 0 ? p.nCam : p.n;
            p.geometry.instanceCount = k;
            p.mesh.visible = k > 0 || this.frame < 4;
        }
    }

    writeBones(f, row) {
        const sh = f.h.shape, rest = sh.rest, cur = f.bf, out = this.bones, nb = this.pack.bones.length + 2, o0 = row * NB * 12;
        const list = f.lod === 0 ? null : this.coarse, n = list ? list.length : nb;
        const S = f.bodyScale || null;      // (round 30: the player's girth, 3 x 3 a bone in its rest pose, from game/body.js; null for everyone else)
        for (let k = 0; k < n; k++) {
            const b = list ? list[k] : k;
            const c = b * 7, r = b * 7;
            // q = cur * conj(rest)
            const ax = cur[c + 3], ay = cur[c + 4], az = cur[c + 5], aw = cur[c + 6], bx = -rest[r + 3], by = -rest[r + 4], bz = -rest[r + 5], bw = rest[r + 6];
            const x = ax * bw + aw * bx + ay * bz - az * by, y = ay * bw + aw * by + az * bx - ax * bz, z = az * bw + aw * bz + ax * by - ay * bx, w = aw * bw - ax * bx - ay * by - az * bz;
            const xx = x * x, yy = y * y, zz = z * z, xy = x * y, xz = x * z, yz = y * z, wx = w * x, wy = w * y, wz = w * z;
            let m00 = 1 - 2 * (yy + zz), m01 = 2 * (xy - wz), m02 = 2 * (xz + wy), m10 = 2 * (xy + wz), m11 = 1 - 2 * (xx + zz), m12 = 2 * (yz - wx), m20 = 2 * (xz - wy), m21 = 2 * (yz + wx), m22 = 1 - 2 * (xx + yy);
            if (S) {
                // the turn times the girth (about the bone's rest joint): M = R S
                const s = b * 9, s0 = S[s], s1 = S[s + 1], s2 = S[s + 2], s3 = S[s + 3], s4 = S[s + 4], s5 = S[s + 5], s6 = S[s + 6], s7 = S[s + 7], s8 = S[s + 8];
                const a0 = m00, a1 = m01, a2 = m02, b0 = m10, b1 = m11, b2 = m12, c0 = m20, c1 = m21, c2 = m22;
                m00 = a0 * s0 + a1 * s3 + a2 * s6; m01 = a0 * s1 + a1 * s4 + a2 * s7; m02 = a0 * s2 + a1 * s5 + a2 * s8;
                m10 = b0 * s0 + b1 * s3 + b2 * s6; m11 = b0 * s1 + b1 * s4 + b2 * s7; m12 = b0 * s2 + b1 * s5 + b2 * s8;
                m20 = c0 * s0 + c1 * s3 + c2 * s6; m21 = c0 * s1 + c1 * s4 + c2 * s7; m22 = c0 * s2 + c1 * s5 + c2 * s8;
            }
            const px = rest[r], py = rest[r + 1], pz = rest[r + 2], o = o0 + b * 12;
            out[o] = m00; out[o + 1] = m01; out[o + 2] = m02; out[o + 3] = cur[c] - (m00 * px + m01 * py + m02 * pz);
            out[o + 4] = m10; out[o + 5] = m11; out[o + 6] = m12; out[o + 7] = cur[c + 1] - (m10 * px + m11 * py + m12 * pz);
            out[o + 8] = m20; out[o + 9] = m21; out[o + 10] = m22; out[o + 11] = cur[c + 2] - (m20 * px + m21 * py + m22 * pz);
        }
    }

    writeInstances(f, row, lv) {
        const h = f.h, sh = h.shape, e = sh.entry, ghost = f.ghost ? 1 : 0;
        const wet = Math.min(1, f.wet || 0);
        const put = (name, fill) => {
            const p = this.pieces.get(name), o = p.add();
            if (o < 0) return;
            const a = p.inst;
            a[o] = p.slotOf.get(sh.index); a[o + 1] = row; a[o + 2] = ghost; a[o + 3] = 0;
            a[o + 4] = wet; a[o + 5] = 0; a[o + 6] = h.seed; a[o + 7] = sh.k / this.pack.unit;
            fill(a, o);
        };
        const X = f.expr, of = OUTFIT[e.outfit] || OUTFIT.male_casualsuit02;
        // (a sleeve or a leg worn shorter than it was cut; 0: as cut)
        const sl = h.sleeve > 0 && h.sleeve < of.sleeve ? h.sleeve : 0, lg = h.leg > 0 && h.leg < of.leg ? h.leg : 0;
        const skin = (a, o) => {
            a[o + 5] = h.skinLayer;
            a[o + 8] = h.skinTint[0]; a[o + 9] = h.skinTint[1]; a[o + 10] = h.skinTint[2]; a[o + 11] = h.age;
            a[o + 12] = h.hair[0]; a[o + 13] = h.hair[1]; a[o + 14] = h.hair[2]; a[o + 15] = h.stubble;
            if (lv === 0 && f.hdLayer > 1) a[o + 3] = -f.hdLayer;      // (round 25: the pool's 2048 px skin)
            if (lv === 2) {
                a[o + 3] = 1;
                a[o + 16] = h.top[0]; a[o + 17] = h.top[1]; a[o + 18] = h.top[2]; a[o + 19] = 0;
                a[o + 20] = h.bottom[0]; a[o + 21] = h.bottom[1]; a[o + 22] = h.bottom[2]; a[o + 23] = h.shoeLum;
                a[o + 24] = h.bare ? 0 : sl || of.sleeve; a[o + 25] = 0.12; a[o + 26] = lg || of.leg; a[o + 27] = h.scalp;
            } else {
                for (let k = 0; k < 8; k++) a[o + 16 + k] = X[k];
                a[o + 24] = h.scar; a[o + 25] = h.tattoo + (h.bare ? 16 : 0); a[o + 26] = h.freckles; a[o + 27] = h.scalp;
            }
        };
        if (lv === 0) put('body0', skin); else if (lv === 1) put(sh.body1, skin); else put('body2', skin);
        if (lv < 2) {
            const cloth = (name) => (a, o) => {
                a[o + 5] = this.clothLayer[name];
                a[o + 8] = h.top[0]; a[o + 9] = h.top[1]; a[o + 10] = h.top[2]; a[o + 11] = h.topA;
                a[o + 12] = h.bottom[0]; a[o + 13] = h.bottom[1]; a[o + 14] = h.bottom[2]; a[o + 15] = h.bottomA;
                a[o + 16] = h.shoe[0]; a[o + 17] = h.shoe[1]; a[o + 18] = h.shoe[2]; a[o + 19] = h.shoeA;
                a[o + 20] = sl; a[o + 21] = lg; a[o + 22] = h.bare;
                // (round 25) the fabrics (+1) of the top, the bottom, the shoes and the rest, for the close-up weave
                const fb = FABRIC[e.outfit];
                a[o + 23] = fb ? fb[0] + 1 : 0; a[o + 24] = fb ? fb[1] + 1 : 0; a[o + 25] = FAB_SHOES + 1; a[o + 26] = FAB_HAT + 1; a[o + 27] = f.bodyDirt || 0;      // (round 30: grime on the player's clothes, game/body.js)
            };
            for (const c of [e.outfit, e.shoes]) if (c) put(`${c}${lv}`, cloth(c));
            if (e.hat === 'fedora') { const fill = cloth('fedora'); put(`fedora${lv}`, (a, o) => { fill(a, o); if (h.hatC) { a[o + 16] = h.hatC[0]; a[o + 17] = h.hatC[1]; a[o + 18] = h.hatC[2]; a[o + 19] = 1; } }); }
        }
        if (f._d < 70) for (const pr of h.props) {
            put(`p_${pr.kind}`, (a, o) => {
                a[o + 5] = this.clothLayer.fedora;
                for (let k = 0; k < 3; k++) { a[o + 8 + k] = pr.c[0][k]; a[o + 12 + k] = pr.c[1][k]; a[o + 16 + k] = pr.c[2][k]; }
                a[o + 11] = 1; a[o + 15] = 1; a[o + 19] = 1;
                for (let k = 20; k < 28; k++) a[o + k] = 0;
            });
        }
        if (lv < 2) {
            put(lv === 0 ? 'face0' : 'face1', (a, o) => {
                a[o + 8] = 1; a[o + 9] = 1; a[o + 10] = 1; a[o + 11] = 0;
                a[o + 12] = h.brow[0]; a[o + 13] = h.brow[1]; a[o + 14] = h.brow[2]; a[o + 15] = 0;
                for (let k = 0; k < 8; k++) a[o + 16 + k] = lv === 0 ? X[k] : 0;
                a[o + 24] = h.eye; a[o + 25] = h.browStyle; a[o + 26] = 0; a[o + 27] = 0;
            });
        }
    }

    // what a figure needs to know about its roster entry (colours as linear rgb)
    look(entry, over = {}) {
        const lin = (hex) => { _c.setHex(hex); return [_c.r, _c.g, _c.b]; };
        const sh = this.shapes[entry.shape], of = OUTFIT[entry.outfit] || {};
        const top = over.shirt ?? entry.top, bottom = over.pants ?? entry.bottom, shoe = over.shoes ?? entry.shoeColor;
        const shoeC = shoe !== undefined && shoe !== null ? lin(shoe) : [0.03, 0.03, 0.035];
        const tone = entry.tone || [1, 1, 1], dark = [6, 7, 10, 11, 14, 15].includes(entry.skin), bareC = dark ? [0.2 * tone[0], 0.115 * tone[1], 0.075 * tone[2]] : [0.62 * tone[0], 0.42 * tone[1], 0.32 * tone[2]];
        return {
            shape: sh, seed: (entry.seed ?? entry.shape * 0.137) % 1, skinLayer: entry.skin, skinTint: entry.tone || [1, 1, 1], age: entry.body.age,
            hair: lin(over.hair ?? entry.hairColor), stubble: entry.stubble || 0, scalp: entry.scalp ?? hairCap(entry.hairStyle), freckles: entry.freckles || 0,
            top: entry.bare || of.bare ? bareC : lin(top ?? of.top ?? 0x808080), topA: top !== undefined && top !== null ? 1 : 0, bottom: lin(bottom ?? of.bottom ?? 0x404040), bottomA: bottom !== undefined && bottom !== null ? 1 : 0,
            shoe: shoeC, shoeA: shoe !== undefined && shoe !== null ? 1 : 0, shoeLum: (shoeC[0] + shoeC[1] + shoeC[2]) / 3,
            brow: lin(entry.browColor ?? entry.hairColor), eye: entry.eye || 0, browStyle: entry.brow || 0, scar: (entry.scar ? entry.scarAt || 1 : 0) + 0.98 * c01(entry.faceLines || 0), tattoo: entry.ink !== undefined ? 2 + entry.ink : entry.tattoo ? 1 : 0,
            sleeve: entry.sleeve || 0, leg: entry.leg || 0, bare: entry.bare || of.bare ? 1 : 0, hatC: typeof entry.hatColor === 'number' ? lin(entry.hatColor) : null,
            props: (over.props || entry.props || []).filter((p) => this.propF[p.kind]).map((p) => ({ kind: p.kind, c: [lin(p.c[0]), lin(p.c[1] ?? p.c[0]), lin(p.c[2] ?? p.c[1] ?? p.c[0])] })),
        };
    }
}

void _v2; void _q2;
