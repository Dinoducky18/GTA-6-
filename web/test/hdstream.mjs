// The HD edition's streaming (src/assets/hdstream.js) in a plain browser: the HD page is served over http with
// its asset folder beside it (as the desktop app serves app://hd/), started at a given quality, played, and the
// HD pack is asked to settle at a few places of different kinds. Checks: the pack is on, sets and models come
// in, the slot memory is fixed, the models and the bytes in flight stay under their budgets, sets are evicted
// when more are needed than there are slots, no page errors.
//
//   node web/build.mjs --hd && NH_QUALITY=high node web/test/hdstream.mjs
//
// Env: NH_HTML (default web/dist/SBS-SandboxSimulator-HD.html), NH_ASSETS (default web/dist/hd/assets),
// NH_QUALITY (high), NH_SETTLE_MS (90000 per place). Prints one JSON line "[hdstream] {...}". Exit 1 on a failure.
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-HD.html'));
const assets = path.resolve(process.env.NH_ASSETS || path.join(here, '..', 'dist', 'hd', 'assets'));
const quality = process.env.NH_QUALITY || 'high';
const settleMs = Number(process.env.NH_SETTLE_MS || 90000);
if (!fs.existsSync(html) || !fs.existsSync(assets)) { console.error('build the HD edition first: node web/build.mjs --hd'); process.exit(2); }

const TYPES = { '.ktx2': 'image/ktx2', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.html': 'text/html' };
let served = 0, servedBytes = 0;
const server = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = null;
    if (u === '/' || u === '/index.html') file = html;
    else if (u.startsWith('/assets/')) { file = path.normalize(path.join(assets, u.slice(8))); if (!file.startsWith(assets + path.sep)) file = null; }
    if (!file || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    const st = fs.statSync(file);
    served++; servedBytes += st.size;
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'content-length': st.size });
    fs.createReadStream(file).pipe(res);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=4096'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [], warnings = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { const t = m.text(); if (/^HD |HD pack|hdstream|painted look/.test(t)) warnings.push(t.slice(0, 200)); });
await page.addInitScript((q) => { try { if (!localStorage.getItem('sbs.settings.v1')) localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: q, manual: { quality: true }, autoRes: false })); } catch (e) { /* none */ } }, quality);
let code = 0;
const out = { quality };
try {
    const t0 = Date.now();
    await page.goto(url);
    await page.waitForFunction(() => (window.__NH_started && window.__NH && window.__NH.state === 'title') || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 1800000, polling: 500 });
    out.firstTitleS = +((Date.now() - t0) / 1000).toFixed(1);
    // (the first start lets the automatic settings choose; then the quality asked for, and the page again)
    const got = await page.evaluate(() => window.__NH.settings.quality);
    out.firstQuality = got;
    if (got !== quality) {
        await page.evaluate((q) => { const s = window.__NH.settings; s.quality = q; s.manual = { ...(s.manual || {}), quality: true }; localStorage.setItem('sbs.settings.v1', JSON.stringify(s)); }, quality);
        served = 0; servedBytes = 0;
        const t2 = Date.now();
        await page.reload();
        await page.waitForFunction(() => (window.__NH_started && window.__NH && window.__NH.state === 'title') || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 1800000, polling: 500 });
        out.titleS = +((Date.now() - t2) / 1000).toFixed(1);
    } else out.titleS = out.firstTitleS;
    Object.assign(out, await page.evaluate(() => ({ ed: window.__NH_EDITION, q: window.__NH.settings.quality, pbr: !!(window.__NH_PBR && window.__NH_PBR.ready), tier: window.__NH_PBR && window.__NH_PBR.tier, prefetchMs: window.__NH_PBR && window.__NH_PBR.prefetchMs, atTitle: window.__NH_HD_report ? window.__NH_HD_report() : null, fatal: document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText.slice(0, 300) })));
    out.servedAtTitle = { files: served, MB: +(servedBytes / 1048576).toFixed(1) };
    const t1 = Date.now();
    await page.evaluate(() => { window.__NH.startGame(false); });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 1200000, polling: 500 });
    out.playS = +((Date.now() - t1) / 1000).toFixed(1);
    await page.evaluate(() => { window.__NH.noDraw = true; });
    out.places = [];
    for (const at of [null, [0, 900], [900, -300], [-1500, -6000], [2500, -9000]]) {
        const r = await page.evaluate(([ms, p]) => window.__NH_HD_settle(ms, p ? p[0] : null, p ? p[1] : null), [settleMs, at]);
        const mem = await page.evaluate(() => ({ heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576), gpuMB: (() => { try { return Math.round(window.__NH.gpuMem.total() / 1048576); } catch (e) { return null; } })() }));
        out.places.push({ at: at || 'player', ...mem, servedMB: +(servedBytes / 1048576).toFixed(1), resident: r.resident, loads: r.loads, evictions: r.evictions, models: r.modelsResident, modelLoads: r.modelLoads, modelGpuMB: r.modelGpuMB, slotGpuMB: r.slotGpuMB, peakPendingMB: r.peakPendingMB, maxStepMs: r.maxStepMs, need: r.need.slice(0, 6) });
    }
    out.final = await page.evaluate(() => window.__NH_HD_report());
    out.served = { files: served, MB: +(servedBytes / 1048576).toFixed(1) };
    const B = out.final.budget || {};
    const checks = {
        edition: out.ed === 'hd', quality: out.q === quality, pbr: out.pbr, on: !!out.final.on,
        setsIn: out.places.some((p) => p.resident > 0), slotsFixed: out.places.every((p) => p.slotGpuMB === out.places[0].slotGpuMB),
        modelBudget: out.final.modelGpuMB <= (B.modelMB || 0), heapBudget: out.final.peakPendingMB <= (B.heapMB || 0),
        evicts: out.final.evictions > 0, heapUnder: out.places.every((p) => p.heapMB < 3500), slotsBound: out.places.every((p) => p.resident <= out.final.slots),
    };
    out.checks = checks;
    for (const [k, v] of Object.entries(checks)) if (!v) { code = 1; console.log(`[hdstream] check failed: ${k}`); }
    if (out.fatal) code = 1;
} catch (e) { console.log(`[hdstream] ${String(e.message).split('\n')[0]}`); code = 1; }
await browser.close();
server.close();
if (errors.length) { out.errors = errors.slice(0, 5); code = 1; }
if (warnings.length) out.warnings = warnings.slice(0, 10);
console.log('[hdstream] ' + JSON.stringify(out));
console.log(code ? '[hdstream] FAILED' : '[hdstream] passed');
process.exit(code);
