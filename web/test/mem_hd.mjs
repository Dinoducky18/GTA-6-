// (HD map) Memory and script time per part after N seconds of driving (default 180 s) at a given quality
// (default high), through the map as it was and, in HD, the new land, against the same file without HD.
//
//   NH_HTML=web/dist/SBS-SandboxSimulator.html node web/test/mem_hd.mjs --hd 1 [--secs 180] [--quality high] [--json out.json]
//
// The car is carried along the GPS's route (the network's A*) at 60 m/s of game time, waypoint after
// waypoint: Downtown Miami, Brickell, and in HD on over the Banyan Bridge through the Banyan Financial
// District, Lumen Yards and Calle Verde and back; without HD the route goes round the Miami quarter
// (Downtown Miami, Little Havana, Brickell) instead. Everything streams as
// it would when driving (the chunks, the traffic, the people round the car).
// Reports: the game tab's memory (resident, Chrome's private footprint), the JS heap, the game's own ledger
// of graphics memory, the streamed chunks, and the per-part script time (core/perf.js) over the drive.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : d; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator.html'));
if (!fs.existsSync(html)) { console.error(`${html} is missing`); process.exit(2); }
const SECS = Number(arg('secs', 180)), QUALITY = arg('quality', 'high'), HDON = arg('hd', '1') === '1';

// (the same two measures as web/test/mem_edition.mjs)
function procTable(rootPid) {
    const kids = new Map(), info = new Map();
    for (const d of fs.readdirSync('/proc')) {
        if (!/^\d+$/.test(d)) continue;
        try {
            const st = fs.readFileSync(`/proc/${d}/stat`, 'utf8');
            const ppid = Number(st.slice(st.lastIndexOf(')') + 2).split(' ')[1]);
            if (!kids.has(ppid)) kids.set(ppid, []);
            kids.get(ppid).push(Number(d));
        } catch (e) { /* gone */ }
    }
    const out = { total: 0, renderer: 0, gpu: 0, browser: 0, other: 0 };
    const stack = [rootPid];
    while (stack.length) {
        const p = stack.pop();
        try {
            const s = fs.readFileSync(`/proc/${p}/status`, 'utf8');
            const m = /VmRSS:\s+(\d+)/.exec(s);
            const mb = m ? Number(m[1]) / 1024 : 0;
            const cmd = fs.readFileSync(`/proc/${p}/cmdline`, 'utf8');
            const type = /--type=renderer/.test(cmd) ? 'renderer' : /--type=gpu-process/.test(cmd) ? 'gpu' : /--type=/.test(cmd) ? 'other' : 'browser';
            out[type] += mb; out.total += mb;
            info.set(p, { type, mb });
        } catch (e) { /* gone */ }
        for (const k of kids.get(p) || []) stack.push(k);
    }
    for (const k of Object.keys(out)) out[k] = Math.round(out[k]);
    return out;
}

// Chrome's own accounting (memory-infra, what its Task Manager calls "Memory footprint"): the private footprint of
// each process, and for the renderer the main allocators. RSS above also counts the shared pages of the browser's
// own program files; the private footprint does not.
async function footprint(browser) {
    const b = await browser.newBrowserCDPSession();
    const events = [];
    b.on('Tracing.dataCollected', (e) => { for (const v of e.value) if (v.ph === 'v' || (v.ph === 'M' && v.name === 'process_name')) events.push(v); });
    const done = new Promise((r) => b.on('Tracing.tracingComplete', r));
    await b.send('Tracing.start', { traceConfig: { includedCategories: ['disabled-by-default-memory-infra'], excludedCategories: ['*'], memoryDumpConfig: { triggers: [] } }, transferMode: 'ReportEvents' });
    await new Promise((r) => setTimeout(r, 500));
    await b.send('Tracing.requestMemoryDump', { deterministic: true, levelOfDetail: 'detailed' });
    await new Promise((r) => setTimeout(r, 500));
    await b.send('Tracing.end');
    await done;
    const names = {}; for (const e of events) if (e.ph === 'M') names[e.pid] = e.args.name;
    const out = { processes: {}, renderer: {} };
    const MB = (h) => Math.round(parseInt(h, 16) / 1048576);
    for (const e of events) {
        if (e.ph !== 'v') continue;
        const n = String(names[e.pid] || e.pid).replace(/^Service: /, '');
        const t = e.args.dumps.process_totals;
        if (t && t.private_footprint_bytes) out.processes[n] = (out.processes[n] || 0) + MB(t.private_footprint_bytes);
        const a = e.args.dumps.allocators;
        if (/^Renderer/.test(n) && a) for (const k of ['partition_alloc/allocated_objects/partitions/array_buffer', 'partition_alloc/allocated_objects/partitions/buffer', 'partition_alloc', 'malloc', 'v8', 'webgl', 'canvas', 'blink_gc', 'parkable_strings']) {
            const v = a[k]; if (v && v.attrs && v.attrs.size) out.renderer[k.replace('partition_alloc/allocated_objects/partitions/', 'partition_alloc/')] = MB(v.attrs.size.value);
        }
    }
    return out;
}

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
const pid = browser.process ? browser.process().pid : 0;
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(SEED, seedFor(QUALITY, { resScale: 0.5 }));
const cdp = await page.context().newCDPSession(page);
await cdp.send('Performance.enable');
const heapCdp = async () => { const m = await cdp.send('Performance.getMetrics'); const g = (n) => (m.metrics.find((x) => x.name === n) || {}).value || 0; return Math.round(g('JSHeapUsedSize') / 1048576); };
let peak = 0;
const timer = setInterval(() => { const r = procTable(pid); if (r.renderer > peak) peak = r.renderer; }, 500);
const res = { html: path.basename(html), hd: HDON, quality: QUALITY, secs: SECS };
try {
    const t0 = Date.now();
    await page.goto(pathToFileURL(html).href + (HDON ? '?hd=1' : ''));
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    res.loadS = +((Date.now() - t0) / 1000).toFixed(1);
    res.title = { renderer: procTable(pid).renderer, heap: await heapCdp() };
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } if (g.floor) g.floor.tick = () => {}; });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    res.drive = await page.evaluate(async ([SECS, HDON]) => {
        const g = window.__NH, w = g.world, net = g.net, SPEED = 60;
        g.input.wantLock = false;
        const frames = (n) => new Promise((r) => { const f0 = g.stats.frames; const t = () => (g.stats.frames >= f0 + n ? r() : setTimeout(t, 4)); t(); });
        const car = g.ownCar; if (g.mode !== 'drive' && car) g.enterVehicle(car, true);
        await frames(10);
        // (software drawing runs at about a frame a second at High: at 60 m/s of game time three minutes cover about
        // 7 km, so the route starts in the Miami quarter, next to the new land)
        const OLD = [[-1860, 9190], [-1900, 12300]];
        const NEW = [[-1050, 15150], [-3000, 15250], [-5000, 15350], [-3000, 15250], [-1050, 15150], [-1900, 12300]];
        const way = HDON ? OLD.concat(NEW, [[-1860, 9190]]) : OLD.concat([[-1860, 9190], [-4300, 9800], [-1900, 12300], [-1860, 9190], [-4300, 9800], [-1900, 12300]]);
        const pts = [];
        for (let k = 1; k < way.length; k++) {
            const a = net.nearestNode(way[k - 1][0], way[k - 1][1]), b = net.nearestNode(way[k][0], way[k][1]);
            const p = net.route(a, b, 200000) || [];
            for (const id of p) pts.push([net.nodes[id].x, net.nodes[id].z]);
        }
        g.perf.reset();
        const v = g.vehicle, t0 = g.realTime;
        let seg = 1, along = 0, y = 2, maxZ = -1e9, chunksMax = 0, dist = 0;
        while (g.realTime - t0 < SECS && seg < pts.length) {
            const dt0 = g.realTime;
            await frames(1);
            let step = Math.min(0.25, g.realTime - dt0) * SPEED;
            dist += step;
            while (step > 0 && seg < pts.length) {
                const [x0, z0] = pts[seg - 1], [x1, z1] = pts[seg], L = Math.hypot(x1 - x0, z1 - z0);
                if (along + step < L) { along += step; step = 0; } else { step -= L - along; along = 0; seg++; }
            }
            if (seg >= pts.length) break;
            const [x0, z0] = pts[seg - 1], [x1, z1] = pts[seg], L = Math.hypot(x1 - x0, z1 - z0) || 1, t = along / L;
            const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, yaw = Math.atan2(x1 - x0, z1 - z0);
            y = w.groundAt(x, z, y + 1.5);
            v.place(x, y, z, yaw); v.vel.set(Math.sin(yaw) * SPEED, 0, Math.cos(yaw) * SPEED);
            if (z > maxZ) maxZ = z;
            const st = w.stream; if (st && (g.stats.frames & 31) === 0) { let n = 0; for (const r of st.chunks.values()) if (r.ch) n++; chunksMax = Math.max(chunksMax, n); }
        }
        const secs = g.realTime - t0;
        const s = g.perf.summary(), m = performance.memory, gm = g.gpuMem ? g.gpuMem.report() : null;
        const P = g.playerPos();
        return {
            secs: Math.round(secs), km: Math.round(dist / 100) / 10, maxZ: Math.round(maxZ), end: w.districtName(P.x, P.z), frames: s.frames,
            p50: +s.p50.toFixed(1), p95: +s.p95.toFixed(1),
            parts: s.parts.slice(0, 14).map((p) => [p.name, +p.avg.toFixed(2), +p.max.toFixed(1)]),
            heapUsed: m ? Math.round(m.usedJSHeapSize / 1048576) : -1, gpuLedger: gm ? Math.round(gm.total / 1048576) : -1,
            chunksMax, chunksEnd: w.stream ? [...w.stream.chunks.values()].filter((r) => r.ch).length : -1, streamMaxMs: w.stream ? +w.stream.stats.max.toFixed(1) : -1,
            traffic: g.traffic ? g.traffic.agents.length : -1, peds: g.peds ? g.peds.list.length : -1,
        };
    }, [SECS, HDON]);
    res.drive.heapCdp = await heapCdp();
    res.drive.renderer = procTable(pid).renderer;
    res.drive.peakRenderer = peak;
    try { const f = await footprint(browser); res.drive.footprint = f.processes.Renderer; res.drive.footGpu = f.processes['GPU Process']; } catch (e) { res.drive.footprint = -1; }
} catch (e) {
    res.error = String(e.message).split('\n')[0];
} finally { clearInterval(timer); await browser.close(); }
console.log(JSON.stringify(res, null, 1));
const j = arg('json'); if (j) fs.writeFileSync(j, JSON.stringify(res, null, 1));
if (errors.length) { console.log('[mem_hd] page errors:', errors.slice(0, 5)); process.exit(1); }
process.exit(res.error ? 1 : 0);
