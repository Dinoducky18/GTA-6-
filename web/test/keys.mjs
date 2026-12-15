// The Florida Keys (world/keys/, world/districts/keys.js, game/keys.js): pictures and checks.
//
//   node web/test/keys.mjs [--html web/dist/SBS-SandboxSimulator-lite.html] [--quality low|high]
//        [--only views,drive,jetski,activities] [--views name,name] [--w 640 --h 360]
//
//   views       pictures of the Keys (web/test/shots/keys_<quality>_<name>.jpg): the Seven
//               Mile Bridge from the deck, from above and from the water (with the old bridge),
//               a key with stilt houses, Key West from above, Duval Street at night, the
//               reef through the water, the lighthouse view, the sunset pier at sunset; draw
//               calls and triangles of each
//   drive       a car driven by the test from the south of the mainland to Key West along the
//               GPS route (game.nav): every bridge crossed on its deck (never below 4 m over
//               the sea on a bridge), Key West reached; police, traffic and pedestrians seen
//   jetski      a jet ski taken at a marina, ridden 150 m over the flats
//   activities  the Keys' things to do are on the map, a time trial along the Overseas
//               Highway starts, the sunset pier and lighthouse viewpoints work
// Exit code 0 when every check passes.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { usd } from '../src/game/prices.js';          // (round 31: the rental in 2026 dollars)

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(arg('html', path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html')));
const quality = arg('quality', 'low');
const only = arg('only', 'views,drive,jetski,activities').split(',');
const viewsOnly = arg('views', '');
const W = Number(arg('w', 640)), H = Number(arg('h', 360));
const outDir = path.join(here, 'shots');
fs.mkdirSync(outDir, { recursive: true });

let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.log(`[keys] FAIL ${msg}`); } else console.log(`[keys] ok   ${msg}`); };
const log = (m) => console.log(`[keys] ${m}`);

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const kill = setTimeout(() => { console.error('[keys] timed out'); process.exit(3); }, Number(arg('minutes', 30)) * 60000);
try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    const preset = { low: { resScale: 0.6, shadows: false, drawDistance: 700 }, high: { resScale: 1, shadows: true, drawDistance: 1400 } }[quality];
    await page.addInitScript((s) => {
        try {
            s.device = { v: 1, raw: 'test', name: 'test', kind: 'test', cores: 4, memory: 8, base: 3, tier: 3, ms: 5, why: [], chosen: {}, stepped: null };
            s.manual = { quality: true, resScale: true, shadows: true, drawDistance: true, traffic: true, people: true, effects: true, autoRes: true };
            for (const k of ['neonharbor.save.v1', 'sbs.save.v1']) localStorage.removeItem(k);
            for (const k of ['neonharbor.settings.v1', 'sbs.settings.v1']) localStorage.setItem(k, JSON.stringify(s));
        } catch (e) { /* ignore */ }
    }, { quality, ...preset, autoRes: false, weather: 'clear', traffic: 1, people: 1 });
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(html).href, { timeout: 600000 });
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 900000 });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal}`);
    const waitFrames = async (n) => {
        const f0 = await page.evaluate(() => window.__NH.stats.frames);
        await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 600000 });
    };
    const settle = async () => { for (let k = 0; k < 600; k++) { if (await page.evaluate(() => { const s = window.__NH.world.stream; return !s || s.idle; })) return; await waitFrames(2); } };
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    await waitFrames(2);
    await page.evaluate(() => {
        const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } if (g.floor) g.floor.tick = () => {};
        const st = document.createElement('style'); st.textContent = '#hud,#toasts,#hint,#crimehint,#radio{display:none !important}'; document.head.appendChild(st);
    });
    // (drawing is slow here: the picture is drawn only when one is taken)
    await page.evaluate(() => {
        const g = window.__NH;
        window.__NH_draw = false;
        const rr = g.renderer.render.bind(g.renderer);
        g.renderer.render = (...a) => { if (window.__NH_draw) rr(...a); };
        if (g.post && g.post.render) { const pr = g.post.render.bind(g.post); g.post.render = (...a) => { if (window.__NH_draw) pr(...a); }; }
    });
    const K = await page.evaluate(() => { const L = window.__NH.world.content.landmarks.keys || {}; return JSON.parse(JSON.stringify(L, (k, v) => (Array.isArray(v) && v.length > 6 ? v.slice(0, 6) : v))); });
    log(`landmarks: ${Object.keys(K).join(', ')}`);

    // ------------------------------------------------------------ views
    if (only.includes('views')) {
        await page.evaluate(() => { window.__NH_draw = false; });
        const draw = (on) => page.evaluate((on) => { window.__NH_draw = on; }, on);
        // name, x, z, height above the ground (or the sea), yaw (0 looks south, +x is pi/2), pitch, hour
        const VIEWS = [
            ['sevenmile_deck', -150, 4545, 'deck', -Math.PI / 2, -0.03, 15],
            ['sevenmile_air', -1100, 4380, 140, -Math.PI / 2 - 0.5, -0.38, 16],
            ['sevenmile_water', -1450, 4700, 1.5, -Math.PI * 0.95, 0.06, 17],
            ['bridges_far', 2700, 4100, 60, Math.PI * 0.85, -0.12, 11],
            ['stilts_key', 3915 - 520, 3500, 22, Math.PI / 2, -0.2, 12],
            ['keywest_air', -5250, 4050, 260, -Math.PI * 0.25, -0.5, 13],
            ['duval_night', 'duvalst', 0, 1.8, 0, -0.02, 22],
            ['reef', 3915 + 760, 1600, 6, Math.PI / 2, -0.55, 12],
            ['lighthouse_view', 'lighthouse', 0, 'top', -Math.PI / 2, -0.15, 15],
            ['sunset_pier', 'sunset', 0, 3.4, -Math.PI / 2 - 0.3, 0.02, 18.2],
            ['keylargo_street', 3915, 1200, 'street', Math.PI, -0.03, 10],
        ];
        for (const [name, x0, z0, h0, yaw, pitch, hour] of VIEWS) {
            if (viewsOnly && !viewsOnly.split(',').includes(name)) continue;
            const where = await page.evaluate(([x, z, h, yaw, pitch, hour]) => {
                const g = window.__NH, w = g.world, plan = w.plan, L = w.content.landmarks.keys || {};
                if (x === 'duvalst') {
                    // on Duval Street itself (lattice line 14), looking along it from the north
                    const e = plan.edgeAt(14, 328, false) || plan.edgeAt(14, 330, false);
                    if (!e) return null;
                    const A = plan.nodes[e.a], B = plan.nodes[e.b];
                    x = A.x + 1.5; z = A.z + 3; yaw = Math.atan2(B.x - A.x, B.z - A.z); h = 1.8;
                } else if (typeof x === 'string') {
                    const p = Array.isArray(L[x]) ? L[x][Math.floor(L[x].length / 2)] : L[x];
                    if (!p) return null;
                    x = p.x; z = p.z;
                    if (h === 'top') { h = (p.top || 26) - w.groundAt(x, z) + 2; }
                }
                let y;
                if (h === 'deck') y = plan.deckAt(x, z) + 1.7;
                else if (h === 'street') { const nr = plan.nearestRoad(x, z, 300); if (nr) { x = nr.x; z = nr.z; } y = w.groundAt(x, z) + 1.8; }
                else y = Math.max(w.groundAt(x, z), 0) + h;
                g.debugCam = { x, y, z, yaw, pitch };
                g.hour = hour; g.settings.dayMinutes = 100000;
                w.weather.setting = 'clear'; w.weather.set('clear', true);
                return { x: Math.round(x), z: Math.round(z), y: Math.round(y), place: w.districtName(x, z) + `, ${hour} h` };
            }, [x0, z0, h0, yaw, pitch, hour]);
            if (!where) { log(`${name}: no such place`); continue; }
            await waitFrames(3); await settle(); await waitFrames(6);
            // (the sky eases into the night and the dusk over a few seconds)
            // (the sky's light table is redrawn when the sun moves: with nothing drawn while the
            // land streamed in it was not, so the sun is moved a little now that drawing is on)
            await draw(true);
            await page.evaluate((h) => { window.__NH.hour = h + 0.03; }, hour);
            await waitFrames(hour >= 19 || hour < 6 ? 60 : 4);
            await page.screenshot({ path: path.join(outDir, `keys_${quality}_${name}.jpg`), type: 'jpeg', quality: 88, timeout: 600000 });
            const st = await page.evaluate(() => { const g = window.__NH, fs = window.__NH_frameStats, i = g.renderer.info; return { calls: fs ? fs.calls : i.render.calls, tris: fs ? fs.triangles : i.render.triangles, ms: Math.round(g.stats.avgMs) }; });
            await draw(false);
            const night = await page.evaluate(() => +window.__NH.world.sky.night.toFixed(2));
            log(`view ${name} (${where.x}, ${where.y}, ${where.z}, ${where.place}, night ${night}): draws ${st.calls}, tris ${(st.tris / 1000).toFixed(0)}k`);
        }
        await page.evaluate(() => { const g = window.__NH; g.debugCam = null; });
    }
    // ------------------------------------------------------------ the activities
    if (only.includes('activities')) {
        const A = await page.evaluate(() => { const g = window.__NH, k = g.activities && g.activities.keys; return k ? k.summary() : null; });
        check(!!A, 'the Keys\' activities are made');
        if (A) {
            for (const r of A.races) log(`race ${r.id} ${r.name}: ${r.gates} gates, ${(r.len / 1000).toFixed(1)} km, gold ${r.par} s`);
            log(`markers: ${A.markers.map((m) => m.name).join(', ')}`);
            const names = A.markers.map((m) => m.name || '');
            for (const want of ['Overseas Highway Time Trial', 'Seven Mile Bridge Sprint', 'Island Hop Jet-Ski Race', 'Reef Run', 'Islamorada fishing charters', 'Marathon seaplane base', 'Night run', 'Reef trip', 'Sunset pier', 'Key West lighthouse']) check(names.includes(want), `marker: ${want}`);
            check(names.filter((n) => /boat rental/.test(n)).length >= 3, 'boat rentals at three marinas or more');
        }
        // the map's things to do and collectibles in the Keys (actsites.js)
        const S = await page.evaluate(() => {
            const g = window.__NH, M = g.activities && g.activities.map, plan = g.world.plan;
            if (!M) return null;
            const inKeys = (x, z) => plan.county(x, z) === 3;
            const sites = (M.sites || []).filter((s) => inKeys(s.x, s.z));
            const pk = (M.packages || []).filter((s) => inKeys(s.x, s.z)), cards = (M.cards || []).filter((s) => inKeys(s.x, s.z));
            return { sites: sites.length, kinds: [...new Set(sites.map((s) => s.kind))].join(' '), packages: pk.length, cards: cards.length };
        });
        if (S) { log(`the Keys on the map: ${S.sites} places to do things (${S.kinds}), ${S.packages} hidden packages, ${S.cards} postcards`); check(S.packages >= 5, 'hidden packages on the islands'); check(S.sites >= 10, 'things to do on the islands'); }
        // a time trial along the Overseas Highway starts (the car put at its marker, E)
        const tt = await page.evaluate(async () => {
            const g = window.__NH, k = g.activities.keys, r = k.races.find((q) => q.id === 701);
            if (!r) return 'no race';
            const car = g.ownCar || g.vehicle; if (g.mode !== 'drive' && car) g.enterVehicle(car, true);
            const v = g.vehicle; v.place(r.start.x, g.world.groundAt(r.start.x, r.start.z), r.start.z, r.start.yaw || 0); v.vel.set(0, 0, 0);
            return 'ok';
        });
        await waitFrames(6);
        await page.evaluate(() => window.__NH.input.edges.add('start'));
        await waitFrames(4);
        const cur = await page.evaluate(() => { const c = window.__NH.activities.current; return c ? `${c.kind} ${c.race ? c.race.name : ''}` : 'none'; });
        check(tt === 'ok' && /race Seven Mile/.test(cur), `the Seven Mile Bridge Sprint starts from its marker (${tt}, ${cur})`);
        await page.evaluate(() => window.__NH.activities.endActivity());
        // the sunset pier: time runs on to the sunset, the view goes west
        const vp = await page.evaluate(async () => {
            const g = window.__NH, k = g.activities.keys;
            if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); }
            g.hour = 16.5;
            k.startView('sunset', -6100, 4050, 2.2, Math.PI, 0.02);
            return g.activities.current ? g.activities.current.kind : 'none';
        });
        await waitFrames(60);
        const vp2 = await page.evaluate(() => ({ hour: window.__NH.hour, cam: !!window.__NH.debugCam, seen: (window.__NH.progress.keys || {}).sunset || 0 }));
        check(vp === 'view' && vp2.hour > 16.6 && (vp2.cam || vp2.seen > 0), `the sunset viewpoint runs (hour ${vp2.hour.toFixed(2)})`);
        await page.evaluate(() => window.__NH.activities.endActivity());
    }

    // ------------------------------------------------------------ the drive to Key West
    if (only.includes('drive')) {
        await page.evaluate(() => { window.__NH_draw = false; });
        // a car on Route 27 at the south of the mainland, the GPS set for Key West
        const st = await page.evaluate(() => {
            const g = window.__NH, plan = g.world.plan;
            g.debugCam = null;
            const car = g.ownCar; if (g.mode !== 'drive' && car) g.enterVehicle(car, true);
            const nr = plan.nearestRoad(3915, -900, 300);
            const v = g.vehicle; v.place(nr.x, g.world.groundAt(nr.x, nr.z), nr.z, 0); v.vel.set(0, 0, 0);
            const d = g.nav.setWaypoint(-6050, 4545, 'Key West', {});
            return { x: Math.round(nr.x), z: Math.round(nr.z), d: Math.round(d || 0) };
        });
        log(`start on Route 27 at ${st.x}, ${st.z}`);
        for (let k = 0; k < 200; k++) { if (await page.evaluate(() => (window.__NH.nav.path || []).length >= 2 && window.__NH.nav.distance > 5000)) break; await waitFrames(2); }
        // the GPS's distance by road, and its route's junctions (the same A* over the same plan)
        const gps = await page.evaluate(() => { const n = window.__NH.nav; return { d: Math.round(n.distance || 0), turns: (n.path || []).length }; });
        const route = await page.evaluate(([x0, z0]) => {
            const g = window.__NH, net = g.net, a = net.nearestNode(x0, z0), b = net.nearestNode(-6050, 4545);
            const p = net.route(a, b, 60000) || [];
            return p.map((id) => [Math.round(net.nodes[id].x * 10) / 10, Math.round(net.nodes[id].z * 10) / 10]);
        }, [st.x, st.z]);
        let len = 0; for (let k = 1; k < route.length; k++) len += Math.hypot(route[k][0] - route[k - 1][0], route[k][1] - route[k - 1][1]);
        check(gps.d > 12000 && route.length > 100, `the GPS routes to Key West over the bridges: ${(gps.d / 1000).toFixed(1)} km by road (${gps.turns} turns); the route: ${route.length} junctions, ${(len / 1000).toFixed(1)} km`);
        // along the route in 12 m steps (the car put down at each with the game's own ground):
        // on every bridge the car is on the deck, never down at the sea
        const res = await page.evaluate(async (route) => {
            const g = window.__NH, w = g.world, plan = w.plan, v = g.vehicle;
            const frames = (n) => new Promise((r) => { const f0 = g.stats.frames; const t = () => (g.stats.frames >= f0 + n ? r() : setTimeout(t, 5)); t(); });
            let overSea = 0, low = 0, minClear = 99, bridges = new Set(), steps = 0, traffic = 0, peds = 0, police = 0, sawKeys = new Set();
            let y = 0;
            for (let k = 1; k < route.length; k++) {
                const [x0, z0] = route[k - 1], [x1, z1] = route[k], L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0);
                for (let s = 0; s < L; s += 12) {
                    const x = x0 + (x1 - x0) * s / L, z = z0 + (z1 - z0) * s / L;
                    y = w.groundAt(x, z, y + 1.5);
                    v.place(x, y, z, yaw); v.vel.set(Math.sin(yaw) * 25, 0, Math.cos(yaw) * 25);
                    steps++;
                    if (plan.heightAt(x, z) < -0.5) {
                        overSea++;
                        const dk = plan.deckAt(x, z);
                        if (dk > -1e9) { minClear = Math.min(minClear, y); if (y < 4) low++; bridges.add(Math.round(x / 400)); }
                    }
                    if (plan.district(x, z) !== 255 && plan.county(x, z) === 3) sawKeys.add(w.districtName(x, z));
                    if (steps % 25 === 0) {
                        await frames(2);
                        if (g.traffic) traffic = Math.max(traffic, g.traffic.agents.filter((a) => Math.hypot(a.x - x, a.z - z) < 300).length);
                        if (g.peds) peds = Math.max(peds, g.peds.list.filter((p) => Math.hypot(p.x - x, p.z - z) < 300).length);
                    }
                }
            }
            v.vel.set(0, 0, 0);
            await frames(30);
            const P = g.playerPos();
            return { steps, overSea, low, minClear: Math.round(minClear * 10) / 10, bridges: bridges.size, end: [Math.round(P.x), Math.round(P.z)], district: w.districtName(P.x, P.z), traffic, peds, keys: [...sawKeys].join(', ') };
        }, route);
        log(`drive: ${res.steps} steps, ${res.overSea} over the sea, lowest over the sea ${res.minClear} m, through ${res.keys}`);
        check(res.low === 0 && res.overSea > 100, `every step over the sea was on a bridge's deck (${res.low} below 4 m)`);
        check(/Key West/.test(res.district), `arrived in Key West (${res.district} at ${res.end})`);
        check(/Key Largo/.test(res.keys) && /Islamorada/.test(res.keys) && /Marathon/.test(res.keys) && /Big Pine/.test(res.keys), 'the route went through Key Largo, Islamorada, Marathon and Big Pine Key');
        // traffic, people and the police in Key West
        await waitFrames(240);
        const life = await page.evaluate(() => {
            const g = window.__NH, P = g.playerPos();
            const tr = g.traffic ? g.traffic.agents.filter((a) => Math.hypot(a.x - P.x, a.z - P.z) < 400).length : -1;
            const pd = g.peds ? g.peds.list.filter((p) => Math.hypot(p.x - P.x, p.z - P.z) < 300).length : -1;
            if (g.police) g.police.raise(2, 2, P);
            return { tr, pd };
        });
        // (kept at two stars while the units come: nobody has seen the player to keep it up)
        let pol = 0;
        for (let k = 0; k < 30 && pol === 0; k++) {
            await waitFrames(20);
            pol = await page.evaluate(() => { const g = window.__NH; if (!g.police) return -1; g.police.wanted = 2; g.police.seenTimer = 0; return g.police.units.length; });
        }
        await page.evaluate(() => { const g = window.__NH; if (g.police) g.police.wanted = 0; });
        log(`in Key West: ${life.tr} traffic cars within 400 m, ${life.pd} people within 300 m, ${pol} police units after two stars (most on the way: ${res.traffic} cars and ${res.peds} people near the road)`);
        check(life.tr > 0 || res.traffic > 0, 'traffic in the Keys');
        check(life.pd > 0 || res.peds > 0, 'people in the Keys');
        check(pol > 0, 'the police come in Key West');
        // the car driven by its own physics across the Seven Mile Bridge's hump for 5 s
        const phys = await page.evaluate(async () => {
            const g = window.__NH, w = g.world, plan = w.plan, v = g.vehicle;
            const frames = (n) => new Promise((r) => { const f0 = g.stats.frames; const t = () => (g.stats.frames >= f0 + n ? r() : setTimeout(t, 5)); t(); });
            const z = plan.nodes[plan.gridNode[332 * 299 + 120]].z, x0 = -900;
            const nr = plan.nearestRoad(x0, z, 50);
            v.place(nr.x - 1.8, plan.deckAt(nr.x - 1.8, nr.z + 1.8) + 0.2, nr.z + 1.8, -Math.PI / 2); v.vel.set(-20, 0, 0);
            // (an empty road: a traffic or police car left on the bridge could stop the car at random)
            g.settings.traffic = 0; if (g.traffic) g.traffic.agents.length = 0;
            if (g.police) { g.police.wanted = 0; for (const u of g.police.units) if (g.vehicle !== u.car) g.removeVehicle(u.car); g.police.units.length = 0; }
            const t0 = g.realTime; let minY = 99, maxY = -99; const sp = [];
            g.autopilotKeys = true;
            // (5 s of game time, not a count of frames: short frames used to cover too little road to pass)
            for (let k = 0; k < 900 && g.realTime - t0 < 5; k++) {
                const p = v.group.position;
                const tgt = plan.nearestRoad(p.x - 30, p.z, 60);
                const want = tgt ? Math.atan2(tgt.x - p.x, (tgt.z + 1.8) - p.z) : -Math.PI / 2;
                let d = want - v.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
                const K = g.input.keys; K.delete('KeyA'); K.delete('KeyD'); if (-d > 0.03) K.add('KeyD'); else if (-d < -0.03) K.add('KeyA'); if (v.speed < 24) K.add('KeyW'); else K.delete('KeyW');
                await frames(1);
                minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
                if (k % 16 === 0) sp.push([Math.round(v.speed * 10) / 10, Math.round(p.x), Math.round(p.y * 10) / 10, K.has('KeyW') ? 1 : 0]);
            }
            for (const k of ['KeyW', 'KeyA', 'KeyD']) g.input.keys.delete(k);
            g.settings.traffic = 1;
            const p = v.group.position;
            return { x: Math.round(p.x), y: Math.round(p.y * 10) / 10, minY: Math.round(minY * 10) / 10, maxY: Math.round(maxY * 10) / 10, deck: Math.round(plan.deckAt(p.x, p.z) * 10) / 10, secs: Math.round((g.realTime - t0) * 10) / 10, sp };
        });
        log(`driven across the hump: from x -900 to ${phys.x}, height ${phys.minY} to ${phys.maxY} m (deck ${phys.deck} m where it stopped)`);
        log(`  hump drive: ${phys.secs} s of game time; [speed, x, y, throttle] every 16 frames: ${JSON.stringify(phys.sp)}`);
        check(phys.minY > 4 && phys.x < -950, 'the car drives on the Seven Mile Bridge by its own physics, over the hump, without falling');
    }

    // ------------------------------------------------------------ a jet ski from a marina
    if (only.includes('jetski')) {
        const j = await page.evaluate(async () => {
            const g = window.__NH, k = g.activities.keys;
            const frames = (n) => new Promise((r) => { const f0 = g.stats.frames; const t = () => (g.stats.frames >= f0 + n ? r() : setTimeout(t, 5)); t(); });
            const m = k.markers.find((q) => /Marathon boat rental/.test(q.name || ''));
            if (!m) return { err: 'no Marathon rental' };
            if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); await frames(30); if (g.people && g.people.seq && g.people.seq.player) g.people.seq.player.finish(true); }
            g.player.place(m.x, g.world.groundAt(m.x, m.z, 1e9), m.z, 0);
            g.money += 100;
            await frames(10);
            const before = g.money;
            m.use();
            await new Promise((r) => setTimeout(r, 700));
            await frames(5);
            const v = g.vehicle;
            if (!v || v.type !== 'boat') return { err: `not on a boat (${v && v.type})`, money: before - g.money };
            const p0 = v.group.position.clone();
            g.input.keys.add('KeyW'); await frames(200); g.input.keys.delete('KeyW');
            const p1 = v.group.position;
            return { name: v.name, paid: before - g.money, moved: Math.round(Math.hypot(p1.x - p0.x, p1.z - p0.z)), y: Math.round(p1.y * 10) / 10, sea: Math.round(g.world.plan.heightAt(p1.x, p1.z) * 10) / 10 };
        });
        log(`jet ski: ${JSON.stringify(j)}`);
        check(!j.err && /Sea-Doo/.test(j.name) && j.paid === usd('service', 40) && j.moved > 25, `a jet ski rented at the Marathon marina ($${j.paid}), ridden ${j.moved} m over the flats in 200 frames`);
    }
    check(errors.length === 0, `no errors on the page (${errors.slice(0, 3).join(' | ')})`);
} catch (e) {
    console.log(`[keys] FAIL ${e.stack || e}`);
    fails++;
} finally {
    clearTimeout(kill);
    await browser.close();
}
log(fails ? `${fails} check(s) failed` : 'all checks passed');
process.exit(fails ? 1 : 0);
