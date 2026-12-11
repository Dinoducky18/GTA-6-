// Where the main thread's time goes during play, by function (V8's sampling profiler).
//
//   node web/test/cpuprof.mjs [--quality low] [--secs 20] [--after 0] [--draw 0] [--html <file>]
//
// Prints the share of the samples inside the game's frame and outside it (timers, worker
// messages, the browser's own work), and the functions with the most time of their own.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AUTOPILOT, SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(arg('html', process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html')));
const quality = arg('quality', 'low'), secs = Number(arg('secs', 20)), after = Number(arg('after', 0)), draw = arg('draw', '0') === '1';
const setup = arg('setup', '') ? new Function(arg('setup', '')) : null;
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    page.on('pageerror', (e) => { console.error('[cpuprof] page error', e.message); code = 1; });
    await page.addInitScript(SEED, seedFor(quality));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(AUTOPILOT);
    await page.evaluate((d) => { window.__NH.noDraw = !d; }, draw);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: 120000 }); await page.evaluate(() => document.getElementById('btn-play').click());      // (round 28: a small window cuts the title screen)
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    await page.evaluate(() => { if (document.pointerLockElement) { window.__NH.input.releasing = true; document.exitPointerLock(); } });
    if (setup) await page.evaluate(setup);
    if (after) await page.waitForTimeout(after * 1000);
    const f0 = await page.evaluate(() => window.__NH.stats.frames);
    await cdp.send('Profiler.start');
    await page.waitForTimeout(secs * 1000);
    const { profile } = await cdp.send('Profiler.stop');
    const f1 = await page.evaluate(() => window.__NH.stats.frames);
    const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
    const parent = new Map();
    for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
    const self = new Map(), total = profile.samples.length;
    const dts = profile.timeDeltas;
    let inFrame = 0, idle = 0, gcT = 0, all = 0;
    const outside = new Map();
    const top = new Map();           // by the function just under frame()
    for (let i = 0; i < profile.samples.length; i++) {
        const id = profile.samples[i], dt = (dts[i] || 0) / 1000;
        const n = nodes.get(id), f = n.callFrame;
        all += dt;
        if (f.functionName === '(idle)') { idle += dt; continue; }
        if (f.functionName === '(program)') { outside.set('(program: the browser itself)', (outside.get('(program: the browser itself)') || 0) + dt); continue; }
        const key = `${f.functionName || '(anonymous)'}:${f.lineNumber}`;
        self.set(key, (self.get(key) || 0) + dt);
        // is frame() on the stack? and the root-most function
        let p = id, isFrame = false, root = n, under = null, prevNode = null;
        while (p !== undefined) { const m = nodes.get(p); if (m.callFrame.functionName === 'frame' && !isFrame) { isFrame = true; under = prevNode; } if (m.callFrame.functionName !== '(root)') root = m; prevNode = m; p = parent.get(p); }
        if (f.functionName === '(garbage collector)') gcT += dt;
        if (isFrame) { inFrame += dt; }
        else { const k = `${root.callFrame.functionName || '(anonymous)'}:${root.callFrame.lineNumber} > ${key}`; outside.set(k, (outside.get(k) || 0) + dt); }
        void under; void top;
    }
    const busy = all - idle;
    console.log(`[cpuprof] ${quality}, ${secs} s, ${f1 - f0} frames, ${total} samples: busy ${(busy / all * 100).toFixed(1)} % of the time (${(busy / (f1 - f0)).toFixed(2)} ms a frame), inside frame() ${(inFrame / (f1 - f0)).toFixed(2)} ms a frame, outside ${((busy - inFrame) / (f1 - f0)).toFixed(2)} ms a frame, collector ${(gcT / (f1 - f0)).toFixed(2)} ms a frame`);
    console.log('[cpuprof] outside frame(), by entry point > function (ms a frame):');
    for (const [k, v] of [...outside.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`  ${(v / (f1 - f0)).toFixed(3)}  ${k}`);
    console.log('[cpuprof] functions by their own time (ms a frame):');
    for (const [k, v] of [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, Number(arg('top', 45)))) console.log(`  ${(v / (f1 - f0)).toFixed(3)}  ${k}`);
    // the long stretches: samples back to back without an idle one between them, over `long` ms
    const longMs = Number(arg('long', 6));
    const inLong = new Map();
    let run = [], runT = 0, longs = 0, longT = 0;
    const worst = [];
    const flush = () => {
        if (runT > longMs) {
            longs++; longT += runT;
            // this stretch by itself: the functions with the most time of their own, with the way to them
            const own = new Map();
            for (const [id, dt] of run) {
                const chain = [];
                let p = id;
                while (p !== undefined && chain.length < 7) { const m = nodes.get(p); if (m.callFrame.functionName !== '(root)') chain.push(m.callFrame.functionName || '(anonymous)'); p = parent.get(p); }
                const k = chain.join(' < ');
                own.set(k, (own.get(k) || 0) + dt);
            }
            worst.push({ ms: runT, top: [...own.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4) });
            for (const [id, dt] of run) {
                const n = nodes.get(id), f = n.callFrame;
                // the function, and the first named caller above it inside the game's own code
                let p = parent.get(id), via = '';
                for (let k = 0; k < 3 && p !== undefined; k++) { const m = nodes.get(p); via += ' < ' + (m.callFrame.functionName || '(anonymous)'); p = parent.get(p); }
                const key = `${f.functionName || '(anonymous)'}:${f.lineNumber}${via}`;
                inLong.set(key, (inLong.get(key) || 0) + dt);
            }
        }
        run = []; runT = 0;
    };
    for (let i = 0; i < profile.samples.length; i++) {
        const id = profile.samples[i], dt = (dts[i] || 0) / 1000, name = nodes.get(id).callFrame.functionName;
        if (name === '(idle)') flush(); else { run.push([id, dt]); runT += dt; }
    }
    flush();
    console.log(`[cpuprof] stretches of work over ${longMs} ms: ${longs} (${(longs / secs * 60).toFixed(0)} a minute), ${longT.toFixed(0)} ms in all; the functions in them by their own time (ms in all):`);
    for (const [k, v] of [...inLong.entries()].sort((a, b) => b[1] - a[1]).slice(0, Number(arg('top', 45)))) console.log(`  ${v.toFixed(1)}  ${k}`);
    console.log(`[cpuprof] the longest stretches, each with its heaviest functions:`);
    for (const w of worst.sort((a, b) => b.ms - a.ms).slice(0, Number(arg('worst', 22)))) console.log(`  ${w.ms.toFixed(1)} ms: ${w.top.map(([k, v]) => `${v.toFixed(1)} ${k}`).join(' | ')}`);
    if (arg('out', '')) fs.writeFileSync(arg('out', ''), JSON.stringify(profile));
} catch (e) { console.error('[cpuprof] failed:', e.stack || e.message); code = 1; } finally { await browser.close(); }
process.exit(code);
