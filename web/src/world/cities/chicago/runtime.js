// Chicago (round 30): what the city runs by itself once the game stands (browser only: three.js). The game calls
// install(game) through the cities' runtime registry (world/cities/runtime.js; game/cities.js installCities).
//
//   the elevated train   a train of five stainless-steel cars with a blue band runs round the elevated loop all day and
//                        night, on the outer track that elevated.js left in CHI_SITES.LOOP: it speeds up between the
//                        stations, brakes into each one, stands there with its doors open for a few seconds and goes on.
//                        Its windows glow at night and its lamps shine at both ends.
// Drawn with the game's hinted material (vertex colours and a glow at night: core/geom.js), as Los Angeles's beach is:
// no new shader, no texture. One instanced mesh of five cars; hidden, and not moved, beyond 2.6 km from the loop's
// middle (the train's place along the track still runs on). Nothing is made per frame.
import * as THREE from 'three';
import { CITY } from '../../../core/city.js';
import { merge, box, hintedMaterial } from '../../../core/geom.js';
import { CHI_SITES } from './sites.js';

const HERE = CITY === 'chicago';
const CARS = 5, CAR_L = 14.4, GAP = 0.9, PITCH = CAR_L + GAP;
const VMAX = 14, ACC = 0.9, DEC = 1.2, DWELL = 12;       // m/s, m/s², m/s², s
const FAR = 2600;
const METAL = [0, 0.4, 0.8, 0], PAINT = [0, 0.55, 0.2, 0], LIT = [0, 0.6, 0, 0.6], GLOW = [0, 0.2, 0, 5];
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _up = new THREE.Vector3(0, 1, 0);
const _a = { x: 0, y: 0, z: 0 }, _b = { x: 0, y: 0, z: 0 };

// One car, its origin on the rails' top in the middle: stainless sides, a blue band and a thin red one, a row of
// windows that glow at night, the doors, the roof, the two trucks under it, a lamp at each end
function carGeometry() {
    const P = [], L = CAR_L;
    P.push(box(2.9, 2.6, L, 0xc4c8cc, 0, 0.75 + 1.3, 0, METAL));
    P.push(box(2.94, 0.3, L - 0.1, 0x1c3a8a, 0, 1.45, 0, PAINT));
    P.push(box(2.94, 0.12, L - 0.1, 0xb8282a, 0, 1.24, 0, PAINT));
    P.push(box(2.96, 0.85, L - 2.4, 0x2a3a46, 0, 2.45, 0, LIT));
    for (const z of [-3.6, 3.6]) P.push(box(2.98, 1.85, 1.3, 0x6a7076, 0, 1.75, z, METAL));
    P.push(box(2.6, 0.28, L - 0.4, 0x8a9098, 0, 3.4, 0, METAL));
    for (const z of [-L / 2 + 2.6, L / 2 - 2.6]) P.push(box(2.3, 0.7, 2.6, 0x1e2124, 0, 0.35, z, METAL));
    for (const e of [-1, 1]) { P.push(box(1.9, 0.9, 0.06, 0x2a3a46, 0, 2.45, e * (L / 2 + 0.02), LIT)); for (const x of [-0.95, 0.95]) P.push(box(0.26, 0.2, 0.08, 0xfff4d8, x, 1.0, e * (L / 2 + 0.03), GLOW)); }
    const g = merge(P);
    for (const p of P) p.dispose();
    return g;
}

class ElevatedTrain {
    constructor(game, loop) {
        this.game = game;
        const pts = loop.pts, n = pts.length;
        // the track as arrays: x, y, z and the distance along it of each point (closed: the last runs back to the first)
        this.n = n; this.X = new Float32Array(n + 1); this.Y = new Float32Array(n + 1); this.Z = new Float32Array(n + 1); this.S = new Float32Array(n + 1);
        let s = 0, cx = 0, cz = 0;
        for (let i = 0; i <= n; i++) {
            const p = pts[i % n];
            if (i > 0) s += Math.hypot(p.x - this.X[i - 1], p.z - this.Z[i - 1]);
            this.X[i] = p.x; this.Y[i] = p.y; this.Z[i] = p.z; this.S[i] = s;
            if (i < n) { cx += p.x; cz += p.z; }
        }
        this.len = s; this.cx = cx / n; this.cz = cz / n;
        // the stations: where the train's middle stands still; the lead car's middle is half a train further on
        this.stops = loop.stops.map((d) => d * this.len / (loop.mid || this.len));      // (measured along the middle: the outer track is a little longer)
        this.half = (CARS - 1) / 2 * PITCH;
        this.next = 0; this.pos = (this.stops[0] || 0) + this.half - 400; if (this.pos < 0) this.pos += this.len;
        this.v = 0; this.dwell = 0;
        this.mat = hintedMaterial();
        this.mesh = new THREE.InstancedMesh(carGeometry(), this.mat, CARS);
        this.mesh.name = 'chicago: elevated train'; this.mesh.frustumCulled = false; this.mesh.castShadow = true;
        game.world.scene.add(this.mesh);
    }
    // the point at distance s along the track, into o
    at(s, o) {
        const S = this.S, L = this.len;
        s = ((s % L) + L) % L;
        let lo = 0, hi = this.n;
        while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; }
        const t = (s - S[lo]) / ((S[lo + 1] - S[lo]) || 1);
        o.x = this.X[lo] + (this.X[lo + 1] - this.X[lo]) * t; o.y = this.Y[lo] + (this.Y[lo + 1] - this.Y[lo]) * t; o.z = this.Z[lo] + (this.Z[lo + 1] - this.Z[lo]) * t;
        return o;
    }
    update(dt) {
        const L = this.len;
        // ---- the timetable: run, brake into the next station, stand, go on
        if (this.dwell > 0) {
            this.dwell -= dt;
            if (this.dwell <= 0) this.next = (this.next + 1) % Math.max(1, this.stops.length);
        } else {
            let d = L;
            if (this.stops.length) { d = this.stops[this.next] + this.half - this.pos; d = ((d % L) + L) % L; }
            const brake = this.v * this.v / (2 * DEC);
            if (this.stops.length && d < 0.4) { this.v = 0; this.dwell = DWELL; }
            else if (d <= brake + 1) this.v = Math.max(1.2, this.v - DEC * dt);
            else this.v = Math.min(VMAX, this.v + ACC * dt);
            this.pos = (this.pos + Math.min(this.v * dt, Math.max(0, d))) % L;
        }
        // ---- drawn near the camera only
        const g = this.game, cam = g.camera ? g.camera.position : null;
        const near = !cam || (cam.x - this.cx) ** 2 + (cam.z - this.cz) ** 2 < FAR * FAR;
        this.mesh.visible = near;
        if (!near) return;
        const sky = g.world.sky; this.mat.userData.uNight.value = sky ? sky.night : 0;
        for (let k = 0; k < CARS; k++) {
            const c = this.pos - k * PITCH;
            this.at(c + CAR_L / 2 - 2.6, _a); this.at(c - CAR_L / 2 + 2.6, _b);
            _p.set((_a.x + _b.x) / 2, (_a.y + _b.y) / 2, (_a.z + _b.z) / 2);
            _q.setFromAxisAngle(_up, Math.atan2(_a.x - _b.x, _a.z - _b.z));
            this.mesh.setMatrixAt(k, _m.compose(_p, _q, _s));
        }
        this.mesh.instanceMatrix.needsUpdate = true;
    }
}

export default {
    install(game) {
        if (!HERE) return null;
        const out = { train: null, wait: 0 };
        game.chicago = out;
        const make = () => { try { if (CHI_SITES.LOOP && CHI_SITES.LOOP.pts.length > 8) out.train = new ElevatedTrain(game, CHI_SITES.LOOP); } catch (e) { console.warn('Chicago elevated train:', e && e.message); out.wait = 1e9; } };
        make();
        return {
            perfName: 'chicago',
            update(dt) {
                // (the loop's track is left by the world's builder: if it was not there yet, look again once a second)
                if (!out.train) { if ((out.wait -= dt) <= 0) { out.wait = 1; make(); } return; }
                out.train.update(dt);
            },
        };
    },
};
