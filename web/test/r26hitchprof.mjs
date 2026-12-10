// (round 26) Where the time of the longest frames of the first drive goes, by function: the r25hitch drive under the
// browser's sampling profiler; a frame over --over ms is marked in the profile by a short named busy function, and the
// samples of that frame (the stretch before each mark) are summed by function (self time) and by call path.
//   NH_HTML=<file> timeout 2400 node web/test/r26hitchprof.mjs [secs=40] [--quality high] [--over 60]
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const secs = +(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 40);
const quality = arg('quality', 'high'), over = +arg('over', 60), part = arg('part', 'vehicle physics');
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] });
try {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    page.on('pageerror', (e) => console.error('[prof] page error', e.message));
    await page.addInitScript(SEED, seedFor(quality, { resScale: 0.4 }));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(({ over, part }) => {
        const g = window.__NH, P = g.perf, H = window.__h = { marks: [] };
        let partMs = 0;
        const pf = P.frame.bind(P);
        P.frame = (a, b, c, d) => { const i = P.names.indexOf(part); partMs = i >= 0 ? P.cur[i] : 0; return pf(a, b, c, d); };
        // eslint-disable-next-line no-new-func
        window.__HITCH_MARK__ = function __HITCH_MARK__() { const t = performance.now(); let x = 0; while (performance.now() - t < 6) x++; return x; };
        H.warm = g.crashWarmMs; H.calls = [];
        const timed = (o, k, label) => { const f = o[k]; if (typeof f !== 'function') return; o[k] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { H.calls.push([g.stats.frames, label, +(performance.now() - t).toFixed(1)]); } }; };
        timed(g, 'spawnCar', 'spawnCar'); { const sc = g.spawnCar; g.spawnCar = function (kind, ...a) { H.calls.push([g.stats.frames, 'kind ' + kind, g.readyKinds ? [...g.readyKinds].join(',') : 'none', g.mode]); return sc.call(this, kind, ...a); }; } timed(g, 'onCrash', 'game.onCrash');
        let folds = 0; const FS = g.crashFx && g.crashFx.foldStats;
        const frame = g.frame.bind(g);
        g.frame = (stamp) => { if (FS && FS.folds !== folds) { folds = FS.folds; H.calls.push([g.stats.frames, 'fold', +FS.shell.toFixed(1), +FS.normals.toFixed(1), +FS.panels.toFixed(1), +FS.rest.toFixed(1)]); } const t = performance.now(); frame(stamp); const ms = performance.now() - t; if (g.state === 'playing' && ms > over && partMs > over * 0.5) { H.marks.push([+ms.toFixed(1), +partMs.toFixed(1)]); window.__HITCH_MARK__(); } };
    }, { over, part });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: 120000 });
    await cdp.send('Profiler.start');
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    await page.evaluate(() => {
        const g = window.__NH; const poll = g.input.poll.bind(g.input);
        g.input.poll = () => { poll(); const v = g.vehicle; if (!v || !v.pos) return; const s = g.input.state, f = v.forward ? v.forward(new v.pos.constructor()) : null, near = g.world.plan.nearestRoad(v.pos.x, v.pos.z, 200); let steer = 0;
            if (near && f) { const e = near.edge, P = g.world.plan.nodes[e.a], Q = g.world.plan.nodes[e.b]; let dx = Q.x - P.x, dz = Q.z - P.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; if (dx * f.x + dz * f.z < 0) { dx = -dx; dz = -dz; } const t = ((v.pos.x - P.x) * (Q.x - P.x) + (v.pos.z - P.z) * (Q.z - P.z)) / (l * l); const px = P.x + (Q.x - P.x) * t + dx * 25, pz = P.z + (Q.z - P.z) * t + dz * 25; steer = Math.max(-1, Math.min(1, -(f.x * (pz - v.pos.z) - f.z * (px - v.pos.x)) * 0.08)); }
            s.throttle = v.speed < 20 ? 1 : 0.3; s.brake = 0; s.steer = steer; s.handbrake = 0; };
    });
    await page.evaluate((s) => new Promise((res) => { const g = window.__NH, t0 = g.realTime; const iv = setInterval(() => { if (g.realTime - t0 >= s) { clearInterval(iv); res(); } }, 100); }), secs);
    const { profile } = await cdp.send('Profiler.stop');
    const marks = await page.evaluate(() => window.__h.marks);
    console.log(`[prof] ${marks.length} marked frames: ${JSON.stringify(marks)}`);
    const H = await page.evaluate(() => ({ warm: window.__h.warm, calls: window.__h.calls.slice(0, 40) }));
    console.log(`[prof] crash code warmed at load in ${H.warm} ms; first timed calls [frame, what, ms...]: ${JSON.stringify(H.calls)}`);
    const byId = new Map(profile.nodes.map((n) => [n.id, n])), parent = new Map();
    for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
    const name = (n) => `${n.callFrame.functionName || '(anon)'} ${(n.callFrame.url || '').split('/').pop().slice(0, 30)}:${n.callFrame.lineNumber + 1}`;
    const t = []; let acc = profile.startTime; for (const d of profile.timeDeltas) { acc += d; t.push(acc); }
    const S = profile.samples;
    // find each mark's first sample; the frame is the stretch of (frame ms - 6 ms) before it
    let mi = 0;
    for (let i = 0; i < S.length && mi < marks.length; i++) {
        if (byId.get(S[i]).callFrame.functionName !== '__HITCH_MARK__') continue;
        const [ms] = marks[mi++]; const end = t[i], start = end - ms * 1000;
        const self = new Map(), incl = new Map();
        let j = i - 1; while (j > 0 && t[j] > start) {
            const dt = (t[j + 1] - t[j]) / 1000; let n = byId.get(S[j]); self.set(name(n), (self.get(name(n)) || 0) + dt);
            const seen = new Set(); while (n) { const k = name(n); if (!seen.has(k)) { seen.add(k); incl.set(k, (incl.get(k) || 0) + dt); } n = byId.get(parent.get(n.id)); }
            j--;
        }
        console.log(`\n=== frame of ${ms} ms ===\n-- self (ms):`);
        for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`  ${v.toFixed(1)}  ${k}`);
        console.log('-- inclusive (ms):');
        for (const [k, v] of [...incl].sort((a, b) => b[1] - a[1]).slice(0, 45)) console.log(`  ${v.toFixed(1)}  ${k}`);
        while (i < S.length && byId.get(S[i]).callFrame.functionName === '__HITCH_MARK__') i++;
    }
} catch (e) { console.error('[prof] failed', e.message); }
await browser.close();
