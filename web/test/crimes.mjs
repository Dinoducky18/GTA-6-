// The crimes and the four characters, tested on their own (the same checks run at the end
// of web/test/smoke.mjs).
//
//   node web/test/crimes.mjs                                   (after node web/build.mjs)
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html node web/test/crimes.mjs
//   NH_NOSHOTS=1 ...                                           (no screenshots: quicker)
//   NH_SMALL=1 NH_NOSHOTS=1 ...                                (a 480x270 window and nothing drawn:
//                                                               about a minute, even on a busy machine)
//   NH_NODRAW=1 NH_ONLY_SHOTS='graffiti|char_' ...             (drawn only while a screenshot is
//                                                               taken, and only the screenshots named)
//
// Screenshots go to web/test/shots/ (crime_*.png, char_*.png). Fails on any console
// error, page error, network request, or failed check.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { crimeChecks } from './lib/crime_checks.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator.html');
const shots = process.env.NH_SHOTS ? path.resolve(process.env.NH_SHOTS) : path.join(here, 'shots');
fs.mkdirSync(shots, { recursive: true });
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs first`); process.exit(2); }

const problems = [];
const log = (...a) => console.log('[crimes]', ...a);
const check = (ok, what) => { if (!ok) problems.push(what); };
const deadline = setTimeout(() => { console.error('[crimes] timed out'); process.exit(3); }, 40 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
try {
    const small = !!process.env.NH_SMALL;
    const page = await browser.newPage({ viewport: small ? { width: 480, height: 270 } : { width: 960, height: 540 } });
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('request', (r) => { if (!/^(file|data|blob):/i.test(r.url())) problems.push(`network request: ${r.url()}`); });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 240000 });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal}`);
    // (the first start measures the device: wait for it, so that it does not change the quality under the test)
    await page.waitForFunction(() => { const d = window.__NH.settings.device; return d && d.ms > 0 && !window.__NH.tuner.bench; }, null, { timeout: 120000 }).catch(() => {});
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: 180000 }); await page.evaluate(() => document.getElementById('btn-play').click());      // (round 28: a small window cuts the title screen)
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 180000 });
    // (small and without screenshots: the game's own code only, nothing drawn)
    if (small) await page.evaluate(() => { const g = window.__NH; g.settings.autoRes = false; g.settings.resScale = 0.4; g.resScale = 0.4; g.pendingResize = true; });
    if (process.env.NH_NODRAW || (small && process.env.NH_NOSHOTS)) await page.evaluate(() => { window.__NH.noDraw = true; });
    const frames = () => page.evaluate(() => window.__NH.stats.frames);
    const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 180000 }); };
    const shot = async (name) => { await page.screenshot({ path: path.join(shots, `${name}.png`), timeout: 180000 }); log(`shot ${name}.png`); };
    await waitFrames(2);
    await crimeChecks({ page, check, log, shot, waitFrames, shots: !process.env.NH_NOSHOTS, only: process.env.NH_ONLY_SHOTS ? new RegExp(process.env.NH_ONLY_SHOTS) : null });
} catch (e) {
    problems.push(`test step failed: ${e.message}`);
} finally {
    await browser.close();
    clearTimeout(deadline);
}
if (problems.length) {
    console.error('[crimes] FAILED');
    for (const p of problems) console.error('  - ' + p);
    process.exit(1);
}
log('passed');
process.exit(0);
