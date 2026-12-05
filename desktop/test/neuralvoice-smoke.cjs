// Neural voices in Electron (round 22): does the worker start and a line get made when the game's page comes from the
// app's own app:// address under the app's Content Security Policy? A small stand-in for desktop/main.js (the same
// scheme privileges, the same policy as when running from source, the same /voices/ route and file types), so that it
// runs without a packaged app:
//
//   node web/tools/voices/fetch_voices.mjs && node web/build.mjs --lite
//   xvfb-run -a <electron> --no-sandbox desktop/test/neuralvoice-smoke.cjs
//
// Prints one line of JSON (NEURALVOICE_SMOKE {...}) and exits 0 when a line was said by the neural voice.
'use strict';
const { app, BrowserWindow, protocol, net } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const DIST = path.join(__dirname, '..', '..', 'web', 'dist');
const HTML = process.env.NH_HTML || path.join(DIST, 'SBS-SandboxSimulator-lite.html');
const VOICES_DIR = path.join(DIST, 'voices');
const CSP = ["default-src 'self'", "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:", "worker-src 'self' blob:", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "media-src 'self' data: blob: https:", "font-src 'self' data:", "connect-src 'self' data: blob:", "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'"].join('; ');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.mjs': 'text/javascript; charset=utf-8' };

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true } }]);
const done = (r) => { console.log('NEURALVOICE_SMOKE ' + JSON.stringify(r)); app.exit(r.ok ? 0 : 1); };
setTimeout(() => done({ ok: false, error: 'timeout' }), 240000);

app.whenReady().then(async () => {
    protocol.handle('app', async (request) => {
        const u = new URL(request.url), rel = decodeURIComponent(u.pathname);
        let file = null, csp = null;
        if (rel === '/' || rel === '/index.html') { file = HTML; csp = CSP; }
        else if (rel.startsWith('/voices/')) { file = path.normalize(path.join(VOICES_DIR, rel.slice('/voices/'.length))); if (!file.startsWith(VOICES_DIR + path.sep)) file = null; }
        if (!file || !fs.existsSync(file)) return new Response('Not found', { status: 404 });
        const res = await net.fetch(pathToFileURL(file).toString());
        const headers = new Headers({ 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'x-content-type-options': 'nosniff', 'cross-origin-resource-policy': 'same-origin' });
        if (csp) headers.set('content-security-policy', csp);
        return new Response(res.body, { status: 200, headers });
    });
    const win = new BrowserWindow({ width: 1000, height: 640, show: true, webPreferences: { contextIsolation: true, sandbox: true } });
    const errors = [];
    win.webContents.on('console-message', (e) => { const m = e.message || ''; if (/Refused|Content Security|violat/i.test(m)) errors.push(m.slice(0, 200)); });
    await win.loadURL('app://full/#soundtest');
    try {
        const r = await win.webContents.executeJavaScript(`(async () => {
            const until = async (f, ms) => { const t = performance.now(); while (!f()) { if (performance.now() - t > ms) return false; await new Promise((ok) => setTimeout(ok, 100)); } return true; };
            if (!await until(() => window.__NH_soundtest && window.__NH_soundtest.audio && window.__NH_soundtest.audio.ok, 60000)) return { ok: false, error: 'the sound test did not open' };
            if (!await until(() => window.__NH_NV && ['ready', 'off', 'failed'].includes(window.__NH_NV.state), 120000)) return { ok: false, error: 'the neural voices did not settle', state: window.__NH_NV && window.__NH_NV.state };
            const N = window.__NH_NV, sp = window.__NH_soundtest.audio.speech;
            if (N.state !== 'ready') return { ok: false, state: N.state, reason: N.reason };
            // the line twice: the first time it is made (on a slow machine the present voice may say it meanwhile), the
            // second time it is there
            const say = async () => {
                await until(() => !sp.talking && !sp.q.length && sp.clock >= sp.gapUntil, 20000);
                const t0 = performance.now();
                const line = sp.say('Hey, watch it!', { kind: 'story', who: 'Mara', female: true });
                await until(() => sp.talking === line, 5000);
                const how = line.neural ? 'neural' : line.spoken ? 'spoken' : line.murmur ? 'murmur' : 'none', firstMs = Math.round(performance.now() - t0);
                let mouth = 0;
                await until(() => { mouth = Math.max(mouth, sp.mouthAt(line)); return sp.talking !== line; }, 8000);
                return { how, firstMs, mouth: +mouth.toFixed(2), real: !!line.nv };
            };
            const first = await say();
            await until(() => N.stats.made + N.stats.diskHits >= 1, 20000);
            const second = await say();
            return { ok: second.how === "neural" && N.stats.made + N.stats.diskHits >= 1, first, second, address: location.href, isolated: window.crossOriginIsolated, state: N.state, model: N.model, threads: N.threads, initMs: N.initMs, cache: N.cache, stats: N.stats };
        })()`);
        r.cspErrors = errors;
        done(r);
    } catch (e) { done({ ok: false, error: String(e && e.message || e), cspErrors: errors }); }
});
