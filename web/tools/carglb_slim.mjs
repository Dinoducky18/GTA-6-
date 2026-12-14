// Makes a game-ready car body (web/assets/cars/<id>.glb) from a downloaded car model
// (a .glb from Sketchfab or elsewhere). Round 29.
//
//   node --import ./web/test/lib/three-node.mjs web/tools/carglb_slim.mjs <id> <source.glb> [--light] [--inspect] [--out file.glb] [--work dir] [--no-cut]
//
// <id> is the car's id in the catalogue (src/vehicles/carprofiles.js); its settings (which way
// the nose points, which materials are paint, lamps, glass, wheels or rubbish) are in
// carglb_cars.mjs next to this file. --inspect prints the source's materials with where they
// sit on the car (to write those settings) and writes nothing.
//
// What comes out (read by src/vehicles/carglb.js):
//   - node "body": the whole car but its glass and wheels, ONE draw call. Every vertex carries
//     its colour (COLOR_0: the material's colour times its picture, sampled at that vertex:
//     no pictures are kept) and _AMAT, the game's own car-surface code (paint mask,
//     roughness, metalness, lamp/glass code: src/vehicles/carkit.js). With it the game's car
//     shader paints the body, lights the head and brake lamps and the sirens, dirties it.
//   - node "glass": the windows (drawn with the game's car glass).
//   - nodes "wheel_rr", "wheel_rl", "wheel_fr", "wheel_fl": each wheel, its origin at its
//     centre (they are hung on the car's suspension and turn).
//   - node "lod1": the mid copy for the traffic (under 6,500 triangles, no wheels, windows dark).
//     Far away the game's own far body of the id is drawn: these models simplified to
//     700 triangles came apart (their panels are separate shells), the generated one holds.
// The car is turned nose to +z, stood on y = 0, and scaled to the catalogue's length.
//
// The downloaded file is only read as data (no script in it is run). The pictures are
// shrunk by web/tools/carglb_tex.py (Pillow) to 64 x 64 for the colour sampling.

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MeshoptSimplifier } from '../vendor/tools/meshopt_simplifier.module.js';
import { CARS } from './carglb_cars.mjs';
import { PROFILES } from '../src/vehicles/carprofiles.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (n) => args.includes('--' + n);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const [id, srcFile] = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && ['out', 'work', 'auto', 'cap'].includes(args[i - 1].slice(2))));
if (!id || !srcFile) { console.error('usage: node web/tools/carglb_slim.mjs <id> <source.glb> [--inspect] [--out file] [--work dir]'); process.exit(2); }
// the settings: written by hand in carglb_cars.mjs, or --auto <meta.json> (the pipeline, sketchfab_pipeline.mjs): then
// the nose, the paint, the lamps, the glass and the wheels are found by autoRules() below
const autoMeta = opt('auto', null);
const C = autoMeta ? { ...JSON.parse(fs.readFileSync(autoMeta, 'utf8')), auto: true, rules: [] } : CARS[id];
if (!C) { console.error(`no settings for ${id} in carglb_cars.mjs (or --auto meta.json)`); process.exit(2); }

// the catalogue's size of the car: [L, W, H, wb, fo, track], tyre [r, w]
// (round 29) a motorbike: id bike_<its name in BIKE_LIST, lower case, _ for the rest> (src/vehicles/bikemodel.js); two
// wheels, no panels, its size from its style (the game puts its wheels on the bike's own axles)
const BIKE = id.startsWith('bike_');
const PR = BIKE ? await (async () => {
    const { BIKE_LIST, bikeSpec, bikeId } = await import('../src/vehicles/bikemodel.js');
    const name = Object.keys(BIKE_LIST).find((n) => bikeId(n) === id);
    if (!name) return null;
    const S = bikeSpec(name);
    return { bike: name, L: S.wb + S.rF + S.rR + 0.28, W: 0.8, H: S.headH + 0.12, wb: S.wb, fo: S.rF + 0.14, track: 0, wr: (S.rF + S.rR) / 2, police: false };
})() : PROFILES[id];
if (!PR) { console.error(`${id} is not in the catalogue`); process.exit(2); }
const DIM = [PR.L, PR.W, PR.H, PR.wb, PR.fo, PR.track], L = DIM[0];
// --light: the Light edition's copy (web/assets/cars/light/<id>.glb): a third of the triangles
const LIGHT = flag('light');
// (the full budget leaves room for the lids' undersides and the cut's split triangles, added after: about 5,000, Light 2,000)
const BUDGET = LIGHT ? { full: 6900, wheels: 420, glass: 360, mid: 2400 } : { full: C.full || 25000, wheels: C.wheelTris || 1400, glass: C.glassTris || 900, mid: C.mid || 4800 };

// ------------------------------------------------------------------ reading the .glb
function readGlb(file) {
    const b = fs.readFileSync(file);
    if (b.readUInt32LE(0) !== 0x46546c67) throw new Error('not a .glb');
    let o = 12, json = null, bin = null;
    while (o < b.length) {
        const len = b.readUInt32LE(o), type = b.readUInt32LE(o + 4);
        const data = b.subarray(o + 8, o + 8 + len);
        if (type === 0x4e4f534a) json = JSON.parse(data.toString('utf8'));
        else if (type === 0x004e4942) bin = data;
        o += 8 + len;
    }
    return { json, bin };
}
const COMP = { 5120: [Int8Array, 127], 5121: [Uint8Array, 255], 5122: [Int16Array, 32767], 5123: [Uint16Array, 65535], 5125: [Uint32Array, 0], 5126: [Float32Array, 0] };
const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
function accessor(g, bin, i) {
    const a = g.accessors[i], n = NCOMP[a.type], [T, max] = COMP[a.componentType];
    const out = new Float32Array(a.count * n);
    if (a.bufferView !== undefined) {
        const bv = g.bufferViews[a.bufferView], stride = bv.byteStride || n * T.BYTES_PER_ELEMENT;
        const base = (bv.byteOffset || 0) + (a.byteOffset || 0);
        const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
        const rd = { 5120: (p) => dv.getInt8(p), 5121: (p) => dv.getUint8(p), 5122: (p) => dv.getInt16(p, true), 5123: (p) => dv.getUint16(p, true), 5125: (p) => dv.getUint32(p, true), 5126: (p) => dv.getFloat32(p, true) }[a.componentType];
        for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) {
            let v = rd(base + k * stride + c * T.BYTES_PER_ELEMENT);
            if (a.normalized && max) v = Math.max(v / max, -1);
            out[k * n + c] = v;
        }
    }
    if (a.sparse) throw new Error('sparse accessors are not read');
    return out;
}
const I4 = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function mul(a, b) {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; }
    return o;
}
function trs(n) {
    if (n.matrix) return n.matrix.slice();
    const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], [tx, ty, tz] = n.translation || [0, 0, 0];
    return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
        2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
        2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
}

// ------------------------------------------------------------------ the pictures, shrunk for sampling
function loadPictures(g, bin) {
    const work = opt('work', fs.mkdtempSync(path.join(os.tmpdir(), 'carglb-')));
    fs.mkdirSync(work, { recursive: true });
    const jobs = [], pics = [];
    (g.images || []).forEach((im, i) => {
        if (im.bufferView === undefined) { pics[i] = null; return; }
        const bv = g.bufferViews[im.bufferView];
        const f = path.join(work, `img${i}.bin`), o = path.join(work, `img${i}.rgba`);
        fs.writeFileSync(f, bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength));
        jobs.push(f, o);
        pics[i] = o;
    });
    if (jobs.length) execFileSync('python3', ['-I', path.join(here, 'carglb_tex.py'), ...jobs], { stdio: 'inherit' });
    return pics.map((o) => (o && fs.existsSync(o) ? new Uint8Array(fs.readFileSync(o)) : null));
}
const S = 64;
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function sampler(pic, tr) {
    if (!pic) return null;
    const off = (tr && tr.offset) || [0, 0], sc = (tr && tr.scale) || [1, 1], rot = (tr && tr.rotation) || 0, cr = Math.cos(rot), sr = Math.sin(rot);
    return (u0, v0, out) => {
        const su = u0 * sc[0], sv = v0 * sc[1];
        const u = off[0] + cr * su + sr * sv, v = off[1] - sr * su + cr * sv;
        const x = ((Math.floor(u * S) % S) + S) % S, y = ((Math.floor(v * S) % S) + S) % S, p = (y * S + x) * 4;
        out[0] = lin(pic[p] / 255); out[1] = lin(pic[p + 1] / 255); out[2] = lin(pic[p + 2] / 255); out[3] = pic[p + 3] / 255;
    };
}

// ------------------------------------------------------------------ everything as triangles, in one space
function gather(g, bin, pics) {
    const groups = new Map();
    const scene = g.scenes[g.scene || 0];
    const tmp = [0, 0, 0, 0];
    const visit = (ni, parent, names) => {
        const n = g.nodes[ni], m = mul(parent, trs(n)), nm = [...names, n.name || ''];
        if (n.mesh !== undefined) {
            const mesh = g.meshes[n.mesh];
            mesh.primitives.forEach((pr) => {
                if ((pr.mode ?? 4) !== 4) return;
                const pos = accessor(g, bin, pr.attributes.POSITION), nv = pos.length / 3;
                const uv = pr.attributes.TEXCOORD_0 !== undefined ? accessor(g, bin, pr.attributes.TEXCOORD_0) : null;
                const uv1 = pr.attributes.TEXCOORD_1 !== undefined ? accessor(g, bin, pr.attributes.TEXCOORD_1) : null;
                const vc = pr.attributes.COLOR_0 !== undefined ? accessor(g, bin, pr.attributes.COLOR_0) : null, vcn = vc ? vc.length / nv : 0;
                const idx = pr.indices !== undefined ? accessor(g, bin, pr.indices) : Float32Array.from({ length: nv }, (_, i) => i);
                const mi = pr.material ?? -1, M = mi >= 0 ? g.materials[mi] : {};
                const pbr = M.pbrMetallicRoughness || {}, f = pbr.baseColorFactor || [1, 1, 1, 1];
                const bt = pbr.baseColorTexture, tr = bt && bt.extensions && bt.extensions.KHR_texture_transform;
                const samp = bt ? sampler(pics[g.textures[bt.index].source ?? (g.textures[bt.index].extensions && Object.values(g.textures[bt.index].extensions)[0].source)], tr) : null;
                const tuv = bt && ((tr && tr.texCoord) ?? bt.texCoord) === 1 ? uv1 : uv;
                let G = groups.get(mi);
                if (!G) groups.set(mi, G = { mat: mi, name: M.name || `material${mi}`, M, pos: [], col: [], node: [] });
                const wp = new Float32Array(nv * 3), wc = new Float32Array(nv * 4);
                for (let v = 0; v < nv; v++) {
                    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
                    wp[v * 3] = m[0] * x + m[4] * y + m[8] * z + m[12];
                    wp[v * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
                    wp[v * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
                    let r = f[0], gg = f[1], b = f[2], a = f[3];
                    if (samp && tuv) { samp(tuv[v * 2], tuv[v * 2 + 1], tmp); r *= tmp[0]; gg *= tmp[1]; b *= tmp[2]; a *= tmp[3]; }
                    if (vc) { r *= vc[v * vcn]; gg *= vc[v * vcn + 1]; b *= vc[v * vcn + 2]; if (vcn === 4) a *= vc[v * vcn + 3]; }
                    wc[v * 4] = r; wc[v * 4 + 1] = gg; wc[v * 4 + 2] = b; wc[v * 4 + 3] = a;
                }
                // a mirrored transform turns the triangles over: keep them facing out
                const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
                const nodeName = nm.join('/');
                for (let i = 0; i + 2 < idx.length; i += 3) {
                    const t = det < 0 ? [idx[i], idx[i + 2], idx[i + 1]] : [idx[i], idx[i + 1], idx[i + 2]];
                    for (const v of t) { G.pos.push(wp[v * 3], wp[v * 3 + 1], wp[v * 3 + 2]); G.col.push(wc[v * 4], wc[v * 4 + 1], wc[v * 4 + 2], wc[v * 4 + 3]); }
                    G.node.push(nodeName);
                }
            });
        }
        for (const c of n.children || []) visit(c, m, nm);
    };
    for (const r of scene.nodes) visit(r, I4(), []);
    return [...groups.values()].map((G) => ({ ...G, pos: Float32Array.from(G.pos), col: Float32Array.from(G.col) }));
}

// ------------------------------------------------------------------ turned, scaled, stood on the ground
function orient(groups) {
    // the nose to +z
    const turn = { '+z': (x, z) => [x, z], '-z': (x, z) => [-x, -z], '+x': (x, z) => [-z, x], '-x': (x, z) => [z, -x] }[C.nose || '+z'];
    for (const G of groups) for (let i = 0; i < G.pos.length; i += 3) { const [x, z] = turn(G.pos[i], G.pos[i + 2]); G.pos[i] = x; G.pos[i + 2] = z; }
}
function bounds(groups, keep) {
    const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (const G of groups) {
        if (keep && !keep(G)) continue;
        for (let i = 0; i < G.pos.length; i += 3) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], G.pos[i + k]); b[k + 3] = Math.max(b[k + 3], G.pos[i + k]); }
    }
    return b;
}
// ------------------------------------------------------------------ what each material is
// A rule: { m: /material name/, n: /node path/ (optional), where: (centroid [x,y,z] in metres, nose +z) => bool,
//           as: 'drop' | 'paint' | 'glass' | 'tyre' | 'wheel' | 'body' | lamp code (number),
//           col: [r,g,b] (linear, replaces the colour), rough, metal, keepWheel: false (never part of a wheel) }
const CODE = { HEAD: 1, TAIL: 2, SIREN_R: 3, SIREN_B: 4, IND: 6, GLASS: 7, REV: 8, DRL: 12, BRAKE: 14, SIDE: 15 };
function classify(G, cx, cy, cz, col) {
    if (C.auto && autoClassify) { const r = autoClassify(G, cx, cy, cz, col); if (r) return r; }
    for (const r of C.rules || []) {
        if (r.m && !r.m.test(G.name)) continue;
        if (r.n && !r.n.test(G.nodeAt)) continue;
        if (r.where && !r.where([cx, cy, cz])) continue;
        return r;
    }
    const M = G.M, pbr = M.pbrMetallicRoughness || {}, a = (pbr.baseColorFactor || [1, 1, 1, 1])[3];
    if (a < 0.05) return { as: 'drop' };
    if (M.alphaMode === 'BLEND' && a < 0.9) return { as: 'glass' };
    return { as: 'body' };
}

// split the groups triangle by triangle into the parts of the output
function sort(groups) {
    const parts = { body: [], glass: [], tyre: [], wheel: [] };
    for (const G of groups) {
        const M = G.M, pbr = M.pbrMetallicRoughness || {};
        const rough = pbr.roughnessFactor ?? 1, metal = pbr.metallicFactor ?? 1;
        const nt = G.pos.length / 9;
        const out = new Map();
        for (let t = 0; t < nt; t++) {
            const o = t * 9;
            const cx = (G.pos[o] + G.pos[o + 3] + G.pos[o + 6]) / 3, cy = (G.pos[o + 1] + G.pos[o + 4] + G.pos[o + 7]) / 3, cz = (G.pos[o + 2] + G.pos[o + 5] + G.pos[o + 8]) / 3;
            G.nodeAt = G.node[t];
            const r = classify(G, cx, cy, cz, [(G.col[t * 12] + G.col[t * 12 + 4] + G.col[t * 12 + 8]) / 3, (G.col[t * 12 + 1] + G.col[t * 12 + 5] + G.col[t * 12 + 9]) / 3, (G.col[t * 12 + 2] + G.col[t * 12 + 6] + G.col[t * 12 + 10]) / 3]);
            if (r.as === 'drop') continue;
            // (a picture's see-through parts on an opaque surface: decals' empty corners)
            if (r.as === 'body' && !r.m && (G.col[t * 12 + 3] + G.col[t * 12 + 7] + G.col[t * 12 + 11]) / 3 < 0.08) continue;
            const key = `${r.as}|${r.key ?? (C.rules ? C.rules.indexOf(r) : -1)}`;
            let P = out.get(key);
            if (!P) out.set(key, P = { src: G.name, as: r.as, rule: r, pos: [], col: [], mat: [], node: [] });
            P.node.push(G.node[t]);
            for (let k = 0; k < 3; k++) {
                P.pos.push(G.pos[o + k * 3], G.pos[o + k * 3 + 1], G.pos[o + k * 3 + 2]);
                let c = r.col ? r.col : [G.col[t * 12 + k * 4], G.col[t * 12 + k * 4 + 1], G.col[t * 12 + k * 4 + 2]];
                if (r.as === 'paint') c = [1, 1, 1];
                P.col.push(c[0], c[1], c[2]);
                const code = typeof r.as === 'number' ? r.as : r.as === 'glass' ? CODE.GLASS : 0;
                P.mat.push(r.as === 'paint' ? 1 : 0, r.rough ?? (r.as === 'paint' ? 0.3 : rough), r.metal ?? (r.as === 'paint' ? 0.6 : metal), code);
            }
        }
        for (const P of out.values()) {
            const list = P.as === 'glass' ? parts.glass : P.as === 'tyre' ? parts.tyre : P.as === 'wheel' ? parts.wheel : parts.body;
            list.push({ src: P.src, as: P.as, rule: P.rule, pos: Float32Array.from(P.pos), col: Float32Array.from(P.col), mat: Float32Array.from(P.mat), node: P.node });
        }
    }
    return parts;
}

// ------------------------------------------------------------------ the wheels: four corners
function findWheels(parts) {
    // the tyres say where the wheels are: their triangles by corner
    const corner = BIKE ? (x, z) => (z > 0 ? 1 : 0) : (x, z) => (z > 0 ? 2 : 0) + (x > 0 ? 1 : 0);      // rl, rr... as the game numbers them: 0 rear right (x < 0); a bike: rear, front
    const box = (BIKE ? [0, 1] : [0, 1, 2, 3]).map(() => [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
    // (no part called a tyre: the parts called wheels give the corners)
    for (const P of parts.tyre.length ? parts.tyre : parts.wheel) for (let i = 0; i < P.pos.length; i += 3) {
        const b = box[corner(P.pos[i], P.pos[i + 2])];
        for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], P.pos[i + k]); b[k + 3] = Math.max(b[k + 3], P.pos[i + k]); }
    }
    let W = box.map((b) => ({ c: [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2], r: ((b[4] - b[1]) + (b[5] - b[2])) / 4, w: b[3] - b[0] }));
    // (--auto: a corner whose named parts make no wheel of about the catalogue's size is found by shape: the dark
    // triangles low at that corner, round the catalogue's axle)
    const fits = (w) => w.r > PR.wr * 0.65 && w.r < PR.wr * 1.4 && w.w > 0.08 && w.w < 0.6;
    if (C.auto && !BIKE && W.some((w) => !fits(w))) W = W.map((w, i) => (fits(w) ? w : wheelByShape(parts, i) || w));
    if (W.some((w) => !(w.r > 0.1 && w.r < 0.6))) throw new Error('the tyres were not found at all four corners: ' + JSON.stringify(W));
    // every triangle (of a part that may turn) inside a wheel's drum turns with it
    const inside = (w, x, y, z) => Math.abs(x - w.c[0]) < w.w / 2 + 0.03 && Math.hypot(y - w.c[1], z - w.c[2]) < w.r * 1.02;
    const wheels = W.map((w) => ({ ...w, pos: [], col: [], mat: [] }));
    const take = (P, all) => {
        const keep = { pos: [], col: [], mat: [], node: [] };
        for (let t = 0; t < P.pos.length / 9; t++) {
            const o = t * 9;
            let wi = -1;
            for (let i = 0; i < W.length && wi < 0; i++) {
                const w = W[i];
                if ((all || P.rule.keepWheel !== false) && [0, 3, 6].every((k) => inside(w, P.pos[o + k], P.pos[o + k + 1], P.pos[o + k + 2]))) wi = i;
            }
            const dst = wi >= 0 ? wheels[wi] : keep;
            for (let k = 0; k < 9; k++) dst.pos.push(P.pos[o + k]);
            for (let k = 0; k < 9; k++) dst.col.push(P.col[t * 9 + k]);
            for (let k = 0; k < 12; k++) dst.mat.push(P.mat[t * 12 + k]);
            if (wi < 0) keep.node.push(P.node ? P.node[t] : '');
        }
        return { ...P, pos: Float32Array.from(keep.pos), col: Float32Array.from(keep.col), mat: Float32Array.from(keep.mat), node: keep.node };
    };
    // tyres and the parts called wheel always go to a wheel; the body's parts only if wholly inside one
    for (const P of [...parts.tyre, ...parts.wheel]) take(P, true);
    parts.body = parts.body.map((P) => (P.rule.keepWheel === false ? P : take(P, false))).filter((P) => P.pos.length);
    return wheels.map((w) => ({ c: w.c, r: w.r, w: w.w, part: { src: 'wheel', pos: Float32Array.from(w.pos), col: Float32Array.from(w.col), mat: Float32Array.from(w.mat) } }));
}

function wheelByShape(parts, i) {
    const front = i >= 2, left = i % 2 === 1, axle = front ? L / 2 - DIM[4] : L / 2 - DIM[4] - DIM[3];
    const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    let n = 0;
    for (const P of [...parts.body, ...parts.tyre, ...parts.wheel]) {
        for (let t = 0; t < P.pos.length / 9; t++) {
            const o = t * 9, x = (P.pos[o] + P.pos[o + 3] + P.pos[o + 6]) / 3, y = (P.pos[o + 1] + P.pos[o + 4] + P.pos[o + 7]) / 3, z = (P.pos[o + 2] + P.pos[o + 5] + P.pos[o + 8]) / 3;
            if ((x > 0) !== left || Math.abs(x) < DIM[1] * 0.28 || y > PR.wr * 2.1 || Math.abs(z - axle) > PR.wr * 1.35) continue;
            const c = [P.col[t * 9], P.col[t * 9 + 1], P.col[t * 9 + 2]];
            if (lum(c) > 0.06 || P.mat[t * 12] > 0.5) continue;      // (rubber is dark, and never paint)
            for (let k = 0; k < 3; k++) for (const v of [0, 3, 6]) { b[k] = Math.min(b[k], P.pos[o + v + k]); b[k + 3] = Math.max(b[k + 3], P.pos[o + v + k]); }
            n++;
        }
    }
    if (n < 20) return null;
    return { c: [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2], r: ((b[4] - b[1]) + (b[5] - b[2])) / 4, w: b[3] - b[0] };
}

// ------------------------------------------------------------------ the panels (round 29)
// The generated car's panels (carbody.js: doors, bonnet, boot, bumpers, mirrors), their boxes moved into this file's
// frame (the generated body has the middle between its axles at z = 0, the wheels' centres at the tyre's radius).
// A whole piece of the model (one of its nodes) that lies in a panel's box goes to that panel; of the rest, a
// triangle whose middle lies in the box. The game hangs each on the generated panel's hinge (carglb.js hangPieces).
async function panelBoxes(wheels) {
    if (BIKE) return [];
    let model;
    if (flag('no-cut')) return [];
    // (no quiet skip: a car without its panels cut is a different file; --no-cut asks for that on purpose)
    try { const { buildBody } = await import('../src/vehicles/carbody.js'); model = buildBody(id, 0); } catch (e) { throw new Error(`the panels cannot be cut: the generated body did not load (run with --import ./web/test/lib/three-node.mjs, or give --no-cut): ${e.message}`); }
    const zMid = (wheels[0].c[2] + wheels[1].c[2] + wheels[2].c[2] + wheels[3].c[2]) / 4, dy = (wheels[0].c[1] + wheels[1].c[1] + wheels[2].c[1] + wheels[3].c[1]) / 4 - PR.wr;
    const order = (n) => (n.startsWith('door') ? 0 : n === 'bonnet' || n === 'boot' || n === 'tailgate' ? 1 : n.startsWith('bumper') ? 2 : 3);
    const out = [];
    for (const [name, d] of Object.entries(model.parts || {}).sort(([a], [b]) => order(a) - order(b))) {
        const p = d.geometry.attributes.position.array, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
        for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], p[i + k]); b[k + 3] = Math.max(b[k + 3], p[i + k]); }
        b[1] += dy; b[4] += dy; b[2] += zMid; b[5] += zMid;
        if (name.startsWith('door')) { if (b[3] > 0) b[3] += 0.1; else b[0] -= 0.1; }
        out.push({ name, b });
    }
    return out;
}
function cutPanels(list, panels) {
    if (!panels.length) return list.map((P) => ({ ...P, panel: '' }));
    // each node's box (over every list)
    const nb = new Map();
    for (const P of list) for (let t = 0; t < P.pos.length / 9; t++) {
        const n = P.node ? P.node[t] : '';
        let b = nb.get(n);
        if (!b) nb.set(n, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
        for (const v of [0, 3, 6]) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], P.pos[t * 9 + v + k]); b[k + 3] = Math.max(b[k + 3], P.pos[t * 9 + v + k]); }
    }
    const within = (b, B, m) => b[0] >= B[0] - m && b[1] >= B[1] - m && b[2] >= B[2] - m && b[3] <= B[3] + m && b[4] <= B[4] + m && b[5] <= B[5] + m;
    const nodePanel = new Map();
    for (const [n, b] of nb) { if (!n) continue; const hit = panels.find((p) => within(b, p.b, p.name.startsWith('mirror') ? 0.08 : 0.12)); if (hit) nodePanel.set(n, hit.name); }
    const out = [];
    for (const P of list) {
        const by = new Map();
        for (let t = 0; t < P.pos.length / 9; t++) {
            const panel = nodePanel.get(P.node ? P.node[t] : '') || '';
            if (false) {
                const o = t * 9, c = [0, 1, 2].map((k) => (P.pos[o + k] + P.pos[o + 3 + k] + P.pos[o + 6 + k]) / 3);
                // (a lid: the model's may stand higher and reach further than the generated one; only what faces up
                // goes with it, so the wings' sides and the grille stay on the body)
                const ux = P.pos[o + 3] - P.pos[o], uy = P.pos[o + 4] - P.pos[o + 1], uz = P.pos[o + 5] - P.pos[o + 2], vx = P.pos[o + 6] - P.pos[o], vy = P.pos[o + 7] - P.pos[o + 1], vz = P.pos[o + 8] - P.pos[o + 2];
                const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, ny1 = ny / (Math.hypot(nx, ny, nz) || 1);
                const hit = panels.find((p) => {
                    const lid = p.name === 'bonnet' || p.name === 'boot' || p.name === 'tailgate';
                    if (lid) return ny1 > 0.35 && c[0] >= p.b[0] - 0.05 && c[0] <= p.b[3] + 0.05 && c[1] >= p.b[1] - 0.03 && c[1] <= p.b[4] + 0.15 && c[2] >= p.b[2] - 0.06 && c[2] <= p.b[5] + 0.08;
                    return c[0] >= p.b[0] && c[0] <= p.b[3] && c[1] >= p.b[1] - 0.04 && c[1] <= p.b[4] + 0.04 && c[2] >= p.b[2] && c[2] <= p.b[5];
                });
                if (hit) panel = hit.name;
            }
            let Q = by.get(panel);
            if (!Q) by.set(panel, Q = { pos: [], col: [], mat: [], node: [] });
            for (let k = 0; k < 9; k++) { Q.pos.push(P.pos[t * 9 + k]); Q.col.push(P.col[t * 9 + k]); }
            for (let k = 0; k < 12; k++) Q.mat.push(P.mat[t * 12 + k]);
        }
        for (const [panel, Q] of by) out.push({ ...P, panel, pos: Float32Array.from(Q.pos), col: Float32Array.from(Q.col), mat: Float32Array.from(Q.mat), node: null });
    }
    return out;
}

// A finished mesh's triangles clipped at the panels' boxes: what lies inside a box goes to that panel's mesh (added to
// what the panel has already), the rest stays. Lids take only what faces up, in a box a little higher and longer.
function clipInto(by, panels) {
    const M = by.get('');
    if (!M || !panels.length) return;
    const boxes = panels.map((p) => {
        const lid = p.name === 'bonnet' || p.name === 'boot' || p.name === 'tailgate';
        return { name: p.name, lid, b: lid ? [p.b[0] - 0.05, p.b[1] - 0.03, p.b[2] - 0.06, p.b[3] + 0.05, p.b[4] + 0.15, p.b[5] + 0.08] : [p.b[0], p.b[1] - 0.04, p.b[2], p.b[3], p.b[4] + 0.04, p.b[5]] };
    });
    const V = (i) => [M.pos[i * 3], M.pos[i * 3 + 1], M.pos[i * 3 + 2], M.nor[i * 3], M.nor[i * 3 + 1], M.nor[i * 3 + 2], M.col[i * 3], M.col[i * 3 + 1], M.col[i * 3 + 2], M.mat[i * 4], M.mat[i * 4 + 1], M.mat[i * 4 + 2], M.mat[i * 4 + 3]];
    const lerp = (a, b, t) => { const o = a.map((x, k) => x + (b[k] - x) * t); const l = Math.hypot(o[3], o[4], o[5]) || 1; o[3] /= l; o[4] /= l; o[5] /= l; o[12] = t < 0.5 ? a[12] : b[12]; return o; };
    // a convex polygon cut by the plane x[k] = v: [the part on the inside (k below v when below), the other part]
    const split = (poly, k, v, below) => {
        const inn = [], out = [];
        for (let i = 0; i < poly.length; i++) {
            const a = poly[i], b = poly[(i + 1) % poly.length];
            const ia = below ? a[k] <= v : a[k] >= v, ib = below ? b[k] <= v : b[k] >= v;
            (ia ? inn : out).push(a);
            if (ia !== ib) { const p = lerp(a, b, (v - a[k]) / (b[k] - a[k])); inn.push(p); out.push(p); }
        }
        return [inn.length >= 3 ? inn : null, out.length >= 3 ? out : null];
    };
    const soups = new Map([['', []]]);
    const emit = (tag, poly) => { const L = soups.get(tag) || soups.set(tag, []).get(tag); for (let i = 1; i + 1 < poly.length; i++) L.push(poly[0], poly[i], poly[i + 1]); };
    for (let t = 0; t < M.idx.length; t += 3) {
        const tri = [V(M.idx[t]), V(M.idx[t + 1]), V(M.idx[t + 2])];
        const ux = tri[1][0] - tri[0][0], uy = tri[1][1] - tri[0][1], uz = tri[1][2] - tri[0][2], vx = tri[2][0] - tri[0][0], vy = tri[2][1] - tri[0][1], vz = tri[2][2] - tri[0][2];
        const fy = (uz * vx - ux * vz) / (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) || 1);
        let left = [tri], done = false;
        for (const B of boxes) {
            if (B.lid && fy <= 0.35) continue;
            const inside = (p) => p[0] >= B.b[0] && p[0] <= B.b[3] && p[1] >= B.b[1] && p[1] <= B.b[4] && p[2] >= B.b[2] && p[2] <= B.b[5];
            const next = [];
            for (const poly of left) {
                if (!poly.some(inside)) { next.push(poly); continue; }
                let cur = poly;
                for (const [k, v, below] of [[0, B.b[0], false], [0, B.b[3], true], [1, B.b[1], false], [1, B.b[4], true], [2, B.b[2], false], [2, B.b[5], true]]) {
                    if (!cur) break;
                    const [inn, out] = split(cur, k, v, below);
                    if (out) next.push(out);
                    cur = inn;
                }
                if (cur) emit(B.name, cur);
            }
            left = next;
            if (!left.length) { done = true; break; }
        }
        if (!done) for (const poly of left) emit('', poly);
    }
    // back to indexed meshes (the cut's points shared where they are the same)
    const mesh = (soup) => {
        const map = new Map(), pos = [], nor = [], col = [], mat = [], idx = [];
        for (const v of soup) {
            const key = v.map((x, k) => Math.round(x * (k < 3 ? 1e5 : 1e3))).join(',');
            let i = map.get(key);
            if (i === undefined) { i = pos.length / 3; map.set(key, i); pos.push(v[0], v[1], v[2]); nor.push(v[3], v[4], v[5]); col.push(v[6], v[7], v[8]); mat.push(v[9], v[10], v[11], v[12]); }
            idx.push(i);
        }
        return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), col: Float32Array.from(col), mat: Float32Array.from(mat), idx: Uint32Array.from(idx) };
    };
    const join = (a, b) => {
        if (!a) return b;
        const nv = a.pos.length / 3, idx = new Uint32Array(a.idx.length + b.idx.length);
        idx.set(a.idx); for (let i = 0; i < b.idx.length; i++) idx[a.idx.length + i] = b.idx[i] + nv;
        const cat = (x, y) => { const o = new Float32Array(x.length + y.length); o.set(x); o.set(y, x.length); return o; };
        return { pos: cat(a.pos, b.pos), nor: cat(a.nor, b.nor), col: cat(a.col, b.col), mat: cat(a.mat, b.mat), idx };
    };
    for (const [tag, soup] of soups) { if (!soup.length) { if (!tag) by.delete(''); continue; } by.set(tag, tag ? join(by.get(tag), mesh(soup)) : mesh(soup)); }
}

// ------------------------------------------------------------------ hidden surfaces (voxels)
// A triangle is kept only if some of it touches air that can be reached from outside the car.
// (the mid copy treats its dark windows as walls: the cabin behind them goes)
function visibility(partsList, solidGlassList, cell = 0.035) {
    const all = [...partsList, ...solidGlassList];
    let b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (const P of all) for (let i = 0; i < P.pos.length; i += 3) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], P.pos[i + k]); b[k + 3] = Math.max(b[k + 3], P.pos[i + k]); }
    b = [b[0] - cell * 3, b[1] - cell * 3, b[2] - cell * 3, b[3] + cell * 3, b[4] + cell * 3, b[5] + cell * 3];
    const nx = Math.ceil((b[3] - b[0]) / cell), ny = Math.ceil((b[4] - b[1]) / cell), nz = Math.ceil((b[5] - b[2]) / cell);
    const id = (x, y, z) => x + nx * (y + ny * z);
    const solid = new Uint8Array(nx * ny * nz);
    const walk = (P, fn) => {
        for (let t = 0; t < P.pos.length / 9; t++) {
            const o = t * 9, p = P.pos;
            const e = Math.max(Math.hypot(p[o + 3] - p[o], p[o + 4] - p[o + 1], p[o + 5] - p[o + 2]), Math.hypot(p[o + 6] - p[o], p[o + 7] - p[o + 1], p[o + 8] - p[o + 2]), Math.hypot(p[o + 6] - p[o + 3], p[o + 7] - p[o + 4], p[o + 8] - p[o + 5]));
            const n = Math.min(40, Math.ceil(e / (cell * 0.5)));
            for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
                const u = i / n || 0, v = j / n || 0, w = 1 - u - v;
                const x = p[o] * w + p[o + 3] * u + p[o + 6] * v, y = p[o + 1] * w + p[o + 4] * u + p[o + 7] * v, z = p[o + 2] * w + p[o + 5] * u + p[o + 8] * v;
                if (fn(t, Math.floor((x - b[0]) / cell), Math.floor((y - b[1]) / cell), Math.floor((z - b[2]) / cell)) === false) break;
            }
        }
    };
    for (const P of all) walk(P, (t, x, y, z) => { solid[id(x, y, z)] = 1; });
    // close gaps of one cell (panel joints)
    const closed = solid.slice();
    for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
        if (!solid[id(x, y, z)]) continue;
        for (let d = 0; d < 6; d++) closed[id(x + [1, -1, 0, 0, 0, 0][d], y + [0, 0, 1, -1, 0, 0][d], z + [0, 0, 0, 0, 1, -1][d])] = 1;
    }
    // the outside air
    const air = new Uint8Array(nx * ny * nz), q = [id(0, 0, 0)];
    air[q[0]] = 1;
    while (q.length) {
        const c = q.pop(), x = c % nx, y = Math.floor(c / nx) % ny, z = Math.floor(c / (nx * ny));
        for (let d = 0; d < 6; d++) {
            const X = x + [1, -1, 0, 0, 0, 0][d], Y = y + [0, 0, 1, -1, 0, 0][d], Z = z + [0, 0, 0, 0, 1, -1][d];
            if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue;
            const k = id(X, Y, Z);
            if (air[k] || closed[k]) continue;
            air[k] = 1; q.push(k);
        }
    }
    // a triangle sees out if a cell it touches is next to outside air (within two cells: the closing grew the walls by one)
    const near = (x, y, z) => {
        for (let dz = -2; dz <= 2; dz++) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
            const X = x + dx, Y = y + dy, Z = z + dz;
            if (X >= 0 && Y >= 0 && Z >= 0 && X < nx && Y < ny && Z < nz && air[id(X, Y, Z)]) return true;
        }
        return false;
    };
    return partsList.map((P) => {
        const seen = new Uint8Array(P.pos.length / 9);
        walk(P, (t, x, y, z) => { if (near(x, y, z)) { seen[t] = 1; return false; } });
        return seen;
    });
}
function keepTris(P, seen) {
    const n = seen.reduce((s, v) => s + v, 0), pos = new Float32Array(n * 9), col = new Float32Array(n * 9), mat = new Float32Array(n * 12);
    let o = 0;
    const node = [];
    for (let t = 0; t < seen.length; t++) if (seen[t]) { pos.set(P.pos.subarray(t * 9, t * 9 + 9), o * 9); col.set(P.col.subarray(t * 9, t * 9 + 9), o * 9); mat.set(P.mat.subarray(t * 12, t * 12 + 12), o * 12); if (P.node) node.push(P.node[t]); o++; }
    return { ...P, pos, col, mat, node };
}

// ------------------------------------------------------------------ welding, simplifying, normals
function weld(P, anyMat = false) {
    const map = new Map(), pos = [], col = [], mat = [], cnt = [], idx = new Uint32Array(P.pos.length / 3);
    for (let v = 0; v < P.pos.length / 3; v++) {
        const key = `${Math.round(P.pos[v * 3] * 1e4)},${Math.round(P.pos[v * 3 + 1] * 1e4)},${Math.round(P.pos[v * 3 + 2] * 1e4)}${anyMat ? '' : `,${P.mat[v * 4 + 3]},${P.mat[v * 4]}`}`;
        let i = map.get(key);
        if (i === undefined) { i = pos.length / 3; map.set(key, i); pos.push(P.pos[v * 3], P.pos[v * 3 + 1], P.pos[v * 3 + 2]); col.push(0, 0, 0); mat.push(0, 0, 0, P.mat[v * 4 + 3]); cnt.push(0); }
        for (let k = 0; k < 3; k++) col[i * 3 + k] += P.col[v * 3 + k];
        for (let k = 0; k < 3; k++) mat[i * 4 + k] += P.mat[v * 4 + k];
        cnt[i]++;
        idx[v] = i;
    }
    for (let i = 0; i < cnt.length; i++) { for (let k = 0; k < 3; k++) { col[i * 3 + k] /= cnt[i]; mat[i * 4 + k] /= cnt[i]; } }
    // drop the triangles that welded flat
    const out = [];
    for (let t = 0; t < idx.length; t += 3) if (idx[t] !== idx[t + 1] && idx[t + 1] !== idx[t + 2] && idx[t] !== idx[t + 2]) out.push(idx[t], idx[t + 1], idx[t + 2]);
    return { pos: Float32Array.from(pos), col: Float32Array.from(col), mat: Float32Array.from(mat), idx: Uint32Array.from(out) };
}
// little loose pieces (bolts, clips) smaller than `size` go
function dropSmall(W, size) {
    const nv = W.pos.length / 3, par = new Int32Array(nv).map((_, i) => i);
    const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    for (let t = 0; t < W.idx.length; t += 3) { const a = find(W.idx[t]); par[find(W.idx[t + 1])] = a; par[find(W.idx[t + 2])] = find(a); }
    const bb = new Map();
    for (let v = 0; v < nv; v++) {
        const r = find(v);
        let b = bb.get(r);
        if (!b) bb.set(r, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
        for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], W.pos[v * 3 + k]); b[k + 3] = Math.max(b[k + 3], W.pos[v * 3 + k]); }
    }
    const out = [];
    for (let t = 0; t < W.idx.length; t += 3) {
        const b = bb.get(find(W.idx[t]));
        if (Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) >= size) out.push(W.idx[t], W.idx[t + 1], W.idx[t + 2]);
    }
    return { ...W, idx: Uint32Array.from(out) };
}
function clusterSimplify(W, target) {
    const pos = W.pos, idxIn = W.idx;
    let b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (let i = 0; i < idxIn.length; i++) for (let k = 0; k < 3; k++) { const v = pos[idxIn[i] * 3 + k]; b[k] = Math.min(b[k], v); b[k + 3] = Math.max(b[k + 3], v); }
    const ext = Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2], 1e-6);
    const attempt = (cells) => {
        const c = ext / cells, rep = new Map(), out = [], seen = new Set();
        const m = (v) => { const key = (Math.floor((pos[v * 3] - b[0]) / c) * 4096 + Math.floor((pos[v * 3 + 1] - b[1]) / c)) * 4096 + Math.floor((pos[v * 3 + 2] - b[2]) / c); const r = rep.get(key); if (r === undefined) { rep.set(key, v); return v; } return r; };
        for (let i = 0; i < idxIn.length; i += 3) {
            const t = [m(idxIn[i]), m(idxIn[i + 1]), m(idxIn[i + 2])];
            if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue;
            const s = [...t].sort((x, y) => x - y).join(',');
            if (seen.has(s)) continue;
            seen.add(s); out.push(...t);
        }
        return out;
    };
    let lo = 1, hi = 400, best = attempt(1);
    for (let k = 0; k < 10; k++) {
        const mid = Math.round((lo + hi) / 2), r = attempt(mid);
        if (r.length / 3 <= target) { best = r; lo = mid; } else hi = mid;
        if (hi - lo <= 1) break;
    }
    return Uint32Array.from(best);
}
function simplify(W, target) {
    const have = W.idx.length / 3;
    if (have <= target) return W;
    let [idx] = MeshoptSimplifier.simplify(W.idx, W.pos, 3, Math.max(3, Math.floor(target) * 3), 0.25, []);
    if (idx.length / 3 > target * 1.3) {
        const i2 = clusterSimplify({ ...W, idx }, target);
        if (i2.length >= 3) idx = i2;
    }
    return { ...W, idx };
}
function area(W) {
    let a = 0;
    for (let t = 0; t < W.idx.length; t += 3) {
        const p = W.pos, i = W.idx[t] * 3, j = W.idx[t + 1] * 3, k = W.idx[t + 2] * 3;
        const ux = p[j] - p[i], uy = p[j + 1] - p[i + 1], uz = p[j + 2] - p[i + 2], vx = p[k] - p[i], vy = p[k + 1] - p[i + 1], vz = p[k + 2] - p[i + 2];
        a += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    }
    return a;
}
// share `total` triangles between the welded parts by their area (a part never gets more than it has)
function share(list, total, floor = 8) {
    const want = list.map((W) => ({ W, a: Math.max(area(W), 1e-6), n: W.idx.length / 3, t: 0 }));
    let left = total, open = want.filter((w) => w.n > 0);
    for (let round = 0; round < 8 && open.length && left > 0; round++) {
        const A = open.reduce((s, w) => s + w.a, 0);
        const next = [];
        let used = 0;
        for (const w of open) {
            const add = left * w.a / A;
            if (w.t + add >= w.n) { used += w.n - w.t; w.t = w.n; } else { w.t += add; used += add; next.push(w); }
        }
        left -= used; open = next;
    }
    return want.map((w) => Math.max(Math.min(w.n, floor), Math.floor(w.t)));
}
// normals: smooth within `crease` degrees, hard beyond; one output vertex per (welded vertex, normal)
function finish(list, crease = 50) {
    const cos = Math.cos(crease * Math.PI / 180);
    const pos = [], nor = [], col = [], mat = [], idx = [];
    for (const W of list) {
        const nt = W.idx.length / 3, fn = new Float32Array(nt * 3), nv = W.pos.length / 3;
        const p = W.pos;
        const around = Array.from({ length: nv }, () => []);
        for (let t = 0; t < nt; t++) {
            const i = W.idx[t * 3] * 3, j = W.idx[t * 3 + 1] * 3, k = W.idx[t * 3 + 2] * 3;
            const ux = p[j] - p[i], uy = p[j + 1] - p[i + 1], uz = p[j + 2] - p[i + 2], vx = p[k] - p[i], vy = p[k + 1] - p[i + 1], vz = p[k + 2] - p[i + 2];
            fn[t * 3] = uy * vz - uz * vy; fn[t * 3 + 1] = uz * vx - ux * vz; fn[t * 3 + 2] = ux * vy - uy * vx;
            for (let c = 0; c < 3; c++) around[W.idx[t * 3 + c]].push(t);
        }
        const unit = (t) => { const l = Math.hypot(fn[t * 3], fn[t * 3 + 1], fn[t * 3 + 2]) || 1; return [fn[t * 3] / l, fn[t * 3 + 1] / l, fn[t * 3 + 2] / l]; };
        const made = new Map();
        for (let t = 0; t < nt; t++) {
            const a = unit(t);
            for (let c = 0; c < 3; c++) {
                const v = W.idx[t * 3 + c];
                let x = 0, y = 0, z = 0;
                for (const s of around[v]) { const u = unit(s); if (u[0] * a[0] + u[1] * a[1] + u[2] * a[2] >= cos) { x += fn[s * 3]; y += fn[s * 3 + 1]; z += fn[s * 3 + 2]; } }
                const l = Math.hypot(x, y, z) || 1;
                x /= l; y /= l; z /= l;
                const key = `${v},${Math.round(x * 60)},${Math.round(y * 60)},${Math.round(z * 60)}`;
                let o = made.get(key);
                if (o === undefined) {
                    o = pos.length / 3; made.set(key, o);
                    pos.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); nor.push(x, y, z);
                    col.push(W.col[v * 3], W.col[v * 3 + 1], W.col[v * 3 + 2]); mat.push(W.mat[v * 4], W.mat[v * 4 + 1], W.mat[v * 4 + 2], W.mat[v * 4 + 3]);
                }
                idx.push(o);
            }
        }
    }
    return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), col: Float32Array.from(col), mat: Float32Array.from(mat), idx: Uint32Array.from(idx) };
}
const triCount = (M) => M.idx.length / 3;

// ------------------------------------------------------------------ writing
function writeGlb(file, meshes, meta) {
    const chunks = [];
    let offset = 0;
    const bufferViews = [], accessors = [];
    const view = (arr, target) => {
        const pad = (4 - (offset % 4)) % 4;
        if (pad) { chunks.push(Buffer.alloc(pad)); offset += pad; }
        const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
        chunks.push(b);
        bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: b.length, target });
        offset += b.length;
        return bufferViews.length - 1;
    };
    const nodes = [], gmeshes = [];
    const materials = [
        { name: 'body', pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0.3, roughnessFactor: 0.5 } },
        { name: 'glass', pbrMetallicRoughness: { baseColorFactor: [0.09, 0.11, 0.13, 0.35], metallicFactor: 0, roughnessFactor: 0.05 }, alphaMode: 'BLEND', doubleSided: true },
    ];
    for (const m of meshes) {
        const M = m.mesh, nv = M.pos.length / 3;
        const nq = new Int8Array(nv * 4), cq = new Uint8Array(nv * 4), aq = new Uint8Array(nv * 4);
        let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
        const P = new Float32Array(nv * 3);
        for (let i = 0; i < nv; i++) {
            for (let k = 0; k < 3; k++) {
                const v = M.pos[i * 3 + k] - (m.origin ? m.origin[k] : 0);
                P[i * 3 + k] = v; mn[k] = Math.min(mn[k], v); mx[k] = Math.max(mx[k], v);
                nq[i * 4 + k] = Math.max(-127, Math.min(127, Math.round(M.nor[i * 3 + k] * 127)));
                cq[i * 4 + k] = Math.max(0, Math.min(255, Math.round(M.col[i * 3 + k] * 255)));
            }
            cq[i * 4 + 3] = 255;
            for (let k = 0; k < 3; k++) aq[i * 4 + k] = Math.max(0, Math.min(255, Math.round(M.mat[i * 4 + k] * 255)));
            aq[i * 4 + 3] = Math.round(M.mat[i * 4 + 3]);
        }
        const acc = (o) => { accessors.push(o); return accessors.length - 1; };
        const attributes = {
            POSITION: acc({ bufferView: view(P, 34962), componentType: 5126, count: nv, type: 'VEC3', min: mn, max: mx }),
            NORMAL: acc({ bufferView: view(nq, 34962), componentType: 5120, normalized: true, count: nv, type: 'VEC3' }),
            COLOR_0: acc({ bufferView: view(cq, 34962), componentType: 5121, normalized: true, count: nv, type: 'VEC4' }),
            _AMAT: acc({ bufferView: view(aq, 34962), componentType: 5121, count: nv, type: 'VEC4' }),
        };
        // each vec in its own 4-byte slot (the int8 normals and the bytes are vec4 in the buffer): strides
        bufferViews[accessors[attributes.NORMAL].bufferView].byteStride = 4;
        const idx = nv > 65535 ? M.idx : Uint16Array.from(M.idx);
        const indices = acc({ bufferView: view(idx, 34963), componentType: nv > 65535 ? 5125 : 5123, count: idx.length, type: 'SCALAR' });
        gmeshes.push({ name: m.name, primitives: [{ attributes, indices, material: m.glass ? 1 : 0 }] });
        nodes.push({ name: m.name, mesh: gmeshes.length - 1, ...(m.origin ? { translation: m.origin } : {}) });
    }
    const top = [];
    const car = { name: 'car', children: [] };
    nodes.forEach((n, i) => { if (/^lod\d/.test(n.name)) top.push(i); else car.children.push(i); });
    nodes.push(car);
    top.unshift(nodes.length - 1);
    const json = {
        asset: { version: '2.0', generator: 'SBS carglb_slim', copyright: meta.copyright },
        extras: meta,
        scene: 0, scenes: [{ nodes: top }], nodes, meshes: gmeshes, materials, accessors, bufferViews, buffers: [{ byteLength: 0 }],
    };
    let bin = Buffer.concat(chunks);
    if (bin.length % 4) bin = Buffer.concat([bin, Buffer.alloc(4 - (bin.length % 4))]);
    json.buffers[0].byteLength = bin.length;
    let jb = Buffer.from(JSON.stringify(json));
    if (jb.length % 4) jb = Buffer.concat([jb, Buffer.alloc(4 - (jb.length % 4), 0x20)]);
    const head = Buffer.alloc(12);
    head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + jb.length + 8 + bin.length, 8);
    const jh = Buffer.alloc(8); jh.writeUInt32LE(jb.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
    const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
    fs.writeFileSync(file, Buffer.concat([head, jh, jb, bh, bin]));
}

// ------------------------------------------------------------------ automatic settings (--auto)
// For the pipeline's batches: a first pass a person should look at (the pictures of web/test/r29cars.mjs).
let autoClassify = null;
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const isRed = (c) => c[0] > 0.12 && c[0] > 2.2 * c[1] && c[0] > 2.2 * c[2];
const isAmber = (c) => c[0] > 0.25 && c[1] > 0.12 * c[0] && c[1] < 0.7 * c[0] && c[2] < 0.25 * c[0];
const isBlue = (c) => c[2] > 0.15 && c[2] > 1.8 * c[0] && c[2] > 1.2 * c[1];
const RX = {
    drop: /shadow|flare|glow|lens_?flare|ground|floor|backdrop|plane_?shadow|ao_?plane|studio/i,
    tyre: /tyre|tire|rubber|reifen|pneu|\bgum\b|tread|sidewall/i,
    wheel: /wheel|\brim|felge|jante|brake|disc|disk|caliper|calliper|hub|spoke/i,
    notWheel: /steer|lenk|volant/i,
    paint: /paint|carpaint|car_?body|\bbody|bodywork|exterior|carros|lack|\bshell|colou?r/i,
    notPaint: /black|chrome|interior|inner|glass|window|light|lamp|rubber|tyre|tire|trim|plastic/i,
    lamp: /light|lamp|led|drl|head|scheinwerfer|phare|optic/i,
    glass: /glass|window|windscreen|windshield|vitre|scheibe|cristal/i,
};
// the nose: the end with the red lamps is the back; the long side along z
function autoNose(groups) {
    let b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (const G of groups) { if (RX.drop.test(G.name)) continue; for (let i = 0; i < G.pos.length; i += 3) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], G.pos[i + k]); b[k + 3] = Math.max(b[k + 3], G.pos[i + k]); } }
    const alongX = b[3] - b[0] > (b[5] - b[2]) * 1.15, ax = alongX ? 0 : 2, mid = (b[ax] + b[ax + 3]) / 2, half = (b[ax + 3] - b[ax]) / 2;
    let plus = 0, minus = 0;
    for (const G of groups) {
        for (let t = 0; t < G.pos.length / 9; t++) {
            const c = [G.col[t * 12], G.col[t * 12 + 1], G.col[t * 12 + 2]];
            if (!isRed(c)) continue;
            const u = (G.pos[t * 9 + ax] - mid) / half;
            if (u > 0.82) plus++; else if (u < -0.82) minus++;
        }
    }
    const nose = (alongX ? 'x' : 'z');
    return plus > minus * 1.3 ? '-' + nose : '+' + nose;
}
function autoRules(groups) {
    // the paint: a material named for it, else the opaque, coloured one with the most surface high on the car
    const area = new Map();
    let named = null;
    for (const G of groups) {
        const pbr = G.M.pbrMetallicRoughness || {}, a = (pbr.baseColorFactor || [1, 1, 1, 1])[3];
        if (a < 0.9 || G.M.alphaMode === 'BLEND') continue;
        if (RX.paint.test(G.name) && !RX.notPaint.test(G.name) && !named) named = G;
        let A = 0, r = 0, g = 0, bl = 0;
        for (let t = 0; t < G.pos.length / 9; t++) {
            const o = t * 9, p = G.pos;
            if ((p[o + 1] + p[o + 4] + p[o + 7]) / 3 < DIM[2] * 0.45) continue;
            const ux = p[o + 3] - p[o], uy = p[o + 4] - p[o + 1], uz = p[o + 5] - p[o + 2], vx = p[o + 6] - p[o], vy = p[o + 7] - p[o + 1], vz = p[o + 8] - p[o + 2];
            const s = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
            A += s; r += G.col[t * 12] * s; g += G.col[t * 12 + 1] * s; bl += G.col[t * 12 + 2] * s;
        }
        if (A > 0) area.set(G, { A, c: [r / A, g / A, bl / A] });
    }
    let paint = named;
    if (!paint) { let best = 0; for (const [G, v] of area) { const sat = Math.max(...v.c) - Math.min(...v.c); if ((sat > 0.08 || lum(v.c) > 0.3) && !RX.lamp.test(G.name) && !RX.glass.test(G.name) && v.A > best) { best = v.A; paint = G; } } }
    const police = !!PR.police, Lh = L / 2, H = DIM[2];
    autoClassify = (G, x, y, z, col) => {
        const n = G.name, node = G.nodeAt || '', both = n + ' ' + node;
        const pbr = G.M.pbrMetallicRoughness || {}, a = (pbr.baseColorFactor || [1, 1, 1, 1])[3], seeThrough = G.M.alphaMode === 'BLEND' && a < 0.9;
        if (RX.drop.test(n)) return { as: 'drop', key: 'd' };
        const front0 = z > Lh - 0.7, back0 = z < -Lh + 0.7;
        // windows by name, however see-through the file says they are (some say 4 %, some are opaque)
        if (RX.glass.test(both) && !RX.lamp.test(both) && !((front0 || back0) && y < 1.0 && y > 0.3 && !/wind|screen|shield/i.test(both))) return { as: 'glass', key: 'g' };
        if (a < 0.05) return { as: 'drop', key: 'd' };
        if (RX.tyre.test(both) && !RX.notWheel.test(both)) return { as: 'tyre', key: 't' };
        if (RX.wheel.test(both) && !RX.notWheel.test(both) && y < H * 0.65) return { as: 'wheel', key: 'w' };
        const front = z > Lh - 0.7, back = z < -Lh + 0.7, lampH = y > 0.3 && y < 1.3;
        // lens covers at the ends go (the lamp behind shows); see-through elsewhere is glass
        if (seeThrough && (front || back) && lampH && !RX.glass.test(both)) {
            if (back && isRed(col)) return { as: 2, col: [0.32, 0.012, 0.01], key: 'tl' };
            return { as: 'drop', key: 'd' };
        }
        if (seeThrough) return { as: 'glass', key: 'g' };
        if (police && y > H * 0.85 && isRed(col)) return { as: 3, key: 'sr' };
        if (police && y > H * 0.85 && isBlue(col)) return { as: 4, key: 'sb' };
        if (back && lampH && isRed(col)) return { as: 2, key: 'tl' };
        if ((front || back) && lampH && isAmber(col) && G !== paint) return { as: x > 0 ? 9 : 10, key: x > 0 ? 'il' : 'ir' };
        if (front && lampH && RX.lamp.test(both) && lum(col) > 0.15) return { as: 1, key: 'hl' };
        if (G === paint && !police) return { as: 'paint', key: 'p' };
        return { as: 'body', key: 'b' };
    };
}

// ------------------------------------------------------------------ the whole job
const { json: g, bin } = readGlb(srcFile);
const pics = loadPictures(g, bin);
const groups = gather(g, bin, pics);
if (C.auto) C.nose = autoNose(groups);
orient(groups);
// the size from what is kept (shadow planes, flares and stray objects left out)
if (C.auto) autoClassify = (G) => (RX.drop.test(G.name) ? { as: 'drop', key: 'd' } : null);      // (for measuring: shadow planes and flares out)
const sorted0 = sort(groups);
const keptPos = [...sorted0.body, ...sorted0.glass, ...sorted0.tyre, ...sorted0.wheel];
// scaled to the catalogue's length, centred, stood on y = 0
{
    const all = keptPos;
    let b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (const P of all) for (let i = 0; i < P.pos.length; i += 3) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], P.pos[i + k]); b[k + 3] = Math.max(b[k + 3], P.pos[i + k]); }
    const k = L / (b[5] - b[2]), cx = (b[0] + b[3]) / 2, cz = (b[2] + b[5]) / 2;
    // (xScale: a model made wider or narrower than the real car is put right; see carglb_cars.mjs)
    const kx = k * (C.xScale || 1);
    for (const G of groups) for (let i = 0; i < G.pos.length; i += 3) { G.pos[i] = (G.pos[i] - cx) * kx; G.pos[i + 1] = (G.pos[i + 1] - b[1]) * k; G.pos[i + 2] = (G.pos[i + 2] - cz) * k; }
}
// (--auto: what is what, found now that the car is in metres with its nose to +z)
if (C.auto) autoRules(groups);

if (flag('inspect')) {
    const rows = [];
    for (const G of groups) {
        const nt = G.pos.length / 9;
        let b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
        for (let i = 0; i < G.pos.length; i += 3) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], G.pos[i + k]); b[k + 3] = Math.max(b[k + 3], G.pos[i + k]); }
        let r = 0, gg = 0, bb = 0, a = 0;
        for (let i = 0; i < G.col.length; i += 4) { r += G.col[i]; gg += G.col[i + 1]; bb += G.col[i + 2]; a += G.col[i + 3]; }
        const n = G.col.length / 4, f = (v) => v.toFixed(2);
        const nodes = [...new Set(G.node.map((s) => s.split('/').slice(-2).join('/')))];
        G.nodeAt = G.node[0];
        const cls = classify(G, 0, 0, 0).as;
        rows.push(`${String(G.mat).padStart(3)} ${G.name.slice(0, 44).padEnd(44)} tris ${String(nt).padStart(6)}  x ${f(b[0])}..${f(b[3])} y ${f(b[1])}..${f(b[4])} z ${f(b[2])}..${f(b[5])}  rgba ${f(r / n)} ${f(gg / n)} ${f(bb / n)} ${f(a / n)}  ${G.M.alphaMode || ''} -> ${cls}   nodes: ${nodes.slice(0, 4).join(', ')}${nodes.length > 4 ? ` (+${nodes.length - 4})` : ''}`);
    }
    console.log(rows.join('\n'));
    const s2 = sort(groups), kb = bounds([...s2.body, ...s2.glass, ...s2.tyre, ...s2.wheel]);
    console.log(`kept size: ${(kb[3] - kb[0]).toFixed(3)} x ${(kb[4] - kb[1]).toFixed(3)} x ${(kb[5] - kb[2]).toFixed(3)} m (catalogue W ${DIM[1]}, H ${DIM[2]}, L ${L})`);
    process.exit(0);
}

await MeshoptSimplifier.ready;
const parts = sort(groups);
const wheels = findWheels(parts);
const panels = await panelBoxes(wheels);
// --- the full copy: hidden pieces out (the windows let the air in), then shared by area
const seenFull = visibility(parts.body, []);
const bodyVis = parts.body.map((P, i) => keepTris(P, seenFull[i]));
// the panels (doors, bonnet, boot, bumpers, mirrors) cut out, each its own mesh (part_<name>, partglass_<name>)
const bodyCut = cutPanels(bodyVis, panels), glassCut = cutPanels(parts.glass, panels);
const weldedBody = bodyCut.map((P) => ({ tag: P.panel, W: dropSmall(weld(P), LIGHT ? 0.05 : C.minPiece ?? 0.02) })).filter((x) => x.W.idx.length);
const glassW = glassCut.map((P) => ({ tag: P.panel, W: weld(P) })).filter((x) => x.W.idx.length);
// The body and glass with their panels at a body budget; the cut's split triangles and the lids' undersides come on
// top, so the whole is measured and made again smaller until it is under the cap (the carglb test's: 34,000; Light 10,000)
const CAP = +opt('cap', (LIGHT ? 10000 : 34000) - 250);      // (--cap n: another cap, for a test)
function makeBody(bodyBudget) {
    const bodyT = share(weldedBody.map((x) => x.W), bodyBudget);
    const glassT = share(glassW.map((x) => x.W), BUDGET.glass);
    const byTag = (list, T, crease) => {
        const out = new Map();
        list.forEach((x, i) => { const s = simplify(x.W, T[i]); if (s.idx.length) (out.get(x.tag) || out.set(x.tag, []).get(x.tag)).push(s); });
        return new Map([...out].map(([tag, L]) => [tag, finish(L, crease)]));
    };
    const bodyBy = byTag(weldedBody, bodyT), glassBy = byTag(glassW, glassT, 30);
    // the rest cut after it is simplified (cut first, each piece simplified on its own pulled its open edges in: holes in the
    // door skins), its triangles clipped at the panels' boxes (straight cut edges, no saw teeth; the two sides share the
    // cut's points, so the shut car has no gap)
    clipInto(bodyBy, panels); clipInto(glassBy, panels);
    // the lids' undersides (removed as hidden while shut, seen when open): each triangle again, turned over, dark
    for (const tag of ['bonnet', 'boot', 'tailgate']) {
        const M = bodyBy.get(tag);
        if (!M) continue;
        const nv = M.pos.length / 3, nt = M.idx.length / 3;
        const pos = new Float32Array(nv * 6), nor = new Float32Array(nv * 6), col = new Float32Array(nv * 6), mat = new Float32Array(nv * 8), idx = new Uint32Array(nt * 6);
        pos.set(M.pos); pos.set(M.pos, nv * 3); nor.set(M.nor); col.set(M.col); mat.set(M.mat); idx.set(M.idx);
        for (let i = 0; i < nv; i++) {
            for (let k = 0; k < 3; k++) { nor[(nv + i) * 3 + k] = -M.nor[i * 3 + k]; col[(nv + i) * 3 + k] = 0.035; }
            mat[(nv + i) * 4] = 0; mat[(nv + i) * 4 + 1] = 0.85; mat[(nv + i) * 4 + 2] = 0; mat[(nv + i) * 4 + 3] = 0;
        }
        for (let t = 0; t < nt; t++) { idx[(nt + t) * 3] = M.idx[t * 3] + nv; idx[(nt + t) * 3 + 1] = M.idx[t * 3 + 2] + nv; idx[(nt + t) * 3 + 2] = M.idx[t * 3 + 1] + nv; }
        bodyBy.set(tag, { pos, nor, col, mat, idx });
    }
    return { bodyBy, glassBy };
}
const wheelTris = BUDGET.wheels * wheels.length * 1.05;
let bodyBudget = BUDGET.full - BUDGET.glass - BUDGET.wheels * wheels.length, built;
for (let round = 0; round < 4; round++) {
    built = makeBody(bodyBudget);
    const total = [...built.bodyBy.values(), ...built.glassBy.values()].reduce((n, m) => n + m.idx.length / 3, 0) + wheelTris;
    if (total <= CAP) break;
    bodyBudget = Math.floor(bodyBudget * (CAP - wheelTris) / (total - wheelTris) * 0.98);
}
const { bodyBy, glassBy } = built;
const empty = { pos: new Float32Array(0), nor: new Float32Array(0), col: new Float32Array(0), mat: new Float32Array(0), idx: new Uint32Array(0) };
const body = bodyBy.get('') || empty, glass = glassBy.get('') || empty;
const wheelMeshes = wheels.map((w) => {
    const W = dropSmall(weld(w.part), 0.015);
    return finish([simplify(W, BUDGET.wheels)], 40);
});
// --- mid: windows dark and solid (what is behind them goes), no wheels
const glassDark = parts.glass.map((P) => ({ ...P, mat: P.mat.map((v, i) => (i % 4 === 0 ? 0 : i % 4 === 1 ? 0.05 : i % 4 === 2 ? 0.9 : CODE.GLASS)), col: P.col.map((v, i) => [0.1, 0.13, 0.16][i % 3]) }));
const seenMid = visibility([...parts.body, ...glassDark], []);
const midParts = [...parts.body, ...glassDark].map((P, i) => keepTris(P, seenMid[i]));
const midW = midParts.map((P) => dropSmall(weld(P), 0.12)).filter((W) => W.idx.length);
const midT = share(midW, BUDGET.mid, 0);
const mid = finish(midW.map((W, i) => simplify(W, midT[i])).filter((W) => W.idx.length));
// the game's order and sides (left is +x with the nose to +z): rear right, rear left, front right, front left
const names = BIKE ? ['wheel_r', 'wheel_f'] : ['wheel_rr', 'wheel_rl', 'wheel_fr', 'wheel_fl'];
const out = opt('out', path.join(here, '..', 'assets', 'cars', ...(LIGHT ? ['light'] : []), `${id}.glb`));
fs.mkdirSync(path.dirname(out), { recursive: true });
const meta = { ...(C.graft ? { graft: C.graft } : {}), source: C.source, copyright: `${C.title} by ${C.author} (${C.url}), ${C.licence}`, title: C.title, author: C.author, url: C.url, licence: C.licence, changes: 'simplified, materials merged, colours baked into the vertices, wheels separated, levels of detail added (SBS carglb_slim)' };
writeGlb(out, [
    { name: 'body', mesh: body },
    { name: 'glass', mesh: glass, glass: true },
    ...[...bodyBy].filter(([t]) => t).map(([t, mesh]) => ({ name: 'part_' + t, mesh })),
    ...[...glassBy].filter(([t]) => t).map(([t, mesh]) => ({ name: 'partglass_' + t, mesh, glass: true })),
    ...wheelMeshes.map((m, i) => ({ name: names[i], mesh: m, origin: wheels[i].c })),
    { name: 'lod1', mesh: mid },
], meta);
const avg = (list, k) => list.reduce((s, w) => s + w.c[k], 0) / list.length;
const fronts = wheels.filter((w) => w.c[2] > 0), rears = wheels.filter((w) => w.c[2] <= 0);
const wb = avg(fronts, 2) - avg(rears, 2);
const kb = bounds([...parts.body, ...parts.glass, ...wheels.map((w) => w.part)]);
const report = {
    id, out: path.relative(process.cwd(), out), bytes: fs.statSync(out).size,
    size: [kb[3] - kb[0], kb[4] - kb[1], kb[5] - kb[2]].map((v) => +v.toFixed(3)), catalogue: { L, W: DIM[1], H: DIM[2], wb: DIM[3], fo: DIM[4], track: DIM[5], r: PR.wr },
    wheelbase: +wb.toFixed(3), frontOverhang: +(kb[5] - avg(fronts, 2)).toFixed(3),
    track: BIKE ? 0 : +((wheels[1].c[0] - wheels[0].c[0] + wheels[3].c[0] - wheels[2].c[0]) / 2).toFixed(3), tyreR: +(wheels.reduce((s, w) => s + w.r, 0) / wheels.length).toFixed(3),
    tris: { body: [...bodyBy.values()].reduce((s, m) => s + triCount(m), 0), glass: [...glassBy.values()].reduce((s, m) => s + triCount(m), 0), wheels: wheelMeshes.map(triCount), full: [...bodyBy.values(), ...glassBy.values()].reduce((s, m) => s + triCount(m), 0) + wheelMeshes.reduce((s, m) => s + triCount(m), 0), mid: triCount(mid) },
    panels: [...bodyBy.keys()].filter(Boolean),
    source: { tris: groups.reduce((s, G) => s + G.pos.length / 9, 0) },
    lamps: [...new Set([...bodyBy.values()].flatMap((b) => Array.from({ length: b.mat.length / 4 }, (_, i) => Math.round(b.mat[i * 4 + 3]) % 32)))].sort((a, b) => a - b),
};
console.log(JSON.stringify(report));
