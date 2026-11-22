// The weather and the disasters on their own, in Chromium. Short runs: each takes a few
// minutes at most on a loaded machine, because the game is not drawn while only its logic
// is being checked (game.noDraw) and the window is small.
//
//   node web/test/weather.mjs                       all the checks of lib/weather_checks.mjs (the smoke test runs the same ones)
//   node web/test/weather.mjs --parts=state,rain    some of them: state, rain, snow, tornado, hurricane, earthquake, flood, wildfire, blizzard
//   node web/test/weather.mjs --gallery --only=kinds   pictures for looking at: kinds, effects, night, tornado, hurricane, earthquake, flood, wildfire, blizzard
//   node web/test/weather.mjs --perf [quality]      draw calls and triangles: a clear day, heavy rain, snow, a tornado at 200 m, a flood
//   node web/test/weather.mjs --hitch               the longest frame (script time) when a thunderstorm starts and when a tornado passes
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html tests the lite build; NH_SHOTS=dir puts the pictures there
//
// It starts a new game with settings of its own (it does not reload the page, so it may
// write them before the page loads). Exit code 0 when every check passes.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { weatherChecks } from './lib/weather_checks.mjs';
import { runWeatherTests } from './weather.test.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator.html');
const shots = process.env.NH_SHOTS ? path.resolve(process.env.NH_SHOTS) : path.join(here, 'shots');
const args = process.argv.slice(2);
const arg = (name) => { const a = args.find((x) => x.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3) : ''; };
const mode = args.includes('--perf') ? 'perf' : args.includes('--gallery') ? 'gallery' : args.includes('--hitch') ? 'hitch' : 'checks';
const quality = args.find((a) => ['low', 'medium', 'high', 'ultra'].includes(a)) || 'low';
const big = mode === 'gallery';
fs.mkdirSync(shots, { recursive: true });
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs first`); process.exit(2); }
const log = (...a) => console.log('[weather]', ...a);
const problems = [];
const check = (ok, what) => { if (!ok) problems.push(what); };
const deadline = setTimeout(() => { console.error('[weather] timed out'); process.exit(3); }, 12 * 60 * 1000);

if (mode === 'checks' && !arg('parts')) {
    const r = runWeatherTests((s) => log(s));
    for (const f of r.fails) problems.push('simulation: ' + f);
}
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let exitCode = 0;
try {
    const page = await browser.newPage({ viewport: big ? { width: 640, height: 360 } : { width: 480, height: 270 } });
    await page.addInitScript(([quality, res]) => {
        // (marked as chosen by hand, so that the game does not measure the device and choose for itself)
        try {
            localStorage.removeItem('sbs.save.v1');
            localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality, resScale: res, shadows: false, drawDistance: quality === 'low' ? 700 : 1200, autoRes: false, weather: 'clear', disasters: 'off', traffic: 1, people: 1, effects: 'full', tuned: 1,
                manual: { quality: true, resScale: true, shadows: true, drawDistance: true, autoRes: true, traffic: true, people: true, effects: true } }));
        } catch (e) { /* nothing stored: the defaults */ }
    }, [quality, big ? 0.8 : 0.4]);
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('request', (r) => { if (!/^(file|data|blob):/i.test(r.url())) problems.push(`network request: ${r.url()}`); });
    const t0 = Date.now();
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal}`);
    await page.evaluate(() => { window.__NH.noDraw = true; });
    await page.evaluate(() => document.getElementById('btn-play').click());      // (the window is small: the button may be off it)
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    log(`playing after ${((Date.now() - t0) / 1000).toFixed(0)} s, quality ${await page.evaluate(() => window.__NH.quality.name)}`);
    const waitFrames = async (n) => { const f0 = await page.evaluate(() => window.__NH.stats.frames); await page.waitForFunction((f) => window.__NH.stats.frames >= f || window.__NH.stopped, f0 + n, { timeout: 240000 }); };
    // so many seconds of game time, drawn or not
    const run = async (secs, draw = false, frames = 2) => {
        const at = await page.evaluate((draw) => { const g = window.__NH; g.noDraw = !draw; return [g.realTime, g.stats.frames]; }, draw);
        await page.waitForFunction(([t, f, secs, frames]) => { const g = window.__NH; return g.stopped || (g.realTime >= t + secs && g.stats.frames >= f + frames); }, [at[0], at[1], secs, frames], { timeout: 240000 });
    };
    // (in the small window the HUD would cover the picture: the gallery's pictures are taken without it)
    const shot = async (name) => { if (big) await page.evaluate(() => { document.getElementById('hud').style.visibility = 'hidden'; }); await run(0, true, 3); await page.screenshot({ path: path.join(shots, `${name}.png`), timeout: 120000 }); await page.evaluate(() => { window.__NH.noDraw = true; }); log(`shot ${name}.png`); };
    const info = () => page.evaluate(() => { const g = window.__NH, i = g.renderer.info.render; return { draws: i.calls, tris: i.triangles, programs: g.renderer.info.programs ? g.renderer.info.programs.length : 0, particles: g.wx.fx.alive, cars: g.traffic.agents.length, physics: g.vehicles.length, people: g.peds.list.length }; });
    const hold = (kind, hour = 13) => page.evaluate(([kind, hour]) => { const g = window.__NH, w = g.world.weather; g.hour = hour; g.settings.dayMinutes = 48; w.setting = kind; w.set(kind, true); }, [kind, hour]);
    const camAt = (dy, back, pitch, yaw = 0) => page.evaluate(([dy, back, pitch, yaw]) => { const g = window.__NH, p = g.playerPos(); g.debugCam = { x: p.x - Math.sin(yaw) * back, y: p.y + dy, z: p.z - Math.cos(yaw) * back, yaw, pitch }; }, [dy, back, pitch, yaw]);
    await run(0.5);

    if (mode === 'checks') {
        await weatherChecks(page, { check, log, parts: arg('parts') ? arg('parts').split(',') : null });
    } else if (mode === 'gallery') {
        const { weatherGallery } = await import('./lib/weather_gallery.mjs');
        await weatherGallery(page, { log, waitFrames, run, shot, hold, camAt, only: arg('only') });
    } else if (mode === 'hitch') {
        // ---- the longest frame: the script time of every frame (the game's whole frame
        // function; nothing is drawn, so this is the game's own code) and, inside it, the
        // time spent in the weather's and the disasters' code
        await page.evaluate(() => {
            const g = window.__NH, rec = g.wxHitch = { frame: [], wx: [] };
            let wx = 0;
            const wrap = (o, name) => { const f = o[name].bind(o); o[name] = (...a) => { const t = performance.now(); const r = f(...a); wx += performance.now() - t; return r; }; };
            wrap(g.wx, 'update'); wrap(g.world.weather, 'update'); wrap(g.world.weather, 'after');
            // (and what the long ones are made of: waking a parked car into a physics car, a blow to a car, a thing knocked loose, the forecast)
            const parts = rec.parts = {}; let cur = {};
            const part = (o, name, label) => { const f = o[name].bind(o); o[name] = (...a) => { const t = performance.now(); const r = f(...a); cur[label] = (cur[label] || 0) + performance.now() - t; return r; }; };
            part(g, 'spawnCar', 'spawnCar'); part(g, 'onProp', 'onProp'); part(g.disasters, 'hitCar', 'hitCar'); part(g.disasters, 'fell', 'fell'); part(g.wx.forecast, 'update', 'forecast'); part(g.wx.people, 'update', 'people'); part(g.wx.fx, 'update', 'particles'); part(g.world.weather.cover, 'update', 'cover'); part(g.world.weather.precip, 'update', 'precip');
            rec.take = () => { const c = cur; cur = {}; return c; };
            const frame = g.frame.bind(g);
            rec.worst = { wx: 0, of: {} };
            g.frame = () => { wx = 0; const t = performance.now(); frame(); rec.frame.push(performance.now() - t); rec.wx.push(wx); const c = rec.take(); if (wx > rec.worst.wx) rec.worst = { wx, of: c }; };
            g.disasters.testNoHurt = true; g.noDraw = true;
        });
        const take = async (label, secs) => {
            await page.evaluate(() => { const r = window.__NH.wxHitch; r.frame.length = 0; r.wx.length = 0; r.worst = { wx: 0, of: {} }; });
            await run(secs, false, 30);
            const r = await page.evaluate(() => { const r = window.__NH.wxHitch, s = (a) => a.slice().sort((x, y) => x - y); const f = s(r.frame), w = s(r.wx); return { n: f.length, fmed: f[f.length >> 1], f99: f[Math.floor(f.length * 0.99)], fmax: f[f.length - 1], wmed: w[w.length >> 1], w99: w[Math.floor(w.length * 0.99)], wmax: w[w.length - 1], of: Object.entries(r.worst.of).filter((e) => e[1] > 0.5).map((e) => `${e[0]} ${e[1].toFixed(1)}`).join(', ') }; });
            log(`${label}: ${r.n} frames; whole frame script time median ${r.fmed.toFixed(1)} ms, 99th percentile ${r.f99.toFixed(1)} ms, longest ${r.fmax.toFixed(1)} ms; of that weather and disaster code median ${r.wmed.toFixed(2)} ms, 99th percentile ${r.w99.toFixed(1)} ms, longest ${r.wmax.toFixed(2)} ms${r.of ? ' (made of: ' + r.of + ' ms)' : ''}`);
            return r;
        };
        await page.evaluate(() => { const g = window.__NH, w = g.world.weather; g.hour = 15; w.season = 'summer'; w.setting = 'clear'; w.set('clear', true); });
        await run(2);
        await take('clear day (for comparison)', 6);
        // a thunderstorm starts: the setting is changed (not at once), and the first bolt strikes near by
        await page.evaluate(() => { window.__NH.world.weather.setting = 'storm'; });
        const a = await take('a thunderstorm starts', 8);
        await page.evaluate(() => { const g = window.__NH, w = g.world.weather, c = g.camera.position; w.strike(c.x + 120, c.z + 200); });
        const b = await take('  and its first lightning', 4);
        // a tornado passes close to the player
        await page.evaluate(() => { const g = window.__NH, p = g.playerPos(); g.disasters.trigger('tornado', { warn: 1, x: p.x, z: p.z, dist: 150, speed: 12, miss: 30, life: 28 }); });
        const c = await take('a tornado passes', 26);
        const st = await page.evaluate(() => { const g = window.__NH, d = g.disasters; return { active: d.active.map((x) => x.kind + ':' + x.phase + ' ' + JSON.stringify(x.harm)), npc: g.vehicles.filter((v) => v.npc).length }; });
        log(`  ${JSON.stringify(st)}`);
        console.log(`\nlongest frame, script time (nothing drawn): thunderstorm starting ${Math.max(a.fmax, b.fmax).toFixed(1)} ms (weather code ${Math.max(a.wmax, b.wmax).toFixed(2)} ms), tornado passing ${c.fmax.toFixed(1)} ms (weather and disaster code ${c.wmax.toFixed(2)} ms)`);
    } else {
        // ---- the numbers: the same camera for all of them, a few drawn frames each
        const rows = [];
        const measure = async (label, secs = 1.5) => { await run(secs); await run(0, true, 4); const s = await info(); rows.push({ label, ...s }); log(`${label}: ${s.draws} draw calls, ${s.tris} triangles, ${s.programs} shader programs, ${s.particles} particles, ${s.cars} traffic, ${s.physics} physics vehicles, ${s.people} people`); };
        const tidy = () => page.evaluate(() => { const g = window.__NH; g.disasters.endAll(); for (const v of g.vehicles.slice()) if (v.npc) g.removeVehicle(v); });
        for (const view of arg('view') === 'above' ? [['above', 60, 120, -0.35]] : arg('view') === 'street' ? [['street', 2.2, 9, -0.08]] : [['street', 2.2, 9, -0.08], ['above', 60, 120, -0.35]]) {
            await camAt(view[1], view[2], view[3]);
            await page.evaluate(() => { window.__NH.world.weather.season = 'summer'; });
            await hold('clear'); await measure(`${view[0]}: clear day`);
            await hold('storm'); await measure(`${view[0]}: heavy rain`, 4);
            await page.evaluate(() => { window.__NH.world.weather.season = 'winter'; });
            await hold('snow'); await measure(`${view[0]}: snow`, 4);
            await page.evaluate(() => { window.__NH.world.weather.season = 'summer'; });
            await hold('overcast');
            await page.evaluate(() => { const g = window.__NH, c = g.debugCam; g.disasters.testNoHurt = true; g.disasters.trigger('tornado', { warn: 0.5, x: c.x, z: c.z + 200, dist: 0.1, speed: 0.01, life: 400, miss: 0 }); });
            await measure(`${view[0]}: tornado at 200 m`, 9);
            await tidy(); await run(0.3);
            await page.evaluate(() => { window.__NH.disasters.trigger('flood', { warn: 0.5, rise: 4, hold: 600 }); });
            await measure(`${view[0]}: flood`, 6);
            await tidy(); await run(0.3);
        }
        console.log('\n| View | Draw calls | Triangles | Programs | Particles |\n| --- | --- | --- | --- | --- |');
        for (const r of rows) console.log(`| ${r.label} | ${r.draws} | ${r.tris.toLocaleString('en-US')} | ${r.programs} | ${r.particles} |`);
    }
    const stopped = await page.evaluate(() => (window.__NH.stopped ? document.getElementById('fatal').innerText : null));
    if (stopped) problems.push(`the game stopped: ${stopped}`);
} catch (e) {
    problems.push(`test failed to run: ${e.message}`);
} finally {
    await browser.close();
    clearTimeout(deadline);
}
if (problems.length) { exitCode = 1; for (const p of problems) console.error('[weather] FAIL:', p); }
log(problems.length ? `${problems.length} problem(s)` : 'all checks passed');
process.exit(exitCode);
