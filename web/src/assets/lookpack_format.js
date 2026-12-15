// The Look pack's file format and every check made on it (round 24). Pure: no page, no window, no node.js, so the
// game (src/assets/lookpack.js) and the pack builder (web/tools/lookpack.mjs) read a pack with the same code and a
// pack is never checked two different ways. Modelled on the desktop HD pack (desktop/hdpack.js): the same layout,
// another magic, another name pattern, and caps sized for e-mail.
//
// The file (numbers little-endian):
//   bytes 0-7     "SBSLOOK1"
//   bytes 8-11    N, the length of the header in bytes (uint32)
//   bytes 12-...  the header, UTF-8 JSON: { format: 'sbs-look-pack', version: 1, kind, id, indexHash, index }
//                 kind: 'look' (the Look pack: pictures, props, car shading) or 'content' (the Content pack: the other
//                 cities' map data and the people pack); both kinds share this layout, these checks and one store
//                 indexHash = SHA-256 (hex) of JSON.stringify(index); id = its first 16 characters
//   then          the files' bytes, one after the other, in the order of index.files
//
// index = {
//   bytes,                                   the files' total length
//   files:   [{ path, bytes, sha256 }]       path: a/<name>.webp | a/<name>.glb | ao/<car>.ao (nothing else)
//   sets:    [{ id, use, cls, tile, gray, avg, rough, small: {res,nor,ar}, std: {res,nor,ar} | null,
//               maps: { col, nor, ar } }]   each map: 'small', 'std' or null (the version in the pack; null: not in it)
//   atlases: [{ use, id, res }]              a/<id>.webp
//   models:  [{ id, objects, lazy? }]        a/<id>.glb
//   detail:  { id, res, ... } | null         a/<id>.webp
//   cars:    [id]                            ao/<id>.ao, the baked shading of the generated car bodies
// }
// Content pack: index = { bytes, files, cities: [id], people: [name] }
//   city/<id>.bin.gz          a city's map data (gzip), id one of CONTENT_CITIES
//   people/<name>.<webp|glb|json|bin>   the people pack's files (the build's web/assets/people and web/models/people)
// Every file must belong to an entry and every entry's files must be there: nothing unlisted is ever stored.

import { PACK_CAPS } from './pack_format.js';      // (round 31: the one table of pack size limits)

export const LOOK = {
    MAGIC: 'SBSLOOK1', FORMAT: 'sbs-look-pack', VERSION: 1, EXT: 'sbslook', FILE: 'SBS-Look-Pack.sbslook',
    CONTENT_EXT: 'sbscontent', CONTENT_FILE: 'SBS-Content-Pack.sbscontent',
    PACK_EXT: 'sbspack', PACK_FILE: 'SBS-Pack.sbspack',        // (round 26: the one pack, Look and Content in one file, kind 'pack')
    // The whole file, bytes (Gmail takes 25 MB a message; the owner's limit). THE ONE PLACE the pack size limit is set: the
    // pack tool (web/tools/lookpack.mjs), the build's messages and the game's check when a player loads a pack all read it.
    // (round 30: the owner set it to 23 MB)
    // (round 31: read from pack_format.js PACK_CAPS, the one table for every pack; a Light pack's cap, 23,000,000 bytes)
    CAP: PACK_CAPS.light.content,
    MAX_HEADER: 2 * 1048576, MAX_FILE: 16 * 1048576, MIN_FILE: 12, MAX_FILES: 1200,
};
const NAME_RE = /^[A-Za-z0-9_-]{1,80}$/;
const USE_RE = /^[A-Za-z0-9]{1,40}$/;
const SHA_RE = /^[0-9a-f]{64}$/;
const SIZES = new Set([0, 64, 128, 256, 512, 1024, 2048]);
export const PATH_RE = /^(a\/[A-Za-z0-9_-]{1,80}\.(webp|glb)|ao\/[A-Za-z0-9_-]{1,80}\.ao)$/;
export const CONTENT_PATH_RE = /^(city\/[a-z]{1,20}\.bin\.gz|people\/[A-Za-z0-9_-]{1,80}\.(webp|glb|json|bin|bin\.gz))$/;      // (round 26: people/people.bin.gz, the meshes gzipped, in the one pack)
// the cities a Content pack may carry (core/city.js CITY_IDS without Miami, which Light carries and Mini never draws)
export const CONTENT_CITIES = ['newyork', 'atlanta', 'losangeles', 'lasvegas', 'houston', 'chicago', 'sanfrancisco', 'neworleans', 'seattle'];
export const KINDS = { look: 'Look pack', content: 'Content pack', pack: 'SBS pack' };

export function lookError(msg) { const e = new Error(msg); e.lookpack = true; return e; }
const fail = lookError;
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const isInt = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;

// The header's length from the first 12 bytes (Uint8Array), or throws.
export function headerLength(head, fileSize) {
    if (fileSize < 14 || head.length < 12) throw fail('the file is too short to be a Look pack');
    let m = '';
    for (let i = 0; i < 8; i++) m += String.fromCharCode(head[i]);
    if (m !== LOOK.MAGIC) throw fail(m.startsWith('SBSHDPK') ? 'this is the desktop HD texture pack, not a Look or Content pack (the HD pack is for the desktop app only)' : 'this is not an SBS Look or Content pack');
    const n = head[8] | (head[9] << 8) | (head[10] << 16) | (head[11] * 16777216);
    if (n < 2 || n > LOOK.MAX_HEADER || 12 + n > fileSize) throw fail('the header length is wrong');
    if (fileSize > LOOK.CAP) throw fail(`the file is larger than ${LOOK.CAP / 1e6} MB`);
    return n;
}

function sizes(o, what) {
    if (!o || typeof o !== 'object') throw fail(`${what}: sizes missing`);
    for (const k of ['res', 'nor', 'ar']) if (!SIZES.has(o[k])) throw fail(`${what}: bad size`);
    if (!o.res) throw fail(`${what}: no colour size`);
}

// The parsed header object, checked. indexHash: the SHA-256 (hex) of JSON.stringify(h.index), worked out by the caller
// (the browser's is asynchronous). Returns the index. Throws with the reason in plain words.
export function checkHeader(h, indexHash) {
    if (!h || typeof h !== 'object' || Array.isArray(h)) throw fail('the header is not an object');
    if (h.format !== LOOK.FORMAT) throw fail('this is not an SBS Look or Content pack');
    if (h.version !== LOOK.VERSION) throw fail(`pack version ${String(h.version).slice(0, 12)}: this game reads version ${LOOK.VERSION}`);
    if (h.kind !== 'look' && h.kind !== 'content' && h.kind !== 'pack') throw fail('this pack is of a kind this game does not know');
    const content = h.kind === 'content';
    const ix = h.index;
    if (!ix || typeof ix !== 'object' || !Array.isArray(ix.files)) throw fail('the index is missing');
    if (h.kind === 'pack') {
        // (round 26) the one pack: the Look pack's index and the Content pack's in one, each half checked as its own kind
        if (!Array.isArray(ix.sets) || !Array.isArray(ix.atlases) || !Array.isArray(ix.models) || !Array.isArray(ix.cars) || !Array.isArray(ix.cities) || !Array.isArray(ix.people)) throw fail('the index is missing');
        if (typeof h.indexHash !== 'string' || !SHA_RE.test(h.indexHash)) throw fail('the index hash is missing');
        if (indexHash !== h.indexHash) throw fail('the index does not match its hash');
        if (h.id !== h.indexHash.slice(0, 16)) throw fail('the pack id does not match the index');
        if (!ix.files.length || ix.files.length > LOOK.MAX_FILES) throw fail(`the pack lists ${ix.files.length} files (1 to ${LOOK.MAX_FILES} allowed)`);
        for (const f of ix.files) if (!f || typeof f.path !== 'string' || !(PATH_RE.test(f.path) || CONTENT_PATH_RE.test(f.path))) throw fail(`file name refused: ${JSON.stringify(String(f && f.path).slice(0, 120))}`);
        const sum = (a) => a.reduce((n, f) => n + (Number.isInteger(f.bytes) ? f.bytes : 0), 0);
        const lf = ix.files.filter((f) => PATH_RE.test(f.path)), cf = ix.files.filter((f) => CONTENT_PATH_RE.test(f.path));
        if (sum(ix.files) !== ix.bytes) throw fail('the total size does not match the files');
        if (lf.length) checkIndex({ ...ix, files: lf, bytes: sum(lf) }, false);
        else if (ix.sets.length || ix.atlases.length || ix.models.length || ix.cars.length || ix.detail) throw fail('the look half lists entries without files');
        if (cf.length) checkIndex({ ...ix, files: cf, bytes: sum(cf) }, true);
        else if (ix.cities.length || ix.people.length) throw fail('the content half lists entries without files');
        return ix;
    }
    if (content ? (!Array.isArray(ix.cities) || !Array.isArray(ix.people)) : (!Array.isArray(ix.sets) || !Array.isArray(ix.atlases) || !Array.isArray(ix.models) || !Array.isArray(ix.cars))) throw fail('the index is missing');
    if (typeof h.indexHash !== 'string' || !SHA_RE.test(h.indexHash)) throw fail('the index hash is missing');
    if (indexHash !== h.indexHash) throw fail('the index does not match its hash');
    if (h.id !== h.indexHash.slice(0, 16)) throw fail('the pack id does not match the index');
    return checkIndex(ix, content);
}
// (round 26) the files and entries of one kind's index (also each half of the one pack)
export function checkIndex(ix, content) {
    if (!ix.files.length || ix.files.length > LOOK.MAX_FILES) throw fail(`the pack lists ${ix.files.length} files (1 to ${LOOK.MAX_FILES} allowed)`);
    // the files
    const byPath = new Map();
    let total = 0;
    for (const f of ix.files) {
        if (!f || typeof f.path !== 'string') throw fail('a file has no path');
        if (!(content ? CONTENT_PATH_RE : PATH_RE).test(f.path)) throw fail(`file name refused: ${JSON.stringify(f.path.slice(0, 120))} (${content ? 'only city/<name>.bin.gz and people/<name>.webp|glb|json|bin' : 'only a/<name>.webp, a/<name>.glb and ao/<name>.ao'} are allowed)`);
        const key = f.path.toLowerCase();
        if (byPath.has(key)) throw fail(`file ${f.path} is listed twice`);
        if (!isInt(f.bytes, LOOK.MIN_FILE, LOOK.MAX_FILE)) throw fail(`file ${f.path}: size ${String(f.bytes).slice(0, 20)} is outside ${LOOK.MIN_FILE} bytes to ${LOOK.MAX_FILE / 1048576} MB`);
        if (typeof f.sha256 !== 'string' || !SHA_RE.test(f.sha256)) throw fail(`file ${f.path}: no SHA-256`);
        byPath.set(key, { f, used: false });
        total += f.bytes;
    }
    if (total > LOOK.CAP) throw fail(`the files add up to more than ${LOOK.CAP / 1e6} MB`);
    if (ix.bytes !== total) throw fail('the total size does not match the files');
    const need = (p, what) => { const e = byPath.get(p.toLowerCase()); if (!e) throw fail(`${what}: its file ${p} is missing`); e.used = true; };
    if (content) {
        const seen = new Set();
        for (const c of ix.cities) {
            if (typeof c !== 'string' || !CONTENT_CITIES.includes(c) || seen.has(c)) throw fail(`a city entry is bad: ${JSON.stringify(String(c).slice(0, 30))}`);
            seen.add(c); need(`city/${c}.bin.gz`, `city ${c}`);
        }
        for (const n of ix.people) {
            if (typeof n !== 'string' || !/^[A-Za-z0-9_-]{1,80}\.(webp|glb|json|bin|bin\.gz)$/.test(n) || seen.has('p:' + n)) throw fail('a people entry is bad');
            seen.add('p:' + n); need(`people/${n}`, 'the people pack');
        }
        if (ix.people.length && !(ix.people.includes('people.json') && (ix.people.includes('people.bin') || ix.people.includes('people.bin.gz')))) throw fail('the people pack is incomplete (people.json and people.bin are needed)');
        for (const { f, used } of byPath.values()) if (!used) throw fail(`file ${f.path} belongs to nothing in the index`);
        return ix;
    }
    // the entries
    const ids = new Set(), uses = new Set();
    for (const s of ix.sets) {
        if (!s || typeof s.id !== 'string' || !NAME_RE.test(s.id) || typeof s.use !== 'string' || !USE_RE.test(s.use)) throw fail('a texture set has a bad name');
        if (ids.has(s.id) || uses.has(s.use)) throw fail(`texture set ${s.id} is listed twice`);
        ids.add(s.id); uses.add(s.use);
        if (typeof s.cls !== 'string' || !USE_RE.test(s.cls)) throw fail(`texture set ${s.id}: bad class`);
        if (!num(s.tile, 0.1, 100) || !num(s.rough, 0, 1) || typeof s.gray !== 'boolean' || !Array.isArray(s.avg) || s.avg.length !== 3 || !s.avg.every((v) => num(v, 0, 1))) throw fail(`texture set ${s.id}: bad numbers`);
        sizes(s.small, `texture set ${s.id}`);
        if (s.std !== null) sizes(s.std, `texture set ${s.id}`);
        const M = s.maps;
        if (!M || typeof M !== 'object') throw fail(`texture set ${s.id}: no maps`);
        for (const k of ['col', 'nor', 'ar']) {
            const v = M[k];
            if (v !== null && v !== 'small' && v !== 'std') throw fail(`texture set ${s.id}: bad ${k}`);
            if (v === 'std' && !s.std) throw fail(`texture set ${s.id}: ${k} without its sizes`);
            if (v) need(`a/${s.id}_${k}.webp`, `texture set ${s.id}`);
        }
        if (!M.col && (M.nor || M.ar)) throw fail(`texture set ${s.id}: maps without a colour map`);
    }
    for (const a of ix.atlases) {
        if (!a || typeof a.id !== 'string' || !NAME_RE.test(a.id) || typeof a.use !== 'string' || !USE_RE.test(a.use) || !SIZES.has(a.res) || !a.res) throw fail('a cut-out sheet has a bad entry');
        if (ids.has(a.id)) throw fail(`${a.id} is listed twice`);
        ids.add(a.id); need(`a/${a.id}.webp`, `cut-out sheet ${a.id}`);
    }
    for (const m of ix.models) {
        if (!m || typeof m.id !== 'string' || !NAME_RE.test(m.id) || !Array.isArray(m.objects) || m.objects.length > 64) throw fail('a model has a bad entry');
        if (ids.has(m.id)) throw fail(`${m.id} is listed twice`);
        for (const o of m.objects) if (!o || typeof o.name !== 'string' || o.name.length > 80 || !Array.isArray(o.size) || !Array.isArray(o.tris)) throw fail(`model ${m.id}: bad parts`);
        ids.add(m.id); need(`a/${m.id}.glb`, `model ${m.id}`);
    }
    if (ix.detail !== null && ix.detail !== undefined) {
        const d = ix.detail;
        if (!d || typeof d.id !== 'string' || !NAME_RE.test(d.id) || !SIZES.has(d.res) || !d.res) throw fail('the detail masks have a bad entry');
        if (ids.has(d.id)) throw fail(`${d.id} is listed twice`);
        need(`a/${d.id}.webp`, 'the detail masks');
    }
    const cars = new Set();
    for (const c of ix.cars) {
        if (typeof c !== 'string' || !NAME_RE.test(c) || cars.has(c)) throw fail('a car entry is bad');
        cars.add(c); need(`ao/${c}.ao`, `car shading ${c}`);
    }
    for (const { f, used } of byPath.values()) if (!used) throw fail(`file ${f.path} belongs to nothing in the index`);
    return ix;
}

// A file's first bytes against its kind. Throws with the reason.
export function checkContent(path, b) {
    const s = (i, n) => { let o = ''; for (let k = 0; k < n; k++) o += String.fromCharCode(b[i + k]); return o; };
    if (path.endsWith('.webp')) { if (b.length < 16 || s(0, 4) !== 'RIFF' || s(8, 4) !== 'WEBP') throw fail(`file ${path} is not a WebP picture`); return; }
    if (path.endsWith('.glb')) { if (b.length < 20 || s(0, 4) !== 'glTF') throw fail(`file ${path} is not a glTF model`); return; }
    if (path.endsWith('.gz')) { if (b.length < 18 || b[0] !== 0x1f || b[1] !== 0x8b || b[2] !== 8) throw fail(`file ${path} is not gzip map data`); return; }
    if (path.endsWith('.json')) { if (b.includes(0)) throw fail(`file ${path} is not text`); try { JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(b)); } catch (e) { throw fail(`file ${path} is not JSON that reads`); } return; }
    if (path.endsWith('.bin')) return;      // (raw numbers: only its SHA-256 can be checked)
    if (path.endsWith('.ao')) { if (b.length < 4 || (b[0] & 0x0f) !== 8 || ((b[0] << 8) | b[1]) % 31 !== 0) throw fail(`file ${path} is not car shading data`); return; }
    throw fail(`file ${path}: unknown kind`);
}

// SHA-256 in plain JavaScript (FIPS 180-4), for a browser that has no crypto.subtle on a page opened from disk.
// Uint8Array -> hex. About 100-200 MB a second.
const K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
export function sha256Hex(data) {
    const len = data.length, total = ((len + 9 + 63) >> 6) << 6;
    const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const W = new Uint32Array(64), tail = new Uint8Array(128);
    const full = len >> 6, rest = len - (full << 6);
    tail.set(data.subarray(full << 6));
    tail[rest] = 0x80;
    const tailLen = total - (full << 6), bits = len * 8;
    const hi = Math.floor(bits / 4294967296), lo = bits >>> 0;
    tail[tailLen - 8] = hi >>> 24; tail[tailLen - 7] = hi >>> 16; tail[tailLen - 6] = hi >>> 8; tail[tailLen - 5] = hi;
    tail[tailLen - 4] = lo >>> 24; tail[tailLen - 3] = lo >>> 16; tail[tailLen - 2] = lo >>> 8; tail[tailLen - 1] = lo;
    const block = (src, o) => {
        for (let i = 0; i < 16; i++, o += 4) W[i] = (src[o] << 24) | (src[o + 1] << 16) | (src[o + 2] << 8) | src[o + 3];
        for (let i = 16; i < 64; i++) {
            const a = W[i - 15], b = W[i - 2];
            W[i] = (((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3)) + W[i - 16] + (((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10)) + W[i - 7];
        }
        let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
        for (let i = 0; i < 64; i++) {
            const t1 = (h + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
            const t2 = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
            h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
        }
        H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
    };
    for (let i = 0; i < full; i++) block(data, i << 6);
    for (let o = 0; o < tailLen; o += 64) block(tail, o);
    let out = '';
    for (let i = 0; i < 8; i++) out += H[i].toString(16).padStart(8, '0');
    return out;
}
