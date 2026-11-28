// The picture at High and Ultra (round 8): four scenes, the frame floor off, at two window sizes, a
// picture of each and what it cost, so that the look can be judged before and after.
//
//   node web/test/ultralook.mjs [--html web/dist/SBS-SandboxSimulator.html] [--tag after]
//        [--levels high,ultra] [--sizes 1280x720,1920x1080] [--scenes gables,beach,highway,night] [--settle 8] [--json out.json]
//        [--fx '{"msaa":2}']   single pass settings over the level's (settings.fx)
//        [--floor n]   (n steps of the strict floor ladder taken first: --floor 18 on the round 7 build is the owner's picture)
//
// Scenes: gables (a Coral Gables street by day, where the owner's screenshot was taken), beach (the
// Art Deco beach front, afternoon), highway (on a highway, late morning), night (the Coral Gables street
// at 23:00). Pictures: web/test/shots/ultra_<tag>_<level>_<w>x<h>_<scene>.jpg. Printed (and written to
// the json): draw calls, triangles, programs, the drawn size against the canvas, the passes that ran.
// Software rendering (SwiftShader) is slow and has no graphics-chip timer: the costs here are counts, the
// look is what is judged. Exit code 1 when a level could not be measured or the page reported errors.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(arg('html', path.join(here, '..', 'dist', 'SBS-SandboxSimulator.html')));
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs first`); process.exit(2); }
const LEVELS = arg('levels', 'high,ultra').split(',');
const SIZES = arg('sizes', '1280x720,1920x1080').split(',').map((s) => s.split('x').map(Number));
const SCENES = arg('scenes', 'gables,beach,highway,night').split(',');
const TAG = arg('tag', 'now');
const SETTLE = Number(arg('settle', 8));
const outDir = path.join(here, 'shots');
fs.mkdirSync(outDir, { recursive: true });
const results = {};
let bad = 0;

for (const level of LEVELS) for (const [W, H] of SIZES) {
    const key = `${level}_${W}x${H}`;
    const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
    const kill = setTimeout(() => { console.error('[ultra] timed out'); process.exit(3); }, Number(arg('minutes', 90)) * 60000);
    try {
        const page = await browser.newPage({ viewport: { width: W, height: H } });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
        // seeded as a detected device at the level, the frame floor off, nothing automatic
        await page.addInitScript((s) => {
            try {
                let name = '';
                const c = document.createElement('canvas'), gl = c.getContext('webgl2');
                if (gl) { name = String(gl.getParameter(gl.RENDERER) || ''); const l = gl.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); }
                s.device = { v: 1, raw: name, ms: 5, tier: 4, base: 4, chosen: {}, stepped: null };
                for (const k of ['neonharbor.save.v1', 'sbs.save.v1']) localStorage.removeItem(k);
                for (const k of ['neonharbor.settings.v1', 'sbs.settings.v1']) localStorage.setItem(k, JSON.stringify(s));
            } catch (e) { /* the game copes */ }
        }, { quality: level, resScale: 1, drawDistance: 3000, effects: 'full', shadows: true, autoRes: false, weather: 'clear', traffic: 1, people: 1, softBody: true, fpsCap: 0, frameFloor: 'off', showFps: false, fx: JSON.parse(arg('fx', '{}')), manual: { quality: true, autoRes: true, shadows: true, resScale: true, traffic: true, people: true, effects: true } });
        await page.goto(pathToFileURL(html).href, { timeout: 900000 });
        await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 1800000, polling: 1000 });
        const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
        if (fatal) throw new Error(`start-up error screen: ${fatal.slice(0, 600)}`);
        await page.evaluate(() => document.getElementById('btn-play').click());
        await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 1800000, polling: 500 });
        await page.evaluate((fl) => {
            const g = window.__NH;
            if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; }
            g.settings.autoRes = false; g.settings.dayMinutes = 100000; g.boost = 1;
            // (the level's own draw distance and the full picture: device detection takes a software renderer for the weakest device)
            Object.assign(g.settings, { resScale: 1, drawDistance: 3000, traffic: 1, people: 1, effects: 'full' });
            if (g.settings.manual) g.settings.manual.drawDistance = false;
            g.applySettings(); g.pendingResize = true;
            if (fl > 0 && g.tuner && g.tuner.floor) g.tuner.floor.set(fl, 'test');
            for (const id of ['hud', 'fpsmeter']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; }
        }, Number(arg('floor', 0)));
        const waitFrames = async (n) => { const f0 = await page.evaluate(() => window.__NH.stats.frames); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 1800000, polling: 200 }); };
        await waitFrames(3);
        const programs0 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
        results[key] = { programsAtStart: programs0, scenes: {} };
        for (const scene of SCENES) {
            await page.evaluate((scene) => {
                const g = window.__NH, plan = g.world.plan;
                const view = (e, t, side, h, back = false) => {
                    const A = plan.nodes[e.a], B = plan.nodes[e.b], len = Math.hypot(B.x - A.x, B.z - A.z) || 1;
                    const cx = A.x + (B.x - A.x) * t - (B.z - A.z) / len * side, cz = A.z + (B.z - A.z) * t + (B.x - A.x) / len * side;
                    const yaw = Math.atan2(B.x - A.x, B.z - A.z) + (back ? Math.PI : 0);
                    return { x: cx, y: g.world.groundAt(cx, cz) + h, z: cz, yaw, pitch: -0.035 };
                };
                const road = (sx, sz, t, side, h) => view(plan.nearestRoad(sx, sz, 900).edge, t, side, h);
                const set = (hour, weather) => { g.hour = hour; g.world.weather.setting = weather; g.world.weather.set(weather, true); g.world.weather.wet = weather === 'rain' ? 1 : 0; };
                const gables = [2, 625], beach = [-2650, -250];
                // the player's car in the picture, a few metres ahead on the street (as in the owner's screenshot)
                const carAhead = (cam, d) => {
                    const v = g.ownCar || g.vehicle;
                    if (!v || !v.group) return;
                    const x = cam.x + Math.sin(cam.yaw) * d + Math.cos(cam.yaw) * 1.2, z = cam.z + Math.cos(cam.yaw) * d - Math.sin(cam.yaw) * 1.2;
                    if (v.place) v.place(x, g.world.groundAt(x, z) + 0.6, z, cam.yaw); else { v.group.position.set(x, g.world.groundAt(x, z) + 0.6, z); }
                };
                if (scene === 'gables' || scene === 'night') {
                    const c = road(gables[0], gables[1], 0.18, 2.6, 2.1);
                    g.debugCam = c; carAhead(c, 9);
                    set(scene === 'night' ? 23 : 12.5, 'clear');
                } else if (scene === 'beach') {
                    // the beach road nearest the deco hotels, looking along it
                    g.debugCam = road(beach[0], beach[1], 0.3, 4, 2.2); set(15.5, 'clear');
                } else if (scene === 'highway') {
                    let best = null, bd = 1e18;
                    for (const e of plan.edges) {
                        if (e.cls !== 4) continue;
                        const A = plan.nodes[e.a], d = (A.x - 1500) ** 2 + (A.z - 300) ** 2;
                        if (d < bd) { bd = d; best = e; }
                    }
                    g.debugCam = best ? view(best, 0.3, 3, 2.4) : road(1500, 300, 0.3, 3, 2.4);
                    set(10.5, 'clear');
                }
            }, scene);
            await waitFrames(SETTLE + (scene === 'night' ? 6 : 0));
            const s = await page.evaluate(() => {
                const g = window.__NH, r = g.post.report(), info = g.renderer.info;
                return { calls: info.render.calls, triangles: info.render.triangles, programs: info.programs.length, drawn: `${r.usedWidth}x${r.usedHeight}`, canvas: `${r.width}x${r.height}`, passes: r.passes.filter((p) => p.ran).map((p) => p.name).join('+'), floor: g.floorLevel | 0, res: g.resScale, dd: g.quality.drawDistance, frameCpuMs: +g.stats.cpu.toFixed(1), msaa: g.post.fx.msaa | 0, aniso: g.renderer.capabilities.getMaxAnisotropy() };
            });
            results[key].scenes[scene] = s;
            await page.screenshot({ path: path.join(outDir, `ultra_${TAG}_${key}_${scene}.jpg`), type: 'jpeg', quality: 92, timeout: 900000 });
            console.log(`[ultra] ${TAG} ${key} ${scene}: ${s.calls} draws, ${(s.triangles / 1000).toFixed(0)}k tris, ${s.programs} programs, drawn ${s.drawn} of ${s.canvas} (resolution ${s.res}, draw ${Math.round(s.dd)} m), msaa ${s.msaa}, floor steps ${s.floor} [${s.passes}]`);
        }
        const programs1 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
        results[key].programsAtEnd = programs1;
        console.log(`[ultra] ${key}: programs ${programs0} -> ${programs1}; page errors: ${errors.length}${errors.length ? ' ' + errors.slice(0, 2).join(' | ') : ''}`);
        if (errors.length) { results[key].errors = errors.slice(0, 5); bad++; }
    } catch (e) {
        console.error(`[ultra] ${key} failed:`, e.message.split('\n').slice(0, 3).join(' '));
        results[key] = { ...(results[key] || {}), failed: e.message.slice(0, 300) };
        bad++;
    } finally {
        clearTimeout(kill);
        await browser.close();
    }
}
if (arg('json', '')) fs.writeFileSync(arg('json'), JSON.stringify(results, null, 1));
process.exit(bad ? 1 : 0);
