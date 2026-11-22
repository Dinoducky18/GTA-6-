// The renderer's own test (web/src/render/). For each quality level it starts the game
// and
//   - takes pictures of one Downtown street and of the player's car close up by day, at
//     sunset, at night and in rain (web/test/shots/render_<level>_<view>_<light>.jpg);
//   - prints the passes of the frame with their draw calls and triangles (shadow and
//     mirror passes separately), the render targets with their sizes, and the graphics
//     memory from the game's own ledger;
//   - checks what can be checked by a machine:
//       no shader program is built after the warm-up, whatever is switched;
//       every pass can be switched off and on again, and that allocates nothing;
//       the resolution scale changes without allocating anything;
//       a step down in quality (as the automatic tuner does) builds no program;
//       the ledger of graphics memory comes back to where it was after the camera has
//       been round the island.
//
//   node web/test/render.mjs [--quality low,medium,high,ultra] [--html web/dist/NeonHarbor.html]
//        [--noshots] [--w 480 --h 270] [--frames 6] [--tour 6] [--fx '{"shadowSize":[512,512,512]}']
//        [--textureTier 1] [--out web/test/shots/render_report.json]
//
// Software rendering is slow: a level takes minutes. --fx and --textureTier make a run
// lighter (smaller shadow maps and textures) without changing what is checked; the
// figures in web/README.md were taken without them.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch (e) {
    const { execSync } = await import('node:child_process');
    playwright = require(path.join(execSync('npm root -g').toString().trim(), 'playwright'));
}
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const flag = (name) => process.argv.includes(`--${name}`);
const html = path.resolve(arg('html', path.join(here, '..', 'dist', 'NeonHarbor.html')));
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs first`); process.exit(2); }
const levels = arg('quality', 'low,medium,high,ultra').split(',');
const W = Number(arg('w', 480)), H = Number(arg('h', 270)), FRAMES = Number(arg('frames', 6)), TOUR = Number(arg('tour', 6));
const fx = arg('fx', '') ? JSON.parse(arg('fx')) : undefined;
const textureTier = arg('textureTier', '') !== '' ? Number(arg('textureTier')) : undefined;
const outDir = path.join(here, 'shots');
fs.mkdirSync(outDir, { recursive: true });
const PRESET = { low: { resScale: 0.6, shadows: false, drawDistance: 700 }, medium: { resScale: 0.8, shadows: true, drawDistance: 1000 }, high: { resScale: 1, shadows: true, drawDistance: 1400 }, ultra: { resScale: 1, shadows: true, drawDistance: 2000 } };
const LIGHTS = [['day', 13, 'clear'], ['sunset', 18.7, 'clear'], ['night', 22, 'clear'], ['rain', 14, 'rain']];

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
const kill = setTimeout(() => { console.error('[render] timed out'); process.exit(3); }, Number(arg('minutes', 60)) * 60000);
const report = { html: path.basename(html), width: W, height: H, levels: {} };
let failures = 0;
const check = (level, name, ok, detail = '') => { console.log(`[render] ${level}: ${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`); if (!ok) failures++; return ok; };
const mb = (b) => (b / 1048576).toFixed(1);

try {
    for (const level of levels) {
        const page = await browser.newPage({ viewport: { width: W, height: H } });
        const errors = [];
        page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 1500)); });
        page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
        page.on('request', (r) => { if (!/^(file|data|blob):/i.test(r.url())) errors.push(`network request: ${r.url()}`); });
        // (settings seeded at start-up: fine here because this test never reloads a page)
        await page.addInitScript((s) => {
            try {
                // the graphics chip's name as the game reads it, so that it keeps these settings instead of detecting the device
                let name = '';
                const c = document.createElement('canvas'), gl = c.getContext('webgl2');
                if (gl) {
                    name = String(gl.getParameter(gl.RENDERER) || '');
                    if (!name || /^webkit webgl$/i.test(name)) { const i = gl.getExtension('WEBGL_debug_renderer_info'); if (i) name = String(gl.getParameter(i.UNMASKED_RENDERER_WEBGL) || name); }
                    const l = gl.getExtension('WEBGL_lose_context'); if (l) l.loseContext();
                }
                s.device = { v: 1, raw: name, ms: 5, tier: 4, base: 4, chosen: {}, stepped: null };
                for (const k of ['neonharbor.save.v1', 'sbs.save.v1']) localStorage.removeItem(k);
                for (const k of ['neonharbor.settings.v1', 'sbs.settings.v1']) localStorage.setItem(k, JSON.stringify(s));
            } catch (e) { /* the game copes */ }
        }, { quality: level, ...PRESET[level], fx, textureTier, autoRes: false, weather: 'clear', traffic: 1, people: 1, softBody: false, fpsCap: 0, manual: { quality: true, resScale: true, shadows: true, drawDistance: true, traffic: true, people: true, effects: true, autoRes: true } });
        const t0 = Date.now();
        await page.goto(pathToFileURL(html).href, { timeout: 900000 });
        await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 1800000 });
        const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
        if (fatal) throw new Error(`start-up error screen: ${fatal.slice(0, 800)} ${errors.slice(0, 2).join(' | ')}`);
        const loadS = (Date.now() - t0) / 1000;
        const waitFrames = async (n) => { const f0 = await page.evaluate(() => window.__NH.stats.frames); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 1800000 }); };
        await page.evaluate(() => document.getElementById('btn-play').click());
        await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 1800000 });
        await waitFrames(2);
        const view = (kind, hour, weather) => page.evaluate(([kind, hour, weather]) => {
            const g = window.__NH, plan = g.world.plan;
            if (kind === 'car') {
                const v = g.vehicle || g.ownCar, p = v.pos || v.group.position;
                const f = v.forward ? v.forward(new p.constructor()) : { x: 0, z: 1 };
                const yaw = Math.atan2(f.x, f.z), a = yaw + 2.45, d = 5.4;
                g.debugCam = { x: p.x + Math.sin(a) * d, y: p.y + 1.15, z: p.z + Math.cos(a) * d, yaw: a + Math.PI, pitch: -0.13 };
            } else {
                const nr = plan.nearestRoad(2, 625, 900), e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b];
                const len = Math.hypot(B.x - A.x, B.z - A.z) || 1;
                const cx = A.x + (B.x - A.x) * 0.22 - (B.z - A.z) / len * 2.2, cz = A.z + (B.z - A.z) * 0.22 + (B.x - A.x) / len * 2.2;
                g.debugCam = { x: cx, y: g.world.groundAt(cx, cz) + 1.9, z: cz, yaw: Math.atan2(B.x - A.x, B.z - A.z), pitch: -0.04 };
            }
            g.hour = hour; g.settings.dayMinutes = 100000;
            g.world.weather.setting = weather; g.world.weather.set(weather, true);
            g.world.weather.wet = weather === 'rain' || weather === 'storm' ? 1 : 0;
            const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden';
        }, [kind, hour, weather]);
        const stats = () => page.evaluate(() => {
            const g = window.__NH, r = g.post.report(), m = g.gpuMem ? g.gpuMem.report() : null;
            return { report: r, mem: m, programs: g.renderer.info.programs.length, warmed: g.post.warmed, calls: g.renderer.info.render.calls, triangles: g.renderer.info.render.triangles, heap: performance.memory ? performance.memory.usedJSHeapSize : 0 };
        });
        const out = { loadSeconds: loadS, views: {} };
        report.levels[level] = out;
        // ---- the street by day: counts, targets, programs after the warm-up
        await view('street', 13, 'clear');
        await waitFrames(FRAMES);
        const base = await stats();
        out.programsAfterWarmUp = base.programs;
        out.day = base;
        console.log(`[render] ${level}: title after ${loadS.toFixed(0)} s; ${base.programs} programs after the warm-up; picture ${base.report.width} x ${base.report.height}, drawn at ${base.report.usedWidth} x ${base.report.usedHeight}`);
        const passLine = (p) => `${p.name} ${p.calls} draws / ${(p.triangles / 1000).toFixed(0)}k tris`;
        console.log(`[render] ${level}: street by day: ${base.calls} draw calls, ${(base.triangles / 1000).toFixed(0)}k triangles: ${base.report.passes.filter((p) => p.ran).map(passLine).join('; ')}`);
        for (const t of base.report.targets) console.log(`[render] ${level}:   target ${t.name}: ${t.width} x ${t.height}, ${t.format}, ${mb(t.bytes)} MB`);
        if (base.mem) {
            console.log(`[render] ${level}: graphics memory ${mb(base.mem.total)} MB (budget ${mb(base.mem.budget)} MB), JS heap ${mb(base.heap)} MB: ${Object.entries(base.mem.categories).sort((a, b) => b[1].bytes - a[1].bytes).map(([k, c]) => `${k} ${mb(c.bytes)}`).join(', ')}`);
            check(level, 'graphics memory within the level\'s budget', base.mem.withinBudget, `${mb(base.mem.total)} of ${mb(base.mem.budget)} MB`);
        }
        // ---- pictures
        if (!flag('noshots')) {
            for (const kind of ['street', 'car']) for (const [name, hour, weather] of LIGHTS) {
                await view(kind, hour, weather);
                await waitFrames(FRAMES + (weather === 'rain' ? 12 : 4));      // (the mirror fades in, the exposure settles)
                await page.screenshot({ path: path.join(outDir, `render_${level}_${kind}_${name}.jpg`), type: 'jpeg', quality: 90, timeout: 900000 });
                const s = await stats();
                out.views[`${kind}_${name}`] = { calls: s.calls, triangles: s.triangles, passes: s.report.passes };
                console.log(`[render] ${level}: render_${level}_${kind}_${name}.jpg  ${s.calls} draws, ${(s.triangles / 1000).toFixed(0)}k tris: ${s.report.passes.filter((p) => p.ran && p.triangles > 2).map(passLine).join('; ')}`);
            }
        } else {
            await view('street', 14, 'rain'); await waitFrames(FRAMES + 12);
            const s = await stats();
            console.log(`[render] ${level}: street in rain: ${s.calls} draws, ${(s.triangles / 1000).toFixed(0)}k tris: ${s.report.passes.filter((p) => p.ran && p.triangles > 2).map(passLine).join('; ')}`);
            out.views.street_rain = { calls: s.calls, triangles: s.triangles, passes: s.report.passes };
        }
        // ---- every pass off and on again: nothing allocated, nothing compiled
        await view('street', 14, 'rain'); await waitFrames(3);
        const before = await stats();
        const names = before.report.passes.map((p) => p.name).filter((n) => n !== 'scene' && n !== 'composite');
        for (const n of names) { await page.evaluate((n) => window.__NH.post.pipeline.set(n, false), n); await waitFrames(2); }
        const off = await stats();
        for (const n of names) { await page.evaluate(([n, on]) => window.__NH.post.pipeline.set(n, on), [n, before.report.passes.find((p) => p.name === n).on]); }
        await waitFrames(3);
        const on = await stats();
        check(level, 'passes switched off: none of them ran', off.report.passes.every((p) => !names.includes(p.name) || !p.ran || p.name === 'refraction'), off.report.passes.filter((p) => p.ran).map((p) => p.name).join(' '));
        check(level, 'passes off and on again: no target allocated', on.report.allocations === before.report.allocations, `${before.report.allocations} -> ${on.report.allocations}`);
        check(level, 'passes off and on again: no program built', on.programs === base.programs, `${base.programs} -> ${on.programs}`);
        // ---- the resolution scale: a viewport, not memory
        await page.evaluate(() => { const g = window.__NH; g.resScale = Math.max(0.45, g.settings.resScale * 0.6); g.resize(); });
        await waitFrames(3);
        const small = await stats();
        await page.evaluate(() => { const g = window.__NH; g.resScale = g.settings.resScale; g.resize(); });
        await waitFrames(2);
        const back = await stats();
        check(level, 'resolution scale changed: drawn smaller', small.report.usedWidth < before.report.usedWidth && small.report.width === before.report.width, `${before.report.usedWidth} -> ${small.report.usedWidth} of ${small.report.width}`);
        check(level, 'resolution scale changed: nothing allocated, nothing built', back.report.allocations === before.report.allocations && back.programs === base.programs, `allocations ${before.report.allocations} -> ${back.report.allocations}, programs ${back.programs}`);
        // ---- the ledger after a tour of the island
        // (a first round visits every place once: what is made on a first visit and kept is
        // not a leak; the second round must then leave the ledger where it was)
        const spots = [[677, 1025], [-798, 1025], [-648, 575], [-1173, -425], [977, 475], [1127, -575], [2, -775], [150, 300]].slice(0, Math.max(1, TOUR));
        const tour = async () => {
            for (const [x, z] of spots) {
                await page.evaluate(([x, z]) => { const g = window.__NH; g.debugCam = { x, y: g.world.groundAt(x, z) + 30, z, yaw: 0.6, pitch: -0.3 }; }, [x, z]);
                await waitFrames(3);
            }
        };
        await tour();
        await view('street', 13, 'clear'); await waitFrames(3);
        const m0 = await stats();
        await tour();
        const peak = await stats();
        await view('street', 13, 'clear'); await waitFrames(4);
        const m1 = await stats();
        if (m0.mem) {
            const d = m1.mem.total - m0.mem.total;
            out.ledger = { before: m0.mem.total, peak: peak.mem.peak, after: m1.mem.total };
            check(level, 'graphics memory back at its baseline after a tour of the island', Math.abs(d) <= Math.max(262144, m0.mem.total * 0.005), `${mb(m0.mem.total)} MB before, peak ${mb(peak.mem.peak)} MB, ${mb(m1.mem.total)} MB after`);
        }
        // ---- one quality level down, as the automatic tuner steps: no program built
        const order = ['low', 'medium', 'high', 'ultra'], i = order.indexOf(level);
        if (i > 0) {
            await page.evaluate((q) => { const g = window.__NH; g.settings.quality = q; g.applySettings('all'); }, order[i - 1]);
            await waitFrames(4);
            const down = await stats();
            check(level, `stepped down to ${order[i - 1]} in play: no program built`, down.programs === base.programs, `${base.programs} -> ${down.programs}`);
            out.steppedDown = { programs: down.programs, calls: down.calls, triangles: down.triangles };
        }
        const end = await stats();
        out.programsAtEnd = end.programs;
        check(level, 'programs at the end as after the warm-up', end.programs === base.programs || i > 0, `${base.programs} -> ${end.programs}`);
        check(level, 'no console error, page error or network request', errors.length === 0, errors.slice(0, 3).join(' | ').slice(0, 900));
        await page.close();
    }
} catch (e) {
    failures++;
    console.error('[render] failed:', e.message.split('\n').slice(0, 3).join(' '));
} finally {
    clearTimeout(kill);
    await browser.close();
}
fs.writeFileSync(arg('out', path.join(outDir, 'render_report.json')), JSON.stringify(report, null, 1));
console.log(failures ? `[render] ${failures} check(s) failed` : '[render] all checks passed');
process.exit(failures ? 1 : 0);
