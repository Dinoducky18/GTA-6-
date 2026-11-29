// Glass that breaks: car windows, shop fronts, building windows and bus shelters.
//
// A bullet leaves a crack star where it went in; more hits, a crash or a blow break the
// pane. What happens then depends on the glass:
//   tempered  (car side and rear windows, bus shelters): the whole pane goes at once into
//             thousands of small cubes; most fall where the push sends them (onto the seat
//             for a blow from outside, onto the road for a crash), a few stay in the frame;
//   laminated (car windscreens): it does not fall out. Each hit adds a star, enough of them
//             craze the whole screen and then it sags into the car, held by its plastic
//             layer; only a lot more tears it out;
//   plate     (shop windows, building windows): big sharp shards that fall, bounce and
//             scatter on the pavement, with jagged pieces left round the frame and a dark
//             hole where the pane was.
// A pane that has gone is a hole: bullets fly through a car's broken window (weapons.cast)
// and the car theft's "smash the window" reaches through it.
//
// The interface (game.glass):
//   glass.registerPane({ id, x, y, z, nx, nz, w, h, kind, owner, onBreak })  a pane of a
//       building (centre, outward normal across the ground, width and height in metres,
//       kind 'plate' | 'tempered' | 'laminated'); returns the pane, the same one for the same id
//   glass.paneAt(x, y, z, nx, nz)      the window of a building's wall at a point, registered
//                                      on first use, or null where the wall has no glass
//   glass.hit(pane, point, dir, power) a bullet: a star, and the pane breaks on the second
//   glass.shatter(pane, point, impulse) the pane breaks (impulse: a THREE.Vector3, m/s, the
//                                      way the pieces are thrown); calls pane.onBreak(pane)
//   glass.isBroken(pane), glass.panes  every registered pane (a Map by id)
//   glass.carPane(car, name)           the pane object for a car's window ('ws' windscreen,
//                                      'rw' rear window, doorFL ... side glass, qL qR, roof, sun)
//   glass.carBullet(car, localPoint, localDir)  a bullet in a car's glass (weapons.js calls it)
//   glass.carOpen(car, name)           true when that window is a hole (broken out)
// Everything is pooled and made when the game starts (two instanced meshes of pieces, one
// of stars and one of holes, one canvas texture): nothing is compiled or built in play.

import * as THREE from 'three';
import { FAC, FAC_INFO } from '../world/styles.js';
import { PROP } from '../world/lots.js';
import { shelterBareGeometry } from '../world/props.js';
import { box, merge } from '../core/geom.js';
import { crackPane } from '../vehicles/carparts.js';

const SHARDS = 360, CUBES = 1100, STARS = 96, HOLES = 64, SHELTERS = 24;
const STRIDE = 16;          // x y z  vx vy vz  qx qy qz qw  wx wy wz  life  sx sy
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _z = new THREE.Vector3(0, 0, 1);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const frac = (v) => v - Math.floor(v);
const rnd = Math.random;

// the kind of each car window
export function carGlassKind(name) { return name === 'ws' ? 'laminated' : 'tempered'; }

// A crack star: radial cracks from the hole, broken rings between them, a white bruise in the middle.
function starTexture() {
    const S = 256, c = document.createElement('canvas');
    c.width = c.height = S;
    const x = c.getContext('2d');
    x.clearRect(0, 0, S, S);
    const cx = S / 2, R = S * 0.48;
    let seed = 7;
    const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const g = x.createRadialGradient(cx, cx, 0, cx, cx, S * 0.07);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(235,242,248,0.85)'); g.addColorStop(1, 'rgba(220,230,240,0)');
    x.fillStyle = g; x.beginPath(); x.arc(cx, cx, S * 0.07, 0, Math.PI * 2); x.fill();
    x.strokeStyle = 'rgba(240,246,252,0.95)'; x.lineCap = 'round';
    const rays = 13, ang = [];
    for (let i = 0; i < rays; i++) {
        let a = (i + r() * 0.6) / rays * Math.PI * 2, rr = S * 0.03;
        ang.push(a);
        x.lineWidth = 1.6 + r() * 1.2;
        x.beginPath(); x.moveTo(cx + Math.cos(a) * rr, cx + Math.sin(a) * rr);
        const len = R * (0.55 + r() * 0.45);
        while (rr < len) { rr += 6 + r() * 12; a += (r() - 0.5) * 0.18; x.lineTo(cx + Math.cos(a) * rr, cx + Math.sin(a) * rr); }
        x.stroke();
    }
    // rings: short chords between neighbouring rays
    for (const ring of [0.16, 0.27, 0.4, 0.55]) {
        for (let i = 0; i < rays; i++) {
            if (r() < 0.35) continue;
            const a0 = ang[i], a1 = ang[(i + 1) % rays] + (i === rays - 1 ? Math.PI * 2 : 0), rr = R * ring * (0.9 + r() * 0.2);
            x.lineWidth = 0.8 + r() * 0.8;
            x.beginPath(); x.moveTo(cx + Math.cos(a0) * rr, cx + Math.sin(a0) * rr);
            x.quadraticCurveTo(cx + Math.cos((a0 + a1) / 2) * rr * 0.93, cx + Math.sin((a0 + a1) / 2) * rr * 0.93, cx + Math.cos(a1) * rr, cx + Math.sin(a1) * rr);
            x.stroke();
        }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

// A splinter: a thin sliver of a triangle with a little thickness (it catches the light on its edge).
function shardGeometry() {
    const t = 0.006;
    const p = [[-0.5, -0.33], [0.5, -0.2], [0.05, 0.55]];
    const pos = [], nor = [];
    const tri = (a, b, c, n) => { pos.push(...a, ...b, ...c); nor.push(...n, ...n, ...n); };
    const top = p.map(([x, y]) => [x, y, t]), bot = p.map(([x, y]) => [x, y, -t]);
    tri(top[0], top[1], top[2], [0, 0, 1]); tri(bot[0], bot[2], bot[1], [0, 0, -1]);
    for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3, ex = p[j][0] - p[i][0], ey = p[j][1] - p[i][1], l = Math.hypot(ex, ey), n = [ey / l, -ex / l, 0];
        tri(top[i], bot[i], top[j], n); tri(top[j], bot[i], bot[j], n);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return g;
}

// A pool of pieces of glass that fly, bounce and lie (one instanced mesh).
// A piece may belong to a car (then x, y, z are in the car's frame and it lies on `floor`,
// the car's seat or sill, and goes when the car is repaired or gone).
class Pieces {
    constructor(scene, geo, mat, cap, name) {
        this.cap = cap;
        this.mesh = new THREE.InstancedMesh(geo, mat, cap);
        this.mesh.name = name;
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.mesh.frustumCulled = false;
        this.mesh.castShadow = false; this.mesh.receiveShadow = false;
        this.mesh.renderOrder = 4;
        this.mesh.count = 1;            // (one empty instance, drawn from the first frame on, so the program is ready before a pane breaks)
        scene.add(this.mesh);
        this.s = new Float32Array(cap * STRIDE);
        this.floor = new Float32Array(cap);
        this.state = new Uint8Array(cap);          // 0 free, 1 flying, 2 lying, 3 stuck in a frame
        this.car = new Array(cap).fill(null);
        this.tag = new Array(cap).fill(null);      // the pane a stuck piece is in
        this.next = 0; this.top = 0; this.live = 0;
        for (let i = 0; i < cap; i++) this.mesh.setMatrixAt(i, ZERO);
    }
    // a new piece (the oldest goes if all are in use); returns its index
    take() {
        let i = this.next;
        for (let k = 0; k < this.cap; k++) { const j = (this.next + k) % this.cap; if (this.state[j] === 0) { i = j; break; } }
        this.next = (i + 1) % this.cap;
        if (this.state[i] === 0) this.live++;
        if (i + 1 > this.top) this.top = i + 1;
        return i;
    }
    free(i) { if (this.state[i]) this.live--; this.state[i] = 0; this.car[i] = null; this.tag[i] = null; this.mesh.setMatrixAt(i, ZERO); this.dirty = true; }
    spawn(car, x, y, z, vx, vy, vz, sx, sy, life, floor, state = 1, tag = null) {
        const i = this.take(), o = i * STRIDE, s = this.s;
        s[o] = x; s[o + 1] = y; s[o + 2] = z; s[o + 3] = vx; s[o + 4] = vy; s[o + 5] = vz;
        _q.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
        s[o + 6] = _q.x; s[o + 7] = _q.y; s[o + 8] = _q.z; s[o + 9] = _q.w;
        const spin = state === 3 ? 0 : 14;
        s[o + 10] = (rnd() - 0.5) * spin; s[o + 11] = (rnd() - 0.5) * spin; s[o + 12] = (rnd() - 0.5) * spin;
        s[o + 13] = life; s[o + 14] = sx; s[o + 15] = sy;
        this.floor[i] = floor; this.state[i] = state; this.car[i] = car; this.tag[i] = tag;
        return i;
    }
    // orientation of piece i given outright (a stuck piece lies in its pane)
    orient(i, q) { const o = i * STRIDE, s = this.s; s[o + 6] = q.x; s[o + 7] = q.y; s[o + 8] = q.z; s[o + 9] = q.w; }

    update(dt, world, cubes, glass) {
        if (!this.live) {
            if (this.dirty) { this.mesh.instanceMatrix.needsUpdate = true; this.dirty = false; }
            this.mesh.count = 1;
            this.mesh.visible = (this.idle = (this.idle || 0) + 1) < 120;     // (drawn empty for the first frames, then hidden while there is nothing)
            return;
        }
        this.mesh.visible = true;
        const s = this.s;
        let top = 0;
        for (let i = 0; i < this.top; i++) {
            const st = this.state[i];
            if (!st) continue;
            const o = i * STRIDE, car = this.car[i];
            if (car) {
                // a piece on or in a car: gone with the car, or when its pane is whole again (a repair)
                if (!glass.alive.has(car) || (this.tag[i] && !(car.paneState && car.paneState[this.tag[i]] >= 2))) { this.free(i); continue; }
            }
            if (st !== 3) {
                s[o + 13] -= dt;
                if (s[o + 13] <= 0) { this.free(i); continue; }
            }
            if (st === 1) {
                s[o + 4] -= 9.81 * dt;
                s[o] += s[o + 3] * dt; s[o + 1] += s[o + 4] * dt; s[o + 2] += s[o + 5] * dt;
                const wx = s[o + 10], wy = s[o + 11], wz = s[o + 12], w = Math.hypot(wx, wy, wz);
                if (w > 1e-4) {
                    _q.set(s[o + 6], s[o + 7], s[o + 8], s[o + 9]);
                    _q.premultiply(_q2.setFromAxisAngle(_v.set(wx / w, wy / w, wz / w), w * dt));
                    s[o + 6] = _q.x; s[o + 7] = _q.y; s[o + 8] = _q.z; s[o + 9] = _q.w;
                }
                const fl = car ? this.floor[i] : this.floor[i];
                if (s[o + 1] < fl) {
                    s[o + 1] = fl;
                    const vy = -s[o + 4];
                    if (vy > (cubes ? 0.9 : 1.3)) {
                        // a bounce: cubes skitter on, shards tumble and lose most of it
                        s[o + 4] = vy * (cubes ? 0.32 : 0.22);
                        const k = cubes ? 0.6 : 0.45;
                        s[o + 3] = s[o + 3] * k + (rnd() - 0.5) * vy * (cubes ? 0.5 : 0.25); s[o + 5] = s[o + 5] * k + (rnd() - 0.5) * vy * (cubes ? 0.5 : 0.25);
                        s[o + 10] *= 0.5; s[o + 11] *= 0.5; s[o + 12] *= 0.5;
                        if (!car && glass.landed < 6 && rnd() < 0.08) glass.landed++;       // (a tinkle or two for the sound)
                    } else {
                        // it lies: flat on the ground, turned any way
                        s[o + 3] = s[o + 4] = s[o + 5] = 0; s[o + 10] = s[o + 11] = s[o + 12] = 0;
                        if (!cubes) { _q.setFromAxisAngle(_v.set(1, 0, 0), -Math.PI / 2).multiply(_q2.setFromAxisAngle(_z, rnd() * 6.283)); s[o + 6] = _q.x; s[o + 7] = _q.y; s[o + 8] = _q.z; s[o + 9] = _q.w; }
                        this.state[i] = 2;
                    }
                }
            }
            // the matrix: lying pieces in the world are written once more and then left alone
            if (st === 2 && !car && this.state[i] === 2 && s[o + 13] > 1.0 && s[o + 3] === 0 && this.written && this.written[i]) { top = i + 1; continue; }
            const fade = st === 3 ? 1 : Math.min(1, s[o + 13] * 1.5);
            _v.set(s[o], s[o + 1], s[o + 2]); _q.set(s[o + 6], s[o + 7], s[o + 8], s[o + 9]);
            const sx = s[o + 14] * fade, sy = s[o + 15] * fade;
            _m.compose(_v, _q, _s.set(sx, sy, cubes ? sx : 1));
            if (car) { if (!glass.moved.has(car)) { glass.moved.add(car); car.group.updateMatrixWorld(); } _m.premultiply(car.group.matrixWorld); }
            this.mesh.setMatrixAt(i, _m);
            if (!this.written) this.written = new Uint8Array(this.cap);
            this.written[i] = this.state[i] === 2 && !car ? 1 : 0;
            top = i + 1;
        }
        this.top = top;
        this.mesh.count = top;
        this.mesh.instanceMatrix.needsUpdate = true;
        this.dirty = false;
        void world;
    }
}

export class Glass {
    constructor(game) {
        this.game = game;
        this.world = game.world;
        const scene = game.scene;
        this.panes = new Map();
        this.landed = 0;
        this.time = 0;
        // materials (made once; the warm-up at start compiles them with the rest of the scene)
        const glassMat = new THREE.MeshStandardMaterial({ color: 0xc9dfe4, roughness: 0.06, metalness: 0.25, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false });
        const cubeMat = new THREE.MeshStandardMaterial({ color: 0xb6d4cf, roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.85 });
        this.shards = new Pieces(scene, shardGeometry(), glassMat, SHARDS, 'glass shards');
        this.cubes = new Pieces(scene, new THREE.BoxGeometry(1, 1, 1), cubeMat, CUBES, 'glass cubes');
        // crack stars: quads with the star texture, on a car (in its frame) or on a wall
        const starMat = new THREE.MeshBasicMaterial({ map: starTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide, toneMapped: false, opacity: 0.9 });
        this.stars = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), starMat, STARS);
        this.stars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.stars.frustumCulled = false; this.stars.renderOrder = 6; this.stars.count = 1;
        scene.add(this.stars);
        this.star = [];
        for (let i = 0; i < STARS; i++) { this.stars.setMatrixAt(i, ZERO); this.star.push({ on: false, car: null, pane: null, M: new THREE.Matrix4() }); }
        this.starNext = 0;
        // holes: where a building's pane was, the dark room behind it
        const holeMat = new THREE.MeshBasicMaterial({ color: 0x07090c, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
        this.holes = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), holeMat, HOLES);
        this.holes.frustumCulled = false; this.holes.count = 1;
        for (let i = 0; i < HOLES; i++) this.holes.setMatrixAt(i, ZERO);
        scene.add(this.holes);
        this.holeNext = 0;
        // bus shelters whose glass has gone: the shelter drawn again without it
        const city = this.world.city;
        this.shelterMat = city && city.propMat;
        this.shelter = null;
        if (this.shelterMat) {
            const MET = [0, 0.45, 0.8, 0], PAINTED = [0, 0.5, 0.3, 0];
            const p = [box(3.4, 0.08, 1.4, 0x2a3c55, 0, 2.5, 0, MET)];
            for (const sx of [-1.6, 1.6]) p.push(box(0.08, 2.5, 0.08, 0x3a3d40, sx, 1.25, -0.6, MET));
            p.push(box(1.1, 1.8, 0.1, 0xf0f0f0, 1.1, 1.3, -0.62, [0, 0.4, 0, 0.6]));
            p.push(box(2.0, 0.06, 0.4, 0x6a6e72, -0.4, 0.5, -0.4, MET));
            p.push(box(0.6, 0.06, 0.06, 0xffc837, -1.5, 2.6, 0.7, PAINTED));
            p.push(box(3.2, 0.06, 0.05, 0x3a3d40, 0, 0.42, -0.65, MET));         // the bottom rail the glass stood in
            this.shelter = new THREE.InstancedMesh(shelterBareGeometry() || merge(p), this.shelterMat, SHELTERS);     // (the Blender model without its glass, world/worldmodels.js)
            this.shelter.castShadow = true; this.shelter.receiveShadow = true; this.shelter.frustumCulled = false; this.shelter.count = 1;
            for (let i = 0; i < SHELTERS; i++) this.shelter.setMatrixAt(i, ZERO);
            scene.add(this.shelter);
        }
        this.shelters = [];
        this.carState = new WeakMap();      // car -> { name: { hits } }
    }

    // ------------------------------------------------------------------ panes of buildings
    registerPane(d) {
        const id = d.id !== undefined ? d.id : `${d.x.toFixed(1)},${d.y.toFixed(1)},${d.z.toFixed(1)}`;
        let p = this.panes.get(id);
        if (p) return p;
        const l = Math.hypot(d.nx || 0, d.nz || 0) || 1;
        p = {
            id, kind: d.kind || 'plate', c: new THREE.Vector3(d.x, d.y, d.z), n: new THREE.Vector3((d.nx || 0) / l, 0, (d.nz || 1) / l),
            w: d.w || 1.2, h: d.h || 1.4, state: 0, hits: 0, owner: d.owner || null, onBreak: d.onBreak || null, hole: -1, prop: d.prop || null, bare: !!d.bare,
        };
        // across the pane, to its right as seen from outside
        p.u = new THREE.Vector3(p.n.z, 0, -p.n.x).multiplyScalar(-1);
        this.panes.set(id, p);
        if (this.panes.size > 4000) { for (const [k, q] of this.panes) { if (q.state === 0) { this.panes.delete(k); break; } } }
        return p;
    }
    isBroken(p) { return !!p && p.state >= 2; }

    // The window of a building's wall at a point (the facade's bays decide where the panes
    // are, as for the bullets' surfaces), or null. nx, nz: the wall's outward normal.
    paneAt(x, y, z, nx, nz) {
        const surf = this.game.weapons && this.game.weapons.surf;
        const b = surf ? surf.boxAt(x, y, z) : null;
        if (!b) return null;
        const alongX = Math.abs(nx) < Math.abs(nz);           // the wall runs along x
        const up = y - (b.y0 + b.bury);
        const face = alongX ? (nz > 0 ? 'n' : 's') : (nx > 0 ? 'e' : 'w');
        const wx = alongX ? b.x + nz * 0 : b.x + Math.sign(nx) * b.w / 2, wz = alongX ? b.z + Math.sign(nz) * b.d / 2 : b.z;
        const span = alongX ? b.w : b.d, along = alongX ? x - (b.x - b.w / 2) : z - (b.z - b.d / 2);
        const at = (a) => (alongX ? { x: b.x - b.w / 2 + a, z: wz } : { x: wx, z: b.z - b.d / 2 + a });
        const base = b.y0 + b.bury;
        if (b.style >= FAC.SHOP0 && b.style <= FAC.SHOP3) {
            // a shop front: panes of about 2.4 m between mullions, from 0.7 to 3.1 m up
            if (up < 0.7 || up > 3.1) return null;
            const n = Math.max(1, Math.round(span / 2.4)), pw = span / n, k = Math.min(n - 1, Math.floor(along / pw));
            const c = at((k + 0.5) * pw);
            return this.registerPane({ id: `b${b.id}${face}s${k}`, x: c.x + nx * 0.02, y: base + 1.9, z: c.z + nz * 0.02, nx, nz, w: pw - 0.16, h: 2.3, kind: 'plate', owner: b });
        }
        const info = FAC_INFO[b.style];
        if (!info) return null;
        const curtain = info.glass >= 0.75;
        const bayW = info.bayW, flH = info.floorH;
        const k = Math.floor(along / bayW), f = Math.floor(up / flH);
        const u = frac(along / bayW), v = frac(up / flH);
        if (curtain) {
            if (up < 0.5) return null;
            const c = at((k + 0.5) * bayW);
            return this.registerPane({ id: `b${b.id}${face}c${k}:${f}`, x: c.x + nx * 0.02, y: base + (f + 0.5) * flH, z: c.z + nz * 0.02, nx, nz, w: bayW - 0.08, h: flH - 0.1, kind: 'plate', owner: b });
        }
        if (info.glass < 0.25 || !(u > 0.24 && u < 0.76 && v > 0.34 && v < 0.8)) return null;
        const c = at((k + 0.5) * bayW);
        return this.registerPane({ id: `b${b.id}${face}w${k}:${f}`, x: c.x + nx * 0.02, y: base + (f + 0.57) * flH, z: c.z + nz * 0.02, nx, nz, w: bayW * 0.52, h: flH * 0.46, kind: 'plate', owner: b });
    }

    // The glass back of a bus shelter (a prop), registered on first use; null if the point is not on it.
    shelterPane(col, x, y, z) {
        const p = col && col.prop;
        if (!p || p.type !== PROP.BUSSTOP || p.broken) return null;
        const c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0), py = p.y !== undefined ? p.y : this.world.groundAt(p.x, p.z);
        // the panel: 3.2 by 2.0 m, 0.65 m behind the post line, 0.4 to 2.4 m up; local +z faces the road
        const lx = (x - p.x) * c - (z - p.z) * s, lz = (x - p.x) * s + (z - p.z) * c, ly = y - py;
        if (Math.abs(lx) > 1.7 || ly < 0.35 || ly > 2.45 || Math.abs(lz + 0.65) > 0.5) return null;
        const cx = p.x + -0.65 * s, cz = p.z + -0.65 * c;
        return this.registerPane({ id: `stop${p.x.toFixed(1)},${p.z.toFixed(1)}`, x: cx, y: py + 1.4, z: cz, nx: s, nz: c, w: 3.2, h: 2.0, kind: 'tempered', prop: p });
    }

    // ------------------------------------------------------------------ hits and breaking
    // A bullet: a star where it went in; the pane goes on the second hit (or at once with power above 1).
    hit(p, point, dir, power = 0.5) {
        if (!p || p.state >= 2) return false;
        p.hits++;
        this.addStar(null, point, p.n, p.kind === 'plate' ? 0.22 : 0.16, null);
        const a = this.game.audio;
        if (a && a.glassCrack) a.glassCrack(this.near(point));
        if (p.hits >= 2 || power > 1) { this.shatter(p, point, _v3.copy(dir).multiplyScalar(2.5)); return true; }
        if (p.hits === 1 && p.state === 0) p.state = 1;
        return false;
    }

    // The pane breaks. impulse: m/s, the way the pieces are sent (into the building for a shot or a blow from outside).
    shatter(p, point, impulse) {
        if (!p || p.state >= 2) return false;
        p.state = 2;
        const pt = point || p.c, imp = impulse || _v.set(0, 0, 0);
        const near = this.near(pt), area = p.w * p.h;
        const temp = p.kind === 'tempered';
        if (near > 0) {
            // pieces from all over the pane, thrown with the push, falling outwards on the near side
            const n = Math.min(temp ? 150 : 46, Math.round(area * (temp ? 60 : 9)) + 8);
            const gy = this.world.groundAt(p.c.x + p.n.x * 0.8, p.c.z + p.n.z * 0.8, p.c.y) + 0.01;
            for (let i = 0; i < n; i++) {
                const a = (rnd() - 0.5) * p.w, b = (rnd() - 0.5) * p.h;
                const x = p.c.x + p.u.x * a, y = p.c.y + b, z = p.c.z + p.u.z * a;
                // nearer the point of impact: thrown harder
                const d = Math.hypot(x - pt.x, y - pt.y, z - pt.z), k = Math.max(0.2, 1 - d / Math.max(p.w, p.h));
                const out = rnd() < (imp.dot(p.n) > 0 ? 0.8 : 0.35) ? 1 : -1;        // most pieces fall on the side away from the blow
                const vx = imp.x * k * 0.6 + p.n.x * out * (0.4 + rnd() * 1.4) + (rnd() - 0.5) * 0.8;
                const vz = imp.z * k * 0.6 + p.n.z * out * (0.4 + rnd() * 1.4) + (rnd() - 0.5) * 0.8;
                const vy = imp.y * k * 0.6 + rnd() * 0.8;
                const floor = out > 0 ? gy : this.world.groundAt(x - p.n.x * 0.6, z - p.n.z * 0.6, y) + 0.01;
                if (temp) {
                    const sz = 0.012 + rnd() * 0.012;
                    this.cubes.spawn(null, x, y, z, vx, vy, vz, sz, sz, 18 + rnd() * 10, floor);
                } else {
                    const sz = 0.08 + rnd() * rnd() * 0.42;
                    this.shards.spawn(null, x, y, z, vx, vy, vz, sz * (0.6 + rnd() * 0.8), sz * (0.8 + rnd() * 0.9), 22 + rnd() * 12, floor);
                }
            }
            // jagged pieces left round the frame
            if (!temp && !p.bare) {
                const m = Math.min(14, 6 + Math.round((p.w + p.h) * 2));
                _q.setFromUnitVectors(_z, p.n);
                for (let i = 0; i < m; i++) {
                    const side = i % 4, t = rnd() - 0.5;
                    const a = side < 2 ? t * p.w : (side === 2 ? -0.5 : 0.5) * p.w * 0.97;
                    const b = side >= 2 ? t * p.h : (side === 0 ? -0.5 : 0.5) * p.h * 0.97;
                    const j = this.shards.spawn(null, p.c.x + p.u.x * a - p.n.x * 0.01, p.c.y + b, p.c.z + p.u.z * a - p.n.z * 0.01, 0, 0, 0, 0.1 + rnd() * 0.22, 0.12 + rnd() * 0.25, 1e9, -1e9, 3, p.id);
                    // pointing into the opening from its edge
                    const ang = side === 0 ? 0 : side === 1 ? Math.PI : side === 2 ? -Math.PI / 2 : Math.PI / 2;
                    this.shards.orient(j, _q2.copy(_q).multiply(new THREE.Quaternion().setFromAxisAngle(_z, ang + (rnd() - 0.5) * 0.7)));
                    p.stuck = (p.stuck || 0) + 1;
                }
            }
        }
        // the hole: the dark room behind a building's pane (a shelter's back is open instead)
        if (p.prop) this.dropShelterGlass(p);
        else if (!p.bare) {
            const i = this.holeNext; this.holeNext = (this.holeNext + 1) % HOLES;
            for (const q of this.panes.values()) if (q.hole === i) q.hole = -1;
            p.hole = i;
            _q.setFromUnitVectors(_z, p.n);
            _m.compose(_v2.copy(p.c).addScaledVector(p.n, 0.005), _q, _s.set(p.w, p.h, 1));
            this.holes.setMatrixAt(i, _m);
            this.holes.count = Math.max(this.holes.count, i + 1);
            this.holes.instanceMatrix.needsUpdate = true;
        }
        // stars on it go with the glass
        for (const s of this.star) if (s.on && !s.car && s.pane === null && s.at && s.at.distanceToSquared(p.c) < (p.w * p.w + p.h * p.h) * 0.3) this.dropStar(s);
        const a = this.game.audio;
        // (one sound for a burst of panes going together: a blast breaks a whole front at once)
        if (a && a.shatter && this.time - (this.heard || -1) > 0.06) { this.heard = this.time; a.shatter(p.kind, Math.min(1, area / 3 + 0.4), near); }
        if (p.onBreak) p.onBreak(p);
        if (this.onBreak) this.onBreak(p);
        return true;
    }

    dropShelterGlass(p) {
        const prop = p.prop;
        if (!this.shelter || !prop || !prop.field) return;
        prop.field.hide(prop.index);
        prop.glassGone = true;
        const i = this.shelters.length < SHELTERS ? this.shelters.length : 0;
        if (this.shelters[i]) { const old = this.shelters[i]; if (old.field && !old.broken) old.field.show(old.index); old.glassGone = false; }
        this.shelters[i] = prop;
        const py = prop.y !== undefined ? prop.y : this.world.groundAt(prop.x, prop.z);
        _m.compose(_v.set(prop.x, py, prop.z), _q.setFromAxisAngle(_up, prop.rot || 0), _s.set(1, 1, 1));
        this.shelter.setMatrixAt(i, _m);
        this.shelter.count = Math.max(this.shelter.count, i + 1);
        this.shelter.instanceMatrix.needsUpdate = true;
    }

    // ------------------------------------------------------------------ car windows
    carPane(car, name) {
        const pane = car && car.model && car.model.panes && car.model.panes[name];
        if (!pane) return null;
        return { car, name, kind: carGlassKind(name), def: pane, state: car.paneState ? car.paneState[name] || 0 : 0 };
    }
    carOpen(car, name) {
        const st = car && car.paneState ? car.paneState[name] || 0 : 0;
        return carGlassKind(name) === 'laminated' ? st >= 3 : st >= 2;
    }
    // the pane of a car nearest a point in its frame (origin on the road between the axles), within reach
    nearestCarPane(car, lx, ly, lz, reach = 0.9) {
        const panes = car.model && car.model.panes;
        if (!panes) return null;
        let best = null, bd = reach;
        for (const k of Object.keys(panes)) {
            const c = panes[k].c, s = panes[k].size || [0.5, 0.4, 0.5];
            const dx = Math.max(0, Math.abs(lx - c[0]) - s[0] / 2), dy = Math.max(0, Math.abs(ly - c[1]) - s[1] / 2), dz = Math.max(0, Math.abs(lz - c[2]) - s[2] / 2);
            const d = Math.hypot(dx, dy, dz);
            if (d < bd) { bd = d; best = k; }
        }
        return best;
    }
    // Is this point (car frame, origin on the road) in the opening of a window that has gone?
    throughHole(car, lx, ly, lz) {
        const panes = car.model && car.model.panes;
        if (!panes || !car.paneState) return false;
        for (const k of Object.keys(panes)) {
            if (!this.carOpen(car, k)) continue;
            const c = panes[k].c, s = panes[k].size || [0.5, 0.4, 0.5];
            if (Math.abs(lx - c[0]) < s[0] / 2 + 0.06 && Math.abs(ly - c[1]) < s[1] / 2 + 0.03 && Math.abs(lz - c[2]) < s[2] / 2 + 0.03) return true;
        }
        return false;
    }

    // A bullet in a car's glass. lp, ld: the point (group frame, as weapons.js has it: origin at
    // the centre of mass) and the bullet's direction, both in the car's frame.
    carBullet(car, lp, ld) {
        if (!car || !car.model || !car.model.panes || !car.paneState) return;
        const ly = lp.y + (car.cg || 0);
        const name = this.nearestCarPane(car, lp.x, ly, lp.z, 0.35);
        if (!name) return;
        const st = car.paneState[name] || 0, lam = carGlassKind(name) === 'laminated';
        if (this.carOpen(car, name)) return;
        const cs = this.countsOf(car);
        const h = cs[name] = (cs[name] || 0) + 1;
        // the star, lying in the pane where the bullet went in
        const def = car.model.panes[name], c = def.c;
        _v.set(lp.x, ly - (car.cg || 0), lp.z);
        const n = _v2.set(lp.x - c[0] * 0.2, 0, lp.z - c[2] * 0.2);
        if (name === 'ws') n.set(0, 0.55, 1); else if (name === 'rw') n.set(0, 0.5, -1); else if (name === 'roof' || name === 'sun') n.set(0, 1, 0); else n.set(Math.sign(c[0]) || 1, 0.12, 0);
        n.normalize();
        this.addStar(car, _v, n, lam ? 0.2 + Math.min(0.2, h * 0.03) : 0.15, name);
        const a = this.game.audio;
        if (a && a.glassCrack) a.glassCrack(this.near(car.group.position));
        // tempered glass goes on the second hit; the windscreen crazes at three and sags at six
        if (!lam && h >= 2) { this.nextPush = { car, name, dir: _v3.copy(ld).normalize().multiplyScalar(2), inward: true }; crackPane(car, name, 2); }
        else if (lam && h >= 6 && st < 2) crackPane(car, name, 2);
        else if (lam && h >= 3 && st < 1) crackPane(car, name, 1);
    }
    // hits on each window of a car; a repair gives the car a new paneState, and with it new counts
    countsOf(car) {
        let cs = this.carState.get(car);
        if (!cs || cs.ps !== car.paneState) { cs = { ps: car.paneState }; this.carState.set(car, cs); }
        return cs;
    }

    // A car's pane has broken out (carparts.crackPane at level 2, through car.fx.onGlass).
    carShatter(car, pane) {
        const panes = car.model && car.model.panes;
        if (!panes) return;
        let name = null;
        for (const k of Object.keys(panes)) if (panes[k] === pane) { name = k; break; }
        if (!name) return;
        const lam = carGlassKind(name) === 'laminated';
        const near = this.near(car.group.position);
        const a = this.game.audio;
        const st = car.paneState[name] || 0;
        if (lam && st < 3) {
            // the windscreen holds: crazed all over and sagging in (carparts.js), a crunch and no pieces
            if (a && a.shatter) a.shatter('laminated', 0.8, near);
            this.addStar(car, _v.set(pane.c[0] + (rnd() - 0.5) * 0.3, pane.c[1] - (car.cg || 0), pane.c[2]), _v2.set(0, 0.55, 1).normalize(), 0.55, name);
            return;
        }
        // stars on it go with it
        for (const s of this.star) if (s.on && s.car === car && s.pane === name) this.dropStar(s);
        if (a && a.shatter) a.shatter(lam ? 'laminated' : 'tempered', 0.85, near);
        if (near <= 0) return;
        const push = this.nextPush && this.nextPush.car === car ? this.nextPush : null;
        this.nextPush = null;
        const size = pane.size || [0.4, 0.4, 0.8], c = pane.c, cg = car.cg || 0;
        const side = name.startsWith('door') || name === 'qL' || name === 'qR';
        const sgn = Math.sign(c[0]) || 1;
        // outwards from the car through this pane, in its frame
        const out = side ? _v2.set(sgn, 0, 0) : name === 'ws' ? _v2.set(0, 0.4, 1).normalize() : name === 'rw' ? _v2.set(0, 0.4, -1).normalize() : _v2.set(0, 1, 0);
        // the push in the car's frame: from a bullet or a blow (inwards) or the crash (outwards and with the car)
        let inward = push ? push.inward : !!this.inwardNext;
        this.inwardNext = false;
        const area = Math.max(0.1, (side ? size[2] : Math.max(size[0], size[2])) * size[1]);
        const n = Math.min(140, Math.round(area * 260) + 20);
        const seatY = Math.max(0.25, c[1] - size[1] / 2 - 0.42) - cg;          // the seat or the floor under the window
        _q.copy(car.group.quaternion);
        const wv = car.vel || _v.set(0, 0, 0);
        for (let i = 0; i < n; i++) {
            const lx = c[0] + (rnd() - 0.5) * size[0], ly = c[1] + (rnd() - 0.5) * size[1] - cg, lz = c[2] + (rnd() - 0.5) * size[2];
            const sz = 0.008 + rnd() * 0.009;
            const inside = rnd() < (inward ? 0.72 : 0.3);
            if (inside) {
                // onto the seat: kept in the car's frame, lying where they fall
                const k = 0.4 + rnd() * 1.2;
                this.cubes.spawn(car, lx, ly, lz, -out.x * k + (rnd() - 0.5) * 0.6, rnd() * 0.4 - 0.2, -out.z * k + (rnd() - 0.5) * 0.6, sz, sz, 40 + rnd() * 40, seatY + (rnd() - 0.5) * 0.06, 1, name);
            } else {
                // onto the road: into the world with the car's speed
                _v.set(lx, ly, lz).applyQuaternion(_q).add(car.group.position);
                const k = 0.5 + rnd() * 1.8;
                _v3.copy(out).applyQuaternion(_q);
                const gy = this.world.groundAt(_v.x, _v.z, _v.y) + 0.01;
                this.cubes.spawn(null, _v.x, _v.y, _v.z, wv.x * 0.85 + _v3.x * k + (rnd() - 0.5) * 0.9, _v3.y * k + rnd() * 0.6, wv.z * 0.85 + _v3.z * k + (rnd() - 0.5) * 0.9, sz, sz, 18 + rnd() * 12, gy);
            }
        }
        // a few left in the frame, along its bottom edge and corners
        const m = 8 + Math.floor(rnd() * 8);
        for (let i = 0; i < m; i++) {
            const t = rnd(), edge = rnd() < 0.7 ? -0.5 : (rnd() < 0.5 ? -0.5 : 0.5);
            const lx = c[0] + (side ? 0 : (t - 0.5) * size[0]), ly = c[1] + edge * size[1] * 0.96 - cg + (rnd() - 0.5) * 0.02;
            const lz = c[2] + (side ? (edge === -0.5 ? t - 0.5 : (rnd() < 0.5 ? -0.48 : 0.48)) * size[2] : (t - 0.5) * size[2] * 0.2);
            const sz = 0.01 + rnd() * 0.012;
            this.cubes.spawn(car, lx, ly, lz, 0, 0, 0, sz, sz, 1e9, -1e9, 3, name);
        }
    }

    // ------------------------------------------------------------------ stars
    // A star of radius r (metres) at point p (world, or the car's group frame), facing n.
    addStar(car, p, n, r, paneName) {
        let i = -1;
        for (let k = 0; k < STARS; k++) { const j = (this.starNext + k) % STARS; if (!this.star[j].on) { i = j; break; } }
        if (i < 0) i = this.starNext;
        this.starNext = (i + 1) % STARS;
        const s = this.star[i];
        s.on = true; s.car = car; s.pane = car ? paneName : null; s.at = s.at || new THREE.Vector3(); s.at.copy(p);
        _q.setFromUnitVectors(_z, _v3.copy(n).normalize()).multiply(_q2.setFromAxisAngle(_z, rnd() * 6.283));
        s.M.compose(_v3.copy(p).addScaledVector(n, 0.012), _q, _s.set(r * 2, r * 2, 1));
        if (!car) { this.stars.setMatrixAt(i, s.M); this.stars.instanceMatrix.needsUpdate = true; }
        this.stars.count = Math.max(this.stars.count, i + 1);
        this.starsMoving = this.starsMoving || !!car;
    }
    dropStar(s) { s.on = false; s.car = null; s.pane = null; const i = this.star.indexOf(s); this.stars.setMatrixAt(i, ZERO); this.stars.instanceMatrix.needsUpdate = true; }

    near(p) { const d = this.game.camera.position.distanceTo(p); return d > 70 ? 0 : 1 - d / 70; }

    update(dt) {
        const game = this.game;
        this.time += dt;
        // (PERF r12: the cars in play as a set, and each car's matrix brought up to date once a frame: a piece
        // stuck in a car's frame looked the car up in the whole list and updated its matrix, piece by piece)
        const alive = this.alive || (this.alive = new Set()), moved = this.moved || (this.moved = new Set());
        alive.clear(); moved.clear();
        for (const v of game.vehicles) alive.add(v);
        this.shards.update(dt, this.world, false, this);
        this.cubes.update(dt, this.world, true, this);
        // stars on cars follow them (and go with a repair, or with the car)
        let moving = false;
        for (let i = 0; i < STARS; i++) {
            const s = this.star[i];
            if (!s.on || !s.car) continue;
            const car = s.car;
            const cs = this.carState.get(car);
            if (!alive.has(car) || !cs || cs.ps !== car.paneState) { this.dropStar(s); continue; }
            if (car.paneState && this.carOpen(car, s.pane)) { this.dropStar(s); continue; }
            moving = true;
            if (!moved.has(car)) { moved.add(car); car.group.updateMatrixWorld(); }
            _m.multiplyMatrices(car.group.matrixWorld, s.M);
            this.stars.setMatrixAt(i, _m);
        }
        if (moving) this.stars.instanceMatrix.needsUpdate = true;
        // shelters knocked over by a car: their stand-in goes
        for (let i = 0; i < this.shelters.length; i++) {
            const p = this.shelters[i];
            if (p && p.broken) { this.shelter.setMatrixAt(i, ZERO); this.shelter.instanceMatrix.needsUpdate = true; this.shelters[i] = null; }
        }
        this.inwardNext = false;        // (a blow that cracked a pane without breaking it says nothing about the next one)
        // a few late tinkles of pieces landing
        if (this.landed > 0) {
            const a = game.audio;
            if (a && a.glassTinkle && rnd() < dt * 12) { a.glassTinkle(0.3); this.landed--; }
            if (rnd() < dt) this.landed = 0;
        }
    }
}

// ------------------------------------------------------------------ hooks into the game
export function installGlass(game) {
    const glass = new Glass(game);
    game.glass = glass;
    glass.perfName = 'glass';
    game.systems.push(glass);
    const W = game.weapons;
    // a car's pane that breaks out: cubes, not the old handful of triangles
    if (game.carFx) {
        const fx = game.carFx;
        fx.onGlass = (car, c, pane) => {
            const a = game.audio, near = car.group.position.distanceTo(game.camera.position) < 40;
            if (a && a.knock && near && !a.shatter) a.knock(5);
            glass.carShatter(car, pane);
        };
    }
    if (W) {
        // bullets in car glass: stars, then the pane goes
        const vehicleHit = W.vehicleHit.bind(W);
        W.vehicleHit = (v, H, dx, dy, dz, dmg, mine) => {
            vehicleHit(v, H, dx, dy, dz, dmg, mine);
            if (W.lastSurf === 'glass' && v.type === 'car') {
                const P = v.group.position;
                _q.copy(v.group.quaternion).invert();
                const lp = _v.set(H.x - P.x, H.y - P.y, H.z - P.z).applyQuaternion(_q), ld = _v2.set(dx, dy, dz).applyQuaternion(_q);
                glass.carBullet(v, lp.clone(), ld.clone());
            }
        };
        // a bullet goes on through a window that has gone (and through a shelter whose glass has)
        const cast = W.cast.bind(W);
        W.cast = (ox, oy, oz, dx, dy, dz, range, H, skip = null) => {
            cast(ox, oy, oz, dx, dy, dz, range, H, skip);
            if (H.kind === 'vehicle' && H.ref && H.ref.type === 'car' && H.ref !== skip) {
                const v = H.ref, P = v.group.position;
                _q.copy(v.group.quaternion).invert();
                _v.set(H.x - P.x, H.y - P.y + (v.cg || 0), H.z - P.z).applyQuaternion(_q);
                // (the box the bullet met is the car's outline: look a little way in along the bullet for the window's opening)
                _v2.set(dx, dy, dz).applyQuaternion(_q);
                let open = false;
                for (let k = 0; k <= 12 && !open; k++) open = glass.throughHole(v, _v.x + _v2.x * k * 0.05, _v.y + _v2.y * k * 0.05, _v.z + _v2.z * k * 0.05);
                if (open) {
                    const t0 = H.t, step = 0.05;
                    cast(H.x + dx * step, H.y + dy * step, H.z + dz * step, dx, dy, dz, Math.max(0, range - t0 - step), H, v);
                    H.t += t0 + step;
                }
            }
            return H;
        };
        // glass in walls and shelters: a star, then the pane goes
        const surf = W.surf, impact = surf.impact.bind(surf);
        surf.impact = (fx, sound, kind, H, dx, dy, dz, near, night) => {
            const r = impact(fx, sound, kind, H, dx, dy, dz, near, night);
            if (H.kind === 'static' && H.ref) {
                // (a building's window belongs to destruction.js where it runs: it breaks the pane, glass.js throws the pieces)
                const p = H.ref.prop ? glass.shelterPane(H.ref, H.x, H.y, H.z) : kind === 'glass' && !game.destruction ? glass.paneAt(H.x, H.y, H.z, H.nx, H.nz) : null;
                if (p) glass.hit(p, _v.set(H.x, H.y, H.z), _v2.set(dx, dy, dz));
            }
            return r;
        };
    }
    // a blow on a shop window: the pane goes, into the shop
    const tools = game.crimes && game.crimes.tools;
    if (tools && tools.smashWindow) {
        const smash = tools.smashWindow.bind(tools);
        tools.smashWindow = (w, x, y, z, how) => {
            const e = smash(w, x, y, z, how);
            const D = game.destruction;
            if (D) { const r = D.damageAt(x - w.nx * 0.1, y, z - w.nz * 0.1, 1.1, 14, 'impact', { byPlayer: true, glassOnly: true, quiet: true }); if (r.panes > 0) return e; }
            const p = glass.paneAt(x - w.nx * 0.05, Math.max(y, game.world.groundAt(x, z, y + 1) + 1.2), z - w.nz * 0.05, w.nx, w.nz);
            if (p) glass.shatter(p, _v.set(x, y, z), _v2.set(-w.nx * 2.5, 0.3, -w.nz * 2.5));
            return e;
        };
    }
    // a car into a shop front or a shelter: the glass goes, inwards
    const onCrash = game.onCrash && game.onCrash.bind(game);
    if (onCrash) {
        game.onCrash = (c, impact, px, py, pz) => {
            const r = onCrash(c, impact, px, py, pz);
            const D = game.destruction;
            if (impact > 5 && c && c.vel && D) {
                // a building's front (destruction.js keeps its panes): the glass where the car struck it
                D.damageAt(px, (py || c.pos.y) - (c.cg || 0) + 1.2, pz, 1.4, Math.min(30, impact * 1.5), 'impact', { byPlayer: c === game.vehicle, glassOnly: true, quiet: true });
            } else if (impact > 5 && c && c.vel) {
                const sp = Math.hypot(c.vel.x, c.vel.z) || 1, nx = -c.vel.x / sp, nz = -c.vel.z / sp;
                for (const y of [1.1, 1.8]) {
                    const p = glass.paneAt(px - nx * 0.2, (py || c.pos.y) - (c.cg || 0) + y, pz - nz * 0.2, Math.abs(nx) > Math.abs(nz) ? Math.sign(nx) : 0, Math.abs(nz) >= Math.abs(nx) ? Math.sign(nz) : 0);
                    if (p) { glass.shatter(p, _v.set(px, p.c.y, pz), _v2.set(c.vel.x * 0.4, 0.5, c.vel.z * 0.4)); break; }
                }
            }
            return r;
        };
    }
    // destruction.js's panes (every building's windows and shop fronts) break into glass.js's
    // pieces with its sound; the opening is destruction's own drawing, so no hole or frame pieces
    const D = game.destruction;
    if (D && D.fx && D.fx.glass) {
        D.fx.glass = (x, y, z, hx, hy, hz, dx, dy, dz) => {
            const thinX = hx < hz, l = Math.hypot(dx, dz);
            const nx = l > 0.01 ? dx / l : thinX ? 1 : 0, nz = l > 0.01 ? dz / l : thinX ? 0 : 1;
            const id = 'd' + (glass.dn = ((glass.dn || 0) + 1) % 1e6);
            const p = glass.registerPane({ id, x, y, z, nx, nz, w: Math.max(0.5, 2 * Math.max(hx, hz)), h: Math.max(0.5, 2 * hy), kind: 'plate', bare: true });
            glass.shatter(p, null, _v3.set(dx, dy, dz));
            glass.panes.delete(id);
        };
    }
    return glass;
}
