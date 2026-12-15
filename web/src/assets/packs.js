// Round 31: the four optional packs (Content, HD, Optimization, Multiplayer), as the game sees them.
//
// THE ONE WAY the game reads pack data:
//     import { packFile, hasPack } from '../assets/packs.js';
//     if (hasPack('hd')) { const buf = await packFile('hd', 'tex/brick_4k.ktx2'); ... }     // ArrayBuffer or null
// hasPack(kind) is true once packsStart() (main.js, at the start, before anything reads an asset) found a good pack of that
// kind for this edition; packFile() waits for packsStart() by itself. Both are safe without any pack: false and null.
//
// Where the packs come from:
//   desktop app (Full and HD)  the app finds the pack files next to the .exe and in its user-data folder and checks their
//              headers (desktop/packs.js); the page asks for ONE listed file at a time through window.sbsDesktop.packs
//              (no file paths: only the pack's kind and a name from its own index). The app checks every file's SHA-256
//              each time it reads it.
//   browser (Light, Mini)       Settings > Packs > "Choose file…": the file is checked (header, then every file's size and
//              SHA-256, one file at a time) before it is kept in the browser's IndexedDB ('sbs-packs'). At each start the
//              header is checked again, and each file's SHA-256 again when it is read: a damaged pack gives null, never
//              wrong data.
// Older packs (Round 24-30) keep their own loaders: src/assets/lookpack.js (Light/Mini .sbspack) and src/assets/hdpack.js
// (desktop .sbshdpack). "Choose file…" here takes those too and hands them to the older loader. The new Content and HD
// packs of Light and Mini carry the older packs' data too (web/tools/packs/content.mjs, hd.mjs): lookpack.js reads it
// from here when no older pack is installed (lookFromPacks below).
//
// A pack is data only: nothing in it is ever run (pack_format.js refuses scripts, pages, WebAssembly, style sheets).

import { PACK, PACK_KINDS, PACK_INFO, packCap, packEditionOf, editionWord, packFileName, headerLength, checkHeader, packLayout, checkContent, sniff, packError } from './pack_format.js';
import { sha256Hex, CONTENT_CITIES } from './lookpack_format.js';
import { PACK_CITIES_KEY } from '../core/city.js';

const ED = typeof window !== 'undefined' ? window.__NH_EDITION : '';
const DB = 'sbs-packs', STORE = 'packs';
const bridge = () => (typeof window !== 'undefined' && window.sbsDesktop && window.sbsDesktop.packs) || null;

// What this start uses (window.__NH_PACKS, for the tests and Settings). kinds[kind]: { on, id, game, build, title, size,
// files, where, problem }
export const PK = { edition: packEditionOf(ED), started: false, desktop: false, kinds: {}, reads: 0, refused: 0, startMs: 0 };
for (const k of PACK_KINDS) PK.kinds[k] = { on: false };
if (typeof window !== 'undefined') window.__NH_PACKS = PK;

const open = new Map();     // kind -> { blob, layout } (browser) or { desktop: true, paths } (desktop)
let startP = null;

// ---- IndexedDB (one record per kind: { kind, id, size, meta..., blob })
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
    const n = (e && (e.name || '')) + ' ' + ((e && e.message) || '');
    if (/quota/i.test(n)) return 'the browser has no room to keep it (free some disk space, or allow this page more storage)';
    return 'this browser will not keep it (a private window, or site data is blocked for pages opened from disk)';
};

// ---- checking (browser)
const subtle = () => (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function' ? crypto.subtle : null);
async function sha(u8) {
    const s = subtle();
    if (s) { try { const d = new Uint8Array(await s.digest('SHA-256', u8)); let o = ''; for (const b of d) o += b.toString(16).padStart(2, '0'); return o; } catch (e) { /* the plain one */ } }
    return sha256Hex(u8);
}
const bytesOf = async (blob, a, b) => new Uint8Array(await (blob.slice(a, b).arrayBuffer ? blob.slice(a, b).arrayBuffer() : new Response(blob.slice(a, b)).arrayBuffer()));

// Reads and checks a pack's header from a Blob/File (only the header is read). want: { edition, kind }.
// Returns { header, index, layout, headerBytes }. Throws (plain words; e.code: 'old-look', 'old-hd', 'edition', 'newer', 'cap'...).
export async function readHeader(blob, want = {}) {
    const head = await bytesOf(blob, 0, 12);
    const n = headerLength(head, blob.size);
    let header;
    try { header = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await bytesOf(blob, 12, 12 + n))); } catch (e) { throw packError('the header cannot be read'); }
    const ixHash = header && header.index ? await sha(new TextEncoder().encode(JSON.stringify(header.index))) : '';
    const index = checkHeader(header, ixHash, want, blob.size, n);
    return { header, index, layout: packLayout(index, n), headerBytes: n };
}
// Every file of a pack (Blob), one at a time: size, SHA-256 and signature. progress(0..1). Throws on the first bad one.
export async function checkFiles(blob, layout, progress = null) {
    let done = 0, total = 0, last = Date.now();
    for (const e of layout.values()) total += e.bytes;
    for (const [p, e] of layout) {
        const b = await bytesOf(blob, e.offset, e.offset + e.bytes);
        if (b.length !== e.bytes) throw packError(`file ${p}: cut short`);
        checkContent(p, b);
        if (await sha(b) !== e.sha256) throw packError(`file ${p} is damaged or altered (its SHA-256 does not match the pack's index)`, 'hash');
        done += e.bytes;
        if (progress && Date.now() - last > 100) { progress(done / total); last = Date.now(); await new Promise((r) => setTimeout(r, 0)); }
    }
}

// ---- start: main.js, before anything reads an asset. Never throws.
export function packsStart() {
    if (!startP) startP = start().catch((e) => { console.warn('packs not started:', e); }).then(() => { PK.started = true; return PK; });
    return startP;
}
async function start() {
    const t0 = Date.now();
    const d = bridge();
    if (d) {
        PK.desktop = true;
        let r = null;
        try { r = await d.list(); } catch (e) { r = null; }
        for (const p of (r && Array.isArray(r.packs) ? r.packs : [])) {
            if (!PACK_KINDS.includes(p.kind)) continue;
            PK.kinds[p.kind] = { on: !p.problem, id: p.id, game: p.game, build: p.build, title: p.title || '', size: p.size, files: p.files, where: p.where, problem: p.problem || '', name: p.name || '' };
            if (!p.problem) open.set(p.kind, { desktop: true, paths: new Set(Array.isArray(p.paths) ? p.paths : []) });
        }
        PK.notes = r && Array.isArray(r.notes) ? r.notes.slice(0, 20) : [];
    } else if (PK.edition && typeof indexedDB !== 'undefined') {
        for (const kind of PACK_KINDS) {
            let rec = null;
            try { rec = await idbDo('readonly', (s) => s.get(kind)); } catch (e) { rec = null; }
            if (!rec || !rec.blob) continue;
            try {
                const h = await readHeader(rec.blob, { edition: PK.edition, kind });
                open.set(kind, { blob: rec.blob, layout: h.layout });
                PK.kinds[kind] = { on: true, id: h.header.id, game: h.header.game, build: h.header.build, title: h.header.title || '', size: rec.blob.size, files: h.index.files.length, where: 'this browser', problem: '' };
            } catch (e) {
                PK.kinds[kind] = { on: false, id: rec.id || '', size: rec.size || 0, where: 'this browser', problem: e && e.sbspack ? e.message : `could not be read (${(e && e.message) || e})` };
            }
        }
    }
    PK.startMs = Date.now() - t0;
}

// TESTS ONLY (kept from the Round 31 feature branches' stand-ins so their tests run against this real module): a test page
// may set, before the game starts, globalThis.__NH_PACK_FILES (optimize: web/test/r31optpack.mjs) or
// window.__SBS_PACKS_TEST (hdlook: web/test/r31hd_pack.mjs) = { <kind>: { '<path>': ArrayBuffer | Uint8Array } }.
// Nothing in the game sets either; a kind given there is read from it instead of an installed pack. Data only, as ever.
function testFiles(kind) {
    if (typeof globalThis === 'undefined') return null;
    for (const h of [globalThis.__NH_PACK_FILES, globalThis.__SBS_PACKS_TEST]) if (h && typeof h === 'object' && h[kind] && typeof h[kind] === 'object') return h[kind];
    return null;
}
function testFile(files, path) {
    const f = Object.prototype.hasOwnProperty.call(files, path) ? files[path] : null;
    if (f instanceof ArrayBuffer) return f;
    if (f && ArrayBuffer.isView(f)) return f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength);
    return null;
}

// Is a good pack of this kind in use at this start? (false before packsStart() has finished)
export function hasPack(kind) { return open.has(kind) || !!testFiles(kind); }

// The paths a pack in use holds (for the older packs' bridge and the tests), or [].
export function packPaths(kind) {
    const o = open.get(kind);
    if (!o) { const t = testFiles(kind); return t ? Object.keys(t) : []; }
    return o.desktop ? [...o.paths] : [...o.layout.keys()];
}

// One file of a pack: an ArrayBuffer, or null (no such pack, not listed, or it failed its check). Never throws.
export async function packFile(kind, path) {
    { const t = testFiles(kind); if (t) return typeof path === 'string' ? testFile(t, path) : null; }
    await packsStart();
    const o = open.get(kind);
    if (!o || typeof path !== 'string') return null;
    try {
        if (o.desktop) {
            if (!o.paths.has(path)) return null;
            const r = await bridge().file(kind, path);
            if (!r || !(r instanceof Uint8Array || r instanceof ArrayBuffer)) { PK.refused++; return null; }
            PK.reads++;
            return r instanceof ArrayBuffer ? r : r.buffer.slice(r.byteOffset, r.byteOffset + r.byteLength);
        }
        const e = o.layout.get(path);
        if (!e) return null;
        const b = await bytesOf(o.blob, e.offset, e.offset + e.bytes);
        if (b.length !== e.bytes || await sha(b) !== e.sha256) { PK.refused++; PK.kinds[kind].problem = `file ${path} is damaged (remove the pack and choose it again)`; return null; }
        PK.reads++;
        return b.buffer;
    } catch (e) { PK.refused++; return null; }
}

// (the tests read through the same two calls the game uses)
PK.hasPack = hasPack; PK.packFile = packFile;

// ---- install and remove (browser editions; the desktop app's own buttons go through its bridge)
// One "Choose file…" takes any pack: a Round 31 pack of this edition is checked and kept under its kind; an older
// Light/Mini pack goes to the older loader (lookpack.js lookInstall, passed in by Settings). Resolves to
// { ok, kind?, error?, old? }.
export async function packInstall(file, progress = null, oldInstall = null) {
    if (!file) return { ok: false, cancelled: true };
    let head;
    try { head = await bytesOf(file, 0, 12); } catch (e) { return { ok: false, error: 'the file could not be read' }; }
    const kindOfFile = sniff(head);
    if (kindOfFile === 'look') {
        if (!oldInstall) return { ok: false, error: 'this is an older Light/Mini pack (Round 24-30); this edition does not read those' };
        const r = await oldInstall(file, progress);
        return { ...r, old: true };
    }
    if (kindOfFile === 'hd') return { ok: false, error: 'this is the older desktop HD texture pack: it is installed in the desktop app (Settings > HD texture pack), not here' };
    if (bridge()) return { ok: false, error: 'in the desktop app, put the pack file next to the game (or use the app\'s own Choose file)' };
    if (!PK.edition) return { ok: false, error: 'this edition reads no packs' };
    if (typeof indexedDB === 'undefined') return { ok: false, error: storeWords(null) };
    let h;
    try {
        h = await readHeader(file, { edition: PK.edition });
        if (file.size > packCap(PK.edition, h.header.kind)) throw packError(`a ${editionWord(PK.edition)} ${PACK_INFO[h.header.kind].name} may be at most ${packCap(PK.edition, h.header.kind) / 1e6} MB`);
        await checkFiles(file, h.layout, progress);
    } catch (e) {
        return { ok: false, error: e && e.sbspack ? e.message : `the file could not be read (${(e && e.message) || e})`, code: e && e.code };
    }
    const kind = h.header.kind;
    const rec = { kind, id: h.header.id, game: h.header.game, build: h.header.build, title: h.header.title || '', size: file.size, files: h.index.files.length, added: Date.now(), blob: file.slice ? file.slice(0, file.size) : file };
    try {
        if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
        await idbDo('readwrite', (s) => s.put(rec, kind));
    } catch (e) { return { ok: false, error: `not installed: ${storeWords(e)}` }; }
    // (Light, Mini: core/city.js reads the travel list before any code runs, so the Content pack's cities are listed now,
    // as the older pack did; lookpack.js sets the list again at each start from what is really in use)
    if (kind === 'content') setCities([...h.layout.keys()].filter((p) => /^city\/[a-z]{1,20}\.bin\.gz$/.test(p)).map((p) => p.slice(5, -7)).filter((c) => CONTENT_CITIES.includes(c)));
    return { ok: true, kind };
}
function setCities(list) {
    try { if (list.length) localStorage.setItem(PACK_CITIES_KEY, JSON.stringify(list)); else localStorage.removeItem(PACK_CITIES_KEY); } catch (e) { /* storage refused: the cities stay out */ }
}
export async function packRemove(kind) {
    if (!PACK_KINDS.includes(kind)) return { ok: false, error: 'no such pack' };
    try { await idbDo('readwrite', (s) => s.delete(kind)); } catch (e) { return { ok: false, error: storeWords(e) }; }
    if (kind === 'content') setCities([]);
    return { ok: true, kind };
}
// What is installed now (not what this start uses: PK), for Settings. Resolves to { kind: { installed, id, size, ... } }.
export async function packStatus() {
    const out = {};
    for (const k of PACK_KINDS) out[k] = { installed: false };
    const d = bridge();
    if (d) {
        try { const r = await d.list(); for (const p of (r && r.packs) || []) if (out[p.kind]) out[p.kind] = { installed: true, ...p }; } catch (e) { /* as none */ }
        return out;
    }
    if (typeof indexedDB === 'undefined') return out;
    try {
        for (const k of PACK_KINDS) {
            const r = await idbDo('readonly', (s) => s.get(k));
            if (r && r.blob) out[k] = { installed: true, id: r.id, game: r.game, build: r.build, title: r.title, size: r.size, files: r.files, where: 'this browser' };
        }
    } catch (e) { /* as none */ }
    return out;
}
// The list for Settings: one row per kind, what this start uses and what is installed. { kind, name, adds, cap, ... }
export function packList(installed = null) {
    return PACK_KINDS.map((kind) => {
        const S = PK.kinds[kind] || {}, I = installed ? installed[kind] : null;
        return { kind, name: PACK_INFO[kind].name, adds: PACK_INFO[kind].adds, file: PK.edition ? packFileName(kind, PK.edition) : '', cap: PK.edition ? packCap(PK.edition, kind) : 0,
            on: !!S.on, id: S.id || '', size: S.size || 0, files: S.files || 0, game: S.game || 0, build: S.build || '', where: S.where || '', problem: S.problem || '', installed: I ? !!I.installed : !!S.on, installedId: I && I.installed ? I.id : (S.on ? S.id : '') };
    });
}

// ---- the older packs' data, carried by the new Light/Mini packs (lookpack.js asks when it has no older pack)
// kind 'look': the HD pack's look/index.json and look/a/..., look/ao/... -> { index (the older look index), files }
// kind 'content': the Content pack's city/<id>.bin.gz and people/<name> -> { index { cities, people }, files }
// Each file is read (and its SHA-256 checked) here; lookpack.js checks the older index's own rules again. null: nothing.
export async function lookFromPacks(kind, cities = []) {
    await packsStart();
    if (kind === 'look') {
        if (!hasPack('hd') || !packPaths('hd').includes('look/index.json')) return null;
        const j = await packFile('hd', 'look/index.json');
        if (!j) return null;
        let ix;
        try { ix = JSON.parse(new TextDecoder().decode(j)); } catch (e) { return null; }
        // (integration) a Round 31 HD look index (format 'sbs-hd-look', web/tools/packs/hd.mjs) is read by hdlook.js, not here
        if (!ix || typeof ix !== 'object' || ix.format) return null;
        const files = new Map(), list = [];
        for (const p of packPaths('hd')) {
            if (!/^look\/(a|ao)\//.test(p)) continue;
            const b = await packFile('hd', p);
            if (!b) return null;
            const u = new Uint8Array(b), q = p.slice(5);
            files.set(q, u); list.push({ path: q, bytes: u.length, sha256: await sha(u) });
        }
        return { id: PK.kinds.hd.id, index: { ...ix, bytes: list.reduce((n, f) => n + f.bytes, 0), files: list }, files };
    }
    if (kind === 'content') {
        if (!hasPack('content')) return null;
        const paths = packPaths('content').filter((p) => /^city\/[a-z]{1,20}\.bin\.gz$/.test(p) && cities.includes(p.slice(5, -7)) || /^people\/[A-Za-z0-9_-]{1,80}\.(webp|glb|json|bin|bin\.gz)$/.test(p));
        if (!paths.length) return null;
        const files = new Map(), list = [];
        for (const p of paths) {
            const b = await packFile('content', p);
            if (!b) return null;
            const u = new Uint8Array(b);
            files.set(p, u); list.push({ path: p, bytes: u.length, sha256: await sha(u) });
        }
        const index = { bytes: list.reduce((n, f) => n + f.bytes, 0), files: list, cities: paths.filter((p) => p.startsWith('city/')).map((p) => p.slice(5, -7)), people: paths.filter((p) => p.startsWith('people/')).map((p) => p.slice(7)).sort() };
        return { id: PK.kinds.content.id, index, files };
    }
    return null;
}

// ---- Settings > Packs (ui/ui.js): the four packs, each with what it adds, whether it is installed, its size and version,
// and "Choose file…" (browser) or the desktop app's buttons. The screen is rebuilt whenever a setting changes: its state
// lives here and every copy still on the page is repainted.
const mb = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(2)} GB` : n >= 1e5 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
const ROW = { shown: null, extra: '', busy: false, painters: new Set(), attempts: 0 };
const repaint = () => { for (const p of ROW.painters) p(); };
function lineWords(it) {
    const head = `${it.name}: ${it.adds}.`;
    if (it.on) return `${head} Installed and in use: ${mb(it.size)}, ${it.files} files, made for round ${it.game} (build ${it.build}), from ${it.where}.`;
    if (it.problem) return `${head} Not used: ${it.problem}.`;
    if (it.installed) return `${head} Installed (${mb(it.size)}): used from the next start.`;
    return `${head} Not installed${it.cap ? ` (at most ${mb(it.cap)}${it.file ? `: ${it.file}` : ''})` : ''}.`;
}
export function packsSettingsRows(row, button, restart, oldInstall = null) {
    if (typeof document === 'undefined') return;
    const d = bridge();
    const wrap = document.createElement('div');
    wrap.id = 'packsrow';
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:0.45rem';
    const top = document.createElement('div');
    top.style.cssText = 'display:flex;flex-wrap:wrap;gap:0.4rem;align-items:center';
    const note = document.createElement('span');
    note.id = 'packs-msg';
    const lines = new Map();
    const pending = () => packList(ROW.shown).some((it) => it.installed !== it.on || (it.installed && it.installedId && it.installedId !== it.id));
    const restartBtn = button('Restart now', () => { if (restart) restart(); }, 'btn small');
    restartBtn.id = 'packs-restart';
    let input = null;
    const act = async (label, fn) => {
        if (ROW.busy) return;
        ROW.busy = true; ROW.extra = label; repaint();
        try { ROW.extra = (await fn()) || ''; } catch (e) { ROW.extra = `${e.message || e}`; }
        ROW.busy = false; ROW.attempts++;
        try { ROW.shown = await packStatus(); } catch (e) { /* keep */ }
        repaint();
    };
    let choose;
    if (d) {
        choose = button('Choose file…', () => act('Checking every file…', async () => {
            const r = await d.choose();
            if (!r || r.cancelled) return '';
            return r.ok ? `${PACK_INFO[r.kind] ? PACK_INFO[r.kind].name : 'Pack'} installed: used from the next start.` : `Refused, nothing changed: ${r.error}.`;
        }), 'btn small');
        const verify = button('Check all files', () => act('Checking every file of every pack…', async () => {
            const r = await d.verify();
            const bad = (r && r.packs || []).filter((p) => p.problem);
            return bad.length ? `Problems: ${bad.map((p) => `${PACK_INFO[p.kind] ? PACK_INFO[p.kind].name : p.kind}: ${p.problem}`).join('; ')}.` : 'Every file of every pack passed its check.';
        }), 'btn small');
        verify.id = 'packs-verify';
        top.append(choose, verify);
    } else {
        input = document.createElement('input');
        input.type = 'file'; input.id = 'packs-file'; input.accept = `.${PACK.EXT},.sbspack,.sbslook,.sbscontent`; input.style.display = 'none';
        choose = button('Choose file…', () => { if (!ROW.busy) input.click(); }, 'btn small');
        top.append(choose);
        input.addEventListener('change', () => {
            const f = input.files && input.files[0];
            input.value = '';
            if (!f) return;
            act('Checking every file…', async () => {
                const r = await packInstall(f, (p) => { ROW.extra = `Checking every file: ${Math.floor(p * 100)} %…`; repaint(); }, oldInstall);
                if (r.cancelled) return '';
                if (!r.ok) return `Refused, nothing changed: ${r.error}.`;
                return r.old ? 'Older pack installed: used from the next start.' : `${PACK_INFO[r.kind].name} installed: used from the next start.`;
            });
        });
    }
    choose.id = 'packs-choose';
    top.append(restartBtn, note);
    wrap.appendChild(top);
    for (const kind of PACK_KINDS) {
        const l = document.createElement('div');
        l.style.cssText = 'display:flex;flex-wrap:wrap;gap:0.4rem;align-items:center';
        l.dataset.kind = kind;
        const t = document.createElement('span');
        t.id = `pack-${kind}-status`;
        const rm = button('Remove', () => act('Removing…', async () => {
            const r = d ? await d.remove(kind) : await packRemove(kind);
            return r && r.ok ? `${PACK_INFO[kind].name} removed: the game is as without it from the next start.` : `Not removed: ${(r && r.error) || 'refused'}.`;
        }), 'btn small');
        rm.id = `pack-${kind}-remove`;
        l.append(t, rm);
        wrap.appendChild(l);
        lines.set(kind, { t, rm });
    }
    if (input) wrap.appendChild(input);
    const paint = () => {
        if (!wrap.isConnected && wrap.dataset.shown) { ROW.painters.delete(paint); return; }
        for (const it of packList(ROW.shown)) {
            const L = lines.get(it.kind);
            L.t.textContent = lineWords(it);
            // (desktop: only a copy the app keeps in its own folder can be removed; a file next to the .exe is the player's)
            const removable = d ? !!(ROW.shown && ROW.shown[it.kind] && ROW.shown[it.kind].removable) : it.installed;
            L.rm.style.display = removable ? '' : 'none';
            L.rm.disabled = ROW.busy;
        }
        note.textContent = ROW.extra;
        restartBtn.style.display = pending() ? '' : 'none';
        choose.disabled = ROW.busy;
        wrap.dataset.n = String(ROW.attempts);
        if (wrap.isConnected) wrap.dataset.shown = '1';
    };
    ROW.painters.add(paint);
    paint();
    if (!ROW.shown) packStatus().then((st) => { if (!ROW.shown) ROW.shown = st; repaint(); }).catch(() => {});
    const where = d ? 'Put the pack files (.sbspk) next to the game\'s .exe, or use Choose file… (the app keeps a checked copy in its own folder).'
        : 'Choose file… checks every file in a pack before it is kept in this browser; nothing is downloaded.';
    row('Optional packs', wrap, `Four optional extra files for the ${editionWord(PK.edition) || 'this'} edition, each at most ${mb(packCap(PK.edition || 'full', 'content'))}. ${where} A pack only holds data (pictures, models, sound, maps); a pack for another edition or a newer version of the game is refused with the reason. Each is used from the next start. The game is complete without them.`);
}
