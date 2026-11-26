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
    shortbeard: { len: 0.011, zone: 'all', lay: 0.7, clump: 0.15, curl: [0.001, 2], n: 0.5 },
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
float hShade = 1.0; vec3 hCol = vec3(0.0);
float hIgn(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;
const hairAlbedo = (mode) => /* glsl */`
    // PEOPLE-INPUT albedo
    float ht = vHair.x, hu = vHair.y, hr = vHair.w;
    float cover = clamp(vHair.z, 0.0, 1.0);
    ${mode === 'cards' ? `// a card: streaks of hair with gaps between them, ragged at the tip
    float st = fract(sin(floor((hu * 0.5 + 0.5) * 9.0) * 91.7 + hr * 37.0) * 43758.5);
    cover *= step(0.28 + 0.5 * ht * ht, st + 0.25 * (1.0 - abs(hu)));` : ''}
    ${mode === 'strands' ? 'cover = clamp(cover * 2.6, 0.0, 1.0) * smoothstep(1.0, 0.9, ht + 0.12 * hr);' : ''}
    ${mode === 'shell' ? '' : 'if (cover < 0.999 && cover < hIgn(gl_FragCoord.xy + hr * 61.0) * 0.999) discard;'}
    hShade = mix(0.42, 1.0, smoothstep(0.0, 0.45, ht)) * (0.72 + 0.5 * hr);
    hCol = mix(vHc0, vHc1, ht) ;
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
    put(0, F.neck.p.x, F.neck.p.y, F.neck.p.z, F.head.p.x, F.head.p.y, F.head.p.z, 0.052 * sc);
    put(1, L.x, L.y, L.z, R.x, R.y, R.z, 0.082 * sc);
    put(2, cp.x + ux * 0.11 + fx * 0.03, cp.y + uy * 0.11 + fy * 0.03, cp.z + uz * 0.11 + fz * 0.03, cp.x + ux * 0.27 + fx * 0.03, cp.y + uy * 0.27 + fy * 0.03, cp.z + uz * 0.27 + fz * 0.03, 0.088 * sc);
    put(3, cp.x - ux * 0.1 + fx * 0.04, cp.y - uy * 0.1 + fy * 0.04, cp.z - uz * 0.1 + fz * 0.04, cp.x + ux * 0.1 + fx * 0.04, cp.y + uy * 0.1 + fy * 0.04, cp.z + uz * 0.1 + fz * 0.04, 0.086 * sc);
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
        const uRest = { uGuides: { value: this.restTex }, uBones: { value: humans.boneTex }, uNbr: { value: this.nbrTex }, uPix: this.uPix };
        const uSim = { uGuides: { value: this.simTex }, uBones: { value: humans.boneTex }, uNbr: { value: this.nbrTex }, uPix: this.uPix };
        this.strandsM = new Ribbons(scene, 5000, NP, this.maxSlots * 2, uSim, { direct: true, mode: 'strands', head });
        this.cardsM = new Ribbons(scene, 600, 5, 96, uRest, { mode: 'cards', head, shadow: true });
        this.shellM = new Ribbons(scene, 64, 3, 320, uRest, { mode: 'shell', head, shadow: true });
        this.shadowM = new Ribbons(scene, 64, 3, this.maxSlots, uRest, { mode: 'shell', head, shadow: true, shadowOnly: true });      // the shadow of a strand head
        this.slots = new Array(this.maxSlots).fill(null);
        this.state = [];
        for (let i = 0; i < this.maxSlots; i++) this.state.push({ pos: new Float32Array(NG * NP * 3), prev: new Float32Array(NG * NP * 3), fig: null, t: 0, hp: new THREE.Vector3() });
        this.frame = 0; this.last = 0;
    }
    tex(data, w, h) { const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; return t; }
    setQuality() { /* the counts are read from humans.q every frame */ }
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
        const st = e.covered === 2 ? STYLES.bald : STYLES[e.hairStyle] || STYLES.short, bd = e.covered ? null : BEARDS[e.beard] || null;
        const pos = (i, out) => out.set(data[o0 + i * 4], data[o0 + i * 4 + 1], data[o0 + i * 4 + 2]);
        const A = new THREE.Vector3(), Bv = new THREE.Vector3(), Cv = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3(), d = new THREE.Vector3(), comb = new THREE.Vector3(), tg = new THREE.Vector3();
        const root = (c) => { pos(c.ia, A); pos(c.ib, Bv); pos(c.ic, Cv); n.crossVectors(_v.subVectors(Bv, A), _v2.subVectors(Cv, A)).normalize(); p.copy(A).multiplyScalar(1 - c.u - c.v).addScaledVector(Bv, c.u).addScaledVector(Cv, c.v); };
        // the head as an ellipsoid (for laying hair on it and keeping it out of it)
        const J = sh.J, k = sh.k, hb = H.headBase;
        const top = J['head-2'].y + 0.012, eyeY = (J['l-eye'].y + J['r-eye'].y) / 2;
        const C = new THREE.Vector3(0, eyeY + 0.3 * (top - eyeY), (hb.C[2] - hb.mouth[2]) * k + J.mouth.z);
        const R = new THREE.Vector3(hb.hx * k * 0.93, top - C.y, (hb.hz1 - hb.hz0) / 2 * k * 0.96);
        const hs = R.y / 0.105;      // the head's size against an average one
        const out = this.rest, r0 = sh.index * ROWS * GW * 4;
        const put = (g, i, v) => { const o = r0 + ((g >> 6) * GW + (g & 63) * 16 + i) * 4; out[o] = v.x; out[o + 1] = v.y; out[o + 2] = v.z; out[o + 3] = 1; };
        // (e0: how far out the strand's own root is on that ellipsoid, so hair that lies on the scalp really lies on it)
        let e0 = 1;
        const push = (v, lift) => { _v.subVectors(v, C).divide(R); const l = _v.length(), want = lift * e0; if (l < want) v.copy(_v.multiplyScalar(want / (l || 1)).multiply(R).add(C)); };
        const info = { style: st, beard: bd, nG: 0, nB: 0, C, R, pin: new Uint8Array(NG), stiff: new Float32Array(NG * NP), seg: new Float32Array(NG), hs, er: new Float32Array(NG * NP) };
        const put0 = put;
        // (how far out on the head's ellipsoid each point rests: the simulation never pushes it further out than that)
        const er = (g, i, v) => { info.er[g * NP + i] = Math.hypot((v.x - C.x) / R.x, (v.y - C.y) / R.y, (v.z - C.z) / R.z); };
        void put0;

        // head hair
        const use = [];
        // (under a hat only the hair below its brim is grown)
        const hatLine = !e.hat ? 9 : e.hat === 'beanie' || e.hat === 'helmet' ? 0.22 : 0.5, key = `${e.covered === 2 ? 'bald' : e.hairStyle}:${hatLine}`;
        for (const c of this.scalpPts) { const len = c.sy > hatLine ? 0 : this.lengthAt(st, c); if (len > 0) use.push([c, len]); if (use.length >= NGH - (st.tail ? st.tail.n * st.gather.length : 0)) break; }
        const gathers = (st.gather || []).map((gv) => new THREE.Vector3(gv[0], gv[1], gv[2]).normalize().multiply(R).multiplyScalar(1.03).add(C));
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
            p.copy(G0).addScaledVector(outw, 0.004);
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
        // beard
        let b = 0;
        const broots = [];
        if (bd) for (const c of this.beardPts) {
            const zone = bd.zone === 'lip' ? (c.my > 0.04 && c.my < 0.22 && Math.abs(c.sx) < 0.42) : bd.zone === 'chin' ? ((c.my > 0.04 && c.my < 0.22 && Math.abs(c.sx) < 0.4) || (c.by < 0.24 && Math.abs(c.sx) < 0.34 && c.sz > 0.3)) : true;
            if (!zone || c.f < 0.45) continue;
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
        info.hat = !!e.hat;
        info.key = this.keyOf(e);
        return info;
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

    // For tests: what is simulated for a figure (its slot's points in the world, the guides' data), or null
    inspect(fig) {
        const st = this.state.find((s) => s.fig === fig);
        return st ? { pos: st.pos, prev: st.prev, st, inf: this.info[fig.h.shape.index], rest: this.rest, r0: fig.h.shape.index * ROWS * GW * 4 } : null;
    }
    // -------------------------------------------------------------- every frame
    update(list, cam, time) {
        const H = this.humans, q = H.q, t0 = performance.now();
        const dt = Math.min(0.05, Math.max(0, time - this.last)); this.last = time;
        this.frame++;
        if (cam && cam.isPerspectiveCamera) this.uPix.value = 2 * Math.tan(cam.fov * Math.PI / 360) / Math.max(200, (cam.userData.viewH || (typeof window !== 'undefined' ? window.innerHeight : 720)));
        for (const m of [this.strandsM, this.cardsM, this.shellM, this.shadowM]) m.begin();
        // who keeps or gets a strand slot: the nearest figures at level 0
        const want = [];
        for (const f of list) { if (want.length >= Math.min(q.strands, this.maxSlots)) break; if (f.lod === 0 && !f.ghost && this.info[f.h.shape.index].nG + this.info[f.h.shape.index].nB > 0) want.push(f); }
        for (const st of this.state) if (st.fig && !want.includes(st.fig)) { st.fig.hairSlot = 0; st.fig = null; }
        for (const f of want) if (!this.state.some((s) => s.fig === f)) { const st = this.state.find((s) => !s.fig); if (st) { st.fig = f; st.fresh = true; f.hairSlot = this.state.indexOf(st) + 1; } }
        let simmed = false;
        for (const f of list) {
            if (f.row === undefined || f.lod === undefined) continue;
            const inf = this.info[f.h.shape.index];
            if (!inf.nG && !inf.nB) continue;
            const st = inf.style, slot = f.hairSlot ? this.state[f.hairSlot - 1] : null, d = f._d || 0;
            const ghost = f.ghost ? 1 : 0;
            const common = (a, o, rowBase, boneRow, shown, width, sRow, nG, first, clump, curl, frizz, segLen) => {
                a[o] = rowBase; a[o + 1] = boneRow; a[o + 2] = shown; a[o + 3] = width;
                a[o + 4] = sRow; a[o + 5] = nG; a[o + 6] = first; a[o + 7] = f.h.seed * 97;
                a[o + 8] = f.h.hair[0] * 0.8; a[o + 9] = f.h.hair[1] * 0.8; a[o + 10] = f.h.hair[2] * 0.8; a[o + 11] = clump;
                a[o + 12] = Math.min(1, f.h.hair[0] * 1.25 + 0.012); a[o + 13] = Math.min(1, f.h.hair[1] * 1.2 + 0.01); a[o + 14] = Math.min(1, f.h.hair[2] * 1.12 + 0.008); a[o + 15] = curl[0] * inf.hs;
                a[o + 16] = 0; a[o + 17] = 0; a[o + 18] = 0; a[o + 19] = curl[1];
                a[o + 20] = frizz * inf.hs; a[o + 21] = segLen; a[o + 22] = 0; a[o + 23] = ghost;
                a[o + 24] = inf.C.x; a[o + 25] = inf.C.y; a[o + 26] = inf.C.z; a[o + 27] = 0;
            };
            const row = f.h.shape.index * ROWS;
            if (slot && q.strandN > 0) {
                // simulated strands: fewer and wider with distance
                this.simulate(slot, f, inf, dt);
                simmed = true;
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
                    if (o >= 0) { const a = this.strandsM.inst; common(a, o, srow, -1, nS, 0.0006 * Math.sqrt(1500 / nS), inf.beardRow, inf.nB, NGH, inf.beard.clump, inf.beard.curl, 0.002, inf.seg[NGH]); a[o + 16] = head.x; a[o + 17] = head.y; a[o + 18] = head.z; this.local(a, o, inf, f); }
                }
                if (inf.nG && st.vol) { const o = this.shadowM.add(64); if (o >= 0) common(this.shadowM.inst, o, row, f.row, 64, 0.065 * inf.hs, inf.styleRow, inf.nG, 0, st.clump, [0, 0], 0, inf.seg[0]); }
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
        s.strands = this.strandsM.n; s.cards = this.cardsM.n; s.shell = this.shellM.n;
        s.tris = this.strandsM.end(this.frame) + this.cardsM.end(this.frame) + this.shellM.end(this.frame); this.shadowM.end(this.frame);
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

    // One step of a head's guides. Positions are kept in the world (so the head's own
    // movement throws the hair about) and written to the texture relative to the head joint.
    simulate(st, f, inf, dt) {
        const pos = st.pos, prev = st.prev, rest = this.rest, r0 = f.h.shape.index * ROWS * GW * 4, sim = this.sim, s0 = (f.hairSlot - 1) * ROWS * GW * 4;
        const hq = f.f.head.q, hp = f.f.head.p, R = f.h.shape.rest, hb = this.humans.bone.head * 7;
        const rx = R[hb], ry = R[hb + 1], rz = R[hb + 2];
        _qi.copy(hq).invert();
        const jumped = st.fresh || hp.distanceToSquared(st.hp) > 0.6 || dt <= 0;
        st.hp.copy(hp); st.fresh = false;
        const steps = dt > 0 ? 2 : 0, h = dt / 2;
        const C = inf.C, Rr = inf.R;
        // spheres the hair stays out of: neck, shoulders, chest, upper back
        const F = f.f, sph = this.sph || (this.sph = [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()]);
        const hs = inf.hs, up = _v2.set(0, 1, 0).applyQuaternion(F.chest.q);
        sph[0].set(F.neck.p.x, F.neck.p.y, F.neck.p.z, 0.058 * hs);
        sph[1].set(F.uaL.p.x, F.uaL.p.y - 0.015, F.uaL.p.z, 0.082 * hs); sph[2].set(F.uaR.p.x, F.uaR.p.y - 0.015, F.uaR.p.z, 0.082 * hs);
        sph[3].set(F.chest.p.x + up.x * 0.17, F.chest.p.y + up.y * 0.17, F.chest.p.z + up.z * 0.17, 0.135 * hs);
        sph[4].set(F.chest.p.x + up.x * 0.3, F.chest.p.y + up.y * 0.3, F.chest.p.z + up.z * 0.3, 0.1 * hs);
        const gust = 0.6 + 0.8 * Math.sin(this.last * 1.7 + f.h.seed * 9) * Math.sin(this.last * 0.53) + 0.4 * Math.sin(this.last * 5.1);
        const wx = this.wind.x * gust * this.gust, wz = this.wind.z * gust * this.gust;
        const total = NG;
        for (let g = 0; g < total; g++) {
            if (g >= inf.nG && g < NGH) { g = NGH - 1; continue; }
            if (g >= NGH + inf.nB) break;
            const pinned = inf.pin[g] || jumped, seg = inf.seg[g];
            for (let i = 0; i < NP; i++) {
                const ro = r0 + ((g >> 6) * GW + (g & 63) * 16 + i) * 4, o = (g * NP + i) * 3;
                // where the point is at rest, in the world
                _v.set(rest[ro] - rx, rest[ro + 1] - ry, rest[ro + 2] - rz).applyQuaternion(hq);
                const tx = _v.x + hp.x, ty = _v.y + hp.y, tz = _v.z + hp.z;
                if (i === 0 || pinned) { pos[o] = prev[o] = tx; pos[o + 1] = prev[o + 1] = ty; pos[o + 2] = prev[o + 2] = tz; continue; }
                const k = inf.stiff[g * NP + i];
                for (let s = 0; s < steps; s++) {
                    let x = pos[o], y = pos[o + 1], z = pos[o + 2];
                    const vx = (x - prev[o]) * 0.965, vy = (y - prev[o + 1]) * 0.965, vz = (z - prev[o + 2]) * 0.965;
                    prev[o] = x; prev[o + 1] = y; prev[o + 2] = z;
                    const lim = 1 - k;      // limp hair feels gravity and wind, stiff hair hardly
                    x += vx + wx * lim * h * h * 14; y += vy - 9.8 * lim * h * h * 0.5; z += vz + wz * lim * h * h * 14;
                    // towards its rest shape
                    const kk = 1 - Math.pow(1 - k, h * 60);
                    x += (tx - x) * kk; y += (ty - y) * kk; z += (tz - z) * kk;
                    // keep its length from the point before
                    const px = pos[o - 3], py = pos[o - 2], pz = pos[o - 1];
                    let dx = x - px, dy = y - py, dz = z - pz, l = Math.hypot(dx, dy, dz) || 1e-6;
                    x = px + dx / l * seg; y = py + dy / l * seg; z = pz + dz / l * seg;
                    // out of the head (an ellipsoid in the head's own frame) and the body
                    _v.set(x - hp.x, y - hp.y, z - hp.z).applyQuaternion(_qi);
                    const ex = (_v.x + rx - C.x) / Rr.x, ey = (_v.y + ry - C.y) / Rr.y, ez = (_v.z + rz - C.z) / Rr.z, el = Math.hypot(ex, ey, ez);
                    const lim1 = Math.min(1.03, inf.er[g * NP + i] * 0.985);
                    if (el < lim1) { const m = lim1 / (el || 1); _v.set(ex * m * Rr.x + C.x - rx, ey * m * Rr.y + C.y - ry, ez * m * Rr.z + C.z - rz).applyQuaternion(hq); x = _v.x + hp.x; y = _v.y + hp.y; z = _v.z + hp.z; }
                    for (let c = 0; c < 5; c++) { const S = sph[c]; dx = x - S.x; dy = y - S.y; dz = z - S.z; l = dx * dx + dy * dy + dz * dz; if (l < S.w * S.w) { l = Math.sqrt(l) || 1e-6; x = S.x + dx / l * S.w; y = S.y + dy / l * S.w; z = S.z + dz / l * S.w; } }
                    pos[o] = x; pos[o + 1] = y; pos[o + 2] = z;
                }
            }
            // to the texture, relative to the head joint
            for (let i = 0; i < NP; i++) { const so = s0 + ((g >> 6) * GW + (g & 63) * 16 + i) * 4, o = (g * NP + i) * 3; sim[so] = pos[o] - hp.x; sim[so + 1] = pos[o + 1] - hp.y; sim[so + 2] = pos[o + 2] - hp.z; }
        }
    }
}
void _q;
