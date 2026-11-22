// What every part of the car generator shares: the vertex format (position, normal,
// colour, aMat, uv), the material hints, the codes the car shader reads, and a bucket
// that collects triangles.
//
// aMat = (paint mask, roughness, metalness, code). The code is a whole number,
// kind + 32 * design: `kind` says what the surface is (a lamp of some sort, a grille, a
// decal ...) and `design` picks the pattern the shader draws on it from its uv.

import * as THREE from 'three';

export const LAMPK = {
    HEAD: 1, TAIL: 2, SIREN_R: 3, SIREN_B: 4, GLOW: 5, IND: 6, GLASS: 7, REV: 8, IND_L: 9, IND_R: 10,
    MAIN: 11,        // main beam only
    DRL: 12,         // daytime running lamp: on with the engine, dimmed when the headlamps are on
    FOG: 13,
    BRAKE: 14,       // brake lamp only (the high one)
    SIDE: 15,        // side marker: on with the lamps
    DIAL: 16,        // instrument face: lit with the lamps
    GRILLE: 20,      // design: 0 bars, 1 upright slats, 2 mesh, 3 honeycomb, 4 egg crate, 5 dots
    TREAD: 21,       // tyre tread blocks from uv
    WEAVE: 22,       // carbon weave / cloth
    PLATE: 30,       // number plate: uv into the decal atlas, moved to this car's own plate
    DECAL: 31,       // lettering: uv into the decal atlas
};
export const code = (kind, design = 0) => kind + 32 * design;

export const PAINT = [1, 0.3, 0.6, 0];
export const TRIM = [0, 0.55, 0.1, 0];
export const CHROME = [0, 0.08, 1, 0];
export const RUBBER = [0, 0.9, 0, 0];
export const CLOTH = [0, 0.95, 0, 0];
export const GLASSM = [0, 0.05, 0.9, LAMPK.GLASS];
export const PLASTIC = [0, 0.45, 0.2, 0];
export const GLOSSBLK = [0, 0.12, 0.3, 0];
export const STEEL = [0, 0.4, 0.85, 0];
export const LEATHER = [0, 0.5, 0.05, 0];
export const ALU = [0, 0.3, 0.9, 0];
export const hexCol = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
export const C_WHITE = [1, 1, 1];
export const C_GLASS = [0.1, 0.13, 0.16];
export const C_DARK = [0.035, 0.035, 0.04];
export const C_LINE = [0.012, 0.012, 0.015];
export const C_UNDER = [0.022, 0.022, 0.025];

export const rad = (d) => d * Math.PI / 180;
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const sstep = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };

// Triangles in the making. `warp`, if set, moves every point as it is added (the body
// generator bends the ends of the car through it).
export class Bucket {
    constructor(warp = null) {
        this.cap = 1536; this.count = 0; this.warp = warp;
        this.p = new Float32Array(this.cap * 3); this.n = new Float32Array(this.cap * 3); this.c = new Float32Array(this.cap * 3); this.m = new Float32Array(this.cap * 4); this.u = new Float32Array(this.cap * 2);
    }
    grow() {
        this.cap *= 2;
        for (const [k, s] of [['p', 3], ['n', 3], ['c', 3], ['m', 4], ['u', 2]]) { const a = new Float32Array(this.cap * s); a.set(this[k]); this[k] = a; }
    }
    v(px, py, pz, nx, ny, nz, col, mat, u = 0, w = 0) {
        if (this.count === this.cap) this.grow();
        if (this.warp) pz = this.warp(px, pz);
        const i = this.count++, i3 = i * 3, i4 = i * 4;
        const p = this.p, n = this.n, c = this.c, m = this.m;
        p[i3] = px; p[i3 + 1] = py; p[i3 + 2] = pz; n[i3] = nx; n[i3 + 1] = ny; n[i3 + 2] = nz; c[i3] = col[0]; c[i3 + 1] = col[1]; c[i3 + 2] = col[2];
        m[i4] = mat[0]; m[i4 + 1] = mat[1]; m[i4 + 2] = mat[2]; m[i4 + 3] = mat[3]; this.u[i * 2] = u; this.u[i * 2 + 1] = w;
    }
    // a flat triangle or quad from points [x, y, z], seen from the side its points run anticlockwise
    tri(a, b, c, col, mat) {
        const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2], e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
        let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
        const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        this.v(a[0], a[1], a[2], nx, ny, nz, col, mat, a[3] || 0, a[4] || 0); this.v(b[0], b[1], b[2], nx, ny, nz, col, mat, b[3] || 0, b[4] || 0); this.v(c[0], c[1], c[2], nx, ny, nz, col, mat, c[3] || 0, c[4] || 0);
    }
    quad(a, b, c, d, col, mat) { this.tri(a, b, c, col, mat); this.tri(a, c, d, col, mat); }
    // a helper geometry made with core/geom.js (colour and aMat per vertex)
    geo(g) {
        const p = g.attributes.position.array, n = g.attributes.normal.array, c = g.attributes.color.array, m = g.attributes.aMat.array, u = g.attributes.uv ? g.attributes.uv.array : null;
        const cnt = g.attributes.position.count;
        while (this.count + cnt > this.cap) this.grow();
        const o = this.count;
        this.p.set(p.subarray(0, cnt * 3), o * 3); this.n.set(n.subarray(0, cnt * 3), o * 3); this.c.set(c.subarray(0, cnt * 3), o * 3); this.m.set(m.subarray(0, cnt * 4), o * 4);
        if (u) this.u.set(u.subarray(0, cnt * 2), o * 2);
        if (this.warp) for (let i = 0; i < cnt; i++) this.p[(o + i) * 3 + 2] = this.warp(p[i * 3], p[i * 3 + 2]);
        this.count += cnt;
    }
    geometry() {
        const g = new THREE.BufferGeometry(), n = this.count;
        g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, n * 3), 3));
        g.setAttribute('normal', new THREE.BufferAttribute(this.n.slice(0, n * 3), 3));
        g.setAttribute('color', new THREE.BufferAttribute(this.c.slice(0, n * 3), 3));
        g.setAttribute('aMat', new THREE.BufferAttribute(this.m.slice(0, n * 4), 4));
        g.setAttribute('uv', new THREE.BufferAttribute(this.u.slice(0, n * 2), 2));
        return g;
    }
    // position, normal and uv only (glass)
    plain() {
        const g = new THREE.BufferGeometry(), n = this.count;
        g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, n * 3), 3));
        g.setAttribute('normal', new THREE.BufferAttribute(this.n.slice(0, n * 3), 3));
        g.setAttribute('uv', new THREE.BufferAttribute(this.u.slice(0, n * 2), 2));
        return g;
    }
}

// A tube along a path of points [x, y, z] (exhaust pipes, roll bars, rails, wiper arms).
export function tube(path, r, seg = 6, col = 0x808080, mat = STEEL, closedEnds = false) {
    const pos = [], nor = [];
    const n = path.length;
    const rings = [];
    let ux = 0, uy = 1, uz = 0;
    for (let i = 0; i < n; i++) {
        const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)];
        let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
        const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
        // a frame carried along the path
        let d = ux * tx + uy * ty + uz * tz;
        ux -= tx * d; uy -= ty * d; uz -= tz * d;
        let ul = Math.hypot(ux, uy, uz);
        if (ul < 1e-4) { ux = Math.abs(ty) < 0.9 ? 0 : 1; uy = Math.abs(ty) < 0.9 ? 1 : 0; uz = 0; d = ux * tx + uy * ty + uz * tz; ux -= tx * d; uy -= ty * d; uz -= tz * d; ul = Math.hypot(ux, uy, uz); }
        ux /= ul; uy /= ul; uz /= ul;
        const vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux;
        const rr = Array.isArray(r) ? r[i] : r, ring = [];
        for (let k = 0; k < seg; k++) {
            const an = (k / seg) * Math.PI * 2, c = Math.cos(an), s = Math.sin(an);
            const nx = ux * c + vx * s, ny = uy * c + vy * s, nz = uz * c + vz * s;
            ring.push([path[i][0] + nx * rr, path[i][1] + ny * rr, path[i][2] + nz * rr, nx, ny, nz]);
        }
        rings.push(ring);
    }
    const P = (q) => { pos.push(q[0], q[1], q[2]); nor.push(q[3], q[4], q[5]); };
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) {
        const a = rings[i][k], b = rings[i][(k + 1) % seg], c = rings[i + 1][k], d = rings[i + 1][(k + 1) % seg];
        P(a); P(b); P(c); P(c); P(b); P(d);
    }
    if (closedEnds) for (const [i, sg] of [[0, -1], [n - 1, 1]]) {
        const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)];
        const tl = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1, nx = sg * (b[0] - a[0]) / tl, ny = sg * (b[1] - a[1]) / tl, nz = sg * (b[2] - a[2]) / tl;
        for (let k = 1; k < seg - 1; k++) {
            const q = sg > 0 ? [rings[i][0], rings[i][k], rings[i][k + 1]] : [rings[i][0], rings[i][k + 1], rings[i][k]];
            for (const v of q) { pos.push(v[0], v[1], v[2]); nor.push(nx, ny, nz); }
        }
    }
    const g = new THREE.BufferGeometry();
    const cnt = pos.length / 3, c = hexCol(col);
    const colA = new Float32Array(cnt * 3), mt = new Float32Array(cnt * 4);
    for (let i = 0; i < cnt; i++) { colA[i * 3] = c[0]; colA[i * 3 + 1] = c[1]; colA[i * 3 + 2] = c[2]; mt[i * 4] = mat[0]; mt[i * 4 + 1] = mat[1]; mt[i * 4 + 2] = mat[2]; mt[i * 4 + 3] = mat[3]; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(colA, 3));
    g.setAttribute('aMat', new THREE.BufferAttribute(mt, 4));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cnt * 2), 2));
    return g;
}
