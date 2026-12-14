// SBS - Sandbox Simulator: the optional HD texture pack as ONE file (round 22).
//
// web/build.mjs --hd --hd-ai --hd-real N --hd-pack-file [path] calls writeHdPack() with the texture sets that are
// NOT inside the build. The format and every check on reading are in desktop/hdpack.js (the desktop app's own
// reader; this tool uses the same code, so a pack is never checked two different ways).
//
//   node web/tools/hdpack.mjs info   <pack file>            what is in it (header only)
//   node web/tools/hdpack.mjs verify <pack file>            every file against its SHA-256
//   node web/tools/hdpack.mjs unpack <pack file> [folder]   check it and unpack it for the browser HD build:
//                                                           folder = the build's asset folder (default
//                                                           web/dist/hd/assets); the pack goes to <folder>/hdpack/
//   node web/tools/hdpack.mjs status [folder]               what is unpacked there (index, sizes)
//   node web/tools/hdpack.mjs check  [folder]               the same, and every file against its SHA-256
//   node web/tools/hdpack.mjs remove [folder]               back to the empty placeholder
//
// The output is the same for the same input files: sets and files in name order, no dates.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const TOOLS = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.dirname(TOOLS);
const require = createRequire(import.meta.url);
const core = require('../../desktop/hdpack.js');

export const HDPACK_EXT = core.EXT;
export const HDPACK_DEFAULT = `SBS-HD-Texture-Pack.${core.EXT}`;
// What the build puts in <assets>/hdpack/index.json when no pack is there: the game asks for this file once at the
// start, and a "not found" answer would be an error line in the browser's console.
export const HDPACK_EMPTY = JSON.stringify({ format: core.FORMAT, version: core.VERSION, empty: true });

// (round 23) the neural voices' data files a pack may carry (desktop/hdpack.js VOICE_PATH_RE); the code files stay in the .exe
export const HDPACK_VOICE_FILES = ['nv.json', 'nv-model.onnx', 'nv-voices.bin', 'nv-lexicon.json', 'LICENSES.md'];

// textures: [{ id, use, cls, col, nor, ar, enc }] (ar 0 when its file is not wanted; enc, round 26: 'uastc' or 'xuastc');
// fileOf(id, map) -> path on disk.
// voicesDir (round 23, optional): a folder with the voices' files (web/assets/voices/): its data files go into voices/.
// maps (round 26, optional): [{ name, from }]: map data files (web/src/world/expanse/), packed as map/<name>.json.
// A pack with an `enc` or a map file is written as version 2; one without, as version 1 (exactly as before).
// Writes outFile and returns { id, sets, files, bytes, size, voices, maps, version } (size: the pack file's length).
// cars (round 29, optional): [{ id, from }]: car bodies (web/assets/cars/<id>.glb), packed as cars/<id>.glb (version 2).
export function writeHdPack(outFile, textures, fileOf, voicesDir = null, maps = [], cars = []) {
    const v2 = textures.some((t) => t.enc) || maps.length > 0 || cars.length > 0;
    const sets = textures.map((t) => ({ id: t.id, use: t.use, cls: t.cls, col: t.col | 0, nor: t.nor | 0, ar: t.ar | 0, ...(v2 ? { enc: t.enc || 'uastc' } : {}) })).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const files = [];
    for (const t of sets) for (const k of ['col', 'nor', 'ar']) {
        if (!t[k]) continue;
        const from = fileOf(t.id, k), buf = fs.readFileSync(from);
        files.push({ path: `tex/${t.id}_${k}.${t.enc === 'webp' ? 'webp' : 'ktx2'}`, bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex'), from });
    }
    let voices = 0;
    if (voicesDir) for (const n of HDPACK_VOICE_FILES) {
        const from = path.join(voicesDir, n);
        if (!fs.existsSync(from)) continue;
        const buf = fs.readFileSync(from);
        files.push({ path: `voices/${n}`, bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex'), from });
        voices++;
    }
    for (const m of maps) {
        const buf = fs.readFileSync(m.from);
        files.push({ path: `map/${m.name}.json`, bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex'), from: m.from });
    }
    for (const c of cars) {
        const buf = fs.readFileSync(c.from);
        files.push({ path: `cars/${c.id}.glb`, bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex'), from: c.from });
    }
    files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    const bytes = files.reduce((n, f) => n + f.bytes, 0);
    const index = { sets: sets.length, bytes, textures: sets, files: files.map(({ path: p, bytes: b, sha256 }) => ({ path: p, bytes: b, sha256 })) };
    const indexHash = crypto.createHash('sha256').update(Buffer.from(JSON.stringify(index), 'utf8')).digest('hex');
    const header = { format: core.FORMAT, version: v2 ? 2 : 1, id: indexHash.slice(0, 16), indexHash, index };
    core.checkHeader(header);                      // (the writer may not make what the reader refuses)
    const hbuf = Buffer.from(JSON.stringify(header), 'utf8');
    const head = Buffer.alloc(12);
    head.write(core.MAGIC, 0, 'latin1');
    head.writeUInt32LE(hbuf.length, 8);
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    const tmp = `${outFile}.part`;
    const fd = fs.openSync(tmp, 'w');
    try {
        fs.writeSync(fd, head); fs.writeSync(fd, hbuf);
        for (const f of files) {
            const buf = fs.readFileSync(f.from);
            if (buf.length !== f.bytes) throw new Error(`${f.from} changed while the pack was written`);
            fs.writeSync(fd, buf);
        }
    } finally { fs.closeSync(fd); }
    fs.renameSync(tmp, outFile);
    return { id: header.id, indexHash, sets: sets.length, files: files.length, bytes, size: 12 + hbuf.length + bytes, voices, maps: maps.length, version: header.version };
}

// The browser HD build: <assets>/hdpack/ beside the page.
export const browserPackDir = (assets) => path.join(assets, 'hdpack');
export function writePlaceholder(assets) {
    const dir = browserPackDir(assets);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.json'), HDPACK_EMPTY);
}

async function cli() {
    const [cmd, a, b] = process.argv.slice(2);
    const mb = (n) => `${(n / 1e6).toFixed(1)} MB`;
    const assets = (p) => path.resolve(p || path.join(WEB, 'dist', 'hd', 'assets'));
    const say = (st) => console.log(!st.installed ? 'HD texture pack: not installed' : st.problem ? `HD texture pack: damaged (${st.problem})` : `HD texture pack: installed, ${st.sets} sets, ${st.files} files, ${mb(st.bytes)}, ${st.verified ? 'verified' : 'not verified'}, id ${st.id}`);
    if (cmd === 'info' || cmd === 'verify') {
        if (!a) throw new Error(`usage: hdpack.mjs ${cmd} <pack file>`);
        const h = core.packInfo(a);
        console.log(`pack ${h.id}: ${h.index.sets} texture sets, ${h.index.files.length} files, ${mb(h.index.bytes)}; index hash ${h.indexHash}`);
        if (cmd === 'verify') { const r = core.verifyPackFile(a); console.log(r.ok ? 'verified: every file matches its SHA-256' : `NOT verified: ${r.error}`); if (!r.ok) process.exit(1); }
        return;
    }
    if (cmd === 'unpack') {
        if (!a) throw new Error('usage: hdpack.mjs unpack <pack file> [asset folder]');
        const r = await core.installPack(a, browserPackDir(assets(b)));
        if (!r.ok) { console.error(`not unpacked: ${r.error}`); process.exit(1); }
        say(r); console.log(`in ${browserPackDir(assets(b))}`);
        return;
    }
    if (cmd === 'status') { say(core.packStatus(browserPackDir(assets(a)))); return; }
    if (cmd === 'check') { const r = await core.verifyInstalled(browserPackDir(assets(a))); say(r); if (r.installed && !r.verified) process.exit(1); return; }
    if (cmd === 'remove') { writePlaceholder(assets(a)); console.log('HD texture pack: removed'); return; }
    console.log('usage: node web/tools/hdpack.mjs info|verify <pack file> | unpack <pack file> [asset folder] | status|check|remove [asset folder]');
    process.exit(cmd ? 2 : 0);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) cli().catch((e) => { console.error(e.message); process.exit(1); });
