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
//   app://hd/        the HD edition     (game/hd.html; the one-game download holds only this one)
// (round 22) app://full|light|mini/_saves.html is a fixed blank page, served whether or not that edition is in the
// download: the app opens it in a hidden window to read that edition's saved games for the HD game (oldsaves.js).
// The three editions are three origins, so their saves are kept apart as they are in the browser.
//
// Security: context isolation, no Node in pages, the Chromium sandbox, a strict Content Security
// Policy on every page, no navigation away from app://, external http(s) links opened in the
// default browser, no new windows, only the official music embeds (Spotify, YouTube,
// SoundCloud) allowed, and only inside iframes. No DevTools and no menus in the packaged build.

'use strict';

const { app, BrowserWindow, protocol, net, session, shell, ipcMain, screen, Menu, powerSaveBlocker, dialog } = require('electron');
const aicache = require('./aicache.js');
const hwmon = require('./hwmon.js');
const hdtex = require('./hdtex.js');      // (round 26: the launcher's "Build HD textures on this PC")
const oldsaves = require('./oldsaves.js');     // (round 22) the older editions' saves, read for the HD game
const report = require('./report.js');         // (round 22) "Save report to a file"
const hdpack = require('./hdpack.js');
const packs = require('./packs.js');           // (round 31) the four optional packs (.sbspk), read in place: desktop/packs.js
const os = require('node:os');
const { execFile } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const APP_NAME = 'SBS - Sandbox Simulator';
const SCHEME = 'app';
const EDITIONS = {
    hd: { file: 'hd.html', label: 'HD' },
    full: { file: 'full.html', label: 'Full' },
    light: { file: 'light.html', label: 'Light' },
    mini: { file: 'mini.html', label: 'Mini' },
};
const GAME_DIR = path.join(__dirname, 'game');
// The HD edition's assets: files beside app.asar (resources/hd-assets/, put there by build-app.mjs as an
// extra resource, never packed into the archive), served as app://hd/assets/... and read by the game as it
// needs them. Running from source: web/dist/hd/assets/ (node web/build.mjs --hd).
const HD_ASSETS = [app.isPackaged ? path.join(process.resourcesPath, 'hd-assets') : null, path.join(__dirname, '..', 'web', 'dist', 'hd', 'assets')].filter(Boolean).find((d) => fs.existsSync(d)) || path.join(process.resourcesPath || __dirname, 'hd-assets');
// Round 22 (voices): the neural voices' files (the speech model, its runtime, the dictionary, the worker): files beside
// app.asar (resources/voices/, an extra resource like the HD assets), served as app://hd/voices/... and
// app://full/voices/...; the game falls back to its other voices when the folder is not there.
// Running from source: web/dist/voices/ (node web/build.mjs after node web/tools/voices/fetch_voices.mjs).
const VOICES_DIR = [app.isPackaged ? path.join(process.resourcesPath, 'voices') : null, path.join(__dirname, '..', 'web', 'dist', 'voices')].filter(Boolean).find((d) => fs.existsSync(d)) || path.join(process.resourcesPath || __dirname, 'voices');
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

// ---- the settings file (in the user's app data folder), read before anything starts ----
const PREFS_FILE = () => path.join(app.getPath('userData'), 'sbs-desktop.json');
// perf: the launcher's Performance settings. Those marked (restart) apply at the next start.
const DEFAULT_PERF = {
    unlimitedFps: false,   // (restart) no v-sync, no frame cap: disable-frame-rate-limit + disable-gpu-vsync
    dedicatedGpu: true,    // Windows: ask Windows for the high-performance GPU for this .exe (per user, no admin)
    priority: true,        // raise the game's processes to above-normal priority while the window has focus
    angleD3d11: true,      // (restart) Windows: draw WebGL through ANGLE on Direct3D 11
    angleFailed: false,    // set when the GPU process kept failing with D3D11: then Chromium chooses
    resetCaches: false,    // (restart) delete the shader and code caches at the next start
    gpuPrefFor: '',        // the .exe path the Windows GPU preference was written for
};
const DEFAULT_PREFS = { edition: 'light', autoStart: false, bounds: null, maximized: false, fullScreen: false, perf: DEFAULT_PERF };
let prefs = { ...DEFAULT_PREFS };
function loadPrefs() {
    try { prefs = { ...DEFAULT_PREFS, ...JSON.parse(fs.readFileSync(PREFS_FILE(), 'utf8')) }; } catch (e) { prefs = { ...DEFAULT_PREFS }; }
    if (!EDITIONS[prefs.edition]) prefs.edition = DEFAULT_PREFS.edition;
    prefs.autoStart = !!prefs.autoStart;
    prefs.perf = { ...DEFAULT_PERF, ...(prefs.perf && typeof prefs.perf === 'object' ? prefs.perf : {}) };
}
function savePrefs() {
    try {
        fs.mkdirSync(path.dirname(PREFS_FILE()), { recursive: true });
        const tmp = PREFS_FILE() + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify(prefs, null, 2));
        fs.renameSync(tmp, PREFS_FILE());
    } catch (e) { /* not fatal: the choices are simply not remembered */ }
}
loadPrefs();

// ---- caches ----
// Chromium keeps compiled GPU shaders and V8's compiled code in the user data folder, so the
// second start skips that work. "Reset shader cache" deletes them here, before anything uses
// them (saves are in "Local Storage" and "IndexedDB" and are never touched).
const CACHE_DIRS = ['GPUCache', 'ShaderCache', 'GrShaderCache', 'GraphiteDawnCache', 'DawnGraphiteCache', 'DawnWebGPUCache', 'Code Cache'];
if (prefs.perf.resetCaches) {
    for (const d of CACHE_DIRS) { try { fs.rmSync(path.join(app.getPath('userData'), d), { recursive: true, force: true }); } catch (e) { /* in use or absent */ } }
    prefs.perf.resetCaches = false;
    savePrefs();
}

// ---- performance: before the app is ready ----
// V8's JIT stays on (no --jitless). Hardware acceleration stays on; the GPU blocklist is
// ignored so that older or uncommon graphics cards still get WebGL 2 on the GPU.
const PERF_SWITCHES = [];
const sw = (name, value) => { if (value === undefined) app.commandLine.appendSwitch(name); else app.commandLine.appendSwitch(name, value); PERF_SWITCHES.push(value === undefined ? name : `${name}=${value}`); };
sw('ignore-gpu-blocklist');
sw('enable-gpu-rasterization');
sw('enable-zero-copy');
// Round 20 (the game in the background): the renderer is no longer kept at full speed when its window is
// minimised or hidden ('disable-renderer-backgrounding' and 'disable-background-timer-throttling' are gone,
// and the window's backgroundThrottling is on). A window that is only covered by another, or has an overlay
// over it, still counts as on screen (occlusion tracking stays off, below), so that never pauses the game.
sw('disable-backgrounding-occluded-windows');
// Dual-GPU computers: the fast (dedicated) graphics card. (The game also asks WebGL for
// powerPreference 'high-performance' itself.)
sw('force_high_performance_gpu');
// Windows: ANGLE on Direct3D 11 (Chromium's usual choice, made explicit). If the GPU process
// keeps failing with it, the app stops asking and Chromium picks for itself next time.
if (process.platform === 'win32' && prefs.perf.angleD3d11 && !prefs.perf.angleFailed) sw('use-angle', 'd3d11');
// Features a game window does not need: page translation, autofill's server lookups, the media
// keys and the media-session pop-up (the game has its own radio), smooth scrolling. Window
// occlusion tracking is off so that an overlay or a window partly over the game never pauses it.
sw('disable-features', 'Translate,AutofillServerCommunication,AutofillEnableAccountWalletStorage,HardwareMediaKeyHandling,MediaSessionService,GlobalMediaControls,CalculateNativeWinOcclusion');
sw('disable-smooth-scrolling');
// "Unlimited (no v-sync)": off by default; the game paces its own frames.
if (prefs.perf.unlimitedFps) { sw('disable-frame-rate-limit'); sw('disable-gpu-vsync'); }
// Less garbage-collection stutter: a larger young generation (fewer minor GCs for the many
// short-lived objects a frame makes). Chromium's default here is 32 MB; 64 MB measured a
// slightly lower 99th-percentile pause (see the report). The old generation is left to V8,
// which sizes it from the computer's memory (up to about 4 GB, the limit of Electron's
// pointer-compressed heap); a per-edition size cannot be set without restarting the app.
// js-flags given on the command line are kept (they come last and win).
// Round 20: a ceiling on the page's JavaScript heap (objects only: the big typed arrays of the land and the
// textures on the graphics card are not counted in it). Measured in play: the heap of objects stays under
// 0.5 GB in every edition (see the report); V8 would otherwise let it grow to about 4 GB before it
// collects in earnest. 2 GB leaves a four-fold margin; SBS_NO_HEAP_CAP=1 takes the ceiling off.
const HEAP_CAP_MB = 2048;
const JS_FLAGS = '--max-semi-space-size=64' + (process.env.SBS_NO_HEAP_CAP ? '' : ` --max-old-space-size=${HEAP_CAP_MB}`);
if (!process.env.SBS_NO_JSFLAGS) {
    const given = app.commandLine.getSwitchValue('js-flags');
    sw('js-flags', given ? `${JS_FLAGS} ${given}` : JS_FLAGS);
}
// Round 20 (AI textures, web/src/assets/aiupscale): WebNN, the browser's neural-network API, so the game can run its
// texture network on the NPU (or the graphics card). Behind a feature switch in this Chromium; merged with any
// enable-features given on the command line. WebNNOnnxRuntime: the Windows ML backend (NPU drivers through ONNX Runtime).
{
    const given = app.commandLine.getSwitchValue('enable-features');
    sw('enable-features', [given, 'WebMachineLearningNeuralNetwork,WebNNOnnxRuntime'].filter(Boolean).join(','));
    const blink = app.commandLine.getSwitchValue('enable-blink-features');
    sw('enable-blink-features', [blink, 'MachineLearningNeuralNetwork'].filter(Boolean).join(','));
}
// Spotify/YouTube are third-party frames: let them play sound without a click inside them.
sw('autoplay-policy', 'no-user-gesture-required');

protocol.registerSchemesAsPrivileged([{
    scheme: SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true },
}]);

// ---- the Content Security Policy ----
// The game is one HTML file with its code inline: build-app.mjs records the SHA-256 of each
// inline script (game/csp.json), so only that exact code may run. Without the record (running
// from source) inline scripts are allowed, still with no remote scripts at all.
// csp.json: { hashes: { full: [...], light: [...], mini: [...] }, evalFor: [], musicApis: false }
let policy = { hashes: null, evalFor: [], musicApis: false, spotifyEval: false };
try { policy = { ...policy, ...JSON.parse(fs.readFileSync(path.join(GAME_DIR, 'csp.json'), 'utf8')) }; } catch (e) { /* running from source */ }
// The music services' player-control scripts (YouTube IFrame API, Spotify iFrame API,
// SoundCloud Widget API). They run in the game's own page; allowed by default (exactly these
// addresses) so the game's "Play a link" can control the player. Built with --no-music-apis,
// the game falls back to the plain embeds.
const MUSIC_API_SCRIPTS = ['https://www.youtube.com/iframe_api', 'https://www.youtube.com/s/player/', 'https://open.spotify.com/embed/iframe-api/', 'https://embed-cdn.spotifycdn.com/_next/static/', 'https://w.soundcloud.com/player/api.js'];
// (round 30) multiplayer room codes: the public WebTorrent trackers the game may meet on (web/src/net/tracker.js
// DEFAULT_TRACKERS; keep the two lists the same). Only these wss:// hosts, and only used after Host or Join.
const TRACKER_ORIGINS = ['wss://tracker.openwebtorrent.com', 'wss://tracker.webtorrent.dev', 'wss://tracker.novage.com.ua', 'wss://tracker.btorrent.xyz', 'wss://tracker.files.fm:7073'];
function signalOrigin() {
    try { const u = new URL(String(policy.signal || '')); return u.protocol === 'https:' && !u.username && u.pathname === '/' ? u.origin : ''; } catch (e) { return ''; }
}
function gameCsp(edition) {
    const h = policy.hashes && policy.hashes[edition];
    const inline = h && h.length ? h.map((x) => `'sha256-${x}'`).join(' ') : "'unsafe-inline'";
    const apis = policy.musicApis ? ' ' + MUSIC_API_SCRIPTS.join(' ') : '';
    // Only if build-app.mjs could not take the codec worker's eval out (see there).
    // Spotify's iFrame API script is published as a development build that runs each of its
    // modules through eval(), so with the music APIs on (the default) the page needs 'unsafe-eval'
    // for Spotify's controller to start (build with --no-spotify-eval to refuse it: Spotify then
    // falls back to its plain embed). Remote scripts stay limited to the addresses above.
    const evalSrc = ((policy.evalFor || []).includes(edition) || (policy.musicApis && policy.spotifyEval)) ? " 'unsafe-eval'" : '';
    return [
        "default-src 'self'",
        `script-src 'self' ${inline}${evalSrc} 'wasm-unsafe-eval' blob:${apis}`,
        "worker-src 'self' blob:",
        "style-src 'self' 'unsafe-inline'",
        `img-src 'self' data: blob: ${EMBED_IMG.join(' ')}`,
        // A pasted link to an audio file plays in an <audio> element (sound only, no code).
        "media-src 'self' data: blob: https:",
        "font-src 'self' data:",
        // (round 30: the multiplayer room server, only when the app was built with one: its https:// and wss:// origin and
        // nothing wider; multiplayer itself is WebRTC, which connect-src does not govern)
        `connect-src 'self' data: blob: ${TRACKER_ORIGINS.join(' ')}${signalOrigin() ? ` ${signalOrigin()} ${signalOrigin().replace(/^https:/, 'wss:')}` : ''}`,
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
const MIME = { '.ktx2': 'image/ktx2', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json', '.wasm': 'application/wasm', '.mjs': 'text/javascript; charset=utf-8' };

// The HD edition's asset files on disk, in bytes (once; for the launcher's size line)
let hdBytes = -1;
function hdAssetBytes() {
    if (hdBytes >= 0) return hdBytes;
    hdBytes = 0;
    const walk = (d) => { let list = []; try { list = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; } for (const e of list) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { try { hdBytes += fs.statSync(p).size; } catch (x) { /* gone */ } } } };
    walk(HD_ASSETS);
    return hdBytes;
}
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
        if (rel === '/game.js') return { file: path.join(GAME_DIR, `${u.hostname}.js`), cacheable: true };
        if (rel === '/codec-worker.js') return { body: CODEC_WORKER, type: MIME['.js'], csp: CODEC_WORKER_CSP };
        // (round 22: the blank page of an older edition's origin, for reading its saves: desktop/oldsaves.js)
        if (oldsaves.servesPage(u.hostname, rel)) return { body: oldsaves.PAGE, type: MIME['.html'], csp: oldsaves.PAGE_CSP };
        // (round 20: the AI textures kept in the app data folder, desktop/aicache.js; checked names only)
        if (rel.startsWith('/ai-cache/')) { const file = aicache.resolve(app, rel); return file ? { file } : null; }
        // (round 22: the neural voices' files, only below resources/voices/, for the Full and HD editions)
        if ((u.hostname === 'hd' || u.hostname === 'full') && rel.startsWith('/voices/')) {
            // (round 23: a voice data file of an installed HD pack is preferred: a build may leave them out of the .exe;
            // only the pack's five checked names, desktop/hdpack.js resolveVoice)
            const packed = hdpack.resolveVoice(path.join(app.getPath('userData'), 'hd-pack'), rel.slice('/voices/'.length));
            if (packed) return { file: packed, asset: true };
            const file = path.normalize(path.join(VOICES_DIR, rel.slice('/voices/'.length)));
            if (!file.startsWith(VOICES_DIR + path.sep)) return null;
            return { file, cacheable: true, asset: true };
        }
        // (HD: its asset files, only below resources/hd-assets/; they never change, so they may be cached)
        // (round 22: an installed HD texture pack, from the app data folder, desktop/hdpack.js; checked names only.
        // With no pack installed the build's own empty placeholder below answers)
        if (u.hostname === 'hd' && rel.startsWith('/assets/hdpack/')) { const file = hdpack.resolve(path.join(app.getPath('userData'), 'hd-pack'), rel); if (file) return { file }; }
        if (u.hostname === 'hd' && rel.startsWith('/assets/')) {
            const file = path.normalize(path.join(HD_ASSETS, rel.slice('/assets/'.length)));
            if (!file.startsWith(HD_ASSETS + path.sep)) return null;
            // (round 31: with no older HD pack installed, a Round 31 Full HD pack's hdpack/ files answer first, read in place
            // from the pack by desktop/packs.js; only names its own index lists. Otherwise the build's placeholder below)
            if (rel.startsWith('/assets/hdpack/')) return { file, cacheable: false, asset: true, packHd: rel.slice('/assets/hdpack/'.length) };
            return { file, cacheable: true, asset: true };
        }
        return null;
    }
    return null;
}

async function handleAppRequest(request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
    const r = resolveRequest(request.url);
    if (r && r.packHd && packsApi) {
        const b = await packsApi.serveHd(r.packHd);
        if (b) return new Response(request.method === 'HEAD' ? null : b, { status: 200, headers: { 'content-type': MIME[path.extname(r.packHd).toLowerCase()] || 'application/octet-stream', 'x-content-type-options': 'nosniff', 'cache-control': 'no-cache', 'cross-origin-resource-policy': 'same-origin', 'content-length': String(b.length) } });
    }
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
    if (!r.cacheable) headers.set('cache-control', 'no-cache');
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
            // (round 20: hidden or minimised, the page gets no frames and slow timers: the game stops there, core/background.js)
            backgroundThrottling: true,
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
    // (round 22: the older editions' saves are read again for each load of a game page, never kept across one)
    wc.on('did-start-navigation', (d) => { if (d.isMainFrame && !d.isSameDocument) oldsaves.reset(); });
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

// ---- steady frames while playing ----
// While an edition is open: the display does not go to sleep, and while the window has focus
// the game's renderer and the GPU process run at above-normal priority (normal again when
// the window loses focus or goes back to the launcher).
let sleepBlocker = -1;
let boosted = [];
function playingEdition() { try { const u = new URL(win.webContents.getURL()); return u.protocol === SCHEME + ':' && EDITIONS[u.hostname] ? u.hostname : null; } catch (e) { return null; } }
// level: 1 above normal (playing, in focus), 0 normal, -1 below normal (round 20: an edition is open but its window
// is not the one in use, minimised or hidden: the game has paused itself, and whatever it still does must not
// get in the way of the program the player is using).
let lowered = [];
function gamePids() { return [win.webContents.getOSProcessId(), ...app.getAppMetrics().filter((m) => m.type === 'GPU').map((m) => m.pid)]; }
function setPriorities(level) {
    const P = os.constants.priority;
    const want = level > 0 ? P.PRIORITY_ABOVE_NORMAL : level < 0 ? P.PRIORITY_BELOW_NORMAL : P.PRIORITY_NORMAL;
    let pids;
    try { pids = level === 0 ? [...new Set([...boosted, ...lowered])] : gamePids(); } catch (e) { pids = []; }
    const done = [];
    for (const pid of pids) { try { if (pid > 0) { os.setPriority(pid, want); done.push(pid); } } catch (e) { /* not allowed here */ } }
    boosted = level > 0 ? done : [];
    lowered = level < 0 ? done : [];
    if (TEST) console.log(`SBS_TEST priority ${level > 0 ? 'up' : level < 0 ? 'low' : 'normal'} ${done.join(',')}`);
}
let playLevel = 0;
function updatePlayState() {
    if (!win || win.isDestroyed()) return;
    const open = !!playingEdition();
    const playing = open && !win.isMinimized();
    if (playing && sleepBlocker < 0) sleepBlocker = powerSaveBlocker.start('prevent-display-sleep');
    if (!playing && sleepBlocker >= 0) { powerSaveBlocker.stop(sleepBlocker); sleepBlocker = -1; }
    const away = open && (win.isMinimized() || !win.isVisible() || !win.isFocused());
    // (lowering needs no setting: it is the same right any program has over its own processes; raising is the launcher's "priority" setting)
    const level = !open ? 0 : away ? -1 : prefs.perf.priority ? 1 : 0;
    if (level !== playLevel) { playLevel = level; setPriorities(level); }
    // hidden for good (minimised or not shown): the renderer's caches of decoded images and compiled code are let go
    if (open && (win.isMinimized() || !win.isVisible())) scheduleTrim(); else clearTimeout(trimTimer);
}
// Minimised or hidden for 30 seconds: Chromium's own in-memory caches of the game's session are cleared (the game
// frees what it can rebuild by itself after 20 seconds, core/background.js).
let trimTimer = null;
let trims = 0;
function scheduleTrim() {
    clearTimeout(trimTimer);
    trimTimer = setTimeout(() => {
        if (!win || win.isDestroyed() || !playingEdition() || !(win.isMinimized() || !win.isVisible())) return;
        trims++;
        try { win.webContents.session.clearCodeCaches({}).catch(() => {}); } catch (e) { /* older Electron */ }
        if (TEST) console.log(`SBS_TEST trim ${trims}`);
    }, 30000);
}
function watchPlayState() {
    for (const ev of ['focus', 'blur', 'minimize', 'restore', 'show', 'hide']) win.on(ev, updatePlayState);
    win.webContents.on('did-finish-load', () => { boosted = []; lowered = []; playLevel = 0; updatePlayState(); });
    win.webContents.on('did-start-navigation', (d) => { if (d.isMainFrame && !d.isSameDocument && (boosted.length || lowered.length)) { setPriorities(0); playLevel = 0; } });
}

// Windows' own per-app graphics setting (Settings > System > Display > Graphics): "High
// performance" for this .exe. It lives under HKEY_CURRENT_USER, so it needs no admin rights,
// and is written again only if the .exe has moved. Turning the setting off removes it.
function regExe() { return path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe'); }
const GPU_KEY = 'HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences';
function applyWindowsGpuPreference() {
    if (process.platform !== 'win32' || !app.isPackaged) return;
    const exe = process.execPath;
    if (prefs.perf.dedicatedGpu && prefs.perf.gpuPrefFor !== exe) {
        execFile(regExe(), ['add', GPU_KEY, '/v', exe, '/t', 'REG_SZ', '/d', 'GpuPreference=2;', '/f'], { windowsHide: true }, (err) => {
            if (!err) { prefs.perf.gpuPrefFor = exe; savePrefs(); }
        });
    } else if (!prefs.perf.dedicatedGpu && prefs.perf.gpuPrefFor) {
        const old = prefs.perf.gpuPrefFor;
        execFile(regExe(), ['delete', GPU_KEY, '/v', old, '/f'], { windowsHide: true }, () => { prefs.perf.gpuPrefFor = ''; savePrefs(); });
    }
}

// If the GPU process keeps failing while ANGLE is forced onto D3D11, stop forcing it.
let gpuFailures = 0;
app.on('child-process-gone', (e, d) => {
    if (d.type !== 'GPU' || d.reason === 'clean-exit' || d.reason === 'killed') return;
    gpuFailures++;
    if (TEST) console.log(`SBS_TEST gpu-process-gone ${d.reason}`);
    if (gpuFailures >= 2 && PERF_SWITCHES.includes('use-angle=d3d11') && !prefs.perf.angleFailed) { prefs.perf.angleFailed = true; savePrefs(); }
});

async function gpuSummary() {
    const out = { renderer: '', vendor: '', driver: '', angle: '', hardware: null };
    try {
        const info = await app.getGPUInfo('complete');
        const aux = info.auxAttributes || {};
        const dev = (info.gpuDevice || []).find((d) => d.active) || (info.gpuDevice || [])[0] || {};
        out.renderer = aux.glRenderer || '';
        out.vendor = aux.glVendor || '';
        out.driver = dev.driverVersion || aux.driverVersion || '';
        out.angle = aux.displayType || aux.glImplementationParts || '';
        out.devices = (info.gpuDevice || []).map((d) => ({ active: !!d.active, vendorId: d.vendorId, deviceId: d.deviceId, name: d.deviceString || '' }));
        if (!out.renderer) { const a = out.devices.find((d) => d.active) || out.devices[0]; if (a && (a.name || a.vendorId)) out.renderer = a.name || `vendor 0x${a.vendorId.toString(16)}, device 0x${(a.deviceId || 0).toString(16)}`; }
    } catch (e) { out.error = String(e && e.message || e); }
    try {
        const st = app.getGPUFeatureStatus();
        out.webgl2 = st.webgl2; out.rasterization = st.rasterization;
        out.hardware = /enabled/.test(st.webgl2 || '') && !/swiftshader|llvmpipe|software/i.test(out.renderer);
    } catch (e) { /* not ready */ }
    return out;
}

function cacheBytes() {
    let total = 0;
    const walk = (p) => { try { for (const n of fs.readdirSync(p, { withFileTypes: true })) { const q = path.join(p, n.name); if (n.isDirectory()) walk(q); else total += fs.statSync(q).size; } } catch (e) { /* absent */ } };
    for (const d of CACHE_DIRS) walk(path.join(app.getPath('userData'), d));
    return total;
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
        sizes: Object.fromEntries(Object.keys(EDITIONS).map((k) => { let n = k === 'hd' ? hdAssetBytes() : 0; for (const f of [editionFile(k), path.join(GAME_DIR, `${k}.js`)]) { try { n += fs.statSync(f).size; } catch (e) { /* no separate script */ } } return [k, n]; })),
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
ipcMain.handle('sbs:perf-get', async (event) => {
    if (!fromLauncher(event)) return null;
    return {
        perf: { ...prefs.perf },
        platform: process.platform,
        active: { switches: PERF_SWITCHES, unlimitedFps: PERF_SWITCHES.includes('disable-gpu-vsync'), angleD3d11: PERF_SWITCHES.includes('use-angle=d3d11') },
        gpu: await gpuSummary(),
        cacheBytes: cacheBytes(),
    };
});
ipcMain.handle('sbs:perf-set', (event, key, value) => {
    if (!fromLauncher(event) || !['unlimitedFps', 'dedicatedGpu', 'priority', 'angleD3d11'].includes(key)) return false;
    prefs.perf[key] = !!value;
    if (key === 'angleD3d11' && value) prefs.perf.angleFailed = false;
    savePrefs();
    if (key === 'dedicatedGpu') applyWindowsGpuPreference();
    return true;
});
ipcMain.handle('sbs:reset-caches', (event) => {
    if (!fromLauncher(event)) return false;
    prefs.perf.resetCaches = true;
    savePrefs();
    try { session.defaultSession.clearCodeCaches({}); } catch (e) { /* the restart clears it */ }
    return true;
});
ipcMain.handle('sbs:relaunch', (event) => {
    if (!fromLauncher(event)) return false;
    if (TEST) { console.log('SBS_TEST relaunch requested'); return true; }
    app.relaunch();
    app.quit();
    return true;
});
aicache.install(ipcMain, app, fromApp);
hwmon.install(ipcMain, fromApp);       // (round 31: the hardware monitor, read-only: desktop/hwmon.js)
hdtex.install(ipcMain, app, prefs, savePrefs, fromLauncher, fromApp);
// (round 22) A game page of the app's own origin: one of the editions' root pages, in the main frame of the app's window.
function fromGame(event) {
    try {
        const u = new URL(event.senderFrame.url);
        return !!win && event.sender === win.webContents && event.senderFrame === event.sender.mainFrame && u.protocol === SCHEME + ':' && !!EDITIONS[u.hostname] && (u.pathname === '/' || u.pathname === '/index.html');
    } catch (e) { return false; }
}
report.install(ipcMain, { app, dialog, fromGame, getWin: () => win });
oldsaves.install(ipcMain, { BrowserWindow, session, scheme: SCHEME, getWin: () => win, log: TEST ? (m) => console.log('SBS_TEST ' + m) : null });
// (round 22: the optional HD texture pack: status, choose a file with the system's dialog, verify, remove)
hdpack.install(ipcMain, app, fromApp, dialog, () => win, TEST && process.env.SBS_TEST_HDPACK ? () => process.env.SBS_TEST_HDPACK : null);
// (round 31: the four optional packs, next to the .exe or in the app's own folder: list, read one listed file, check, choose, remove;
// only the game page of the app's own origin may ask, and its edition decides which packs it gets: desktop/packs.js)
const editionOfGame = (event) => { try { const h = new URL(event.senderFrame.url).hostname; return EDITIONS[h] ? h : null; } catch (e) { return null; } };
const packsApi = packs.install(ipcMain, { app, fromApp: fromGame, editionOf: editionOfGame, dialog, getWindow: () => win, pick: TEST && process.env.SBS_TEST_PACK ? () => process.env.SBS_TEST_PACK : null, exeDir: TEST && process.env.SBS_TEST_PACK_DIR ? process.env.SBS_TEST_PACK_DIR : undefined });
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
        protocol.handle(SCHEME, handleAppRequest);
        secureSession(session.defaultSession);
        createWindow();
        watchPlayState();
        applyWindowsGpuPreference();
        // The launcher decides whether to go straight into the last edition (it shows a short
        // countdown with a button to stay on the launcher).
        showLauncher(false);
        if (TEST) {
            try { require('./test-hooks.js').install({ app, win, prefs, startEdition, showLauncher, SCHEME, oldsaves, report, perfState: () => ({ sleepBlocker: sleepBlocker >= 0 && powerSaveBlocker.isStarted(sleepBlocker), lowered: [...lowered], playLevel, trims, boosted: [...boosted], switches: [...PERF_SWITCHES], cacheBytes: cacheBytes() }) }); } catch (e) { console.log('SBS_TEST no test hooks in this build'); }
        }
    });
    app.on('before-quit', () => { try { session.defaultSession.flushStorageData(); } catch (e) { /* nothing to flush */ } });
    app.on('window-all-closed', () => app.quit());
}
