// Round 28 (perf): a before/after picture of an edition: the player's car on the road at the start, by day (13:00), and
// the same at night (22:00), the Mini frame guard held at its top step so both builds draw the full picture. No pass or fail.
//   NH_HTML=<file> timeout 900 node web/test/r28shots.mjs --tag before|after --name mini [--quality high] [--out web/test/shots/r28perf]
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED } from './lib/frames.mjs';
import { DRIVE } from './lib/drive.mjs';
const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-Mini.html'));
const tag = arg('tag', 'after'), name = arg('name', path.basename(html, '.html')), quality = arg('quality', ''), outDir = path.resolve(arg('out', path.join(here, 'shots', 'r28perf')));
fs.mkdirSync(outDir, { recursive: true });
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 2 });
    page.on('pageerror', (e) => { console.error('[r28shots] page error', e.message); code = 1; });
    await page.addInitScript(SEED, quality ? { quality, manual: { quality: true }, autoRes: false, resScale: 1 } : {});
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => { const g = window.__NH; if (g.miniGuard) { g.settings.mini26Start = 1; g.miniGuard.hold(); setInterval(() => { const F = g.tuner && g.tuner.floor; if (F && F.mode !== 'off') g.miniGuard.hold(); }, 250); } g.startGame(false); });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    await page.evaluate(DRIVE);
    await page.evaluate(() => { window.__D.car(); });
    for (const [label, hour] of [['day', 13], ['night', 22]]) {
        await page.evaluate((h) => { window.__NH.hour = h; }, hour);
        await page.waitForTimeout(8000);
        const f = path.join(outDir, `${name}-${label}-${tag}.jpg`);
        await page.screenshot({ path: f, type: 'jpeg', quality: 88 });
        console.log(`[r28shots] ${f}`);
    }
} catch (e) { console.error('[r28shots] failed', e && e.stack || e); code = 1; }
await browser.close();
process.exit(code);
