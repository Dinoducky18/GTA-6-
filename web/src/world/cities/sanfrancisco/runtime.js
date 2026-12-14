// San Francisco (round 30): what the city runs by itself once the game stands (browser only: three.js). The game calls
// install(game) through the cities' runtime registry (world/cities/runtime.js; game/cities.js installCities).
//
//   the cable cars   the two lines over Nob Hill (the hook sf_cablecar's `lines` in data/cities/sanfrancisco.js: each a
//                    street of the map, end to end). Each line has two tracks, one each way, laid in the middle of the
//                    street as a ribbon that follows the ground (two rails and the cable's slot between them, one
//                    mesh for both lines, made once). On them run the old cars, a few to a line: up the hill at the
//                    cable's pace, a pause at each end (the turntable at the foot of the first line), then back down
//                    on the other track, tilted with the street. One instanced mesh for every car.
//                    Drawn only within reach of the camera. The cars are scenery: nothing collides with them.
//   the bridges     the main cables and the hangers of the two suspension bridges (the towers, piers, railings and
//                    lamps are fixed scenery, ./landmarks.js; the shape is theirs, bridgeShape): each cable a run of
//                    straight pieces about 6 m long, each tilted to its own slope so the curve is smooth, the hangers
//                    from the cable down to the deck's edge. One mesh for both bridges, made once, always drawn.
// Nothing here makes a new object in a frame: the vectors, the matrix and the line tables are made once.
import * as THREE from 'three';
import { CITY } from '../../../core/city.js';
import { CITY_DEF } from '../../../data/cities/index.js';
import { toGame } from '../../miami/consts.js';
import { merge, box, cyl, hintedMaterial } from '../../../core/geom.js';
import { BRIDGES, bridgeShape } from './landmarks.js';

const HERE = CITY === 'sanfrancisco';
const PACE = 4.3;              // the cable's speed, m/s (about nine and a half miles an hour)
const WAIT = 18;               // seconds at each end of the line
const TRACK = 1.75;            // each track's middle from the street's middle
const GAUGE = 0.54;            // each rail from its track's middle
const STEP = 3;                // metres between the samples of the ground along a line
const REACH = 1400;            // the cars are drawn within this of the camera, the rails within this of their line
const CARS_PER_LINE = 3;

// An original cable car of the old kind, along +z, its wheels at y = 0: the red body, the cream cabin with its windows,
// the open benches at both ends with their gold grab poles, the dark roof and its clerestory, lamps at both ends.
function carGeometry() {
    const P = [], PAINT = [0, 0.55, 0.1, 0], WOOD = [0, 0.7, 0, 0], GLASS = [0, 0.1, 0.5, 0.6], BRASS = [0, 0.35, 0.8, 0], LAMP = [0, 0.2, 0, 5];
    P.push(box(2.0, 0.55, 6.2, 0x22262c, 0, 0.32, 0, WOOD));
    P.push(box(2.5, 0.9, 8.4, 0x9a2020, 0, 1.05, 0, PAINT));
    P.push(box(2.5, 1.5, 3.8, 0xe8dcb4, 0, 2.25, 0, PAINT));
    for (const e of [-1, 1]) P.push(box(0.04, 0.8, 3.2, 0x22384a, e * 1.27, 2.45, 0, GLASS));
    for (const e of [-1, 1]) for (const f of [-1, 1]) {
        P.push(box(0.5, 0.45, 2.1, 0x7a5a3e, e * 0.95, 1.72, f * 3.1, WOOD));
        for (const g of [-1, 1]) P.push(cyl(0.05, 1.95, 0xc8a040, e * 1.15, 2.47, f * (3.1 + g * 0.95), BRASS, 6));
    }
    P.push(box(2.7, 0.22, 8.7, 0x4a3426, 0, 3.46, 0, WOOD));
    P.push(box(1.3, 0.3, 6.2, 0xe8dcb4, 0, 3.72, 0, PAINT));
    for (const f of [-1, 1]) { P.push(box(1.6, 0.4, 0.06, 0xf4f0e0, 0, 3.05, f * 4.25, PAINT)); P.push(box(0.3, 0.3, 0.1, 0xfff0c8, 0, 1.25, f * 4.22, LAMP)); }
    return merge(P);
}

// The tracks of every line as one ribbon mesh: per track two rails and the slot between them, each a strip of quads
// whose corners stand on the ground samples (so it follows the hill without steps).
function trackGeometry(lines) {
    const strips = [];
    for (const L of lines) for (const side of [-1, 1]) {
        const ys = side < 0 ? L.yl : L.yr;
        for (const [off, w, col] of [[-GAUGE, 0.11, 0x8a8f94], [GAUGE, 0.11, 0x8a8f94], [0, 0.05, 0x141416]]) strips.push({ L, ys, c: side * TRACK + off, w, col });
    }
    let nq = 0; for (const s of strips) nq += s.L.n - 1;
    const pos = new Float32Array(nq * 12), nor = new Float32Array(nq * 12), col = new Float32Array(nq * 12), mt = new Float32Array(nq * 16), uv = new Float32Array(nq * 8), idx = new Uint32Array(nq * 6);
    let q = 0;
    const c3 = new THREE.Color();
    for (const s of strips) {
        const { L } = s, nx = -L.uz, nz = L.ux;
        c3.setHex(s.col);
        for (let k = 0; k + 1 < L.n; k++) {
            const a = k * STEP, b = Math.min(L.len, (k + 1) * STEP);
            const corners = [[a, -1, s.ys[k]], [a, 1, s.ys[k]], [b, 1, s.ys[k + 1]], [b, -1, s.ys[k + 1]]];
            corners.forEach(([t, e, y], v) => {
                const o = (q * 4 + v);
                pos[o * 3] = L.x0 + L.ux * t + nx * (s.c + e * s.w / 2);
                pos[o * 3 + 1] = y + (s.w < 0.08 ? 0.03 : 0.045);
                pos[o * 3 + 2] = L.z0 + L.uz * t + nz * (s.c + e * s.w / 2);
                nor[o * 3 + 1] = 1;
                col[o * 3] = c3.r; col[o * 3 + 1] = c3.g; col[o * 3 + 2] = c3.b;
                mt[o * 4 + 1] = s.w < 0.08 ? 0.9 : 0.35; mt[o * 4 + 2] = s.w < 0.08 ? 0 : 0.8;
            });
            const b0 = q * 4, i0 = q * 6;
            idx[i0] = b0; idx[i0 + 1] = b0 + 2; idx[i0 + 2] = b0 + 1; idx[i0 + 3] = b0; idx[i0 + 4] = b0 + 3; idx[i0 + 5] = b0 + 2;
            q++;
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aMat', new THREE.BufferAttribute(mt, 4));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    return g;
}

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _s = new THREE.Vector3(1, 1, 1), _m = new THREE.Matrix4();

class CableCars {
    constructor(game) {
        this.game = game;
        this.ready = false;
        this.lines = []; this.cars = [];
        this.mesh = null; this.rails = null; this.mat = null;
    }
    // (made on the first frame, once the world's ground can be asked)
    build() {
        this.ready = true;
        const hook = (CITY_DEF.landmarks || []).find((l) => l.id === 'sf_cablecar');
        const w = this.game.world;
        if (!hook || !hook.lines || !w || !w.groundAt) return;
        for (const [a, b] of hook.lines) {
            const [x0, z0] = toGame(a[0], a[1]), [x1, z1] = toGame(b[0], b[1]);
            const len = Math.hypot(x1 - x0, z1 - z0); if (len < 50) continue;
            const ux = (x1 - x0) / len, uz = (z1 - z0) / len, n = Math.ceil(len / STEP) + 1;
            const L = { x0, z0, ux, uz, len, n, yl: new Float32Array(n), yr: new Float32Array(n) };
            for (let k = 0; k < n; k++) {
                const t = Math.min(len, k * STEP);
                for (const side of [-1, 1]) {
                    const x = x0 + ux * t - uz * side * TRACK, z = z0 + uz * t + ux * side * TRACK;
                    (side < 0 ? L.yl : L.yr)[k] = w.groundAt(x, z);
                }
            }
            this.lines.push(L);
        }
        if (!this.lines.length) return;
        this.mat = hintedMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        this.rails = new THREE.Mesh(trackGeometry(this.lines), this.mat);
        this.rails.name = 'cable car tracks'; this.rails.receiveShadow = true; this.rails.matrixAutoUpdate = false;
        this.carMat = hintedMaterial();
        const N = this.lines.length * CARS_PER_LINE;
        this.mesh = new THREE.InstancedMesh(carGeometry(), this.carMat, N);
        this.mesh.name = 'cable cars'; this.mesh.frustumCulled = false; this.mesh.castShadow = true;
        this.lines.forEach((L, li) => {
            for (let k = 0; k < CARS_PER_LINE; k++) this.cars.push({ L, s: (k + 0.5) / CARS_PER_LINE * L.len, dir: k % 2 ? -1 : 1, v: PACE, wait: 0, side: 0 });
        });
        for (const c of this.cars) c.side = c.dir;
        w.scene.add(this.rails); w.scene.add(this.mesh);
    }
    // the ground of a line's track at s (interpolated from its samples)
    yAt(L, side, s) {
        const ys = side < 0 ? L.yl : L.yr, f = Math.max(0, Math.min(L.n - 1.001, s / STEP)), k = Math.floor(f), t = f - k;
        return ys[k] + (ys[k + 1] - ys[k]) * t;
    }
    update(dt) {
        if (!this.ready) this.build();
        if (!this.mesh) return;
        const cam = this.game.camera ? this.game.camera.position : null;
        if (!cam) return;
        // near enough to any line?
        let near = false;
        for (const L of this.lines) {
            const t = Math.max(0, Math.min(L.len, (cam.x - L.x0) * L.ux + (cam.z - L.z0) * L.uz));
            const dx = cam.x - (L.x0 + L.ux * t), dz = cam.z - (L.z0 + L.uz * t);
            if (dx * dx + dz * dz < REACH * REACH) { near = true; break; }
        }
        this.rails.visible = near; this.mesh.visible = near;
        const sky = this.game.world.sky, night = sky ? sky.night || 0 : 0;
        this.carMat.userData.uNight.value = night; this.mat.userData.uNight.value = 0;
        dt = Math.min(dt, 0.1);
        for (let i = 0; i < this.cars.length; i++) {
            const c = this.cars[i], L = c.L;
            if (c.wait > 0) {
                c.wait -= dt;
                if (c.wait <= 0) { c.dir = -c.dir; c.side = c.dir; c.v = 0; }
            } else {
                c.v = Math.min(PACE, c.v + 0.8 * dt);
                c.s += c.dir * c.v * dt;
                // (the end of the line, less a car's length for each car already waiting there on this track)
                let stop = c.dir > 0 ? L.len - 6 : 6;
                for (let j = 0; j < this.cars.length; j++) { const o = this.cars[j]; if (o !== c && o.L === L && o.wait > 0 && o.side === c.side) stop -= c.dir * 10; }
                if (c.dir > 0 ? c.s >= stop : c.s <= stop) { c.s = stop; c.wait = WAIT; }
            }
            if (!near) continue;
            const fx = L.ux * c.dir, fz = L.uz * c.dir;
            const x = L.x0 + L.ux * c.s - L.uz * c.side * TRACK, z = L.z0 + L.uz * c.s + L.ux * c.side * TRACK;
            const yf = this.yAt(L, c.side, c.s + c.dir * 3.6), yb = this.yAt(L, c.side, c.s - c.dir * 3.6);
            _e.set(-Math.atan2(yf - yb, 7.2), Math.atan2(fx, fz), 0, 'YXZ');
            _q.setFromEuler(_e);
            _p.set(x, (yf + yb) / 2 + 0.04, z);
            this.mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
        }
        if (near) this.mesh.instanceMatrix.needsUpdate = true;
    }
}

// The cables and hangers of the suspension bridges, in world space: each piece is made along z, pitched to its slope
// about x and then turned about y to its heading (Euler order 'YXZ').
function bridgeGeometry(plan) {
    const P = [], STEEL = [0, 0.45, 0.6, 0];
    const v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
    const piece = (w, h, len, color, a, b) => {
        // a box of cross-section w x h from point a to point b (world)
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz);
        if (l < 0.05) return;
        const g = box(w, h, l + len, color, 0, 0, 0, STEEL);
        e.set(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0, 'YXZ');
        m.compose(v.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), q.setFromEuler(e), one);
        g.applyMatrix4(m);
        P.push(g);
    };
    for (const o of Object.values(BRIDGES)) {
        const B = bridgeShape(plan, o);
        if (!B) continue;
        const { L, leg, sT, cableY } = B, { total, posAt, dir } = L;
        const nx = dir.z, nz = -dir.x;                       // the deck's right hand (local +x of the builders)
        const SEG = 6;
        for (const side of [-1, 1]) {
            let prev = null;
            for (let s = 0; s <= total + 0.01; s += SEG) {
                const t = Math.min(total, s), p = posAt(t);
                const cur = { x: p.x + nx * side * leg, y: cableY(t), z: p.z + nz * side * leg };
                if (prev) piece(0.95, 0.95, 0.25, o.color, prev, cur);
                prev = cur;
            }
            for (let s = o.hang; s < total - 4; s += o.hang) {
                if (sT.some((t) => Math.abs(t - s) < 6)) continue;
                const p = posAt(s), cy = cableY(s);
                if (cy - p.y < 3.4) continue;
                const x = p.x + nx * side * leg, z = p.z + nz * side * leg;
                piece(0.3, 0.3, 0, o.color, { x, y: p.y + 0.6, z }, { x, y: cy, z });
            }
        }
    }
    return P.length ? merge(P) : null;
}

class BridgeCables {
    constructor(game) { this.game = game; this.done = false; this.mesh = null; }
    update() {
        if (this.done) return;
        const w = this.game.world;
        if (!w || !w.plan || !w.scene) return;
        this.done = true;
        const g = bridgeGeometry(w.plan);
        if (!g) return;
        this.mat = hintedMaterial();
        this.mesh = new THREE.Mesh(g, this.mat);
        this.mesh.name = 'bridge cables'; this.mesh.matrixAutoUpdate = false; this.mesh.castShadow = true;
        w.scene.add(this.mesh);
    }
}

export default {
    install(game) {
        if (!HERE) return null;
        const cars = new CableCars(game), cables = new BridgeCables(game);
        game.sanfrancisco = { cars, cables };
        return {
            perfName: 'sanfrancisco',
            update(dt) {
                try { cables.update(); } catch (e) { if (!cables.failed) { cables.failed = true; cables.done = true; console.warn('San Francisco bridge cables:', e && e.message); } }
                try { cars.update(dt); } catch (e) { if (!cars.failed) { cars.failed = true; console.warn('San Francisco cable cars:', e && e.message); } cars.mesh = null; } },
        };
    },
};
