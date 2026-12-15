// Round 31 (sbs-r31-optimize): what the look filters cost. The game is put at a fixed view (a street, midday, standing
// still), then for each option a few seconds of frames are drawn and the time of the drawing part of a frame (core/
// perf.js 'draw': the scene and every post pass, done on the processor here: software drawing) is compared with the
// options all off. Also: the city-and-hour grade's table built a few slices a frame (its share of a frame while
// it builds), and Mini: the Lens row is not offered and the colour look stays Natural.
//
//   NH_HTML=<file> timeout 1200 node web/test/r31look.mjs [--secs 6] [--w 960 --h 540]
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const secs = +arg('secs', 12), W = +arg('w', 960), H = +arg('h', 540);
const mini = /Mini/.test(html);
let fails = 0;
const ok = (c, name, detail) => { console.log(`  ${c ? 'ok  ' : 'FAIL'} ${name}${detail !== undefined ? ': ' + detail : ''}`); if (!c) fails++; };
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const out = { html: path.basename(html), w: W, h: H, secs, cases: {} };
try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(SEED, seedFor(mini ? 'low' : 'high', { resScale: 1, autoRes: false, fpsCap: 0 }));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => window.__NH.startGame(false));
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    await page.evaluate(() => { const g = window.__NH; g.hour = 12; if (g.mode === 'drive' && g.vehicle) { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); } const P = g.player.pos; g.debugCam = { x: P.x + 4, y: P.y + 2.2, z: P.z + 4, yaw: 3.9, pitch: -0.05 }; });
    await page.waitForTimeout(8000);
    const set = (o) => page.evaluate((v) => { const g = window.__NH, s = g.settings; Object.assign(s, v); if (g.post && g.post.applyLook) g.post.applyLook(); }, o);
    const measure = async () => {
        await page.evaluate(() => { const P = window.__NH.perf, i = P.index.get('draw'); window.__m0 = { s: P.sum[i], f: P.frames, t: performance.now() }; });
        await page.waitForTimeout(secs * 1000);
        return page.evaluate(() => { const P = window.__NH.perf, i = P.index.get('draw'); const n = Math.max(1, P.frames - window.__m0.f); return { ms: (P.sum[i] - window.__m0.s) / n, frameMs: (performance.now() - window.__m0.t) / n, frames: n }; });
    };
    const base = { grain: false, lensFx: false, colorPreset: 'natural', sharpness: 0.5, motionFx: true };
    const cases = mini ? [['all off', {}]] : [['all off', {}], ['film grain', { grain: true }], ['lens', { lensFx: true }], ['colour: film look', { colorPreset: 'film' }], ['colour: city and hour', { colorPreset: 'city' }], ['sharpness at most', { sharpness: 1 }], ['all on', { grain: true, lensFx: true, colorPreset: 'city', sharpness: 1 }], ['all off again', {}]];
    for (const [name, o] of cases) {
        await set({ ...base, ...o });
        await page.waitForTimeout(1500);
        out.cases[name] = await measure();
        console.log(`  ${name.padEnd(24)} whole frame ${out.cases[name].frameMs.toFixed(1)} ms, drawing calls ${out.cases[name].ms.toFixed(2)} ms (${out.cases[name].frames} frames)`);
    }
    if (!mini) {
        const off = (out.cases['all off'].frameMs + out.cases['all off again'].frameMs) / 2, noise = Math.abs(out.cases['all off'].frameMs - out.cases['all off again'].frameMs);
        out.off = off; out.noise = noise;
        for (const n of Object.keys(out.cases)) if (!/all off/.test(n)) out.cases[n].vsOff = +((out.cases[n].frameMs / off - 1) * 100).toFixed(1);
        console.log(`  (all off: ${off.toFixed(1)} ms a frame; the two all-off runs differ by ${noise.toFixed(1)} ms: the noise. Against all off: ${Object.keys(out.cases).filter((n) => !/all off/.test(n)).map((n) => `${n} ${out.cases[n].vsOff > 0 ? '+' : ''}${out.cases[n].vsOff} %`).join(', ')})`);
        ok(out.cases['all on'].frameMs < off * 1.15 + noise, 'every filter on costs under 15 % of a frame (plus the noise)', `${out.cases['all on'].vsOff} %`);
        // the city grade's table: four slices a frame
        const b = await page.evaluate(() => { const L = window.__NH.post.pipeline.lut; const t0 = performance.now(); L.begin('city:seattle:night'); let n = 0, worst = 0; for (;;) { const a = performance.now(); const done = L.step(4); worst = Math.max(worst, performance.now() - a); n++; if (done) break; } return { frames: n, worst, total: performance.now() - t0, look: L.look }; });
        out.cityBuild = b;
        ok(b.look === 'city:seattle:night' && b.frames === 8, 'the city grade\'s table is built in 8 frames of 4 slices', `${b.frames} frames, ${b.worst.toFixed(2)} ms the slowest, ${b.total.toFixed(1)} ms in all`);
        ok(b.worst < 3, 'no slice step over 3 ms', b.worst.toFixed(2));
    } else {
        const m = await page.evaluate(() => ({ lensRow: [...document.querySelectorAll('#settings *')].some((e) => /^Lens$/.test((e.textContent || '').trim())), look: window.__NH.post ? window.__NH.post.pipeline.lut.look : 'no post', lens: !!window.__NH.settings.lensFx }));
        out.mini = m;
        ok(!m.lensRow && !m.lens, 'Mini: the Lens row is not offered, Lens is off', JSON.stringify(m));
    }
    ok(!errors.length, 'no page errors', errors.slice(0, 3).join(' | '));
} catch (e) { console.error('[r31look] stopped:', e.message); fails++; }
await browser.close();
fs.writeFileSync(path.join(here, `r31look_${mini ? 'mini' : /Light/.test(html) ? 'light' : 'lite'}.json`), JSON.stringify(out, null, 1));
console.log(fails ? `[r31look] FAILED: ${fails}` : '[r31look] all checks passed');
process.exit(fails ? 1 : 0);
