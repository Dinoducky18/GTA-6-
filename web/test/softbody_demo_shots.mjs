// Screenshots of the soft-body demo page, before and after crashes.
//
//   node web/test/build_softbody_demo.mjs && node web/test/softbody_demo_shots.mjs
//
// Opens web/test/softbody_demo.html from file:// in Chromium (software rendering), checks
// that nothing is fetched and nothing errors, that the Blob-URL worker starts and steps,
// and saves pictures to web/test/shots/softbody/. The page is driven by hand (its own
// clock is stopped) so the pictures do not depend on how fast this machine draws.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.join(here, 'softbody_demo.html');
const shots = path.join(here, 'shots', 'softbody');
fs.mkdirSync(shots, { recursive: true });
if (!fs.existsSync(html)) { console.error('run node web/test/build_softbody_demo.mjs first'); process.exit(2); }

const problems = [];
const deadline = setTimeout(() => { console.error('timed out'); process.exit(3); }, 8 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('console', (m) => { if (m.type() === 'error') problems.push('console error: ' + m.text()); });
    page.on('pageerror', (e) => problems.push('page error: ' + e.message));
    page.on('request', (r) => { if (!/^(file|data|blob):/i.test(r.url())) problems.push('network request: ' + r.url()); });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__SB && window.__SBworker, null, { timeout: 120000 });
    const wk = await page.evaluate(() => window.__SBworker);
    console.log('worker from a Blob URL under file://:', JSON.stringify(wk));
    if (!wk.ok) problems.push('the worker did not run');
    const shot = async (name) => { await page.screenshot({ path: path.join(shots, name + '.png'), timeout: 120000 }); console.log('shot', name + '.png'); };
    const run = (fn, arg) => page.evaluate(fn, arg);
    await run(() => window.__SB.manual(true));

    // 1. the structure at rest: beams only, then with the body
    await run(() => { const S = window.__SB; S.reset('sedan', 1); S.advance(0.5); S.set({ body: false, beams: true }); S.camera(3.6, 2.2, -5.2); S.render(); S.render(); });
    await shot('1_sedan_beams');
    await run(() => { const S = window.__SB; S.set({ body: true }); S.render(); });
    await shot('2_sedan_before');
    // 2. frontal crashes at 30, 60 and 90 km/h
    for (const kmh of [30, 60, 90]) {
        const r = await run((k) => { const S = window.__SB; S.reset('sedan', 1); S.advance(0.3); S.launch(k); S.advance(1.6); S.set({ body: true, beams: true }); S.camera(5.4, 1.9, 0.9); S.render(); S.render(); return S.report(); }, kmh);
        console.log(`sedan into the wall at ${kmh} km/h: front ${(r.deform.front * 100).toFixed(0)} cm, cabin ${(r.deform.cabin * 100).toFixed(0)} cm, damage ${r.damage.toFixed(2)}, broken ${r.broken}, parts ${Object.entries(r.parts).filter((e) => e[1] !== 'attached').map((e) => e.join(' ')).join(', ') || 'all attached'}`);
        await shot(`3_sedan_wall_${kmh}`);
        if (kmh === 60) { await run(() => { const S = window.__SB; S.set({ body: false }); S.render(); }); await shot('4_sedan_wall_60_beams'); }
    }
    // 3. the post, off centre
    await run(() => { const S = window.__SB; S.reset('sedan', 1); S.advance(0.3); S.car().setPose(8.55, S.car().template.originY, 24, 0, 0, 0, 1, 0, 0, 14, 0, 0, 0); S.advance(1.5); S.set({ body: true, beams: true }); S.camera(-3.4, 2.6, 3.6); S.render(); S.render(); });
    await shot('5_sedan_post_50');
    // 4. into the parked hatch
    await run(() => { const S = window.__SB; S.reset('suv', 1); S.advance(0.3); S.car().setPose(-12.3, S.car().template.originY, 26.5, 0, Math.sin(0.2), 0, Math.cos(0.2), 6, 0, 14, 0, 0, 0); S.advance(1.6); S.camera(5, 3.2, -4.5); S.render(); S.render(); });
    await shot('6_suv_into_parked_hatch');
    // 5. off the ramp
    await run(() => { const S = window.__SB; S.reset('pickup', 1); S.advance(0.3); S.car().setPose(-9, S.car().template.originY, 4, 0, 0, 0, 1, 0, 0, 17, 0, 0, 0); S.advance(1.25); S.camera(5.5, 1.2, -5); S.render(); S.render(); });
    await shot('7_pickup_ramp');
    // 6. the other types, each at rest and after 60 km/h
    for (const type of ['van', 'bus', 'bike']) {
        await run((t) => { const S = window.__SB; S.reset(t, 1); S.advance(0.4); S.launch(60); S.advance(1.6); S.camera(t === 'bus' ? 9 : 5.4, t === 'bus' ? 3.4 : 1.9, t === 'bus' ? 0 : 0.9); S.render(); S.render(); }, type);
        await shot(`8_${type}_wall_60`);
    }
    // 7. live for a moment, to see that the page's own loop runs
    await run(() => { const S = window.__SB; S.reset('sedan', 1); S.follow(); S.manual(false); });
    await page.keyboard.down('KeyW');
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(5000);
    await page.keyboard.up('KeyD');
    const live = await run(() => window.__SB.report());
    console.log(`live loop: the car reached ${(live.speed * 3.6).toFixed(0)} km/h in 5 s of wall time`);
    if (!(live.speed > 0.5)) problems.push('the live loop does not move the car');
    await shot('9_live');
} catch (e) {
    problems.push('threw: ' + (e.stack || e));
} finally {
    await browser.close();
    clearTimeout(deadline);
}
if (problems.length) { console.log('PROBLEMS:'); for (const p of problems) console.log('  - ' + p); process.exit(1); }
console.log('demo ok; pictures in', path.relative(process.cwd(), shots));
