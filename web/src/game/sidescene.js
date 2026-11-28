// What the more things to do look like (sidelife.js plays them): the props at the places
// (a lifeguard tower, a volleyball net, sun loungers, food trucks and hot dog carts, a car
// wash gantry, a valet podium, signs, tyre stacks and flags), what moves in an activity
// (the surf board and the wave, the parasail boat and its canopy, a swimmer to save), the
// off-road park's dirt track and jumps, the mud pit, and the raceway's tarmac, kerbs and
// grandstands.
//
// Cost: every prop kind is one instanced mesh drawn with the interiors' furniture material
// (world/interiors/material.js, already compiled: no new shader program), filled four times
// a second with the places within 260 m (none drawn when none is near). The jumps share the
// stunt ramps' geometry and materials. The tracks and grandstands are made once at the
// start (a few thousand triangles each, one draw call each) and drawn only within 900 m.

import * as THREE from 'three';
import { box, cyl, part, merge } from '../core/geom.js';
import { makeInstanced } from '../world/nearfield.js';
import { rampGeometry } from './activities_map.js';

const M = (tint = 0, glow = 0) => [tint, 0.6, 0, glow];
const T = M(1), P = M(0), G = M(0, 1);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
export const PROP_R = 260, TRACK_R = 900;

// ------------------------------------------------------------------ shapes (origin on the ground, +z forwards)
const SHAPES = {
    tower() {
        const p = [];
        for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.push(box(0.14, 2.4, 0.14, 0xe8e2d0, x * 1.1, 1.2, z * 1.1, P));
        p.push(box(2.8, 0.14, 2.8, 0xd8d0b8, 0, 2.45, 0, P));
        p.push(box(2.2, 1.7, 2.0, 0xffffff, 0, 3.35, -0.1, T));          // the hut (tinted)
        p.push(box(2.5, 0.12, 2.4, 0xf2f2ee, 0, 4.25, -0.1, P, 0.08));
        p.push(box(1.6, 0.7, 0.05, 0x2a3a48, 0, 3.55, 0.92, P));          // the window
        p.push(box(0.9, 0.08, 3.2, 0xd8d0b8, 0, 1.2, 2.6, P, -0.75));     // the ramp
        p.push(box(0.9, 0.16, 0.05, 0xff3a2a, 0, 4.0, 0.95, G));          // the flag board
        p.push(cyl(0.03, 2.2, 0xe8e8e8, 1.3, 5.2, -1.1, P, 5));
        p.push(box(0.6, 0.4, 0.02, 0xffd23a, 1.6, 6.0, -1.1, P));
        return merge(p);
    },
    net() {
        const p = [];
        for (const s of [1, -1]) p.push(cyl(0.05, 2.5, 0xe8e8e8, s * 4.6, 1.25, 0, P, 6));
        p.push(box(9.2, 0.9, 0.02, 0x1a1a1a, 0, 1.95, 0, P));
        p.push(box(9.2, 0.07, 0.04, 0xffffff, 0, 2.43, 0, P));
        // the lines of the court on the sand
        for (const z of [-8, 8]) p.push(box(8, 0.02, 0.06, 0x2a6ad8, 0, 0.03, z, P));
        for (const x of [-4, 4]) p.push(box(0.06, 0.02, 16, 0x2a6ad8, x, 0.03, 0, P));
        return merge(p);
    },
    lounger() {
        const p = [];
        p.push(box(0.65, 0.08, 1.4, 0xffffff, 0, 0.32, -0.15, T));
        p.push(box(0.65, 0.08, 0.7, 0xffffff, 0, 0.55, 0.75, T, -0.7));
        for (const [x, z] of [[-0.28, -0.75], [0.28, -0.75], [-0.28, 0.5], [0.28, 0.5]]) p.push(box(0.04, 0.3, 0.04, 0xd8d8d8, x, 0.15, z, P));
        p.push(cyl(0.025, 2.3, 0xd8d8d8, 0.8, 1.15, 0.6, P, 5));
        p.push(part(new THREE.ConeGeometry(1.25, 0.45, 10, 1, true), 0xffffff, 0.8, 2.3, 0.6, 0, 0, 0, T));
        return merge(p);
    },
    truck() {
        const p = [];
        p.push(box(2.3, 2.4, 5.6, 0xffffff, 0, 1.75, 0, T));               // the body (tinted)
        p.push(box(2.3, 1.1, 1.5, 0xffffff, 0, 1.15, 3.4, T));              // the cab
        p.push(box(2.0, 0.6, 0.05, 0x203040, 0, 1.6, 4.16, P));             // windscreen
        p.push(box(0.05, 1.0, 3.0, 0x1a1a1a, 1.16, 2.1, -0.2, P));          // the serving hatch
        p.push(box(0.05, 0.08, 3.0, 0xf2f2ee, 1.18, 1.55, -0.2, P));        // its counter
        p.push(box(1.2, 0.05, 3.2, 0xffd23a, 1.75, 2.75, -0.2, P, 0, 0, -0.25));   // the awning
        p.push(box(0.05, 0.5, 2.4, 0xffffff, 1.17, 3.1, -0.2, G));          // the lit sign
        for (const [x, z] of [[-1, -1.9], [1, -1.9], [-1, 3.2], [1, 3.2]]) p.push(cyl(0.42, 0.3, 0x1a1a1a, x * 1.05, 0.42, z, P, 10, 0, 0, Math.PI / 2));
        return merge(p);
    },
    cart() {
        const p = [];
        p.push(box(1.6, 0.9, 0.8, 0xe8e8e8, 0, 0.75, 0, P));
        p.push(box(1.62, 0.25, 0.82, 0xffffff, 0, 1.3, 0, T));
        for (const s of [1, -1]) p.push(cyl(0.3, 0.08, 0x1a1a1a, s * 0.55, 0.3, 0.45, P, 10, 0, 0, Math.PI / 2));
        p.push(cyl(0.03, 1.7, 0xd8d8d8, 0, 2.0, 0, P, 5));
        p.push(part(new THREE.ConeGeometry(1.2, 0.45, 8, 1, true), 0xffffff, 0, 2.85, 0, 0, 0, 0, T));
        return merge(p);
    },
    wash() {
        const p = [];
        for (const s of [1, -1]) { p.push(box(0.3, 4.2, 0.3, 0x2a5ab8, s * 2.2, 2.1, -3.5, P)); p.push(box(0.3, 4.2, 0.3, 0x2a5ab8, s * 2.2, 2.1, 3.5, P)); p.push(box(0.3, 0.3, 7.3, 0x2a5ab8, s * 2.2, 4.2, 0, P)); }
        p.push(box(4.7, 0.6, 7.3, 0xffffff, 0, 4.55, 0, T));
        p.push(box(4.4, 0.7, 0.06, 0xffffff, 0, 3.6, 3.66, G));
        p.push(box(4.4, 0.02, 8, 0x5a6a78, 0, 0.02, 0, P));
        return merge(p);
    },
    brush() { return merge([cyl(0.38, 2.4, 0x2a8af0, 0, 1.4, 0, T, 10), cyl(0.06, 2.8, 0xb0b0b0, 0, 1.4, 0, P, 5)]); },
    podium() {
        const p = [];
        p.push(box(0.7, 1.1, 0.5, 0x1a1a1a, 0, 0.55, 0, P));
        p.push(box(0.75, 0.06, 0.55, 0xc9a227, 0, 1.12, 0, P));
        p.push(box(1.2, 0.5, 0.04, 0xffffff, 0, 2.1, -0.2, G));
        p.push(cyl(0.025, 1.6, 0x1a1a1a, 0, 1.3, -0.2, P, 5));
        return merge(p);
    },
    cone() { return merge([part(new THREE.ConeGeometry(0.16, 0.6, 8), 0xff6a10, 0, 0.3, 0, 0, 0, 0, T), box(0.3, 0.04, 0.3, 0x1a1a1a, 0, 0.02, 0, P)]); },
    sign() { return merge([cyl(0.04, 2.2, 0x3a3a3a, 0, 1.1, 0, P, 5), box(1.3, 0.8, 0.06, 0xffffff, 0, 2.4, 0, T), box(1.15, 0.6, 0.07, 0xffffff, 0, 2.4, 0, G)]); },
    tyres() { const p = []; for (let k = 0; k < 4; k++) p.push(cyl(0.38, 0.24, k % 2 ? 0x1a1a1a : 0x2a2a2a, 0, 0.12 + k * 0.24, 0, P, 10)); p.push(cyl(0.2, 0.98, 0xffffff, 0, 0.49, 0, T, 8)); return merge(p); },
    flag() { return merge([cyl(0.03, 3.2, 0xd8d8d8, 0, 1.6, 0, P, 5), box(0.02, 0.6, 0.9, 0xffffff, 0, 2.85, 0.45, T)]); },
    board() { return merge([box(0.55, 0.07, 2.2, 0xffffff, 0, 0.05, 0, T), box(0.56, 0.075, 0.08, 0x1a1a1a, 0, 0.05, 0.2, P), part(new THREE.CylinderGeometry(0.275, 0.275, 0.07, 10, 1, false, 0, Math.PI), 0xffffff, 0, 0.05, 1.1, 0, Math.PI / 2, 0, T)]); },
    // the wave: a long swell with a white lip, curling a little forwards (+z towards the shore)
    crest() {
        const p = [];
        const L = 60;
        for (let k = 0; k < 6; k++) { const a = k / 5; p.push(box(L, 0.5, 2.2, k > 3 ? 0xf2fbff : 0x3a8ab0, 0, Math.sin(a * Math.PI * 0.9) * 2.2, -4 + a * 7, P, -0.6 + a * 1.1)); }
        p.push(box(L * 1.02, 0.25, 2.4, 0xffffff, 0, 2.4, 2.2, M(0, 0.4)));
        p.push(box(L, 0.15, 6, 0xe8f6ff, 0, 0.12, 6, P));
        return merge(p);
    },
    boat() {
        const p = [];
        p.push(box(2.3, 0.9, 6.5, 0xffffff, 0, 0.45, 0, T));
        p.push(part(new THREE.ConeGeometry(1.15, 2.2, 4, 1), 0xffffff, 0, 0.45, 4.3, Math.PI / 2, Math.PI / 4, 0, T, 1, 1, 0.45));
        p.push(box(1.6, 0.8, 1.4, 0xf2f2ee, 0, 1.3, 0.8, P));
        p.push(box(1.5, 0.45, 0.05, 0x203040, 0, 1.55, 1.52, P));
        p.push(box(2.0, 0.2, 2.2, 0x2a2a2a, 0, 0.95, -2.2, P));               // the winch deck
        p.push(cyl(0.12, 0.6, 0x9a9a9a, 0, 1.3, -2.6, P, 8));
        return merge(p);
    },
    chute() {
        const p = [];
        for (let k = 0; k < 7; k++) { const a = (k - 3) / 3 * 0.9; p.push(box(1.6, 0.12, 3.2, k % 2 ? 0xffd23a : 0xff3a6a, Math.sin(a) * 4.2, 6.5 + Math.cos(a) * 1.6 - 1.6, 0, P, 0, 0, -a)); }
        for (const s of [1, -1]) for (const z of [1, -1]) { const g = new THREE.CylinderGeometry(0.01, 0.01, 6.6, 3); p.push(part(g, 0xd8d8d8, s * 2.2, 3.3, z * 0.7, z * 0.1, 0, s * 0.62, P)); }
        p.push(box(0.5, 0.06, 0.4, 0x1a1a1a, 0, 0.05, 0, P));                 // the harness bar
        return merge(p);
    },
    buoy() { return merge([cyl(0.5, 0.25, 0xffffff, 0, 0.1, 0, T, 12), part(new THREE.SphereGeometry(0.2, 8, 6), 0xd89a6a, 0, 0.42, 0, 0, 0, 0, P), box(0.8, 0.05, 0.12, 0xd89a6a, 0, 0.3, 0, P)]); },
    mud() { const g = new THREE.CircleGeometry(1, 20); g.rotateX(-Math.PI / 2); return merge([part(g, 0x6a4c30, 0, 0.06, 0, 0, 0, 0, P), part(new THREE.CircleGeometry(0.7, 16).rotateX(-Math.PI / 2), 0x5a3e26, 0, 0.08, 0, 0, 0, 0, P)]); },
    gate() { const p = []; for (const s of [1, -1]) p.push(cyl(0.12, 3.4, 0xffffff, s * 4.5, 1.7, 0, T, 6)); p.push(box(9.4, 0.7, 0.1, 0xffffff, 0, 3.2, 0, T), box(9.0, 0.5, 0.12, 0xffffff, 0, 3.2, 0, G)); return merge(p); },
    hat() { return merge([cyl(0.18, 0.12, 0x2a2a2a, 0, 0.06, 0, P, 10), cyl(0.3, 0.02, 0x2a2a2a, 0, 0.01, 0, P, 12)]); },
    pool() { const g = new THREE.CircleGeometry(1, 16); g.rotateX(-Math.PI / 2); return merge([part(g, 0x2ab8e8, 0, 0.05, 0, 0, 0, 0, M(0, 0.3), 3.5, 1, 2), box(7.4, 0.12, 0.3, 0xe8e2d0, 0, 0.06, 2.2, P), box(7.4, 0.12, 0.3, 0xe8e2d0, 0, 0.06, -2.2, P)]); },
};
// caps: how many of each can be drawn at once
const CAP = { tower: 4, net: 4, lounger: 16, truck: 8, cart: 8, wash: 4, brush: 8, podium: 4, cone: 16, sign: 16, tyres: 48, flag: 24, board: 8, crest: 1, boat: 6, chute: 1, buoy: 3, mud: 2, gate: 6, hat: 8, pool: 2 };

// A few instances of one shape.
class Inst {
    constructor(group, geo, mat, cap, name) {
        geo.deleteAttribute('uv');
        const m = this.mesh = makeInstanced(geo, mat, cap, true, [{ name: 'aLamp', size: 1 }]);
        m.geometry.attributes.aLamp.array.fill(0);
        m.frustumCulled = false; m.name = name;
        this.cap = cap; this.n = 0;
        group.add(m);
    }
    put(x, y, z, yaw, hex, s = 1, pitch = 0, roll = 0, lamp = 0) {
        if (this.n >= this.cap) return;
        const i = this.n++;
        _e.set(pitch, yaw, roll); _q.setFromEuler(_e);
        _m.compose(_p.set(x, y, z), _q, _s.set(s, s, s));
        _m.toArray(this.mesh.instanceMatrix.array, i * 16);
        _c.setHex(hex);
        const c = this.mesh.instanceColor.array; c[i * 3] = _c.r; c[i * 3 + 1] = _c.g; c[i * 3 + 2] = _c.b;
        this.mesh.geometry.attributes.aLamp.array[i] = lamp;
    }
    done() {
        const m = this.mesh, n = this.n;
        m.count = n; m.visible = n > 0;
        if (n) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.geometry.attributes.aLamp.needsUpdate = true; }
        this.n = 0;
    }
}

// ------------------------------------------------------------------ the tracks
// A closed loop of points (x, z) as a ribbon on the ground, w wide, in colour col, with
// edge lines of colour edge (0: none) e wide. Returns a merged geometry in world space.
function ribbon(world, pts, w, col, edge = 0, e = 0.4, lift = 0.14) {
    const pos = [], colr = [], idx = [];
    const n = pts.length, cA = new THREE.Color(col), cE = new THREE.Color(edge || col);
    const across = edge ? [-w / 2, -w / 2 + e, w / 2 - e, w / 2] : [-w / 2, w / 2];
    const cols = edge ? [cE, cA, cA, cE] : [cA, cA];
    for (let i = 0; i <= n; i++) {
        const a = pts[(i - 1 + n) % n], b = pts[i % n], c = pts[(i + 1) % n];
        let tx = c.x - a.x, tz = c.z - a.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
        for (let k = 0; k < across.length; k++) {
            const x = b.x - tz * across[k], z = b.z + tx * across[k];
            pos.push(x, world.groundAt(x, z) + lift + (edge && (k === 0 || k === 3) ? 0.01 : 0), z);
            const cc = cols[k]; colr.push(cc.r, cc.g, cc.b);
        }
    }
    const s = across.length;
    for (let i = 0; i < n; i++) for (let k = 0; k < s - 1; k++) { const a = i * s + k, b = a + 1, c = a + s, d = c + 1; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const cnt = g.attributes.position.count;
    g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(cnt * 4), 4));
    return g.toNonIndexed();
}
// a closed loop through control points (Catmull-Rom), a point every `step` metres
export function smoothLoop(ctrl, step = 4) {
    const out = [], n = ctrl.length;
    for (let i = 0; i < n; i++) {
        const p0 = ctrl[(i - 1 + n) % n], p1 = ctrl[i], p2 = ctrl[(i + 1) % n], p3 = ctrl[(i + 2) % n];
        const segs = Math.max(2, Math.ceil(Math.hypot(p2.x - p1.x, p2.z - p1.z) / step));
        for (let k = 0; k < segs; k++) {
            const t = k / segs, t2 = t * t, t3 = t2 * t;
            const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
            out.push({ x: f(p0.x, p1.x, p2.x, p3.x), z: f(p0.z, p1.z, p2.z, p3.z) });
        }
    }
    return out;
}
// local (across, along) of a place's frame to world
export function frame(cx, cz, yaw) { const fx = Math.sin(yaw), fz = Math.cos(yaw); return (a, b) => ({ x: cx + fz * a + fx * b, z: cz - fx * a + fz * b }); }

// The off-road park's loop (local metres: across, along), and where its jumps go (along the loop).
export const MX_LOOP = [[-95, -55], [-20, -70], [70, -60], [100, -25], [55, 0], [100, 30], [80, 62], [0, 70], [-80, 60], [-105, 20], [-60, -5], [-104, -30]];
export const ROAD_LOOP = [[-180, -70], [0, -82], [170, -75], [195, -30], [120, -10], [150, 30], [190, 60], [100, 82], [10, 40], [-60, 80], [-170, 75], [-200, 20], [-130, 0], [-200, -40]];
export function ovalLoop(len, wid) {
    const pts = [], r = wid / 2, straight = len / 2 - r;
    for (let k = 0; k < 24; k++) { const t = k / 24; pts.push([-straight + 2 * straight * t, -r]); }
    for (let k = 0; k < 18; k++) { const a = -Math.PI / 2 + k / 18 * Math.PI; pts.push([straight + Math.cos(a) * r, Math.sin(a) * r]); }
    for (let k = 0; k < 24; k++) { const t = k / 24; pts.push([straight - 2 * straight * t, r]); }
    for (let k = 0; k < 18; k++) { const a = Math.PI / 2 + k / 18 * Math.PI; pts.push([-straight + Math.cos(a) * r, Math.sin(a) * r]); }
    return pts;
}

export class SideScene {
    constructor(game, side) {
        this.game = game; this.side = side;
        const g = game, I = g.interiors;
        this.group = new THREE.Group();
        this.group.name = 'sidelife: props';
        g.scene.add(this.group);
        this.mat = I && I.matProp ? I.matProp : null;
        this.inst = {};
        if (this.mat) for (const [k, f] of Object.entries(SHAPES)) this.inst[k] = new Inst(this.group, f(), this.mat, CAP[k], `sidelife: ${k}`);
        // the jumps: the stunt ramps' geometry and materials (activities_map.js), scaled
        const A = g.activities, rm = A.map && A.map.rampMesh;
        this.kick = new THREE.InstancedMesh(rm ? rm.geometry : rampGeometry(), rm ? rm.material : new THREE.MeshStandardMaterial(), 24);
        this.kick.count = 0; this.kick.frustumCulled = false; this.kick.castShadow = true; this.kick.receiveShadow = true;
        this.kick.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.kick.name = 'sidelife: jumps';
        this.group.add(this.kick);
        this.big = [];         // [{ mesh, x, z }] the tracks and grandstands, shown within TRACK_R
        this.moving = [];      // what an activity draws this frame: [kind, x, y, z, yaw, hex, s, pitch, roll]
    }

    // A track (made at the start): the off-road park's loop, the speedway, the road course.
    addTrack(pts, w, col, edge, x, z) {
        if (!this.mat) return null;
        const geo = ribbon(this.game.world, pts, w, col, edge);
        const mesh = makeInstanced(geo, this.mat, 1, true, [{ name: 'aLamp', size: 1 }]);
        mesh.count = 1; mesh.setMatrixAt(0, _m.identity()); mesh.setColorAt(0, _c.setHex(0xffffff));
        mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.name = 'sidelife: track';
        mesh.visible = false;
        this.group.add(mesh);
        this.big.push({ mesh, x, z });
        return mesh;
    }
    // Grandstands along a line (local frame f, from a to b at `off` across), made at the start.
    addStands(f, a0, a1, off, side, x, z) {
        if (!this.mat) return;
        const p = [];
        const L = Math.abs(a1 - a0), n = 6;
        for (let k = 0; k < n; k++) p.push(box(L, 0.45, 1.2, k % 2 ? 0x8a8f96 : 0x6a6f76, 0, 0.45 * (k + 1), side * k * 1.1, P));
        for (let k = 0; k < n; k++) p.push(box(L, 0.08, 0.5, [0x1c4fd8, 0xc81e1e, 0xffd23a, 0xf2f2f2][k % 4], 0, 0.45 * (k + 1) + 0.28, side * (k * 1.1 - 0.2), P));
        p.push(box(L, 0.3, 7.2, 0xd8d8d8, 0, 4.6, side * 2.8, P, side * 0.06));        // the roof
        for (let k = 0; k <= 6; k++) p.push(box(0.2, 4.6, 0.2, 0x4a4f56, -L / 2 + L * k / 6, 2.3, side * 6.4, P));
        p.push(box(L, 0.9, 0.08, 0xffffff, 0, 3.6, side * 6.5, G));                     // the board along the back
        const geo = merge(p); geo.deleteAttribute('uv');
        const mid = f((a0 + a1) / 2, off), A = f(a0, off), B = f(a1, off);
        const yaw = Math.atan2(B.x - A.x, B.z - A.z) - Math.PI / 2;
        const mesh = makeInstanced(geo, this.mat, 1, true, [{ name: 'aLamp', size: 1 }]);
        _e.set(0, yaw, 0); _q.setFromEuler(_e);
        mesh.setMatrixAt(0, _m.compose(_p.set(mid.x, this.game.world.groundAt(mid.x, mid.z) - 0.2, mid.z), _q, _s.set(1, 1, 1)));
        mesh.setColorAt(0, _c.setHex(0xffffff));
        mesh.count = 1; mesh.frustumCulled = false; mesh.castShadow = true; mesh.visible = false; mesh.name = 'sidelife: grandstand';
        this.group.add(mesh);
        this.big.push({ mesh, x, z });
    }

    // Four times a second: the props of the places within reach, the tracks within TRACK_R.
    refresh(P, near, statics) {
        const I = this.inst;
        if (!this.mat) return;
        for (const b of this.big) b.mesh.visible = Math.abs(b.x - P.x) < TRACK_R && Math.abs(b.z - P.z) < TRACK_R;
        this.statics = statics;
        let nk = 0;
        for (const s of near) {
            if (s.jumps) for (const j of s.jumps) {
                if (nk >= 24) break;
                _e.set(0, j.yaw, 0); _q.setFromEuler(_e);
                this.kick.setMatrixAt(nk++, _m.compose(_p.set(j.x, j.y + 0.04, j.z), _q, _s.set(j.W / 4.2, j.H / 1.7, j.L / 7)));
            }
        }
        this.kick.count = nk; this.kick.visible = nk > 0;
        if (nk) this.kick.instanceMatrix.needsUpdate = true;
        void I;
    }
    // Every frame: the props of the places near (kept from refresh) and what moves.
    draw(near, night) {
        const I = this.inst;
        if (!this.mat) return;
        const lamp = night ? 1 : 0;
        for (const s of near) {
            const y = s.y, fx = Math.sin(s.yaw || 0), fz = Math.cos(s.yaw || 0);
            const at = (a, b) => [s.x + fz * a + fx * b, s.z - fx * a + fz * b];
            switch (s.kind) {
                case 'lifeguard': { const [x, z] = at(0, -2); I.tower.put(x, y, z, s.yaw + Math.PI, 0xff3a2a, 1, 0, 0, lamp); break; }
                case 'volley': { const [x, z] = at(0, -10); I.net.put(x, y, z, s.yaw, 0xffffff); break; }
                case 'sunbathe': for (let k = 0; k < 3; k++) { const [x, z] = at(-3 + k * 2.4, -3); I.lounger.put(x, y, z, s.yaw + Math.PI, [0x00abeb, 0xffc837, 0xff6a8a][k]); } break;
                case 'surf': for (let k = 0; k < 3; k++) { const [x, z] = at(2.4 + k * 0.7, -2); I.board.put(x, y + 1.0, z, s.yaw, [0xffc837, 0x00abeb, 0xff5a3a][k], 1, 1.35, 0); } break;
                case 'parasail': { const [x, z] = at(0, 26); if (!(this.side.cur && this.side.cur.site === s)) I.boat.put(x, this.side.sea(x, z) - 0.2, z, s.yaw + Math.PI / 2, 0xff5a3a); const [sx, sz] = at(-2, -2); I.sign.put(sx, y, sz, s.yaw, 0xff5a3a, 1, 0, 0, lamp); break; }
                case 'food': if (s.cart) { const [x, z] = at(0, -0.6); I.cart.put(x, y, z, s.yaw + Math.PI / 2, s.hex); } else { const [x, z] = at(-0.5, -3.4); I.truck.put(x, y, z, s.yaw, s.hex, 1, 0, 0, lamp); } break;
                case 'carwash': { const [x, z] = at(0, 0); I.wash.put(x, y, z, s.yaw, 0x2ad8ff, 1, 0, 0, lamp); const spin = this.side.washing === s ? this.game.realTime * 9 : 0; for (const k of [-1, 1]) { const [bx, bz] = at(k * 1.6, Math.sin(this.game.realTime * 0.8) * (this.side.washing === s ? 2.5 : 0)); I.brush.put(bx, y, bz, s.yaw + spin * k, 0x2a8af0); } break; }
                case 'valet': { const [x, z] = at(0, -1); I.podium.put(x, y, z, s.yaw + Math.PI, 0xc9a227, 1, 0, 0, lamp); for (let k = 0; k < 4; k++) { const [cx, cz] = at(-4.5, -3 + k * 3); I.cone.put(cx, this.game.world.groundAt(cx, cz), cz, 0, 0xff6a10); } break; }
                case 'pizza': case 'poolclean': { const [x, z] = at(0, -2.2); I.sign.put(x, y, z, s.yaw, s.hex, 1, 0, 0, lamp); break; }
                case 'busker': { const [x, z] = at(0.8, -0.6); I.hat.put(x, y, z, 0, 0x2a2a2a); break; }
                case 'pickup': { const [x, z] = at(0, -1.5); I.sign.put(x, y, z, s.yaw, 0xff9f43, 0.8); break; }
                case 'mxpark': case 'speedway': case 'roadcourse': { const [x, z] = at(0, -6); I.gate.put(x, y, z, s.yaw, s.hex, 1, 0, 0, lamp); break; }
                case 'motocross': { const [x, z] = at(0, -2); I.flag.put(x, y, z, s.yaw, 0x1a1a1a); break; }
                case 'mudpit': { const [x, z] = at(0, -2); I.flag.put(x, y, z, s.yaw, 0x8a5a2a); break; }
                default: break;
            }
        }
        // the park's and the raceway's tyre stacks and flags (kept with the places)
        if (this.statics) for (const t of this.statics) { const k = I[t.kind]; if (k) k.put(t.x, t.y, t.z, t.yaw, t.hex, t.s || 1); }
        for (const m of this.moving) { const k = I[m[0]]; if (k) k.put(m[1], m[2], m[3], m[4], m[5], m[6] || 1, m[7] || 0, m[8] || 0); }
        this.moving.length = 0;
        for (const k in I) I[k].done();
    }
}
