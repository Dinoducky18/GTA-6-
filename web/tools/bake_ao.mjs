// Bakes the cars' ambient occlusion (how much of the sky each point of a car body sees) into
// one number per vertex, in JavaScript, at build time: the same job as the Blender bake
// (web/tools/blender/cars/bake_ao.py), with no Blender needed. Writes the same files the game
// reads (web/models/cars/ao/<id>.ao, see src/vehicles/carao.js).
//
//   node --import ./web/test/lib/three-node.mjs web/tools/bake_ao.mjs [out dir] [ids|all] [--rays 128] [--threads 4] [--compare dir]
//
//   out dir     where the .ao files go (default web/models/cars/ao)
//   --compare   instead of writing, bake and compare with the tables in that directory
//               (mean and 95th-percentile difference per level, in steps of the 0..255 scale)
//
// What it does, per model and level of detail (0 full, 1 mid, 2 far), as bake_ao.py did:
//   - the occluders: every piece of the body (shell and panels; glass left out, so light reaches
//     the cabin), the wheels as 16-sided cylinders, the road as a plane at height 0
//   - per vertex: rays over the hemisphere round its normal, cosine-weighted, out to 1.1 m (the
//     Blender world's AO distance); the share that escapes is the value
//   - corners of neighbouring triangles at one point facing the same way are one vertex of the
//     surface: baked once (less noise, no seams)
//   - lamps and lit surfaces keep their own colour (255)
//   - 32 steps on the 0..255 scale, the file deflated (zlib)
// The rays run against a bounding-volume hierarchy of the triangles; models are shared out
// between worker threads.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = (f) => pathToFileURL(path.resolve(here, '..', 'src', 'vehicles', f)).href;
const DIST = 1.1;

// ------------------------------------------------------------------ a BVH over triangles
function buildBVH(tri) {      // tri: Float32Array, 9 numbers a triangle
    const n = tri.length / 9, cx = new Float32Array(n), cy = new Float32Array(n), cz = new Float32Array(n);
    for (let i = 0; i < n; i++) { const o = i * 9; cx[i] = (tri[o] + tri[o + 3] + tri[o + 6]) / 3; cy[i] = (tri[o + 1] + tri[o + 4] + tri[o + 7]) / 3; cz[i] = (tri[o + 2] + tri[o + 5] + tri[o + 8]) / 3; }
    const idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i;
    const maxNodes = 2 * n + 1;
    const bmin = new Float32Array(maxNodes * 3), bmax = new Float32Array(maxNodes * 3), left = new Int32Array(maxNodes), right = new Int32Array(maxNodes), start = new Uint32Array(maxNodes), count = new Uint32Array(maxNodes);
    let nodes = 0;
    const build = (s, e) => {
        const id = nodes++;
        let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
        for (let i = s; i < e; i++) { const o = idx[i] * 9; for (let k = 0; k < 9; k += 3) { const x = tri[o + k], y = tri[o + k + 1], z = tri[o + k + 2]; if (x < x0) x0 = x; if (y < y0) y0 = y; if (z < z0) z0 = z; if (x > x1) x1 = x; if (y > y1) y1 = y; if (z > z1) z1 = z; } }
        bmin[id * 3] = x0; bmin[id * 3 + 1] = y0; bmin[id * 3 + 2] = z0; bmax[id * 3] = x1; bmax[id * 3 + 1] = y1; bmax[id * 3 + 2] = z1;
        if (e - s <= 4) { left[id] = -1; start[id] = s; count[id] = e - s; return id; }
        const ex = x1 - x0, ey = y1 - y0, ez = z1 - z0, c = ex > ey && ex > ez ? cx : ey > ez ? cy : cz;
        // median split along the longest side
        const m = (s + e) >> 1;
        const sel = (lo, hi, k) => {      // quickselect on idx[lo..hi) by c
            while (hi - lo > 1) {
                const pv = c[idx[(lo + hi) >> 1]];
                let i = lo, j = hi - 1;
                while (i <= j) { while (c[idx[i]] < pv) i++; while (c[idx[j]] > pv) j--; if (i <= j) { const t = idx[i]; idx[i] = idx[j]; idx[j] = t; i++; j--; } }
                if (k <= j) hi = j + 1; else if (k >= i) lo = i; else return;
            }
        };
        sel(s, e, m);
        left[id] = build(s, m); right[id] = build(m, e);
        return id;
    };
    build(0, n);
    return { tri, idx, bmin, bmax, left, right, start, count, stack: new Int32Array(128) };
}

// does the ray (o, d) hit anything closer than tmax?
function occluded(B, ox, oy, oz, dx, dy, dz, tmax) {
    if (dy < 0 && -oy / dy < tmax) return true;          // the road
    const { tri, idx, bmin, bmax, left, right, start, count, stack } = B;
    const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
    let sp = 0; stack[sp++] = 0;
    while (sp) {
        const nd = stack[--sp], b = nd * 3;
        let t0 = (bmin[b] - ox) * ix, t1 = (bmax[b] - ox) * ix; if (t0 > t1) { const t = t0; t0 = t1; t1 = t; }
        let u0 = (bmin[b + 1] - oy) * iy, u1 = (bmax[b + 1] - oy) * iy; if (u0 > u1) { const t = u0; u0 = u1; u1 = t; }
        if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1;
        let v0 = (bmin[b + 2] - oz) * iz, v1 = (bmax[b + 2] - oz) * iz; if (v0 > v1) { const t = v0; v0 = v1; v1 = t; }
        if (v0 > t0) t0 = v0; if (v1 < t1) t1 = v1;
        if (t1 < 0 || t0 > t1 || t0 > tmax) continue;
        if (left[nd] < 0) {
            for (let i = start[nd], e = start[nd] + count[nd]; i < e; i++) {
                const o = idx[i] * 9;
                const ax = tri[o], ay = tri[o + 1], az = tri[o + 2];
                const e1x = tri[o + 3] - ax, e1y = tri[o + 4] - ay, e1z = tri[o + 5] - az, e2x = tri[o + 6] - ax, e2y = tri[o + 7] - ay, e2z = tri[o + 8] - az;
                const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
                const det = e1x * px + e1y * py + e1z * pz;
                if (det > -1e-12 && det < 1e-12) continue;
                const inv = 1 / det, sx = ox - ax, sy = oy - ay, sz = oz - az;
                const u = (sx * px + sy * py + sz * pz) * inv; if (u < 0 || u > 1) continue;
                const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
                const v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue;
                const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
                if (t > 1e-4 && t < tmax) return true;
            }
        } else { stack[sp++] = left[nd]; stack[sp++] = right[nd]; }
    }
    return false;
}

// cosine-weighted directions about +z (Hammersley points), rotated per vertex
function hemisphere(n) {
    const d = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
        let bits = i; bits = ((bits << 16) | (bits >>> 16)) >>> 0; bits = (((bits & 0x55555555) << 1) | ((bits & 0xAAAAAAAA) >>> 1)) >>> 0; bits = (((bits & 0x33333333) << 2) | ((bits & 0xCCCCCCCC) >>> 2)) >>> 0; bits = (((bits & 0x0F0F0F0F) << 4) | ((bits & 0xF0F0F0F0) >>> 4)) >>> 0; bits = (((bits & 0x00FF00FF) << 8) | ((bits & 0xFF00FF00) >>> 8)) >>> 0;
        const u = (i + 0.5) / n, v = bits / 4294967296, r = Math.sqrt(u), a = 2 * Math.PI * v;
        d[i * 3] = r * Math.cos(a); d[i * 3 + 1] = r * Math.sin(a); d[i * 3 + 2] = Math.sqrt(Math.max(0, 1 - u));
    }
    return d;
}

function wheelTris(list, out) {
    const N = 16;
    for (const [x, y, z, r, w] of list) {
        const P = (side, k) => [x + side * w * 0.5, y + Math.sin(2 * Math.PI * k / N) * r, z + Math.cos(2 * Math.PI * k / N) * r];
        for (let k = 0; k < N; k++) {
            const a = P(-1, k), b = P(-1, k + 1), c = P(1, k + 1), d = P(1, k);
            out.push(...a, ...b, ...c, ...a, ...c, ...d);
            out.push(x - w * 0.5, y, z, ...P(-1, k), ...P(-1, k + 1), x + w * 0.5, y, z, ...P(1, k + 1), ...P(1, k));
        }
    }
}

// one model: the bytes of its .ao file (and the raw per-level arrays for comparing)
export async function bakeModel(id, rays = 128, lods = [0, 1, 2]) {
    globalThis.__NH_BAKING = true;
    const { buildBody, dropBody } = await import(SRC('carbody.js'));
    const { setCarAo } = await import(SRC('carao.js'));
    setCarAo({});
    const H = hemisphere(rays);
    const levels = [];
    for (const lod of lods) {
        dropBody(id, lod);
        const m = buildBody(id, lod);
        const pieces = [m.geometry, ...Object.values(m.parts || {}).map((p) => p.geometry).filter(Boolean)];
        const occ = [];
        for (const g of pieces) { const p = g.attributes.position.array; for (let i = 0; i < p.length; i++) occ.push(p[i]); }
        wheelTris([...(m.wheels || []), ...(m.extraWheels || [])].map((w) => [w.x, w.y, w.z, w.r, w.w]), occ);
        const B = buildBVH(Float32Array.from(occ));
        const lv = [];
        for (const g of pieces) {
            const p = g.attributes.position.array, nr = g.attributes.normal.array, mt = g.attributes.aMat.array, n = g.attributes.position.count;
            // A corner whose triangle faces away from its normal (the back of a double-sided strip: shut lines,
            // window rubbers) is aimed by its triangle, as the renderer does; its key keeps it apart, and the
            // corners of one point are averaged afterwards (front and back alike, as bake_ao.py averaged them).
            const keyOf = new Map(), val = new Float32Array(n), uniq = [], groupOf = new Map(), grp = new Int32Array(n);
            // first: which points have corners facing both ways (double-sided strips; a liner, facing in only, is not flipped)
            const faces = new Map(), backAt = new Uint8Array(n);
            for (let t = 0; t < n; t += 3) {
                const ax = p[t * 3], ay = p[t * 3 + 1], az = p[t * 3 + 2];
                const e1x = p[t * 3 + 3] - ax, e1y = p[t * 3 + 4] - ay, e1z = p[t * 3 + 5] - az, e2x = p[t * 3 + 6] - ax, e2y = p[t * 3 + 7] - ay, e2z = p[t * 3 + 8] - az;
                const gx = e1y * e2z - e1z * e2y, gy = e1z * e2x - e1x * e2z, gz = e1x * e2y - e1y * e2x;
                for (let i = t; i < t + 3 && i < n; i++) {
                    const b = gx * nr[i * 3] + gy * nr[i * 3 + 1] + gz * nr[i * 3 + 2] < 0 ? 2 : 1; backAt[i] = b;
                    const gk = `${Math.round(p[i * 3] * 500)},${Math.round(p[i * 3 + 1] * 500)},${Math.round(p[i * 3 + 2] * 500)},${Math.round(nr[i * 3] * 3)},${Math.round(nr[i * 3 + 1] * 3)},${Math.round(nr[i * 3 + 2] * 3)}`;
                    faces.set(gk, (faces.get(gk) || 0) | b);
                }
            }
            for (let t = 0; t < n; t += 3) {
                const ax = p[t * 3], ay = p[t * 3 + 1], az = p[t * 3 + 2];
                const e1x = p[t * 3 + 3] - ax, e1y = p[t * 3 + 4] - ay, e1z = p[t * 3 + 5] - az, e2x = p[t * 3 + 6] - ax, e2y = p[t * 3 + 7] - ay, e2z = p[t * 3 + 8] - az;
                let gx = e1y * e2z - e1z * e2y, gy = e1z * e2x - e1x * e2z, gz = e1x * e2y - e1y * e2x; const gl = Math.hypot(gx, gy, gz) || 1; gx /= gl; gy /= gl; gz /= gl;
                for (let i = t; i < t + 3 && i < n; i++) {
                    const gk = `${Math.round(p[i * 3] * 500)},${Math.round(p[i * 3 + 1] * 500)},${Math.round(p[i * 3 + 2] * 500)},${Math.round(nr[i * 3] * 3)},${Math.round(nr[i * 3 + 1] * 3)},${Math.round(nr[i * 3 + 2] * 3)}`;
                    const back = backAt[i] === 2 && faces.get(gk) === 3;
                    const k = gk + (back ? 'b' : '');
                    let u = keyOf.get(k);
                    if (u === undefined) { u = uniq.length; keyOf.set(k, u); uniq.push([i, 0, 0, 0, 0]); }
                    const q = uniq[u], wx = back ? gx : nr[i * 3], wy = back ? gy : nr[i * 3 + 1], wz = back ? gz : nr[i * 3 + 2];
                    q[1] += wx; q[2] += wy; q[3] += wz; q[4]++;
                    val[i] = u;
                    let g = groupOf.get(gk); if (g === undefined) { g = groupOf.size; groupOf.set(gk, g); } grp[i] = g;
                }
            }
            const res = new Float32Array(uniq.length);
            for (let u = 0; u < uniq.length; u++) {
                const [i] = uniq[u];
                let nx = uniq[u][1], ny = uniq[u][2], nz = uniq[u][3]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
                // a frame round the normal, turned by a per-vertex angle (no banding between neighbours)
                let tx = Math.abs(nx) < 0.9 ? 1 : 0, ty = tx ? 0 : 1, tz = 0;
                let bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx; const bl = Math.hypot(bx, by, bz); bx /= bl; by /= bl; bz /= bl;
                tx = by * nz - bz * ny; ty = bz * nx - bx * nz; tz = bx * ny - by * nx;
                const rot = ((u * 0.6180339887) % 1) * 2 * Math.PI, cr = Math.cos(rot), sr = Math.sin(rot);
                const ox = p[i * 3] + nx * 0.002, oy = p[i * 3 + 1] + ny * 0.002, oz = p[i * 3 + 2] + nz * 0.002;
                let open = 0;
                for (let r = 0; r < rays; r++) {
                    const hx = H[r * 3] * cr - H[r * 3 + 1] * sr, hy = H[r * 3] * sr + H[r * 3 + 1] * cr, hz = H[r * 3 + 2];
                    const dx = tx * hx + bx * hy + nx * hz, dy = ty * hx + by * hy + ny * hz, dz = tz * hx + bz * hy + nz * hz;
                    if (!occluded(B, ox, oy, oz, dx, dy, dz, DIST)) open++;
                }
                res[u] = open / rays;
            }
            const gs = new Float32Array(groupOf.size), gc = new Float32Array(groupOf.size);
            for (let i = 0; i < n; i++) { gs[grp[i]] += res[val[i]]; gc[grp[i]]++; }
            const out = new Uint8Array(n);
            for (let i = 0; i < n; i++) {
                const k = Math.round(mt[i * 4 + 3]) % 32;
                const a = k >= 1 && k <= 16 && k !== 7 ? 1 : gs[grp[i]] / gc[grp[i]];
                out[i] = Math.max(0, Math.min(255, Math.round(Math.round(a * 31) * 255 / 31)));
            }
            lv.push(out);
        }
        levels.push(lv);
        dropBody(id, lod);
    }
    const parts = [];
    for (const lv of levels) {
        const h = Buffer.alloc(4); h.writeUInt32LE(lv.length); parts.push(h);
        for (const a of lv) { const c = Buffer.alloc(4); c.writeUInt32LE(a.length); parts.push(c, Buffer.from(a.buffer, a.byteOffset, a.length)); }
    }
    return { file: zlib.deflateSync(Buffer.concat(parts), { level: 9 }), levels };
}

function readAo(file) {
    const raw = zlib.inflateSync(fs.readFileSync(file)), levels = [];
    for (let p = 0; p < raw.length;) { const n = raw.readUInt32LE(p), lv = []; p += 4; for (let i = 0; i < n; i++) { const c = raw.readUInt32LE(p); p += 4; lv.push(raw.subarray(p, p + c)); p += c; } levels.push(lv); }
    return levels;
}

// ------------------------------------------------------------------ main / workers
if (!isMainThread && workerData && workerData.mini) {
    // the Mini edition grows its full bodies as they were (no finer grid, no added detail): baked as a fourth
    // level appended to the file (carao.js reads it there in that edition)
    globalThis.window = { __NH_EDITION: 'mini' };
    const { ids, rays, out } = workerData;
    for (const id of ids) {
        const t0 = Date.now();
        const { levels } = await bakeModel(id, rays, [0]);
        const f = path.join(out, id + '.ao'), raw = zlib.inflateSync(fs.readFileSync(f));
        // keep the first three levels of the file, then this one
        let p = 0; for (let l = 0; l < 3; l++) { const n = raw.readUInt32LE(p); p += 4; for (let i = 0; i < n; i++) { const c = raw.readUInt32LE(p); p += 4 + c; } }
        const lv = levels[0], parts = [raw.subarray(0, p)], h = Buffer.alloc(4); h.writeUInt32LE(lv.length); parts.push(h);
        for (const a of lv) { const c = Buffer.alloc(4); c.writeUInt32LE(a.length); parts.push(c, Buffer.from(a.buffer, a.byteOffset, a.length)); }
        const file = zlib.deflateSync(Buffer.concat(parts), { level: 9 });
        fs.writeFileSync(f, file);
        parentPort.postMessage({ id, ms: Date.now() - t0, bytes: file.length, mini: true });
    }
} else if (!isMainThread) {
    const { ids, rays, out, compare } = workerData;
    for (const id of ids) {
        const t0 = Date.now();
        const { file, levels } = await bakeModel(id, rays);
        const msg = { id, ms: Date.now() - t0, bytes: file.length };
        if (compare) {
            const f = path.join(compare, id + '.ao');
            if (fs.existsSync(f)) {
                const old = readAo(f);
                msg.cmp = levels.map((lv, l) => {
                    const o = old[l];
                    if (!o || o.length !== lv.length) return null;
                    const d = [];
                    for (let i = 0; i < lv.length; i++) { const a = lv[i], b = o[i]; const n = Math.min(a.length, b.length); for (let v = 0; v < n; v++) d.push(Math.abs(a[v] - b[v])); }
                    d.sort((x, y) => x - y);
                    let sa = 0, sb = 0, cnt = 0; for (let i = 0; i < lv.length; i++) { const n = Math.min(lv[i].length, o[i].length); for (let v = 0; v < n; v++) { sa += lv[i][v]; sb += o[i][v]; cnt++; } }
                    return { mean: d.reduce((s, x) => s + x, 0) / d.length, p95: d[Math.floor(d.length * 0.95)], meanNew: sa / cnt, meanOld: sb / cnt, n: d.length };
                });
            }
        } else fs.writeFileSync(path.join(out, id + '.ao'), file);
        parentPort.postMessage(msg);
    }
} else if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {      // (run, not imported)
    const args = process.argv.slice(2);
    const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
    const pos = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
    const out = path.resolve(pos[0] || path.join(here, '..', 'models', 'cars', 'ao'));
    const rays = +opt('rays', 128), threads = +opt('threads', Math.max(1, Math.min(4, os.cpus().length))), compare = opt('compare', null);
    const { PROFILES } = await import(SRC('carprofiles.js'));
    const ids = !pos[1] || pos[1] === 'all' ? Object.keys(PROFILES) : pos[1].split(',');
    fs.mkdirSync(out, { recursive: true });
    const t0 = Date.now(), all = [];
    await Promise.all(Array.from({ length: threads }, (_, w) => new Promise((res, rej) => {
        const mine = ids.filter((_, i) => i % threads === w);
        if (!mine.length) return res();
        const wk = new Worker(fileURLToPath(import.meta.url), { workerData: { ids: mine, rays, out, compare: compare && path.resolve(compare) }, execArgv: process.execArgv });
        wk.on('message', (m) => { all.push(m); console.log(`${m.id}: ${m.ms} ms, ${m.bytes} bytes` + (m.cmp ? '  ' + m.cmp.map((c, l) => (c ? `lod${l} mean diff ${c.mean.toFixed(1)} p95 ${c.p95} (new ${c.meanNew.toFixed(0)} / old ${c.meanOld.toFixed(0)})` : `lod${l} -`)).join(', ') : '')); });
        wk.on('error', rej); wk.on('exit', res);
    })));
    // the Mini edition's full level, appended
    if (!compare && !args.includes('--no-mini')) await Promise.all(Array.from({ length: threads }, (_, w) => new Promise((res, rej) => {
        const mine = ids.filter((_, i) => i % threads === w);
        if (!mine.length) return res();
        const wk = new Worker(fileURLToPath(import.meta.url), { workerData: { ids: mine, rays, out, mini: true }, execArgv: process.execArgv });
        wk.on('message', (m) => console.log(`${m.id} (Mini full level): ${m.ms} ms, file ${m.bytes} bytes`));
        wk.on('error', rej); wk.on('exit', res);
    })));
    if (compare) {
        const lv = [0, 1, 2].map((l) => { const c = all.map((m) => m.cmp && m.cmp[l]).filter(Boolean); const n = c.reduce((s, x) => s + x.n, 0); return c.length ? { models: c.length, mean: c.reduce((s, x) => s + x.mean * x.n, 0) / n, p95: Math.max(...c.map((x) => x.p95)), meanNew: c.reduce((s, x) => s + x.meanNew * x.n, 0) / n, meanOld: c.reduce((s, x) => s + x.meanOld * x.n, 0) / n } : null; });
        console.log('[bake_ao] compared with ' + compare + ': ' + lv.map((c, l) => (c ? `lod${l}: ${c.models} models, mean |diff| ${c.mean.toFixed(1)} of 255, worst model p95 ${c.p95}, mean value new ${c.meanNew.toFixed(0)} old ${c.meanOld.toFixed(0)}` : `lod${l}: none`)).join('; '));
    }
    console.log(`[bake_ao] ${all.length} models in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
