// The graphics audit: the same ten scenes at Very low, Low, Medium and High, a picture of
// each and what it costs, so that a change to the picture can be judged on screen and on
// the numbers, before and after.
//
//   node web/test/gfx_look.mjs [--html web/dist/SBS-SandboxSimulator.html] [--levels verylow,low,medium,high]
//        [--scenes street_noon,...] [--tag after] [--w 640 --h 360] [--settle 10] [--json out.json]
//
// Scenes: street_noon street_dusk street_night street_rain country sea skyline car character
// interior sunset_sky. Pictures: web/test/shots/gfx_<tag>_<level>_<scene>.jpg. Printed (and
// written to the json): per scene the draw calls, triangles, programs, texture memory, the
// scene's drawn size, the script time of the frame (the pass times of the pipeline) and a
// model of the pixel cost: sum over the passes of (pixels written x its weight), in
// millions of "scene-pixel equivalents" (the weights are the README's full-screen-pass
// equivalents; the scene pass is weighed by 2.2 for overdraw). It is a model; the real
// graphics time is the GPU readout of the frame counter (settings, device state).
// Software rendering is slow: a full build at 640 x 360 takes a few seconds a frame.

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
const html = path.resolve(arg('html', path.join(here, '..', 'dist', 'SBS-SandboxSimulator.html')));
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs first`); process.exit(2); }
const LEVELS = arg('levels', 'verylow,low,medium,high').split(',');
const ALL = ['street_noon', 'street_dusk', 'street_night', 'street_rain', 'country', 'sea', 'skyline', 'car', 'character', 'interior', 'sunset_sky', 'harbour'];
const SCENES = arg('scenes', ALL.join(',')).split(',');
const TAG = arg('tag', 'now');
const W = Number(arg('w', 640)), H = Number(arg('h', 360)), SETTLE = Number(arg('settle', 10));
const outDir = path.join(here, 'shots');
fs.mkdirSync(outDir, { recursive: true });
const results = {};

for (const level of LEVELS) {
    const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
    const kill = setTimeout(() => { console.error('[gfx] timed out'); process.exit(3); }, Number(arg('minutes', 80)) * 60000);
    try {
        const page = await browser.newPage({ viewport: { width: W, height: H } });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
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
        // (the tuner and the floor must not change the quality being measured)
        await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } g.settings.autoRes = false; g.settings.dayMinutes = 100000; const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden'; });
        const waitFrames = async (n) => { const f0 = await page.evaluate(() => window.__NH.stats.frames); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 1800000, polling: 200 }); };
        await waitFrames(3);
        const programs0 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
        results[level] = { programsAtStart: programs0, scenes: {} };
        for (const scene of SCENES) {
            await page.evaluate((scene) => {
                const g = window.__NH, plan = g.world.plan, T = {};
                // the camera on the nearest road to a point, looking along it
                const road = (sx, sz, t, side, h) => {
                    const nr = plan.nearestRoad(sx, sz, 900), e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b];
                    const len = Math.hypot(B.x - A.x, B.z - A.z) || 1;
                    const cx = A.x + (B.x - A.x) * t - (B.z - A.z) / len * side, cz = A.z + (B.z - A.z) * t + (B.x - A.x) / len * side;
                    return { x: cx, y: g.world.groundAt(cx, cz) + h, z: cz, yaw: Math.atan2(B.x - A.x, B.z - A.z), pitch: -0.04 };
                };
                // the direction with the most open sea from a point
                const seaward = (x, z, r) => {
                    let best = 0, bestN = -1;
                    for (let k = 0; k < 24; k++) {
                        const a = k / 24 * Math.PI * 2; let n = 0;
                        for (let d = 40; d <= r; d += 40) { const px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; if (g.world.groundAt(px, pz) < g.world.waterLevelAt(px, pz) - 0.2) n++; }
                        if (n > bestN) { bestN = n; best = a; }
                    }
                    return best;
                };
                const set = (hour, weather) => {
                    g.hour = hour;
                    g.world.weather.setting = weather; g.world.weather.set(weather, true);
                    g.world.weather.wet = weather === 'rain' ? 1 : 0;
                };
                const city = [2, 625], country = [5100, -2700], beach = [-2650, -250];
                if (scene.startsWith('street_')) {
                    g.debugCam = road(city[0], city[1], 0.22, 2.4, 1.9);
                    set({ street_noon: 13, street_dusk: 19.4, street_night: 23, street_rain: 14 }[scene], scene === 'street_rain' ? 'rain' : 'clear');
                } else if (scene === 'country') {
                    g.debugCam = road(country[0], country[1], 0.35, 2.4, 1.9); set(11, 'clear');
                } else if (scene === 'sea') {
                    const a = seaward(beach[0], beach[1], 900);
                    let d = 0; while (d < 900 && g.world.groundAt(beach[0] + Math.sin(a) * d, beach[1] + Math.cos(a) * d) > g.world.waterLevelAt(beach[0], beach[1]) + 0.3) d += 4;
                    const x = beach[0] + Math.sin(a) * Math.max(0, d - 14), z = beach[1] + Math.cos(a) * Math.max(0, d - 14);
                    g.debugCam = { x, y: Math.max(g.world.groundAt(x, z), 0) + 2.6, z, yaw: a, pitch: -0.03 }; set(15, 'clear');
                } else if (scene === 'harbour') {
                    // (round 19) over the bay's water near the shore of Downtown, looking back at the towers: the sea's reflections
                    const a = seaward(city[0], city[1], 1400);
                    let d = 100; while (d < 2500 && g.world.groundAt(city[0] + Math.sin(a) * d, city[1] + Math.cos(a) * d) > g.world.waterLevelAt(city[0], city[1]) - 0.5) d += 20;
                    const x = city[0] + Math.sin(a) * (d + 70), z = city[1] + Math.cos(a) * (d + 70);
                    g.debugCam = { x, y: g.world.waterLevelAt(x, z) + 4, z, yaw: a + Math.PI, pitch: 0.03 }; set(17.6, 'clear');
                } else if (scene === 'skyline') {
                    const a = seaward(city[0], city[1], 1800);
                    let d = 900; while (d < 3500 && g.world.groundAt(city[0] + Math.sin(a) * d, city[1] + Math.cos(a) * d) > g.world.waterLevelAt(city[0], city[1])) d += 100;
                    const x = city[0] + Math.sin(a) * (d + 300), z = city[1] + Math.cos(a) * (d + 300);
                    g.debugCam = { x, y: 30, z, yaw: a + Math.PI, pitch: 0.02 }; set(10, 'clear');
                } else if (scene === 'car') {
                    const v = g.vehicle || g.ownCar, p = v.pos || v.group.position;
                    const f = v.forward ? v.forward(new p.constructor()) : { x: 0, z: 1 };
                    const yaw = Math.atan2(f.x, f.z), a = yaw + 2.45, d = 5.4;
                    g.debugCam = { x: p.x + Math.sin(a) * d, y: p.y + 1.15, z: p.z + Math.cos(a) * d, yaw: a + Math.PI, pitch: -0.13 }; set(13, 'clear');
                } else if (scene === 'character') {
                    const c0 = road(city[0], city[1], 0.3, 3.4, 0);
                    g.player.place(c0.x, c0.y, c0.z, c0.yaw + 0.3);
                    const p = g.player.pos, a = (g.player.yaw || 0) + 0.5, d = 2.6;
                    g.debugCam = { x: p.x + Math.sin(a) * d, y: p.y + 1.45, z: p.z + Math.cos(a) * d, yaw: a + Math.PI, pitch: -0.06 }; set(13, 'clear');
                } else if (scene === 'interior') {
                    let id = null, b = null;
                    for (const strict of [true, false]) {
                        for (const i of g.interiors.reg.near(city[0], city[1], 200)) {
                            if (id !== null) break;
                            const inf = g.interiors.info(i);
                            if (inf && inf.doors.length && !inf.special && inf.storeys >= 1 && inf.w > 9 && inf.d > 9 && inf.w < 36 && inf.d < 36 && (!strict || /shop|store|cafe|diner|bar|restaurant|market|office|lobby|bank|pharm/i.test(String(inf.use || '')))) { id = i; b = inf; }
                        }
                    }
                    if (id !== null) { const d = b.doors[0]; g.player.place(d.x + d.nx * 2, g.world.groundAt(d.x, d.z), d.z + d.nz * 2, 0); T.door = { id, x: d.x, z: d.z, nx: d.nx, nz: d.nz, ground: b.ground }; }
                    g.__look = T; set(13, 'clear');
                } else if (scene === 'sunset_sky') {
                    const c = road(country[0], country[1], 0.35, 2.4, 1.9);
                    g.hour = 17.9; set(17.9, 'clear');
                    const sd = g.world.sky.sunDir;
                    g.debugCam = { ...c, yaw: sd ? Math.atan2(sd.x, sd.z) : c.yaw, pitch: 0.1 };
                }
                // the first chunks round the camera must be in: the same wait at every level
            }, scene);
            if (scene === 'interior') {
                // walk through the door once the building is open
                await page.waitForFunction(() => { const t = window.__NH.__look; if (!t || !t.door) return true; const o = window.__NH.interiors.open.get(t.door.id); return !!(o && o.floors.has(0) && !o.job); }, null, { timeout: 240000, polling: 500 }).catch(() => {});
                await page.evaluate(() => { const g = window.__NH, t = g.__look; if (!t || !t.door) return; const d = t.door; g.player.place(d.x - d.nx * 2.2, t.door.ground + 0.02, d.z - d.nz * 2.2, 0); g.debugCam = { x: d.x - d.nx * 0.9 + d.nz * 0.5, y: t.door.ground + 2.05, z: d.z - d.nz * 0.9 - d.nx * 0.5, yaw: Math.atan2(-d.nx, -d.nz), pitch: -0.22 }; });
            }
            await waitFrames(SETTLE + (scene === 'interior' ? 30 : 0) + (scene === 'street_rain' ? 12 : 0) + (scene.includes('night') ? 6 : 0));
            const s = await page.evaluate(() => {
                const g = window.__NH, r = g.post.report(), m = g.gpuMem ? g.gpuMem.report() : null, info = g.renderer.info;
                const WEIGHT = { scene: 2.2, refraction: 0.3, half: 0.25, ssao: 1.15, bloom: 0.4, exposure: 0.02, composite: 1.0, fxaa: 1.0, reflection: 2.2, shadows: 0 };
                const px = (n) => { const t = r.passes.find((p) => p.name === n); return t && t.ran ? WEIGHT[n] : 0; };
                const sceneMpx = r.usedWidth * r.usedHeight / 1e6, canvasMpx = r.width * r.height / 1e6;
                let cost = sceneMpx * (px('scene') + px('refraction') + px('composite')) + sceneMpx * 0.25 * (px('half') + px('ssao') + px('bloom')) * (1 + 0.0) + canvasMpx * px('fxaa');
                const refl = r.passes.find((p) => p.name === 'reflection');
                if (refl && refl.ran) cost += sceneMpx * 0.3 * WEIGHT.reflection * 0.35;
                const cpu = r.passes.reduce((a, p) => a + (p.cpuMs || 0), 0);
                return { calls: info.render.calls, triangles: info.render.triangles, programs: info.programs.length, textureMB: m && m.categories && m.categories.textures ? m.categories.textures.bytes / 1048576 : (info.memory.textures || 0), gpuMB: m ? m.total / 1048576 : 0, drawn: `${r.usedWidth}x${r.usedHeight}`, canvas: `${r.width}x${r.height}`, scriptMs: +cpu.toFixed(2), frameCpuMs: +g.stats.cpu.toFixed(1), pixelCost: +cost.toFixed(3), passes: r.passes.filter((p) => p.ran).map((p) => p.name).join('+'), hour: +g.hour.toFixed(1) };
            });
            results[level].scenes[scene] = s;
            await page.screenshot({ path: path.join(outDir, `gfx_${TAG}_${level}_${scene}.jpg`), type: 'jpeg', quality: 90, timeout: 900000 });
            console.log(`[gfx] ${level} ${scene}: ${s.calls} draws, ${(s.triangles / 1000).toFixed(0)}k tris, ${s.programs} programs, textures ${s.textureMB.toFixed(1)} MB, gpu mem ${s.gpuMB.toFixed(0)} MB, drawn ${s.drawn} of ${s.canvas}, script ${s.scriptMs} ms (frame cpu ${s.frameCpuMs}), pixel cost ${s.pixelCost} Mpx-eq [${s.passes}]`);
        }
        const programs1 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
        results[level].programsAtEnd = programs1;
        console.log(`[gfx] ${level}: programs ${programs0} -> ${programs1}${programs1 === programs0 ? '' : '  (grew in play)'}; page errors: ${errors.length}${errors.length ? ' ' + errors.slice(0, 2).join(' | ') : ''}`);
        if (errors.length) results[level].errors = errors.slice(0, 5);
    } catch (e) {
        console.error(`[gfx] ${level} failed:`, e.message.split('\n').slice(0, 3).join(' '));
        results[level] = { ...(results[level] || {}), failed: e.message.slice(0, 300) };
    } finally {
        clearTimeout(kill);
        await browser.close();
    }
}
if (arg('json', '')) fs.writeFileSync(arg('json'), JSON.stringify(results, null, 1));
process.exit(Object.values(results).some((r) => r.failed) ? 1 : 0);
