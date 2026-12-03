// SBS - Sandbox Simulator, desktop edition: the AI texture cache (round 20, "NPU").
// The game's AI texture enhancer (web/src/assets/aiupscale) makes 2x sharper copies of the surfaces once; they are
// kept here, in the user's app data folder (<userData>/ai-textures/<version>/<name>.ktx2), so later starts read them.
// The page gets no general file access: only these four calls, each checked (which page asks, the version and file
// name patterns, the size, that the bytes are a KTX2 file, a total cap), and reading back through app://<edition>/
// ai-cache/<version>/<name> with the same checks. Nothing else on the disk can be named.
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');

const VERSION_RE = /^p\d{1,3}-[0-9a-f]{8}$/;
const NAME_RE = /^[A-Za-z0-9_-]{1,80}_(col|nor|ar)_[0-9a-z]{1,10}\.ktx2$/;
const KTX2_MAGIC = [0xAB, 0x4B, 0x54, 0x58, 0x20, 0x32, 0x30, 0xBB, 0x0D, 0x0A, 0x1A, 0x0A];
const MAX_FILE = 48 * 1048576;          // a 2048 px map with its mip levels is about 4-6 MB
const MAX_TOTAL = 2048 * 1048576;       // all of them: about 0.5-0.8 GB in practice

let ROOT = null;
const root = (app) => ROOT || (ROOT = path.join(app.getPath('userData'), 'ai-textures'));
const dirOf = (app, version) => path.join(root(app), version);
function usage(app) {
    let total = 0;
    try { for (const v of fs.readdirSync(root(app))) { const d = path.join(root(app), v); try { for (const f of fs.readdirSync(d)) total += fs.statSync(path.join(d, f)).size; } catch (e) { /* not a folder */ } } } catch (e) { /* none yet */ }
    return total;
}
// A processor with an NPU the game knows of (Intel Core Ultra, AMD Ryzen AI, Snapdragon X): only a hint for the words
// on screen; the browser decides what WebNN runs on.
function npuHint() {
    const m = (os.cpus()[0] || {}).model || '';
    return { cpu: m.trim(), npu: /Core\(TM\) Ultra|Core Ultra|Ryzen AI|Snapdragon\(R\) X|Snapdragon X/i.test(m) };
}

// app://<edition>/ai-cache/<version>/<name>  ->  the file, or null
function resolve(app, rel) {
    const m = /^\/ai-cache\/([^/]+)\/([^/]+)$/.exec(rel);
    if (!m || !VERSION_RE.test(m[1]) || !NAME_RE.test(m[2])) return null;
    const file = path.join(dirOf(app, m[1]), m[2]);
    if (!file.startsWith(root(app) + path.sep)) return null;
    return file;
}

function install(ipcMain, app, fromApp) {
    ipcMain.handle('sbs:ai-cache-list', (event, version) => {
        if (!fromApp(event) || typeof version !== 'string' || !VERSION_RE.test(version)) return null;
        let names = [];
        try { names = fs.readdirSync(dirOf(app, version)).filter((n) => NAME_RE.test(n)); } catch (e) { names = []; }
        return { names, bytes: usage(app), ...npuHint() };
    });
    ipcMain.handle('sbs:ai-cache-put', (event, version, name, bytes) => {
        if (!fromApp(event) || typeof version !== 'string' || !VERSION_RE.test(version) || typeof name !== 'string' || !NAME_RE.test(name)) return false;
        if (!(bytes instanceof Uint8Array) || bytes.byteLength < 1024 || bytes.byteLength > MAX_FILE) return false;
        for (let i = 0; i < KTX2_MAGIC.length; i++) if (bytes[i] !== KTX2_MAGIC[i]) return false;
        if (usage(app) + bytes.byteLength > MAX_TOTAL) return false;
        const dir = dirOf(app, version), file = path.join(dir, name), tmp = `${file}.part`;
        try {
            fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(tmp, bytes);
            fs.renameSync(tmp, file);
            return true;
        } catch (e) { try { fs.rmSync(tmp, { force: true }); } catch (x) { /* gone */ } return false; }
    });
    // Keep only these names of this version (and no other version: an update of the game or the network).
    ipcMain.handle('sbs:ai-cache-prune', (event, version, keep) => {
        if (!fromApp(event) || typeof version !== 'string' || !VERSION_RE.test(version) || !Array.isArray(keep)) return false;
        const k = new Set(keep.filter((n) => typeof n === 'string' && NAME_RE.test(n)));
        try {
            for (const v of fs.readdirSync(root(app))) {
                const d = path.join(root(app), v);
                if (v !== version) { if (VERSION_RE.test(v)) fs.rmSync(d, { recursive: true, force: true }); continue; }
                for (const f of fs.readdirSync(d)) if (!k.has(f)) fs.rmSync(path.join(d, f), { force: true });
            }
        } catch (e) { /* nothing there */ }
        return true;
    });
    ipcMain.handle('sbs:ai-cache-clear', (event) => {
        if (!fromApp(event)) return false;
        try { for (const v of fs.readdirSync(root(app))) if (VERSION_RE.test(v)) fs.rmSync(path.join(root(app), v), { recursive: true, force: true }); } catch (e) { /* none */ }
        return true;
    });
}

module.exports = { install, resolve, VERSION_RE, NAME_RE };
