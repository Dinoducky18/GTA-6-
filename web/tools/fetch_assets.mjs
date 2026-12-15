// SBS - Sandbox Simulator: downloads and converts the CC0 assets of the full build.
//
//   node web/tools/fetch_assets.mjs            download what is missing, convert, write the manifest
//   node web/tools/fetch_assets.mjs --check    only verify the downloaded files against the manifest
//   node web/tools/fetch_assets.mjs --only fire_hydrant,asphalt_02     just these
//   node web/tools/fetch_assets.mjs --force    convert again even if the outputs exist
//   node web/tools/fetch_assets.mjs --profile small    another size from the same downloads
//                                              (full, the default; small, standard, large:
//                                              see assets.config.mjs)
//
// Sources: Poly Haven (api.polyhaven.com, dl.polyhaven.org) and ambientCG (ambientcg.com),
// both CC0. The list is web/tools/assets.config.mjs. Requests are plain downloads with a
// generic user agent; nothing about this machine or project is sent.
//
// web/assets/src/                 the downloaded originals (cache; not committed)
// web/assets/<profile>/tex/       converted textures and cut-out sheets, WebP (not committed)
// web/assets/<profile>/models/    converted models, one .glb each with three levels of detail (not committed)
// web/assets/<profile>/index.json what web/build.mjs embeds for that size (not committed)
// web/assets/MANIFEST.json        every asset with source, licence, hashes and sizes, for the
//                                 full profile (committed; other profiles keep their own)
//
// Round 10: the full profile adds the assets marked x: 1 in the config and stores the
// colour of every texture set as KTX2 (web/tools/ktx2enc.mjs; <id>_col.ktx2 instead of
// <id>_col.webp), plus one picture of detail masks (DETAIL).
//
// A downloaded file whose SHA-256 differs from the one in the manifest stops the run
// (pass --update to accept new upstream files). Needs node 18+, python3 with Pillow.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { TEXTURES as ALL_TEXTURES, ATLASES, MODELS as ALL_MODELS, PANORAMA, PROFILES, DETAIL } from './assets.config.mjs';
import { encoder as ktx2Encoder, pixels as ktx2Pixels, encodeKtx2 } from './ktx2enc.mjs';
import { MeshoptSimplifier } from '../vendor/tools/meshopt_simplifier.module.js';
import { buildPeople } from './people_assets.mjs';
import { HD_MODELS, PACK_MODELS } from './assets_hd.config.mjs';

const TOOLS = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.dirname(TOOLS);
const ASSETS = path.join(WEB, 'assets');
const UA = 'asset-fetch/1.0';
const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : null; };
const PROFILE = opt('profile') || 'full';
const R = PROFILES[PROFILE];
if (!R) { console.error(`unknown profile ${PROFILE} (${Object.keys(PROFILES).join(', ')})`); process.exit(2); }
// the extra assets of round 10 only in a profile that asks for them
// (profile hdmodels: only the HD edition's models, web/tools/assets_hd.config.mjs; no texture sets, sheets, sky or people)
const HDM = !!R.hdModels;
const TEXTURES = HDM ? [] : ALL_TEXTURES.filter((t) => !t.x || R.extra), MODELS = R.packModels ? PACK_MODELS.map((m) => ({ ...m, x: 0, lazy: 1 })) : HDM ? HD_MODELS.map((m) => ({ ...m, x: 0, hd: 1 })) : ALL_MODELS.filter((m) => !m.x || R.extra);
const QUALITY = R.q;
const OUT = path.join(ASSETS, PROFILE);
const SRC = path.join(ASSETS, 'src'), TEX = path.join(OUT, 'tex'), MOD = path.join(OUT, 'models');
const MAIN_MANIFEST = path.join(ASSETS, 'MANIFEST.json');
const MAIN_PROFILE = 'full';
const MANIFEST = PROFILE === MAIN_PROFILE ? MAIN_MANIFEST : path.join(OUT, 'MANIFEST.json');
const ONLY = opt('only') ? new Set(opt('only').split(',')) : null;
const want = (id) => !ONLY || ONLY.has(id);

for (const d of [SRC, TEX, MOD]) fs.mkdirSync(d, { recursive: true });
const manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : { assets: [] };
const known = new Map();      // url -> sha256 recorded earlier
for (const a of manifest.assets) for (const f of a.files || []) known.set(f.url, f.sha256);
if (MANIFEST !== MAIN_MANIFEST && fs.existsSync(MAIN_MANIFEST)) for (const a of JSON.parse(fs.readFileSync(MAIN_MANIFEST, 'utf8')).assets) for (const f of a.files || []) known.set(f.url, f.sha256);
const entries = new Map(manifest.assets.map((a) => [`${a.type}:${a.id}`, a]));

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const md5 = (buf) => crypto.createHash('md5').update(buf).digest('hex');
const rel = (p) => path.relative(WEB, p).split(path.sep).join('/');

async function getJson(url) {
    for (let k = 0; ; k++) {
        try {
            const r = await fetch(url, { headers: { 'User-Agent': UA } });
            if (!r.ok) throw new Error(`${r.status}`);
            return await r.json();
        } catch (e) {
            if (k >= 3) throw new Error(`${url}: ${e.message}`);
            await new Promise((s) => setTimeout(s, 1500 * (k + 1)));
        }
    }
}

// Downloads url to file unless it is already there; checks the hash either way.
async function download(url, file, wantMd5 = null) {
    let buf = null;
    if (fs.existsSync(file) && fs.statSync(file).size > 0) buf = fs.readFileSync(file);
    else if (flag('check')) throw new Error(`missing ${rel(file)} (run without --check)`);
    else {
        for (let k = 0; ; k++) {
            try {
                const r = await fetch(url, { headers: { 'User-Agent': UA } });
                if (!r.ok) throw new Error(`${r.status}`);
                buf = Buffer.from(await r.arrayBuffer());
                break;
            } catch (e) {
                if (k >= 3) throw new Error(`${url}: ${e.message}`);
                await new Promise((s) => setTimeout(s, 2000 * (k + 1)));
            }
        }
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, buf);
    }
    const h = sha256(buf);
    if (wantMd5 && md5(buf) !== wantMd5) { fs.rmSync(file); throw new Error(`${url}: MD5 differs from the one Poly Haven lists (the file was removed; run again)`); }
    const was = known.get(url);
    if (was && was !== h && !flag('update')) throw new Error(`${url}: SHA-256 ${h} differs from the manifest (${was}). Delete ${rel(file)} and run again, or pass --update to accept the new file.`);
    known.set(url, h);
    return { url, sha256: h, bytes: buf.length };
}

function python(jobs) {
    if (!jobs.length) return [];
    const jf = path.join(SRC, `jobs_${process.pid}.json`);
    fs.writeFileSync(jf, JSON.stringify(jobs));
    const r = spawnSync('python3', ['-I', path.join(TOOLS, 'convert_images.py'), jf], { encoding: 'utf8', maxBuffer: 1 << 26 });
    fs.rmSync(jf);
    if (r.status !== 0) throw new Error(`convert_images.py failed: ${r.stderr || r.error}`);
    const out = JSON.parse(r.stdout);
    out.forEach((o, i) => { if (o.error) throw new Error(`convert ${jobs[i].op} ${jobs[i].out || jobs[i].zip}: ${o.error}`); });
    return out;
}

const outInfo = (file) => { const b = fs.readFileSync(file); return { file: rel(file), bytes: b.length, sha256: sha256(b) }; };
const allExist = (files) => files.every((f) => fs.existsSync(f) && fs.statSync(f).size > 0);

let phTex = null, phModels = null;
async function phInfo(kind, id) {
    if (kind === 'textures') { phTex = phTex || await getJson('https://api.polyhaven.com/assets?t=textures'); return phTex[id]; }
    phModels = phModels || await getJson('https://api.polyhaven.com/assets?t=models');
    return phModels[id];
}

async function acgFiles(id, res = 1024) {
    const tag = res > 1024 ? '2K' : '1K';
    const url = `https://ambientcg.com/get?file=${id}_${tag}-JPG.zip`;
    const zip = path.join(SRC, 'acg', `${id}_${tag}-JPG.zip`);
    const dl = await download(url, zip);
    const dir = path.join(SRC, 'acg', `${id}_${tag}`);
    const [{ files }] = python([{ op: 'unzip', zip, dir }]);
    const find = (...tags) => { for (const t of tags) { const f = files.find((n) => n.replace(/\.(jpg|png)$/i, '').endsWith(`_${t}`)); if (f) return path.join(dir, f); } return null; };
    return { dl, find };
}

// ------------------------------------------------------------------ texture sets
async function textureSet(t0) {
    const [res, nor, ar] = R.sets[t0.cls];
    const t = { ...t0, res, nor, ar };
    const key = `texture:${t.id}`;
    // (with KTX2 colour every colour layer has the size of its array: the hero sets', or the rest's)
    const K = R.ktx2;
    if (K) t.res = t.cls === 'hero' ? K.hero : K.col;
    const outs = ['col', 'nor', 'ar'].map((k) => path.join(TEX, `${t.id}_${k}.${k === 'col' && K ? 'ktx2' : 'webp'}`));
    const entry = { id: t.id, type: 'texture', use: t.use, licence: 'CC0 1.0', files: [] };
    const job = { op: 'set', out: path.join(TEX, t.id), res: t.res, nres: t.nor, ares: t.ar, gray: !!t.gray, q: t.q || QUALITY.col, qn: QUALITY.nor, qa: QUALITY.ar };
    if (K) { job.pngcol = true; job.out = path.join(OUT, 'png', t.id); fs.mkdirSync(path.join(OUT, 'png'), { recursive: true }); }
    const big = Math.max(t.res, t.nor, t.ar) > 1024;
    if (t.src === 'ph') {
        const info = await phInfo('textures', t.id);
        if (!info) throw new Error(`Poly Haven has no texture ${t.id}`);
        entry.name = info.name; entry.source = 'Poly Haven'; entry.page = `https://polyhaven.com/a/${t.id}`;
        entry.authors = Object.keys(info.authors || {});
        const files = await getJson(`https://api.polyhaven.com/files/${t.id}`);
        const pick = async (map) => {
            const f = files[map] && files[map][big ? '2k' : '1k'] && files[map][big ? '2k' : '1k'].jpg;
            if (!f) return null;
            const file = path.join(SRC, 'ph', path.basename(f.url));
            entry.files.push(await download(f.url, file, f.md5));
            return file;
        };
        job.col = await pick('Diffuse');
        job.nor = await pick('nor_gl');
        job.arm = await pick('arm');
        if (!job.arm) { job.ao = await pick('AO'); job.rough = await pick('Rough'); }
        if (!job.col || !job.nor) throw new Error(`${t.id}: colour or normal map missing upstream`);
    } else {
        const { dl, find } = await acgFiles(t.id, big ? 2048 : 1024);
        entry.name = t.id; entry.source = 'ambientCG'; entry.page = `https://ambientcg.com/a/${t.id}`;
        entry.files.push(dl);
        job.col = find('Color'); job.nor = find('NormalGL'); job.rough = find('Roughness'); job.ao = find('AmbientOcclusion');
        if (!job.col || !job.nor) throw new Error(`${t.id}: colour or normal map missing in the zip`);
    }
    // (round 12: the most-seen sets in UASTC, PROFILES[..].uastc; the others ETC1S)
    const U = R.uastc, uastc = !!(K && U && ((U.cls || []).includes(t.cls) || (U.uses || []).includes(t.use)));
    const cfg = JSON.stringify([t.res, t.nor, t.ar, !!t.gray, job.q, job.qn, job.qa, K ? ['ktx2', K.q] : 0].concat(uastc ? [['uastc', U.q]] : []));
    const old = entries.get(key);
    let meta = old && old.meta;
    if (flag('force') || !allExist(outs) || !meta || old.cfg !== cfg) {
        const [r] = python([job]);
        meta = { avg: r.avg, rough: r.rough };
        if (K) {
            // the colour, losslessly resized, to KTX2 (ETC1S, or UASTC for the most-seen sets; sRGB, every mip level); the PNG goes
            const png = `${job.out}_col.png`, m = await ktx2Encoder();
            fs.writeFileSync(outs[0], encodeKtx2(m, ktx2Pixels(png, 'rgb', t.res), uastc ? { srgb: true, mode: 'uastc', q: U.q } : { srgb: true, mode: 'etc1s', q: K.q }));
            fs.renameSync(`${job.out}_nor.webp`, outs[1]); fs.renameSync(`${job.out}_ar.webp`, outs[2]);
            fs.rmSync(png, { force: true });
        }
    }
    Object.assign(entry, { res: t.res, nor: t.nor, ar: t.ar, tile: t.tile, gray: !!t.gray, cfg, meta, outputs: outs.map(outInfo) });
    if (K) entry.ktx2col = true;
    if (t0.x) entry.round = 10;
    entries.set(key, entry);
    return entry;
}

async function atlas(t) {
    const key = `atlas:${t.id}`;
    const out = path.join(TEX, `${t.id}.webp`);
    t = { ...t, res: Math.max(128, Math.round(t.res * R.atlas)) };
    const { dl, find } = await acgFiles(t.id);
    const entry = { id: t.id, type: 'atlas', use: t.use, name: t.id, what: t.what, source: 'ambientCG', page: `https://ambientcg.com/a/${t.id}`, licence: 'CC0 1.0', files: [dl], res: t.res };
    const col = find('Color'), alpha = find('Opacity');
    if (!col) throw new Error(`${t.id}: colour map missing in the zip`);
    const cfg = JSON.stringify([t.res, QUALITY.atlas]);
    const old = entries.get(key);
    if (flag('force') || !allExist([out]) || !old || old.cfg !== cfg) python([{ op: 'atlas', col, alpha, out: path.join(TEX, t.id), res: t.res, q: QUALITY.atlas }]);
    entry.cfg = cfg;
    entry.outputs = [outInfo(out)];
    entries.set(key, entry);
    return entry;
}

// ------------------------------------------------------------------ detail masks (round 10)
async function detail(d) {
    const key = `detail:${d.id}`;
    const out = path.join(TEX, `${d.id}.webp`);
    const entry = { id: d.id, type: 'detail', use: d.use, name: 'Detail masks (leaks, grime, cracks)', source: 'ambientCG and Poly Haven', page: d.parts.map((p) => p.src === 'acg' ? `https://ambientcg.com/a/${p.id}` : `https://polyhaven.com/a/${p.id}`).join(' '), licence: 'CC0 1.0', files: [], res: d.res, parts: d.parts.map((p) => ({ ch: p.ch, id: p.id, map: p.map })) };
    const parts = [];
    for (const p of d.parts) {
        let file = null;
        if (p.src === 'acg') {
            const { dl, find } = await acgFiles(p.id);
            entry.files.push(dl);
            file = find(p.map) || (p.alt && find(p.alt));
        } else {
            const files = await getJson(`https://api.polyhaven.com/files/${p.id}`);
            const f = files[p.map] && files[p.map]['1k'] && (files[p.map]['1k'].png || files[p.map]['1k'].jpg);
            if (f) { file = path.join(SRC, 'ph', path.basename(f.url)); entry.files.push(await download(f.url, file, f.md5)); }
        }
        if (!file) throw new Error(`detail masks: ${p.id} has no ${p.map} map`);
        parts.push({ ch: p.ch, file, invert: !!p.invert });
    }
    const cfg = JSON.stringify([d.res, QUALITY.atlas, d.parts]);
    const old = entries.get(key);
    if (flag('force') || !allExist([out]) || !old || old.cfg !== cfg) python([{ op: 'detail', parts, out, res: d.res, q: QUALITY.atlas }]);
    entry.cfg = cfg;
    entry.outputs = [outInfo(out)];
    entries.set(key, entry);
    return entry;
}

// ------------------------------------------------------------------ models
const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function readAccessor(gltf, buffers, index) {
    const acc = gltf.accessors[index];
    const bv = gltf.bufferViews[acc.bufferView];
    const A = COMP[acc.componentType], n = NCOMP[acc.type];
    const buf = buffers[bv.buffer];
    const base = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    const stride = bv.byteStride || A.BYTES_PER_ELEMENT * n;
    const out = new (acc.componentType === 5125 ? Uint32Array : Float32Array)(acc.count * n);
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    const get = { 5120: (o) => dv.getInt8(o), 5121: (o) => dv.getUint8(o), 5122: (o) => dv.getInt16(o, true), 5123: (o) => dv.getUint16(o, true), 5125: (o) => dv.getUint32(o, true), 5126: (o) => dv.getFloat32(o, true) }[acc.componentType];
    const norm = acc.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[acc.componentType] : 0;
    for (let i = 0; i < acc.count; i++) for (let k = 0; k < n; k++) {
        let v = get(base + i * stride + k * A.BYTES_PER_ELEMENT);
        if (norm) v = Math.max(-1, v / norm);
        out[i * n + k] = v;
    }
    return out;
}

function mat4Mul(a, b) {
    const o = new Float64Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; }
    return o;
}
function nodeMatrix(n) {
    if (n.matrix) return Float64Array.from(n.matrix);
    const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], [tx, ty, tz] = n.translation || [0, 0, 0];
    return Float64Array.from([
        (1 - 2 * (y * y + z * z)) * sx, (2 * (x * y + z * w)) * sx, (2 * (x * z - y * w)) * sx, 0,
        (2 * (x * y - z * w)) * sy, (1 - 2 * (x * x + z * z)) * sy, (2 * (y * z + x * w)) * sy, 0,
        (2 * (x * z + y * w)) * sz, (2 * (y * z - x * w)) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
        tx, ty, tz, 1]);
}

// One object: { name, parts: [{ material, pos, nor, uv, idx }] } in world space.
function collectObjects(gltf, buffers, split) {
    const objects = [];
    const scene = gltf.scenes[gltf.scene || 0];
    const visit = (ni, parent, obj) => {
        const node = gltf.nodes[ni];
        const m = mat4Mul(parent, nodeMatrix(node));
        if (node.mesh !== undefined) {
            for (const prim of gltf.meshes[node.mesh].primitives) {
                if ((prim.mode ?? 4) !== 4 || prim.attributes.POSITION === undefined) continue;
                const pos = readAccessor(gltf, buffers, prim.attributes.POSITION);
                const n = pos.length / 3;
                const nor = prim.attributes.NORMAL !== undefined ? readAccessor(gltf, buffers, prim.attributes.NORMAL) : new Float32Array(n * 3);
                const uv = prim.attributes.TEXCOORD_0 !== undefined ? readAccessor(gltf, buffers, prim.attributes.TEXCOORD_0) : new Float32Array(n * 2);
                let idx;
                if (prim.indices !== undefined) idx = Uint32Array.from(readAccessor(gltf, buffers, prim.indices));
                else { idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i; }
                const p2 = new Float32Array(n * 3), n2 = new Float32Array(n * 3);
                for (let i = 0; i < n; i++) {
                    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
                    p2[i * 3] = m[0] * x + m[4] * y + m[8] * z + m[12];
                    p2[i * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
                    p2[i * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
                    const a = nor[i * 3], b = nor[i * 3 + 1], c = nor[i * 3 + 2];
                    const nx = m[0] * a + m[4] * b + m[8] * c, ny = m[1] * a + m[5] * b + m[9] * c, nz = m[2] * a + m[6] * b + m[10] * c;
                    const l = Math.hypot(nx, ny, nz) || 1;
                    n2[i * 3] = nx / l; n2[i * 3 + 1] = ny / l; n2[i * 3 + 2] = nz / l;
                }
                obj.parts.push({ material: prim.material ?? -1, pos: p2, nor: n2, uv, idx });
            }
        }
        for (const c of node.children || []) visit(c, m, obj);
    };
    const I = Float64Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    const whole = { name: 'main', parts: [] };
    for (const r of scene.nodes) {
        if (split) {
            const o = { name: (gltf.nodes[r].name || `obj${objects.length}`).replace(/[^\w]+/g, '_'), parts: [] };
            visit(r, I, o);
            if (o.parts.length) objects.push(o);
        } else visit(r, I, whole);
    }
    if (!split && whole.parts.length) objects.push(whole);
    for (const o of objects) {
        // one part per material
        const by = new Map();
        for (const p of o.parts) (by.get(p.material) || by.set(p.material, []).get(p.material)).push(p);
        o.parts = [...by.entries()].map(([material, list]) => {
            const nv = list.reduce((s, p) => s + p.pos.length / 3, 0), ni = list.reduce((s, p) => s + p.idx.length, 0);
            const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni);
            let vo = 0, io = 0;
            for (const p of list) {
                pos.set(p.pos, vo * 3); nor.set(p.nor, vo * 3); uv.set(p.uv, vo * 2);
                for (let i = 0; i < p.idx.length; i++) idx[io + i] = p.idx[i] + vo;
                vo += p.pos.length / 3; io += p.idx.length;
            }
            return { material, pos, nor, uv, idx };
        });
        // stand it on the ground at the origin
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
        for (const p of o.parts) for (let i = 0; i < p.pos.length; i += 3) {
            x0 = Math.min(x0, p.pos[i]); x1 = Math.max(x1, p.pos[i]); y0 = Math.min(y0, p.pos[i + 1]); y1 = Math.max(y1, p.pos[i + 1]); z0 = Math.min(z0, p.pos[i + 2]); z1 = Math.max(z1, p.pos[i + 2]);
        }
        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        for (const p of o.parts) for (let i = 0; i < p.pos.length; i += 3) { p.pos[i] -= cx; p.pos[i + 1] -= y0; p.pos[i + 2] -= cz; }
        o.size = [x1 - x0, y1 - y0, z1 - z0].map((v) => Math.round(v * 1000) / 1000);
    }
    return objects;
}

function compact(part, idx) {
    const map = new Int32Array(part.pos.length / 3).fill(-1);
    let n = 0;
    for (let i = 0; i < idx.length; i++) if (map[idx[i]] < 0) map[idx[i]] = n++;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), out = new Uint32Array(idx.length);
    for (let v = 0; v < map.length; v++) {
        const t = map[v]; if (t < 0) continue;
        pos.set(part.pos.subarray(v * 3, v * 3 + 3), t * 3); nor.set(part.nor.subarray(v * 3, v * 3 + 3), t * 3); uv.set(part.uv.subarray(v * 2, v * 2 + 2), t * 2);
    }
    for (let i = 0; i < idx.length; i++) out[i] = map[idx[i]];
    return { material: part.material, pos, nor, uv, idx: out };
}

// Foliage (cut-out cards): thin by dropping whole cards, never by welding them.
function thinIslands(part, keepTris) {
    const nv = part.pos.length / 3, idx = part.idx;
    if (idx.length / 3 <= keepTris) return idx;
    const parent = new Int32Array(nv); for (let i = 0; i < nv; i++) parent[i] = i;
    const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
    const seen = new Map();
    for (let v = 0; v < nv; v++) {
        // a number, not a string: trees have millions of vertices (a rare clash only joins two cards)
        const k = (Math.imul(Math.round(part.pos[v * 3] * 2e4), 73856093) ^ Math.imul(Math.round(part.pos[v * 3 + 1] * 2e4), 19349663) ^ Math.imul(Math.round(part.pos[v * 3 + 2] * 2e4), 83492791)) >>> 0;
        const o = seen.get(k);
        if (o === undefined) seen.set(k, v); else parent[find(v)] = find(o);
    }
    for (let i = 0; i < idx.length; i += 3) { const a = find(idx[i]); parent[find(idx[i + 1])] = a; parent[find(idx[i + 2])] = a; }
    const tris = new Map();
    for (let i = 0; i < idx.length; i += 3) { const r = find(idx[i]); (tris.get(r) || tris.set(r, []).get(r)).push(i); }
    const islands = [...tris.values()];
    // a fixed shuffle, so that the result is the same on every run
    let s = 12345;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = islands.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [islands[i], islands[j]] = [islands[j], islands[i]]; }
    const out = [];
    let n = 0;
    for (const isl of islands) {
        if (n + isl.length > keepTris && n > 0) continue;
        for (const i of isl) out.push(idx[i], idx[i + 1], idx[i + 2]);
        n += isl.length;
        if (n >= keepTris) break;
    }
    return Uint32Array.from(out);
}

// Vertex clustering on a grid: crude, but it always reaches the budget (used when the
// edge-collapse simplifier is stopped by seams, and for cut-out cards far away).
function clusterSimplify(part, idxIn, targetTris) {
    const pos = part.pos, nv = pos.length / 3;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < idxIn.length; i++) { const v = idxIn[i] * 3; x0 = Math.min(x0, pos[v]); x1 = Math.max(x1, pos[v]); y0 = Math.min(y0, pos[v + 1]); y1 = Math.max(y1, pos[v + 1]); z0 = Math.min(z0, pos[v + 2]); z1 = Math.max(z1, pos[v + 2]); }
    const ext = Math.max(x1 - x0, y1 - y0, z1 - z0, 1e-6);
    const attempt = (cells) => {
        const c = ext / cells, rep = new Map(), map = new Int32Array(nv).fill(-1), out = [], seen = new Set();
        for (let i = 0; i < idxIn.length; i += 3) {
            const t = [0, 0, 0];
            for (let k = 0; k < 3; k++) {
                const v = idxIn[i + k];
                if (map[v] < 0) {
                    const key = (Math.floor((pos[v * 3] - x0) / c) * 4096 + Math.floor((pos[v * 3 + 1] - y0) / c)) * 4096 + Math.floor((pos[v * 3 + 2] - z0) / c);
                    const r = rep.get(key);
                    if (r === undefined) { rep.set(key, v); map[v] = v; } else map[v] = r;
                }
                t[k] = map[v];
            }
            if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue;
            const lo = Math.min(t[0], t[1], t[2]), hi = Math.max(t[0], t[1], t[2]), mid = t[0] + t[1] + t[2] - lo - hi;
            const key = `${lo},${mid},${hi}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push(t[0], t[1], t[2]);
        }
        return out;
    };
    let lo = 1, hi = 256, best = attempt(1);
    for (let k = 0; k < 9; k++) {
        const mid = Math.round((lo + hi) / 2), r = attempt(mid);
        if (r.length / 3 <= targetTris) { best = r; lo = mid; } else hi = mid;
        if (hi - lo <= 1) break;
    }
    return Uint32Array.from(best);
}

function simplifyPart(part, targetTris, foliage) {
    const have = part.idx.length / 3;
    if (have <= targetTris) return compact(part, part.idx);
    if (foliage) {
        let idx = thinIslands(part, targetTris);
        if (idx.length / 3 > targetTris * 1.5) idx = clusterSimplify(part, idx, targetTris);
        return compact(part, idx);
    }
    let [idx] = MeshoptSimplifier.simplify(part.idx, part.pos, 3, Math.max(3, Math.floor(targetTris) * 3), 1, []);
    if (idx.length / 3 > targetTris * 1.35) {
        const idx2 = clusterSimplify(part, idx, targetTris);
        if (idx2.length >= 3 && idx2.length < idx.length) idx = idx2;
    }
    return compact(part, idx);
}

// A .glb with quantized vertices (KHR_mesh_quantization) and WebP textures
// (EXT_texture_webp): positions 16 bit inside the object's box, normals 8 bit.
function writeGlb(file, objects, materials, images) {
    const chunks = [];
    let offset = 0;
    const bufferViews = [], accessors = [];
    const addView = (buf, extra) => {
        const pad = (4 - (offset % 4)) % 4;
        if (pad) { chunks.push(Buffer.alloc(pad)); offset += pad; }
        const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
        chunks.push(b);
        bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: b.length, ...(extra || {}) });
        offset += b.length;
        return bufferViews.length - 1;
    };
    const meshes = [], nodes = [];
    for (const o of objects) {
        const half = [Math.max(o.size[0] / 2, 1e-4), Math.max(o.size[1] / 2, 1e-4), Math.max(o.size[2] / 2, 1e-4)];
        const centre = [0, o.size[1] / 2, 0];
        o.lods.forEach((parts, lod) => {
            const primitives = parts.filter((p) => p.idx.length >= 3).map((p) => {
                const nv = p.pos.length / 3;
                const q = new Int16Array(nv * 4), nq = new Int8Array(nv * 4);
                const mn = [32767, 32767, 32767], mx = [-32767, -32767, -32767];
                for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) {
                    const v = Math.max(-32767, Math.min(32767, Math.round((p.pos[i * 3 + k] - centre[k]) / half[k] * 32767)));
                    q[i * 4 + k] = v; if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v;
                    nq[i * 4 + k] = Math.max(-127, Math.min(127, Math.round(p.nor[i * 3 + k] * 127)));
                }
                accessors.push({ bufferView: addView(q, { byteStride: 8, target: 34962 }), componentType: 5122, normalized: true, count: nv, type: 'VEC3', min: mn, max: mx });
                const POSITION = accessors.length - 1;
                accessors.push({ bufferView: addView(nq, { byteStride: 4, target: 34962 }), componentType: 5120, normalized: true, count: nv, type: 'VEC3' });
                const NORMAL = accessors.length - 1;
                accessors.push({ bufferView: addView(p.uv, { target: 34962 }), componentType: 5126, count: nv, type: 'VEC2' });
                const TEXCOORD_0 = accessors.length - 1;
                const idx = nv > 65535 ? p.idx : Uint16Array.from(p.idx);
                accessors.push({ bufferView: addView(idx, { target: 34963 }), componentType: nv > 65535 ? 5125 : 5123, count: idx.length, type: 'SCALAR' });
                return { attributes: { POSITION, NORMAL, TEXCOORD_0 }, indices: accessors.length - 1, material: p.material };
            });
            meshes.push({ name: `${o.name}_lod${lod}`, primitives, extras: { object: o.name, lod, size: o.size } });
            nodes.push({ name: `${o.name}_lod${lod}`, mesh: meshes.length - 1, translation: centre, scale: half });
        });
    }
    const imgs = images.map((im) => ({ bufferView: addView(fs.readFileSync(im.file)), mimeType: 'image/webp', name: im.name }));
    const json = {
        asset: { version: '2.0', generator: 'neon-harbor fetch_assets' },
        extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'], extensionsRequired: ['KHR_mesh_quantization', 'EXT_texture_webp'],
        scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, materials,
        textures: imgs.map((_, i) => ({ sampler: 0, extensions: { EXT_texture_webp: { source: i } } })), images: imgs,
        samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
        accessors, bufferViews, buffers: [{ byteLength: 0 }],
    };
    if (!imgs.length) { delete json.textures; delete json.images; delete json.samplers; json.extensionsUsed.pop(); json.extensionsRequired.pop(); }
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

async function model(m0) {
    const m = { ...m0, tex: Math.max(128, Math.round(m0.tex * R.modelTex)), tris: Math.max(120, Math.round(m0.tris * R.modelTris)) };
    const key = `model:${m.id}`;
    const info = await phInfo('models', m.id);
    if (!info) throw new Error(`Poly Haven has no model ${m.id}`);
    const files = await getJson(`https://api.polyhaven.com/files/${m.id}`);
    // (the HD models with 2048 px textures read the 2k glTF where Poly Haven has one)
    const gres = m.tex > 1024 && files.gltf && files.gltf['2k'] && files.gltf['2k'].gltf ? '2k' : '1k';
    const g = files.gltf && files.gltf[gres] && files.gltf[gres].gltf;
    if (!g) throw new Error(`${m.id}: no 1k glTF upstream`);
    const dir = path.join(SRC, 'ph_models', m.id);
    const entry = { id: m.id, type: 'model', name: info.name, source: 'Poly Haven', page: `https://polyhaven.com/a/${m.id}`, licence: 'CC0 1.0', authors: Object.keys(info.authors || {}), files: [] };
    if (m.x) { entry.round = 10; entry.lazy = true; }
    if (m.hd) { entry.hd = true; entry.lazy = true; entry.of = m.of; entry.share = m.share; }
    const gfile = path.join(dir, path.basename(g.url));
    entry.files.push(await download(g.url, gfile, g.md5));
    const gltf = JSON.parse(fs.readFileSync(gfile, 'utf8'));
    // only what is used: the geometry, the colour map and (if asked for) the normal map
    const usedTex = new Set();
    for (const sm of gltf.materials || []) {
        const pbr = sm.pbrMetallicRoughness || {};
        if (pbr.baseColorTexture) usedTex.add(pbr.baseColorTexture.index);
        if (pbr.metallicRoughnessTexture) usedTex.add(pbr.metallicRoughnessTexture.index);
        if (sm.normalTexture) usedTex.add(sm.normalTexture.index);
    }
    const need = new Set([...(gltf.buffers || []).map((b) => b.uri), ...[...usedTex].map((ti) => gltf.images[gltf.textures[ti].source].uri)].filter(Boolean).map(decodeURIComponent));
    for (const [name, f] of Object.entries(g.include || {})) {
        if (!need.has(name)) continue;
        entry.files.push(await download(f.url, path.join(dir, name), f.md5));
    }
    // Poly Haven keeps the transparency of leaves in maps of their own (Alpha, leaves_alpha,
    // twigs_alpha): find the one that belongs to each colour map
    const alphaOf = new Map();
    for (const [k, v] of Object.entries(files)) {
        if (!/alpha$/i.test(k) || !v['1k'] || !v['1k'].jpg) continue;
        const part = k.replace(/_?alpha$/i, '');
        const want = part ? `${m.id}_${part}_diff` : `${m.id}_diff`;
        for (const im of gltf.images || []) {
            if (!im.uri || !path.basename(decodeURIComponent(im.uri)).startsWith(want)) continue;
            const f = v['1k'].jpg, file = path.join(dir, 'textures', path.basename(f.url));
            entry.files.push(await download(f.url, file, f.md5));
            alphaOf.set(im.uri, file);
        }
    }
    const out = path.join(MOD, `${m.id}.glb`);
    const old = entries.get(key);
    const cfg = JSON.stringify([m.tris, m.tex, !!m.split, QUALITY.model, QUALITY.modelNor, QUALITY.modelArm, 4]);
    if (flag('force') || !allExist([out]) || !old || !old.objects || old.cfg !== cfg) {
        const buffers = gltf.buffers.map((b) => fs.readFileSync(path.join(dir, decodeURIComponent(b.uri))));
        const objects = collectObjects(gltf, buffers, !!m.split);
        if (!objects.length) throw new Error(`${m.id}: no triangles found`);
        const images = [], jobs = [], materials = [], matMap = new Map();
        const imgOf = (texIndex, size, alpha, tag) => {
            if (texIndex === undefined) return undefined;
            const src = gltf.images[gltf.textures[texIndex].source];
            const k = `${src.uri}|${size}|${alpha}`;
            let i = images.findIndex((im) => im.key === k);
            if (i < 0) {
                const file = path.join(dir, `_out_${images.length}_${tag}.webp`);
                jobs.push({ op: 'tex', in: path.join(dir, decodeURIComponent(src.uri)), out: file, size, q: tag === 'col' ? QUALITY.model : tag === 'nor' ? QUALITY.modelNor : QUALITY.modelArm, alpha, alphaFile: alpha ? alphaOf.get(src.uri) || null : null });
                images.push({ key: k, file, name: `${m.id}_${tag}` });
                i = images.length - 1;
            }
            return { index: i };
        };
        const used = new Set(objects.flatMap((o) => o.parts.map((p) => p.material)));
        for (const mi of used) {
            const sm = mi >= 0 ? gltf.materials[mi] : {};
            const pbr = sm.pbrMetallicRoughness || {};
            const bcImg = pbr.baseColorTexture ? gltf.images[gltf.textures[pbr.baseColorTexture.index].source] : null;
            const cut = !!(bcImg && alphaOf.has(bcImg.uri));
            const mat = {
                name: sm.name || m.id,
                pbrMetallicRoughness: { baseColorFactor: pbr.baseColorFactor || [1, 1, 1, 1], metallicFactor: pbr.metallicFactor ?? 1, roughnessFactor: pbr.roughnessFactor ?? 1 },
                doubleSided: !!sm.doubleSided || cut,
            };
            const bc = imgOf(pbr.baseColorTexture && pbr.baseColorTexture.index, m.tex, cut, 'col');
            if (bc) mat.pbrMetallicRoughness.baseColorTexture = bc;
            // occlusion (red), roughness (green) and metalness (blue) in one image, as glTF wants them
            const mr = imgOf(pbr.metallicRoughnessTexture && pbr.metallicRoughnessTexture.index, Math.max(128, m.tex / 2), false, 'arm');
            if (mr) { mat.pbrMetallicRoughness.metallicRoughnessTexture = mr; mat.occlusionTexture = { index: mr.index }; }
            else { mat.pbrMetallicRoughness.metallicFactor = pbr.metallicFactor ?? 0; mat.pbrMetallicRoughness.roughnessFactor = pbr.roughnessFactor ?? 0.8; }
            const nt = imgOf(sm.normalTexture && sm.normalTexture.index, m.tex, false, 'nor');
            if (nt) mat.normalTexture = nt;
            if (cut) { mat.alphaMode = 'MASK'; mat.alphaCutoff = 0.45; }
            matMap.set(mi, { index: materials.length, cut });
            materials.push(mat);
        }
        python(jobs);
        const total = objects.reduce((s, o) => s + o.parts.reduce((t, p) => t + p.idx.length / 3, 0), 0);
        for (const o of objects) {
            const mine = o.parts.reduce((t, p) => t + p.idx.length / 3, 0);
            const budget = m.split ? m.tris : m.tris * (mine / total);
            o.lods = [1, 0.3, 0.08].map((f, lod) => o.parts.map((p) => {
                const cut = matMap.get(p.material).cut;
                const share = p.idx.length / 3 / mine;
                const target = Math.max(lod === 2 ? 20 : 40, budget * f * share);
                const s = simplifyPart(p, target, cut);
                s.material = matMap.get(p.material).index;
                return s;
            }));
            o.tris = o.lods.map((parts) => parts.reduce((t, p) => t + p.idx.length / 3, 0));
        }
        writeGlb(out, objects, materials, images);
        for (const im of images) fs.rmSync(im.file, { force: true });
        entry.objects = objects.map((o) => ({ name: o.name, size: o.size, tris: o.tris, cut: o.parts.some((p) => matMap.get(p.material).cut) }));
        entry.sourceTris = total;
    } else {
        entry.objects = old.objects; entry.sourceTris = old.sourceTris;
    }
    entry.cfg = cfg;
    entry.outputs = [outInfo(out)];
    entries.set(key, entry);
    return entry;
}

// ------------------------------------------------------------------ sky panorama
async function panorama() {
    const id = PANORAMA.id;
    const all = await getJson('https://api.polyhaven.com/assets?t=hdris');
    if (!all[id]) throw new Error(`Poly Haven has no HDRI ${id}`);
    const files = await getJson(`https://api.polyhaven.com/files/${id}`);
    const f = files.tonemapped;
    if (!f || !f.url) throw new Error(`${id}: no tone-mapped picture upstream`);
    const file = path.join(SRC, 'ph', path.basename(f.url));
    const entry = { id, type: 'panorama', name: all[id].name, source: 'Poly Haven', page: `https://polyhaven.com/a/${id}`, licence: 'CC0 1.0', authors: Object.keys(all[id].authors || {}), files: [await download(f.url, file, f.md5)] };
    const out = path.join(TEX, `${id}.webp`);
    const cfg = JSON.stringify([R.pano, QUALITY.col]);
    const old = entries.get(`panorama:${id}`);
    if (flag('force') || !allExist([out]) || !old || old.cfg !== cfg) python([{ op: 'pano', in: file, out, width: R.pano, q: QUALITY.col }]);
    entry.cfg = cfg;
    entry.outputs = [outInfo(out)];
    entries.set(`panorama:${id}`, entry);
    return entry;
}

// ------------------------------------------------------------------ main
async function main() {
    await MeshoptSimplifier.ready;
    const t0 = Date.now();
    const done = [];
    const run = async (list, fn, label) => {
        for (const item of list) {
            if (!want(item.id)) continue;
            const e = await fn(item);
            const bytes = e.outputs.reduce((s, o) => s + o.bytes, 0);
            done.push(e);
            console.log(`${label} ${item.id.padEnd(28)} ${(bytes / 1024).toFixed(0).padStart(5)} KB${e.objects ? `  ${e.objects.map((o) => `${o.name}:${o.tris.join('/')}`).join(' ').slice(0, 90)}` : ''}`);
        }
    };
    await run(TEXTURES, textureSet, 'texture');
    if (!HDM) await run(ATLASES, atlas, 'atlas  ');
    await run(MODELS, model, 'model  ');
    if (R.extra && DETAIL) await run([DETAIL], detail, 'detail ');
    if (!HDM && want(PANORAMA.id)) { const e = await panorama(); done.push(e); console.log(`sky     ${PANORAMA.id.padEnd(28)} ${(e.outputs[0].bytes / 1024).toFixed(0).padStart(5)} KB`); }
    // the people pack (base mesh, targets, clothes, skins): the same for every profile, kept in web/assets/people/
    const peopleOnly = !!ONLY && ONLY.size === 1 && ONLY.has('people');
    if (!HDM && want('people') && (PROFILE === 'standard' || PROFILE === MAIN_PROFILE)) { const e = await buildPeople({ WEB, known, update: flag('update'), check: flag('check'), python }); entries.set('people:people', e); done.push(e); }
    // the manifest and the index list the configured assets, in the configured order
    const order = HDM ? MODELS.map((t) => `model:${t.id}`) : [...TEXTURES.map((t) => `texture:${t.id}`), ...ATLASES.map((t) => `atlas:${t.id}`), ...MODELS.map((t) => `model:${t.id}`), ...(R.extra && DETAIL ? [`detail:${DETAIL.id}`] : []), `panorama:${PANORAMA.id}`, 'people:people'];
    const assets = order.map((k) => entries.get(k)).filter(Boolean);
    const missing = order.filter((k) => !entries.get(k));
    const total = assets.reduce((s, a) => s + a.outputs.reduce((t, o) => t + o.bytes, 0), 0);
    const inPage = (b) => Math.ceil(b / 3) * 4;
    if (!flag('check')) {
        for (const a of assets) a.bytesInPage = a.outputs.reduce((t, o) => t + inPage(o.bytes), 0);
        fs.writeFileSync(MANIFEST, JSON.stringify({
            profile: PROFILE,
            note: 'Every asset the full build of SBS - Sandbox Simulator embeds. All are CC0 1.0 (public domain) from Poly Haven, ambientCG and the MakeHuman project. "files" are the downloads with their SHA-256; "outputs" are the converted files that go into the HTML; "bytesInPage" is what an asset costs there (base64). "round": 10 marks the assets added in round 10 (only in the full build); "lazy" models are decoded after the game has started. Written by web/tools/fetch_assets.mjs.',
            licence: 'CC0 1.0 Universal (https://creativecommons.org/publicdomain/zero/1.0/)',
            totalOutputBytes: total,
            totalBytesInPage: assets.reduce((s, a) => s + a.bytesInPage, 0),
            assets,
        }, null, 1) + '\n');
        const index = peopleOnly ? null : {
            textures: assets.filter((a) => a.type === 'texture').map((a) => ({ use: a.use, id: a.id, res: a.res, nor: a.nor, ar: a.ar, tile: a.tile, gray: a.gray, avg: a.meta.avg, rough: a.meta.rough, ...(a.ktx2col ? { ktx2col: true } : {}) })),
            ...(R.ktx2 ? { ktx2col: R.ktx2 } : {}),
            detail: (() => { const d = assets.find((a) => a.type === 'detail'); return d ? { use: d.use, id: d.id, res: d.res } : null; })(),
            panorama: (assets.find((a) => a.type === 'panorama') || {}).id || null,
            atlases: assets.filter((a) => a.type === 'atlas').map((a) => ({ use: a.use, id: a.id, res: a.res })),
            models: assets.filter((a) => a.type === 'model').map((a) => ({ id: a.id, objects: a.objects, ...(a.lazy ? { lazy: true } : {}) })),
            files: assets.filter((a) => a.type !== 'people').flatMap((a) => a.outputs.map((o) => ({ name: path.basename(o.file), file: o.file, bytes: o.bytes }))),
        };
        if (index) fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index));
        // the same list as a table in web/README.md, between its two markers
        const readme = path.join(WEB, 'README.md');
        if (PROFILE === MAIN_PROFILE && fs.existsSync(readme)) {
            const text = fs.readFileSync(readme, 'utf8');
            const b = text.indexOf('<!-- assets:begin -->'), e = text.indexOf('<!-- assets:end -->');
            if (b >= 0 && e > b) {
                const kind = { texture: 'texture set', atlas: 'cut-out sheet', model: 'model', panorama: 'sky panorama', people: 'people pack', detail: 'detail masks' };
                const rows = assets.map((a) => `| ${a.name || a.id} | ${kind[a.type]}${a.use ? ` (${a.use})` : ''} | ${a.page} | ${a.licence} | ${(a.bytesInPage / 1024).toFixed(0)} | ${a.outputs.slice(0, 3).map((o) => o.sha256.slice(0, 12)).join(" ")}${a.outputs.length > 3 ? ` and ${a.outputs.length - 3} more` : ""} |`);
                const table = ['| Asset | Used as | Source | Licence | KB in the page | SHA-256 of the embedded files (first 12 digits) |', '| --- | --- | --- | --- | --- | --- |', ...rows,
                    `| **Total: ${assets.length} assets** | | | | **${(assets.reduce((t, a) => t + a.bytesInPage, 0) / 1048576).toFixed(1)} MB** | |`].join('\n');
                fs.writeFileSync(readme, `${text.slice(0, b)}<!-- assets:begin -->\n${table}\n${text.slice(e)}`);
            }
        }
    }
    console.log(`profile ${PROFILE}: ${done.length} assets checked, ${assets.length} in the manifest: ${(total / 1048576).toFixed(2)} MB of converted files, ${(inPage(total) / 1048576).toFixed(2)} MB in the HTML, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    if (missing.length) console.log(`not yet fetched: ${missing.join(', ')}`);
}

main().catch((e) => { console.error('fetch_assets failed:', e.message); process.exit(1); });
