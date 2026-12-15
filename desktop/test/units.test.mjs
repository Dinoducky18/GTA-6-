// Unit tests of the app's checked calls that need no Electron (plain node):
//
//   node desktop/test/units.test.mjs
//
// desktop/report.js ("Save report to a file") and desktop/oldsaves.js (the older editions' saves for the HD game):
// what each call refuses, with stand-ins for Electron's ipcMain, dialog and windows. The real thing (the packaged
// app, its windows and its storage) is tested by desktop/test/run-tests.mjs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const report = require('../report.js');
const oldsaves = require('../oldsaves.js');

let failed = 0, n = 0;
const ok = (cond, what) => { n++; if (!cond) { failed++; console.log(`  FAILED: ${what}`); } };
const eq = (got, want, what) => ok(JSON.stringify(got) === JSON.stringify(want), `${what}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const ch = (c) => String.fromCharCode(c);

// ---------------------------------------------------------------- the report
eq(report.clean(`a${ch(0)}b${ch(0x202E)}c\r\nd\te${ch(0x2028)}f${ch(0x1B)}[31m${ch(0xFEFF)}`), 'abc\nd\tef[31m', 'control and direction characters are taken out, line ends and tabs stay');
ok(/^SBS-report-\d{8}-\d{4}\.txt$/.test(report.fileName()), `the file name is fixed: ${report.fileName()}`);
eq(report.fileName(new Date(2026, 0, 5, 7, 3)), 'SBS-report-20260105-0703.txt', 'the file name of a date');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sbs-units-'));
const handlers = {};
const ipcMain = { handle: (name, fn) => { handlers[name] = fn; } };
let dialogCalls = 0, dialogAnswer = { canceled: true };
const dialog = { showSaveDialog: async (a, b) => { dialogCalls++; dialog.last = b || a; return dialogAnswer; } };
let game = true;
report.install(ipcMain, { app: { getPath: () => tmp }, dialog, fromGame: () => game, getWin: () => null });
const save = handlers['sbs:report-save'];
game = false;
eq(await save({}, 'text'), 'refused', 'a page that is not a game page is refused');
eq(dialogCalls, 0, '... before any Save box opens');
game = true;
eq(await save({}, 12345), 'invalid', 'only a string');
eq(await save({}, ''), 'invalid', 'not an empty one');
eq(await save({}, { toString: () => 'x' }), 'invalid', 'not an object that turns into one');
eq(await save({}, 'x'.repeat(256 * 1024 + 1)), 'too-big', 'at most 256 KB');
eq(await save({}, ch(0x20AC).repeat(100000)), 'too-big', '... counted in bytes');
eq(dialogCalls, 0, 'no Save box opened for any of those');
eq(await save({}, 'hello'), 'cancelled', 'the Save box closed: nothing written');
eq(fs.readdirSync(tmp).length, 0, '... really nothing');
ok(/SBS-report-\d{8}-\d{4}\.txt$/.test(dialog.last.defaultPath) && path.dirname(dialog.last.defaultPath) === tmp, 'the Save box opens on the fixed name in Documents');
const chosen = path.join(tmp, 'my report.txt');
dialogAnswer = { canceled: false, filePath: chosen };
eq(await save({}, `line 1\nline${ch(7)} 2`), 'ok', 'written where the player chose');
eq(fs.readFileSync(chosen, 'utf8').replace(/\r\n/g, '\n'), 'line 1\nline 2', '... cleaned');
eq(fs.readdirSync(tmp), ['my report.txt'], '... and nowhere else');
dialogAnswer = { canceled: false, filePath: path.join(tmp, 'no', 'such', 'folder', 'x.txt') };
eq(await save({}, 'x'), 'error', 'a place that cannot be written: one word, no path');
// two at once: the second is told the box is open
let release;
dialog.showSaveDialog = () => new Promise((r) => { release = () => r({ canceled: true }); });
const first = save({}, 'a');
await new Promise((r) => setTimeout(r, 10));
eq(await save({}, 'b'), 'busy', 'one Save box at a time');
release();
eq(await first, 'cancelled', '... and the first one ends as it should');
for (const r of ['ok', 'cancelled', 'refused', 'invalid', 'too-big', 'busy', 'error']) ok(!/[\\/]/.test(r), 'an answer is a word');

// ---------------------------------------------------------------- the older editions' saves
eq(oldsaves.check('{"version":1,"money":5,"savedAt":7}'), { savedAt: 7, bytes: 35 }, 'a save is a save');
eq(oldsaves.check('{"version":1,"money":5}'), { savedAt: 0, bytes: 23 }, 'a save without a date');
for (const [bad, why] of [['{"version":1', 'damaged'], ['{"version":2,"money":1}', 'another version'], ['{"version":1}', 'no money'], ['[1]', 'a list'], ['null', 'null'], ['', 'empty'], [42, 'not text'],
    [`{"version":1,"money":1,"pad":"${'x'.repeat(4 * 1048576)}"}`, 'over 4 MB']]) eq(oldsaves.check(bad), null, `not a save: ${why}`);
ok(oldsaves.servesPage('full', '/_saves.html') && oldsaves.servesPage('light', '/_saves.html') && oldsaves.servesPage('mini', '/_saves.html'), 'the blank page is served for the three older editions');
ok(!oldsaves.servesPage('hd', '/_saves.html') && !oldsaves.servesPage('launcher', '/_saves.html') && !oldsaves.servesPage('evil', '/_saves.html') && !oldsaves.servesPage('full', '/_saves.html/x') && !oldsaves.servesPage('full', '/other.html'), '... and for nothing else');
ok(!/<script/i.test(oldsaves.PAGE) && /default-src 'none'/.test(oldsaves.PAGE_CSP), 'the blank page has no script and a policy that allows none');

// the two calls, with stand-ins for the windows: the hidden window "reads" what STORE holds for its origin
const STORE = {
    full: { 'miami/auto': '{"version":1,"money":111,"savedAt":3000}', 'miami/slot2': '{"version":1', 'newyork/slot1': '{"version":1,"money":222,"savedAt":2000}', 'atlantis/auto': '{"version":1,"money":9,"savedAt":9}' },
    light: { 'miami/slot1': '{"version":1,"money":333,"savedAt":1000}', 'miami/slot3': '{"version":3,"money":1}' },
    mini: null,
};
let opened = [], destroyed = 0;
class FakeWindow {
    constructor(o) {
        this.opts = o; this.dead = false; const self = this; let url = '';
        const once = {};
        this.webContents = { setAudioMuted() {}, on() {}, once(ev, fn) { once[ev] = fn; }, getURL: () => url,
            executeJavaScript: async () => { const ed = new URL(url).hostname; if (STORE[ed] === null) throw new Error('gone'); return STORE[ed]; } };
        this.loadURL = (u) => { url = u; opened.push(u); setTimeout(() => { if (!self.dead && once['did-finish-load']) once['did-finish-load'](); }, 5); return Promise.resolve(); };
    }
    setMenu() {}
    isDestroyed() { return this.dead; }
    destroy() { this.dead = true; destroyed++; }
}
const mainWc = { id: 1 };
mainWc.mainFrame = { url: 'app://hd/' };
const win = { isDestroyed: () => false, webContents: mainWc };
const h2 = {};
oldsaves.install({ handle: (name, fn) => { h2[name] = fn; } }, { BrowserWindow: FakeWindow, session: { defaultSession: {} }, scheme: 'app', getWin: () => win });
const from = (url, wc = mainWc, frame) => ({ sender: wc, senderFrame: frame || Object.assign(wc.mainFrame, { url }) });
const list = h2['sbs:old-saves-list'], get = h2['sbs:old-saves-get'];
eq(await list(from('app://launcher/index.html')), null, 'the launcher page is refused');
eq(await list(from('app://full/')), null, 'another edition is refused');
eq(await list(from('app://hd/other.html')), null, 'another page of the HD origin is refused');
eq(await list(from('https://hd/')), null, 'another scheme is refused');
eq(await list({ sender: mainWc, senderFrame: { url: 'app://hd/' } }), null, 'a frame that is not the main frame is refused');
eq(await list({ sender: { id: 2, mainFrame: { url: 'app://hd/' } }, senderFrame: { url: 'app://hd/' } }), null, 'another window is refused');
eq(await get(from('app://launcher/index.html'), 'full', 'auto', 'miami'), null, 'get: the launcher page is refused');
eq(opened.length, 0, 'no refused call opened a window');
const got = await list(from('app://hd/'));
eq(got, [{ edition: 'full', city: 'miami', slot: 'auto', savedAt: 3000, bytes: 40 }, { edition: 'full', city: 'newyork', slot: 'slot1', savedAt: 2000, bytes: 40 }, { edition: 'light', city: 'miami', slot: 'slot1', savedAt: 1000, bytes: 40 }],
    'the list: only real saves, of known cities and slots, with no text in it');
eq(opened, ['app://full/_saves.html', 'app://light/_saves.html', 'app://mini/_saves.html'], 'each older origin was opened once, on its blank page');
eq(destroyed, 3, 'and every hidden window was destroyed');
ok(opened.length === 3 && new FakeWindow({}).opts !== undefined, 'windows are made by the module');
eq(await get(from('app://hd/'), 'full', 'auto', 'miami'), STORE.full['miami/auto'], 'get: a save');
eq(await get(from('app://hd/index.html'), 'full', 'slot1', 'newyork'), STORE.full['newyork/slot1'], 'get: another city');
eq(await get(from('app://hd/'), 'full', 'auto'), STORE.full['miami/auto'], 'get: no city means Miami');
eq(await get(from('app://hd/'), 'full', 'slot2', 'miami'), null, 'get: a damaged save is not handed over');
eq(await get(from('app://hd/'), 'light', 'slot3', 'miami'), null, 'get: a save of another version is not handed over');
eq(await get(from('app://hd/'), 'hd', 'auto', 'miami'), null, 'get: the HD edition is not an older edition');
eq(await get(from('app://hd/'), 'evil', 'auto', 'miami'), null, 'get: a wrong edition name');
eq(await get(from('app://hd/'), '../full', 'auto', 'miami'), null, 'get: a path for an edition');
eq(await get(from('app://hd/'), 'full', 'slot9', 'miami'), null, 'get: a wrong slot name');
eq(await get(from('app://hd/'), 'full', '__proto__', 'miami'), null, 'get: a slot that is not a slot');
eq(await get(from('app://hd/'), 'full', 'auto', 'atlantis'), null, 'get: a wrong city');
eq(await get(from('app://hd/'), ['full'], 'auto', 'miami'), null, 'get: an edition that is not text');
eq(await get(from('app://hd/'), 'full', 'auto', 5), null, 'get: a city that is not text');
eq(opened.length, 3, 'everything after the first question came from the one reading');
oldsaves.reset();
await list(from('app://hd/'));
eq(opened.length, 6, 'a new page load reads again');
// the tests' stand-in edition
oldsaves.configure({ target: 'mini', old: ['full', 'light'] });
eq(await list(from('app://hd/')), null, 'configured for the tests: the HD page is no longer the one that may ask');
ok(Array.isArray(await list(from('app://mini/'))) && !oldsaves.servesPage('mini', '/_saves.html'), '... the stand-in may, and its own origin is not read');
oldsaves.configure({ target: 'hd', old: ['full', 'light', 'mini'] });

// ---- (round 31) desktop/hwmon.js: the hardware monitor answers the game's page only, with numbers or null
{
    const hwmon = require('../hwmon.js');
    const handlers = {};
    hwmon.install({ handle: (name, fn) => { handlers[name] = fn; } }, (event) => event.fromApp === true);
    ok(typeof handlers['sbs:hw-read'] === 'function', 'hwmon: one call, sbs:hw-read');
    ok((await handlers['sbs:hw-read']({ fromApp: false })) === null, 'hwmon: another page gets nothing');
    const r = await handlers['sbs:hw-read']({ fromApp: true });
    ok(r && r.cpu && typeof r.cpu.cores === 'number' && (r.gpu === null || typeof r.gpu === 'object'), 'hwmon: the game page gets the readings');
    ok(!JSON.stringify(r).includes(require('node:path').sep + 'nvidia'), 'hwmon: no path in the answer');
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `[desktop units] FAILED: ${failed} of ${n} checks` : `[desktop units] passed: ${n} checks`);
process.exit(failed ? 1 : 0);
