// Memory of one edition after N seconds of driving (default 120 s), at a given quality.
//
//   NH_HTML=web/dist/SBS-SandboxSimulator-Mini.html node web/test/mem_edition.mjs [--secs 120] [--quality low] [--json out.json]
//
// Reports, at the title screen and after the drive:
//   - the JS heap (performance.memory and CDP Performance.getMetrics JSHeapUsedSize),
//   - the resident memory (Linux /proc VmRSS) of the renderer process (the game tab itself),
//     of the GPU process (here SwiftShader, the software renderer, which a real graphics chip would
//     not need) and of the whole browser (every process),
//   - the graphics-memory ledger of the game (render/gpumem.js),
//   - Chrome's own private footprint per process (memory-infra: what its Task Manager shows) and the renderer's allocators.
// Exit code 1 on a page error.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AUTOPILOT, SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : d; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-Mini.html'));
if (!fs.existsSync(html)) { console.error(`${html} is missing`); process.exit(2); }
const SECS = Number(arg('secs', 120));
const QUALITY = arg('quality', 'low');

export function procTable(rootPid) {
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
export async function footprint(browser) {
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
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(SEED, seedFor(QUALITY, { resScale: 0.6 }));
// (NH_NOAUDIO=1: the page without Web Audio, to see what the sound costs)
if (process.env.NH_NOAUDIO) await page.addInitScript(() => { try { delete window.AudioContext; delete window.webkitAudioContext; window.AudioContext = undefined; } catch (e) { /* as it is */ } });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Performance.enable');
const heapCdp = async () => { const m = await cdp.send('Performance.getMetrics'); const g = (n) => (m.metrics.find((x) => x.name === n) || {}).value || 0; return { used: Math.round(g('JSHeapUsedSize') / 1048576), total: Math.round(g('JSHeapTotalSize') / 1048576) }; };
let peak = { total: 0, renderer: 0 };
const timer = setInterval(() => { const r = procTable(pid); if (r.total > peak.total) peak.total = r.total; if (r.renderer > peak.renderer) peak.renderer = r.renderer; }, 500);
const res = { html: path.basename(html), quality: QUALITY, secs: SECS };
try {
    const t0 = Date.now();
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    res.loadS = +((Date.now() - t0) / 1000).toFixed(1);
    res.title = { proc: procTable(pid), heap: await heapCdp() };
    await page.evaluate(AUTOPILOT);
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    await page.evaluate(() => { const g = window.__NH, A = window.__A; A.auto = true; A.speed = 18; if (g.tuner) g.tuner.floorOn = false; });
    const tEnd = Date.now() + SECS * 1000;
    while (Date.now() < tEnd) {
        await page.waitForTimeout(10000);
        // keep driving: back on a road if the car got stuck
        await page.evaluate(() => { const g = window.__NH, A = window.__A; if (g.mode !== 'drive' || (g.vehicle && Math.abs(g.vehicle.speed) < 1)) { const p = g.playerPos(); A.driveAt(p.x + 60, p.z + 60); } });
    }
    res.drive = await page.evaluate(() => {
        const g = window.__NH, m = performance.memory, gm = g.gpuMem ? g.gpuMem.report() : null, p = g.playerPos();
        return { edition: window.__NH_EDITION, quality: g.quality.name, heapUsed: m ? Math.round(m.usedJSHeapSize / 1048576) : -1, heapTotal: m ? Math.round(m.totalJSHeapSize / 1048576) : -1, gpuLedger: gm ? Math.round(gm.total / 1048576) : -1, traffic: g.traffic ? g.traffic.agents.length : -1, peds: g.peds && g.peds.list ? g.peds.list.length : -1, at: [Math.round(p.x), Math.round(p.z)], frames: g.stats.frames };
    });
    res.drive.heapCdp = await heapCdp();
    res.drive.proc = procTable(pid);
    res.peak = peak;
    try { res.drive.footprint = await footprint(browser); } catch (e) { res.drive.footprint = { error: String(e.message) }; }
} catch (e) {
    res.error = String(e.message).split('\n')[0];
} finally { clearInterval(timer); await browser.close(); }
console.log(JSON.stringify(res, null, 1));
const j = arg('json'); if (j) fs.writeFileSync(j, JSON.stringify(res, null, 1));
if (errors.length) { console.log('[mem] page errors:', errors.slice(0, 5)); process.exit(1); }
if (res.error) process.exit(1);
const fp = res.drive.footprint && res.drive.footprint.processes ? res.drive.footprint.processes : {};
console.log(`[mem] Chrome's private footprint: renderer (tab) ${fp.Renderer} MB, GPU process ${fp['GPU Process']} MB, browser ${fp.Browser} MB`);
console.log(`[mem] ${res.html} at ${QUALITY}: renderer (tab) ${res.drive.proc.renderer} MB, GPU process ${res.drive.proc.gpu} MB, whole browser ${res.drive.proc.total} MB (peak ${peak.total}); JS heap ${res.drive.heapCdp.used} MB`);
