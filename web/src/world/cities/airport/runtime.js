// (round 23) A city's airport, the running part (browser: three.js). Installed by game/travel/index.js when the map
// has an airport (world/cities/airfield.js FIELDS); the static part (./build.js) has already built the buildings and
// the solid parts, and left the layout in content.airports.
//
//   the ground      runways, taxiways, aprons and the airport's roads as one mesh laid on the level field, with the
//                   markings painted on: threshold bars, the runway's number and letter at each end, the centre line,
//                   touchdown and aiming marks, edge lines; yellow centre lines on the taxiways; dashes on the roads.
//                   Plain colours on the vertices: no texture, so no shader gains one (the 16-texture limit)
//   the fence       posts and chain-link wire round the field, open at the gates
//   airliners       parked at the stands (instanced: a handful of draw calls for all of them), and three that land
//                   and take off on a schedule along the runways (on rails: a time table, not flown)
//   the landmark    (hubLandmark) an original building in the middle of a ring of terminals: two crossed arches and
//                   a round glass restaurant hung under them
//   people mover    an elevated guideway with a train where the map's people mover runs above ground
//   police          whoever is on the airside (the runways, taxiways and aprons) without a pass is wanted
//   vehicles        a small plane and a helicopter on the general aviation apron
//   the flight point  the departures kerb of the biggest terminal; its runway goes with it (game/travel/scenes.js)
// Nothing is allocated per frame.
import * as THREE from 'three';
import { FIELDS } from '../airfield.js';
import { isAirside } from './layout.js';
import { LINER, hubSpot } from './build.js';
import { addVehicleSpawns } from '../../../game/airsea/spawns.js';

const COL = { runway: 0x2c2e31, taxi: 0x3b3d40, apron: 0x8e8e8a, road: 0x323438, white: 0xf0f0ea, yellow: 0xe0b020, shoulder: 0x55574f };
const VIS = 14000;          // the airport is drawn when the camera is within this many metres of its middle

// ------------------------------------------------------------------ a mesh of coloured flat pieces
class Flat {
    constructor() { this.p = []; this.c = []; }
    tri(a, b, c, col, y) {
        // (always facing up: the winding is turned when the three points run clockwise seen from above)
        if ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) < 0) { const t = b; b = c; c = t; }
        const r = ((col >> 16) & 255) / 255, g = ((col >> 8) & 255) / 255, bl = (col & 255) / 255; for (const q of [a, b, c]) { this.p.push(q[0], q[1] + y, q[2]); this.c.push(r, g, bl); } }
    quad(a, b, c, d, col, y) { this.tri(a, c, b, col, y); this.tri(a, d, c, col, y); }
    geometry() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
        // (linear colours from the sRGB ones)
        const lin = this.c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
        g.setAttribute('color', new THREE.Float32BufferAttribute(lin, 3));
        g.computeVertexNormals();
        return g;
    }
}

// ------------------------------------------------------------------ an original airliner (nose to +z, wheels on y 0)
export function airlinerParts() {
    const P = [];
    const add = (geo, part, m) => { geo.applyMatrix4(m); P.push({ geo, part }); };
    const M = (x, y, z, rx = 0, ry = 0, rz = 0, s = null) => { const m = new THREE.Matrix4(); m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), s || new THREE.Vector3(1, 1, 1)); return m; };
    // fuselage (white), nose and tail cones
    add(new THREE.CylinderGeometry(2.1, 2.1, 30, 16, 1, true), 'body', M(0, 3.9, 2, Math.PI / 2));
    add(new THREE.SphereGeometry(2.1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), 'body', M(0, 3.8, 17, Math.PI / 2, 0, 0, new THREE.Vector3(1, 2.3, 0.92)));
    add(new THREE.ConeGeometry(2.1, 10, 16, 1, true), 'body', M(0, 4.6, -18, -Math.PI / 2 - 0.08));
    // wings, swept, low; the tailplane
    for (const s of [-1, 1]) {
        add(new THREE.BoxGeometry(17.5, 0.45, 5.6), 'body', M(s * 10, 2.6, -1.2, 0, s * 0.42, s * 0.07));
        add(new THREE.BoxGeometry(6.2, 0.3, 2.6), 'body', M(s * 3.6, 5.2, -19.6, 0, s * 0.45, 0));
        add(new THREE.CylinderGeometry(1.15, 1.0, 4.4, 12), 'engine', M(s * 6.4, 1.6, 1.6, Math.PI / 2));
        add(new THREE.BoxGeometry(0.3, 1.0, 2.2), 'engine', M(s * 6.4, 2.3, 0.9));
        add(new THREE.CylinderGeometry(0.55, 0.55, 0.5, 10), 'dark', M(s * 2.6, 0.55, -1.8, 0, 0, Math.PI / 2));
        add(new THREE.BoxGeometry(0.06, 0.5, 26), 'dark', M(s * 2.08, 4.5, 2.5));      // the windows
        add(new THREE.SphereGeometry(0.22, 6, 4), s < 0 ? 'red' : 'green', M(s * 17.6, 2.9, -4.6));
    }
    add(new THREE.CylinderGeometry(0.4, 0.4, 0.4, 10), 'dark', M(0, 0.45, 13.5, 0, 0, Math.PI / 2));
    add(new THREE.BoxGeometry(2.6, 0.7, 1.2), 'dark', M(0, 4.75, 18.3, -0.35));          // the cockpit's windows
    // the fin (the livery colour), and a band along the belly of the same colour
    add(new THREE.BoxGeometry(0.45, 7.2, 5.2), 'fin', M(0, 8.6, -19.8, -0.42));
    add(new THREE.BoxGeometry(4.25, 0.5, 30), 'fin', M(0, 2.05, 2));
    // merge by part
    const parts = {};
    for (const { geo, part } of P) (parts[part] || (parts[part] = [])).push(geo.index ? geo.toNonIndexed() : geo);
    const out = {};
    for (const k of Object.keys(parts)) out[k] = mergeGeos(parts[k]);
    return out;
}
function mergeGeos(list) {
    let n = 0; for (const g of list) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    let o = 0;
    for (const g of list) { if (!g.attributes.normal) g.computeVertexNormals(); pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
    const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    return m;
}
let SHARED = null;
function shared() {
    if (SHARED) return SHARED;
    const geo = airlinerParts();
    const mat = {
        body: new THREE.MeshStandardMaterial({ color: 0xf4f5f6, roughness: 0.38, metalness: 0.25 }),
        engine: new THREE.MeshStandardMaterial({ color: 0xc4c8cc, roughness: 0.35, metalness: 0.6 }),
        dark: new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.4, metalness: 0.4 }),
        fin: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.2 }),
        red: new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff2010, emissiveIntensity: 2 }),
        green: new THREE.MeshStandardMaterial({ color: 0x003000, emissive: 0x10ff40, emissiveIntensity: 2 }),
    };
    return (SHARED = { geo, mat });
}
// generic liveries (no airline's): the fin and belly colours
const LIVERY = [0x051a53, 0x00abeb, 0xffc837, 0xc1121f, 0x2a9d8f, 0x6a4c93, 0x1d3557, 0xe76f51, 0x2b9348, 0x8d99ae];
// one airliner as a group of meshes (the moving ones; game/travel/scenes.js uses it for a runway flight too)
export function makeAirliner(livery = 0) {
    const { geo, mat } = shared();
    const g = new THREE.Group();
    for (const k of Object.keys(geo)) {
        const m = new THREE.Mesh(geo[k], k === 'fin' ? new THREE.MeshStandardMaterial({ color: LIVERY[livery % LIVERY.length], roughness: 0.45, metalness: 0.2 }) : mat[k]);
        m.castShadow = k === 'body'; g.add(m);
    }
    return g;
}

// ------------------------------------------------------------------ the running airport
export class Airport {
    constructor(game, L) {
        this.game = game; this.L = L; this.F = L.field;
        const w = game.world;
        this.H = (x, z) => w.plan.heightAt(x, z);
        this.group = new THREE.Group(); this.group.name = 'airport';
        game.scene.add(this.group);
        this.cx = (this.F.x0 + this.F.x1) / 2; this.cz = (this.F.z0 + this.F.z1) / 2;
        this.buildGround();
        this.buildFence();
        this.buildParked();
        if (this.F.def.hubLandmark) this.buildLandmark();
        this.buildMover();
        this.buildMovers();
        this.t = 0; this.check = 0; this.airside = 0; this.warned = false; this.nextEvent = 6; this.flip = 0;
        this._q = new THREE.Quaternion(); this._e = new THREE.Euler(0, 0, 0, 'YXZ');
        this.stats = { landings: 0, takeoffs: 0, airsideCalls: 0 };
    }

    // ---------------------------------------------------------------- the ground and its markings
    buildGround() {
        const L = this.L, H = this.H, f = new Flat();
        const P = (x, z) => [x, H(x, z), z];
        // a straight strip from a to b, w wide, shifted s across (all at height y over the ground)
        const strip = (ax, az, bx, bz, w, col, y, s = 0) => {
            const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz); if (l < 0.01) return;
            const nx = -dz / l, nz = dx / l, h = w / 2;
            const ox = nx * s, oz = nz * s;
            f.quad(P(ax + ox + nx * h, az + oz + nz * h), P(bx + ox + nx * h, bz + oz + nz * h), P(bx + ox - nx * h, bz + oz - nz * h), P(ax + ox - nx * h, az + oz - nz * h), col, y);
        };
        const line = (pts, w, col, y) => { for (let i = 0; i + 1 < pts.length; i++) strip(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w, col, y); };
        // ---- aprons (polygons, triangulated)
        for (const ap of this.F.D.aprons) {
            const pts = ap.map(([x, z]) => new THREE.Vector2(this.F.ox + x, this.F.oz + z));
            if (pts.length > 2 && pts[0].equals(pts[pts.length - 1])) pts.pop();
            let tris; try { tris = THREE.ShapeUtils.triangulateShape(pts, []); } catch (e) { continue; }
            for (const t of tris) f.tri(P(pts[t[0]].x, pts[t[0]].y), P(pts[t[1]].x, pts[t[1]].y), P(pts[t[2]].x, pts[t[2]].y), COL.apron, 0.05);
        }
        // ---- taxiways, with their yellow centre lines
        for (const t of this.F.D.taxiways) {
            const pts = t.p.map(([x, z]) => [this.F.ox + x, this.F.oz + z]);
            line(pts, t.w, COL.taxi, 0.07);
            line(pts, 0.5, COL.yellow, 0.1);
        }
        // ---- the airport's roads and their links to the belt: asphalt, a broken white line
        const dashes = (pts, y) => { let carry = 0; for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let t = carry; t < l; t += 12) { const t1 = Math.min(l, t + 4); strip(a[0] + (b[0] - a[0]) * t / l, a[1] + (b[1] - a[1]) * t / l, a[0] + (b[0] - a[0]) * t1 / l, a[1] + (b[1] - a[1]) * t1 / l, 0.18, COL.white, y); carry = t + 12 - l; } } };
        for (const r of L.roads) { line(r.p, r.w, COL.road, 0.08); dashes(r.p, 0.11); }
        for (const k of L.links) { line([k.a, k.b], k.w, COL.road, 0.08); dashes([k.a, k.b], 0.11); }
        // ---- runways: shoulders, asphalt, markings at both ends
        for (const r of L.runways) {
            strip(r.ax - r.dx * 60, r.az - r.dz * 60, r.bx + r.dx * 60, r.bz + r.dz * 60, r.w + 14, COL.shoulder, 0.085);
            strip(r.ax, r.az, r.bx, r.bz, r.w, COL.runway, 0.09);
            const at = (t, s) => [r.ax + r.dx * t - r.dz * s, r.az + r.dz * t + r.dx * s];
            const seg = (t0, s0, t1, s1, wid, col = COL.white) => { const a = at(t0, s0), b = at(t1, s1); strip(a[0], a[1], b[0], b[1], wid, col, 0.12); };
            // edge lines and the centre line
            for (const s of [-1, 1]) seg(0, s * (r.w / 2 - 1), r.len, s * (r.w / 2 - 1), 0.9);
            for (let t = 160; t < r.len - 190; t += 60) seg(t, 0, t + 36, 0, 0.9);
            const refs = (r.ref || '').split('/');
            for (const end of [0, 1]) {
                // (u: metres in from this end; the marks read from an aircraft landing over this end)
                const T = (u) => (end ? r.len - u : u), S = (s) => (end ? -s : s);
                const sg = (u0, s0, u1, s1, wid) => seg(T(u0), S(s0), T(u1), S(s1), wid);
                // threshold bars (piano keys)
                const n = Math.max(8, Math.round(r.w / 5.75) & ~1), gap = (r.w - 6) / n;
                for (let k = 0; k < n; k++) { const s = -r.w / 2 + 3 + gap * (k + 0.5); if (Math.abs(s) < gap * 0.6) continue; sg(6, s, 36, s, gap * 0.55); }
                // the number and letter
                this.paintRef(refs[end] || '', (u, s) => [T(u), S(s)], seg);
                // touchdown zone bars and the aiming point
                for (const u of [150, 300, 450, 600, 750]) for (const sd of [-1, 1]) for (let q = 0; q < (u < 300 ? 3 : u < 600 ? 2 : 1); q++) sg(u, sd * (6 + q * 3.2), u + 22, sd * (6 + q * 3.2), 1.8);
                for (const sd of [-1, 1]) sg(400, sd * 9, 445, sd * 9, 8);
            }
        }
        const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
        const mesh = this.ground = new THREE.Mesh(f.geometry(), mat);
        mesh.receiveShadow = true; mesh.name = 'airport:ground';
        this.group.add(mesh);
    }
    // a runway's designation in paint: digits and L/C/R as strokes 20 m tall, 1.9 m wide; P(u, s) maps a mark's own
    // metres (u along the runway from its end, s across) into the runway's; seg paints a stroke
    paintRef(ref, P, seg) {
        const H = 20, W = 9.5, S = 1.9, u0 = 60;
        // segments of a character in its own box (x across 0..W from its left, y up 0..H): [x0, y0, x1, y1]
        const SEG = { a: [0, H, W, H], b: [W, H, W, H / 2], c: [W, H / 2, W, 0], d: [0, 0, W, 0], e: [0, 0, 0, H / 2], f: [0, H / 2, 0, H], g: [0, H / 2, W, H / 2] };
        const DIG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', L: 'fed', C: 'afed', R: 'afbgeR' };
        const num = ref.replace(/[^0-9]/g, '').padStart(2, '0').slice(0, 2), letter = (ref.match(/[LCR]/) || [''])[0];
        // a character with its foot towards the landing aircraft: y up the runway (u), x across (s)
        const char = (ch, sLeft, uFoot) => {
            for (const k of DIG[ch] || '') {
                let q = SEG[k];
                if (k === 'R') q = [W * 0.35, H / 2, W, 0];
                const [x0, y0, x1, y1] = q;
                const A = P(uFoot + y0, sLeft + x0), B = P(uFoot + y1, sLeft + x1);
                seg(A[0], A[1], B[0], B[1], S);
            }
        };
        // (the digits side by side across the runway, the letter in front of them, nearer the threshold)
        const total = num.length * W + (num.length - 1) * 4;
        const sStart = -total / 2;
        let footU = u0 + (letter ? H + 8 : 0);
        for (let i = 0; i < num.length; i++) char(num[i], sStart + i * (W + 4), footU);
        if (letter) char(letter, -W / 2, u0);
    }

    // ---------------------------------------------------------------- the fence
    buildFence() {
        const F = this.F, L = this.L, H = this.H;
        const open = (x, z) => { for (const q of L.gates) { const r = q.r || q.w / 2 + 4; if ((q.x - x) ** 2 + (q.z - z) ** 2 < r * r) return true; } return false; };
        const posts = [], wire = [];
        const P = F.fence;
        for (let i = 0; i < P.length; i++) {
            const a = P[i], b = P[(i + 1) % P.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.5) continue;
            const n = Math.max(1, Math.ceil(len / 5));
            for (let k = 0; k < n; k++) {
                const x0 = a[0] + (b[0] - a[0]) * k / n, z0 = a[1] + (b[1] - a[1]) * k / n, x1 = a[0] + (b[0] - a[0]) * (k + 1) / n, z1 = a[1] + (b[1] - a[1]) * (k + 1) / n;
                if (open((x0 + x1) / 2, (z0 + z1) / 2)) continue;
                const g0 = H(x0, z0), g1 = H(x1, z1);
                posts.push(x0, g0, z0);
                wire.push(x0, g0, z0, x1, g1, z1, x1, g1 + 2.5, z1, x0, g0, z0, x1, g1 + 2.5, z1, x0, g0 + 2.5, z0);
            }
        }
        const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 2.8, 0.09).translate(0, 1.4, 0), new THREE.MeshStandardMaterial({ color: 0x6a6e72, roughness: 0.5, metalness: 0.6 }), posts.length / 3);
        const m = new THREE.Matrix4();
        for (let i = 0; i < posts.length / 3; i++) { m.makeTranslation(posts[i * 3], posts[i * 3 + 1], posts[i * 3 + 2]); pm.setMatrixAt(i, m); }
        pm.instanceMatrix.needsUpdate = true; pm.name = 'airport:fenceposts';
        this.group.add(pm);
        const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); wg.computeVertexNormals();
        const wm = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ color: 0x9aa2a8, roughness: 0.6, metalness: 0.5, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }));
        wm.name = 'airport:fence'; this.group.add(wm);
        this.fenceCount = posts.length / 3;
    }

    // ---------------------------------------------------------------- the parked airliners (instanced by part)
    buildParked() {
        const { geo, mat } = shared(), S = this.L.stands, n = S.length; if (!n) return;
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), Y = new THREE.Vector3(0, 1, 0);
        this.parked = [];
        for (const k of Object.keys(geo)) {
            const im = new THREE.InstancedMesh(geo[k], mat[k], n);
            for (let i = 0; i < n; i++) {
                const st = S[i], sc = LINER[st.size].len / 46;
                m.compose(p.set(st.x, this.H(st.x, st.z), st.z), q.setFromAxisAngle(Y, st.yaw), s.set(sc, sc, sc));
                im.setMatrixAt(i, m);
                if (k === 'fin') im.setColorAt(i, c.setHex(LIVERY[(i * 7 + 3) % LIVERY.length]));
            }
            im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
            im.castShadow = k === 'body'; im.name = `airport:parked:${k}`;
            this.group.add(im); this.parked.push(im);
        }
        // jet bridges: a covered walkway from each stand's door towards its terminal
        const jb = new THREE.InstancedMesh(new THREE.BoxGeometry(2.8, 3.0, 1).translate(0, 0, 0.5), new THREE.MeshStandardMaterial({ color: 0xb8bec4, roughness: 0.5, metalness: 0.4 }), n);
        for (let i = 0; i < n; i++) {
            const st = S[i], sc = LINER[st.size].len / 46, dz = 13 * sc;
            const yaw = st.yaw - Math.PI / 2 - 0.6, x = st.x + Math.sin(st.yaw) * dz - Math.cos(st.yaw) * 2.3 * sc, z = st.z + Math.cos(st.yaw) * dz + Math.sin(st.yaw) * 2.3 * sc;
            m.compose(p.set(x, this.H(x, z) + 4.2 * sc, z), q.setFromAxisAngle(Y, yaw + Math.PI), s.set(1, 1, 20));
            jb.setMatrixAt(i, m);
        }
        jb.instanceMatrix.needsUpdate = true; jb.name = 'airport:jetbridges'; this.group.add(jb);
    }

    // ---------------------------------------------------------------- the landmark of the ring (an original design)
    buildLandmark() {
        const L = this.L, hb = L.hubSpot || hubSpot(L); if (!hb) return;
        const g = this.H(hb.x, hb.z), grp = new THREE.Group(); grp.position.set(hb.x, g, hb.z); grp.name = 'airport:landmark';
        const white = new THREE.MeshStandardMaterial({ color: 0xf6f6f2, roughness: 0.35, metalness: 0.1 });
        const glass = new THREE.MeshStandardMaterial({ color: 0x1e4a66, roughness: 0.1, metalness: 0.8, emissive: 0x0a2030, emissiveIntensity: 0.6 });
        const gold = new THREE.MeshStandardMaterial({ color: 0xffc837, roughness: 0.4, metalness: 0.5, emissive: 0x3a2a00, emissiveIntensity: 0.5 });
        // two crossed parabolic arches, 68 m across their feet, 38 m high
        for (const a of [Math.PI / 4, -Math.PI / 4]) {
            const pts = []; for (let k = 0; k <= 24; k++) { const t = k / 24 * 2 - 1; pts.push(new THREE.Vector3(t * 34, 38 * (1 - t * t), 0)); }
            const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 1.6, 10, false), white);
            tube.rotation.y = a; tube.castShadow = true; grp.add(tube);
        }
        // the restaurant: a round glass drum under a white disc, hung from the crossing on a stem
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 12, 10), white); stem.position.y = 30; grp.add(stem);
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(17, 15, 1.6, 32), white); disc.position.y = 25.5; grp.add(disc);
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 5, 32), glass); drum.position.y = 22; grp.add(drum);
        const floor = new THREE.Mesh(new THREE.CylinderGeometry(15, 12, 1.2, 32), white); floor.position.y = 19; grp.add(floor);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(17, 0.35, 6, 48), gold); ring.rotation.x = Math.PI / 2; ring.position.y = 26.4; grp.add(ring);
        // the pavilion at its foot, and a pool round it
        const base = new THREE.Mesh(new THREE.CylinderGeometry(9, 10, 5, 24), glass); base.position.y = 2.5; grp.add(base);
        const pool = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 0.3, 40), new THREE.MeshStandardMaterial({ color: 0x2a6f9a, roughness: 0.08, metalness: 0.2 })); pool.position.y = 0.12; grp.add(pool);
        this.group.add(grp); this.landmark = grp; this.landmarkAt = hb;
    }

    // ---------------------------------------------------------------- the people mover (above ground only)
    buildMover() {
        const lines = this.F.D.mover.filter((m) => !m.tunnel).map((m) => m.p.map(([x, z]) => [this.F.ox + x, this.F.oz + z]));
        if (!lines.length) { this.moverLine = null; return; }
        const beam = [], piers = [];
        for (const pts of lines) for (let i = 0; i + 1 < pts.length; i++) {
            const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1) continue;
            beam.push({ x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, l, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) });
            for (let t = 0; t < l; t += 32) piers.push([a[0] + (b[0] - a[0]) * t / l, a[1] + (b[1] - a[1]) * t / l]);
        }
        const conc = new THREE.MeshStandardMaterial({ color: 0xc8c6c0, roughness: 0.8 });
        const bm = new THREE.InstancedMesh(new THREE.BoxGeometry(5.6, 1.6, 1), conc, beam.length);
        const pm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.9, 1.1, 1, 10).translate(0, 0.5, 0), conc, piers.length);
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
        beam.forEach((b, i) => { m.compose(p.set(b.x, this.H(b.x, b.z) + 9, b.z), q.setFromAxisAngle(Y, b.yaw), s.set(1, 1, b.l + 0.4)); bm.setMatrixAt(i, m); });
        piers.forEach((c, i) => { const g = this.H(c[0], c[1]); m.compose(p.set(c[0], g, c[1]), q.identity(), s.set(1, 8.2, 1)); pm.setMatrixAt(i, m); });
        bm.instanceMatrix.needsUpdate = true; pm.instanceMatrix.needsUpdate = true;
        bm.name = 'airport:mover'; this.group.add(bm, pm);
        // the train runs to and fro along the longest line
        let best = lines[0], bl = 0;
        for (const pts of lines) { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (l > bl) { bl = l; best = pts; } }
        this.moverLine = { pts: best, len: bl, cum: [] };
        { let l = 0; this.moverLine.cum.push(0); for (let i = 1; i < best.length; i++) { l += Math.hypot(best[i][0] - best[i - 1][0], best[i][1] - best[i - 1][1]); this.moverLine.cum.push(l); } }
        const train = this.train = new THREE.Group();
        const bodyM = new THREE.MeshStandardMaterial({ color: 0xf2f4f6, roughness: 0.35, metalness: 0.3 }), winM = new THREE.MeshStandardMaterial({ color: 0x18303e, roughness: 0.1, metalness: 0.7 });
        for (let k = 0; k < 3; k++) { const car = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.2, 11.5), bodyM); car.position.set(0, 1.6, (k - 1) * 12); train.add(car); const win = new THREE.Mesh(new THREE.BoxGeometry(2.86, 1.1, 10.4), winM); win.position.set(0, 2.1, (k - 1) * 12); train.add(win); }
        train.name = 'airport:train'; this.group.add(train);
        this.trainS = 0; this.trainDir = 1; this.trainWait = 0;
    }

    // ---------------------------------------------------------------- the aircraft that land and take off
    buildMovers() {
        this.movers = [];
        for (let i = 0; i < 4; i++) {
            const g = makeAirliner(i * 3 + 1); g.visible = false; g.name = `airport:flight${i}`;
            const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4d0, emissiveIntensity: 4 }));
            lamp.position.set(0, 2.2, 15.5); g.add(lamp);
            this.group.add(g);
            this.movers.push({ g, on: false, kind: '', r: null, t: 0, u: 0, v: 0, sign: 1, lamp });
        }
        // which runways land and which take off: the runways sorted by their middle across the flow; the outer one of a
        // close pair lands, the inner takes off (one runway: both)
        const R = this.L.runways.slice();
        this.arr = R.filter((_, i) => i % 2 === 0); this.dep = R.filter((_, i) => i % 2 === 1);
        if (!this.dep.length) this.dep = this.arr;
    }
    // a flight on the next free aircraft: an arrival or a departure, on a runway of its kind, westbound (the flow both
    // airports use most), every 22 to 36 seconds by turns
    schedule() {
        const m = this.movers.find((o) => !o.on); if (!m) return;
        const arrive = (this.flip++ % 2) === 0, list = arrive ? this.arr : this.dep;
        m.r = list[(this.flip >> 1) % list.length];
        m.kind = arrive ? 'arrive' : 'depart'; m.on = true; m.t = 0; m.sign = -1;      // (towards the runway's west end)
        m.u = arrive ? -5200 : 0; m.v = arrive ? 74 : 0; m.wait = arrive ? 0 : 7;
        m.g.visible = true;
    }
    // where a flight is: u metres along its direction from the threshold it uses, at height h, nose pitched
    place(m, h, pitch) {
        const r = m.r, s = m.sign;
        // the threshold this flight uses: the east end (b) when it flies west
        const ox = s < 0 ? r.bx : r.ax, oz = s < 0 ? r.bz : r.az, dx = r.dx * s, dz = r.dz * s;
        const x = ox + dx * m.u, z = oz + dz * m.u, g = this.F.level ?? this.H(x, z);
        m.g.position.set(x, g + h, z);
        this._e.set(-pitch, Math.atan2(dx, dz), 0, 'YXZ');
        m.g.quaternion.setFromEuler(this._e);
    }
    updateFlight(m, dt) {
        const r = m.r;
        if (m.kind === 'arrive') {
            // the glide slope (3 degrees) to touchdown 400 m past the threshold, a flare, the roll out, then off at the far end
            if (m.u < 400) { m.u += m.v * dt; const h = Math.max(0, (400 - m.u) * 0.0524); const fl = m.u > 250 ? (m.u - 250) / 150 : 0; this.place(m, h * (1 - fl * 0.6), 0.05 + fl * 0.04); m.lamp.visible = true; }
            else { m.v = Math.max(14, m.v - 2.3 * dt); m.u += m.v * dt; this.place(m, 0, 0); m.lamp.visible = false; if (m.u > r.len - 250) { m.on = false; m.g.visible = false; this.stats.landings++; } }
        } else {
            if (m.wait > 0) { m.wait -= dt; this.place(m, 0, 0); m.lamp.visible = true; return; }
            m.v = Math.min(88, m.v + 2.5 * dt); m.u += m.v * dt;
            const lift = 1650, h = m.u > lift ? (m.u - lift) * 0.14 : 0;
            const pitch = m.u > lift - 150 ? Math.min(0.2, (m.u - lift + 150) / 900) : 0;
            this.place(m, h, pitch);
            if (h > 900) { m.on = false; m.g.visible = false; this.stats.takeoffs++; }
        }
    }

    // ---------------------------------------------------------------- each frame
    update(dt) {
        const g = this.game, cam = g.camera;
        if (!cam) return;
        const far = (cam.position.x - this.cx) ** 2 + (cam.position.z - this.cz) ** 2 > VIS * VIS;
        this.group.visible = !far;
        if (far) return;
        this.t += dt;
        // flights
        this.nextEvent -= dt;
        if (this.nextEvent <= 0) { this.schedule(); this.nextEvent = 22 + 14 * ((this.flip * 0.618) % 1); }
        for (let i = 0; i < this.movers.length; i++) { const m = this.movers[i]; if (m.on) this.updateFlight(m, dt); }
        // the people mover's train
        if (this.train && this.moverLine) this.updateTrain(dt);
        // the airside, four times a second
        this.check -= dt;
        if (this.check <= 0) { this.check = 0.25; this.watch(0.25); }
    }
    updateTrain(dt) {
        const M = this.moverLine;
        if (this.trainWait > 0) { this.trainWait -= dt; } else {
            this.trainS += this.trainDir * 14 * dt;
            if (this.trainS > M.len - 20) { this.trainS = M.len - 20; this.trainDir = -1; this.trainWait = 8; }
            if (this.trainS < 20) { this.trainS = 20; this.trainDir = 1; this.trainWait = 8; }
        }
        let i = 1; while (i < M.cum.length - 1 && M.cum[i] < this.trainS) i++;
        const a = M.pts[i - 1], b = M.pts[i], l = M.cum[i] - M.cum[i - 1] || 1, t = (this.trainS - M.cum[i - 1]) / l;
        const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
        this.train.position.set(x, this.H(x, z) + 9.8, z);
        this.train.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]);
    }
    // the player on the airside: after three seconds the airport police are called (two stars), once a visit
    watch(dt) {
        const g = this.game; if (g.state !== 'playing') return;
        const P = g.playerPos();
        const inside = P.x > this.F.x0 && P.x < this.F.x1 && P.z > this.F.z0 && P.z < this.F.z1 && isAirside(this.L, P.x, P.z);
        if (!inside) { this.airside = 0; if (this.warned && this.F.dist(P.x, P.z) < -60) this.warned = false; return; }
        this.airside += dt;
        if (this.airside > 1 && !this.warned && this.airside < 1.3) { try { g.ui.message('Airside: you have no pass. Get off the runways before the airport police come.', 4); } catch (e) { /* only words */ } }
        if (this.airside > 3 && !this.warned) {
            this.warned = true; this.stats.airsideCalls++;
            const M = g.missions, quiet = M && M.active && M.active.allowAirside;
            if (!quiet) {
                try {
                    if (g.crimes && g.crimes.setWanted) g.crimes.setWanted(Math.max(2, g.police ? g.police.wanted : 0), 'Airside without a pass at the airport', { pos: P });
                    else if (g.police) g.police.crime('theft', P);
                } catch (e) { console.warn('airport police:', e && e.message); }
            }
        }
    }
}

// ------------------------------------------------------------------ installing it
export function installAirport(game) {
    if (!FIELDS.length) return null;
    const list = (game.world.content && game.world.content.airports) || [];
    if (!list.length) return null;
    const L = list[0];
    const ap = new Airport(game, L);
    game.airport = ap;
    // the flight point: the departures kerb, first; its runway (the one nearest the kerb) goes with it
    try {
        const C = game.cities, pts = C && C.points;
        if (pts) {
            let run = null, bd = 1e18;
            for (const r of L.runways) { const d = (r.cx - L.kerb.x) ** 2 + (r.cz - L.kerb.z) ** 2; if (d < bd) { bd = d; run = r; } }
            const y = game.world.groundAt(L.kerb.x, L.kerb.z);
            const pt = { x: L.kerb.x, z: L.kerb.z, y, name: L.name, airport: true, runway: run ? { ax: run.ax, az: run.az, bx: run.bx, bz: run.bz, dx: run.dx, dz: run.dz, len: run.len, w: run.w, y: ap.F.level ?? y } : null };
            const i = pts.findIndex((p) => p.name === L.name);
            if (i >= 0) pts.splice(i, 1);
            pts.unshift(pt);
            if (C.marks) { const k = C.marks.findIndex((m) => m.label === L.name); if (k >= 0) C.marks.splice(k, 1); C.marks.unshift({ x: pt.x, z: pt.z, color: '#ffc837', size: 6, edge: true, cat: 'other', label: pt.name, kind: 'flights to other cities' }); }
        }
    } catch (e) { console.warn('airport flight point:', e && e.message); }
    // a small plane and a helicopter on the general aviation apron
    if (L.ga) addVehicleSpawns(ap.gaRows = [
        { id: 'airport-plane', kind: 'plane', type: 0, x: L.ga.x, z: L.ga.z, yaw: L.ga.yaw, find: 'open', r: 160, label: `Small plane (${L.name})` },
        { id: 'airport-heli', kind: 'heli', type: 0, x: L.ga.x + 60, z: L.ga.z + 30, yaw: 0, find: 'open', r: 160, label: `Helicopter (${L.name})` },
    ]);
    ap.perfName = 'airport';
    game.systems.push(ap);
    return ap;
}
