// Geometry helpers for the Miami converter: rings, polygon fill on a raster, oriented
// boxes round footprints, clipping, distance from a point to a polyline.

export function ringArea(r) {       // signed, [[x,z],...] (positive: clockwise seen from above with z south)
    let a = 0;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] * r[i][1] - r[i][0] * r[j][1]);
    return a / 2;
}
export function centroid(r) {
    let a = 0, cx = 0, cz = 0;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const f = r[j][0] * r[i][1] - r[i][0] * r[j][1];
        a += f; cx += (r[j][0] + r[i][0]) * f; cz += (r[j][1] + r[i][1]) * f;
    }
    if (Math.abs(a) < 1e-9) { let sx = 0, sz = 0; for (const p of r) { sx += p[0]; sz += p[1]; } return [sx / r.length, sz / r.length]; }
    return [cx / (3 * a), cz / (3 * a)];
}
export function pointInRing(x, z, r) {
    let inside = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const xi = r[i][0], zi = r[i][1], xj = r[j][0], zj = r[j][1];
        if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
}

// Join open ways (lists of points with ids) into closed rings by their end nodes.
export function assembleRings(parts) {
    const rings = [];
    const open = parts.filter((p) => p.ids.length >= 2).map((p) => ({ ids: p.ids.slice(), pts: p.pts.slice() }));
    for (let k = open.length - 1; k >= 0; k--) if (open[k].ids[0] === open[k].ids[open[k].ids.length - 1]) { rings.push(open[k].pts); open.splice(k, 1); }
    while (open.length) {
        const cur = open.pop();
        let grew = true;
        while (grew && cur.ids[0] !== cur.ids[cur.ids.length - 1]) {
            grew = false;
            const end = cur.ids[cur.ids.length - 1];
            for (let k = 0; k < open.length; k++) {
                const o = open[k];
                if (o.ids[0] === end) { cur.ids.push(...o.ids.slice(1)); cur.pts.push(...o.pts.slice(1)); }
                else if (o.ids[o.ids.length - 1] === end) { cur.ids.push(...o.ids.slice(0, -1).reverse()); cur.pts.push(...o.pts.slice(0, -1).reverse()); }
                else continue;
                open.splice(k, 1); grew = true; break;
            }
        }
        if (cur.ids[0] === cur.ids[cur.ids.length - 1]) rings.push(cur.pts);
    }
    return rings;
}

// Fill rings (even-odd, all together) on a raster of W x H cells of size `cell`; calls
// set(index) for each cell whose centre is inside.
export function fillRings(rings, W, H, cell, set) {
    let z0 = Infinity, z1 = -Infinity;
    for (const r of rings) for (const p of r) { if (p[1] < z0) z0 = p[1]; if (p[1] > z1) z1 = p[1]; }
    const j0 = Math.max(0, Math.floor(z0 / cell - 0.5)), j1 = Math.min(H - 1, Math.ceil(z1 / cell - 0.5));
    const xs = [];
    for (let j = j0; j <= j1; j++) {
        const z = (j + 0.5) * cell;
        xs.length = 0;
        for (const r of rings) {
            for (let i = 0, k = r.length - 1; i < r.length; k = i++) {
                const a = r[k], b = r[i];
                if ((a[1] > z) !== (b[1] > z)) xs.push(a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]));
            }
        }
        if (xs.length < 2) continue;
        xs.sort((p, q) => p - q);
        for (let k = 0; k + 1 < xs.length; k += 2) {
            const i0 = Math.max(0, Math.ceil(xs[k] / cell - 0.5)), i1 = Math.min(W - 1, Math.floor(xs[k + 1] / cell - 0.5));
            for (let i = i0; i <= i1; i++) set(j * W + i);
        }
    }
}

export function convexHull(pts) {
    const p = pts.map((q) => [q[0], q[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (p.length < 3) return p;
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
    up.pop(); lo.pop();
    return lo.concat(up);
}
// The smallest rectangle round a polygon: { x, z, w, d, rot } where w lies along the
// direction rot (radians, from +x towards +z), d across it. rot is folded into
// (-pi/4, pi/4] so that a box near the axes has rot near 0.
export function minRect(pts) {
    const h = convexHull(pts);
    if (h.length < 3) return null;
    let best = null;
    for (let i = 0; i < h.length; i++) {
        const a = h[i], b = h[(i + 1) % h.length];
        let ux = b[0] - a[0], uz = b[1] - a[1];
        const l = Math.hypot(ux, uz); if (l < 1e-6) continue;
        ux /= l; uz /= l;
        let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
        for (const p of h) { const u = p[0] * ux + p[1] * uz, v = -p[0] * uz + p[1] * ux; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
        const area = (u1 - u0) * (v1 - v0);
        if (!best || area < best.area) {
            const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
            best = { area, x: cu * ux - cv * uz, z: cu * uz + cv * ux, w: u1 - u0, d: v1 - v0, rot: Math.atan2(uz, ux) };
        }
    }
    // fold the angle
    let { rot, w, d } = best;
    while (rot > Math.PI / 4) { rot -= Math.PI / 2; [w, d] = [d, w]; }
    while (rot <= -Math.PI / 4) { rot += Math.PI / 2; [w, d] = [d, w]; }
    return { x: best.x, z: best.z, w, d, rot, area: best.area };
}
// Clip a polygon by the half plane n.p <= c.
export function clipHalf(poly, nx, nz, c) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        const da = a[0] * nx + a[1] * nz - c, db = b[0] * nx + b[1] * nz - c;
        if (da <= 0) out.push(a);
        if ((da < 0) !== (db < 0) && da !== db) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    return out;
}
export function distToSeg(px, pz, ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    let t = l2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    const qx = ax + dx * t, qz = az + dz * t;
    return { d: Math.hypot(px - qx, pz - qz), x: qx, z: qz, t };
}
export function nearestOnLine(px, pz, line) {
    let best = null;
    for (let i = 0; i + 1 < line.length; i++) {
        const r = distToSeg(px, pz, line[i][0], line[i][1], line[i + 1][0], line[i + 1][1]);
        if (!best || r.d < best.d) { best = r; best.seg = i; }
    }
    return best;
}
// Douglas-Peucker on a polyline, keeping the points whose index is in `keep`.
export function simplify(pts, tol, keep) {
    const n = pts.length;
    if (n <= 2) return pts.map((_, i) => i);
    const mark = new Uint8Array(n); mark[0] = mark[n - 1] = 1;
    if (keep) for (const k of keep) mark[k] = 1;
    const anchors = []; for (let i = 0; i < n; i++) if (mark[i]) anchors.push(i);
    const rec = (a, b) => {
        let md = 0, mi = -1;
        for (let i = a + 1; i < b; i++) { const r = distToSeg(pts[i][0], pts[i][1], pts[a][0], pts[a][1], pts[b][0], pts[b][1]); if (r.d > md) { md = r.d; mi = i; } }
        if (md > tol) { mark[mi] = 1; rec(a, mi); rec(mi, b); }
    };
    for (let k = 0; k + 1 < anchors.length; k++) rec(anchors[k], anchors[k + 1]);
    const out = []; for (let i = 0; i < n; i++) if (mark[i]) out.push(i);
    return out;
}
export function segIntersect(a, b, c, d) {
    const r0 = b[0] - a[0], r1 = b[1] - a[1], s0 = d[0] - c[0], s1 = d[1] - c[1];
    const den = r0 * s1 - r1 * s0;
    if (Math.abs(den) < 1e-9) return null;
    const t = ((c[0] - a[0]) * s1 - (c[1] - a[1]) * s0) / den, u = ((c[0] - a[0]) * r1 - (c[1] - a[1]) * r0) / den;
    if (t <= 1e-6 || t >= 1 - 1e-6 || u <= 1e-6 || u >= 1 - 1e-6) return null;
    return { t, u, x: a[0] + r0 * t, z: a[1] + r1 * t };
}
