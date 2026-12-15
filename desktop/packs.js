// SBS - Sandbox Simulator, desktop edition: the four optional Round 31 packs (Content, HD, Optimization, Multiplayer).
//
// Where they are found, in this order (the first good pack of each kind for the game's edition is used):
//   1. next to the .exe (the folder the player unzipped the game into): any *.sbspk file there
//   2. the app's own user-data folder, packs/ (where "Choose file…" in Settings keeps a checked copy)
// Each pack is ONE file in the container format of web/src/assets/pack_format.js (staged into the app as
// pack_format.mjs: the game, the tool and the app check a pack with the same code). Nothing is unpacked and nothing is
// read whole: the app reads the header (size, shape, the index's own hash, every name, size and the edition/kind/cap),
// and later ONE listed file at a time at its offset, checking its SHA-256 every time it is read.
//
// The page gets five calls (list, file, verify, choose, remove). None takes a file-system path from the page: `file`
// takes a pack kind and a name that must be in that pack's own index (a Map lookup, nothing else). Read-only: no
// call writes anywhere but the app's own packs/ folder (choose: a copy made only after every file passed; remove: only
// that copy). The pack is data only: the app never runs anything from it.
//
// This file has no Electron in it (install() gets ipcMain, app and dialog passed in), so the tests run it as plain node.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { pathToFileURL } = require('url');

// The shared format module (ESM). In the packaged app it is staged beside this file as pack_format.mjs
// (desktop/build-app.mjs); when the app runs from the source tree it is read from web/src/assets/.
let F = null;
async function format() {
    if (F) return F;
    const staged = path.join(__dirname, 'pack_format.mjs');
    const src = path.join(__dirname, '..', 'web', 'src', 'assets', 'pack_format.js');
    F = await import(pathToFileURL(fs.existsSync(staged) ? staged : src).href);
    return F;
}

const CHUNK = 1048576;
const MAX_SCAN = 64;                 // pack files looked at per folder
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
const errText = (e) => (e && e.sbspack ? e.message : `could not be read (${(e && (e.code || e.message)) || e})`);

// Opens one pack file and checks its header. Returns info or throws (plain words, e.code).
async function openPackFile(file, want = {}) {
    const P = await format();
    const fd = fs.openSync(file, 'r');
    try {
        const st = fs.fstatSync(fd);
        const head = Buffer.alloc(12);
        fs.readSync(fd, head, 0, 12, 0);
        const n = P.headerLength(head, st.size);
        const raw = Buffer.alloc(n);
        if (fs.readSync(fd, raw, 0, n, 12) !== n) throw P.packError('the header is cut short');
        let header;
        try { header = JSON.parse(raw.toString('utf8')); } catch (e) { throw P.packError('the header cannot be read'); }
        const ixHash = header && header.index ? sha256(Buffer.from(JSON.stringify(header.index), 'utf8')) : '';
        const index = P.checkHeader(header, ixHash, want, st.size, n);
        return { file, kind: header.kind, edition: header.edition, id: header.id, game: header.game, build: header.build, title: header.title || '',
            size: st.size, mtimeMs: st.mtimeMs, files: index.files.length, layout: P.packLayout(index, n) };
    } finally { fs.closeSync(fd); }
}

// Reads one listed file of a pack (info from openPackFile): Buffer, checked against its SHA-256. Throws otherwise.
async function readPackFile(info, p) {
    const P = await format();
    const e = typeof p === 'string' ? info.layout.get(p) : null;
    if (!e) throw P.packError('that file is not in the pack', 'unlisted');
    const fd = fs.openSync(info.file, 'r');
    try {
        if (fs.fstatSync(fd).size !== info.size) throw P.packError('the pack file changed while the game was running');
        const b = Buffer.alloc(e.bytes);
        if (fs.readSync(fd, b, 0, e.bytes, e.offset) !== e.bytes) throw P.packError(`file ${p}: cut short`);
        if (sha256(b) !== e.sha256) throw P.packError(`file ${p} does not match its hash (the pack is damaged or was changed)`, 'hash');
        return b;
    } finally { fs.closeSync(fd); }
}

// Every file of a pack, streamed in 1 MB pieces: { ok } or { ok: false, error }. tick() is awaited between pieces.
async function verifyPack(info, tick) {
    const P = await format();
    const fd = fs.openSync(info.file, 'r');
    const buf = Buffer.alloc(CHUNK);
    try {
        if (fs.fstatSync(fd).size !== info.size) throw P.packError('the pack file changed');
        for (const [p, e] of info.layout) {
            const h = crypto.createHash('sha256');
            let done = 0, first = null;
            while (done < e.bytes) {
                const k = Math.min(CHUNK, e.bytes - done);
                if (fs.readSync(fd, buf, 0, k, e.offset + done) !== k) throw P.packError(`file ${p}: cut short`);
                if (!first) first = Buffer.from(buf.subarray(0, Math.min(k, 64)));
                h.update(buf.subarray(0, k)); done += k;
                if (tick && done % (16 * CHUNK) === 0) await tick();
            }
            if (h.digest('hex') !== e.sha256) throw P.packError(`file ${p} does not match its hash (the pack is damaged or was changed)`, 'hash');
            if (!/\.(json|txt|md|csv)$/i.test(p)) P.checkContent(p, first);
            else if (e.bytes <= 16 * CHUNK) P.checkContent(p, await readPackFile(info, p));
        }
        return { ok: true };
    } catch (e) { return { ok: false, error: errText(e) }; } finally { fs.closeSync(fd); }
}

// The pack files in the folders, for one edition: { packs: Map(kind -> info), problems: Map(kind -> text), notes: [text] }.
// dirs: [{ dir, where, removable }] in the order they are preferred.
async function findPacks(dirs, edition) {
    const P = await format();
    const packs = new Map(), problems = new Map(), notes = [];
    for (const { dir, where, removable } of dirs) {
        let names = [];
        try { names = fs.readdirSync(dir).filter((n) => n.toLowerCase().endsWith('.' + P.PACK.EXT)).sort().slice(0, MAX_SCAN); } catch (e) { continue; }
        for (const name of names) {
            const file = path.join(dir, name);
            try { if (!fs.statSync(file).isFile()) continue; } catch (e) { continue; }
            let info;
            try { info = await openPackFile(file, {}); } catch (e) { notes.push(`${name}: ${errText(e)}`); continue; }
            if (info.edition !== edition) { notes.push(`${name}: for the ${P.editionWord(info.edition)} edition; this is the ${P.editionWord(edition)} edition`); if (!packs.has(info.kind) && !problems.has(info.kind)) problems.set(info.kind, `the file found (${name}) is for the ${P.editionWord(info.edition)} edition, not this one`); continue; }
            if (packs.has(info.kind)) { notes.push(`${name}: a second ${P.PACK_INFO[info.kind].name}, not used (the first one found is)`); continue; }
            packs.set(info.kind, { ...info, name, where, removable: !!removable });
            problems.delete(info.kind);
        }
    }
    return { packs, problems, notes };
}

// The public list for the page (no file-system paths: the file's own name and a word for where it is).
function listOf(found, P) {
    const out = [];
    for (const kind of P.PACK_KINDS) {
        const i = found.packs.get(kind);
        if (i) out.push({ kind, id: i.id, game: i.game, build: i.build, title: i.title, size: i.size, files: i.files, name: i.name, where: i.where, removable: i.removable, paths: [...i.layout.keys()] });
        else if (found.problems.has(kind)) out.push({ kind, id: '', size: 0, files: 0, where: '', problem: found.problems.get(kind), paths: [] });
    }
    return out;
}

// Wires the five calls. opts: { app, fromApp(event), editionOf(event) -> 'hd'|'full'|'light'|'mini'|null, dialog, getWindow,
// pick (the tests' stand-in for the file dialog), exeDir (default: the folder of the .exe) }.
function install(ipcMain, opts) {
    const { app, fromApp, editionOf, dialog, getWindow, pick } = opts;
    const own = () => path.join(app.getPath('userData'), 'packs');
    const exeDir = () => opts.exeDir || path.dirname(process.execPath);
    const dirs = () => [{ dir: exeDir(), where: 'next to the game' }, { dir: own(), where: 'the app\'s own folder', removable: true }];
    const tick = () => new Promise((ok) => setImmediate(ok));
    const cache = new Map();          // pack edition -> found (until choose/remove changes the folders)
    let busy = false;
    const packEdition = async (event) => { const P = await format(); return P.packEditionOf(editionOf(event)); };
    const found = async (ed) => { if (!cache.has(ed)) cache.set(ed, await findPacks(dirs(), ed)); return cache.get(ed); };

    ipcMain.handle('sbs:packs-list', async (event) => {
        if (!fromApp(event)) return null;
        const P = await format();
        const ed = await packEdition(event);
        if (!ed) return { packs: [], notes: [] };
        cache.delete(ed);                               // (a fresh look each start of the game: the player may have added a file)
        const f = await found(ed);
        return { packs: listOf(f, P), notes: f.notes.slice(0, 20) };
    });
    ipcMain.handle('sbs:packs-file', async (event, kind, p) => {
        if (!fromApp(event) || typeof kind !== 'string' || typeof p !== 'string' || p.length > 200) return null;
        const ed = await packEdition(event);
        const f = ed ? await found(ed) : null;
        const info = f && f.packs.get(kind);
        if (!info || !info.layout.has(p)) return null;  // (only a name the pack's own index lists)
        try { const b = await readPackFile(info, p); return new Uint8Array(b.buffer, b.byteOffset, b.byteLength); } catch (e) { console.warn(`pack ${kind}: ${errText(e)}`); return null; }
    });
    ipcMain.handle('sbs:packs-verify', async (event) => {
        if (!fromApp(event)) return null;
        if (busy) return { packs: [], error: 'busy with the packs: try again in a moment' };
        busy = true;
        try {
            const ed = await packEdition(event);
            const f = ed ? await found(ed) : { packs: new Map() };
            const out = [];
            for (const [kind, info] of f.packs) { const r = await verifyPack(info, tick); out.push({ kind, ok: r.ok, problem: r.ok ? '' : r.error }); }
            return { packs: out };
        } finally { busy = false; }
    });
    ipcMain.handle('sbs:packs-choose', async (event) => {
        if (!fromApp(event)) return null;
        if (busy) return { ok: false, error: 'busy with the packs: try again in a moment' };
        busy = true;
        try {
            const P = await format();
            const ed = await packEdition(event);
            if (!ed) return { ok: false, error: 'this edition reads no packs' };
            let file = null;
            if (pick) file = pick();
            else {
                const r = await dialog.showOpenDialog(getWindow(), { title: 'Choose an SBS pack', buttonLabel: 'Install', properties: ['openFile'], filters: [{ name: 'SBS pack', extensions: [P.PACK.EXT] }] });
                file = r.canceled || !r.filePaths.length ? null : r.filePaths[0];
            }
            if (!file) return { ok: false, cancelled: true };
            let info;
            try { info = await openPackFile(file, { edition: ed }); } catch (e) { return { ok: false, error: errText(e), code: e.code }; }
            const v = await verifyPack(info, tick);
            if (!v.ok) return { ok: false, error: v.error };
            // the checked file is copied into the app's folder under its standard name, beside it first, then swapped in
            const dest = path.join(own(), P.packFileName(info.kind, ed));
            if (path.resolve(file) === path.resolve(dest)) return { ok: true, kind: info.kind };
            fs.mkdirSync(own(), { recursive: true });
            const part = `${dest}.part`;
            try {
                fs.copyFileSync(file, part);
                const again = await openPackFile(part, { edition: ed });
                if (again.id !== info.id || again.size !== info.size || !(await verifyPack(again, tick)).ok) throw new Error('the copy does not match the file chosen');
                fs.renameSync(part, dest);
            } catch (e) { try { fs.rmSync(part, { force: true }); } catch (x) { /* gone */ } return { ok: false, error: `the pack could not be copied: ${e.code || e.message}` }; }
            cache.clear();
            return { ok: true, kind: info.kind };
        } finally { busy = false; }
    });
    ipcMain.handle('sbs:packs-remove', async (event, kind) => {
        if (!fromApp(event) || typeof kind !== 'string') return null;
        const P = await format();
        if (!P.PACK_KINDS.includes(kind)) return { ok: false, error: 'no such pack' };
        const ed = await packEdition(event);
        if (!ed) return { ok: false, error: 'this edition reads no packs' };
        // only the app's own copy (the standard name in its own folder); a file next to the .exe is the player's to delete
        const dest = path.join(own(), P.packFileName(kind, ed));
        try { fs.rmSync(dest, { force: true }); } catch (e) { return { ok: false, error: `in use: ${e.code || e.message}` }; }
        cache.clear();
        return { ok: true, kind };
    });

    // (for desktop/main.js) the older HD consumer's files, served from a Round 31 Full HD pack when no older pack is
    // installed: app://hd/assets/hdpack/<rel> -> the pack's hdpack/<rel>. Buffer or null. Only names the index lists.
    return {
        async serveHd(rel) {
            if (typeof rel !== 'string' || rel.length > 200) return null;
            const f = await found('full');
            const info = f.packs.get('hd');
            const p = `hdpack/${rel}`;
            if (!info || !info.layout.has(p)) return null;
            try { return await readPackFile(info, p); } catch (e) { return null; }
        },
    };
}

module.exports = { install, openPackFile, readPackFile, verifyPack, findPacks, format };
