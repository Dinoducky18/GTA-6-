// Saved progress survives reloads: play, save from the pause menu, reload several times;
// every reload must offer Continue and must not detect the device again.
//
//   node web/test/reload.mjs [rounds=2] [reloads per round=3]
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html node web/test/reload.mjs
//
// No start-up script touches localStorage or sessionStorage here, and none should in any
// test that reloads: Chromium now and then shows a file:// page an empty store if storage
// is touched in the first moments after a reload (the data is there again on the next
// one). The game waits for storageReady() (src/core/settings.js) for the same reason.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator.html');
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs first`); process.exit(2); }
const rounds = +process.argv[2] || 2, reloads = +process.argv[3] || 3;

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const title = (page) => page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 400000 });
const problems = [];
try {
    for (let i = 0; i < rounds; i++) {
        const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
        page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
        await page.goto(pathToFileURL(html).href);
        await title(page);
        await page.click('#btn-play', { force: true, timeout: 120000 });
        await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
        const money = await page.evaluate(() => { const g = window.__NH; g.money = 12345 + g.stats.frames % 7; return g.money; });
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => window.__NH.state === 'paused', null, { timeout: 60000 });
        await page.click('#pausemenu button[data-act="save"]', { force: true, timeout: 60000 });
        await page.waitForFunction(() => /saved/i.test(document.getElementById('pausenote').textContent), null, { timeout: 60000 });
        let line = '';
        for (let k = 0; k < reloads; k++) {
            await page.reload({ timeout: 240000 });
            await title(page);
            const r = await page.evaluate(() => {
                let save = -1;
                try { save = (localStorage.getItem('sbs.save.v1') || '').length; } catch (e) { /* storage blocked */ }
                return { cont: !document.getElementById('btn-continue').classList.contains('hidden'), save, note: document.getElementById('titlenote').textContent };
            });
            line += `${r.cont ? 'Continue' : 'NO CONTINUE'} (${r.save} characters) `;
            if (!r.cont) problems.push(`round ${i + 1}, reload ${k + 1}: no Continue button (save of ${r.save} characters)`);
            if (r.note) problems.push(`round ${i + 1}, reload ${k + 1}: the device was detected again ("${r.note.slice(0, 60)}")`);
        }
        await page.click('#btn-continue', { force: true, timeout: 60000 }).catch(() => {});
        await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 }).catch(() => problems.push(`round ${i + 1}: Continue did not start the game`));
        const back = await page.evaluate(() => window.__NH.money);
        if (back !== money) problems.push(`round ${i + 1}: saved money ${money} came back as ${back}`);
        console.log(`[reload] round ${i + 1}: ${line}-> continued with $${back}`);
        await page.close();
    }
} catch (e) {
    problems.push(`the test itself failed: ${e.message.split('\n')[0]}`);
} finally {
    await browser.close();
}
if (problems.length) {
    console.log('[reload] FAILED');
    for (const p of problems) console.log('  - ' + p);
    process.exit(1);
}
console.log('[reload] passed');
