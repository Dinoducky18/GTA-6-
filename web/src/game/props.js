// Things people wear that are not clothes of the pack: caps, a peaked cap, a hard hat, a
// beanie, a chef's hat, a helmet, glasses, a backpack, a shoulder bag, and (for the four
// who can be played) a bandana over the face, a face mask and a balaclava. Each is a small mesh
// made here in the space of the base head (or back, or hip) and hung on the nearest
// vertices of the base mesh, so it follows every head's shape like the clothes do.
//
//   propMesh(kind, hb) -> { pos: [x, y, z ...] in base-mesh units, idx, zone: [0 | 1 | 2 per vertex], on: 'head' | 'back' | 'hip' }
// hb: the base head's measures (humans.js headBase) plus back and hip points.
// Zones take the instance's three colours: 0 the main one, 1 the second (a band, a visor), 2 the third (shiny).

const TAU = Math.PI * 2;

class Mesh {
    constructor() { this.pos = []; this.idx = []; this.zone = []; }
    v(x, y, z, zone) { this.pos.push(x, y, z); this.zone.push(zone); return this.zone.length - 1; }
    // rings of n points: list of [y, rx, rz, cx, cz] joined into a tube (closed at an end when the radius is 0)
    lathe(rings, n, zone, cy = 0) {
        const start = this.zone.length;
        for (const r of rings) for (let i = 0; i < n; i++) { const a = i / n * TAU; this.v((r[3] || 0) + Math.sin(a) * r[1], cy + r[0], (r[4] || 0) + Math.cos(a) * r[2], typeof zone === 'function' ? zone(r, i) : zone); }
        for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) {
            const a = start + k * n + i, b = start + k * n + (i + 1) % n, c = a + n, d = b + n;
            this.idx.push(a, b, c, b, d, c);
        }
        return this;
    }
    box(x0, y0, z0, x1, y1, z1, zone, round = 0) {
        const s = this.zone.length, r = round;
        for (const [x, y, z] of [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]) this.v(x + (x === x0 ? r : -r) * (z === z0 || z === z1 ? 0.5 : 0), y, z, zone);
        for (const q of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [0, 4, 7, 3]]) this.idx.push(s + q[0], s + q[1], s + q[2], s + q[0], s + q[2], s + q[3]);
        return this;
    }
    // a flat strip from points [[x, y, z] ...] of the given half-width across `axis`
    strip(pts, half, zone, ax = [1, 0, 0]) {
        const s = this.zone.length;
        for (const p of pts) { this.v(p[0] - ax[0] * half, p[1] - ax[1] * half, p[2] - ax[2] * half, zone); this.v(p[0] + ax[0] * half, p[1] + ax[1] * half, p[2] + ax[2] * half, zone); }
        for (let i = 0; i + 1 < pts.length; i++) { const a = s + i * 2; this.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        return this;
    }
}

// the skull above a height as rings: [y, rx, rz, 0, cz] from the brim line up to the crown
function dome(hb, y0, grow, n = 6) {
    const top = hb.hy1 + grow, rx = hb.hx * 0.93 + grow, rz = (hb.hz1 - hb.hz0) / 2 * 0.97 + grow, cz = hb.C[2] - 0.05, cy = hb.C[1], out = [];
    for (let k = 0; k <= n; k++) {
        const yy = y0 + (top - y0) * Math.sin(k / n * Math.PI / 2), e = Math.min(1, Math.max(0, (yy - cy) / (top - cy))), r = Math.sqrt(Math.max(0, 1 - e * e));
        out.push([yy, rx * r, rz * r, 0, cz]);
    }
    return out;
}

export function propMesh(kind, hb) {
    const m = new Mesh(), eye = hb.eyeY, top = hb.hy1, brim = eye + 0.52 * (top - eye), cz = hb.C[2] - 0.05, rz = (hb.hz1 - hb.hz0) / 2, rx = hb.hx;
    let on = 'head';
    if (kind === 'cap') {
        m.lathe(dome(hb, brim, 0.07), 14, 0);
        // the peak: a curved plate out over the eyes
        const pts = [];
        for (let i = 0; i <= 6; i++) { const a = (i / 6 - 0.5) * 1.9; pts.push([Math.sin(a) * rx * 0.95, brim + 0.02, cz + Math.cos(a) * rz * 0.98]); }
        const s = m.zone.length;
        for (const p of pts) { m.v(p[0], p[1], p[2], 1); m.v(p[0] * 1.08, p[1] - 0.12, p[2] + 0.62 * (1 - (p[0] / rx) ** 2 * 0.6), 1); }
        for (let i = 0; i < 6; i++) { const a = s + i * 2; m.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    } else if (kind === 'beanie') {
        m.lathe(dome(hb, eye + 0.3 * (top - eye), 0.1), 14, (r) => (r[0] < eye + 0.42 * (top - eye) ? 1 : 0));
    } else if (kind === 'hardhat' || kind === 'helmet') {
        const low = kind === 'helmet' ? eye - 0.15 : brim - 0.05, g = kind === 'helmet' ? 0.22 : 0.16;
        m.lathe(dome(hb, low, g), 16, 2);
        if (kind === 'hardhat') {
            m.lathe([[low, rx * 0.93 + g, rz * 0.97 + g, 0, cz], [low - 0.03, rx + g + 0.14, rz + g + 0.3, 0, cz + 0.1]], 16, 2);          // the rim, wider in front
            m.strip([[0, top + g - 0.02, cz + rz * 0.75], [0, top + g + 0.035, cz + rz * 0.3], [0, top + g + 0.04, cz - rz * 0.3], [0, top + g - 0.02, cz - rz * 0.8]], 0.1, 2);      // the ridge
        } else m.strip([[0, eye + 0.16, cz + rz + 0.24], [0, eye - 0.12, cz + rz + 0.25]], rx * 0.8, 1);                 // a dark visor
    } else if (kind === 'peaked') {
        const b0 = brim - 0.02, b1 = brim + 0.32;
        m.lathe([[b0, rx * 0.95 + 0.06, rz * 0.98 + 0.06, 0, cz], [b1, rx * 0.95 + 0.07, rz * 0.98 + 0.07, 0, cz]], 16, 1);                 // the band
        m.lathe([[b1, rx * 0.95 + 0.07, rz * 0.98 + 0.07, 0, cz], [b1 + 0.26, rx + 0.3, rz + 0.34, 0, cz + 0.03], [b1 + 0.34, rx + 0.2, rz + 0.22, 0, cz], [b1 + 0.36, 0, 0, 0, cz]], 16, 0);      // the crown, wider than the band
        const s = m.zone.length;
        for (let i = 0; i <= 6; i++) { const a = (i / 6 - 0.5) * 1.7, x = Math.sin(a) * rx * 0.97, z = cz + Math.cos(a) * (rz + 0.05); m.v(x, b0 + 0.02, z, 2); m.v(x * 1.05, b0 - 0.14, z + 0.42 * (1 - (x / rx) ** 2 * 0.7), 2); }
        for (let i = 0; i < 6; i++) { const a = s + i * 2; m.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    } else if (kind === 'chef') {
        const b0 = brim, b1 = brim + 0.45;
        m.lathe([[b0, rx * 0.95 + 0.06, rz * 0.98 + 0.06, 0, cz], [b1, rx * 0.95 + 0.07, rz * 0.98 + 0.07, 0, cz]], 14, 0);
        m.lathe([[b1, rx * 0.95 + 0.07, rz * 0.98 + 0.07, 0, cz], [b1 + 0.5, rx + 0.32, rz + 0.3, 0, cz], [b1 + 1.2, rx + 0.42, rz + 0.4, 0, cz], [b1 + 1.55, rx + 0.3, rz + 0.28, 0, cz], [b1 + 1.65, 0, 0, 0, cz]], 14, 0);
    } else if (kind === 'glasses' || kind === 'shades') {
        const ex = hb.eyeX, ey = eye + 0.01, fz = hb.eyeZ + 0.28, zone = kind === 'shades' ? 2 : 1;
        for (const s of [1, -1]) {
            // a rim: a ring of small quads round the eye; shades are filled in
            const n = 12, s0 = m.zone.length, rw = 0.27, rh = 0.2, t = 0.022;
            for (let i = 0; i < n; i++) { const a = i / n * TAU; m.v(s * ex + Math.cos(a) * rw, ey + Math.sin(a) * rh, fz - Math.abs(Math.cos(a)) * 0.03 * (Math.cos(a) * s > 0 ? 1.6 : 0.3), zone); m.v(s * ex + Math.cos(a) * (rw - t), ey + Math.sin(a) * (rh - t), fz - Math.abs(Math.cos(a)) * 0.03 * (Math.cos(a) * s > 0 ? 1.6 : 0.3), zone); }
            for (let i = 0; i < n; i++) { const a = s0 + i * 2, b = s0 + ((i + 1) % n) * 2; m.idx.push(a, b, a + 1, b, b + 1, a + 1); }
            if (kind === 'shades') { const c = m.v(s * ex, ey, fz + 0.005, 2); for (let i = 0; i < n; i++) m.idx.push(c, s0 + i * 2 + 1, s0 + ((i + 1) % n) * 2 + 1); }
            // the side piece back to the ear
            m.strip([[s * (ex + rw), ey + 0.03, fz - 0.05], [s * (rx * 0.98), ey + 0.03, hb.eyeZ - 0.45], [s * (rx * 0.99), ey - 0.02, hb.eyeZ - 0.95]], 0.016, zone, [0, 1, 0]);
        }
        m.strip([[-(ex - 0.27), ey + 0.05, fz], [0, ey + 0.07, fz + 0.02], [ex - 0.27, ey + 0.05, fz]], 0.016, zone, [0, 1, 0]);      // the bridge
    } else if (kind === 'bandana' || kind === 'facemask' || kind === 'balaclava') {
        // cloth over the lower face: rows from under the eyes down past the chin, each a
        // curve round the face (wider at the cheekbones, drawn in to the jaw), standing
        // just clear of the nose; a bandana is tied round the back, a mask has loops to
        // the ears, a balaclava goes all the way round and over the head
        const chin = hb.chin, face = eye - chin, noseZ = hb.hz1 + 0.07, backR = cz - hb.hz0 + 0.08;
        const full = kind === 'balaclava', half = kind === 'facemask' ? 0.95 : 1.75;
        const yTop = eye - (kind === 'facemask' ? 0.3 : 0.2) * face, yBot = chin - (full ? 0.75 : kind === 'bandana' ? 0.42 : 0.1);
        const rows = 7, cols = full ? 20 : 12, s0 = m.zone.length;
        for (let r = 0; r <= rows; r++) {
            const t = r / rows, y0 = yTop + (yBot - yTop) * t;
            const low = Math.max(0, (eye - 0.3 * face - y0) / (face * 0.75));      // 0 at the nose, 1 at the chin and below
            // (the cloth hangs from the nose: it stands off the mouth and the chin, a mask is drawn in under the chin)
            const sx = rx * (0.99 - 0.16 * Math.min(1, low)) + 0.08, fz = noseZ - cz - Math.min(1, low) * (kind === 'bandana' ? 0.12 : 0.22) - Math.max(0, low - 1) * (kind === 'bandana' ? 0.1 : 0.9), bz = backR * (1 - 0.3 * Math.min(1, low));
            for (let c = 0; c <= cols; c++) {
                const a = full ? c / cols * TAU : (c / cols * 2 - 1) * half;
                // (a bandana hangs to a point in front)
                const y = y0 - (kind === 'bandana' ? t * t * 0.28 * Math.max(0, Math.cos(a)) : 0);
                m.v(Math.sin(a) * sx, y, cz + Math.cos(a) * (Math.cos(a) > 0 ? fz : bz), kind === 'facemask' && (r === 0 || r === rows) ? 1 : 0);
            }
        }
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = s0 + r * (cols + 1) + c, b = a + 1, d = a + cols + 1, e = d + 1; m.idx.push(a, d, b, b, d, e); }
        if (kind === 'bandana') {
            // round the back of the head, and the knot
            const pts = [];
            for (let i = 0; i <= 10; i++) { const a = half + (TAU - 2 * half) * i / 10; pts.push([Math.sin(a) * (rx * 0.99 + 0.07), yTop - 0.16 - 0.1 * Math.sin(i / 10 * Math.PI), cz + Math.cos(a) * (Math.cos(a) > 0 ? noseZ - cz : backR)]); }
            m.strip(pts, 0.13, 0, [0, 1, 0]);
            m.box(-0.14, yTop - 0.42, cz - backR - 0.16, 0.14, yTop - 0.14, cz - backR, 1, 0.04);
        } else if (kind === 'facemask') {
            for (const s of [1, -1]) for (const yy of [yTop - 0.06, yBot + 0.1]) m.strip([[s * Math.sin(half) * (rx + 0.05), yy, cz + Math.cos(half) * (noseZ - cz) * 0.9], [s * rx * 1.0, (yy + eye - 0.25) / 2, hb.eyeZ - 0.6], [s * rx * 1.0, eye - 0.22, hb.eyeZ - 1.0]], 0.014, 1, [0, 1, 0]);
        } else {
            // over the head, down to the brow: the eyes look out between the two
            m.lathe(dome(hb, eye + 0.2 * (top - eye), 0.08, 7), 20, 0);
            // (the bridge of the nose between the eyes joins them)
            m.strip([[0, eye + 0.22 * (top - eye), noseZ - 0.02], [0, yTop + 0.02, noseZ + 0.0]], 0.13, 0);
        }
    } else if (kind === 'backpack') {
        on = 'back';
        const y0 = hb.backY - 1.9, y1 = hb.backY + 0.35, z0 = hb.backZ - 1.25, z1 = hb.backZ - 0.05;
        m.box(-1.25, y0, z0, 1.25, y1, z1, 0, 0.3);
        m.box(-0.9, y0 + 0.25, z0 - 0.28, 0.9, y0 + 1.1, z0, 1, 0.2);                         // a pocket
        // straps over the shoulders: many short pieces, each riding on the body where it lies, so
        // that they follow a chest they were not drawn for; they end under the arms
        for (const s of [1, -1]) {
            const path = [[s * 0.75, y1 - 0.1, z1], [s * 0.85, hb.backY + 0.95, hb.backZ + 0.55], [s * 0.9, hb.backY + 0.6, hb.backZ + 1.8], [s * 0.98, hb.backY - 0.2, hb.backZ + 2.12], [s * 1.12, hb.backY - 1.0, hb.backZ + 2.0], [s * 1.5, hb.backY - 1.5, hb.backZ + 1.2]], pts = [];
            for (let k = 0; k + 1 < path.length; k++) for (let j = 0; j < 4; j++) pts.push(path[k].map((v, c) => v + (path[k + 1][c] - v) * j / 4));
            pts.push(path[path.length - 1]);
            m.strip(pts, 0.17, 1);
        }
    } else if (kind === 'shoulder') {
        on = 'hip';
        m.box(hb.hipX + 0.15, hb.hipY - 0.9, -1.1, hb.hipX + 0.75, hb.hipY + 0.9, 1.1, 0, 0.1);
        m.strip([[hb.hipX + 0.45, hb.hipY + 0.9, 0.2], [hb.hipX + 0.5, hb.backY - 0.6, 0.9], [0.8, hb.backY + 0.95, 0.2], [-0.9, hb.backY + 0.2, -1.0], [hb.hipX * 0.4, hb.hipY + 1.6, -1.2], [hb.hipX + 0.45, hb.hipY + 0.9, -0.3]], 0.12, 1, [0, 0, 1]);
    }
    return { pos: m.pos, idx: m.idx, zone: m.zone, on };
}
export const PROP_KINDS = ['cap', 'beanie', 'hardhat', 'helmet', 'peaked', 'chef', 'glasses', 'shades', 'backpack', 'shoulder', 'bandana', 'facemask', 'balaclava'];
