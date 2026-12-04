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
            const ok = await waitFor("document.querySelectorAll('.ed').length === 4 && !!document.querySelector('.ed.sel')", 15000);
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
        if (step.startsWith('background:')) {
            // Round 20: the game in the background. background:<edition>: start a game, measure the processor's use of the
            // game's processes and their memory while playing in focus, then with the window hidden for `SBS_TEST_BG_S`
            // seconds (default 30: the game releases what it can rebuild after 20), then shown again.
            const ed = step.split(':')[1];
            const holdS = Number(process.env.SBS_TEST_BG_S || 30);
            await launcherLoaded();
            await js(`document.querySelector('.ed[data-ed="${ed}"]').click(); document.getElementById('auto').checked = false; true`);
            await js("document.getElementById('play').click(); true");
            let ok = await waitFor("!!(window.__NH && window.__NH.state === 'title')", 900000, 250);
            if (ok) { await js('window.__NH.startGame(false); true'); ok = await waitFor("window.__NH.state === 'playing'", 300000, 250); }
            if (!ok) return finish(false, { edition: ed, error: 'the game did not start' });
            win.focus(); wc.focus();
            await sleep(4000);
            const pidR = wc.getOSProcessId();
            // processor seconds and memory of the game's processes (renderer, GPU, the app itself), from the system
            const sample = () => {
                const m = app.getAppMetrics();
                const pick = (f) => m.filter(f).reduce((a, x) => ({ cpu: a.cpu + (x.cpu ? x.cpu.cumulativeCPUUsage || 0 : 0), kb: a.kb + (x.memory ? x.memory.workingSetSize || 0 : 0) }), { cpu: 0, kb: 0 });
                return { at: Date.now(), renderer: pick((x) => x.pid === pidR), gpu: pick((x) => x.type === 'GPU'), all: pick(() => true) };
            };
            const span = async (secs) => {
                const a = sample(), f0 = await js('window.__NH.stats.frames').catch(() => 0);
                await sleep(secs * 1000);
                const b = sample(), f1 = await js('window.__NH.stats.frames').catch(() => 0);
                const dt = (b.at - a.at) / 1000;
                const cpu = (k) => (a[k].cpu || b[k].cpu ? +((b[k].cpu - a[k].cpu) / dt * 100).toFixed(1) : null);
                return { seconds: +dt.toFixed(1), frames: f1 - f0, cpuRenderer: cpu('renderer'), cpuGpu: cpu('gpu'), cpuAll: cpu('all'), rendererMB: Math.round(b.renderer.kb / 1024), gpuMB: Math.round(b.gpu.kb / 1024), allMB: Math.round(b.all.kb / 1024) };
            };
            const state = () => js("({ state: window.__NH.state, bg: window.__NH.bg ? window.__NH.bg.report() : null, hidden: document.hidden, audio: window.__NH.audio && window.__NH.audio.ctx ? window.__NH.audio.ctx.state : null, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, release: window.__NH.lastRelease || null })").catch((e) => ({ error: String(e.message) }));
            const info = { edition: ed };
            info.playing = { ...(await span(10)), ...(await state()), perf: perfState ? perfState() : null, prio: (() => { try { return os.getPriority(pidR); } catch (e) { return null; } })() };
            win.hide();
            await sleep(2000);
            info.hiddenFirst = { ...(await span(6)), perf: perfState ? { playLevel: perfState().playLevel, lowered: perfState().lowered } : null, prio: (() => { try { return os.getPriority(pidR); } catch (e) { return null; } })() };
            await sleep(Math.max(0, holdS - 8) * 1000);
            info.hiddenLater = { ...(await span(6)) };
            win.show(); win.focus(); wc.focus();
            await sleep(1500);
            info.shown = { ...(await state()), prio: (() => { try { return os.getPriority(pidR); } catch (e) { return null; } })(), perf: perfState ? { playLevel: perfState().playLevel } : null };
            // (the page answers again only once it is shown: its state while hidden is what it reports now)
            await js("window.__NH.state === 'paused' && window.__NH.resume(); true").catch(() => true);
            await sleep(1500);
            info.resumed = { ...(await span(5)), ...(await state()) };
            const lowered = info.hiddenFirst.perf && info.hiddenFirst.perf.playLevel === -1;
            const stopped = info.hiddenFirst.frames <= 2 && info.hiddenLater.frames === 0;
            const back = info.resumed.state === 'playing' && info.resumed.frames > 5 && info.shown.bg && info.shown.bg.hidden >= 1;
            return finish(lowered && stopped && back && !problems.length, { info, lowered, stopped, back, problems });
        }
        if (step.startsWith('measure:')) {
            // measure:<edition>:<quality>[:seconds]  (HD edition check and the memory / load figures of the report)
            // Start the edition, set the quality and load it again at that quality, start a game, let the game drive
            // itself along the roads for the given time without drawing (a frame takes seconds with no graphics chip;
            // the game's own work, the streaming and the memory are what is measured), sample memory as it goes.
            const [, ed, quality, secs] = step.split(':');
            const driveS = Number(secs || process.env.SBS_TEST_DRIVE_S || 180);
            await launcherLoaded();
            const card = await js(`(() => { const all = [...document.querySelectorAll('.ed')]; const c = document.querySelector('.ed[data-ed="${ed}"]'); return { first: all[0] && all[0].dataset.ed, hint: c ? c.querySelector('.hint').textContent : null, size: c ? c.querySelector('.size').textContent : null, disabled: c ? c.disabled : true }; })()`);
            await js(`document.querySelector('.ed[data-ed="${ed}"]').click(); document.getElementById('auto').checked = false; true`);
            let tPlay = Date.now();
            await js("document.getElementById('play').click(); true");
            let ok = await waitFor("!!(window.__NH && window.__NH.state === 'title')", 900000, 250);
            const firstTitleMs = Date.now() - tPlay;
            const firstQuality = ok ? await js('window.__NH.settings.quality') : null;
            // the quality asked for, then the page again (the island is built for the quality it starts with)
            if (ok) {
                await js(`(() => { const s = window.__NH.settings; s.quality = ${JSON.stringify(quality)}; s.manual = { ...(s.manual || {}), quality: true }; localStorage.setItem('sbs.settings.v1', JSON.stringify(s)); return true; })()`);
                tPlay = Date.now();
                await js('location.reload(); true').catch(() => true);
                await sleep(1500);
                ok = await waitFor("!!(window.__NH && window.__NH.state === 'title')", 900000, 250);
            }
            const titleMs = Date.now() - tPlay;
            const at = ok ? await js(`({ q: window.__NH.settings.quality, pbr: !!(window.__NH_PBR && window.__NH_PBR.ready), tier: window.__NH_PBR && window.__NH_PBR.tier, prefetchMs: window.__NH_PBR && window.__NH_PBR.prefetchMs, hd: window.__NH_HD_report ? window.__NH_HD_report() : null, edition: window.__NH_EDITION, totalMemGB: window.sbsDesktop && window.sbsDesktop.totalMemGB })`) : null;
            let playMs = 0;
            const samples = [];
            const sample = async (label) => {
                const page = await js(`({ t: Math.round(performance.now()), heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, heapLimitMB: performance.memory ? Math.round(performance.memory.jsHeapSizeLimit / 1048576) : null,
                    gpuMB: (() => { try { const g = window.__NH.gpuMem || (window.__NH.renderer && window.__NH.renderer.gpuMem); return g ? Math.round(g.total() / 1048576) : null; } catch (e) { return null; } })(),
                    hd: window.__NH_HD_report ? window.__NH_HD_report() : null, pos: (() => { try { const p = window.__NH.playerPos(); return [Math.round(p.x), Math.round(p.z)]; } catch (e) { return null; } })(), teleports: window.__NH.__teleports || 0 })`).catch((e) => ({ error: e.message }));
                const procs = app.getAppMetrics().map((m) => ({ type: m.type, mb: Math.round((m.memory.workingSetSize || 0) / 1024) }));
                samples.push({ label, ...page, processesMB: procs.reduce((a, p) => a + p.mb, 0), byType: procs.reduce((o, p) => { o[p.type] = (o[p.type] || 0) + p.mb; return o; }, {}) });
            };
            if (ok) {
                await sample('title');
                const t1 = Date.now();
                await js('window.__NH.startGame(false); true');
                const playing = await waitFor("window.__NH.state === 'playing'", 600000, 250);
                playMs = Date.now() - t1;
                if (playing) {
                    await sample('playing');
                    // the game drives itself along the road (as web/test/audio_drive.mjs), nothing drawn
                    await js(`(() => { const g = window.__NH; g.noDraw = true;
                        if (!g.vehicle && g.spawnCar) { try { const p = g.playerPos(); g.spawnCar && g.spawnCar(); } catch (e) {} }
                        const poll = g.input.poll.bind(g.input);
                        g.input.poll = () => { poll(); const v = g.vehicle; if (!v || g.state !== 'playing' || !v.pos) return;
                            const st = g.input.state, f = v.forward ? v.forward(new v.pos.constructor()) : null;
                            const near = g.world.plan.nearestRoad(v.pos.x, v.pos.z, 200); let steer = 0;
                            if (near && f) { const e = near.edge, A = g.world.plan.nodes[e.a], B = g.world.plan.nodes[e.b];
                                let dx = B.x - A.x, dz = B.z - A.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; if (dx * f.x + dz * f.z < 0) { dx = -dx; dz = -dz; }
                                const t = ((v.pos.x - A.x) * (B.x - A.x) + (v.pos.z - A.z) * (B.z - A.z)) / (l * l);
                                const px = A.x + (B.x - A.x) * t + dx * 25, pz = A.z + (B.z - A.z) * t + dz * 25;
                                steer = Math.max(-1, Math.min(1, -(f.x * (pz - v.pos.z) - f.z * (px - v.pos.x)) * 0.08)); }
                            const now = performance.now();
                            if (Math.abs(v.speed) > 1.5 || g.__backUntil > now) g.__still = now;
                            if (now - (g.__still || now) > 5000) { g.__backUntil = now + 1800; g.__still = now; g.__stuck = (g.__stuck || 0) + 1;
                                if (g.__stuck % 3 === 0 && near) { const e = near.edge, A = g.world.plan.nodes[e.a], B = g.world.plan.nodes[e.b];
                                    const l = Math.hypot(B.x - A.x, B.z - A.z) || 1, ux = (B.x - A.x) / l, uz = (B.z - A.z) / l;
                                    const t = Math.max(0, Math.min(l, (v.pos.x - A.x) * ux + (v.pos.z - A.z) * uz + 30)), x = A.x + ux * t, z = A.z + uz * t;
                                    v.place(x, g.world.groundAt(x, z, 500) + 0.6, z, Math.atan2(ux, uz)); g.__backUntil = 0; g.__teleports = (g.__teleports || 0) + 1; } }
                            if (g.__backUntil > now) { st.throttle = 0; st.brake = 1; st.steer = -steer; st.handbrake = 0; return; }
                            st.throttle = v.speed < 22 ? 1 : 0.3; st.brake = 0; st.steer = steer; st.handbrake = 0; };
                        return !!g.vehicle; })()`).then((v) => { result.notes.push('in a car: ' + v); });
                    const end = Date.now() + driveS * 1000;
                    let n = 0;
                    while (Date.now() < end) { await sleep(Math.min(30000, end - Date.now())); n++; await sample(`drive ${n * 30}s`); }
                    // and what the HD pack does at four places of different kinds (the budget must hold and the oldest go)
                    if (ed === 'hd') {
                        for (const [x, z] of [[0, 900], [900, -300], [-1500, -6000], [2500, -9000]]) {
                            const r = await js(`window.__NH_HD_settle ? window.__NH_HD_settle(90000, ${x}, ${z}) : null`).catch((e) => ({ error: e.message }));
                            await sample(`HD at ${x},${z}`);
                            samples[samples.length - 1].settle = r;
                        }
                    }
                }
            }
            await shot(`measure-${ed}-${quality}`);
            const last = samples[samples.length - 1] || {};
            const hd = last.hd;
            const B = hd && hd.budget;
            const peakHeap = Math.max(0, ...samples.map((x) => x.heapMB || 0));
            // the HD check: listed first with its hint, reached the title at the quality asked, the pack on and in use, and
            // every figure under its budget (slots fixed, models' memory, the bytes in flight, the page's script heap)
            const hdOk = ed !== 'hd' || (card.first === 'hd' && /16 GB RAM and a good graphics card/.test(card.hint || '') && at && at.hd && at.hd.on && hd && hd.on
                && samples.some((x) => x.hd && x.hd.resident > 0) && hd.peakPendingMB <= B.heapMB && hd.modelGpuMB <= B.modelMB && peakHeap < 3500);
            return finish(ok && at && at.pbr && at.q === quality && hdOk && !problems.length, { edition: ed, quality, card, firstTitleMs, firstQuality, titleMs, playMs, at, driveS, samples, peakHeapMB: peakHeap, problems });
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
        if (step.startsWith('ai:')) {
            // Round 20: AI texture enhancement in the app. The edition at High with a test limit of one map on WebNN's
            // CPU device (no NPU here): the Electron switches give WebNN, the map is kept in the app data folder through
            // the checked IPC call, bad calls are refused, and a reload finds it again.
            const ed = step.split(':')[1];
            await launcherLoaded();
            await js(`document.querySelector('.ed[data-ed="${ed}"]').click(); document.getElementById('auto').checked = false; true`);
            await js("document.getElementById('play').click(); true");
            let ok = await waitFor("!!(window.__NH && window.__NH.state === 'title')", 900000, 250);
            const info = {};
            if (ok) {
                await js(`(() => { const s = window.__NH.settings; s.quality = 'high'; s.manual = { ...(s.manual || {}), quality: true }; s.aiTex = 'on'; localStorage.setItem('sbs.settings.v1', JSON.stringify(s)); localStorage.setItem('sbs.aiTest', JSON.stringify({ max: 1, prefer: ['webnn-cpu'] })); location.reload(); return true; })()`);
                await sleep(3000);
                ok = await waitFor("!!(window.__NH && window.__NH.state === 'title' && window.__NH_AI)", 900000, 250);
                info.ml = await js('!!navigator.ml');
                ok = ok && await waitFor("['test limit', 'done', 'done with errors', 'error'].includes(window.__NH_AI.state)", 1800000, 1000);
                const A = `(() => { const A = window.__NH_AI; return { on: A.on, reason: A.reason, state: A.state, engine: A.engine, device: A.device, cache: A.cache, version: A.version, total: A.total, cached: A.cached, done: A.done, failed: A.failed, errors: A.errors, made: A.jobs.filter((j) => j.how).map((j) => ({ file: j.file, how: j.how, KB: Math.round(j.bytes / 1024), srMs: Math.round(j.t.sr), encMs: Math.round(j.t.encode) })), tried: A.tried, cpu: A.cpu, npuHint: A.npuHint }; })()`;
                info.first = await js(A);
                const made = info.first.made[0];
                const dir = path.join(app.getPath('userData'), 'ai-textures', info.first.version || 'x');
                info.onDisk = made ? fs.existsSync(path.join(dir, made.file)) : false;
                // the checked calls: a bad name, bytes that are not KTX2, a path out of the folder: all refused
                info.refused = await js(`(async () => { const d = window.sbsDesktop.aiCache, v = ${JSON.stringify(info.first.version)}; const k = new Uint8Array(4096);
                    const a = await d.put(v, '../evil_col_1.ktx2', k), b = await d.put(v, 'x_col_1.ktx2', k), c = await d.put('../x', 'x_col_1.ktx2', k);
                    const r1 = await fetch('/ai-cache/' + v + '/..%2f..%2fsbs-desktop.json').then((r) => r.status).catch(() => 'error');
                    const r2 = await fetch('/ai-cache/' + v + '/' + ${JSON.stringify(made ? made.file : 'none')}).then((r) => r.status).catch(() => 'error');
                    return { badName: a, notKtx2: b, badVersion: c, escape: r1, readBack: r2 }; })()`);
                await js("localStorage.setItem('sbs.aiTest', JSON.stringify({ max: 0, prefer: ['webnn-cpu'] })); location.reload(); true");
                await sleep(3000);
                await waitFor("!!(window.__NH && window.__NH.state === 'title' && window.__NH_AI && window.__NH_AI.version)", 900000, 250);
                info.second = await js(A);
                await js("localStorage.removeItem('sbs.aiTest'); true");
                const r = info.refused;
                ok = ok && info.ml && info.first.engine === 'webnn' && info.first.cache === 'desktop app data folder' && info.first.made.length === 1 && info.first.failed === 0 && info.onDisk
                    && r.badName === false && r.notKtx2 === false && r.badVersion === false && r.escape === 404 && r.readBack === 200 && info.second.cached >= 1;
            }
            return finish(ok && !problems.length, { edition: ed, info, problems });
        }
        if (step.startsWith('hdpack:')) {
            // Round 22: the optional HD texture pack in the app. The file dialog's stand-in (SBS_TEST_HDPACK, a path the
            // page never sees) is given a damaged pack, a pack with a path trick and a good one in turn (copied there from
            // SBS_TEST_HDPACK_DIR): only the good one is installed, into the app data folder; it is served under
            // assets/hdpack/ (and nothing else from that folder); the game finds it at its next start; a changed byte
            // fails Verify; Remove takes it away.
            const ed = step.split(':')[1];
            const from = process.env.SBS_TEST_HDPACK_DIR || '', pick = process.env.SBS_TEST_HDPACK || '';
            const dir = path.join(app.getPath('userData'), 'hd-pack');
            const give = (name) => fs.copyFileSync(path.join(from, name), pick);
            const P = (call) => js(`window.sbsDesktop.hdPack.${call}`);
            const get = (rel) => js(`fetch(${JSON.stringify(rel)}, { cache: 'no-store' }).then(async (r) => ({ status: r.status, bytes: r.ok ? (await r.arrayBuffer()).byteLength : 0 })).catch(() => ({ status: 'error' }))`);
            await launcherLoaded();
            await js(`document.querySelector('.ed[data-ed="${ed}"]').click(); document.getElementById('auto').checked = false; true`);
            await js("document.getElementById('play').click(); true");
            let ok = await waitFor("!!(window.__NH && window.__NH.state === 'title')", 900000, 250);
            const info = {};
            if (ok) {
                const want = JSON.parse(fs.readFileSync(path.join(from, 'good.json'), 'utf8'));
                info.bridge = await js("Object.keys(window.sbsDesktop.hdPack).sort().join(',') + ' node:' + typeof require + '/' + typeof process");
                info.before = { status: await P('status()'), game: await js('({ on: window.__NH_HDPACK.on, problem: window.__NH_HDPACK.problem })'), index: await js("fetch('assets/hdpack/index.json', { cache: 'no-store' }).then((r) => r.json()).catch((e) => String(e))") };
                give('tampered.sbshdpack');
                info.tampered = await P("choose('/etc/passwd', '../../x')");            // (arguments from the page are not even passed on)
                give('traversal.sbshdpack');
                info.traversal = await P('choose()');
                info.afterBad = { status: await P('status()'), dir: fs.existsSync(dir), part: fs.existsSync(`${dir}.part`), evil: fs.existsSync(path.join(app.getPath('userData'), 'evil_col.ktx2')) || fs.existsSync(path.join(path.dirname(app.getPath('userData')), 'evil_col.ktx2')) };
                give('good.sbshdpack');
                info.good = await P('choose()');
                const first = want.files[0];
                info.onDisk = want.files.every((f) => { try { return fs.statSync(path.join(dir, f.path)).size === f.bytes; } catch (e) { return false; } });
                info.served = { index: await get('assets/hdpack/index.json'), tex: await get(`assets/hdpack/${first.path}`), marker: await get('assets/hdpack/installed.json'), escape: await get('assets/hdpack/tex/..%2f..%2fsbs-desktop.json'), escape2: await get('assets/hdpack/..%2fsbs-desktop.json'), other: await get('assets/hdpack/tex/nothere_col.ktx2') };
                // the game finds the pack at its next start, and its Settings row says so
                await js('location.reload(); true');
                await sleep(3000);
                ok = await waitFor("!!(window.__NH && window.__NH.state === 'title' && window.__NH_HDPACK)", 900000, 250);
                info.game = await js("(() => { const p = window.__NH_HDPACK; window.__NH.ui.buildSettings(); const r = document.getElementById('hdpackrow'); return { on: p.on, id: p.id, sets: p.sets, verified: p.verified, problem: p.problem, row: r ? document.getElementById('hdpack-status').textContent : null, buttons: r ? Array.from(r.querySelectorAll('button')).map((b) => b.textContent) : [] }; })()");
                await sleep(500);
                info.rowLater = await js("document.getElementById('hdpack-status') ? document.getElementById('hdpack-status').textContent : null");
                // one changed byte in an installed file
                const vf = path.join(dir, first.path), b = fs.readFileSync(vf);
                b[b.length >> 1] ^= 1; fs.writeFileSync(vf, b);
                info.verifyChanged = await P('verify()');
                b[b.length >> 1] ^= 1; fs.writeFileSync(vf, b);
                info.verifyBack = await P('verify()');
                info.removed = await P('remove()');
                info.after = { dir: fs.existsSync(dir), status: await P('status()'), index: await js("fetch('assets/hdpack/index.json', { cache: 'no-store' }).then((r) => r.json()).catch((e) => String(e))"), tex: await get(`assets/hdpack/${first.path}`) };
                const s = info.served, g = info.game;
                ok = ok && info.bridge === 'choose,remove,status,verify node:undefined/undefined'
                    && info.before.status.installed === false && info.before.game.on === false && !info.before.game.problem && info.before.index && info.before.index.empty === true
                    && info.tampered.ok === false && /does not match its hash/.test(info.tampered.error) && info.traversal.ok === false && /file path refused/.test(info.traversal.error)
                    && info.afterBad.status.installed === false && !info.afterBad.dir && !info.afterBad.part && !info.afterBad.evil
                    && info.good.ok === true && info.good.installed && info.good.id === want.id && info.good.sets === want.sets && info.good.bytes === want.bytes && info.good.verified === true && info.onDisk
                    && s.index.status === 200 && s.tex.status === 200 && s.tex.bytes === first.bytes && s.marker.status === 404 && s.escape.status === 404 && s.escape2.status === 404 && s.other.status === 404
                    && g.on === true && g.id === want.id && g.sets === want.sets && g.verified === true && /^installed, \d+ sets, \d+ MB, verified/.test(info.rowLater || '') && g.buttons.join('|') === 'Choose file…|Verify|Remove'
                    && info.verifyChanged.verified === false && /does not match its hash/.test(info.verifyChanged.problem) && info.verifyBack.verified === true
                    && info.removed.installed === false && !info.after.dir && info.after.status.installed === false && info.after.index && info.after.index.empty === true && info.after.tex.status === 404;
            }
            return finish(ok && !problems.length, { edition: ed, info, problems });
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
