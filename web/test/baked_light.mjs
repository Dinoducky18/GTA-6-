// Baked building lighting (round 12, world/bakelight.js): before / after pictures and the
// measurements that go with them.
//
//   node web/test/baked_light.mjs [--quality high] [--places downtown,miami,keys] [--hours day,dusk,night]
//        [--w 1280 --h 720] [--settle 14] [--html web/dist/SBS-SandboxSimulator-lite.html] [--shots 1]
//
// For each place and hour the same frame is drawn twice: the bake off (uBkOn = 0, the look
// before round 12) and on. Pictures: web/test/shots/r12-look/bake_<place>_<hour>_{before,after}.jpg.
// Checks (each prints ok / FAIL):
//   - the buildings' chunks were baked, with canyons, corners and lamps found, in a few ms a chunk;
//   - the bake changes the picture (the mean brightness of the frame differs; at night it is brighter
//     where the lamps' pools are, by day the street canyons are darker at their foot);
//   - the same draw calls and triangles with the bake on and off (to within the noise of streaming);
//   - no shader program is compiled by switching the bake or by a whole day and night;
//   - no page errors.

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
const html = path.resolve(process.env.NH_HTML || arg('html', path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html')));
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const level = arg('quality', 'high');
const PLACES = arg('places', 'downtown,miami,keys').split(',');
const HOURS = { day: 13, dusk: 19.4, night: 23 };
const hours = arg('hours', 'day,dusk,night').split(',');
const W = Number(arg('w', 1280)), H = Number(arg('h', 720)), SETTLE = Number(arg('settle', 40));
const SHOTS = arg('shots', '1') === '1';
const REPS = Number(arg('reps', 3));      // frame-time samples, bake off and on alternated
const tag = arg('tag', '');
const outDir = path.join(here, 'shots', 'r12-look');
fs.mkdirSync(outDir, { recursive: true });

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
const kill = setTimeout(() => { console.error('[bake] timed out'); process.exit(3); }, Number(arg('minutes', 50)) * 60000);
let fails = 0;
const check = (ok, what) => { console.log(`[bake] ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails++; };
try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); });
    await page.addInitScript((s) => {
        try {
            s.device = { v: 1, raw: '', ms: 5, tier: 4, base: 4, chosen: {}, stepped: null };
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
    const hasBake = await page.evaluate(() => !!window.__NH_BAKE && !!window.__NH.world.city.buildings.geometry.attributes.aBake);
    check(hasBake, 'the buildings carry the baked attributes (aBake, aBakeB)');
    // the brightness of a picture (mean of the whole frame and of its lower third, 0..255)
    const luma = async (buf) => page.evaluate(async (b64) => {
        const img = new Image(); img.src = 'data:image/jpeg;base64,' + b64; await img.decode();
        const c = document.createElement('canvas'); c.width = 160; c.height = 90; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 160, 90);
        const d = x.getImageData(0, 0, 160, 90).data; let a = 0, lo = 0, nl = 0;
        for (let i = 0; i < d.length; i += 4) { const l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; a += l; if (i / 4 >= 160 * 60) { lo += l; nl++; } }
        return { all: +(a / (d.length / 4)).toFixed(1), low: +(lo / nl).toFixed(1) };
    }, buf.toString('base64'));
    const frameStats = () => page.evaluate(() => {
        const g = window.__NH, r = g.post.pipeline ? g.post.pipeline.report() : null, sc = r ? r.passes.find((p) => p.name === 'scene') : null;
        return { calls: sc ? sc.calls : g.renderer.info.render.calls, tris: sc ? sc.triangles : g.renderer.info.render.triangles, sceneCpu: sc ? sc.cpuMs : -1, programs: g.renderer.info.programs.length, heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : -1, boxes: g.world.city.buildings.count };
    });
    const rows = [];
    for (const place of PLACES) {
        const ok = await page.evaluate((place) => {
            const g = window.__NH, plan = g.world.plan, w = g.world;
            let cx, cz, yaw, y;
            if (place === 'keys') {
                // Duval Street in Key West (lattice line 14), looking along it
                const e = plan.edgeAt(14, 328, false) || plan.edgeAt(14, 330, false);
                if (!e) return false;
                const A = plan.nodes[e.a], B = plan.nodes[e.b];
                cx = A.x + 1.5; cz = A.z + 3; yaw = Math.atan2(B.x - A.x, B.z - A.z); y = w.groundAt(cx, cz) + 1.8;
            } else if (place === 'miami') {
                // Brickell Avenue, looking north
                const where = (lat, lon) => [-5063 + (lon + 80.232) * 100303.4, 6600 + (25.815 - lat) * 110784.4];
                const [x, z] = where(25.7612, -80.1922), [tx, tz] = where(25.7700, -80.1900);
                let best = null;
                for (const e of plan.edges) { if (!e.miami || e.name !== 'Brickell Avenue') continue; const A = plan.nodes[e.a], B = plan.nodes[e.b]; const d = Math.hypot((A.x + B.x) / 2 - x, (A.z + B.z) / 2 - z); if (!best || d < best.d) best = { A, B, d }; }
                if (!best) return false;
                let { A, B } = best; if ((B.x - A.x) * (tx - x) + (B.z - A.z) * (tz - z) < 0) [A, B] = [B, A];
                const l = Math.hypot(B.x - A.x, B.z - A.z), ux = (B.x - A.x) / l, uz = (B.z - A.z) / l;
                cx = A.x + ux * l * 0.2 - uz * 2.5; cz = A.z + uz * l * 0.2 + ux * 2.5; yaw = Math.atan2(ux, uz); y = Math.max(0, w.groundAt(cx, cz)) + 2.2;
            } else {
                // Downtown: a street of the core, as night.mjs's city view
                const nr = plan.nearestRoad(2, 625, 900), e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b];
                const len = Math.hypot(B.x - A.x, B.z - A.z) || 1;
                cx = A.x + (B.x - A.x) * 0.22 - (B.z - A.z) / len * 2.4; cz = A.z + (B.z - A.z) * 0.22 + (B.x - A.x) / len * 2.4;
                yaw = Math.atan2(B.x - A.x, B.z - A.z); y = w.groundAt(cx, cz) + 1.9;
            }
            if (g.mode === 'drive' && g.vehicle) { const bx = cx - Math.sin(yaw) * 30, bz = cz - Math.cos(yaw) * 30; g.vehicle.place(bx, w.groundAt(bx, bz), bz, yaw); }
            g.debugCam = { x: cx, y, z: cz, yaw, pitch: 0.04 };
            g.settings.dayMinutes = 100000;
            w.weather.setting = 'clear'; w.weather.set('clear', true); w.weather.wet = 0;
            for (const id of ['hud', 'minimap', 'toasts', 'messages']) { const el = document.getElementById(id); if (el) el.style.visibility = 'hidden'; }
            return true;
        }, place);
        if (!ok) { check(false, `${place}: could not place the camera`); continue; }
        await waitFrames(SETTLE);
        // (the bake runs after the chunks are up, a slice a frame: wait for its queue to empty)
        // (the chunks within 400 m of the camera: the queue bakes the nearest first; the far skyline follows over many frames)
        await page.waitForFunction(() => { const g = window.__NH, q = g.world.city.bakeQ, c = g.camera.position; return !q || !q.some((ch) => Math.hypot(ch.cx - c.x, ch.cz - c.z) < 400 + (ch.rad || 0)); }, null, { timeout: 1800000, polling: 500 });
        await waitFrames(4);
        for (const h of hours) {
            await page.evaluate((hr) => { window.__NH.hour = hr; }, HOURS[h]);
            await waitFrames(6);
            const res = {};
            // (the world held still while the two frames are taken: the same cars, people and chunks in both)
            await page.evaluate(() => { window.__NH.timeScale = 1e-6; });
            await waitFrames(8);
            for (const on of [0, 1]) {
                await page.evaluate((on) => { window.__NH_BAKE.BAKE.uBkOn.value = on; }, on);
                await waitFrames(4);
                const st = await frameStats();
                const buf = await page.screenshot({ type: 'jpeg', quality: 86, timeout: 900000, ...(SHOTS ? { path: path.join(outDir, `bake${tag}_${place}_${h}_${on ? 'after' : 'before'}.jpg`) } : {}) });
                res[on] = { ...st, luma: await luma(buf) };
            }
            // the time of a frame, bake off and on, alternated (software rendering: the graphics work is done by the processor,
            // so the difference is a rough measure of what the bake adds per pixel; not a figure for a real graphics chip)
            const ms = { 0: [], 1: [] };
            for (let rep = 0; rep < REPS; rep++) for (const on of [0, 1]) {
                await page.evaluate((on) => { window.__NH_BAKE.BAKE.uBkOn.value = on; }, on);
                await waitFrames(2);
                const t = await page.evaluate(async () => { const g = window.__NH, f0 = g.stats.frames, t0 = performance.now(); while (g.stats.frames < f0 + 8) await new Promise((r) => setTimeout(r, 5)); return (performance.now() - t0) / 8; });
                ms[on].push(t);
            }
            const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
            res[0].frameMs = +med(ms[0]).toFixed(1); res[1].frameMs = +med(ms[1]).toFixed(1);
            console.log(`[bake] ${place} ${h}: frame time (software rendering) bake off ${res[0].frameMs} ms, on ${res[1].frameMs} ms`);
            await page.evaluate(() => { window.__NH.timeScale = 0; window.__NH_BAKE.BAKE.uBkOn.value = 1; });
            const row = { place, hour: h, before: res[0], after: res[1] };
            rows.push(row);
            console.log(`[bake] ${place} ${h}: draws ${res[0].calls} -> ${res[1].calls}, triangles ${res[0].tris} -> ${res[1].tris}, scene script ms ${res[0].sceneCpu} -> ${res[1].sceneCpu}, brightness all ${res[0].luma.all} -> ${res[1].luma.all}, lower third ${res[0].luma.low} -> ${res[1].luma.low}, buildings drawn ${res[1].boxes}`);
            check(Math.abs(res[0].calls - res[1].calls) <= 2,      // (chunks still stream in while the frame is held; the bake is one uniform and adds no draw)
                 `${place} ${h}: the same draw calls with the bake on and off, to within 2 of streaming (${res[0].calls} / ${res[1].calls})`);
            check(Math.abs(res[0].tris - res[1].tris) <= Math.max(50, res[0].tris * 0.05),      // (near detail still streams in between the two frames; a uniform cannot change geometry)
                 `${place} ${h}: the same triangles (${res[0].tris} / ${res[1].tris})`);
            check(Math.abs(res[0].luma.all - res[1].luma.all) > 0.15 || Math.abs(res[0].luma.low - res[1].luma.low) > 0.15, `${place} ${h}: the bake changes the picture`);
        }
    }
    await page.evaluate(() => { window.__NH_BAKE.BAKE.uBkOn.value = 1; });
    const S = await page.evaluate(() => ({ ...window.__NH_BAKE.BAKE_STATS }));
    console.log(`[bake] baked ${S.chunks} chunks, ${S.boxes} buildings in ${S.ms.toFixed(1)} ms (${(S.ms / Math.max(1, S.chunks)).toFixed(2)} ms a chunk, ${(S.ms * 1000 / Math.max(1, S.boxes)).toFixed(1)} us a building); walls with a building across ${S.canyons}, with an inside corner ${S.corners}, with a lamp ${S.lamps}`);
    check(S.chunks > 0 && S.boxes > 0, 'chunks were baked');
    check(S.canyons > 0 && S.lamps > 0 && S.corners > 0, 'canyons, corners and lamps were found');
    console.log(`[bake] the bake ran in ${S.slices} slices, the longest ${S.maxSlice.toFixed(2)} ms`);
    check(S.maxSlice < 2.5, `no slice of the bake is long (longest ${S.maxSlice.toFixed(2)} ms; it runs outside the streaming's 2.5 ms budget, 0.8 ms a frame at most)`);
    check(S.ms / Math.max(1, S.chunks) < 25, `a chunk bakes in under 25 ms of script on this machine (${(S.ms / Math.max(1, S.chunks)).toFixed(2)} ms)`);
    // a whole day and night, an hour a few frames: nothing may be compiled
    for (let h = 0; h < 24; h += 2) { await page.evaluate((hr) => { window.__NH.hour = hr; window.__NH_BAKE.BAKE.uBkOn.value = hr % 4 ? 1 : 0; }, h); await waitFrames(2); }
    await page.evaluate(() => { window.__NH_BAKE.BAKE.uBkOn.value = 1; });
    const programs1 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
    check(programs1 === programs0, `programs after switching the bake and a day and night: ${programs1} (at the start of play ${programs0})`);
    fs.writeFileSync(path.join(outDir, `bake${tag}_${level}.json`), JSON.stringify({ level, html: path.basename(html), rows, stats: S, programs0, programs1 }, null, 1));
    if (errors.length) { console.log(`[bake] page errors: ${errors.slice(0, 4).join(' | ')}`); fails++; }
} catch (e) {
    console.error('[bake] failed:', e.message.split('\n').slice(0, 3).join(' '));
    fails++;
} finally {
    clearTimeout(kill);
    await browser.close();
}
console.log(`[bake] ${fails ? `${fails} FAILED` : 'all passed'}`);
process.exit(fails ? 1 : 0);
