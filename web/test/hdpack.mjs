// The optional HD texture pack (round 22) in the browser HD build: the page is served over http with its asset folder
// beside it (as web/test/hdstream.mjs does); the pack file is checked and unpacked by the same code the desktop app
// uses (desktop/hdpack.js) into a folder that is served as assets/hdpack/, where the game looks for it.
//
//   node web/build.mjs --hd --hd-ai --hd-real 140 --hd-pack-file
//   flock /tmp/sbs-browser.lock node web/test/hdpack.mjs
//
// Four starts of the game at the same quality:
//   1 no pack        the build's empty placeholder: the pack is off, nothing but the index is asked for, no page or
//                    console errors; the slots' graphics memory and the AI enhancer's plan are noted
//   2 with the pack  the pack is on with all its sets; the AI enhancer plans none of them; by the title screen no more
//                    files are read than the slots near the camera hold; in play the pack's sets go
//                    into the HD streamer's slots (state 'in') from assets/hdpack/tex/, each file's size and SHA-256
//                    checked as it is read; the slots' graphics memory is the same as without the pack (no texture
//                    added); the Settings row says "installed, N sets, X MB" and its Verify button passes
//   3 one byte off   one byte of one needed file is changed (same size): that set is refused and the others still
//                    arrive; the Settings row's Verify names the file
//   4 index changed  the index no longer matches its hash: the pack is not used at all
//
// Env: NH_HTML (default web/dist/SBS-SandboxSimulator-HD.html), NH_ASSETS (web/dist/hd/assets), NH_PACK (default
// web/dist/SBS-HD-Texture-Pack.sbshdpack), NH_QUALITY (high), NH_SETTLE_MS (90000). Prints "[hdpack] {...}"; exit 1 on a failure.
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const core = require('../../desktop/hdpack.js');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-HD.html'));
const assets = path.resolve(process.env.NH_ASSETS || path.join(here, '..', 'dist', 'hd', 'assets'));
const packFile = path.resolve(process.env.NH_PACK || path.join(here, '..', 'dist', 'SBS-HD-Texture-Pack.sbshdpack'));
const quality = process.env.NH_QUALITY || 'high';
const settleMs = Number(process.env.NH_SETTLE_MS || 90000);
if (!fs.existsSync(html) || !fs.existsSync(assets) || !fs.existsSync(packFile)) { console.error('build first: node web/build.mjs --hd --hd-ai --hd-real 140 --hd-pack-file'); process.exit(2); }

const T = fs.mkdtempSync(path.join(os.tmpdir(), 'sbs-hdpack-web-'));
const packDir = path.join(T, 'hdpack');
let usePack = false;
const asked = { index: 0, tex: 0, notFound: [] };
const TYPES = { '.ktx2': 'image/ktx2', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.html': 'text/html', '.json': 'application/json' };
const server = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = null;
    if (u === '/' || u === '/index.html') file = html;
    else if (u.startsWith('/assets/hdpack/') && usePack) { file = path.normalize(path.join(packDir, u.slice(15))); if (!file.startsWith(packDir + path.sep)) file = null; }
    else if (u.startsWith('/assets/')) { file = path.normalize(path.join(assets, u.slice(8))); if (!file.startsWith(assets + path.sep)) file = null; }
    if (u === '/assets/hdpack/index.json') asked.index++; else if (u.startsWith('/assets/hdpack/')) asked.tex++;
    if (!file || !fs.existsSync(file)) { asked.notFound.push(u); res.writeHead(404); res.end(); return; }
    const st = fs.statSync(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'content-length': st.size, 'cache-control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${server.address().port}/`;

let code = 0;
const out = { quality };
const errors = [], consoleErrors = [], notes = [];
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=4096'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { const t = m.text(); if (m.type() === 'error') consoleErrors.push(t.slice(0, 200)); if (/HD texture|HD pack/.test(t)) notes.push(t.slice(0, 200)); });
// (the AI enhancer plans its work but makes nothing here: this test is about the pack)
await page.addInitScript((q) => {
    window.__NH_AI_TEST = { max: 0, cache: 'memory' };
    try { if (!localStorage.getItem('sbs.settings.v1')) localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: q, manual: { quality: true }, autoRes: false })); } catch (e) { /* none */ }
}, quality);
const title = () => page.waitForFunction(() => (window.__NH_started && window.__NH && window.__NH.state === 'title') || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 1800000, polling: 500 });
const state = () => page.evaluate(() => {
    const P = window.__NH_HDPACK || {}, A = window.__NH_AI || {}, H = window.__NH_HD || { sets: [] };
    return {
        ed: window.__NH_EDITION, q: window.__NH.settings.quality, pack: { on: !!P.on, id: P.id, sets: P.sets, files: P.files, bytes: P.bytes, verified: !!P.verified, problem: P.problem, read: P.read, hashed: P.hashed, failed: P.failed },
        ai: { on: !!A.on, total: A.total || 0, ids: [...new Set((A.jobs || []).map((j) => j.id))] },
        hd: window.__NH_HD_report ? window.__NH_HD_report() : null,
        sets: H.sets.map((s) => ({ use: s.use, id: s.id, pk: !!s.pk, ai: !!s.ai, state: s.state })),
        programs: (() => { try { return window.__NH.renderer.info.programs.length; } catch (e) { return null; } })(),
        fatal: document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText.slice(0, 300),
    };
});
const play = async () => {
    await page.evaluate(() => { window.__NH.startGame(false); });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 1200000, polling: 500 });
    await page.evaluate(() => { window.__NH.noDraw = true; });
    for (const at of [null, [0, 900], [900, -300]]) await page.evaluate(([ms, p]) => window.__NH_HD_settle(ms, p ? p[0] : null, p ? p[1] : null), [settleMs, at]);
};
const row = () => page.evaluate(() => { window.__NH.ui.buildSettings(); const el = document.getElementById('hdpack-status'); const r = document.getElementById('hdpackrow'); return el ? { text: el.textContent, buttons: Array.from(r.querySelectorAll('button')).filter((b) => b.style.display !== 'none').map((b) => b.textContent) } : null; });
const clickVerify = async () => {
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('#hdpackrow button')).find((x) => x.textContent === 'Verify'); b.click(); });
    await page.waitForFunction(() => { const b = document.querySelector('#hdpackrow button'); const t = document.getElementById('hdpack-status').textContent; return b && !b.disabled && !/working|checking/.test(t); }, null, { timeout: 600000, polling: 500 });
    return page.evaluate(() => document.getElementById('hdpack-status').textContent);
};
try {
    const inst = await core.installPack(packFile, packDir);
    out.pack = { ok: inst.ok, error: inst.error, id: inst.id, sets: inst.sets, files: inst.files, MB: +(inst.bytes / 1e6).toFixed(1), verified: inst.verified };
    if (!inst.ok) throw new Error(`the pack file was refused: ${inst.error}`);

    // ---- 1: no pack
    await page.goto(url); await title();
    let s = await state();
    if (s.q !== quality) {
        await page.evaluate((q) => { const st = window.__NH.settings; st.quality = q; st.manual = { ...(st.manual || {}), quality: true }; localStorage.setItem('sbs.settings.v1', JSON.stringify(st)); }, quality);
        asked.index = 0; asked.tex = 0;
        await page.reload(); await title(); s = await state();
    }
    const r1 = await row();
    out.none = { pack: s.pack, aiTotal: s.ai.total, aiSets: s.ai.ids.length, slotGpuMB: s.hd && s.hd.slotGpuMB, slots: s.hd && s.hd.slots, pk: s.sets.filter((x) => x.pk).length, programs: s.programs, asked: { ...asked, notFound: asked.notFound.slice(0, 5) }, row: r1, consoleErrors: consoleErrors.slice(0, 5) };
    const c1 = { edition: s.ed === 'hd', quality: s.q === quality, off: !s.pack.on && !s.pack.problem, noPkSets: out.none.pk === 0, indexOnly: asked.index >= 1 && asked.tex === 0, no404: asked.notFound.length === 0 && consoleErrors.length === 0, hdOn: !!(s.hd && s.hd.on), rowSaysNot: !!r1 && /^not installed/.test(r1.text) && r1.buttons.length === 0 };

    // ---- 2: with the pack
    usePack = true; asked.index = 0; asked.tex = 0;
    await page.reload(); await title();
    s = await state();
    const atTitle = { pack: s.pack, aiTotal: s.ai.total, aiSets: s.ai.ids.length, slotGpuMB: s.hd && s.hd.slotGpuMB, pk: s.sets.filter((x) => x.pk).length, askedTex: asked.tex, programs: s.programs };
    const packIds = new Set(core.packInfo(packFile).index.textures.map((t) => t.id));
    const aiOverlap = s.ai.ids.filter((id) => packIds.has(id)).length;
    await play();
    s = await state();
    const pkIn = s.sets.filter((x) => x.pk && x.state === 'in');
    const r2 = await row();
    const v2 = await clickVerify();
    out.withPack = { atTitle, aiOverlap, pkIn: pkIn.length, pkInUses: pkIn.map((x) => x.use).slice(0, 12), aiIn: s.sets.filter((x) => x.ai && x.state === 'in').length, realIn: s.sets.filter((x) => !x.ai && !x.pk && x.state === 'in').length, failedSets: s.sets.filter((x) => x.state === 'failed').map((x) => x.use), pack: s.pack, hd: s.hd && { resident: s.hd.resident, loads: s.hd.loads, slotGpuMB: s.hd.slotGpuMB, slots: s.hd.slots, maxStepMs: s.hd.maxStepMs }, askedTex: asked.tex, row: r2, afterVerify: v2, programs: s.programs };
    const mb = Math.round(inst.bytes / 1e6);
    const c2 = {
        on: atTitle.pack.on && atTitle.pack.id === inst.id && atTitle.pack.sets === inst.sets, startStreamsOnlyWhatIsNear: atTitle.askedTex <= (out.none.slots || 0) * 3 && atTitle.pack.hashed === atTitle.pack.read,
        aiSkipsPackSets: aiOverlap === 0 && atTitle.aiTotal < out.none.aiTotal,
        packSetsListed: atTitle.pk > 0, packSetsInSlots: pkIn.length > 0, readFromPack: asked.tex >= pkIn.length && s.pack.read > 0, hashedAll: s.pack.hashed === s.pack.read && s.pack.failed === 0,
        noFailedSets: out.withPack.failedSets.length === 0, sameSlotMemory: atTitle.slotGpuMB === out.none.slotGpuMB && s.hd.slotGpuMB === out.none.slotGpuMB, slotsBound: s.hd.resident <= s.hd.slots,
        rowSaysInstalled: !!r2 && r2.text.startsWith(`installed, ${inst.sets} sets, ${mb} MB`) && r2.buttons.includes('Verify') && !r2.buttons.includes('Choose file…'),
        verifyPasses: /verified$/.test(v2) && !/problem|not verified/.test(v2),
    };

    // ---- 3: one byte of one needed file changed (same size)
    const victim = pkIn[0];
    let c3 = { hadVictim: !!victim };
    if (victim) {
        const ext = fs.existsSync(path.join(packDir, "tex", `${victim.id}_col.webp`)) ? "webp" : "ktx2", f = path.join(packDir, "tex", `${victim.id}_col.${ext}`), b = fs.readFileSync(f);      // (round 26: the rebuilt pack is WebP)
        b[b.length >> 1] ^= 1; fs.writeFileSync(f, b);
        asked.tex = 0;
        await page.reload(); await title(); await play();
        s = await state();
        const me = s.sets.find((x) => x.id === victim.id);
        const v3 = await (async () => { await row(); return clickVerify(); })();
        out.tampered = { file: path.basename(f), set: me, pack: s.pack, othersIn: s.sets.filter((x) => x.pk && x.state === 'in').length, afterVerify: v3 };
        c3 = { hadVictim: true, refused: me.state !== 'in' && s.pack.failed >= 1 && new RegExp(`${victim.id}_col`).test(s.pack.problem), othersArrive: out.tampered.othersIn > 0, verifyNamesIt: new RegExp(`problem: tex/${victim.id}_col\\.(ktx2|webp) does not match its hash`).test(v3) };
        b[b.length >> 1] ^= 1; fs.writeFileSync(f, b);
    }

    // ---- 4: the index changed
    const ixf = path.join(packDir, 'index.json'), ix = fs.readFileSync(ixf, 'utf8');
    fs.writeFileSync(ixf, ix.replace(/"bytes":(\d)/, (m, d) => `"bytes":${d === '9' ? '8' : String(+d + 1)}`));
    asked.tex = 0;
    await page.reload(); await title();
    s = await state();
    out.badIndex = { pack: s.pack, pk: s.sets.filter((x) => x.pk).length, aiTotal: s.ai.total, askedTex: asked.tex };
    const c4 = { notUsed: !s.pack.on && /does not match its hash/.test(s.pack.problem || '') && out.badIndex.pk === 0 && asked.tex === 0, aiPlansAllAgain: s.ai.total === out.none.aiTotal };
    fs.writeFileSync(ixf, ix);

    out.checks = { none: c1, withPack: c2, tampered: c3, badIndex: c4 };
    for (const [g, cs] of Object.entries(out.checks)) for (const [k, v] of Object.entries(cs)) if (!v) { code = 1; console.log(`[hdpack] check failed: ${g}.${k}`); }
    if (s.fatal) code = 1;
} catch (e) { console.log(`[hdpack] ${String(e.message).split('\n')[0]}`); code = 1; }
await browser.close();
server.close();
fs.rmSync(T, { recursive: true, force: true });
if (errors.length) { out.errors = errors.slice(0, 5); code = 1; }
if (notes.length) out.notes = notes.slice(0, 10);
console.log('[hdpack] ' + JSON.stringify(out));
console.log(code ? '[hdpack] FAILED' : '[hdpack] passed');
process.exit(code);
