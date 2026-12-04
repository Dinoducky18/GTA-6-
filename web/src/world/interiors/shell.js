// The walls of an open building. The city draws a building as one box whose shader
// paints the windows; a building the player is near (or one that has been damaged) is
// drawn instead from this file: the same box cut into pieces by the same shader, with
// real openings where a window or a door is, where glass has been shot out and where a
// section of wall has fallen; panes of real glass; and, behind the openings, the inside
// faces of the walls, the floors and ceilings, the stair core and the stairs.
//
// Outer walls use the city's own facade material (positions in the unit box the shader
// expects), so a cut wall looks exactly like the box it replaces. Everything inside
// uses the interior material (material.js) in world coordinates.

import * as THREE from 'three';
import { FACE_N, FACE_T, WALL_T, facePoint } from './layout.js';
import { layoutOf, slabGrid } from './damage.js';

// ------------------------------------------------------------------ a growing mesh
export class GeoBuf {
    constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.i = []; this.uv = null; this.layer = 0; }
    get count() { return this.p.length / 3; }
    vert(x, y, z, nx, ny, nz, r, g, b, e = 0) {
        this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(r, g, b); this.m.push(0, 0.8, this.layer, e);
        return this.p.length / 3 - 1;
    }
    // a quad given by four corners in order (counter-clockwise seen from where its normal points)
    quad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz, col, e = 0, k = 1) {
        const r = ((col >> 16) & 255) / 255, g = ((col >> 8) & 255) / 255, b = (col & 255) / 255;
        const lr = (r <= 0.04045 ? r / 12.92 : ((r + 0.055) / 1.055) ** 2.4) * k, lg = (g <= 0.04045 ? g / 12.92 : ((g + 0.055) / 1.055) ** 2.4) * k, lb = (b <= 0.04045 ? b / 12.92 : ((b + 0.055) / 1.055) ** 2.4) * k;
        const v = this.vert(ax, ay, az, nx, ny, nz, lr, lg, lb, e);
        this.vert(bx, by, bz, nx, ny, nz, lr, lg, lb, e); this.vert(cx, cy, cz, nx, ny, nz, lr, lg, lb, e); this.vert(dx, dy, dz, nx, ny, nz, lr, lg, lb, e);
        this.i.push(v, v + 1, v + 2, v, v + 2, v + 3);
    }
    // horizontal rectangle at height y, facing up (or down)
    flat(x0, z0, x1, z1, y, col, up = true, e = 0, k = 1) {
        if (x1 - x0 < 0.01 || z1 - z0 < 0.01) return;
        if (up) this.quad(x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0, 0, 1, 0, col, e, k);
        else this.quad(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1, 0, -1, 0, col, e, k);
    }
    // vertical rectangle from (x0, z0) to (x1, z1) between y0 and y1; the normal points to the left of the direction of travel
    wall(x0, z0, x1, z1, y0, y1, col, e = 0, k = 1) {
        const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz);
        if (l < 0.005 || y1 - y0 < 0.005) return;
        const nx = dz / l, nz = -dx / l;
        this.quad(x0, y0, z0, x0, y1, z0, x1, y1, z1, x1, y0, z1, nx, 0, nz, col, e, k);
    }
    // an axis-aligned box; faces: bit 0 -x, 1 +x, 2 -z, 3 +z, 4 bottom, 5 top
    box(x0, y0, z0, x1, y1, z1, col, faces = 63, e = 0) {
        if (faces & 1) this.wall(x0, z1, x0, z0, y0, y1, col, e);
        if (faces & 2) this.wall(x1, z0, x1, z1, y0, y1, col, e);
        if (faces & 4) this.wall(x0, z0, x1, z0, y0, y1, col, e);
        if (faces & 8) this.wall(x1, z1, x0, z1, y0, y1, col, e);
        if (faces & 16) this.flat(x0, z0, x1, z1, y0, col, false, e, 0.7);
        if (faces & 32) this.flat(x0, z0, x1, z1, y1, col, true, e);
    }
    geometry() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
        g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3));
        g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3));
        g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(this.m), 4));
        if (this.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2));
        g.setIndex(this.count > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1));
        g.computeBoundingSphere();
        return g;
    }
}

// r minus h, as up to four rectangles [x0, z0, x1, z1]
export function subRect(r, h, out) {
    const [x0, z0, x1, z1] = r;
    if (!h || h[0] >= x1 || h[2] <= x0 || h[1] >= z1 || h[3] <= z0) { out.push(r); return out; }
    const hx0 = Math.max(x0, h[0]), hx1 = Math.min(x1, h[2]), hz0 = Math.max(z0, h[1]), hz1 = Math.min(z1, h[3]);
    if (hx0 > x0) out.push([x0, z0, hx0, z1]);
    if (hx1 < x1) out.push([hx1, z0, x1, z1]);
    if (hz0 > z0) out.push([hx0, z0, hx1, hz0]);
    if (hz1 < z1) out.push([hx0, hz1, hx1, z1]);
    return out;
}

// Which openings of a section are cut through: the real doors always, the windows when
// the storey is lived in (real) or when their glass is gone.
function cutsOf(cell, glassBits, real, far) {
    const cuts = [];
    for (let i = 0; i < cell.ops.length; i++) {
        const op = cell.ops[i];
        if (op.door) { if (!far || op.door.broken) cuts.push(op); } else if (op.kind === 'win' || op.kind === 'shopwin') { if (real || (glassBits >> i) & 1) cuts.push(op); }
    }
    return cuts;
}

// ------------------------------------------------------------------ the outer walls
// One part of a building as the facade material draws it. real: Set of storeys (global
// indices) whose windows are open; D: its damage or null; far: seen from a distance
// (doors stay painted). Returns { geo, glass } (glass in world coordinates, or null).
// A list of numbers that grows in a typed array and is used again (buildPartShell).
class NumList {
    constructor(T, n) { this.a = new T(n); this.n = 0; }
    add3(x, y, z) {
        let a = this.a;
        if (this.n + 3 > a.length) { a = new a.constructor(a.length * 2); a.set(this.a); this.a = a; }
        a[this.n] = x; a[this.n + 1] = y; a[this.n + 2] = z; this.n += 3;
    }
}
const POS = new NumList(Float32Array, 3 * 4096), NOR = new NumList(Float32Array, 3 * 4096), IDX = new NumList(Uint32Array, 6 * 2048);

export function buildPartShell(B, k, D, real, far) {
    const lay = layoutOf(B);
    const p = B.parts[k], b = p.b, L = lay.parts[k];
    const nSt = L.st.length;
    const left = D ? D.left(B, k) : nSt;
    if (left <= 0) return null;
    // (round 22: the lists are three typed arrays kept from one building to the next. They were plain lists that
    // grew number by number and were thrown away with every wall: a few kilobytes of garbage for every building passed)
    const pos = POS, nor = NOR, idx = IDX;
    pos.n = 0; nor.n = 0; idx.n = 0;
    const h = b.h, bury = b.bury, W = b.w, Dp = b.d;
    const gl = new GeoBuf();
    const vert = (f, a, y) => {
        const ly = (y + bury) / h;
        let lx, lz;
        if (f === 0) { lx = a / W - 0.5; lz = -0.5; } else if (f === 1) { lx = 0.5; lz = a / Dp - 0.5; } else if (f === 2) { lx = -(a / W - 0.5); lz = 0.5; } else { lx = -0.5; lz = -(a / Dp - 0.5); }
        pos.add3(lx, ly, lz); nor.add3(FACE_N[f][0], 0, FACE_N[f][1]);
        return pos.n / 3 - 1;
    };
    const quad = (f, a0, a1, y0, y1) => {
        if (a1 - a0 < 0.004 || y1 - y0 < 0.004) return;
        const v = vert(f, a0, y0); vert(f, a0, y1); vert(f, a1, y1); vert(f, a1, y0);
        idx.add3(v, v + 1, v + 2); idx.add3(v, v + 2, v + 3);
    };
    const topY = left < nSt ? L.st[left].y : p.H;
    const pt = {};
    const pane = (f, op) => {
        // a pane of glass a little inside the wall
        const A = facePoint(b, f, op.a0, -0.07, pt), ax = A.x, az = A.z, Bp = facePoint(b, f, op.a1, -0.07, pt);
        gl.quad(ax, p.g + op.y0, az, ax, p.g + op.y1, az, Bp.x, p.g + op.y1, Bp.z, Bp.x, p.g + op.y0, Bp.z, FACE_N[f][0], 0, FACE_N[f][1], 0xffffff);
    };
    for (let f = 0; f < 4; f++) {
        const F = L.faces[f], Wf = F.Wf;
        quad(f, 0, Wf, -bury, 0);
        let runY = 0;          // the foot of the run of untouched storeys below the current one
        for (let s = 0; s < left; s++) {
            const st = L.st[s], row = F.rows[s];
            const isReal = !!(real && p.s0 !== undefined && real.has(p.s0 + s));
            let touched = isReal;
            if (!touched && D) for (let ci = row.start; ci < row.start + row.n; ci++) if (D.hp[ci] === 0 || D.glass[ci]) { touched = true; break; }
            if (!touched && k === 0 && s === 0) for (const d of B.doors) if (d.f === f && (!far || d.broken)) { touched = true; break; }
            const y1 = s + 1 < nSt ? L.st[s + 1].y : p.H;
            if (!touched) continue;
            if (st.y > runY) quad(f, 0, Wf, runY, st.y);
            runY = y1;
            for (let i = 0; i < row.cells.length; i++) {
                const cell = row.cells[i], ci = row.start + i;
                if (D && D.hp[ci] === 0) continue;
                const bits = D ? D.glass[ci] : 0;
                const cuts = cutsOf(cell, bits, isReal, far);
                let a = cell.a0;
                for (const op of cuts) {
                    quad(f, a, op.a0, st.y, y1);
                    quad(f, op.a0, op.a1, st.y, op.y0);
                    quad(f, op.a0, op.a1, op.y1, y1);
                    a = op.a1;
                }
                quad(f, a, cell.a1, st.y, y1);
                // glass in the open windows that are not broken
                for (let o = 0; o < cell.ops.length; o++) {
                    const op = cell.ops[o];
                    if (op.door || !(op.kind === 'win' || op.kind === 'shopwin')) continue;
                    if (isReal && !((bits >> o) & 1)) pane(f, op);
                }
            }
        }
        if (topY > runY) quad(f, 0, Wf, runY, topY);
    }
    // the roof, in pieces so that holes can be left in it
    if (left === nSt && !(D && D.cut >= 0 && (p.s0 === undefined || D.cut <= p.s0 + nSt))) {
        const sTop = p.s0 !== undefined ? p.s0 + nSt - 1 : -1;
        const slab = D && sTop >= 0 ? D.slabs[sTop] : null;
        const push = (x0, z0, x1, z1) => {
            const v = pos.n / 3;
            pos.add3(x0, 1, z0); pos.add3(x0, 1, z1); pos.add3(x1, 1, z1); pos.add3(x1, 1, z0);
            nor.add3(0, 1, 0); nor.add3(0, 1, 0); nor.add3(0, 1, 0); nor.add3(0, 1, 0);
            idx.add3(v, v + 1, v + 2); idx.add3(v, v + 2, v + 3);
        };
        const hole = B.core && B.roofStair && k === B.roofPart ? B.core.flights[B.core.flights.length - 1].lane : null;
        if (!slab && !hole) push(-0.5, -0.5, 0.5, 0.5);
        else {
            const g = slabGrid(B, sTop);
            const ux = (x) => (x - b.x) / W, uz = (z) => (z - b.z) / Dp;
            const tmp = [];
            for (let j = 0; j < g.gz; j++) for (let i = 0; i < g.gx; i++) {
                if (slab && !slab[j * g.gx + i]) continue;
                // the outer pieces reach the edge of the box
                const r = [i === 0 ? p.x0 : g.x0 + i * g.cw, j === 0 ? p.z0 : g.z0 + j * g.cd, i === g.gx - 1 ? p.x1 : g.x0 + (i + 1) * g.cw, j === g.gz - 1 ? p.z1 : g.z0 + (j + 1) * g.cd];
                tmp.length = 0;
                subRect(r, hole ? [hole.x0, hole.z0, hole.x1, hole.z1] : null, tmp);
                for (const q of tmp) push(ux(q[0]), uz(q[1]), ux(q[2]), uz(q[3]));
            }
        }
    }
    if (!idx.n) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos.a.subarray(0, pos.n)), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor.a.subarray(0, nor.n)), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.n / 3 * 2), 2));
    geo.setIndex(pos.n / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(idx.a.subarray(0, idx.n)), 1) : new THREE.BufferAttribute(new Uint16Array(idx.a.subarray(0, idx.n)), 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 0.9);
    return { geo, glass: gl.count ? gl.geometry() : null };
}

// ------------------------------------------------------------------ inside one storey
// The inside faces of the outer walls, the reveals of the openings, the floor, the
// ceiling and the stair core of storey s. opts: { real, far, floorCol, ceilCol, wallCol }
export function buildStoreyStructure(B, s, D, opts, G = new GeoBuf()) {
    const lay = layoutOf(B);
    const st = B.storeys[s], k = st.part, p = B.parts[k], b = p.b, L = lay.parts[k];
    const n = B.storeys.length;
    const fl = st.floor;
    const top = s + 1 < n ? B.storeys[s + 1].floor : B.top;
    const open = D && D.cut >= 0 && s === D.cut - 1;       // the storey above has fallen: no ceiling
    const ceil = top - 0.28;
    const wallCol = opts.wallCol ?? p.mat.inner, frame = p.geom.frame ?? 0xdddddd;
    const pt = {}, pt2 = {};
    // inside faces of the outer walls and the reveals
    for (let f = 0; f < 4; f++) {
        G.layer = opts.wallLayer || 0;
        const F = L.faces[f], row = F.rows[st.si];
        const nx = FACE_N[f][0], nz = FACE_N[f][1];
        const inner = (a0, a1, y0, y1) => {
            if (a1 - a0 < 0.004 || y1 - y0 < 0.004) return;
            const A = facePoint(b, f, a0, -WALL_T, pt), ax = A.x, az = A.z, Bp = facePoint(b, f, a1, -WALL_T, pt);
            G.quad(Bp.x, y0, Bp.z, Bp.x, y1, Bp.z, ax, y1, az, ax, y0, az, -nx, 0, -nz, wallCol);
        };
        const y0 = p.g + st.y, y1 = Math.min(s + 1 < n && B.storeys[s + 1].part === k ? p.g + L.st[st.si + 1].y : p.g + p.H, open ? top : 1e9);
        for (let i = 0; i < row.cells.length; i++) {
            const cell = row.cells[i], ci = row.start + i;
            if (D && D.hp[ci] === 0) continue;
            const cuts = cutsOf(cell, D ? D.glass[ci] : 0, opts.real, opts.far);
            let a = cell.a0;
            for (const op of cuts) {
                inner(a, op.a0, y0, y1);
                inner(op.a0, op.a1, y0, p.g + op.y0);
                inner(op.a0, op.a1, p.g + op.y1, y1);
                a = op.a1;
                G.layer = 0;
                // the reveal: sill, head and the two sides, from the outside face to the inside one
                const A = facePoint(b, f, op.a0, 0, pt), ax = A.x, az = A.z, Bq = facePoint(b, f, op.a1, 0, pt2);
                const ix = -nx * WALL_T, iz = -nz * WALL_T, oy0 = p.g + op.y0, oy1 = p.g + op.y1;
                G.quad(ax, oy0, az, ax + ix, oy0, az + iz, Bq.x + ix, oy0, Bq.z + iz, Bq.x, oy0, Bq.z, 0, 1, 0, frame);
                G.quad(ax, oy1, az, Bq.x, oy1, Bq.z, Bq.x + ix, oy1, Bq.z + iz, ax + ix, oy1, az + iz, 0, -1, 0, frame, 0, 0.8);
                G.quad(ax, oy0, az, ax, oy1, az, ax + ix, oy1, az + iz, ax + ix, oy0, az + iz, FACE_T[f][0], 0, FACE_T[f][1], frame, 0, 0.9);
                G.quad(Bq.x, oy0, Bq.z, Bq.x + ix, oy0, Bq.z + iz, Bq.x + ix, oy1, Bq.z + iz, Bq.x, oy1, Bq.z, -FACE_T[f][0], 0, -FACE_T[f][1], frame, 0, 0.9);
                G.layer = opts.wallLayer || 0;
            }
            inner(a, cell.a1, y0, y1);
        }
    }
    // the floor: the ground itself on the first storey, otherwise the pieces of the slab below that are left
    const rx0 = p.x0 + WALL_T, rx1 = p.x1 - WALL_T, rz0 = p.z0 + WALL_T, rz1 = p.z1 - WALL_T;
    const tmp = [];
    const fcol = opts.floorCol ?? 0x8a8478, ccol = opts.ceilCol ?? 0xe8e6e0;
    const core = B.core;
    const holeOf = (ss) => (core && core.flights[ss] ? core.flights[ss].lane : null);
    G.layer = opts.floorLayer || 0;
    if (s === 0) G.flat(rx0, rz0, rx1, rz1, fl + 0.012, fcol);
    else {
        const g = slabGrid(B, s - 1), slab = D ? D.slabs[s - 1] : null, hole = holeOf(s - 1);
        for (let j = 0; j < g.gz; j++) for (let i = 0; i < g.gx; i++) {
            if (slab && !slab[j * g.gx + i]) continue;
            const r = [Math.max(rx0, g.x0 + i * g.cw), Math.max(rz0, g.z0 + j * g.cd), Math.min(rx1, g.x0 + (i + 1) * g.cw), Math.min(rz1, g.z0 + (j + 1) * g.cd)];
            if (r[2] - r[0] < 0.01 || r[3] - r[1] < 0.01) continue;
            tmp.length = 0;
            subRect(r, hole ? [hole.x0, hole.z0, hole.x1, hole.z1] : null, tmp);
            for (const q of tmp) G.flat(q[0], q[1], q[2], q[3], fl + 0.012, fcol);
        }
    }
    // the ceiling: the underside of the slab above, with its edges where pieces are missing
    G.layer = 0;
    if (!open) {
        const g = slabGrid(B, s), slab = D ? D.slabs[s] : null, hole = holeOf(s);
        const hr = hole ? [hole.x0, hole.z0, hole.x1, hole.z1] : null;
        for (let j = 0; j < g.gz; j++) for (let i = 0; i < g.gx; i++) {
            if (slab && !slab[j * g.gx + i]) continue;
            const r = [g.x0 + i * g.cw, g.z0 + j * g.cd, g.x0 + (i + 1) * g.cw, g.z0 + (j + 1) * g.cd];
            tmp.length = 0;
            subRect(r, hr, tmp);
            for (const q of tmp) G.flat(q[0], q[1], q[2], q[3], ceil, ccol, false);
            if (slab) {
                // broken edges
                if (i > 0 && !slab[j * g.gx + i - 1]) G.wall(r[0], r[1], r[0], r[3], ceil, top, 0x6a6660);
                if (i < g.gx - 1 && !slab[j * g.gx + i + 1]) G.wall(r[2], r[1], r[2], r[3], ceil, top, 0x6a6660);
                if (j > 0 && !slab[(j - 1) * g.gx + i]) G.wall(r[0], r[1], r[2], r[1], ceil, top, 0x6a6660);
                if (j < g.gz - 1 && !slab[(j + 1) * g.gx + i]) G.wall(r[2], r[3], r[0], r[3], ceil, top, 0x6a6660);
            }
        }
        if (hr) {
            // the edge of the stair opening
            G.wall(hr[0], hr[1], hr[0], hr[3], ceil, top + 0.012, 0xb8b4ac); G.wall(hr[2], hr[3], hr[2], hr[1], ceil, top + 0.012, 0xb8b4ac);
            G.wall(hr[2], hr[1], hr[0], hr[1], ceil, top + 0.012, 0xb8b4ac); G.wall(hr[0], hr[3], hr[2], hr[3], ceil, top + 0.012, 0xb8b4ac);
        }
    }
    if (core) buildCore(B, s, G, fl, open ? fl + 2.2 : ceil, opts);
    return G;
}

// The stair core on storey s: side walls, the spine between the two lanes, the wall
// across the closed end, the cupboard under the stairs, and the steps of the flight
// that climbs from here and of the one that arrives from below.
function buildCore(B, s, G, fl, ceil, opts) {
    const c = B.core, n = B.storeys.length;
    const col = opts.coreCol ?? 0xcfcac0, stepCol = 0x8f8b84, t = 0.12;
    const { x0, x1, z0, z1, alongX } = c;
    // u runs along the flights, v across the lanes
    const P = (u, v) => (alongX ? [u, v] : [v, u]);
    const u0 = alongX ? x0 : z0, u1 = alongX ? x1 : z1, v0 = alongX ? z0 : x0, v1 = alongX ? z1 : x1, vm = (v0 + v1) / 2;
    const slabW = (ua, va, ub, vb, ya, yb) => {
        // a thin wall with both faces
        const [ax, az] = P(ua, va), [bx, bz] = P(ub, vb);
        G.wall(ax, az, bx, bz, ya, yb, col); G.wall(bx, bz, ax, az, ya, yb, col);
    };
    slabW(u0, v0 + t / 2, u1, v0 + t / 2, fl, ceil);
    slabW(u0, v1 - t / 2, u1, v1 - t / 2, fl, ceil);
    slabW(u0, vm, u1, vm, fl, ceil);
    const even = s % 2 === 0;
    const closed = even ? u1 : u0, openEnd = even ? u0 : u1;
    slabW(closed, v0, closed, v1, fl, ceil);
    // the lane that holds no flight on this storey is a cupboard
    const upLane = s % 2, hasUp = !!c.flights[s], hasDown = s > 0;
    const laneV = (i) => (i === 0 ? [v0 + t, vm - t / 2] : [vm + t / 2, v1 - t]);
    if (!hasUp) { const [a, bq] = laneV(upLane); slabW(openEnd, a, openEnd, bq, fl, ceil); }
    if (!hasDown) { const [a, bq] = laneV(1 - upLane); slabW(openEnd, a, openEnd, bq, fl, ceil); }
    // steps
    const steps = (f) => {
        const flt = c.flights[f];
        if (!flt) return;
        const [a, bq] = laneV(f % 2);
        const rise = flt.y1 - flt.y0, N = Math.max(6, Math.round(rise / 0.2));
        const dir = flt.up ? 1 : -1, ua = flt.up ? u0 : u1, du = (u1 - u0) / N;
        for (let i = 0; i < N; i++) {
            const ya = flt.y0 + rise * i / N, yb = flt.y0 + rise * (i + 1) / N;
            const us = ua + dir * du * i, ue = ua + dir * du * (i + 1);
            // riser and tread
            const flip = alongX ? dir > 0 : dir < 0;
            const [r0x, r0z] = P(us, flip ? bq : a), [r1x, r1z] = P(us, flip ? a : bq);
            G.wall(r0x, r0z, r1x, r1z, ya, yb, stepCol, 0, 0.8);
            const [t0x, t0z] = P(Math.min(us, ue), a), [t1x, t1z] = P(Math.max(us, ue), bq);
            G.flat(Math.min(t0x, t1x), Math.min(t0z, t1z), Math.max(t0x, t1x), Math.max(t0z, t1z), yb, stepCol);
        }
    };
    steps(s);
    if (s > 0) steps(s - 1);
    void n;
}

// What a building has whatever storey is lived in: the stair house on a flat roof, the
// steps up to a door that lies above the land, the lift doors.
export function buildExtras(B, D, G = new GeoBuf()) {
    const c = B.core;
    if (c && B.roofStair && !(D && D.cut >= 0)) {
        const y0 = B.top, y1 = B.top + 2.45, col = 0xb9b5ad, t = 0.14;
        const { x0, x1, z0, z1, alongX } = c;
        const n = c.flights.length, last = c.flights[n - 1];
        // the flight arrives at its high end: that end is open, the other three sides are walls
        const openHigh = last.up;
        const sides = alongX
            ? [[x0, z0, x1, z0, true], [x1, z1, x0, z1, true], [x0, z1, x0, z0, openHigh], [x1, z0, x1, z1, !openHigh]]
            : [[x0, z1, x0, z0, true], [x1, z0, x1, z1, true], [x0, z0, x1, z0, openHigh], [x1, z1, x0, z1, !openHigh]];
        for (const [ax, az, bx, bz, solid] of sides) {
            if (!solid) continue;
            G.wall(ax, az, bx, bz, y0, y1, col); G.wall(bx, bz, ax, az, y0, y1, col);
        }
        G.box(x0 - t, y1, z0 - t, x1 + t, y1 + 0.16, z1 + t, 0x8a8782);
        // the spine carries on up, and a rail closes the lane that has no flight
        if (alongX) { G.wall(x0, (z0 + z1) / 2, x1, (z0 + z1) / 2, y0, y0 + 1.0, col); G.wall(x1, (z0 + z1) / 2, x0, (z0 + z1) / 2, y0, y0 + 1.0, col); } else { G.wall((x0 + x1) / 2, z0, (x0 + x1) / 2, z1, y0, y0 + 1.0, col); G.wall((x0 + x1) / 2, z1, (x0 + x1) / 2, z0, y0, y0 + 1.0, col); }
    }
    // steps outside the doors that lie above the land
    for (const d of B.doors) {
        if (d.drop < 0.22 || d.kind === 'roller' || d.kind === 'slide') continue;
        const w = (d.a1 - d.a0) / 2 + 0.25, len = stoopLen(d), N = Math.max(2, Math.round(d.drop / 0.19));
        const fy = B.storeys[0].floor;
        for (let i = 0; i < N; i++) {
            const o0 = WALL_T / 2 + len * i / N, o1 = WALL_T / 2 + len * (i + 1) / N, y = fy - d.drop * i / N;
            const ax = d.x + d.nx * o0 - d.tx * w, az = d.z + d.nz * o0 - d.tz * w, bx = d.x + d.nx * o1 + d.tx * w, bz = d.z + d.nz * o1 + d.tz * w;
            G.box(Math.min(ax, bx), y - d.drop / N - 0.4, Math.min(az, bz), Math.max(ax, bx), y, Math.max(az, bz), 0x9c9a94, 47);
        }
    }
    return G;
}
export const stoopLen = (d) => Math.max(0.9, Math.min(5, d.drop * 1.7));
