// Round 28 (perf): where the first start's time goes, from opening the page to the title screen (V8's sampling profiler).
// Prints the time to the title, then the functions with the most time of their own and the most time in total
// (self plus what they called), and the game's own start-up marks when it keeps them.
//
//   NH_HTML=<file> timeout 600 node web/test/r28bootprof.mjs [--top 40] [--noprof]
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-Mini.html'));
const top = +arg('top', 40), prof = !process.argv.includes('--noprof');
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    page.on('pageerror', (e) => { console.error('[bootprof] page error', e.message); code = 1; });
    const cdp = await page.context().newCDPSession(page);
    if (prof) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); await cdp.send('Profiler.start'); }
    const t0 = Date.now();
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 100 });
    const secs = (Date.now() - t0) / 1000;
    console.log(`[bootprof] ${path.basename(html)}: title in ${secs.toFixed(1)} s${prof ? ' (profiler on: slower than a plain start)' : ''}`);
    const marks = await page.evaluate(() => performance.getEntriesByType('mark').map((m) => [m.name, Math.round(m.startTime)]).concat(performance.getEntriesByType('measure').map((m) => [m.name, Math.round(m.duration), 'dur'])));
    if (marks.length) console.log('marks', JSON.stringify(marks.slice(0, 80)));
    if (prof) {
        const { profile } = await cdp.send('Profiler.stop');
        const byId = new Map(profile.nodes.map((n) => [n.id, n]));
        const parent = new Map(); for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
        const dt = new Map(); const ts = profile.timeDeltas; let total = 0;
        for (let i = 0; i < profile.samples.length; i++) { const d = ts[i] || 0; total += d; dt.set(profile.samples[i], (dt.get(profile.samples[i]) || 0) + d); }
        const key = (n) => `${n.callFrame.functionName || '(anon)'}:${n.callFrame.lineNumber + 1}:${n.callFrame.columnNumber + 1}`;
        const self = new Map(), incl = new Map();
        for (const [id, d] of dt) {
            const n = byId.get(id); self.set(key(n), (self.get(key(n)) || 0) + d);
            const seen = new Set(); let c = id;
            while (c !== undefined) { const k = key(byId.get(c)); if (!seen.has(k)) { seen.add(k); incl.set(k, (incl.get(k) || 0) + d); } c = parent.get(c); }
        }
        const fmt = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, top).map(([k, v]) => `${(v / 1000).toFixed(0).padStart(6)} ms  ${k}`).join('\n');
        console.log(`profiled ${(total / 1e6).toFixed(1)} s\n-- self --\n${fmt(self)}\n-- total --\n${fmt(incl)}`);
    }
} catch (e) { console.error('[bootprof] failed', e && e.stack || e); code = 1; }
await browser.close();
process.exit(code);
