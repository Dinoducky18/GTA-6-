// Temporal upscaling and the near detail (round 9): what each upscaling level draws and costs, how the picture
// compares with Off, whether moving things leave ghosts, and the decals and detail of the nearest ring.
//
//   node web/test/upscale.mjs [--html web/dist/SBS-SandboxSimulator-lite.html] [--mode measure|look|all]
//        measure   the fixed views (downtown street, over the city from a tower's height, Brickell in Miami,
//                  the Seven Mile Bridge in the Keys, the Everglades) at --levels (low,high,ultra) by day and
//                  night: draw calls, triangles, shadow-pass draw calls, instances drawn, the render targets
//                  and their bytes, the passes that ran, programs, script ms of a frame, graphics memory, the
//                  decals and detail of the nearest ring. --json out.json writes everything; --tag names it.
//        look      per upscaling level (Off, Quality, Balanced, Performance) at High: the internal resolution,
//                  a still picture against Off (mean difference and PSNR), a car driven across the view (the
//                  frames after it as pictures: ghost trails), rain, foliage and wires, a fast turn of the camera
//                  (the frames after the turn: nothing may stay smeared). Pictures under web/test/shots/r9-detail/.
//        [--size 1280x720] [--views street@13,street@23,tower@13,...] (a view without @hour: every --hours) [--frames 4]
//
// Software rendering (SwiftShader): times mean nothing here, the counts carry over to a real graphics chip.
// Exit code 1 when a check fails or the page reported errors.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || arg('html', path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html')));
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const MODE = arg('mode', 'all');
const LEVELS = arg('levels', 'low,high,ultra').split(',');
const VIEWS = arg('views', 'street@13,street@23,tower@13,miami@13,miami@23,bridge@13,glades@13').split(',');
const HOURS = arg('hours', '13,23').split(',').map(Number);
const [W, H] = arg('size', '1280x720').split('x').map(Number);
const FRAMES = Number(arg('frames', 4));
const TAG = arg('tag', 'now');
const shotDir = path.join(here, 'shots', 'r9-detail');
fs.mkdirSync(shotDir, { recursive: true });
let fails = 0;
const check = (ok, msg) => { console.log(`[upscale] ${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) fails++; };
const log = (m) => console.log(`[upscale] ${m}`);
const results = { tag: TAG, html: path.basename(html), size: `${W}x${H}`, levels: {}, look: {} };

async function boot(level, extra = {}) {
    const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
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
    }, { quality: level, resScale: 1, drawDistance: 3000, effects: 'full', shadows: level !== 'low', autoRes: false, weather: 'clear', traffic: 1, people: 1, softBody: false, fpsCap: 0, frameFloor: 'off', showFps: false, manual: { quality: true, autoRes: true, shadows: true, resScale: true, traffic: true, people: true, effects: true }, ...extra });
    await page.goto(pathToFileURL(html).href, { timeout: 900000 });
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 1800000, polling: 1000 });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal.slice(0, 600)}`);
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 1800000, polling: 500 });
    await page.evaluate(() => {
        const g = window.__NH;
        if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; }
        g.settings.autoRes = false; g.settings.dayMinutes = 100000; g.boost = 1;
        Object.assign(g.settings, { resScale: 1, drawDistance: 3000, traffic: 1, people: 1, effects: 'full' });
        if (g.settings.manual) g.settings.manual.drawDistance = false;
        g.applySettings(); g.pendingResize = true;
        for (const id of ['hud', 'fpsmeter']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; }
        // counters over every draw: calls and triangles (all passes), the shadow passes, instances drawn
        const r = g.renderer, info = r.info, acc = (window.__acc = { calls: 0, tris: 0, scalls: 0, stris: 0, inst: 0, renders: 0 });
        const delta = (a, b) => (b >= a ? b - a : b);
        const render = r.render;
        r.render = function (s, c) { const c0 = info.render.calls, t0 = info.render.triangles; render.call(this, s, c); acc.calls += delta(c0, info.render.calls); acc.tris += delta(t0, info.render.triangles); acc.renders++; };
        const sm = r.shadowMap, srender = sm.render;
        sm.render = function (...a) { const c0 = info.render.calls, t0 = info.render.triangles; srender.apply(this, a); acc.scalls += delta(c0, info.render.calls); acc.stris += delta(t0, info.render.triangles); };
        const rbd = r.renderBufferDirect;
        r.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
            acc.inst += object.isInstancedMesh ? object.count : geometry && geometry.isInstancedBufferGeometry ? (geometry.instanceCount === Infinity ? 1 : geometry.instanceCount) : 1;
            return rbd.call(this, camera, scene, geometry, material, object, group);
        };
    });
    const waitFrames = async (n) => { const f0 = await page.evaluate(() => window.__NH.stats.frames); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 1800000, polling: 200 }); };
    return { browser, page, errors, waitFrames };
}

// The fixed views. hour: 13 by day, 23 at night.
async function setView(page, kind, hour, weather = 'clear') {
    await page.evaluate(([kind, hour, weather]) => {
        const g = window.__NH, plan = g.world.plan;
        const onRoad = (sp, h, pitch) => {
            const nr = plan.nearestRoad(sp.x, sp.z, 900), e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b];
            const len = Math.hypot(B.x - A.x, B.z - A.z) || 1, yaw = Math.atan2(B.x - A.x, B.z - A.z);
            const cx = A.x + (B.x - A.x) * 0.22 - (B.z - A.z) / len * 2.2, cz = A.z + (B.z - A.z) * 0.22 + (B.x - A.x) / len * 2.2;
            return { x: cx, y: g.world.groundAt(cx, cz) + h, z: cz, yaw, pitch };
        };
        if (kind === 'street') g.debugCam = onRoad({ x: 2, z: 625 }, 1.9, -0.04);
        else if (kind === 'tower') g.debugCam = onRoad({ x: 2, z: 625 }, 120, -0.3);
        else if (kind === 'miami') g.debugCam = onRoad((plan.viewSpots && plan.viewSpots.brickell) || { x: 2, z: 625 }, 1.9, -0.04);
        else if (kind === 'bridge') {
            const z = plan.nodes[plan.gridNode[332 * 299 + 140]].z, x = -400;
            g.debugCam = { x, y: plan.deckAt(x, z) + 1.9, z: z + 1.8, yaw: -Math.PI / 2, pitch: -0.03 };
        } else if (kind === 'glades') {
            const x = 5000, z = -2700;
            g.debugCam = { x, y: Math.max(0, g.world.groundAt(x, z)) + 1.9, z, yaw: 2.4, pitch: -0.04 };
        }
        g.hour = hour; g.settings.dayMinutes = 100000;
        g.world.weather.setting = weather; g.world.weather.set(weather, true); g.world.weather.wet = weather === 'rain' ? 1 : 0;
    }, [kind, hour, weather]);
}

async function settle(page, waitFrames) {
    await waitFrames(3);
    for (let k = 0; k < 600; k++) { if (await page.evaluate(() => { const st = window.__NH.world.stream; return !st || st.idle; })) break; await waitFrames(2); }
    await waitFrames(3);
}

async function sample(page, waitFrames, n) {
    const a = await page.evaluate(() => ({ ...window.__acc, f: window.__NH.stats.frames }));
    await waitFrames(n);
    return page.evaluate((a) => {
        const g = window.__NH, b = { ...window.__acc, f: g.stats.frames }, k = Math.max(1, b.f - a.f);
        const rep = g.post.report();
        const mem = g.gpuMem && g.gpuMem.report ? g.gpuMem.report() : null;
        const cat = mem ? Object.fromEntries(Object.entries(mem.categories || {}).map(([n, v]) => [n, +(v.bytes / 1048576).toFixed(1)])) : null;
        const det = g.post.detail ? g.post.detail.stats() : null;
        return {
            frames: k, calls: Math.round((b.calls - a.calls) / k), triangles: Math.round((b.tris - a.tris) / k), shadowCalls: Math.round((b.scalls - a.scalls) / k),
            shadowTriangles: Math.round((b.stris - a.stris) / k), instances: Math.round((b.inst - a.inst) / k), renders: +((b.renders - a.renders) / k).toFixed(2),
            programs: g.renderer.info.programs.length, cpuMs: +g.stats.cpu.toFixed(1),
            drawn: `${rep.usedWidth}x${rep.usedHeight}`, canvas: `${rep.width}x${rep.height}`, passes: rep.passes.filter((p) => p.ran).map((p) => `${p.name}:${p.calls}`).join(' '),
            targetMB: +(rep.targetBytes / 1048576).toFixed(1), targets: rep.targets.map((t) => `${t.name} ${t.width}x${t.height} ${t.format}`),
            gpuMB: mem ? +(mem.total / 1048576).toFixed(1) : -1, gpuCat: cat, upscaling: g.post.fx && g.post.fx.taa ? g.post.fx.taa : 0, detail: det,
        };
    }, a);
}

if (MODE === 'measure' || MODE === 'all') {
    for (const level of LEVELS) {
        let b = null;
        try {
            b = await boot(level);
            const { page, waitFrames, errors } = b;
            const out = results.levels[level] = {};
            for (const vh of VIEWS) for (const hour of (vh.includes('@') ? [Number(vh.split('@')[1])] : HOURS)) {
                const v = vh.split('@')[0];
                await setView(page, v, hour);
                await settle(page, waitFrames);
                const s = await sample(page, waitFrames, FRAMES);
                out[`${v}@${hour}`] = s;
                log(`${TAG} ${level} ${v} ${hour}h: ${s.calls} draws (shadows ${s.shadowCalls}), ${(s.triangles / 1000).toFixed(0)}k tris, ${s.instances} instances, drawn ${s.drawn} of ${s.canvas}, targets ${s.targetMB} MB, gpu ${s.gpuMB} MB, ${s.programs} programs, cpu ${s.cpuMs} ms${s.detail ? `, decals ${s.detail.decals} detail ${s.detail.on}` : ''} [${s.passes}]`);
                if (process.argv.includes('--shots')) await page.screenshot({ path: path.join(shotDir, `measure_${TAG}_${level}_${v}_${hour}.jpg`), type: 'jpeg', quality: 85, timeout: 600000 });
            }
            check(errors.length === 0, `${level}: no page errors${errors.length ? ': ' + errors.slice(0, 2).join(' | ') : ''}`);
        } catch (e) {
            check(false, `${level} measured: ${e.message.split('\n')[0]}`);
        } finally { if (b) await b.browser.close(); }
    }
}

// ---------------------------------------------------------------- look: the upscaling levels side by side
const UPS = arg('ups', 'off,quality,balanced,performance').split(',');
// mean absolute difference (0..255) and PSNR (dB) of two pictures, worked out in the page
async function compare(page, a, b) {
    return page.evaluate(async ([a, b]) => {
        const img = async (b64) => createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
        const [A, B] = await Promise.all([img(a), img(b)]);
        const c = new OffscreenCanvas(A.width, A.height), x = c.getContext('2d');
        x.drawImage(A, 0, 0); const da = x.getImageData(0, 0, A.width, A.height).data;
        x.drawImage(B, 0, 0); const db = x.getImageData(0, 0, A.width, A.height).data;
        let sum = 0, sq = 0;
        // (the upper 42 % of the picture only: buildings and sky, where the live traffic and people do not move between two pictures)
        const end = Math.floor(A.height * 0.42) * A.width * 4;
        for (let i = 0; i < end; i += 4) for (let k = 0; k < 3; k++) { const d = da[i + k] - db[i + k]; sum += Math.abs(d); sq += d * d; }
        const n = (end / 4) * 3, mse = sq / n;
        return { mad: +(sum / n).toFixed(2), psnr: +(10 * Math.log10(255 * 255 / Math.max(mse, 1e-6))).toFixed(1) };
    }, [a.toString('base64'), b.toString('base64')]);
}
const jpeg = (page, name) => page.screenshot({ path: path.join(shotDir, `${name}.jpg`), type: 'jpeg', quality: 88, timeout: 600000 });
const png = (page) => page.screenshot({ type: 'png', timeout: 600000 });

async function setUps(page, waitFrames, ups) {
    await page.evaluate((u) => { const g = window.__NH; g.settings.upscaling = u; g.applySettings(); g.pendingResize = true; }, ups);
    await waitFrames(2);
    return page.evaluate(() => { const g = window.__NH, r = g.post.report(); return { drawn: `${r.usedWidth}x${r.usedHeight}`, canvas: `${r.width}x${r.height}`, share: +(r.usedWidth / r.width).toFixed(3), taa: g.post.fx.taa || 0, msaa: g.post.fx.msaa | 0, passes: r.passes.filter((p) => p.ran).map((p) => p.name).join('+'), targetMB: +(r.targetBytes / 1048576).toFixed(1), programs: g.renderer.info.programs.length }; });
}

// a car driven across the view, a fixed step every drawn frame (the same motion at every level)
async function carAcross(page, on) {
    await page.evaluate((on) => {
        const g = window.__NH, post = g.post;
        if (!post._r9render) post._r9render = post.render;
        if (!on) { post.render = post._r9render; return; }
        const v = g.ownCar || g.vehicle, cam = g.debugCam;
        const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
        let i = 0;
        post.render = function (...a) {
            if (v && v.place) {
                const s = -9 + i * 0.55, x = cam.x + fx * 13 + rx * s, z = cam.z + fz * 13 + rz * s;
                v.place(x, g.world.groundAt(x, z) + 0.6, z, cam.yaw + Math.PI / 2);
                if (v.body && v.body.velocity) v.body.velocity.set(0, 0, 0);
            }
            i++;
            return post._r9render.apply(this, a);
        };
    }, on);
}

if (MODE === 'look' || MODE === 'all') {
    let b = null;
    try {
        b = await boot(arg('lookLevel', 'high'), { upscaling: 'off' });
        const { page, waitFrames, errors } = b;
        const programs0 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
        const base = {};
        for (const ups of UPS) {
            const L = results.look[ups] = {};
            const st = await setUps(page, waitFrames, ups);
            Object.assign(L, st);
            log(`${ups}: drawn ${st.drawn} of ${st.canvas} (share ${st.share}), msaa ${st.msaa}, targets ${st.targetMB} MB, ${st.programs} programs [${st.passes}]`);
            if (ups !== 'off') check(Math.abs(st.share - { quality: 0.77, balanced: 0.67, performance: 0.5 }[ups]) < 0.02, `${ups}: the scene is drawn at the level's share (${st.share})`);
            // still, by day
            const SC = arg('scenes', 'still,night,rain,foliage,wires').split(',');
            for (const [scene, view, hour, wx] of [['still', 'street', 13, 'clear'], ['night', 'street', 23, 'clear'], ['rain', 'street', 17, 'rain'], ['foliage', 'glades', 13, 'clear'], ['wires', 'rural', 13, 'clear']].filter((x) => SC.includes(x[0]))) {
                if (view === 'rural') await page.evaluate(() => { const g = window.__NH, plan = g.world.plan, sp = plan.viewSpots.rural, nr = plan.nearestRoad(sp.x, sp.z, 900), e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b]; const yaw = Math.atan2(B.x - A.x, B.z - A.z); g.debugCam = { x: A.x, y: g.world.groundAt(A.x, A.z) + 1.8, z: A.z, yaw: yaw + 0.25, pitch: 0.05 }; g.hour = 13; g.world.weather.set('clear', true); g.world.weather.wet = 0; });
                else await setView(page, view, hour, wx);
                await settle(page, waitFrames);
                await waitFrames(Number(arg('conv', 10)));
                const shot = await png(page);
                if (ups === 'off') base[scene] = shot; else L[scene] = await compare(page, shot, base[scene]);
                await jpeg(page, `${scene}_${ups}`);
                if (ups !== 'off') log(`${ups} ${scene}: against Off ${L[scene].mad} mean difference, PSNR ${L[scene].psnr} dB`);
            }
            // a car across the view: pictures while it moves and after it has passed (no trail may stay)
            await setView(page, 'street', 13, 'clear');
            await settle(page, waitFrames);
            await carAcross(page, true);
            await waitFrames(Number(arg('conv', 10)) + 2);
            const mv = await png(page);
            await jpeg(page, `car_${ups}`);
            await carAcross(page, false);
            if (ups === 'off') base.car = mv; else { L.car = await compare(page, mv, base.car); log(`${ups} moving car: against Off ${L.car.mad}, PSNR ${L.car.psnr} dB`); }
            // a fast turn of the camera (0.35 rad a frame for 5 frames), pictures 1 and 6 frames after it stops
            await page.evaluate(() => {
                const g = window.__NH, post = g.post, cam = g.debugCam;
                if (!post._r9render) post._r9render = post.render;
                let i = 0; const yaw0 = cam.yaw;
                window.__turned = 0;
                post.render = function (...a) { if (i < 5) { cam.yaw = yaw0 + 0.35 * (i + 1); i++; } else window.__turned++; return post._r9render.apply(this, a); };
            });
            await page.waitForFunction(() => window.__turned >= 1, null, { timeout: 600000, polling: 100 });
            await jpeg(page, `turn1_${ups}`);
            await page.waitForFunction(() => window.__turned >= 6, null, { timeout: 600000, polling: 100 });
            const tn = await png(page);
            await jpeg(page, `turn6_${ups}`);
            await carAcross(page, false);
            if (ups === 'off') base.turn = tn; else { L.turn = await compare(page, tn, base.turn); log(`${ups} after a fast turn (6 frames): against Off ${L.turn.mad}, PSNR ${L.turn.psnr} dB`); }
        }
        const programs1 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
        check(programs1 === programs0, `no program compiled while the upscaling level changed in play (${programs0} -> ${programs1})`);
        for (const ups of UPS) if (ups !== 'off') {
            const L = results.look[ups];
            // (the still is the first picture of each level and the live world differs most there: logged, not judged)
            if (L.still) log(`${ups}: still picture against Off: PSNR ${L.still.psnr} dB (live world: traffic, people and shop windows differ)`);
            check(L.car && L.car.psnr > 22, `${ups}: the moving car leaves no trail (PSNR against Off at the same step ${L.car && L.car.psnr} dB)`);
            check(L.turn && L.turn.psnr > 20, `${ups}: 6 frames after a fast turn nothing is left smeared (PSNR against Off ${L.turn && L.turn.psnr} dB)`);
        }
        check(errors.length === 0, `look: no page errors${errors.length ? ': ' + errors.slice(0, 2).join(' | ') : ''}`);
    } catch (e) {
        check(false, `look: ${e.message.split('\n')[0]}`);
    } finally { if (b) await b.browser.close(); }
}

if (arg('json', '')) fs.writeFileSync(arg('json'), JSON.stringify(results, null, 1));
log(`${fails ? fails + ' check(s) failed' : 'all checks passed'}`);
process.exit(fails ? 1 : 0);
