// The Look pack (round 24): one optional file that makes the Light and Mini editions look better. Light and Mini are
// e-mailed (Gmail takes 25 MB a message), so they carry few or no textures; the pack is a second file of at most
// 22 MB that the player chooses in Settings ("Look pack": Choose file). It is never downloaded: there is no network
// code here, and the file picker is the only way in.
//
// What it holds and how it is built: web/tools/lookpack.mjs. Its format and every check: ./lookpack_format.js.
//
// Install (Settings, Choose file): the whole file is read and checked before anything is stored: its header and the
// header's own hash, every file's name, size, kind and SHA-256 against the pack's index. A file that fails any check
// is refused with the reason in plain words and the pack already installed (if any) stays as it was. A good pack is
// kept in the browser's IndexedDB ("sbs-look-pack"), so it is there at the next start, from a page opened from disk
// too. It takes effect from the next start of the game ("Restart now").
//
// Start (main.js, before anything reads an asset): lookStart() reads the stored pack and checks every file's SHA-256
// again (a damaged store is not used: the game starts as it would without a pack and Settings says why). Then:
//   - the baked shading of the car bodies goes where the build would have put it (window.__NH_CAR_AO);
//   - world/pbr/pbr.js calls lookApply(tier, T) before it reads the textures: the pack's texture sets, cut-out
//     sheets, props, trees and detail masks are laid over the page's own asset index (store.js setAssetOverlay):
//       Mini: the pack is the whole index (Mini carries no assets of its own);
//       Light: the sets and props Light lacks are added; a picture Light has is replaced by the pack's sharper one
//       only where it is drawn larger at the quality the game starts with, and never so that one of Light's texture
//       arrays grows (but the most-seen surfaces' at Ultra). At Very low and Low none of Light's own pictures change.
//       Mini skips the parts in MINI_SKIP.
// Without a pack nothing here runs and the game is exactly as it was.

import { LOOK, KINDS, CONTENT_CITIES, headerLength, checkHeader, checkIndex, checkContent, sha256Hex, lookError } from './lookpack_format.js';
import { lookFromPacks } from './packs.js';
import { setAssetOverlay } from './store.js';
import { CITY, chooseCity, PACK_CITIES_KEY, PACK_REGION } from '../core/city.js';

const DB = 'sbs-look-pack', STORE = 'pack';        // (one store; the key is the pack's kind: 'look' or 'content')
const ED = typeof window !== 'undefined' ? window.__NH_EDITION : '';
export const LOOK_EDITIONS = ['light', 'mini'];
export const lookEdition = () => LOOK_EDITIONS.includes(ED);
// (Mini only) parts of the pack the Mini edition leaves out, measured too costly for what they show (REPORT-sbs-r24-lookpack.md,
// software drawing, median frame on a Downtown drive): the 40 extra surfaces (+11 % on top of the textures: they switch on the
// ground's and roads' extra layers in the shaders) and the detail masks (+6 %). Kept: the textures, trees, props, car shading.
export const MINI_SKIP = new Set(['xsets', 'detail']);

// The state the Settings row and the tests read (window.__NH_LOOKPACK).
export const LP = {
    edition: lookEdition(), stored: false, on: false, id: '', sets: 0, files: 0, bytes: 0, size: 0, verified: false, problem: '',
    startMs: 0, applied: null, cars: 0,
};
// The Content pack's state (window.__NH_CONTENTPACK).
export const CP = { stored: false, on: false, id: '', files: 0, bytes: 0, size: 0, verified: false, problem: '', startMs: 0, cities: [], city: '', people: false, peopleOn: false, back: false };
if (typeof window !== 'undefined') { window.__NH_LOOKPACK = LP; window.__NH_CONTENTPACK = CP; }

let attempts = 0;           // finished Choose file attempts (the row's data-n: the tests wait on it)
let packFiles = null;       // path -> Uint8Array (this start's pack, until the textures are read)
let packIndex = null;

// ---- IndexedDB
function idbOpen() {
    return new Promise((resolve, reject) => {
        let req;
        try { req = indexedDB.open(DB, 1); } catch (e) { reject(e); return; }
        req.onupgradeneeded = () => { const db = req.result; if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE); };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('IndexedDB refused'));
        req.onblocked = () => reject(new Error('IndexedDB blocked'));
    });
}
function idbDo(mode, fn) {
    return idbOpen().then((db) => new Promise((resolve, reject) => {
        let out;
        const t = db.transaction(STORE, mode), s = t.objectStore(STORE);
        try { out = fn(s); } catch (e) { db.close(); reject(e); return; }
        t.oncomplete = () => { db.close(); resolve(out && 'result' in out ? out.result : out); };
        t.onerror = () => { db.close(); reject(t.error || new Error('the browser could not store the pack')); };
        t.onabort = () => { db.close(); reject(t.error || new Error('the browser could not store the pack')); };
    }));
}
const storeWords = (e) => {
    const n = (e && (e.name || '')) + ' ' + (e && e.message || '');
    if (/quota/i.test(n)) return 'the browser has no room to keep it (free some disk space, or allow this page more storage)';
    return 'this browser will not keep it (a private window, or site data is blocked for pages opened from disk)';
};

// ---- checking
const subtle = () => (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function' ? crypto.subtle : null);
async function sha(u8) {
    const s = subtle();
    if (s) {
        try { const d = new Uint8Array(await s.digest('SHA-256', u8)); let o = ''; for (const b of d) o += b.toString(16).padStart(2, '0'); return o; } catch (e) { /* the plain one below */ }
    }
    return sha256Hex(u8);
}
const yieldNow = () => new Promise((r) => setTimeout(r, 0));

// Checks a whole pack (Uint8Array). Returns { header, index, files: Map(path -> Uint8Array view) } or throws (plain words).
export async function checkPack(buf, progress = null) {
    const n = headerLength(buf.subarray(0, 12), buf.length);
    let header;
    try { header = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buf.subarray(12, 12 + n))); } catch (e) { throw lookError('the header cannot be read'); }
    const ixHash = header && header.index ? await sha(new TextEncoder().encode(JSON.stringify(header.index))) : '';
    const index = checkHeader(header, ixHash);
    if (12 + n + index.bytes !== buf.length) throw lookError('the file is not as long as its index says (cut short or added to)');
    const files = new Map();
    let at = 12 + n, done = 0, last = performance.now();
    for (const f of index.files) {
        const b = buf.subarray(at, at + f.bytes);
        at += f.bytes;
        checkContent(f.path, b);
        if (await sha(b) !== f.sha256) throw lookError(`file ${f.path} is damaged or altered (its SHA-256 does not match the pack's index)`);
        files.set(f.path, b);
        done += f.bytes;
        // (a breath for the page about every 100 ms, not after each file: a slow title screen takes a frame per breath)
        if (progress && performance.now() - last > 100) { progress(done / index.bytes); await yieldNow(); last = performance.now(); }
    }
    return { header, index, files };
}
const readFile = (file) => (file.arrayBuffer ? file.arrayBuffer() : new Response(file).arrayBuffer());

// ---- Settings: install and remove. Each resolves to { ok, error?, kind?, ...status }.
// One Choose file takes either kind: the pack's own header says which it is, and it is stored under that kind
// (a second pack of the same kind replaces the first only once it has passed every check).
export async function lookInstall(file, progress = null) {
    if (!file) return { ok: false, cancelled: true };
    if (!lookEdition()) return { ok: false, error: 'the packs are for the Light and Mini editions' };
    if (typeof indexedDB === 'undefined') return { ok: false, error: storeWords(null) };
    if (file.size > LOOK.CAP) return { ok: false, error: `this file is ${(file.size / 1e6).toFixed(1)} MB: a pack is at most ${LOOK.CAP / 1e6} MB` };
    let checked, buf;
    try {
        buf = new Uint8Array(await readFile(file));
        checked = await checkPack(buf, progress);
    } catch (e) {
        return { ok: false, error: e && e.lookpack ? e.message : `the file could not be read (${(e && e.message) || e})` };
    }
    const kind = checked.header.kind, ix = checked.index;
    const one = kind === 'pack';
    const rec = { kind, id: checked.header.id, size: buf.length, sets: kind !== 'content' ? ix.sets.length : 0, cities: kind !== 'look' ? ix.cities.slice() : [], people: kind !== 'look' ? ix.people.length > 0 : false,
        files: ix.files.length, bytes: ix.bytes, added: Date.now(), blob: new Blob([buf]) };
    try {
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
        // (round 26) the one pack: its file kept once under 'pack', and both kinds point at it (it takes the place of
        // the two older packs; each half can be removed on its own)
        if (one) {
            const { blob, ...meta } = rec;
            await idbDo('readwrite', (s) => { s.put(rec, 'pack'); s.put({ ...meta, ref: 'pack' }, 'look'); return s.put({ ...meta, ref: 'pack' }, 'content'); });
        } else await idbDo('readwrite', (s) => s.put(rec, kind));
    } catch (e) {
        return { ok: false, error: `not installed: ${storeWords(e)}` };
    }
    if (kind !== 'look') setPackCities(rec.cities);
    return { ok: true, kind, status: await lookStatus() };
}
export async function lookRemove(kind = 'look') {
    try {
        await idbDo('readwrite', (s) => s.delete(kind));
        // (round 26) the one pack's file goes once neither half points at it
        const other = await idbDo('readonly', (s) => s.get(kind === 'look' ? 'content' : 'look'));
        if (!(other && other.ref === 'pack')) await idbDo('readwrite', (s) => s.delete('pack'));
    } catch (e) { return { ok: false, error: storeWords(e) }; }
    if (kind === 'content') setPackCities([]);
    return { ok: true, kind, status: await lookStatus() };
}
// (core/city.js reads the Content pack's cities before any code runs: the list is kept beside the pack)
function setPackCities(list) {
    try { if (list.length) localStorage.setItem(PACK_CITIES_KEY, JSON.stringify(list)); else localStorage.removeItem(PACK_CITIES_KEY); } catch (e) { /* storage refused: the cities stay out */ }
}
// What is stored now, by kind (not what this start uses: LP / CP). { look: {...}, content: {...} }
export async function lookStatus() {
    const none = (note) => ({ look: { installed: false, note }, content: { installed: false, note } });
    if (typeof indexedDB === 'undefined') return none(storeWords(null));
    try {
        const out = {};
        for (const kind of ['look', 'content']) {
            const r = await idbDo('readonly', (s) => s.get(kind));
            out[kind] = r && (r.blob || r.ref) ? { installed: true, id: r.id, sets: r.sets, cities: r.cities || [], people: !!r.people, files: r.files, bytes: r.bytes, size: r.size } : { installed: false };
        }
        return out;
    } catch (e) { return none(storeWords(e)); }
}

// ---- start
// main.js, before the people, the car shading, the map and the textures are read. Never throws: any trouble leaves the
// game as without that pack. settings: core/settings.js (packPeople: the Content pack's people On or Off).
export async function lookStart(settings = {}) {
    if (!lookEdition() || typeof indexedDB === 'undefined') return LP;
    let onePack = null;
    for (const [kind, S] of [['look', LP], ['content', CP]]) {
        const t0 = performance.now();
        let rec = null;
        try { rec = await idbDo('readonly', (s) => s.get(kind)); } catch (e) { rec = null; }
        // (round 26) a half of the one pack: its file is kept once, under 'pack' (read and checked once for both halves)
        let shared = null;
        if (rec && rec.ref === 'pack') { if (!onePack) { try { onePack = { rec: await idbDo('readonly', (s) => s.get('pack')) }; } catch (e) { onePack = { rec: null }; } } rec = onePack.rec; shared = onePack; }
        if (rec && rec.blob) {
            S.stored = true; S.id = rec.id || ''; S.size = rec.size || 0;
            try {
                let c, buf;
                if (shared && shared.c) { c = shared.c; buf = shared.buf; } else { buf = new Uint8Array(await readFile(rec.blob)); c = await checkPack(buf); if (shared) { shared.c = c; shared.buf = buf; } }
                if (c.header.kind !== kind && c.header.kind !== 'pack') throw lookError('the stored pack is of the wrong kind');
                // (each file copied out on its own: the 22 MB buffer goes as soon as this returns, and each file's bytes go
                // once its one reader has taken them)
                const files = new Map();
                for (const [p, b] of c.files) if (c.header.kind !== 'pack' || (kind === 'look' ? !/^(city|people)\//.test(p) : /^(city|people)\//.test(p))) files.set(p, b.slice());
                Object.assign(S, { on: true, verified: true, id: c.header.id, files: c.index.files.length, bytes: c.index.bytes, size: buf.length });
                if (kind === 'look') { packFiles = files; packIndex = c.index; LP.sets = c.index.sets.length; applyCars(); } else applyContent(c.index, files, settings);
            } catch (e) {
                S.problem = e && e.lookpack ? e.message : `could not be read (${(e && e.message) || e})`;
            }
        } else {
            // (round 31) no older pack of this kind: the Round 31 HD pack (look/...) or Content pack (city/..., people/...)
            // carries the same data. Each file was read and checked by packs.js; the older index's rules are checked again here.
            try {
                const nb = await lookFromPacks(kind, CONTENT_CITIES);
                if (nb) {
                    checkIndex(nb.index, kind === 'content');
                    Object.assign(S, { stored: true, on: true, verified: true, id: nb.id, files: nb.index.files.length, bytes: nb.index.bytes, size: nb.index.bytes, fromPack: true });
                    if (kind === 'look') { packFiles = nb.files; packIndex = { cars: [], atlases: [], models: [], sets: [], ...nb.index }; LP.sets = packIndex.sets.length; applyCars(); } else applyContent(nb.index, nb.files, settings);
                }
            } catch (e) { S.problem = e && (e.lookpack || e.sbspack) ? e.message : `could not be read (${(e && e.message) || e})`; }
        }
        S.startMs = Math.round(performance.now() - t0);
    }
    // the Content pack's cities: the list core/city.js read must be what the pack holds; a city this start needs and
    // the pack does not give (removed, damaged) sends the game back to Miami (the page loads again there)
    if (CP.gunzip) { try { await CP.gunzip; } catch (e) { CP.problem = 'the people could not be unpacked'; window.__NH_PACK_PEOPLE = null; CP.peopleOn = false; } CP.gunzip = null; }
    if (!CP.on) setPackCities([]); else setPackCities(CP.cities);
    // (round 31: a region of the new Content pack is not this pack's to give: world/miami/data.js reads it, and goes back itself)
    if (CITY !== 'miami' && !PACK_REGION && !(typeof window !== 'undefined' && window.__NH_PACK_CITY && window.__NH_PACK_CITY.id === CITY) && !document.getElementById('nh-city-' + CITY)) {
        CP.back = true;
        chooseCity('miami');
        return new Promise(() => {});            // (the page is loading again)
    }
    return LP;
}

// The Content pack at the start: this start's city (only the one played is kept) and, unless switched off, the people.
function applyContent(ix, files, settings) {
    CP.cities = ix.cities.slice();
    if (CITY !== 'miami' && ix.cities.includes(CITY)) { window.__NH_PACK_CITY = { id: CITY, gz: files.get(`city/${CITY}.bin.gz`) }; CP.city = CITY; }
    CP.people = ix.people.length > 0;
    // (people: 'on' or 'off' by hand; 'auto' is on in Light and off in Mini, where they cost about 200 MB of script memory and
    // 170 MB of graphics memory for no change in frame time: REPORT-sbs-r24-lookpack.md 13.6)
    const want = settings.packPeople === 'on' || settings.packPeople === true || ((settings.packPeople === 'auto' || settings.packPeople === undefined) && ED !== 'mini');
    if (CP.people && want && !document.getElementById('nh-people')) {
        const m = new Map();
        for (const n of ix.people) m.set(n, files.get(`people/${n}`));
        // (round 26, the one pack) the meshes come gzipped: unpacked by the browser before the people are read
        if (m.has('people.bin.gz')) { const gz = m.get('people.bin.gz'); m.delete('people.bin.gz'); CP.gunzip = gunzip(gz).then((b) => { m.set('people.bin', b); }); }
        window.__NH_PACK_PEOPLE = m;
        CP.peopleOn = true;
    }
}

// (round 26) gzip bytes -> bytes, with the browser's own decompressor (no library)
async function gunzip(u8) {
    const ds = new DecompressionStream('gzip');
    const out = new Response(new Blob([u8]).stream().pipeThrough(ds));
    return new Uint8Array(await out.arrayBuffer());
}

// The baked shading of the generated car bodies (vehicles/carao.js reads window.__NH_CAR_AO as id -> base64 or bytes).
function applyCars() {
    if (!packIndex.cars.length || MINI_SKIP.has('cars') && ED === 'mini') return;
    const have = (typeof window !== 'undefined' && window.__NH_CAR_AO) || {};
    const out = { ...have };
    for (const id of packIndex.cars) {
        const b = packFiles.get(`ao/${id}.ao`);
        if (b && !(id in have)) { out[id] = b; LP.cars++; }
        packFiles.delete(`ao/${id}.ao`);
    }
    window.__NH_CAR_AO = out;
}

// world/pbr/pbr.js, before the textures are read: lays the pack over the page's asset index (or is the index, in Mini).
export function lookApply(tier, T) {
    if (!LP.on || !packIndex) return;
    const files = packFiles, pix = packIndex;
    setAssetOverlay((page) => {
        const r = mergeIndex(page, pix, files, tier, T, ED, ED === 'mini' ? MINI_SKIP : new Set());
        LP.applied = r.report;
        for (const id of r.dropBlocks) { const el = document.getElementById(id); if (el) el.remove(); }
        return r.index;
    });
    packFiles = null; packIndex = null;
}

// The merged asset index (the shape store.js and the readers expect). Pure, for the tests too.
//   page:  the page's own index (Light) or null (Mini)     pack: the pack's index      files: path -> Uint8Array
//   tier, T: textures.js textureTier() for this start and its TEXTURE_TIERS row         skip: parts to leave out ('xsets', 'trees', 'xprops', 'detail', 'sharper')
// Returns { index, dropBlocks: [page block ids no longer read], report }.
export function mergeIndex(page, pack, files, tier, T, edition, skip = new Set()) {
    const report = { added: 0, sharper: 0, models: 0, atlases: 0, detail: false, kept: 0 };
    const out = { textures: [], atlases: [], models: [], panorama: page ? page.panorama : null, detail: page ? page.detail : null, files: [] };
    const fileOf = new Map();                                 // name -> file entry of out
    const pageFile = (name) => (page ? page.files.find((f) => f.name === name) : null);
    const dropBlocks = [];
    const takePage = (name) => { const f = pageFile(name); if (f && !fileOf.has(name)) { const e = { ...f }; fileOf.set(name, e); out.files.push(e); } return !!f; };
    const takePack = (name, path) => {
        const b = files.get(path);
        if (!b) return false;
        const old = pageFile(name);
        if (old && old.id) dropBlocks.push(old.id);
        const e = { name, bytes: b.length, data: b, lp: true };
        if (fileOf.has(name)) out.files[out.files.indexOf(fileOf.get(name))] = e; else out.files.push(e);
        fileOf.set(name, e);
        return true;
    };
    const P = new Map((pack.sets || []).map((s) => [s.id, s]));
    const pageSets = page ? page.textures : [];
    const sharperOk = !skip.has('sharper');
    // Light's own arrays at this tier (textures.js buildSurfaces: one size per array, the largest sets in their own):
    // the pack never makes one of them bigger (each layer of an array costs its full size, and the copies on the card
    // are uncompressed), it only fills a layer from a sharper picture where Light's copy is smaller than the layer.
    // The one exception: at Ultra the array of the most-seen surfaces (main roads, pavements, brick) goes to 2048.
    const bigP = pageSets.length ? Math.max(...pageSets.map((s) => s.res)) : 0;
    const mx = (k, f) => Math.max(0, ...pageSets.filter(f).map((s) => s[k]));
    const A = page ? {
        hero: Math.min(T.hero, bigP), col: Math.min(T.col, Math.max(mx('res', (s) => s.res !== bigP), 256)),
        nor: T.nor ? Math.min(T.nor, mx('nor', () => true)) : 0, ar: T.ar ? Math.min(T.ar, mx('ar', () => true)) : 0,
    } : null;
    let heroTo = bigP;
    if (page && sharperOk && tier >= 3) for (const s of pageSets) { const ps = P.get(s.id); if (s.res === bigP && ps && ps.maps.col === 'std') heroTo = Math.max(heroTo, Math.min(T.hero, ps.std.res)); }
    // 1. the page's own sets (Light), a map replaced by the pack's sharper one where it is drawn larger
    for (const s of pageSets) {
        const ps = P.get(s.id), t = { ...s }, hero = s.res === bigP;
        let changed = false;
        for (const [k, key] of [['col', 'res'], ['nor', 'nor'], ['ar', 'ar']]) {
            const layer = k === 'col' ? (hero ? Math.min(T.hero, heroTo) : A.col) : A[k];
            const ok = sharperOk && ps && ps.maps[k] === 'std' && ps.std[key] > s[key] && s[key] < layer;
            if (ok && takePack(`${s.id}_${k}.webp`, `a/${s.id}_${k}.webp`)) { t[key] = Math.min(ps.std[key], layer); changed = true; } else takePage(`${s.id}_${k}.webp`);
        }
        if (hero) t.res = heroTo;                 // (the largest group stays one group)
        if (changed) report.sharper++; else report.kept++;
        out.textures.push(t);
    }
    // 2. the pack's sets the page lacks (all of them in Mini), sized as Light sizes them: in Light inside its arrays,
    // in Mini by Light's own class sizes (so Mini draws each surface at the size Light draws it at the same quality)
    const have = new Set(pageSets.map((s) => s.id));
    const added = [];
    for (const ps of pack.sets || []) {
        if (have.has(ps.id) || !ps.maps.col) continue;
        if (skip.has('xsets') && ps.cls === 'x') continue;
        if (page && (!ps.maps.nor || !ps.maps.ar)) continue;      // (a set without them cannot join Light's arrays)
        const sz = ps.small, fil = (k, key) => (ps.maps[k] === 'std' ? ps.std[key] : sz[key]);
        const t = { use: ps.use, id: ps.id, res: sz.res, nor: ps.maps.nor ? sz.nor : 0, ar: ps.maps.ar ? sz.ar : 0, tile: ps.tile, gray: ps.gray, avg: ps.avg, rough: ps.rough };
        if (page) {
            // (inside Light's arrays and never in its largest group; drawn from the sharper picture where it is held)
            t.res = Math.min(fil('col', 'res'), A.col); if (t.res >= bigP) t.res = A.col;
            t.nor = A.nor ? Math.min(fil('nor', 'nor'), A.nor) : t.nor; t.ar = A.ar ? Math.min(fil('ar', 'ar'), A.ar) : t.ar;
            if (t.res > sz.res || (A.nor && t.nor > sz.nor) || (A.ar && t.ar > sz.ar)) report.sharper++;      // (drawn sharper than at Light's sizes)
        }
        added.push({ ps, t });
    }
    // (Mini: normal and roughness maps for every set or for none; Mini draws without them at its forced quality anyway)
    const allMaps = !page && added.length && added.every((a) => a.t.nor && a.t.ar);
    for (const { ps, t } of added) {
        if (!page && !allMaps) { t.nor = 0; t.ar = 0; }
        takePack(`${ps.id}_col.webp`, `a/${ps.id}_col.webp`);
        if (t.nor) takePack(`${ps.id}_nor.webp`, `a/${ps.id}_nor.webp`);
        if (t.ar) takePack(`${ps.id}_ar.webp`, `a/${ps.id}_ar.webp`);
        out.textures.push(t);
        report.added++;
    }
    // 3. cut-out sheets (leaves, grass blades...): the page's, else the pack's
    const atl = new Map();
    for (const a of page ? page.atlases : []) { atl.set(a.use, a); takePage(`${a.id}.webp`); }
    for (const a of pack.atlases || []) if (!atl.has(a.use) && takePack(`${a.id}.webp`, `a/${a.id}.webp`)) { atl.set(a.use, a); report.atlases++; }
    out.atlases = [...atl.values()];
    // 4. props and trees: the page's, then the pack's that the page lacks
    const mods = new Set();
    for (const m of page ? page.models : []) { out.models.push(m); mods.add(m.id); takePage(`${m.id}.glb`); }
    for (const m of pack.models || []) if (!mods.has(m.id) && !skip.has(m.lazy ? 'xprops' : 'trees') && takePack(`${m.id}.glb`, `a/${m.id}.glb`)) { out.models.push(m); mods.add(m.id); report.models++; }
    // 5. the detail masks (grime, leaks, cracks near the camera), when the page has none
    if (!out.detail && pack.detail && !skip.has('detail') && takePack(`${pack.detail.id}.webp`, `a/${pack.detail.id}.webp`)) { out.detail = pack.detail; report.detail = true; }
    // 6. the page's panorama (sky) and anything else the page lists stays
    if (page) for (const f of page.files) takePage(f.name);
    if (!out.textures.length) return { index: page, dropBlocks: [], report };
    const extra = page ? Object.fromEntries(Object.entries(page).filter(([k]) => !(k in out) && k !== 'byName')) : {};
    return { index: { ...extra, ...out, totalBytes: out.files.reduce((n, f) => n + (f.bytes || 0), 0) }, dropBlocks, report };
}

// ---- Settings (ui/ui.js): the "Packs" area, in Light and Mini only. One Choose file for both kinds, then a line for each
// kind with its own status and Remove, Restart now when a change waits for the next start, and the people switch.
const mb = (n) => `${(n / 1e6).toFixed(1)} MB`;
function words(kind, st) {
    if (!st || !st.installed) return st && st.note ? `not installed (${st.note})` : 'not installed';
    const what = kind === 'look' ? `${st.sets} texture sets` : `${st.cities.length} cities${st.people ? ' and the people' : ''}`;
    return `installed: ${what}, ${st.files} files, ${mb(st.size || st.bytes)}, verified`;
}
// (the Settings screen is rebuilt whenever a setting changes: the area's state lives here, and every copy of it still in
// the page is repainted, so an install that finishes after a rebuild shows in the one on screen)
const ROW = { shown: null, extra: '', busy: false, painters: new Set() };
const repaint = () => { for (const p of ROW.painters) p(); };
export function lookSettingsRows(row, button, restart, select = null) {
    if (!lookEdition() || typeof document === 'undefined') return;
    const wrap = document.createElement('div');
    wrap.id = 'lookpackrow';
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:0.35rem';
    const line = (id) => { const d = document.createElement('div'); d.style.cssText = 'display:flex;flex-wrap:wrap;gap:0.4rem;align-items:center'; const t = document.createElement('span'); t.id = id; d.appendChild(t); return [d, t]; };
    const [lookLine, lookText] = line('lookpack-status');
    const [contLine, contText] = line('contentpack-status');
    const [topLine, note] = line('packs-note');
    const input = document.createElement('input');
    input.type = 'file'; input.id = 'lookpack-file'; input.accept = `.${LOOK.PACK_EXT},.${LOOK.EXT},.${LOOK.CONTENT_EXT}`; input.style.display = 'none';
    const now = (kind) => {
        const S = kind === 'look' ? LP : CP;
        if (S.on) return kind === 'look' ? `In use since this start (${LP.applied ? `${LP.applied.added} texture sets added, ${LP.applied.sharper} sharper` : 'car shading only'}).`
            : `In use since this start (${CP.cities.length} cities to travel to${CP.city ? `, playing ${CP.city}` : ''}; people ${CP.peopleOn ? 'on' : CP.people ? 'switched off' : 'not in it'}).`;
        return S.problem ? `Not used at this start: ${S.problem}.` : '';
    };
    const pending = (kind) => {
        const st = ROW.shown && ROW.shown[kind], S = kind === 'look' ? LP : CP;
        if (!st) return false;
        return (st.installed && st.id !== (S.on ? S.id : '')) || (!st.installed && S.on);
    };
    const restartBtn = button('Restart now', () => { if (restart) restart(); }, 'btn small');
    restartBtn.id = 'lookpack-restart';
    const choose = button('Choose file…', () => { if (!ROW.busy) input.click(); }, 'btn small');
    choose.id = 'lookpack-choose';
    const remover = (kind, id) => {
        const b = button('Remove', async () => {
            if (ROW.busy) return;
            ROW.busy = true; ROW.extra = 'Removing…'; repaint();
            const r = await lookRemove(kind);
            if (r.ok) ROW.shown = r.status;
            ROW.extra = r.ok ? '' : `Not removed: ${r.error}.`; ROW.busy = false; repaint();
        }, 'btn small');
        b.id = id;
        return b;
    };
    const removeLook = remover('look', 'lookpack-remove'), removeCont = remover('content', 'contentpack-remove');
    const paint = () => {
        if (!wrap.isConnected && wrap.dataset.shown) { ROW.painters.delete(paint); return; }
        const st = ROW.shown || {};
        lookText.textContent = `Look pack: ${words('look', st.look)}. ${now('look')}${pending('look') ? ' Takes effect from the next start.' : ''}`.replace(/\s+/g, ' ').trim();
        contText.textContent = `Content pack: ${words('content', st.content)}. ${now('content')}${pending('content') ? ' Takes effect from the next start.' : ''}`.replace(/\s+/g, ' ').trim();
        note.textContent = ROW.extra;
        removeLook.style.display = st.look && st.look.installed ? '' : 'none';
        removeCont.style.display = st.content && st.content.installed ? '' : 'none';
        restartBtn.style.display = pending('look') || pending('content') ? '' : 'none';
        choose.disabled = removeLook.disabled = removeCont.disabled = ROW.busy;
        wrap.dataset.n = String(attempts);
        if (wrap.isConnected) wrap.dataset.shown = '1';
    };
    ROW.painters.add(paint);
    input.addEventListener('change', async () => {
        const f = input.files && input.files[0];
        input.value = '';
        if (!f || ROW.busy) return;
        ROW.busy = true; ROW.extra = 'Checking every file…'; repaint();
        const r = await lookInstall(f, (p) => { ROW.extra = `Checking every file: ${Math.floor(p * 100)} %…`; repaint(); });
        ROW.busy = false;
        if (r.ok) { ROW.shown = r.status; ROW.extra = `${KINDS[r.kind]} installed.`; } else if (!r.cancelled) ROW.extra = `Refused, nothing changed: ${r.error}.`;
        attempts++; LP.attempts = attempts;
        repaint();
    });
    topLine.prepend(choose, restartBtn);
    lookLine.appendChild(removeLook); contLine.appendChild(removeCont);
    wrap.append(topLine, lookLine, contLine, input);
    paint();
    if (!ROW.shown) lookStatus().then((st) => { if (!ROW.shown) ROW.shown = st; repaint(); }).catch(() => {});
    row('Packs', wrap, `Optional extra files for this edition, each at most ${LOOK.CAP / 1e6} MB: the Look pack (${LOOK.FILE}: photographic textures, trees, props and the cars' shading) and the Content pack (${LOOK.CONTENT_FILE}: the other cities to travel to, and realistic people). Choose file… takes either and checks every file in it before anything is kept; they stay in this browser and are never downloaded. Each is used from the next start. The game is complete without them.`);
    if (select) row('Realistic people (Content pack)', select('packPeople', ['auto', 'on', 'off'], ['Automatic (on in Light; off in Mini, to save memory)', 'On', 'Off: the game\'s own simple figures']), 'Used from the next start, when the Content pack is installed. They need about 200 MB more memory.');
}

// (for the pack builder, web/tools/lookpack.mjs) The sharper ('std') pictures of a pack that Light would really draw
// larger at one of the tiers (rows: textures.js TEXTURE_TIERS), by the rules of mergeIndex: the paths. Mini never draws
// one larger (its forced quality asks for no more than Light's own copies).
export function usefulSharper(page, pack, tiers) {
    const used = new Set();
    const fake = new Map(pack.files.map((f) => [f.path, new Uint8Array(1)]));
    const own = new Map(page.textures.map((s) => [s.id, s]));
    const P = new Map(pack.sets.map((s) => [s.id, s]));
    tiers.forEach((T, tier) => {
        const r = mergeIndex(page, pack, fake, tier, T, 'light');
        const lp = new Set(r.index.files.filter((f) => f.lp).map((f) => f.name));
        for (const t of r.index.textures) {
            const ps = P.get(t.id);
            if (!ps) continue;
            const base = own.get(t.id) || ps.small;
            for (const [k, key] of [['col', 'res'], ['nor', 'nor'], ['ar', 'ar']]) {
                if (ps.maps[k] !== 'std' || !lp.has(`${t.id}_${k}.webp`)) continue;
                const asked = k === 'col' ? t.res : tier === 0 ? 0 : t[key];
                if (asked > base[key]) used.add(`a/${t.id}_${k}.webp`);
            }
        }
    });
    return used;
}
