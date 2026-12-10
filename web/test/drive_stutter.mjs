// Round 20 (drive): stutter while driving. From the click on Play the player's car drives itself along a route found
// on the road plan: out of the city on the big roads, on to the countryside, and back (three legs). Every frame is one
// sixtieth of a second of game time (software drawing is slow here; the game's own code runs as it would at 60 fps),
// and the picture is drawn on every `drawEvery`-th frame only.
//
// For each leg: frames, the script time's median, 95th and 99th percentile and worst, the frames over 8, 16.7, 33 and
// 50 ms of script, and what the heaviest were made of (core/perf.js). Also: new shader programs, the soft bodies'
// thread, the streaming's longest step, and the time the drawing took on the frames that were drawn (uploads show as
// its worst against its median).
//
//   NH_HTML=<file> timeout 2400 node web/test/drive_stutter.mjs [--quality medium] [--secs 70] [--draw 6] [--out name.json] [--noworkers]
//
// Writes web/test/drive_stutter.json (or --out). Exit code 1 on a page error, or (with --gate) when the warm legs
// have a frame over 50 ms of script or a new shader program.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';
import { DRIVE } from './lib/drive.mjs';
import { lows, lowsText } from './lib/lows.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const flag = (name) => process.argv.includes(`--${name}`);
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const only = arg('only', ''), quality = arg('quality', 'medium'), secs = +arg('secs', 70), drawEvery = +arg('draw', 6);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
let code = 0;
const out = { html: path.basename(html), quality, secs, drawEvery, legs: {} };
const pct = (a, p) => (a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : 0);
try {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    page.on('pageerror', (e) => { console.error('[drive] page error', e.message); code = 1; });
    if (flag('noworkers')) await page.addInitScript(() => { window.__NH_NOWORKERS = true; });
    // What the main thread spends on the answers of the background threads (outside the game's frame: a long one delays
    // the next frame just the same), and in idle callbacks and timers: by worker and kind of message.
    await page.addInitScript(() => {
        const M = window.__msg = { by: {}, long: [], on: false };
        const rec = (who, data, ms) => {
            if (!M.on) return;
            const kind = who + ': ' + (data && typeof data === 'object' ? (data.type || Object.keys(data).slice(0, 5).join(',')) : typeof data);
            const b = M.by[kind] || (M.by[kind] = [0, 0, 0]);
            b[0]++; b[1] += ms; if (ms > b[2]) b[2] = ms;
            if (ms > 8) M.long.push([+ms.toFixed(1), kind]);
        };
        const W = window.Worker; if (!W) return;
        let n = 0;
        const wrap = (w, fn) => (typeof fn !== 'function' ? fn : function (e) { const t = performance.now(); try { return fn.call(this, e); } finally { rec(w.__id, e.data, performance.now() - t); } });
        class PW extends W {
            constructor(u, o) { super(u, o); this.__id = (o && o.name) || 'worker ' + (++n); }
            set onmessage(fn) { super.onmessage = wrap(this, fn); }
            get onmessage() { return super.onmessage; }
            addEventListener(type, fn, o) { return super.addEventListener(type, type === 'message' ? wrap(this, fn) : fn, o); }
        }
        window.Worker = PW;
        for (const name of ['requestIdleCallback', 'setTimeout']) {
            const f = window[name]; if (!f) continue;
            window[name] = function (cb, ...a) { return f.call(window, typeof cb !== 'function' ? cb : function (...x) { const t = performance.now(); try { return cb.apply(this, x); } finally { rec(name, 'callback', performance.now() - t); } }, ...a); };
        }
    });
    await page.addInitScript(SEED, seedFor(quality, { resScale: 0.4, weather: 'clear' }));
    await page.goto(process.env.NH_URL || pathToFileURL(html).href);      // (round 26: NH_URL, the HD edition served over http with its files and a pack: web/test/r26pack_perf.mjs)
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: 120000 }); await page.evaluate(() => document.getElementById('btn-play').click());     // (round 23: the title screen is taller than this small window)
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    const ev = (fn, a) => page.evaluate(fn, a);
    await ev(DRIVE);
    await ev((drawEvery) => {
        const g = window.__NH, D = window.__D, A = g.audio;
        if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; }
        if (A) { A.resume(); A.setMuted(false); if (A.station < 0) A.station = 0; }
        D.car();
        D.fixedStep(60);
        D.record(drawEvery);
        D.start = { x: g.vehicle.pos.x, z: g.vehicle.pos.z };
        // (round 25) a drawn frame over 150 ms: which passes of the frame took the time (render/pipeline.js report), and what
        // the renderer gained in it
        D.slow = []; let tx = 0, ge = 0;
        D.onFrame = () => {
            const n = D.rows.length, i = g.renderer.info;
            const draw = D.rows[n - 4], drawn = D.rows[n - 3];
            if (drawn && draw > 150 && D.slow.length < 30 && g.post && g.post.pipeline) {
                const r = g.post.pipeline.report();
                D.slow.push({ draw: Math.round(draw), leg: D.leg, passes: r.passes.filter((p) => p.ran && p.cpuMs > 5).map((p) => `${p.name} ${p.cpuMs.toFixed(0)}`).join(', '), tex: i.memory.textures - tx, geo: i.memory.geometries - ge, calls: i.render.calls, tris: i.render.triangles, sp: Math.round(g.vehicle ? g.vehicle.speed : 0), at: [Math.round(g.vehicle.pos.x), Math.round(g.vehicle.pos.z)] });
            }
            tx = i.memory.textures; ge = i.memory.geometries;
        };
    }, drawEvery);
    const wait = (s, until) => ev(([s, until]) => new Promise((res) => {
        const g = window.__NH, D = window.__D, t0 = g.realTime;
        const iv = setInterval(() => { if (g.realTime - t0 >= s || (until && D.done)) { clearInterval(iv); res(g.realTime - t0); } }, 100);
    }), [s, until]);
    const legs = [
        // out of the city on the fastest roads, as far as the time allows
        ['out: city and highway', (D) => D.routeFar(9000)],
        // on, further out (the countryside)
        ['on: countryside', (D) => D.routeFar(9000)],
        // back to where the game began: everything on the way was built once already
        ['back: warm', null],
    ];
    // --alloc: V8's sampling allocation profiler over the whole drive (what makes garbage, by the function that allocated)
    const cdp = flag('alloc') ? await page.context().newCDPSession(page) : null;
    if (cdp) { await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.startSampling', { samplingInterval: 8192, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true }); }
    let allFrames = 0;
    // --gc: the browser's own trace of its garbage collections over the drive (how many, how long each stopped the page)
    if (flag('gc')) await browser.startTracing(page, { categories: ['devtools.timeline', 'v8', 'disabled-by-default-v8.gc'] });
    for (const [name, mk] of legs) {
        if (only && !name.startsWith(only)) continue;
        const info = await ev(([name, src]) => {
            const g = window.__NH, D = window.__D;
            let pts;
            if (src) pts = (0, eval)(`(${src})`)(D);
            else { const x0 = D.start.x, z0 = D.start.z; pts = D.route((nd, l) => -Math.hypot(nd.x - x0, nd.z - z0), 30000); }
            D.leg = name; D.follow(pts);
            g.perf.reset();
            D.p0 = g.renderer.info.programs ? g.renderer.info.programs.length : 0;
            const st = g.world.stream.stats; st.longestStep = 0; st.max = 0; st.over = 0;
            D.heap0 = performance.memory ? performance.memory.usedJSHeapSize : 0;
            D.on = true; window.__msg.on = true; window.__msg.by = {}; window.__msg.long = [];
            return { points: pts.length, metres: Math.round(pts.length_m || 0), from: [Math.round(g.vehicle.pos.x), Math.round(g.vehicle.pos.z)], to: [Math.round(pts[pts.length - 1].x), Math.round(pts[pts.length - 1].z)] };
        }, [name, mk ? mk.toString() : null]);
        const took = await wait(secs, true);
        const r = await ev(() => {
            const g = window.__NH, D = window.__D;
            D.on = false;
            const t = D.take(), st = g.world.stream.stats, s = g.perf.summary();
            return {
                rows: t.rows, heavy: t.heavy.sort((a, b) => b.script - a.script).slice(0, 12),
                programs: (g.renderer.info.programs ? g.renderer.info.programs.length : 0) - D.p0,
                stream: { longestStep: +st.longestStep.toFixed(1), longestKind: st.longestKind, max: +st.max.toFixed(1), over: st.over },
                threads: g.threads ? g.threads.report() : null,
                over12: s.parts.filter((p) => p.over12 > 0).map((p) => `${p.name} x${p.over12} (worst ${p.max.toFixed(0)})`).join(', '),
                avg: s.parts.slice(0, 10).map((p) => `${p.name} ${p.avg.toFixed(2)}`).join(', '),
                at: [Math.round(g.vehicle.pos.x), Math.round(g.vehicle.pos.z)], speed: Math.round(g.vehicle.speed || 0), unstuck: D.unstuck || 0, replaced: D.replaced || 0, cleared: D.cleared || 0, outs: D.outs || 0, why: D.why || '', repairs: D.repairs || 0, travelled: Math.round(D.cumAt ? D.cumAt() : 0), reached: D.done,
                heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(0) : 0,
                geometries: g.renderer.info.memory.geometries, textures: g.renderer.info.memory.textures,
                msg: Object.entries(window.__msg.by).map(([k, v]) => [k, v[0], +v[1].toFixed(1), +v[2].toFixed(1)]).sort((a, b) => b[3] - a[3]).slice(0, 14), msgLong: window.__msg.long.length, msgOver16: window.__msg.long.filter((x) => x[0] > 16.7).length, msgOver33: window.__msg.long.filter((x) => x[0] > 33.3).length,
            };
        });
        const sc = [], dr = [], tot = [];
        let gcs = 0, gcLong = 0, gcMs = 0, allocKB = 0, allocN = 0, freedMB = 0;
        for (let i = 0; i < r.rows.length; i += 5) {
            sc.push(r.rows[i]); if (r.rows[i + 2]) { dr.push(r.rows[i + 1]); tot.push(r.rows[i] + r.rows[i + 1]); }
            if (r.rows[i + 3]) { gcs++; freedMB += r.rows[i + 4]; if (r.rows[i] > 16.7) { gcLong++; gcMs += r.rows[i]; } } else { allocKB += r.rows[i + 4]; allocN++; }
        }
        const med0 = sc.slice().sort((a, b) => a - b)[sc.length >> 1] || 0;
        sc.sort((a, b) => a - b); dr.sort((a, b) => a - b);
        const leg = {
            ...info, gameSecs: +took.toFixed(1), frames: sc.length, median: +pct(sc, 0.5).toFixed(2), p95: +pct(sc, 0.95).toFixed(2), p99: +pct(sc, 0.99).toFixed(2), worst: +(sc[sc.length - 1] || 0).toFixed(1),
            over8: sc.filter((x) => x > 8).length, over16: sc.filter((x) => x > 16.7).length, over33: sc.filter((x) => x > 33.3).length, over50: sc.filter((x) => x > 50).length,
            drawMedian: +pct(dr, 0.5).toFixed(0), drawP99: +pct(dr, 0.99).toFixed(0), drawWorst: +(dr[dr.length - 1] || 0).toFixed(0),
            collections: gcs, collectionsInLongFrames: gcLong, allocKBPerFrame: Math.round(allocKB / Math.max(1, allocN)), freedMB: Math.round(freedMB),
            offFrame: { over8: r.msgLong, over16: r.msgOver16, over33: r.msgOver33, kinds: r.msg },
            programs: r.programs, stream: r.stream, over12: r.over12, avg: r.avg, heavy: r.heavy, at: r.at, endSpeed: r.speed, unstuck: r.unstuck, replaced: r.replaced, cleared: r.cleared, outs: r.outs, why: r.why, repairs: r.repairs, reached: r.reached, heapMB: r.heapMB, geometries: r.geometries, textures: r.textures, threads: r.threads,
        };
        // (round 25) average, 1 % and 0.1 % lows: of the script time of every frame, and of script + drawing on the drawn frames
        leg.lowsScript = lows(sc); leg.lowsFrame = lows(tot);
        out.legs[name] = leg; allFrames += leg.frames;
        console.log(`[drive] ${name} lows, script: ${lowsText(leg.lowsScript)}; script + drawing (drawn frames): ${lowsText(leg.lowsFrame)}`);
        console.log(`[drive] ${name}: ${leg.metres} m planned, ${leg.frames} frames (${leg.gameSecs} s), script median ${leg.median} p95 ${leg.p95} p99 ${leg.p99} worst ${leg.worst} ms; over 8 ms ${leg.over8}, over 16.7 ms ${leg.over16}, over 33 ms ${leg.over33}, over 50 ms ${leg.over50}; ${leg.programs} new shader programs`);
        console.log(`  draw (every ${drawEvery}th frame): median ${leg.drawMedian} p99 ${leg.drawP99} worst ${leg.drawWorst} ms; streaming longest step ${leg.stream.longestStep} ms (${leg.stream.longestKind}), over budget ${leg.stream.over}; heap ${leg.heapMB} MB, ${leg.geometries} geometries, ${leg.textures} textures; ended at ${leg.at} at ${leg.endSpeed} m/s${leg.unstuck ? `, backed out ${leg.unstuck}x, put back ${leg.replaced}x` : ''}, traffic cars cleared ${leg.cleared}, repairs ${leg.repairs}${leg.outs ? `, out of the car ${leg.outs}x (${leg.why})` : ''}`);
        if (leg.collections || leg.allocKBPerFrame) console.log(`  memory: ${leg.allocKBPerFrame} KB allocated a frame, ${leg.collections} collections (${leg.freedMB} MB freed), ${leg.collectionsInLongFrames} of the frames over 16.7 ms had a collection in them`);
        console.log(`  outside the frame (answers of background threads, idle callbacks, timers): ${leg.offFrame.over8} over 8 ms, ${leg.offFrame.over16} over 16.7 ms, ${leg.offFrame.over33} over 33 ms`);
        for (const k of leg.offFrame.kinds.slice(0, 7)) if (k[3] > 2) console.log(`    ${k[0]}: ${k[1]} times, ${k[2]} ms in all, worst ${k[3]} ms`);
        console.log(`  average parts: ${leg.avg}`);
        console.log(`  parts over 12 ms: ${leg.over12 || 'none'}`);
        for (const h of leg.heavy.slice(0, 8)) console.log(`  ${h.script} ms at ${h.sp} m/s${h.gc ? ` [collection, ${h.freedMB} MB]` : ''}: ${h.parts.map((p) => `${p[0]} ${p[1]}`).join(', ')}${h.note ? ' | ' + h.note : ''}`);
    }
    out.slow = await ev(() => window.__D.slow);
    if (out.slow.length) { console.log(`[drive] drawn frames over 150 ms: ${out.slow.length}`); for (const x of out.slow.slice(0, 12)) console.log(`  ${x.draw} ms (${x.leg}) at ${x.sp} m/s ${x.at}: ${x.passes}; +${x.tex} tex +${x.geo} geo; ${x.calls} calls ${Math.round(x.tris / 1000)}k tris`); }
    if (flag('gc')) {
        const buf = await browser.stopTracing();
        if (process.env.NH_TRACE) fs.writeFileSync(process.env.NH_TRACE, buf);
        let ev = [];
        try { const j = JSON.parse(buf.toString('utf8')); ev = j.traceEvents || j; } catch (e) { console.error('[drive] the trace could not be read: ' + e.message); }
        // (complete events with a duration; a major collection is mostly done beside the page: what counts is what stopped it)
        const minor = [], major = [];
        for (const e of ev) {
            if (e.ph !== 'X' || !e.dur) continue;
            // (one name each: the trace reports the same collection again under V8.GCScavenger, V8.GC_MARK_COMPACTOR and others)
            if (e.name === 'MinorGC') minor.push(e.dur / 1000);
            else if (e.name === 'MajorGC') major.push(e.dur / 1000);
        }
        const sum = (a) => a.reduce((x, y) => x + y, 0), mx = (a) => a.reduce((x, y) => Math.max(x, y), 0);
        out.gc = { minor: minor.length, minorMs: +sum(minor).toFixed(1), minorWorst: +mx(minor).toFixed(1), major: major.length, majorMs: +sum(major).toFixed(1), majorWorst: +mx(major).toFixed(1), over5: minor.concat(major).filter((x) => x > 5).length, over16: minor.concat(major).filter((x) => x > 16.7).length };
        console.log(`[drive] collections over ${allFrames} frames: ${minor.length} small (${out.gc.minorMs} ms in all, worst ${out.gc.minorWorst} ms), ${major.length} large pauses (${out.gc.majorMs} ms in all, worst ${out.gc.majorWorst} ms); pauses over 5 ms: ${out.gc.over5}, over 16.7 ms: ${out.gc.over16}`);
    }
    if (cdp) {
        const { profile } = await cdp.send('HeapProfiler.stopSampling');
        const by = new Map(); let total = 0;
        const walk = (n, chain) => {
            const nm = `${n.callFrame.functionName || '(anonymous)'}:${n.callFrame.lineNumber}`;
            const c = [nm, ...chain].slice(0, 4);
            if (n.selfSize) { const k = c.join(' < '); by.set(k, (by.get(k) || 0) + n.selfSize); total += n.selfSize; }
            for (const ch of n.children || []) walk(ch, c);
        };
        walk(profile.head, []);
        // the same by the part of the game it was allocated under (the frames below the loop: frame > updatePlay > the system)
        const grp = new Map();
        const walk2 = (n, path) => {
            const nm = n.callFrame.functionName || '(anonymous)';
            const p2 = path.concat(nm);
            if (n.selfSize) {
                const i = Math.max(p2.lastIndexOf('updatePlay'), p2.lastIndexOf('frame'), p2.indexOf('render'));
                let k = i >= 0 ? p2.slice(i, i + 3).join(' > ') : p2.slice(1, 3).join(' > ');
                // (the world's update is many things: two levels more)
                if (k === 'frame > update > update') k = p2.slice(i, i + 6).join(' > ');
                grp.set(k, (grp.get(k) || 0) + n.selfSize);
            }
            for (const ch of n.children || []) walk2(ch, p2);
        };
        walk2(profile.head, []);
        out.allocGroups = [];
        console.log('[drive] allocation by part (KB a frame):');
        for (const [k, v] of [...grp.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40)) { console.log(`  ${(v / allFrames / 1024).toFixed(1)}  ${k}`); out.allocGroups.push([+(v / allFrames / 1024).toFixed(1), k]); }
        console.log(`[drive] allocation: ${(total / allFrames / 1024).toFixed(0)} KB a frame over ${allFrames} frames; by the function that allocated (KB a frame):`);
        out.alloc = [];
        for (const [k, v] of [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, +arg("top", 45))) { console.log(`  ${(v / allFrames / 1024).toFixed(1)}  ${k}`); out.alloc.push([+(v / allFrames / 1024).toFixed(1), k]); }
    }
    // (round 26) the HD edition's streamer and graphics memory, when the page has them
    out.hd = await page.evaluate(() => { const g = window.__NH; let gpu = null; try { gpu = g.gpuMem && g.gpuMem.report ? g.gpuMem.report() : null; } catch (e) { gpu = null; } return { hd: window.__NH_HD_report ? window.__NH_HD_report() : null, pack: window.__NH_HDPACK ? { on: !!window.__NH_HDPACK.on, version: window.__NH_HDPACK.version, sets: window.__NH_HDPACK.sets, read: window.__NH_HDPACK.read } : null, gpuMB: gpu && gpu.total ? Math.round(gpu.total / 1048576) : null, textures: g.renderer.info.memory.textures }; }).catch(() => null);
    if (out.hd && out.hd.hd) console.log(`[r26] HD streamer: ${JSON.stringify({ resident: out.hd.hd.resident, loads: out.hd.hd.loads, slotGpuMB: out.hd.hd.slotGpuMB, maxStepMs: out.hd.hd.maxStepMs, maxUploadMs: out.hd.hd.maxUploadMs, packEncodes: out.hd.hd.packEncodes, packEncodeMs: out.hd.hd.packEncodeMs, held: out.hd.hd.heldUploads, gpuMB: out.hd.gpuMB })}`);
    if (flag('gate')) {
        const w = out.legs['back: warm'];
        if (w && (w.over50 > 0 || w.programs > 0)) { console.error(`[drive] gate: warm leg has ${w.over50} frames over 50 ms and ${w.programs} new shader programs`); code = 1; }
    }
} catch (e) { console.error('[drive] failed', e.message); code = 1; }
finally { await browser.close(); }
fs.writeFileSync(path.join(here, arg('out', 'drive_stutter.json')), JSON.stringify(out, null, 1));
process.exit(code);
