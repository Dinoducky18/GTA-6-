// SBS - Sandbox Simulator, desktop edition: the optional HD texture pack (round 22).
// The .exe holds only the most-seen surface sets as real 2048 px files; the others are sharpened on the player's
// computer. The pack is ONE file (web/build.mjs --hd --hd-ai --hd-real N --hd-pack-file) with the 2048 px files of
// those other sets. The player chooses it with the system's file dialog; it is checked, unpacked into the user's app
// data folder (<userData>/hd-pack/) and from then on served to the game as app://hd/assets/hdpack/..., where the HD
// streamer prefers it to the AI copies (web/src/assets/hdpack.js). Nothing is downloaded: there is no network code here.
//
// The file (all numbers little-endian):
//   bytes 0-7     "SBSHDPK1"
//   bytes 8-11    N, the length of the header in bytes (uint32)
//   bytes 12-...  the header, UTF-8 JSON: { format: 'sbs-hd-pack', version: 1, id, indexHash, index }
//                 index = { sets, bytes, textures: [{ id, use, cls, col, nor, ar }], files: [{ path, bytes, sha256 }] }
//                 indexHash = SHA-256 (hex) of JSON.stringify(index); id = its first 16 characters
//   then          the files' bytes, one after the other, in the order of index.files
//
// The page gets no file access: four calls (status, choose, verify, remove), none of which takes a path or a name
// from the page. Everything read from a pack is checked before a byte is written: the header's size and shape, the
// index hash, every path (only tex/<id>_<col|nor|ar>.ktx2, and since round 23 the five named files of voices/ below: no
// folders of its own, no "..", no absolute path, no other name or extension), every size (caps per file, for the whole pack and for the number of files), that the file is as
// long as its index says, and every file's SHA-256 and KTX2 signature. A pack that fails any check leaves no trace.
//
// (round 23) VOICES. A pack may also carry the neural voices' data files, so that a later .exe can leave them out when space
// is short: voices/nv.json (their list), voices/nv-model.onnx (the speech model), voices/nv-voices.bin (its voices),
// voices/nv-lexicon.json (the dictionary, optional) and voices/LICENSES.md (the licence records: required with them). Only
// these five names; data only (the worker and the WebAssembly runtime, which are code, always stay in the .exe). Each is
// checked by its kind (JSON that reads, a model file that starts as one, text with no NUL) and, where nv.json lists it,
// against nv.json's own SHA-256. The app serves them in place of resources/voices/'s (desktop/main.js, resolveVoice()).
//
// (round 26) VERSION 2. The rebuilt pack: the same container, and two additions. (1) A texture set says how its files are
// stored in `enc`: 'uastc' (KTX2, as before), 'xuastc' (KTX2 holding Basis Universal 2's XUASTC LDR) or 'webp' (WebP
// pictures, tex/<id>_<col|nor|ar>.webp, each checked for the RIFF/WEBP signature; the game makes the GPU texture from
// them, web/src/assets/codecs.js encodePackImage). (2) MAP DATA: map/<name>.json, plain JSON (no code), at most 2 MB each, at most 16 of them, each an object whose
// `format` is 'sbs-expanse': the description of the extra land the pack adds round each city (web/src/world/expanse/,
// which checks every value again before using it). A version 1 pack (rounds 22 to 25) is still read and installed as
// it was; a pack of a version this file does not know is refused with the reason in plain words. Installing a pack
// replaces the one installed before it in one step (installPack: unpacked beside it, then swapped in).
//
// This file has no Electron in it except install() at the end, so the tests run it as a plain node module.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAGIC = 'SBSHDPK1';
const FORMAT = 'sbs-hd-pack';
const VERSION = 2;                       // (round 26; version 1 packs are read too: VERSIONS)
const VERSIONS = new Set([1, 2]);
const EXT = 'sbshdpack';
const MAX_HEADER = 4 * 1048576;
const MAX_FILE = 48 * 1048576;           // a 2048 px map with its mip levels is about 4-6 MB
const MIN_FILE = 256;
const MAX_TOTAL = 2048 * 1048576;        // the whole pack: about 0.45 GB in practice
const MAX_FILES = 600;
const PATH_RE = /^tex\/([A-Za-z0-9_-]{1,80})_(col|nor|ar)\.(ktx2|webp)$/;      // (.webp: version 2 only, checkHeader)
const NAME_RE = /^[A-Za-z0-9_-]{1,80}_(col|nor|ar)\.(ktx2|webp)$/;
const VOICE_PATH_RE = /^voices\/(nv\.json|nv-model\.onnx|nv-voices\.bin|nv-lexicon\.json|LICENSES\.md)$/;
const VOICE_NAME_RE = /^(nv\.json|nv-model\.onnx|nv-voices\.bin|nv-lexicon\.json|LICENSES\.md)$/;
const VOICE_NEEDED = ['nv.json', 'nv-model.onnx', 'nv-voices.bin', 'LICENSES.md'];
// (round 26, version 2) the map data: map/<name>.json
const MAP_PATH_RE = /^map\/([a-z0-9_-]{1,40})\.json$/;
const MAP_NAME_RE = /^[a-z0-9_-]{1,40}\.json$/;
const MAX_MAP_FILE = 2 * 1048576, MAX_MAP_FILES = 16;
// (round 29) car bodies made from CC BY models (web/tools/carglb_slim.mjs), version 2 only: cars/<catalogue id>.glb
const CAR_PATH_RE = /^cars\/([a-z0-9_]{1,40})\.glb$/;
const CAR_NAME_RE = /^[a-z0-9_]{1,40}\.glb$/;
const MAX_CAR_FILES = 400;
const ENCS = new Set(['uastc', 'xuastc', 'webp']);
// where a checked path of the index lives under the pack's folder (tex/ or voices/), or null
const subOf = (p) => (PATH_RE.test(p) ? 'tex' : VOICE_PATH_RE.test(p) ? 'voices' : MAP_PATH_RE.test(p) ? 'map' : CAR_PATH_RE.test(p) ? 'cars' : null);
const fileIn = (dir, p) => path.join(dir, subOf(p) || 'tex', path.posix.basename(p));
const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
const USE_RE = /^[A-Za-z0-9]{1,40}$/;
const SHA_RE = /^[0-9a-f]{64}$/;
const SIZES = new Set([0, 512, 1024, 2048, 4096]);
const KTX2_MAGIC = [0xAB, 0x4B, 0x54, 0x58, 0x20, 0x32, 0x30, 0xBB, 0x0D, 0x0A, 0x1A, 0x0A];

// every voice file the pack's nv.json names must be the one it names (checked after the whole pack is read)
function crossCheck(ix, listed) {
    if (!listed) return;
    for (const f of ix.files) { const n = VOICE_PATH_RE.exec(f.path); if (n && listed[n[1]] && listed[n[1]] !== f.sha256) throw fail(`file ${f.path} is not the one its list (voices/nv.json) names`); }
}
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
const isInt = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const fail = (msg) => { const e = new Error(msg); e.hdpack = true; return e; };

// The header object, checked. Throws with the reason in plain words. Returns { id, indexHash, index }.
function checkHeader(h) {
    if (!h || typeof h !== 'object' || Array.isArray(h)) throw fail('the header is not an object');
    if (h.format !== FORMAT) throw fail('this is not an SBS HD texture pack');
    if (!VERSIONS.has(h.version)) throw fail(`pack version ${String(h.version).slice(0, 12)}: this game reads versions 1 and ${VERSION}${Number(h.version) > VERSION ? ' (the pack is newer than the game: update the game first)' : ''}`);
    const v2 = h.version >= 2;
    const ix = h.index;
    if (!ix || typeof ix !== 'object' || !Array.isArray(ix.files) || !Array.isArray(ix.textures)) throw fail('the index is missing');
    if (typeof h.indexHash !== 'string' || !SHA_RE.test(h.indexHash)) throw fail('the index hash is missing');
    if (sha256(Buffer.from(JSON.stringify(ix), 'utf8')) !== h.indexHash) throw fail('the index does not match its hash');
    if (h.id !== h.indexHash.slice(0, 16)) throw fail('the pack id does not match the index');
    if (!ix.files.length || ix.files.length > MAX_FILES) throw fail(`the pack lists ${ix.files.length} files (1 to ${MAX_FILES} allowed)`);
    const sets = new Map();
    for (const t of ix.textures) {
        if (!t || typeof t.id !== 'string' || !ID_RE.test(t.id) || typeof t.use !== 'string' || !USE_RE.test(t.use)) throw fail('a texture set has a bad name');
        if (typeof t.cls !== 'string' || !USE_RE.test(t.cls)) throw fail(`texture set ${t.id}: bad class`);
        for (const k of ['col', 'nor', 'ar']) if (!SIZES.has(t[k])) throw fail(`texture set ${t.id}: bad size`);
        if (t.enc !== undefined && (!v2 || !ENCS.has(t.enc))) throw fail(`texture set ${t.id}: bad encoding`);
        if (!t.col) throw fail(`texture set ${t.id}: no colour map`);
        if (sets.has(t.id)) throw fail(`texture set ${t.id} is listed twice`);
        sets.set(t.id, { t, got: new Set() });
    }
    if (ix.sets !== sets.size) throw fail('the number of sets does not match the list');
    const seen = new Set(), voices = new Set();
    let total = 0, maps = 0, cars = 0;
    for (const f of ix.files) {
        if (!f || typeof f.path !== 'string') throw fail('a file has no path');
        const m = PATH_RE.exec(f.path), vm = m ? null : VOICE_PATH_RE.exec(f.path), mm = m || vm || !v2 ? null : MAP_PATH_RE.exec(f.path), cm = m || vm || mm || !v2 ? null : CAR_PATH_RE.exec(f.path);
        // (PATH_RE, VOICE_PATH_RE and MAP_PATH_RE alone refuse "..", "/", "\", drive letters and other names; the message names the usual tricks)
        if (!m && !vm && !mm && !cm) throw fail(`file path refused: ${JSON.stringify(f.path.slice(0, 120))} (only tex/<name>_col|nor|ar.ktx2, the voices' five files${v2 ? ', map/<name>.json and cars/<id>.glb' : ''} are allowed)`);
        if (cm && (++cars > MAX_CAR_FILES)) throw fail(`the pack has more than ${MAX_CAR_FILES} car files`);
        if (mm && (++maps > MAX_MAP_FILES)) throw fail(`the pack has more than ${MAX_MAP_FILES} map files`);
        const key = f.path.toLowerCase();                 // (Windows: names differing only in case are one file)
        if (seen.has(key)) throw fail(`file ${f.path} is listed twice`);
        seen.add(key);
        const lo = vm || mm ? 2 : MIN_FILE, hi = mm ? MAX_MAP_FILE : MAX_FILE;
        if (!isInt(f.bytes, lo, hi)) throw fail(`file ${f.path}: size ${String(f.bytes).slice(0, 20)} is outside ${lo} bytes to ${hi / 1048576} MB`);
        if (typeof f.sha256 !== 'string' || !SHA_RE.test(f.sha256)) throw fail(`file ${f.path}: no SHA-256`);
        if (vm) voices.add(vm[1]);
        else if (cm) { /* a car body: checked to be a glTF file when it is read (checkContent) */ }
        else if (mm) { /* map data: its content is checked when it is read (checkContent) */ }
        else {
            const s = sets.get(m[1]);
            if (!s || !s.t[m[2]]) throw fail(`file ${f.path} belongs to no listed texture set`);
            if ((m[3] === 'webp') !== (s.t.enc === 'webp')) throw fail(`file ${f.path} is not stored as its set says`);
            s.got.add(m[2]);
        }
        total += f.bytes;
        if (total > MAX_TOTAL) throw fail(`the pack is larger than ${MAX_TOTAL / 1048576} MB`);
    }
    for (const { t, got } of sets.values()) for (const k of ['col', 'nor', 'ar']) if (t[k] && !got.has(k)) throw fail(`texture set ${t.id}: its ${k} file is missing`);
    if (voices.size) for (const n of VOICE_NEEDED) if (!voices.has(n)) throw fail(`the voices are incomplete: voices/${n} is missing${n === 'LICENSES.md' ? ' (their licence records must come with them)' : ''}`);
    if (ix.bytes !== total) throw fail('the total size does not match the files');
    return { id: h.id, indexHash: h.indexHash, index: ix, version: h.version };
}

// Reads and checks the header of a pack file. Returns { header, text, dataStart, size }.
function readHeader(fd, size) {
    if (size < 12 + 2) throw fail('the file is too short to be a pack');
    const head = Buffer.alloc(12);
    fs.readSync(fd, head, 0, 12, 0);
    if (head.toString('latin1', 0, 8) !== MAGIC) throw fail('this is not an SBS HD texture pack');
    const n = head.readUInt32LE(8);
    if (n < 2 || n > MAX_HEADER || 12 + n > size) throw fail('the header length is wrong');
    const raw = Buffer.alloc(n);
    fs.readSync(fd, raw, 0, n, 12);
    let obj;
    try { obj = JSON.parse(raw.toString('utf8')); } catch (e) { throw fail('the header cannot be read'); }
    const header = checkHeader(obj);
    if (12 + n + header.index.bytes !== size) throw fail('the file is not as long as its index says (cut short or added to)');
    return { header, dataStart: 12 + n, size };
}
function isKtx2(buf) { for (let i = 0; i < KTX2_MAGIC.length; i++) if (buf[i] !== KTX2_MAGIC[i]) return false; return true; }
const isWebp = (b) => b.length > 16 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' && b.readUInt32LE(4) + 8 === b.length;
// A file's contents by its kind: a texture is KTX2; a voice file is what its name says. Throws with the reason.
// Returns nv.json's own list { name: sha256 } when the file is nv.json, else null.
function checkContent(f, b) {
    if (PATH_RE.test(f.path)) {
        if (f.path.endsWith('.webp')) { if (!isWebp(b)) throw fail(`file ${f.path} is not a WebP picture`); return null; }
        if (!isKtx2(b)) throw fail(`file ${f.path} is not a KTX2 texture`); return null;
    }
    if (CAR_PATH_RE.test(f.path)) { if (b.length < 20 || b.toString('latin1', 0, 4) !== 'glTF') throw fail(`file ${f.path} is not a glTF model`); return null; }
    const name = path.posix.basename(f.path);
    if (b.includes(0) && /\.(json|md)$/.test(name)) throw fail(`file ${f.path} is not text`);
    if (MAP_PATH_RE.test(f.path)) {
        let j;
        try { j = JSON.parse(b.toString('utf8')); } catch (e) { throw fail(`file ${f.path} is not JSON that reads`); }
        if (!j || typeof j !== 'object' || Array.isArray(j) || j.format !== 'sbs-expanse') throw fail(`file ${f.path} is not map data of this game`);
        return null;
    }
    if (name.endsWith('.json')) {
        let j;
        try { j = JSON.parse(b.toString('utf8')); } catch (e) { throw fail(`file ${f.path} is not JSON that reads`); }
        if (!j || typeof j !== 'object' || Array.isArray(j)) throw fail(`file ${f.path} is not a JSON object`);
        if (name === 'nv.json') {
            const out = {};
            for (const x of Array.isArray(j.files) ? j.files : []) if (x && typeof x.name === 'string' && typeof x.sha256 === 'string' && SHA_RE.test(x.sha256)) out[x.name] = x.sha256;
            return out;
        }
    }
    if (name === 'nv-model.onnx' && b[0] !== 0x08) throw fail(`file ${f.path} is not an ONNX model`);       // (a model file begins with its IR version, field 1)
    return null;
}
// (nv.json may come after the files it lists: the pack is in name order. Its list is compared with them once all are read:
// crossCheck below)

// The checked header of a pack file (no file of the pack is read).
function packInfo(file) {
    const fd = fs.openSync(file, 'r');
    try { return readHeader(fd, fs.fstatSync(fd).size).header; } finally { fs.closeSync(fd); }
}
// Checks a whole pack file without writing anything. Returns { ok, id, sets, files, bytes } or { ok: false, error }.
function verifyPackFile(file) {
    let fd = -1;
    try {
        fd = fs.openSync(file, 'r');
        const { header, dataStart } = readHeader(fd, fs.fstatSync(fd).size);
        let at = dataStart, listed = null;
        for (const f of header.index.files) {
            const b = Buffer.alloc(f.bytes);
            if (fs.readSync(fd, b, 0, f.bytes, at) !== f.bytes) throw fail(`file ${f.path}: cut short`);
            at += f.bytes;
            if (sha256(b) !== f.sha256) throw fail(`file ${f.path} does not match its hash (the pack is damaged or was changed)`);
            const l = checkContent(f, b); if (l) listed = l;
        }
        crossCheck(header.index, listed);
        return { ok: true, id: header.id, sets: header.index.sets, files: header.index.files.length, bytes: header.index.bytes };
    } catch (e) { return { ok: false, error: String(e.message || e) }; } finally { if (fd >= 0) fs.closeSync(fd); }
}

let okFor = '';                          // (the folder whose quick check passed: resolve below)
const NOT_INSTALLED = { installed: false, id: '', sets: 0, files: 0, bytes: 0, verified: false, problem: '' };

// Checks a pack file and unpacks it to the folder `dir` (the app: <userData>/hd-pack). All or nothing: it is unpacked beside the old one and
// takes its place only when every file has passed. tick() is awaited between files (the app stays responsive).
async function installPack(file, dir, tick) {
    const part = `${dir}.part`;
    let fd = -1;
    try {
        fd = fs.openSync(file, 'r');
        const { header, dataStart } = readHeader(fd, fs.fstatSync(fd).size);
        fs.rmSync(part, { recursive: true, force: true });
        fs.mkdirSync(path.join(part, 'tex'), { recursive: true });
        let at = dataStart, listed = null;
        for (const f of header.index.files) {
            const b = Buffer.alloc(f.bytes);
            if (fs.readSync(fd, b, 0, f.bytes, at) !== f.bytes) throw fail(`file ${f.path}: cut short`);
            at += f.bytes;
            if (sha256(b) !== f.sha256) throw fail(`file ${f.path} does not match its hash (the pack is damaged or was changed)`);
            const l = checkContent(f, b); if (l) listed = l;
            // (the path passed PATH_RE or VOICE_PATH_RE; the destination is rebuilt from its checked name and checked once more)
            const sub = subOf(f.path), out = path.join(part, sub, path.posix.basename(f.path));
            if (path.dirname(out) !== path.join(part, sub) || !(sub === 'tex' ? NAME_RE : sub === 'map' ? MAP_NAME_RE : sub === 'cars' ? CAR_NAME_RE : VOICE_NAME_RE).test(path.basename(out))) throw fail(`file path refused: ${f.path}`);
            if (sub !== 'tex') fs.mkdirSync(path.join(part, sub), { recursive: true });
            fs.writeFileSync(out, b, { flag: 'wx' });
            if (tick) await tick();
        }
        crossCheck(header.index, listed);
        fs.writeFileSync(path.join(part, 'index.json'), JSON.stringify({ format: FORMAT, version: header.version, id: header.id, indexHash: header.indexHash, index: header.index }));
        fs.writeFileSync(path.join(part, 'installed.json'), JSON.stringify({ id: header.id, indexHash: header.indexHash, verified: true }));
        fs.rmSync(dir, { recursive: true, force: true });
        fs.renameSync(part, dir);
        okFor = '';
        return { ok: true, ...packStatus(dir) };
    } catch (e) {
        try { fs.rmSync(part, { recursive: true, force: true }); } catch (x) { /* gone */ }
        return { ok: false, error: e.hdpack ? e.message : `the pack could not be unpacked: ${e.code || e.message}`, ...packStatus(dir) };
    } finally { if (fd >= 0) fs.closeSync(fd); }
}

function readInstalled(dir) {
    let raw;
    try { raw = fs.readFileSync(path.join(dir, 'index.json')); } catch (e) { return null; }
    if (raw.length > MAX_HEADER) throw fail('the installed index is too large');
    let obj;
    try { obj = JSON.parse(raw.toString('utf8')); } catch (e) { throw fail('the installed index cannot be read'); }
    if (obj && obj.empty === true) return null;           // (the browser build's placeholder: no pack)
    return checkHeader(obj);
}
// What is installed: the index and its hash, and that every file is there with its size (quick: no file is read).
// verified: the files passed their SHA-256 when they were unpacked (or at the last Verify) and nothing looks changed.
function packStatus(dir) {
    let h;
    try { h = readInstalled(dir); } catch (e) { return { ...NOT_INSTALLED, installed: true, problem: String(e.message || e) }; }
    if (!h) return { ...NOT_INSTALLED };
    const st = { installed: true, id: h.id, version: h.version, sets: h.index.sets, files: h.index.files.length, bytes: h.index.bytes, verified: false, problem: '', voices: h.index.files.some((f) => VOICE_PATH_RE.test(f.path)), maps: h.index.files.filter((f) => MAP_PATH_RE.test(f.path)).length };
    for (const f of h.index.files) {
        let size = -1;
        try { size = fs.statSync(fileIn(dir, f.path)).size; } catch (e) { size = -1; }
        if (size !== f.bytes) { st.problem = size < 0 ? `${f.path} is missing` : `${f.path} has the wrong size`; return st; }
    }
    try { const m = JSON.parse(fs.readFileSync(path.join(dir, 'installed.json'), 'utf8')); st.verified = m.verified === true && m.indexHash === h.indexHash; } catch (e) { st.verified = false; }
    return st;
}
// Reads every installed file again and compares its SHA-256 with the index.
async function verifyInstalled(dir, tick) {
    const st = packStatus(dir);
    if (!st.installed || st.problem) return { ...st, verified: false };
    const h = readInstalled(dir);
    let problem = '';
    for (const f of h.index.files) {
        let b;
        try { b = fs.readFileSync(fileIn(dir, f.path)); } catch (e) { problem = `${f.path} cannot be read`; break; }
        if (b.length !== f.bytes || sha256(b) !== f.sha256) { problem = `${f.path} does not match its hash`; break; }
        if (tick) await tick();
    }
    try { fs.writeFileSync(path.join(dir, 'installed.json'), JSON.stringify({ id: h.id, indexHash: h.indexHash, verified: !problem })); } catch (e) { /* read-only folder: the answer below still stands */ }
    return { ...st, verified: !problem, problem };
}
function removePack(dir) {
    for (const d of [dir, `${dir}.part`]) { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) { /* in use */ } }
    okFor = '';
    return packStatus(dir);
}

// app://hd/assets/hdpack/index.json and .../tex/<name>  ->  the installed file, or null (then the app's own
// placeholder answers: desktop/main.js). Only these two shapes of name; a pack whose quick check fails is not served.
function resolve(dir, rel) {
    const m = /^\/assets\/hdpack\/(index\.json|tex\/([^/]+)|map\/([^/]+)|cars\/([^/]+))$/.exec(rel);
    if (!m || (m[2] && !NAME_RE.test(m[2])) || (m[3] && !MAP_NAME_RE.test(m[3])) || (m[4] && !CAR_NAME_RE.test(m[4]))) return null;
    // (the quick check runs each time the index is asked for, once a start of the game, and holds for the files after it)
    if (okFor !== dir || (!m[2] && !m[3] && !m[4])) { okFor = ''; const st = packStatus(dir); if (!st.installed || st.problem) return null; okFor = dir; }
    const file = path.join(dir, m[2] ? path.join('tex', m[2]) : m[3] ? path.join('map', m[3]) : m[4] ? path.join('cars', m[4]) : 'index.json');
    if (!file.startsWith(dir + path.sep) || !fs.existsSync(file)) return null;
    return file;
}

// (round 23) app://<edition>/voices/<name> -> the installed pack's copy of a voice data file, or null (then resources/voices/
// answers: desktop/main.js). Only the five names; only from a pack whose quick check passes and whose index lists the file.
function resolveVoice(dir, name) {
    if (typeof name !== 'string' || !VOICE_NAME_RE.test(name)) return null;
    let h;
    try { h = readInstalled(dir); } catch (e) { return null; }
    if (!h || !h.index.files.some((f) => f.path === `voices/${name}`)) return null;
    const st = packStatus(dir);
    if (!st.installed || st.problem) return null;
    const file = path.join(dir, 'voices', name);
    if (!file.startsWith(path.join(dir, 'voices') + path.sep) || !fs.existsSync(file)) return null;
    return file;
}

// The four calls of the game's Settings row. choose() opens the system's file dialog itself: the page never names
// a file. (pick: the tests' stand-in for the dialog; it gets nothing from the page either.)
function install(ipcMain, app, fromApp, dialog, getWindow, pick) {
    const root = () => path.join(app.getPath('userData'), 'hd-pack');
    const tick = () => new Promise((ok) => setImmediate(ok));
    let busy = false;
    const guard = (fn) => async (event) => {
        if (!fromApp(event)) return null;
        if (busy) return { ...packStatus(root()), ok: false, error: 'busy with the pack: try again in a moment' };
        busy = true; okFor = '';
        try { return await fn(); } catch (e) { return { ...NOT_INSTALLED, ok: false, error: String(e.message || e) }; } finally { busy = false; okFor = ''; }
    };
    ipcMain.handle('sbs:hd-pack-status', (event) => (fromApp(event) ? packStatus(root()) : null));
    ipcMain.handle('sbs:hd-pack-choose', guard(async () => {
        let file = null;
        if (pick) file = pick();
        else {
            const r = await dialog.showOpenDialog(getWindow(), { title: 'Choose the HD texture pack', buttonLabel: 'Install', properties: ['openFile'], filters: [{ name: 'SBS HD texture pack', extensions: [EXT] }] });
            file = r.canceled || !r.filePaths.length ? null : r.filePaths[0];
        }
        if (!file) return { ...packStatus(root()), ok: false, cancelled: true };
        return installPack(file, root(), tick);
    }));
    ipcMain.handle('sbs:hd-pack-verify', guard(async () => ({ ok: true, ...(await verifyInstalled(root(), tick)) })));
    ipcMain.handle('sbs:hd-pack-remove', guard(async () => ({ ok: true, ...removePack(root()) })));
}

module.exports = { install, resolve, resolveVoice, checkHeader, packInfo, verifyPackFile, installPack, packStatus, verifyInstalled, removePack, MAGIC, FORMAT, VERSION, VERSIONS, EXT, PATH_RE, VOICE_PATH_RE, MAP_PATH_RE, CAR_PATH_RE, MAX_FILE, MAX_TOTAL, MAX_FILES, MAX_HEADER, MAX_MAP_FILE };
