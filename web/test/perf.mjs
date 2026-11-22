// Triangles and frame cost in a busy street: starts a game, drives into traffic and
// reports draw calls, triangles (in all, and per level of detail for traffic and parked
// cars), the number of people's blocks, and the time a frame takes. With software
// rendering the times only compare one build with another.
//
//   node web/test/perf.mjs [quality]        low (default), medium, high, ultra

import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML || path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator.html');
const quality = process.argv[2] || 'low';
const deadline = setTimeout(() => { console.error('[perf] timed out'); process.exit(3); }, 12 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    await page.addInitScript((quality) => {
        try { localStorage.removeItem('sbs.save.v1'); localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality, resScale: 0.6, shadows: false, drawDistance: 700, autoRes: false, weather: 'clear', traffic: 1, people: 1 })); } catch (e) { /* ignore */ }
    }, quality);
    page.on('pageerror', (e) => { console.error('[perf] page error', e.message); code = 1; });
    const t0 = Date.now();
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started, null, { timeout: 400000 });
    console.log(`[perf] ${quality}: title after ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    await page.click('#btn-play', { force: true, timeout: 60000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 60000 });
    const sample = async (label) => {
        const f0 = await page.evaluate(() => window.__NH.stats.frames), t = Date.now();
        await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + 8, { timeout: 300000 });
        const ms = (Date.now() - t) / 8;
        const s = await page.evaluate(() => {
            const g = window.__NH, i = g.renderer.info.render;
            const out = { draws: i.calls, tris: i.triangles, cars: g.traffic.agents.length, people: g.peds.list.length, cpu: +g.stats.cpu.toFixed(1) };
            if (g.traffic.inst) { out.trafficTris = g.traffic.inst.tris.slice(); out.parkedTris = g.parked.inst.tris.slice(); out.boxes = g.people.pool.n; }
            return out;
        });
        console.log(`[perf] ${label}: ${ms.toFixed(0)} ms a frame, ${JSON.stringify(s)}`);
    };
    await sample('at the start');
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(5000);
    await page.keyboard.up('KeyW');
    await sample('in the street');
} catch (e) { console.error('[perf] failed:', e.message); code = 1; } finally { await browser.close(); clearTimeout(deadline); }
process.exit(code);
