// Measurements and pictures for the three-county map.
//
//   node web/test/counties.mjs [--html web/dist/SBS-SandboxSimulator.html] [--quality low|high]
//        [--set before|after|none] [--prefix county] [--shots 1] [--only a,b]
//        [--dd 300,1000,6000]      one picture of the same view at each draw distance
//        [--drive border|tour|laps] drive the camera at 120 km/h: `border` across a county
//                                  line (script time of the world's update per frame),
//                                  `tour` through all three counties for ten minutes of
//                                  driving (GPU memory at the start and at the end), `laps`
//                                  three times round a square across a county line (GPU
//                                  memory after each lap)
//        [--route x0,z0,x1,z1,...] with --drive border: the camera's way instead of the fixed one
//        [--w 640 --h 360]         the window (small: this is software rendering)
//
// Opens the build from file://, notes the time to the title screen, the JS heap and the
// world's own build log, starts a game and, for each fixed view, sets the debug camera
// and prints draw calls and triangles (and saves web/test/shots/<prefix>_<name>.jpg with
// --shots 1). `--set before` uses the views of the one-island map (Downtown, Sunset
// Hills, Pine Ridge), `--set after` one street view and one aerial view per county.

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
const quality = arg('quality', 'high');
const set = arg('set', 'after');
const prefix = arg('prefix', 'county');
const shots = arg('shots', '0') === '1';
const only = arg('only', '');
const drive = arg('drive', '');
const dds = arg('dd', '');
const ddView = arg('ddview', '-3300,-2300,0,300').split(',').map(Number);
const W = Number(arg('w', 640)), H = Number(arg('h', 360));
const outDir = path.join(here, 'shots');
fs.mkdirSync(outDir, { recursive: true });

// name, x, z, kind, hour. kind: street (driver's eye along the nearest road), aerial
// (looking down from 160 m). x may name a place of the plan (plan.viewSpots).
const SETS = {
    none: [],
    before: [
        ['urban_street', 2, 625, 'street', 13],
        ['urban_aerial', 2, 625, 'aerial', 13],
        ['suburb_street', -1173, -425, 'street', 13],
        ['rural_street', 2, -775, 'street', 13],
    ],
    after: [
        ['urban_street', 2, 625, 'street', 13],
        ['urban_aerial', 2, 625, 'aerial', 13],
        ['suburb_street', 'suburb', 0, 'street', 13],
        ['suburb_aerial', 'suburb', 0, 'aerial', 13],
        ['rural_street', 'rural', 0, 'street', 13],
        ['rural_aerial', 'rural', 0, 'aerial', 13],
        ['town_street', 'town', 0, 'street', 13],
        ['midtown_street', 'midtown', 0, 'street', 16],
        ['suburb_night', 'suburb', 0, 'street', 22],
        ['urban_night', 2, 625, 'street', 22],
    ],
    // the content of the whole map (world/districts/): the coastal city round the old island
    // and the counties' new places, by day and by night
    world: [
        ['beach_street', 'beach', 0, 'street', 13],
        ['beach_aerial', 'beach', 0, 'aerial', 13],
        ['beach_night', 'beach', 0, 'street', 22],
        ['marina_aerial', 'marina', 0, 'aerial', 13],
        ['towers_street', 'towers', 0, 'street', 13],
        ['towers_night', 'towers', 0, 'aerial', 22],
        ['port_aerial', 'port', 0, 'aerial', 13],
        ['airport_aerial', 'airport', 0, 'aerial', 13],
        ['stadium_aerial', 'stadium', 0, 'aerial', 13],
        ['suburb_street', 'suburb', 0, 'street', 13],
        ['suburb_aerial', 'suburb', 0, 'aerial', 13],
        ['rural_street', 'rural', 0, 'street', 13],
        ['rural_aerial', 'rural', 0, 'aerial', 13],
        ['town_street', 'town', 0, 'street', 13],
        ['town_night', 'town', 0, 'street', 22],
        ['urban_street', 2, 625, 'street', 13],
    ],
    // the Miami quarter from the map data (world/miami/; web/test/miami.mjs drives through it)
    miami: [
        ['miami_oceandrive', 'oceanDrive', 0, 'street', 13],
        ['miami_brickell', 'brickell', 0, 'street', 13],
        ['miami_downtown', 'downtownMiami', 0, 'aerial', 13],
        ['miami_littlehavana', 'littleHavana', 0, 'street', 13],
        ['miami_wynwood', 'wynwood', 0, 'street', 13],
        ['miami_causeway', 'macarthur', 0, 'aerial', 13],
        ['miami_oceandrive_night', 'oceanDrive', 0, 'street', 22],
        ['urban_street', 2, 625, 'street', 13],
    ],
};
// The drives (x, z of the camera's way; it rides 3 m above the ground).
const ROUTES = {
    before: { border: [[-150, 560], [175, 560]], tour: [[-1500, 560], [1500, 560], [1500, -200], [-1500, -200], [-1500, 900], [1500, 900], [1500, 560], [-1500, 560], [-1500, -200], [1500, -200]] },
    after: { border: [[-3290, -3990], [-3520, -4220]], tour: [[0, 600], [-1500, -1500], [-4000, -4400], [-2000, -6975], [1500, -6975], [3915, -5300], [4800, -2800], [2000, -2500], [0, 600]] },
};

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc'] });
const kill = setTimeout(() => { console.error('[counties] timed out'); process.exit(3); }, Number(arg('minutes', 8)) * 60000);
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    const preset = {
        low: { resScale: 0.6, shadows: false, drawDistance: 700 }, medium: { resScale: 0.8, shadows: true, drawDistance: 1000 },
        high: { resScale: 1, shadows: true, drawDistance: 1400 }, ultra: { resScale: 1, shadows: true, drawDistance: 2000 },
    }[quality];
    // this page is never reloaded, so the start-up script may write the settings
    await page.addInitScript((s) => {
        try {
            // the game would otherwise detect the device on its first start and choose its own
            // settings: say that it has been detected already, and that these were set by hand
            let name = '';
            const c = document.createElement('canvas');
            const gl = c.getContext('webgl2') || c.getContext('webgl');
            if (gl) {
                name = String(gl.getParameter(gl.RENDERER) || '');
                if (!name || /^webkit webgl$/i.test(name)) { const ext = gl.getExtension('WEBGL_debug_renderer_info'); if (ext) name = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || name); }
                const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
            }
            s.device = { v: 1, raw: name, name, kind: 'test', cores: 4, memory: 8, base: 3, tier: 3, ms: 5, why: [], chosen: {}, stepped: null };
            s.manual = { quality: true, resScale: true, shadows: true, drawDistance: true, traffic: true, people: true, effects: true, autoRes: true };
            // (under both names: the game was called Neon Harbor, and builds from before the
            // rename read the old keys)
            for (const k of ['neonharbor.save.v1', 'sbs.save.v1']) localStorage.removeItem(k);
            for (const k of ['neonharbor.settings.v1', 'sbs.settings.v1']) localStorage.setItem(k, JSON.stringify(s));
        } catch (e) { /* ignore */ }
    }, { quality, ...preset, autoRes: false, weather: 'clear', traffic: 1, people: 1 });
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => { if (!/^(file|data|blob):/i.test(r.url())) errors.push(`network request: ${r.url()}`); });
    const t0 = Date.now();
    await page.goto(pathToFileURL(html).href, { timeout: 600000 });
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 900000 });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal}`);
    const loadS = (Date.now() - t0) / 1000;
    const mem = () => page.evaluate(() => {
        if (window.gc) window.gc();
        const g = window.__NH, m = g.renderer.info.memory, s = window.__NH_stream;
        // what is in the scene, by its top-level groups (a count on the graphics card that
        // grows while this does not would be geometry removed without being disposed of)
        const seen = new Set(), by = {};
        g.scene.children.forEach((c, k) => { const n0 = seen.size; c.traverse((o) => { if (o.geometry) seen.add(o.geometry); }); if (seen.size > n0) { const key = c.name || (c.isGroup ? "group" + k : c.type); by[key] = (by[key] || 0) + seen.size - n0; } });
        return { heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1, geometries: m.geometries, textures: m.textures, full: s ? s.full : -1, sil: s ? s.sil : -1, scene: seen.size, by };
    });
    const info = await page.evaluate(() => {
        const g = window.__NH, C = g.world.content, plan = g.world.plan;
        return {
            q: g.quality.name + ' / draw ' + g.quality.drawDistance + ' / shadows ' + g.quality.shadows,
            log: g.world.buildLog,
            counts: { nodes: plan.nodes.length, edges: plan.edges.length, staticBoxes: C.boxes.length, skyline: g.world.city.far ? g.world.city.far.count : 0 },
            areas: plan.countyAreas || null,
        };
    });
    const m0 = await mem();
    console.log(`[counties] ${path.basename(html)} ${(fs.statSync(html).size / 1048576).toFixed(1)} MB, quality ${quality}: title after ${loadS.toFixed(1)} s, JS heap ${m0.heap} MB (after a collection), GPU: ${m0.geometries} geometries, ${m0.textures} textures`);
    console.log(`[counties] running at: ${info.q}`);
    console.log(`[counties] build log: ${info.log.join(', ')}`);
    console.log(`[counties] counts: ${JSON.stringify(info.counts)}`);
    if (info.areas) console.log(`[counties] land area, km2 (urban, suburban, rural): ${JSON.stringify(info.areas)}`);
    const waitFrames = async (n) => {
        const f0 = await page.evaluate(() => window.__NH.stats.frames);
        await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 600000 });
    };
    // wait until the land round the camera has been built (the old map has it all from the start)
    const settle = async () => { for (let k = 0; k < 400; k++) { if (await page.evaluate(() => { const s = window.__NH.world.stream; return !s || s.idle; })) return; await waitFrames(2); } };
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    await waitFrames(2);
    // Drawing is slow here (software rendering on a busy machine) and most of what is
    // measured is the game's own code: the picture is only drawn when it is wanted.
    await page.evaluate(() => {
        const g = window.__NH;
        window.__NH_draw = false;
        const rr = g.renderer.render.bind(g.renderer);
        g.renderer.render = (...a) => { if (window.__NH_draw) rr(...a); };
        if (g.post && g.post.render) { const pr = g.post.render.bind(g.post); g.post.render = (...a) => { if (window.__NH_draw) pr(...a); }; }
    });
    const draw = (on) => page.evaluate((on) => { window.__NH_draw = on; }, on);
    const look = (x, z, kind, hour) => page.evaluate(([x, z, kind, hour]) => {
        const g = window.__NH, plan = g.world.plan;
        if (typeof x === 'string') {
            const v = (plan.viewSpots || {})[x];
            if (!v) return null;
            z = v.z; x = v.x;
        }
        const nr = plan.nearestRoad(x, z, 900);
        let cx = x, cz = z, yaw = 0, h = 1.9, pitch = -0.04;
        if (nr && nr.edge) {
            const e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b];
            cx = A.x + (B.x - A.x) * 0.22; cz = A.z + (B.z - A.z) * 0.22;
            yaw = Math.atan2(B.x - A.x, B.z - A.z);
            const len = Math.hypot(B.x - A.x, B.z - A.z), rx = -(B.z - A.z) / len, rz = (B.x - A.x) / len;
            if (kind === 'street') { cx += rx * 2.2; cz += rz * 2.2; }
        }
        if (kind === 'aerial') { h = 160; pitch = -0.7; cx -= Math.sin(yaw) * 150; cz -= Math.cos(yaw) * 150; }
        const y = g.world.groundAt(cx, cz) + h;
        g.debugCam = { x: cx, y, z: cz, yaw, pitch };
        g.hour = hour;
        g.settings.dayMinutes = 100000;
        g.world.weather.setting = 'clear'; g.world.weather.set('clear', true);
        return { x: Math.round(cx), z: Math.round(cz), county: g.world.countyName ? g.world.countyName(cx, cz) : '' };
    }, [x, z, kind, hour]);
    const frameStats = () => page.evaluate(() => {
        const g = window.__NH, info = g.renderer.info;
        const fs = window.__NH_frameStats;
        return { calls: fs ? fs.calls : info.render.calls, tris: fs ? fs.triangles : info.render.triangles, geos: info.memory.geometries, ms: Math.round(g.stats.avgMs), heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1 };
    });
    for (const [name, x, z, kind, hour] of SETS[set]) {
        if (only && !only.split(',').includes(name)) continue;
        const where = await look(x, z, kind, hour);
        if (!where) { console.log(`[counties] ${name}: no such place on this map`); continue; }
        await waitFrames(3); await settle(); await waitFrames(8);
        await draw(true); await waitFrames(3);
        if (shots) await page.screenshot({ path: path.join(outDir, `${prefix}_${quality}_${name}.jpg`), type: 'jpeg', quality: 88, timeout: 600000 });
        const st = await frameStats();
        if (arg('why', '') === '1') {
            // one more frame, each draw call counted by what it draws
            await page.evaluate(() => {
                const g = window.__NH, city = g.world.city, r = g.renderer;
                const label = new Map();
                for (const f of city.fields) { const ms = f.meshes || [f.mesh]; for (const m of ms) label.set(m, f.name || (f.meshes ? 'pbr props' : f.mesh.isInstancedMesh ? 'trees/props' : 'field')); }
                if (city.terrain && city.terrain.group) city.terrain.group.children.forEach((m) => label.set(m, "terrain"));
                if (city.groundGroup) city.groundGroup.children.forEach((m) => label.set(m, "roads"));
                if (city.far) city.far.group.children.forEach((m) => label.set(m, "far ring"));
                // the top-level groups of the game's systems, by the name they have in the game
                const owner = new Map();
                for (const [base, obj] of [['', g], ['world.', g.world], ['city.', city]]) for (const k of Object.keys(obj)) {
                    const v = obj[k];
                    if (!v || typeof v !== 'object') continue;
                    if (v.isObject3D && v.parent === g.scene) owner.set(v, base + k);
                    else if (v.group && v.group.isObject3D && v.group.parent === g.scene) owner.set(v.group, base + k);
                    else if (v.mesh && v.mesh.isObject3D && v.mesh.parent === g.scene) owner.set(v.mesh, base + k);
                }
                const out = window.__NH_why = {}; window.__NH_whyF = undefined;
                const rbd = r.renderBufferDirect.bind(r);
                r.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
                    let top = object; while (top.parent && top.parent !== g.scene) top = top.parent;
                    const k = (label.get(object) || `other ${owner.get(top) || top.name || top.type}/${object.name || ''}:${material.type.replace('Material', '')}${material.name ? '(' + material.name + ')' : ''}:${geometry.type.replace('Geometry', '')}${object.isInstancedMesh ? ':inst' : ''}`) + (camera.isOrthographicCamera ? ' (shadow)' : '');
                    if (window.__NH_whyF === undefined) window.__NH_whyF = g.stats.frames;
                    if (g.stats.frames === window.__NH_whyF) out[k] = (out[k] || 0) + 1;
                    return rbd(camera, scene, geometry, material, object, group);
                };
                window.__NH_whyOff = () => { r.renderBufferDirect = rbd; };
            });
            await waitFrames(1);
            console.log(`[counties]   ${name} draw calls by kind: ${await page.evaluate(() => { window.__NH_whyOff(); return Object.entries(window.__NH_why).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(', '); })}`);
        }
        await draw(false);
        console.log(`[counties] ${name} (${where.x}, ${where.z}${where.county ? ', ' + where.county : ''}): draws ${st.calls}  tris ${(st.tris / 1000).toFixed(0)}k  geometries ${st.geos}  frame ${st.ms} ms  heap ${st.heap} MB`);
    }
    // the same view at several draw distances
    for (const dd of dds ? dds.split(',').map(Number) : []) {
        await page.evaluate((dd) => { const g = window.__NH; g.settings.drawDistance = dd; g.applySettings('drawDistance'); }, dd);
        const where = await look(set === 'before' ? 2 : 'suburb', set === 'before' ? 625 : 0, 'street', 13);
        await page.evaluate(() => { const g = window.__NH; g.debugCam.y += 14; g.debugCam.pitch = -0.1; });
        // the three counties: from above the suburbs' edge towards the city, 4 km away
        if (set !== 'before') await page.evaluate(([x, z, tx, tz]) => { const g = window.__NH; g.debugCam = { x, y: Math.max(g.world.groundAt(x, z), 0) + 45, z, yaw: Math.atan2(tx - x, tz - z), pitch: -0.07 }; }, ddView);
        await waitFrames(3); await settle(); await waitFrames(8);
        await draw(true); await waitFrames(3);
        await page.screenshot({ path: path.join(outDir, `${prefix}_dd${dd}.jpg`), type: 'jpeg', quality: 88, timeout: 600000 });
        const st = await frameStats();
        await draw(false);
        console.log(`[counties] draw distance ${dd} m (${where.x}, ${where.z}): draws ${st.calls}  tris ${(st.tris / 1000).toFixed(0)}k`);
    }
    // --probe <file>: a script evaluated in the page (its value is printed), for one-off questions
    if (arg('probe', '')) console.log(`[counties] probe: ${JSON.stringify(await page.evaluate(fs.readFileSync(arg('probe', ''), 'utf8')))}`);
    if (drive) {
        // laps: a 4.4 km square across the line between the city and the suburbs, three
        // times round; what is on the graphics card is counted at the end of each lap, at
        // the same place (what is made once per kind of thing, a car model or a prop, is
        // there after the first lap: the count must not grow after it)
        const LAP = [[-2700, -3500], [-3900, -3500], [-3900, -4500], [-2700, -4500]];
        // (--route x0,z0,x1,z1,...: a drive of one's own, timed like `border`)
        const own = arg('route', '') ? arg('route', '').split(',').map(Number).reduce((a, v, i, l) => (i % 2 ? a : [...a, [v, l[i + 1]]]), []) : null;
        const route = own || (drive === 'laps' ? [...LAP, ...LAP, ...LAP, LAP[0]] : ROUTES[set === 'before' || set === 'world' ? (set === 'world' ? 'after' : 'before') : 'after'][drive]);
        const lapLen = drive === 'laps' ? LAP.length : 0;
        // border: 0.55 m a frame (120 km/h at 60 frames a second), nothing drawn, the game's
        // own building budget: the script time of the world's update, frame by frame.
        // tour: 8 m a frame and a picture drawn every twelfth frame (so that what is built
        // reaches the graphics card and what is released leaves it); the building budget is
        // raised to match the fifteen-fold speed.
        const stepM = Number(arg('step', drive === 'border' ? 0.55 : 16)), maxFrames = Number(arg('frames', 1e9));
        if (drive !== 'border') await page.evaluate(() => { const s = window.__NH.world.stream; if (s) s.budget = 72; });
        const drawEvery = drive !== 'border' ? 25 : 0;
        // the drive starts where it will end (the tour is a loop): the two counts of what
        // is on the graphics card are taken at the same place
        await page.evaluate(([x, z]) => { const g = window.__NH; g.debugCam = { x, y: Math.max(g.world.groundAt(x, z), 0) + 3, z, yaw: 0, pitch: -0.05 }; }, route[0]);
        await waitFrames(3); await settle(); await waitFrames(8);
        await draw(true); await waitFrames(3); await draw(false);
        const before = await mem();
        // the camera rides along the route; every frame the world's update is timed
        await page.evaluate(([route, stepM, maxFrames, drawEvery, lapLen]) => {
            const g = window.__NH, city = g.world.city;
            const T = window.__NH_drive = { ms: [], done: false, at: 0, seg: 0, counties: new Set(), geos: [], tex: [], laps: [], sampleAt: -1 };
            const st = window.__NH_stream;
            if (st) { st.max = 0; st.sum = 0; st.n = 0; st.longestStep = 0; st.longestKind = ''; st.over = 0; st.kinds = {}; }
            if (g.perf) g.perf.reset();
            const upd = city.update.bind(city);
            city.update = (...a) => { const t = performance.now(); upd(...a); T.ms.push(performance.now() - t); };
            const tick = () => {
                let [ax, az] = route[T.seg], [bx, bz] = route[T.seg + 1];
                let len = Math.hypot(bx - ax, bz - az);
                T.at += stepM;
                if (T.ms.length >= maxFrames) { T.done = true; return; }
                window.__NH_draw = (drawEvery > 0 && T.ms.length % drawEvery === 0) || T.ms.length <= T.sampleAt;
                if (T.ms.length === T.sampleAt + 1) { const m = g.renderer.info.memory, s = window.__NH_stream; T.laps.push(`${m.geometries} geometries, ${m.textures} textures (${s.full} chunks in full detail, ${s.sil} as silhouettes)`); T.sampleAt = -1; }
                if (T.ms.length % 100 === 99) { const m = g.renderer.info.memory; T.geos.push(m.geometries); T.tex.push(m.textures); }
                while (T.at > len) { T.at -= len; T.seg++; if (lapLen && T.seg % lapLen === 0) T.sampleAt = T.ms.length + 2; if (T.seg >= route.length - 1) { T.done = true; return; } [ax, az] = route[T.seg]; [bx, bz] = route[T.seg + 1]; len = Math.hypot(bx - ax, bz - az); }
                const x = ax + (bx - ax) * T.at / len, z = az + (bz - az) * T.at / len;
                g.debugCam = { x, y: Math.max(g.world.groundAt(x, z), 0) + 3, z, yaw: Math.atan2(bx - ax, bz - az), pitch: -0.05 };
                if (g.world.countyAt) T.counties.add(g.world.countyAt(x, z));
                requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
        }, [route, stepM, maxFrames, drawEvery, lapLen]);
        await page.waitForFunction(() => window.__NH_drive.done, null, { timeout: 6 * 60000, polling: 1000 });
        await waitFrames(3); await settle(); await waitFrames(8);
        await draw(true); await waitFrames(3); await draw(false);
        const r = await page.evaluate(() => {
            const T = window.__NH_drive, ms = T.ms.slice(5).sort((a, b) => a - b), s = window.__NH_stream;
            const ps = window.__NH.perf ? window.__NH.perf.summary() : null;
            const parts = ps ? ps.parts.filter((p) => p.name !== 'draw' && (p.avg > 0.03 || p.max > 3)).slice(0, 14).map((p) => `${p.name} ${p.avg.toFixed(2)}/${p.max.toFixed(1)}/${p.over4}`) : [];
            const kinds = s && s.kinds ? Object.entries(s.kinds).sort((a, b) => b[1][2] - a[1][2]).map(([k, v]) => `${k}: ${v[0]} steps, mean ${(v[1] / v[0]).toFixed(2)}, longest ${v[2].toFixed(1)}`) : [];
            return { parts, kinds, n: ms.length, max: ms[ms.length - 1], p99: ms[Math.floor(ms.length * 0.99)], median: ms[Math.floor(ms.length / 2)], counties: [...T.counties], geos: T.geos, tex: T.tex, laps: T.laps, stream: s ? { max: s.max, mean: s.sum / Math.max(1, s.n), longestStep: s.longestStep, kind: s.longestKind, over: s.over } : null };
        });
        const after = await mem();
        let km = 0; for (let k = 1; k < route.length; k++) km += Math.hypot(route[k][0] - route[k - 1][0], route[k][1] - route[k - 1][1]) / 1000;
        km = Math.min(km, r.n * stepM / 1000);
        console.log(`[counties] drive "${drive}": ${km.toFixed(2)} km (${(km / 120 * 60).toFixed(1)} min at 120 km/h), ${stepM} m a frame, ${r.n} frames, counties crossed ${JSON.stringify(r.counties)}`);
        console.log(`[counties]   world update per frame (script time): longest ${r.max.toFixed(1)} ms, 99th percentile ${r.p99.toFixed(1)} ms, median ${r.median.toFixed(2)} ms`);
        if (r.stream) console.log(`[counties]   streaming per frame: longest ${r.stream.max.toFixed(1)} ms, mean ${r.stream.mean.toFixed(2)} ms, longest single step ${r.stream.longestStep.toFixed(1)} ms (${r.stream.kind}), frames over budget by 2 ms: ${r.stream.over}`);
        console.log(`[counties]   GPU memory at the start: ${before.geometries} geometries, ${before.textures} textures, JS heap ${before.heap} MB (chunks in full detail ${before.full}, as silhouettes ${before.sil})`);
        console.log(`[counties]   GPU memory at the end:   ${after.geometries} geometries, ${after.textures} textures, JS heap ${after.heap} MB (chunks in full detail ${after.full}, as silhouettes ${after.sil})`);
        if (r.kinds.length) console.log(`[counties]   streaming steps by kind (ms):\n    ${r.kinds.join('\n    ')}`);
        if (r.parts.length) console.log(`[counties]   the game's frame parts (average ms / longest ms / frames over 4 ms): ${r.parts.join(', ')}`);
        r.laps.forEach((l, k) => console.log(`[counties]   after lap ${k + 1}: ${l}`));
        if (process.env.COUNTIES_DEBUG) { console.log(`[counties]   in the scene at the start ${before.scene}: ${JSON.stringify(before.by)}`); console.log(`[counties]   in the scene at the end ${after.scene}: ${JSON.stringify(after.by)}`); }
        if (r.geos.length) console.log(`[counties]   on the way, every 100 frames: geometries ${r.geos.join(' ')} (most ${Math.max(...r.geos)}); textures at most ${Math.max(...r.tex)}`);
    }
    if (arg('probe2', '')) console.log(`[counties] probe after: ${JSON.stringify(await page.evaluate(fs.readFileSync(arg('probe2', ''), 'utf8')))}`);
    if (errors.length) { code = 1; for (const e of errors.slice(0, 6)) console.log(`[counties] PROBLEM ${e.length > 1500 ? e.slice(0, 500) + ' ... ' + (e.match(/ERROR: [^\n]*/g) || []).slice(0, 6).join(' | ') : e}`); }
} catch (e) {
    code = 1;
    console.error('[counties] failed:', e.message);
} finally {
    clearTimeout(kill);
    await browser.close();
}
process.exit(code);
