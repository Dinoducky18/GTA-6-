// Round 28 (perf): what runs under one function of the game during a drive (V8 sampling profiler), by own time and
// total time within that function's calls only. The drive: the player's car follows a long route out of the city, every
// frame 1/60 s of game time (web/test/lib/drive.mjs), the picture drawn every 6th frame.
//   NH_HTML=<file> timeout 1200 node web/test/r28subprof.mjs --root softbodyFrame [--quality high] [--secs 40] [--top 30]
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';
import { DRIVE } from './lib/drive.mjs';
const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const roots = arg('root', 'softbodyFrame').split(','), quality = arg('quality', 'high'), secs = +arg('secs', 40), top = +arg('top', 30);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    page.on('pageerror', (e) => { console.error('[subprof] page error', e.message); code = 1; });
    await page.addInitScript(SEED, seedFor(quality, { resScale: 0.4, weather: 'clear' }));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => window.__NH.startGame(false));
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    await page.evaluate(DRIVE);
    await page.evaluate(() => { const g = window.__NH, D = window.__D; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } D.car(); D.fixedStep(60); D.record(6); D.follow(D.routeFar(9000)); });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start');
    await page.waitForTimeout(secs * 1000);
    const { profile } = await cdp.send('Profiler.stop');
    const byId = new Map(profile.nodes.map((n) => [n.id, n]));
    const parent = new Map(); for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
    const nm = (n) => `${n.callFrame.functionName || '(anon)'}:${n.callFrame.lineNumber + 1}`;
    const dt = new Map(); for (let i = 0; i < profile.samples.length; i++) dt.set(profile.samples[i], (dt.get(profile.samples[i]) || 0) + (profile.timeDeltas[i] || 0));
    for (const root of roots) {
        const self = new Map(), incl = new Map(); let rootT = 0;
        for (const [id, d] of dt) {
            const chain = []; let c = id; while (c !== undefined) { chain.push(byId.get(c)); c = parent.get(c); }
            const ri = chain.findIndex((n) => n.callFrame.functionName === root);
            if (ri < 0) continue;
            rootT += d;
            const k = nm(chain[0]); self.set(k, (self.get(k) || 0) + d);
            const seen = new Set(); for (let i = 0; i <= ri; i++) { const kk = nm(chain[i]); if (seen.has(kk)) continue; seen.add(kk); incl.set(kk, (incl.get(kk) || 0) + d); }
        }
        const fmt = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, top).map(([k, v]) => `${(v / 1000).toFixed(0).padStart(7)} ms  ${k}`).join('\n');
        console.log(`== ${root}: ${(rootT / 1000).toFixed(0)} ms in ${secs} s\n-- total --\n${fmt(incl)}\n-- self --\n${fmt(self)}`);
    }
} catch (e) { console.error('[subprof] failed', e && e.stack || e); code = 1; }
await browser.close();
process.exit(code);
