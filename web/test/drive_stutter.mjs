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

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const flag = (name) => process.argv.includes(`--${name}`);
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const quality = arg('quality', 'medium'), secs = +arg('secs', 70), drawEvery = +arg('draw', 6);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
let code = 0;
const out = { html: path.basename(html), quality, secs, drawEvery, legs: {} };
const pct = (a, p) => (a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : 0);
try {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    page.on('pageerror', (e) => { console.error('[drive] page error', e.message); code = 1; });
    if (flag('noworkers')) await page.addInitScript(() => { window.__NH_NOWORKERS = true; });
    await page.addInitScript(SEED, seedFor(quality, { resScale: 0.4 }));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.click('#btn-play', { force: true, timeout: 120000 });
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
    for (const [name, mk] of legs) {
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
            D.on = true;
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
                at: [Math.round(g.vehicle.pos.x), Math.round(g.vehicle.pos.z)], speed: Math.round(g.vehicle.speed || 0), unstuck: D.unstuck || 0, replaced: D.replaced || 0, cleared: D.cleared || 0, outs: D.outs || 0, why: D.why || '', travelled: Math.round(D.cumAt ? D.cumAt() : 0), reached: D.done,
                heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(0) : 0,
                geometries: g.renderer.info.memory.geometries, textures: g.renderer.info.memory.textures,
            };
        });
        const sc = [], dr = [];
        for (let i = 0; i < r.rows.length; i += 3) { sc.push(r.rows[i]); if (r.rows[i + 2]) dr.push(r.rows[i + 1]); }
        sc.sort((a, b) => a - b); dr.sort((a, b) => a - b);
        const leg = {
            ...info, gameSecs: +took.toFixed(1), frames: sc.length, median: +pct(sc, 0.5).toFixed(2), p95: +pct(sc, 0.95).toFixed(2), p99: +pct(sc, 0.99).toFixed(2), worst: +(sc[sc.length - 1] || 0).toFixed(1),
            over8: sc.filter((x) => x > 8).length, over16: sc.filter((x) => x > 16.7).length, over33: sc.filter((x) => x > 33.3).length, over50: sc.filter((x) => x > 50).length,
            drawMedian: +pct(dr, 0.5).toFixed(0), drawP99: +pct(dr, 0.99).toFixed(0), drawWorst: +(dr[dr.length - 1] || 0).toFixed(0),
            programs: r.programs, stream: r.stream, over12: r.over12, avg: r.avg, heavy: r.heavy, at: r.at, endSpeed: r.speed, unstuck: r.unstuck, replaced: r.replaced, cleared: r.cleared, outs: r.outs, why: r.why, reached: r.reached, heapMB: r.heapMB, geometries: r.geometries, textures: r.textures, threads: r.threads,
        };
        out.legs[name] = leg;
        console.log(`[drive] ${name}: ${leg.metres} m planned, ${leg.frames} frames (${leg.gameSecs} s), script median ${leg.median} p95 ${leg.p95} p99 ${leg.p99} worst ${leg.worst} ms; over 8 ms ${leg.over8}, over 16.7 ms ${leg.over16}, over 33 ms ${leg.over33}, over 50 ms ${leg.over50}; ${leg.programs} new shader programs`);
        console.log(`  draw (every ${drawEvery}th frame): median ${leg.drawMedian} p99 ${leg.drawP99} worst ${leg.drawWorst} ms; streaming longest step ${leg.stream.longestStep} ms (${leg.stream.longestKind}), over budget ${leg.stream.over}; heap ${leg.heapMB} MB, ${leg.geometries} geometries, ${leg.textures} textures; ended at ${leg.at} at ${leg.endSpeed} m/s${leg.unstuck ? `, backed out ${leg.unstuck}x, put back ${leg.replaced}x` : ''}, traffic cars cleared ${leg.cleared}${leg.outs ? `, out of the car ${leg.outs}x (${leg.why})` : ''}`);
        console.log(`  average parts: ${leg.avg}`);
        console.log(`  parts over 12 ms: ${leg.over12 || 'none'}`);
        for (const h of leg.heavy.slice(0, 8)) console.log(`  ${h.script} ms at ${h.sp} m/s: ${h.parts.map((p) => `${p[0]} ${p[1]}`).join(', ')}${h.note ? ' | ' + h.note : ''}`);
    }
    if (flag('gate')) {
        const w = out.legs['back: warm'];
        if (w && (w.over50 > 0 || w.programs > 0)) { console.error(`[drive] gate: warm leg has ${w.over50} frames over 50 ms and ${w.programs} new shader programs`); code = 1; }
    }
} catch (e) { console.error('[drive] failed', e.message); code = 1; }
finally { await browser.close(); }
fs.writeFileSync(path.join(here, arg('out', 'drive_stutter.json')), JSON.stringify(out, null, 1));
process.exit(code);
