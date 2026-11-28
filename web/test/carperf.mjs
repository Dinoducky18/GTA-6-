// What the cars cost. Two parts:
//
//   counts   in the studio (no island): triangles and draw calls of one full-detail car
//            close up, of thirty cars in a street drawn as traffic is, and of eighty in a
//            car park drawn as parked cars are, at low and high quality;
//   spawn    in the game: the script time of every frame for a while after play begins,
//            driving down the street while traffic and parked cars come into view. The
//            longest frame is the stutter a player feels.
//
//   node web/test/carperf.mjs            both parts
//   node web/test/carperf.mjs counts     only the first        (NH_HTML=... picks the build)
//   node web/test/carperf.mjs spawn [quality] [frames]
//
// With software rendering the times only compare one build with another.

import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'NeonHarbor-lite.html');
const args = process.argv.slice(2);
const want = (s) => !args.length || args[0] === s;
const deadline = setTimeout(() => { console.error('[carperf] timed out'); process.exit(3); }, 25 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let code = 0;
try {
    if (want('counts')) {
        const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
        page.on('pageerror', (e) => { console.error('[carperf] page error', e.message); code = 1; });
        await page.goto(pathToFileURL(html).href + '#studio-manual');
        await page.waitForFunction(() => window.__NH_STUDIO, null, { timeout: 120000 });
        const base = await page.evaluate(() => { const s = window.__NH_STUDIO; s.clear(); s.paused = true; return s.tris(); });
        const one = await page.evaluate((base) => {
            const s = window.__NH_STUDIO, out = {};
            for (const [kind, physical] of [['saloon', true], ['saloon', false], ['suv', true], ['super', true]]) {
                s.clear();
                const c = s.add(kind, 0, 0, 0.6, { paint: 0x1c3f8f, physical });
                s.view(3.4, 1.5, 4.2, 0, 0.6, 0, 32);
                c.syncVisual(1, 0);
                const t = s.tris();
                out[kind + (physical ? ' (high)' : ' (low)')] = { tris: t.tris - base.tris, calls: t.calls - base.calls };
            }
            s.clear();
            return out;
        }, base);
        console.log('[carperf] one car close up (triangles, draw calls):', JSON.stringify(one));
        for (const [layout, n] of [['street', 30], ['street', 40], ['park', 80]]) for (const quality of ['low', 'high']) {
            let last = '', r = null, t = null;
            for (let i = 0; i < 40; i++) {
                r = await page.evaluate(async ({ layout, n, quality }) => { const s = window.__NH_STUDIO; s.crowd(layout, n, quality); if (s.ready) await s.ready(); return s.crowd(layout, n, quality); }, { layout, n, quality });
                t = await page.evaluate(() => window.__NH_STUDIO.tris());
                const now = JSON.stringify(r.count);
                if (now === last && i > 1) break;
                last = now;
            }
            console.log(`[carperf] ${layout} of ${n}, ${quality}: ${t.tris - base.tris} triangles, ${t.calls - base.calls} draw calls; cars per level ${JSON.stringify(r.count)}, body triangles per level ${JSON.stringify(r.tris)}`);
        }
        await page.evaluate(() => window.__NH_STUDIO.crowd(null));
        await page.close();
    }
    if (want('spawn')) {
        const quality = args[1] || 'low', frames = +(args[2] || 240);
        const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
        page.on('pageerror', (e) => { console.error('[carperf] page error', e.message); code = 1; });
        await page.addInitScript((quality) => {
            // settings for this run only (this test never reloads the page)
            try { localStorage.removeItem('neonharbor.save.v1'); localStorage.setItem('neonharbor.settings.v1', JSON.stringify({ quality, resScale: 0.5, shadows: false, drawDistance: 700, autoRes: false, weather: 'clear', traffic: 1, people: 1, softBody: false })); } catch (e) { /* ignore */ }
            const raf = window.requestAnimationFrame.bind(window);
            window.__FT = [];
            window.requestAnimationFrame = (cb) => raf((t) => { const t0 = performance.now(); try { cb(t); } finally { window.__FT.push(performance.now() - t0); } });
        }, quality);
        const t0 = Date.now();
        await page.goto(pathToFileURL(html).href);
        await page.waitForFunction(() => window.__NH_started, null, { timeout: 600000 });
        console.log(`[carperf] spawn, ${quality}: title after ${((Date.now() - t0) / 1000).toFixed(1)} s`);
        await page.evaluate(() => document.getElementById('btn-play').click());
        await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000, polling: 500 });
        if (process.env.NH_NODRAW) await page.evaluate(() => { window.__NH.noDraw = true; });       // script time of the game's own code only
        await page.evaluate(() => { window.__FT.length = 0; });
        await page.keyboard.down('KeyW');
        await page.waitForFunction((n) => window.__FT.length >= n, frames, { timeout: 900000, polling: 500 });
        await page.keyboard.up('KeyW');
        const r = await page.evaluate(() => {
            const f = window.__FT.slice().sort((a, b) => a - b), n = f.length, g = window.__NH;
            const sum = f.reduce((a, b) => a + b, 0);
            return {
                frames: n, mean: +(sum / n).toFixed(1), median: +f[n >> 1].toFixed(1), p95: +f[Math.floor(n * 0.95)].toFixed(1), longest: +f[n - 1].toFixed(1), second: +f[n - 2].toFixed(1), third: +f[n - 3].toFixed(1),
                over50: f.filter((x) => x > 50).length, over100: f.filter((x) => x > 100).length,
                speed: Math.round(g.vehicle ? g.vehicle.speedKmh : 0), cars: g.traffic.agents.length, draws: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles,
                trafficTris: g.traffic.inst.tris.slice(), parkedTris: g.parked.inst.tris.slice(),
                bodies: g.prebuild ? { worker: !!g.prebuild.worker, grown: g.prebuild.done, onMainThread: g.prebuild.syncBuilds, waiting: g.prebuild.waiting } : null,
            };
        });
        console.log(`[carperf] spawn, ${quality}: script time a frame (ms) ${JSON.stringify(r)}`);
        await page.close();
    }
} catch (e) { console.error('[carperf] failed:', e.message); code = 1; } finally { await browser.close(); clearTimeout(deadline); }
process.exit(code);
