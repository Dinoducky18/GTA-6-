// SBS - Sandbox Simulator, desktop edition: "Build HD textures on this PC" (round 26), the launcher's switch for the game's
// AI texture enhancer (web/src/assets/aiupscale): sharper copies of the surfaces the game file ships at 1024 px, made on
// this computer and kept in the app data folder (desktop/aicache.js, <userData>/ai-textures/). The .exe can then stay
// small while the installed game grows to about 1 GB of sharper surfaces.
//
//   on       the game builds them in the background (only while it is on the title screen, paused, or standing or
//            walking with time to spare: never while driving; at most 4 ms of a frame: aiupscale/governor.js) and uses
//            each one as soon as it is ready
//   paused   no new ones are built; the ones already built are used
//   off      none are built and none are used (the game looks as the .exe ships it)
// Rule with the HD texture pack: where the pack has a set, the pack's set is used and none is built for it.
//
// The launcher gets three calls (status, set, delete) and the game one (mode) plus a progress note (two numbers). None of
// them takes a path or a name: the folder is the app's own, fixed here; delete removes only aicache.js's version folders.
'use strict';
const fs = require('fs');
const path = require('path');

const MODES = new Set(['on', 'paused', 'off']);
const VERSION_RE = /^p\d{1,3}-[0-9a-f]{8}$/;
// what a full set of built textures takes, by edition, without the HD texture pack (with it, the pack's sets are not built):
// a 2048 px colour map with its mip levels is about 4.7 MB as UASTC KTX2, a normal map 4.2 MB, occlusion + roughness 1.1 MB.
// HD: 106 maps (72 colour, 21 normal, 13 occlusion + roughness) = about 0.45 GB; Full at Ultra: colour and normal maps of its
// 85 sets = about 0.75 GB (REPORT-sbs-r26-hdpack.md 7.0)
const ESTIMATE = { hd: 0.45e9, full: 0.75e9 };

function folderBytes(root) {
    let bytes = 0, files = 0;
    try {
        for (const v of fs.readdirSync(root)) {
            if (!VERSION_RE.test(v)) continue;
            const d = path.join(root, v);
            try { for (const f of fs.readdirSync(d)) { const st = fs.statSync(path.join(d, f)); if (st.isFile()) { bytes += st.size; files++; } } } catch (e) { /* not a folder */ }
        }
    } catch (e) { /* none yet */ }
    return { bytes, files };
}

function install(ipcMain, app, prefs, savePrefs, fromLauncher, fromApp) {
    const root = () => path.join(app.getPath('userData'), 'ai-textures');
    if (!MODES.has(prefs.hdTex)) prefs.hdTex = 'on';             // (round 25's behaviour: the enhancer was on)
    const status = () => {
        const u = folderBytes(root()), p = prefs.hdTexProgress && typeof prefs.hdTexProgress === 'object' ? prefs.hdTexProgress : {};
        return { mode: prefs.hdTex, bytes: u.bytes, files: u.files, done: p.done | 0, total: p.total | 0, edition: String(p.edition || ''), estimate: ESTIMATE, perMapSec: +p.perMapSec || 0 };
    };
    ipcMain.handle('sbs:hdtex-status', (event) => (fromLauncher(event) ? status() : null));
    ipcMain.handle('sbs:hdtex-set', (event, mode) => {
        if (!fromLauncher(event) || !MODES.has(mode)) return null;
        prefs.hdTex = mode; savePrefs();
        return status();
    });
    ipcMain.handle('sbs:hdtex-delete', (event) => {
        if (!fromLauncher(event)) return null;
        const before = folderBytes(root()).bytes;
        try { for (const v of fs.readdirSync(root())) if (VERSION_RE.test(v)) fs.rmSync(path.join(root(), v), { recursive: true, force: true }); } catch (e) { /* none */ }
        prefs.hdTexProgress = { done: 0, total: (prefs.hdTexProgress && prefs.hdTexProgress.total) | 0, edition: prefs.hdTexProgress && prefs.hdTexProgress.edition };
        savePrefs();
        return { ...status(), freed: Math.max(0, before - folderBytes(root()).bytes) };
    });
    // the game: what the player chose, and how far the building is (whole numbers only)
    ipcMain.handle('sbs:hdtex-mode', (event) => (fromApp(event) ? prefs.hdTex : null));
    ipcMain.handle('sbs:hdtex-progress', (event, done, total, perMapSec) => {
        if (!fromApp(event) || !Number.isInteger(done) || !Number.isInteger(total) || done < 0 || total < 0 || done > 100000 || total > 100000) return false;
        let ed = '';
        try { ed = new URL(event.senderFrame.url).hostname; } catch (e) { ed = ''; }
        prefs.hdTexProgress = { done, total, edition: /^(hd|full)$/.test(ed) ? ed : '', perMapSec: Number.isFinite(perMapSec) && perMapSec > 0 && perMapSec < 3600 ? +perMapSec.toFixed(1) : 0 };
        savePrefs();
        return true;
    });
}
module.exports = { install, MODES, folderBytes };
