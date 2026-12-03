// AI texture enhancement in the game (round 20, "NPU"): the Full edition at High from file:// makes a few AI copies
// (window.__NH_AI_TEST.max), keeps them (IndexedDB), puts them into the HD slots in play (no page errors), and after
// a reload finds them in the cache and uses them without making them again.
//
//   node web/build.mjs && node web/test/aitex.mjs
//
// Env: NH_HTML (default web/dist/SBS-SandboxSimulator.html), NH_AI_PREFER (webnn-cpu; e.g. webgl2), NH_AI_MAX (2),
// NH_ASSETS: serve the page over http with this asset folder beside it (the HD edition: node web/build.mjs --hd --hd-ai,
// NH_HTML=web/dist/SBS-SandboxSimulator-HD.html NH_ASSETS=web/dist/hd/assets).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator.html'));
const prefer = (process.env.NH_AI_PREFER || 'webnn-cpu').split(',');
const max = Number(process.env.NH_AI_MAX || 2);
if (!fs.existsSync(html)) { console.error(`${html} is missing`); process.exit(2); }
let server = null, pageUrl = pathToFileURL(html).href;
if (process.env.NH_ASSETS) {
    const assets = path.resolve(process.env.NH_ASSETS);
    server = http.createServer((req, res) => {
        const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
        let file = null;
        if (u === '/' || u === '/index.html') file = html;
        else if (u.startsWith('/assets/')) { file = path.normalize(path.join(assets, u.slice(8))); if (!file.startsWith(assets + path.sep)) file = null; }
        if (!file || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { 'content-length': fs.statSync(file).size });
        fs.createReadStream(file).pipe(res);
    });
    await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
    pageUrl = `http://127.0.0.1:${server.address().port}/`;
}
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=4096', '--enable-features=WebMachineLearningNeuralNetwork', '--enable-blink-features=MachineLearningNeuralNetwork'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const errors = [], warns = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { const t = m.text(); if (/AI texture|AI textures|HD texture|HD pack/.test(t)) warns.push(t.slice(0, 200)); });
await page.addInitScript(([p, n]) => {
    window.__NH_AI_TEST = { max: n, prefer: p };
}, [prefer, max]);
const title = () => page.waitForFunction(() => (window.__NH_started && window.__NH && window.__NH.state === 'title') || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 1800000, polling: 500 });
const ai = () => page.evaluate(() => { const A = window.__NH_AI; if (!A) return null; return { on: A.on, reason: A.reason, state: A.state, engine: A.engine, device: A.device, tried: A.tried, total: A.total, done: A.done, cached: A.cached, failed: A.failed, cache: A.cache, version: A.version, captured: A.captured, capturedMB: +(A.capturedBytes / 1048576).toFixed(1), errors: A.errors.slice(0, 5), ed: window.__NH_EDITION, made: A.jobs.filter((j) => j.how).map((j) => ({ f: j.file, src: j.src.fmt, how: j.how, t: j.t && { sr: Math.round(j.t.sr), enc: Math.round(j.t.encode), dec: Math.round(j.t.decode) }, KB: Math.round(j.bytes / 1024) })), perMap: A.perMap, ui: (document.getElementById('aitex') || {}).textContent || '' }; });
let code = 0;
const out = { prefer, max };
try {
    const t0 = Date.now();
    await page.goto(pageUrl);
    await title();
    // (the first start lets the automatic settings choose (Very low here: software drawing); then High, and the page again)
    const ai0 = await ai();
    if (ai0 && ai0.on && ai0.state !== 'off') { await page.evaluate(() => window.__NH_AI_stop && window.__NH_AI_stop()); }
    await page.evaluate(() => { const s = window.__NH.settings; s.quality = 'high'; s.manual = { ...(s.manual || {}), quality: true }; localStorage.setItem('sbs.settings.v1', JSON.stringify(s)); });
    await page.reload(); await title();
    out.titleS = +((Date.now() - t0) / 1000).toFixed(1);
    out.atTitle = await ai();
    // the background work, up to the test's limit
    const t1 = Date.now();
    let seenUi = '';
    for (;;) {
        const a = await ai();
        if (a.ui && /Enhancing/.test(a.ui)) seenUi = a.ui;
        if (['test limit', 'done', 'done with errors', 'error'].includes(a.state) || Date.now() - t1 > 1500000) break;
        await new Promise((ok) => setTimeout(ok, 2000));
    }
    out.firstRun = await ai();
    out.firstRun.secs = +((Date.now() - t1) / 1000).toFixed(1);
    out.indicator = seenUi;
    // play: the AI sets go into the slots
    await page.evaluate(() => { window.__NH.startGame(false); });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 1200000, polling: 500 });
    await page.evaluate(() => { window.__NH.noDraw = true; });
    const r = await page.evaluate(() => window.__NH_HD_settle ? window.__NH_HD_settle(120000) : null);
    out.slots = r && { on: r.on, reason: r.reason, slots: r.slots, resident: r.resident, loads: r.loads, uploads: r.uploads, slotGpuMB: r.slotGpuMB, maxStepMs: r.maxStepMs, need: r.need };
    out.aiSetsIn = await page.evaluate(() => (window.__NH_HD ? window.__NH_HD.sets.filter((s) => s.ai && s.state === 'in').map((s) => s.use) : []));
    // a reload: the copies are found and used; nothing made again
    await page.evaluate(() => { window.__NH_AI_TEST_KEEP = 1; });
    await page.reload(); await title();
    out.second = await ai();
    await page.evaluate(() => { window.__NH.startGame(false); });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 1200000, polling: 500 });
    await page.evaluate(() => { window.__NH.noDraw = true; });
    const r2 = await page.evaluate(() => window.__NH_HD_settle ? window.__NH_HD_settle(120000) : null);
    out.secondSlots = r2 && { resident: r2.resident, loads: r2.loads };
    out.secondAiSetsIn = await page.evaluate(() => (window.__NH_HD ? window.__NH_HD.sets.filter((s) => s.ai && s.state === 'in').map((s) => s.use) : []));
    const f = out.firstRun, s2 = out.second;
    const checks = {
        on: !!out.atTitle && out.atTitle.on, engine: f.engine === 'webnn' || f.engine === 'webgl2' || prefer[0] === 'basic',
        made: f.made.length >= Math.min(max, f.total) && f.failed === 0, sizes: f.made.every((m) => m.KB > 100),
        indicator: /Enhancing textures with AI: \d+ %/.test(out.indicator), slotsOn: !!(out.slots && out.slots.on), aiInSlots: out.aiSetsIn.length > 0,
        cacheRoundTrip: s2.cached >= f.made.length && s2.cache === f.cache, usedAgain: out.secondAiSetsIn.length > 0,
    };
    out.checks = checks;
    for (const [k, v] of Object.entries(checks)) if (!v) { code = 1; console.log(`[aitex] check failed: ${k}`); }
} catch (e) { console.log(`[aitex] ${String(e.message).split('\n')[0]}`); code = 1; }
await browser.close();
if (server) server.close();
if (errors.length) { out.errors = errors.slice(0, 5); code = 1; }
if (warns.length) out.warnings = warns.slice(0, 10);
console.log('[aitex] ' + JSON.stringify(out));
console.log(code ? '[aitex] FAILED' : '[aitex] passed');
process.exit(code);
