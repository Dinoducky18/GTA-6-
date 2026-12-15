// The Round 31 pack container: ONE file format for the four optional packs of every edition, and every check made on it.
// Pure: no page, no window, no node.js and no imports, so the game (src/assets/packs.js), the desktop app
// (desktop/packs.js, which stages a copy of this file as pack_format.mjs) and the pack tool (web/tools/packs/) all read
// a pack with the same code, and a pack is never checked two different ways.
//
// The four kinds (PACK_KINDS): content (more cities, missions, people), hd (sharper textures and models), opt
// (optimization: baked tables that make the game faster) and mp (multiplayer data). A pack is DATA ONLY: pictures,
// models, map and mission data, baked tables, animation clips, sound. Never code (no .js, .html, .wasm, .css, .svg):
// every feature's code ships in the game and switches on when its pack's data is there. The game runs without any pack.
//
// The file (numbers little-endian):
//   bytes 0-7     "SBSPACK1"
//   bytes 8-11    N, the length of the header in bytes (uint32)
//   bytes 12-...  the header, UTF-8 JSON:
//                 { format: 'sbs-pack', version: 1, kind, edition, game, build, title, indexHash, id, index }
//                   kind      one of PACK_KINDS                 edition  'full' | 'light' | 'mini'
//                   game      the game generation it was made for (PACK.GAME when it was built); a pack from a newer
//                             game is refused with "update the game first"
//                   build     the build it came from (the git commit, or 'local'); text only, shown in Settings
//                   index     { bytes, files: [{ path, bytes, sha256 }] }   (files in the order they are stored)
//                   indexHash SHA-256 (hex) of JSON.stringify(index); id = its first 16 characters
//   then          the files' bytes, one after the other, in the order of index.files (no gaps, nothing after them)
//
// A file's place in the pack is worked out from the index alone (packLayout): a reader opens the file, reads the
// header, and from then on reads ONE listed file at a time at its offset. A 395 MB pack is never read whole.
//
// Older packs (Round 24-30: .sbspack/.sbslook/.sbscontent for Light and Mini, .sbshdpack for the desktop) keep their
// own formats and loaders (src/assets/lookpack.js, desktop/hdpack.js): they still load as before.

export const PACK = {
    MAGIC: 'SBSPACK1', FORMAT: 'sbs-pack', VERSION: 1,
    // The game generation (the round): a pack records the one it was made for; this game reads packs up to its own.
    GAME: 31,
    // One extension for the four kinds: the header says which kind and edition a file is. (Needs Discussion: names)
    EXT: 'sbspk',
    MAX_HEADER: 8 * 1048576, MAX_FILES: 20000, MIN_FILE: 1,
    // a single file inside a pack: at most this many bytes (the game holds one file in memory while it reads it)
    MAX_FILE: 128 * 1048576,
};

export const PACK_KINDS = ['content', 'hd', 'opt', 'mp'];
export const PACK_EDITIONS = ['full', 'light', 'mini'];

// THE ONE TABLE of pack size limits, bytes, per edition and kind: the pack tool (web/build.mjs --packs), the build's
// messages, the browser's install check and the desktop app all read it. (Needs Discussion: the Light and Mini sizes
// are the proposed ones from the Round 31 rules.)
export const PACK_CAPS = {
    full: { content: 395000000, hd: 395000000, opt: 395000000, mp: 395000000 },
    light: { content: 23000000, hd: 23000000, opt: 23000000, mp: 23000000 },
    mini: { content: 8000000, hd: 8000000, opt: 8000000, mp: 8000000 },
};
export const packCap = (edition, kind) => (PACK_CAPS[edition] && PACK_CAPS[edition][kind]) || 0;

// Plain words for the Settings screen and the tool's messages.
export const PACK_INFO = {
    content: { name: 'Content pack', file: 'Content', adds: 'more places, missions, people and things to do' },
    hd: { name: 'HD pack', file: 'HD', adds: 'sharper textures, models and detail' },
    opt: { name: 'Optimization pack', file: 'Optimization', adds: 'ready-made data that lets the game run faster and load sooner' },
    mp: { name: 'Multiplayer pack', file: 'Multiplayer', adds: 'extra data for playing with friends (maps, modes and sounds for multiplayer)' },
};
const ED_WORD = { full: 'Full', light: 'Light', mini: 'Mini' };
export const editionWord = (e) => ED_WORD[e] || String(e);

// The file name the tool writes and the desktop app looks for first: SBS-HD-Pack-Full.sbspk
export const packFileName = (kind, edition) => `SBS-${PACK_INFO[kind].file}-Pack-${editionWord(edition)}.${PACK.EXT}`;

// Which pack edition a game edition reads: the desktop HD and Full games read the Full packs; Light reads Light's;
// Mini reads Mini's. 'lite' (the tests' build) reads Light's. (Needs Discussion: should Light also take Mini packs?)
export function packEditionOf(gameEdition) {
    if (gameEdition === 'hd' || gameEdition === 'full') return 'full';
    if (gameEdition === 'mini') return 'mini';
    if (gameEdition === 'light' || gameEdition === 'lite') return 'light';
    return '';
}

// Paths inside a pack: lower-case folder first, then up to five more parts; letters, digits, _ - and dots, no part
// starting with a dot (so no "..", no hidden names), no backslash, no drive letter, at most 200 characters.
export const PATH_RE = /^[a-z0-9][a-z0-9_-]{0,40}(\/[A-Za-z0-9_][A-Za-z0-9_.-]{0,119}){0,5}$/;
// The file kinds a pack may carry: data only. Anything else (scripts, pages, WebAssembly, style sheets, SVG) is refused.
export const DATA_EXT = new Set([
    'webp', 'png', 'jpg', 'jpeg', 'ktx2', 'basis', 'hdr', 'exr',      // pictures and GPU textures
    'glb', 'bin', 'gz', 'ao',                                         // models, raw numbers, gzipped data, baked shading
    'json', 'txt', 'md', 'csv',                                       // data and text (licences, credits)
    'ogg', 'opus', 'mp3', 'm4a', 'wav', 'flac',                       // sound
    'onnx',                                                           // a neural model's weights (the runtime is in the game)
]);
const SHA_RE = /^[0-9a-f]{64}$/;
const BUILD_RE = /^[A-Za-z0-9._:-]{1,64}$/;

export function packError(msg, code = 'bad') { const e = new Error(msg); e.sbspack = true; e.code = code; return e; }
const fail = packError;
const isInt = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
export const extOf = (p) => { const m = /\.([A-Za-z0-9]{1,8})$/.exec(p); return m ? m[1].toLowerCase() : ''; };

// Is this file name allowed in a pack? (the tool, the game and the desktop app ask the same question)
export function pathAllowed(p) {
    return typeof p === 'string' && p.length <= 200 && PATH_RE.test(p) && !p.includes('..') && DATA_EXT.has(extOf(p));
}

// What the first 12 bytes say: 'pack' (this format), 'look' (a Round 24-30 Light/Mini pack), 'hd' (a Round 22-30
// desktop HD pack) or '' (not a pack of this game).
export function sniff(head) {
    let m = '';
    for (let i = 0; i < 8 && i < head.length; i++) m += String.fromCharCode(head[i]);
    return m === PACK.MAGIC ? 'pack' : m === 'SBSLOOK1' ? 'look' : m === 'SBSHDPK1' ? 'hd' : '';
}

// The header's length from the first 12 bytes (Uint8Array) and the file's size, or throws (plain words).
export function headerLength(head, fileSize) {
    if (fileSize < 14 || head.length < 12) throw fail('the file is too short to be an SBS pack');
    const s = sniff(head);
    if (s === 'look') throw fail('this is an older Light/Mini pack (Round 24-30): it is read by the older pack loader', 'old-look');
    if (s === 'hd') throw fail('this is an older desktop HD texture pack (Round 22-30): it is read by the older pack loader', 'old-hd');
    if (s !== 'pack') throw fail('this is not an SBS pack', 'not-pack');
    const n = head[8] | (head[9] << 8) | (head[10] << 16) | (head[11] * 16777216);
    if (n < 2 || n > PACK.MAX_HEADER || 12 + n > fileSize) throw fail('the header length is wrong');
    return n;
}

// The parsed header object, checked. indexHash: the SHA-256 (hex) of JSON.stringify(h.index), worked out by the caller
// (the browser's is asynchronous, node's is not). want: { edition, kind } the reader expects (either may be left out).
// fileSize: the whole file's size, when known (then it must be exactly header + files: nothing cut off, nothing added).
// Returns the index. Throws with the reason in plain words; e.code says which check ('newer', 'edition', 'kind', 'cap' ...).
export function checkHeader(h, indexHash, want = {}, fileSize = -1, headerBytes = -1) {
    if (!h || typeof h !== 'object' || Array.isArray(h)) throw fail('the header is not an object');
    if (h.format !== PACK.FORMAT) throw fail('this is not an SBS pack', 'not-pack');
    if (!Number.isInteger(h.version) || h.version < 1) throw fail('the pack has no format version');
    if (h.version > PACK.VERSION) throw fail(`this pack uses a newer pack format (version ${h.version}; this game reads version ${PACK.VERSION}): update the game first`, 'newer');
    if (!Number.isInteger(h.game) || h.game < 1) throw fail('the pack does not say which game it was made for');
    if (h.game > PACK.GAME) throw fail(`this pack was made for a newer version of the game (round ${h.game}; this game is round ${PACK.GAME}): update the game first`, 'newer');
    if (!PACK_KINDS.includes(h.kind)) throw fail('this pack is of a kind this game does not know', 'kind');
    if (!PACK_EDITIONS.includes(h.edition)) throw fail('this pack is for an edition this game does not know', 'edition');
    if (want.kind && h.kind !== want.kind) throw fail(`this is the ${PACK_INFO[h.kind].name}, not the ${PACK_INFO[want.kind] ? PACK_INFO[want.kind].name : want.kind}`, 'kind');
    if (want.edition && h.edition !== want.edition) throw fail(`this ${PACK_INFO[h.kind].name} is for the ${editionWord(h.edition)} edition; this is the ${editionWord(want.edition)} edition (use the ${packFileName(h.kind, want.edition)} file)`, 'edition');
    if (typeof h.build !== 'string' || !BUILD_RE.test(h.build)) throw fail('the pack has no build id');
    if (h.title !== undefined && (typeof h.title !== 'string' || h.title.length > 200)) throw fail('the pack title is bad');
    const ix = h.index;
    if (!ix || typeof ix !== 'object' || Array.isArray(ix) || !Array.isArray(ix.files)) throw fail('the index is missing');
    if (typeof h.indexHash !== 'string' || !SHA_RE.test(h.indexHash)) throw fail('the index hash is missing');
    if (indexHash !== h.indexHash) throw fail('the index does not match its hash (the pack is damaged or was changed)');
    if (h.id !== h.indexHash.slice(0, 16)) throw fail('the pack id does not match the index');
    if (!ix.files.length || ix.files.length > PACK.MAX_FILES) throw fail(`the pack lists ${ix.files.length} files (1 to ${PACK.MAX_FILES} allowed)`);
    const cap = packCap(h.edition, h.kind);
    const seen = new Set();
    let total = 0;
    for (const f of ix.files) {
        if (!f || typeof f.path !== 'string') throw fail('a file has no path');
        if (!pathAllowed(f.path)) throw fail(`file name refused: ${JSON.stringify(f.path.slice(0, 120))} (data files only: pictures, models, sound, map and table data)`, 'path');
        const key = f.path.toLowerCase();                 // (Windows: names differing only in case are one file)
        if (seen.has(key)) throw fail(`file ${f.path} is listed twice`);
        seen.add(key);
        if (!isInt(f.bytes, PACK.MIN_FILE, PACK.MAX_FILE)) throw fail(`file ${f.path}: size ${String(f.bytes).slice(0, 20)} is outside 1 byte to ${PACK.MAX_FILE / 1048576} MB`);
        if (typeof f.sha256 !== 'string' || !SHA_RE.test(f.sha256)) throw fail(`file ${f.path}: no SHA-256`);
        total += f.bytes;
    }
    if (ix.bytes !== total) throw fail('the total size does not match the files');
    const whole = headerBytes >= 0 ? 12 + headerBytes + total : -1;
    if (fileSize >= 0 && whole >= 0 && fileSize !== whole) throw fail('the file is not as long as its index says (cut short or added to)');
    if ((whole >= 0 ? whole : total) > cap) throw fail(`the pack is ${((whole >= 0 ? whole : total) / 1e6).toFixed(1)} MB: a ${editionWord(h.edition)} ${PACK_INFO[h.kind].name} may be at most ${cap / 1e6} MB`, 'cap');
    return ix;
}

// Where each file is: Map(path -> { offset (from the start of the FILE), bytes, sha256 }).
export function packLayout(index, headerBytes) {
    const out = new Map();
    let at = 12 + headerBytes;
    for (const f of index.files) { out.set(f.path, { offset: at, bytes: f.bytes, sha256: f.sha256 }); at += f.bytes; }
    return out;
}

// A file's first bytes against its kind, where the kind has a signature. Throws with the reason.
export function checkContent(p, b) {
    const s = (i, n) => { let o = ''; for (let k = 0; k < n && i + k < b.length; k++) o += String.fromCharCode(b[i + k]); return o; };
    const ext = extOf(p);
    if (ext === 'webp' && (b.length < 16 || s(0, 4) !== 'RIFF' || s(8, 4) !== 'WEBP')) throw fail(`file ${p} is not a WebP picture`);
    if (ext === 'png' && (b.length < 8 || b[0] !== 0x89 || s(1, 3) !== 'PNG')) throw fail(`file ${p} is not a PNG picture`);
    if ((ext === 'jpg' || ext === 'jpeg') && (b.length < 3 || b[0] !== 0xff || b[1] !== 0xd8)) throw fail(`file ${p} is not a JPEG picture`);
    if (ext === 'ktx2' && (b.length < 12 || b[0] !== 0xab || s(1, 6) !== 'KTX 20')) throw fail(`file ${p} is not a KTX2 texture`);
    if (ext === 'glb' && (b.length < 20 || s(0, 4) !== 'glTF')) throw fail(`file ${p} is not a glTF model`);
    if (ext === 'gz' && (b.length < 18 || b[0] !== 0x1f || b[1] !== 0x8b)) throw fail(`file ${p} is not gzip data`);
    if (ext === 'ogg' && s(0, 4) !== 'OggS') throw fail(`file ${p} is not Ogg sound`);
    if (ext === 'json') {
        if (b.includes(0)) throw fail(`file ${p} is not text`);
        try { JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(b)); } catch (e) { throw fail(`file ${p} is not JSON that reads`); }
    }
    if ((ext === 'txt' || ext === 'md' || ext === 'csv') && b.includes(0)) throw fail(`file ${p} is not text`);
}

// The header object a pack tool writes (the index already made). For the tool and the tests.
export function makeHeader({ kind, edition, game = PACK.GAME, build = 'local', title }, index, indexHash) {
    const h = { format: PACK.FORMAT, version: PACK.VERSION, kind, edition, game, build };
    if (title) h.title = title;
    return { ...h, indexHash, id: indexHash.slice(0, 16), index };
}
