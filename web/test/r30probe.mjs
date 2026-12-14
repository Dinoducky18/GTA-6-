// (round 30) quick start-up probe: loads a build, prints console errors and the state every 20 s until the title or 8 min
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const require = createRequire(import.meta.url);
const playwright = require('playwright');
const html = path.resolve(process.env.NH_HTML);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('CONSOLE', m.type(), m.text().slice(0, 300)); });
page.setDefaultNavigationTimeout(600000);
await page.goto(pathToFileURL(html).href + (process.env.NH_CITY ? `?city=${process.env.NH_CITY}` : ''));
const t0 = Date.now();
while (Date.now() - t0 < 480000) {
    const s = await page.evaluate(() => ({ st: window.__NH && window.__NH.state, started: !!window.__NH_started, fatal: (document.getElementById('fatal') && !document.getElementById('fatal').classList.contains('hidden')) ? document.getElementById('fatal').innerText.slice(0, 400) : null, load: (document.querySelector('#loading, .loading') || {}).innerText }));
    console.log(Math.round((Date.now() - t0) / 1000), JSON.stringify(s).slice(0, 400));
    if (s.st === 'title' || s.fatal) break;
    await page.waitForTimeout(20000);
}
await browser.close();
