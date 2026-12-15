// Round 29 (sbs-r29-mini720): the Mini edition's course, measured the same way in any build (older builds included).
//
// The course is the built-in benchmark's (web/src/game/minibench.js: settle, city drive with traffic, a crash, a run
// on foot near people). A build that has the benchmark runs its own; an older one gets the same file put into the
// page. This machine draws in software (no graphics chip), so the frame rate itself means nothing here: what is
// compared between builds is the main thread's cost per frame (the game's script and its drawing calls) and its
// hitches, the garbage made per frame, the draw calls, triangles, shader programs and the drawn size.
//
//   NH_HTML=<file> timeout 1500 node web/test/r29mini.mjs [--out name] [--w 1366] [--h 768] [--fixed 30] [--live]
//                  [--shot name] [--throttle 1]
//     --fixed hz   every frame is 1/hz s of game time (the same course whatever the speed of this machine; default 30)
//     --live       the frame guard is left to work (default: held at the full picture, so builds compare like for like)
//     --slow ms    frames of the main thread longer than this are listed with their parts (default 12)
//     --shot name  a picture of the start view, web/test/shots/r29mini/<name>.png (the same view in every build)
// Writes web/test/r29perf/<out>.json. Exits 1 on a page error or when the course did not finish.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const flag = (name) => process.argv.includes(`--${name}`);
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-Mini.html'));
const slowMs = +arg('slow', 12), W = +arg('w', 1366), H = +arg('h', 768), fixed = +arg('fixed', 30), live = flag('live'), shot = arg('shot', ''), throttle = +arg('throttle', 1);
const outName = arg('out', path.basename(html, '.html'));
const look = arg('look', '');      // --look modern|classic|retro: the Mini look (?minilook= in the address)
const benchSrc = fs.readFileSync(path.join(here, '..', 'src', 'game', 'minibench.js'), 'utf8').replace(/^export /gm, '');

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
let code = 0;
const out = { html: path.basename(html), window: `${W} x ${H}`, fixed, live };
try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    page.on('pageerror', (e) => { console.error('[r29mini] page error', e.message); code = 1; });
    await page.addInitScript(SEED, {});
    const t0 = Date.now();
    // (round 31: NH_CITY=<id> plays the course in another city or a Content pack region, in a build that carries it)
    const qs = [look ? `minilook=${look}` : '', process.env.NH_CITY && process.env.NH_CITY !== 'miami' ? `city=${process.env.NH_CITY}` : ''].filter(Boolean).join('&');
    await page.goto(pathToFileURL(html).href + (qs ? `?${qs}` : ''));
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    out.loadSeconds = +((Date.now() - t0) / 1000).toFixed(1);
    out.programsAtTitle = await page.evaluate(() => window.__NH.renderer.info.programs.length);
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: 120000 });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    out.playSeconds = +((Date.now() - t0) / 1000).toFixed(1);
    const own = await page.evaluate(() => !!window.__NH.miniBench);
    out.ownBench = own;
    if (!own) await page.evaluate(`(() => { ${benchSrc}\n installMiniBench(window.__NH, { quiet: true, noKeys: true }); })()`);
    await page.evaluate(({ fixed, live, slowMs }) => {
        const g = window.__NH, B = g.miniBench;
        if (fixed > 0) { const gd = g.clock.getDelta.bind(g.clock); g.clock.getDelta = () => { gd(); return 1 / fixed; }; }
        if (!live && g.miniGuard) g.miniGuard.hold();
        // per drawn frame: the main thread's time, draw calls, triangles, programs, the heap before and after
        const R = window.__R = { cpu: [], calls: [], tris: [], alloc: [], gc: 0, gcMB: 0, slow: [], prog0: g.renderer.info.programs.length, tex0: g.renderer.info.memory.textures, geo0: g.renderer.info.memory.geometries, drawn: [], newProg: [] };
        let heap = 0, progs = R.prog0;
        B.onFrame = () => {
            const i = g.renderer.info, m = performance.memory, h = m ? m.usedJSHeapSize : 0;
            if (B.phase === 'settle') { heap = h; return; }
            const k = B.n - 1; if (k < 0) return;
            const cpu = B.cpu[k];
            R.cpu.push(cpu); R.calls.push(i.render.calls); R.tris.push(i.render.triangles);
            if (heap) { if (h < heap - 65536) { R.gc++; R.gcMB += (heap - h) / 1048576; R.alloc.push(-1); } else R.alloc.push(Math.max(0, h - heap) / 1024); }
            heap = h;
            if (i.programs.length !== progs) { R.newProg.push([B.phase, +B.phaseT.toFixed(1), i.programs.length - progs]); progs = i.programs.length; }
            if (cpu > slowMs) {
                const P = g.perf, parts = [];
                for (let j = 0; j < P.names.length; j++) if (P.last && P.last[j] > 2) parts.push([P.names[j], +P.last[j].toFixed(1)]);
                parts.sort((a, b) => b[1] - a[1]);
                R.slow.push({ phase: B.phase, t: +B.phaseT.toFixed(1), cpu: +cpu.toFixed(1), parts: parts.slice(0, 5), note: P.lastNote || '' });
            }
        };
    }, { fixed, live, slowMs });
    // (the perf ledger's last frame, for the slow frames' parts)
    await page.evaluate(() => {
        const P = window.__NH.perf, pf = P.frame.bind(P);
        P.last = new Float32Array(P.names.length + 64);
        P.frame = (a, b, c, d) => { if (P.last.length < P.names.length) P.last = new Float32Array(P.names.length + 64); for (let j = 0; j < P.names.length; j++) P.last[j] = P.cur[j]; P.lastNote = P.pendingNote || ''; return pf(a, b, c, d); };
    });
    // (the city's chunk listeners: the longest time each took to take a chunk in)
    await page.evaluate(() => {
        const L = window.__NH.world.city && window.__NH.world.city.listeners; window.__LT = [];
        if (L) L.forEach((l, i) => { const add = l.add; window.__LT[i] = { n: 0, max: 0, sum: 0, src: String(add).slice(0, 60) }; l.add = function (ch) { const t = performance.now(); try { return add.call(this, ch); } finally { const d = performance.now() - t, e = window.__LT[i]; e.n++; e.sum += d; if (d > e.max) e.max = d; } }; });
    });
    if (throttle > 1) { const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle }); }
    const ok = await page.evaluate(() => window.__NH.miniBench.start());
    if (!ok) throw new Error('the benchmark did not start');
    if (shot) {
        await page.waitForFunction(() => { const B = window.__NH.miniBench; return B.phase === 'settle' && B.phaseT > 3.2; }, null, { timeout: 600000, polling: 100 });
        await page.evaluate(() => { const B = window.__NH.miniBench; B._hold = B.next; B.next = () => {}; });
        const dir = path.join(here, 'shots', 'r29mini'); fs.mkdirSync(dir, { recursive: true });
        await page.screenshot({ path: path.join(dir, `${shot}.png`), timeout: 180000 });
        out.shotDrawn = await page.evaluate(() => { const B = window.__NH.miniBench; const r = B.drawn(); const c = window.__NH.renderer.domElement; return { drawn: [r[0], r[1]], canvas: [c.width, c.height] }; });
        await page.evaluate(() => { const B = window.__NH.miniBench; B.next = B._hold; });
        if (flag('shotonly')) { console.log(`[r29mini] picture only: ${JSON.stringify(out.shotDrawn)}`); await browser.close(); process.exit(code); }
    }
    // --prof <phase>: the browser's sampling profiler over that part of the course; the functions with the most own time
    if (arg('prof', '')) {
        const ph = arg('prof', '');
        await page.waitForFunction((ph) => window.__NH.miniBench.phase === ph, ph, { timeout: 2400000, polling: 50 });
        const cdpP = await page.context().newCDPSession(page);
        await cdpP.send('Profiler.enable'); await cdpP.send('Profiler.setSamplingInterval', { interval: 100 }); await cdpP.send('Profiler.start');
        await page.waitForFunction((ph) => window.__NH.miniBench.phase !== ph, ph, { timeout: 2400000, polling: 50 });
        const { profile } = await cdpP.send('Profiler.stop');
        const self = new Map(), dt = new Map();
        for (let i = 0; i < profile.samples.length; i++) dt.set(profile.samples[i], (dt.get(profile.samples[i]) || 0) + (profile.timeDeltas[i] || 0));
        const parent = new Map(); for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n);
        const nm = (n) => `${n.callFrame.functionName || '(anon)'}:${n.callFrame.lineNumber + 1}`;
        for (const n of profile.nodes) { const t = dt.get(n.id) || 0; if (!t) continue; const p1 = parent.get(n.id), p2 = p1 && parent.get(p1.id); const k = `${nm(n)} < ${p1 ? nm(p1) : ''} < ${p2 ? nm(p2) : ''}`; self.set(k, (self.get(k) || 0) + t / 1000); }
        out.prof = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => [+v.toFixed(1), k]);
        console.log(`[r29mini] profile of "${ph}" (own ms):`); for (const [v, k] of out.prof) console.log(`  ${v}  ${k}`);
    }
    let cdpA = null;
    if (flag('alloc')) {
        await page.waitForFunction(() => window.__NH.miniBench.phase !== 'settle', null, { timeout: 600000, polling: 200 });
        cdpA = await page.context().newCDPSession(page);
        await cdpA.send('HeapProfiler.enable');
        await cdpA.send('HeapProfiler.startSampling', { samplingInterval: 8192, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    }
    await page.waitForFunction(() => !!window.__NH.miniBench.result || !window.__NH.miniBench.on, null, { timeout: 2400000, polling: 1000 });
    if (cdpA) {
        const { profile } = await cdpA.send('HeapProfiler.stopSampling');
        const frames = await page.evaluate(() => window.__NH.miniBench.n);
        const by = new Map(); let total = 0;
        const walk = (n, chain) => {
            const name = `${n.callFrame.functionName || '(anonymous)'}:${(n.callFrame.url || '').split('/').pop().slice(-20)}:${n.callFrame.lineNumber}`;
            const c = [name, ...chain].slice(0, 5);
            if (n.selfSize) { const k = c.join(' < '); by.set(k, (by.get(k) || 0) + n.selfSize); total += n.selfSize; }
            for (const ch of n.children || []) walk(ch, c);
        };
        walk(profile.head, []);
        out.allocTop = [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([k, v]) => [+(v / frames / 1024).toFixed(1), k]);
        console.log(`[r29mini] sampled allocation ${(total / frames / 1024).toFixed(0)} KB a frame; top:`);
        for (const [v, k] of out.allocTop.slice(0, 45)) console.log(`  ${v}  ${k}`);
    }
    const r = await page.evaluate(() => {
        const g = window.__NH, B = g.miniBench, R = window.__R, res = B.result;
        if (res) { delete res.ua; }
        const st = g.world.city && g.world.city.stream && g.world.city.stream.stats; const kinds = st && st.kinds ? Object.entries(st.kinds).map(([k, v]) => [k, v[0], +v[1].toFixed(1), +v[2].toFixed(1)]).sort((a, b) => b[3] - a[3]).slice(0, 12) : null;
        const lt = (window.__LT || []).map((e) => ({ n: e.n, max: +e.max.toFixed(1), sum: +e.sum.toFixed(1), src: e.src }));
        return { lt, stream: st ? { longestStep: +st.longestStep.toFixed(1), longestKind: st.longestKind, max: +st.max.toFixed(1), over: st.over, kinds } : null, res, R, prog1: g.renderer.info.programs.length, tex1: g.renderer.info.memory.textures, geo1: g.renderer.info.memory.geometries, heapMB: Math.round(performance.memory ? performance.memory.usedJSHeapSize / 1e6 : 0), log: B.log };
    });
    if (!r.res) throw new Error('the course did not finish: ' + JSON.stringify(r.log));
    if (flag('panel') || shot) {
        const dir = path.join(here, 'shots', 'r29mini'); fs.mkdirSync(dir, { recursive: true });
        if (own) await page.screenshot({ path: path.join(dir, `${shot || outName}-results.png`), timeout: 180000 }).catch(() => {});
    }
    const R = r.R, q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
    const med = q(R.cpu, 0.5);
    const hitches = R.cpu.filter((x) => x > Math.max(20, med * 2.5)).length;
    const allocs = R.alloc.filter((x) => x >= 0);
    out.cpu = { n: R.cpu.length, median: +med.toFixed(2), p95: +q(R.cpu, 0.95).toFixed(2), p99: +q(R.cpu, 0.99).toFixed(2), max: +q(R.cpu, 1).toFixed(1), mean: +(R.cpu.reduce((a, b) => a + b, 0) / Math.max(1, R.cpu.length)).toFixed(2) };
    out.hitches = { over2_5xMedian: hitches, over37: R.cpu.filter((x) => x > 37).length, over50: R.cpu.filter((x) => x > 50).length, ratioMaxToMedian: +(out.cpu.max / Math.max(0.01, med)).toFixed(1) };
    out.garbage = { kbPerFrame: +(allocs.reduce((a, b) => a + b, 0) / Math.max(1, allocs.length)).toFixed(1), collections: R.gc, collectedMB: +R.gcMB.toFixed(1) };
    out.draw = { callsMean: Math.round(R.calls.reduce((a, b) => a + b, 0) / Math.max(1, R.calls.length)), callsMax: Math.max(...R.calls), trisMeanK: Math.round(R.tris.reduce((a, b) => a + b, 0) / Math.max(1, R.tris.length) / 1000), programsAtStart: R.prog0, programsAtEnd: r.prog1, newPrograms: R.newProg, newTextures: r.tex1 - R.tex0, newGeometries: r.geo1 - R.geo0 };
    out.stream = r.stream; out.listeners = r.lt; out.bench = r.res; out.heapMB = r.heapMB; out.slow = R.slow.slice(0, 120);
    console.log(`[r29mini] ${out.html} (${own ? 'its own benchmark' : 'benchmark put in'}): wall ${r.res.fps.toFixed(1)} fps avg, 1% low ${r.res.low1.toFixed(1)}, worst ${r.res.worst.toFixed(0)} ms (software drawing: compare builds only)`);
    console.log(`[r29mini] main thread per frame: ${JSON.stringify(out.cpu)}; hitches ${JSON.stringify(out.hitches)}; garbage ${JSON.stringify(out.garbage)}`);
    console.log(`[r29mini] draw ${JSON.stringify(out.draw)}; drawn ${r.res.drawnEnd.join('x')} (canvas ${r.res.canvas.join('x')}); crash ${r.res.crashes}; log ${JSON.stringify(r.log)}`);
} catch (e) {
    console.error('[r29mini] failed:', e.message); code = 1;
} finally {
    await browser.close();
}
fs.mkdirSync(path.join(here, 'r29perf'), { recursive: true });
fs.writeFileSync(path.join(here, 'r29perf', `${outName}.json`), JSON.stringify(out, null, 1));
process.exit(code);
