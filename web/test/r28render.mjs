// Round 28 (perf): what a frame costs to draw, pass by pass, while driving. Real time, software drawing (SwiftShader:
// this machine has no graphics chip, so frame rates here are far below a real laptop's; the draw calls, triangles and
// the game's own script time are what carry over).
//
// The frame guard (dynamic resolution, frame floor) is held off after the warm-up so that before/after runs draw the
// same picture. Reports per drawn frame: wall interval (median, 1 % low, worst), script ms (median, worst), draw calls
// and triangles by pass, and the game's own parts (core/perf.js) by average and worst.
//
//   NH_HTML=<file> timeout 900 node web/test/r28render.mjs [--secs 30] [--warm 10] [--w 960] [--h 540] [--out name] [--quality q]
//                                [--night] [--throttle n] [--look classic|modern]
//
// Writes web/test/r28perf/render-<out>.json and prints a summary.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED } from './lib/frames.mjs';
import { DRIVE } from './lib/drive.mjs';
import { lows } from './lib/lows.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const flag = (name) => process.argv.includes(`--${name}`);
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-Mini.html'));
const secs = +arg('secs', 30), warm = +arg('warm', 10), W = +arg('w', 960), H = +arg('h', 540), throttle = +arg('throttle', 1);
const quality = arg('quality', ''), look = arg('look', ''), evalJs = arg('eval', '');
const outName = arg('out', path.basename(html, '.html'));
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
const out = { html: path.basename(html), window: `${W} x ${H}`, secs, warm, throttle };
const med = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : 0; };
try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    page.on('pageerror', (e) => { console.error('[r28render] page error', e.message); code = 1; });
    await page.addInitScript(SEED, quality ? { quality, manual: { quality: true } } : {});
    const t0 = Date.now();
    await page.goto(pathToFileURL(html).href + (look ? `?minilook=${look}` : ''));
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    out.loadSeconds = +((Date.now() - t0) / 1000).toFixed(1);
    await page.evaluate(() => { const g = window.__NH; if (g.miniGuard) { g.settings.mini26Start = 1; g.miniGuard.hold(); setInterval(() => { const F = g.tuner && g.tuner.floor; if (F && F.mode !== 'off') g.miniGuard.hold(); }, 250); } g.startGame(false); });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    out.playSeconds = +((Date.now() - t0) / 1000).toFixed(1);
    await page.evaluate(DRIVE);
    await page.evaluate(({ night }) => {
        const g = window.__NH, D = window.__D;
        if (night && g.sky && g.sky.setHour) g.sky.setHour(22);
        if (g.miniGuard) g.miniGuard.hold();
        D.car();
        let pts = null;
        try { pts = D.routeFar(6000); } catch (e) { pts = null; }
        if (pts && pts.length > 2) D.follow(pts, 1);
        const pl = g.post && g.post.pipeline;
        const F = window.__F = { on: false, prev: 0, rows: [], passes: {}, parts: {}, n: 0 };
        const frame = g.frame.bind(g);
        g.frame = (stamp) => {
            const f0 = g.stats.frames, ts = performance.now();
            frame(stamp);
            if (g.stats.frames === f0) return;
            const t = performance.now();
            if (F.on) {
                const info = g.renderer.info.render;
                F.rows.push([F.prev ? t - F.prev : 0, t - ts, info.calls, info.triangles]);
                if (pl && pl.pass) for (const k in pl.pass) { const p = pl.pass[k]; if (!p.ran) continue; const s = F.passes[k] || (F.passes[k] = [0, 0, 0]); s[0] += p.calls; s[1] += p.triangles; s[2]++; }
                const P = g.perf;
                for (let i = 0; i < P.names.length; i++) { const v = F.cur ? F.cur[i] : 0; const s = F.parts[P.names[i]] || (F.parts[P.names[i]] = [0, 0]); s[0] += v; if (v > s[1]) s[1] = v; }
                F.n++;
            }
            if (D.done && D.pts) { D.pts.reverse(); D.follow(D.pts, 1, false); }
            F.prev = t;
        };
        // perf clears its parts at the end of the frame: read them before
        const P = g.perf, pf = P.frame.bind(P);
        P.frame = (...a) => { if (F.on) { F.cur = Float64Array.from(P.cur); } pf(...a); };
    }, { night: flag('night') });
    if (throttle > 1) { const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle }); }
    await page.waitForTimeout(warm * 1000);
    out.settings = await page.evaluate(() => {
        const g = window.__NH, s = g.settings;
        // the guard off from here: the same picture for every run
        const keep = { q: s.quality, res: s.resScale, dd: s.drawDistance, guard: g.miniGuard ? g.miniGuard.state() : null, scale: g.post && g.post.pipeline ? g.post.pipeline.scale : null };
        return keep;
    });
    if (evalJs) { await page.evaluate(`window.__EV = setInterval(() => { const g = window.__NH; try { ${evalJs} } catch (e) { console.log('eval', e.message); } }, 100);`); await page.waitForTimeout(3000); }
    await page.evaluate(() => { const F = window.__F; F.on = true; F.prev = 0; });
    await page.waitForTimeout(secs * 1000);
    const r = await page.evaluate(() => { const F = window.__F; F.on = false; const i = window.__NH.renderer.info; return { rows: F.rows, passes: F.passes, parts: F.parts, n: F.n, programs: i.programs ? i.programs.length : 0, textures: i.memory.textures, geometries: i.memory.geometries }; });
    const iv = r.rows.map((x) => x[0]).filter((x) => x > 0), sc = r.rows.map((x) => x[1]);
    const l = lows(iv);
    out.frames = r.rows.length;
    out.interval = { median: +med(iv).toFixed(1), avg: l.avg, low1: l.low1, worst: +Math.max(0, ...iv).toFixed(1), fps: l.fps, fps1: l.fps1 };
    out.script = { median: +med(sc).toFixed(2), avg: +(sc.reduce((a, b) => a + b, 0) / Math.max(1, sc.length)).toFixed(2), worst: +Math.max(0, ...sc).toFixed(1) };
    out.calls = +(r.rows.reduce((a, x) => a + x[2], 0) / Math.max(1, r.rows.length)).toFixed(1);
    out.triangles = Math.round(r.rows.reduce((a, x) => a + x[3], 0) / Math.max(1, r.rows.length));
    out.passes = Object.fromEntries(Object.entries(r.passes).map(([k, v]) => [k, { calls: +(v[0] / v[2]).toFixed(1), tris: Math.round(v[1] / v[2]), share: +(v[2] / r.rows.length).toFixed(2) }]));
    out.parts = Object.fromEntries(Object.entries(r.parts).map(([k, v]) => [k, { avg: +(v[0] / Math.max(1, r.n)).toFixed(2), worst: +v[1].toFixed(1) }]).sort((a, b) => b[1].avg - a[1].avg).slice(0, 24));
    out.counts = { programs: r.programs, textures: r.textures, geometries: r.geometries };
    const dir = path.join(here, 'r28perf'); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `render-${outName}.json`), JSON.stringify(out, null, 1));
    console.log(JSON.stringify({ load: out.loadSeconds, play: out.playSeconds, frames: out.frames, interval: out.interval, script: out.script, calls: out.calls, triangles: out.triangles, settings: out.settings }));
    console.log('passes', JSON.stringify(out.passes));
    console.log('parts', JSON.stringify(out.parts));
} catch (e) {
    console.error('[r28render] failed', e && e.stack || e); code = 1;
} finally {
    await browser.close();
}
process.exit(code);
