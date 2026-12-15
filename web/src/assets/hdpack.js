// The optional HD texture pack (round 22, HD edition only).
//
// The HD edition holds the most-seen surface sets as real 2048 px files; the others are made sharper on the player's
// computer by the AI enhancer (assets/aiupscale). The pack holds the real 2048 px files of those others. It is never
// needed: without it the game is complete and exactly as before.
//
// Where it is read from: the folder assets/hdpack/ beside the page (index.json and tex/<id>_<col|nor|ar>.ktx2).
//   desktop app     the player chooses the pack FILE in Settings; the app checks it (every file's SHA-256) and
//                   unpacks it into the user's app data folder, which it serves under that address
//                   (desktop/hdpack.js; the page itself never names a file)
//   browser         the folder as written by `node web/tools/hdpack.mjs unpack <pack file>`; every build has an
//                   empty placeholder index there, so asking for it is never a "not found"
// Checks here: the index against its own hash at the start; each file's length, and its SHA-256 where the browser
// has crypto.subtle, when the streamer reads it (so the start reads nothing but the index); all files on "Verify".
//
// Nothing here runs per frame and nothing is drawn differently: the pack's sets take the same slots of the HD
// streamer's arrays that the AI copies would (assets/hdstream.js), so no texture is added to any shader.
// window.__NH_HDPACK (HDPACK below) is the state for the tests and the Settings row.

import { fetchBytes, isStreamedBuild } from './store.js';
import { rememberExpanse, EXPANSE } from '../world/expanse/index.js';
import { loadCarModels } from '../vehicles/carglb.js';
import { hasPack, packFile } from './packs.js';

const BASE = 'assets/hdpack/';
const FORMAT = 'sbs-hd-pack', VERSION = 2, VERSIONS = [1, 2];      // (round 26: version 2 adds XUASTC sets and map data; version 1 packs still load)
const PATH_RE = /^tex\/([A-Za-z0-9_-]{1,80})_(col|nor|ar)\.(ktx2|webp)$/;      // (.webp: round 26, version 2)
const VOICE_RE = /^voices\/(nv\.json|nv-model\.onnx|nv-voices\.bin|nv-lexicon\.json|LICENSES\.md)$/;
const MAP_RE = /^map\/([a-z0-9_-]{1,40})\.json$/;
const CAR_RE = /^cars\/([a-z0-9_]{1,40})\.glb$/;      // (round 29: car bodies from CC BY models, version 2: vehicles/carglb.js)
const SHA_RE = /^[0-9a-f]{64}$/;
const MAX_FILE = 48 * 1048576, MAX_FILES = 600;

// (round 31) where the files are read from: the folder beside the page (as before), or the HD pack of the round-31 packs
// (assets/packs.js: its hdpack/ files, the same layout; web/tools/packs/hd.mjs puts them there). r31 is tried first.
let r31 = false;
async function readBytes(p) {
    if (r31) { const b = await packFile('hd', `hdpack/${p}`); if (!b) throw new Error(`the HD pack has no ${p}`); return new Uint8Array(b); }
    return fetchBytes(`${BASE}${p}`);
}
async function readJson(p) {
    if (r31) { const b = await packFile('hd', `hdpack/${p}`); return b ? JSON.parse(new TextDecoder().decode(new Uint8Array(b))) : null; }
    const r = await fetch(`${BASE}${p}`, { cache: 'no-store' });
    return r.ok ? r.json() : null;
}
export const HDPACK = { on: false, where: '', id: '', sets: 0, files: 0, bytes: 0, verified: false, problem: '', read: 0, hashed: 0, failed: 0 };
let index = null;
const byPath = new Map();
const bridge = () => (typeof window !== 'undefined' && window.sbsDesktop && window.sbsDesktop.hdPack) || null;

// ---- SHA-256 (crypto.subtle where the page may use it; else the plain version below, only for the index and Verify)
const K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
function sha256Plain(bytes) {
    const n = bytes.length, total = ((n + 9 + 63) >> 6) << 6;
    const m = new Uint8Array(total);
    m.set(bytes); m[n] = 0x80;
    const dv = new DataView(m.buffer);
    dv.setUint32(total - 8, Math.floor(n / 0x20000000)); dv.setUint32(total - 4, (n << 3) >>> 0);
    const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const w = new Uint32Array(64);
    const rr = (x, s) => (x >>> s) | (x << (32 - s));
    for (let o = 0; o < total; o += 64) {
        for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
        for (let i = 16; i < 64; i++) { const a = w[i - 15], b = w[i - 2]; w[i] = (w[i - 16] + (rr(a, 7) ^ rr(a, 18) ^ (a >>> 3)) + w[i - 7] + (rr(b, 17) ^ rr(b, 19) ^ (b >>> 10))) >>> 0; }
        let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
        for (let i = 0; i < 64; i++) {
            const t1 = (hh + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
            const t2 = ((rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
            hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
        }
        h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
    }
    let s = '';
    for (let i = 0; i < 8; i++) s += h[i].toString(16).padStart(8, '0');
    return s;
}
const subtle = () => (typeof crypto !== 'undefined' && crypto.subtle) || null;
async function sha256Hex(bytes, plainToo = true) {
    const su = subtle();
    if (su) { const d = new Uint8Array(await su.digest('SHA-256', bytes)); let s = ''; for (let i = 0; i < d.length; i++) s += d[i].toString(16).padStart(2, '0'); return s; }
    return plainToo ? sha256Plain(bytes) : null;
}
export const hdPackSha256 = sha256Hex, hdPackSha256Plain = sha256Plain;           // (the tests)

const extOf = (t) => (t && t.enc === 'webp' ? 'webp' : 'ktx2');
// The index as the page reads it: the same rules as desktop/hdpack.js checkHeader. Returns the reason it is refused, or ''.
async function checkIndex(h) {
    if (!h || h.format !== FORMAT) return 'not an SBS HD texture pack';
    if (!VERSIONS.includes(h.version)) return `pack version ${String(h.version).slice(0, 12)}: this game reads versions 1 and ${VERSION}${Number(h.version) > VERSION ? ' (the pack is newer than the game: update the game first)' : ''}`;
    const ix = h.index;
    if (!ix || !Array.isArray(ix.files) || !Array.isArray(ix.textures) || typeof h.indexHash !== 'string' || !SHA_RE.test(h.indexHash)) return 'the index is incomplete';
    if (await sha256Hex(new TextEncoder().encode(JSON.stringify(ix))) !== h.indexHash) return 'the index does not match its hash';
    if (h.id !== h.indexHash.slice(0, 16)) return 'the pack id does not match the index';
    if (!ix.files.length || ix.files.length > MAX_FILES) return 'the number of files is not allowed';
    const ids = new Set(ix.textures.map((t) => t && t.id));
    let total = 0;
    for (const f of ix.files) {
        const m = f && typeof f.path === 'string' ? PATH_RE.exec(f.path) : null;
        // (round 23: the neural voices' five data files may come in the pack too; their own loader reads them, audio/neuralvoice)
        const voice = !m && f && typeof f.path === 'string' && VOICE_RE.test(f.path);
        // (round 26: map data, version 2 only: world/expanse reads it)
        const map = !m && !voice && h.version >= 2 && f && typeof f.path === 'string' && MAP_RE.test(f.path);
        const car = !m && !voice && !map && h.version >= 2 && f && typeof f.path === 'string' && CAR_RE.test(f.path);
        if ((!m && !voice && !map && !car) || (m && !ids.has(m[1])) || !Number.isInteger(f.bytes) || f.bytes < 1 || f.bytes > MAX_FILE || typeof f.sha256 !== 'string' || !SHA_RE.test(f.sha256)) return `file refused: ${String(f && f.path).slice(0, 80)}`;
        total += f.bytes;
    }
    if (total !== ix.bytes || ix.sets !== ix.textures.length) return 'the totals do not match the files';
    for (const t of ix.textures) if (t && t.enc !== undefined && (h.version < 2 || !['uastc', 'xuastc', 'webp'].includes(t.enc))) return 'a texture set has an unknown encoding';
    for (const t of ix.textures) if (!t || typeof t.use !== 'string' || !(t.col > 0) || !ix.files.some((f) => f.path === `tex/${t.id}_col.${extOf(t)}`)) return 'a texture set is incomplete';
    return '';
}

// Called once before the textures are planned (assets/aiupscale/index.js aiPlan): is a pack there, and is its index sound?
export async function hdPackInit() {
    if (typeof window === 'undefined') return false;
    window.__NH_HDPACK = HDPACK;
    index = null; byPath.clear();
    Object.assign(HDPACK, { on: false, id: '', sets: 0, files: 0, bytes: 0, verified: false, problem: '', voices: false, where: bridge() ? 'this computer (app data folder)' : `the folder ${BASE} beside the page` });
    if (window.__NH_EDITION !== 'hd' || !isStreamedBuild()) return false;
    try {
        r31 = hasPack('hd') && !!(await packFile('hd', 'hdpack/index.json'));
        if (r31) HDPACK.where = 'the HD pack';
        const d = r31 ? null : bridge();
        if (d) {
            // (the app has checked the index and every file's size; a pack with a problem is not used)
            const st = await d.status();
            if (!st || !st.installed) { rememberExpanse('', null); return false; }
            if (st.problem) { Object.assign(HDPACK, { id: st.id, problem: st.problem }); rememberExpanse('', null); return false; }
            HDPACK.verified = !!st.verified;
        }
        const h = await readJson('index.json');
        if (!h || h.empty) { rememberExpanse('', null); return false; }
        const why = await checkIndex(h);
        if (why) { HDPACK.problem = why; console.warn(`HD texture pack not used: ${why}`); rememberExpanse('', null); return false; }
        index = h.index;
        for (const f of index.files) byPath.set(f.path, f);
        // (round 26) the world expanse's map data (world/expanse/): checked against its hash, kept for the next start
        await readExpanse(h.id);
        // (round 29) the car bodies in the pack: each checked against its size and hash, then read as an embedded one
        await readCars();
        Object.assign(HDPACK, { on: true, id: h.id, version: h.version, sets: index.sets, files: index.files.length, bytes: index.bytes, voices: byPath.has('voices/nv.json'), maps: index.files.filter((f) => MAP_RE.test(f.path)).length, xuastc: index.textures.filter((t) => t.enc === 'xuastc').length });      // (round 23: voices: the neural voices' data files are in it, audio/neuralvoice reads them from there first)
        return true;
    } catch (e) { HDPACK.problem = `could not be read: ${e.message || e}`; return false; }
}
// (round 26) map/expanse.json: its size and SHA-256 against the index, then world/expanse checks every value; what it keeps is
// laid out from the next start (the world's size is fixed before the pack can be read: world/expanse/index.js)
async function readExpanse(packId) {
    const f = byPath.get('map/expanse.json');
    if (!f) { rememberExpanse(packId, null); return; }
    try {
        const b = await readBytes(f.path).catch(() => null);
        if (!b || b.byteLength !== f.bytes || await sha256Hex(b) !== f.sha256) { console.warn('HD texture pack: its map data does not match its hash: not used'); rememberExpanse(packId, null); return; }
        rememberExpanse(packId, JSON.parse(new TextDecoder().decode(b)));
    } catch (e) { console.warn('HD texture pack: its map data cannot be read:', e.message || e); rememberExpanse(packId, null); }
}
async function readCars() {
    const list = index.files.filter((f) => CAR_RE.test(f.path));
    if (!list.length) return;
    const src = {};
    for (const f of list) {
        try {
            const b = await readBytes(f.path);
            if (b.byteLength !== f.bytes || (subtle() && await sha256Hex(b, false) !== f.sha256)) { console.warn(`HD texture pack: ${f.path} does not match its index: not used`); continue; }
            src[CAR_RE.exec(f.path)[1]] = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
        } catch (e) { console.warn(`HD texture pack: ${f.path} cannot be read: ${e.message || e}`); }
    }
    HDPACK.cars = await loadCarModels(src);
}
// For assets/hdstream.js and the AI planner: the pack's texture sets as HD-pack entries.
export function hdPackTextures() { return HDPACK.on && index ? index.textures.map((t) => ({ id: t.id, use: t.use, cls: t.cls, col: t.col, nor: t.nor, ar: t.ar, enc: t.enc || 'uastc', pk: true })) : []; }
export function hdPackHas(id) { return HDPACK.on && (byPath.has(`tex/${id}_col.ktx2`) || byPath.has(`tex/${id}_col.webp`)); }
// One file of the pack for the streamer: its length checked, and its SHA-256 where the browser can do that off the
// main thread. A file that fails is refused (the surface then stays as the build has it).
export async function hdPackBytes(id, map) {
    const f = byPath.get(`tex/${id}_${map}.ktx2`) || byPath.get(`tex/${id}_${map}.webp`);
    if (!f) throw new Error(`the HD texture pack has no ${id}_${map}`);
    const b = await readBytes(f.path);
    HDPACK.read++;
    let bad = b.byteLength !== f.bytes ? 'has the wrong size' : '';
    if (!bad && subtle()) { HDPACK.hashed++; if (await sha256Hex(b, false) !== f.sha256) bad = 'does not match its hash'; }
    if (bad) { HDPACK.failed++; HDPACK.verified = false; HDPACK.problem = `${f.path} ${bad}`; throw new Error(`HD texture pack: ${f.path} ${bad}`); }
    return b;
}
// "Verify": every file against the index. The desktop app does it itself; a browser reads the folder file by file.
export async function hdPackVerify(progress) {
    const d = bridge();
    if (d) { const st = await d.verify(); if (st) Object.assign(HDPACK, { verified: !!st.verified, problem: st.problem || '' }); return st; }
    if (!HDPACK.on) return { installed: false, verified: false, problem: HDPACK.problem };
    let n = 0, problem = '';
    for (const f of index.files) {
        try {
            const b = await readBytes(f.path).catch(() => null);
            if (!b) problem = `${f.path} is missing`; else if (b.byteLength !== f.bytes) problem = `${f.path} has the wrong size`; else if (await sha256Hex(b) !== f.sha256) problem = `${f.path} does not match its hash`;
        } catch (e) { problem = `${f.path} cannot be read`; }
        if (problem) break;
        if (progress) progress(++n / index.files.length);
        await new Promise((ok) => setTimeout(ok, 0));
    }
    Object.assign(HDPACK, { verified: !problem, problem });
    return { installed: true, id: HDPACK.id, sets: HDPACK.sets, files: HDPACK.files, bytes: HDPACK.bytes, verified: !problem, problem };
}

// ---- Settings (ui/ui.js buildSettings): one row. Desktop app: Choose file / Verify / Remove; browser: the folder's state and Verify.
const mb = (n) => `${Math.round(n / 1e6)} MB`;
function words(st) {
    if (!st || !st.installed) return 'not installed';
    if (st.problem && !st.sets) return `damaged (${st.problem})`;
    return `installed, ${st.sets} sets, ${mb(st.bytes)}, ${st.problem ? `problem: ${st.problem}` : st.verified ? 'verified' : 'not verified yet'}`;
}
export function hdPackSettingsRows(row, button) {
    if (typeof window === 'undefined' || window.__NH_EDITION !== 'hd') return;
    const d = bridge();
    const wrap = document.createElement('div');
    wrap.id = 'hdpackrow';
    wrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:0.4rem;align-items:center';
    const text = document.createElement('span');
    text.id = 'hdpack-status';
    let shown = { installed: HDPACK.on, id: HDPACK.id, sets: HDPACK.sets, bytes: HDPACK.bytes, verified: HDPACK.verified, problem: HDPACK.problem };
    let extra = '';
    const btns = [];
    const paint = () => {
        text.textContent = words(shown) + extra;
        for (const b of btns) if (b.dataset.needs) b.style.display = shown && shown.installed ? '' : 'none';
    };
    const act = (label, needs, fn) => {
        const b = button(label, async () => {
            for (const x of btns) x.disabled = true;
            extra = ': working…'; paint();
            try { extra = (await fn()) || ''; } catch (e) { extra = `: ${e.message || e}`; }
            for (const x of btns) x.disabled = false;
            paint();
        }, 'btn small');
        if (needs) b.dataset.needs = '1';
        btns.push(b); return b;
    };
    wrap.appendChild(text);
    const later = () => ((shown.installed && shown.id !== HDPACK.id) || (!shown.installed && HDPACK.on) ? ' (used from the next start of the game)' : '');
    if (d) {
        wrap.appendChild(act('Choose file…', false, async () => {
            const r = await d.choose();
            if (!r) return ': not available';
            shown = r;
            return r.ok ? later() : r.cancelled ? '' : `: not installed, ${r.error}`;
        }));
        wrap.appendChild(act('Verify', true, async () => { const r = await hdPackVerify(); if (r) shown = r; return later(); }));
        wrap.appendChild(act('Remove', true, async () => { const r = await d.remove(); if (r) shown = r; return later(); }));
        d.status().then((st) => { if (st) { shown = st; extra = later(); paint(); } }).catch(() => {});
    } else if (HDPACK.on) {
        wrap.appendChild(act('Verify', true, async () => { const r = await hdPackVerify((f) => { extra = `: checking ${Math.floor(f * 100)} %`; paint(); }); shown = r; return ''; }));
    }
    // (round 26) the world expanse: the new land this city has from the pack, or what changes at the next start
    if (EXPANSE.on || EXPANSE.next) {
        const xp = document.createElement('span');
        xp.id = 'hdpack-expanse';
        xp.textContent = EXPANSE.on ? `new land round this city: ${EXPANSE.km2 ? `+${EXPANSE.km2} km²` : 'on'}${EXPANSE.next ? ` (${EXPANSE.next})` : ''}` : `(${EXPANSE.next})`;
        wrap.appendChild(xp);
    }
    paint();
    row('HD texture pack', wrap,
        d ? 'Optional. The game holds its most-seen surfaces as real 2048 px pictures and sharpens the others on this computer. The HD texture pack is one extra file with the real 2048 px pictures of those others. Choose file… checks it (every picture against its checksum) and copies it into the game\'s data folder; nothing is downloaded. The game is complete without it.'
            : `Optional: the real 2048 px pictures of the surfaces this build otherwise sharpens itself. In a browser the pack is read from the folder ${BASE} beside the page (unpack the pack file there with: node web/tools/hdpack.mjs unpack <pack file>). The game is complete without it.`);
}
