// Miami by day and by night: Coral Gables (the old downtown), Little Haiti (the old town)
// and Key Biscayne (the beach with the big wheel), the pictures to look at (data/miami.js,
// world/districts, render/neon.js); --places sobe,brickell for the coastal ring.
// Made from night.mjs: the same camera on the nearest road, looking along it.
//
//   node web/test/miami_look.mjs [--quality low] [--places gables,haiti,biscayne,kendall]
//        [--hours day,night] [--w 640 --h 360] [--settle 14]
//
// Pictures: web/test/shots/miami_<level>_<place>_<hour>.jpg. Printed: the district and the
// street the camera stands in (they must be Miami's names), the signs near by, the draw
// calls, and the shader programs at the start and after a day and night (no growth).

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
const html = path.resolve(arg('html', path.join(here, '..', 'dist', 'NeonHarbor-lite.html')));
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const level = arg('quality', 'low');
const PLACES = arg('places', 'gables,haiti,biscayne').split(',');
const HOURS = { day: 13, dusk: 19.4, night: 23 };
const hours = arg('hours', 'day,night').split(',');
const W = Number(arg('w', 640)), H = Number(arg('h', 360)), SETTLE = Number(arg('settle', 14));
const outDir = path.join(here, 'shots');
fs.mkdirSync(outDir, { recursive: true });
// where: a district's seed point (world/plan.js DISTRICTS), the camera on the nearest road looking along it
// (sobe, brickell: the coastal ring, kept as it was for the real-layout quarter that replaces it)
const WHERE = { gables: [2, 625], haiti: [-648, 575], biscayne: [-798, 1025], kendall: [-4005, -4420], sobe: [-2650, -250], brickell: [-2700, -1250] };

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const kill = setTimeout(() => { console.error('[miami] timed out'); process.exit(3); }, Number(arg('minutes', 50)) * 60000);
let fails = 0;
try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); });
    await page.addInitScript((s) => {
        try {
            let name = '';
            const c = document.createElement('canvas'), gl = c.getContext('webgl2');
            if (gl) { name = String(gl.getParameter(gl.RENDERER) || ''); const l = gl.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); }
            s.device = { v: 1, raw: name, ms: 5, tier: 4, base: 4, chosen: {}, stepped: null };
            for (const k of ['neonharbor.save.v1', 'sbs.save.v1']) localStorage.removeItem(k);
            for (const k of ['neonharbor.settings.v1', 'sbs.settings.v1']) localStorage.setItem(k, JSON.stringify(s));
        } catch (e) { /* the game copes */ }
    }, { quality: level, shadows: !/low/.test(level), autoRes: false, weather: 'clear', traffic: 1, people: 1, softBody: false, fpsCap: 0, manual: { quality: true, autoRes: true, shadows: true } });
    await page.goto(pathToFileURL(html).href, { timeout: 900000 });
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 1800000, polling: 1000 });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal.slice(0, 600)}`);
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 1800000, polling: 500 });
    const waitFrames = async (n) => { const f0 = await page.evaluate(() => window.__NH.stats.frames); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 1800000, polling: 200 }); };
    await waitFrames(3);
    const programs0 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
    console.log(`[miami] ${level}: ${programs0} programs at the start of play`);
    for (const place of PLACES) {
        const [sx, sz] = WHERE[place];
        await page.evaluate(([sx, sz, place]) => {
            const g = window.__NH, plan = g.world.plan;
            let x = sx, z = sz;
            // on the beach: next to the nearest nightlife sign, if the strip is streamed in later the road is enough
            const nr = plan.nearestRoad(x, z, 900), e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b];
            const len = Math.hypot(B.x - A.x, B.z - A.z) || 1;
            const t = 0.35;
            const cx = A.x + (B.x - A.x) * t - (B.z - A.z) / len * 2.4, cz = A.z + (B.z - A.z) * t + (B.x - A.x) / len * 2.4;
            g.debugCam = { x: cx, y: g.world.groundAt(cx, cz) + 1.9, z: cz, yaw: Math.atan2(B.x - A.x, B.z - A.z), pitch: -0.05 };
            g.settings.dayMinutes = 100000;
            g.world.weather.setting = 'clear'; g.world.weather.set('clear', true); g.world.weather.wet = 0;
            const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden';
        }, [sx, sz, place]);
        await waitFrames(SETTLE);          // (the chunks round a new place stream in)
        const where = await page.evaluate(() => { const g = window.__NH, c = g.camera.position; return { d: g.world.districtName(c.x, c.z), c: g.world.countyName(c.x, c.z), s: g.nav.streetAt(c.x, c.z) }; });
        const old = /Port Meridian|Meridian County|Old Quarter|Downtown Core|Brightwater|Cedar Fork/.test(JSON.stringify(where));
        if (old) fails++;
        console.log(`[miami] ${place}: ${old ? 'FAIL' : 'ok  '} ${where.s} · ${where.d} (${where.c})`);
        for (const h of hours) {
            await page.evaluate((hr) => { window.__NH.hour = hr; }, HOURS[h]);
            await waitFrames(5);
            const s = await page.evaluate(() => {
                const g = window.__NH, c = g.camera.position, nl = g.nightLights;
                const neon = g.world.city.F.neon.mesh.count, pools = g.world.city.poolGeo.instanceCount;
                const signs = g.world.nightlifeNear(c.x, c.z, 300).length;
                return { lamps: nl ? nl.stats.lamps : -1, siren: nl ? nl.stats.siren : false, neon, pools, signs, calls: g.renderer.info.render.calls, night: +g.world.sky.night.toFixed(2), moon: g.world.sky.useMoon, phase: +g.world.sky.moonPhase().toFixed(2) };
            });
            console.log(`[miami] ${level} ${place} ${h}: ${s.calls} draws; lamps lit ${s.lamps}, neon signs drawn ${s.neon} (nightlife places within 300 m: ${s.signs}), light pools ${s.pools}, night ${s.night}${s.moon ? `, moonlight (phase ${s.phase})` : ''}`);
            await page.screenshot({ path: path.join(outDir, `miami_${level}_${place}_${h}.jpg`), type: 'jpeg', quality: 88, timeout: 900000 });
        }
    }
    // a whole day and night, an hour a few frames: nothing may be compiled
    for (let h = 0; h < 24; h += 2) { await page.evaluate((hr) => { window.__NH.hour = hr; }, h); await waitFrames(2); }
    const programs1 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
    const ok = programs1 === programs0;
    if (!ok) fails++;
    console.log(`[miami] ${level}: ${ok ? 'ok  ' : 'FAIL'} programs after a day and night: ${programs1} (at the start of play ${programs0})`);
    if (errors.length) { console.log(`[miami] page errors: ${errors.slice(0, 4).join(' | ')}`); fails++; }
} catch (e) {
    console.error('[miami] failed:', e.message.split('\n').slice(0, 3).join(' '));
    fails++;
} finally {
    clearTimeout(kill);
    await browser.close();
}
process.exit(fails ? 1 : 0);
