// Draw calls and triangles per frame at each quality level, against the budgets in
// web/src/core/settings.js (BUDGET). Counts only: they do not depend on how fast the
// machine is, so a software renderer measures them as well as a graphics card does.
//
//   node web/test/budget.mjs [--html web/dist/NeonHarbor-lite.html] [--quality low,medium,high,ultra]
//        [--w 480 --h 270] [--frames 4] [--out web/test/shots/budget_report.json]
//        [--at oceanDrive|brickell|downtownMiami|x,z]   the views at another place than Downtown Core
//        [--script 1 [--scriptframes 1500] [--views none]]   the frame-time budget as well, or alone:
//        the game's own work in a frame (script time, frames over 8 ms, the worst frame, garbage)
//        with nothing drawn, against BUDGET[level].scriptMs, over8, worstMs and allocKB. Times
//        depend on the machine: the budgets are for the build machine and have room in them.
//
// Views (all by day, clear, from a fixed camera; 'swamp' and 'swamphigh': the Everglades at
// (5000, -2700), eye height and 40 m up): 'street' (a Downtown street at eye
// height, the view of web/test/render.mjs), 'chase' (behind and above the player's car)
// and 'high' (40 m over Downtown, looking along it: the worst case for draw distance);
// with --views also 'bridge' and 'bridgehigh' (the Florida Keys: on the Seven Mile Bridge's
// deck looking west down the chain, and 40 m over it).
// Every renderer.render() of a frame is counted, shadow maps (and the wet-road mirror
// when it runs) included, so the same script also measures builds without the
// frame pipeline (an older build: the 'before' figures).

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
const { RECORD, AUTOPILOT, analyse } = await import(pathToFileURL(path.join(here, 'lib', 'frames.mjs')).href);
const { BUDGET } = await import(pathToFileURL(path.join(here, '..', 'src', 'core', 'settings.js')).href);
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
fs.mkdirSync(path.join(here, 'shots'), { recursive: true });
const html = path.resolve(arg('html', path.join(here, '..', 'dist', 'NeonHarbor-lite.html')));
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const levels = arg('quality', 'verylow,low,medium,high,ultra').split(',');
const W = Number(arg('w', 480)), H = Number(arg('h', 270)), FRAMES = Number(arg('frames', 4));
const VIEWS = arg('views', 'street,chase,high').split(',').filter((v) => v && v !== 'none');
// --script 1: also the frame-time budget (the game's own work, nothing drawn); --views none for that alone
const doScript = arg('script', '0') === '1', SCRIPT_FRAMES = Number(arg('scriptframes', 1500));

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
const kill = setTimeout(() => { console.error('[budget] timed out'); process.exit(3); }, Number(arg('minutes', 40)) * 60000);
const report = { html: path.basename(html), width: W, height: H, levels: {} };
let over = 0;
try {
    for (const level of levels) {
        const page = await browser.newPage({ viewport: { width: W, height: H } });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        // (settings seeded at start-up: fine here because this test never reloads a page)
        await page.addInitScript((s) => {
            try {
                let name = '';
                const c = document.createElement('canvas'), gl = c.getContext('webgl2');
                if (gl) {
                    name = String(gl.getParameter(gl.RENDERER) || '');
                    if (!name || /^webkit webgl$/i.test(name)) { const i = gl.getExtension('WEBGL_debug_renderer_info'); if (i) name = String(gl.getParameter(i.UNMASKED_RENDERER_WEBGL) || name); }
                    const l = gl.getExtension('WEBGL_lose_context'); if (l) l.loseContext();
                }
                s.device = { v: 1, raw: name, ms: 5, tier: 4, base: 4, chosen: {}, stepped: null };
                try { Element.prototype.requestPointerLock = function () { return Promise.reject(new Error('no pointer lock in this test')); }; } catch (e) { /* as it is */ }
                for (const k of ['neonharbor.save.v1', 'sbs.save.v1']) localStorage.removeItem(k);
                for (const k of ['neonharbor.settings.v1', 'sbs.settings.v1']) localStorage.setItem(k, JSON.stringify(s));
            } catch (e) { /* the game copes */ }
        }, { quality: level, shadows: level !== 'low' && level !== 'verylow', autoRes: false, weather: 'clear', traffic: 1, people: 1, softBody: false, fpsCap: 0, manual: { quality: true, autoRes: true } });
        await page.goto(pathToFileURL(html).href, { timeout: 900000 });
        await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 1800000, polling: 1000 });
        const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
        if (fatal) throw new Error(`start-up error screen: ${fatal.slice(0, 600)}`);
        await page.evaluate(() => document.getElementById('btn-play').click());
        await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 1800000, polling: 500 });
        // count every render() and every shadow-map render of a frame
        await page.evaluate(() => {
            window.__progs0 = new Set(window.__NH.renderer.info.programs);     // (as the warm-up left them: --stepdown compares)
            const g = window.__NH, r = g.renderer, info = r.info, acc = (window.__acc = { calls: 0, tris: 0, scalls: 0, stris: 0, renders: 0 });
            const delta = (a, b) => (b >= a ? b - a : b);
            const render = r.render;
            r.render = function (s, c) {
                const c0 = info.render.calls, t0 = info.render.triangles;
                render.call(this, s, c);
                acc.calls += delta(c0, info.render.calls); acc.tris += delta(t0, info.render.triangles); acc.renders++;
            };
            const sm = r.shadowMap, srender = sm.render;
            sm.render = function (...a) {
                const c0 = info.render.calls, t0 = info.render.triangles;
                srender.apply(this, a);
                acc.scalls += delta(c0, info.render.calls); acc.stris += delta(t0, info.render.triangles);
            };
        });
        const waitFrames = async (n) => { const f0 = await page.evaluate(() => window.__NH.stats.frames); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 1800000, polling: 200 }); };
        const view = (kind) => page.evaluate(([kind, at]) => {
            const g = window.__NH, plan = g.world.plan;
            // (the Everglades: a fixed spot in the south of Cedar Fork, the same coordinates as the
            // farmland that was there, at eye height and from 40 m, looking south-east over it)
            if (kind === 'swamp' || kind === 'swamphigh') {
                const x = 5000, z = -2700, gy = Math.max(0, g.world.groundAt(x, z));
                g.debugCam = { x, y: gy + (kind === 'swamp' ? 1.9 : 40), z, yaw: 2.4, pitch: kind === 'swamp' ? -0.04 : -0.22 };
                const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden';
                g.hour = 13; g.settings.dayMinutes = 100000;
                g.world.weather.setting = 'clear'; g.world.weather.set('clear', true); g.world.weather.wet = 0;
                return;
            }
            // (--at: another place than Downtown Core's street, by name of the plan's view spots or as x,z)
            const sp = /^-?[\d.]+,-?[\d.]+$/.test(at) ? { x: +at.split(',')[0], z: +at.split(',')[1] } : (plan.viewSpots || {})[at];
            const nr = plan.nearestRoad(sp ? sp.x : 2, sp ? sp.z : 625, 900), e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b];
            const len = Math.hypot(B.x - A.x, B.z - A.z) || 1, yaw = Math.atan2(B.x - A.x, B.z - A.z);
            if (kind === 'bridge' || kind === 'bridgehigh') {
                // the Florida Keys: on the Seven Mile Bridge's deck looking west along it (lots of
                // water, the far view down the chain), or 40 m over it
                const z = plan.nodes[plan.gridNode[332 * 299 + 140]].z, x = -400;
                const y = kind === 'bridge' ? plan.deckAt(x, z) + 1.9 : plan.deckAt(x, z) + 40;
                g.debugCam = { x, y, z: z + 1.8, yaw: -Math.PI / 2, pitch: kind === 'bridge' ? -0.03 : -0.2 };
            } else if (kind === 'chase') {
                const v = g.vehicle || g.ownCar, p = v.pos || v.group.position;
                const f = v.forward ? v.forward(new p.constructor()) : { x: 0, z: 1 };
                const a = Math.atan2(f.x, f.z);
                g.debugCam = { x: p.x - Math.sin(a) * 7, y: p.y + 2.6, z: p.z - Math.cos(a) * 7, yaw: a, pitch: -0.14 };
            } else {
                const cx = A.x + (B.x - A.x) * 0.22 - (B.z - A.z) / len * 2.2, cz = A.z + (B.z - A.z) * 0.22 + (B.x - A.x) / len * 2.2;
                g.debugCam = kind === 'high' ? { x: cx, y: g.world.groundAt(cx, cz) + 40, z: cz, yaw, pitch: -0.22 } : { x: cx, y: g.world.groundAt(cx, cz) + 1.9, z: cz, yaw, pitch: -0.04 };
            }
            const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden';
            g.hour = 13; g.settings.dayMinutes = 100000;
            g.world.weather.setting = 'clear'; g.world.weather.set('clear', true); g.world.weather.wet = 0;
        }, [kind, arg('at', '2,625')]);
        const sample = async (n) => {
            const a = await page.evaluate(() => ({ ...window.__acc, f: window.__NH.stats.frames }));
            await waitFrames(n);
            const b = await page.evaluate(() => ({ ...window.__acc, f: window.__NH.stats.frames }));
            const k = Math.max(1, b.f - a.f);
            // the most expensive frame is not known from sums: report the mean and, for the
            // shadow passes that are spread over frames, the mean too
            return { frames: k, calls: Math.round((b.calls - a.calls) / k), triangles: Math.round((b.tris - a.tris) / k), shadowCalls: Math.round((b.scalls - a.scalls) / k), shadowTriangles: Math.round((b.stris - a.stris) / k), renders: +((b.renders - a.renders) / k).toFixed(2) };
        };
        const out = report.levels[level] = { views: {} };
        for (const v of VIEWS) {
            await view(v);
            await waitFrames(3);
            // (wait until the land round the camera has been built: a place far from the start)
            for (let k = 0; k < 600; k++) { if (await page.evaluate(() => { const st = window.__NH.world.stream; return !st || st.idle; })) break; await waitFrames(2); }
            await waitFrames(3);
            // one frame at a time as well, to find the worst frame of the shadow rotation
            let worst = null;
            for (let i = 0; i < 4; i++) { const s = await sample(1); if (!worst || s.calls > worst.calls) worst = s; }
            const mean = await sample(FRAMES);
            if (process.argv.includes('--shots')) await page.screenshot({ path: path.join(here, 'shots', `budget_${arg('tag', 'now')}_${level}_${v}.jpg`), type: 'jpeg', quality: 85, timeout: 600000 });
            const budget = arg('html', '') && !process.argv.includes('--judge') ? null : BUDGET[level];
            out.views[v] = { mean, worst, programs: await page.evaluate(() => window.__NH.renderer.info.programs.length) };
            console.log(`[budget] ${level} ${v}: mean ${mean.calls} draws / ${(mean.triangles / 1000).toFixed(0)}k tris (shadows ${mean.shadowCalls} / ${(mean.shadowTriangles / 1000).toFixed(0)}k), worst frame ${worst.calls} / ${(worst.triangles / 1000).toFixed(0)}k, ${mean.renders} renders a frame${budget ? `; budget ${budget.calls} / ${(budget.triangles / 1000).toFixed(0)}k` : ''}`);
            if (budget && (worst.calls > budget.calls || worst.triangles > budget.triangles)) over++;
        }
        if (process.argv.includes('--calls')) {
            // every draw call of one frame, by what it draws (renderBufferDirect), per view
            for (const v of VIEWS) {
                await view(v); await waitFrames(3);
                await page.evaluate(() => {
                    const g = window.__NH, r = g.renderer, T = (window.__calls = {});
                    // who owns each top-level group: a search of the game's objects, two levels deep
                    if (!window.__owners) {
                        const own = (window.__owners = new Map()), seen = new Set();
                        const look = (o, path, depth) => {
                            if (!o || typeof o !== 'object' || seen.has(o) || depth > 3) return;
                            seen.add(o);
                            if (o.isObject3D) { if (!own.has(o)) own.set(o, path); return; }
                            if (Array.isArray(o)) { for (let i = 0; i < Math.min(o.length, 40); i++) look(o[i], path + '[' + i + ']', depth + 1); return; }
                            if (o instanceof Map || o instanceof Set || ArrayBuffer.isView(o)) return;
                            for (const k of Object.keys(o)) { if (k === 'scene' || k === 'renderer' || k === 'camera' || k === 'game' || k === 'parent') continue; let v; try { v = o[k]; } catch (e) { continue; } look(v, path + '.' + k, depth + 1); }
                        };
                        look(g, 'game', 0);
                    }
                    const label = (o, m) => {
                        const names = []; let p = o;
                        for (let k = 0; k < 4 && p && p !== g.scene; k++, p = p.parent) if (p.name) names.push(p.name);
                        let top = o; while (top.parent && top.parent !== g.scene) top = top.parent;
                        const tn = top !== o ? `@${window.__owners.get(top) || top.name || top.type}[${top.children.length}]` : (window.__owners.get(o) ? '=' + window.__owners.get(o) : '');
                        const mk = m && m.isShaderMaterial && m.uniforms ? '{' + Object.keys(m.uniforms).slice(0, 3).join(',') + '}' : '';
                        const geo = o.geometry, nv = geo && geo.attributes.position ? geo.attributes.position.count : 0;
                        return `${names.join('<') || '?'}${tn}|${o.isInstancedMesh ? 'inst' + o.count : o.type}|${(m && (m.name || m.type)) || '-'}${mk}|${nv}v`;
                    };
                    if (!r.__rbd) { const o = r.renderBufferDirect; r.__rbd = o; r.renderBufferDirect = function (cam, sc, geo, mat, obj, grp) { if (window.__callsOn) { const k = (r.getRenderTarget() ? '' : 'canvas:') + (sc && sc.isScene && sc !== g.scene ? 'pass:' : '') + label(obj, mat); const W = window.__calls; W[k] = (W[k] || 0) + 1; } return o.call(this, cam, sc, geo, mat, obj, grp); }; }
                    window.__callsOn = false;
                });
                const f0 = await page.evaluate(() => window.__NH.stats.frames);
                await page.waitForFunction((f) => window.__NH.stats.frames > f, f0, { timeout: 600000, polling: 50 });
                // one whole frame: switched on and off at frame boundaries by the game's own counter
                await page.evaluate(() => new Promise((res) => { const g = window.__NH, f1 = g.stats.frames; const tick = () => { if (g.stats.frames === f1 + 1 && !window.__callsOn) { window.__callsOn = true; window.__cf = g.stats.frames; } if (window.__callsOn && g.stats.frames >= window.__cf + 1) { window.__callsOn = false; res(); return; } setTimeout(tick, 0); }; tick(); }));
                const T = await page.evaluate(() => window.__calls);
                const rows = Object.entries(T).sort((a, b) => b[1] - a[1]);
                console.log(`[budget] ${level} ${v} calls of one frame (${rows.reduce((a, r) => a + r[1], 0)}): ${rows.map(([k, n]) => `${n} ${k}`).join('; ')}`);
            }
        }
        if (process.argv.includes('--list')) {
            // every instanced mesh and every big mesh in the scene, for finding what a draw is
            const rows = await page.evaluate(() => {
                const g = window.__NH, out = [];
                const fieldOf = new Map();
                for (const f of g.world.city.fields || []) { if (f.mesh) fieldOf.set(f.mesh, f.constructor.name); for (const m of f.meshes || []) fieldOf.set(m, f.constructor.name); }
                g.scene.traverse((o) => {
                    if (!(o.isMesh || o.isPoints || o.isLine)) return;
                    const geo = o.geometry, nv = geo.attributes.position ? geo.attributes.position.count : 0, ni = geo.index ? geo.index.count : nv;
                    if (!o.isInstancedMesh && ni < 3000) {
                        // small meshes: counted by their place in the tree
                        let vis = o.visible; for (let p = o.parent; p && vis; p = p.parent) vis = p.visible;
                        if (!vis) return;
                        const names = []; let p = o; for (let k = 0; k < 5 && p && p !== g.scene; k++, p = p.parent) names.push(p.name || p.type);
                        const d = o.getWorldPosition(new o.position.constructor()).distanceTo(g.camera.position);
                        out.push(`small ${names.join('<')} cast${o.castShadow ? 1 : 0} d${d < 50 ? '<50' : d < 200 ? '<200' : '200+'}`);
                        return;
                    }
                    const names = []; let p = o; for (let k = 0; k < 4 && p && p !== g.scene; k++, p = p.parent) names.push(p.name || p.type);
                    const m = Array.isArray(o.material) ? o.material[0] : o.material;
                    out.push(`${names.join('<')} v${nv} i${ni} n${o.isInstancedMesh ? `${o.count}/${o.instanceMatrix.count}` : '-'} vis${o.visible ? 1 : 0} cast${o.castShadow ? 1 : 0} fc${o.frustumCulled ? 1 : 0} ${m && (m.name || m.type)} ${fieldOf.get(o) || ''}${o.userData.nhCulled ? ' culled' : ''} ud:${Object.keys(o.userData).join(',')}`);
                });
                return out;
            });
            const counts = {};
            for (const r of rows) if (r.startsWith('small ')) counts[r] = (counts[r] || 0) + 1; else console.log(`[budget] ${level} mesh: ${r}`);
            for (const [k, n] of Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 40)) console.log(`[budget] ${level} ${n} x ${k}`);
        }
        if (process.argv.includes('--detail')) {
            // what the draws and triangles of the street view are made of, main view and shadows apart
            await view('street'); await waitFrames(3);
            await page.evaluate(() => {
                const g = window.__NH, D = (window.__det = { main: {}, shadow: {} });
                const label = (o) => {
                    // the names up the tree (three levels), the material's name or type, how many vertices
                    const names = []; let p = o;
                    for (let k = 0; k < 4 && p && p !== g.scene; k++, p = p.parent) if (p.name) names.push(p.name);
                    const m = Array.isArray(o.material) ? o.material[0] : o.material;
                    const geo = o.geometry, nv = geo && geo.attributes.position ? geo.attributes.position.count : 0;
                    let top = o; while (top.parent && top.parent !== g.scene) top = top.parent;
                    const ti = g.scene.children.indexOf(top);
                    const tl = top === o ? '' : `@top${ti}(${top.children.length} children${top.userData && Object.keys(top.userData).length ? ' ' + Object.keys(top.userData).join(',') : ''})`;
                    return `${names.join('<') || '?'}${tl}|${o.isInstancedMesh ? 'inst' : o.type}|${(m && (m.name || m.type)) || '-'}|${nv < 100 ? nv : nv < 1000 ? '<1k' : nv < 10000 ? '<10k' : '10k+'}v`;
                };
                const tris = (o, geo) => {
                    const n = geo.index ? geo.index.count : geo.attributes.position ? geo.attributes.position.count : 0;
                    const dr = Math.min(n, geo.drawRange.count);
                    return (o.isPoints || o.isLine ? dr : dr / 3) * (o.isInstancedMesh ? o.count : geo.isInstancedBufferGeometry ? geo.instanceCount : 1);
                };
                const add = (T, o, geo) => { const k = label(o), e = T[k] || (T[k] = { calls: 0, tris: 0 }); e.calls++; e.tris += tris(o, geo); };
                g.scene.traverse((o) => {
                    if (o.__det || !(o.isMesh || o.isPoints || o.isLine)) return;
                    o.__det = true;
                    const a = o.onBeforeRender, b = o.onBeforeShadow;
                    o.onBeforeRender = function (r, s, c, geo, ...rest) { if (window.__detOn) add(D.main, o, geo); return a.call(this, r, s, c, geo, ...rest); };
                    o.onBeforeShadow = function (r, obj, c, sc, geo, ...rest) { if (window.__detOn) add(D.shadow, o, geo); return b.call(this, r, obj, c, sc, geo, ...rest); };
                });
            });
            await page.evaluate(() => { window.__detOn = true; window.__det.main = {}; window.__det.shadow = {}; });
            await waitFrames(4);
            const det = await page.evaluate(() => { window.__detOn = false; return window.__det; });
            for (const which of ['main', 'shadow']) {
                const rows = Object.entries(det[which]).sort((a, b) => b[1].tris - a[1].tris).slice(0, 18);
                console.log(`[budget] ${level} street ${which}, a frame: ${rows.map(([k, e]) => `${k} ${(e.calls / 4).toFixed(1)}/${(e.tris / 4000).toFixed(0)}k`).join('; ')}`);
            }
            out.detail = det;
        }
        if (process.argv.includes('--stepdown')) {
            // one level down in play (as the automatic tuner does): which programs are new
            const names = () => page.evaluate(() => window.__NH.renderer.info.programs.map((p) => p.name + '|' + p.cacheKey));
            const before = new Set(await names());
            if (process.argv.includes('--tour')) {
                for (const [x, z] of [[677, 1025], [-798, 1025], [-648, 575], [-1173, -425], [977, 475], [1127, -575]]) {
                    await page.evaluate(([x, z]) => { const g = window.__NH; g.debugCam = { x, y: g.world.groundAt(x, z) + 30, z, yaw: 0.6, pitch: -0.3 }; }, [x, z]);
                    await waitFrames(3);
                }
            }
            const order = ['verylow', 'low', 'medium', 'high', 'ultra'];
            await page.evaluate((q) => { const g = window.__NH; g.settings.quality = q; g.applySettings('all'); }, order[Math.max(0, order.indexOf(level) - 1)]);
            await waitFrames(6);
            const after = await names();
            const fresh = after.filter((n) => !before.has(n));
            const diff = (n) => { const b = [...before].find((x) => x.split('|')[0] === n.split('|')[0]); if (!b) return n.slice(0, 300); const A = n.split(','), B = b.split(','); return n.split('|')[0] + ': ' + A.map((x, i) => (x !== B[i] ? `#${i} ${B[i]} -> ${x}` : '')).filter(Boolean).slice(0, 8).join(' '); };
            const who = await page.evaluate(() => {
                const g = window.__NH, r = g.renderer, fresh = r.info.programs.filter((p) => !window.__progs0.has(p)), out = [];
                const seen = new Set();
                const look = (root) => root.traverse((o) => {
                    if (!o.material) return;
                    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
                        const pr = r.properties.get(m), prog = pr && pr.currentProgram;
                        if (prog && fresh.includes(prog) && !seen.has(o)) { seen.add(o); const names = []; let p = o; for (let k = 0; k < 5 && p; k++, p = p.parent) names.push(p.name || p.type); out.push(`${names.join('<')} ${m.type} ${m.name} inst${o.isInstancedMesh ? o.count : '-'} cast${o.castShadow ? 1 : 0} recv${o.receiveShadow ? 1 : 0} key:${m.customProgramCacheKey ? m.customProgramCacheKey() : ''}`); }
                    }
                });
                look(g.scene);
                return fresh.length + ' fresh; ' + out.slice(0, 10).join(' || ');
            });
            console.log(`[budget] ${level} new programs are used by: ${who}`);
            console.log(`[budget] ${level} stepped down: ${before.size} -> ${after.length} programs; new: ${fresh.map(diff).join(' || ')}`);
        }
        if (doScript) {
            // the game's own work in a frame, nothing drawn, the player's car driving itself through
            // the city: script time, long frames and garbage against BUDGET[level]
            await page.evaluate(RECORD, { drawEvery: 0 });
            await page.evaluate(AUTOPILOT);
            await page.evaluate(() => { const g = window.__NH; g.debugCam = null; g.noDraw = true; g.settings.dayMinutes = 12; if (g.mode !== 'drive') g.enterVehicle(g.ownCar, true); });
            await waitFrames(90);
            await page.evaluate(() => window.__R.begin('city, driving'));
            await waitFrames(SCRIPT_FRAMES);
            const sc = analyse(await page.evaluate(() => window.__R.take()))[0];
            const B = BUDGET[level] || {};
            out.script = { frames: sc.frames, median: sc.median, p99: sc.p99, worst: sc.worst, over8PerMin: sc.over8PerMin, allocKB: sc.allocKB };
            console.log(`[budget] ${level} script: ${sc.frames} frames, median ${sc.median.toFixed(2)} ms (budget ${B.scriptMs}), 99 % ${sc.p99.toFixed(1)} ms, frames over 8 ms ${sc.over8PerMin.toFixed(1)} a minute (budget ${B.over8}), worst ${sc.worst.toFixed(1)} ms (budget ${B.worstMs}), ${sc.allocKB.toFixed(0)} KB allocated a frame (budget ${B.allocKB})`);
            for (const l of sc.long.slice().sort((a, b) => b.script - a.script).slice(0, 5)) console.log(`[budget]   ${l.script.toFixed(1)} ms: ${l.parts.slice(0, 4).map((p) => `${p[0]} ${p[1]}`).join(', ')}${l.note ? ' | ' + l.note : ''}`);
            if (B.scriptMs && (sc.median > B.scriptMs || sc.over8PerMin > B.over8 || sc.worst > B.worstMs || sc.allocKB > B.allocKB)) { over++; console.log(`[budget] ${level}: the game's own work in a frame is over its budget`); }
        }
        const pr = await page.evaluate(() => { const g = window.__NH; return g.post && g.post.report ? g.post.report() : null; });
        if (pr) out.passes = pr.passes.filter((p) => p.ran).map((p) => `${p.name} ${p.calls}/${Math.round(p.triangles / 1000)}k`).join(', ');
        if (pr) console.log(`[budget] ${level}: last frame by pass: ${out.passes}; drawn at ${pr.usedWidth} x ${pr.usedHeight} of ${pr.width} x ${pr.height}`);
        if (errors.length) console.log(`[budget] ${level}: page errors: ${errors.slice(0, 3).join(' | ')}`);
        await page.close();
    }
} catch (e) {
    console.error('[budget] failed:', e.message.split('\n').slice(0, 3).join(' '));
    over++;
} finally {
    clearTimeout(kill);
    await browser.close();
}
fs.mkdirSync(path.join(here, 'shots'), { recursive: true });
fs.writeFileSync(arg('out', path.join(here, 'shots', 'budget_report.json')), JSON.stringify(report, null, 1));
console.log(over ? `[budget] ${over} view(s) over budget` : '[budget] every view within its budget');
process.exit(over ? 1 : 0);
