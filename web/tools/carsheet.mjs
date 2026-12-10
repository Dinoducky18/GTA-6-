// Pictures of the generated cars without a browser: a small software rasteriser draws
// each model's full-detail body (with its wheels) from the side, the front and rear
// three-quarters, or any angle, into PNG files. It is for working on the catalogue: a
// hundred cars are drawn in the time a browser takes to start. It shows shape, panels,
// lamps and colours; it does not show the car material's reflections, lettering or
// patterns (the studio does: node web/test/studio.mjs).
//
//   node --import ./web/test/lib/three-node.mjs web/tools/carsheet.mjs <outdir> [ids|all] [views] [width] [paint]
//     views: side,front34,rear34,front,rear,top (default side,front34,rear34)
//
// Prints one line per model: triangles of the full, mid and far bodies.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const imp = (f) => import(pathToFileURL(path.resolve(here, '..', 'src', 'vehicles', f)).href);
const { buildBody } = await imp('carbody.js');
const { PROFILES } = await imp('carprofiles.js');
const { buildWheel } = await imp('wheels.js');
const { liveryOf } = { liveryOf: (id) => (PROFILES[id].livery !== undefined ? PROFILES[id].livery : id === 'taxi' ? 0xf2c200 : null) };

const [outdir = 'web/test/shots/sheet', idsArg = 'all', viewsArg = 'side,front34,rear34', widthArg = '640', paintArg = ''] = process.argv.slice(2);
fs.mkdirSync(outdir, { recursive: true });
const ids = idsArg === 'all' ? Object.keys(PROFILES) : idsArg.split(',');
const views = viewsArg.split(',');
const W = +widthArg, H = Math.round(W * 0.5);
const PAINTS = [0xb0121a, 0x1c3f8f, 0xd8dade, 0x1b1d20, 0xe0b020, 0x2c6a3c, 0xe06a18, 0x7a8590, 0xf2f2ee, 0x5a1d6b, 0x0f6f8f, 0x8b1a1a];
const VIEW = { side: [Math.PI / 2, 0.06], front34: [0.72, 0.3], rear34: [Math.PI - 0.72, 0.32], front: [0, 0.08], rear: [Math.PI, 0.08], top: [Math.PI / 2, 1.5], high: [0.6, 0.75] };
const LAMP_COL = { 1: [1, 0.97, 0.88], 11: [1, 0.97, 0.88], 12: [1, 1, 1], 13: [0.95, 0.92, 0.8], 2: [0.75, 0.04, 0.03], 14: [0.75, 0.04, 0.03], 6: [1, 0.6, 0.1], 9: [1, 0.6, 0.1], 10: [1, 0.6, 0.1], 8: [0.95, 0.95, 0.95], 3: [1, 0.1, 0.1], 4: [0.15, 0.3, 1], 30: [0.95, 0.95, 0.93] };

function crc32(buf) { let c, crc = ~0; for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return ~crc >>> 0; }
function png(w, h, rgb) {
    const raw = Buffer.alloc((w * 3 + 1) * h);
    for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); }
    const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); };
    const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 3 })), chunk('IEND', Buffer.alloc(0))]);
}

function draw(tris, yaw, pitch, scale, cx, cy, paint) {
    const rgb = Buffer.alloc(W * H * 3), zb = new Float32Array(W * H).fill(-1e9);
    // sky and floor
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 3, t = y / H; rgb[o] = 150 - 40 * t; rgb[o + 1] = 160 - 40 * t; rgb[o + 2] = 175 - 35 * t; }
    const cyaw = Math.cos(yaw), syaw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    // camera looks along -view; the car's +z is its nose
    const L = [0.35, 0.8, 0.45], ll = Math.hypot(...L); L[0] /= ll; L[1] /= ll; L[2] /= ll;
    const P = (x, y, z) => { const xr = x * cyaw - z * syaw, zr = x * syaw + z * cyaw; const yv = y * cp - zr * sp, zv = y * sp + zr * cp; return [cx + xr * scale, cy - yv * scale, zv]; };
    const N = (x, y, z) => { const xr = x * cyaw - z * syaw, zr = x * syaw + z * cyaw; return [xr, y * cp - zr * sp, y * sp + zr * cp]; };
    for (const t of tris) {
        const { p, n, c, m } = t;
        for (let i = 0; i < p.length; i += 9) {
            const A = P(p[i], p[i + 1], p[i + 2]), B = P(p[i + 3], p[i + 4], p[i + 5]), C = P(p[i + 6], p[i + 7], p[i + 8]);
            const area = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
            if (area >= 0 && !t.two) continue;       // back face
            const minX = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), maxX = Math.min(W - 1, Math.ceil(Math.max(A[0], B[0], C[0])));
            const minY = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), maxY = Math.min(H - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
            if (minX > maxX || minY > maxY) continue;
            const col = [];
            for (let v = 0; v < 3; v++) {
                const vi = i / 3 + v, nn = N(n[vi * 3], n[vi * 3 + 1], n[vi * 3 + 2]);
                const kind = Math.round(m[vi * 4 + 3]) % 32, mask = m[vi * 4];
                let r = c[vi * 3], g = c[vi * 3 + 1], b = c[vi * 3 + 2];
                if (mask > 0.5) { r *= paint[0]; g *= paint[1]; b *= paint[2]; }
                if (LAMP_COL[kind]) { const q = LAMP_COL[kind]; col.push([q[0] * 255, q[1] * 255, q[2] * 255]); continue; }
                const wn = [n[vi * 3], n[vi * 3 + 1], n[vi * 3 + 2]];
                const dif = Math.max(0, wn[0] * L[0] + wn[1] * L[1] + wn[2] * L[2]);
                const metal = m[vi * 4 + 2], rough = m[vi * 4 + 1];
                // a streak of sky in whatever faces up and towards the eye, sharper on glossy things
                const spec = Math.pow(Math.max(0, nn[1] * 0.75 + nn[2] * 0.66), 2 + (1 - rough) * 40) * (0.25 + 0.6 * (1 - rough)) * (mask > 0.5 ? 0.8 : 0.4 + metal * 0.6);
                const amb = 0.42 + 0.18 * wn[1];
                const k = amb + dif * 0.75;
                col.push([Math.min(255, (r * k + spec) * 235), Math.min(255, (g * k + spec) * 235), Math.min(255, (b * k + spec) * 235)]);
            }
            const inv = 1 / area;
            for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
                const px = x + 0.5, py = y + 0.5;
                const w0 = ((B[0] - px) * (C[1] - py) - (C[0] - px) * (B[1] - py)) * inv, w1 = ((C[0] - px) * (A[1] - py) - (A[0] - px) * (C[1] - py)) * inv, w2 = 1 - w0 - w1;
                if (w0 < 0 || w1 < 0 || w2 < 0) continue;
                const z = w0 * A[2] + w1 * B[2] + w2 * C[2];
                const o = y * W + x;
                if (z <= zb[o]) continue;
                if (t.glass) {
                    // glass: darken what is behind it, leave the depth alone
                    rgb[o * 3] = rgb[o * 3] * 0.55 + 12; rgb[o * 3 + 1] = rgb[o * 3 + 1] * 0.58 + 16; rgb[o * 3 + 2] = rgb[o * 3 + 2] * 0.62 + 22;
                    continue;
                }
                zb[o] = z;
                rgb[o * 3] = w0 * col[0][0] + w1 * col[1][0] + w2 * col[2][0]; rgb[o * 3 + 1] = w0 * col[0][1] + w1 * col[1][1] + w2 * col[2][1]; rgb[o * 3 + 2] = w0 * col[0][2] + w1 * col[1][2] + w2 * col[2][2];
            }
        }
    }
    return rgb;
}

const arrOf = (g) => ({ p: g.attributes.position.array, n: g.attributes.normal.array, c: g.attributes.color.array, m: g.attributes.aMat.array });
let k = 0;
for (const id of ids) {
    const P = PROFILES[id];
    if (!P) { console.log(id, 'unknown'); continue; }
    const t0 = Date.now();
    const LOD = +(process.env.NH_LOD || 0);      // NH_LOD=1 or 2 draws the mid or the far body instead
    const m = buildBody(id, LOD);
    const ms = Date.now() - t0;
    const tris = [arrOf(m.geometry)];
    for (const part of Object.values(m.parts)) tris.push(arrOf(part.geometry));
    let count = tris.reduce((a, t) => a + t.p.length / 9, 0);
    // wheels: the right-hand ones mirrored
    const wheelOf = (w) => {
        const LOD = +(process.env.NH_LOD || 0);
        const g = buildWheel(w.r, w.w, P.rim || 'five', P.rimColor ?? 0xc8ccd0, LOD ? 2 : 0);
        const a = arrOf(g), n = a.p.length / 3, p = new Float32Array(n * 3), nn = new Float32Array(n * 3);
        const sx = w.left ? 1 : -1;
        for (let i = 0; i < n; i++) { p[i * 3] = a.p[i * 3] * sx + w.x; p[i * 3 + 1] = a.p[i * 3 + 1] + w.y; p[i * 3 + 2] = a.p[i * 3 + 2] + w.z; nn[i * 3] = a.n[i * 3] * sx; nn[i * 3 + 1] = a.n[i * 3 + 1]; nn[i * 3 + 2] = a.n[i * 3 + 2]; }
        if (sx < 0) for (let i = 0; i < n; i += 3) for (const arr of [p, nn]) for (let q = 0; q < 3; q++) { const t = arr[(i + 1) * 3 + q]; arr[(i + 1) * 3 + q] = arr[(i + 2) * 3 + q]; arr[(i + 2) * 3 + q] = t; }
        const c2 = a.c, m2 = a.m;
        if (sx < 0) { const c3 = Float32Array.from(c2), m3 = Float32Array.from(m2); for (let i = 0; i < n; i += 3) { for (let q = 0; q < 3; q++) { const t = c3[(i + 1) * 3 + q]; c3[(i + 1) * 3 + q] = c3[(i + 2) * 3 + q]; c3[(i + 2) * 3 + q] = t; } for (let q = 0; q < 4; q++) { const t = m3[(i + 1) * 4 + q]; m3[(i + 1) * 4 + q] = m3[(i + 2) * 4 + q]; m3[(i + 2) * 4 + q] = t; } } return { p, n: nn, c: c3, m: m3 }; }
        return { p, n: nn, c: c2, m: m2 };
    };
    if (LOD < 2) for (const w of [...m.wheels, ...(m.extraWheels || [])]) tris.push(wheelOf(w));
    const glass = [m.glass, ...Object.values(m.parts).map((q) => q.glass)].filter(Boolean).map((g) => ({ p: g.attributes.position.array, n: g.attributes.normal.array, c: new Float32Array(g.attributes.position.count * 3), m: new Float32Array(g.attributes.position.count * 4), glass: true, two: true }));
    const hex = paintArg ? +paintArg : liveryOf(id) ?? (id === 'taxi' ? 0xf2c200 : PAINTS[k % PAINTS.length]);
    const paint = [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
    const Hc = Math.min(Math.max(P.H, m.profile.box ? m.profile.box.y1 : 0, P.drum ? P.drum.y + P.drum.r : 0), 4.4), span = Math.max(P.L * 1.1, Hc * 2.6);
    const imgs = [];
    for (const v of views) {
        const [yaw, pitch] = VIEW[v] || VIEW.side;
        const scale = W / span * (v === 'side' || v === 'top' ? 0.98 : 0.86);
        const rgb = draw([...tris, ...glass], yaw, pitch, scale, W / 2, H * 0.5 + Hc * 0.5 * scale * Math.cos(pitch), paint);
        if (process.env.NH_SHEET) imgs.push(rgb); else fs.writeFileSync(path.join(outdir, `${id}_${v}.png`), png(W, H, rgb));
    }
    // NH_SHEET=1: the views in one picture, two a row (for comparing by eye)
    if (imgs.length) {
        const cols = Math.min(2, imgs.length), rows = Math.ceil(imgs.length / cols), out = Buffer.alloc(W * cols * H * rows * 3, 128);
        imgs.forEach((rgb, i) => { const cx = i % cols, cy = Math.floor(i / cols); for (let y = 0; y < H; y++) rgb.copy(out, ((cy * H + y) * W * cols + cx * W) * 3, y * W * 3, (y + 1) * W * 3); });
        fs.writeFileSync(path.join(outdir, `${id}.png`), png(W * cols, H * rows, out));
    }
    const mid = buildBody(id, 1).geometry.attributes.position.count / 3, far = buildBody(id, 2).geometry.attributes.position.count / 3;
    console.log(`${id}: ${P.make} ${P.model} (${P.year}) full ${Math.round(count)} mid ${mid} far ${far} triangles, ${ms} ms`);
    k++;
}
