// Boot: the page opens from file://, reaches the title screen, with no page error and no start-up error screen.
//
//   NH_HTML=web/dist/SBS-SandboxSimulator-Mini.html node web/test/boot.mjs
//
// Prints the edition, the time to the title screen and the settings it started with. Exit code 1 on a failure.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
if (!fs.existsSync(html)) { console.error(`${html} is missing`); process.exit(2); }
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
let code = 0;
try {
    const t0 = Date.now();
    await page.goto(process.env.NH_URL || pathToFileURL(html).href);      // (round 26: NH_URL, the HD edition served over http: web/test/r26pack_perf.mjs --test boot)
    await page.waitForFunction(() => (window.__NH_started && window.__NH && window.__NH.state === 'title') || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 900000, polling: 250 });
    const r = await page.evaluate(() => ({ fatal: document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText.slice(0, 300), ed: window.__NH_EDITION, state: window.__NH && window.__NH.state, q: window.__NH && window.__NH.settings.quality }));
    console.log(`[boot] ${path.basename(html)}: edition ${r.ed}, state ${r.state}, quality ${r.q}, title screen in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    if (r.fatal) { console.log(`[boot] start-up error screen: ${r.fatal}`); code = 1; }
    if (r.state !== 'title') code = 1;
} catch (e) { console.log(`[boot] ${String(e.message).split('\n')[0]}`); code = 1; }
await browser.close();
if (errors.length) { console.log(`[boot] page errors: ${errors.slice(0, 3).join(' | ')}`); code = 1; }
console.log(code ? '[boot] FAILED' : '[boot] passed');
process.exit(code);
