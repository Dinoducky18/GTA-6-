// Hair. A head of hair is 256 guide strands of ten points each: up to 192 on the scalp
// (or gathered into a tail, a bun, braids) and up to 64 of beard. Their rest shape is
// grown per person from the scalp of his own head mesh by the rules of his style
// (length, how it is combed, how it falls, curls). What is drawn is thousands of thin
// ribbons, each laid between a guide and two of its neighbours in the vertex shader,
// which only needs the guides' points in a texture: no vertex buffers at all.
//
// Levels of detail, all from the same guides so the outline never changes:
//   strands  the nearest heads (by quality: 0 to 4): up to 5,000 ribbons a head, guides
//            simulated on the CPU every frame (gravity, the head's movement, wind,
//            stiffness by style, collision with head, neck, shoulders and chest)
//   cards    other near heads: a few hundred wide ribbons with streaks cut out of them,
//            guides at rest (they turn with the head)
//   shell    further off: under a hundred wide opaque ribbons that close into a surface
//   cap      beyond that only the hair painted on the scalp by the skin shader is left
// The count of strands shrinks and their width grows with distance, so the step from
// one level to the next is not seen.
//
// Shading is in one marked block (PEOPLE-LIGHT-EXTRA): two highlights along the strand
// (Kajiya-Kay), darker towards the roots where hair shadows itself, root to tip colour.

import * as THREE from 'three';

const NP = 10, NG = 256, NGH = 192, GW = 1024;      // points a guide, guides a head (192 hair + 64 beard), texture width (64 guides a row)
const ROWS = NG / 64, SETS = 128;
const FAR = 6;      // metres from the camera past which a head's hair is simulated one step a frame at most
const HSTEP = 1 / 60, STEPCAP = 0.066, MINSTEP = 0.012, TWOSTEP = 0.07, JUMP_DT = 0.12, GRAV = 9.8, FTL = 0.6;      // a step of 1/60 s at 60 frames a second (the same at 30: two); never one under 0.012 s (the time waits for the next frame) or a frame of more than 0.066 s; two steps from 0.05 s; the frame length (s) after which the hair starts again; gravity; how much of a pull the point before gives back
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _c = new THREE.Color();
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const hash = (n) => { const x = Math.sin(n * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };

// ------------------------------------------------------------------ styles
// len: metres (for a head of average size); lay: 0 stands off the scalp .. 1 lies along it;
// comb: which way it is combed; fall: how soon it hangs; stiff: [root, tip] 0 limp .. 1 rigid;
// curl: [radius, turns]; clump: 0 loose .. 1 ropes; frizz; n: strands at full detail (of the head's
// budget); cap: the painted scalp (0.5 a full head of hair, +1 for a faint shadow only); vol: drawn far off
const STYLES = {
    short: { len: 0.038, side: 0.6, lay: 0.6, comb: 'fwd', fall: 0.5, stiff: [1, 0.92], curl: [0.0008, 2], clump: 0.25, frizz: 0.003, cap: 0.5, n: 0.8 },
    cropped: { len: 0.014, side: 0.8, lay: 0.35, comb: 'down', fall: 0.2, stiff: [1, 1], curl: [0.0006, 2], clump: 0.1, frizz: 0.002, cap: 0.5, n: 0.6 },
    buzz: { len: 0.006, side: 1, lay: 0.2, comb: 'down', fall: 0, stiff: [1, 1], curl: [0, 0], clump: 0, frizz: 0.001, cap: 0.5, n: 0.5 },
    bald: { len: 0, cap: 1.56, n: 0 },
    receding: { len: 0.03, side: 0.6, lay: 0.6, comb: 'back', fall: 0.4, stiff: [1, 0.92], curl: [0.0008, 2], clump: 0.25, frizz: 0.003, cap: 0.58, recede: 0.3, n: 0.6 },
    afro: { len: 0.085, side: 1, lay: 0, comb: 'out', fall: 0, stiff: [1, 0.8], curl: [0.007, 5], clump: 0.35, frizz: 0.012, cap: 0.5, n: 1, vol: 1 },
    curls: { len: 0.13, side: 0.9, lay: 0.3, comb: 'part', fall: 1.1, stiff: [0.9, 0.12], curl: [0.01, 3.2], clump: 0.6, frizz: 0.006, cap: 0.5, n: 1, vol: 1 },
    long: { len: 0.4, side: 0.95, lay: 0.85, comb: 'part', fall: 2.4, stiff: [0.8, 0.012], curl: [0.002, 1.2], clump: 0.3, frizz: 0.004, cap: 0.5, n: 1, vol: 1 },
    bob: { len: 0.2, side: 1, lay: 0.85, comb: 'part', fall: 2.6, stiff: [0.85, 0.05], curl: [0.0015, 1], clump: 0.25, frizz: 0.003, cap: 0.5, n: 1, vol: 1, tuck: 0.6 },
    fringe: { len: 0.075, side: 0.8, lay: 0.8, comb: 'fwd', fall: 1.6, stiff: [0.95, 0.5], curl: [0.001, 1], clump: 0.3, frizz: 0.003, cap: 0.5, n: 0.9, vol: 1 },
    ponytail: { len: 0.1, side: 1, lay: 1, comb: 'gather', gather: [[0, 0.22, -1]], fall: 0, stiff: [1, 1], curl: [0.0005, 1], clump: 0.2, frizz: 0.002, cap: 0.5, n: 1, vol: 1, tail: { n: 56, len: 0.3, stiff: [0.7, 0.02], spread: 0.02, clump: 0.5 } },
    bun: { len: 0.1, side: 1, lay: 1, comb: 'gather', gather: [[0, 0.55, -0.85]], fall: 0, stiff: [1, 1], curl: [0.0005, 1], clump: 0.2, frizz: 0.002, cap: 0.5, n: 1, vol: 1, tail: { n: 56, len: 0.16, ball: 0.042 } },
    braids: { len: 0.1, side: 1, lay: 1, comb: 'gather', gather: [[0.8, -0.25, -0.6], [-0.8, -0.25, -0.6]], fall: 0, stiff: [1, 1], curl: [0.0005, 1], clump: 0.3, frizz: 0.002, cap: 0.5, n: 1, vol: 1, tail: { n: 28, len: 0.3, stiff: [0.75, 0.05], spread: 0.007, clump: 0.9, rope: [0.009, 7] } },
    dreads: { len: 0.3, side: 1, lay: 0.7, comb: 'back', fall: 2.0, stiff: [0.85, 0.06], curl: [0.0035, 9], clump: 0.97, frizz: 0.002, cap: 0.5, n: 1, vol: 1 },
    mohawk: { len: 0.11, side: 0, lay: 0, comb: 'out', fall: 0, stiff: [1, 0.85], curl: [0.001, 1], clump: 0.4, frizz: 0.004, cap: 1.5, strip: 0.2, n: 0.6, vol: 1 },
    undercut: { len: 0.1, side: 0.05, lay: 0.75, comb: 'side', fall: 1.4, stiff: [0.95, 0.35], curl: [0.001, 1], clump: 0.3, frizz: 0.003, cap: 0.5, topOnly: 0.42, n: 0.8, vol: 1 },
};
const BEARDS = {
    none: null, stubble: null,
    moustache: { len: 0.013, zone: 'lip', lay: 0.75, clump: 0.2, curl: [0.0008, 2], n: 0.1 },
    goatee: { len: 0.022, zone: 'chin', lay: 0.6, clump: 0.25, curl: [0.001, 2], n: 0.15 },
    shortbeard: { len: 0.009, zone: 'all', lay: 0.88, clump: 0.04, curl: [0.0006, 2], n: 1.2, thin: 0.6 },
    fullbeard: { len: 0.05, zone: 'all', lay: 0.6, clump: 0.3, curl: [0.003, 3], n: 0.6 },
};
export const HAIR_STYLE_NAMES = Object.keys(STYLES), BEARD_NAMES = Object.keys(BEARDS);
// what the skin shader paints on the scalp for a style
export function hairCap(style) { return (STYLES[style] || STYLES.short).cap; }

// ------------------------------------------------------------------ shaders
const hairVertex = (pts, direct) => /* glsl */`
    const int NPTS = ${pts};
    int vid = gl_VertexID, vps = NPTS * 2;
    float sN = float(vid / vps); int pt = (vid % vps) / 2; float sd = float(vid & 1) * 2.0 - 1.0;
    float t = float(pt) / float(NPTS - 1), seed = aH1.w;
    float r1 = hHash(sN * 1.37 + seed), r2 = hHash(sN * 2.71 + seed * 3.1), r3 = hHash(sN * 0.83 + seed * 7.7), r4 = hHash(sN * 3.11 + seed);
    float nG = max(aH1.y, 1.0), gi = mod(sN, nG), gA = aH1.z + gi;
    int nrow = int(gi + 0.5), ncol = int(aH1.x + 0.5) * 8, nk = int(r3 * 5.999);
    float gB = aH1.z + texelFetch(uNbr, ivec2(ncol + nk, nrow), 0).r * 255.0, gC = aH1.z + texelFetch(uNbr, ivec2(ncol + (nk + 1) % 6, nrow), 0).r * 255.0;
    int row0 = int(aH0.x + 0.5);
    float gp = t * ${(NP - 1).toFixed(1)};
    ${direct ? `int i0 = pt;
    vec3 pA = hGuide(gA, i0, row0), pB = hGuide(gB, i0, row0), pC = hGuide(gC, i0, row0);
    vec3 tan = hGuide(gA, min(i0 + 1, ${NP - 1}), row0) - hGuide(gA, max(i0 - 1, 0), row0);`
        : `int i0 = int(floor(gp)), i1 = min(i0 + 1, ${NP - 1}); float fr = gp - float(i0);
    vec3 a0 = hGuide(gA, i0, row0), a1 = hGuide(gA, i1, row0);
    vec3 pA = mix(a0, a1, fr), pB = mix(hGuide(gB, i0, row0), hGuide(gB, i1, row0), fr), pC = mix(hGuide(gC, i0, row0), hGuide(gC, i1, row0), fr);
    vec3 tan = i0 == i1 ? a0 - hGuide(gA, i0 - 1, row0) : a1 - a0;`}
    float su = sqrt(r1), clump = aH2.w;
    vec3 wgt = vec3(1.0 - su, su * (1.0 - r2), su * r2);
    // (round 26) a strand is laid between a guide and two of its neighbours; where the neighbours have parted from it
    // (either side of a parting, a lock fallen the other way, the edge of a hat) it keeps to its own guide instead of
    // spanning the gap: those spans were the stray lines across faces and necks
    // (how far apart they are here against how far apart their roots are: hair that lies together stays together)
    vec3 rA = hGuide(gA, 0, row0);
    float bB = length(hGuide(gB, 0, row0) - rA) * 1.6 + 0.012, bC = length(hGuide(gC, 0, row0) - rA) * 1.6 + 0.012;
    float gapB = 1.0 - smoothstep(bB, bB * 1.8, length(pB - pA)), gapC = 1.0 - smoothstep(bC, bC * 1.8, length(pC - pA));
    wgt.y *= gapB; wgt.z *= gapC; wgt.x = 1.0 - wgt.y - wgt.z;
    wgt = mix(wgt, vec3(1.0, 0.0, 0.0), clump * smoothstep(0.0, 0.5, t + clump * 0.5));
    vec3 hp = wgt.x * pA + wgt.y * pB + wgt.z * pC;
    tan = normalize(tan + vec3(0.0, 1e-5, 0.0));
    // curls, the twist of a rope, flyaway hairs
    vec3 n1 = normalize(cross(tan, vec3(0.31, 0.2, 0.93))), n2 = cross(tan, n1);
    float ph = t * aH4.w * 6.2832 + (clump > 0.8 ? r4 * 6.2832 : r1 * 6.2832 * (1.0 - clump));
    float rad = aH3.w * smoothstep(0.0, 0.2, t) * (clump > 0.8 ? 0.35 + 0.65 * r2 : 1.0);
    hp += (n1 * cos(ph) + n2 * sin(ph)) * rad;
    tan = normalize(tan + (n2 * cos(ph) - n1 * sin(ph)) * rad * aH4.w * 0.6 / max(aH5.y, 0.02));
    hp += (vec3(hHash(sN + float(pt) * 13.1), hHash(sN * 1.7 + float(pt) * 5.3), hHash(sN * 2.3 + float(pt) * 7.9)) - 0.5) * aH5.x * t;
    vec3 nrm = normalize(hp - aH6.xyz);
    if (aH0.y >= 0.0) {
        mat4 hm = hBone(${'${HEAD}'}.0, int(aH0.y + 0.5));
        hp = (hm * vec4(hp, 1.0)).xyz; tan = mat3(hm) * tan; nrm = mat3(hm) * nrm;
    } else hp += aH4.xyz;
    vec3 toCam = cameraPosition - hp; float dist = length(toCam);
    vec3 sdir = normalize(cross(tan, toCam));
    float w0 = aH0.w * (1.0 - 0.55 * t * t), w = max(w0, uPix * dist * 1.5);
    hp += sdir * sd * w * 0.5;
    vHair = vec4(t, sd, w0 / w, r4); vHc0 = aH2.rgb; vHc1 = aH3.rgb;
    vHt = normalize((viewMatrix * vec4(tan, 0.0)).xyz);
    bool gone = sN >= aH0.z || aH5.w > 0.5;`;
const HAIR_VERT_DECL = /* glsl */`
uniform highp sampler2D uGuides; uniform highp sampler2D uBones; uniform highp sampler2D uNbr; uniform float uPix;
attribute vec4 aH0; attribute vec4 aH1; attribute vec4 aH2; attribute vec4 aH3; attribute vec4 aH4; attribute vec4 aH5; attribute vec4 aH6;
varying vec4 vHair; varying vec3 vHc0; varying vec3 vHc1; varying vec3 vHt;
float hHash(float n) { return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }
vec3 hGuide(float g, int i, int row0) { int gi = int(g + 0.5); return texelFetch(uGuides, ivec2((gi & 63) * 16 + i, row0 + (gi >> 6)), 0).xyz; }
mat4 hBone(float b, int row) {
    int x = int(b + 0.5) * 3;
    vec4 r0 = texelFetch(uBones, ivec2(x, row), 0), r1 = texelFetch(uBones, ivec2(x + 1, row), 0), r2 = texelFetch(uBones, ivec2(x + 2, row), 0);
    return mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
}`;
const HAIR_FRAG_DECL = /* glsl */`
varying vec4 vHair; varying vec3 vHc0; varying vec3 vHc1; varying vec3 vHt;
uniform vec3 uDith;      // (round 25: a new offset every frame while temporal anti-aliasing rebuilds the picture: the cut edges average into coverage)
float hShade = 1.0, hVar = 0.0; vec3 hCol = vec3(0.0);
float hIgn(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;
const hairAlbedo = (mode) => /* glsl */`
    // PEOPLE-INPUT albedo
    float ht = vHair.x, hu = vHair.y, hr = vHair.w;
    float cover = clamp(vHair.z, 0.0, 1.0);
    ${mode === 'cards' ? `// a card: streaks of hair with gaps between them, ragged at the tip
    // (round 22: so that a head of cards does not read as a helmet: the streaks' edges are soft, finer strands are cut
    // into each streak and thin out towards the tip, and every strand is a little lighter or darker than the next)
    float hb = hu * 0.5 + 0.5;
    float st = fract(sin(floor(hb * 9.0) * 91.7 + hr * 37.0) * 43758.5), st2 = fract(sin(floor(hb * 27.0) * 57.3 + hr * 91.0) * 43758.5);
    float he = 0.28 + 0.5 * ht * ht;
    cover *= smoothstep(he - 0.1, he + 0.1, st + 0.25 * (1.0 - abs(hu))) * mix(1.0, smoothstep(0.1 + 0.55 * ht, 0.42 + 0.55 * ht, st2 + 0.35 * (1.0 - ht)), 0.6);
    hVar = (st2 - 0.5) * 0.4 + (st - 0.5) * 0.18;` : ''}
    ${mode === 'strands' ? 'cover = clamp(cover * 2.6, 0.0, 1.0) * smoothstep(1.0, 0.9, ht + 0.12 * hr);' : ''}
    ${mode === 'shell' ? '' : 'if (cover < 0.999 && cover < hIgn(gl_FragCoord.xy + hr * 61.0 + uDith.xy) * 0.999) discard;'}
    hShade = mix(0.42, 1.0, smoothstep(0.0, 0.45, ht)) * (0.72 + 0.5 * hr);
    hCol = mix(vHc0, vHc1, ht) * (1.0 + hVar);
    diffuseColor.rgb = hCol * hShade;`;
const HAIR_LIGHT = /* glsl */`
    // PEOPLE-LIGHT-EXTRA (hair: two highlights along the strand)
    #if NUM_DIR_LIGHTS > 0
    {
        vec3 L = directionalLights[0].direction, Lc = directionalLights[0].color, Hh = normalize(L + geometryViewDir), T = normalize(vHt);
        float ta = dot(normalize(T + geometryNormal * 0.1), Hh), tb = dot(normalize(T - geometryNormal * 0.14), Hh);
        float s1 = pow(sqrt(max(0.0, 1.0 - ta * ta)), 220.0), s2 = pow(sqrt(max(0.0, 1.0 - tb * tb)), 34.0);
        float lit = smoothstep(-0.25, 0.35, dot(geometryNormal, L));
        reflectedLight.directSpecular += Lc * lit * hShade * (s1 * 0.05 + s2 * 0.3 * (hCol * 2.0 + 0.012));
    }
    #endif`;
function hairMaterial(uniforms, pts, direct, mode, head) {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, side: THREE.DoubleSide });
    const vert = hairVertex(pts, direct).replace('${HEAD}', String(head));
    mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, uniforms);
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>\n${HAIR_VERT_DECL}`)
            .replace('#include <beginnormal_vertex>', `${vert}\nvec3 objectNormal = nrm;`)
            .replace('#include <begin_vertex>', 'vec3 transformed = hp;')
            .replace('#include <project_vertex>', '#include <project_vertex>\nif (gone) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>\n${HAIR_FRAG_DECL}`)
            .replace('#include <map_fragment>', hairAlbedo(mode))
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${HAIR_LIGHT}`);
    };
    mat.customProgramCacheKey = () => `hair-${pts}-${direct}-${mode}`;
    return mat;
}
function hairDepthMaterial(uniforms, pts, head) {
    const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    const vert = hairVertex(pts, false).replace('${HEAD}', String(head));
    mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, uniforms);
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>\n${HAIR_VERT_DECL}`)
            .replace('#include <begin_vertex>', `${vert}\nvec3 transformed = hp;`)
            .replace('#include <project_vertex>', '#include <project_vertex>\nif (sN >= aH0.z) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
    };
    mat.customProgramCacheKey = () => `hair-depth-${pts}`;
    return mat;
}

const HS = 28;
// one kind of ribbon mesh: `strands` ribbons of `pts` points, up to `cap` heads
class Ribbons {
    constructor(scene, strands, pts, cap, uniforms, opts) {
        const g = new THREE.InstancedBufferGeometry();
        const idx = new Uint32Array(strands * (pts - 1) * 6);
        let o = 0;
        for (let s = 0; s < strands; s++) for (let i = 0; i < pts - 1; i++) { const a = s * pts * 2 + i * 2; idx[o++] = a; idx[o++] = a + 1; idx[o++] = a + 2; idx[o++] = a + 1; idx[o++] = a + 3; idx[o++] = a + 2; }
        g.setIndex(new THREE.BufferAttribute(idx, 1));
        this.inst = new Float32Array(cap * HS);
        this.ib = new THREE.InstancedInterleavedBuffer(this.inst, HS, 1);
        this.ib.setUsage(THREE.DynamicDrawUsage);
        ['aH0', 'aH1', 'aH2', 'aH3', 'aH4', 'aH5', 'aH6'].forEach((n, k) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.ib, 4, k * 4)));
        g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
        this.mesh = new THREE.Mesh(g, hairMaterial(uniforms, pts, opts.direct, opts.mode, opts.head));
        this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.receiveShadow = true;
        this.mesh.castShadow = !!opts.shadow;
        if (opts.shadow) this.mesh.customDepthMaterial = hairDepthMaterial(uniforms, pts, opts.head);
        if (opts.shadowOnly) { this.mesh.material.colorWrite = false; this.mesh.material.depthWrite = false; }
        scene.add(this.mesh);
        this.g = g; this.cap = cap; this.n = 0; this.strands = strands; this.pts = pts; this.per = (pts - 1) * 6; this.max = 0;
    }
    begin() { this.n = 0; this.max = 0; }
    add(shown) { if (this.n >= this.cap) return -1; this.max = Math.max(this.max, shown); return this.n++ * HS; }
    end(frame) {
        this.g.instanceCount = this.n;
        this.g.setDrawRange(0, Math.min(this.strands, Math.ceil(this.max)) * this.per);
        this.mesh.visible = this.n > 0 || frame < 4;
        if (this.n) { this.ib.clearUpdateRanges(); this.ib.addUpdateRange(0, this.n * HS); this.ib.needsUpdate = true; }
        return this.n ? Math.min(this.strands, Math.ceil(this.max)) * (this.pts - 1) * 2 * this.n : 0;
    }
}

// The shapes of the body that hair rests on and keeps out of, taken from the skeleton as posed
// this frame: capsules (ax ay az bx by bz r) for the neck, the shoulders, the upper back and
// the lower back. (The head is an ellipsoid of its own, in the head's frame.) Radii follow the
// width of the shoulders. `out` holds NSHAPE * 7 numbers; the sizes were fitted to the body mesh.
export const NSHAPE = 4;
export function bodyShapes(F, out) {
    const cq = F.chest.q, cp = F.chest.p, L = F.uaL.p, R = F.uaR.p;
    const ux = 2 * (cq.x * cq.y - cq.w * cq.z), uy = 1 - 2 * (cq.x * cq.x + cq.z * cq.z), uz = 2 * (cq.y * cq.z + cq.w * cq.x);      // the chest's up
    const fx = 2 * (cq.x * cq.z + cq.w * cq.y), fy = 2 * (cq.y * cq.z - cq.w * cq.x), fz = 1 - 2 * (cq.x * cq.x + cq.y * cq.y);      // and forward
    const sw = Math.hypot(L.x - R.x, L.y - R.y, L.z - R.z), sc = Math.min(1.3, Math.max(0.85, sw / 0.334));
    const put = (k, ax, ay, az, bx, by, bz, r) => { const o = k * 7; out[o] = ax; out[o + 1] = ay; out[o + 2] = az; out[o + 3] = bx; out[o + 4] = by; out[o + 5] = bz; out[o + 6] = r; };
    // (the neck stops short of the head joint: with the head bent right forward the back of the skull would be inside it)
    put(0, F.neck.p.x, F.neck.p.y, F.neck.p.z, F.neck.p.x + (F.head.p.x - F.neck.p.x) * 0.55, F.neck.p.y + (F.head.p.y - F.neck.p.y) * 0.55, F.neck.p.z + (F.head.p.z - F.neck.p.z) * 0.55, 0.052 * sc);
    put(1, L.x, L.y, L.z, R.x, R.y, R.z, 0.082 * sc);
    put(2, cp.x + ux * 0.11 + fx * 0.03, cp.y + uy * 0.11 + fy * 0.03, cp.z + uz * 0.11 + fz * 0.03, cp.x + ux * 0.27 + fx * 0.03, cp.y + uy * 0.27 + fy * 0.03, cp.z + uz * 0.27 + fz * 0.03, 0.088 * sc);
    put(3, cp.x - ux * 0.1 + fx * 0.04, cp.y - uy * 0.1 + fy * 0.04, cp.z - uz * 0.1 + fz * 0.04, cp.x + ux * 0.1 + fx * 0.04, cp.y + uy * 0.1 + fy * 0.04, cp.z + uz * 0.1 + fz * 0.04, 0.086 * sc);
    out[NSHAPE * 7] = sc;
    return out;
}
// The back of a seat (a car's: the seat and the head rest) as a plane just behind the chest: a point on it and the way it faces (into the cabin).
export function seatPlane(F, shp, out) {
    const cq = F.chest.q, cp = F.chest.p, sc = shp[NSHAPE * 7] || 1;
    const fx = 2 * (cq.x * cq.z + cq.w * cq.y), fy = 2 * (cq.y * cq.z - cq.w * cq.x), fz = 1 - 2 * (cq.x * cq.x + cq.y * cq.y);
    out[0] = cp.x - fx * 0.078 * sc; out[1] = cp.y - fy * 0.078 * sc; out[2] = cp.z - fz * 0.078 * sc; out[3] = fx; out[4] = fy; out[5] = fz;
    return out;
}

export class Hair {
    constructor(scene, humans, pack) {
        this.humans = humans; this.pack = pack; this.scene = scene;
        this.wind = new THREE.Vector3(0.6, 0, 0.2);      // metres a second; the game sets it from the weather
        this.gust = 1;
        this.stats = { strands: 0, cards: 0, shell: 0, tris: 0, simMs: 0 };
        const n = humans.shapes.length;
        // rest guides of every shape (mesh space, metres): 4 rows a shape
        this.rest = new Float32Array(GW * ROWS * n * 4);
        this.restTex = this.tex(this.rest, GW, ROWS * n);
        this.maxSlots = 4;
        this.sim = new Float32Array(GW * ROWS * this.maxSlots * 4);
        this.simTex = this.tex(this.sim, GW, ROWS * this.maxSlots);
        this.candidates();
        // neighbours of every guide, per style and per beard (the roots are the same on every head)
        // neighbours of every guide: a texture 512 wide (64 sets of 8 columns), one row a guide
        this.nbr = new Uint8Array(8 * SETS * NG * 4);
        this.rows = new Map();
        this.rowFor = (key) => { if (!this.rows.has(key)) { if (this.rows.size >= SETS) return 0; this.rows.set(key, this.rows.size); } return this.rows.get(key); };
        this.info = [];
        this.sets = {};
        for (const sh of humans.shapes) this.info.push(this.grow(sh));
        this.restTex.needsUpdate = true;
        this.nbrTex = new THREE.DataTexture(this.nbr, 8 * SETS, NG, THREE.RGBAFormat, THREE.UnsignedByteType);
        this.nbrTex.minFilter = this.nbrTex.magFilter = THREE.NearestFilter; this.nbrTex.generateMipmaps = false; this.nbrTex.needsUpdate = true;
        this.uPix = { value: 0.001 };
        const head = humans.bone.head;
        const uRest = { uGuides: { value: this.restTex }, uBones: { value: humans.boneTex }, uNbr: { value: this.nbrTex }, uPix: this.uPix, uDith: humans.uDith };
        const uSim = { uGuides: { value: this.simTex }, uBones: { value: humans.boneTex }, uNbr: { value: this.nbrTex }, uPix: this.uPix, uDith: humans.uDith };
        this.strandsM = new Ribbons(scene, 5000, NP, this.maxSlots * 2, uSim, { direct: true, mode: 'strands', head });
        this.cardsM = new Ribbons(scene, 600, 5, 96, uRest, { mode: 'cards', head, shadow: true });
        this.cardsSimM = new Ribbons(scene, 600, 5, this.maxSlots, uSim, { mode: 'cards', head, shadow: true });      // (the cards of a head whose guides are simulated: the nearest at Low, where there are no strands)
        this.shellM = new Ribbons(scene, 64, 3, 320, uRest, { mode: 'shell', head, shadow: true });
        this.shadowM = new Ribbons(scene, 64, 3, this.maxSlots, uRest, { mode: 'shell', head, shadow: true, shadowOnly: true });      // the shadow of a strand head
        this.slots = new Array(this.maxSlots).fill(null);
        this.state = [];
        // (a slot: the guides' points in the world and their velocities, where each rests this frame and the one before, and the unit
        // direction of each rest segment; the time not yet simulated; the head's place and speed last frame)
        for (let i = 0; i < this.maxSlots; i++) this.state.push({ pos: new Float32Array(NG * NP * 3), vel: new Float32Array(NG * NP * 3), tg: new Float32Array(NG * NP * 3), tgp: new Float32Array(NG * NP * 3), rd: new Float32Array(NG * NP * 3), fig: null, fresh: true, acc: 0, hp: new THREE.Vector3(), hv: new THREE.Vector3(), shp: new Float32Array(NSHAPE * 7 + 1), pl: new Float32Array(6) });
        this.rain = 0;      // 0..1, set by the game from the weather
        this.gravK = 1;
        this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.mi = new THREE.Matrix4(); this.sph = new THREE.Sphere();
        this.frame = 0; this.last = 0;
    }
    tex(data, w, h) { const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; return t; }
    setQuality() { /* the counts are read from humans.q every frame */ }
    // (at Low a head is simulated only if it has hair drawn as cards: long hair or a beard of some length)
    cardsShown(inf) { return (inf.nG > 0 && (inf.style.len > 0.02 || inf.style.vol)) || (inf.nB > 0 && inf.beard.len > 0.015); }
    // is the head of f (a ball of radius r round it) in the picture? (fr: the camera's frustum, or null: everyone is)
    seen(f, r, fr) {
        if (!fr) return true;
        const hd = f.f.head.p, sph = this.sph;
        sph.center.set(hd.x, hd.y - 0.25, hd.z); sph.radius = r;
        return fr.intersectsSphere(sph);
    }
    // Hair gets wet in rain (the more rain, the quicker; not in a closed car or under cover: f.hairShelter 0..1)
    // and dries slowly; f.hairWet is 0..1 (also set by whatever puts a head in the water).
    wetten(f, dt) {
        const w = f.hairWet || 0, want = this.rain > 0.05 ? Math.min(1, this.rain * 1.5) * (1 - Math.max(f.hairCover || 0, f.parent ? f.hairShelter || 0 : 0)) : 0;
        if (want > w) f.hairWet = Math.min(want, w + dt * 0.05 * (0.4 + this.rain));
        else if (w > 0) f.hairWet = Math.max(want, w - dt / 150);
    }
    release(fig) { for (const st of this.state) if (st.fig === fig) st.fig = null; fig.hairSlot = 0; }

    // -------------------------------------------------------------- roots
    // Points on the scalp and on the jaw of the base mesh, in an order that spreads them
    // evenly however many are taken (each next one is the farthest from those before).
    candidates() {
        const P = this.pack, H = this.humans, V = P.base, idx = P.body.idx, map = P.body.map, M = H.mask;
        const pick = (field, min, count, seed) => {
            const tris = [], cum = [];
            let total = 0;
            for (let t = 0; t < idx.length; t += 3) {
                const a = map[idx[t]], b = map[idx[t + 1]], c = map[idx[t + 2]];
                if (field[a] < min || field[b] < min || field[c] < min) continue;
                const ux = V[b * 3] - V[a * 3], uy = V[b * 3 + 1] - V[a * 3 + 1], uz = V[b * 3 + 2] - V[a * 3 + 2], vx = V[c * 3] - V[a * 3], vy = V[c * 3 + 1] - V[a * 3 + 1], vz = V[c * 3 + 2] - V[a * 3 + 2];
                total += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
                tris.push(t); cum.push(total);
            }
            const pts = [];
            for (let k = 0; k < count * 6; k++) {
                const r = hash(k * 3.1 + seed) * total;
                let lo = 0, hi = cum.length - 1;
                while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < r) lo = m + 1; else hi = m; }
                const t = tris[lo]; let u = hash(k * 7.3 + seed + 1), v = hash(k * 11.7 + seed + 2);
                if (u + v > 1) { u = 1 - u; v = 1 - v; }
                const ia = idx[t], ib = idx[t + 1], ic = idx[t + 2], a = map[ia] * 3, b = map[ib] * 3, c = map[ic] * 3, w = 1 - u - v;
                pts.push({ ia, ib, ic, u, v, x: V[a] * w + V[b] * u + V[c] * v, y: V[a + 1] * w + V[b + 1] * u + V[c + 1] * v, z: V[a + 2] * w + V[b + 2] * u + V[c + 2] * v, f: field[map[ia]] * w + field[map[ib]] * u + field[map[ic]] * v });
            }
            // farthest point order
            const out = [pts[0]], d = pts.map((p) => (p.x - pts[0].x) ** 2 + (p.y - pts[0].y) ** 2 + (p.z - pts[0].z) ** 2);
            while (out.length < count) {
                let bi = 0, bd = -1;
                for (let i = 0; i < pts.length; i++) if (d[i] > bd) { bd = d[i]; bi = i; }
                const p = pts[bi]; out.push(p);
                for (let i = 0; i < pts.length; i++) { const q = pts[i], l = (p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2; if (l < d[i]) d[i] = l; }
            }
            return out;
        };
        this.scalpPts = pick(M.scalp, 0.3, 700, 1);
        this.beardPts = pick(M.beard, 0.35, 260, 50);
        const hb = H.headBase;
        // where each is on the base head: sideways -1..1, up from the eyes 0..1, forward -1..1
        for (const p of [...this.scalpPts, ...this.beardPts]) { p.sx = p.x / hb.hx; p.sy = (p.y - hb.eyeY) / (hb.hy1 - hb.eyeY); p.sz = (p.z - hb.C[2]) / ((hb.hz1 - hb.hz0) / 2); p.by = (p.y - hb.chin) / (hb.eyeY - hb.chin); p.my = p.y - hb.mouth[1]; }
    }
    // which roots a style uses, and how long the hair is there (0: none)
    lengthAt(st, p) {
        if (!st.len) return 0;
        const front = c01(p.sz), thr = 0.5 + (st.recede || 0) * front * front * (Math.abs(p.sx) < 0.75 ? 1 : 0.4);
        if (p.f < thr) return 0;
        if (st.strip) return Math.abs(p.sx) < st.strip ? st.len * (0.75 + 0.25 * c01(1 - Math.abs(p.sz))) : 0;
        if (st.topOnly) return p.sy > st.topOnly + 0.25 * Math.abs(p.sx) ? st.len : 0.004;
        const side = c01((0.55 - p.sy) / 0.4);      // 1 low on the sides and the back
        return st.len * (1 - side * (1 - st.side)) * (st.comb === 'fwd' && p.sz < -0.2 ? 0.7 : 1);
    }

    // -------------------------------------------------------------- growing the guides of one shape
    grow(sh) {
        const H = this.humans, e = sh.entry, body = H.pieces.get('body0'), data = body.data, o0 = body.slotOf.get(sh.index) * 1024 * 4;
        // (covered: a mask over the mouth leaves no beard to be seen, one over the whole head no hair either)
        let st = e.covered === 2 ? STYLES.bald : STYLES[e.hairStyle] || STYLES.short;
        const bd = e.covered ? null : BEARDS[e.beard] || null;
        // (round 26) under a hat the hair that shows below the brim is pressed flat by it: it lies along the head, is a
        // little shorter and does not frizz out
        if (e.hat && st.len) st = { ...st, lay: Math.max(st.lay ?? 0.6, 0.94), frizz: (st.frizz || 0) * 0.3, len: st.len * (st.len < 0.06 ? 0.8 : 1), curl: [(st.curl ? st.curl[0] : 0) * 0.5, st.curl ? st.curl[1] : 0], comb: st.comb === 'out' ? 'down' : st.comb };
        const pos = (i, out) => out.set(data[o0 + i * 4], data[o0 + i * 4 + 1], data[o0 + i * 4 + 2]);
        const A = new THREE.Vector3(), Bv = new THREE.Vector3(), Cv = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3(), d = new THREE.Vector3(), comb = new THREE.Vector3(), tg = new THREE.Vector3();
        const root = (c) => { pos(c.ia, A); pos(c.ib, Bv); pos(c.ic, Cv); n.crossVectors(_v.subVectors(Bv, A), _v2.subVectors(Cv, A)).normalize(); p.copy(A).multiplyScalar(1 - c.u - c.v).addScaledVector(Bv, c.u).addScaledVector(Cv, c.v); };
        // the head as an ellipsoid (for laying hair on it and keeping it out of it)
        const J = sh.J, k = sh.k, hb = H.headBase;
        const top = J['head-2'].y + 0.012, eyeY = (J['l-eye'].y + J['r-eye'].y) / 2;
        const C = new THREE.Vector3(0, eyeY + 0.3 * (top - eyeY), (hb.C[2] - hb.mouth[2]) * k + J.mouth.z);
        const R = new THREE.Vector3(hb.hx * k * 0.93, top - C.y, (hb.hz1 - hb.hz0) / 2 * k * 0.96);
        // (round 26) the ellipsoid fitted to this head's own scalp (round 22's head shapes differ): hair laid on it, and the
        // simulation's head, are then on the scalp and not floating off it at the back or sunk into it at the top
        this.fitScalp(data, o0, body, C, R);
        const hs = R.y / 0.105;      // the head's size against an average one
        const out = this.rest, r0 = sh.index * ROWS * GW * 4;
        const put = (g, i, v) => { const o = r0 + ((g >> 6) * GW + (g & 63) * 16 + i) * 4; out[o] = v.x; out[o + 1] = v.y; out[o + 2] = v.z; out[o + 3] = 1; };
        // (e0: how far out the strand's own root is on that ellipsoid, so hair that lies on the scalp really lies on it)
        let e0 = 1;
        const push = (v, lift) => { _v.subVectors(v, C).divide(R); const l = _v.length(), want = lift * e0; if (l < want) v.copy(_v.multiplyScalar(want / (l || 1)).multiply(R).add(C)); };
        const info = { style: st, beard: bd, nG: 0, nB: 0, C, R, pin: new Uint8Array(NG), stiff: new Float32Array(NG * NP), seg: new Float32Array(NG), segs: new Float32Array(NG * NP), hs, er: new Float32Array(NG * NP) };
        const put0 = put;
        // (how far out on the head's ellipsoid each point rests: the simulation never pushes it further out than that)
        const er = (g, i, v) => { info.er[g * NP + i] = Math.hypot((v.x - C.x) / R.x, (v.y - C.y) / R.y, (v.z - C.z) / R.z); };
        void put0;

        // head hair
        const use = [];
        // (under a hat only the hair below its brim is grown)
        const hatLine = !e.hat ? 9 : e.hat === 'beanie' || e.hat === 'helmet' ? 0.22 : 0.5, key = `${e.covered === 2 ? 'bald' : e.hairStyle}:${hatLine}`;
        for (const c of this.scalpPts) { const len = c.sy > hatLine ? 0 : this.lengthAt(st, c); if (len > 0) use.push([c, len]); if (use.length >= NGH - (st.tail ? st.tail.n * st.gather.length : 0)) break; }
        const gathers = (st.gather || []).map((gv) => new THREE.Vector3(gv[0], gv[1], gv[2]).normalize().multiply(R).multiplyScalar(1.012).add(C));
        let g = 0;
        const roots = [];
        for (const [c, len0] of use) {
            root(c);
            const len = len0 * hs, seg = len / (NP - 1);
            roots.push(p.clone());
            e0 = _v.subVectors(p, C).divide(R).length();
            // which way it is combed, along the scalp
            if (st.comb === 'out') comb.copy(n);
            else if (st.comb === 'fwd') comb.set(0, -0.25, 1);
            else if (st.comb === 'back') comb.set(0, -0.35, -1);
            else if (st.comb === 'side') comb.set(1, -0.3, 0.15);
            else if (st.comb === 'part') comb.set(Math.sign(p.x) * 1.1 || 1, -0.9, c.sz < -0.3 ? -0.6 : c.sz > 0.15 ? -0.55 - c.sz * 0.6 : 0.05);      // (the front is swept back off the face)
            else if (st.comb === 'gather') { let gp = gathers[0]; for (const q of gathers) if (q.distanceToSquared(p) < gp.distanceToSquared(p)) gp = q; comb.subVectors(gp, p); info.pin[g] = 1; }
            else comb.set(0, -1, 0);
            tg.copy(comb).addScaledVector(n, -comb.dot(n)).normalize();
            d.copy(n).multiplyScalar(1 - st.lay).addScaledVector(tg, st.lay).normalize();
            put(g, 0, p);
            const gp = st.comb === 'gather' ? gathers.reduce((a, q) => (q.distanceToSquared(roots[roots.length - 1]) < a.distanceToSquared(roots[roots.length - 1]) ? q : a), gathers[0]) : null;
            const segG = gp ? p.distanceTo(gp) * 1.08 / (NP - 1) : seg;
            for (let i = 1; i < NP; i++) {
                const t = i / (NP - 1);
                if (gp) { d.subVectors(gp, p).normalize(); p.addScaledVector(d, Math.min(segG, p.distanceTo(gp))); e0 += (1 - e0) * 0.2; push(p, 1.012 + 0.012 * Math.sin(t * Math.PI)); }
                else {
                    d.y -= st.fall * t * 0.55; if (st.tuck && t > 0.6) d.addScaledVector(_v.subVectors(C, p).setY(0).normalize(), st.tuck * (t - 0.6));
                    d.normalize();
                    p.addScaledVector(d, seg);
                    // (short hair keeps to its own roots' height; long hair settles onto the shape of the head)
                    if (len > 0.06) e0 += (1 - e0) * 0.15;
                    push(p, 1 + Math.min(0.02 + (1 - st.lay) * 0.1, len * t * 0.9 / R.x));
                    if (this.faceGuard(p, C, R)) d.x += Math.sign(p.x) * 0.5;
                    // long hair hangs clear of the neck and lies on the shoulders
                    if (p.y < C.y - R.y * 0.9) { const rr = Math.hypot(p.x, p.z - C.z + R.z * 0.2), want = R.x * (0.7 + 0.5 * c01((C.y - R.y - p.y) / 0.12)); if (rr < want) { p.x *= want / (rr || 1); p.z = C.z - R.z * 0.2 + (p.z - C.z + R.z * 0.2) * want / (rr || 1); } }
                }
                put(g, i, p); er(g, i, p);
                info.stiff[g * NP + i] = gp ? 1 : st.stiff[0] + (st.stiff[1] - st.stiff[0]) * Math.pow(t, 0.7);
            }
            info.seg[g] = gp ? segG : seg;
            g++;
        }
        const nScalp = g;
        // a tail, a bun or braids from where the hair is gathered
        if (st.tail) for (let gi = 0; gi < gathers.length; gi++) for (let j = 0; j < st.tail.n; j++) {
            const T = st.tail, G0 = gathers[gi], a = hash(j * 1.7 + gi) * 6.2832, rr = Math.sqrt(hash(j * 2.3 + gi * 5)) * (T.spread || 0.01);
            const outw = new THREE.Vector3().subVectors(G0, C).normalize();
            p.copy(G0).addScaledVector(outw, 0.002);
            e0 = 1;
            const seg = T.len * hs / (NP - 1) * (0.85 + 0.3 * hash(j * 5.1));
            put(g, 0, p);
            for (let i = 1; i < NP; i++) {
                const t = i / (NP - 1);
                if (T.ball) {
                    // wound round a ball
                    const th = t * 5.5 + a, ph = (hash(j * 3.3) - 0.5) * 2.6;
                    p.copy(G0).addScaledVector(outw, T.ball * hs * 0.8).add(_v.set(Math.cos(th) * Math.cos(ph), Math.sin(ph), Math.sin(th) * Math.cos(ph)).multiplyScalar(T.ball * hs));
                    info.stiff[g * NP + i] = 1;
                } else {
                    d.copy(outw).multiplyScalar(Math.max(0, 0.9 - t * 2.2)).add(_v.set(0, -1, 0).multiplyScalar(Math.min(1, t * 2.4 + 0.1))).normalize();
                    p.addScaledVector(d, seg);
                    p.x += Math.cos(a) * rr * (i === 1 ? 1 : 0.35); p.z += Math.sin(a) * rr * (i === 1 ? 1 : 0.35);
                    push(p, 1.06);
                    info.stiff[g * NP + i] = T.stiff[0] + (T.stiff[1] - T.stiff[0]) * Math.pow(t, 0.6);
                }
                put(g, i, p); er(g, i, p);
            }
            if (T.ball) info.pin[g] = 1;
            info.seg[g] = seg; info.tailFrom = info.tailFrom ?? g;
            roots.push(new THREE.Vector3(G0.x + Math.cos(a) * rr * 3, G0.y, G0.z + Math.sin(a) * rr * 3));
            g++;
        }
        info.nG = g; info.nScalp = nScalp;
        this.drape(sh, info, r0, put);
        // beard
        let b = 0;
        const broots = [];
        if (bd) for (const c of this.beardPts) {
            const zone = bd.zone === 'lip' ? (c.my > 0.04 && c.my < 0.22 && Math.abs(c.sx) < 0.42) : bd.zone === 'chin' ? ((c.my > 0.04 && c.my < 0.22 && Math.abs(c.sx) < 0.4) || (c.by < 0.24 && Math.abs(c.sx) < 0.34 && c.sz > 0.3)) : true;
            if (!zone || c.f < 0.45) continue;
            // (round 26) nothing grows on the lips or right at the corners of the mouth (strands hung over the mouth)
            if (Math.abs(c.my) < 0.03 && Math.abs(c.sx) < 0.5 && c.sz > 0.3) continue;
            root(c);
            broots.push(p.clone());
            const len = bd.len * hs * (bd.zone === 'all' && c.my > 0.04 ? 0.55 : 1) * (0.6 + 0.4 * c.f), seg = len / (NP - 1);
            comb.set(Math.sign(p.x) * (c.my > 0.04 ? 0.9 : 0.15), -1, 0.25);
            tg.copy(comb).addScaledVector(n, -comb.dot(n)).normalize();
            d.copy(n).multiplyScalar(1 - bd.lay).addScaledVector(tg, bd.lay).normalize();
            const gi = NGH + b;
            put(gi, 0, p);
            for (let i = 1; i < NP; i++) { d.y -= 0.12; d.normalize(); p.addScaledVector(d, seg); put(gi, i, p); info.stiff[gi * NP + i] = 1; }
            info.pin[gi] = 1; info.seg[gi] = seg;
            if (++b >= NG - NGH) break;
        }
        info.nB = b;
        info.lnk = new Float32Array(NG * NP);      // (ln of 1 - stiffness, for the pull of a step of another length)
        for (let ki = 0; ki < NG * NP; ki++) { const k = info.stiff[ki]; info.lnk[ki] = k < 0.999 ? Math.log(Math.max(1e-6, 1 - k)) : 0; }
        // (the length of every rest segment, as it was laid down: the simulation keeps exactly these)
        for (const gi of [...Array(info.nG).keys(), ...Array(b).keys()].map((x, n) => (n < info.nG ? x : NGH + x))) for (let i = 1; i < NP; i++) {
            const a = r0 + ((gi >> 6) * GW + (gi & 63) * 16 + i) * 4, c = a - 4;
            info.segs[gi * NP + i] = Math.hypot(out[a] - out[c], out[a + 1] - out[c + 1], out[a + 2] - out[c + 2]);
        }
        // neighbours (once per style: the roots are the same points of the base mesh on every head)
        const nb = (set, pts, from, count) => {
            for (let i = 0; i < count; i++) {
                const a = pts[from + i], near = [];
                for (let j = 0; j < count; j++) if (j !== i) near.push([a.distanceToSquared(pts[from + j]), j]);
                near.sort((x, y) => x[0] - y[0]);
                const six = near.slice(0, 6).map((x) => x[1]);
                // round the guide in order of angle, so two that follow each other span a triangle with it
                const ax = _v.subVectors(pts[from + (six[0] ?? i)], a).normalize(), up = _v2.copy(a).sub(C).normalize(), ay = new THREE.Vector3().crossVectors(up, ax);
                six.sort((x, y) => Math.atan2(ay.dot(tg.subVectors(pts[from + x], a)), ax.dot(tg)) - Math.atan2(ay.dot(d.subVectors(pts[from + y], a)), ax.dot(d)));
                for (let s = 0; s < 6; s++) this.nbr[((from + i) * 8 * SETS + set * 8 + s) * 4] = (six.length ? six[s % six.length] : i) + from;
            }
        };
        const sRow = this.rowFor(key), bRow = bd ? this.rowFor(`b:${e.beard}`) : 0;
        if (!this.sets[key]) {
            this.sets[key] = true;
            nb(sRow, roots, 0, nScalp);
            if (g > nScalp) for (let gi = 0; gi < gathers.length; gi++) nb(sRow, roots, nScalp + gi * st.tail.n, st.tail.n);
        }
        if (bd && !this.sets[`b:${e.beard}`]) { this.sets[`b:${e.beard}`] = true; nb(bRow, broots, 0, b); }
        _c.setHex(e.hairColor);
        info.c0 = [_c.r * 0.82, _c.g * 0.8, _c.b * 0.8]; info.c1 = [Math.min(1, _c.r * 1.25 + 0.012), Math.min(1, _c.g * 1.2 + 0.01), Math.min(1, _c.b * 1.12 + 0.008)];
        info.styleRow = sRow; info.beardRow = bRow;
        info.hat = !!e.hat; info.hatK = e.hat === 'helmet' ? 1.13 : e.hat === 'hardhat' ? 1.15 : e.hat === 'beanie' ? 1.09 : e.hat === 'fedora' ? 1.1 : e.hat ? 1.1 : 0;
        info.key = this.keyOf(e);
        return info;
    }

    // Fit an ellipsoid (axes along the head's, centre on its middle line, height of the centre kept) to the scalp of a
    // shape: A x^2 + B (y - cy)^2 + C z^2 + E z = 1 by least squares; kept only if close to the head's box (C, R changed in place)
    fitScalp(data, o0, body, C, R) {
        const M = this.humans.mask.scalp, map = body.map, nv = body.nv || (map ? map.length : 0);
        if (!map || !nv) return false;
        const N = new Float64Array(16), b = new Float64Array(4);
        let n = 0;
        for (let i = 0; i < nv; i++) {
            if (!(M[map[i]] > 0.5)) continue;
            const x = data[o0 + i * 4], y = data[o0 + i * 4 + 1] - C.y, z = data[o0 + i * 4 + 2];
            if (y < -0.3 * R.y) continue;
            const r = [x * x, y * y, z * z, z];
            for (let a = 0; a < 4; a++) { b[a] += r[a]; for (let c = 0; c < 4; c++) N[a * 4 + c] += r[a] * r[c]; }
            n++;
        }
        if (n < 40) return false;
        // Gaussian elimination
        for (let c = 0; c < 4; c++) {
            let p = c; for (let r = c + 1; r < 4; r++) if (Math.abs(N[r * 4 + c]) > Math.abs(N[p * 4 + c])) p = r;
            if (Math.abs(N[p * 4 + c]) < 1e-12) return false;
            if (p !== c) { for (let k = 0; k < 4; k++) { const t = N[c * 4 + k]; N[c * 4 + k] = N[p * 4 + k]; N[p * 4 + k] = t; } const t = b[c]; b[c] = b[p]; b[p] = t; }
            for (let r = 0; r < 4; r++) if (r !== c) { const f = N[r * 4 + c] / N[c * 4 + c]; for (let k = 0; k < 4; k++) N[r * 4 + k] -= f * N[c * 4 + k]; b[r] -= f * b[c]; }
        }
        const A = b[0] / N[0], B = b[1] / N[5], Cc = b[2] / N[10], E = b[3] / N[15];
        if (!(A > 0 && B > 0 && Cc > 0)) return false;
        const cz = -E / (2 * Cc), G = 1 + E * E / (4 * Cc);
        const rx = Math.sqrt(G / A), ry = Math.sqrt(G / B), rz = Math.sqrt(G / Cc);
        const ok = (v, o) => v > o * 0.8 && v < o * 1.2;
        if (!ok(rx, R.x) || !ok(ry, R.y) || !ok(rz, R.z) || Math.abs(cz - C.z) > 0.03) return false;
        R.set(rx, ry, rz); C.z = cz;
        return true;
    }
    // (round 26) The face is kept clear: hair of the scalp that would hang in front of the face below the brows is moved
    // out to its side (a fringe above the brows stays). p in the shape's mesh space; C, R the head's ellipsoid
    faceGuard(p, C, R) {
        const ly = (p.y - C.y) / R.y, lz = (p.z - C.z) / R.z, lx = p.x / R.x;
        if (ly > -0.32 || lz < 0.15 || Math.abs(lx) > 0.84 || ly < -2.2) return false;
        p.x = (lx < 0 ? -0.84 : 0.84) * R.x * (1 + 0.04 * Math.min(1, -ly - 0.32));
        return true;
    }

    // Hair that rests on the body. Each strand grown above is pushed out of the shapes of the body at
    // rest (neck, shoulders, back), point by point from the root with its segment lengths kept, so
    // long hair lies over the shoulders and down the back and not through them.
    drape(sh, info, r0, put) {
        const J = sh.J, out = this.rest;
        const F = this.restFrame || (this.restFrame = { chest: { p: new THREE.Vector3(), q: new THREE.Quaternion() }, neck: { p: new THREE.Vector3() }, head: { p: new THREE.Vector3() }, uaL: { p: new THREE.Vector3() }, uaR: { p: new THREE.Vector3() } });
        F.chest.p.copy(J['spine-2']); F.neck.p.copy(J.neck); F.head.p.copy(J.head); F.uaL.p.copy(J['l-shoulder']); F.uaR.p.copy(J['r-shoulder']);
        const shp = this.shpRest || (this.shpRest = new Float32Array(NSHAPE * 7 + 1));
        bodyShapes(F, shp);
        const C = info.C, R = info.R, P = new Float32Array(NP * 3), L = new Float32Array(NP);
        for (let g = 0; g < info.nG; g++) {
            const base = r0 + ((g >> 6) * GW + (g & 63) * 16) * 4;
            for (let i = 0; i < NP; i++) { P[i * 3] = out[base + i * 4]; P[i * 3 + 1] = out[base + i * 4 + 1]; P[i * 3 + 2] = out[base + i * 4 + 2]; }
            for (let i = 1; i < NP; i++) L[i] = Math.hypot(P[i * 3] - P[i * 3 - 3], P[i * 3 + 1] - P[i * 3 - 2], P[i * 3 + 2] - P[i * 3 - 1]);
            let moved = false;
            for (let it = 0; it < 3; it++) {
                for (let i = 1; i < NP; i++) {
                    let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
                    for (let k = 0; k < NSHAPE; k++) {
                        const o = k * 7, ax = shp[o], ay = shp[o + 1], az = shp[o + 2], bx = shp[o + 3] - ax, by = shp[o + 4] - ay, bz = shp[o + 5] - az, r = shp[o + 6] + 0.004;
                        let t = ((x - ax) * bx + (y - ay) * by + (z - az) * bz) / (bx * bx + by * by + bz * bz || 1); t = t < 0 ? 0 : t > 1 ? 1 : t;
                        const cx = ax + bx * t, cy = ay + by * t, cz = az + bz * t, dx = x - cx, dy = y - cy, dz = z - cz, d2 = dx * dx + dy * dy + dz * dz;
                        if (d2 < r * r) { const d = Math.sqrt(d2) || 1e-6; x = cx + dx / d * r; y = cy + dy / d * r; z = cz + dz / d * r; moved = true; }
                    }
                    if (it < 2) { const dx = x - P[i * 3 - 3], dy = y - P[i * 3 - 2], dz = z - P[i * 3 - 1], l = Math.hypot(dx, dy, dz) || 1e-6; x = P[i * 3 - 3] + dx / l * L[i]; y = P[i * 3 - 2] + dy / l * L[i]; z = P[i * 3 - 1] + dz / l * L[i]; }
                    P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
                }
                if (!moved) break;
            }
            if (!moved) continue;
            for (let i = 1; i < NP; i++) {
                out[base + i * 4] = P[i * 3]; out[base + i * 4 + 1] = P[i * 3 + 1]; out[base + i * 4 + 2] = P[i * 3 + 2];
                info.er[g * NP + i] = Math.hypot((P[i * 3] - C.x) / R.x, (P[i * 3 + 1] - C.y) / R.y, (P[i * 3 + 2] - C.z) / R.z);
            }
        }
        void put;
    }
    keyOf(e) { return `${e.hairStyle}|${e.beard}|${e.hat || ''}|${e.covered || 0}`; }
    // The hair of a shape is grown again (a barber, a hat put on or taken off). Only for the
    // four who can be played; its four rows of guides go to the card on their own.
    restyle(sh) {
        const e = sh.entry, old = this.info[sh.index];
        if (old && old.key === this.keyOf(e)) return false;
        const sets = this.rows.size;
        this.rest.fill(0, sh.index * ROWS * GW * 4, (sh.index + 1) * ROWS * GW * 4);
        this.info[sh.index] = this.grow(sh);
        this.humans.pending.push(this.restTex, sh.index * ROWS, ROWS);
        if (this.rows.size !== sets) this.nbrTex.needsUpdate = true;
        for (const st of this.state) if (st.fig && st.fig.h && st.fig.h.shape === sh) st.fresh = true;
        return true;
    }

    // (round 28) For tests: how the grown hair of a figure's shape sits on its head, in the shape's own space. rootGapMm: the
    // farthest a scalp guide's root is from the head's fitted ellipsoid; insideMm: the deepest any guide point lies inside it
    // (2 % in, so the scalp's own bumps do not count); nG: scalp guides
    fitStats(fig) {
        const sh = fig && fig.h && fig.h.shape, inf = sh && this.info[sh.index];
        if (!inf || !inf.nG) return { nG: 0 };
        const rest = this.rest, r0 = sh.index * ROWS * GW * 4, C = inf.C, R = inf.R;
        let gap = 0, inside = 0;
        for (let g = 0; g < inf.nG; g++) {
            const b0 = (g >> 6) * GW + (g & 63) * 16;
            for (let i = 0; i < NP; i++) {
                const o = r0 + (b0 + i) * 4, x = (rest[o] - C.x) / R.x, y = (rest[o + 1] - C.y) / R.y, z = (rest[o + 2] - C.z) / R.z;
                const k = Math.sqrt(x * x + y * y + z * z), rr = Math.min(R.x, R.y, R.z);
                if (i === 0 && rest[o + 1] > C.y) gap = Math.max(gap, Math.abs(k - 1) * rr);
                if (i > 0 && rest[o + 1] > C.y - R.y * 0.3 && k < 0.98) inside = Math.max(inside, (0.98 - k) * rr);
            }
        }
        return { nG: inf.nG, rootGapMm: +(gap * 1000).toFixed(1), insideMm: +(inside * 1000).toFixed(1) };
    }
    // (round 28) For tests: how far the hair's tips travel in a tenth of a second now (m): under 1 cm is "at rest"
    restDistance(fig) {
        const st = this.state.find((s) => s.fig === fig), inf = st && this.info[fig.h.shape.index];
        if (!inf) return 0;
        let m = 0;
        for (let g = 0; g < inf.nG; g++) { const o = (g * NP + NP - 1) * 3, v = st.vel; m = Math.max(m, Math.hypot(v[o], v[o + 1], v[o + 2]) * 0.1); }
        return m;
    }
    // For tests: what is simulated for a figure (its slot's points in the world, the guides' data), or null
    inspect(fig) {
        const st = this.state.find((s) => s.fig === fig);
        return st ? { pos: st.pos, prev: st.vel, st, inf: this.info[fig.h.shape.index], rest: this.rest, r0: fig.h.shape.index * ROWS * GW * 4 } : null;
    }
    // -------------------------------------------------------------- every frame
    update(list, cam, time) {
        const H = this.humans, q = H.q, t0 = performance.now();
        const dt = Math.max(0, time - this.last); this.last = time;      // (simulate takes at most three steps of it, and starts again after a long one)
        this.frame++;
        if (cam && cam.isPerspectiveCamera) this.uPix.value = 2 * Math.tan(cam.fov * Math.PI / 360) / Math.max(200, (cam.userData.viewH || (typeof window !== 'undefined' ? window.innerHeight : 720)));
        for (const m of [this.strandsM, this.cardsM, this.cardsSimM, this.shellM, this.shadowM]) m.begin();
        // who keeps or gets a strand slot: the nearest figures at level 0 that are in view (one that has a slot keeps it a little outside the picture)
        let fr = null;
        if (cam && cam.isPerspectiveCamera) { this.pm.multiplyMatrices(cam.projectionMatrix, this.mi.copy(cam.matrixWorld).invert()); this.fr.setFromProjectionMatrix(this.pm); fr = this.fr; }
        const want = [];
        for (const f of list) { if (want.length >= Math.min(q.strands, this.maxSlots)) break; if (f.lod === 0 && !f.ghost && this.info[f.h.shape.index].nG + this.info[f.h.shape.index].nB > 0 && (q.strandN > 0 || this.cardsShown(this.info[f.h.shape.index])) && this.seen(f, f.hairSlot ? 3 : 1.4, fr)) want.push(f); }
        for (const st of this.state) if (st.fig && !want.includes(st.fig)) { st.fig.hairSlot = 0; st.fig = null; }
        for (const f of want) if (!this.state.some((s) => s.fig === f)) { const st = this.state.find((s) => !s.fig); if (st) { st.fig = f; st.fresh = true; f.hairSlot = this.state.indexOf(st) + 1; } }
        let simmed = false;
        for (const f of list) {
            if (f.row === undefined || f.lod === undefined) continue;
            const inf = this.info[f.h.shape.index];
            if (!inf.nG && !inf.nB) continue;
            const st = inf.style, slot = f.hairSlot ? this.state[f.hairSlot - 1] : null, d = f._d || 0;
            this.wetten(f, dt);
            const wet = f.hairWet || 0;
            const ghost = f.ghost ? 1 : 0;
            const common = (a, o, rowBase, boneRow, shown, width, sRow, nG, first, clump, curl, frizz, segLen) => {
                a[o] = rowBase; a[o + 1] = boneRow; a[o + 2] = shown; a[o + 3] = width;
                a[o + 4] = sRow; a[o + 5] = nG; a[o + 6] = first; a[o + 7] = f.h.seed * 97;
                const dk = 1 - 0.42 * wet;      // wet hair is darker and clumps together
                a[o + 8] = f.h.hair[0] * 0.8 * dk; a[o + 9] = f.h.hair[1] * 0.8 * dk; a[o + 10] = f.h.hair[2] * 0.8 * dk; a[o + 11] = Math.min(1, clump + 0.35 * wet);
                a[o + 12] = Math.min(1, f.h.hair[0] * 1.25 + 0.012) * dk; a[o + 13] = Math.min(1, f.h.hair[1] * 1.2 + 0.01) * dk; a[o + 14] = Math.min(1, f.h.hair[2] * 1.12 + 0.008) * dk; a[o + 15] = curl[0] * inf.hs * (1 - 0.4 * wet);
                a[o + 16] = 0; a[o + 17] = 0; a[o + 18] = 0; a[o + 19] = curl[1];
                a[o + 20] = frizz * inf.hs; a[o + 21] = segLen; a[o + 22] = 0; a[o + 23] = ghost;
                a[o + 24] = inf.C.x; a[o + 25] = inf.C.y; a[o + 26] = inf.C.z; a[o + 27] = 0;
            };
            const row = f.h.shape.index * ROWS;
            if (slot && q.strandN > 0) {
                // simulated strands: fewer and wider with distance
                // (a head far from the camera is given one step a frame at most: at 30 or 17 frames a second that is half or a third of the work, and the hair there is a few pixels)
                this.simulate(slot, f, inf, dt, d > FAR ? 1 : 2); simmed = true;
                const k = c01(1.15 - d / (q.d0 * 1.15)), srow = (f.hairSlot - 1) * ROWS;
                const head = f.f.head.p;
                if (inf.nG) {
                    const nS = Math.max(300, Math.round(q.strandN * st.n * (0.25 + 0.75 * k) * (inf.nB ? 0.85 : 1)));
                    const o = this.strandsM.add(nS);
                    if (o >= 0) { const a = this.strandsM.inst; common(a, o, srow, -1, nS, 0.0007 * Math.sqrt(5000 / nS) * (st.clump > 0.8 ? 0.8 : 1), inf.styleRow, inf.nG, 0, st.clump, st.curl, st.frizz, inf.seg[0]); a[o + 16] = head.x; a[o + 17] = head.y; a[o + 18] = head.z; a[o + 24] -= 0; this.local(a, o, inf, f); }
                }
                if (inf.nB) {
                    const nS = Math.round(q.strandN * inf.beard.n * (0.3 + 0.7 * k));
                    const o = this.strandsM.add(nS);
                    if (o >= 0) { const a = this.strandsM.inst; common(a, o, srow, -1, nS, 0.0006 * (inf.beard.thin || 1) * Math.sqrt(1500 / nS), inf.beardRow, inf.nB, NGH, inf.beard.clump, inf.beard.curl, 0.002, inf.seg[NGH]); a[o + 16] = head.x; a[o + 17] = head.y; a[o + 18] = head.z; this.local(a, o, inf, f); }
                }
                // (round 26) under the strands of a full head of long hair, a layer of cards on the same guides fills the gaps
                // between locks, so skin does not show through at the nape and the parting
                if (inf.nG && st.vol && st.len > 0.15 && !inf.hat) {
                    const nC = 260, o = this.cardsSimM.add(nC);
                    if (o >= 0) { const a = this.cardsSimM.inst; common(a, o, srow, -1, nC, 0.016 * inf.hs, inf.styleRow, inf.nG, 0, Math.max(st.clump, 0.5), [0, 0], 0, inf.seg[0]); a[o + 16] = head.x; a[o + 17] = head.y; a[o + 18] = head.z; this.local(a, o, inf, f); }
                }
                if (inf.nG && st.vol) { const o = this.shadowM.add(64); if (o >= 0) common(this.shadowM.inst, o, row, f.row, 64, 0.065 * inf.hs, inf.styleRow, inf.nG, 0, st.clump, [0, 0], 0, inf.seg[0]); }
                continue;
            }
            if (slot) {
                // Low quality (no strands): the guides of the nearest head are simulated and its cards are drawn from them
                this.simulate(slot, f, inf, dt, d > FAR ? 1 : 2); simmed = true;
                const head = f.f.head.p, srow = (f.hairSlot - 1) * ROWS;
                if (inf.nG && (st.len > 0.02 || st.vol)) {
                    const nC = Math.round(600 * (0.4 + 0.6 * st.n)), o = this.cardsSimM.add(nC);
                    if (o >= 0) { const a = this.cardsSimM.inst; common(a, o, srow, -1, nC, (st.clump > 0.8 ? 0.012 : 0.02) * inf.hs * Math.sqrt(700 / nC), inf.styleRow, inf.nG, 0, st.clump, st.curl, st.frizz, inf.seg[0]); a[o + 16] = head.x; a[o + 17] = head.y; a[o + 18] = head.z; this.local(a, o, inf, f); }
                }
                if (inf.nB && inf.beard.len > 0.015) { const o = this.cardsSimM.add(140); if (o >= 0) { const a = this.cardsSimM.inst; common(a, o, srow, -1, 140, 0.012 * inf.hs, inf.beardRow, inf.nB, NGH, inf.beard.clump, inf.beard.curl, 0.002, inf.seg[NGH]); a[o + 16] = head.x; a[o + 17] = head.y; a[o + 18] = head.z; this.local(a, o, inf, f); } }
                continue;
            }
            const longish = st.len > 0.02 || st.vol;
            if (f.lod <= 1) {
                if (inf.nG && longish) {
                    // (fewer and wider cards the further off)
                    const far = c01((d - q.d0) / Math.max(1, q.d1 - q.d0));
                    const nC = Math.round((f.lod === 0 ? 600 : 380 - 200 * far) * (0.4 + 0.6 * st.n));
                    const o = this.cardsM.add(nC);
                    if (o >= 0) common(this.cardsM.inst, o, row, f.row, nC, (st.clump > 0.8 ? 0.012 : 0.02) * inf.hs * Math.sqrt(700 / nC), inf.styleRow, inf.nG, 0, st.clump, st.curl, st.frizz, inf.seg[0]);
                }
                if (inf.nB && inf.beard.len > 0.015) { const o = this.cardsM.add(140); if (o >= 0) common(this.cardsM.inst, o, row, f.row, 140, 0.012 * inf.hs, inf.beardRow, inf.nB, NGH, inf.beard.clump, inf.beard.curl, 0.002, inf.seg[NGH]); }
            } else if (st.vol && inf.nG && d < 55) {
                // a shell; past 55 m only the hair painted on the scalp is left
                const o = this.shellM.add(64);
                if (o >= 0) common(this.shellM.inst, o, row, f.row, 64, (st.clump > 0.8 ? 0.04 : 0.07) * inf.hs, inf.styleRow, inf.nG, 0, Math.min(st.clump, 0.5), [0, 0], 0, inf.seg[0]);
            }
        }
        if (simmed) this.simTex.needsUpdate = true;
        const s = this.stats;
        s.strands = this.strandsM.n; s.cards = this.cardsM.n + this.cardsSimM.n; s.shell = this.shellM.n;
        s.tris = this.strandsM.end(this.frame) + this.cardsM.end(this.frame) + this.cardsSimM.end(this.frame) + this.shellM.end(this.frame); this.shadowM.end(this.frame);
        s.simMs += ((performance.now() - t0) - s.simMs) * 0.1;
    }
    // (simulated guides are stored relative to the head joint: the instance carries where that is; the
    // centre the strands' normals point away from goes into the same frame)
    local(a, o, inf, f) {
        const hq = f.f.head.q, hp = f.f.head.p, rest = f.h.shape.rest, hb = this.humans.bone.head * 7;
        _v.set(inf.C.x - rest[hb], inf.C.y - rest[hb + 1], inf.C.z - rest[hb + 2]).applyQuaternion(hq);
        a[o + 24] = _v.x; a[o + 25] = _v.y; a[o + 26] = _v.z;
        void hp;
    }

    // One frame of a head's guides. Positions are kept in the world (so the head's own movement,
    // its stops and turns, throw the hair about) and written to the texture relative to the head
    // joint. Fixed steps of 1/60 s however long the frame was (at most three: a longer frame is not
    // made up, and a frame of 0.12 s or more, or a jump of the head, puts the hair back to rest).
    // Each strand is a chain from its root on the scalp; a point
    //   1. keeps its velocity (damped) and is pushed by gravity and by the air blowing past it
    //   2. is drawn towards where its strand would be if it kept the bend its rest shape has
    //      against the segment before it (limp hair), or towards its place in the head's frame (stiff
    //      hair): the stiffness of the style says how hard
    //   3. is put at its true rest length from the point before (and the point before loses the
    //      momentum that this took from the one behind it: follow the leader), then
    //   4. is pushed out of the head, neck, shoulders and back, and the length is kept again
    simulate(st, f, inf, dtRaw, maxN) {
        const rest = this.rest, r0 = f.h.shape.index * ROWS * GW * 4, sim = this.sim, s0 = (f.hairSlot - 1) * ROWS * GW * 4;
        const hq = f.f.head.q, hp = f.f.head.p, Rst = f.h.shape.rest, hb = this.humans.bone.head * 7;
        const rx = Rst[hb], ry = Rst[hb + 1], rz = Rst[hb + 2];
        const pos = st.pos, vel = st.vel, rd = st.rd, stiff = inf.stiff, segs = inf.segs, pin = inf.pin, lnk = inf.lnk;
        const qx = hq.x, qy = hq.y, qz = hq.z, qw = hq.w;
        const m00 = 1 - 2 * (qy * qy + qz * qz), m01 = 2 * (qx * qy - qz * qw), m02 = 2 * (qx * qz + qy * qw);
        const m10 = 2 * (qx * qy + qz * qw), m11 = 1 - 2 * (qx * qx + qz * qz), m12 = 2 * (qy * qz - qx * qw);
        const m20 = 2 * (qx * qz - qy * qw), m21 = 2 * (qy * qz + qx * qw), m22 = 1 - 2 * (qx * qx + qy * qy);
        // how the head moved since the last frame; a jump (or a long frame) starts the hair again
        const dx0 = hp.x - st.hp.x, dy0 = hp.y - st.hp.y, dz0 = hp.z - st.hp.z, dh = Math.sqrt(dx0 * dx0 + dy0 * dy0 + dz0 * dz0);
        const jumped = st.fresh || dtRaw > JUMP_DT || dh > 0.35 + 70 * Math.max(dtRaw, HSTEP);
        if (jumped) { st.hv.set(0, 0, 0); st.acc = 0; }
        else if (dtRaw > 0) { const k = 1 - Math.exp(-dtRaw / 0.15); st.hv.x += (dx0 / dtRaw - st.hv.x) * k; st.hv.y += (dy0 / dtRaw - st.hv.y) * k; st.hv.z += (dz0 / dtRaw - st.hv.z) * k; }
        st.hp.copy(hp); st.fresh = false;
        // where every point rests in the world (this frame and last), and the unit direction of each rest segment
        const tmp = st.tgp; st.tgp = st.tg; st.tg = tmp;
        const tg = st.tg, tgp = st.tgp, na = inf.nG + inf.nB;
        for (let gi = 0; gi < na; gi++) {
            const g = gi < inf.nG ? gi : NGH + (gi - inf.nG), b0 = (g >> 6) * GW + (g & 63) * 16;
            for (let i = 0; i < NP; i++) {
                const ro = r0 + (b0 + i) * 4, o = (g * NP + i) * 3, lx = rest[ro] - rx, ly = rest[ro + 1] - ry, lz = rest[ro + 2] - rz;
                const x = hp.x + m00 * lx + m01 * ly + m02 * lz, y = hp.y + m10 * lx + m11 * ly + m12 * lz, z = hp.z + m20 * lx + m21 * ly + m22 * lz;
                tg[o] = x; tg[o + 1] = y; tg[o + 2] = z;
                if (i > 0) { const il = 1 / (segs[g * NP + i] || 1e-6); rd[o] = (x - tg[o - 3]) * il; rd[o + 1] = (y - tg[o - 2]) * il; rd[o + 2] = (z - tg[o - 1]) * il; }
            }
        }
        let bad = false;
        if (jumped) {
            for (let gi = 0; gi < na; gi++) { const g = gi < inf.nG ? gi : NGH + (gi - inf.nG), o = g * NP * 3; for (let j = 0; j < NP * 3; j++) { pos[o + j] = tg[o + j]; tgp[o + j] = tg[o + j]; vel[o + j] = 0; } }
        }
        {
            // (a start from rest takes one step at once: the rest shape of a head in a seat, say, is in the body until the shapes have pushed it out)
            let n;
            let h = HSTEP;
            if (jumped) n = 1;
            else { st.acc += Math.min(dtRaw, STEPCAP); if (st.acc < MINSTEP) n = 0; else { n = maxN > 1 && st.acc > TWOSTEP ? 2 : 1; h = st.acc / n; st.acc = 0; } }
            st.steps = n; st.jumped = jumped;      // (for the tests)
            if (n === 0) {
                // (no step this frame: the strands go along with their roots)
                for (let gi = 0; gi < na; gi++) {
                    const g = gi < inf.nG ? gi : NGH + (gi - inf.nG), o = g * NP * 3, ddx = tg[o] - tgp[o], ddy = tg[o + 1] - tgp[o + 1], ddz = tg[o + 2] - tgp[o + 2];
                    for (let i = 0; i < NP; i++) { pos[o + i * 3] += ddx; pos[o + i * 3 + 1] += ddy; pos[o + i * 3 + 2] += ddz; }
                }
            } else {
                const total = n, hm = h * 60 - 1, wet = f.hairWet || 0, kw = 1 - 0.4 * wet, grav = GRAV * this.gravK * (1 + 0.35 * wet), dragK = 1 - 0.35 * wet, shelter = f.parent ? f.hairShelter || 0 : 0;
                // the air: the wind (steady, with gusts) outdoors, the vehicle's own air in a closed car
                const t = this.last, seed = f.h.seed * 9, flutA = this.flutA || (this.flutA = new Float32Array(NG));
                for (let gi = 0; gi < na; gi++) { const g = gi < inf.nG ? gi : NGH + (gi - inf.nG); flutA[g] = 1 + 0.18 * Math.sin(t * 6.3 + g * 1.37); }
                const gust = 1 + 0.35 * Math.sin(t * 1.7 + seed) * Math.sin(t * 0.53) + 0.2 * Math.sin(t * 5.1 + seed * 2);
                const ax = this.wind.x * gust * this.gust * (1 - shelter) + st.hv.x * shelter, ay = st.hv.y * shelter, az = this.wind.z * gust * this.gust * (1 - shelter) + st.hv.z * shelter;
                // the shapes of the body, as posed this frame (the head is an ellipsoid of its own)
                const shp = st.shp, cap = this.cap || (this.cap = new Float32Array(NSHAPE * 12));
                bodyShapes(f.f, shp);
                for (let k = 0; k < NSHAPE; k++) {
                    const o = k * 7, c = k * 12, bx = shp[o + 3] - shp[o], by = shp[o + 4] - shp[o + 1], bz = shp[o + 5] - shp[o + 2], l2 = bx * bx + by * by + bz * bz, rr = Math.sqrt(l2) / 2 + shp[o + 6] + 0.004;
                    cap[c] = shp[o]; cap[c + 1] = shp[o + 1]; cap[c + 2] = shp[o + 2]; cap[c + 3] = bx; cap[c + 4] = by; cap[c + 5] = bz; cap[c + 6] = 1 / (l2 || 1); cap[c + 7] = shp[o + 6] + 0.004;      // (4 mm of skin: what is left unsolved in a corner is inside it)
                    cap[c + 8] = shp[o] + bx / 2; cap[c + 9] = shp[o + 1] + by / 2; cap[c + 10] = shp[o + 2] + bz / 2; cap[c + 11] = rr * rr;
                }
                const seat = f.parent && f.hairSeat ? seatPlane(f.f, shp, st.pl) : null, spx = seat ? seat[0] : 0, spy = seat ? seat[1] : 0, spz = seat ? seat[2] : 0, snx = seat ? seat[3] : 0, sny = seat ? seat[4] : 0, snz = seat ? seat[5] : 0, sLow = f.f.chest.p.y - 0.15, sw0 = f.f.neck.p.y - 0.12;      // (the seat's back holds the hair from the shoulders down: higher up it leaves room for the head rest behind the head, 14 cm of it by the neck's height)
                const C = inf.C, Rr = inf.R, RM = (Rr.x + Rr.y + Rr.z) / 3, skullY = -1.12 * Rr.y, iRx = 1 / Rr.x, iRy = 1 / Rr.y, iRz = 1 / Rr.z, ox = rx - C.x, oy = ry - C.y, oz = rz - C.z, hatK = inf.hatK;
                // a ball round the head and hair, outside which only the shoulders and back are asked
                const er = inf.er;
                for (let s = 0; s < total; s++) {
                    const fa = (s + 1) / total, fb = 1 - fa;
                    for (let gi = 0; gi < na; gi++) {
                        const g = gi < inf.nG ? gi : NGH + (gi - inf.nG), go = g * NP * 3, pinned = pin[g] === 1;
                        // the root is where the scalp is
                        let px = tgp[go] * fb + tg[go] * fa, py = tgp[go + 1] * fb + tg[go + 1] * fa, pz = tgp[go + 2] * fb + tg[go + 2] * fa;
                        pos[go] = px; pos[go + 1] = py; pos[go + 2] = pz; vel[go] = vel[go + 1] = vel[go + 2] = 0;
                        if (pinned) { for (let i = 1; i < NP; i++) { const o = go + i * 3; pos[o] = tgp[o] * fb + tg[o] * fa; pos[o + 1] = tgp[o + 1] * fb + tg[o + 1] * fa; pos[o + 2] = tgp[o + 2] * fb + tg[o + 2] * fa; vel[o] = vel[o + 1] = vel[o + 2] = 0; } continue; }
                        // (a little flutter that is its own for every strand)
                        const flut = flutA[g];
                        let gx = px, gy = py, gz = pz;      // the point before the one before (the root's, for the first)
                        for (let i = 1; i < NP; i++) {
                            const o = go + i * 3, ki = g * NP + i, kraw = stiff[ki], seg = segs[ki];
                            const ttx = tgp[o] * fb + tg[o] * fa, tty = tgp[o + 1] * fb + tg[o + 1] * fa, ttz = tgp[o + 2] * fb + tg[o + 2] * fa;
                            if (kraw >= 0.999) { pos[o] = ttx; pos[o + 1] = tty; pos[o + 2] = ttz; vel[o] = vel[o + 1] = vel[o + 2] = 0; gx = px; gy = py; gz = pz; px = ttx; py = tty; pz = ttz; continue; }
                            // (round 26: a little shape memory even at the tips, so a stop or a turn sways long hair instead of throwing it into a ball)
                            const k = (kraw < 0.035 ? 0.035 : kraw) * kw;
                            let x0 = pos[o], y0 = pos[o + 1], z0 = pos[o + 2], vx = vel[o], vy = vel[o + 1], vz = vel[o + 2];
                            // 1. momentum, damping, gravity, the air
                            const rvx = ax * flut - vx, rvy = ay - vy, rvz = az * flut - vz, sp = Math.sqrt(rvx * rvx + rvy * rvy + rvz * rvz);
                            const ch = (2 + 6 * k) * h, dk = (0.5 + 0.18 * sp) * dragK, df = 1 - ch + 0.5 * ch * ch, gl = grav * (1 - k) * (1 - k) * h;
                            vx = (vx + rvx * dk * h) * df; vy = (vy + rvy * dk * h - gl) * df; vz = (vz + rvz * dk * h) * df;
                            let x = x0 + vx * h, y = y0 + vy * h, z = z0 + vz * h;
                            // 2. towards its shape: the bend against the segment before, or its place in the head's frame
                            let wx = ttx, wy = tty, wz = ttz;
                            const wg = k > 0.55 ? (k - 0.55) / 0.45 : 0;
                            if (wg < 1) {
                                let rx2 = rd[o], ry2 = rd[o + 1], rz2 = rd[o + 2], lx = px + rx2 * seg, ly = py + ry2 * seg, lz = pz + rz2 * seg;
                                if (i > 1) {
                                    const il = 1 / (segs[ki - 1] || 1e-6), ux = (px - gx) * il, uy = (py - gy) * il, uz = (pz - gz) * il, r1x = rd[o - 3], r1y = rd[o - 2], r1z = rd[o - 1];
                                    const cx = r1y * uz - r1z * uy, cy = r1z * ux - r1x * uz, cz = r1x * uy - r1y * ux, c = r1x * ux + r1y * uy + r1z * uz;
                                    if (c > -0.9) {
                                        const dd = (cx * rx2 + cy * ry2 + cz * rz2) / (1 + c);
                                        const qx2 = rx2 * c + (cy * rz2 - cz * ry2) + cx * dd, qy2 = ry2 * c + (cz * rx2 - cx * rz2) + cy * dd, qz2 = rz2 * c + (cx * ry2 - cy * rx2) + cz * dd;
                                        lx = px + qx2 * seg; ly = py + qy2 * seg; lz = pz + qz2 * seg;
                                    }
                                }
                                wx = lx + (ttx - lx) * wg; wy = ly + (tty - ly) * wg; wz = lz + (ttz - lz) * wg;
                            }
                            // (the pull towards its shape is by 60 steps a second; a step of another length takes the matching share)
                            let kk = k;
                            if (hm > 0.02 || hm < -0.02) { kk = k - hm * (1 - k) * (wet > 0.01 ? Math.log(1 - k > 1e-6 ? 1 - k : 1e-6) : lnk[ki]); kk = kk < 0 ? 0 : kk > 1 ? 1 : kk; }
                            x += (wx - x) * kk; y += (wy - y) * kk; z += (wz - z) * kk;
                            // 3. its true length from the point before (that point is given back the pull)
                            let dx = x - px, dy = y - py, dz = z - pz, l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
                            let sc = seg / l;
                            const cx0 = x, cy0 = y, cz0 = z;
                            x = px + dx * sc; y = py + dy * sc; z = pz + dz * sc;
                            // 4. out of the head, neck, shoulders and back. A point pushed out of a surface slides along it
                            // to the place at its true length from the point before, so a strand lies on the body at its own length
                            let nx = 0, ny = 0, nz = 0;
                            for (let it = 0; it < 10; it++) {
                                // the deepest of the shapes the point is in is dealt with first (in a corner between two, going by turns does not end)
                                let pen = 1e-5, kind = 0, kc = 0, qa = 0, qb = 0, qc = 0, qd = 0, qe = 0;
                                dx = x - hp.x; dy = y - hp.y; dz = z - hp.z;
                                if (dx * dx + dy * dy + dz * dz < 0.09) {
                                    const lx = m00 * dx + m10 * dy + m20 * dz + ox, ly = m01 * dx + m11 * dy + m21 * dz + oy, lz = m02 * dx + m12 * dy + m22 * dz + oz;
                                    const ex = lx * iRx, ey = ly * iRy, ez = lz * iRz, el = Math.sqrt(ex * ex + ey * ey + ez * ez);
                                    let lim = er[ki] * 0.985; if (lim > 1.03) lim = 1.03;
                                    const pe = (lim - el) * RM;
                                    if (pe > pen) { pen = pe; kind = 1; qa = ex; qb = ey; qc = ez; qd = el; qe = lim; }
                                    // a hat is on the head above the brim: hair in the band under its shell is pushed in, to lie on the head
                                    else if (hatK && ey > -0.15 && el > 1.03 && el < hatK && (el - 1.03) * RM > pen) { pen = (el - 1.03) * RM; kind = 4; qa = ex; qb = ey; qc = ez; qd = el; qe = 1.03; }
                                }
                                const lyN = m01 * (x - hp.x) + m11 * (y - hp.y) + m21 * (z - hp.z) + oy;      // (height in the head's frame, from its centre: the neck counts only below the skull)
                                for (let c = 0; c < NSHAPE; c++) {
                                    if (c === 0 && lyN > skullY) continue;
                                    const o2 = c * 12, mx = x - cap[o2 + 8], my = y - cap[o2 + 9], mz = z - cap[o2 + 10];
                                    if (mx * mx + my * my + mz * mz > cap[o2 + 11]) continue;
                                    const ax2 = x - cap[o2], ay2 = y - cap[o2 + 1], az2 = z - cap[o2 + 2];
                                    let u = (ax2 * cap[o2 + 3] + ay2 * cap[o2 + 4] + az2 * cap[o2 + 5]) * cap[o2 + 6]; u = u < 0 ? 0 : u > 1 ? 1 : u;
                                    const qx3 = x - (cap[o2] + cap[o2 + 3] * u), qy3 = y - (cap[o2 + 1] + cap[o2 + 4] * u), qz3 = z - (cap[o2 + 2] + cap[o2 + 5] * u), d = Math.sqrt(qx3 * qx3 + qy3 * qy3 + qz3 * qz3) || 1e-6;
                                    if (cap[o2 + 7] - d > pen) { pen = cap[o2 + 7] - d; kind = 2; kc = c; qa = qx3 / d; qb = qy3 / d; qc = qz3 / d; qd = u; }
                                }
                                if (seat && y > sLow) { const sw = (y - sw0) * 5, dd = (x - spx) * snx + (y - spy) * sny + (z - spz) * snz + (sw < 0 ? 0 : sw > 1 ? 0.14 : sw * 0.14); if (-dd > pen) { pen = -dd; kind = 3; } }
                                if (kind === 0) break;
                                if (kind === 1 || kind === 4) {
                                    const m = qe / (qd || 1e-6), qx4 = qa * m * Rr.x - ox, qy4 = qb * m * Rr.y - oy, qz4 = qc * m * Rr.z - oz;
                                    x = hp.x + m00 * qx4 + m01 * qy4 + m02 * qz4; y = hp.y + m10 * qx4 + m11 * qy4 + m12 * qz4; z = hp.z + m20 * qx4 + m21 * qy4 + m22 * qz4;
                                    const gx = qa * iRx, gy = qb * iRy, gz = qc * iRz, gl2 = 1 / (Math.sqrt(gx * gx + gy * gy + gz * gz) || 1e-6);
                                    nx = (m00 * gx + m01 * gy + m02 * gz) * gl2; ny = (m10 * gx + m11 * gy + m12 * gz) * gl2; nz = (m20 * gx + m21 * gy + m22 * gz) * gl2;
                                } else if (kind === 2) {
                                    const o2 = kc * 12, r = cap[o2 + 7];
                                    x = cap[o2] + cap[o2 + 3] * qd + qa * r; y = cap[o2 + 1] + cap[o2 + 4] * qd + qb * r; z = cap[o2 + 2] + cap[o2 + 5] * qd + qc * r; nx = qa; ny = qb; nz = qc;
                                } else {
                                    x += snx * pen; y += sny * pen; z += snz * pen; nx = snx; ny = sny; nz = snz;
                                }
                                if (kind === 4) { dx = x - px; dy = y - py; dz = z - pz; l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6; sc = seg / l; x = px + dx * sc; y = py + dy * sc; z = pz + dz * sc; }
                                else if (it < 9) {
                                    // slide: the plane through the point, facing out; where on it the strand's length from the point before is right
                                    const hh = (px - x) * nx + (py - y) * ny + (pz - z) * nz;
                                    dx = x - px + nx * hh; dy = y - py + ny * hh; dz = z - pz + nz * hh;
                                    const wl = Math.sqrt(dx * dx + dy * dy + dz * dz);
                                    if (hh < seg && hh > -seg && wl > 1e-7) { const kk2 = Math.sqrt(seg * seg - hh * hh) / wl; x = px - nx * hh + dx * kk2; y = py - ny * hh + dy * kk2; z = pz - nz * hh + dz * kk2; }
                                    else { dx = x - px; dy = y - py; dz = z - pz; l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6; sc = seg / l; x = px + dx * sc; y = py + dy * sc; z = pz + dz * sc; }
                                }
                            }
                            // (round 26) the face kept clear: scalp hair below the brows and in front of the cheeks goes out to the side
                            if (g < NGH) {
                                const ddx = x - hp.x, ddy = y - hp.y, ddz = z - hp.z;
                                const lx = (m00 * ddx + m10 * ddy + m20 * ddz + ox) * iRx, ly = (m01 * ddx + m11 * ddy + m21 * ddz + oy) * iRy, lz = (m02 * ddx + m12 * ddy + m22 * ddz + oz) * iRz;
                                if (ly < -0.32 && ly > -2.2 && lz > 0.15 && lx < 0.84 && lx > -0.84) {
                                    const nx2 = (lx < 0 ? -0.84 : 0.84) - lx, ax2 = nx2 * Rr.x;
                                    x += m00 * ax2; y += m10 * ax2; z += m20 * ax2;
                                    dx = x - px; dy = y - py; dz = z - pz; l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6; sc = seg / l; x = px + dx * sc; y = py + dy * sc; z = pz + dz * sc;
                                }
                            }
                            // the point before gives up what the length took from this one (so a whipped tip does not gain speed)
                            if (i > 1) { const fx = (x - cx0) * FTL / h, fy = (y - cy0) * FTL / h, fz = (z - cz0) * FTL / h; const po = o - 3; vel[po] -= fx; vel[po + 1] -= fy; vel[po + 2] -= fz; }
                            vx = (x - x0) / h; vy = (y - y0) / h; vz = (z - z0) / h;
                            vel[o] = vx; vel[o + 1] = vy; vel[o + 2] = vz;
                            pos[o] = x; pos[o + 1] = y; pos[o + 2] = z;
                            gx = px; gy = py; gz = pz; px = x; py = y; pz = z;
                        }
                    }
                }
            }
        }
        // to the texture, relative to the head joint
        for (let gi = 0; gi < na; gi++) {
            const g = gi < inf.nG ? gi : NGH + (gi - inf.nG), b0 = (g >> 6) * GW + (g & 63) * 16;
            for (let i = 0; i < NP; i++) {
                const so = s0 + (b0 + i) * 4, o = (g * NP + i) * 3, a = pos[o] - hp.x, b = pos[o + 1] - hp.y, c = pos[o + 2] - hp.z;
                if (!(a > -20 && a < 20 && b > -20 && b < 20 && c > -20 && c < 20)) { bad = true; sim[so] = sim[so + 1] = sim[so + 2] = 0; continue; }
                sim[so] = a; sim[so + 1] = b; sim[so + 2] = c;
            }
        }
        if (bad) st.fresh = true;      // (a point that is not a number: the next frame starts the hair again at rest)
    }
}
void _q;
