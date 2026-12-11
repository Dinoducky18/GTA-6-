// What makes garbage during play: V8's sampling allocation profiler (collected objects
// included), by the function that allocated.
//
//   node web/test/allocprof.mjs [--quality high] [--secs 30] [--after 10] [--html <file>] [--setup "<js>"]
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AUTOPILOT, SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(arg('html', process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html')));
const quality = arg('quality', 'high'), secs = Number(arg('secs', 30)), after = Number(arg('after', 10));
const setup = arg('setup', '') ? new Function(arg('setup', '')) : null;
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    page.on('pageerror', (e) => { console.error('[allocprof] page error', e.message); code = 1; });
    await page.addInitScript(SEED, seedFor(quality));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(AUTOPILOT);
    await page.evaluate((d) => { window.__NH.noDraw = !d; }, arg('draw', '0') === '1');
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: 120000 }); await page.evaluate(() => document.getElementById('btn-play').click());      // (round 28: a small window cuts the title screen)
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    if (setup) await page.evaluate(setup);
    await page.waitForTimeout(after * 1000);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('HeapProfiler.enable');
    const f0 = await page.evaluate(() => window.__NH.stats.frames);
    await cdp.send('HeapProfiler.startSampling', { samplingInterval: 4096, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    await page.waitForTimeout(secs * 1000);
    const { profile } = await cdp.send('HeapProfiler.stopSampling');
    const frames = (await page.evaluate(() => window.__NH.stats.frames)) - f0;
    const by = new Map();
    let total = 0;
    const walk = (n, chain) => {
        const name = `${n.callFrame.functionName || '(anonymous)'}:${n.callFrame.lineNumber}`;
        const c = [name, ...chain].slice(0, 4);
        if (n.selfSize) { const k = c.join(' < '); by.set(k, (by.get(k) || 0) + n.selfSize); total += n.selfSize; }
        for (const ch of n.children || []) walk(ch, c);
    };
    walk(profile.head, []);
    console.log(`[allocprof] ${path.basename(html)}, ${quality}: ${frames} frames, ${(total / frames / 1024).toFixed(0)} KB allocated a frame; by the function that allocated (KB a frame):`);
    for (const [k, v] of [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, Number(arg('top', 40)))) console.log(`  ${(v / frames / 1024).toFixed(1)}  ${k}`);
} catch (e) { console.error('[allocprof] failed:', e.stack || e.message); code = 1; } finally { await browser.close(); }
process.exit(code);
