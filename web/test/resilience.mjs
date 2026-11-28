// A frame that throws does not end the game, and a graphics reset does not need a reload.
//   1. one frame throws: the game carries on (a small message, the error written down, no error screen);
//   2. errors that keep coming (more than ten in five seconds) stop the game with the cause on the screen;
//   3. the graphics context is lost and given back (WEBGL_lose_context): no error screen, the loop starts again,
//      frames are drawn again; and a context that is NOT given back shows the reload message after six seconds.
//
//   node web/build.mjs --lite && node web/test/resilience.mjs

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
const log = (...a) => console.log('[resilience]', ...a);
const problems = [];
const check = (ok, what) => { if (!ok) { problems.push(what); log('FAIL', what); } else log('ok  ', what); };
const deadline = setTimeout(() => { console.error('[resilience] timed out'); process.exit(3); }, 40 * 60 * 1000);

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
const start = async () => {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    return page;
};
const fatalShown = (page) => page.evaluate(() => { const f = document.getElementById('fatal'); return f.classList.contains('hidden') ? null : { title: document.getElementById('fataltitle').textContent, text: document.getElementById('fataltext').textContent, detail: document.getElementById('fatalstack').textContent }; });
const frames = (page, n) => page.evaluate((n) => new Promise((r) => { const g = window.__NH, f0 = g.stats.frames, w = () => (g.stats.frames >= f0 + n ? r(true) : setTimeout(w, 50)); w(); setTimeout(() => r(false), 120000); }), n);
try {
    // 1 and 2
    let page = await start();
    // (the pause menu's pause and resume are still the ones that work: the recovery has a method of its own)
    const pr = await page.evaluate(() => { const g = window.__NH; g.pause(); const a = g.state; g.resume(); return { a, b: g.state }; });
    check(pr.a === 'paused' && pr.b === 'playing', `pause and resume still work (${pr.a} -> ${pr.b})`);
    await page.evaluate(() => { const g = window.__NH, f = g.frame.bind(g); window.__bad = 0; g.frame = (s) => { if (window.__bad > 0) { window.__bad--; throw new Error('test: a bad frame'); } return f(s); }; window.__bad = 1; });
    check(await frames(page, 6), 'the frames go on after one that threw');
    let st = await page.evaluate(() => { const g = window.__NH; return { stopped: g.stopped, state: g.state, log: g.errorLog.length, first: g.errorLog[0] && g.errorLog[0].text.slice(0, 60) }; });
    log(JSON.stringify(st));
    check(!st.stopped && st.state === 'playing' && st.log === 1, 'the game is still running and the error is written down');
    check((await fatalShown(page)) === null, 'no error screen after one bad frame');
    await page.evaluate(() => { window.__bad = 100000; });
    await page.waitForFunction(() => window.__NH.stopped, null, { timeout: 120000 }).catch(() => {});
    const f = await fatalShown(page);
    log(JSON.stringify(f).slice(0, 300));
    check(f && /stopped/.test(f.title) && /bad frame/.test(f.detail), 'errors that keep coming stop the game, with the cause on the screen');
    await page.close();

    // 3: lost and given back
    page = await start();
    await page.evaluate(() => { const gl = window.__NH.renderer.getContext(); window.__lose = gl.getExtension('WEBGL_lose_context'); window.__lose.loseContext(); });
    await page.waitForFunction(() => window.__NH.stopped, null, { timeout: 30000 }).catch(() => {});
    check(await page.evaluate(() => window.__NH.stopped), 'a lost context stops the loop');
    check((await fatalShown(page)) === null, 'and does not show the reload message at once');
    await page.evaluate(() => window.__lose.restoreContext());
    await page.waitForFunction(() => !window.__NH.stopped, null, { timeout: 60000 }).catch(() => {});
    st = await page.evaluate(() => { const g = window.__NH; return { stopped: g.stopped, state: g.state }; });
    check(!st.stopped && st.state === 'playing', 'the loop starts again when the context is given back');
    const f0 = await page.evaluate(() => window.__NH.renderer.info.render.frame);
    check(await frames(page, 8), 'and frames are drawn again');
    check((await fatalShown(page)) === null, 'with no error screen');
    const f1 = await page.evaluate(() => window.__NH.renderer.info.render.frame);
    const calls = await page.evaluate(() => window.__NH.renderer.info.render.calls);
    check(f1 > f0 && calls > 10, `the renderer draws again (frame ${f0} -> ${f1}, ${calls} draw calls in the last)`);
    await page.waitForTimeout(8000);
    check((await fatalShown(page)) === null, 'and the reload message does not come up later');
    // lost for good
    await page.evaluate(() => window.__lose.loseContext());
    await page.waitForFunction(() => !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 30000 }).catch(() => {});
    const g2 = await fatalShown(page);
    check(g2 && /graphics context was lost/.test(g2.title), 'a context that is not given back shows the reload message');
    await page.close();
    if (problems.length) { console.error('[resilience] FAILED\n  - ' + problems.join('\n  - ')); code = 1; } else log('passed');
} catch (e) { console.error('[resilience] the test itself failed:', e.message); code = 1; }
finally { clearTimeout(deadline); await browser.close(); }
process.exit(code);
