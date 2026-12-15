// Round 30 fix: "the car goes in reverse and the camera looks backwards with nothing pressed". A device that Windows reports
// as a game pad but that holds a button all the time (here a non-standard pad with LT, the brake and reverse, and L3, look
// back in a car, held from the start) must not drive the game. A real pad (at rest first, then LT pressed) still works.
//
//   NH_HTML=<file> timeout 900 node web/test/r30stuckpad.mjs
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
let fails = 0;
const ok = (c, name, detail) => { console.log(`  ${c ? 'ok  ' : 'FAIL'} ${name}${detail !== undefined ? ': ' + detail : ''}`); if (!c) fails++; };
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
        // the fake pad: window.__pad.held lists the buttons held; window.__pad.mapping its layout
        const P = window.__pad = { held: [6, 10], mapping: '', index: 0, id: 'Stuck test device (Vendor: 0000 Product: 0000)' };
        const pad = () => ({ id: P.id, index: P.index, connected: true, mapping: P.mapping, timestamp: performance.now(), axes: [0, 0, 0, 0],
            buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: P.held.includes(i), touched: P.held.includes(i), value: P.held.includes(i) ? 1 : 0 })) });
        Object.defineProperty(navigator, 'getGamepads', { value: () => [pad(), null, null, null], configurable: true });
    });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 600000, polling: 500 });
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: 120000 });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    // in a car, then 4 s of the stuck pad
    await page.evaluate(() => { const g = window.__NH; window.__seen = { brake: 0, look: 0, frames: 0 };
        const poll = g.input.poll.bind(g.input);
        g.input.poll = (...a) => { const r = poll(...a); const S = window.__seen; S.frames++; S.brake = Math.max(S.brake, g.input.state.brake || 0); if (g.input.down('KeyB')) S.look++; return r; }; });
    const inCar = await page.evaluate(() => !!window.__NH.vehicle);
    // (round 31: enough game frames, not a fixed wait: under software drawing the first seconds after Play give from 3 to
    // 30 frames, and 4 s sometimes held too few to judge; at least 4 s and 40 frames, at most 3 minutes)
    await page.waitForTimeout(4000);
    await page.waitForFunction(() => window.__seen.frames >= 40, null, { timeout: 180000, polling: 250 }).catch(() => {});
    const stuck = await page.evaluate(() => ({ ...window.__seen, look: window.__NH.rig.lookBack, lookFrames: window.__seen.look, dev: window.__NH.input.lastDevice }));
    console.log(`[stuckpad] in a car: ${inCar}`);
    ok(stuck.frames >= 40, 'the game ran (40 frames or more with the stuck pad)', `${stuck.frames} frames`);
    ok(stuck.brake === 0, 'a button held from the start is not the brake (no reversing)', `brake ${stuck.brake}`);
    ok(stuck.lookFrames === 0 && !stuck.look, 'a button held from the start does not look back', `${stuck.lookFrames} frames`);
    // a real pad: standard layout, everything at rest, then LT pressed
    await page.evaluate(() => { window.__pad.held = []; window.__pad.mapping = 'standard'; window.__pad.index = 1; window.__pad.id = 'Xbox 360 Controller (XInput STANDARD GAMEPAD)'; window.__seen = { brake: 0, look: 0, frames: 0 }; });
    await page.waitForTimeout(800);
    await page.waitForFunction(() => window.__seen.frames >= 10, null, { timeout: 120000, polling: 200 }).catch(() => {});      // (at rest: frames, not a fixed wait)
    await page.evaluate(() => { window.__pad.held = [6]; window.__seen.frames = 0; });
    await page.waitForTimeout(1200);
    await page.waitForFunction(() => window.__seen.frames >= 10, null, { timeout: 120000, polling: 200 }).catch(() => {});
    const real = await page.evaluate(() => ({ ...window.__seen }));
    ok(real.brake > 0.5, 'a real pad\'s LT, pressed after rest, still brakes', `brake ${real.brake}`);
    ok(errors.length === 0, 'no page errors', errors.slice(0, 2).join(' | '));
} catch (e) { ok(false, 'the test ran to the end', String(e.message).split('\n')[0]); }
await browser.close();
console.log(fails ? `[stuckpad] FAILED (${fails})` : '[stuckpad] passed');
process.exit(fails ? 1 : 0);
