// Round 30 (graphics): the same views before and after, with their costs.
//
//   NH_HTML=<built file> timeout 3000 node web/test/r30graphics.mjs --tag before|after [--quality low,medium,high,ultra]
//        [--cities miami,newyork,lasvegas] [--lights day,sunset,night,rain] [--views street,car] [--w 960 --h 540]
//        [--noshots] [--fx '{...}'] [--set '{"aa":"smaa"}'] [--empty]
//   --empty: no traffic and no people (the same views without cars parked in front of the camera, for the picture sheets)
//
// For each city and quality level it starts the game with that level held, and for each view and light
//   - takes a picture: web/test/shots/r30graphics/<tag>/<city>_<level>_<view>_<light>.jpg
//   - writes the draw calls, triangles, the frame's wall-clock time on this machine (software drawing:
//     only the difference between before and after means anything) and the graphics memory ledger
//     (render/gpumem.js) to web/test/shots/r30graphics/<tag>/metrics.json
// It fails (exit 1) on a start-up error screen, a page error or console error.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const flag = (name) => process.argv.includes(`--${name}`);
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const TAG = arg('tag', 'after');
const levels = arg('quality', 'low,medium,high,ultra').split(',');
const cities = arg('cities', 'miami').split(',');
const W = Number(arg('w', 960)), H = Number(arg('h', 540));
const ALL_LIGHTS = { day: [13, 'clear'], sunset: [18.7, 'clear'], night: [22, 'clear'], rain: [14, 'rain'] };
const lights = arg('lights', 'day,sunset,night,rain').split(',');
const views = arg('views', 'street,car').split(',');
const fx = arg('fx', '') ? JSON.parse(arg('fx')) : undefined;
const extra = arg('set', '') ? JSON.parse(arg('set')) : {};
const outDir = path.join(here, 'shots', 'r30graphics', TAG);
fs.mkdirSync(outDir, { recursive: true });
const metricsFile = path.join(outDir, 'metrics.json');
const metrics = fs.existsSync(metricsFile) ? JSON.parse(fs.readFileSync(metricsFile, 'utf8')) : {};
metrics.html = path.basename(html);
const PRESET = { low: { resScale: 0.6, shadows: false, drawDistance: 700 }, medium: { resScale: 0.8, shadows: true, drawDistance: 850 }, high: { resScale: 1, shadows: true, drawDistance: 1300 }, ultra: { resScale: 1, shadows: true, drawDistance: 1650 } };
const mb = (b) => +(b / 1048576).toFixed(1);
let failures = 0;

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
try {
    for (const city of cities) for (const level of levels) {
        const key = `${city}_${level}`;
        const page = await browser.newPage({ viewport: { width: W, height: H } });
        page.setDefaultTimeout(1800000);
        const errors = [];
        page.on('console', (m) => { if (m.type() === 'error' && !/favicon|net::ERR/.test(m.text())) errors.push(m.text().slice(0, 600)); });
        page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
        await page.addInitScript((s) => {
            try {
                let name = '';
                const c = document.createElement('canvas'), gl = c.getContext('webgl2');
                if (gl) { name = String(gl.getParameter(gl.RENDERER) || ''); const l = gl.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); }
                s.device = { v: 1, raw: name, ms: 5, tier: 4, base: 4, chosen: {}, stepped: null };
                for (const k of ['neonharbor.save.v1', 'sbs.save.v1']) localStorage.removeItem(k);
                localStorage.setItem('sbs.settings.v1', JSON.stringify(s));
            } catch (e) { /* the game copes */ }
        }, { quality: level, ...PRESET[level], fx, ...extra, autoRes: false, dynRes: 'off', weather: 'clear', traffic: flag('empty') ? 0 : 1, people: flag('empty') ? 0 : 1, softBody: false, fpsCap: 0, frameFloor: 'off',
            manual: { quality: true, resScale: true, shadows: true, drawDistance: true, traffic: true, people: true, effects: true, autoRes: true } });
        const url = pathToFileURL(html).href + (city !== 'miami' ? `?city=${city}` : '');
        await page.goto(url, { timeout: 900000 });
        await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 1800000 });
        const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
        if (fatal) throw new Error(`start-up error screen: ${fatal.slice(0, 800)}`);
        const waitFrames = async (n) => { const f0 = await page.evaluate(() => window.__NH.stats.frames); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 1800000 }); };
        await page.evaluate(() => window.__NH.startGame(false));
        await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 1800000 });
        await waitFrames(3);
        const setView = (kind, hour, weather) => page.evaluate(([kind, hour, weather]) => {
            const g = window.__NH, plan = g.world.plan;
            if (!g.__r30home) { const P = g.playerPos(); g.__r30home = { x: P.x, z: P.z }; }
            if (kind === 'car') {
                const v = g.vehicle || g.ownCar, p = v.pos || v.group.position;
                const f = v.forward ? v.forward(new p.constructor()) : { x: 0, z: 1 };
                const yaw = Math.atan2(f.x, f.z), a = yaw + 2.45, d = 5.4;
                g.debugCam = { x: p.x + Math.sin(a) * d, y: p.y + 1.15, z: p.z + Math.cos(a) * d, yaw: a + Math.PI, pitch: -0.13 };
            } else {
                const h = g.__r30home, nr = plan.nearestRoad(kind === 'street' && !g.cities?.here?.id ? 625 : h.x + 2, kind === 'street' && !g.cities?.here?.id ? 900 : h.z, 600) || plan.nearestRoad(h.x, h.z, 2000);
                const e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b];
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
            const g = window.__NH, m = g.gpuMem ? g.gpuMem.report() : null, r = g.post.report();
            return { calls: g.renderer.info.render.calls, triangles: g.renderer.info.render.triangles, programs: g.renderer.info.programs.length,
                size: `${r.usedWidth}x${r.usedHeight} of ${r.width}x${r.height}`,
                mem: m ? { total: m.total, budget: m.budget, categories: Object.fromEntries(Object.entries(m.categories).map(([k, c]) => [k, c.bytes])) } : null,
                passes: r.passes.filter((p) => p.ran).map((p) => p.name) };
        });
        // wall-clock time of a frame: n frames, each waited for, from the page's own clock
        const frameMs = (n = 8) => page.evaluate((n) => new Promise((res) => {
            const t = []; let last = 0, k = 0;
            const step = (now) => { if (last) t.push(now - last); last = now; if (++k <= n) requestAnimationFrame(step); else { t.sort((a, b) => a - b); res(t[Math.floor(t.length / 2)]); } };
            requestAnimationFrame(step);
        }), n);
        const m = metrics[key] = { views: {} };
        for (const kind of views) for (const L of lights) {
            const [hour, weather] = ALL_LIGHTS[L];
            await setView(kind, hour, weather);
            await waitFrames(8 + (weather === 'rain' ? 12 : 4));
            const ms = await frameMs(6);
            const s = await stats();
            const name = `${city}_${level}_${kind}_${L}`;
            if (!flag('noshots')) await page.screenshot({ path: path.join(outDir, `${name}.jpg`), type: 'jpeg', quality: 88, timeout: 900000 });
            m.views[`${kind}_${L}`] = { calls: s.calls, triangles: s.triangles, ms: +ms.toFixed(1), passes: s.passes };
            if (!m.mem && s.mem) { m.mem = { totalMB: mb(s.mem.total), budgetMB: mb(s.mem.budget), categoriesMB: Object.fromEntries(Object.entries(s.mem.categories).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, mb(v)])) }; m.size = s.size; m.programs = s.programs; }
            console.log(`[r30] ${TAG} ${name}: ${s.calls} draws, ${(s.triangles / 1000).toFixed(0)}k tris, ${ms.toFixed(0)} ms/frame, ${s.mem ? mb(s.mem.total) : '?'} MB; ${s.passes.join(' ')}`);
        }
        if (m.mem) console.log(`[r30] ${TAG} ${key}: graphics memory ${m.mem.totalMB} MB of ${m.mem.budgetMB}: ${JSON.stringify(m.mem.categoriesMB)}`);
        if (errors.length) { failures++; console.log(`[r30] ${key}: FAIL errors: ${errors.slice(0, 3).join(' | ')}`); }
        m.errors = errors.slice(0, 5);
        fs.writeFileSync(metricsFile, JSON.stringify(metrics, null, 1));
        await page.close();
    }
} catch (e) { failures++; console.error('[r30] FAIL', e.message); }
await browser.close();
console.log(`[r30] ${failures ? 'FAIL' : 'ok'}: ${metricsFile}`);
process.exit(failures ? 1 : 0);
