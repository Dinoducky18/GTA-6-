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

import { LOOK, headerLength, checkHeader, checkContent, sha256Hex, lookError } from './lookpack_format.js';
import { setAssetOverlay } from './store.js';

const DB = 'sbs-look-pack', STORE = 'pack', KEY = 'current';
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
if (typeof window !== 'undefined') window.__NH_LOOKPACK = LP;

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

// ---- Settings: install and remove. Each resolves to { ok, error?, ...status }.
export async function lookInstall(file, progress = null) {
    if (!file) return { ok: false, cancelled: true };
    if (!lookEdition()) return { ok: false, error: 'the Look pack is for the Light and Mini editions' };
    if (typeof indexedDB === 'undefined') return { ok: false, error: storeWords(null) };
    if (file.size > LOOK.CAP) return { ok: false, error: `this file is ${(file.size / 1e6).toFixed(1)} MB: a Look pack is at most ${LOOK.CAP / 1e6} MB` };
    let checked, buf;
    try {
        buf = new Uint8Array(await readFile(file));
        checked = await checkPack(buf, progress);
    } catch (e) {
        return { ok: false, error: e && e.lookpack ? e.message : `the file could not be read (${(e && e.message) || e})` };
    }
    const rec = { id: checked.header.id, size: buf.length, sets: checked.index.sets.length, files: checked.index.files.length, bytes: checked.index.bytes, added: Date.now(), blob: new Blob([buf]) };
    try {
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
        await idbDo('readwrite', (s) => s.put(rec, KEY));
    } catch (e) {
        return { ok: false, error: `not installed: ${storeWords(e)}` };
    }
    return { ok: true, ...await lookStatus() };
}
export async function lookRemove() {
    try { await idbDo('readwrite', (s) => s.delete(KEY)); } catch (e) { return { ok: false, error: storeWords(e) }; }
    return { ok: true, ...await lookStatus() };
}
// What is stored now (not what this start uses: LP.on / LP.id).
export async function lookStatus() {
    if (typeof indexedDB === 'undefined') return { installed: false, note: storeWords(null) };
    try {
        const r = await idbDo('readonly', (s) => s.get(KEY));
        if (!r || !r.blob) return { installed: false };
        return { installed: true, id: r.id, sets: r.sets, files: r.files, bytes: r.bytes, size: r.size };
    } catch (e) { return { installed: false, note: storeWords(e) }; }
}

// ---- start
// main.js, before the car shading and the textures are read. Never throws: any trouble leaves the game as without a pack.
export async function lookStart() {
    if (!lookEdition() || typeof indexedDB === 'undefined') return LP;
    const t0 = performance.now();
    let rec = null;
    try { rec = await idbDo('readonly', (s) => s.get(KEY)); } catch (e) { return LP; }
    if (!rec || !rec.blob) return LP;
    LP.stored = true; LP.id = rec.id || ''; LP.size = rec.size || 0;
    try {
        const buf = new Uint8Array(await readFile(rec.blob));
        const c = await checkPack(buf);
        // (each file copied out on its own: the 22 MB buffer goes as soon as this returns, and each file's bytes go
        // once its one reader has taken them)
        packFiles = new Map();
        for (const [p, b] of c.files) packFiles.set(p, b.slice());
        packIndex = c.index;
        Object.assign(LP, { on: true, verified: true, id: c.header.id, sets: c.index.sets.length, files: c.index.files.length, bytes: c.index.bytes, size: buf.length });
    } catch (e) {
        LP.problem = e && e.lookpack ? e.message : `could not be read (${(e && e.message) || e})`;
        packFiles = null; packIndex = null;
    }
    if (LP.on) applyCars();
    LP.startMs = Math.round(performance.now() - t0);
    return LP;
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

// ---- Settings (ui/ui.js): one row, in Light and Mini only.
const mb = (n) => `${(n / 1e6).toFixed(1)} MB`;
function words(st) {
    if (!st || !st.installed) return st && st.note ? `not installed (${st.note})` : 'not installed';
    return `installed: ${st.sets} texture sets, ${st.files} files, ${mb(st.size || st.bytes)}, verified`;
}
// (the Settings screen is rebuilt whenever a setting changes: the row's state lives here, and every copy of the row
// still in the page is repainted, so an install that finishes after a rebuild shows in the row on screen)
const ROW = { shown: null, extra: '', busy: false, painters: new Set() };
const repaint = () => { for (const p of ROW.painters) p(); };
export function lookSettingsRows(row, button, restart) {
    if (!lookEdition() || typeof document === 'undefined') return;
    const wrap = document.createElement('div');
    wrap.id = 'lookpackrow';
    wrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:0.4rem;align-items:center';
    const text = document.createElement('span');
    text.id = 'lookpack-status';
    const input = document.createElement('input');
    input.type = 'file'; input.id = 'lookpack-file'; input.accept = `.${LOOK.EXT}`; input.style.display = 'none';
    const now = () => (LP.on ? `In use since this start (${LP.applied ? `${LP.applied.added} texture sets added, ${LP.applied.sharper} sharper` : 'car shading only'}).` : LP.problem ? `Not used at this start: ${LP.problem}.` : '');
    const later = () => {
        const st = ROW.shown;
        if (!st) return '';
        const pending = (st.installed && st.id !== (LP.on ? LP.id : '')) || (!st.installed && LP.on);
        return pending ? ' Takes effect from the next start.' : '';
    };
    const restartBtn = button('Restart now', () => { if (restart) restart(); }, 'btn small');
    restartBtn.id = 'lookpack-restart';
    const choose = button('Choose file…', () => { if (!ROW.busy) input.click(); }, 'btn small');
    choose.id = 'lookpack-choose';
    const remove = button('Remove', async () => {
        if (ROW.busy) return;
        ROW.busy = true; ROW.extra = ' Removing…'; repaint();
        const r = await lookRemove();
        ROW.shown = r; ROW.extra = r.ok ? '' : ` Not removed: ${r.error}.`; ROW.busy = false; repaint();
    }, 'btn small');
    remove.id = 'lookpack-remove';
    const paint = () => {
        if (!wrap.isConnected && wrap.dataset.shown) { ROW.painters.delete(paint); return; }
        const st = ROW.shown;
        text.textContent = `${words(st)}.${ROW.extra} ${now()}${later()}`.replace(/\s+/g, ' ').trim();
        remove.style.display = st && st.installed ? '' : 'none';
        restartBtn.style.display = later() ? '' : 'none';
        choose.disabled = remove.disabled = ROW.busy;
        wrap.dataset.n = String(attempts);
        if (wrap.isConnected) wrap.dataset.shown = '1';
    };
    ROW.painters.add(paint);
    input.addEventListener('change', async () => {
        const f = input.files && input.files[0];
        input.value = '';
        if (!f || ROW.busy) return;
        ROW.busy = true; ROW.extra = ' Checking every file…'; repaint();
        const r = await lookInstall(f, (p) => { ROW.extra = ` Checking every file: ${Math.floor(p * 100)} %…`; repaint(); });
        ROW.busy = false;
        if (r.ok) { ROW.shown = r; ROW.extra = ''; } else if (!r.cancelled) ROW.extra = ` Refused, nothing changed: ${r.error}.`;
        attempts++; LP.attempts = attempts;
        repaint();
    });
    wrap.append(text, choose, remove, restartBtn, input);
    paint();
    if (!ROW.shown) lookStatus().then((st) => { if (!ROW.shown) ROW.shown = st; repaint(); }).catch(() => {});
    row('Look pack', wrap, `Optional: one extra file (${LOOK.FILE}, at most ${LOOK.CAP / 1e6} MB) with photographic textures, trees and props for this edition, and the shading of the cars. Choose file… checks every file in it before anything is kept; it stays in this browser and is never downloaded. It is used from the next start. The game is complete without it.`);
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
