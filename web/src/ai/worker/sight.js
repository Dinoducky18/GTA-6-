// Round 20 (AI): sight lines over a snapshot of the walls, in a form a Web Worker can run. The main thread packs the
// tall, solid colliders round the player into one Float32Array every second or two (ai/director.js) and asks its
// questions in batches ("can this patrol car see the player?", "is there a wall ahead of this car?"); the answers come
// back a frame or two later, which for a line of sight is soon enough. No three.js, no window.
//
// A collider in the snapshot (stride SC): type (0 box, 1 circle, 2 turned box), x, z, hx, hz, cos, sin, y0, y1.
// A question (stride SQ): ax, ay, az, bx, by, bz, least height of a wall that counts.
// An answer: how far along the line the first wall is (0..1), or 1 when the line is clear. A line that leaves the
// snapshot is clear as far as the snapshot knows (the main thread asks only about lines inside it).

export const SC = 9;      // (one export a statement: web/build.mjs reads the first name only)
export const SQ = 7;
const CELL = 16;

export class Sight {
    constructor() {
        this.n = 0; this.c = null;
        this.x0 = 0; this.z0 = 0; this.nx = 0; this.nz = 0;
        this.off = new Int32Array(1); this.list = new Int32Array(1);
        this.mark = new Uint32Array(1); this.stamp = 0;
        this.stats = { rays: 0, ms: 0, cols: 0 };
    }

    // the snapshot: n colliders in c (kept: the caller hands the array over)
    set(c, n) {
        this.c = c; this.n = n; this.stats.cols = n;
        let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
        for (let i = 0; i < n; i++) {
            const o = i * SC, r = c[o] === 0 ? Math.max(c[o + 3], c[o + 4]) : Math.hypot(c[o + 3], c[o + 4]);
            if (c[o + 1] - r < x0) x0 = c[o + 1] - r; if (c[o + 1] + r > x1) x1 = c[o + 1] + r;
            if (c[o + 2] - r < z0) z0 = c[o + 2] - r; if (c[o + 2] + r > z1) z1 = c[o + 2] + r;
        }
        if (!n) { x0 = z0 = 0; x1 = z1 = 1; }
        this.x0 = x0; this.z0 = z0;
        const nx = this.nx = Math.floor((x1 - x0) / CELL) + 1, nz = this.nz = Math.floor((z1 - z0) / CELL) + 1;
        if (this.off.length < nx * nz + 1) this.off = new Int32Array(nx * nz + 1); else this.off.fill(0, 0, nx * nz + 1);
        if (this.mark.length < n) this.mark = new Uint32Array(Math.max(n, 64));
        const off = this.off;
        // (two passes: count, then place)
        let total = 0;
        for (let pass = 0; pass < 2; pass++) {
            for (let i = 0; i < n; i++) {
                const o = i * SC, box = c[o] === 0;
                const ex = box ? c[o + 3] : Math.hypot(c[o + 3], c[o + 4]), ez = box ? c[o + 4] : ex;
                const i0 = Math.max(0, Math.floor((c[o + 1] - ex - x0) / CELL)), i1 = Math.min(nx - 1, Math.floor((c[o + 1] + ex - x0) / CELL));
                const j0 = Math.max(0, Math.floor((c[o + 2] - ez - z0) / CELL)), j1 = Math.min(nz - 1, Math.floor((c[o + 2] + ez - z0) / CELL));
                for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) {
                    const cell = j * nx + k;
                    if (pass === 0) { off[cell + 1]++; total++; } else this.list[off[cell] + this.fill[cell]++] = i;
                }
            }
            if (pass === 0) {
                for (let q = 0; q < nx * nz; q++) off[q + 1] += off[q];
                if (this.list.length < total) this.list = new Int32Array(total * 2);
                if (!this.fill || this.fill.length < nx * nz) this.fill = new Int32Array(nx * nz); else this.fill.fill(0, 0, nx * nz);
            }
        }
    }

    // how far along the line from a to b the first wall at least minH high stands (1: none)
    ray(ax, ay, az, bx, by, bz, minH) {
        const c = this.c;
        if (!c || !this.n) return 1;
        const dx = bx - ax, dz = bz - az, dy = by - ay;
        const len = Math.hypot(dx, dz);
        let best = 1;
        const steps = Math.max(1, Math.ceil(len / CELL));
        const stamp = ++this.stamp, mark = this.mark, nx = this.nx, nz = this.nz, off = this.off, list = this.list;
        for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const i = Math.floor((ax + dx * t - this.x0) / CELL), j = Math.floor((az + dz * t - this.z0) / CELL);
            for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
                const ii = i + di, jj = j + dj;
                if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
                const cell = jj * nx + ii;
                for (let k = off[cell]; k < off[cell + 1]; k++) {
                    const q = list[k];
                    if (mark[q] === stamp) continue;
                    mark[q] = stamp;
                    const o = q * SC;
                    if (c[o + 8] - c[o + 7] < minH) continue;
                    const h = segHit(c, o, ax, az, dx, dz);
                    if (h < best) { const y = ay + dy * h; if (y >= c[o + 7] - 0.2 && y <= c[o + 8] + 0.2) best = h; }
                }
            }
            if (best < t) break;
        }
        return best;
    }

    // n questions in q, their answers into out
    answer(q, n, out) {
        const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
        for (let i = 0; i < n; i++) { const o = i * SQ; out[i] = this.ray(q[o], q[o + 1], q[o + 2], q[o + 3], q[o + 4], q[o + 5], q[o + 6]); }
        this.stats.rays += n;
        if (t0) this.stats.ms = performance.now() - t0;
    }
}

// (world/collision.js segHit, over the packed colliders)
function segHit(c, o, px, pz, dx, dz) {
    const type = c[o];
    let lx = px - c[o + 1], lz = pz - c[o + 2];
    if (type === 1) {
        const r = c[o + 3];
        const a = dx * dx + dz * dz, b = 2 * (lx * dx + lz * dz), cc = lx * lx + lz * lz - r * r;
        if (cc < 0) return 0;
        const disc = b * b - 4 * a * cc;
        if (disc < 0 || a < 1e-9) return 2;
        const t = (-b - Math.sqrt(disc)) / (2 * a);
        return t >= 0 && t <= 1 ? t : 2;
    }
    let ldx = dx, ldz = dz;
    if (type === 2) {
        const cs = c[o + 5], sn = c[o + 6];
        const x1 = lx * cs + lz * sn, z1 = -lx * sn + lz * cs, x2 = ldx * cs + ldz * sn, z2 = -ldx * sn + ldz * cs;
        lx = x1; lz = z1; ldx = x2; ldz = z2;
    }
    let t0 = 0, t1 = 1;
    for (let axis = 0; axis < 2; axis++) {
        const p = axis ? lz : lx, d = axis ? ldz : ldx, h = axis ? c[o + 4] : c[o + 3];
        if (Math.abs(d) < 1e-9) { if (p < -h || p > h) return 2; continue; }
        let ta = (-h - p) / d, tb = (h - p) / d;
        if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; }
        if (ta > t0) t0 = ta;
        if (tb < t1) t1 = tb;
        if (t0 > t1) return 2;
    }
    return t0;
}

// The main thread's side: the colliders of a query (world/collision.js) into the packed form. Low and breakable things
// are left out (a sight line passes them, as Colliders.raycast lets it). Returns how many were packed.
export function packColliders(cols, out) {
    let n = 0;
    const cap = Math.floor(out.length / SC);
    for (let i = 0; i < cols.length && n < cap; i++) {
        const c = cols[i];
        if (c.breakable || c.alive === false || c.y1 - c.y0 < 1.0) continue;
        const o = n++ * SC;
        out[o] = c.type; out[o + 1] = c.x; out[o + 2] = c.z;
        if (c.type === 1) { out[o + 3] = c.r; out[o + 4] = c.r; out[o + 5] = 1; out[o + 6] = 0; }
        else { out[o + 3] = c.hx; out[o + 4] = c.hz; out[o + 5] = c.type === 2 ? c.cos : 1; out[o + 6] = c.type === 2 ? c.sin : 0; }
        out[o + 7] = c.y0; out[o + 8] = c.y1;
    }
    return n;
}
