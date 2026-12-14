// The people pack: a CC0 human base mesh with its shape targets, skeleton, skin weights,
// low-polygon stand-ins, clothes, eyes, teeth, brows, lashes and skin textures, converted
// into one binary file, one JSON description and a set of WebP textures that web/build.mjs
// embeds. Called by web/tools/fetch_assets.mjs (node web/tools/fetch_assets.mjs --only people).
//
// Sources, all CC0 1.0 (the MakeHuman project released its assets as CC0 in 2020):
//   github.com/makehumancommunity/makehuman   base mesh hm08, shape and expression targets
//   github.com/makehumancommunity/mpfb2       game-engine skeleton and its skin weights,
//                                             vertex groups of the base mesh, the target index
//   files.makehumancommunity.org              "MakeHuman system assets" pack: clothes, shoes,
//                                             hats, eyes, teeth, tongue, eyebrows, eyelashes,
//                                             low-polygon proxies, skin textures
// No names, faces or characters of any game or person are in it: the mesh is a neutral
// human that the game shapes with its own numbers (src/game/roster.js).
//
// web/assets/src/people/      downloads (cache, not committed)
// web/assets/people/          people.bin, people.json, *.webp, index.json (not committed)

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { MeshoptSimplifier } from '../vendor/tools/meshopt_simplifier.module.js';

const MH = 'https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data';
const MPFB = 'https://raw.githubusercontent.com/makehumancommunity/mpfb2/master/src/mpfb/data';
const PACK = 'https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip';
const UA = 'asset-fetch/1.0';
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

// ------------------------------------------------------------------ what is taken
// whole sections of the target index (faces), and single categories (bodies)
const SECTIONS = ['head', 'forehead', 'eyebrows', 'eyes', 'nose', 'mouth', 'chin', 'cheek', 'ears', 'neck', 'asym'];
const SINGLE = {
    torso: ['torso-vshape-decr-incr', 'torso-muscle-pectoral-decr-incr', 'torso-muscle-dorsi-decr-incr', 'torso-scale-horiz-decr-incr', 'torso-scale-depth-decr-incr'],
    stomach: ['stomach-tone-decr-incr'],
    hip: ['hip-scale-horiz-decr-incr', 'hip-scale-depth-decr-incr', 'hip-waist-down-up'],
    buttocks: ['buttocks-volume-decr-incr'],
    arms: ['upperarm-muscle-decr-incr', 'lowerarm-muscle-decr-incr', 'upperarm-fat-decr-incr', 'lowerarm-fat-decr-incr', 'upperarm-shoulder-muscle-decr-incr'],
    legs: ['upperleg-muscle-decr-incr', 'lowerleg-muscle-decr-incr', 'upperleg-fat-decr-incr', 'lowerleg-fat-decr-incr'],
    hands: ['hand-scale-decr-incr', 'hand-fingers-diameter-decr-incr'],
};
const DIR = { arms: 'armslegs', legs: 'armslegs', hands: 'armslegs' };      // where upstream keeps those sections
const SKIP = /^measure-|nipple|genital|penis|pregnant|asymm-breast/;
const AGES = ['young', 'old'], MUSCLE = ['minmuscle', 'averagemuscle', 'maxmuscle'], WEIGHT = ['minweight', 'averageweight', 'maxweight'];
const EXPR = ['mouth-open', 'mouth-corner-puller', 'mouth-depression', 'mouth-compression', 'mouth-elevation', 'mouth-part-later', 'mouth-protusion', 'mouth-pursing', 'mouth-retraction', 'mouth-upward-retraction', 'mouth-parling',
    'eyebrows-left-down', 'eyebrows-right-down', 'eyebrows-left-up', 'eyebrows-right-up', 'eyebrows-left-inner-up', 'eyebrows-right-inner-up', 'eyebrows-left-extern-up', 'eyebrows-right-extern-up',
    'eye-left-closure', 'eye-right-closure', 'eye-left-opened-up', 'eye-right-opened-up', 'eye-left-slit', 'eye-right-slit', 'nose-compression', 'nose-left-elevation', 'nose-right-elevation', 'neck-platysma'];
const OUTFITS = ['male_casualsuit01', 'male_casualsuit02', 'male_casualsuit03', 'male_casualsuit04', 'male_casualsuit05', 'male_casualsuit06', 'male_elegantsuit01', 'male_worksuit01',
    'female_casualsuit01', 'female_casualsuit02', 'female_elegantsuit01', 'female_sportsuit01'];
const SHOES = ['shoes01', 'shoes02', 'shoes03', 'shoes04', 'shoes05', 'shoes06'];
const SKINS = ['young_lightskinned_female_diffuse', 'young_lightskinned_male_diffuse', 'young_lightskinned_female_diffuse2', 'young_lightskinned_male_diffuse2', 'young_lightskinned_female_diffuse3', 'young_lightskinned_male_diffuse3',
    'young_darkskinned_female_diffuse', 'young_darkskinned_male_diffuse', 'middleage_lightskinned_female_diffuse', 'middleage_lightskinned_male_diffuse', 'middleage_darkskinned_female_diffuse', 'middleage_darkskinned_male_diffuse',
    'old_lightskinned_female_diffuse', 'old_lightskinned_male_diffuse', 'old_darkskinned_female_diffuse', 'old_darkskinned_male_diffuse'];
const EYES = ['brown', 'blue', 'green', 'grey'];
const BROWS = ['eyebrow001', 'eyebrow003', 'eyebrow006', 'eyebrow010'];

// ------------------------------------------------------------------ downloads
function curl(args) { return spawnSync('curl', ['-sS', '-L', '-A', UA, ...args], { encoding: 'utf8', maxBuffer: 1 << 26 }); }
function fetchOne(url, file, big = false) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    for (let k = 0; k < 8; k++) {
        const r = curl(['-f', '-m', big ? '600' : '120', ...(big ? ['-C', '-'] : []), '-o', file, url]);
        if (r.status === 0 && fs.existsSync(file) && fs.statSync(file).size > 0) return true;
        if (/ 404/.test(r.stderr)) return false;
    }
    throw new Error(`${url}: download failed`);
}
// many small files in one go (missing ones are simply absent afterwards)
function fetchMany(pairs) {
    const todo = pairs.filter(([, f]) => !(fs.existsSync(f) && fs.statSync(f).size > 0));
    for (let i = 0; i < todo.length; i += 40) {
        const args = ['-f', '-m', '300', '--create-dirs', '-Z', '--parallel-max', '8'];
        for (const [u, f] of todo.slice(i, i + 40)) args.push('-o', f, u);
        curl(args);
    }
    // one more try, one by one, for whatever a dropped connection left out
    for (const [u, f] of todo) if (!(fs.existsSync(f) && fs.statSync(f).size > 0)) fetchOne(u, f);
}

// ------------------------------------------------------------------ parsers
function parseObj(text) {
    const v = [], vt = [], faces = []; let group = '';
    for (const line of text.split('\n')) {
        const c = line.charCodeAt(0);
        if (c === 118) {      // v, vt
            const p = line.split(/\s+/);
            if (p[0] === 'v') v.push(+p[1], +p[2], +p[3]); else if (p[0] === 'vt') vt.push(+p[1], +p[2]);
        } else if (c === 102 && line[1] === ' ') {
            const p = line.trim().split(/\s+/).slice(1).map((s) => { const a = s.split('/'); return [a[0] - 1, a[1] ? a[1] - 1 : -1]; });
            faces.push({ g: group, p });
        } else if (c === 103 && line[1] === ' ') group = line.slice(2).trim();
    }
    return { v: Float32Array.from(v), vt: Float32Array.from(vt), faces };
}
// unique (position, texture coordinate) pairs and triangles from a list of faces
function renderMesh(obj, faces) {
    const key = new Map(), map = [], uv = [], idx = [];
    const vert = (a) => {
        const k = a[0] * 65536 + (a[1] + 1);
        let i = key.get(k);
        if (i === undefined) { i = map.length; key.set(k, i); map.push(a[0]); uv.push(a[1] >= 0 ? obj.vt[a[1] * 2] : 0, a[1] >= 0 ? obj.vt[a[1] * 2 + 1] : 0); }
        return i;
    };
    for (const f of faces) {
        const q = f.p.map(vert);
        for (let k = 1; k + 1 < q.length; k++) idx.push(q[0], q[k], q[k + 1]);
    }
    if (map.length > 65535) throw new Error('mesh too large for 16-bit indices');
    return { map: Uint16Array.from(map), uv: Float32Array.from(uv), idx: Uint16Array.from(idx) };
}
function parseTarget(text) {
    const i = [], d = [];
    for (const line of text.split('\n')) {
        if (!line || line[0] === '#') continue;
        const p = line.trim().split(/\s+/);
        if (p.length < 4) continue;
        i.push(+p[0]); d.push(+p[1], +p[2], +p[3]);
    }
    return { i, d };
}
// a .mhclo or .proxy: every vertex hangs on three vertices of the base mesh
function parseFitted(text) {
    const out = { refs: [], w: [], off: [], del: [], scale: {} };
    let mode = '';
    for (const raw of text.split('\n')) {
        const line = raw.trim();
        if (!line || line[0] === '#') continue;
        const p = line.split(/\s+/);
        if (/^[a-zA-Z_]/.test(p[0])) {
            if (p[0] === 'verts') mode = 'verts';
            else if (p[0] === 'delete_verts') mode = 'del';
            else if (/^[xyz]_scale$/.test(p[0])) out.scale[p[0][0]] = [+p[1], +p[2], +p[3]];
            else if (p[0] === 'obj_file') out.obj = p[1];
            else if (p[0] === 'material') out.material = p[1];
            continue;
        }
        if (mode === 'verts') {
            if (p.length >= 9) { out.refs.push(+p[0], +p[1], +p[2]); out.w.push(+p[3], +p[4], +p[5]); out.off.push(+p[6], +p[7], +p[8]); }
            else { out.refs.push(+p[0], +p[0], +p[0]); out.w.push(1, 0, 0); out.off.push(0, 0, 0); }
        } else if (mode === 'del') {
            for (let k = 0; k < p.length; k++) {
                if (p[k + 1] === '-') { out.del.push(+p[k], +p[k + 2]); k += 2; } else out.del.push(+p[k], +p[k]);
            }
        }
    }
    return out;
}

// ------------------------------------------------------------------ the pack
class Bin {
    constructor() { this.parts = []; this.at = 0; }
    add(arr) {
        const t = arr instanceof Float32Array ? 'f32' : arr instanceof Uint16Array ? 'u16' : arr instanceof Int16Array ? 'i16' : arr instanceof Uint8Array ? 'u8' : arr instanceof Uint32Array ? 'u32' : null;
        if (!t) throw new Error('unknown array type');
        const buf = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
        const ref = { t, o: this.at, n: arr.length };
        this.parts.push(buf); this.at += buf.length;
        const pad = (4 - (this.at & 3)) & 3;
        if (pad) { this.parts.push(Buffer.alloc(pad)); this.at += pad; }
        return ref;
    }
    buffer() { return Buffer.concat(this.parts); }
}
const uvQ = (uv) => { const o = new Uint16Array(uv.length); for (let i = 0; i < uv.length; i++) o[i] = Math.max(0, Math.min(65535, Math.round(uv[i] * 65535))); return o; };

export async function buildPeople({ WEB, known = new Map(), update = false, check = false, python }) {
    await MeshoptSimplifier.ready;
    const SRC = path.join(WEB, 'assets', 'src', 'people'), OUT = path.join(WEB, 'assets', 'people');
    fs.mkdirSync(SRC, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });
    const rel = (p) => path.relative(WEB, p).split(path.sep).join('/');
    const files = [];
    const note = (url, file) => {
        const buf = fs.readFileSync(file), h = sha256(buf), was = known.get(url);
        if (was && was !== h && !update) throw new Error(`${url}: SHA-256 ${h} differs from the manifest (${was}). Delete ${rel(file)} and run again, or pass --update.`);
        known.set(url, h);
        files.push({ url, sha256: h, bytes: buf.length });
    };
    const get = (url, name, big) => {
        const f = path.join(SRC, name);
        if (!(fs.existsSync(f) && fs.statSync(f).size > 0)) { if (check) throw new Error(`missing ${rel(f)} (run without --check)`); if (!fetchOne(url, f, big)) throw new Error(`${url}: not found`); }
        note(url, f);
        return f;
    };
    const text = (url, name) => fs.readFileSync(get(url, name), 'utf8');

    // ---- the base mesh, its groups, the skeleton
    const base = parseObj(text(`${MH}/3dobjs/base.obj`, 'base.obj'));
    const groups = JSON.parse(text(`${MPFB}/mesh_metadata/basemesh_vertex_groups.json`, 'basemesh_vertex_groups.json'));
    const rig = JSON.parse(text(`${MPFB}/rigs/standard/rig.game_engine.json`, 'rig.game_engine.json'));
    const weights = JSON.parse(text(`${MPFB}/rigs/standard/weights.game_engine.json`, 'weights.game_engine.json')).weights;
    const index = JSON.parse(text(`${MPFB}/targets/target.json`, 'target.json'));
    const nBase = base.v.length / 3, nBody = groups.body[0][1] + 1;
    const bin = new Bin();
    const meta = { version: 1, unit: 0.1, nBase, nBody, licence: 'CC0 1.0', fitted: {}, targets: {}, expr: {}, textures: {} };
    meta.base = bin.add(base.v);
    const body = renderMesh(base, base.faces.filter((f) => f.g === 'body'));
    meta.body = { map: bin.add(body.map), uv: bin.add(uvQ(body.uv)), idx: bin.add(body.idx) };
    meta.joints = {};
    for (const [k, v] of Object.entries(groups)) if (k.startsWith('joint-')) meta.joints[k.slice(6)] = v[0][0];
    // bones in parent-first order
    const names = [];
    const add = (n) => { if (names.includes(n)) return; const p = rig[n].parent; if (p) add(p); names.push(n); };
    Object.keys(rig).sort().forEach(add);
    const jn = (e) => (e.strategy === 'CUBE' ? e.cube_name.slice(6) : 'ground');
    meta.bones = names.map((n) => ({ name: n, parent: names.indexOf(rig[n].parent), head: jn(rig[n].head), tail: jn(rig[n].tail) }));
    // the four strongest bones of every vertex
    const inf = Array.from({ length: nBase }, () => []);
    for (const [bn, list] of Object.entries(weights)) { const b = names.indexOf(bn); for (const [v, w] of list) if (w > 0) inf[v].push([b, w]); }
    const wi = new Uint8Array(nBase * 4), ww = new Uint8Array(nBase * 4);
    for (let v = 0; v < nBase; v++) {
        const l = inf[v].sort((a, b) => b[1] - a[1]).slice(0, 4);
        const s = l.reduce((t, e) => t + e[1], 0) || 1;
        let left = 255;
        l.forEach((e, k) => { const q = k === l.length - 1 ? left : Math.round(e[1] / s * 255); wi[v * 4 + k] = e[0]; ww[v * 4 + k] = Math.max(0, Math.min(left, q)); left -= ww[v * 4 + k]; });
        if (l.length) ww[v * 4] += left;
    }
    meta.weights = { i: bin.add(wi), w: bin.add(ww) };

    // ---- targets (sparse, 16 bit)
    const want = [];      // [name, url path]
    for (const sex of ['female', 'male']) for (const a of AGES) {
        for (const m of MUSCLE) for (const w of WEIGHT) want.push([`universal-${sex}-${a}-${m}-${w}`, 'macrodetails']);
        for (const r of ['caucasian', 'asian', 'african']) want.push([`${r}-${sex}-${a}`, 'macrodetails']);
    }
    for (const a of AGES) for (const m of MUSCLE) for (const w of WEIGHT) for (const c of ['mincup', 'maxcup']) want.push([`female-${a}-${m}-${w}-${c}-averagefirmness`, 'breast']);
    for (const s of SECTIONS) for (const c of index[s].categories) for (const t of c.targets) if (!SKIP.test(t)) want.push([t, s]);
    for (const [s, cats] of Object.entries(SINGLE)) for (const c of index[s].categories) if (cats.includes(c.name)) for (const t of c.targets) if (!SKIP.test(t)) want.push([t, DIR[s] || s]);
    for (const e of EXPR) want.push([e, 'expression/units/caucasian']);
    const pairs = want.map(([n, dir]) => [`${MH}/targets/${dir}/${n}.target`, path.join(SRC, 'targets', dir, `${n}.target`)]);
    if (!check) fetchMany(pairs);
    let nT = 0, missing = [];
    want.forEach(([n, dir], k) => {
        const f = pairs[k][1];
        if (!(fs.existsSync(f) && fs.statSync(f).size > 20)) { missing.push(n); return; }
        note(pairs[k][0], f);
        const t = parseTarget(fs.readFileSync(f, 'utf8'));
        let mx = 1e-9;
        for (const x of t.d) mx = Math.max(mx, Math.abs(x));
        const d = new Int16Array(t.d.length);
        for (let i = 0; i < d.length; i++) d[i] = Math.round(t.d[i] / mx * 32767);
        (dir.startsWith('expression') ? meta.expr : meta.targets)[n] = { i: bin.add(Uint16Array.from(t.i)), d: bin.add(d), s: mx / 32767 };
        nT++;
    });
    if (missing.length) console.log(`people: ${missing.length} targets not found upstream: ${missing.slice(0, 12).join(', ')}${missing.length > 12 ? ' ...' : ''}`);
    // (round 29) children: the upstream child (about 11 years) and baby (1 year) bodies, each stored as ONE difference from the
    // young adult: the mean over both sexes and the three broad looks of the child (baby) shape, less the same mean of the young
    // adult shape. Two targets (not the 48 more of two more age rows; a child's body differs little by sex before its teens, and
    // the oldest band keeps most of the adult's sexed shape). The game lays the difference over an adult of the same weight and
    // muscle, as a share by age (humanroster.js KID_BANDS, humanpack.js macroTargets). About 0.3 MB.
    const RACES = ['caucasian', 'asian', 'african'], SEXES = ['female', 'male'], kidUrl = (r, sex, a) => `${MH}/targets/macrodetails/${r}-${sex}-${a}.target`, kidFile = (r, sex, a) => path.join(SRC, 'targets', 'macrodetails', `${r}-${sex}-${a}.target`);
    const kidPairs = [];
    for (const sex of SEXES) for (const a of ['child', 'baby']) for (const r of RACES) kidPairs.push([kidUrl(r, sex, a), kidFile(r, sex, a)]);
    if (!check) fetchMany(kidPairs);
    const dense = (file, o) => { const t = parseTarget(fs.readFileSync(file, 'utf8')); for (let j = 0; j < t.i.length; j++) for (let c = 0; c < 3; c++) o[t.i[j] * 3 + c] += t.d[j * 3 + c] / 6; return o; };
    for (const a of ['child', 'baby']) {
        if (!SEXES.every((sex) => RACES.every((r) => fs.existsSync(kidFile(r, sex, a)) && fs.statSync(kidFile(r, sex, a)).size > 20))) { console.log(`people: no ${a} targets: children are drawn without them`); continue; }
        const young = new Float32Array(nBase * 3), kid = new Float32Array(nBase * 3);
        for (const sex of SEXES) for (const r of RACES) { note(kidUrl(r, sex, a), kidFile(r, sex, a)); dense(kidFile(r, sex, a), kid); dense(kidFile(r, sex, 'young'), young); }
        const ii = [], dd = [];
        let mx = 1e-9;
        for (let v = 0; v < nBase; v++) {
            const dx = kid[v * 3] - young[v * 3], dy = kid[v * 3 + 1] - young[v * 3 + 1], dz = kid[v * 3 + 2] - young[v * 3 + 2];
            if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) < 1e-3) continue;
            ii.push(v); dd.push(dx, dy, dz); mx = Math.max(mx, Math.abs(dx), Math.abs(dy), Math.abs(dz));
        }
        const d = new Int16Array(dd.length);
        for (let i = 0; i < d.length; i++) d[i] = Math.round(dd[i] / mx * 32767);
        meta.targets[`kid-${a}`] = { i: bin.add(Uint16Array.from(ii)), d: bin.add(d), s: mx / 32767 };
        nT++;
    }

    // ---- the system assets pack
    const zip = get(PACK, 'makehuman_system_assets_cc0.zip', true);
    const X = path.join(SRC, 'pack');
    if (!fs.existsSync(path.join(X, 'clothes'))) {
        const r = spawnSync('python3', ['-I', '-c', 'import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', zip, X], { encoding: 'utf8' });
        if (r.status !== 0) throw new Error(`unzip failed: ${r.stderr}`);
    }
    const jobs = [];
    const tex = (name, src, size, q, alpha = false) => { const out = path.join(OUT, `people_${name}.webp`); jobs.push({ op: 'tex', in: src, out, size, q, alpha }); return `people_${name}.webp`; };
    // where a fitted mesh sits on the unmorphed base mesh (for simplifying it)
    const fit = (f) => {
        const n = f.refs.length / 3, p = new Float32Array(n * 3), b = base.v;
        const sc = ['x', 'y', 'z'].map((a, k) => { const s = f.scale[a]; return s ? Math.abs(b[s[0] * 3 + k] - b[s[1] * 3 + k]) / s[2] : 1; });
        for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
            p[i * 3 + k] = f.w[i * 3] * b[f.refs[i * 3] * 3 + k] + f.w[i * 3 + 1] * b[f.refs[i * 3 + 1] * 3 + k] + f.w[i * 3 + 2] * b[f.refs[i * 3 + 2] * 3 + k] + f.off[i * 3 + k] * sc[k];
        }
        return p;
    };
    const fitted = (name, dir, file, kind, opts = {}) => {
        const f = parseFitted(fs.readFileSync(path.join(X, dir, file), 'utf8'));
        const obj = parseObj(fs.readFileSync(path.join(X, dir, f.obj), 'utf8'));
        const m = renderMesh(obj, obj.faces);
        if (f.refs.length !== obj.v.length) throw new Error(`${name}: ${f.refs.length / 3} fitted vertices for ${obj.v.length / 3} in the mesh`);
        const e = {
            kind, nv: obj.v.length / 3, refs: bin.add(Uint16Array.from(f.refs)), w: bin.add(Float32Array.from(f.w)), off: bin.add(Float32Array.from(f.off)),
            scale: ['x', 'y', 'z'].map((a) => f.scale[a] || [0, 1, 1e9]), map: bin.add(m.map), uv: bin.add(uvQ(m.uv)), idx: bin.add(m.idx), del: f.del, tris: m.idx.length / 3,
        };
        if (opts.lod) {
            // a lighter set of triangles over the same vertices
            const P = fit(f), pos = new Float32Array(m.map.length * 3);
            for (let i = 0; i < m.map.length; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = P[m.map[i] * 3 + k];
            const target = Math.max(300, Math.round(m.idx.length / 3 * opts.lod));
            const [idx] = MeshoptSimplifier.simplify(new Uint32Array(m.idx), pos, 3, target * 3, 0.05, []);
            e.idx1 = bin.add(Uint16Array.from(idx)); e.tris1 = idx.length / 3;
        }
        if (opts.tex) e.tex = opts.tex;
        meta.fitted[name] = e;
        return e;
    };
    for (const p of ['male1591', 'female1605', 'proxy741']) fitted(p, `proxymeshes/${p}`, `${p}.proxy`, 'proxy');
    OUTFITS.forEach((o) => fitted(o, `clothes/${o}`, `${o}.mhclo`, 'outfit', { lod: o === 'male_casualsuit01' || o === 'male_elegantsuit01' ? 0.12 : 0.35, tex: tex(o, path.join(X, 'clothes', o, `${o}_diffuse.png`), 1024, 80) }));
    SHOES.forEach((o) => fitted(o, `clothes/${o}`, `${o}.mhclo`, 'shoes', { lod: 0.3, tex: tex(o, path.join(X, 'clothes', o, `${o}_diffuse.png`), 512, 80) }));
    fitted('fedora', 'clothes/fedora01', 'fedora01.mhclo', 'hat', { lod: 0.4, tex: tex('fedora', path.join(X, 'clothes', 'fedora01', 'fedora_diffuse.png'), 512, 80) });
    fitted('eyes', 'eyes/high-poly', 'high-poly.mhclo', 'eyes');
    fitted('eyes_low', 'eyes/low-poly', 'low-poly.mhclo', 'eyes');
    fitted('teeth', 'teeth/teeth_base', 'teeth_base.mhclo', 'teeth', { lod: 0.3, tex: tex('teeth', path.join(X, 'teeth', 'teeth_base', 'teeth.png'), 512, 82) });
    fitted('tongue', 'tongue/tongue01', 'tongue01.mhclo', 'tongue', { tex: tex('tongue', path.join(X, 'tongue', 'tongue01', 'tongue01_diffuse.png'), 256, 80) });
    BROWS.forEach((b) => fitted(b, `eyebrows/${b}`, `${b}.mhclo`, 'brows', { tex: tex(b, path.join(X, 'eyebrows', b, `${b}.png`), 256, 86, true) }));
    fitted('lashes', 'eyelashes/eyelashes01', 'eyelashes01.mhclo', 'lashes', { tex: tex('lashes', path.join(X, 'eyelashes', 'eyelashes01', 'eyelashes01.png'), 256, 86, true) });
    meta.textures.eyes = EYES.map((e) => tex(`eye_${e}`, path.join(X, 'eyes', 'materials', `${e}_eye.png`), 512, 88, true));      // (the clear outer layer of the eye is cut out by its alpha)
    meta.textures.skins = SKINS.map((s) => {
        const dir = fs.readdirSync(path.join(X, 'skins')).find((d) => fs.existsSync(path.join(X, 'skins', d, `${s}.png`)));
        if (!dir) throw new Error(`skin ${s} not in the pack`);
        return tex(`skin_${s.replace(/_diffuse/, '').replace(/skinned/, '')}`, path.join(X, 'skins', dir, `${s}.png`), 1024, 84);
    });
    meta.skinNames = SKINS.map((s) => s.replace(/_diffuse/, '').replace(/skinned/, ''));
    meta.outfits = OUTFITS; meta.shoes = SHOES; meta.brows = BROWS; meta.eyeNames = EYES;

    // ---- write
    if (!check) {
        const stale = jobs.filter((j) => !(fs.existsSync(j.out) && fs.statSync(j.out).size > 0));
        if (stale.length) python(stale);
        // the logo printed on some shirts goes (no logos in the game)
        const r = spawnSync('python3', ['-I', path.join(WEB, 'tools', 'people_logo.py'), OUT], { encoding: 'utf8' });
        if (r.status !== 0) throw new Error(`people_logo.py failed: ${r.stderr}`);
        fs.writeFileSync(path.join(OUT, 'people.bin'), bin.buffer());
        fs.writeFileSync(path.join(OUT, 'people.json'), JSON.stringify(meta));
    }
    const outs = ['people.json', 'people.bin', ...jobs.map((j) => path.basename(j.out))].map((n) => { const f = path.join(OUT, n), b = fs.readFileSync(f); return { file: rel(f), bytes: b.length, sha256: sha256(b) }; });
    fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ files: outs.map((o) => ({ name: path.basename(o.file), file: o.file, bytes: o.bytes })) }));
    const total = outs.reduce((s, o) => s + o.bytes, 0);
    console.log(`people: ${nT} targets, ${Object.keys(meta.fitted).length} fitted meshes, ${jobs.length} textures, ${(bin.at / 1048576).toFixed(1)} MB binary, ${(total / 1048576).toFixed(1)} MB in all`);
    return {
        id: 'people', type: 'people', use: 'people', licence: 'CC0 1.0', name: 'Human base mesh, shape targets, skeleton, clothes, skin (MakeHuman)', source: 'MakeHuman community',
        page: 'http://www.makehumancommunity.org', authors: ['MakeHuman team (Data Collection AB, Joel Palmius, Jonas Hauquier and others)'],
        note: 'Base mesh hm08 and targets from github.com/makehumancommunity/makehuman, skeleton and weights from github.com/makehumancommunity/mpfb2, clothes, proxies, eyes, teeth and skins from the "MakeHuman system assets" pack. All released as CC0 by the MakeHuman project.',
        files, outputs: outs,
    };
}
