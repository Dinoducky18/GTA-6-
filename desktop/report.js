// SBS - Sandbox Simulator, desktop edition: "Save report to a file" (round 22).
// The game's support report (web/src/game/report.js) is plain text the player may want as a file. The page gets
// no file access: only this one call, checked here:
//   who asks     a game page of the app's own origin, in the main frame of the app's window (never the launcher,
//                never a frame, never another window)
//   what         a string, at most 256 KB; control characters and direction-override characters are taken out
//   where        only where the player says, in the system's own Save box, which opens on a fixed name
//                (SBS-report-YYYYMMDD-HHMM.txt in Documents); nothing is written if the box is closed
//   the answer   one word: 'ok', 'cancelled', 'refused', 'invalid', 'too-big', 'busy' or 'error'. Never a path.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const MAX_BYTES = 256 * 1024;

function fileName(d = new Date()) {
    const p = (n) => String(n).padStart(2, '0');
    return `SBS-report-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.txt`;
}
// Plain text only: line ends made one kind, every control character but the line end and the tab removed, and the
// characters that turn the direction of text round (they can make a file's text read as something else).
// (built from code points, so that no invisible character stands in this file)
const range = (a, b) => String.fromCharCode(a) + '-' + String.fromCharCode(b);
const UNWANTED = new RegExp('[' + range(0x00, 0x08) + range(0x0B, 0x1F) + range(0x7F, 0x9F) + range(0x200B, 0x200F) + range(0x2028, 0x202E) + range(0x2060, 0x2069) + String.fromCharCode(0xFEFF) + ']', 'g');
function clean(text) {
    return text.replace(/\r\n?/g, '\n').replace(UNWANTED, '');
}

// options: { app, dialog, fromGame(event), getWin() }. exports.testPick (test build only, set by test-hooks.js):
// a function (name) => path or null that stands in for the Save box, which no test can click.
function install(ipcMain, { app, dialog, fromGame, getWin }) {
    let busy = false;
    const handler = async (event, text) => {
        if (!fromGame(event)) return 'refused';
        if (typeof text !== 'string' || !text.length) return 'invalid';
        if (text.length > MAX_BYTES || Buffer.byteLength(text, 'utf8') > MAX_BYTES) return 'too-big';
        if (busy) return 'busy';
        busy = true;
        try {
            const body = clean(text);
            const name = fileName();
            let file = null;
            if (typeof exports.testPick === 'function') file = exports.testPick(name);
            else {
                const win = getWin();
                const opts = { title: 'Save report', defaultPath: path.join(app.getPath('documents'), name), filters: [{ name: 'Text', extensions: ['txt'] }], properties: ['createDirectory', 'showOverwriteConfirmation'] };
                const r = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts);
                file = r && !r.canceled && r.filePath ? r.filePath : null;
            }
            if (!file) return 'cancelled';
            fs.writeFileSync(file, process.platform === 'win32' ? body.replace(/\n/g, '\r\n') : body, 'utf8');
            return 'ok';
        } catch (e) {
            return 'error';
        } finally { busy = false; }
    };
    ipcMain.handle('sbs:report-save', handler);
    exports.handler = handler;
}

exports.install = install;
exports.clean = clean;
exports.fileName = fileName;
exports.MAX_BYTES = MAX_BYTES;
exports.testPick = null;
exports.handler = null;
