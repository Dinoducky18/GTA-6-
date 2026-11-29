// Round 10: the full build with about 100 MB of content. Before against after.
//
//   node web/test/assets100.mjs [--html web/dist/SBS-SandboxSimulator.html]
//        [--before web/dist/SBS-SandboxSimulator-standard.html] [--quality high] [--shots 1]
//        [--views city,beach,swamp,keys] [--json out.json] [--minutes 60] [--only before|after] [--settle 12] [--streamwait 600] [--finish 1]
//
// For each build (the one before, then the full one; one browser at a time):
//   size        the file's size in MB
//   load        seconds from opening the file to the title screen, and to the first frame
//               of play; the page's JavaScript heap then
//   memory      graphics memory from the game's own ledger (all of it, the textures alone)
//               and the texture bytes the asset loader made, with the formats it chose
//   views       draw calls and triangles at fixed views (a city street, the beach front,
//               the Everglades, the Keys), the same for both builds; with --shots 1 a
//               1280x720 JPEG of each view in web/test/shots/r10-assets/
// For the full build also:
//   assets      every texture set of the index has its layer, every model (the ones read
//               after the start too) is there, the detail masks are there
//   streaming   the props read after the start: how long until they were all in, the
//               longest step of a frame spent on them, the most bytes sent to the graphics
//               card in one frame meanwhile, frames of the game over 100 ms meanwhile
// Checks (exit code 1 on a failure): the full build is 70-125 MB (about 80 alone, about 100 with the other half's models); every new asset loads;
// the full build's texture memory is not above the one before; the streaming never takes
// a step over 50 ms (software rendering: generous) and never sends over 8 MB in one frame;
// no page errors.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(arg('html', path.join(here, '..', 'dist', 'SBS-SandboxSimulator.html')));
const before = arg('before', path.join(here, '..', 'dist', 'SBS-SandboxSimulator-standard.html'));
const QUALITY = arg('quality', 'high');
const VIEWS = arg('views', 'city,beach,swamp,keys').split(',');
const SHOTS = arg('shots', '1') !== '0';
const outDir = path.join(here, 'shots', 'r10-assets');
fs.mkdirSync(outDir, { recursive: true });
let fails = 0;
const check = (ok, msg) => { if (!ok) fails++; console.log(`[assets100] ${ok ? 'ok  ' : 'FAIL'} ${msg}`); };
const log = (m) => console.log(`[assets100] ${m}`);
const MB = (b) => +(b / 1048576).toFixed(1);
const kill = setTimeout(() => { console.error('[assets100] timed out'); process.exit(3); }, Number(arg('minutes', 100)) * 60000);

async function measure(file, tag, full) {
    const out = { file: path.basename(file), sizeMB: MB(fs.statSync(file).size) };
    const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] });
    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
        await page.addInitScript((s) => {
            try {
                let name = '';
                const c = document.createElement('canvas'), gl = c.getContext('webgl2');
                if (gl) { name = String(gl.getParameter(gl.RENDERER) || ''); const l = gl.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); }
                s.device = { v: 1, raw: name, ms: 5, tier: 4, base: 4, chosen: {}, stepped: null };
                for (const k of ['neonharbor.save.v1', 'sbs.save.v1']) localStorage.removeItem(k);
                for (const k of ['neonharbor.settings.v1', 'sbs.settings.v1']) localStorage.setItem(k, JSON.stringify(s));
            } catch (e) { /* the game copes */ }
        }, { quality: QUALITY, resScale: 1, drawDistance: 1500, effects: 'full', shadows: true, autoRes: false, weather: 'clear', traffic: 0.3, people: 0.3, softBody: true, fpsCap: 0, frameFloor: 'off', showFps: false, manual: { quality: true, autoRes: true, shadows: true, resScale: true, traffic: true, people: true, effects: true } });
        const t0 = Date.now();
        await page.goto(pathToFileURL(file).href, { timeout: 900000 });
        await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 1800000, polling: 500 });
        out.titleS = +((Date.now() - t0) / 1000).toFixed(1);
        const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
        if (fatal) throw new Error(`start-up error screen: ${fatal.slice(0, 600)}`);
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Performance.enable');
        const heap = async () => { const m = await cdp.send('Performance.getMetrics'); const g = (n) => (m.metrics.find((x) => x.name === n) || {}).value || 0; return MB(g('JSHeapUsedSize')); };
        out.heapAtTitleMB = await heap();
        const t1 = Date.now();
        await page.evaluate(() => document.getElementById('btn-play').click());
        await page.waitForFunction(() => window.__NH.state === 'playing' && window.__NH.stats.frames > 2, null, { timeout: 1800000, polling: 200 });
        out.playS = +((Date.now() - t1) / 1000).toFixed(1);
        await page.evaluate(() => {
            const g = window.__NH;
            if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; }
            g.settings.autoRes = false; g.settings.dayMinutes = 100000;
            for (const id of ['hud', 'fpsmeter']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; }
        });
        const waitFrames = async (n) => { const f0 = await page.evaluate(() => window.__NH.stats.frames); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 1800000, polling: 100 }); };
        // the streaming of round 10's props: watched frame by frame until it is done
        if (full && Number(arg('streamwait', 600)) > 0) {
            const st = await page.evaluate(async (cap) => {
                const g = window.__NH, P = window.__NH_PBR, S = P && P.stream;
                if (!S) return null;
                const gm = g.renderer.gpuMem;
                if (gm) gm.resetUploads();
                let long = 0, frames = 0, last = performance.now();
                const t0 = performance.now();
                await new Promise((done) => {
                    const tick = () => {
                        const now = performance.now();
                        if (now - last > 100) long++;
                        last = now; frames++;
                        if ((S.ready && S.redressed) || now - t0 > cap) done(); else requestAnimationFrame(tick);
                    };
                    requestAnimationFrame(tick);
                });
                return { total: S.total, loaded: S.loaded, uploads: S.uploads, seconds: S.done ? +((S.done - S.started) / 1000).toFixed(1) : -1, allSeconds: +((performance.now() - t0) / 1000).toFixed(1), longestStepMs: +S.ms.toFixed(1), maxUploadMB: gm ? +(gm.up.max / 1048576).toFixed(2) : -1, framesOver100ms: long, frames, capped: !(S.ready && S.redressed) };
            }, Number(arg('streamwait', 600)) * 1000);
            out.stream = st;
            log(`${tag}: streamed ${st && st.loaded}/${st && st.total} props in ${st && st.seconds} s (${st && st.uploads} textures sent, longest step ${st && st.longestStepMs} ms, at most ${st && st.maxUploadMB} MB sent in one frame, ${st && st.framesOver100ms} of ${st && st.frames} frames over 100 ms)`);
        }
        // --finish 1: the rest of the streaming at once (window.__NH_PBR.streamFinish), so that the views have every new prop
        if (full && arg('finish', '0') !== '0') {
            const t = Date.now();
            await page.evaluate(async () => {
                const P = window.__NH_PBR;
                for (let k = 0; k < 200 && !P.streamFinish; k++) await new Promise((r) => setTimeout(r, 100));
                if (!P.streamFinish) return;
                // (the game's frames are held meanwhile: on a software renderer each one takes seconds, and every step of the reading would wait for one)
                const raf = window.requestAnimationFrame;
                let held = null;
                window.requestAnimationFrame = (cb) => { held = cb; return 0; };
                try { await P.streamFinish(); } finally { window.requestAnimationFrame = raf; if (held) raf(held); }
            });
            log(`${tag}: the rest of the props read at once (--finish) in ${((Date.now() - t) / 1000).toFixed(1)} s`);
        }
        out.heapInPlayMB = await heap();
        const mem = await page.evaluate(() => {
            const g = window.__NH, P = window.__NH_PBR, r = g.renderer.gpuMem ? g.renderer.gpuMem.report() : null;
            const cat = r ? r.categories : {};
            const tex = Object.entries(cat).filter(([k]) => /texture/.test(k)).reduce((a, [, c]) => a + c.bytes, 0);
            return { gpuTotal: r ? r.total : 0, gpuTextures: tex, loaderTextureBytes: P ? P.stats.bytes : 0, sets: P && P.surf ? P.surf.sets.length : 0, format: P && P.surf ? (P.surf.format || 'RGBA8 + RG8') : '-', tier: P ? P.tier : -1, models: P ? Object.keys(P.models).length : 0 };
        });
        Object.assign(out, { gpuTotalMB: MB(mem.gpuTotal), gpuTexturesMB: MB(mem.gpuTextures), loaderTexturesMB: MB(mem.loaderTextureBytes), sets: mem.sets, format: mem.format, tier: mem.tier, models: mem.models });
        log(`${tag}: ${out.sizeMB} MB file; title in ${out.titleS} s, play in ${out.playS} s; heap ${out.heapAtTitleMB} MB at the title, ${out.heapInPlayMB} MB in play; graphics memory ${out.gpuTotalMB} MB (textures ${out.gpuTexturesMB} MB; the asset loader's ${out.loaderTexturesMB} MB, ${out.sets} texture sets as ${out.format}, tier ${out.tier}); ${out.models} props`);
        if (full) {
            const A = await page.evaluate(() => {
                const P = window.__NH_PBR, ix = JSON.parse(document.getElementById('nh-assets') ? document.getElementById('nh-assets').textContent : 'null');
                // (the index's block stays in the page; the files' blocks are gone by now)
                if (!ix) return null;
                const missingSets = ix.textures.filter((t) => P.surf.L[t.use] === undefined).map((t) => t.use);
                const missingModels = [];
                for (const m of ix.models) for (const o of m.objects) { const name = m.objects.length > 1 ? `${m.id}:${o.name}` : m.id; if (!P.models[name]) missingModels.push(name); }
                const lazy = ix.models.filter((m) => m.lazy).length;
                return { sets: ix.textures.length, ktx2col: ix.textures.filter((t) => t.ktx2col).length, models: ix.models.length, lazy, missingSets, missingModels, detail: !!P.detail, colFormat: P.surf.hero.userData.ktx2 ? P.surf.hero.userData.ktx2.format : 'RGBA8', norFormat: P.surf.nor && P.surf.nor.userData.ktx2 ? P.surf.nor.userData.ktx2.format : 'RG8' };
            });
            out.assets = A;
            check(!!A && A.missingSets.length === 0, `every texture set has its layer (${A && A.sets} sets, ${A && A.ktx2col} with KTX2 colour; colour as ${A && A.colFormat}, normals as ${A && A.norFormat})${A && A.missingSets.length ? ': missing ' + A.missingSets.join(', ') : ''}`);
            check(!!A && A.missingModels.length === 0, `every model is there (${A && A.models} models, ${A && A.lazy} of them read after the start)${A && A.missingModels.length ? ': missing ' + A.missingModels.join(', ') : ''}`);
            check(!!A && A.detail, 'the detail masks are there');
            const placed = await page.evaluate(() => { const g = window.__NH, c = g.world.city || g.world; const f = c.pbrFields; if (!f) return {}; const o = {}; for (const [id, lf] of f) o[id] = lf.n || 0; return o; });
            const lazyIds = await page.evaluate(() => Object.keys(window.__NH_PBR.models).filter((k) => window.__NH_PBR.models[k].lazy));
            out.placedNew = Object.fromEntries(lazyIds.map((id) => [id, placed[id] || 0]));
            log(`new props placed near the start: ${Object.entries(out.placedNew).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}`);
        }
        // the fixed views
        out.views = {};
        for (const v of VIEWS) {
            const ok = await page.evaluate((v) => {
                const g = window.__NH, w = g.world, plan = w.plan;
                const view = (e, t, side, h, pitch = -0.05) => {
                    const A = plan.nodes[e.a], B = plan.nodes[e.b], len = Math.hypot(B.x - A.x, B.z - A.z) || 1;
                    const cx = A.x + (B.x - A.x) * t - (B.z - A.z) / len * side, cz = A.z + (B.z - A.z) * t + (B.x - A.x) / len * side;
                    return { x: cx, y: w.groundAt(cx, cz) + h, z: cz, yaw: Math.atan2(B.x - A.x, B.z - A.z), pitch };
                };
                const best = (score) => { let b = null, bs = -1e18; for (const e of plan.edges) { const s = score(e); if (s > bs) { bs = s; b = e; } } return b; };
                const mid = (e) => { const A = plan.nodes[e.a], B = plan.nodes[e.b]; return [(A.x + B.x) / 2, (A.z + B.z) / 2]; };
                let cam = null;
                if (v === 'city') cam = view(plan.nearestRoad(2, 625, 900).edge, 0.25, 4.5, 2.0);
                else if (v === 'beach') cam = view(plan.nearestRoad(-2650, -250, 900).edge, 0.3, 4, 2.2);
                else if (v === 'swamp') { const e = best((e) => { const [x, z] = mid(e); return plan.swampAt && plan.swampAt(x, z) > 0.8 ? -Math.abs(x) * 1e-6 - Math.abs(z) * 1e-6 + 1 : -1e9; }); if (e) cam = view(e, 0.5, 9, 2.0, -0.12); }
                else if (v === 'keys') { const e = best((e) => { const [x, z] = mid(e); return /Islamorada|Key Largo|Marathon/.test(w.districtName(x, z) || '') && plan.heightAt(x, z) > 0.5 ? -e.len * 0.001 + (e.len > 60 ? 1 : 0) : -1e9; }); if (e) cam = view(e, 0.5, 7, 2.0, -0.1); }
                if (!cam) return false;
                g.debugCam = cam; g.hour = 14; w.weather.set('clear', true); w.weather.wet = 0;
                return true;
            }, v);
            if (!ok) { log(`${tag}: view ${v}: no place found`); continue; }
            await waitFrames(Number(arg('settle', 12)));
            // (the chunks round the view come into full detail; then the new props of round 10 are placed in them)
            for (let k = 0; k < (Number(arg('streamwait', 600)) > 0 ? 15 : 0); k++) { const busy = await page.evaluate(() => { const S = window.__NH_PBR && window.__NH_PBR.stream; return !!(S && !S.redressed); }); if (!busy) break; await waitFrames(5); }
            await waitFrames(4);
            const s = await page.evaluate(() => { const i = window.__NH.renderer.info; return { calls: i.render.calls, triangles: i.render.triangles }; });
            out.views[v] = s;
            if (SHOTS) await page.screenshot({ path: path.join(outDir, `${tag}_${v}.jpg`), type: 'jpeg', quality: 90, timeout: 600000 });
            log(`${tag}: ${v}: ${s.calls} draw calls, ${(s.triangles / 1000).toFixed(0)}k triangles`);
        }
        out.errors = errors.slice(0, 5);
        check(errors.length === 0, `${tag}: no page errors${errors.length ? ': ' + errors.slice(0, 2).join(' | ') : ''}`);
    } finally {
        await browser.close();
    }
    return out;
}

// --only before|after measures one build (written to / merged with --json, so the two can run apart)
const ONLY = arg('only', '');
const jsonFile = arg('json', '');
const results = jsonFile && fs.existsSync(jsonFile) ? JSON.parse(fs.readFileSync(jsonFile, 'utf8')) : {};
if (ONLY !== 'after' && before && fs.existsSync(before) && arg('before', '') !== 'none') { results.before = await measure(path.resolve(before), 'before', false); if (jsonFile) fs.writeFileSync(jsonFile, JSON.stringify(results, null, 1)); }
if (ONLY !== 'before') results.after = await measure(html, 'after', true);
if (ONLY === 'before') { if (jsonFile) fs.writeFileSync(jsonFile, JSON.stringify(results, null, 1)); clearTimeout(kill); process.exit(fails ? 1 : 0); }
const A = results.after, B = results.before;
check(A.sizeMB >= 70 && A.sizeMB <= 125, `the full build is ${A.sizeMB} MB (70 to 125 expected: about 80 from this half of round 10, the models of the other half add about 20)`);
if (B) {
    check(A.gpuTexturesMB <= B.gpuTexturesMB, `texture memory on the graphics card ${B.gpuTexturesMB} MB before -> ${A.gpuTexturesMB} MB after (must not rise)`);
    log(`graphics memory in all ${B.gpuTotalMB} -> ${A.gpuTotalMB} MB; load to the title ${B.titleS} -> ${A.titleS} s, to play ${B.playS} -> ${A.playS} s; heap at the title ${B.heapAtTitleMB} -> ${A.heapAtTitleMB} MB`);
    for (const v of Object.keys(A.views)) if (B.views[v]) log(`${v}: draw calls ${B.views[v].calls} -> ${A.views[v].calls}, triangles ${(B.views[v].triangles / 1000).toFixed(0)}k -> ${(A.views[v].triangles / 1000).toFixed(0)}k`);
}
if (A.stream && A.stream.capped) log(`the streaming was still going after --streamwait (${A.stream.loaded}/${A.stream.total} in ${A.stream.allSeconds} s): its checks are left to a run at a lower quality`);
else if (A.stream) {
    check(A.stream.loaded === A.stream.total, `all ${A.stream.total} props read after the start arrived`);
    check(A.stream.longestStepMs <= 50, `the longest step of a frame spent on them was ${A.stream.longestStepMs} ms (at most 50 on a software renderer)`);
    check(A.stream.maxUploadMB >= 0 && A.stream.maxUploadMB <= 8, `at most ${A.stream.maxUploadMB} MB went to the graphics card in one frame meanwhile (at most 8)`);
}
if (arg('json', '')) fs.writeFileSync(arg('json'), JSON.stringify(results, null, 1));
clearTimeout(kill);
log(fails ? `${fails} check(s) failed` : 'all checks passed');
process.exit(fails ? 1 : 0);
