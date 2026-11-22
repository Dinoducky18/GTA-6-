// People as jointed figures. A figure is a skeleton (pelvis, spine, head, two arms with
// elbows, two legs with knees and ankles) dressed in blocks: every block of every figure
// in the game is one instance of one rounded box, so a whole crowd is a single draw call.
// The skeleton is posed by numbers (poses.js), then hands and feet can be pulled to
// targets by two-bone inverse kinematics (a hand on a door handle, on a steering wheel).
//
// Faces are simple but they move: brows lift or frown, the mouth opens. Skin gets a wet
// sheen and beads of sweat as a figure exerts itself or stands in the heat; shirts
// darken where they are soaked.

import * as THREE from 'three';

// ------------------------------------------------------------------ the pose vector
export const P = {
    X: 0, Y: 1, Z: 2, PITCH: 3, ROLL: 4, YAW: 5,          // pelvis offset (metres) and tilt
    SP: 6, SY: 7, SR: 8,                                   // spine pitch (forward +), yaw, roll
    HP: 9, HY: 10, HR: 11,                                 // head
    LSP: 12, LSR: 13, LST: 14, LE: 15,                     // left shoulder pitch (forward +), roll (out +), twist, elbow
    RSP: 16, RSR: 17, RST: 18, RE: 19,
    LHP: 20, LHR: 21, LHT: 22, LK: 23, LA: 24,             // left hip pitch (forward +), roll (out +), twist, knee, ankle
    RHP: 25, RHR: 26, RHT: 27, RK: 28, RA: 29,
    BROW: 30, MOUTH: 31, N: 32,
};
// the part of a pose an upper-body action takes over
export const UPPER = [P.SP, P.SY, P.SR, P.HP, P.HY, P.HR, P.LSP, P.LSR, P.LST, P.LE, P.RSP, P.RSR, P.RST, P.RE, P.BROW, P.MOUTH];

const B = { hip: 0.92, spine: 0.1, chest: 0.44, shoulder: 0.21, shoulderY: 0.38, neck: 0.06, upper: 0.29, fore: 0.26, hipW: 0.095, thigh: 0.44, shin: 0.42, ankle: 0.06 };
export const BODY = B;

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
const _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _c = new THREE.Color(), _x = new THREE.Vector3(1, 0, 0), _yAx = new THREE.Vector3(0, 1, 0);
const _bx = new THREE.Vector3(), _by = new THREE.Vector3(), _bz = new THREE.Vector3(), _bm = new THREE.Matrix4();

// A box with softened edges (unit size, centred).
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

function figureMaterial(uTime) {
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
                    // beads of sweat that creep down the skin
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
                    // a shirt darkens where it is soaked: from the chest and the armpits outwards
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
    const l = { ...look };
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

// ------------------------------------------------------------------ the pool
export class FigurePool {
    constructor(scene, capacity = 3600) {
        this.capacity = capacity;
        this.uTime = { value: 0 };
        const geo = roundedBox();
        geo.setAttribute('aFx', new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2));
        this.mesh = new THREE.InstancedMesh(geo, figureMaterial(this.uTime), capacity);
        this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
        geo.attributes.aFx.setUsage(THREE.DynamicDrawUsage);
        this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.castShadow = true;
        scene.add(this.mesh);
        this.n = 0;
        this.figures = new Set();
    }
    make(look) { const f = new Figure(this, look); this.figures.add(f); return f; }
    free(f) { this.figures.delete(f); }
    begin(time) { this.n = 0; this.uTime.value = time; }
    box(q, p, ox, oy, oz, sx, sy, sz, color, fx, ghost) {
        if (this.n >= this.capacity) return;
        _v.set(ox, oy, oz).applyQuaternion(q).add(p);
        _m.compose(_v, q, _s.set(sx, sy, sz));
        const i = this.n++;
        _m.toArray(this.mesh.instanceMatrix.array, i * 16);
        _c.setHex(color);
        const c = this.mesh.instanceColor.array;
        c[i * 3] = _c.r; c[i * 3 + 1] = _c.g; c[i * 3 + 2] = _c.b;
        const a = this.mesh.geometry.attributes.aFx.array;
        a[i * 2] = fx; a[i * 2 + 1] = ghost;
    }
    end() {
        this.mesh.count = this.n;
        this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; this.mesh.geometry.attributes.aFx.needsUpdate = true;
    }
}

// A joint frame: where it is and how it is turned.
class Frame { constructor() { this.p = new THREE.Vector3(); this.q = new THREE.Quaternion(); } }

// Orientation whose -y axis lies along `dir` and whose z axis leans towards `fwd`.
function boneQuat(out, dir, fwd) {
    _by.copy(dir).negate().normalize();
    _bx.crossVectors(_by, fwd);
    if (_bx.lengthSq() < 1e-6) _bx.set(1, 0, 0);
    _bx.normalize();
    _bz.crossVectors(_bx, _by);
    _bm.makeBasis(_bx, _by, _bz);
    return out.setFromRotationMatrix(_bm);
}

export class Figure {
    constructor(pool, look) {
        this.pool = pool;
        this.look = fullLook(look);
        this.pos = new THREE.Vector3();
        this.yaw = 0;
        this.parent = null;            // a Matrix4 the figure rides on (a car body), or null
        this.pose = new Float32Array(P.N);
        this.visible = true; this.ghost = false; this.detail = 1;
        this.wet = 0; this.exertion = 0;
        // inverse kinematics: target (world), weight, pole (world direction for elbow or knee)
        this.ik = { handL: null, handR: null, footL: null, footR: null };
        this.f = { base: new Frame(), pelvis: new Frame(), chest: new Frame(), head: new Frame(), uaL: new Frame(), faL: new Frame(), hL: new Frame(), uaR: new Frame(), faR: new Frame(), hR: new Frame(), thL: new Frame(), shL: new Frame(), ftL: new Frame(), thR: new Frame(), shR: new Frame(), ftR: new Frame() };
        this.held = null;              // an Object3D carried in the right hand
    }

    free() { this.pool.free(this); }

    // World position of a hand ('L' or 'R') after solve(): where a held thing goes.
    handPos(side, out) { return out.copy(this.f['h' + side].p); }
    handQuat(side, out) { return out.copy(this.f['h' + side].q); }
    headPos(out) { return out.copy(this.f.head.p); }

    setIK(name, target, weight = 1, pole = null) {
        if (!target || weight <= 0) { this.ik[name] = null; return; }
        const k = this.ik[name] || (this.ik[name] = { t: new THREE.Vector3(), w: 0, pole: new THREE.Vector3(), hasPole: false });
        k.t.copy(target); k.w = weight;
        k.hasPole = !!pole; if (pole) k.pole.copy(pole);
    }

    // Work out every joint from the pose (and the IK targets).
    solve() {
        const f = this.f, a = this.pose, L = this.look, h = L.height;
        const base = f.base;
        base.q.setFromAxisAngle(_yAx, this.yaw);
        base.p.copy(this.pos);
        if (this.parent) {
            base.p.applyMatrix4(this.parent);
            base.q.premultiply(_q.setFromRotationMatrix(this.parent));
        }
        // pelvis
        f.pelvis.q.copy(base.q).multiply(_q.setFromEuler(_e.set(a[P.PITCH], a[P.YAW], a[P.ROLL], 'YXZ')));
        f.pelvis.p.set(a[P.X], a[P.Y] + B.hip * h, a[P.Z]).applyQuaternion(base.q).add(base.p);
        // chest and head
        f.chest.q.copy(f.pelvis.q).multiply(_q.setFromEuler(_e.set(a[P.SP], a[P.SY], a[P.SR], 'YXZ')));
        f.chest.p.set(0, B.spine * h, 0).applyQuaternion(f.pelvis.q).add(f.pelvis.p);
        f.head.q.copy(f.chest.q).multiply(_q.setFromEuler(_e.set(a[P.HP], a[P.HY], a[P.HR], 'YXZ')));
        f.head.p.set(0, (B.chest + B.neck) * h, 0).applyQuaternion(f.chest.q).add(f.chest.p);
        const wS = L.female ? 0.9 : 1, wH = L.female ? 1.1 : 1;
        this.limb(f.chest, f.uaL, f.faL, f.hL, B.shoulder * h * L.width * wS, B.shoulderY * h, a[P.LSP], a[P.LSR], a[P.LST], -a[P.LE], B.upper * h, B.fore * h, this.ik.handL, 1, true);
        this.limb(f.chest, f.uaR, f.faR, f.hR, -B.shoulder * h * L.width * wS, B.shoulderY * h, a[P.RSP], -a[P.RSR], -a[P.RST], -a[P.RE], B.upper * h, B.fore * h, this.ik.handR, -1, true);
        this.limb(f.pelvis, f.thL, f.shL, f.ftL, B.hipW * h * L.width * wH, 0, a[P.LHP], a[P.LHR], a[P.LHT], a[P.LK], B.thigh * h, B.shin * h, this.ik.footL, 1, false);
        this.limb(f.pelvis, f.thR, f.shR, f.ftR, -B.hipW * h * L.width * wH, 0, a[P.RHP], -a[P.RHR], -a[P.RHT], a[P.RK], B.thigh * h, B.shin * h, this.ik.footR, -1, false);
        f.ftL.q.multiply(_q.setFromAxisAngle(_x, a[P.LA]));
        f.ftR.q.multiply(_q.setFromAxisAngle(_x, a[P.RA]));
    }

    // One arm or leg: forward kinematics, then pulled to its IK target if it has one.
    limb(root, up, low, end, ox, oy, pitch, roll, twist, bend, la, lb, ik, side, arm) {
        up.p.set(ox, oy, 0).applyQuaternion(root.q).add(root.p);
        up.q.copy(root.q).multiply(_q.setFromEuler(_e.set(-pitch, twist, roll, 'YZX')));
        low.p.set(0, -la, 0).applyQuaternion(up.q).add(up.p);
        low.q.copy(up.q).multiply(_q.setFromAxisAngle(_x, bend));
        end.p.set(0, -lb, 0).applyQuaternion(low.q).add(low.p);
        end.q.copy(low.q);
        if (!ik || ik.w <= 0) return;
        // two-bone IK towards the target (blended in by its weight)
        const T = _v2.copy(end.p).lerp(ik.t, Math.min(1, ik.w));
        const d = _v3.subVectors(T, up.p);
        let dist = d.length();
        const max = la + lb - 0.004, min = Math.abs(la - lb) + 0.02;
        if (dist > max) { T.copy(up.p).addScaledVector(d, max / dist); dist = max; }
        if (dist < min) dist = min;
        d.normalize();
        const cosA = Math.min(1, Math.max(-1, (la * la + dist * dist - lb * lb) / (2 * la * dist)));
        // which way the elbow or knee points
        const pole = _v4;
        if (ik.hasPole) pole.copy(ik.pole);
        else if (arm) pole.set(side * 0.5, -0.6, -0.65).applyQuaternion(root.q);
        else pole.set(side * 0.08, 0.1, 1).applyQuaternion(root.q);
        pole.addScaledVector(d, -pole.dot(d));
        if (pole.lengthSq() < 1e-6) pole.set(0, 0, arm ? -1 : 1).applyQuaternion(root.q);
        pole.normalize();
        low.p.copy(up.p).addScaledVector(d, la * cosA).addScaledVector(pole, la * Math.sqrt(1 - cosA * cosA));
        end.p.copy(T);
        const fwd = _v.set(0, 0, 1).applyQuaternion(root.q);
        boneQuat(up.q, _v3.subVectors(low.p, up.p), arm ? fwd : pole);
        boneQuat(low.q, _v3.subVectors(end.p, low.p), arm ? fwd : pole);
        end.q.copy(low.q);
    }

    // Put the figure's blocks into the pool (after solve()).
    draw() {
        if (!this.visible) return;
        const pl = this.pool, f = this.f, L = this.look, h = L.height, w = L.width * L.build, a = this.pose;
        const g = this.ghost ? 1 : 0;
        const wet = Math.min(1, this.wet), soak = -Math.min(1, Math.max(0, this.wet - 0.25) * 1.3);
        const skin = L.skin, shirt = L.shirt, pants = L.pants;
        const fem = L.female;
        const tw = (fem ? 0.34 : 0.38) * h * w, td = 0.2 * h * L.build * L.belly;
        // trunk
        pl.box(f.pelvis.q, f.pelvis.p, 0, 0.03 * h, 0, (fem ? 0.33 : 0.31) * h * w, 0.2 * h, 0.19 * h * L.build * L.belly, pants, 0, g);
        pl.box(f.chest.q, f.chest.p, 0, 0.21 * h, 0.005, tw, 0.46 * h, td, shirt, soak, g);
        pl.box(f.chest.q, f.chest.p, 0, 0.47 * h, 0, 0.1 * h, 0.08 * h, 0.1 * h, skin, wet, g);
        // head: skull, hair, face
        const hq = f.head.q, hp = f.head.p, hs = h;
        pl.box(hq, hp, 0, 0.12 * hs, 0.01 * hs, 0.19 * hs, 0.235 * hs, 0.21 * hs, skin, wet, g);
        if (L.hairStyle !== 2) {
            const hc = L.hairStyle >= 3 ? L.hat : L.hair;
            pl.box(hq, hp, 0, 0.225 * hs, -0.005 * hs, 0.205 * hs, 0.07 * hs, 0.225 * hs, hc, 0, g);
            if (L.hairStyle < 3) pl.box(hq, hp, 0, 0.15 * hs, -0.085 * hs, 0.2 * hs, 0.15 * hs, 0.06 * hs, L.hair, 0, g);
            if (L.hairStyle === 1) pl.box(hq, hp, 0, 0.03 * hs, -0.09 * hs, 0.21 * hs, 0.2 * hs, 0.07 * hs, L.hair, 0, g);
            if (L.hairStyle >= 3) pl.box(hq, hp, 0, 0.2 * hs, 0.13 * hs, 0.17 * hs, 0.018 * hs, 0.1 * hs, L.hairStyle === 4 ? 0x0a0a0c : hc, 0, g);
        }
        if (this.detail > 0) {
            const brow = a[P.BROW], mouth = Math.max(0, a[P.MOUTH]);
            for (const s of [1, -1]) {
                pl.box(hq, hp, s * 0.045 * hs, 0.14 * hs, 0.116 * hs, 0.032 * hs, 0.026 * hs + Math.max(0, brow) * 0.008, 0.01, 0x101014, 0, g);
                // brows: up for fright, down and inwards for anger
                _q2.copy(hq).multiply(_q.setFromAxisAngle(_v.set(0, 0, 1), s * (brow < 0 ? brow * 0.5 : brow * -0.18)));
                pl.box(_q2, hp, s * 0.045 * hs, (0.168 + brow * 0.014) * hs, 0.118 * hs, 0.05 * hs, 0.012 * hs, 0.012, L.hairStyle === 2 ? 0x2a1a10 : L.hair, 0, g);
            }
            pl.box(hq, hp, 0, 0.105 * hs, 0.125 * hs, 0.028 * hs, 0.045 * hs, 0.03 * hs, skin, wet, g);
            pl.box(hq, hp, 0, (0.058 - mouth * 0.012) * hs, 0.117 * hs, (0.07 - mouth * 0.02) * hs, (0.012 + mouth * 0.04) * hs, 0.01, mouth > 0.3 ? 0x3a1010 : 0x7a3a34, 0, g);
        }
        // arms
        const aw = 0.092 * h * L.build, fw = 0.078 * h * L.build;
        for (const s of ['L', 'R']) {
            const ua = f['ua' + s], fa = f['fa' + s], hd = f['h' + s];
            pl.box(ua.q, ua.p, 0, -B.upper * h * 0.5, 0, aw, B.upper * h + 0.04, aw, shirt, soak * 0.6, g);
            pl.box(fa.q, fa.p, 0, -B.fore * h * 0.5, 0, fw, B.fore * h + 0.03, fw, L.sleeves ? shirt : skin, L.sleeves ? 0 : wet, g);
            if (this.detail > 0) pl.box(hd.q, hd.p, 0, -0.045 * h, 0.005, 0.045 * h, 0.1 * h, 0.085 * h, skin, wet, g);
        }
        // legs
        const lw = 0.125 * h * L.build, sw = 0.1 * h * L.build;
        for (const s of ['L', 'R']) {
            const th = f['th' + s], sh = f['sh' + s], ft = f['ft' + s];
            pl.box(th.q, th.p, 0, -B.thigh * h * 0.5, 0, lw, B.thigh * h + 0.05, lw, pants, 0, g);
            pl.box(sh.q, sh.p, 0, -B.shin * h * 0.5, 0, sw, B.shin * h + 0.03, sw, L.shorts ? skin : pants, L.shorts ? wet : 0, g);
            pl.box(ft.q, ft.p, 0, -0.025 * h, 0.055 * h, 0.095 * h, 0.07 * h, 0.25 * h, L.shoes, 0, g);
        }
        if (this.held) { this.held.position.copy(f.hR.p); this.held.quaternion.copy(f.hR.q); }
    }
}
