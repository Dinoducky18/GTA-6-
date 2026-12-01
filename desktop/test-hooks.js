// Test hooks for the automated Linux tests (desktop/test/run-tests.mjs). Loaded only when
// SBS_TEST=1, and only packaged into the test build (build-app.mjs --test-hooks); the Windows
// build does not contain this file. Each run does one step (SBS_TEST_STEP), prints one line
// "SBS_TEST_RESULT {json}" and quits.
'use strict';

const { net, session } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

exports.install = ({ app, win, prefs, startEdition, showLauncher, SCHEME, perfState }) => {
    const os = require('node:os');
    const step = process.env.SBS_TEST_STEP || 'launcher';
    const out = process.env.SBS_TEST_OUT || '';
    const wc = win.webContents;
    const t0 = process.getCreationTime ? process.getCreationTime() : Date.now();
    const result = { step, ok: false, notes: [] };
    let done = false;
    const finish = (ok, extra) => {
        if (done) return;
        done = true;
        Object.assign(result, extra || {}, { ok: !!ok });
        console.log('SBS_TEST_RESULT ' + JSON.stringify(result));
        try { session.defaultSession.flushStorageData(); } catch (e) { /* ignore */ }
        setTimeout(() => app.quit(), 400);
    };
    const js = (code) => wc.executeJavaScript(code, true);
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const shot = async (name) => {
        if (!out) return;
        try { const img = await wc.capturePage(); fs.writeFileSync(path.join(out, name + '.png'), img.toPNG()); } catch (e) { result.notes.push('screenshot failed: ' + e.message); }
    };
    const waitFor = async (code, timeoutMs, every = 250) => {
        const end = Date.now() + timeoutMs;
        while (Date.now() < end) {
            try { if (await js(code)) return true; } catch (e) { /* page changing */ }
            await sleep(every);
        }
        return false;
    };
    const launcherLoaded = async () => {
        const end = Date.now() + 60000;
        while (Date.now() < end) {
            if (wc.getURL().startsWith(`${SCHEME}://launcher/`)) {
                try { if (await js("document.readyState === 'complete' && !!window.sbsLauncher && document.querySelectorAll('.ed.sel').length === 1")) return; } catch (e) { /* loading */ }
            }
            await sleep(100);
        }
        throw new Error('the launcher did not load');
    };
    // Problems the page reports: a CSP refusal or the game falling back to its painted look
    // fails the step (except the engine-sound worklet, which tries data: first and then blob:).
    const problems = [];
    wc.on('console-message', (e) => {
        const m = String(e.message || '');
        if (/^Loading the script 'data:application\/javascript|^Failed to load worklet module script: data:/.test(m)) return;
        if (/Content Security Policy|could not be read, so the painted look/.test(m)) problems.push(m.slice(0, 240));
    });
    const domReady = () => new Promise((resolve) => wc.once('dom-ready', resolve));
    setTimeout(() => finish(false, { error: 'timeout' }), Number(process.env.SBS_TEST_TIMEOUT || 900000));

    const run = async () => {
        if (step === 'launcher') {
            await launcherLoaded();
            const ok = await waitFor("document.querySelectorAll('.ed').length === 3 && !!document.querySelector('.ed.sel')", 15000);
            const info = await js(`({ title: document.querySelector('h1').textContent, eds: [...document.querySelectorAll('.ed')].map((b) => ({ ed: b.dataset.ed, disabled: b.disabled, hint: b.querySelector('.hint').textContent, size: b.querySelector('.size').textContent })), selected: document.querySelector('.ed.sel') && document.querySelector('.ed.sel').dataset.ed, bridge: typeof window.sbsLauncher, node: typeof require + '/' + typeof process })`);
            await shot('launcher');
            return finish(ok && info.title === 'SBS - Sandbox Simulator' && info.node === 'undefined/undefined', { info, launcherMs: Date.now() - t0 });
        }
        if (step.startsWith('start:')) {
            // Pick the edition on the launcher and press Play (the real path through the bridge).
            const ed = step.split(':')[1];
            await launcherLoaded();
            const launcherMs = Date.now() - t0;
            await js(`document.querySelector('.ed[data-ed="${ed}"]').click(); document.getElementById('auto').checked = ${process.env.SBS_TEST_AUTO === '1'}; true`);
            const tPlay = Date.now();
            await js("document.getElementById('play').click(); true");
            const ok = await waitFor("!!(window.__NH && window.__NH.state === 'title')", Number(process.env.SBS_TEST_TITLE_TIMEOUT || 600000), 200);
            const titleMs = Date.now() - tPlay;
            const info = ok ? await js(`({ url: location.href, state: window.__NH.state, webgl2: !!document.createElement('canvas').getContext('webgl2'), renderer: (() => { try { const g = document.createElement('canvas').getContext('webgl2'); const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER); } catch (e) { return String(e); } })(), heapLimitMb: performance.memory ? Math.round(performance.memory.jsHeapSizeLimit / 1048576) : null, pbrReady: !!(window.__NH_PBR && window.__NH_PBR.ready), pbrTier: window.__NH_PBR ? window.__NH_PBR.tier : null, node: typeof require + '/' + typeof process, desktopBridge: typeof window.sbsDesktop, launcherBridge: typeof window.sbsLauncher })`) : { url: wc.getURL() };
            // A save marker in this edition's storage (localStorage and IndexedDB), checked after a relaunch.
            const token = process.env.SBS_TEST_TOKEN || '';
            if (ok && token) {
                info.wrote = await js(`new Promise((res) => { localStorage.setItem('sbs.desktopTest', ${JSON.stringify(token)});
                    const r = indexedDB.open('sbs-desktop-test', 1);
                    r.onupgradeneeded = () => r.result.createObjectStore('kv');
                    r.onsuccess = () => { const tx = r.result.transaction('kv', 'readwrite'); tx.objectStore('kv').put(${JSON.stringify(token)}, 'token'); tx.oncomplete = () => { r.result.close(); res(true); }; tx.onerror = () => res(false); };
                    r.onerror = () => res(false); })`);
                info.gameSettingsSaved = await js("localStorage.getItem('sbs.settings.v1') !== null");
            }
            await shot('title-' + ed);
            if (ok && process.env.SBS_TEST_PLAY === '1') {
                // Into the game itself; quitting the app then must leave the game's own autosave.
                await js('window.__NH.startGame(false); true');
                info.playing = await waitFor("window.__NH.state === 'playing'", 300000, 250);
                await sleep(3000);
                await shot('playing-' + ed);
            }
            if (ok && perfState) {
                win.focus(); wc.focus();
                await sleep(500);
                const st = perfState();
                info.perf = { sleepBlocker: st.sleepBlocker, boosted: st.boosted, rendererPriority: (() => { try { return os.getPriority(wc.getOSProcessId()); } catch (e) { return null; } })() };
            }
            if (ok && process.env.SBS_TEST_FRAMES === '1') {
                // Frame times at the title screen for 8 s (the city flies past behind the menu).
                info.frames = await js(`new Promise((res) => { const t = []; let last = performance.now(); const end = last + 8000;
                    const f = (now) => { t.push(now - last); last = now; if (now < end) requestAnimationFrame(f); else { t.sort((a, b) => a - b); const q = (p) => +t[Math.min(t.length - 1, Math.floor(p * t.length))].toFixed(1);
                    res({ n: t.length, median: q(0.5), p95: q(0.95), p99: q(0.99), max: +t[t.length - 1].toFixed(1), over50: t.filter((x) => x > 50).length }); } };
                    requestAnimationFrame(f); })`);
            }
            // Full and Light carry photographic textures: they must be in use (not the painted fallback).
            const assetsOk = ed === 'mini' || (info && info.pbrReady === true);
            return finish(ok && assetsOk && !problems.length, { edition: ed, launcherMs, titleMs, totalMs: Date.now() - t0, info, problems });
        }
        if (step === 'check' || step.startsWith('check:')) {
            // Read the markers back after a relaunch, one edition at a time (each its own origin).
            await launcherLoaded();
            const expect = JSON.parse(process.env.SBS_TEST_EXPECT || '{}');
            const got = {};
            for (const ed of Object.keys(expect)) {
                const ready = domReady();
                startEdition(ed);
                await ready;
                got[ed] = await js(`new Promise((res) => { const ls = localStorage.getItem('sbs.desktopTest');
                    const r = indexedDB.open('sbs-desktop-test', 1);
                    r.onupgradeneeded = () => r.result.createObjectStore('kv');
                    r.onsuccess = () => { try { const q = r.result.transaction('kv').objectStore('kv').get('token'); q.onsuccess = () => res({ ls, idb: q.result || null, origin: location.origin, gameSave: localStorage.getItem('sbs.save.v1') !== null }); q.onerror = () => res({ ls, idb: null }); } catch (e) { res({ ls, idb: null, err: String(e) }); } };
                    r.onerror = () => res({ ls, idb: null }); })`);
            }
            const ok = Object.keys(expect).every((ed) => got[ed] && got[ed].ls === expect[ed] && got[ed].idb === expect[ed]);
            return finish(ok, { expect, got });
        }
        if (step.startsWith('nav:')) {
            const ed = step.split(':')[1];
            await launcherLoaded();
            const ready = domReady();
            startEdition(ed);
            await ready;
            const before = wc.getURL();
            const checks = {};
            checks.node = await js('typeof require + "/" + typeof process + "/" + typeof window.sbsLauncher');
            await js(`(() => { const a = document.createElement('a'); a.href = 'https://example.com/link'; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); return true; })()`);
            await js(`(() => { const a = document.createElement('a'); a.href = 'https://example.com/same-window'; document.body.appendChild(a); a.click(); a.remove(); return true; })()`);
            await sleep(500);
            checks.windowOpen = await js(`(() => { try { const w = window.open('https://example.com/popup'); return w === null ? 'null' : 'opened'; } catch (e) { return 'threw'; } })()`);
            await js(`setTimeout(() => { location.href = 'https://example.com/location'; }, 0); true`);
            await sleep(1500);
            checks.fileNav = await js(`(() => { setTimeout(() => { location.href = 'file:///etc/passwd'; }, 0); return true; })()`);
            await sleep(1000);
            checks.fetchRemote = await js(`fetch('https://example.com/').then(() => 'allowed', (e) => 'blocked')`);
            checks.badFrame = await js(`new Promise((res) => { const f = document.createElement('iframe'); f.src = 'https://example.com/frame'; document.body.appendChild(f); setTimeout(() => { let s; try { s = f.contentWindow.location.href; } catch (e) { s = 'cross-origin'; } f.remove(); res(s); }, 1500); })`);
            checks.protoOk = await js(`fetch('/index.html', { method: 'HEAD' }).then((r) => r.status + ' ' + r.headers.get('content-type'))`);
            checks.protoMissing = await js(`fetch('/secret.txt').then((r) => r.status)`);
            checks.protoTraversal = await js(`fetch('/..%2f..%2fmain.js').then((r) => r.status)`);
            checks.otherOrigin = await js(`fetch('app://launcher/launcher.js').then((r) => 'read ' + r.status, () => 'blocked')`);
            // DevTools: the keys and the call both do nothing.
            for (const k of [{ keyCode: 'I', modifiers: ['control', 'shift'] }, { keyCode: 'F12', modifiers: [] }]) {
                wc.sendInputEvent({ type: 'keyDown', ...k }); wc.sendInputEvent({ type: 'keyUp', ...k });
            }
            await sleep(300);
            try { wc.openDevTools(); } catch (e) { /* refused */ }
            await sleep(800);
            checks.devTools = wc.isDevToolsOpened() ? 'opened' : 'closed';
            const after = wc.getURL();
            checks.urlBefore = before; checks.urlAfter = after;
            const ok = after === before && checks.node === 'undefined/undefined/undefined' && checks.windowOpen === 'null' && checks.fetchRemote === 'blocked'
                && checks.badFrame !== 'https://example.com/frame' && /^200 text\/html/.test(checks.protoOk) && checks.protoMissing === 404 && checks.protoTraversal === 404
                && checks.otherOrigin === 'blocked' && checks.devTools === 'closed';
            return finish(ok, { checks });
        }
        if (step.startsWith('embed:')) {
            // The official embeds inside iframes, as the game makes them; and the API scripts in
            // the game page itself (blocked unless built with --allow-music-apis).
            const ed = step.split(':')[1];
            await launcherLoaded();
            const ready = domReady();
            startEdition(ed);
            await ready;
            await js(`(() => { const add = (src) => { const f = document.createElement('iframe'); f.src = src; f.width = 300; f.height = 200; f.allow = 'autoplay; encrypted-media'; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.style.cssText = 'position:fixed;left:' + (document.querySelectorAll('iframe').length * 310) + 'px;top:0;z-index:99'; document.body.appendChild(f); };
                add('https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC');
                add('https://www.youtube.com/embed/M7lc1UVf-VE');
                add('https://w.soundcloud.com/player/?url=https%3A//soundcloud.com/forss/flickermood');
                return true; })()`);
            const apiScript = await js(`new Promise((res) => { const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onload = () => res('loaded'); s.onerror = () => res('blocked'); document.head.appendChild(s); setTimeout(() => res('timeout'), 8000); })`);
            await sleep(Number(process.env.SBS_TEST_EMBED_WAIT || 15000));
            const frames = [];
            for (const f of wc.mainFrame.frames) {
                let info = null;
                try { info = await f.executeJavaScript(`({ title: document.title, text: (document.body && document.body.innerText || '').slice(0, 160).replace(/\\s+/g, ' '), scripts: document.scripts.length })`); } catch (e) { info = { error: String(e.message || e) }; }
                frames.push({ url: f.url.slice(0, 90), origin: f.origin, ...info });
            }
            await shot('embeds-' + ed);
            const loaded = (h) => frames.some((f) => f.url.includes(h) && !f.error && f.scripts > 0);
            // With the music APIs allowed (the default build) the script loads; with --no-music-apis it is blocked.
            const apiOk = process.env.SBS_TEST_MUSIC_APIS === '0' ? apiScript !== 'loaded' : apiScript === 'loaded';
            const ok = apiOk && loaded('open.spotify.com') && loaded('youtube.com') && loaded('soundcloud.com')
                && !frames.some((f) => f.url.includes('youtube.com') && /error\s*15\d|configuration error/i.test(f.text || ''));
            return finish(ok, { apiScript, frames });
        }
        if (step === 'gc') {
            // Garbage-collection stutter, measured: 400 rounds that each make ~60,000 short-lived
            // objects (as a game frame does); the slowest rounds show the pauses.
            await launcherLoaded();
            const r = await js(`(() => { const t = []; let keep = null;
                for (let i = 0; i < 400; i++) { const s = performance.now(); const a = [];
                    for (let k = 0; k < 20000; k++) a.push({ x: k, y: k * 2, v: [k, k + 1] });
                    keep = a[i % a.length]; t.push(performance.now() - s); }
                t.sort((a, b) => a - b); const q = (p) => +t[Math.min(t.length - 1, Math.floor(p * t.length))].toFixed(2);
                return { median: q(0.5), p95: q(0.95), p99: q(0.99), max: +t[t.length - 1].toFixed(2), total: Math.round(t.reduce((a, b) => a + b, 0)), heapLimitMb: Math.round(performance.memory.jsHeapSizeLimit / 1048576) }; })()`);
            return finish(true, { gc: r, switches: perfState ? perfState().switches.filter((x) => x.startsWith('js-flags')) : [] });
        }
        if (step === 'perfui') {
            // The launcher's Performance section: filled in, toggles saved, "Reset shader cache".
            await launcherLoaded();
            const ok1 = await waitFor("/Graphics card in use/.test(document.getElementById('gpu').textContent)", 15000);
            const ui = await js(`({ gpu: document.getElementById('gpu').textContent, boxes: [...document.querySelectorAll('[data-perf]')].map((b) => ({ key: b.dataset.perf, checked: b.checked, disabled: b.disabled })), cache: document.getElementById('cacheInfo').textContent })`);
            await js(`document.getElementById('perf').open = true; const b = document.querySelector('[data-perf="unlimitedFps"]'); b.checked = true; b.dispatchEvent(new Event('change')); true`);
            await sleep(300);
            await js(`document.getElementById('resetCache').click(); true`);
            await sleep(500);
            const restartShown = await js(`!document.getElementById('restart').hidden`);
            await shot('launcher-perf');
            const ok = ok1 && ui.boxes.length === 4 && prefs.perf.unlimitedFps === true && prefs.perf.resetCaches === true && restartShown;
            return finish(ok, { ui, saved: { unlimitedFps: prefs.perf.unlimitedFps, resetCaches: prefs.perf.resetCaches }, restartShown, cacheBytesBefore: perfState().cacheBytes });
        }
        if (step === 'switches') {
            await launcherLoaded();
            return finish(true, { state: perfState(), perf: prefs.perf });
        }
        if (step === 'fetchtime') {
            // How fast the app's protocol hands over the game files (read 3 times each).
            await launcherLoaded();
            const res = {};
            for (const u of ['app://full/', 'app://full/game.js', 'app://light/', 'app://mini/']) {
                const ms = [];
                let bytes = 0;
                for (let i = 0; i < 3; i++) { const t = Date.now(); const r = await net.fetch(u); bytes = (await r.arrayBuffer()).byteLength; ms.push(Date.now() - t); }
                res[u] = { bytes, ms };
            }
            return finish(true, { res, unpacked: require('node:fs').existsSync(require('node:path').join(process.resourcesPath, 'app.asar.unpacked')) });
        }
        if (step.startsWith('musicapi:')) {
            // The three official player APIs, used as the game's "Play a link" uses them: each must
            // load and report its player ready, with no CSP refusal.
            const ed = step.split(':')[1];
            await launcherLoaded();
            const ready = domReady();
            startEdition(ed);
            await ready;
            const r = await js(`new Promise((done) => {
                const out = { yt: 'no', sp: 'no', sc: 'no' };
                const add = (src) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('blocked')); document.head.appendChild(s); });
                const box = (id) => { const d = document.createElement('div'); d.id = id; d.style.cssText = 'position:fixed;top:0;left:' + document.querySelectorAll('[data-t]').length * 330 + 'px;width:320px;height:200px;z-index:99'; d.dataset.t = 1; document.body.appendChild(d); return d; };
                window.onYouTubeIframeAPIReady = () => { out.yt = 'api'; new YT.Player(box('ytp'), { width: 320, height: 200, videoId: 'M7lc1UVf-VE', playerVars: { origin: location.origin }, events: { onReady: () => { out.yt = 'ready'; } } }); };
                add('https://www.youtube.com/iframe_api').catch(() => { out.yt = 'blocked'; });
                window.onSpotifyIframeApiReady = (api) => { out.sp = 'api'; api.createController(box('spp'), { uri: 'spotify:track:4uLU6hMCjMI75M1A2tKUQC', width: 320, height: 200 }, (c) => { out.sp = 'controller'; c.addListener('ready', () => { out.sp = 'ready'; }); }); };
                add('https://open.spotify.com/embed/iframe-api/v1').catch(() => { out.sp = 'blocked'; });
                add('https://w.soundcloud.com/player/api.js').then(() => { out.sc = 'api'; const f = document.createElement('iframe'); f.src = 'https://w.soundcloud.com/player/?url=https%3A//soundcloud.com/forss/flickermood'; f.allow = 'autoplay'; box('scp').appendChild(f); const w = SC.Widget(f); w.bind(SC.Widget.Events.READY, () => { out.sc = 'ready'; }); }).catch(() => { out.sc = 'blocked'; });
                setTimeout(() => done(out), Number(${JSON.stringify(process.env.SBS_TEST_EMBED_WAIT || '20000')}));
            })`);
            await shot('musicapi-' + ed);
            const ok = r.yt === 'ready' && r.sp === 'ready' && r.sc === 'ready' && !problems.length;
            return finish(ok, { apis: r, problems });
        }
        if (step === 'protocol') {
            await launcherLoaded();
            const urls = ['app://launcher/', 'app://launcher/launcher.js', 'app://mini/', 'app://mini/index.html', 'app://launcher/../main.js', 'app://launcher/%2e%2e/main.js', 'app://launcher/..%2fmain.js', 'app://mini/../preload.js', 'app://evil/', 'app://full/other.html', 'app://launcher/%2e%2e%2fgame%2fcsp.json'];
            const res = {};
            for (const u of urls) {
                try { const r = await net.fetch(u); res[u] = { status: r.status, type: r.headers.get('content-type'), csp: (r.headers.get('content-security-policy') || '').slice(0, 60) }; await r.arrayBuffer(); } catch (e) { res[u] = { error: e.message }; }
            }
            const expect200 = ['app://launcher/', 'app://launcher/launcher.js', 'app://mini/', 'app://mini/index.html'];
            const ok = urls.every((u) => (expect200.includes(u) ? res[u].status === 200 : res[u].status === 404 || !!res[u].error)) && /script-src/.test(res['app://mini/'].csp || '');
            return finish(ok, { res });
        }
        if (step === 'jit') {
            await launcherLoaded();
            const ms = await js(`(() => { const t = performance.now(); let s = 0; for (let i = 0; i < 30000000; i++) { s = (s + Math.imul(i, 2654435761) ^ (s >>> 3)) | 0; } const d = performance.now() - t; return [d, s]; })()`);
            return finish(true, { loopMs: Math.round(ms[0]), argv: process.argv.slice(1).join(' ') });
        }
        if (step.startsWith('autostart:')) {
            const ed = step.split(':')[1];
            await launcherLoaded();
            const end = Date.now() + 10000;
            while (Date.now() < end && !wc.getURL().startsWith(`${SCHEME}://${ed}/`)) await sleep(100);
            const url = wc.getURL();
            return finish(url.startsWith(`${SCHEME}://${ed}/`), { url, prefs: { edition: prefs.edition, autoStart: prefs.autoStart } });
        }
        if (step === 'bounds-set') {
            await launcherLoaded();
            win.setBounds({ x: 60, y: 50, width: 1000, height: 640 });
            await sleep(1200);
            return finish(true, { bounds: win.getBounds() });
        }
        if (step === 'bounds-check') {
            await launcherLoaded();
            const b = win.getBounds();
            return finish(b.width === 1000 && b.height === 640, { bounds: b, saved: prefs.bounds });
        }
        if (step === 'fullscreen') {
            await launcherLoaded();
            win.focus(); wc.focus();
            wc.sendInputEvent({ type: 'keyDown', keyCode: 'F11' }); wc.sendInputEvent({ type: 'keyUp', keyCode: 'F11' });
            await sleep(1500);
            const fs1 = win.isFullScreen();
            wc.sendInputEvent({ type: 'keyDown', keyCode: 'F11' }); wc.sendInputEvent({ type: 'keyUp', keyCode: 'F11' });
            await sleep(1500);
            const fs2 = win.isFullScreen();
            return finish(fs1 && !fs2, { afterFirstF11: fs1, afterSecondF11: fs2, menuBar: win.isMenuBarVisible() });
        }
        finish(false, { error: 'unknown step' });
    };
    run().catch((e) => finish(false, { error: String(e && e.stack || e) }));
};
