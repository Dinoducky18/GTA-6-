// Round 31: the HD pack's collector ("hd" kind; the container is the packs branch's: web/tools/packs/).
// (integration) The hdlook collector below is the one used. When it finds nothing to put in (its HD originals or
// converted pictures are not in this checkout), the packs branch's fallback is used instead, so the pack still carries
// the older packs' data: Light/Mini the Round 24-30 Look pack's contents (look/index.json in the older format, look/a/,
// look/ao/: read by src/assets/lookpack.js through packs.js lookFromPacks), Full the older desktop HD texture pack's
// files (hdpack/). The two never go in together: the older look index has no 'format' field, hdlook.js skips it.
//
//   import { collect } from './hd.mjs'; await collect({ edition: 'full' | 'light' | 'mini', cap })
//   node web/tools/packs/hd.mjs [full|light|mini] [--cap N]      what it would put in, with sizes (nothing written but its cache)
//
// Returns [{ path, file }] or [{ path, bytes }], largest-value items first, whose sizes add up to no more than `cap`.
// Everything in it is a picture made from CC0 1.0 originals (Poly Haven, ambientCG) that the game already lists in
// web/tools/assets.config.mjs (TEXTURES, PANORAMA) and web/assets/MANIFEST-HD.json / MANIFEST-HDPACK.json (sources,
// authors, SHA-256): no padding, no duplicates of what the edition's own file carries.
//
// What goes in, by edition (the game's reader: web/src/assets/hdlook.js and, for Full, web/src/assets/hdpack.js):
//   full   hdpack/index.json + hdpack/tex/<id>_<col|nor|ar>.webp   every texture set the Full (HD) build leaves out of
//          the .exe (--hd-real 110: the most-seen 110 MB stay in as real 2048 px files), as 2048 px WebP pictures at the
//          lowest quality that keeps 44.5-46 dB (web/tools/hdpack_encode.mjs, the round-26 format the game already reads)
//          look/index.json + look/sky/<id>.webp                   the sky panorama at 4096 x 2048 (the build has 2048)
//          look/models/<id>.glb                                    (round 31) 43 Poly Haven furniture models drawn in place of the
//          box-built chairs, tables, sofas, beds, desks, shelves, stools, cabinets, TVs and stoves inside the buildings
//          (web/tools/assets_hd.config.mjs PACK_MODELS; node web/tools/fetch_assets.mjs --profile packmodels makes them)
//   light  look/index.json + look/tex/<id>_<col|nor|ar>.webp      the texture sets at twice the Light file's sizes (the
//          most-seen ones 2048 px with 1024 px normal maps, the others 1024 px), most-seen first; the sky at 2048 x 1024
//   mini   the same at the Light file's sizes (the Mini file carries no photographs at all: it paints its surfaces)
// The pictures for Light and Mini are made here from the HD originals (web/tools/fetch_hd_assets.mjs downloads them)
// with web/tools/convert_images.py, into web/assets/packs/hd/<edition>/ (not committed), and reused while their
// settings do not change.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { TEXTURES, PANORAMA } from '../assets.config.mjs';
import { PACK_MODELS } from '../assets_hd.config.mjs';

const TOOLS = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const WEB = path.dirname(TOOLS);
const ASSETS = path.join(WEB, 'assets'), SRC = path.join(ASSETS, 'src');
const require = createRequire(import.meta.url);
const core = require('../../../desktop/hdpack.js');
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
export const LOOK_FORMAT = 'sbs-hd-look', LOOK_VERSION = 1;
// the texture sets the Full (HD) build keeps as real files (web/build.mjs --hd --hd-ai --hd-real 110): the same choice
export const HD_REAL_MB = 110;
const RANK = { hero: 0, hero2: 1, std: 2, minor: 3, x: 4 };
// Light and Mini: [colour, normal map, occlusion + roughness] edge by class, and the WebP qualities
export const LOOK_SIZES = {
    light: { sets: { hero: [2048, 1024, 1024], hero2: [2048, 1024, 512], std: [1024, 1024, 512], minor: [1024, 512, 256], x: [1024, 512, 256] }, q: [80, 76, 70], pano: 2048 },
    mini: { sets: { hero: [1024, 512, 512], hero2: [1024, 512, 512], std: [512, 512, 256], minor: [512, 256, 128], x: [512, 256, 128] }, q: [74, 68, 62], pano: 0 },
};

function hdRealIds() {
    const f = path.join(ASSETS, 'hd', 'index.json');
    if (!fs.existsSync(f)) return new Set();
    const index = JSON.parse(fs.readFileSync(f, 'utf8'));
    const sizeOf = (t) => [['col', t.col], ['nor', t.nor], ['ar', t.ar >= 1024 ? t.ar : 0]].reduce((n, [k, res]) => {
        const p = path.join(ASSETS, 'hd', 'tex', `${t.id}_${k}.ktx2`);
        return n < 0 || !res ? n : fs.existsSync(p) ? n + fs.statSync(p).size : -1;
    }, 0);
    const ids = new Set();
    let used = 0;
    const order = index.textures.map((t, i) => ({ t, i, r: RANK[t.cls] ?? 5, b: sizeOf(t) })).filter((o) => o.b > 0).sort((a, b) => a.r - b.r || a.i - b.i);
    for (const o of order) if (used + o.b <= HD_REAL_MB * 1e6) { ids.add(o.t.id); used += o.b; }
    return ids;
}

// the HD originals of a set, as downloaded by fetch_hd_assets.mjs (its entry lists them)
function sourcesOf(t) {
    const ent = path.join(ASSETS, 'hd', 'entries', `texture_${t.id}.json`);
    if (!fs.existsSync(ent)) return null;
    const e = JSON.parse(fs.readFileSync(ent, 'utf8'));
    if (e.source === 'Poly Haven') {
        const local = (re) => { const u = (e.files || []).map((f) => f.url).filter((u2) => re.test(u2)).sort((a, b) => (/_2k|_4k/.test(b) ? 1 : 0) - (/_2k|_4k/.test(a) ? 1 : 0))[0]; const p = u && path.join(SRC, 'ph', path.basename(u)); return p && fs.existsSync(p) ? p : null; };
        const j = { col: local(/_diff(use)?_/), nor: local(/_nor_gl_/), arm: local(/_arm_/), ao: local(/_ao_/), rough: local(/_rough_/) };
        return j.col && j.nor ? { ...j, meta: e } : null;
    }
    for (const tag of ['4K', '2K']) {
        const dir = path.join(SRC, 'acg', `${t.id}_${tag}`);
        if (!fs.existsSync(dir)) continue;
        const files = fs.readdirSync(dir);
        const find = (tg) => { const f = files.find((n) => n.replace(/\.(jpg|png)$/i, '').endsWith(`_${tg}`)); return f ? path.join(dir, f) : null; };
        const j = { col: find('Color'), nor: find('NormalGL'), rough: find('Roughness'), ao: find('AmbientOcclusion') };
        if (j.col && j.nor) return { ...j, meta: e };
    }
    return null;
}
function python(jobs) {
    const jf = path.join(ASSETS, 'packs', `jobs_${process.pid}.json`);
    fs.mkdirSync(path.dirname(jf), { recursive: true });
    fs.writeFileSync(jf, JSON.stringify(jobs));
    const r = spawnSync('python3', ['-I', path.join(TOOLS, 'convert_images.py'), jf], { encoding: 'utf8', maxBuffer: 1 << 26 });
    fs.rmSync(jf, { force: true });
    if (r.status !== 0) throw new Error(`convert_images.py failed: ${r.stderr || r.error}`);
    const out = JSON.parse(r.stdout);
    out.forEach((o) => { if (o.error) throw new Error(o.error); });
    return out;
}

// Light and Mini: the pictures of every set (made once into the cache), then the index
async function lookFiles(edition, log) {
    const L = LOOK_SIZES[edition], dir = path.join(ASSETS, 'packs', 'hd', edition), tex = path.join(dir, 'tex');
    fs.mkdirSync(tex, { recursive: true });
    const metaFile = path.join(dir, 'sets.json');
    const old = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, 'utf8')) : {};
    const sets = [];
    for (const t of TEXTURES) {
        const [res, nres, ares] = L.sets[t.cls] || L.sets.std;
        const cfg = JSON.stringify([res, nres, ares, !!t.gray, ...L.q]);
        const outs = ['col', 'nor', 'ar'].map((k) => path.join(tex, `${t.id}_${k}.webp`));
        let m = old[t.id];
        if (!m || m.cfg !== cfg || !outs.every((f) => fs.existsSync(f))) {
            const s = sourcesOf(t);
            if (!s) { if (log) log(`  ${t.id}: no HD originals here (node web/tools/fetch_hd_assets.mjs --no-models): left out`); continue; }
            const [r] = python([{ op: 'set', out: path.join(tex, t.id), res, nres, ares, gray: !!t.gray, q: L.q[0], qn: L.q[1], qa: L.q[2], col: s.col, nor: s.nor, arm: s.arm || undefined, ao: s.ao || undefined, rough: s.rough || undefined }]);
            m = old[t.id] = { cfg, avg: r.avg, rough: r.rough };
        }
        sets.push({ id: t.id, use: t.use, cls: t.cls, res, nor: nres, ar: ares, tile: t.tile, gray: !!t.gray, avg: m.avg, rough: m.rough, files: outs });
    }
    fs.writeFileSync(metaFile, JSON.stringify(old));
    let pano = null;
    if (L.pano) {
        const src = fs.existsSync(path.join(SRC, 'ph')) ? fs.readdirSync(path.join(SRC, 'ph')).find((n) => n.startsWith(PANORAMA.id) && /\.(jpg|png)$/i.test(n)) : null;
        if (src) {
            const out = path.join(dir, 'sky', `${PANORAMA.id}.webp`), cfg = JSON.stringify([L.pano, L.q[0]]);
            fs.mkdirSync(path.dirname(out), { recursive: true });
            if (!fs.existsSync(out) || old.__pano !== cfg) { python([{ op: 'pano', in: path.join(SRC, 'ph', src), out, width: L.pano, q: L.q[0] }]); old.__pano = cfg; fs.writeFileSync(metaFile, JSON.stringify(old)); }
            pano = { id: PANORAMA.id, width: L.pano, file: out };
        } else if (log) log('  the sky\'s original is not here (node web/tools/fetch_assets.mjs): no sky in the pack');
    }
    return { sets, pano };
}

// The look index: what hdlook.js checks before it uses a file (each file's size and SHA-256)
function lookIndex(edition, sets, pano, extra = {}, models = []) {
    const files = [];
    for (const m of models) { const b = fs.readFileSync(m.file); files.push({ name: `${m.id}.glb`, bytes: b.length, sha256: sha256(b), from: m.file, model: true }); }
    for (const s of sets) for (const f of s.files) { const b = fs.readFileSync(f); files.push({ name: path.basename(f), bytes: b.length, sha256: sha256(b), from: f }); }
    if (pano) { const b = fs.readFileSync(pano.file); files.push({ name: path.basename(pano.file), bytes: b.length, sha256: sha256(b), from: pano.file, sky: true }); }
    const ix = {
        format: LOOK_FORMAT, version: LOOK_VERSION, edition,
        textures: sets.map(({ files: _f, ...s }) => s),
        panorama: pano ? { id: pano.id, width: pano.width } : null,
        files: files.map(({ from: _x, sky, model, ...f }) => ({ ...f, path: `${model ? 'models' : sky ? 'sky' : 'tex'}/${f.name}` })),
        ...(models.length ? { models: models.map((m) => ({ id: m.id, kinds: m.kinds, objects: m.objects })) } : {}),
        ...extra,
    };
    return { ix, files };
}

async function collectHdLook({ edition, cap, log = null }) {
    if (!['full', 'light', 'mini'].includes(edition)) throw new Error(`hd pack: no edition ${edition}`);
    const out = [];
    let used = 0;
    if (edition === 'full') {
        const srcIx = path.join(ASSETS, 'hd', 'pack', 'index.json');
        if (!fs.existsSync(srcIx)) { if (log) log('hd pack (full): web/assets/hd/pack/ is not here (node web/tools/fetch_hd_assets.mjs --no-models, then node web/tools/hdpack_encode.mjs): nothing to collect'); return out; }
        const webp = JSON.parse(fs.readFileSync(srcIx, 'utf8'));
        const real = hdRealIds();
        const fileOf = (id, k) => path.join(ASSETS, 'hd', 'pack', 'tex', `${id}_${k}.webp`);
        const byId = new Map(webp.sets.map((s) => [s.id, s]));
        // the sky first (small, seen everywhere), then the sets by class and their place in the list
        const look = await lookFiles('light', null).catch(() => ({ sets: [], pano: null }));
        let skyItems = [];
        if (look.pano) {
            const dir = path.join(ASSETS, 'packs', 'hd', 'full', 'sky'), f = path.join(dir, `${PANORAMA.id}.webp`);
            fs.mkdirSync(dir, { recursive: true });
            const src = fs.readdirSync(path.join(SRC, 'ph')).find((n) => n.startsWith(PANORAMA.id) && /\.(jpg|png)$/i.test(n));
            if (src && !fs.existsSync(f)) python([{ op: 'pano', in: path.join(SRC, 'ph', src), out: f, width: 4096, q: 82 }]);
            if (fs.existsSync(f)) skyItems = [{ path: `look/sky/${PANORAMA.id}.webp`, file: f }];
        }
        // (round 31) the furniture models (assets_hd.config.mjs PACK_MODELS, converted by fetch_assets.mjs --profile packmodels)
        const pm = path.join(ASSETS, 'packmodels', 'MANIFEST.json');
        const pmods = [];
        if (fs.existsSync(pm)) {
            const byM = new Map(JSON.parse(fs.readFileSync(pm, 'utf8')).assets.filter((a) => a.type === 'model').map((a) => [a.id, a]));
            for (const m of PACK_MODELS) { const a = byM.get(m.id), f = a && path.join(WEB, a.outputs[0].file); if (f && fs.existsSync(f)) pmods.push({ id: m.id, kinds: m.kinds, objects: a.objects.map((o) => ({ name: o.name, size: o.size, cut: !!o.cut })), file: f }); }
        } else if (log) log('hd pack (full): web/assets/packmodels/ is not here (node web/tools/fetch_assets.mjs --profile packmodels): no furniture');
        const pano = skyItems.length ? { id: PANORAMA.id, width: 4096, file: skyItems[0].file } : null;
        if (pano || pmods.length) {
            const ib = Buffer.from(JSON.stringify(lookIndex('full', [], pano, {}, pmods).ix));
            skyItems = [{ path: 'look/index.json', bytes: ib }, ...skyItems, ...pmods.map((m) => ({ path: `look/models/${m.id}.glb`, file: m.file }))];
        }
        const order = TEXTURES.map((t, i) => ({ t, i })).filter(({ t }) => !real.has(t.id) && byId.has(t.id)).sort((a, b) => (RANK[a.t.cls] ?? 5) - (RANK[b.t.cls] ?? 5) || a.i - b.i);
        const sets = [], files = [];
        let bytes = skyItems.reduce((n, it) => n + (it.bytes ? it.bytes.length : fs.statSync(it.file).size), 0);
        const HEADER_ROOM = 64 * 1024;      // (the index itself: about 25 KB for 85 sets)
        for (const { t } of order) {
            const w = byId.get(t.id), e = { id: t.id, use: t.use, cls: t.cls, col: w.col, nor: w.nor, ar: w.ar, enc: 'webp' };
            const fl = ['col', 'nor', 'ar'].filter((k) => e[k]).map((k) => ({ k, from: fileOf(t.id, k) }));
            if (!fl.every((f) => fs.existsSync(f.from))) continue;
            const b = fl.reduce((n, f) => n + fs.statSync(f.from).size, 0);
            if (bytes + b + HEADER_ROOM > cap) continue;
            bytes += b; sets.push(e);
            for (const f of fl) { const buf = fs.readFileSync(f.from); files.push({ path: `tex/${t.id}_${f.k}.webp`, bytes: buf.length, sha256: sha256(buf), from: f.from }); }
        }
        if (!sets.length) return skyItems;
        // (integration) the world expanse's map data (the new land round each city, web/tools/expanse.config.mjs), as the older
        // .sbshdpack carried it: listed in hdpack/index.json, so assets/hdpack.js readExpanse finds it in this pack too
        let xpItem = null;
        try {
            const { EXPANSE } = await import(pathToFileURL(path.join(WEB, 'tools', 'expanse.config.mjs')).href);
            const xb = Buffer.from(JSON.stringify(EXPANSE));
            if (bytes + xb.length + HEADER_ROOM <= cap) { files.push({ path: 'map/expanse.json', bytes: xb.length, sha256: sha256(xb), buf: xb }); bytes += xb.length; xpItem = { path: 'hdpack/map/expanse.json', bytes: xb }; }
        } catch (e) { if (log) log(`hd pack (full): no map data (${e.message})`); }
        files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
        const sorted = sets.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
        const index = { sets: sorted.length, bytes: files.reduce((n, f) => n + f.bytes, 0), textures: sorted, files: files.map(({ path: p, bytes: b, sha256: h }) => ({ path: p, bytes: b, sha256: h })) };
        const indexHash = sha256(Buffer.from(JSON.stringify(index), 'utf8'));
        const header = { format: core.FORMAT, version: 2, id: indexHash.slice(0, 16), indexHash, index };
        core.checkHeader(header);
        out.push(...skyItems);
        out.push({ path: 'hdpack/index.json', bytes: Buffer.from(JSON.stringify(header)) });
        // (the files in value order: the most-seen sets first)
        const rankOf = new Map(order.map(({ t }, i) => [t.id, i]));
        const tex = files.filter((f) => f.from);
        tex.sort((a, b) => rankOf.get(a.path.slice(4).replace(/_(col|nor|ar)\.webp$/, '')) - rankOf.get(b.path.slice(4).replace(/_(col|nor|ar)\.webp$/, '')));
        if (xpItem) out.push(xpItem);
        for (const f of tex) out.push({ path: `hdpack/${f.path}`, file: f.from });
    } else {
        const { sets, pano } = await lookFiles(edition, log);
        // value order: the most-seen classes first, then the list's order; a set that does not fit is passed over
        const order = sets.map((s, i) => ({ s, i })).sort((a, b) => (RANK[a.s.cls] ?? 5) - (RANK[b.s.cls] ?? 5) || a.i - b.i).map((o) => o.s);
        const keep = [];
        let bytes = pano ? fs.statSync(pano.file).size : 0;
        const HEADER_ROOM = 32 * 1024;
        for (const s of order) { const b = s.files.reduce((n, f) => n + fs.statSync(f).size, 0); if (bytes + b + HEADER_ROOM > cap) continue; bytes += b; keep.push(s); }
        // (the index itself counts: the last-chosen sets give way until everything fits)
        let ib;
        for (;;) {
            ib = Buffer.from(JSON.stringify(lookIndex(edition, keep, pano).ix));
            const total = ib.length + (pano ? fs.statSync(pano.file).size : 0) + keep.reduce((n, s) => n + s.files.reduce((m, f) => m + fs.statSync(f).size, 0), 0);
            if (total <= cap || !keep.length) break;
            keep.pop();
        }
        out.push({ path: 'look/index.json', bytes: ib });
        if (pano) out.push({ path: `look/sky/${path.basename(pano.file)}`, file: pano.file });
        for (const s of keep) for (const f of s.files) out.push({ path: `look/tex/${path.basename(f)}`, file: f });
    }
    used = out.reduce((n, it) => n + (it.bytes ? it.bytes.length : fs.statSync(it.file).size), 0);
    if (used > cap) throw new Error(`hd pack (${edition}): ${used} bytes, over the cap ${cap}`);
    return out;
}

// ---- (integration) the packs branch's fallback: the older packs' contents when the hdlook data is not here
async function olderLookItems(cap) {
    const { planLookPack } = await import('../lookpack.mjs');
    let plan;
    try { plan = planLookPack({ cap: cap - 300000 }); } catch (e) {
        // (no converted textures here: only the cars' baked shading, which is in git)
        const dir = path.join(WEB, 'models', 'cars', 'ao');
        if (!fs.existsSync(dir)) { console.log(`  hd: ${e.message}`); return []; }
        console.log(`  hd: the textures are not here (${e.message.split(':')[0]}): the cars' baked shading only`);
        const cars = fs.readdirSync(dir).filter((n) => /^[A-Za-z0-9_-]{1,80}\.ao$/.test(n)).sort();
        const ix = { sets: [], atlases: [], models: [], detail: null, cars: cars.map((n) => n.slice(0, -3)) };
        return [{ path: 'look/index.json', bytes: Buffer.from(JSON.stringify(ix)) }, ...cars.map((n) => ({ path: `look/ao/${n}`, file: path.join(dir, n) }))];
    }
    const { sets = [], atlases = [], models = [], detail = null, cars = [] } = plan.index;
    const ix = { sets, atlases, models, detail, cars };
    return [{ path: 'look/index.json', bytes: Buffer.from(JSON.stringify(ix)) }, ...plan.list.map((x) => ({ path: `look/${x.path}`, file: x.from }))];
}
async function olderHdItems() {
    const src = path.join(WEB, 'dist', 'SBS-HD-Texture-Pack.sbshdpack');
    if (!fs.existsSync(src)) { console.log('  hd: web/dist/SBS-HD-Texture-Pack.sbshdpack is not here (node web/build.mjs --hd --hd-ai --hd-real 110 --hd-pack-file): nothing to add'); return []; }
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sbs-hdpack-'));
    const dir = path.join(tmp, 'p');
    const r = await core.installPack(src, dir, null);
    if (!r.ok) { console.log(`  hd: the older HD pack did not pass its checks: ${r.error}`); return []; }
    const items = [];
    const walk = (d, rel) => { for (const n of fs.readdirSync(d).sort()) { const a = path.join(d, n); if (fs.statSync(a).isDirectory()) walk(a, `${rel}${n}/`); else if (n !== 'installed.json') items.push({ path: `hdpack/${rel}${n}`, file: a }); } };
    walk(dir, '');
    return items;
}

async function collectLook({ edition, cap, log = null }) {
    const out = await collectHdLook({ edition, cap, log });
    // (an index alone, with no picture or model listed in it, is nothing to ship: the older packs' contents go in instead)
    if (out.some((it) => !/(^|\/)index\.json$/.test(it.path))) return out;
    return edition === 'full' ? olderHdItems() : olderLookItems(cap);
}

// (integration) Mini's motion capture (anim/cmu/..., content_anim.mjs) has no room in the Mini content pack, so it goes
// here, first, and the pictures fill what is left. mocappack.js reads anim/cmu/ from 'content' and then 'hd'.
export const MINI_ANIM_ROOM = 2_200_000;
export async function collect({ edition, cap, log = null }) {
    if (edition !== 'mini') return collectLook({ edition, cap, log });
    cap = cap || 8_000_000;
    const anim = await (await import('./content_anim.mjs')).collect({ edition: 'mini', cap: MINI_ANIM_ROOM });
    const size = (it) => (it.bytes ? it.bytes.length : fs.statSync(it.file).size);
    const animBytes = anim.reduce((n, it) => n + size(it), 0);
    const look = await collectLook({ edition, cap: cap - animBytes - 64 * 1024, log });
    return [...look, ...anim];
}

// ---- by hand: what would go in
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv[2] !== 'credits') {
    const edition = process.argv[2] || 'full';
    const ci = process.argv.indexOf('--cap');
    const cap = ci > 0 ? Number(process.argv[ci + 1]) : edition === 'full' ? 395000000 : edition === 'light' ? 23000000 : 8000000;
    const items = await collect({ edition, cap, log: (s) => console.log(s) });
    const size = (it) => (it.bytes ? it.bytes.length : fs.statSync(it.file).size);
    const total = items.reduce((n, it) => n + size(it), 0);
    const sets = new Set(items.map((it) => /tex\/(.+)_(col|nor|ar)\.webp$/.exec(it.path)).filter(Boolean).map((m) => m[1]));
    const nm = items.filter((it) => /^look\/models\//.test(it.path));
    const mb = nm.reduce((n, it) => n + size(it), 0);
    console.log(`hd pack (${edition}): ${items.length} files, ${sets.size} texture sets${items.some((it) => /sky\//.test(it.path)) ? ', the sky' : ''}${nm.length ? `, ${nm.length} furniture models (${(mb / 1e6).toFixed(1)} MB)` : ''}, ${total} bytes (${(total / 1e6).toFixed(1)} MB of ${(cap / 1e6).toFixed(1)} MB)`);
}

// ---- the credits of every picture the pack can hold (docs/credits/HD-PACK.md, committed): node web/tools/packs/hd.mjs credits
export function credits() {
    const rows = [];
    const hd = JSON.parse(fs.readFileSync(path.join(ASSETS, 'MANIFEST-HD.json'), 'utf8'));
    const byId = new Map((hd.assets || []).filter((a) => a.type === 'texture').map((a) => [a.id, a]));
    for (const t of TEXTURES) { const a = byId.get(t.id); if (a) rows.push([t.id, a.name || t.id, a.source, a.page, (a.authors || []).join(', '), a.licence || 'CC0 1.0']); }
    const pmf = path.join(ASSETS, 'packmodels', 'MANIFEST.json');
    if (fs.existsSync(pmf)) for (const a of JSON.parse(fs.readFileSync(pmf, 'utf8')).assets.filter((x) => x.type === 'model')) rows.push([a.id, `${a.name} (model)`, a.source, a.page, (a.authors || []).join(', '), a.licence || 'CC0 1.0']);
    const full = JSON.parse(fs.readFileSync(path.join(ASSETS, 'MANIFEST.json'), 'utf8'));
    const p = (full.assets || []).find((a) => a.type === 'panorama' && a.id === PANORAMA.id);
    if (p) rows.push([p.id, p.name, p.source, p.page, (p.authors || []).join(', '), p.licence || 'CC0 1.0']);
    const md = ['# HD pack: credits', '', 'Every picture in the HD pack (all editions, web/tools/packs/hd.mjs) is made from these originals. All are CC0 1.0 (public domain): no credit is required, it is given here anyway. Sources and SHA-256 of each download: web/assets/MANIFEST-HD.json, web/assets/MANIFEST-HDPACK.json, web/assets/MANIFEST.json.', '',
        '| # | Id | Name | Source | Page | Author(s) | Licence |', '|---|----|------|--------|------|-----------|---------|',
        ...rows.map((r, i) => `| ${i + 1} | ${r[0]} | ${r[1]} | ${r[2]} | ${r[3]} | ${r[4]} | ${r[5]} |`), ''];
    const out = path.join(WEB, '..', 'docs', 'credits', 'HD-PACK.md');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, md.join('\n'));
    return { file: out, rows: rows.length };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv[2] === 'credits') console.log(credits());
