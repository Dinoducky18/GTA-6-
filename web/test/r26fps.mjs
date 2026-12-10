// Round 26 (Mini): the real frame rate on the "low-end reference" (REPORT-sbs-r26-mini.md 6.1).
//
// The reference stands in for a weak laptop that has no real graphics chip worth the name: Chromium drawing in software
// (SwiftShader, no graphics chip at all) with the page's processor slowed four times (Chrome's own CPU throttling, as its
// developer tools offer it), in a window of 960 x 540. Real time, not stepped: every frame the game draws is timed by the
// wall clock, from one drawn frame to the next, so the frame-rate cap, the drawing and the script all count.
//
// The game drives itself (the car follows a route along the road plan, the camera behind it) for `secs` seconds after a
// warm-up, then the numbers: average, 1 % low and 0.1 % low, in milliseconds and frames a second, and the share of
// frames slower than 37 ms (under 27 a second). Also what the automatic settings did meanwhile (level, scale, steps).
//
//   NH_HTML=<file> timeout 1200 node web/test/r26fps.mjs [--secs 60] [--warm 15] [--throttle 4] [--w 960] [--h 540]
//                  [--route far|loop] [--out name.json] [--night] [--rain] [--quality <level>]
//
// Writes web/test/r26perf/<out or edition>.json. Exits 1 on a page error.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED } from './lib/frames.mjs';
import { DRIVE } from './lib/drive.mjs';
import { lows, lowsText } from './lib/lows.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const flag = (name) => process.argv.includes(`--${name}`);
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-Mini.html'));
const secs = +arg('secs', 60), warm = +arg('warm', 15), throttle = +arg('throttle', 4), W = +arg('w', 960), H = +arg('h', 540);
const quality = arg('quality', '');
const outName = arg('out', path.basename(html, '.html') + (flag('night') ? '-night' : '') + (flag('rain') ? '-rain' : ''));
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
const out = { html: path.basename(html), reference: { renderer: 'SwiftShader (software)', cpuThrottle: throttle, window: `${W} x ${H}` }, secs, warm };
try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    page.on('pageerror', (e) => { console.error('[r26fps] page error', e.message); code = 1; });
    await page.addInitScript(SEED, quality ? { quality, manual: { quality: true } } : {});
    const cdp = await page.context().newCDPSession(page);
    const t0 = Date.now();
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    out.loadSeconds = +((Date.now() - t0) / 1000).toFixed(1);
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: 120000 });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    out.playSeconds = +((Date.now() - t0) / 1000).toFixed(1);
    await page.evaluate(DRIVE);
    await page.evaluate(({ night, rain }) => {
        const g = window.__NH, D = window.__D;
        if (night && g.sky && g.sky.setHour) g.sky.setHour(22); else if (night && g.setHour) g.setHour(22);
        if (rain && g.weather && g.weather.set) g.weather.set('rain');
        D.car();
        let pts = null;
        try { pts = D.routeFar(6000); } catch (e) { pts = null; }
        if (!pts || pts.length < 3) { const v = g.vehicle, x0 = v.pos.x, z0 = v.pos.z; try { pts = D.route((nd, l) => (l < 400 ? -1 : Math.hypot(nd.x - x0, nd.z - z0)), 4000); } catch (e) { pts = null; } }
        window.__routeLen = pts ? pts.length : 0;
        if (pts && pts.length > 2) D.follow(pts, 1);
        // the drawn frames' wall-clock intervals (a refresh the frame cap skipped is not a frame)
        const F = window.__F = { list: [], script: [], on: false, prev: 0, steps: [] };
        const frame = g.frame.bind(g);
        g.frame = (stamp) => {
            const f0 = g.stats.frames, ts = performance.now();
            frame(stamp);
            if (g.stats.frames === f0) return;
            const t = performance.now();
            if (F.on) F.script.push(t - ts);
            if (F.on && F.prev) F.list.push(t - F.prev);
            F.prev = t;
            if (F.on && D.done && D.pts) { D.pts.reverse(); D.follow(D.pts, 1, false); }
        };
    }, { night: flag('night'), rain: flag('rain') });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
    await page.waitForTimeout(warm * 1000);
    const st0 = await page.evaluate(() => { const g = window.__NH; return { q: g.settings.quality, res: g.settings.resScale, dd: g.settings.drawDistance, guard: g.miniGuard ? g.miniGuard.state() : null }; });
    await page.evaluate(() => { const i = window.__NH.renderer.info; window.__F.c0 = [i.programs.length, i.memory.textures, i.memory.geometries]; window.__F.on = true; window.__F.prev = 0; });
    await page.waitForTimeout(secs * 1000);
    const r = await page.evaluate(() => {
        const g = window.__NH, F = window.__F; F.on = false;
        const v = g.vehicle;
        return { list: F.list, script: F.script, q: g.settings.quality, res: g.settings.resScale, dd: g.settings.drawDistance, guard: g.miniGuard ? g.miniGuard.state() : null,
            route: window.__routeLen, moved: window.__D.at, newPrograms: g.renderer.info.programs.length - F.c0[0], newTextures: g.renderer.info.memory.textures - F.c0[1], newGeometries: g.renderer.info.memory.geometries - F.c0[2], worst: F.list.slice().sort((a, b) => b - a).slice(0, 8).map((x) => +x.toFixed(0)), heapMB: Math.round(performance.memory ? performance.memory.usedJSHeapSize / 1e6 : 0), pos: v && v.pos ? [Math.round(v.pos.x), Math.round(v.pos.z)] : null, calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles,
            canvas: [g.renderer.domElement.width, g.renderer.domElement.height], floorLog: g.tuner && g.tuner.floor ? g.tuner.floor.log.slice(-12) : null, dynLog: g.dynRes ? g.dynRes.log.slice(-12) : null, dynOn: g.dynRes && g.dynRes.on, dynMin: g.dynRes && g.dynRes.min, floorMode: g.tuner && g.tuner.floor && g.tuner.floor.mode, late: g.tuner && g.tuner.floor && g.tuner.floor.late };
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const l = lows(r.list);
    out.frames = l;
    out.script = lows(r.script);
    out.under27 = +(100 * r.list.filter((x) => x > 1000 / 27).length / Math.max(1, r.list.length)).toFixed(2);
    out.start = st0; out.end = { newPrograms: r.newPrograms, newTextures: r.newTextures, newGeometries: r.newGeometries, worst: r.worst, heapMB: r.heapMB, q: r.q, res: r.res, dd: r.dd, guard: r.guard, route: r.route, moved: r.moved, pos: r.pos, calls: r.calls, tris: r.tris, canvas: r.canvas, floorLog: r.floorLog, dynLog: r.dynLog, dynOn: r.dynOn, dynMin: r.dynMin, floorMode: r.floorMode, late: r.late };
    console.log(`[r26fps] ${out.html}: ${lowsText(l)}; script ${lowsText(out.script)}; frames under 27/s ${out.under27} %; load ${out.loadSeconds} s; end ${JSON.stringify(out.end)}`);
} catch (e) {
    console.error('[r26fps] failed:', e.message); code = 1;
} finally {
    await browser.close();
}
fs.mkdirSync(path.join(here, 'r26perf'), { recursive: true });
fs.writeFileSync(path.join(here, 'r26perf', `${outName}.json`), JSON.stringify(out, null, 1));
process.exit(code);
