// Static collision: axis-aligned boxes (buildings, walls), oriented boxes (rotated
// props) and circles (poles, trees, tanks) in a uniform grid of 16 m cells. Everything
// that moves asks this grid what is near it.

export const COL_BOX = 0, COL_CIRCLE = 1, COL_OBB = 2;

const CELL = 16;

// One collider. Every field is here from the start (see addBox): the numbers first, then what the options may set.
// An option this list does not know is still set (it only gives that collider a layout of its own).
class Col {
    constructor(type, x, z, hx, hz, cos, sin, y0, y1, r) {
        this.type = type; this.x = x; this.z = z; this.hx = hx; this.hz = hz; this.cos = cos; this.sin = sin; this.y0 = y0; this.y1 = y1; this.r = r;
        this.alive = true; this.mark = 0; this.li = 0; this.ci0 = 0; this.ci1 = 0; this.cj0 = 0; this.cj1 = 0; this.removed = false;
        this.kind = undefined; this.breakable = undefined; this.mass = undefined; this.ref = undefined; this.solid = undefined;
        this.phys = undefined; this.inner = undefined; this.breakSpeed = undefined; this.bank = undefined; this.bld = undefined;
        this.tree = undefined; this.parked = undefined; this.furniture = undefined; this.explosive = undefined; this.door = undefined;
        this.bridge = undefined; this.gap = undefined; this.keep = undefined; this.prop = undefined; this.part = undefined;
        this.face = undefined; this.barrier = undefined; this.four = undefined; this.pump = undefined; this.blastR = undefined;
    }
}
function setOpts(c, opts) { for (const k in opts) c[k] = opts[k]; }

export class Colliders {
    constructor(x0, z0, x1, z1) {
        this.x0 = x0; this.z0 = z0;
        this.nx = Math.ceil((x1 - x0) / CELL);
        this.nz = Math.ceil((z1 - z0) / CELL);
        this.cells = new Array(this.nx * this.nz);
        this.list = [];
        this.stamp = 0;
        this.result = [];
    }

    _insert(c, minX, minZ, maxX, maxZ) {
        const i0 = Math.max(0, Math.floor((minX - this.x0) / CELL)), i1 = Math.min(this.nx - 1, Math.floor((maxX - this.x0) / CELL));
        const j0 = Math.max(0, Math.floor((minZ - this.z0) / CELL)), j1 = Math.min(this.nz - 1, Math.floor((maxZ - this.z0) / CELL));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const k = j * this.nx + i;
            (this.cells[k] || (this.cells[k] = [])).push(c);
        }
        c.ci0 = i0; c.ci1 = i1; c.cj0 = j0; c.cj1 = j1;
    }

    // Take a collider out again (walls of a building that is no longer open, a door
    // that was smashed): out of its cells and out of the list, so nothing piles up.
    remove(c) {
        if (!c || c.removed) return;
        c.alive = false; c.removed = true;
        for (let j = c.cj0; j <= c.cj1; j++) for (let i = c.ci0; i <= c.ci1; i++) {
            const cell = this.cells[j * this.nx + i];
            if (!cell) continue;
            const k = cell.indexOf(c);
            if (k >= 0) { cell[k] = cell[cell.length - 1]; cell.pop(); }
        }
        const li = c.li;
        if (li !== undefined && this.list[li] === c) {
            const last = this.list.pop();
            if (last !== c) { this.list[li] = last; last.li = li; }
        }
    }

    // opts: { kind, breakable, mass, ref, solid }
    // (round 22: every collider is one kind of object with every field from the start, in the same order: Col below.
    // The code that reads them, thousands of times a frame, then reads plain numbers; with the dozens of different
    // layouts the options used to make, every number read was a new object for the collector)
    addBox(x, z, hx, hz, y0, y1, opts) {
        const c = new Col(COL_BOX, x, z, hx, hz, 1, 0, y0, y1, Math.hypot(hx, hz));
        if (opts) setOpts(c, opts);
        c.li = this.list.length;
        this.list.push(c);
        this._insert(c, x - hx, z - hz, x + hx, z + hz);
        return c;
    }
    addOBB(x, z, hx, hz, angle, y0, y1, opts) {
        const c = new Col(COL_OBB, x, z, hx, hz, Math.cos(angle), Math.sin(angle), y0, y1, Math.hypot(hx, hz));
        if (opts) setOpts(c, opts);
        c.li = this.list.length;
        this.list.push(c);
        this._insert(c, x - c.r, z - c.r, x + c.r, z + c.r);
        return c;
    }
    addCircle(x, z, r, y0, y1, opts) {
        const c = new Col(COL_CIRCLE, x, z, r, r, 1, 0, y0, y1, r);
        if (opts) setOpts(c, opts);
        c.li = this.list.length;
        this.list.push(c);
        this._insert(c, x - r, z - r, x + r, z + r);
        return c;
    }

    // Take colliders out again (a region of the land that has been released).
    removeList(list) {
        for (const c of list) {
            if (!c) continue;
            c.alive = false;
            const ex = c.type === COL_BOX ? c.hx : c.r, ez = c.type === COL_BOX ? c.hz : c.r;
            const i0 = Math.max(0, Math.floor((c.x - ex - this.x0) / CELL)), i1 = Math.min(this.nx - 1, Math.floor((c.x + ex - this.x0) / CELL));
            const j0 = Math.max(0, Math.floor((c.z - ez - this.z0) / CELL)), j1 = Math.min(this.nz - 1, Math.floor((c.z + ez - this.z0) / CELL));
            for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
                const cell = this.cells[j * this.nx + i];
                if (!cell) continue;
                const k = cell.indexOf(c);
                if (k >= 0) { cell[k] = cell[cell.length - 1]; cell.pop(); }
            }
        }
        // (the full list is only compacted now and then)
        this.dead = (this.dead || 0) + list.length;
        if (this.dead > 20000) { this.list = this.list.filter((c) => c.alive !== false || c.keep); this.dead = 0; }
    }

    // Colliders whose cells touch the square of half size r round (x, z). The array is
    // reused: copy it if you need it after the next query.
    query(x, z, r) {
        const out = this.result; out.length = 0;
        const stamp = ++this.stamp;
        const i0 = Math.max(0, Math.floor((x - r - this.x0) / CELL)), i1 = Math.min(this.nx - 1, Math.floor((x + r - this.x0) / CELL));
        const j0 = Math.max(0, Math.floor((z - r - this.z0) / CELL)), j1 = Math.min(this.nz - 1, Math.floor((z + r - this.z0) / CELL));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const cell = this.cells[j * this.nx + i];
            if (!cell) continue;
            for (let n = 0; n < cell.length; n++) {
                const c = cell[n];
                if (c.mark === stamp || !c.alive) continue;
                c.mark = stamp;
                out.push(c);
            }
        }
        return out;
    }

    // Is the segment from a to b (y included) blocked by something tall? Returns the
    // fraction along it of the first hit, or 1.
    raycast(ax, ay, az, bx, by, bz, minHeight = 0) {
        const dx = bx - ax, dz = bz - az, dy = by - ay;
        const len = Math.hypot(dx, dz);
        let best = 1;
        const steps = Math.max(1, Math.ceil(len / CELL));
        const stamp = ++this.stamp;
        for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const px = ax + dx * t, pz = az + dz * t;
            const i = Math.floor((px - this.x0) / CELL), j = Math.floor((pz - this.z0) / CELL);
            for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
                const ii = i + di, jj = j + dj;
                if (ii < 0 || jj < 0 || ii >= this.nx || jj >= this.nz) continue;
                const cell = this.cells[jj * this.nx + ii];
                if (!cell) continue;
                for (const c of cell) {
                    if (c.mark === stamp || !c.alive) continue;
                    c.mark = stamp;
                    if (c.y1 - c.y0 < minHeight || c.breakable) continue;
                    const h = segHit(c, ax, az, dx, dz);
                    if (h < best) {
                        const y = ay + dy * h;
                        if (y >= c.y0 - 0.2 && y <= c.y1 + 0.2) best = h;
                    }
                }
            }
            if (best < t) break;
        }
        return best;
    }

    // The first thing a bullet meets: origin o, unit direction d, within maxT metres.
    // Everything counts, low and breakable things too. Returns the distance (maxT when
    // nothing is hit) and writes the collider and the surface normal into out. A wall of
    // an open building has openings (c.gap: a window, a doorway, a section that fell):
    // a bullet that meets one goes through. `shoot` tells the wall a bullet did it (the
    // glass in the way breaks); a sight line (shoot false) breaks nothing.
    rayHit(ox, oy, oz, dx, dy, dz, maxT, out, shoot = true) {
        out.col = null;
        let best = maxT;
        const hx = dx * maxT, hz = dz * maxT;
        const steps = Math.max(1, Math.ceil(Math.hypot(hx, hz) / CELL));
        const stamp = ++this.stamp;
        for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const i = Math.floor((ox + hx * t - this.x0) / CELL), j = Math.floor((oz + hz * t - this.z0) / CELL);
            for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
                const ii = i + di, jj = j + dj;
                if (ii < 0 || jj < 0 || ii >= this.nx || jj >= this.nz) continue;
                const cell = this.cells[jj * this.nx + ii];
                if (!cell) continue;
                for (let n = 0; n < cell.length; n++) {
                    const c = cell[n];
                    if (c.mark === stamp || !c.alive) continue;
                    c.mark = stamp;
                    const h = rayCol(c, ox, oy, oz, dx, dy, dz, best, _rc);
                    if (h >= 0 && h < best) {
                        if (c.gap && c.gap(ox + dx * h, oy + dy * h, oz + dz * h, shoot, dx, dy, dz)) continue;
                        best = h; out.col = c; out.nx = _rc.nx; out.ny = _rc.ny; out.nz = _rc.nz;
                    }
                }
            }
            if (best < t * maxT) break;
        }
        return best;
    }
}

const _rc = { nx: 0, ny: 0, nz: 0 };

// A bullet's path against collider c in 3D: origin o, unit direction d, nothing counted
// beyond maxT metres. Returns the distance to the hit (or -1) and writes the surface
// normal into out. A ray that starts inside the collider does not hit it.
function rayCol(c, ox, oy, oz, dx, dy, dz, maxT, out) {
    if (c.type === COL_CIRCLE) {
        const fx = ox - c.x, fz = oz - c.z;
        const a = dx * dx + dz * dz, cc = fx * fx + fz * fz - c.r * c.r;
        if (cc < 0) return -1;
        if (a > 1e-9) {
            const b = 2 * (fx * dx + fz * dz);
            const disc = b * b - 4 * a * cc;
            if (disc >= 0) {
                const t = (-b - Math.sqrt(disc)) / (2 * a);
                if (t >= 0 && t <= maxT) {
                    const y = oy + dy * t;
                    if (y >= c.y0 && y <= c.y1) { out.nx = (fx + dx * t) / c.r; out.ny = 0; out.nz = (fz + dz * t) / c.r; return t; }
                }
            }
        }
        // the top, from above
        if (dy < -1e-6 && oy > c.y1) {
            const t = (c.y1 - oy) / dy;
            const px = fx + dx * t, pz = fz + dz * t;
            if (t <= maxT && px * px + pz * pz <= c.r * c.r) { out.nx = 0; out.ny = 1; out.nz = 0; return t; }
        }
        return -1;
    }
    let lx = ox - c.x, lz = oz - c.z, ldx = dx, ldz = dz, cs = 1, sn = 0;
    if (c.type === COL_OBB) {
        cs = c.cos; sn = c.sin;
        const x1 = lx * cs + lz * sn, z1 = -lx * sn + lz * cs, x2 = ldx * cs + ldz * sn, z2 = -ldx * sn + ldz * cs;
        lx = x1; lz = z1; ldx = x2; ldz = z2;
    }
    const cy = (c.y0 + c.y1) / 2, hy = (c.y1 - c.y0) / 2, ly = oy - cy;
    let t0 = 0, t1 = maxT, axis = -1, sign = 0;
    for (let k = 0; k < 3; k++) {
        const p = k === 0 ? lx : k === 1 ? ly : lz, d = k === 0 ? ldx : k === 1 ? dy : ldz, h = k === 0 ? c.hx : k === 1 ? hy : c.hz;
        if (Math.abs(d) < 1e-9) { if (p < -h || p > h) return -1; continue; }
        let ta = (-h - p) / d, tb = (h - p) / d, sg = -1;
        if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; sg = 1; }
        if (ta > t0) { t0 = ta; axis = k; sign = sg; }
        if (tb < t1) t1 = tb;
        if (t0 > t1) return -1;
    }
    if (axis < 0) return -1;      // started inside
    if (axis === 1) { out.nx = 0; out.ny = sign; out.nz = 0; }
    else if (axis === 0) { out.nx = sign * cs; out.ny = 0; out.nz = sign * sn; }
    else { out.nx = -sign * sn; out.ny = 0; out.nz = sign * cs; }
    return t0;
}

// First hit fraction of the 2D segment p + t*d (t in [0,1]) against collider c, or 2.
function segHit(c, px, pz, dx, dz) {
    if (c.type === COL_CIRCLE) {
        const fx = px - c.x, fz = pz - c.z;
        const a = dx * dx + dz * dz, b = 2 * (fx * dx + fz * dz), cc = fx * fx + fz * fz - c.r * c.r;
        if (cc < 0) return 0;
        const disc = b * b - 4 * a * cc;
        if (disc < 0 || a < 1e-9) return 2;
        const t = (-b - Math.sqrt(disc)) / (2 * a);
        return t >= 0 && t <= 1 ? t : 2;
    }
    let lx = px - c.x, lz = pz - c.z, ldx = dx, ldz = dz;
    if (c.type === COL_OBB) {
        const x1 = lx * c.cos + lz * c.sin, z1 = -lx * c.sin + lz * c.cos;
        const x2 = ldx * c.cos + ldz * c.sin, z2 = -ldx * c.sin + ldz * c.cos;
        lx = x1; lz = z1; ldx = x2; ldz = z2;
    }
    let t0 = 0, t1 = 1;
    for (let axis = 0; axis < 2; axis++) {
        const p = axis ? lz : lx, d = axis ? ldz : ldx, h = axis ? c.hz : c.hx;
        if (Math.abs(d) < 1e-9) { if (p < -h || p > h) return 2; continue; }
        let ta = (-h - p) / d, tb = (h - p) / d;
        if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; }
        if (ta > t0) t0 = ta;
        if (tb < t1) t1 = tb;
        if (t0 > t1) return 2;
    }
    return t0;
}

// Push a circle (x, z, r) out of collider c. Writes the normal and depth into out and
// returns true on contact.
export function circleVs(c, x, z, r, out) {
    if (c.type === COL_CIRCLE) {
        const dx = x - c.x, dz = z - c.z;
        const d2 = dx * dx + dz * dz, rr = r + c.r;
        if (d2 >= rr * rr) return false;
        const d = Math.sqrt(d2) || 1e-4;
        out.nx = dx / d; out.nz = dz / d; out.depth = rr - d;
        return true;
    }
    let lx = x - c.x, lz = z - c.z;
    let cs = 1, sn = 0;
    if (c.type === COL_OBB) { cs = c.cos; sn = c.sin; const a = lx * cs + lz * sn, b = -lx * sn + lz * cs; lx = a; lz = b; }
    const qx = Math.max(-c.hx, Math.min(c.hx, lx)), qz = Math.max(-c.hz, Math.min(c.hz, lz));
    let nx = lx - qx, nz = lz - qz;
    const d2 = nx * nx + nz * nz;
    let depth;
    if (d2 > 1e-10) {
        const d = Math.sqrt(d2);
        if (d >= r) return false;
        nx /= d; nz /= d; depth = r - d;
    } else {
        // Centre inside: leave by the nearest face.
        const ex = c.hx - Math.abs(lx), ez = c.hz - Math.abs(lz);
        if (ex < ez) { nx = Math.sign(lx) || 1; nz = 0; depth = ex + r; } else { nx = 0; nz = Math.sign(lz) || 1; depth = ez + r; }
    }
    // Back to world.
    out.nx = nx * cs - nz * sn; out.nz = nx * sn + nz * cs; out.depth = depth;
    return true;
}

// Oriented box (car) against collider c, in 2D. The car: centre (x,z), forward unit
// (fx,fz), half width hw, half length hl. Writes the push-out normal (pointing towards
// the car), depth and the contact point. Returns true on contact.
const _axes = new Float64Array(8);
export function obbVs(c, x, z, fx, fz, hw, hl, out) {
    // Side axis s = (-fz, fx): with forward +z that is -x, the car's right.
    const sx = -fz, sz = fx;
    if (c.type === COL_CIRCLE) {
        const dx = c.x - x, dz = c.z - z;
        const lf = dx * fx + dz * fz, ls = dx * sx + dz * sz;
        const qf = Math.max(-hl, Math.min(hl, lf)), qs = Math.max(-hw, Math.min(hw, ls));
        let nf = lf - qf, ns = ls - qs;
        const d2 = nf * nf + ns * ns;
        let depth;
        if (d2 > 1e-10) {
            const d = Math.sqrt(d2);
            if (d >= c.r) return false;
            nf /= d; ns /= d; depth = c.r - d;
        } else {
            const ef = hl - Math.abs(lf), es = hw - Math.abs(ls);
            if (ef < es) { nf = Math.sign(lf) || 1; ns = 0; depth = ef + c.r; } else { nf = 0; ns = Math.sign(ls) || 1; depth = es + c.r; }
        }
        // normal from car towards circle, world
        const wx = nf * fx + ns * sx, wz = nf * fz + ns * sz;
        out.nx = -wx; out.nz = -wz; out.depth = depth;
        out.px = x + qf * fx + qs * sx; out.pz = z + qf * fz + qs * sz;
        return true;
    }
    // Box vs box (SAT on the four axes).
    let cax = 1, caz = 0, cbx = 0, cbz = 1;
    if (c.type === COL_OBB) { cax = c.cos; caz = c.sin; cbx = -c.sin; cbz = c.cos; }
    const axes = _axes;      // (round 31: one array for every call: this ran for every car near a wall, every physics step)
    axes[0] = fx; axes[1] = fz; axes[2] = sx; axes[3] = sz; axes[4] = cax; axes[5] = caz; axes[6] = cbx; axes[7] = cbz;
    const dx = c.x - x, dz = c.z - z;
    let minDepth = 1e9, nX = 0, nZ = 0;
    for (let k = 0; k < 4; k++) {
        const axx = axes[k * 2], axz = axes[k * 2 + 1];
        const ra = hl * Math.abs(fx * axx + fz * axz) + hw * Math.abs(sx * axx + sz * axz);
        const rb = c.hx * Math.abs(cax * axx + caz * axz) + c.hz * Math.abs(cbx * axx + cbz * axz);
        const dist = dx * axx + dz * axz;
        const depth = ra + rb - Math.abs(dist);
        if (depth <= 0) return false;
        if (depth < minDepth) { minDepth = depth; const sg = dist > 0 ? -1 : 1; nX = axx * sg; nZ = axz * sg; }
    }
    out.nx = nX; out.nz = nZ; out.depth = minDepth;
    // Contact point: the car's corner deepest along -n, or the box's corner deepest into the car.
    let best = -1e9, bx = x, bz = z;
    for (let a = -1; a <= 1; a += 2) for (let b = -1; b <= 1; b += 2) {
        const px = x + fx * hl * a + sx * hw * b, pz = z + fz * hl * a + sz * hw * b;
        const d = -(px * nX + pz * nZ);
        if (d > best) { best = d; bx = px; bz = pz; }
    }
    // If the box's corner lies inside the car, prefer it (hitting a corner of a building).
    for (let a = -1; a <= 1; a += 2) for (let b = -1; b <= 1; b += 2) {
        const px = c.x + cax * c.hx * a + cbx * c.hz * b, pz = c.z + caz * c.hx * a + cbz * c.hz * b;
        const lx = px - x, lz = pz - z;
        if (Math.abs(lx * fx + lz * fz) < hl && Math.abs(lx * sx + lz * sz) < hw) { bx = px; bz = pz; }
    }
    out.px = bx; out.pz = bz;
    return true;
}
