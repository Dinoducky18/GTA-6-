// SBS - Sandbox Simulator: the Look pack for the Light and Mini editions (round 24), ONE file of at most 22,000,000 bytes
// that can be e-mailed beside the game's file. The game reads it in src/assets/lookpack.js; the format and every check
// are in src/assets/lookpack_format.js (this tool uses the same code, so a pack is never checked two different ways).
//
//   node web/build.mjs --look-pack [path]                  the same as `node web/tools/lookpack.mjs build [path]`
//   node web/tools/lookpack.mjs build [path] [--only a,b] [--skip a,b] [--cap bytes]
//                                                          write the pack (default web/dist/SBS-Look-Pack.sbslook)
//   node web/tools/lookpack.mjs info   <pack>              what is in it
//   node web/tools/lookpack.mjs verify <pack>              every check the game makes, every file against its SHA-256
//
// Needs the converted assets of three profiles (node web/tools/fetch_assets.mjs --profile small, --profile look and
// --profile lookstd; see web/tools/assets.config.mjs) and the cars' baked shading (web/models/cars/ao/, in git).
//
// What goes in, in this order, while it fits (the parts measured to improve the picture most per byte come first;
// the round's report, REPORT-sbs-r24-lookpack.md, has the measurements):
//   base     Mini: the colour maps of Light's 45 texture sets and its cut-out sheets (leaves, grass blades)
//   trees    Mini: Light's 46 props and trees (Light has them; with base and trees, Mini looks like Light at the same quality)
//   xsets    both: the 40 extra surfaces of the Full edition (worn and broken tar, kerbs, old slabs, weathered
//            plaster, coral stone, wet sand...) at Light's sizes, with their normal and roughness maps
//   detail   both: the detail masks (grime, leaks, cracks near the camera)
//   cars     both: the baked shading of the 160 generated car bodies (wheel arches, panel gaps, under the bumpers)
//   xprops   both: the 36 extra props of the Full edition (benches, lamps, barriers, a coffee cart, planters...)
//   sharper  Light: the standard-size versions of the pictures that Light would really draw larger: the main roads,
//            pavements and brick at 2048 px at Ultra; the little-seen and the extra surfaces at 512 px from Medium; their
//            normal and roughness maps where Light's are smaller than what is drawn. The game never lets them make one of
//            Light's texture arrays bigger (a first version did: +700 MB of graphics memory at Ultra), so a sharper
//            picture of a surface Light already draws at full size would be carried for nothing and is left out.
// Left out: normal and roughness maps at Light's sizes (Mini draws without them; Light has them), the sky picture
// (Mini does not draw it at its quality; Light has it), the people pack (11.6 MB; Light leaves it out to stay fast),
// the standard-size props and cut-out sheets (more triangles and memory for little gain), Miami's map data (the Mini
// map is not Miami: world/plan.js never loads it in Mini).
//
// The output is the same for the same input files: entries and files in a fixed order, no dates.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { LOOK, CONTENT_CITIES, headerLength, checkHeader, checkContent } from '../src/assets/lookpack_format.js';
import { TEXTURES } from './assets.config.mjs';
import { usefulSharper } from '../src/assets/lookpack.js';
// the sizes each texture tier asks for (src/assets/textures.js TEXTURE_TIERS; web/test/lookpack.test.mjs checks they match)
export const TIER_SIZES = [{ col: 256, hero: 512, nor: 0, ar: 0 }, { col: 512, hero: 512, nor: 256, ar: 256 }, { col: 512, hero: 1024, nor: 512, ar: 256 }, { col: 1024, hero: 2048, nor: 1024, ar: 512 }];
const CLS = new Map(TEXTURES.map((t) => [t.id, t.cls]));

const TOOLS = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.dirname(TOOLS);
export const LOOK_DEFAULT = path.join(WEB, 'dist', LOOK.FILE);
export const PARTS = ['base', 'trees', 'xsets', 'detail', 'cars', 'xprops', 'sharper'];
const RANK = { hero: 0, hero2: 1, std: 2, minor: 3, x: 4 };
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
const readIndex = (p) => {
    const f = path.join(WEB, 'assets', p, 'index.json');
    if (!fs.existsSync(f)) throw new Error(`web/assets/${p}/index.json is missing: run node web/tools/fetch_assets.mjs --profile ${p}`);
    return JSON.parse(fs.readFileSync(f, 'utf8'));
};
const fileIn = (ix, name) => { const f = ix.files.find((x) => x.name === name); return f ? path.join(WEB, f.file) : null; };

// Plans the pack: { index (without bytes/files' hashes), list: [{ path, from }], dropped: [why] }.
export function planLookPack({ parts = PARTS, cap = LOOK.CAP } = {}) {
    const small = readIndex('small'), look = readIndex('look'), std = readIndex('lookstd');
    const want = new Set(parts);
    const lightSets = new Set(small.textures.map((t) => t.id));
    const stdOf = new Map(std.textures.map((t) => [t.id, t]));
    const items = [];               // { part, path, from, bytes, set?, map?, kind }
    const add = (part, p, from, extra = {}) => { if (from && fs.existsSync(from)) items.push({ part, path: p, from, bytes: fs.statSync(from).size, ...extra }); };
    // base: Light's sets' colour maps, sheets and (not lazy) props
    for (const t of small.textures) add('base', `a/${t.id}_col.webp`, fileIn(small, `${t.id}_col.webp`), { set: t.id, map: 'col', ver: 'small' });
    for (const a of small.atlases) add('base', `a/${a.id}.webp`, fileIn(small, `${a.id}.webp`), { kind: 'atlas', id: a.id });
    for (const m of small.models) add('trees', `a/${m.id}.glb`, fileIn(small, `${m.id}.glb`), { kind: 'model', id: m.id });
    // xsets: the extra sets at Light's sizes, all three maps
    for (const t of look.textures) if (!lightSets.has(t.id)) for (const k of ['col', 'nor', 'ar']) add('xsets', `a/${t.id}_${k}.webp`, fileIn(look, `${t.id}_${k}.webp`), { set: t.id, map: k, ver: 'small' });
    if (look.detail) add('detail', `a/${look.detail.id}.webp`, fileIn(look, `${look.detail.id}.webp`), { kind: 'detail' });
    const aoDir = path.join(WEB, 'models', 'cars', 'ao');
    for (const f of fs.existsSync(aoDir) ? fs.readdirSync(aoDir).filter((n) => n.endsWith('.ao')).sort() : []) add('cars', `ao/${f}`, path.join(aoDir, f), { kind: 'car', id: f.slice(0, -3) });
    for (const m of look.models) if (m.lazy && !small.models.some((x) => x.id === m.id)) add('xprops', `a/${m.id}.glb`, fileIn(look, `${m.id}.glb`), { kind: 'model', id: m.id });
    // sharper: by class, then by the config's order (most seen first); colour maps first, then normal + roughness
    const order = look.textures.map((t, i) => ({ t, i, r: RANK[CLS.get(t.id)] ?? 5 })).sort((a, b) => a.r - b.r || a.i - b.i).map((o) => o.t);
    for (const k of ['col', 'nor', 'ar']) for (const t of order) {
        const s = stdOf.get(t.id);
        if (s) add('sharper', `a/${t.id}_${k}.webp`, fileIn(std, `${t.id}_${k}.webp`), { set: t.id, map: k, ver: 'std' });
    }
    // only the sharper pictures Light would really draw larger (at any quality, by the game's own rules: they never make
    // one of its texture arrays bigger, but at Ultra the most-seen surfaces' array): the others would be carried for nothing
    {
        const probe = { files: items.filter((x) => x.part === 'sharper').map((x) => ({ path: x.path })), sets: order.map((t) => {
            const b = [...small.textures, ...look.textures].find((x) => x.id === t.id), s2 = stdOf.get(t.id);
            return { id: t.id, use: b.use, small: { res: b.res, nor: b.nor, ar: b.ar }, std: s2 ? { res: s2.res, nor: s2.nor, ar: s2.ar } : null, maps: s2 ? { col: 'std', nor: 'std', ar: 'std' } : { col: 'small', nor: 'small', ar: 'small' }, tile: b.tile, gray: !!b.gray, avg: b.avg, rough: b.rough };
        }), atlases: [], models: [], detail: null, cars: [] };
        const useful = usefulSharper(small, probe, TIER_SIZES);
        for (let i = items.length - 1; i >= 0; i--) if (items[i].part === 'sharper' && !useful.has(items[i].path)) items.splice(i, 1);
    }
    // choose, part by part in PARTS order, while the file stays under the cap (the header is reckoned generously)
    const HEADER = 260000;
    const chosen = new Map(), dropped = [];
    let total = 12 + HEADER;
    for (const part of PARTS) {
        if (!want.has(part)) continue;
        for (const it of items.filter((x) => x.part === part)) {
            const prev = chosen.get(it.path);          // (a sharper colour map takes the place of the base or xsets one)
            const grow = it.bytes - (prev ? prev.bytes : 0);
            if (prev && it.map && prev.map === it.map && prev.ver === 'std') continue;
            if (total + grow > cap) { dropped.push(`${part} ${it.path} (${it.bytes} bytes): does not fit`); continue; }
            // a sharper normal or roughness map only for a set whose colour map is in (Light needs all three of an added set)
            chosen.set(it.path, it); total += grow;
        }
    }
    // the index
    const all = new Map([...small.textures, ...look.textures].map((t) => [t.id, t]));
    const sets = [];
    for (const t of order) {
        const maps = {};
        for (const k of ['col', 'nor', 'ar']) { const c = chosen.get(`a/${t.id}_${k}.webp`); maps[k] = c ? c.ver : null; }
        if (!maps.col) { for (const k of ['nor', 'ar']) if (maps[k]) { chosen.delete(`a/${t.id}_${k}.webp`); maps[k] = null; } continue; }
        const b = all.get(t.id), s = stdOf.get(t.id);
        sets.push({ id: t.id, use: b.use, cls: CLS.get(t.id) || 'std', tile: b.tile, gray: !!b.gray, avg: b.avg, rough: b.rough,
            small: { res: b.res, nor: b.nor, ar: b.ar }, std: s ? { res: s.res, nor: s.nor, ar: s.ar } : null, maps });
    }
    sets.sort((a, b) => (a.id < b.id ? -1 : 1));
    const has = (p) => chosen.has(p);
    const atlases = small.atlases.filter((a) => has(`a/${a.id}.webp`)).map((a) => ({ use: a.use, id: a.id, res: a.res }));
    const models = look.models.filter((m) => has(`a/${m.id}.glb`));
    const detail = look.detail && has(`a/${look.detail.id}.webp`) ? look.detail : null;
    const cars = [...chosen.values()].filter((c) => c.kind === 'car').map((c) => c.id).sort();
    const list = [...chosen.values()].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    return { index: { sets, atlases, models, detail, cars }, list, dropped, items };
}

export function writeLookPack(outFile, opts = {}) {
    const plan = planLookPack(opts);
    const files = plan.list.map((it) => { const b = fs.readFileSync(it.from); checkContent(it.path, b); return { path: it.path, bytes: b.length, sha256: sha256(b), from: it.from, part: it.part }; });
    const bytes = files.reduce((n, f) => n + f.bytes, 0);
    const index = { bytes, files: files.map(({ path: p, bytes: b, sha256: h }) => ({ path: p, bytes: b, sha256: h })), ...plan.index };
    const indexHash = sha256(Buffer.from(JSON.stringify(index), 'utf8'));
    const header = { format: LOOK.FORMAT, version: LOOK.VERSION, kind: 'look', id: indexHash.slice(0, 16), indexHash, index };
    checkHeader(header, indexHash);                  // (the writer may not make what the reader refuses)
    const hbuf = Buffer.from(JSON.stringify(header), 'utf8');
    const size = 12 + hbuf.length + bytes;
    const cap = opts.cap || LOOK.CAP;
    if (size > cap) throw new Error(`the pack would be ${size} bytes, over the cap of ${cap}`);
    const head = Buffer.alloc(12);
    head.write(LOOK.MAGIC, 0, 'latin1');
    head.writeUInt32LE(hbuf.length, 8);
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    const tmp = `${outFile}.part`;
    const fd = fs.openSync(tmp, 'w');
    try {
        fs.writeSync(fd, head); fs.writeSync(fd, hbuf);
        for (const f of files) { const b = fs.readFileSync(f.from); if (b.length !== f.bytes) throw new Error(`${f.from} changed while the pack was written`); fs.writeSync(fd, b); }
    } finally { fs.closeSync(fd); }
    fs.renameSync(tmp, outFile);
    const byPart = {};
    for (const f of files) byPart[f.part] = (byPart[f.part] || 0) + f.bytes;
    return { id: header.id, size, files: files.length, sets: index.sets.length, bytes, header: hbuf.length, byPart, dropped: plan.dropped };
}


// ---- the Content pack (round 24, second part): the other five cities' map data and the people pack, for Light and Mini.
//   cities   web/models/cities/<id>.bin.gz (OpenStreetMap, ODbL; what Full embeds as nh-city-<id>)
//   people   web/assets/people/ (from fetch_assets.mjs --profile standard) and web/models/people/*.webp|glb (what Full embeds as nh-people),
//            and (round 25) People HD's 1024 px part from web/assets/peoplehd/ (web/tools/people_hd.py)
// Left out: the neural voices (web/assets/voices, about 40 MB: they do not fit in 22 MB and are read beside the page,
// not from it); Miami's map data (Light has it; Mini never loads it: its map is a 1 km island, world/plan.js).
export const CONTENT_DEFAULT = path.join(WEB, 'dist', LOOK.CONTENT_FILE);
export const CONTENT_PARTS = ['cities', 'people'];
export function planContentPack({ parts = CONTENT_PARTS, cap = LOOK.CAP, gzipBin = false } = {}) {
    const items = [], want = new Set(parts), cities = [], people = [];
    if (want.has('cities')) for (const id of CONTENT_CITIES) {
        const f = path.join(WEB, 'models', 'cities', `${id}.bin.gz`);
        if (fs.existsSync(f)) { items.push({ part: 'cities', path: `city/${id}.bin.gz`, from: f, bytes: fs.statSync(f).size }); cities.push(id); }
    }
    if (want.has('people')) {
        const ix = path.join(WEB, 'assets', 'people', 'index.json');
        if (!fs.existsSync(ix)) throw new Error('web/assets/people/index.json is missing: run node web/tools/fetch_assets.mjs --profile standard');
        const list = JSON.parse(fs.readFileSync(ix, 'utf8')).files.map((f) => ({ name: f.name, from: path.join(WEB, f.file) }));
        const md = path.join(WEB, 'models', 'people');
        for (const n of fs.existsSync(md) ? fs.readdirSync(md).filter((x) => /\.(webp|glb)$/.test(x)).sort() : []) list.push({ name: n, from: path.join(md, n) });
        // (round 25) People HD's 1024 px part, as the Full edition has it: the skin's fine detail and the fabrics, the brows
        // and lashes at 512 px (web/tools/people_hd.py, web/assets/peoplehd/); read by src/game/peoplehd.js like Full's
        const hx = path.join(WEB, 'assets', 'peoplehd', 'index.json');
        if (fs.existsSync(hx) && !process.argv.includes('--no-people-hd')) {
            const h = JSON.parse(fs.readFileSync(hx, 'utf8'));
            for (const n of [h.detail[String(h.small)], h.fabric[String(h.small)], ...(h.brows || []), h.lashes]) if (n && fs.existsSync(path.join(WEB, 'assets', 'peoplehd', n))) list.push({ name: n, from: path.join(WEB, 'assets', 'peoplehd', n) });
        }
        // (round 26, the one pack) the meshes (people.bin, 10.5 MB of numbers) gzipped: 6.7 MB; the game unpacks them at the start
        if (gzipBin) for (const f of list) if (f.name === 'people.bin') {
            const out = path.join(WEB, 'dist', '.packtmp', 'people.bin.gz');
            fs.mkdirSync(path.dirname(out), { recursive: true });
            fs.writeFileSync(out, zlib.gzipSync(fs.readFileSync(f.from), { level: 9, mtime: 0 }));
            f.name = 'people.bin.gz'; f.from = out;
        }
        for (const f of list) { items.push({ part: 'people', path: `people/${f.name}`, from: f.from, bytes: fs.statSync(f.from).size }); people.push(f.name); }
    }
    const total = 12 + 20000 + items.reduce((n, x) => n + x.bytes, 0);
    if (total > cap) throw new Error(`the Content pack would be about ${total} bytes, over the cap of ${cap}: leave a part out (--only cities)`);
    items.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    return { index: { cities, people: people.sort() }, list: items };
}
function writePack(outFile, kind, plan, cap) {
    const files = plan.list.map((it) => { const b = fs.readFileSync(it.from); checkContent(it.path, b); return { path: it.path, bytes: b.length, sha256: sha256(b), from: it.from, part: it.part }; });
    const bytes = files.reduce((n, f) => n + f.bytes, 0);
    const index = { bytes, files: files.map(({ path: p, bytes: b, sha256: h }) => ({ path: p, bytes: b, sha256: h })), ...plan.index };
    const indexHash = sha256(Buffer.from(JSON.stringify(index), 'utf8'));
    const header = { format: LOOK.FORMAT, version: LOOK.VERSION, kind, id: indexHash.slice(0, 16), indexHash, index };
    checkHeader(header, indexHash);
    const hbuf = Buffer.from(JSON.stringify(header), 'utf8');
    const size = 12 + hbuf.length + bytes;
    if (size > cap) throw new Error(`the pack would be ${size} bytes, over the cap of ${cap}`);
    const head = Buffer.alloc(12);
    head.write(LOOK.MAGIC, 0, 'latin1');
    head.writeUInt32LE(hbuf.length, 8);
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    const tmp = `${outFile}.part`;
    const fd = fs.openSync(tmp, 'w');
    try {
        fs.writeSync(fd, head); fs.writeSync(fd, hbuf);
        for (const f of files) { const b = fs.readFileSync(f.from); if (b.length !== f.bytes) throw new Error(`${f.from} changed while the pack was written`); fs.writeSync(fd, b); }
    } finally { fs.closeSync(fd); }
    fs.renameSync(tmp, outFile);
    const byPart = {};
    for (const f of files) byPart[f.part] = (byPart[f.part] || 0) + f.bytes;
    return { id: header.id, size, files: files.length, bytes, header: hbuf.length, byPart };
}
export function writeContentPack(outFile, opts = {}) {
    const cap = opts.cap || LOOK.CAP;
    const r = writePack(outFile, 'content', planContentPack({ ...opts, cap }), cap);
    return { ...r, cities: planContentPack({ ...opts, cap }).index.cities };
}

// Reads and checks a pack file the way the game does (either kind). Returns { header, index }.
export function verifyLookPack(file) {
    const buf = new Uint8Array(fs.readFileSync(file));
    const n = headerLength(buf.subarray(0, 12), buf.length);
    let h;
    try { h = JSON.parse(Buffer.from(buf.subarray(12, 12 + n)).toString('utf8')); } catch (e) { throw new Error('the header cannot be read'); }
    const index = checkHeader(h, h && h.index ? sha256(Buffer.from(JSON.stringify(h.index), 'utf8')) : '');
    if (12 + n + index.bytes !== buf.length) throw new Error('the file is not as long as its index says');
    let at = 12 + n;
    for (const f of index.files) { const b = buf.subarray(at, at + f.bytes); at += f.bytes; checkContent(f.path, b); if (sha256(b) !== f.sha256) throw new Error(`file ${f.path} is damaged or altered`); }
    return { header: h, index, size: buf.length };
}

const mb = (n) => `${(n / 1e6).toFixed(2)} MB`;
async function cli() {
    const args = process.argv.slice(2);
    const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : null; };
    const cmd = args[0], a = args[1] && !args[1].startsWith('--') ? args[1] : null;
    if (cmd === 'build') {
        let parts = PARTS;
        if (opt('only')) parts = opt('only').split(',');
        if (opt('skip')) parts = parts.filter((p) => !opt('skip').split(',').includes(p));
        for (const p of parts) if (!PARTS.includes(p)) throw new Error(`unknown part ${p} (${PARTS.join(', ')})`);
        const out = path.resolve(a || LOOK_DEFAULT);
        const r = writeLookPack(out, { parts, cap: opt('cap') ? Number(opt('cap')) : LOOK.CAP });
        console.log(`wrote ${path.relative(process.cwd(), out)}: ${r.size} bytes (${mb(r.size)}; cap ${LOOK.CAP}), ${r.files} files, ${r.sets} texture sets, header ${r.header} bytes, id ${r.id}`);
        for (const p of PARTS) if (r.byPart[p]) console.log(`  ${p.padEnd(8)} ${mb(r.byPart[p])}`);
        if (r.dropped.length) console.log(`  left out for room: ${r.dropped.length} file(s), e.g. ${r.dropped.slice(0, 3).join('; ')}`);
        return;
    }
    if (cmd === 'build-content') {
        const parts = opt('only') ? opt('only').split(',') : CONTENT_PARTS;
        for (const p of parts) if (!CONTENT_PARTS.includes(p)) throw new Error(`unknown part ${p} (${CONTENT_PARTS.join(', ')})`);
        const out = path.resolve(a || CONTENT_DEFAULT);
        const r = writeContentPack(out, { parts, cap: opt('cap') ? Number(opt('cap')) : LOOK.CAP });
        console.log(`wrote ${path.relative(process.cwd(), out)}: ${r.size} bytes (${mb(r.size)}; cap ${LOOK.CAP}), ${r.files} files, cities ${r.cities.join(', ')}, header ${r.header} bytes, id ${r.id}`);
        for (const p of CONTENT_PARTS) if (r.byPart[p]) console.log(`  ${p.padEnd(8)} ${mb(r.byPart[p])}`);
        return;
    }
    if (cmd === 'info' || cmd === 'verify') {
        if (!a) throw new Error(`usage: lookpack.mjs ${cmd} <pack>`);
        const r = verifyLookPack(a);
        const ix = r.index;
        if (r.header.kind === 'content') { console.log(`Content pack ${r.header.id}: ${r.size} bytes, ${ix.files.length} files, cities ${ix.cities.join(', ') || 'none'}, people ${ix.people.length ? `${ix.people.length} files` : 'no'}`); console.log('verified: every check passed, every file matches its SHA-256'); return; }
        console.log(`Look pack ${r.header.id}: ${r.size} bytes, ${ix.files.length} files, ${ix.sets.length} texture sets (${ix.sets.filter((s) => s.maps.col === 'std').length} sharper colour maps), ${ix.atlases.length} sheets, ${ix.models.length} props and trees, ${ix.cars.length} car shadings, detail masks ${ix.detail ? 'yes' : 'no'}`);
        console.log('verified: every check passed, every file matches its SHA-256');
        return;
    }
    console.log('usage: node web/tools/lookpack.mjs build [path] [--only parts] [--skip parts] [--cap bytes] | build-content [path] [--only cities,people] | info <pack> | verify <pack>');
    process.exit(cmd ? 2 : 0);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) cli().catch((e) => { console.error(e.message); process.exit(1); });


// ---- (round 26) the one pack for Light and Mini: the Content pack's other cities, the people when they fit beside enough
// of the look, and the Look pack's parts, best first, in at most 22,000,000 bytes (kind 'pack', SBS-Pack.sbspack). The game
// still reads the two older packs (src/assets/lookpack.js). Choice, in this order:
//   1. the other cities' map data (round 30: nine cities, 6.4 MB)
//   2. the look parts that change the picture most per byte (base, trees, cars, xsets, detail, xprops, then sharper)
//      in the room left after the people, but never less than LOOK_MIN for the look
//   3. the people (about 11.6 MB) only if 2 still has LOOK_MIN of room beside them; otherwise the look takes the room
export const PACK_DEFAULT = path.join(WEB, 'dist', LOOK.PACK_FILE);
// (round 30: 5.5 to 4.0 MB, so that the people still fit beside the nine cities' maps, 6.4 MB, in the same 22 MB:
// about 4.4 MB of room is left for the look, some 0.4 MB over this)
// (integration: the 5.5 MB minimum comes back by itself once LOOK.CAP gives the room: at 24 MB or more about 6.4 MB is left)
export const LOOK_MIN = LOOK.CAP >= 24000000 ? 5500000 : 4000000;
export function planOnePack({ cap = LOOK.CAP, people = true } = {}) {
    const HEADER = 320000;
    const cities = planContentPack({ parts: ['cities'], cap });
    const cityBytes = cities.list.reduce((n, x) => n + x.bytes, 0);
    let ppl = null;
    if (people) { try { ppl = planContentPack({ parts: ['people'], cap, gzipBin: true }); } catch (e) { ppl = null; } }
    const pplBytes = ppl ? ppl.list.reduce((n, x) => n + x.bytes, 0) : 0;
    let lookCap = cap - cityBytes - pplBytes - HEADER;
    if (!ppl || lookCap < LOOK_MIN) { ppl = null; lookCap = cap - cityBytes - HEADER; }
    const look = planLookPack({ cap: lookCap });
    const list = [...cities.list, ...(ppl ? ppl.list : []), ...look.list].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    return { index: { ...look.index, cities: cities.index.cities, people: ppl ? ppl.index.people : [] }, list, dropped: look.dropped, peopleIn: !!ppl, lookBytes: look.list.reduce((n, x) => n + x.bytes, 0), cityBytes, pplBytes: ppl ? pplBytes : 0 };
}
export function writeOnePack(outFile, opts = {}) {
    const cap = opts.cap || LOOK.CAP;
    const plan = planOnePack({ ...opts, cap });
    const r = writePack(outFile, 'pack', plan, cap);
    return { ...r, cities: plan.index.cities, sets: plan.index.sets.length, peopleIn: plan.peopleIn, lookBytes: plan.lookBytes, cityBytes: plan.cityBytes, pplBytes: plan.pplBytes };
}
