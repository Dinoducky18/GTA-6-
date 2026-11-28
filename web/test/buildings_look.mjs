// How the buildings look, per picture quality, and what that costs.
//
//   node web/test/buildings_look.mjs [--html web/dist/SBS-SandboxSimulator.html]
//        [--q verylow,low,medium,high] [--groups gen,districts,distance,types,time,tower,state,numbers]
//        [--prefix look] [--w 800 --h 450] [--only name,name]
//
// Needs the FULL build (the asset pack): `node web/build.mjs` (the lite build has the
// painted look only). For each quality it starts the game in a fresh page with that
// quality set from the first frame (the texture tier and the buildings' detail are chosen
// at load), then takes pictures into web/test/shots/<prefix>_<quality>_<name>.jpg:
//   districts  street level in every kind of place: city core, old quarter, harbour,
//              industrial, airfield, hill town, suburb, village, small town, farm, midtown,
//              beach, bayfront towers
//   distance   one block of the city core seen from 5, 30, 100, 300 and 1000 m
//   types      a shop front, a house, a warehouse, a petrol station, a barn, a church,
//              a tall tower (base looking up, and the whole of it from a distance)
//   time       the core's street at noon, dusk, night, and in rain; the skyline at night
//   state      a building wrecked and one entered (they must still look right)
//   landmarks  Meridian Tower, the clock tower, the airport terminal, the stadium and the pier from 30 m and 300 m
//              (the tower also from 1 km), by day and at night
//   special    a petrol station, a barn, a church, a hangar, a hospital and a police station from 5 m and 30 m, day and night
//   gen        (node only, no browser) what the generator builds round nine places: the share of buildings
//              with something on the roof, the distinct facade looks, windows per facade; NH_SRC=<other web/src> measures another checkout
//   numbers    prints the numbers: distinct facade variants in view, windows per facade, texture memory, draw calls,
//              shader programs, what the wall detail costs (the same view at detail 0 to 3), script time per frame, the time to build the buildings at load
// Software rendering is slow (about 1 frame a second): the test waits on frames, not on
// time, and the pictures are small. LOOK at every picture (this is a visual test: the
// numbers cannot say whether a wall looks flat). Exit code 0 if it ran and the numbers
// held, 1 if a check failed, 3 on a timeout.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FAC, FAC_INFO } from '../src/world/styles.js';

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch (e) {
    const { execSync } = await import('node:child_process');
    playwright = require(path.join(execSync('npm root -g').toString().trim(), 'playwright'));
}
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(arg('html', path.join(here, '..', 'dist', 'SBS-SandboxSimulator.html')));
const prefix = arg('prefix', 'look');
const qualities = arg('q', 'verylow,low,medium,high').split(',');
const groups = new Set(arg('groups', 'gen,districts,distance,types,time,tower,state,landmarks,special,numbers').split(','));
const only = arg('only', '');
const W = Number(arg('w', 800)), H = Number(arg('h', 450));
const outDir = path.join(here, 'shots');
fs.mkdirSync(outDir, { recursive: true });

const PRESET = {
    verylow: { quality: 'verylow', resScale: 0.55, shadows: false, drawDistance: 450 },
    low: { quality: 'low', resScale: 0.6, shadows: false, drawDistance: 700 },
    medium: { quality: 'medium', resScale: 0.8, shadows: true, drawDistance: 1000 },
    high: { quality: 'high', resScale: 1, shadows: true, drawDistance: 1400 },
};

// where: [name, x, z] or [name, 'spot']; the camera stands on the pavement of the nearest road
const DISTRICTS = [
    ['core', 2, 625], ['oldquarter', -648, 575], ['harbour', 677, 1025], ['industrial', 977, 475],
    ['airfield', 1127, -575], ['hilltown', -1173, -425], ['suburb', 'suburb'], ['village', 'village'],
    ['town', 'town'], ['farm', 'farm'], ['midtown', 'midtown'], ['beach', 'beach'], ['towers', 'towers'],
];
// the building styles each kind is looked for among (world/styles.js FAC)
const TYPES = [
    ['shopfront', 'town', (b, F) => (b.flags & 1) && b.w > 8 && b.h > 5 && b.h < 14],
    ['house', 'suburb', (b, F) => [F.RANCH, F.HOUSE_BRICK, F.HOUSE].includes(b.style) && b.w > 8],
    ['warehouse', 'industrial', (b, F) => [F.METAL_SHED, F.FACTORY].includes(b.style) && b.w > 20],
    ['petrol', 'suburb', (b, F) => b.style === F.PETROL],
    ['barn', 'farm', (b, F) => b.style === F.BARN],
    ['church', 'town', null],
];

const log = (m) => console.log(`[look] ${m}`);
let fails = 0;
const results = {};

// ---- gen: what the generator builds, in node (no browser, no picture): the share of buildings with something on the roof, the facade
// looks, the windows to a facade, for five 200 m chunks round each place. NH_SRC=<path of another checkout's web/src> measures that one (the numbers
// before a change). Printed first because it is quick and exact: what the browser's numbers below count is only the land in full detail round the camera.
if (groups.has('gen')) {
    await import('./lib/three-node.mjs');
    const SRC = process.env.NH_SRC ? path.resolve(process.env.NH_SRC) : path.join(here, '..', 'src');
    const imp = (f) => import(pathToFileURL(path.join(SRC, f)).href);
    const { Plan } = await imp('world/plan.js'), { populate } = await imp('world/lots.js'), { FAC: F2, FAC_INFO: FI } = await imp('world/styles.js');
    const plan = new Plan(1); plan.build();
    const C = populate(plan, 1, {});
    const places = { core: { x: 2, z: 625 }, oldquarter: { x: -648, z: 575 }, industrial: { x: 977, z: 475 }, suburb: plan.viewSpots.suburb, village: plan.viewSpots.village, town: plan.viewSpots.town, farm: plan.viewSpots.farm, towers: plan.viewSpots.towers, beach: plan.viewSpots.beach };
    results.gen = {};
    for (const [name, p] of Object.entries(places)) {
        const boxes = [], plains = [], gables = [];
        let buildMs = 0, nChunks = 0;
        for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
            const x = p.x + di * 200, z = p.z + dj * 200, ci = Math.floor(x / 200), cj = Math.floor(z / 200);
            if (!C.chunkHasLand(ci, cj)) continue;
            const t0 = performance.now();
            const ch = C.newChunk(ci, cj); while (!C.stepChunk(ch)); C.plantChunk(ch);
            buildMs += performance.now() - t0; nChunks++;
            boxes.push(...ch.boxes); plains.push(...ch.plain, ...ch.cyl.map((c) => ({ x: c.x, z: c.z, y: c.y }))); gables.push(...ch.gables);
        }
        const tall = boxes.filter((b) => b.h - b.bury >= 5);
        const f = (v) => v - Math.floor(v);
        const key = (b, full) => b.style + ':' + Math.round(b.tint * 8) + (full ? ':' + Math.floor(f(b.seed * 23.17) * 5) + ':' + Math.floor(f(b.seed * 47.3) * 4) + ':' + Math.floor(f(b.seed * 61.3) * 4) + ':' + Math.floor(f(b.seed * 29.9) * 4) + ':' + (b.flags & 1) : '');
        let prop = 0, feat = 0;
        const win = [];
        for (const b of tall) {
            const top = b.y0 + b.h, on = (q) => q.x > b.x - b.w / 2 && q.x < b.x + b.w / 2 && q.z > b.z - b.d / 2 && q.z < b.z + b.d / 2;
            const hasP = plains.some((q) => on(q) && q.y > top - 1.2 && q.y < top + 4);
            const hasG = gables.some((q) => Math.abs(q.x - b.x) < b.w * 0.6 && Math.abs(q.z - b.z) < b.d * 0.6 && q.y > top - 1.5 && q.y < top + 1.5);
            if (hasP) prop++; if (hasP || hasG) feat++;
            const inf = FI[b.style];
            if (inf && !(b.flags & 1)) { const nf = Math.max(1, Math.round((b.h - b.bury) / inf.floorH)); win.push(Math.max(1, Math.round(b.w / inf.bayW)) * nf, Math.max(1, Math.round(b.d / inf.bayW)) * nf); }
        }
        win.sort((a, c) => a - c);
        const r = { buildings: tall.length, looksBefore: new Set(tall.map((b) => key(b, false))).size, looksAfter: new Set(tall.map((b) => key(b, true))).size, roofProp: tall.length ? +(prop / tall.length).toFixed(2) : 0, roofFeature: tall.length ? +(feat / tall.length).toFixed(2) : 0, plainOnRoofsAndGrounds: plains.length, windowsPerFacadeMedian: win.length ? win[win.length >> 1] : 0, chunkBuildMs: nChunks ? +(buildMs / nChunks).toFixed(2) : 0 };
        results.gen[name] = r;
        log(`gen ${name}: ${JSON.stringify(r)}`);
    }
}
if (groups.size === 1 && groups.has('gen')) { fs.writeFileSync(path.join(outDir, `${prefix}_results.json`), JSON.stringify(results, null, 1)); process.exit(0); }
const check = (ok, msg) => { if (!ok) { fails++; log(`FAIL ${msg}`); } };
const kill = setTimeout(() => { console.error('[look] timed out'); process.exit(3); }, Number(arg('minutes', 170)) * 60000);

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--autoplay-policy=no-user-gesture-required'] });

async function runQuality(quality) {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => { if (!/^(file|data|blob):/i.test(r.url())) errors.push(`network request: ${r.url()}`); });
    await page.addInitScript((s) => {
        try {
            let name = '';
            const c = document.createElement('canvas');
            const gl = c.getContext('webgl2') || c.getContext('webgl');
            if (gl) {
                name = String(gl.getParameter(gl.RENDERER) || '');
                const ext = gl.getExtension('WEBGL_debug_renderer_info'); if (ext) name = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || name);
                const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
            }
            s.device = { v: 1, raw: name, name, kind: 'test', cores: 4, memory: 8, base: 3, tier: 3, ms: 5, why: [], chosen: {}, stepped: null };
            s.manual = { quality: true, resScale: true, shadows: true, drawDistance: true, traffic: true, people: true, effects: true, autoRes: true };
            for (const k of ['neonharbor.save.v1', 'sbs.save.v1']) localStorage.removeItem(k);
            for (const k of ['neonharbor.settings.v1', 'sbs.settings.v1']) localStorage.setItem(k, JSON.stringify(s));
        } catch (e) { /* ignore */ }
    }, { ...PRESET[quality], autoRes: false, weather: 'clear', traffic: 0.5, people: 0.5 });
    const t0 = Date.now();
    await page.goto(pathToFileURL(html).href, { timeout: 900000 });
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 1200000 });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal}`);
    const loadS = (Date.now() - t0) / 1000;
    const waitFrames = async (n) => {
        const f0 = await page.evaluate(() => window.__NH.stats.frames);
        await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 900000 });
    };
    const settle = async () => { for (let k = 0; k < 400; k++) { if (await page.evaluate(() => { const s = window.__NH.world.stream; return !s || s.idle; })) return; await waitFrames(2); } };
    await page.click('#btn-play', { force: true, timeout: 300000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    await waitFrames(2);
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } window.__NH_look = {}; const st = document.createElement('style'); st.textContent = '#hud,#toasts,#hint,#crimehint,#radio{display:none !important}'; document.head.appendChild(st); });
    const R = results[quality] = { loadS, errors };
    log(`${quality}: loaded in ${loadS.toFixed(0)} s`);

    // ---- helpers in the page
    await page.evaluate(() => {
        const g = window.__NH, L = window.__NH_look;
        const spot = (x, z) => { if (typeof x === 'string') { const v = g.world.plan.viewSpots[x]; if (!v) return null; return [v.x, v.z]; } return [x, z]; };
        // the camera on the pavement of the road nearest (x, z), looking along it
        L.street = (x, z, h = 1.9) => {
            const p = spot(x, z); if (!p) return null;
            const plan = g.world.plan, nr = plan.nearestRoad(p[0], p[1], 900);
            let cx = p[0], cz = p[1], yaw = 0;
            if (nr && nr.edge) {
                const e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b];
                cx = A.x + (B.x - A.x) * 0.22; cz = A.z + (B.z - A.z) * 0.22;
                yaw = Math.atan2(B.x - A.x, B.z - A.z);
                const len = Math.hypot(B.x - A.x, B.z - A.z) || 1;
                cx += -(B.z - A.z) / len * 2.2; cz += (B.x - A.x) / len * 2.2;
            }
            g.debugCam = { x: cx, y: g.world.groundAt(cx, cz) + h, z: cz, yaw, pitch: -0.04 };
            return { x: cx, z: cz, yaw };
        };
        L.time = (hour, weather = 'clear') => {
            g.hour = hour; g.settings.dayMinutes = 100000;
            g.world.weather.setting = weather; g.world.weather.set(weather, true);
            if (weather === 'rain') g.world.weather.wet = 1;
        };
        // the nearest building (a box of the map) to a point that the rule accepts
        L.find = (x, z, pred, R = 500) => {
            const F = window.__NH_FAC, best = { d: 1e9, b: null };
            for (const b of g.world.content.boxes) {
                const d = Math.hypot(b.x - x, b.z - z);
                if (d < best.d && d < R && pred(b, F)) { best.d = d; best.b = b; }
            }
            return best.b;
        };
        // the camera `dist` metres from a building, on the side of its nearest road, looking at it
        L.at = (b, dist, up = 0, lookH = null, side = null) => {
            const plan = g.world.plan, nr = plan.nearestRoad(b.x, b.z, 400);
            let dx = 0, dz = 1;
            if (nr) { dx = nr.x - b.x; dz = nr.z - b.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
            if (side != null) { dx = Math.sin(side); dz = Math.cos(side); }
            const half = (Math.abs(dx) > Math.abs(dz) ? b.w : b.d) / 2;
            const cx = b.x + dx * (dist + half), cz = b.z + dz * (dist + half);
            const gy = g.world.groundAt(cx, cz);
            const ty = (b.y0 + b.bury) + (lookH ?? Math.min(b.h * 0.5, 8));
            const camY = gy + 1.8 + up;
            const dh = Math.hypot(b.x - cx, b.z - cz);
            g.debugCam = { x: cx, y: camY, z: cz, yaw: Math.atan2(b.x - cx, b.z - cz), pitch: Math.atan2(ty - camY, dh) };
            return { x: cx, z: cz };
        };
        // the numbers: what is in view round the camera (a 300 m disc, in front of it), from the chunks the world holds
        L.numbers = () => {
            const FACI = window.__NH_FACI, C = g.camera, cam = g.debugCam || { x: C.position.x, z: C.position.z };
            const live = g.world.city.live, boxes = [], plains = [];
            const fx = -Math.sin(g.debugCam ? g.debugCam.yaw : 0), fz = -Math.cos(g.debugCam ? g.debugCam.yaw : 0);
            const near = (o, R) => { const dx = o.x - cam.x, dz = o.z - cam.z; return dx * dx + dz * dz < R * R; };
            const gables = [];
            for (const ch of live.values()) {
                for (const b of ch.boxes) if (near(b, 300)) boxes.push(b);
                for (const p of ch.plain) if (near(p, 300)) plains.push(p);
                for (const p of ch.cyl) if (near(p, 300)) plains.push({ x: p.x, z: p.z, y: p.y });
                for (const p of ch.gables) if (near(p, 300)) gables.push(p);
            }
            // (only the land in full detail: a building further out has no roof props built yet)
            const tall = boxes.filter((b) => b.h - b.bury >= 5);
            const key = (b, full) => {
                const f = (v) => v - Math.floor(v);
                const base = b.style + ':' + Math.round(b.tint * 8);
                if (!full) return base;
                return base + ':' + Math.floor(f(b.seed * 23.17) * 5) + ':' + Math.floor(f(b.seed * 47.3) * 4) + ':' + Math.floor(f(b.seed * 61.3) * 4) + ':' + Math.floor(f(b.seed * 29.9) * 4) + ':' + (b.flags & 1);
            };
            const before = new Set(tall.map((b) => key(b, false))), after = new Set(tall.map((b) => key(b, true)));
            // roof props: a plain box that stands on a building's roof, or a gable, a tank, an antenna
            let withProp = 0, flat = 0, withShape = 0;
            for (const b of tall) {
                const top = b.y0 + b.h, x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2;
                let has = false;
                for (const p of plains) if (p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1 && p.y > top - 1.2 && p.y < top + 4) { has = true; break; }
                let shape = has;
                if (!shape) for (const p of gables) if (Math.abs(p.x - b.x) < b.w * 0.6 && Math.abs(p.z - b.z) < b.d * 0.6 && p.y > top - 1.5 && p.y < top + 1.5) { shape = true; break; }
                flat++; if (has) withProp++; if (shape) withShape++;
            }
            const win = [];
            for (const b of tall) {
                const inf = FACI[b.style]; if (!inf || (b.flags & 1)) continue;
                const nbW = Math.max(1, Math.round(b.w / inf.bayW)), nbD = Math.max(1, Math.round(b.d / inf.bayW)), nf = Math.max(1, Math.round((b.h - b.bury) / inf.floorH));
                win.push(nbW * nf, nbD * nf);
            }
            win.sort((a, c) => a - c);
            const i = g.renderer.info;
            return {
                buildingsInDisc: boxes.length, tall: tall.length, variantsBefore: before.size, variantsAfter: after.size,
                windowsPerFacade: win.length ? { median: win[win.length >> 1], mean: +(win.reduce((a, c) => a + c, 0) / win.length).toFixed(1), max: win[win.length - 1] } : null,
                plainInDisc: plains.length,
                textureMB: window.__NH_PBR ? +(window.__NH_PBR.stats.bytes / 1048576).toFixed(1) : null, gpuTextures: i.memory.textures, geometries: i.memory.geometries,
                detail: g.quality.detail ?? null,
            };
        };
        // what each draw call of one frame is (the city's fields by name, other meshes by their own name or kind)
        L.calls = () => {
            const names = new Map();
            const c = g.world.city;
            for (const f of c.fields) names.set(f.mesh, f.name);
            if (c.propFields) for (const [k, f] of c.propFields) names.set(f.mesh, 'prop' + (k >> 1));
            if (c.kit && c.kit.mesh) names.set(c.kit.mesh, 'kit');
            const r = g.renderer, orig = r.renderBufferDirect, out = {};
            r.renderBufferDirect = function (cam, scene, geo, mat, obj, group) {
                let n = names.get(obj) || obj.name || '';
                if (!n) { let p = obj.parent; while (p && !p.name) p = p.parent; n = (p ? p.name + '/' : '') + obj.type + (mat && mat.type ? ':' + mat.type.replace('Material', '') : ''); }
                out[n] = (out[n] || 0) + 1;
                return orig.apply(this, arguments);
            };
            return new Promise((res) => { const f0 = g.stats.frames; const t = setInterval(() => { if (g.stats.frames >= f0 + 2) { clearInterval(t); r.renderBufferDirect = orig; res(out); } }, 20); });
        };
        L.stats = () => {
            const i = g.renderer.info, fs = window.__NH_frameStats;
            const kit = g.world.city.kit;
            return { calls: fs ? fs.calls : i.render.calls, tris: fs ? fs.triangles : i.render.triangles, programs: i.programs ? i.programs.length : -1, textures: i.memory.textures, geometries: i.memory.geometries, kit: kit ? kit.stats() : null };
        };
    });
    await page.evaluate(([F, I]) => { window.__NH_FAC = F; window.__NH_FACI = I; }, [FAC, FAC_INFO]);

    const shot = async (name, hour, weather = 'clear', wait = 3) => {
        if (only && !only.split(',').includes(name)) return;
        await page.evaluate(([h, w]) => window.__NH_look.time(h, w), [hour, weather]);
        await waitFrames(2); await settle(); await waitFrames(wait);
        const file = path.join(outDir, `${prefix}_${quality}_${name}.jpg`);
        await page.screenshot({ path: file, type: 'jpeg', quality: 86, timeout: 900000 });
        const st = await page.evaluate(() => window.__NH_look.stats());
        (R.views = R.views || {})[name] = st;
        log(`${quality} ${name}: ${st.calls} calls, ${(st.tris / 1000).toFixed(0)}k triangles`);
    };

    if (groups.has('districts')) {
        for (const [name, x, z] of DISTRICTS) {
            const ok = await page.evaluate(([x, z]) => !!window.__NH_look.street(x, z), [x, z]);
            if (!ok) { log(`${name}: no such place`); continue; }
            await shot(`d_${name}`, 12);
        }
    }
    if (groups.has('distance')) {
        for (const d of [5, 30, 100, 300, 1000]) {
            const ok = await page.evaluate((d) => {
                const L = window.__NH_look, g = window.__NH;
                const p = L.street(2, 625); if (!p) return false;
                const b = L.find(p.x, p.z, (b) => b.h > 25 && b.h < 70, 400) || L.find(p.x, p.z, (b) => b.h > 12, 400);
                if (!b) return false;
                L.at(b, d, d >= 300 ? Math.min(60, d / 8) : 0, d >= 300 ? b.h * 0.4 : null);
                return true;
            }, d);
            if (ok) await shot(`blk_${d}m`, 12);
        }
    }
    if (groups.has('types')) {
        for (const [name, spotName, pred] of TYPES) {
            await page.evaluate((s) => window.__NH_look.street(s, 0), spotName);
            await waitFrames(3); await settle();
            const ok = await page.evaluate(([name]) => {
                const L = window.__NH_look, g = window.__NH, c = g.debugCam;
                let b = null;
                if (name === 'church') {
                    const ch = (g.world.content.landmarks.churches || [])[0];
                    if (ch) b = L.find(ch.x, ch.z, () => true, 60);
                }
                if (!b) return false;
                L.at(b, 14);
                return true;
            }, [name]).catch(() => false);
            if (name !== 'church') {
                const ok2 = await page.evaluate(([name, spotName, src]) => {
                    const L = window.__NH_look, g = window.__NH, c = g.debugCam;
                    const pred = new Function('b', 'F', `return (${src})(b, F)`);
                    const b = L.find(c.x, c.z, pred, 900);
                    if (!b) return false;
                    L.at(b, 14);
                    return true;
                }, [name, spotName, pred.toString()]);
                if (!ok2) { log(`${quality} ${name}: none found near ${spotName}`); continue; }
            } else if (!ok) { log(`${quality} church: none found`); continue; }
            await shot(`t_${name}`, 12);
        }
    }
    if (groups.has('tower')) {
        const ok = await page.evaluate(() => {
            const L = window.__NH_look, p = L.street(2, 625); if (!p) return false;
            const b = L.find(p.x, p.z, (b) => b.h > 60, 900) || L.find(p.x, p.z, (b) => b.h > 30, 900);
            if (!b) return false;
            window.__NH_tower = b; L.at(b, 6, 0, b.h * 0.95); return true;
        });
        if (ok) {
            await shot('tower_base_up', 12);
            await page.evaluate(() => { const b = window.__NH_tower; window.__NH_look.at(b, 220, 40, b.h * 0.5); });
            await shot('tower_whole', 12);
        }
    }
    if (groups.has('time')) {
        await page.evaluate(() => window.__NH_look.street(2, 625));
        await shot('time_noon', 12);
        await shot('time_dusk', 18.6);
        await shot('time_night', 22.5);
        await shot('time_rain', 14, 'rain');
        await page.evaluate(() => { const L = window.__NH_look, p = L.street('suburb', 0); });
        await shot('time_suburb_night', 22.5);
        // the skyline from the water, at night
        await page.evaluate(() => { const g = window.__NH; g.debugCam = { x: 2, y: 30, z: 1500, yaw: Math.PI, pitch: 0.02 }; });
        await shot('time_skyline_night', 22.5);
        await shot('time_skyline_noon', 12);
    }
    if (groups.has('state')) {
        // a building wrecked, and one entered (they use the buildings' own opening and damage)
        const info = await page.evaluate(async () => {
            const g = window.__NH, L = window.__NH_look;
            const p = L.street('midtown', 0); if (!p) return null;
            if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.vehicle.speed = 0; g.exitVehicle(); }
            g.player.place(p.x, g.world.groundAt(p.x, p.z), p.z, p.yaw); g.player.setVisible(true);
            return p;
        });
        if (info) {
            await waitFrames(4); await settle(); await waitFrames(30);
            const r = await page.evaluate(() => {
                const g = window.__NH, L = window.__NH_look, P = g.playerPos();
                let best = null, bd = 1e9;
                for (const [id, e] of g.interiors.reg.byId) { const b = e.b; const d = Math.hypot(b.x - P.x, b.z - P.z); if (d < bd && b.h > 8 && b.h < 30 && b.w > 10) { bd = d; best = e.b; } }
                if (!best) return null;
                // wreck it from the street side
                L.at(best, 22, 4);
                g.destruction.damageAt(best.x, best.y0 + best.bury + 4, best.z, 14, 9000, 'blast', {});
                g.destruction.damageAt(best.x + best.w * 0.2, best.y0 + best.bury + best.h * 0.6, best.z, 12, 9000, 'blast', {});
                window.__NH_wreck = best;
                return { id: best.id, h: best.h };
            });
            if (r) { await waitFrames(80); await shot('state_wrecked', 12, 'clear', 40); } else log(`${quality}: no building to wreck`);
            // one entered: the player inside the first building with a door that is not the wrecked one, the game's own camera
            const ent = await page.evaluate(() => {
                const g = window.__NH, P = g.playerPos();
                let best = null, bd = 1e9;
                for (const [id, e] of g.interiors.reg.byId) {
                    const b = e.b; if (window.__NH_wreck && b === window.__NH_wreck) continue;
                    const d = Math.hypot(b.x - P.x, b.z - P.z);
                    if (d < bd && b.h > 6 && b.w > 8) { const inf = g.interiors.info(id); if (inf && inf.doors && inf.doors.length) { bd = d; best = inf; } }
                }
                if (!best) return null;
                const d = best.doors[0], x = d.x - d.nx * 1.8, z = d.z - d.nz * 1.8;
                g.debugCam = null;
                if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.vehicle.speed = 0; g.exitVehicle(); }
                g.player.place(x, best.ground + 0.05, z, Math.atan2(-d.nx, -d.nz)); g.player.setVisible(true);
                g.rig.yaw = Math.atan2(-d.nx, -d.nz); g.rig.pitch = -0.1;
                return { id: best.id };
            });
            if (ent) { await waitFrames(60); await shot('state_entered', 12, 'clear', 20); } else log(`${quality}: no building to enter`);
        }
    }
    // a landmark or a special building seen from a distance: dist metres out on the side of its nearest road (or `side`), up metres higher
    const view = async (name, findSrc, dists, times, spot) => {
        if (spot) { await page.evaluate((s) => window.__NH_look.street(s[0], s[1]), spot); await waitFrames(3); await settle(); }
        const found = await page.evaluate((src) => { const fn = new Function('g', 'L', 'F', src); const g = window.__NH; const b = fn(g, window.__NH_look, window.__NH_FAC); window.__NH_target = b || null; return b ? { x: b.x, z: b.z, h: b.h } : null; }, findSrc);
        if (!found) { log(`${quality} ${name}: not found`); return; }
        for (const [d, up, lookH] of dists) {
            await page.evaluate(([d, up, lookH]) => { const b = window.__NH_target; window.__NH_look.at(b, d, up, lookH == null ? null : lookH * (b.h || 10)); }, [d, up, lookH]);
            for (const [tn, hour] of times) await shot(`${name}_${d}m_${tn}`, hour);
        }
    };
    const DAYNIGHT = [['day', 12], ['night', 22.5]];
    if (groups.has('landmarks')) {
        const bx = (o, w, h, d) => `return { x: ${o}.x, z: ${o}.z, w: ${w}, d: ${d}, y0: ${o}.y, h: ${h}, bury: 0 };`;
        await view('lm_tower', `const t = g.world.content.landmarks.tower; if (!t) return null; ${bx('t', 't.w + 6', 230, 't.w + 6')}`, [[30, 0, 0.12], [300, 30, 0.45], [1000, 80, 0.45]], DAYNIGHT);
        await view('lm_clock', `const t = g.world.content.landmarks.clock; if (!t) return null; ${bx('t', 7, 47, 7)}`, [[30, 0, 0.75], [300, 30, 0.5]], DAYNIGHT);
        await view('lm_terminal', `const a = g.world.content.landmarks.atc; if (!a) return null; return L.find(a.x - 200, a.z, (b, F) => b.style === F.GLASS_TEAL && b.h > 14, 500);`, [[30, 0, 0.5], [300, 40, 0.3]], DAYNIGHT, ['airport', 0]);
        await view('lm_stadium', `const t = g.world.content.landmarks.stadium; if (!t) return null; ${bx('t', 't.ax * 2', 20, 't.az * 2')}`, [[30, 0, 0.5], [300, 40, 0.3]], DAYNIGHT, ['stadium', 0]);
        await view('lm_pier', `const p = g.world.content.landmarks.pier; if (!p) return null; return { x: p.x, z: p.z1 - 10, w: 9, d: 8, y0: p.y, h: 5, bury: 0 };`, [[30, 2, 0.5], [300, 30, 0.5]], DAYNIGHT);
    }
    if (groups.has('special')) {
        const near = (pred, R = 1500) => `const c = g.debugCam; return L.find(c.x, c.z, ${pred}, ${R});`;
        await view('sp_petrol', near(`(b, F) => b.style === F.PETROL && (b.flags & 1)`), [[5, 0, 0.4], [30, 2, 0.5]], DAYNIGHT, ['suburb', 0]);
        await view('sp_barn', near(`(b, F) => b.style === F.BARN`), [[5, 0, 0.4], [30, 2, 0.5]], DAYNIGHT, ['farm', 0]);
        await view('sp_church', `const ch = (g.world.content.landmarks.churches || [])[0]; return ch ? L.find(ch.x, ch.z, () => true, 60) : null;`, [[5, 0, 0.6], [30, 2, 0.6]], DAYNIGHT, ['town', 0]);
        await view('sp_hangar', near(`(b, F) => b.style === F.HANGAR`, 3000), [[5, 0, 0.4], [30, 2, 0.5]], DAYNIGHT, ['airport', 0]);
        await view('sp_hospital', `const c = g.debugCam; const l = g.world.content.landmarks.hospitals || []; let best = null, bd = 1e9; for (const h of l) { const d = Math.hypot(h.x - c.x, h.z - c.z); if (d < bd) { bd = d; best = h; } } return best ? L.find(best.x, best.z, () => true, 30) : null;`, [[5, 0, 0.3], [30, 2, 0.5]], DAYNIGHT, ['suburb', 0]);
        await view('sp_police', `const c = g.debugCam; const l = g.world.content.landmarks.police || []; let best = null, bd = 1e9; for (const h of l) { const d = Math.hypot(h.x - c.x, h.z - c.z); if (d < bd) { bd = d; best = h; } } return best ? L.find(best.x, best.z, () => true, 30) : null;`, [[5, 0, 0.4], [30, 2, 0.5]], DAYNIGHT, ['suburb', 0]);
    }
    if (groups.has('numbers')) {
        for (const [name, x, z] of [['core', 2, 625], ['suburb', 'suburb', 0], ['town', 'town', 0], ['industrial', 977, 475]]) {
            await page.evaluate(([x, z]) => window.__NH_look.street(x, z), [x, z]);
            await waitFrames(2); await settle(); await waitFrames(4);
            const N = await page.evaluate(() => window.__NH_look.numbers());
            const st = await page.evaluate(() => window.__NH_look.stats());
            const calls = await page.evaluate(() => window.__NH_look.calls());
            (R.numbers = R.numbers || {})[name] = { ...N, ...st, callList: calls };
            log(`${quality} calls ${name}: ${JSON.stringify(calls)}`);
            log(`${quality} numbers ${name}: ${JSON.stringify({ ...N, calls: st.calls, tris: st.tris })}`);
        }
        // what the wall detail costs where a software renderer shows it (its time follows the shader's work, as a graphics chip's does, only far slower):
        // the same view drawn with the detail at 0 (the frame floor's setting), 1, 2 and 3, milliseconds a frame over 6 frames, the best of two rounds
        for (const [name, x, z] of [['core', 2, 625], ['suburb', 'suburb', 0]]) {
            await page.evaluate(([x, z]) => window.__NH_look.street(x, z), [x, z]);
            await waitFrames(2); await settle();
            const cost = {};
            for (const round of [0, 1]) for (const d of [0, 1, 2, 3, 0]) {
                await page.evaluate((d) => { window.__NH.world.city.facadeMat.userData.uDetail.value = d; }, d);
                await waitFrames(2);
                const t0 = Date.now(), f0 = await page.evaluate(() => window.__NH.stats.frames);
                await waitFrames(6);
                const f1 = await page.evaluate(() => window.__NH.stats.frames);
                const ms = (Date.now() - t0) / (f1 - f0);
                cost[d] = Math.min(cost[d] ?? 1e9, ms);
            }
            await page.evaluate((d) => { window.__NH.world.city.facadeMat.userData.uDetail.value = d; }, (await page.evaluate(() => window.__NH.quality.detail)));
            (R.detailCostMs = R.detailCostMs || {})[name] = Object.fromEntries(Object.entries(cost).map(([k, v]) => [k, Math.round(v)]));
            log(`${quality} detail cost ${name}, ms a frame at detail 0/1/2/3: ${JSON.stringify(R.detailCostMs[name])}`);
        }
        // script time per frame of the game's own work with nothing drawn, and the time the buildings took to build at load
        const sc = await page.evaluate(async () => {
            const g = window.__NH; let n = 0; const t0 = performance.now();
            const rr = g.renderer.render.bind(g.renderer); g.renderer.render = () => {}; if (g.post && g.post.render) g.post.render = () => {};
            const f0 = g.stats.frames; while (g.stats.frames < f0 + 40) await new Promise((r) => setTimeout(r, 20));
            return { msPerFrame: +((performance.now() - t0) / 40).toFixed(1), buildLog: g.world.buildLog };
        });
        R.script = sc; log(`${quality} build log: ${(sc.buildLog || []).join(', ')}`);
    }
    check(errors.length === 0, `${quality}: page errors: ${errors.slice(0, 3).join(' | ')}`);
    await page.close();
}

try {
    for (const q of qualities) await runQuality(q);
} catch (e) {
    console.error('[look] ERROR', e);
    fails++;
}
await browser.close();
clearTimeout(kill);
fs.writeFileSync(path.join(outDir, `${prefix}_results.json`), JSON.stringify(results, null, 1));
log(fails ? `${fails} check(s) failed` : 'done');
process.exit(fails ? 1 : 0);
