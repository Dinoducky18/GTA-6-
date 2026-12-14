// New Orleans (round 30): what the city runs by itself once the game stands (browser only: three.js). The game calls
// install(game) through the cities' runtime registry (world/cities/runtime.js; game/cities.js installCities).
//
//   the streetcars        green cars on the Saint Charles line and red ones on the riverfront line, running down the
//                         middle of their avenues on the rails ./landmarks.js laid (the same lines: ./sites.js chainOf):
//                         they pull up at the stops, wait at each end of the line, and keep their distance from the car
//                         ahead; a car at the end of the line goes back to its start only while nobody is near either
//                         end to see it. One instanced mesh for all of them, drawn within 1.2 km of the camera.
//   the Crescent Span     the bridge's steel cantilever trusses over the river: two walls of chords, posts and diagonals
//                         either side of the map's own deck, tall over the two main piers and low at the middle and the
//                         ends, braced across the top, with a string of lamps along the top chords that lights at night.
//                         One merged mesh with the game's hinted material (vertex colours, a glow at night; core/geom.js):
//                         no new shader, no texture.
// Nothing here makes a new object in a frame.
import * as THREE from 'three';
import { CITY } from '../../../core/city.js';
import { CITY_DEF } from '../../../data/cities/index.js';
import { merge, box, hintedMaterial } from '../../../core/geom.js';
import { toGame } from '../../miami/consts.js';
import { chainOf, measure, along, NOLA_SITES } from './sites.js';

const HERE = CITY === 'neworleans';
const PAINT = [1, 0.5, 0.15, 0], DARK = [0, 0.6, 0.3, 0], GLASS = [0, 0.1, 0.5, 0], METAL = [0, 0.45, 0.7, 0], LIT = [0, 0.4, 0, 2.2], WARM = [0, 0.5, 0, 0.6];
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _z = new THREE.Vector3(0, 0, 0);
const _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3(), _e = new THREE.Euler();
let MAT = null;
const mat = () => MAT || (MAT = hintedMaterial());

// ---------------------------------------------------------------- the streetcar's model
// An original streetcar of the old kind: a long body with rounded-looking ends (stepped), a band of windows all round, a
// clerestory roof, the trolley pole, the trucks; its body takes the instance's colour (the paint mask), the rest is
// as drawn. Length 14.2 m along z, 2.2 m wide (narrow, so the traffic either side clears it), its foot at y 0.
export const CAR_LEN = 14.2;
function streetcarGeometry() {
    const P = [], L = CAR_LEN, W = 2.2;
    P.push(box(W, 1.25, L - 1.2, 0xffffff, 0, 0.95, 0, PAINT));
    for (const e of [-1, 1]) { P.push(box(W - 0.3, 1.25, 0.5, 0xffffff, 0, 0.95, e * (L / 2 - 0.35), PAINT)); P.push(box(W - 0.8, 1.25, 0.25, 0xffffff, 0, 0.95, e * (L / 2 - 0.05), PAINT)); }
    P.push(box(W - 0.04, 1.0, L - 1.3, 0x1e2a30, 0, 2.08, 0, GLASS));
    for (const e of [-1, 1]) P.push(box(W - 0.4, 1.0, 0.55, 0x1e2a30, 0, 2.08, e * (L / 2 - 0.4), GLASS));
    // the window posts (paint) on the sides
    for (let k = -6; k <= 6; k++) for (const s of [-1, 1]) P.push(box(0.06, 1.0, 0.16, 0xffffff, s * (W / 2 + 0.01), 2.08, k * 1.0, PAINT));
    P.push(box(W + 0.06, 0.12, L - 0.6, 0xe8dcc0, 0, 1.6, 0, DARK));
    P.push(box(W, 0.22, L - 0.8, 0xffffff, 0, 2.69, 0, PAINT));
    P.push(box(W - 0.6, 0.3, L - 3, 0x8a2a24, 0, 2.95, 0, DARK));
    P.push(box(W - 0.2, 0.08, L - 1.4, 0x3a3a3a, 0, 3.12, 0, DARK));
    // the trucks and the fenders, the headlamps, the number board, the trolley pole
    for (const e of [-1, 1]) { P.push(box(1.7, 0.55, 2.6, 0x1a1a1a, 0, 0.32, e * 4.4, METAL)); P.push(box(1.9, 0.12, 0.3, 0x1a1a1a, 0, 0.25, e * (L / 2 + 0.15), METAL)); }
    for (const e of [-1, 1]) { P.push(box(0.3, 0.3, 0.06, 0xfff2d0, 0, 1.25, e * (L / 2 + 0.06), LIT)); P.push(box(0.9, 0.25, 0.06, 0xfff8e0, 0, 2.75, e * (L / 2 - 0.12), WARM)); }
    for (let k = -5; k <= 5; k++) P.push(box(W - 0.2, 0.06, 0.5, 0xfff0c8, 0, 2.6, k * 1.1, WARM));
    P.push(box(0.08, 0.08, 5.2, 0x1a1a1a, 0, 3.95, -1.6, METAL, -0.32, 0, 0));
    const g = merge(P); for (const p of P) p.dispose();
    return g;
}

// ---------------------------------------------------------------- the lines
const VMAX = 9, ACC = 1.0, DWELL = 12, END = 28, GAP = 32;
class Line {
    constructor(key, line, stops, color, nCars) {
        this.key = key; this.line = measure(line); this.L = line.len; this.color = color;
        this.stops = (stops && stops.length ? stops.slice() : []).filter((s) => s > 30 && s < this.L - 30).sort((a, b) => a - b);
        if (!this.stops.length) for (let s = 420; s < this.L - 60; s += 420) this.stops.push(s);
        this.stops.push(this.L - 2);
        this.cars = [];
        for (let i = 0; i < nCars; i++) this.cars.push({ s: this.L * (i + 0.35) / nCars, v: 0, wait: 0, next: 0, home: false });
        for (const c of this.cars) c.next = this.nextStop(c.s);
        this.pt = { x: 0, z: 0, y: 0, dx: 0, dz: 1 };
        const a = line[0], b = line[line.length - 1];
        this.ends = [a.x, a.z, b.x, b.z];
    }
    nextStop(s) { for (let i = 0; i < this.stops.length; i++) if (this.stops[i] > s + 0.5) return i; return this.stops.length - 1; }
    // one step of every car on the line (cam: the camera, for the turn at the end of the line)
    step(dt, cam) {
        const C = this.cars, n = C.length;
        for (let i = 0; i < n; i++) {
            const c = C[i];
            if (c.wait > 0) { c.wait -= dt; c.v = 0; if (c.wait > 0) continue; }
            // at the end of the line: back to the start while nobody is near to see it, and the start is free
            if (c.s >= this.L - 2.5) {
                const e = this.ends, far = Math.hypot(cam.x - e[0], cam.z - e[1]) > 320 && Math.hypot(cam.x - e[2], cam.z - e[3]) > 320;
                let free = true; for (let j = 0; j < n; j++) if (j !== i && C[j].s < GAP + CAR_LEN) free = false;
                if (far && free) { c.s = 0; c.v = 0; c.next = this.nextStop(0); c.wait = END * 0.5; }
                else c.wait = 2;
                continue;
            }
            // the speed: no faster than lets it stop at the next stop, nor closer than GAP to the car ahead
            let ahead = Infinity;
            for (let j = 0; j < n; j++) { if (j === i) continue; const d = C[j].s - c.s; if (d > 0 && d < ahead) ahead = d; }
            const toStop = this.stops[c.next] - c.s;
            const room = Math.min(toStop, ahead - CAR_LEN - GAP * 0.5);
            const vCap = room <= 0 ? 0 : Math.sqrt(2 * ACC * room);
            c.v = Math.max(0, Math.min(VMAX, c.v + ACC * dt, vCap));
            c.s = Math.min(this.L - 2, c.s + c.v * dt);
            if (this.stops[c.next] - c.s < 0.6 && c.v < 0.8) {
                // (at a stop: a short wait; at the last one, the end of the line: a long one, then the turn above)
                const last = c.next === this.stops.length - 1;
                c.wait = last ? END : DWELL; c.v = 0;
                if (last) c.s = this.L - 2; else c.next++;
            }
        }
    }
}

class Streetcars {
    constructor(game) {
        this.game = game;
        const plan = game.world.plan, defs = (CITY_DEF.landmarks || []).filter((l) => l.build === 'streetcar');
        this.lines = [];
        for (const d of defs) {
            const key = d.line || d.id;
            let line = NOLA_SITES.lines[key];
            if (!line) { const [x, z] = toGame(d.lat, d.lon); line = chainOf(plan, d.road, d.reach ? { x, z } : null, d.reach || 0); }
            if (!line || line.length < 2) continue;
            measure(line);
            const color = key === 'riverfront' ? 0xb02a24 : 0x2e7a3a, n = Math.max(2, Math.min(12, Math.round(line.len / 850)));
            this.lines.push(new Line(key, line, NOLA_SITES.stops[key], color, n));
        }
        let total = 0; for (const l of this.lines) total += l.cars.length;
        this.total = total;
        if (!total) return;
        this.mesh = new THREE.InstancedMesh(streetcarGeometry(), mat(), total);
        this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
        this.mesh.name = 'neworleans: streetcars';
        const col = new THREE.Color();
        let k = 0; for (const l of this.lines) for (let i = 0; i < l.cars.length; i++) this.mesh.setColorAt(k++, col.setHex(l.color));
        if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
        (game.scene || game.world.scene).add(this.mesh);
        this.place();
    }
    place() {
        const cam = this.game.camera ? this.game.camera.position : _z;
        let k = 0;
        for (const l of this.lines) for (const c of l.cars) {
            const p = along(l.line, c.s, l.pt);
            if (Math.abs(p.x - cam.x) > 1200 || Math.abs(p.z - cam.z) > 1200) { _m.makeScale(0, 0, 0); this.mesh.setMatrixAt(k++, _m); continue; }
            const ground = this.game.world.groundAt ? this.game.world.groundAt(p.x, p.z, p.y + 1) : p.y;
            _p.set(p.x, (Number.isFinite(ground) ? ground : p.y) + 0.04, p.z);
            _q.setFromAxisAngle(_up, Math.atan2(p.dx, p.dz));
            this.mesh.setMatrixAt(k++, _m.compose(_p, _q, _s));
        }
        this.mesh.instanceMatrix.needsUpdate = true;
    }
    update(dt) {
        if (!this.total) return;
        dt = Math.min(dt, 0.1);
        const cam = this.game.camera ? this.game.camera.position : _z;
        for (const l of this.lines) l.step(dt, cam);
        this.place();
    }
    // the cars on the map (for the tests and the map screen): [{ line, x, z }]
    where(out = []) { for (const l of this.lines) for (const c of l.cars) { const p = along(l.line, c.s, l.pt); out.push({ line: l.key, x: p.x, z: p.z, s: c.s, v: c.v }); } return out; }
}

// ---------------------------------------------------------------- the bridge's trusses
// The bridge road as points every few metres with the deck's own height (the plan's eased height along each piece)
function deckLine(plan, line) {
    const out = [];
    for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i], e = b.e, L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(L / 6));
        for (let k = i === 1 ? 0 : 1; k <= n; k++) {
            const t = k / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
            const y = e ? plan.edgeHeight(e, e.a === a.id ? t : 1 - t) : a.y + (b.y - a.y) * t;
            out.push({ x, z, y });
        }
    }
    return measure(out);
}
const STEEL = 0x5e6e70, STEEL_D = 0x4a5658;
// one straight member from p to q (square section t), as a box turned onto the line between them
function member(P, p, q, t, color, m = METAL) {
    _d.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    const L = _d.length(); if (L < 0.05) return;
    _d.multiplyScalar(1 / L);
    _q.setFromUnitVectors(_up, _d); _e.setFromQuaternion(_q, 'XYZ');
    P.push(box(t, L, t, color, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, m, _e.x, _e.y, _e.z));
}
export function spanGeometry(plan, line) {
    const D = deckLine(plan, line), n = D.length;
    // the stretch over the water (and 24 m of each bank), and the truss's height along it: tall over the main piers at
    // three tenths and seven tenths of the way, low at the middle (where the two arms meet) and at the ends
    let i0 = -1, i1 = -1;
    for (let i = 0; i < n; i++) if (plan.heightAt(D[i].x, D[i].z) < -0.5) { if (i0 < 0) i0 = i; i1 = i; }
    if (i0 < 0) return null;
    const s0 = Math.max(0, D.s[i0] - 24), s1 = Math.min(D.len, D.s[i1] + 24), span = s1 - s0;
    const PROF = [[0, 7.5], [0.3, 34], [0.5, 14], [0.7, 34], [1, 7.5]];
    const hAt = (u) => { for (let k = 1; k < PROF.length; k++) if (u <= PROF[k][0]) { const [a, ha] = PROF[k - 1], [b, hb] = PROF[k]; return ha + (hb - ha) * (u - a) / (b - a); } return 7.5; };
    const PANEL = 12, np = Math.max(4, Math.round(span / PANEL)), HALF = 10.4;
    const pt = { x: 0, z: 0, y: 0, dx: 0, dz: 1 };
    const nodes = [];      // per panel point: [bottom left, top left, bottom right, top right]
    for (let k = 0; k <= np; k++) {
        const s = s0 + span * k / np, p = along(D, s, pt), h = hAt(k / np), nx = -p.dz, nz = p.dx, yb = p.y + 0.9;
        nodes.push([[p.x + nx * HALF, yb, p.z + nz * HALF], [p.x + nx * HALF, yb + h, p.z + nz * HALF], [p.x - nx * HALF, yb, p.z - nz * HALF], [p.x - nx * HALF, yb + h, p.z - nz * HALF]]);
    }
    const P = [], lamps = [];
    for (let k = 0; k <= np; k++) {
        const N = nodes[k], u = k / np, main = Math.abs(u - 0.3) < 0.5 / np + 1e-6 || Math.abs(u - 0.7) < 0.5 / np + 1e-6;
        for (const side of [0, 2]) {
            member(P, N[side], N[side + 1], main ? 1.6 : 0.55, main ? STEEL_D : STEEL);
            if (k < np) {
                const M = nodes[k + 1];
                member(P, N[side], M[side], 0.8, STEEL);                     // the bottom chord
                member(P, N[side + 1], M[side + 1], 0.8, STEEL);             // the top chord
                // the diagonals: leaning towards the nearest main pier, as a cantilever's do
                const toward = (u + 0.5 / np) < 0.5 ? (u + 0.5 / np < 0.3 ? 1 : 0) : (u + 0.5 / np < 0.7 ? 1 : 0);
                if (toward) member(P, N[side], M[side + 1], 0.4, STEEL); else member(P, N[side + 1], M[side], 0.4, STEEL);
                // a string of lamps along the top chord
                if (k % 1 === 0) lamps.push(box(0.35, 0.35, 0.35, 0xfff0c0, (N[side + 1][0] + M[side + 1][0]) / 2, (N[side + 1][1] + M[side + 1][1]) / 2 + 0.6, (N[side + 1][2] + M[side + 1][2]) / 2, LIT));
            }
        }
        // the cross beams over the deck at the top (high enough everywhere for a truck), and an X of bracing where it is tall
        member(P, N[1], N[3], 0.5, STEEL);
        if (k < np && N[1][1] - N[0][1] > 14) { const M = nodes[k + 1]; member(P, N[1], M[3], 0.3, STEEL); member(P, N[3], M[1], 0.3, STEEL); }
        // the main piers' towers go down to the water
        if (main) for (const side of [0, 2]) member(P, [N[side][0], -2, N[side][2]], N[side], 2.2, 0x8a8a84, DARK);
    }
    const g = merge([...P, ...lamps]); for (const p of P) p.dispose(); for (const p of lamps) p.dispose();
    return g;
}
class Span {
    constructor(game) {
        const d = (CITY_DEF.landmarks || []).find((l) => l.build === 'span');
        const line = NOLA_SITES.lines.span || (d ? chainOf(game.world.plan, d.road || 'Crescent Span') : null);
        this.mesh = null;
        if (!line) return;
        const g = spanGeometry(game.world.plan, line);
        if (!g) return;
        this.mesh = new THREE.Mesh(g, mat());
        this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.name = 'neworleans: Crescent Span';
        (game.scene || game.world.scene).add(this.mesh);
    }
}

export default {
    install(game) {
        if (!HERE) return null;
        let cars = null, span = null;
        try { cars = new Streetcars(game); } catch (e) { console.warn('New Orleans streetcars:', e && e.message); }
        try { span = new Span(game); } catch (e) { console.warn('New Orleans bridge:', e && e.message); }
        game.neworleans = { cars, span };
        return {
            perfName: 'neworleans',
            update(dt) {
                if (MAT && game.world && game.world.sky) MAT.userData.uNight.value = game.world.sky.dusk || 0;
                if (cars) cars.update(dt);
            },
        };
    },
};
