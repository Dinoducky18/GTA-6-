// Los Angeles (round 23): the beach's moving parts (browser only: three.js), on the layout beach.js left in
// LA_SITES.BEACH:
//   the Starlight Wheel   an original big wheel on the pier: rim, spokes, sixteen gondolas that hang level, a ring of
//                         bulbs that glow at night; turns slowly; its A-frame legs
//   the Gull Run coaster  the track over its columns (two rails) and a train of four cars running round it
//   surfers and swimmers  by rule in the water off the sand: swimmers bob near the shore, surfers paddle out and
//                         ride the waves in
// Everything is drawn with the game's hinted material (vertex colours and a glow at night: core/geom.js), the same
// program as the Las Vegas landmarks: no new shader, no texture. Cost when far: the wheel and the coaster are a few
// hundred triangles each and stop moving beyond 3 km; the people in the water are hidden and not moved beyond 900 m.
// Nothing is made per frame.
import * as THREE from 'three';
import { part, merge, box, cyl, hintedMaterial } from '../../../core/geom.js';

const NEON = [0, 0.3, 0, 2.2], METAL = [0, 0.4, 0.8, 0], PAINT = [0, 0.55, 0.2, 0], SKIN = [0, 0.7, 0, 0], LIT = [0, 0.6, 0, 0.5];
const TAU = Math.PI * 2;
const hsh = (i, k = 0) => { let h = (Math.imul(i + 1, 374761393) ^ Math.imul(k + 7, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _t = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _e = new THREE.Euler();
let MAT = null;
const mat = () => MAT || (MAT = hintedMaterial());

export class BeachScene {
    constructor(game, L) {
        this.game = game; this.layout = L; this.time = 0;
        this.group = new THREE.Group(); this.group.name = 'losangeles: beach';
        game.world.scene.add(this.group);
        this.mat = mat();
        this.buildWheel(L.wheel);
        this.buildCoaster(L);
        this.buildWater(L);
        this.c = { x: L.xc0 + 40, z: L.zc };
    }
    // ---------------------------------------------------------------- the wheel
    buildWheel(W) {
        const R = W.R, legs = [], ps = [];
        // the legs: an A-frame each side of the wheel, leaning in to the axle
        for (const s of [-1, 1]) for (const lean of [-1, 1]) {
            const fx = s * 3.6, fz = lean * 7.5, dx = s * 1.2 - fx, dy = W.hub, dz = -fz, len = Math.hypot(dx, dy, dz);
            _q.setFromUnitVectors(_up, _t.set(dx / len, dy / len, dz / len)); _e.setFromQuaternion(_q, 'XYZ');
            legs.push(cyl(0.38, len, 0xe8ecf0, fx + dx / 2, 1.2 + dy / 2, fz + dz / 2, METAL, 8, _e.x, _e.y, _e.z));
        }
        legs.push(cyl(0.6, 3.2, 0x9aa0a8, 0, W.hub, 0, METAL, 12, 0, 0, Math.PI / 2));      // the axle
        const base = new THREE.Mesh(merge(legs), this.mat); base.position.set(W.x, W.y, W.z); base.castShadow = true;
        this.group.add(base);
        for (const g of legs) g.dispose();
        // the turning part: two rims, the spokes, the bulbs (in the wheel's own plane: z sideways, y up; axle along x)
        const rim = new THREE.TorusGeometry(R, 0.28, 6, 64); rim.rotateY(Math.PI / 2);
        for (const sx of [-1.1, 1.1]) ps.push(part(rim, 0xf2f4f6, sx, 0, 0, 0, 0, 0, METAL));
        const inner = new THREE.TorusGeometry(R * 0.55, 0.2, 6, 48); inner.rotateY(Math.PI / 2);
        for (const sx of [-1.1, 1.1]) ps.push(part(inner, 0xf2f4f6, sx, 0, 0, 0, 0, 0, METAL));
        const N = 16, bulbs = [];
        for (let k = 0; k < N; k++) {
            const a = k / N * TAU;
            for (const sx of [-1.1, 1.1]) ps.push(box(0.16, R, 0.16, 0xdfe4ea, sx, Math.cos(a) * R / 2, Math.sin(a) * R / 2, METAL, -a, 0, 0));
            // the bulbs along each spoke and round the rim: they glow at night, in the colours of the rainbow round the wheel
            const hue = new THREE.Color().setHSL(k / N, 0.9, 0.55).getHex();
            for (const sx of [-1.25, 1.25]) {
                for (let b = 1; b <= 5; b++) bulbs.push(box(0.34, 0.34, 0.34, hue, sx, Math.cos(a) * R * b / 5.2, Math.sin(a) * R * b / 5.2, NEON));
                for (let b = 0; b < 3; b++) { const aa = a + b / 3 * TAU / N; bulbs.push(box(0.4, 0.4, 0.4, 0xfff2c8, sx * 1.04, Math.cos(aa) * R, Math.sin(aa) * R, NEON)); }
            }
        }
        rim.dispose(); inner.dispose();
        const turn = new THREE.Group(); turn.position.set(W.x, W.y + W.hub, W.z);
        const tm = new THREE.Mesh(merge(ps), this.mat); tm.castShadow = true; turn.add(tm);
        for (const g of ps) g.dispose();
        // the bulbs: unlit colour, painted by day, bright at night (a plain unlit material: the program the Las Vegas
        // screens already use)
        this.bulbMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
        const bm = new THREE.Mesh(merge(bulbs), this.bulbMat); turn.add(bm);
        for (const g of bulbs) g.dispose();
        this.group.add(turn);
        // the gondolas: instances that hang level as the wheel turns
        const gp = [box(1.8, 1.4, 2.0, 0xd8384a, 0, -1.3, 0, PAINT), box(2.0, 0.12, 2.2, 0xf2f2ee, 0, -0.55, 0, PAINT), box(1.7, 0.5, 1.9, 0xfff0c8, 0, -0.85, 0, LIT), box(0.1, 0.6, 0.1, 0x9aa0a8, 0, -0.3, 0, METAL)];
        const gg = merge(gp); for (const g of gp) g.dispose();
        const gm = new THREE.InstancedMesh(gg, this.mat, N); gm.frustumCulled = false; gm.castShadow = true;
        const cols = [0xd8384a, 0x2a8ad8, 0xf2c230, 0x3ab86a];
        const ic = new THREE.Color();
        for (let k = 0; k < N; k++) gm.setColorAt(k, ic.setHex(cols[k % 4]).lerp(new THREE.Color(1, 1, 1), 0.0));
        this.group.add(gm);
        this.wheel = { W, turn, gm, N, a: 0 };
        this.placeGondolas();
    }
    placeGondolas() {
        const { W, gm, N, a } = this.wheel;
        _q.identity();
        for (let k = 0; k < N; k++) {
            const t = k / N * TAU + a;
            _p.set(W.x, W.y + W.hub + Math.cos(t) * W.R, W.z + Math.sin(t) * W.R);
            gm.setMatrixAt(k, _m.compose(_p, _q, _s));
        }
        gm.instanceMatrix.needsUpdate = true;
    }
    // ---------------------------------------------------------------- the coaster
    buildCoaster(L) {
        const P = L.coasterPath, Y = L.coaster.y;
        if (!P || P.length < 4) return;
        const pts = P.map((p) => new THREE.Vector3(p.x, Y + p.h, p.z));
        const curve = this.curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
        const ps = [];
        // two rails 1.1 m apart and the sleepers between them
        const n = 240, A = [], B = [];
        const nrm = new THREE.Vector3(), tan = new THREE.Vector3(), pt = new THREE.Vector3();
        for (let i = 0; i <= n; i++) {
            curve.getPointAt(i / n, pt); curve.getTangentAt(i / n, tan);
            nrm.set(-tan.z, 0, tan.x).normalize();
            A.push(pt.clone().addScaledVector(nrm, 0.55)); B.push(pt.clone().addScaledVector(nrm, -0.55));
            if (i % 4 === 0 && i < n) { const yaw = Math.atan2(tan.x, tan.z); ps.push(box(1.5, 0.12, 0.3, 0x8a6a4a, pt.x, pt.y - 0.2, pt.z, PAINT, 0, yaw, 0)); }
        }
        for (const R of [A, B]) { const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(R, true), n, 0.16, 5, true); ps.push(part(tube, 0xe83a3a, 0, 0, 0, 0, 0, 0, METAL)); tube.dispose(); }
        const m = new THREE.Mesh(merge(ps), this.mat); m.castShadow = true; this.group.add(m);
        for (const g of ps) g.dispose();
        // lights along the track: bright at night
        const lp = [];
        for (let i = 0; i < n; i += 6) { curve.getPointAt(i / n, pt); lp.push(box(0.3, 0.3, 0.3, i % 12 ? 0xfff0a0 : 0xff6a8a, pt.x, pt.y + 0.05, pt.z, NEON)); }
        this.group.add(new THREE.Mesh(merge(lp), this.bulbMat)); for (const g of lp) g.dispose();
        // the train: four cars
        const cp = [box(1.4, 0.7, 2.1, 0x2a6ab8, 0, 0.35, 0, PAINT), box(1.2, 0.3, 0.4, 0x1a1a22, 0, 0.85, -0.6, PAINT), box(1.2, 0.3, 0.4, 0x1a1a22, 0, 0.85, 0.3, PAINT)];
        const cg = merge(cp); for (const g of cp) g.dispose();
        this.cars = new THREE.InstancedMesh(cg, this.mat, 4); this.cars.frustumCulled = false; this.cars.castShadow = true; this.group.add(this.cars);
        this.coaster = { u: 0, v: 0.06, pt, tan };
    }
    placeCars(dt) {
        const C = this.coaster, curve = this.curve;
        if (!curve) return;
        // (faster down the hills, slower up them: the speed follows the height lost since the top)
        curve.getPointAt(C.u, C.pt);
        const top = this.layout.coaster.y + 15.5, sp = 5 + Math.sqrt(Math.max(0, 2 * 9.8 * (top - C.pt.y))) * 0.9;
        C.u = (C.u + sp * dt / curve.getLength()) % 1;
        for (let k = 0; k < 4; k++) {
            const u = (C.u - k * 0.012 + 1) % 1;
            curve.getPointAt(u, _p); curve.getTangentAt(u, _t);
            _q.setFromUnitVectors(_up.set(0, 0, 1), _t); _up.set(0, 1, 0);
            this.cars.setMatrixAt(k, _m.compose(_p, _q, _s));
        }
        this.cars.instanceMatrix.needsUpdate = true;
    }
    // ---------------------------------------------------------------- the people in the water
    buildWater(L) {
        const S = L.surf, NS = 14, NF = 8;
        const sw = [part(new THREE.SphereGeometry(0.13, 8, 6), 0xc89070, 0, 0.12, 0, 0, 0, 0, SKIN), box(0.5, 0.16, 0.24, 0xc89070, 0, -0.05, 0.05, SKIN), box(0.2, 0.08, 0.1, 0x2a2a30, 0, 0.21, 0, SKIN)];
        const sg = merge(sw); for (const g of sw) g.dispose();
        this.swim = new THREE.InstancedMesh(sg, this.mat, NS); this.swim.frustumCulled = false;
        const tones = [0xf0c8a8, 0xc89070, 0x8a5a3a, 0xe0b090, 0x6a4028];
        const ic = new THREE.Color();
        for (let k = 0; k < NS; k++) this.swim.setColorAt(k, ic.setHex(tones[k % tones.length]));
        // a surfer: the board (along +z) and a figure on it (standing; lying when paddling out is the same mesh tipped)
        const fp = [box(0.55, 0.08, 2.3, 0xf2f2ee, 0, 0, 0, PAINT), box(0.12, 0.09, 2.0, 0x2a9ad8, 0, 0.01, 0, PAINT),
            box(0.34, 0.62, 0.22, 0x1a1a1e, 0, 1.0, 0, PAINT), box(0.14, 0.7, 0.14, 0x1a1a1e, -0.1, 0.38, 0.1, PAINT), box(0.14, 0.7, 0.14, 0x1a1a1e, 0.1, 0.38, -0.12, PAINT),
            part(new THREE.SphereGeometry(0.12, 8, 6), 0xc89070, 0, 1.45, 0, 0, 0, 0, SKIN), box(0.62, 0.1, 0.1, 0x1a1a1e, 0, 1.22, 0, PAINT, 0, 0, 0.15)];
        const fg = merge(fp); for (const g of fp) g.dispose();
        this.surf = new THREE.InstancedMesh(fg, this.mat, NF); this.surf.frustumCulled = false;
        this.group.add(this.swim, this.surf);
        // their own places (by rule: spread along the water, their own pace); { e, z, ph, sp, phase (surfers) }
        this.swimmers = []; this.surfers = [];
        for (let k = 0; k < NS; k++) this.swimmers.push({ e: -14 - hsh(k, 1) * 55, z: S.z0 + hsh(k, 2) * (S.z1 - S.z0), ph: hsh(k, 3) * TAU, sp: 0.2 + hsh(k, 4) * 0.4, dir: hsh(k, 5) < 0.5 ? 1 : -1 });
        for (let k = 0; k < NF; k++) this.surfers.push({ e: S.e0 + hsh(k, 6) * (S.e1 - S.e0 - 20), z: S.z0 + 40 + hsh(k, 7) * (S.z1 - S.z0 - 80), ride: hsh(k, 8) < 0.5, ph: hsh(k, 9) * TAU });
        // (none in the pier's way)
        const pz = L.pier.z0 - 30, pz1 = L.pier.z1 + 30;
        for (const o of [...this.swimmers, ...this.surfers]) if (o.z > pz && o.z < pz1) o.z = o.z < L.zc ? pz - 10 : pz1 + 10;
    }
    placeWater(dt, t) {
        const L = this.layout, S = L.surf;
        for (let k = 0; k < this.swimmers.length; k++) {
            const o = this.swimmers[k];
            o.z += o.dir * o.sp * dt;
            if (o.z < S.z0 || o.z > S.z1 || (o.z > L.pier.z0 - 25 && o.z < L.pier.z1 + 25)) o.dir = -o.dir;
            const x = L.xc0 + o.e, y = -0.12 + 0.12 * Math.sin(t * 1.4 + o.ph);
            _q.setFromAxisAngle(_up, o.dir > 0 ? 0 : Math.PI);
            _p.set(x, y, o.z);
            this.swim.setMatrixAt(k, _m.compose(_p, _q, _s));
        }
        this.swim.instanceMatrix.needsUpdate = true;
        for (let k = 0; k < this.surfers.length; k++) {
            const o = this.surfers[k];
            // paddling out (lying on the board, west), then riding a wave in (standing, east, quicker)
            if (o.ride) { o.e += 3.2 * dt; if (o.e > S.e1 - 4) o.ride = false; }
            else { o.e -= 0.9 * dt; if (o.e < S.e0) o.ride = true; }
            const x = L.xc0 + o.e, bob = 0.06 * Math.sin(t * 1.9 + o.ph);
            if (o.ride) { _e.set(0, Math.PI / 2 + 0.3 * Math.sin(t * 0.7 + o.ph), 0.12 * Math.sin(t * 1.3 + o.ph)); _p.set(x, 0.05 + bob, o.z); }
            else { _e.set(-Math.PI / 2 * 0.92, -Math.PI / 2, 0); _p.set(x, 0.12 + bob, o.z); }
            _q.setFromEuler(_e);
            this.surf.setMatrixAt(k, _m.compose(_p, _q, _s));
        }
        this.surf.instanceMatrix.needsUpdate = true;
    }
    // ---------------------------------------------------------------- every frame
    update(dt, night) {
        const cam = this.game.camera ? this.game.camera.position : this.game.playerPos();
        const d2 = (cam.x - this.c.x) ** 2 + (cam.z - this.c.z) ** 2;
        this.mat.userData.uNight.value = night;
        if (this.bulbMat && Math.abs(night - (this._nk ?? -1)) > 0.01) { this._nk = night; const k = 0.75 + 2.1 * night; this.bulbMat.color.setRGB(k, k, k); }
        if (d2 > 3000 * 3000) { this.swim.visible = false; this.surf.visible = false; return; }
        this.time += dt;
        const w = this.wheel; w.a = (w.a + dt * 0.045) % TAU; w.turn.rotation.x = w.a; this.placeGondolas();
        this.placeCars(dt);
        const nearW = d2 < 900 * 900;
        this.swim.visible = nearW; this.surf.visible = nearW;
        if (nearW) this.placeWater(dt, this.time);
    }
}
