// What the camera and the shadow maps draw, looking forward and after turning round, at
// fixed views: draw calls, triangles, instances, shadow-pass draws, the city's own script
// time a frame, and what the visibility work (world/visibility.js) left out. Counts do not
// depend on how fast the machine is, so a software renderer measures them as a graphics
// card would; the times are script time round the city's update, not frame times.
//
//   node web/test/view_cull.mjs [--quality low,high,ultra] [--views street,tower,miami,bridge,swamp]
//        [--night 1] [--tag before] [--out web/test/shots/r9-view/view_cull_<tag>.json]
//        [--turn 1]      the fast-turn check: 180 degrees in 0.2 s (12 frames of 15 degrees)
//                        at street level downtown, a picture straight after the turn compared
//                        with one of the same view once everything has settled (no holes)
//        [--shots 1]     1280 x 720 JPEG pictures of each view (web/test/shots/r9-view/)
//        [--w 480 --h 270] [--frames 4]       NH_HTML=... or --html for another build
//
// Views (by day; --night 1 adds the street at night): 'street' (a Downtown street at
// eye height), 'tower' (90 m over Downtown looking along it), 'miami' (Ocean Drive at eye
// height), 'bridge' (the Keys: on the Seven Mile Bridge deck), 'swamp' (the Everglades at
// eye height). Each is measured looking forward ('fwd') and turned round ('back').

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
const OUT = path.join(here, 'shots', 'r9-view');
fs.mkdirSync(OUT, { recursive: true });
const html = path.resolve(arg('html', process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html')));
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const levels = arg('quality', 'low,high,ultra').split(',');
const VIEWS = arg('views', 'street,tower,miami,bridge,swamp').split(',').filter(Boolean);
const NIGHT = arg('night', '0') === '1', TURN = arg('turn', '0') === '1', SHOTS = arg('shots', '0') === '1';
const tag = arg('tag', 'now');
const W = Number(arg('w', SHOTS || TURN ? 1280 : 480)), H = Number(arg('h', SHOTS || TURN ? 720 : 270)), FRAMES = Number(arg('frames', 2));
const kill = setTimeout(() => { console.error('[view_cull] timed out'); process.exit(3); }, Number(arg('minutes', 150)) * 60000);
const report = { html: path.basename(html), tag, width: W, height: H, levels: {} };
let failed = 0;

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
try {
    for (const level of levels) {
        const page = await browser.newPage({ viewport: { width: W, height: H } });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript((s) => {
            try {
                // (the device seen as a fast one, as web/test/budget.mjs does: nothing is stepped down for it)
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
        }, { quality: level, shadows: level !== 'low' && level !== 'verylow', autoRes: false, weather: 'clear', traffic: 1, people: 1, softBody: false, fpsCap: 0, frameFloor: 'off', manual: { quality: true, autoRes: true } });
        await page.goto(pathToFileURL(html).href, { timeout: 900000 });
        await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 1800000, polling: 1000 });
        const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
        if (fatal) throw new Error(`start-up error screen: ${fatal.slice(0, 600)}`);
        await page.evaluate(() => document.getElementById('btn-play').click());
        await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 1800000, polling: 500 });
        // counters: every render() and every shadow-map render; the city's update time
        await page.evaluate(() => {
            const g = window.__NH, r = g.renderer, info = r.info, acc = (window.__acc = { calls: 0, tris: 0, scalls: 0, stris: 0, cityMs: 0, cityN: 0 });
            const delta = (a, b) => (b >= a ? b - a : b);
            const render = r.render;
            r.render = function (s, c) { const c0 = info.render.calls, t0 = info.render.triangles; render.call(this, s, c); acc.calls += delta(c0, info.render.calls); acc.tris += delta(t0, info.render.triangles); };
            // the frame pipeline's own counts per pass (render/pipeline.js): the scene pass without its shadow maps, the
            // shadow maps (cumulative there), the wet-road mirror
            const pl = g.post && g.post.pipeline;
            if (pl) {
                const end = pl._end;
                pl._end = function (p, sh) { end.call(this, p, sh); if (p.name === 'scene') { acc.vcalls = (acc.vcalls || 0) + p.calls; acc.vtris = (acc.vtris || 0) + p.triangles; acc.vn = (acc.vn || 0) + 1; } if (p.name === 'reflection') { acc.mcalls = (acc.mcalls || 0) + p.calls; } };
                // (its counts are per frame: added up after each frame)
                const prender = pl.render;
                pl.render = function (...a) { const v = prender.apply(this, a); acc.scalls += pl.pass.shadows.calls; acc.stris += pl.pass.shadows.triangles; return v; };
            }
            // the culler's own work before the camera's pass (render/instcull.js; the occlusion picture is drawn there too)
            const cu = g.post && g.post.culler;
            if (cu) { const bv = cu.beginView; acc.cullMs = 0; acc.cullN = 0; cu.beginView = function (...a) { const t = performance.now(); bv.apply(this, a); acc.cullMs += performance.now() - t; acc.cullN++; }; }
            const city = g.world.city, up = city.update;
            city.update = function (...a) { const t = performance.now(); const v = up.apply(this, a); acc.cityMs += performance.now() - t; acc.cityN++; return v; };
            // (the tuner and the frame floor are stopped: a software renderer's frames take seconds, and they would
            // take shadows and detail away; the counts are those of the quality as chosen)
            if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; }
            const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden';
            g.settings.dayMinutes = 100000;
            g.world.weather.setting = 'clear'; g.world.weather.set('clear', true); g.world.weather.wet = 0;
        });
        const frames = () => page.evaluate(() => window.__NH.stats.frames);
        const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 1800000, polling: 100 }); };
        // the camera of a view: { x, y, z, yaw, pitch }
        const camOf = (kind) => page.evaluate((kind) => {
            const g = window.__NH, plan = g.world.plan;
            if (kind === 'swamp') { const x = 5000, z = -2700; return { x, y: Math.max(0, g.world.groundAt(x, z)) + 1.9, z, yaw: 2.4, pitch: -0.04 }; }
            if (kind === 'bridge') { const z = plan.nodes[plan.gridNode[332 * 299 + 140]].z, x = -400; return { x, y: plan.deckAt(x, z) + 1.9, z: z + 1.8, yaw: -Math.PI / 2, pitch: -0.03 }; }
            const sp = kind === 'miami' ? (plan.viewSpots || {}).oceanDrive || { x: 2, z: 625 } : { x: 2, z: 625 };
            const nr = plan.nearestRoad(sp.x, sp.z, 900), e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b];
            const len = Math.hypot(B.x - A.x, B.z - A.z) || 1, yaw = Math.atan2(B.x - A.x, B.z - A.z);
            const cx = A.x + (B.x - A.x) * 0.22 - (B.z - A.z) / len * 2.2, cz = A.z + (B.z - A.z) * 0.22 + (B.x - A.x) / len * 2.2;
            return kind === 'tower' ? { x: cx, y: g.world.groundAt(cx, cz) + 90, z: cz, yaw, pitch: -0.3 } : { x: cx, y: g.world.groundAt(cx, cz) + 1.9, z: cz, yaw, pitch: -0.04 };
        }, kind);
        const setCam = (c, hour) => page.evaluate(([c, hour]) => { const g = window.__NH; g.debugCam = { ...c }; if (hour !== undefined) g.hour = hour; }, [c, hour]);
        const settle = async () => {
            await waitFrames(1);
            for (let k = 0; k < 900; k++) { if (await page.evaluate(() => { const st = window.__NH.world.stream; return !st || st.idle; })) break; await waitFrames(1); }
            await waitFrames(1);
        };
        const sample = async (n) => {
            const a = await page.evaluate(() => ({ ...window.__acc, f: window.__NH.stats.frames }));
            await waitFrames(n);
            const b = await page.evaluate(() => ({ ...window.__acc, f: window.__NH.stats.frames }));
            const k = Math.max(1, b.f - a.f);
            const extra = await page.evaluate(() => {
                const g = window.__NH, c = g.post && g.post.culler, st = g.world.stream, vis = g.world.city.vis;
                return { shadowsOn: !!(g.renderer.shadowMap.enabled && g.post && g.post.csm && g.post.csm.enabled), floor: g.floorLevel || 0, inst: c ? c.report().instances : null, full: st ? st.stats.full : 0, sil: st ? st.stats.sil : 0, vis: vis ? vis.report() : null, fields: Object.fromEntries(Object.entries(g.world.city.F || {}).map(([k, f]) => [k, `${f.mesh.count}/${f.capacity}`])), programs: g.renderer.info.programs.length, geometries: g.renderer.info.memory.geometries };
            });
            const vn = Math.max(1, (b.vn || 0) - (a.vn || 0));
            return { calls: Math.round(((b.vcalls || 0) - (a.vcalls || 0)) / vn), tris: Math.round(((b.vtris || 0) - (a.vtris || 0)) / vn), allCalls: Math.round((b.calls - a.calls) / k), mirrorCalls: Math.round(((b.mcalls || 0) - (a.mcalls || 0)) / k), shadowCalls: Math.round((b.scalls - a.scalls) / k), shadowTris: Math.round((b.stris - a.stris) / k), cityMs: +((b.cityMs - a.cityMs) / Math.max(1, b.cityN - a.cityN)).toFixed(2), cullMs: +(((b.cullMs || 0) - (a.cullMs || 0)) / Math.max(1, (b.cullN || 0) - (a.cullN || 0))).toFixed(2), ...extra };
        };
        const out = report.levels[level] = { views: {} };
        const list = [];
        for (const v of VIEWS) list.push([v, 13]);
        if (NIGHT) for (const v of ['street']) if (VIEWS.includes(v)) list.push([v, 23]);
        if (!TURN) for (const [v, hour] of list) {
            const c = await camOf(v);
            for (const dir of ['fwd', 'back']) {
                const cc = { ...c, yaw: c.yaw + (dir === 'back' ? Math.PI : 0) };
                await setCam(cc, hour);
                await settle();
                const s = await sample(FRAMES);
                const name = `${v}${hour > 20 ? '_night' : ''}_${dir}`;
                out.views[name] = s;
                const i = s.inst ? ` inst ${s.inst[0]} (cascades ${s.inst.slice(1, 4).join('/')})` : '';
                const o = s.vis ? ` occl hid ${s.vis.hidden}/${s.vis.tested} occluders ${s.vis.occluders}` : '';
                console.log(`[view_cull] ${tag} ${level} ${name}: ${s.calls} draws / ${(s.tris / 1000).toFixed(0)}k tris, shadows ${s.shadowCalls} / ${(s.shadowTris / 1000).toFixed(0)}k,${i}${o}, city ${s.cityMs} ms, chunks full ${s.full} sil ${s.sil}`);
                if (SHOTS) await page.screenshot({ path: path.join(OUT, `${tag}_${level}_${name}.jpg`), type: 'jpeg', quality: 85, timeout: 600000 });
                // the occlusion picture itself (world/visibility.js), when there is one: a panorama round the eye, the
                // camera's way in the middle; dark: no wall; light: a wall near, grey: further (up to 520 m)
                if (SHOTS && dir === 'fwd') {
                    const img = await page.evaluate((yaw) => {
                        const v = window.__NH.world.city.vis;
                        if (!v || !v.ready) return null;
                        const C = 512, R = 48, D = v.depth, k = 3, cv = document.createElement('canvas');
                        cv.width = C * k; cv.height = R * k * 2;
                        const x = cv.getContext('2d'), im = x.createImageData(C, R);
                        // camera azimuth (atan2(z, x) of its forward direction) at the middle
                        const fa = Math.atan2(Math.cos(yaw), Math.sin(yaw));
                        for (let row = 0; row < R; row++) for (let c = 0; c < C; c++) {
                            const az = fa + (c - C / 2) / C * Math.PI * 2;
                            let col = Math.floor(az / (Math.PI * 2 / C)) % C; if (col < 0) col += C;
                            const d = D[row * C + col], o = ((R - 1 - row) * C + c) * 4;
                            const g = d === Infinity ? 0 : Math.round(255 - Math.min(1, d / 520) * 190);
                            im.data[o] = d === Infinity ? 20 : g; im.data[o + 1] = d === Infinity ? 30 : g; im.data[o + 2] = d === Infinity ? 60 : g; im.data[o + 3] = 255;
                        }
                        const t = document.createElement('canvas'); t.width = C; t.height = R; t.getContext('2d').putImageData(im, 0, 0);
                        x.imageSmoothingEnabled = false; x.fillStyle = '#000'; x.fillRect(0, 0, cv.width, cv.height);
                        x.drawImage(t, 0, R * k / 2, C * k, R * k);
                        return cv.toDataURL('image/jpeg', 0.9).split(',')[1];
                    }, cc.yaw);
                    if (img) fs.writeFileSync(path.join(OUT, `${tag}_${level}_${name}_occlusion.jpg`), Buffer.from(img, 'base64'));
                }
            }
        }
        if (TURN) {
            // the fast turn: settle facing forward, turn 180 degrees in 12 frames (0.2 s at 60 fps), picture at once; then
            // let everything settle facing the same way and picture again: the two should be the same picture
            const views = VIEWS.filter((v) => v === 'street' || v === 'tower' || v === 'miami');
            out.turn = {};
            for (const v of views) {
                const c = await camOf(v);
                await setCam(c, 13);
                await settle();
                await waitFrames(4);
                // (the game's frame step is fixed while the camera turns: debugCam is set before each frame)
                for (let k = 1; k <= 12; k++) { await setCam({ ...c, yaw: c.yaw + Math.PI * k / 12 }); await waitFrames(1); }
                const st0 = await page.evaluate(() => { const s = window.__NH.world.stream; return { idle: s.idle, full: s.stats.full, sil: s.stats.sil }; });
                const a = await page.screenshot({ type: 'png', timeout: 600000 });
                await settle();
                await waitFrames(8);
                const b = await page.screenshot({ type: 'png', timeout: 600000 });
                fs.writeFileSync(path.join(OUT, `${tag}_${level}_turn_${v}_now.jpg`), await page.evaluate(async ([pa]) => { const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + pa)).blob()); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0); return c.toDataURL('image/jpeg', 0.85).split(',')[1]; }, [a.toString('base64')]), 'base64');
                await page.screenshot({ path: path.join(OUT, `${tag}_${level}_turn_${v}_settled.jpg`), type: 'jpeg', quality: 85, timeout: 600000 });
                const diff = await page.evaluate(async ([pa, pb]) => {
                    const load = async (s) => { const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
                    const A = await load(pa), B = await load(pb);
                    let sum = 0, big = 0, n = A.length / 4;
                    for (let i = 0; i < A.length; i += 4) { const d = (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2])) / 3; sum += d; if (d > 48) big++; }
                    return { mean: +(sum / n).toFixed(2), bigShare: +(big / n * 100).toFixed(2) };
                }, [a.toString('base64'), b.toString('base64')]);
                out.turn[v] = { ...diff, streamAtTurn: st0 };
                // the culler's script time while moving: 12 frames walking 4 m a frame (an occlusion picture each frame or two)
                const m0 = await page.evaluate(() => ({ ms: window.__acc.cullMs || 0, n: window.__acc.cullN || 0 }));
                for (let k = 1; k <= 12; k++) { await setCam({ ...c, yaw: c.yaw + Math.PI, x: c.x - Math.sin(c.yaw) * 4 * k, z: c.z - Math.cos(c.yaw) * 4 * k }); await waitFrames(1); }
                const m1 = await page.evaluate(() => ({ ms: window.__acc.cullMs || 0, n: window.__acc.cullN || 0, vis: window.__NH.world.city.vis ? window.__NH.world.city.vis.report() : null }));
                diff.cullMsMoving = +((m1.ms - m0.ms) / Math.max(1, m1.n - m0.n)).toFixed(2);
                diff.occlusionDrawMs = m1.vis ? m1.vis.meanDrawMs : null;
                // holes would show as large areas of sky or ground where buildings stand: more than 2 % of the pixels far off
                const ok = diff.bigShare < 2;
                if (!ok) failed++;
                console.log(`[view_cull] ${tag} ${level} turn ${v}: picture right after a 180-degree turn in 0.2 s against the settled one: mean difference ${diff.mean}/255, ${diff.bigShare}% of pixels far off (${ok ? 'ok' : 'HOLES?'}), stream at the turn ${JSON.stringify(st0)}; culler script time while walking ${diff.cullMsMoving} ms a frame (occlusion picture ${diff.occlusionDrawMs} ms each)`);
            }
        }
        if (errors.length) { failed++; console.error(`[view_cull] page errors: ${errors.slice(0, 3).join(' | ')}`); }
        await page.close();
    }
} catch (e) { console.error('[view_cull] failed:', e.message); failed++; }
clearTimeout(kill);
const outFile = arg('out', path.join(OUT, `view_cull_${tag}${TURN ? '_turn' : ''}_${levels.join('-')}_${VIEWS.join('-')}${SHOTS ? '_shots' : ''}.json`));
fs.writeFileSync(outFile, JSON.stringify(report, null, 1));
console.log(`[view_cull] wrote ${path.relative(process.cwd(), outFile)}${failed ? `, ${failed} problem(s)` : ''}`);
await browser.close();
process.exit(failed ? 1 : 0);
