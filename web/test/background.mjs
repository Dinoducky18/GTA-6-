// Round 20 (drive): the game in the background. Measures the processor time and the memory of the browser's
// processes (from the system: every Chromium process of this run) and the page's own figures, in five phases:
//   play         a game running, the car driving itself, the window in use
//   hidden       the page hidden (another tab, minimised): the first 10 s
//   released     still hidden, 25 s later (the game lets go of what it can rebuild after 20 s)
//   unfocused    on screen, another window in use
//   back         in use again, the game resumed
// A headless browser has no real window to hide: the page is told it is hidden the way a browser tells it
// (document.hidden, visibilitychange, blur), and goes on being offered frames at the screen's rate, which is what
// the desktop app did before this round. So "frames made while hidden" is the game's own doing.
//
//   NH_HTML=<file> timeout 1200 node web/test/background.mjs [--quality medium] [--out name.json] [--measure-only]
//
// Exit code 1 (unless --measure-only: a build from before the round) when: a frame is made while hidden, the game is
// not paused there, its sound thread still runs, more than 6 frames a second are made while unfocused, or the game
// does not come back to play.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AUTOPILOT, SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const flag = (name) => process.argv.includes(`--${name}`);
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const quality = arg('quality', 'medium');
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
let code = 0;
const out = { html: path.basename(html), quality, phases: {} };
// every Chromium process: processor seconds used so far and resident memory (MB), by kind
const procs = () => {
    const rows = execSync('ps -eo pid,rss,cputimes,args --no-headers', { encoding: 'utf8' }).split('\n').filter((l) => /chrom|headless_shell/i.test(l) && !/ps -eo/.test(l));
    const sum = { cpu: 0, mb: 0, rendererCpu: 0, rendererMb: 0, gpuCpu: 0, gpuMb: 0, n: 0 };
    for (const l of rows) {
        const m = l.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/); if (!m) continue;
        const mb = +m[2] / 1024, cpu = +m[3], a = m[4];
        sum.n++; sum.cpu += cpu; sum.mb += mb;
        if (/--type=renderer/.test(a)) { sum.rendererCpu += cpu; sum.rendererMb += mb; }
        if (/--type=gpu-process/.test(a)) { sum.gpuCpu += cpu; sum.gpuMb += mb; }
    }
    return sum;
};
try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    page.on('pageerror', (e) => { console.error('[background] page error', e.message); code = 1; });
    await page.addInitScript(() => { window.__NH_BG = true; });
    await page.addInitScript(SEED, seedFor(quality, { resScale: 0.5, weather: 'clear' }));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(AUTOPILOT);
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');
    const metrics = async () => { const m = {}; for (const x of (await cdp.send('Performance.getMetrics')).metrics) m[x.name] = x.value; return m; };
    await page.evaluate(() => {
        const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; }
        if (g.audio) { g.audio.resume(); g.audio.setMuted(false); }
        // what a browser tells a page whose window goes away, and comes back
        window.__vis = (hidden, focused) => {
            Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
            Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
            document.hasFocus = () => focused;
            document.dispatchEvent(new Event('visibilitychange'));
            window.dispatchEvent(new Event(focused ? 'focus' : 'blur'));
        };
    });
    // one phase: `secs` seconds of it, measured
    const phase = async (name, secs, settle = 0) => {
        if (settle) await page.waitForTimeout(settle * 1000);
        const a = procs(), ma = await metrics(), t0 = Date.now();
        const f0 = await page.evaluate(() => window.__NH.stats.frames);
        await page.waitForTimeout(secs * 1000);
        const b = procs(), mb = await metrics(), dt = (Date.now() - t0) / 1000;
        const p = await page.evaluate(() => {
            const g = window.__NH, i = g.renderer.info;
            if (window.gc) window.gc();
            return { frames: g.stats.frames, state: g.state, bg: g.bg ? g.bg.report() : null, audio: g.audio && g.audio.ctx ? g.audio.ctx.state : null, heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576), geometries: i.memory.geometries, textures: i.memory.textures, chunks: g.world.stream ? g.world.stream.chunks.size : 0, release: g.lastRelease || null, threads: g.threads ? g.threads.report() : null };
        });
        let heap = null; try { const h = await cdp.send('Runtime.getHeapUsage'); heap = { objectsMB: Math.round(h.usedSize / 1048576), totalMB: Math.round(h.totalSize / 1048576), buffersMB: h.backingStorageSize !== undefined ? Math.round(h.backingStorageSize / 1048576) : null, embedderMB: h.embedderHeapUsedSize !== undefined ? Math.round(h.embedderHeapUsedSize / 1048576) : null }; } catch (e) { /* older protocol */ }
        const r = {
            seconds: +dt.toFixed(1), frames: p.frames - f0, fps: +((p.frames - f0) / dt).toFixed(1),
            cpuAll: +((b.cpu - a.cpu) / dt * 100).toFixed(0), cpuRenderer: +((b.rendererCpu - a.rendererCpu) / dt * 100).toFixed(0), cpuGpu: +((b.gpuCpu - a.gpuCpu) / dt * 100).toFixed(0),
            mainThreadPct: +((mb.TaskDuration - ma.TaskDuration) / dt * 100).toFixed(0), scriptPct: +((mb.ScriptDuration - ma.ScriptDuration) / dt * 100).toFixed(0),
            ramAllMB: Math.round(b.mb), ramRendererMB: Math.round(b.rendererMb), ramGpuMB: Math.round(b.gpuMb), heapMB: p.heapMB, heap,
            state: p.state, bg: p.bg, audio: p.audio, geometries: p.geometries, textures: p.textures, chunks: p.chunks, release: p.release,
        };
        out.phases[name] = r;
        console.log(`[background] ${name.padEnd(10)} ${String(r.frames).padStart(5)} frames (${r.fps}/s); processor: all ${r.cpuAll} %, page ${r.cpuRenderer} % (main thread ${r.mainThreadPct} %), graphics ${r.cpuGpu} %; memory: all ${r.ramAllMB} MB, page ${r.ramRendererMB} MB, heap ${r.heapMB} MB${heap ? ` (objects ${heap.objectsMB} MB)` : ''}; game ${r.state}, sound ${r.audio}, ${r.geometries} geometries, ${r.chunks} chunks${r.bg ? `, window ${r.bg.state}` : ''}${r.release ? `, released ${JSON.stringify(r.release)}` : ''}`);
        return r;
    };
    const play = await phase('play', 15, 15);
    await page.evaluate(() => window.__vis(true, false));
    const hidden = await phase('hidden', 10, 1);
    const released = await phase('released', 8, 14);
    await page.evaluate(() => window.__vis(false, false));
    const unfocused = await phase('unfocused', 8, 1);
    await page.evaluate(() => { window.__vis(false, true); const g = window.__NH; if (g.state === 'paused') g.resume(); });
    const back = await phase('back', 10, 6);
    if (!flag('measure-only')) {
        const fail = (m) => { console.error(`[background] FAIL: ${m}`); code = 1; };
        if (hidden.frames > 1 || released.frames > 0) fail(`frames made while hidden: ${hidden.frames} then ${released.frames}`);
        if (hidden.state !== 'paused') fail(`hidden: the game is ${hidden.state}, not paused`);
        if (hidden.audio === 'running') fail('hidden: the sound thread is still running');
        if (!(released.release && released.release.chunks >= 0) || !(released.bg && released.bg.released >= 1)) fail('hidden for 25 s: nothing was released');
        if (released.geometries >= play.geometries) fail(`released: ${released.geometries} geometries, ${play.geometries} in play`);
        if (unfocused.fps > 6) fail(`unfocused: ${unfocused.fps} frames a second`);
        if (back.state !== 'playing' || back.fps < Math.min(2, play.fps * 0.4)) fail(`back: the game is ${back.state} at ${back.fps} frames a second (${play.fps} in play)`);
        // (the first seconds after hiding still show the background threads finishing what they had begun; judged once it has settled)
        if (released.cpuAll > play.cpuAll * 0.2 + 3) fail(`hidden: the processor's use is still ${released.cpuAll} % after 25 s (${play.cpuAll} % in play)`);
    }
} catch (e) { console.error('[background] failed', e.message); code = 1; }
finally { await browser.close(); }
fs.writeFileSync(path.join(here, arg('out', 'background.json')), JSON.stringify(out, null, 1));
console.log(code ? '[background] FAILED' : '[background] passed');
process.exit(code);
