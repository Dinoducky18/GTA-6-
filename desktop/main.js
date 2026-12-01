// SBS - Sandbox Simulator, desktop edition: the main process.
//
// One window. It opens on the launcher (app://launcher/), where the player picks the Full,
// Light or Mini edition; the game then opens in the same window. Every page is served by the
// app's own secure protocol (app://<host>/...), never file://, so each edition has one stable
// origin and its saves (localStorage, IndexedDB) stay on disk across restarts:
//   app://launcher/  the launcher page (desktop/launcher/)
//   app://full/      the Full edition   (game/full.html)
//   app://light/     the Light edition  (game/light.html)
//   app://mini/      the Mini edition   (game/mini.html)
// The three editions are three origins, so their saves are kept apart as they are in the browser.
//
// Security: context isolation, no Node in pages, the Chromium sandbox, a strict Content Security
// Policy on every page, no navigation away from app://, external http(s) links opened in the
// default browser, no new windows, only the official music embeds (Spotify, YouTube,
// SoundCloud) allowed, and only inside iframes. No DevTools and no menus in the packaged build.

'use strict';

const { app, BrowserWindow, protocol, net, session, shell, ipcMain, screen, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const APP_NAME = 'SBS - Sandbox Simulator';
const SCHEME = 'app';
const EDITIONS = {
    full: { file: 'full.html', label: 'Full' },
    light: { file: 'light.html', label: 'Light' },
    mini: { file: 'mini.html', label: 'Mini' },
};
const GAME_DIR = path.join(__dirname, 'game');
const LAUNCHER_DIR = path.join(__dirname, 'launcher');
// The test build (SBS_TEST=1, never set in a shipped build) reports what happens to stdout.
const TEST = process.env.SBS_TEST === '1';
// DevTools only when running from source with SBS_DEVTOOLS=1; never in the packaged app.
const DEVTOOLS = !app.isPackaged && process.env.SBS_DEVTOOLS === '1';

// The official music embeds: allowed as iframes only (frame-src), with their pictures.
const EMBED_FRAME_HOSTS = ['open.spotify.com', 'www.youtube.com', 'www.youtube-nocookie.com', 'w.soundcloud.com'];
const EMBED_IMG = ['https://*.scdn.co', 'https://*.spotifycdn.com', 'https://*.ytimg.com', 'https://*.sndcdn.com'];
// What YouTube asks apps without a web address to send as the embedding page (its "client
// identity" rule for embeds); sent only on requests for YouTube's embed page.
const YT_REFERRER = 'https://com.sbs.sandboxsimulator';

app.setName(APP_NAME);

// ---- performance: before the app is ready ----
// V8's JIT stays on (no --jitless). Hardware acceleration stays on; the GPU blocklist is
// ignored so that older or uncommon graphics cards still get WebGL 2 on the GPU.
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
// Make the laptop's fast graphics card the choice where there are two.
app.commandLine.appendSwitch('force_high_performance_gpu');
// Spotify/YouTube are third-party frames: let them play sound without a click inside them.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

protocol.registerSchemesAsPrivileged([{
    scheme: SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true },
}]);

// ---- the settings file (in the user's app data folder) ----
const PREFS_FILE = () => path.join(app.getPath('userData'), 'sbs-desktop.json');
const DEFAULT_PREFS = { edition: 'light', autoStart: false, bounds: null, maximized: false, fullScreen: false };
let prefs = { ...DEFAULT_PREFS };
function loadPrefs() {
    try { prefs = { ...DEFAULT_PREFS, ...JSON.parse(fs.readFileSync(PREFS_FILE(), 'utf8')) }; } catch (e) { prefs = { ...DEFAULT_PREFS }; }
    if (!EDITIONS[prefs.edition]) prefs.edition = DEFAULT_PREFS.edition;
    prefs.autoStart = !!prefs.autoStart;
}
function savePrefs() {
    try {
        fs.mkdirSync(path.dirname(PREFS_FILE()), { recursive: true });
        const tmp = PREFS_FILE() + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify(prefs, null, 2));
        fs.renameSync(tmp, PREFS_FILE());
    } catch (e) { /* not fatal: the choices are simply not remembered */ }
}

// ---- the Content Security Policy ----
// The game is one HTML file with its code inline: build-app.mjs records the SHA-256 of each
// inline script (game/csp.json), so only that exact code may run. Without the record (running
// from source) inline scripts are allowed, still with no remote scripts at all.
// csp.json: { hashes: { full: [...], light: [...], mini: [...] }, evalFor: [], musicApis: false }
let policy = { hashes: null, evalFor: [], musicApis: false };
try { policy = { ...policy, ...JSON.parse(fs.readFileSync(path.join(GAME_DIR, 'csp.json'), 'utf8')) }; } catch (e) { /* running from source */ }
// The music services' player-control scripts (YouTube IFrame API, Spotify iFrame API,
// SoundCloud Widget API). They run in the game's own page, so they are NOT allowed unless the
// app was built with --allow-music-apis; without them the game uses the plain embeds.
const MUSIC_API_SCRIPTS = ['https://www.youtube.com/iframe_api', 'https://www.youtube.com/s/player/', 'https://open.spotify.com/embed/iframe-api/', 'https://open.spotifycdn.com/cdn/build/', 'https://w.soundcloud.com/player/api.js'];
function gameCsp(edition) {
    const h = policy.hashes && policy.hashes[edition];
    const inline = h && h.length ? h.map((x) => `'sha256-${x}'`).join(' ') : "'unsafe-inline'";
    const apis = policy.musicApis ? ' ' + MUSIC_API_SCRIPTS.join(' ') : '';
    // Only if build-app.mjs could not take the codec worker's eval out (see there).
    const evalSrc = (policy.evalFor || []).includes(edition) ? " 'unsafe-eval'" : '';
    return [
        "default-src 'self'",
        `script-src 'self' ${inline}${evalSrc} 'wasm-unsafe-eval' blob:${apis}`,
        "worker-src 'self' blob:",
        "style-src 'self' 'unsafe-inline'",
        `img-src 'self' data: blob: ${EMBED_IMG.join(' ')}`,
        // A pasted link to an audio file plays in an <audio> element (sound only, no code).
        "media-src 'self' data: blob: https:",
        "font-src 'self' data:",
        "connect-src 'self' data: blob:",
        `frame-src ${EMBED_FRAME_HOSTS.map((x) => 'https://' + x).join(' ')}`,
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'none'",
        "frame-ancestors 'none'",
    ].join('; ');
}
const LAUNCHER_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

// The game's texture/model decoder worker (see build-app.mjs): a loader that runs the worker code
// the game sends as its first message. Its own CSP allows eval in this worker only; it has no
// page to touch and may not connect anywhere.
const CODEC_WORKER = "'use strict';\nself.onmessage = (e) => { self.onmessage = null; if (typeof e.data === 'string') (0, eval)(e.data); };\n";
const CODEC_WORKER_CSP = "default-src 'none'; script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval' blob:; connect-src 'none'; worker-src 'none'";
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json' };

function editionFile(ed) { return path.join(GAME_DIR, EDITIONS[ed].file); }
function editionAvailable(ed) { return !!EDITIONS[ed] && fs.existsSync(editionFile(ed)); }

// Resolve app://<host>/<path> to a file inside the app, or null. Nothing outside the app's
// own folders can be reached (no "..", no absolute paths).
function resolveRequest(url) {
    let u;
    try { u = new URL(url); } catch (e) { return null; }
    if (u.protocol !== SCHEME + ':') return null;
    let rel;
    try { rel = decodeURIComponent(u.pathname); } catch (e) { return null; }
    if (u.hostname === 'launcher') {
        if (rel === '/' || rel === '') rel = '/index.html';
        const file = path.normalize(path.join(LAUNCHER_DIR, rel));
        if (!file.startsWith(LAUNCHER_DIR + path.sep)) return null;
        return { file, csp: LAUNCHER_CSP };
    }
    if (EDITIONS[u.hostname]) {
        // Each edition is a single page: its root and /index.html are the game file.
        if (rel === '/' || rel === '' || rel === '/index.html') return { file: editionFile(u.hostname), csp: gameCsp(u.hostname), edition: u.hostname };
        if (rel === '/favicon.ico') return { file: path.join(LAUNCHER_DIR, 'icon.png') };
        if (rel === '/codec-worker.js') return { body: CODEC_WORKER, type: MIME['.js'], csp: CODEC_WORKER_CSP };
        return null;
    }
    return null;
}

async function handleAppRequest(request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
    const r = resolveRequest(request.url);
    if (r && r.body) {
        return new Response(request.method === 'HEAD' ? null : r.body, { status: 200, headers: { 'content-type': r.type, 'content-security-policy': r.csp, 'x-content-type-options': 'nosniff', 'cache-control': 'no-cache' } });
    }
    if (!r || !fs.existsSync(r.file)) {
        if (TEST) console.log(`SBS_TEST protocol 404 ${request.url}`);
        return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain' } });
    }
    const res = await net.fetch(pathToFileURL(r.file).toString());
    const headers = new Headers();
    headers.set('content-type', MIME[path.extname(r.file).toLowerCase()] || 'application/octet-stream');
    headers.set('x-content-type-options', 'nosniff');
    headers.set('cache-control', 'no-cache');
    // The game shares nothing with other sites; a page from another site cannot read it.
    headers.set('cross-origin-resource-policy', 'same-origin');
    headers.set('referrer-policy', 'strict-origin-when-cross-origin');
    if (r.csp) headers.set('content-security-policy', r.csp);
    const len = res.headers.get('content-length');
    if (len) headers.set('content-length', len);
    return new Response(request.method === 'HEAD' ? null : res.body, { status: 200, headers });
}

// ---- web security for the one session ----
function isAppUrl(url) { try { return new URL(url).protocol === SCHEME + ':'; } catch (e) { return false; } }
function hostOf(url) { try { return new URL(url).hostname; } catch (e) { return ''; } }
function openExternal(url) {
    try {
        const u = new URL(url);
        if (u.protocol === 'https:' || u.protocol === 'http:') { shell.openExternal(u.toString()); return true; }
    } catch (e) { /* not a URL */ }
    return false;
}

function secureSession(ses) {
    // No spell checker: it would download dictionaries from Google at start.
    try { ses.setSpellCheckerEnabled(false); ses.setSpellCheckerLanguages([]); } catch (e) { /* not on every platform */ }
    // Permissions: the game may lock the mouse pointer, go full screen and write to the
    // clipboard; the Spotify embed may ask for protected media (it gets the preview anyway).
    const allowFor = (perm, origin) => {
        if (['fullscreen', 'pointerLock', 'clipboard-sanitized-write'].includes(perm)) return isAppUrl(origin) || EMBED_FRAME_HOSTS.includes(hostOf(origin));
        if (perm === 'mediaKeySystem') return hostOf(origin) === 'open.spotify.com';
        return false;
    };
    ses.setPermissionRequestHandler((wc, perm, cb, details) => cb(allowFor(perm, details.requestingUrl || (wc && wc.getURL()) || '')));
    ses.setPermissionCheckHandler((wc, perm, origin) => allowFor(perm, origin || ''));
    ses.setDevicePermissionHandler(() => false);
    if (ses.setDisplayMediaRequestHandler) ses.setDisplayMediaRequestHandler((req, cb) => cb({}));

    // Requests: the window's own page may only be an app:// page; a frame may only be one of
    // the official music embeds (and whatever those embeds load for themselves).
    ses.webRequest.onBeforeRequest((details, cb) => {
        const url = details.url;
        if (TEST && /^https?:/.test(url)) console.log(`SBS_TEST request ${details.resourceType} ${url.slice(0, 120)}`);
        if (details.resourceType === 'mainFrame' && !isAppUrl(url) && !url.startsWith('devtools:')) {
            if (TEST) console.log(`SBS_TEST blocked mainFrame ${url}`);
            return cb({ cancel: true });
        }
        if (details.resourceType === 'subFrame' && /^https?:/.test(url)) {
            const ok = EMBED_FRAME_HOSTS.includes(hostOf(url)) || (details.frame && details.frame.parent && details.frame.parent.parent);
            if (!ok) { if (TEST) console.log(`SBS_TEST blocked subFrame ${url}`); return cb({ cancel: true }); }
        }
        cb({});
    });
    ses.webRequest.onBeforeSendHeaders({ urls: ['https://www.youtube.com/embed/*', 'https://www.youtube-nocookie.com/embed/*'] }, (details, cb) => {
        const h = details.requestHeaders;
        delete h.referer;
        h.Referer = YT_REFERRER + '/';
        cb({ requestHeaders: h });
    });

    // Downloads (exported saves, photos, recorded sounds): only from the app's own pages,
    // and Windows asks where to save them.
    ses.on('will-download', (event, item, wc) => {
        const from = wc && wc.getURL();
        if (!from || !isAppUrl(from)) { event.preventDefault(); return; }
        const u = item.getURL();
        if (!/^(blob|data):/.test(u)) { event.preventDefault(); return; }
        item.setSaveDialogOptions({ title: 'Save', defaultPath: path.join(app.getPath('downloads'), item.getFilename()) });
    });
}

// ---- the window ----
let win = null;
let saveTimer = null;
function boundsVisible(b) {
    if (!b || !Number.isFinite(b.x) || !Number.isFinite(b.y) || !(b.width > 300) || !(b.height > 200)) return false;
    return screen.getAllDisplays().some((d) => {
        const a = d.workArea;
        return b.x + 80 < a.x + a.width && b.x + b.width - 80 > a.x && b.y + 30 < a.y + a.height && b.y + 10 > a.y - 30;
    });
}
function rememberBounds() {
    if (!win || win.isDestroyed()) return;
    prefs.maximized = win.isMaximized();
    prefs.fullScreen = win.isFullScreen();
    if (!prefs.maximized && !prefs.fullScreen && !win.isMinimized()) prefs.bounds = win.getBounds();
    savePrefs();
}
function rememberSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(rememberBounds, 500); }

function createWindow() {
    const b = boundsVisible(prefs.bounds) ? prefs.bounds : { width: 1280, height: 760 };
    win = new BrowserWindow({
        ...b,
        minWidth: 640,
        minHeight: 400,
        show: false,
        title: APP_NAME,
        backgroundColor: '#051A53',
        icon: path.join(LAUNCHER_DIR, 'icon.png'),
        autoHideMenuBar: true,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            nodeIntegrationInWorker: false,
            nodeIntegrationInSubFrames: false,
            sandbox: true,
            webSecurity: true,
            allowRunningInsecureContent: false,
            experimentalFeatures: false,
            webviewTag: false,
            navigateOnDragDrop: false,
            spellcheck: false,
            devTools: DEVTOOLS,
            backgroundThrottling: false,
            webgl: true,
            autoplayPolicy: 'no-user-gesture-required',
        },
    });
    win.setMenu(null);
    if (prefs.maximized) win.maximize();
    if (prefs.fullScreen) win.setFullScreen(true);
    win.once('ready-to-show', () => win.show());
    if (TEST) win.show();
    win.on('resize', rememberSoon);
    win.on('move', rememberSoon);
    win.on('maximize', rememberSoon);
    win.on('unmaximize', rememberSoon);
    win.on('enter-full-screen', rememberSoon);
    win.on('leave-full-screen', rememberSoon);
    win.on('close', rememberBounds);
    win.on('page-title-updated', (e) => { e.preventDefault(); });

    const wc = win.webContents;
    // Keys the window handles itself: F11 full screen, Ctrl+Shift+L back to the launcher.
    // Reload and DevTools keys do nothing (there is no menu that would offer them).
    wc.on('before-input-event', (event, input) => {
        if (input.type !== 'keyDown') return;
        const key = (input.key || '').toLowerCase();
        const ctrl = input.control || input.meta;
        if (input.key === 'F11' || (input.alt && key === 'enter')) { event.preventDefault(); win.setFullScreen(!win.isFullScreen()); return; }
        if (ctrl && input.shift && key === 'l') { event.preventDefault(); showLauncher(true); return; }
        if (!DEVTOOLS && (input.key === 'F12' || (ctrl && input.shift && ['i', 'j', 'c'].includes(key)))) { event.preventDefault(); return; }
        if ((ctrl && key === 'r') || input.key === 'F5') { event.preventDefault(); }
    });
    // No navigation away from the app; links to websites open in the default browser.
    wc.on('will-navigate', (event, url) => {
        if (isAppUrl(url)) return;
        event.preventDefault();
        if (TEST) console.log(`SBS_TEST will-navigate blocked ${url}`);
        else openExternal(url);
    });
    wc.on('will-redirect', (event, url) => { if (!isAppUrl(url)) event.preventDefault(); });
    wc.on('will-attach-webview', (event) => event.preventDefault());
    wc.setWindowOpenHandler(({ url }) => {
        if (TEST) console.log(`SBS_TEST window-open denied ${url}`);
        else openExternal(url);
        return { action: 'deny' };
    });
    // Frames: only the music embeds may be framed by the game (and they may move within their own sites).
    wc.on('will-frame-navigate', (details) => {
        if (details.isMainFrame) return;
        const url = details.url;
        if (/^https?:/.test(url) || url === 'about:blank' || url.startsWith('about:srcdoc')) return;
        details.preventDefault();
    });
    if (TEST) { wc.on('did-fail-load', (e, code, desc, url) => console.log(`SBS_TEST did-fail-load ${code} ${desc} ${url}`)); wc.on('did-finish-load', () => console.log(`SBS_TEST did-finish-load ${wc.getURL()}`)); }
    wc.on('render-process-gone', (e, d) => { if (TEST) console.log(`SBS_TEST render-process-gone ${d.reason}`); });
    if (TEST) wc.on('console-message', (e) => { const m = e.message || ''; if (/error|Refused|Content Security/i.test(m)) console.log(`SBS_TEST console ${m.slice(0, 300)}`); });
    win.on('closed', () => { win = null; });
}

function showLauncher(manual) {
    if (!win) return;
    win.loadURL(`${SCHEME}://launcher/index.html${manual ? '?manual=1' : ''}`);
}
function startEdition(ed) {
    if (!win || !editionAvailable(ed)) return false;
    if (TEST) console.log(`SBS_TEST start ${ed} ${Date.now()}`);
    win.loadURL(`${SCHEME}://${ed}/`);
    return true;
}

// ---- messages from the launcher page (and only from it) ----
function fromLauncher(event) {
    try { const u = new URL(event.senderFrame.url); return u.protocol === SCHEME + ':' && u.hostname === 'launcher' && event.senderFrame === event.sender.mainFrame; } catch (e) { return false; }
}
function fromApp(event) {
    try { return isAppUrl(event.senderFrame.url) && event.senderFrame === event.sender.mainFrame; } catch (e) { return false; }
}
ipcMain.handle('sbs:launcher-info', (event) => {
    if (!fromLauncher(event)) return null;
    return {
        appName: APP_NAME,
        version: app.getVersion(),
        edition: prefs.edition,
        autoStart: prefs.autoStart,
        available: Object.fromEntries(Object.keys(EDITIONS).map((k) => [k, editionAvailable(k)])),
        sizes: Object.fromEntries(Object.keys(EDITIONS).map((k) => { try { return [k, fs.statSync(editionFile(k)).size]; } catch (e) { return [k, 0]; } })),
        test: TEST,
    };
});
ipcMain.handle('sbs:start', (event, ed, autoStart) => {
    if (!fromLauncher(event) || typeof ed !== 'string' || !editionAvailable(ed)) return false;
    prefs.edition = ed;
    prefs.autoStart = !!autoStart;
    savePrefs();
    return startEdition(ed);
});
ipcMain.handle('sbs:set-auto-start', (event, on) => {
    if (!fromLauncher(event)) return false;
    prefs.autoStart = !!on;
    savePrefs();
    return true;
});
ipcMain.handle('sbs:open-external', (event, url) => (fromLauncher(event) && typeof url === 'string') ? openExternal(url) : false);
ipcMain.on('sbs:back-to-launcher', (event) => { if (fromApp(event)) showLauncher(true); });
ipcMain.on('sbs:toggle-fullscreen', (event) => { if (fromApp(event) && win) win.setFullScreen(!win.isFullScreen()); });

// ---- start ----
if (!app.requestSingleInstanceLock()) {
    app.quit();
} else {
    app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
    app.on('web-contents-created', (e, contents) => {
        contents.on('will-attach-webview', (ev) => ev.preventDefault());
        contents.setWindowOpenHandler(({ url }) => { if (!TEST) openExternal(url); return { action: 'deny' }; });
    });
    app.whenReady().then(() => {
        Menu.setApplicationMenu(null);
        loadPrefs();
        protocol.handle(SCHEME, handleAppRequest);
        secureSession(session.defaultSession);
        createWindow();
        // The launcher decides whether to go straight into the last edition (it shows a short
        // countdown with a button to stay on the launcher).
        showLauncher(false);
        if (TEST) {
            try { require('./test-hooks.js').install({ app, win, prefs, startEdition, showLauncher, SCHEME }); } catch (e) { console.log('SBS_TEST no test hooks in this build'); }
        }
    });
    app.on('before-quit', () => { try { session.defaultSession.flushStorageData(); } catch (e) { /* nothing to flush */ } });
    app.on('window-all-closed', () => app.quit());
}
