// Everything flat that people made on the ground, with one material: road strips with
// their markings, junctions, zebra crossings and stop lines, pavements with kerbs,
// turning circles, drives and car parks, the runway and aprons, the pier's deck. Each
// vertex says which layer of the road texture array it shows.
//
// The map is too large to hold all of it at once: the made ground of each 200 m chunk is
// one mesh, built when the chunk comes up and disposed of when it is released
// (regionGround, called by world/city.js). A road's direction is taken from its two nodes: in the city roads lie
// along the axes, outside it they sway, and the same code draws both.

import * as THREE from 'three';
import { ROAD_BY_ID, ROAD, RUNWAY } from './plan.js';
import { RL, RL_LEN } from './textures.js';
import { MINI } from '../core/edition.js';

// (round 20, drive: the vertices go into typed arrays that are kept and used again for the next chunk (GroundBuilder.take
// and release), not into four plain arrays grown number by number and thrown away with every chunk streamed in:
// that was about 20 KB of garbage a frame while driving. pos, nor, uv and lay are views of what is filled so far.)
const GB_POOL = [];
const QUAD_ORDER = [0, 1, 2, 0, 2, 3], UP_N = [0, 1, 0];
export class GroundBuilder {
    constructor() {
        this.cap = 3000; this.n = 0;
        this.P = new Float32Array(this.cap * 3); this.N = new Float32Array(this.cap * 3); this.U = new Float32Array(this.cap * 2); this.L = new Float32Array(this.cap);
    }
    // A builder to fill: one that was given back, or a new one.
    static take() { const b = GB_POOL.pop() || new GroundBuilder(); b.n = 0; return b; }
    // Done with (its numbers have been copied where they are wanted): kept for the next chunk.
    release() { this.n = 0; if (GB_POOL.length < 4 && GB_POOL.indexOf(this) < 0) GB_POOL.push(this); }
    get pos() { return this.P.subarray(0, this.n * 3); }
    get nor() { return this.N.subarray(0, this.n * 3); }
    get uv() { return this.U.subarray(0, this.n * 2); }
    get lay() { return this.L.subarray(0, this.n); }
    grow() {
        const cap = this.cap * 2;
        for (const [k, size] of [['P', 3], ['N', 3], ['U', 2], ['L', 1]]) { const a = new Float32Array(cap * size); a.set(this[k]); this[k] = a; }
        this.cap = cap;
    }
    vert(x, y, z, u, v, layer, nx = 0, ny = 1, nz = 0) {
        if (this.n >= this.cap) this.grow();
        const i = this.n++, P = this.P, N = this.N, U = this.U;
        P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
        N[i * 3] = nx; N[i * 3 + 1] = ny; N[i * 3 + 2] = nz;
        U[i * 2] = u; U[i * 2 + 1] = v;
        this.L[i] = layer;
    }
    // quad from four corners (counter-clockwise seen from above: p0 p1 p2 p3)
    quad(p, uvs, layer, n = UP_N) {
        for (let q = 0; q < 6; q++) { const k = QUAD_ORDER[q]; this.vert(p[k][0], p[k][1], p[k][2], uvs[k][0], uvs[k][1], layer, n[0], n[1], n[2]); }
    }
    // a triangle seen from above, whichever way round its corners are given
    tri(a, b, c, layer, L) {
        const ccw = (b[0] - a[0]) * (-(c[2] - a[2])) - (c[0] - a[0]) * (-(b[2] - a[2])) > 0;
        this.vert(a[0], a[1], a[2], a[0] / L, a[2] / L, layer);
        const p = ccw ? b : c, r = ccw ? c : b;
        this.vert(p[0], p[1], p[2], p[0] / L, p[2] / L, layer);
        this.vert(r[0], r[1], r[2], r[0] / L, r[2] / L, layer);
    }
    geometry() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
        g.setAttribute('aLayer', new THREE.Float32BufferAttribute(this.lay, 1));
        g.computeBoundingSphere();
        return g;
    }
}

const KERB = 0.15;
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const STRIP_LAYER = [RL.AVENUE, RL.STREET, RL.LANE, RL.RURAL, RL.HIGHWAY, RL.DIRT, RL.LANE];
const BULB_R = 8.5;         // a turning circle at the end of a dead-end residential street
const PAD_LAYER = { walk: RL.WALK, asphalt: RL.ASPHALT, parking: RL.PARKING };

// Where an edge's strip ends at one of its nodes: a point on the centre line and the
// line across it. At a junction the cut is square to the road, at the junction's edge; at
// a bend it is the mitre between the two roads. Returns [cx, cz, mx, mz, s], where
// (mx, mz) is how far one metre to the right of the centre line lies, and s how far
// along the edge the cut is from this node.
function endCut(plan, e, node, dx, dz) {
    const rx = -dz, rz = dx;
    if (node.junction) {
        const s = e.ew ? node.hx : node.hz;
        const toB = node.id === e.a ? 1 : -1;
        return [node.x + dx * s * toB, node.z + dz * s * toB, rx, rz, s];
    }
    // the other road here, in the same direction of travel
    const oe = plan.edges[node.edges[0] === e.id ? node.edges[1] : node.edges[0]];
    const on = plan.nodes[oe.a === node.id ? oe.b : oe.a];
    let ox = on.x - node.x, oz = on.z - node.z;
    const ol = Math.hypot(ox, oz); ox /= ol; oz /= ol;
    if (node.id === e.b) { /* the next road leads on from b */ } else { ox = -ox; oz = -oz; }
    let mx = rx + (-oz), mz = rz + ox;
    const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
    const k = 1 / Math.max(0.5, mx * rx + mz * rz);
    return [node.x, node.z, mx * k, mz * k, 0];
}

function strip(gb, plan, e, bulbAt) {
    const nodes = plan.nodes;
    const A = nodes[e.a], B = nodes[e.b];
    const cls = ROAD_BY_ID[e.cls];
    const layer = STRIP_LAYER[e.cls];
    const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len;
    const c0 = endCut(plan, e, A, dx, dz), c1 = endCut(plan, e, B, dx, dz);
    const s0 = c0[4], s1 = e.len - c1[4];
    if (s1 - s0 < 0.2) return;
    const hw = cls.width / 2;
    // flat streets need one quad; sloping ones are followed every 4 m (the height map the cars stand on has a point every 4 m: at 9 m the
    // straight strips cut across a crest or a dip by up to 8 cm, and a car's tyres were that far in the road or above it)
    const rise = Math.abs(B.y - A.y);
    const segs = rise < 0.25 ? 1 : Math.max(2, Math.ceil((s1 - s0) / 4));
    // a point f of the way along (0 at the cut at a, 1 at the cut at b), o metres to the right
    const P = (f, o, y) => [c0[0] + c0[2] * o + (c1[0] + c1[2] * o - c0[0] - c0[2] * o) * f, y, c0[1] + c0[3] * o + (c1[1] + c1[3] * o - c0[1] - c0[3] * o) * f];
    // pavements stop short of a turning circle
    const walkEnd = bulbAt === B.id ? (e.len - BULB_R - s0) / (s1 - s0) : 1, walkStart = bulbAt === A.id ? (BULB_R - s0) / (s1 - s0) : 0;
    for (let k = 0; k < segs; k++) {
        const fa = k / segs, fb = (k + 1) / segs;
        const sa = s0 + (s1 - s0) * fa, sb = s0 + (s1 - s0) * fb;
        const ya = plan.edgeHeight(e, sa / e.len) + 0.03, yb = plan.edgeHeight(e, sb / e.len) + 0.03;
        const va = sa / RL_LEN[layer], vb = sb / RL_LEN[layer];
        // the road runs left (u=0) to right (u=1) of the travel direction a->b
        const L = P(fa, -hw, ya), R = P(fa, hw, ya), L2 = P(fb, -hw, yb), R2 = P(fb, hw, yb);
        gb.quad(orderCCW([L, R, R2, L2]), orderUV([L, R, R2, L2], [[0, va], [1, va], [1, vb], [0, vb]]), layer);
        // pavements and kerbs
        if (cls.walk > 0) {
            const wa = Math.max(fa, walkStart), wb = Math.min(fb, walkEnd);
            if (wb - wa < 0.01) continue;
            const yA = ya + (yb - ya) * (wa - fa) / (fb - fa), yB = ya + (yb - ya) * (wb - fa) / (fb - fa);
            const swa = s0 + (s1 - s0) * wa, swb = s0 + (s1 - s0) * wb;
            for (const side of [-1, 1]) {
                const o0 = hw * side, o1 = (hw + cls.walk) * side;
                const t0 = P(wa, o0, yA + KERB), t1 = P(wa, o1, yA + KERB), t2 = P(wb, o1, yB + KERB), t3 = P(wb, o0, yB + KERB);
                const wuv = (q) => [q[0] / RL_LEN[RL.WALK], q[2] / RL_LEN[RL.WALK]];
                const top = orderCCW([t0, t1, t2, t3]);
                gb.quad(top, top.map(wuv), RL.WALK);
                // kerb face towards the road
                const k0 = P(wa, o0, yA - 0.05), k1 = P(wb, o0, yB - 0.05);
                const fn = [dz * side, 0, -dx * side];
                const face = [k0, k1, t3, t0];
                const fuv = [[swa / 4, 0], [swb / 4, 0], [swb / 4, 0.25], [swa / 4, 0.25]];
                gb.quad(faceOrder(face, fn), faceOrder(fuv, fn, face), RL.KERB, fn);
            }
        }
    }
}

// (round 22) A freeway's one-way carriageway or a ramp (a city's map): a strip of asphalt e.off metres to the right of
// the road's line (the traffic's lanes are there), mitred with the piece that runs on through each end, square at a
// street junction; a white line along each edge and, on a carriageway, the broken line between its two lanes.
function fwEnd(plan, e, node, dx, dz, atB) {
    if (node.junction) return endCut(plan, e, node, dx, dz);
    const rx = -dz, rz = dx;
    const slot = node.arms.indexOf(e.id), pid = slot === 0 ? node.arms[2] : slot === 2 ? node.arms[0] : -1;
    if (pid >= 0) {
        const pe = plan.edges[pid], on = plan.nodes[pe.a === node.id ? pe.b : pe.a];
        let ox = on.x - node.x, oz = on.z - node.z; const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
        if (!atB) { ox = -ox; oz = -oz; }
        if (ox * dx + oz * dz > 0.5) {
            let mx = rx - oz, mz = rz + ox; const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
            const k = 1 / Math.max(0.6, mx * rx + mz * rz);
            return [node.x, node.z, mx * k, mz * k, 0];
        }
    }
    // (a ramp's end on its carriageway, a dead end: square, a little past the point)
    const s = atB ? 0.8 : -0.8;
    return [node.x + dx * s, node.z + dz * s, rx, rz, 0];
}
const FW_WHITE = [[0, 0.83], [1, 0.83], [1, 0.88], [0, 0.88]];
function fwStrip(gb, plan, e) {
    const nodes = plan.nodes, A = nodes[e.a], B = nodes[e.b];
    const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len;
    const c0 = fwEnd(plan, e, A, dx, dz, false), c1 = fwEnd(plan, e, B, dx, dz, true);
    const s0 = c0[4], s1 = e.len - c1[4];
    if (s1 - s0 < 0.2) return;
    const hw = e.hw, off = e.off, lift = e.ramp ? 0.05 : 0.03;
    const rise = Math.abs(B.y - A.y);
    const segs = rise < 0.25 ? 1 : Math.max(2, Math.ceil((s1 - s0) / 4));
    const P = (f, o, y) => [c0[0] + c0[2] * o + (c1[0] + c1[2] * o - c0[0] - c0[2] * o) * f, y, c0[1] + c0[3] * o + (c1[1] + c1[3] * o - c0[1] - c0[3] * o) * f];
    const L = RL_LEN[RL.ASPHALT];
    const band = (fa, fb, o0, o1, ya, yb, layer, uv) => {
        const q = [P(fa, o0, ya), P(fa, o1, ya), P(fb, o1, yb), P(fb, o0, yb)];
        gb.quad(orderCCW(q), uv ? orderUV(q, uv) : orderCCW(q).map((p) => [p[0] / L, p[2] / L]), layer);
    };
    const H = (f) => plan.edgeHeight(e, (s0 + (s1 - s0) * f) / e.len);
    for (let k = 0; k < segs; k++) {
        const fa = k / segs, fb = (k + 1) / segs, ya = H(fa) + lift, yb = H(fb) + lift;
        band(fa, fb, off - hw, off + hw, ya, yb, RL.ASPHALT, null);
        band(fa, fb, off - hw + 0.75, off - hw + 0.93, ya + 0.012, yb + 0.012, RL.CROSS, FW_WHITE);
        band(fa, fb, off + hw - 0.93, off + hw - 0.75, ya + 0.012, yb + 0.012, RL.CROSS, FW_WHITE);
    }
    if (!e.ramp) {
        // the lane line: 3 m of line every 12 m, between the two lanes (3.6 m to the right of the road's line)
        const span = s1 - s0, n = Math.floor(span / 12);
        for (let k = 0; k < n; k++) {
            const fa = (k * 12 + 4) / span, fb = (k * 12 + 7) / span;
            band(fa, fb, 3.52, 3.68, H(fa) + lift + 0.012, H(fb) + lift + 0.012, RL.CROSS, FW_WHITE);
        }
    }
}

function junction(gb, plan, n) {
    if (!n.junction) return;
    const y = n.y - 0.06 + 0.09;
    const hx = Math.max(n.hx, 0.01), hz = Math.max(n.hz, 0.01);
    const full = n.hx > 0.5 && n.hz > 0.5;
    // The four arms: out along each road that is there (a missing one continues the
    // road opposite, or lies along its axis), and how far out the junction reaches.
    const ax = [0, 0, 0, 0], az = [0, 0, 0, 0], sd = [hz, hx, hz, hx], hw = [hx, hz, hx, hz];
    for (let k = 0; k < 4; k++) {
        const ei = n.arms[k];
        if (ei < 0) continue;
        const e = plan.edges[ei], o = plan.nodes[e.a === n.id ? e.b : e.a];
        ax[k] = (o.x - n.x) / e.len; az[k] = (o.z - n.z) / e.len;
        hw[k] = ROAD_BY_ID[e.cls].width / 2;
    }
    for (let k = 0; k < 4; k++) {
        if (n.arms[k] >= 0) continue;
        const op = (k + 2) % 4;
        if (n.arms[op] >= 0) { ax[k] = -ax[op]; az[k] = -az[op]; } else { ax[k] = DIRS[k][0]; az[k] = DIRS[k][1]; }
    }
    // the corner between arm k and the next one round
    const Q = (k) => { const m = (k + 1) % 4; return [n.x + ax[k] * sd[k] + ax[m] * sd[m], n.z + az[k] * sd[k] + az[m] * sd[m]]; };
    if (full) {
        // asphalt: a fan through the ends of the arms and the corners between them
        const L = RL_LEN[RL.ASPHALT];
        const ring = [];
        for (let k = 0; k < 4; k++) {
            const rx = -az[k], rz = ax[k];
            ring.push([n.x + ax[k] * sd[k] - rx * hw[k], y, n.z + az[k] * sd[k] - rz * hw[k]], [n.x + ax[k] * sd[k] + rx * hw[k], y, n.z + az[k] * sd[k] + rz * hw[k]]);
            const q = Q(k); ring.push([q[0], y, q[1]]);
        }
        const c = [n.x, y, n.z];
        for (let k = 0; k < ring.length; k++) {
            const a = ring[k], b = ring[(k + 1) % ring.length];
            if (Math.abs(a[0] - b[0]) + Math.abs(a[2] - b[2]) < 0.01) continue;
            gb.tri(c, a, b, RL.ASPHALT, L);
        }
    }
    // pavements round the junction: corner squares and edges where no road comes in
    let walk = 0;
    for (const ei of n.edges) walk = Math.max(walk, ROAD_BY_ID[plan.edges[ei].cls].walk);
    if (walk > 0 && full) {
        const yt = y + KERB - 0.03;
        const wl = RL_LEN[RL.WALK];
        const sq = (p0, p1, p2, p3) => {
            const q = orderCCW([[p0[0], yt, p0[1]], [p1[0], yt, p1[1]], [p2[0], yt, p2[1]], [p3[0], yt, p3[1]]]);
            gb.quad(q, q.map((p) => [p[0] / wl, p[2] / wl]), RL.WALK);
        };
        for (let k = 0; k < 4; k++) {
            const m = (k + 1) % 4, q = Q(k);
            const a = [q[0] + ax[m] * walk, q[1] + az[m] * walk], b = [q[0] + ax[k] * walk, q[1] + az[k] * walk];
            sq(q, a, [a[0] + ax[k] * walk, a[1] + az[k] * walk], b);
            kerbFace(gb, q, a, y, yt, [-ax[k], 0, -az[k]]);
            kerbFace(gb, q, b, y, yt, [-ax[m], 0, -az[m]]);
        }
        for (let k = 0; k < 4; k++) {
            if (n.arms[k] >= 0) continue;
            const q0 = Q((k + 3) % 4), q1 = Q(k);
            sq(q0, q1, [q1[0] + ax[k] * walk, q1[1] + az[k] * walk], [q0[0] + ax[k] * walk, q0[1] + az[k] * walk]);
            kerbFace(gb, q0, q1, y, yt, [-ax[k], 0, -az[k]]);
        }
    }
    // zebra crossings and stop lines at signalled and urban junctions
    if (n.signal || (n.edges.length >= 3 && walk >= 2)) {
        for (let k = 0; k < 4; k++) {
            const ei = n.arms[k]; if (ei < 0) continue;
            const e = plan.edges[ei], cls = ROAD_BY_ID[e.cls];
            if (e.cls === ROAD.DIRT.id) continue;
            const along0 = sd[k];
            const rx = -az[k], rz = ax[k];   // perpendicular
            const yc = plan.roadHeightOnEdge(e, n.x + ax[k] * (along0 + 2), n.z + az[k] * (along0 + 2)) + 0.045;
            const P = (a, o) => [n.x + ax[k] * a + rx * o, yc, n.z + az[k] * a + rz * o];
            const zebra = [P(along0 + 0.3, -hw[k]), P(along0 + 0.3, hw[k]), P(along0 + 3.3, hw[k]), P(along0 + 3.3, -hw[k])];
            const stripes = Math.round(cls.width / 1.2) / 8;
            if (cls.walk > 0 || n.signal) gb.quad(orderCCW(zebra), orderUV(zebra, [[0, 0.07], [stripes, 0.07], [stripes, 0.72], [0, 0.72]]), RL.CROSS);
            if (n.signal || cls !== ROAD.LANE) {
                // stop line on the arriving half: cars arriving travel -dir; their right is (az, -ax)
                const mx = -ax[k], mz = -az[k], ox = -mz, oz = mx;
                const sign = (ox * rx + oz * rz) > 0 ? 1 : -1;
                const sl = [P(along0 + 3.8, 0), P(along0 + 3.8, sign * hw[k]), P(along0 + 4.25, sign * hw[k]), P(along0 + 4.25, 0)];
                gb.quad(orderCCW(sl), orderUV(sl, [[0, 0.83], [1, 0.83], [1, 0.88], [0, 0.88]]), RL.CROSS);
            }
        }
    }
}

// A turning circle: a disc of asphalt round the end of the street.
function bulb(gb, b) {
    const y = b.y + 0.035, L = RL_LEN[RL.ASPHALT], N = 18;
    const c = [b.x, y, b.z];
    for (let k = 0; k < N; k++) {
        const a0 = k / N * Math.PI * 2, a1 = (k + 1) / N * Math.PI * 2;
        gb.tri(c, [b.x + Math.cos(a0) * BULB_R, y, b.z + Math.sin(a0) * BULB_R], [b.x + Math.cos(a1) * BULB_R, y, b.z + Math.sin(a1) * BULB_R], RL.ASPHALT, L);
    }
}

// A drive, a car park, a forecourt: laid on the terrain, in pieces small enough to follow it.
function pad(gb, plan, p) {
    const layer = PAD_LAYER[p.layer] ?? RL.ASPHALT;
    const nx = Math.max(1, Math.ceil((p.x1 - p.x0) / 4.5)), nz = Math.max(1, Math.ceil((p.z1 - p.z0) / 4.5));
    const L = RL_LEN[layer];
    const uv = (x, z) => {
        if (layer !== RL.PARKING) return [x / L, z / L];
        // one row of bays: the lines run across the row
        return p.alongX ? [x / 12, 0.02 + 0.38 * (z - p.z0) / (p.z1 - p.z0)] : [z / 12, 0.02 + 0.38 * (x - p.x0) / (p.x1 - p.x0)];
    };
    const lift = layer === RL.PARKING ? 0.085 : 0.07;
    const V = (i, j) => { const x = p.x0 + (p.x1 - p.x0) * i / nx, z = p.z0 + (p.z1 - p.z0) * j / nz; return [x, plan.heightAt(x, z) + lift, z]; };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const q = orderCCW([V(i, j), V(i + 1, j), V(i + 1, j + 1), V(i, j + 1)]);
        gb.quad(q, q.map((v) => uv(v[0], v[2])), layer);
    }
}

function runway(gb, plan, content) {
    const r = RUNWAY, y = content.landmarks.runway.y + 0.05;
    const L = RL_LEN[RL.RUNWAY];
    const P = [[r.x0, y, r.z - r.w / 2], [r.x1, y, r.z - r.w / 2], [r.x1, y, r.z + r.w / 2], [r.x0, y, r.z + r.w / 2]];
    // u across (z), v along (x)
    gb.quad(orderCCW(P), orderUV(P, [[0, r.x0 / L], [0, r.x1 / L], [1, r.x1 / L], [1, r.x0 / L]]), RL.RUNWAY);
    const ty = y - 0.01;
    const T = [[r.x0 + 60, ty, r.z - 68], [r.x1 - 60, ty, r.z - 68], [r.x1 - 60, ty, r.z - 50], [r.x0 + 60, ty, r.z - 50]];
    const al = RL_LEN[RL.ASPHALT];
    gb.quad(orderCCW(T), T.map((p) => [p[0] / al, p[2] / al]), RL.ASPHALT);
    for (const xx of [r.x0 + 80, r.x0 + 400, r.x1 - 80]) {
        const C = [[xx - 9, ty, r.z - 50], [xx + 9, ty, r.z - 50], [xx + 9, ty, r.z - r.w / 2], [xx - 9, ty, r.z - r.w / 2]];
        gb.quad(orderCCW(C), C.map((p) => [p[0] / al, p[2] / al]), RL.ASPHALT);
    }
    const A = [[r.x0 + 100, ty, r.z - 110], [r.x0 + 520, ty, r.z - 110], [r.x0 + 520, ty, r.z - 68], [r.x0 + 100, ty, r.z - 68]];
    const pl = RL_LEN[RL.PARKING];
    gb.quad(orderCCW(A), A.map((p) => [p[0] / pl, p[2] / pl]), RL.PARKING);
    // a road from the apron to the nearest street
    const nr = plan.nearestRoad(r.x0 + 300, r.z - 115, 600);
    if (nr) {
        const x0 = r.x0 + 296, x1 = r.x0 + 304;
        const zs = r.z - 110, ze = nr.z;
        const zA = Math.min(zs, ze), zB = Math.max(zs, ze);
        const segs = Math.max(1, Math.ceil((zB - zA) / 4));
        for (let k = 0; k < segs; k++) {
            const za = zA + (zB - zA) * k / segs, zb = zA + (zB - zA) * (k + 1) / segs;
            const ya = plan.heightAt(300 + r.x0, za) + 0.06, yb = plan.heightAt(300 + r.x0, zb) + 0.06;
            const Q = [[x0, ya, za], [x1, ya, za], [x1, yb, zb], [x0, yb, zb]];
            gb.quad(orderCCW(Q), Q.map((p) => [p[0] / al, p[2] / al]), RL.ASPHALT);
        }
        content.landmarks.airportRoad = { x: r.x0 + 300, z0: zA, z1: zB };
    }
}

function pier(gb, plan, p) {
    const y = p.y;
    const P = [[p.x - p.w / 2, y, p.z0], [p.x + p.w / 2, y, p.z0], [p.x + p.w / 2, y, p.z1], [p.x - p.w / 2, y, p.z1]];
    const L = RL_LEN[RL.DECK];
    gb.quad(orderCCW(P), orderUV(P, [[0, p.z0 / L], [p.w / L, p.z0 / L], [p.w / L, p.z1 / L], [0, p.z1 / L]]), RL.DECK);
    // a ramp up from the beach
    const rz0 = p.z0 - 22;
    const yb = Math.max(0.5, plan.heightAt(p.x, rz0)) + 0.05;
    const R = [[p.x - p.w / 2, yb, rz0], [p.x + p.w / 2, yb, rz0], [p.x + p.w / 2, y, p.z0], [p.x - p.w / 2, y, p.z0]];
    gb.quad(orderCCW(R), orderUV(R, [[0, rz0 / L], [p.w / L, rz0 / L], [p.w / L, p.z0 / L], [0, p.z0 / L]]), RL.DECK, [0, 0.98, -0.18]);
    p.rampZ0 = rz0; p.rampY0 = yb;
}

// The made ground of one chunk of the land (its streets, junctions, turning circles and
// pads; the runway and the pier with the static content), as one geometry. Null when
// there is nothing.
// It is made in two parts (part 0: the road strips; part 1: junctions, turning circles and
// pads), each its own geometry, and each part a few roads or junctions a call, so that no
// call is a large piece of work for one frame. Call it until it returns true (the part is
// done); its geometry, if there is any, has then been pushed onto `out`.
const GROUND_BATCH = 8;
export function regionGround(plan, content, ch, part, out) {
    const st = ch.groundWork || (ch.groundWork = { gb: GroundBuilder.take(), i: 0 });
    const gb = st.gb;
    let more = false;
    if (part === 0) {
        if (ch.edges) {
            const isBulb = (n) => n.edges.length === 1 && plan.edges[n.edges[0]].cls === ROAD.RESID.id;
            const end = Math.min(ch.edges.length, st.i + GROUND_BATCH);
            for (; st.i < end; st.i++) {
                const e = ch.edges[st.i];
                const A = plan.nodes[e.a], B = plan.nodes[e.b];
                if (e.fw) fwStrip(gb, plan, e); else strip(gb, plan, e, isBulb(A) ? e.a : isBulb(B) ? e.b : -1);
            }
            more = st.i < ch.edges.length;
        }
    } else if (ch.edges) {
        // junctions, then turning circles, then pads: one list, a batch of it a call
        const nn = ch.nodes.length, nb = ch.bulbs.length, total = nn + nb + ch.pads.length;
        const end = Math.min(total, st.i + GROUND_BATCH * 2);
        for (; st.i < end; st.i++) {
            const i = st.i;
            if (i < nn) junction(gb, plan, ch.nodes[i]);
            else if (i < nn + nb) bulb(gb, ch.bulbs[i - nn]);
            else pad(gb, plan, ch.pads[i - nn - nb]);
        }
        more = st.i < total;
    } else {
        // the static content
        if (content.landmarks.runway) runway(gb, plan, content);
        if (content.landmarks.pier) pier(gb, plan, content.landmarks.pier);
        for (const p of ch.pads) pad(gb, plan, p);
    }
    if (more) return false;
    if (part === 0 && ch.edges) { st.i = 0; return true; }        // (the junctions go into the same builder)
    ch.groundWork = null;
    if (gb.n) out.push(gb); else gb.release();
    return true;
}

// The road surface of every chunk on screen in one mesh, so one draw call: each chunk
// takes a range of a large vertex buffer and gives it back when it is released (its
// vertices are zeroed: triangles of no size, nothing to draw). Only the range that
// changed is sent to the graphics card. If the buffer is full it grows (once or twice
// a game at most: it starts at about what the draw distance needs).
// (normals as bytes, the layer as a byte: 24 bytes a vertex instead of 36)
const SLAB_ATTRS = [['position', 3, Float32Array, false], ['normal', 3, Int8Array, true], ['uv', 2, Float32Array, false], ['aLayer', 1, Uint8Array, false]];
export class GroundSlab {
    constructor(material, capacity) {
        this.material = material;
        this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
        this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.receiveShadow = true;
        this.used = 0; this.peak = 0; this.grown = 0;
        this.alloc(Math.ceil(capacity / 3) * 3, null);
    }

    alloc(cap, old) {
        const g = new THREE.BufferGeometry();
        for (const [name, size, Arr, norm] of SLAB_ATTRS) {
            const a = new THREE.BufferAttribute(new Arr(cap * size), size, norm);
            a.setUsage(THREE.DynamicDrawUsage);
            if (old) a.array.set(old.attributes[name].array);
            g.setAttribute(name, a);
        }
        if (old) { g.setDrawRange(0, old.drawRange.count); old.dispose(); this.free.push([this.cap, cap - this.cap]); this.merge(); }
        else { g.setDrawRange(0, 0); this.free = [[0, cap]]; }
        this.cap = cap;
        this.mesh.geometry = g;
    }

    // Free ranges in order, neighbours joined.
    merge() {
        const f = this.free;
        f.sort((a, b) => a[0] - b[0]);
        for (let k = f.length - 2; k >= 0; k--) if (f[k][0] + f[k][1] === f[k + 1][0]) { f[k][1] += f[k + 1][1]; f.splice(k + 1, 1); }
    }

    // A chunk's road surface (a GroundBuilder): returns its range [start, count].
    add(gb) {
        const n = gb.n;
        let k = this.free.findIndex((r) => r[1] >= n);
        if (k < 0) { this.grown++; this.alloc(Math.ceil(Math.max(this.cap * 1.5, this.cap + n * 4) / 3) * 3, this.mesh.geometry); k = this.free.findIndex((r) => r[1] >= n); }
        const r = this.free[k], start = r[0];
        r[0] += n; r[1] -= n;
        if (!r[1]) this.free.splice(k, 1);
        const g = this.mesh.geometry, src = [gb.pos, gb.nor, gb.uv, gb.lay];
        SLAB_ATTRS.forEach(([name, size], i) => {
            const a = g.attributes[name];
            if (name === 'normal') { const arr = a.array, s = src[i], o = start * 3; for (let k = 0; k < s.length; k++) arr[o + k] = Math.round(s[k] * 127); }
            else a.array.set(src[i], start * size);
            a.addUpdateRange(start * size, n * size);
            a.needsUpdate = true;
        });
        if (start + n > g.drawRange.count) g.setDrawRange(0, start + n);
        this.used += n; if (this.used > this.peak) this.peak = this.used;
        return [start, n];
    }

    remove(range) {
        const [start, n] = range, g = this.mesh.geometry, a = g.attributes.position;
        a.array.fill(0, start * 3, (start + n) * 3);
        a.addUpdateRange(start * 3, n * 3);
        a.needsUpdate = true;
        this.free.push([start, n]);
        this.merge();
        this.used -= n;
        // the end of what is drawn: the start of a free range that runs to the end
        const last = this.free[this.free.length - 1];
        g.setDrawRange(0, last && last[0] + last[1] === this.cap ? last[0] : this.cap);
    }
}

function kerbFace(gb, a, b, y0, y1, n) {
    const face = [[a[0], y0 - 0.05, a[1]], [b[0], y0 - 0.05, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]];
    gb.quad(faceOrder(face, n), faceOrder([[0, 0], [1, 0], [1, 0.25], [0, 0.25]], n, face), RL.KERB, n);
}

// Reorder a horizontal quad so that it winds counter-clockwise seen from above (+y),
// which is front-facing for three.js.
function isCCW(p) {
    // signed area in x-z with z pointing towards the viewer's down: use (x, -z)
    let a = 0;
    for (let i = 0; i < 4; i++) { const q = p[i], r = p[(i + 1) % 4]; a += q[0] * (-r[2]) - r[0] * (-q[2]); }
    return a > 0;
}
function orderCCW(p) { return isCCW(p) ? p : [p[0], p[3], p[2], p[1]]; }
function orderUV(p, uv) { return isCCW(p) ? uv : [uv[0], uv[3], uv[2], uv[1]]; }
// Vertical quads: make the winding face along n.
function faceFront(face, n) {
    const ax = face[1][0] - face[0][0], ay = face[1][1] - face[0][1], az = face[1][2] - face[0][2];
    const bx = face[2][0] - face[0][0], by = face[2][1] - face[0][1], bz = face[2][2] - face[0][2];
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    return cx * n[0] + cy * n[1] + cz * n[2] > 0;
}
function faceOrder(arr, n, faceRef) {
    const f = faceRef || arr;
    return faceFront(f, n) ? arr : [arr[0], arr[3], arr[2], arr[1]];
}

// (round 30, nature) The wear of a used street, worked out per pixel from where it is (Light and Full; the Mini
// edition keeps the shader it had, word for word):
//   asphalt   a large-scale mottle; lane paint worn through in patches and dulled; wheel tracks polished darker in
//             every lane and an oily strip down its middle; cut-and-patched rectangles (some fresh and black, some
//             old and grey) with a dark seam; a network of fine cracks in some stretches; oil stains
//   pavement  a mottle, stains, chewing gum, fallen leaves (fewer in a dry city: GROUND_WEAR.leafy)
//   kerb      grime along its foot, chipped paint on its face
//   wet       puddles gather in the gutters and the patches as well as the dips, and in the rain rings spread on
//             them (and, weaker, on all wet ground)
// No texture is added: the road texture and the detail noise the material already reads. Fine marks fade out from
// 30 to 70 m, so nothing shimmers far off.
export const GROUND_WEAR = { leafy: { value: 1 } };
const WEAR_GLSL = /* glsl */`
    {
        float Ly = floor(vLayer + 0.5);
        float dCam = distance(vWP2, cameraPosition);
        float nearF = 1.0 - smoothstep(30.0, 70.0, dCam);
        vec2 wp = vWP2.xz;
        float co = texture2D(uDetail, wp / 41.0).g;
        float fi = texture2D(uDetail, wp * 0.73).r;
        bool asph = Ly < 4.5 || abs(Ly - 9.0) < 0.5 || abs(Ly - 12.0) < 0.5;
        bool stripL = Ly < 3.5 || abs(Ly - 12.0) < 0.5;
        if (asph) {
            rt.rgb *= 0.88 + 0.24 * co;
            float lum = dot(rt.rgb, vec3(0.3333));
            float paint = smoothstep(0.36, 0.55, lum);
            float worn = smoothstep(0.6, 0.76, texture2D(uDetail, wp / 3.1).g * 0.75 + fi * 0.4 + 0.25 * co);
            rt.rgb = mix(rt.rgb, vec3(0.24, 0.24, 0.25) * (0.9 + 0.2 * co), paint * worn * 0.9);
            rt.rgb = mix(rt.rgb, rt.rgb * vec3(0.88, 0.86, 0.82), paint * 0.55);
            if (stripL) {
                // the class's width, lanes each way and lane width, by layer (world/plan.js ROAD)
                vec3 RW = Ly < 0.5 ? vec3(18.4, 2.0, 3.4) : Ly < 1.5 ? vec3(11.6, 1.0, 3.4) : Ly < 2.5 ? vec3(7.0, 1.0, 3.1) : Ly < 3.5 ? vec3(8.0, 1.0, 3.5) : vec3(17.0, 2.0, 3.6);
                float off = abs(vRUv.x - 0.5) * RW.x, lx = off / RW.z;
                gutter = smoothstep(RW.x * 0.5 - 1.3, RW.x * 0.5 - 0.15, off);
                if (lx < RW.y) {
                    float fl = (fract(lx) - 0.5) * RW.z;
                    float trk = exp(-pow((abs(fl) - 0.85) / 0.28, 2.0));
                    float mid = exp(-pow(fl / 0.32, 2.0)) * smoothstep(0.35, 0.7, texture2D(uDetail, wp / 1.7).g + 0.2 * co);
                    rt.rgb *= 1.0 - 0.09 * trk - 0.16 * mid;
                    polish = trk;
                }
                float vm = vRUv.y * 12.0;
                vec2 cell = vec2(floor(vRUv.x * 2.0), floor(vm / 6.0));
                float h = fract(sin(dot(cell + floor(wp / 97.0) * 7.0, vec2(12.9898, 78.233))) * 43758.5453);
                if (h < 0.26) {
                    vec2 f = vec2(fract(vRUv.x * 2.0), fract(vm / 6.0));
                    float h2 = fract(h * 91.7);
                    vec2 lo = vec2(0.1 + 0.3 * h2, 0.08 + 0.3 * fract(h2 * 7.1)), hi = vec2(0.55 + 0.38 * fract(h2 * 3.3), 0.5 + 0.42 * fract(h2 * 5.9));
                    float inP = step(lo.x, f.x) * step(f.x, hi.x) * step(lo.y, f.y) * step(f.y, hi.y);
                    vec2 em = min(f - lo, hi - f) * vec2(RW.x * 0.5, 6.0);
                    float e = min(em.x, em.y);
                    // (a patch covers the paint: the asphalt's own tone, darker when fresh, a little greyer when old)
                    vec3 base = mix(rt.rgb, vec3(0.24, 0.24, 0.25) * (0.9 + 0.2 * co), paint);
                    vec3 pc = h < 0.11 ? base * 0.62 : mix(base, vec3(dot(base, vec3(0.3333))), 0.6) * 1.18;
                    rt.rgb = mix(rt.rgb, pc * (0.9 + 0.2 * fi), inP * 0.85);
                    rt.rgb *= 1.0 - inP * (1.0 - smoothstep(0.03, 0.09, e)) * 0.55 * nearF;
                    patchW = inP;
                }
            }
            float r = abs(texture2D(uDetail, wp / 9.0).g - 0.5);
            float cm = smoothstep(0.52, 0.66, texture2D(uDetail, wp / 57.0 + 0.37).g);
            rt.rgb *= 1.0 - (1.0 - smoothstep(0.004, 0.02, r)) * cm * nearF * 0.55;
            float oil = smoothstep(0.74, 0.82, texture2D(uDetail, wp / 2.3 + 0.61).g) * smoothstep(0.5, 0.7, co);
            rt.rgb *= 1.0 - oil * 0.38;
        } else if (abs(Ly - 6.0) < 0.5) {
            rt.rgb *= 0.9 + 0.2 * co;
            rt.rgb *= 1.0 - smoothstep(0.64, 0.8, texture2D(uDetail, wp / 11.0 + 0.21).g) * 0.12;
            vec2 gc = floor(wp * 3.3);
            float gh = fract(sin(dot(gc, vec2(41.3, 289.1))) * 15731.7);
            float gum = step(0.962, gh) * (1.0 - smoothstep(0.07, 0.12, length(fract(wp * 3.3) - 0.5))) * nearF;
            rt.rgb = mix(rt.rgb, vec3(0.3, 0.3, 0.31), gum * 0.65);
            vec2 lc = floor(wp * 2.0);
            float lh = fract(sin(dot(lc, vec2(17.1, 113.7))) * 24634.6), la = lh * 6.283;
            vec2 lf = mat2(cos(la), -sin(la), sin(la), cos(la)) * (fract(wp * 2.0) - 0.5);
            float leaf = step(1.0 - 0.025 * uLeafy, lh) * (1.0 - smoothstep(0.6, 1.0, length(lf * vec2(7.0, 13.0)))) * nearF;
            rt.rgb = mix(rt.rgb, mix(vec3(0.3, 0.19, 0.08), vec3(0.45, 0.34, 0.12), fract(lh * 13.0)), leaf * 0.85);
        } else if (abs(Ly - 7.0) < 0.5) {
            rt.rgb *= 1.0 - (1.0 - smoothstep(0.0, 0.09, vRUv.y)) * 0.4 * (0.6 + 0.4 * co);
            rt.rgb = mix(rt.rgb, rt.rgb * 1.18, step(0.82, texture2D(uDetail, wp * 1.3).r) * step(0.12, vRUv.y) * 0.5);
        }
    }`;
// rings in the rain, on a grid of 0.6 m cells (one ring at a time in each)
const RIPPLE_GLSL = /* glsl */`
    if (uRain > 0.01 && uWet > 0.2) {
        vec2 wp = vWP2.xz, c = floor(wp / 0.6);
        float h = fract(sin(dot(c, vec2(27.17, 91.3))) * 43758.5453);
        float t = fract(uTime * 0.85 + h);
        vec2 d = wp - (c + 0.5) * 0.6;
        float dl = length(d) + 1e-4, R = t * 0.28;
        float ring = exp(-pow((dl - R) / 0.025, 2.0)) * (1.0 - t) * step(fract(h * 17.3), uRain);
        rip = d / dl * ring * 0.9 * mix(0.25, 1.0, puddle) * (1.0 - smoothstep(10.0, 30.0, distance(vWP2, cameraPosition)));
    }`;
export function groundMaterial(roadTex) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    mat.userData.uWet = { value: 0 };
    mat.userData.uDetail = { value: null };
    if (!MINI) { mat.userData.uRain = { value: 0 }; mat.userData.uTime = { value: 0 }; }
    mat.onBeforeCompile = MINI ? groundCompileMini(mat, roadTex) : (sh) => {
        sh.uniforms.uRoad = { value: roadTex };
        sh.uniforms.uWet = mat.userData.uWet;
        sh.uniforms.uDetail = mat.userData.uDetail;
        sh.uniforms.uRain = mat.userData.uRain;
        sh.uniforms.uTime = mat.userData.uTime;
        sh.uniforms.uLeafy = GROUND_WEAR.leafy;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute float aLayer;\nvarying float vLayer;\nvarying vec2 vRUv;\nvarying vec3 vWP2;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLayer = aLayer;\nvRUv = uv;')
            .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP2 = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                uniform highp sampler2DArray uRoad; uniform float uWet; uniform sampler2D uDetail; uniform float uRain; uniform float uTime; uniform float uLeafy;
                varying float vLayer; varying vec2 vRUv; varying vec3 vWP2;
                float puddle; vec2 rip;`)
            .replace('#include <map_fragment>', `
                vec4 rt = texture(uRoad, vec3(vRUv, floor(vLayer + 0.5)));
                float gutter = 0.0, polish = 0.0, patchW = 0.0;
                rip = vec2(0.0);
                ${WEAR_GLSL}
                float pn = texture2D(uDetail, vWP2.xz / 19.0).g + 0.14 * gutter + 0.06 * patchW;
                puddle = smoothstep(0.6, 0.68, pn) * uWet * step(vLayer, 4.5);
                vec3 rc = rt.rgb * (1.0 - 0.32 * uWet);
                rc = mix(rc, rc * 0.45, puddle);
                diffuseColor.rgb *= rc;
                ${RIPPLE_GLSL}`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.92 - 0.1 * polish, 0.42 - 0.12 * polish, uWet), 0.04, puddle);')
            .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.0;')
            .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * vec3(rip.x, 0.0, rip.y));');
    };
    return mat;
}
// (the Mini edition's ground: the shader as it was before round 30)
function groundCompileMini(mat, roadTex) {
    return (sh) => {
        sh.uniforms.uRoad = { value: roadTex };
        sh.uniforms.uWet = mat.userData.uWet;
        sh.uniforms.uDetail = mat.userData.uDetail;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute float aLayer;\nvarying float vLayer;\nvarying vec2 vRUv;\nvarying vec3 vWP2;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLayer = aLayer;\nvRUv = uv;')
            .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP2 = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                uniform highp sampler2DArray uRoad; uniform float uWet; uniform sampler2D uDetail;
                varying float vLayer; varying vec2 vRUv; varying vec3 vWP2;
                float puddle;`)
            .replace('#include <map_fragment>', `
                vec4 rt = texture(uRoad, vec3(vRUv, floor(vLayer + 0.5)));
                float pn = texture2D(uDetail, vWP2.xz / 19.0).g;
                puddle = smoothstep(0.6, 0.68, pn) * uWet * step(vLayer, 4.5);
                vec3 rc = rt.rgb * (1.0 - 0.32 * uWet);
                rc = mix(rc, rc * 0.45, puddle);
                diffuseColor.rgb *= rc;`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.92, 0.42, uWet), 0.04, puddle);')
            .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.0;');
    };
}
