// Round 22 (engine): the garbage a frame makes while the player's car drives itself through a city, who makes it, how
// often the browser collects it and how long each collection stops the page, and the slowest 1 % of frames.
//
//   NH_HTML=<file> timeout 2400 node web/test/drive_garbage.mjs [--city miami|newyork|...] [--quality high] [--secs 120]
//        [--warm 20] [--top 30] [--json out.json] [--gate] [--kb 100] [--pause 8]
//
// The car follows routes through the city on the road plan (lib/drive.mjs, as drive_stutter.mjs does); nothing is drawn (software drawing here
// is slow and is not the game's code); every frame is 1/60 s of game time. Three instruments at once:
//   1. V8's sampling allocation profiler, collected objects included: KB a frame, by module and by function;
//   2. the browser's own trace of its collections: how many small and large ones, the longest pause;
//   3. the script time of every frame: median, the slowest 1 % (99th percentile) and the worst.
// With --gate the exit code is 1 when the garbage is over --kb KB a frame or a collection pause is over --pause ms.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';
import { DRIVE } from './lib/drive.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const flag = (name) => process.argv.includes(`--${name}`);
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const city = arg('city', 'miami'), quality = arg('quality', 'high'), secs = Number(arg('secs', 120)), warm = Number(arg('warm', 20)), top = Number(arg('top', 30));
const lines = fs.readFileSync(html, 'utf8').split('\n');
const starts = [];
for (let i = 0; i < lines.length; i++) { const m = /^\/\/ ---- (.+) ----$/.exec(lines[i]); if (m) starts.push([i, m[1]]); }
const moduleAt = (line) => { let lo = 0, hi = starts.length - 1, r = '(page)'; while (lo <= hi) { const mid = (lo + hi) >> 1; if (starts[mid][0] <= line) { r = starts[mid][1]; lo = mid + 1; } else hi = mid - 1; } return r; };
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
let code = 0;
const pct = (a, p) => (a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : 0);
try {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    page.on('pageerror', (e) => { console.error('[garbage] page error', e.message); code = 1; });
    await page.addInitScript(SEED, seedFor(quality, { weather: 'clear' }));
    await page.goto(pathToFileURL(html).href + (city !== 'miami' ? `?city=${city}` : ''));
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => { window.__NH.noDraw = true; });
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: 120000 }); await page.evaluate(() => document.getElementById('btn-play').click());     // (the title screen is taller than this small window)
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    await page.evaluate(DRIVE);
    await page.evaluate(() => {
        const g = window.__NH, D = window.__D;
        g.hour = 12.5;
        if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; }
        if (g.weapons && g.weapons.damagePlayer) g.weapons.damagePlayer = () => {};
        D.car();
        // every frame is one sixtieth of a second of game time, however slow this machine is (so the figures per frame
        // are those of a machine that holds 60 frames a second, and can be compared from run to run)
        D.fixedStep(60);
        // script time of every frame
        const T = window.__T = { on: false, ms: [], routes: 0, metres: 0 };
        const frame = g.frame.bind(g);
        let lx = g.vehicle.pos.x, lz = g.vehicle.pos.z;
        g.frame = (stamp) => {
            const f0 = g.stats.frames, t0 = performance.now(); frame(stamp);
            if (T.on && g.stats.frames !== f0) { T.ms.push(performance.now() - t0); const v = g.vehicle; if (v && v.pos) { const d = Math.hypot(v.pos.x - lx, v.pos.z - lz); if (d < 5) T.metres += d; lx = v.pos.x; lz = v.pos.z; } }
        };
        // a route through the city to a junction 1.5 to 3.5 km away by road; at its end, the next one from there
        const next = () => { const v = D.car(), x0 = v.pos.x, z0 = v.pos.z; const pts = D.route((nd, l) => (l < 1500 ? -1 : Math.hypot(nd.x - x0, nd.z - z0) + (Math.sin(nd.x * 0.37 + T.routes) + 1) * 300), 3500); if (pts && pts.length > 2) { D.follow(pts, 1, T.routes === 0); T.routes++; } };
        next();
        setInterval(() => { if (D.done || !D.pts) next(); }, 500);
    });
    await page.waitForTimeout(warm * 1000);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('HeapProfiler.enable');
    await browser.startTracing(page, { categories: ['devtools.timeline', 'v8', 'disabled-by-default-v8.gc'] });
    const f0 = await page.evaluate(() => { window.__T.on = true; return window.__NH.stats.frames; });
    await cdp.send('HeapProfiler.startSampling', { samplingInterval: 4096, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    await page.waitForTimeout(secs * 1000);
    const { profile } = await cdp.send('HeapProfiler.stopSampling');
    const st = await page.evaluate(() => { const g = window.__NH, T = window.__T, D = window.__D; T.on = false; return { frames: g.stats.frames, ms: T.ms, resets: (D.replaced || 0) + (D.outs || 0), repairs: D.repairs || 0, cleared: D.cleared || 0, metres: Math.round(T.metres), routes: T.routes, cars: g.traffic && g.traffic.agents ? g.traffic.agents.length : 0, peds: g.peds && g.peds.list ? g.peds.list.length : 0, speed: g.vehicle ? g.vehicle.speed : 0, mode: g.mode }; });
    const buf = await browser.stopTracing();
    const minor = [], major = [];
    for (const e of JSON.parse(buf.toString()).traceEvents || []) {
        if (e.ph !== 'X' || !e.dur) continue;
        if (e.name === 'MinorGC') minor.push(e.dur / 1000); else if (e.name === 'MajorGC') major.push(e.dur / 1000);
    }
    const frames = st.frames - f0;
    const self = new Map(), fn = new Map();
    let total = 0;
    const add = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
    const walk = (n, parent) => {
        const mod = moduleAt(n.callFrame.lineNumber);
        const name = `${mod} ${n.callFrame.functionName || '(anonymous)'}:${n.callFrame.lineNumber + 1}`;
        if (n.selfSize) { total += n.selfSize; add(self, mod, n.selfSize); add(fn, `${name}  <  ${parent}`, n.selfSize); }
        for (const ch of n.children || []) walk(ch, name);
    };
    walk(profile.head, '');
    const kb = (v) => (v / frames / 1024).toFixed(1);
    const ms = st.ms.slice().sort((a, b) => a - b);
    const sum = (a) => a.reduce((s, x) => s + x, 0), mx = (a) => a.reduce((s, x) => Math.max(s, x), 0);
    const perMin = 60 / secs;
    const out = {
        html: path.basename(html), city, quality, secs, frames, cars: st.cars, peds: st.peds, resets: st.resets, repairs: st.repairs, metres: st.metres,
        kbFrame: +(total / frames / 1024).toFixed(1),
        script: { median: +pct(ms, 0.5).toFixed(2), p99: +pct(ms, 0.99).toFixed(2), worst: +mx(ms).toFixed(1), over16: ms.filter((x) => x > 16.7).length, over33: ms.filter((x) => x > 33.3).length },
        gc: { minor: minor.length, minorPerMin: +(minor.length * perMin).toFixed(1), minorMs: +sum(minor).toFixed(1), minorWorst: +mx(minor).toFixed(1), major: major.length, majorPerMin: +(major.length * perMin).toFixed(1), majorMs: +sum(major).toFixed(1), majorWorst: +mx(major).toFixed(1), over8: minor.concat(major).filter((x) => x > 8).length },
        modules: Object.fromEntries([...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([k, v]) => [k, +kb(v)])),
    };
    console.log(`[garbage] ${out.html}, ${city}, ${quality}: ${frames} frames in ${secs} s (${st.cars} cars, ${st.peds} people; ${st.metres} m driven on ${st.routes} routes, car put back ${st.resets} times, mended ${st.repairs} times, ${st.cleared} traffic cars moved out of its way); ${out.kbFrame} KB of garbage a frame`);
    console.log(`[garbage] script time: median ${out.script.median} ms, slowest 1 % ${out.script.p99} ms, worst ${out.script.worst} ms; frames over 16.7 ms ${out.script.over16}, over 33 ms ${out.script.over33}`);
    console.log(`[garbage] collections: ${out.gc.minor} small (${out.gc.minorPerMin} a minute, ${out.gc.minorMs} ms in all, longest ${out.gc.minorWorst} ms), ${out.gc.major} large (${out.gc.majorPerMin} a minute, longest ${out.gc.majorWorst} ms); pauses over 8 ms: ${out.gc.over8}`);
    console.log('[garbage] by module (KB a frame):');
    for (const [k, v] of Object.entries(out.modules).slice(0, top)) console.log(`  ${String(v).padStart(7)}  ${k}`);
    console.log('[garbage] by function (KB a frame)  <  its caller:');
    for (const [k, v] of [...fn.entries()].sort((a, b) => b[1] - a[1]).slice(0, top * 2)) console.log(`  ${kb(v).padStart(7)}  ${k}`);
    const json = arg('json', '');
    if (json) fs.writeFileSync(path.resolve(json), JSON.stringify(out, null, 1));
    if (flag('gate')) {
        const lim = Number(arg('kb', 100)), pause = Number(arg('pause', 8));
        if (out.kbFrame > lim) { console.error(`[garbage] FAIL: ${out.kbFrame} KB a frame is over ${lim}`); code = 1; }
        if (Math.max(out.gc.minorWorst, out.gc.majorWorst) > pause) { console.error(`[garbage] FAIL: a collection stopped the page for ${Math.max(out.gc.minorWorst, out.gc.majorWorst)} ms (limit ${pause})`); code = 1; }
    }
} catch (e) { console.error('[garbage] failed:', e.stack || e.message); code = 1; } finally { await browser.close(); }
process.exit(code);
