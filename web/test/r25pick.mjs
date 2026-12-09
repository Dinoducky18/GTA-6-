// (round 25) The auto-best picker and the "Laptop: 1440p at 45" preset in the running game.
//
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 2400 node web/test/r25pick.mjs
//
// A window of 1440 x 900 CSS pixels at a pixel ratio of 2 (a 2880 x 1800 laptop screen at 200 %), nothing stored: a first
// start. Checked:
//   1. the first start measures, picks and says what it chose and why (title screen); the settings carry the choice; on this
//      software renderer only Very low or Low, and if even that misses its rate the words say so
//   2. Settings, "Pick the best settings for this computer": runs again, quietly, and the result is shown under This device
//   3. Settings, "Laptop: 1440p at 45": Ultra (HD in the HD edition), Temporal HQ, 45 a second, dynamic resolution on, the
//      canvas at 2560 x 1600, the scene drawn at 67 % of it, the laptop trims in the frame's passes, no page error
//   4. a quality chosen by hand ends the preset (its trims stop); the choice survives a reload, and a reload does not pick again
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => { try { Element.prototype.requestPointerLock = function () { return Promise.reject(new Error('no pointer lock in this test')); }; } catch (e) { /* */ } });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    // ---- 1. the first start
    const t0 = Date.now();
    await page.waitForFunction(() => { const g = window.__NH, s = g.settings; return s.device && s.device.ms > 0 && !g.tuner.bench && !g.tuner.picking && /^Detected/.test(document.getElementById('titlenote').textContent); }, null, { timeout: 300000, polling: 250 });
    const first = await page.evaluate(() => { const g = window.__NH, s = g.settings; return { picked: s.picked, quality: s.quality, fpsCap: s.fpsCap, upscaling: s.upscaling, note: document.getElementById('titlenote').textContent, said: g.tuner.said.slice() }; });
    console.log(`    first start (${((Date.now() - t0) / 1000).toFixed(0)} s after the title): ${first.note}`);
    check(!!first.picked && /^Chosen: /.test(first.picked.text), 'the first start picked settings and kept what it chose');
    check(first.note.includes(first.picked ? first.picked.text.slice(0, 40) : '@@'), 'the title screen says what was chosen');
    check(/Why: /.test(first.picked.text), 'and why, in plain words (measured times)');
    check(['verylow', 'low'].includes(first.quality), `a software renderer gets Very low or Low (${first.quality})`);
    check([30, 45, 60].includes(first.fpsCap), `a frame cap of 60, 45 or 30 is set (${first.fpsCap})`);
    const honest = first.picked.measuredMs < 0 || first.picked.measuredMs <= (1000 / first.picked.rate) * 0.9 || /did not hold its rate|not measured again/.test(first.picked.text);
    check(honest, `a choice that missed its rate says so (${first.picked.measuredMs} ms measured at ${first.picked.rate} a second)`);
    // ---- 2. the button
    const t1 = Date.now();
    await page.evaluate(() => { const g = window.__NH; g.ui.show && g.ui.buildSettings(); const b = document.getElementById('btn-pickbest'); b.click(); });
    await page.waitForFunction(() => { const g = window.__NH; return !g.tuner.picking && !g.tuner.bench; }, null, { timeout: 300000, polling: 250 });
    const again = await page.evaluate(() => { const g = window.__NH, s = g.settings; g.ui.buildSettings(); return { picked: s.picked, text: document.getElementById('devicetext') ? document.getElementById('devicetext').textContent : '' }; });
    console.log(`    the button (${((Date.now() - t1) / 1000).toFixed(0)} s): ${again.picked.text}`);
    check(again.picked.at > first.picked.at, 'the button measured and picked again');
    check(/Best settings picked: /.test(again.text), 'Settings, This device, shows the choice');
    // ---- 3. the laptop preset
    await page.evaluate(() => document.getElementById('btn-laptop1440').click());
    await page.waitForTimeout(4000);
    const lap = await page.evaluate(() => {
        const g = window.__NH, s = g.settings, c = g.renderer.domElement, p = g.post.pipeline, fx = g.post.fx;
        return { quality: s.quality, up: s.upscaling, fps: s.fpsCap, dyn: s.dynRes, out: s.outputRes, preset: s.preset, sharp: s.sharpness, canvas: [c.width, c.height], scale: p.scale, W: p.W, H: p.H, taa: fx.taa, hq: fx.taaHQ, shadow: fx.shadowSize, reflEvery: fx.reflEvery, pixels: fx.pixels, edition: window.__NH_EDITION, text: (g.tuner.summary() || '') };
    });
    console.log(`    laptop: ${JSON.stringify(lap)}`);
    check((lap.quality === 'ultra' || lap.quality === 'hd') && lap.up === 'hq' && lap.fps === 45 && lap.dyn === 'on' && lap.preset === 'laptop1440', `Ultra/HD, Temporal HQ, 45, dynamic resolution on (${lap.quality}, ${lap.up}, ${lap.fps}, ${lap.dyn})`);
    check(lap.canvas[0] === 2560 && lap.canvas[1] === 1600, `the canvas at 2560 x 1600 on a 2880 x 1800 screen at 200 % (${lap.canvas.join(' x ')})`);
    check(Math.abs(lap.taa - 0.67) < 0.001 && lap.hq, 'the scene drawn at 67 % with the HQ resolve');
    const drawnW = Math.round(lap.W * lap.scale), drawnH = Math.round(lap.H * lap.scale);
    console.log(`    the scene drawn at ${drawnW} x ${drawnH} = ${(drawnW * drawnH / 1e6).toFixed(2)} million pixels`);
    check(drawnW * drawnH <= 2000000 * 1.02, `no more than 2.0 million pixels drawn (${drawnW * drawnH})`);
    check(lap.reflEvery === 2 && lap.pixels === 2000000 && (lap.quality === 'hd' ? lap.shadow[1] === 2048 : lap.shadow[0] === 2048), 'the laptop trims are in the passes');
    check(/Laptop: 1440p at 45 is on/.test(lap.text), 'Settings says the preset is on');
    // ---- 4. a quality by hand ends it; a reload keeps the choice and does not pick again
    const off = await page.evaluate(() => { const g = window.__NH, s = g.settings; s.quality = 'high'; g.tuner.manual('quality'); g.applySettings('quality'); return { preset: s.preset, shadow: g.post.fx.shadowSize }; });
    check(off.preset === '' && off.shadow[0] === 2048 && off.shadow[2] === 1024, `a quality chosen by hand ends the preset (High's own shadow maps: ${off.shadow.join(', ')})`);
    await page.evaluate(() => { const g = window.__NH; g.tuner.laptop(); });
    await page.reload({ timeout: 600000 });
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.waitForTimeout(3000);
    const re = await page.evaluate(() => { const g = window.__NH, s = g.settings; return { preset: s.preset, quality: s.quality, out: s.outputRes, note: document.getElementById('titlenote').textContent, picking: g.tuner.picking, canvas: [g.renderer.domElement.width, g.renderer.domElement.height] }; });
    console.log(`    after a reload: ${JSON.stringify(re)}`);
    check(re.preset === 'laptop1440' && re.out === '1440' && !re.picking && !/^Detected/.test(re.note), 'a reload keeps the preset and does not measure or pick again');
    check(re.canvas[0] === 2560 && re.canvas[1] === 1600, `after a reload the canvas is at 2560 x 1600 from the start (${re.canvas.join(' x ')})`);
} catch (e) { console.log(`  FAIL ${String(e.stack || e.message).split('\n').slice(0, 3).join(' ')}`); failed++; }
check(errors.length === 0, `no page errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
await browser.close();
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
