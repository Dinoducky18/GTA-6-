// Level of detail and the far look (round 9): what the land costs at fixed views, the far
// versions at fixed distances, a slow walk-in that must show no popping, and a quick turn of the
// camera that must show no holes.
//
//   node web/test/lod_look.mjs [--html web/dist/SBS-SandboxSimulator-lite.html] [--tag after]
//        [--mode measure,shots,walk,turn] [--levels low,high,ultra] [--views street,tall,miami,keys,glades]
//        [--w 480 --h 270] [--json web/test/shots/r9-lod/lod_<tag>.json] [--minutes 120]
//
// measure  every view at every level, by day and at night, looking forward and turned 180 degrees:
//          draw calls, triangles, shadow-pass draw calls and triangles, instanced copies drawn,
//          programs (shaders), the game's script time a frame (game.stats.cpu: the main thread's
//          own work, not the drawing), geometry and texture counts. Counts carry over to a real
//          graphics chip; software rendering here makes every frame take seconds, so no fps.
// shots    a tall Downtown tower seen from 50 m, 200 m, 800 m and 3 km (the far versions), by day
//          and at night, 1280x720 JPEG in web/test/shots/r9-lod/ (with --levels' first level);
//          plus draw calls and triangles of each distance band.
// walk     a slow walk-in towards the tower from 1.6 km to 40 m in 60 steps (--steps) with time held still, waiting for the land
//          to be built at each step. Between two steps the picture changes a little everywhere; a
//          pop is a step whose change in a small window is far above its neighbours'. Printed: the
//          largest step-to-step change against the median, per window (and a strip of frames).
// turn     the camera turned 180 degrees between two frames (0.2 s of play at most: here one frame),
//          the first frame after the turn compared with the same view settled: the share of pixels
//          that differ (a hole, a missing building or a late chunk shows as a large share).
// Exit code 1 when the page reported errors, a walk-in step popped or the turn showed holes.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(arg('html', path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html')));
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
// --compare before.json after.json: a markdown table of the two runs (for the report), nothing else
if (process.argv.includes('--compare')) {
    const i = process.argv.indexOf('--compare'), A = JSON.parse(fs.readFileSync(process.argv[i + 1])), B = JSON.parse(fs.readFileSync(process.argv[i + 2]));
    const pc = (a, b) => (a ? `${b - a >= 0 ? '+' : ''}${Math.round((b - a) / a * 100)} %` : '');
    console.log('| Level | View | Draw calls before → after | Triangles before → after | Shadow draws | Copies drawn | Script ms |');
    console.log('| --- | --- | --- | --- | --- | --- | --- |');
    for (const lv of Object.keys(A.levels)) for (const v of Object.keys(A.levels[lv].views || {})) {
        const a = A.levels[lv].views[v], b = B.levels[lv] && B.levels[lv].views[v];
        if (!b) continue;
        console.log(`| ${lv} | ${v.replace(/_/g, ' ')} | ${a.calls} → ${b.calls} (${pc(a.calls, b.calls)}) | ${(a.tris / 1000).toFixed(0)}k → ${(b.tris / 1000).toFixed(0)}k (${pc(a.tris, b.tris)}) | ${a.shadowCalls} → ${b.shadowCalls} | ${a.instances} → ${b.instances} | ${a.cpuMs} → ${b.cpuMs} |`);
    }
    for (const lv of Object.keys(A.levels)) for (const v of Object.keys(A.levels[lv].bands || {})) {
        const a = A.levels[lv].bands[v], b = B.levels[lv] && B.levels[lv].bands[v];
        if (b) console.log(`| ${lv} | tower ${v.replace(/_/g, ' ')} | ${a.calls} → ${b.calls} (${pc(a.calls, b.calls)}) | ${(a.tris / 1000).toFixed(0)}k → ${(b.tris / 1000).toFixed(0)}k (${pc(a.tris, b.tris)}) | ${a.shadowCalls} → ${b.shadowCalls} | ${a.instances} → ${b.instances} | ${a.cpuMs} → ${b.cpuMs} |`);
    }
    process.exit(0);
}
const TAG = arg('tag', 'now');
const MODES = arg('mode', 'measure,shots,walk,turn').split(',');
const LEVELS = arg('levels', 'low,high,ultra').split(',');
const VIEWS = arg('views', 'street,tall,miami,keys,glades').split(',');
const W = Number(arg('w', 480)), H = Number(arg('h', 270));
const outDir = path.join(here, 'shots', 'r9-lod');
fs.mkdirSync(outDir, { recursive: true });
const jsonOut = arg('json', path.join(outDir, `lod_${TAG}.json`));
const report = { html: path.basename(html), tag: TAG, size: [W, H], levels: {} };
let bad = 0;
const kill = setTimeout(() => { console.error('[lod] timed out'); fs.writeFileSync(jsonOut, JSON.stringify(report, null, 1)); process.exit(3); }, Number(arg('minutes', 120)) * 60000);

// ---- a tiny PNG reader (the screenshots: 8-bit RGB or RGBA, no interlace) for comparing frames
function readPng(buf) {
    let p = 8, w = 0, h = 0, ct = 0;
    const idat = [];
    while (p < buf.length) {
        const len = buf.readUInt32BE(p), type = buf.toString('ascii', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
        if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; }
        else if (type === 'IDAT') idat.push(d);
        else if (type === 'IEND') break;
        p += 12 + len;
    }
    const raw = zlib.inflateSync(Buffer.concat(idat)), bpp = ct === 6 ? 4 : 3, stride = w * bpp;
    const out = new Uint8Array(w * h * 3), prev = new Uint8Array(stride), cur = new Uint8Array(stride);
    for (let y = 0; y < h; y++) {
        const f = raw[y * (stride + 1)], row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
        for (let x = 0; x < stride; x++) {
            const a = x >= bpp ? cur[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
            let v = row[x];
            if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
            else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
            cur[x] = v & 255;
        }
        for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) out[(y * w + x) * 3 + k] = cur[x * bpp + k];
        prev.set(cur);
    }
    return { w, h, px: out };
}
// mean absolute difference per window of a grid (gx x gy) between two frames, 0..255
function gridDiff(a, b, gx = 6, gy = 4) {
    const out = new Float64Array(gx * gy), n = new Float64Array(gx * gy);
    for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
        const i = (y * a.w + x) * 3, c = Math.min(gy - 1, Math.floor(y / a.h * gy)) * gx + Math.min(gx - 1, Math.floor(x / a.w * gx));
        out[c] += (Math.abs(a.px[i] - b.px[i]) + Math.abs(a.px[i + 1] - b.px[i + 1]) + Math.abs(a.px[i + 2] - b.px[i + 2])) / 3; n[c]++;
    }
    return Array.from(out, (v, i) => v / n[i]);
}
// share of pixels that differ by more than t (0..255)
function shareDiff(a, b, t = 40) {
    let k = 0;
    for (let i = 0; i < a.px.length; i += 3) if ((Math.abs(a.px[i] - b.px[i]) + Math.abs(a.px[i + 1] - b.px[i + 1]) + Math.abs(a.px[i + 2] - b.px[i + 2])) / 3 > t) k++;
    return k / (a.px.length / 3);
}

for (const level of LEVELS) {
    const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
    const out = report.levels[level] = { views: {}, bands: {}, walk: null, turn: {} };
    try {
        const page = await browser.newPage({ viewport: { width: W, height: H } });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript((s) => {
            try {
                let name = '';
                const c = document.createElement('canvas'), gl = c.getContext('webgl2');
                if (gl) { name = String(gl.getParameter(gl.RENDERER) || ''); const l = gl.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); }
                s.device = { v: 1, raw: name, ms: 5, tier: 4, base: 4, chosen: {}, stepped: null };
                try { Element.prototype.requestPointerLock = function () { return Promise.reject(new Error('no pointer lock in this test')); }; } catch (e) { /* as it is */ }
                for (const k of ['neonharbor.save.v1', 'sbs.save.v1']) localStorage.removeItem(k);
                for (const k of ['neonharbor.settings.v1', 'sbs.settings.v1']) localStorage.setItem(k, JSON.stringify(s));
            } catch (e) { /* the game copes */ }
        }, { quality: level, shadows: level !== 'low', autoRes: false, weather: 'clear', traffic: 1, people: 1, softBody: false, fpsCap: 0, frameFloor: 'off', manual: { quality: true, autoRes: true, shadows: true } });
        await page.goto(pathToFileURL(html).href, { timeout: 900000 });
        await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 1800000, polling: 1000 });
        const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
        if (fatal) throw new Error(`start-up error screen: ${fatal.slice(0, 600)}`);
        await page.evaluate(() => document.getElementById('btn-play').click());
        await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 1800000, polling: 500 });
        // count every render() and every shadow-map render of a frame, and the instanced copies drawn
        await page.evaluate(() => {
            const g = window.__NH, r = g.renderer, info = r.info, acc = (window.__acc = { calls: 0, tris: 0, scalls: 0, stris: 0, inst: 0 });
            const delta = (a, b) => (b >= a ? b - a : b);
            const render = r.render;
            r.render = function (s, c) { const c0 = info.render.calls, t0 = info.render.triangles; render.call(this, s, c); acc.calls += delta(c0, info.render.calls); acc.tris += delta(t0, info.render.triangles); };
            const sm = r.shadowMap, srender = sm.render;
            sm.render = function (...a) { const c0 = info.render.calls, t0 = info.render.triangles; srender.apply(this, a); acc.scalls += delta(c0, info.render.calls); acc.stris += delta(t0, info.render.triangles); };
            const rbd = r.renderBufferDirect;
            r.renderBufferDirect = function (cam, sc, geo, mat, obj, grp) { if (obj && obj.isInstancedMesh) acc.inst += obj.count; else if (geo && geo.isInstancedBufferGeometry) acc.inst += geo.instanceCount; return rbd.call(this, cam, sc, geo, mat, obj, grp); };
            const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden';
            g.settings.dayMinutes = 100000;
            g.world.weather.setting = 'clear'; g.world.weather.set('clear', true); g.world.weather.wet = 0;
        });
        const waitFrames = async (n) => { const f0 = await page.evaluate(() => window.__NH.stats.frames); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 1800000, polling: 100 }); };
        const settle = async () => { await waitFrames(2); for (let k = 0; k < 900; k++) { if (await page.evaluate(() => { const st = window.__NH.world.stream; return !st || st.idle; })) break; await waitFrames(1); } await waitFrames(3); };
        const sample = async (n) => {
            const a = await page.evaluate(() => ({ ...window.__acc, f: window.__NH.stats.frames }));
            await waitFrames(n);
            const b = await page.evaluate(() => ({ ...window.__acc, f: window.__NH.stats.frames, cpu: window.__NH.stats.cpu, mem: window.__NH.renderer.info.memory, programs: window.__NH.renderer.info.programs.length }));
            const k = Math.max(1, b.f - a.f);
            return { calls: Math.round((b.calls - a.calls) / k), tris: Math.round((b.tris - a.tris) / k), shadowCalls: Math.round((b.scalls - a.scalls) / k), shadowTris: Math.round((b.stris - a.stris) / k), instances: Math.round((b.inst - a.inst) / k), cpuMs: +b.cpu.toFixed(2), programs: b.programs, geometries: b.mem.geometries, textures: b.mem.textures };
        };
        // the views: place, height, yaw
        const place = (view, hour, back) => page.evaluate(([view, hour, back]) => {
            const g = window.__NH, plan = g.world.plan;
            let cam;
            const road = (x, z, up) => {
                const nr = plan.nearestRoad(x, z, 900), e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b];
                const len = Math.hypot(B.x - A.x, B.z - A.z) || 1, yaw = Math.atan2(B.x - A.x, B.z - A.z);
                const cx = A.x + (B.x - A.x) * 0.22 - (B.z - A.z) / len * 2.2, cz = A.z + (B.z - A.z) * 0.22 + (B.x - A.x) / len * 2.2;
                return { x: cx, y: g.world.groundAt(cx, cz) + up, z: cz, yaw, pitch: up > 10 ? -0.25 : -0.04 };
            };
            if (view === 'street') cam = road(2, 625, 1.9);
            else if (view === 'tall') cam = road(2, 625, 120);
            else if (view === 'miami') { const sp = (plan.viewSpots || {}).downtownMiami || { x: 2, z: 625 }; cam = road(sp.x, sp.z, 1.9); }
            else if (view === 'keys') {
                const z = plan.nodes[plan.gridNode[332 * 299 + 140]].z, x = -400;
                cam = { x, y: plan.deckAt(x, z) + 1.9, z: z + 1.8, yaw: -Math.PI / 2, pitch: -0.03 };
            } else { const x = 5000, z = -2700; cam = { x, y: Math.max(0, g.world.groundAt(x, z)) + 1.9, z, yaw: 2.4, pitch: -0.04 }; }
            if (back) cam.yaw += Math.PI;
            g.debugCam = cam;
            g.hour = hour;
            return cam;
        }, [view, hour, back]);

        if (MODES.includes('measure')) {
            for (const v of VIEWS) for (const hour of [13, 23]) for (const back of [false, true]) {
                await place(v, hour, back);
                await settle();
                const s = await sample(3);
                const key = `${v}_${hour === 13 ? 'day' : 'night'}_${back ? 'back' : 'fwd'}`;
                out.views[key] = s;
                console.log(`[lod] ${level} ${key}: ${s.calls} draws, ${(s.tris / 1000).toFixed(0)}k tris, shadow ${s.shadowCalls} / ${(s.shadowTris / 1000).toFixed(0)}k, ${s.instances} copies, cpu ${s.cpuMs} ms, ${s.programs} programs, ${s.geometries} geo, ${s.textures} tex`);
            }
        }
        // the tower the distance shots and the walk-in look at: the tallest building near Downtown's start
        const tower = await page.evaluate(() => {
            const g = window.__NH, city = g.world.city;
            let best = null;
            for (const ch of city.sil.values()) for (const b of ch.boxes || []) { const d = Math.hypot(b.x - 2, b.z - 625); if (d < 700 && (!best || b.h > best.h)) best = b; }
            return best ? { x: best.x, z: best.z, y0: best.y0, h: best.h, w: best.w, d: best.d } : { x: 2, z: 625, y0: 0, h: 60, w: 20, d: 20 };
        });
        // a camera `dist` metres from the tower (from the south-west, 1.9 m up at 50 m, rising with distance) looking at its middle
        const at = (dist, hour) => page.evaluate(([t, dist, hour]) => {
            const g = window.__NH, a = -0.75;
            const x = t.x + Math.sin(a) * dist, z = t.z + Math.cos(a) * dist;
            const y = Math.max(g.world.groundAt(x, z), 0) + 1.9 + Math.min(60, dist * 0.02);
            const ty = t.y0 + t.h * 0.45;
            g.debugCam = { x, y, z, yaw: Math.atan2(t.x - x, t.z - z), pitch: Math.atan2(ty - y, dist) };
            g.hour = hour;
        }, [tower, dist, hour]);
        if (MODES.includes('shots') && level === LEVELS[0] || MODES.includes('bands')) {
            await page.setViewportSize({ width: 1280, height: 720 });
            for (const dist of [50, 200, 800, 3000]) for (const hour of [13, 23]) {
                await at(dist, hour);
                await settle();
                const s = await sample(2);
                out.bands[`${dist}m_${hour === 13 ? 'day' : 'night'}`] = s;
                console.log(`[lod] ${level} tower at ${dist} m ${hour === 13 ? 'day' : 'night'}: ${s.calls} draws, ${(s.tris / 1000).toFixed(0)}k tris, ${s.instances} copies`);
                if (process.argv.includes('--calls') && hour === 13) {
                    // every draw call of one frame by what it draws
                    const T = await page.evaluate(() => new Promise((res) => {
                        const g = window.__NH, r = g.renderer, T = {};
                        const o = r.renderBufferDirect;
                        r.renderBufferDirect = function (cam, sc, geo, mat, obj, grp) {
                            let p = obj, names = []; for (let k = 0; k < 3 && p; k++, p = p.parent) if (p.name) names.push(p.name);
                            const k = `${names.join('<') || obj.type}|${mat && (mat.name || mat.type)}|${obj.isInstancedMesh ? 'inst' + obj.count : ''}|${r.getRenderTarget() ? 'rt' : 'screen'}`;
                            T[k] = (T[k] || 0) + 1; return o.call(this, cam, sc, geo, mat, obj, grp);
                        };
                        const f0 = g.stats.frames;
                        const tick = () => { if (g.stats.frames >= f0 + 2) { r.renderBufferDirect = o; res(T); } else setTimeout(tick, 20); };
                        tick();
                    }));
                    console.log(`[lod] calls at ${dist} m (2 frames): ${Object.entries(T).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `${n} ${k}`).join('; ')}`);
                }
                if (MODES.includes('shots') && level === LEVELS[0]) await page.screenshot({ path: path.join(outDir, `${TAG}_${level}_${dist}m_${hour === 13 ? 'day' : 'night'}.jpg`), type: 'jpeg', quality: 82, timeout: 600000 });
            }
            await page.setViewportSize({ width: W, height: H });
        }
        if (MODES.includes('walk') && level === LEVELS[0]) {
            // geometric steps from 1600 m to 40 m
            // (time stands almost still: cars, people and clouds do not move between the steps, only the camera)
            await page.evaluate(() => { window.__NH.timeScale = 1e-6; });
            const N = Number(arg('steps', 60)), frames = [], steps = [];
            for (let i = 0; i <= N; i++) {
                const d = 1600 * Math.pow(40 / 1600, i / N);
                await at(d, 13);
                await settle();
                const png = await page.screenshot({ type: 'png', timeout: 600000 });
                frames.push(readPng(png));
                if (i % 10 === 0) fs.writeFileSync(path.join(outDir, `${TAG}_walk_${String(i).padStart(2, '0')}_${Math.round(d)}m.png`), png);
            }
            await page.evaluate(() => { window.__NH.timeScale = 0; });
            for (let i = 1; i < frames.length; i++) steps.push(gridDiff(frames[i - 1], frames[i]));
            // per window: the largest step against the median step of that window
            const nc = steps[0].length, worst = [];
            for (let c = 0; c < nc; c++) {
                const col = steps.map((s) => s[c]).sort((a, b) => a - b), med = col[col.length >> 1] || 1;
                let mx = 0, at = 0; steps.forEach((s, i) => { if (s[c] > mx) { mx = s[c]; at = i + 1; } });
                worst.push({ cell: c, ratio: +(mx / Math.max(med, 0.5)).toFixed(2), max: +mx.toFixed(1), median: +med.toFixed(1), step: at });
            }
            worst.sort((a, b) => b.ratio - a.ratio);
            out.walk = { steps: N, worst: worst.slice(0, 6) };
            console.log(`[lod] ${level} walk-in: worst windows ${worst.slice(0, 4).map((w) => `cell ${w.cell} step ${w.step}: ${w.max} vs median ${w.median} (x${w.ratio})`).join('; ')}`);
        }
        if (MODES.includes('turn')) {
            for (const v of ['street', 'tall']) {
                await place(v, 13, false);
                await settle();
                await place(v, 13, true);
                await waitFrames(1);        // one frame after the turn
                const first = readPng(await page.screenshot({ type: 'png', timeout: 600000 }));
                await settle();
                const later = readPng(await page.screenshot({ type: 'png', timeout: 600000 }));
                const share = shareDiff(first, later);
                out.turn[v] = +share.toFixed(4);
                console.log(`[lod] ${level} turn 180 at ${v}: ${(share * 100).toFixed(2)} % of pixels differ between the first frame after the turn and the settled view`);
                if (share > 0.03) bad++;
            }
            if (level === LEVELS[0]) { await place('street', 13, true); await waitFrames(1); await page.screenshot({ path: path.join(outDir, `${TAG}_${level}_turn_street.jpg`), type: 'jpeg', quality: 80, timeout: 600000 }); }
        }
        if (errors.length) { console.log(`[lod] ${level} page errors: ${errors.slice(0, 5).join(' | ')}`); bad++; }
        out.errors = errors.slice(0, 10);
    } catch (e) {
        console.log(`[lod] ${level} FAILED: ${e && e.stack || e}`);
        out.failed = String(e && e.message || e);
        bad++;
    } finally {
        await browser.close();
        fs.writeFileSync(jsonOut, JSON.stringify(report, null, 1));
    }
}
clearTimeout(kill);
console.log(`[lod] written ${path.relative(process.cwd(), jsonOut)}; ${bad ? `${bad} problem(s)` : 'all fine'}`);
process.exit(bad ? 1 : 0);
