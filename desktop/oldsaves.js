// SBS - Sandbox Simulator, desktop edition: saves of the app's older editions, for the HD game (round 22).
//
// The one-game app is the HD edition (origin app://hd). Games saved in the app's Full, Light and Mini editions are
// in those editions' own storage (origins app://full, app://light, app://mini) and so cannot be seen from the HD
// game. This module reads them for it. Nothing in the old origins is changed or deleted.
//
// How they are read. Chromium keeps a page's storage in a database under the profile that must not be opened by
// hand while the app runs. So the app lets Chromium read it: for each old origin a hidden window (not shown,
// sandboxed, context-isolated, no preload, the app's own session) opens app://<origin>/_saves.html, a fixed blank
// page with no script that main.js serves for the old origins only, and READ below, a fixed text with nothing put
// into it, is run there to read the known save keys. The window is destroyed at once. It happens only when the
// HD game asks, once per page load, with a time limit.
//
// What the page gets: two calls (preload.js: sbsDesktop.oldSaves), each checked here:
//   'sbs:old-saves-list'  -> [{ edition, city, slot, savedAt, bytes }]   (null: not this page's to ask)
//   'sbs:old-saves-get' (edition, slot, city) -> the save's JSON text    (null: refused or not there)
//   who asks   the HD game page: scheme app:, host 'hd', its root page, the main frame of the app's own window
//   edition    one of 'full', 'light', 'mini';  slot  one of 'auto', 'slot1', 'slot2', 'slot3'
//   city       one of the game's cities (each city keeps its own saves); 'miami' when not given
//   a save     at most 4 MB, parses as JSON, an object with version === 1 and a number for money (what the game's
//              own importSave() asks for); anything else is not listed and not handed over
'use strict';

const SLOTS = ['auto', 'slot1', 'slot2', 'slot3'];
const CITIES = ['miami', 'newyork', 'atlanta', 'losangeles', 'lasvegas', 'houston'];
const MAX_BYTES = 4 * 1048576;
const TIMEOUT_MS = 8000;
const PAGE_PATH = '/_saves.html';
// the blank page: no script, and a policy under which none could load
const PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>SBS - Sandbox Simulator</title></head><body></body></html>';
const PAGE_CSP = "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
// The one text ever run in the blank page. The key names are the game's own (web/src/core/settings.js: GKEY,
// slotKey; web/src/core/city.js: SAVE_SUFFIX). Fixed: nothing from any page or call is put into it.
const READ = `(() => {
    const out = {};
    try {
        const ls = window.localStorage;
        const cities = ['miami', 'newyork', 'atlanta', 'losangeles', 'lasvegas', 'houston'];
        const slots = ['auto', 'slot1', 'slot2', 'slot3'];
        for (const c of cities) for (const s of slots) {
            const key = 'sbs.save.v1' + (c === 'miami' ? '' : '.' + c) + (s === 'auto' ? '' : '.' + s);
            const v = ls.getItem(key);
            if (typeof v === 'string' && v.length > 1 && v.length <= 4194304) out[c + '/' + s] = v;
        }
        const t = ls.getItem('sbs.traveller.v1');
        if (typeof t === 'string' && t.length > 1 && t.length <= 524288) out['extra/traveller'] = t;
        for (const c of cities) { const a = ls.getItem('sbs.album.v1.' + c); if (typeof a === 'string' && a.length > 1 && a.length <= 524288) out['extra/album/' + c] = a; }
    } catch (e) { out.error = 'storage'; }
    return out;
})()`;

// The traveller's record (all cities) and a city's album from what an origin gave: only texts that are a JSON object.
function extrasOf(got, city) {
    const out = {};
    let any = false;
    for (const [k, name] of [['traveller', 'extra/traveller'], ['album', 'extra/album/' + city]]) {
        const v = got[name];
        if (typeof v !== 'string' || v.length < 2 || v.length > 524288) continue;
        try { const o = JSON.parse(v); if (o && typeof o === 'object') { out[k] = v; any = true; } } catch (e) { /* not JSON: left behind */ }
    }
    return any ? out : null;
}

// Who may ask, and whose saves are read. (configure() is for the automated tests only, called by test-hooks.js,
// which is not in a shipped build: there the HD edition's asset pack is not built, so another edition stands in.)
const cfg = { target: 'hd', old: ['full', 'light', 'mini'] };
function configure(c) {
    if (c && typeof c.target === 'string') cfg.target = c.target;
    if (c && Array.isArray(c.old)) cfg.old = c.old.filter((e) => typeof e === 'string');
    reset();
}
const oldList = () => cfg.old.filter((e) => e !== cfg.target);
// main.js: is this origin one whose blank page is served?
function servesPage(host, rel) { return rel === PAGE_PATH && oldList().includes(host); }

// A save's text, checked. Returns { savedAt, bytes } or null.
function check(text) {
    if (typeof text !== 'string' || text.length < 2 || text.length > MAX_BYTES) return null;
    const bytes = Buffer.byteLength(text, 'utf8');
    if (bytes > MAX_BYTES) return null;
    let g = null;
    try { g = JSON.parse(text); } catch (e) { return null; }
    if (!g || typeof g !== 'object' || Array.isArray(g) || g.version !== 1 || typeof g.money !== 'number') return null;
    return { savedAt: Number.isFinite(g.savedAt) ? g.savedAt : 0, bytes };
}

let cache = null;        // a promise of [{ edition, city, slot, savedAt, bytes, text }]
let generation = 0;
function reset() { cache = null; generation++; }

function install(ipcMain, { BrowserWindow, session, scheme, getWin, log }) {
    const say = (m) => { if (log) log(m); };
    // One old origin's saves, as its storage holds them: { 'city/slot': text } or null.
    const readOrigin = (edition) => new Promise((resolve) => {
        let w = null, done = false, timer = null;
        const finish = (v) => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            try { if (w && !w.isDestroyed()) w.destroy(); } catch (e) { /* gone */ }
            resolve(v);
        };
        timer = setTimeout(() => { say(`old-saves ${edition} timeout`); finish(null); }, TIMEOUT_MS);
        try {
            const url = `${scheme}://${edition}${PAGE_PATH}`;
            w = new BrowserWindow({
                show: false, width: 320, height: 200, skipTaskbar: true, focusable: false, paintWhenInitiallyHidden: false,
                webPreferences: {
                    session: session.defaultSession, sandbox: true, contextIsolation: true, nodeIntegration: false, nodeIntegrationInWorker: false,
                    nodeIntegrationInSubFrames: false, webSecurity: true, allowRunningInsecureContent: false, webviewTag: false, devTools: false,
                    webgl: false, spellcheck: false, images: false, navigateOnDragDrop: false,
                },
            });
            w.setMenu(null);
            const wc = w.webContents;
            wc.setAudioMuted(true);
            wc.on('will-navigate', (e) => e.preventDefault());
            wc.on('will-redirect', (e) => e.preventDefault());
            wc.once('did-fail-load', () => finish(null));
            wc.once('render-process-gone', () => finish(null));
            wc.once('did-finish-load', async () => {
                try {
                    if (wc.getURL() !== url) return finish(null);
                    const r = await wc.executeJavaScript(READ, false);
                    finish(r && typeof r === 'object' ? r : null);
                } catch (e) { finish(null); }
            });
            w.loadURL(url).catch(() => finish(null));
        } catch (e) { finish(null); }
    });

    const load = () => {
        if (cache) return cache;
        const gen = generation;
        const p = (async () => {
            const all = [];
            for (const edition of oldList()) {
                const got = await readOrigin(edition);
                if (!got) continue;
                // (only the names this module knows are looked at, never the keys of what came back)
                for (const city of CITIES) for (const slot of SLOTS) {
                    const text = got[`${city}/${slot}`];
                    const ok = check(text);
                    if (ok) all.push({ edition, city, slot, savedAt: ok.savedAt, bytes: ok.bytes, text, extras: extrasOf(got, city) });
                }
            }
            say(`old-saves read ${all.length}`);
            return all;
        })();
        cache = p;
        // (the game page changed while this was read: the next question reads again)
        p.then(() => { if (gen !== generation && cache === p) cache = null; }, () => { if (cache === p) cache = null; });
        return p;
    };

    // The HD game's own page, in the main frame of the app's window.
    const allowed = (event) => {
        try {
            const win = getWin();
            if (!win || win.isDestroyed() || event.sender !== win.webContents || event.senderFrame !== event.sender.mainFrame) return false;
            const u = new URL(event.senderFrame.url);
            return u.protocol === scheme + ':' && u.hostname === cfg.target && (u.pathname === '/' || u.pathname === '/index.html');
        } catch (e) { return false; }
    };
    const list = async (event) => {
        if (!allowed(event)) return null;
        let all = [];
        try { all = await load(); } catch (e) { all = []; }
        return all.map((e) => ({ edition: e.edition, city: e.city, slot: e.slot, savedAt: e.savedAt, bytes: e.bytes }));
    };
    const get = async (event, edition, slot, city) => {
        if (!allowed(event)) return null;
        if (typeof edition !== 'string' || !oldList().includes(edition)) return null;
        if (typeof slot !== 'string' || !SLOTS.includes(slot)) return null;
        const c = city === undefined || city === null ? 'miami' : city;
        if (typeof c !== 'string' || !CITIES.includes(c)) return null;
        let all = [];
        try { all = await load(); } catch (e) { all = []; }
        const e = all.find((x) => x.edition === edition && x.slot === slot && x.city === c);
        if (!e) return null;
        // (what is kept beside the save, the traveller's record and the city's album, rides along in the game's own
        // export form, which its import reads; without any, the save's own text as before)
        if (!e.extras) return e.text;
        try { return JSON.stringify({ format: 'sbs-save', version: 1, save: JSON.parse(e.text), extras: e.extras }); } catch (err) { return e.text; }
    };
    ipcMain.handle('sbs:old-saves-list', list);
    ipcMain.handle('sbs:old-saves-get', get);
    exports.handlers = { list, get };
}

exports.install = install;
exports.reset = reset;
exports.configure = configure;
exports.servesPage = servesPage;
exports.check = check;
exports.PAGE = PAGE;
exports.PAGE_CSP = PAGE_CSP;
exports.PAGE_PATH = PAGE_PATH;
exports.SLOTS = SLOTS;
exports.CITIES = CITIES;
exports.MAX_BYTES = MAX_BYTES;
exports.handlers = null;
