// People as jointed figures. A figure is a skeleton: pelvis, three spine joints, neck,
// head, collar bones, two arms with elbows, wrists and fifteen finger joints each, two
// legs with knees, ankles and toes, two eyes. It is posed by numbers (poses.js), then
// hands and feet can be pulled to targets by two-bone inverse kinematics (a hand on a
// door handle, on a steering wheel; a foot on a kerb), a hand may be given an
// orientation too, and fingers close on what a hand holds.
//
// What is drawn on the skeleton depends on the build. With the people pack (the full
// build) every figure is one of the hundred people of humanroster.js, a skinned human mesh
// with clothes, a face and hair, drawn by humans.js and hair.js at a level of detail
// chosen by distance. Without it (the lite build) a figure is dressed in rounded blocks,
// all of them instances of one box, as the game drew people before.
//
// The public surface is the same either way: FigurePool.make(look), fig.free(), fig.pos,
// fig.yaw, fig.visible, fig.detail, fig.ghost, fig.parent, fig.setIK(name, target,
// weight, pole, quat), fig.solve(), fig.draw(), fig.handPos / handQuat / headPos,
// fig.held, fig.wet, fig.exertion, and the pose vector indexed by P.

import * as THREE from 'three';
import { peoplePack } from './humanpack.js';
import { Humans } from './humans.js';
import { Hair } from './hair.js';
import { SHAPES, resolveLook } from './humanroster.js';

// ------------------------------------------------------------------ the pose vector
export const P = {
    X: 0, Y: 1, Z: 2, PITCH: 3, ROLL: 4, YAW: 5,          // pelvis offset (metres) and tilt
    SP: 6, SY: 7, SR: 8,                                   // spine pitch (forward +), yaw, roll
    HP: 9, HY: 10, HR: 11,                                 // head
    LSP: 12, LSR: 13, LST: 14, LE: 15,                     // left shoulder pitch (forward +), roll (out +), twist, elbow
    RSP: 16, RSR: 17, RST: 18, RE: 19,
    LHP: 20, LHR: 21, LHT: 22, LK: 23, LA: 24,             // left hip pitch (forward +), roll (out +), twist, knee, ankle
    RHP: 25, RHR: 26, RHT: 27, RK: 28, RA: 29,
    BROW: 30, MOUTH: 31,                                   // brows -1 (frown) .. 1 (raised), mouth 0 .. 1 open
    // added with the human figures (0 is neutral for all of them, so older clips need not know them)
    LGRIP: 32, RGRIP: 33,                                  // fingers: 0 relaxed .. 1 a fist (a hand with an IK target closes by itself)
    SMILE: 34, BLINK: 35, PAIN: 36, PURSE: 37,             // face: 0 .. 1
    EYEX: 38, EYEY: 39,                                    // where the eyes look, radians (left +, up +)
    LTOE: 40, RTOE: 41,                                    // toes bent up, radians (they bend by themselves at toe-off)
    N: 42,
};
// the part of a pose an upper-body action takes over
export const UPPER = [P.SP, P.SY, P.SR, P.HP, P.HY, P.HR, P.LSP, P.LSR, P.LST, P.LE, P.RSP, P.RSR, P.RST, P.RE, P.BROW, P.MOUTH, P.LGRIP, P.RGRIP, P.SMILE, P.PAIN, P.PURSE];
export const FACE = [P.BROW, P.MOUTH, P.SMILE, P.BLINK, P.PAIN, P.PURSE, P.EYEX, P.EYEY];

const B = { hip: 0.92, spine: 0.1, chest: 0.44, shoulder: 0.21, shoulderY: 0.38, neck: 0.06, upper: 0.29, fore: 0.26, hipW: 0.095, thigh: 0.44, shin: 0.42, ankle: 0.06 };
export const BODY = B;

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qs = new THREE.Quaternion(), _qh = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
const _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _c = new THREE.Color(), _x = new THREE.Vector3(1, 0, 0), _yAx = new THREE.Vector3(0, 1, 0), _zAx = new THREE.Vector3(0, 0, 1), _I = new THREE.Quaternion();
const RGB = new Map();      // colour (0xrrggbb) -> its linear RGB, for box()
const _bx = new THREE.Vector3(), _by = new THREE.Vector3(), _bz = new THREE.Vector3(), _bm = new THREE.Matrix4();
// (round 16, animation LOD: Figure.rebase / the block figures' replay)
const _rp = new THREE.Vector3(), _rq = new THREE.Quaternion(), _rq2 = new THREE.Quaternion(), _rd = new THREE.Quaternion();
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// ------------------------------------------------------------------ the blocks (lite build)
function roundedBox() {
    const g = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2);
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
        _v.fromBufferAttribute(p, i);
        const corner = (Math.abs(_v.x) > 0.4 ? 1 : 0) + (Math.abs(_v.y) > 0.4 ? 1 : 0) + (Math.abs(_v.z) > 0.4 ? 1 : 0);
        const k = corner === 3 ? 0.86 : corner === 2 ? 0.94 : 1;
        _v2.copy(_v).multiplyScalar(k);
        p.setXYZ(i, _v2.x, _v2.y, _v2.z);
        _v3.fromBufferAttribute(n, i).lerp(_v.clone().normalize(), 0.45).normalize();
        n.setXYZ(i, _v3.x, _v3.y, _v3.z);
    }
    return g;
}
function boxMaterial(uTime) {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = uTime;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec2 aFx; varying vec2 vFx; varying vec3 vLp;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vFx = aFx;
                vLp = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));`)
            .replace('#include <project_vertex>', '#include <project_vertex>\nif (aFx.y > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec2 vFx; varying vec3 vLp; uniform float uTime;\nfloat fh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }')
            .replace('#include <color_fragment>', `#include <color_fragment>
                float wet = max(vFx.x, 0.0), soak = max(-vFx.x, 0.0), bead = 0.0;
                if (wet > 0.02) {
                    vec2 g = vec2((vLp.x + vLp.z * 1.37) * 46.0, vLp.y * 27.0);
                    vec2 cell = floor(g);
                    float r = fh(cell);
                    g.y += uTime * (0.2 + r * 0.7) * step(0.55, r);
                    g.x += (r - 0.5) * 0.5;
                    vec2 f = fract(g) - 0.5;
                    cell = floor(g);
                    r = fh(cell + 3.7);
                    bead = smoothstep(0.26, 0.1, length(f * vec2(1.0, 0.62))) * step(1.0 - wet * 0.38, r);
                    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.08 + 0.07, bead);
                    diffuseColor.rgb *= 1.0 - wet * 0.08;
                }
                if (soak > 0.02) {
                    float edge = fh(floor(vLp.xy * 55.0)) * 0.1;
                    float chest = length(vec2(vLp.x * 2.4, (vLp.y - 0.07) * 1.7));
                    float pit = length(vec2((abs(vLp.x) - 0.17) * 3.0, (vLp.y - 0.1) * 2.2));
                    float blot = smoothstep(0.1 + soak * 0.5, 0.02 + soak * 0.42, min(chest, pit + 0.12) + edge);
                    diffuseColor.rgb *= 1.0 - 0.3 * blot;
                }`)
            .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
                roughnessFactor = mix(roughnessFactor, 0.22, wet * 0.8);
                roughnessFactor = mix(roughnessFactor, 0.04, bead);`);
    };
    return mat;
}

// The sixteen cuts of hair as blocks on the head ([x, y, z, wide, high, deep] in parts of
// the figure's height, six numbers a block), and the hats ([..., which colour]: 0 the
// hat's first, 1 its second, 2 black).
const TOPB = [0, 0.225, -0.005, 0.205, 0.07, 0.225], BACKB = [0, 0.15, -0.085, 0.2, 0.15, 0.06];
const HAIR_BLOCKS = {
    short: [...TOPB, ...BACKB],
    cropped: [0, 0.232, -0.005, 0.2, 0.04, 0.22, 0, 0.16, -0.09, 0.196, 0.13, 0.04],
    buzz: [0, 0.236, -0.005, 0.196, 0.022, 0.216, 0, 0.165, -0.098, 0.194, 0.12, 0.02],
    bald: [],
    receding: [0, 0.225, -0.03, 0.2, 0.06, 0.17, ...BACKB],
    afro: [0, 0.25, -0.01, 0.29, 0.17, 0.3, 0, 0.14, -0.09, 0.27, 0.16, 0.1],
    curls: [0, 0.235, -0.005, 0.24, 0.1, 0.25, 0, 0.12, -0.09, 0.23, 0.2, 0.09, 0.105, 0.13, -0.01, 0.03, 0.16, 0.14, -0.105, 0.13, -0.01, 0.03, 0.16, 0.14],
    long: [...TOPB, ...BACKB, 0, 0, -0.095, 0.21, 0.3, 0.07, 0.1, 0.08, -0.03, 0.025, 0.22, 0.1, -0.1, 0.08, -0.03, 0.025, 0.22, 0.1],
    bob: [...TOPB, ...BACKB, 0, 0.07, -0.09, 0.215, 0.14, 0.07, 0.102, 0.1, 0, 0.028, 0.16, 0.16, -0.102, 0.1, 0, 0.028, 0.16, 0.16],
    fringe: [...TOPB, ...BACKB, 0, 0.192, 0.1, 0.19, 0.035, 0.03],
    ponytail: [...TOPB, ...BACKB, 0, 0.1, -0.15, 0.06, 0.2, 0.06],
    bun: [...TOPB, ...BACKB, 0, 0.24, -0.12, 0.09, 0.09, 0.09],
    braids: [...TOPB, ...BACKB, 0.07, 0.02, -0.11, 0.04, 0.26, 0.04, -0.07, 0.02, -0.11, 0.04, 0.26, 0.04],
    dreads: [...TOPB, ...BACKB, -0.08, 0.02, -0.105, 0.03, 0.26, 0.035, -0.04, 0.01, -0.11, 0.03, 0.28, 0.035, 0, 0.02, -0.112, 0.03, 0.26, 0.035, 0.04, 0.01, -0.11, 0.03, 0.28, 0.035, 0.08, 0.02, -0.105, 0.03, 0.26, 0.035],
    mohawk: [0, 0.26, -0.02, 0.045, 0.11, 0.2],
    undercut: [0, 0.235, 0, 0.19, 0.07, 0.21, 0, 0.16, -0.095, 0.192, 0.1, 0.02],
};
const HAT_BLOCKS = {
    cap: [0, 0.232, -0.005, 0.212, 0.075, 0.232, 0, 0, 0.2, 0.14, 0.17, 0.016, 0.1, 1],
    beanie: [0, 0.215, -0.005, 0.214, 0.11, 0.234, 0, 0, 0.17, -0.005, 0.218, 0.03, 0.238, 1],
    fedora: [0, 0.25, -0.005, 0.19, 0.09, 0.2, 0, 0, 0.205, -0.005, 0.33, 0.014, 0.34, 0, 0, 0.217, -0.005, 0.194, 0.02, 0.204, 2],
    hardhat: [0, 0.24, -0.005, 0.22, 0.085, 0.24, 0, 0, 0.2, 0.02, 0.25, 0.014, 0.29, 0, 0, 0.287, -0.005, 0.04, 0.014, 0.2, 0],
    helmet: [0, 0.2, -0.02, 0.235, 0.17, 0.25, 0, 0, 0.165, 0.11, 0.2, 0.012, 0.04, 1],
    peaked: [0, 0.2, -0.005, 0.21, 0.04, 0.23, 1, 0, 0.245, 0, 0.25, 0.05, 0.27, 0, 0, 0.185, 0.13, 0.17, 0.014, 0.09, 2],
};

// ------------------------------------------------------------------ looks
const SKINS = [0xf1c8a8, 0xe0ac86, 0xc68c64, 0x9a6a46, 0x6e4a32, 0x4a3022, 0xf6d6bc];
const SHIRTS = [0xd8d8d8, 0x2a4a8a, 0xb02a2a, 0x2a7a4a, 0xe0b030, 0x222222, 0x7a3a8a, 0xf08a3a, 0x5a8ab0, 0xe8e0d0, 0x00abeb, 0xffc837, 0xf2f2f2, 0x8a2a4a];
const PANTS = [0x2a3a5a, 0x1a1a1a, 0x5a4a3a, 0x8a8070, 0x3a3a3a, 0x2a2a4a, 0xa09070, 0x4a5a3a];
const HAIRS = [0x1a1410, 0x3a2a1a, 0x6a4a2a, 0xb08a50, 0x8a8a8a, 0x2a1a10, 0xd8c890, 0x7a2a1a];
const SHOES = [0x141414, 0x3a2a1c, 0xe8e8e8, 0x6a1a1a];

// Fill in whatever a look does not say (the old crowd's looks have skin, shirt, pants,
// hair, height, width). Body types: slim, average, broad, heavy; short to tall.
export function fullLook(look = {}, rnd = Math.random) {
    const pick = (a) => a[Math.floor(rnd() * a.length) % a.length];
    // (round 23: every look gets the same fields in the same order first, whatever order the caller's object had them in, so
    // that the code reading them every frame (blocks(), solve(), the poses) sees one kind of object and not a dozen: a
    // fraction read from an object of a kind the engine cannot tell in advance is a new number object each time)
    const l = { skin: look.skin, shirt: look.shirt, pants: look.pants, hair: look.hair, shoes: look.shoes, height: look.height, width: look.width, build: look.build, belly: look.belly, female: look.female, hairStyle: look.hairStyle, sleeves: look.sleeves, shorts: look.shorts, hat: look.hat, gait: look.gait, style: look.style,
        kidLeg: look.kidLeg ?? 1, kidTrunk: look.kidTrunk ?? 1, kidHead: look.kidHead ?? 1 };      // (round 29: a child's proportions, the block figures)
    for (const k in look) if (!(k in l)) l[k] = look[k];
    l.skin ??= pick(SKINS); l.shirt ??= pick(SHIRTS); l.pants ??= pick(PANTS); l.hair ??= pick(HAIRS); l.shoes ??= pick(SHOES);
    l.height ??= 0.92 + rnd() * 0.16; l.width ??= 0.9 + rnd() * 0.2;
    l.build ??= [0.86, 1, 1, 1.12, 1.3][Math.floor(rnd() * 5)];       // thickness of trunk and limbs
    l.belly ??= l.build > 1.2 ? 1.35 : 1 + rnd() * 0.12;
    l.female ??= rnd() < 0.48;
    l.hairStyle ??= l.female ? (rnd() < 0.7 ? 1 : 0) : (rnd() < 0.12 ? 2 : rnd() < 0.15 ? 3 : 0);   // 0 short, 1 long, 2 bald, 3 cap, 4 peaked cap
    l.sleeves ??= rnd() < 0.55 ? 0 : 1;      // 0 short, 1 long
    l.shorts ??= rnd() < 0.22;
    l.hat ??= pick(SHIRTS);
    l.gait ??= { stride: 0.85 + rnd() * 0.3, arms: 0.6 + rnd() * 0.8, bounce: 0.6 + rnd() * 0.9, lean: (rnd() - 0.4) * 0.12, sway: 0.5 + rnd() * 1.2, cadence: 0.92 + rnd() * 0.16 };
    return l;
}

// the lengths the solver needs, for a figure of blocks
function blockDims(L) {
    const h = L.height, wS = L.female ? 0.9 : 1, wH = L.female ? 1.1 : 1, v = (x, y, z) => new THREE.Vector3(x, y, z);
    // (round 29) a child: shorter legs and arms, a big head for the height (1 for an adult)
    const hl = h * L.kidLeg, ht = h * L.kidTrunk, hh = h * L.kidHead;
    const d = { hipH: B.hip * hl, sp1: v(0, B.spine * ht * 0.3, 0), sp2: v(0, B.spine * ht * 0.35, 0), sp3: v(0, B.spine * ht * 0.35, 0), neck: v(0, B.chest * ht, 0), head: v(0, B.neck * ht, 0), eye: [v(0.045 * hh, 0.14 * hh, 0.1 * hh), v(-0.045 * hh, 0.14 * hh, 0.1 * hh)], headTop: 0.24 * hh, arm: {}, leg: {}, fingers: null };
    for (const t of [1, -1]) {
        d.arm[t] = { clav: v(t * 0.04 * h, B.shoulderY * ht, 0), sh: v(t * (B.shoulder * h * L.width * wS - 0.04 * h), 0, 0), upper: B.upper * hl, fore: B.fore * hl, palm: 0.045 * h };
        d.leg[t] = { hip: v(t * B.hipW * h * L.width * wH, 0, 0), thigh: B.thigh * hl, shin: B.shin * hl, ankle: B.ankle * h, ball: v(0, -0.03 * h, 0.1 * h), toe: v(0, 0, 0.07 * h) };
    }
    return d;
}

// ------------------------------------------------------------------ the pool
let shared = null;      // the human renderer is one per page (one scene is ever built)
export class FigurePool {
    constructor(scene, capacity = 3600, opts = {}) {
        this.capacity = capacity; this.scene = scene;
        this.uTime = { value: 0 };
        this.n = 0; this.time = 0;
        this.fxNow = 0.5;          // (round 23: boxN()'s wet look, a fraction from the start)
        this.figures = new Set();
        this.camera = opts.camera || null;
        const pack = opts.blocks ? null : peoplePack();
        if (pack) {
            if (!shared || shared.scene !== scene) {
                const humans = new Humans(scene, pack, null, opts.quality || 'high');
                humans.build(SHAPES);
                shared = { scene, humans, hair: new Hair(scene, humans, pack), pools: new Set() };
            }
            this.humans = shared.humans; this.hair = shared.hair; shared.pools.add(this);
            this.list = [];
            // the camera of the frame, if nobody tells us: a mesh that is always drawn hears of it
            this.probe = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ visible: true }));
            this.probe.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
            this.probe.frustumCulled = false;
            this.probe.onBeforeRender = (r, s, cam) => { if (!cam.isOrthographicCamera) this.seenCamera = cam; };
            scene.add(this.probe);
            this.mesh = this.probe;      // (older code hides or shows `mesh`)
            return;
        }
        const geo = roundedBox();
        geo.setAttribute('aFx', new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2));
        this.mesh = new THREE.InstancedMesh(geo, boxMaterial(this.uTime), capacity);
        this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
        geo.attributes.aFx.setUsage(THREE.DynamicDrawUsage);
        this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.castShadow = true;
        scene.add(this.mesh);
    }
    setQuality(name) { if (this.humans) { this.humans.setQuality(name); this.hair.setQuality(name); } }
    make(look) { const f = new Figure(this, look); this.figures.add(f); return f; }
    free(f) { this.figures.delete(f); if (f.hairSlot) this.hair.release(f); }
    begin(time) { this.n = 0; this.time = time; this.uTime.value = time; if (this.humans) this.list.length = 0; }
    box(q, p, ox, oy, oz, sx, sy, sz, color, fx, ghost) {
        if (this.n >= this.capacity) return;
        _v.set(ox, oy, oz).applyQuaternion(q).add(p);
        _m.compose(_v, q, _s.set(sx, sy, sz));
        const i = this.n++;
        _m.toArray(this.mesh.instanceMatrix.array, i * 16);
        // (a colour is turned into linear RGB once: Color.setHex allocates on the way)
        let rgb = RGB.get(color);
        if (rgb === undefined) { _c.setHex(color); rgb = new Float32Array([_c.r, _c.g, _c.b]); RGB.set(color, rgb); }
        const c = this.mesh.instanceColor.array;
        c[i * 3] = rgb[0]; c[i * 3 + 1] = rgb[1]; c[i * 3 + 2] = rgb[2];
        const a = this.mesh.geometry.attributes.aFx.array;
        a[i * 2] = fx; a[i * 2 + 1] = ghost;
    }
    // (round 23) box() with its numbers read from a figure's table (Figure.blocksPlan): N[o .. o + 8] as box()'s arguments after
    // q and p, the wet look's value in this.fxNow. Numbers handed to a function the engine does not compile into its caller are
    // new objects, nine a block, twenty blocks a figure, every frame; read here from the table they are not.
    boxN(q, p, N, o) {
        if (this.n >= this.capacity) return;
        _v.set(N[o], N[o + 1], N[o + 2]).applyQuaternion(q).add(p);
        _m.compose(_v, q, _s.set(N[o + 3], N[o + 4], N[o + 5]));
        const i = this.n++;
        _m.toArray(this.mesh.instanceMatrix.array, i * 16);
        const color = N[o + 6] | 0;
        let rgb = RGB.get(color);
        if (rgb === undefined) { _c.setHex(color); rgb = new Float32Array([_c.r, _c.g, _c.b]); RGB.set(color, rgb); }
        const c = this.mesh.instanceColor.array;
        c[i * 3] = rgb[0]; c[i * 3 + 1] = rgb[1]; c[i * 3 + 2] = rgb[2];
        const a = this.mesh.geometry.attributes.aFx.array;
        a[i * 2] = this.fxNow; a[i * 2 + 1] = N[o + 8];
    }
    end() {
        if (this.humans) {
            // every pool of the page hands its figures to the one renderer
            const h = this.humans, cam = this.camera || this.seenCamera || null;
            h.begin(this.time);
            for (const pool of shared.pools) for (const f of pool.list) h.submit(f);
            h.end(cam);
            this.hair.update(h.list, cam, this.time);
            this.n = h.stats.n * 22;      // (the old count of blocks: about 22 a figure)
            return;
        }
        this.mesh.count = this.n;
        this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; this.mesh.geometry.attributes.aFx.needsUpdate = true;
    }
}

// A joint frame: where it is and how it is turned.
class Frame { constructor() { this.p = new THREE.Vector3(); this.q = new THREE.Quaternion(); } }

// Orientation whose -y axis lies along `dir` and whose z axis leans towards `fwd`.
// The forward a limb's two bones are turned by: the trunk's forward, or, when the limb is bent, the
// way it bends (the forearm's side of the upper arm; the side of the thigh opposite the shin), so
// that the elbow or the knee bends about its own axis and the skin never twists there.
// a, b, c: shoulder (hip), elbow (knee), hand (ankle); dir 1 for an arm, -1 for a leg. Writes into fwd.
const _bend = new THREE.Vector3(), _lu = new THREE.Vector3(), _ll = new THREE.Vector3();
function limbRef(fwd, a, b, c, dir) {
    _lu.subVectors(b, a).normalize(); _ll.subVectors(c, b);
    const low = _ll.length();
    _ll.addScaledVector(_lu, -_ll.dot(_lu));
    const l = _ll.length();
    if (l < 1e-4 || low < 1e-4) return fwd;
    _ll.multiplyScalar(dir / l);
    // (straight: the trunk's forward; bent more than about 15 degrees: the bend's)
    const w = Math.min(1, Math.max(0, (l / low - 0.1) / 0.2));
    fwd.lerp(_ll, w);
    if (fwd.lengthSq() < 1e-6) fwd.copy(_ll);
    return fwd.normalize();
}
function boneQuat(out, dir, fwd) {
    _by.copy(dir).negate().normalize();
    _bx.crossVectors(_by, fwd);
    if (_bx.lengthSq() < 1e-6) _bx.set(1, 0, 0);
    _bx.normalize();
    _bz.crossVectors(_bx, _by);
    _bm.makeBasis(_bx, _by, _bz);
    return out.setFromRotationMatrix(_bm);
}

// (the joints' names by side, spelt out: making them with 'cl' + S every frame made strings)
const SIDE_NAMES = (S) => ({ cl: 'cl' + S, ua: 'ua' + S, fa: 'fa' + S, h: 'h' + S, g: 'g' + S, th: 'th' + S, sh: 'sh' + S, ft: 'ft' + S, toe: 'toe' + S });
const SIDES = [['L', 1, SIDE_NAMES('L')], ['R', -1, SIDE_NAMES('R')]];
export class Figure {
    constructor(pool, look) {
        this.pool = pool;
        this.pos = new THREE.Vector3();
        this.yaw = 0;
        this.parent = null;            // a Matrix4 the figure rides on (a car body), or null
        this.pose = new Float32Array(P.N);
        this.visible = true; this.ghost = false; this.detail = 1;
        this.wet = 0; this.exertion = 0;
        this.lod = 2; this.hero = false;
        this.expr = new Float32Array(8);
        this.wind = 0;
        // inverse kinematics: target (world), weight, pole (world direction for elbow or knee), orientation
        this.ik = { handL: null, handR: null, footL: null, footR: null };
        const f = this.f = {};
        for (const n of ['base', 'pelvis', 'sp1', 'sp2', 'chest', 'neck', 'head', 'eyeL', 'eyeR', 'clL', 'uaL', 'faL', 'hL', 'gL', 'clR', 'uaR', 'faR', 'hR', 'gR', 'thL', 'shL', 'ftL', 'toeL', 'thR', 'shR', 'ftR', 'toeR']) f[n] = new Frame();
        this.held = null;              // an Object3D carried in the right hand
        this.fl = Object.values(f);    // (round 16: every joint frame, for rebase())
        this.bc = null; this.bcN = 0;  // (round 16: the block figure's boxes as last posed, for a frame its animation waits: replay())
        this.bcp = new THREE.Vector3(); this.bcq = new THREE.Quaternion();
        // (round 23) every field other code puts on a figure, made here first in one order (numbers as numbers): fields added
        // later gave figures many shapes, and each fraction read from one of an unforeseen shape was a new number object
        this.look = null; this.entry = null; this.h = null; this.dims = null; this.bf = null; this.bmap = null;
        this.seed = 0; this._d = 0; this.hairCover = 0; this.hairWet = 0; this.hairSlot = 0; this.hairSeat = 0; this.hairShelter = 0;
        this.footDown = 0; this.seatSlide = 0; this.actLen = 0; this.actLong = false; this.lieFront = false; this.lodI = undefined;
        this._bq = null; this._bp = null; this._bn = null; this._bkn = 0; this._bkL = null; this._bkH = 0; this._bkG = 0; this._bkD = -1;
        this.setLook(look);
    }

    // Who this figure is. (Also for changing a figure's clothes: the roster entry may change.)
    setLook(look) {
        const pool = this.pool;
        if (pool.humans) {
            const { entry, over, style } = resolveLook(look || {});
            this.entry = entry;
            // (one of the four who can be played: what they have on now, style.js)
            if (style && entry.playable) pool.humans.dress(entry, style, pool.hair);
            // the old fields other code reads (height, width, female, gait ...) describe the person shown
            this.look = fullLook({ ...(look || {}), female: entry.female, height: entry.height, gait: (look && look.gait) || entry.gait });
            this.h = pool.humans.look(entry, over);
            // (round 22) an ordinary person's face is their own near the camera: a number of 1 or more says so (humans.js)
            if (look && look.fseed !== undefined && !entry.playable) this.h.seed = 1 + (look.fseed % 1) * 0.999;
            this.dims = this.h.shape.dims;
            const hb = pool.humans.bone, nb = pool.humans.pack.bones.length + 2, f = this.f;
            this.bf = this.bf || new Float32Array(nb * 7);
            this.bmap = [[hb.Root, f.base], [hb.pelvis, f.pelvis], [hb.spine_01, f.sp1], [hb.spine_02, f.sp2], [hb.spine_03, f.chest], [hb.neck_01, f.neck], [hb.head, f.head], [hb.eye_l, f.eyeL], [hb.eye_r, f.eyeR],
                [hb.clavicle_l, f.clL], [hb.upperarm_l, f.uaL], [hb.lowerarm_l, f.faL], [hb.hand_l, f.hL], [hb.clavicle_r, f.clR], [hb.upperarm_r, f.uaR], [hb.lowerarm_r, f.faR], [hb.hand_r, f.hR],
                [hb.thigh_l, f.thL], [hb.calf_l, f.shL], [hb.foot_l, f.ftL], [hb.ball_l, f.toeL], [hb.thigh_r, f.thR], [hb.calf_r, f.shR], [hb.foot_r, f.ftR], [hb.ball_r, f.toeR]];
        } else {
            this.look = fullLook(look);
            this.dims = blockDims(this.look);
        }
    }

    free() { this.pool.free(this); }

    // World position of a hand ('L' or 'R') after solve(): the middle of the palm, where a
    // held thing goes and where an IK target puts it.
    handPos(side, out) { return out.copy(this.f['g' + side].p); }
    handQuat(side, out) { return out.copy(this.f['h' + side].q); }
    headPos(out) { return out.copy(this.f.head.p); }
    // (for the eyes camera and for looking at someone)
    eyePos(out) { return out.copy(this.f.eyeL.p).add(this.f.eyeR.p).multiplyScalar(0.5); }

    // Pull a hand or a foot to a point in the world. weight 0..1 blends from the posed
    // limb; pole is a world direction for the elbow or knee; quat (hands and feet) is the
    // orientation the hand or foot takes at the target.
    setIK(name, target, weight = 1, pole = null, quat = null) {
        if (!target || weight <= 0) { this.ik[name] = null; return; }
        const k = this.ik[name] || (this.ik[name] = { t: new THREE.Vector3(), w: 0, pole: new THREE.Vector3(), hasPole: false, q: new THREE.Quaternion(), hasQ: false });
        k.t.copy(target); k.w = weight;
        k.hasPole = !!pole; if (pole) k.pole.copy(pole);
        k.hasQ = !!quat; if (quat) k.q.copy(quat);
        k.auto = false;                // (the animator marks the foot targets it sets itself)
    }

    // Work out every joint from the pose (and the IK targets).
    solve() {
        const f = this.f, a = this.pose, D = this.dims;
        const base = f.base;
        base.q.setFromAxisAngle(_yAx, this.yaw);
        base.p.copy(this.pos);
        if (this.parent) {
            base.p.applyMatrix4(this.parent);
            base.q.premultiply(_q.setFromRotationMatrix(this.parent));
        }
        // pelvis (its origin is between the hip joints)
        f.pelvis.q.copy(base.q).multiply(_q.setFromEuler(_e.set(a[P.PITCH], a[P.YAW], a[P.ROLL], 'YXZ')));
        f.pelvis.p.set(a[P.X], a[P.Y] + D.hipH, a[P.Z]).applyQuaternion(base.q).add(base.p);
        // the spine bends over three joints, the neck takes part of the head's turn
        _qs.setFromEuler(_e.set(a[P.SP], a[P.SY], a[P.SR], 'YXZ'));
        f.sp1.q.copy(f.pelvis.q).multiply(_q.copy(_I).slerp(_qs, 0.3));
        f.sp1.p.copy(D.sp1).applyQuaternion(f.pelvis.q).add(f.pelvis.p);
        f.sp2.q.copy(f.pelvis.q).multiply(_q.copy(_I).slerp(_qs, 0.65));
        f.sp2.p.copy(D.sp2).applyQuaternion(f.sp1.q).add(f.sp1.p);
        f.chest.q.copy(f.pelvis.q).multiply(_qs);
        f.chest.p.copy(D.sp3).applyQuaternion(f.sp2.q).add(f.sp2.p);
        _qh.setFromEuler(_e.set(a[P.HP], a[P.HY], a[P.HR], 'YXZ'));
        f.neck.q.copy(f.chest.q).multiply(_q.copy(_I).slerp(_qh, 0.4));
        f.neck.p.copy(D.neck).applyQuaternion(f.chest.q).add(f.chest.p);
        f.head.q.copy(f.chest.q).multiply(_qh);
        f.head.p.copy(D.head).applyQuaternion(f.neck.q).add(f.neck.p);
        _q.setFromEuler(_e.set(-a[P.EYEY], a[P.EYEX], 0, 'YXZ'));
        f.eyeL.q.copy(f.head.q).multiply(_q); f.eyeR.q.copy(f.eyeL.q);
        f.eyeL.p.copy(D.eye[0]).applyQuaternion(f.head.q).add(f.head.p);
        f.eyeR.p.copy(D.eye[1]).applyQuaternion(f.head.q).add(f.head.p);
        for (let si = 0; si < 2; si++) {
            const S = SIDES[si][0], t = SIDES[si][1], N = SIDES[si][2];
            // arm: the collar bone lifts as the arm goes up
            const A = D.arm[t], o = t > 0 ? P.LSP : P.RSP, cl = f[N.cl], ua = f[N.ua], fa = f[N.fa], hd = f[N.h], gp = f[N.g];
            const lift = c01((Math.abs(a[o + 1]) + Math.max(0, a[o]) * 0.6 - 1.1) / 1.5) * 0.42;
            cl.q.copy(f.chest.q).multiply(_q.setFromAxisAngle(_zAx, t * lift));
            cl.p.copy(A.clav).applyQuaternion(f.chest.q).add(f.chest.p);
            ua.p.copy(A.sh).applyQuaternion(cl.q).add(cl.p);
            const ik = this.ik[t > 0 ? 'handL' : 'handR'];
            this.limb(f.chest, ua, fa, hd, o, t, -1, A.upper, A.fore, ik, t, true, A.palm);
            gp.p.set(0, -A.palm, 0).applyQuaternion(hd.q).add(hd.p); gp.q.copy(hd.q);
            // leg
            const Lg = D.leg[t], l = t > 0 ? P.LHP : P.RHP, th = f[N.th], sh = f[N.sh], ft = f[N.ft], toe = f[N.toe];
            th.p.copy(Lg.hip).applyQuaternion(f.pelvis.q).add(f.pelvis.p);
            const fk = this.ik[t > 0 ? 'footL' : 'footR'];
            this.limb(f.pelvis, th, sh, ft, l, t, 1, Lg.thigh, Lg.shin, fk, t, false, 0);
            if (!(fk && fk.hasQ)) ft.q.multiply(_q.setFromAxisAngle(_x, a[l + 4]));
            // toes: flat on the ground while the heel is up
            toe.p.copy(Lg.ball).applyQuaternion(ft.q).add(ft.p);
            _v.set(0, 0, 1).applyQuaternion(ft.q);
            const up = _v2.set(0, 1, 0).applyQuaternion(base.q);
            const down = -_v.dot(up), hgt = _v3.subVectors(toe.p, base.p).dot(up);
            const bend = a[t > 0 ? P.LTOE : P.RTOE] + (down > 0 && !this.parent ? Math.min(0.9, Math.asin(Math.min(1, down))) * c01(1 - (hgt - 0.05) / 0.08) : 0);
            toe.q.copy(ft.q).multiply(_q.setFromAxisAngle(_x, -bend));
        }
        if (this.bf) this.bones();
    }

    // The skeleton from the fifteen points of a ragdoll (ragdoll.js) instead of from a pose.
    solvePoints(pt) {
        const f = this.f, D = this.dims, g = (i, out) => out.set(pt[i * 3], pt[i * 3 + 1], pt[i * 3 + 2]);
        const basis = (out, x, up) => { _bx.copy(x).normalize(); _bz.crossVectors(_bx, up).normalize(); _by.crossVectors(_bz, _bx); _bm.makeBasis(_bx, _by, _bz); return out.setFromRotationMatrix(_bm); };
        f.base.p.set(pt[0], pt[1] - D.hipH, pt[2]); f.base.q.identity();
        g(0, f.pelvis.p);
        // (a sixteenth point, the middle of the spine, lets the back bend: the pelvis turns with the lower
        // spine and the chest with the upper; with fifteen both follow the line from hips to neck)
        const mid = pt.length >= 48;
        basis(f.pelvis.q, _v.subVectors(g(9, _v2), g(12, _v3)), mid ? _v4.subVectors(g(15, _v4), f.pelvis.p) : _v4.subVectors(g(1, _v4), f.pelvis.p));
        basis(f.chest.q, _v.subVectors(g(3, _v2), g(6, _v3)), mid ? _v4.subVectors(g(1, _v4), g(15, _bend)) : _v4.subVectors(g(1, _v4), f.pelvis.p));
        f.sp1.q.copy(f.pelvis.q).slerp(f.chest.q, 0.3); f.sp1.p.copy(D.sp1).applyQuaternion(f.pelvis.q).add(f.pelvis.p);
        f.sp2.q.copy(f.pelvis.q).slerp(f.chest.q, 0.65); f.sp2.p.copy(D.sp2).applyQuaternion(f.sp1.q).add(f.sp1.p);
        f.chest.p.copy(D.sp3).applyQuaternion(f.sp2.q).add(f.sp2.p);
        f.neck.p.copy(D.neck).applyQuaternion(f.chest.q).add(f.chest.p);
        basis(f.head.q, _v.set(1, 0, 0).applyQuaternion(f.chest.q), _v4.subVectors(g(2, _v4), f.neck.p));
        f.neck.q.copy(f.chest.q).slerp(f.head.q, 0.4);
        f.head.p.copy(D.head).applyQuaternion(f.neck.q).add(f.neck.p);
        f.eyeL.q.copy(f.head.q); f.eyeR.q.copy(f.head.q);
        f.eyeL.p.copy(D.eye[0]).applyQuaternion(f.head.q).add(f.head.p); f.eyeR.p.copy(D.eye[1]).applyQuaternion(f.head.q).add(f.head.p);
        for (let si = 0; si < 2; si++) {
            const S = SIDES[si][0], t = SIDES[si][1], N = SIDES[si][2];
            const A = D.arm[t], cl = f[N.cl], ua = f[N.ua], fa = f[N.fa], hd = f[N.h], gp = f[N.g], i0 = t > 0 ? 3 : 6;
            cl.q.copy(f.chest.q); cl.p.copy(A.clav).applyQuaternion(f.chest.q).add(f.chest.p);
            ua.p.copy(A.sh).applyQuaternion(cl.q).add(cl.p);
            const fwd = limbRef(_v4.set(0, 0, 1).applyQuaternion(f.chest.q), g(i0, _v2), g(i0 + 1, _v3), g(i0 + 2, _bend), 1);
            boneQuat(ua.q, _v.subVectors(g(i0 + 1, _v2), g(i0, _v3)), fwd);
            fa.p.set(0, -A.upper, 0).applyQuaternion(ua.q).add(ua.p);
            boneQuat(fa.q, _v.subVectors(g(i0 + 2, _v2), g(i0 + 1, _v3)), fwd);
            hd.p.set(0, -A.fore, 0).applyQuaternion(fa.q).add(fa.p); hd.q.copy(fa.q);
            gp.p.set(0, -A.palm, 0).applyQuaternion(hd.q).add(hd.p); gp.q.copy(hd.q);
            const Lg = D.leg[t], th = f[N.th], sh = f[N.sh], ft = f[N.ft], toe = f[N.toe], j0 = t > 0 ? 9 : 12;
            th.p.copy(Lg.hip).applyQuaternion(f.pelvis.q).add(f.pelvis.p);
            const pf = limbRef(_v4.set(0, 0, 1).applyQuaternion(f.pelvis.q), g(j0, _v2), g(j0 + 1, _v3), g(j0 + 2, _bend), -1);
            boneQuat(th.q, _v.subVectors(g(j0 + 1, _v2), g(j0, _v3)), pf);
            sh.p.set(0, -Lg.thigh, 0).applyQuaternion(th.q).add(th.p);
            boneQuat(sh.q, _v.subVectors(g(j0 + 2, _v2), g(j0 + 1, _v3)), pf);
            ft.p.set(0, -Lg.shin, 0).applyQuaternion(sh.q).add(sh.p);
            ft.q.copy(sh.q).multiply(_q.setFromAxisAngle(_x, 0.4));
            toe.p.copy(Lg.ball).applyQuaternion(ft.q).add(ft.p); toe.q.copy(ft.q);
        }
        if (this.bf) this.bones();
    }
    // The bones as they are now, for blending out of a ragdoll: keep(out) stores them,
    // blend(kept, w) moves the present bones towards the kept ones (w 1: all kept).
    keepBones(out) { if (this.bf) (out || (out = new Float32Array(this.bf.length))).set(this.bf); return out; }
    blendBones(kept, w) {
        const bf = this.bf;
        if (!bf || !kept || w <= 0) return;
        for (let o = 0; o < bf.length; o += 7) {
            bf[o] += (kept[o] - bf[o]) * w; bf[o + 1] += (kept[o + 1] - bf[o + 1]) * w; bf[o + 2] += (kept[o + 2] - bf[o + 2]) * w;
            const d = bf[o + 3] * kept[o + 3] + bf[o + 4] * kept[o + 4] + bf[o + 5] * kept[o + 5] + bf[o + 6] * kept[o + 6], s = d < 0 ? -1 : 1;
            let x = bf[o + 3] + (kept[o + 3] * s - bf[o + 3]) * w, y = bf[o + 4] + (kept[o + 4] * s - bf[o + 4]) * w, z = bf[o + 5] + (kept[o + 5] * s - bf[o + 5]) * w, q = bf[o + 6] + (kept[o + 6] * s - bf[o + 6]) * w;
            const l = Math.hypot(x, y, z, q) || 1;
            bf[o + 3] = x / l; bf[o + 4] = y / l; bf[o + 5] = z / l; bf[o + 6] = q / l;
        }
    }

    // One arm or leg: forward kinematics, then pulled to its IK target if it has one.
    // up.p is set by the caller. For an arm the target is where the palm goes.
    // (round 16: the pose's channels are read here from their index o, t the side's sign and bs the bend's: numbers worked
    // out by the caller and handed over were each a new heap object, a few hundred bytes of garbage a figure a frame)
    limb(root, up, low, end, o, t, bs, la, lb, ik, side, arm, palm) {
        const a = this.pose, pitch = a[o], roll = t * a[o + 1], twist = t * a[o + 2], bend = bs * a[o + 3];
        up.q.copy(root.q).multiply(_q.setFromEuler(_e.set(-pitch, twist, roll, 'YZX')));
        low.p.set(0, -la, 0).applyQuaternion(up.q).add(up.p);
        low.q.copy(up.q).multiply(_q.setFromAxisAngle(_x, bend));
        end.p.set(0, -lb, 0).applyQuaternion(low.q).add(low.p);
        end.q.copy(low.q);
        if (!ik || ik.w <= 0) return;
        // two-bone IK towards the target (blended in by its weight)
        const w = Math.min(1, ik.w);
        let reach = lb + palm;
        const T = _v2.set(0, -reach, 0).applyQuaternion(low.q).add(low.p).lerp(ik.t, w);
        if (ik.hasQ && palm > 0) { T.sub(_v.set(0, -palm, 0).applyQuaternion(ik.q).multiplyScalar(w)).addScaledVector(_v.set(0, -palm, 0).applyQuaternion(low.q), 1 - w); reach = lb; }
        const d = _v3.subVectors(T, up.p);
        let dist = d.length();
        const max = la + reach - 0.004, min = Math.abs(la - reach) + 0.02;
        if (dist > max) { T.copy(up.p).addScaledVector(d, max / dist); dist = max; }
        if (dist < min) dist = min;
        d.normalize();
        const cosA = Math.min(1, Math.max(-1, (la * la + dist * dist - reach * reach) / (2 * la * dist)));
        // which way the elbow or knee points
        const pole = _v4;
        if (ik.hasPole) pole.copy(ik.pole);
        else if (arm) pole.set(side * 0.5, -0.6, -0.65).applyQuaternion(root.q);
        else pole.set(side * 0.08, 0.1, 1).applyQuaternion(root.q);
        pole.addScaledVector(d, -pole.dot(d));
        if (pole.lengthSq() < 1e-6) pole.set(0, 0, arm ? -1 : 1).applyQuaternion(root.q);
        pole.normalize();
        low.p.copy(up.p).addScaledVector(d, la * cosA).addScaledVector(pole, la * Math.sqrt(1 - cosA * cosA));
        const fwd = _v.set(0, 0, 1).applyQuaternion(root.q);
        boneQuat(up.q, _v3.subVectors(low.p, up.p), arm ? fwd : pole);
        boneQuat(low.q, _v3.subVectors(T, low.p), arm ? fwd : pole);
        end.p.set(0, -lb, 0).applyQuaternion(low.q).add(low.p);
        end.q.copy(low.q);
        if (ik.hasQ) end.q.slerp(ik.q, w);
    }

    // The skeleton as the renderer wants it: position and quaternion of every bone,
    // with the fingers curled by what the hands are doing.
    bones() {
        const bf = this.bf, f = this.f, a = this.pose;
        for (const [b, fr] of this.bmap) { const o = b * 7; bf[o] = fr.p.x; bf[o + 1] = fr.p.y; bf[o + 2] = fr.p.z; bf[o + 3] = fr.q.x; bf[o + 4] = fr.q.y; bf[o + 5] = fr.q.z; bf[o + 6] = fr.q.w; }
        const fin = this.dims.fingers;
        if (!fin || this.lod > 0) return;      // (further off the fingers ride on the hands: humans.js)
        for (let si = 0; si < 2; si++) {
            const S = SIDES[si][0], t = SIDES[si][1], N = SIDES[si][2];
            const hd = f[N.h], ik = this.ik[t > 0 ? 'handL' : 'handR'];
            const grip = Math.max(a[t > 0 ? P.LGRIP : P.RGRIP], ik ? Math.min(1, ik.w) * (this.gripMax ?? 0.8) : 0, t < 0 && this.held ? 0.85 : 0);
            for (let k = 0; k < 5; k++) {
                const segs = fin[t][k];
                // relaxed fingers curl a little, more towards the little finger; the thumb closes less
                const curl = k === 0 ? 0.15 + grip * 0.5 : 0.32 + k * 0.05 + grip;
                let pq = hd.q, px = hd.p.x, py = hd.p.y, pz = hd.p.z;
                for (let m = 0; m < 3; m++) {
                    const sg = segs[m], o = sg.bone * 7;
                    _v.copy(sg.off).applyQuaternion(pq);
                    px += _v.x; py += _v.y; pz += _v.z;
                    // (round 22) a hand at rest is not a rake: the knuckle bends least, the middle joint most, the tip follows;
                    // and each finger breathes a little out of step with the next, so a hand held still is alive
                    const live = 1 + 0.06 * Math.sin(this.pool.time * (0.7 + k * 0.13) + this.h.seed * 40 + k * 1.7);
                    _q.copy(pq).multiply(sg.q).multiply(_q2.setFromAxisAngle(sg.axis, -t * curl * live * (m === 0 ? (k === 0 ? 0.5 : 0.7) : m === 1 ? 1.15 : 0.8)));
                    bf[o] = px; bf[o + 1] = py; bf[o + 2] = pz; bf[o + 3] = _q.x; bf[o + 4] = _q.y; bf[o + 5] = _q.z; bf[o + 6] = _q.w;
                    pq = _qf[m].copy(_q);
                }
            }
        }
    }

    // Hand the figure to the renderer (after solve()).
    draw() {
        const f = this.f;
        if (this.held) { this.held.position.copy(f.gR.p); this.held.quaternion.copy(f.hR.q); }
        if (!this.visible) return;
        if (this.pool.humans) {
            // the face, from the pose's channels
            const a = this.pose, X = this.expr, br = a[P.BROW], mo = c01(a[P.MOUTH]);
            // (round 22) blinking: not on a clock. Each few seconds' stretch has its blink at a moment of its own, the lid
            // comes down quickly and goes up more slowly, and one stretch in five has two
            const t = this.pool.time * 0.27 + (this.h.seed * 17.3), bn = Math.floor(t), bh = Math.sin(bn * 12.9898 + this.h.seed * 78.233) * 43758.5453, bo = (bh - Math.floor(bh)) * 0.6;
            let bl = (t - bn - bo) / 0.036;
            if (bl > 1 && (bn % 5) === 2) bl -= 2.2;
            const blink = bl > 0 && bl < 1 ? (bl < 0.32 ? bl / 0.32 : 1 - (bl - 0.32) / 0.68) : 0;
            X[0] = mo * 0.8; X[1] = c01(a[P.SMILE]); X[2] = c01(br) * (1 - mo * 0.5); X[3] = c01(-br);
            // (round 25) the upper lid follows the eye: lower when looking down, lifted when looking up
            const eyv = a[P.EYEY] || 0;
            X[4] = Math.max(c01(a[P.BLINK]), blink, c01(-eyv * 1.1) * 0.3); X[5] = c01(a[P.PAIN]); X[6] = Math.max(c01(br) * mo, c01(eyv * 1.4) * 0.25); X[7] = c01(a[P.PURSE]);
            this.pool.list.push(this);
            return;
        }
        // (round 16: the boxes are kept as they were posed, so that a frame whose animation waits can lay them down again
        // moved with the figure: replay(); nothing is made per frame once the store is big enough)
        const pl = this.pool, n0 = pl.n;
        this.blocks();
        const n = pl.n - n0;
        if (n > 0) {
            if (!this.bc || this.bc.length < n * 21) this.bc = new Float32Array(Math.max(n, 32) * 21);
            const bc = this.bc, M = pl.mesh.instanceMatrix.array, C = pl.mesh.instanceColor.array, A = pl.mesh.geometry.attributes.aFx.array;
            // (round 23: copied number by number; a subarray() is a new object each time, three a figure a frame)
            const o = n * 16, m0 = n0 * 16, c0 = n0 * 3, a0 = n0 * 2, oc = o + n * 3;
            for (let i = 0; i < o; i++) bc[i] = M[m0 + i];
            for (let i = 0; i < n * 3; i++) bc[o + i] = C[c0 + i];
            for (let i = 0; i < n * 2; i++) bc[oc + i] = A[a0 + i];
        }
        this.bcN = n; this.bcp.copy(this.f.base.p); this.bcq.copy(this.f.base.q);
    }

    // ---- ROUND 16: ANIMATION LEVEL OF DETAIL (core/animlod.js) --------------------------------------------------------
    // A frame in which this figure's animation waits for its turn: the pose of its last update is kept and only moved with
    // the figure (pos, yaw, parent), so it still goes where it is going every frame. Every joint (and every bone of the
    // skinned figures) is turned and moved rigidly by the change of the figure's base since the last solve(); far cheaper
    // than the animator and solve(). Call draw() after it as usual.
    rebase() {
        const f = this.f, base = f.base;
        _rq.setFromAxisAngle(_yAx, this.yaw); _rp.copy(this.pos);
        if (this.parent) { _rp.applyMatrix4(this.parent); _rq.premultiply(_rq2.setFromRotationMatrix(this.parent)); }
        const ox = base.p.x, oy = base.p.y, oz = base.p.z;
        _rd.copy(base.q).invert().premultiply(_rq);
        const nx = _rp.x, ny = _rp.y, nz = _rp.z;
        if (Math.abs(nx - ox) + Math.abs(ny - oy) + Math.abs(nz - oz) < 1e-6 && Math.abs(_rd.w) > 1 - 1e-10) return;
        const dx = _rd.x, dy = _rd.y, dz = _rd.z, dw = _rd.w;
        const fl = this.fl;
        for (let i = 0; i < fl.length; i++) {
            const fr = fl[i];
            fr.p.x -= ox; fr.p.y -= oy; fr.p.z -= oz;
            fr.p.applyQuaternion(_rd);
            fr.p.x += nx; fr.p.y += ny; fr.p.z += nz;
            fr.q.premultiply(_rd);
        }
        const bf = this.bf;
        if (!bf) return;
        for (let o = 0; o < bf.length; o += 7) {
            if (bf[o + 3] === 0 && bf[o + 4] === 0 && bf[o + 5] === 0 && bf[o + 6] === 0) continue;      // (a bone never set)
            // the point: v' = v + 2w (u x v) + 2 u x (u x v), u the turn's axis part
            const vx = bf[o] - ox, vy = bf[o + 1] - oy, vz = bf[o + 2] - oz;
            const tx = 2 * (dy * vz - dz * vy), ty = 2 * (dz * vx - dx * vz), tz = 2 * (dx * vy - dy * vx);
            bf[o] = vx + dw * tx + (dy * tz - dz * ty) + nx;
            bf[o + 1] = vy + dw * ty + (dz * tx - dx * tz) + ny;
            bf[o + 2] = vz + dw * tz + (dx * ty - dy * tx) + nz;
            // the turn: d * q
            const qx = bf[o + 3], qy = bf[o + 4], qz = bf[o + 5], qw = bf[o + 6];
            bf[o + 3] = dw * qx + dx * qw + dy * qz - dz * qy;
            bf[o + 4] = dw * qy - dx * qz + dy * qw + dz * qx;
            bf[o + 5] = dw * qz + dx * qy - dy * qx + dz * qw;
            bf[o + 6] = dw * qw - dx * qx - dy * qy - dz * qz;
        }
    }

    // The block figure (lite and Mini) in a frame whose animation waits: its boxes as last posed (draw() keeps them), moved
    // rigidly from where the figure was then to where it is now (after rebase()). Returns false when there is nothing kept
    // (then call draw()). The held object, if any, follows the hand as in draw().
    replay() {
        const pl = this.pool;
        if (pl.humans || !this.bc || !this.bcN) return false;
        const f = this.f;
        if (this.held) { this.held.position.copy(f.gR.p); this.held.quaternion.copy(f.hR.q); }
        if (!this.visible) return true;
        const n = Math.min(this.bcN, pl.capacity - pl.n);
        if (n <= 0) return true;
        // the turn from then to now, as a 3x3 matrix, and the two base points
        _rd.copy(this.bcq).invert().premultiply(f.base.q);
        const x = _rd.x, y = _rd.y, z = _rd.z, w = _rd.w;
        const r00 = 1 - 2 * (y * y + z * z), r01 = 2 * (x * y - z * w), r02 = 2 * (x * z + y * w);
        const r10 = 2 * (x * y + z * w), r11 = 1 - 2 * (x * x + z * z), r12 = 2 * (y * z - x * w);
        const r20 = 2 * (x * z - y * w), r21 = 2 * (y * z + x * w), r22 = 1 - 2 * (x * x + y * y);
        const cx = this.bcp.x, cy = this.bcp.y, cz = this.bcp.z, nx = f.base.p.x, ny = f.base.p.y, nz = f.base.p.z;
        const bc = this.bc, N = this.bcN, M = pl.mesh.instanceMatrix.array, C = pl.mesh.instanceColor.array, A = pl.mesh.geometry.attributes.aFx.array;
        const i0 = pl.n;
        for (let k = 0; k < n; k++) {
            const s = k * 16, d = (i0 + k) * 16;
            for (let c = 0; c < 12; c += 4) {
                const a0 = bc[s + c], a1 = bc[s + c + 1], a2 = bc[s + c + 2];
                M[d + c] = r00 * a0 + r01 * a1 + r02 * a2; M[d + c + 1] = r10 * a0 + r11 * a1 + r12 * a2; M[d + c + 2] = r20 * a0 + r21 * a1 + r22 * a2; M[d + c + 3] = 0;
            }
            const t0 = bc[s + 12] - cx, t1 = bc[s + 13] - cy, t2 = bc[s + 14] - cz;
            M[d + 12] = r00 * t0 + r01 * t1 + r02 * t2 + nx; M[d + 13] = r10 * t0 + r11 * t1 + r12 * t2 + ny; M[d + 14] = r20 * t0 + r21 * t1 + r22 * t2 + nz; M[d + 15] = 1;
        }
        const oc = N * 16, oa = oc + N * 3;
        for (let k = 0; k < n * 3; k++) C[i0 * 3 + k] = bc[oc + k];
        for (let k = 0; k < n * 2; k++) A[i0 * 2 + k] = bc[oa + k];
        // (the ghost flag may have changed since: it is the second of each box's two)
        const g = this.ghost ? 1 : 0;
        for (let k = 0; k < n; k++) A[(i0 + k) * 2 + 1] = g;
        pl.n = i0 + n;
        return true;
    }
    // A frame whose animation waits (rebase() and replay(), or draw() when nothing is kept).
    drawKept() { this.rebase(); if (!this.replay()) this.draw(); }
    // ---- end round 16 block

    // The figure as rounded blocks when its look has a style (the four who can be played,
    // game/style.js): the same blocks, and on them what the style says is worn: sleeves
    // of three lengths, an open jacket, a suit, overalls, shorts, a skirt, boots, hats,
    // glasses, bags, masks, gloves, sixteen cuts of hair, beards, patches of ink.
    styledBlocks(K) {
        const pl = this.pool, f = this.f, L = this.look, h = L.height, w = L.width * L.build, a = this.pose;
        const g = this.ghost ? 1 : 0;
        const wet = Math.min(1, this.wet), soak = -Math.min(1, Math.max(0, this.wet - 0.25) * 1.3);
        const skin = L.skin, shirt = L.shirt, pants = L.pants, fem = L.female, bare = K.bare;
        const tw = (fem ? 0.34 : 0.38) * h * w, td = 0.2 * h * L.build * L.belly;
        // trunk
        pl.box(f.pelvis.q, f.pelvis.p, 0, 0.03 * h, 0, (fem ? 0.33 : 0.31) * h * w, 0.2 * h, 0.19 * h * L.build * L.belly, K.bib ? shirt : pants, 0, g);
        pl.box(f.chest.q, f.chest.p, 0, 0.21 * h, 0.005, tw, 0.46 * h, td, bare ? skin : K.bib ? K.under : shirt, bare ? wet : soak, g);
        pl.box(f.chest.q, f.chest.p, 0, 0.47 * h, 0, 0.1 * h, 0.08 * h, 0.1 * h, skin, wet, g);
        if (!bare) {
            if (K.bib) {
                pl.box(f.chest.q, f.chest.p, 0, 0.15 * h, td * 0.5, tw * 0.62, 0.3 * h, 0.014, shirt, 0, g);
                for (let s = 1; s >= -1; s -= 2) pl.box(f.chest.q, f.chest.p, s * tw * 0.22, 0.36 * h, td * 0.5, 0.03 * h, 0.14 * h, 0.014, shirt, 0, g);
            }
            if (K.jacket) {
                // open at the front over what is under it; it hangs over the hips
                pl.box(f.chest.q, f.chest.p, 0, 0.2 * h, td * 0.5, tw * 0.2, 0.42 * h, 0.012, K.under, 0, g);
                pl.box(f.pelvis.q, f.pelvis.p, 0, 0.09 * h, 0, (fem ? 0.34 : 0.32) * h * w, 0.1 * h, 0.2 * h * L.build * L.belly, shirt, 0, g);
                if (K.jacket === 2) pl.box(f.chest.q, f.chest.p, 0, 0.26 * h, td * 0.5 + 0.006, 0.022 * h, 0.26 * h, 0.01, K.tie, 0, g);
            }
            if (K.collar) pl.box(f.chest.q, f.chest.p, 0, 0.44 * h, 0.012, 0.15 * h, 0.03 * h, 0.14 * h, K.jacket ? K.under : shirt, 0, g);
            if (K.stripes) for (let s = -1; s <= 1; s++) pl.box(f.chest.q, f.chest.p, s * tw * 0.3, 0.2 * h, td * 0.5, 0.02 * h, 0.4 * h, 0.012, K.dark, 0, g);
        }
        // head: skull, hair, hat, face
        const hq = f.head.q, hp = f.head.p, hs = h, hat = K.hat, mask = K.mask, hood = mask && mask.kind === 'balaclava';
        pl.box(hq, hp, 0, 0.12 * hs, 0.01 * hs, 0.19 * hs, 0.235 * hs, 0.21 * hs, skin, wet, g);
        if (hood) {
            pl.box(hq, hp, 0, 0.205 * hs, 0.008 * hs, 0.202 * hs, 0.075 * hs, 0.224 * hs, mask.a, 0, g);
            pl.box(hq, hp, 0, 0.058 * hs, 0.008 * hs, 0.202 * hs, 0.125 * hs, 0.224 * hs, mask.a, 0, g);
        } else {
            const line = !hat ? 9 : hat.kind === 'beanie' || hat.kind === 'helmet' ? 0.13 : 0.19, list = HAIR_BLOCKS[K.hair] || HAIR_BLOCKS.short;
            for (let i = 0; i < list.length; i += 6) { if (list[i + 1] >= line) continue; pl.box(hq, hp, list[i] * hs, list[i + 1] * hs, list[i + 2] * hs, list[i + 3] * hs, list[i + 4] * hs, list[i + 5] * hs, K.hairC, 0, g); }
            if (hat) { const hb = HAT_BLOCKS[hat.kind] || HAT_BLOCKS.cap; for (let i = 0; i < hb.length; i += 7) pl.box(hq, hp, hb[i] * hs, hb[i + 1] * hs, hb[i + 2] * hs, hb[i + 3] * hs, hb[i + 4] * hs, hb[i + 5] * hs, hb[i + 6] === 0 ? hat.a : hb[i + 6] === 1 ? hat.b : 0x101012, 0, g); }
        }
        if (this.detail > 0) {
            const brow = a[P.BROW], mouth = Math.max(0, a[P.MOUTH]), gl = K.glasses;
            for (let s = 1; s >= -1; s -= 2) {
                pl.box(hq, hp, s * 0.045 * hs, 0.14 * hs, 0.116 * hs, 0.032 * hs, 0.026 * hs + Math.max(0, brow) * 0.008, 0.01, 0x101014, 0, g);
                _q2.copy(hq).multiply(_q.setFromAxisAngle(_v.set(0, 0, 1), s * (brow < 0 ? brow * 0.5 : brow * -0.18)));
                if (!hood) pl.box(_q2, hp, s * 0.045 * hs, (0.168 + brow * 0.014) * hs, 0.118 * hs, 0.05 * hs, (K.brow === 3 ? 0.018 : K.brow === 2 ? 0.008 : 0.012) * hs, 0.012, K.hair === 'bald' ? 0x2a1a10 : K.hairC, 0, g);
                if (gl) pl.box(hq, hp, s * 0.045 * hs, 0.14 * hs, 0.124 * hs, 0.062 * hs, (gl.kind === 'shades' ? 0.04 : 0.008) * hs, 0.008, gl.a, 0, g);
            }
            if (gl) { pl.box(hq, hp, 0, 0.162 * hs, 0.124 * hs, 0.17 * hs, 0.008 * hs, 0.008, gl.a, 0, g); if (gl.kind !== 'shades') pl.box(hq, hp, 0, 0.118 * hs, 0.124 * hs, 0.17 * hs, 0.006 * hs, 0.008, gl.a, 0, g); }
            if (!mask) {
                pl.box(hq, hp, 0, 0.105 * hs, 0.125 * hs, 0.028 * hs, 0.045 * hs, 0.03 * hs, skin, wet, g);
                pl.box(hq, hp, 0, (0.058 - mouth * 0.012) * hs, 0.117 * hs, (0.07 - mouth * 0.02) * hs, (0.012 + mouth * 0.04) * hs, 0.01, mouth > 0.3 ? 0x3a1010 : 0x7a3a34, 0, g);
                // stubble, a moustache, a beard
                const bd = K.beard;
                if (K.stubble > 0.1) pl.box(hq, hp, 0, 0.03 * hs, 0.012 * hs, 0.194 * hs, 0.058 * hs, 0.214 * hs, K.stubbleC, wet, g);
                if (bd === 'moustache' || bd === 'goatee' || bd === 'shortbeard' || bd === 'fullbeard') pl.box(hq, hp, 0, 0.08 * hs, 0.121 * hs, 0.078 * hs, 0.016 * hs, 0.014, K.hairC, 0, g);
                if (bd === 'goatee') pl.box(hq, hp, 0, 0.022 * hs, 0.112 * hs, 0.05 * hs, 0.04 * hs, 0.02 * hs, K.hairC, 0, g);
                if (bd === 'shortbeard' || bd === 'fullbeard') {
                    const deep = bd === 'fullbeard' ? 0.1 : 0.05;
                    pl.box(hq, hp, 0, (0.035 - deep * 0.5) * hs, 0.014 * hs, 0.2 * hs, deep * hs, 0.216 * hs, K.hairC, 0, g);
                    for (let s = 1; s >= -1; s -= 2) pl.box(hq, hp, s * 0.097 * hs, 0.085 * hs, 0.03 * hs, 0.012 * hs, 0.09 * hs, 0.11 * hs, K.hairC, 0, g);
                }
            } else if (!hood) {
                // cloth over nose and mouth: a bandana hangs to a point, a mask is small and has loops to the ears
                if (mask.kind === 'bandana') { pl.box(hq, hp, 0, 0.07 * hs, 0.014 * hs, 0.2 * hs, 0.085 * hs, 0.226 * hs, mask.a, 0, g); pl.box(hq, hp, 0, 0.012 * hs, 0.112 * hs, 0.13 * hs, 0.05 * hs, 0.022 * hs, mask.a, 0, g); }
                else { pl.box(hq, hp, 0, 0.075 * hs, 0.118 * hs, 0.135 * hs, 0.085 * hs, 0.026 * hs, mask.a, 0, g); pl.box(hq, hp, 0, 0.085 * hs, 0.012 * hs, 0.196 * hs, 0.01 * hs, 0.216 * hs, mask.b, 0, g); }
            } else pl.box(hq, hp, 0, 0.105 * hs, 0.127 * hs, 0.03 * hs, 0.045 * hs, 0.03 * hs, mask.a, 0, g);
        }
        // arms: sleeves long, short or none; gloves; ink
        const aw = 0.092 * h * L.build, fw = 0.078 * h * L.build, sl = bare ? -1 : K.sleeves;
        for (let k = 0; k < 2; k++) {
            const ua = k ? f.uaR : f.uaL, fa = k ? f.faR : f.faL, hd = k ? f.hR : f.hL, U = B.upper * h, F = B.fore * h, out = k ? -1 : 1;
            // (under a bib the sleeves are the T-shirt's)
            const armC = K.bib ? K.under : shirt;
            if (sl === 0) { pl.box(ua.q, ua.p, 0, -U * 0.27, 0, aw * 1.06, U * 0.54 + 0.04, aw * 1.06, armC, soak * 0.6, g); pl.box(ua.q, ua.p, 0, -U * 0.76, 0, aw * 0.94, U * 0.5, aw * 0.94, skin, wet, g); }
            else pl.box(ua.q, ua.p, 0, -U * 0.5, 0, aw, U + 0.04, aw, sl > 0 ? armC : skin, sl > 0 ? soak * 0.6 : wet, g);
            pl.box(fa.q, fa.p, 0, -F * 0.5, 0, fw, F + 0.03, fw, sl > 0 ? armC : skin, sl > 0 ? 0 : wet, g);
            if (this.detail > 0) pl.box(hd.q, hd.p, 0, -0.045 * h, 0.005, 0.045 * h, 0.1 * h, 0.085 * h, K.gloves !== null ? K.gloves : skin, K.gloves !== null ? 0 : wet, g);
            if (K.gloves !== null && sl <= 0) pl.box(fa.q, fa.p, 0, -F * 0.93, 0, fw * 1.08, F * 0.14, fw * 1.08, K.gloves, 0, g);
            for (let t = 0; t < K.tats.length; t++) {
                const T = K.tats[t], onU = T[0] === (k ? 'uaR' : 'uaL'), onF = T[0] === (k ? 'faR' : 'faL');
                if (!(onU && (sl < 0 || (sl === 0 && T[1] > 0.55))) && !(onF && sl <= 0)) continue;
                const q = onU ? ua : fa, len = onU ? U : F, wd = (onU ? aw : fw) * (onU && sl === 0 ? 0.94 : 1), at = onU && sl === 0 ? 0.76 : T[1];
                if (T[2] === 'band') pl.box(q.q, q.p, 0, -len * at, 0, wd * 1.05, 0.04 * h, wd * 1.05, T[3], 0, g);
                else if (T[2] === 'sleeve') pl.box(q.q, q.p, 0, -len * (onU && sl === 0 ? 0.76 : 0.5), 0, wd * 1.04, len * (onU && sl === 0 ? 0.42 : 0.8), wd * 1.04, T[3], 0, g);
                else pl.box(q.q, q.p, out * wd * 0.5, -len * at, 0, 0.012, 0.085 * h, wd * 0.72, T[3], 0, g);
            }
        }
        // ink on the chest, the back and the neck
        for (let t = 0; t < K.tats.length; t++) {
            const T = K.tats[t];
            if (T[0] === 'chest' && bare) pl.box(f.chest.q, f.chest.p, 0, 0.29 * h, T[1] * td * 0.5, tw * (T[1] > 0 ? 0.5 : 0.62), (T[1] > 0 ? 0.15 : 0.22) * h, 0.012, T[3], 0, g);
            else if (T[0] === 'neck' && !hood) { if (T[2] === 'band') pl.box(f.chest.q, f.chest.p, 0, 0.475 * h, 0, 0.104 * h, 0.022 * h, 0.104 * h, T[3], 0, g); else pl.box(f.chest.q, f.chest.p, 0.05 * h, 0.475 * h, 0, 0.012, 0.045 * h, 0.06 * h, T[3], 0, g); }
        }
        // a bag: on the back, or at the hip
        if (K.bag) {
            if (K.bag.kind === 'backpack') { pl.box(f.chest.q, f.chest.p, 0, 0.2 * h, -td * 0.5 - 0.055 * h, 0.27 * h * w, 0.34 * h, 0.11 * h, K.bag.a, 0, g); pl.box(f.chest.q, f.chest.p, 0, 0.12 * h, -td * 0.5 - 0.12 * h, 0.19 * h * w, 0.13 * h, 0.03 * h, K.bag.b, 0, g); for (let s = 1; s >= -1; s -= 2) pl.box(f.chest.q, f.chest.p, s * tw * 0.3, 0.3 * h, td * 0.5, 0.03 * h, 0.26 * h, 0.012, K.bag.b, 0, g); }
            else { pl.box(f.pelvis.q, f.pelvis.p, (fem ? 0.2 : 0.19) * h * w, -0.02 * h, 0, 0.07 * h, 0.19 * h, 0.25 * h, K.bag.a, 0, g); pl.box(f.chest.q, f.chest.p, 0, 0.22 * h, td * 0.5, tw * 0.9, 0.025 * h, 0.012, K.bag.b, 0, g); }
        }
        // legs: trousers, shorts of two lengths, a skirt; boots
        const lw = 0.125 * h * L.build, sw = 0.1 * h * L.build, lg = K.legs, legC = K.bib ? shirt : pants;
        if (lg === 'skirt') pl.box(f.pelvis.q, f.pelvis.p, 0, -0.13 * h, 0, (fem ? 0.36 : 0.34) * h * w, 0.3 * h, 0.23 * h * L.build, pants, 0, g);
        for (let k = 0; k < 2; k++) {
            const th = k ? f.thR : f.thL, sh = k ? f.shR : f.shL, ft = k ? f.ftR : f.ftL, Tl = B.thigh * h, Sl = B.shin * h, out = k ? -1 : 1;
            if (lg === 'hot') { pl.box(th.q, th.p, 0, -Tl * 0.2, 0, lw * 1.04, Tl * 0.4 + 0.05, lw * 1.04, pants, 0, g); pl.box(th.q, th.p, 0, -Tl * 0.7, 0, lw * 0.95, Tl * 0.62, lw * 0.95, skin, wet, g); }
            else pl.box(th.q, th.p, 0, -Tl * 0.5, 0, lw, Tl + 0.05, lw, lg === 'skirt' ? skin : legC, 0, g);
            pl.box(sh.q, sh.p, 0, -Sl * 0.5, 0, sw, Sl + 0.03, sw, lg === 'long' ? legC : skin, lg === 'long' ? 0 : wet, g);
            pl.box(ft.q, ft.p, 0, -0.025 * h, 0.055 * h, 0.095 * h, 0.07 * h, 0.25 * h, L.shoes, 0, g);
            if (K.boots) pl.box(sh.q, sh.p, 0, -Sl + 0.05 * h, 0, sw * 1.14, 0.13 * h, sw * 1.16, L.shoes, 0, g);
            if (lg !== 'long') for (let t = 0; t < K.tats.length; t++) {
                const T = K.tats[t];
                if (T[0] !== (k ? 'shR' : 'shL')) continue;
                if (T[2] === 'band') pl.box(sh.q, sh.p, 0, -Sl * 0.5, 0, sw * 1.05, 0.045 * h, sw * 1.05, T[3], 0, g);
                else if (T[2] === 'sleeve') pl.box(sh.q, sh.p, 0, -Sl * 0.45, 0, sw * 1.04, Sl * 0.7, sw * 1.04, T[3], 0, g);
                else pl.box(sh.q, sh.p, out * sw * 0.5, -Sl * T[1], 0, 0.012, 0.1 * h, sw * 0.74, T[3], 0, g);
            }
        }
    }

    // The figure as rounded blocks (the lite build).
    // (round 23) the blocks of a figure as numbers, worked out when its look, its height, the ghost or the level of detail change, not
    // every frame: twenty blocks of a dozen fractions each, worked out every frame, were the largest maker of garbage of the builds
    // without the people pack (the wet look's two values are filled in when drawn: WET, SOAK, SOAK6 stand for them)
    blocksPlan(g) {
        const pl = this.pool, f = this.f, L = this.look, h = L.height, w = L.width * L.build, a = this.pose;
        const BQs = this._bq || (this._bq = []), BPs = this._bp || (this._bp = []), N = this._bn || (this._bn = new Float64Array(48 * 9));
        let n = 0;
        const skin = L.skin, shirt = L.shirt, pants = L.pants;
        const fem = L.female;
        const tw = (fem ? 0.34 : 0.38) * h * w, td = 0.2 * h * L.build * L.belly;
        // trunk
        (BQs[n] = f.pelvis.q, BPs[n] = f.pelvis.p, N[n * 9 + 0] = 0, N[n * 9 + 1] = 0.03 * h, N[n * 9 + 2] = 0, N[n * 9 + 3] = (fem ? 0.33 : 0.31) * h * w, N[n * 9 + 4] = 0.2 * h, N[n * 9 + 5] = 0.19 * h * L.build * L.belly, N[n * 9 + 6] = pants, N[n * 9 + 7] = 0, N[n * 9 + 8] = g, n++);
        const ht = h * L.kidTrunk, hl = h * L.kidLeg;      // (round 29: a child's trunk and limbs)
        (BQs[n] = f.chest.q, BPs[n] = f.chest.p, N[n * 9 + 0] = 0, N[n * 9 + 1] = 0.21 * ht, N[n * 9 + 2] = 0.005, N[n * 9 + 3] = tw, N[n * 9 + 4] = 0.46 * ht, N[n * 9 + 5] = td, N[n * 9 + 6] = shirt, N[n * 9 + 7] = SOAK, N[n * 9 + 8] = g, n++);
        (BQs[n] = f.chest.q, BPs[n] = f.chest.p, N[n * 9 + 0] = 0, N[n * 9 + 1] = 0.47 * ht, N[n * 9 + 2] = 0, N[n * 9 + 3] = 0.1 * h, N[n * 9 + 4] = 0.08 * ht, N[n * 9 + 5] = 0.1 * h, N[n * 9 + 6] = skin, N[n * 9 + 7] = WET, N[n * 9 + 8] = g, n++);
        // head: skull, hair, face
        const hq = f.head.q, hp = f.head.p, hs = h * L.kidHead;
        (BQs[n] = hq, BPs[n] = hp, N[n * 9 + 0] = 0, N[n * 9 + 1] = 0.12 * hs, N[n * 9 + 2] = 0.01 * hs, N[n * 9 + 3] = 0.19 * hs, N[n * 9 + 4] = 0.235 * hs, N[n * 9 + 5] = 0.21 * hs, N[n * 9 + 6] = skin, N[n * 9 + 7] = WET, N[n * 9 + 8] = g, n++);
        if (L.hairStyle !== 2) {
            const hc = L.hairStyle >= 3 ? L.hat : L.hair;
            (BQs[n] = hq, BPs[n] = hp, N[n * 9 + 0] = 0, N[n * 9 + 1] = 0.225 * hs, N[n * 9 + 2] = -0.005 * hs, N[n * 9 + 3] = 0.205 * hs, N[n * 9 + 4] = 0.07 * hs, N[n * 9 + 5] = 0.225 * hs, N[n * 9 + 6] = hc, N[n * 9 + 7] = 0, N[n * 9 + 8] = g, n++);
            if (L.hairStyle < 3) (BQs[n] = hq, BPs[n] = hp, N[n * 9 + 0] = 0, N[n * 9 + 1] = 0.15 * hs, N[n * 9 + 2] = -0.085 * hs, N[n * 9 + 3] = 0.2 * hs, N[n * 9 + 4] = 0.15 * hs, N[n * 9 + 5] = 0.06 * hs, N[n * 9 + 6] = L.hair, N[n * 9 + 7] = 0, N[n * 9 + 8] = g, n++);
            if (L.hairStyle === 1) (BQs[n] = hq, BPs[n] = hp, N[n * 9 + 0] = 0, N[n * 9 + 1] = 0.03 * hs, N[n * 9 + 2] = -0.09 * hs, N[n * 9 + 3] = 0.21 * hs, N[n * 9 + 4] = 0.2 * hs, N[n * 9 + 5] = 0.07 * hs, N[n * 9 + 6] = L.hair, N[n * 9 + 7] = 0, N[n * 9 + 8] = g, n++);
            if (L.hairStyle >= 3) (BQs[n] = hq, BPs[n] = hp, N[n * 9 + 0] = 0, N[n * 9 + 1] = 0.2 * hs, N[n * 9 + 2] = 0.13 * hs, N[n * 9 + 3] = 0.17 * hs, N[n * 9 + 4] = 0.018 * hs, N[n * 9 + 5] = 0.1 * hs, N[n * 9 + 6] = L.hairStyle === 4 ? 0x0a0a0c : hc, N[n * 9 + 7] = 0, N[n * 9 + 8] = g, n++);
        }
        // arms
        const aw = 0.092 * h * L.build, fw = 0.078 * h * L.build;
        for (let k = 0; k < 2; k++) {
            const ua = k ? f.uaR : f.uaL, fa = k ? f.faR : f.faL, hd = k ? f.hR : f.hL;
            (BQs[n] = ua.q, BPs[n] = ua.p, N[n * 9 + 0] = 0, N[n * 9 + 1] = -B.upper * hl * 0.5, N[n * 9 + 2] = 0, N[n * 9 + 3] = aw, N[n * 9 + 4] = B.upper * hl + 0.04, N[n * 9 + 5] = aw, N[n * 9 + 6] = shirt, N[n * 9 + 7] = SOAK6, N[n * 9 + 8] = g, n++);
            (BQs[n] = fa.q, BPs[n] = fa.p, N[n * 9 + 0] = 0, N[n * 9 + 1] = -B.fore * hl * 0.5, N[n * 9 + 2] = 0, N[n * 9 + 3] = fw, N[n * 9 + 4] = B.fore * hl + 0.03, N[n * 9 + 5] = fw, N[n * 9 + 6] = L.sleeves ? shirt : skin, N[n * 9 + 7] = L.sleeves ? 0 : WET, N[n * 9 + 8] = g, n++);
            if (this.detail > 0) (BQs[n] = hd.q, BPs[n] = hd.p, N[n * 9 + 0] = 0, N[n * 9 + 1] = -0.045 * h, N[n * 9 + 2] = 0.005, N[n * 9 + 3] = 0.045 * h, N[n * 9 + 4] = 0.1 * h, N[n * 9 + 5] = 0.085 * h, N[n * 9 + 6] = skin, N[n * 9 + 7] = WET, N[n * 9 + 8] = g, n++);
        }
        // legs
        const lw = 0.125 * h * L.build, sw = 0.1 * h * L.build;
        for (let k = 0; k < 2; k++) {
            const th = k ? f.thR : f.thL, sh = k ? f.shR : f.shL, ft = k ? f.ftR : f.ftL;
            (BQs[n] = th.q, BPs[n] = th.p, N[n * 9 + 0] = 0, N[n * 9 + 1] = -B.thigh * hl * 0.5, N[n * 9 + 2] = 0, N[n * 9 + 3] = lw, N[n * 9 + 4] = B.thigh * hl + 0.05, N[n * 9 + 5] = lw, N[n * 9 + 6] = pants, N[n * 9 + 7] = 0, N[n * 9 + 8] = g, n++);
            (BQs[n] = sh.q, BPs[n] = sh.p, N[n * 9 + 0] = 0, N[n * 9 + 1] = -B.shin * hl * 0.5, N[n * 9 + 2] = 0, N[n * 9 + 3] = sw, N[n * 9 + 4] = B.shin * hl + 0.03, N[n * 9 + 5] = sw, N[n * 9 + 6] = L.shorts ? skin : pants, N[n * 9 + 7] = L.shorts ? WET : 0, N[n * 9 + 8] = g, n++);
            (BQs[n] = ft.q, BPs[n] = ft.p, N[n * 9 + 0] = 0, N[n * 9 + 1] = -0.025 * h, N[n * 9 + 2] = 0.055 * h, N[n * 9 + 3] = 0.095 * h, N[n * 9 + 4] = 0.07 * h, N[n * 9 + 5] = 0.25 * h, N[n * 9 + 6] = L.shoes, N[n * 9 + 7] = 0, N[n * 9 + 8] = g, n++);
        }
        this._bkn = n; this._bkL = L; this._bkH = L.height; this._bkG = g; this._bkD = this.detail;
    }

    blocks() {
        if (this.look.style && this.look.style.blk) { this.styledBlocks(this.look.style.blk); return; }
        const pl = this.pool, L = this.look, g = this.ghost ? 1 : 0;
        const wet = Math.min(1, this.wet), soak = -Math.min(1, Math.max(0, this.wet - 0.25) * 1.3);
        if (this._bkL !== L || this._bkH !== L.height || this._bkG !== g || this._bkD !== this.detail) this.blocksPlan(g);
        const BQs = this._bq, BPs = this._bp, N = this._bn, n = this._bkn;
        for (let i = 0; i < n; i++) {
            const o = i * 9, c = N[o + 7];
            pl.fxNow = c === WET ? wet : c === SOAK ? soak : c === SOAK6 ? soak * 0.6 : c;
            pl.boxN(BQs[i], BPs[i], N, o);
        }
        // the face: brows and mouth move every frame
        const h = L.height, skin = L.skin, hq = this.f.head.q, hp = this.f.head.p, hs = h * L.kidHead, a = this.pose;
        if (this.detail > 0) {
            const brow = a[P.BROW], mouth = Math.max(0, a[P.MOUTH]);
            for (let s = 1; s >= -1; s -= 2) {
                pl.box(hq, hp, s * 0.045 * hs, 0.14 * hs, 0.116 * hs, 0.032 * hs, 0.026 * hs + Math.max(0, brow) * 0.008, 0.01, 0x101014, 0, g);
                // brows: up for fright, down and inwards for anger
                _q2.copy(hq).multiply(_q.setFromAxisAngle(_v.set(0, 0, 1), s * (brow < 0 ? brow * 0.5 : brow * -0.18)));
                pl.box(_q2, hp, s * 0.045 * hs, (0.168 + brow * 0.014) * hs, 0.118 * hs, 0.05 * hs, 0.012 * hs, 0.012, L.hairStyle === 2 ? 0x2a1a10 : L.hair, 0, g);
            }
            pl.box(hq, hp, 0, 0.105 * hs, 0.125 * hs, 0.028 * hs, 0.045 * hs, 0.03 * hs, skin, wet, g);
            if (L.stubble > 0.1) pl.box(hq, hp, 0, 0.03 * hs, 0.012 * hs, 0.194 * hs, 0.058 * hs, 0.214 * hs, L.stubbleC, wet, g);      // (round 30: the player's stubble without the style system, the Mini edition: game/body.js)
            pl.box(hq, hp, 0, (0.058 - mouth * 0.012) * hs, 0.117 * hs, (0.07 - mouth * 0.02) * hs, (0.012 + mouth * 0.04) * hs, 0.01, mouth > 0.3 ? 0x3a1010 : 0x7a3a34, 0, g);
        }
    }

}
const _qf = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];
const WET = -101, SOAK = -102, SOAK6 = -103;      // (round 23: blocksPlan()'s stand-ins for the wet look, filled in by blocks())
