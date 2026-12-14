// The hurricane as a whole event (game/disasters/storms.js, hurricane_prep.js, hurricane_fx.js),
// played through in Chromium on a low street of the Miami quarter:
//   calm          the cost with no storm (draw calls, script ms a frame) and nothing of the storm's drawn
//   build-up      the advisory and the phone alert, the cone on the map, the stages (watch, warning,
//                 evacuation), boards on the windows, the shops' water selling out, evacuation traffic
//                 on the routes out, queues at the petrol stations (where there is one near)
//   landfall      the surge on the streets (how deep on the roads round the player), a car driven through
//                 the flood (slower, spray, the engine stalls in deep water), power cut by district (the
//                 shaders' outage areas, the lamps), boats and trees on the roads, flying sheets,
//                 floating debris, lightning; script ms and draw calls during the storm against the
//                 quality preset's budget (core/settings.js BUDGET)
//   aftermath     the water draining over hours, the power back district by district, the roads cleared,
//                 the player's property damage and the insurance money
//   calm again    everything gone: the cost back where it was
//
//   node web/test/hurricane.mjs [--quality low|medium|high|ultra] [--shots 0|1]
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html (the default) or the full build
// Pictures (1280x720 JPEG): web/test/shots/r11-storm/. Exit code 0 when every check passes.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const quality = opt('quality', 'low');
const doShots = opt('shots', '1') !== '0';
const shots = path.join(here, 'shots', 'r11-storm');
fs.mkdirSync(shots, { recursive: true });
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
const { BUDGET } = await import(pathToFileURL(path.join(here, '..', 'src', 'core', 'settings.js')).href);
const log = (...a) => console.log('[hurricane]', ...a);
const problems = [];
const results = {};
const check = (ok, what) => { log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) problems.push(what); };
const deadline = setTimeout(() => { console.error('[hurricane] timed out'); process.exit(3); }, 40 * 60 * 1000);

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let exitCode = 0;
try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    await page.addInitScript(([quality]) => {
        try {
            localStorage.removeItem('sbs.save.v1');
            localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality, resScale: 0.5, shadows: false, drawDistance: quality === 'low' ? 700 : 1100, autoRes: false, weather: 'clear', disasters: 'off', hurricanes: 'off', traffic: 1, people: 1, effects: 'full', tuned: 1,
                manual: { quality: true, resScale: true, shadows: true, drawDistance: true, autoRes: true, traffic: true, people: true, effects: true } }));
        } catch (e) { /* the defaults */ }
    }, [quality]);
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message} ${(e.stack || '').split('\n').slice(0, 3).join(' | ')}`));
    page.on('request', (r) => { if (!/^(file|data|blob):/i.test(r.url())) problems.push(`network request: ${r.url()}`); });
    const t0 = Date.now();
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 200000 });
    log(`playing after ${((Date.now() - t0) / 1000).toFixed(0)} s, quality ${await page.evaluate(() => window.__NH.quality.name)}`);

    // so many real seconds of the game (drawn or not)
    const run = async (secs, draw = false, frames = 2) => {
        const at = await page.evaluate((draw) => { const g = window.__NH; g.noDraw = !draw; return [g.realTime, g.stats.frames]; }, draw);
        await page.waitForFunction(([t, f, secs, frames]) => { const g = window.__NH; return g.stopped || (g.realTime >= t + secs && g.stats.frames >= f + frames); }, [at[0], at[1], secs, frames], { timeout: 300000 });
    };
    // script ms a frame (nothing drawn) and draw calls (one frame drawn), over n frames
    await page.evaluate(() => {
        const g = window.__NH, f = g.frame.bind(g);
        window.__ms = [];
        g.frame = (s) => { const a = performance.now(); f(s); if (g.noDraw) window.__ms.push(performance.now() - a); };
        const du = g.disasters.update.bind(g.disasters);
        window.__dms = [];
        g.disasters.update = (dt, game) => { const a = performance.now(); du(dt, game); window.__dms.push(performance.now() - a); };
    });
    // the camera on an open road near a point, looking at it (pictures taken from the street, never inside a wall)
    await page.evaluate(() => {
        window.__view = (tx, tz, back = 22, up = 3, pitch = -0.08, ty) => {
            const g = window.__NH, w = g.world, plan = w.plan;
            const nr = plan.nearestRoad(tx, tz, 80);
            let cx = tx - back, cz = tz - back;
            if (nr) {
                const A = plan.nodes[nr.edge.a], B = plan.nodes[nr.edge.b];
                let dx = B.x - A.x, dz = B.z - A.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
                // along the road from the target's nearest road point, the side with more road
                // (the camera on the side away from the middle of town, looking towards it: buildings behind the subject)
                const T = window.__town || { x: tx, z: tz };
                const sgn = Math.hypot(nr.x + dx * back - T.x, nr.z + dz * back - T.z) > Math.hypot(nr.x - dx * back - T.x, nr.z - dz * back - T.z) ? 1 : -1;
                cx = nr.x + dx * back * sgn; cz = nr.z + dz * back * sgn;
            }
            const gy = w.groundAt(cx, cz), y = (ty ?? w.groundAt(tx, tz)) + 1;
            const yaw = Math.atan2(tx - cx, tz - cz);
            const d = Math.hypot(tx - cx, tz - cz);
            g.debugCam = { x: cx, y: Math.max(gy, w.waterLevelAt(cx, cz)) + up, z: cz, yaw, pitch: pitch ?? Math.atan2(y - gy - up, d) };
        };
    });
    const view = (tx, tz, back, up, pitch, ty) => page.evaluate(([a, b, c, d, e, f]) => window.__view(a, b, c, d, e, f), [tx, tz, back, up, pitch, ty]);
    const cost = async (label, n = 120) => {
        await page.evaluate(() => { window.__ms.length = 0; window.__dms.length = 0; window.__NH.noDraw = true; });
        const f0 = await page.evaluate(() => window.__NH.stats.frames);
        await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 300000 });
        const r = await page.evaluate(() => {
            const med = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : 0; };
            const p95 = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length * 0.95)] : 0; };
            return { scriptMs: +med(window.__ms).toFixed(2), scriptP95: +p95(window.__ms).toFixed(2), stormMs: +med(window.__dms).toFixed(3), stormP95: +p95(window.__dms).toFixed(3) };
        });
        await run(0, true, 2);
        const d = await page.evaluate(() => { const g = window.__NH, i = g.renderer.info.render; return { draws: i.calls, tris: i.triangles, programs: g.renderer.info.programs ? g.renderer.info.programs.length : 0, particles: g.wx.fx.alive }; });
        await page.evaluate(() => { window.__NH.noDraw = true; });
        const out = { ...r, ...d };
        results[label] = out;
        log(`${label}: script ${out.scriptMs} ms (95 % ${out.scriptP95}), storm code ${out.stormMs} ms, ${out.draws} draw calls, ${out.tris} triangles, ${out.programs} programs`);
        return out;
    };
    const shot = async (name, hud = false) => {
        if (!doShots) return;
        await page.setViewportSize({ width: 1280, height: 720 });
        await page.evaluate((hud) => { document.getElementById('hud').style.visibility = hud ? 'visible' : 'hidden'; }, hud);
        await run(0.6, true, 6);
        await page.screenshot({ path: path.join(shots, `${name}.jpg`), type: 'jpeg', quality: 82, timeout: 180000 });
        await page.evaluate(() => { document.getElementById('hud').style.visibility = 'visible'; window.__NH.noDraw = true; });
        await page.setViewportSize({ width: 640, height: 360 });
        log(`shot ${name}.jpg`);
    };
    const cam = (dx, dy, dz, yaw, pitch) => page.evaluate(([dx, dy, dz, yaw, pitch]) => { const g = window.__NH, p = g.playerPos(); g.debugCam = { x: p.x + dx, y: p.y + dy, z: p.z + dz, yaw, pitch }; }, [dx, dy, dz, yaw, pitch]);
    const freeCam = () => page.evaluate(() => { window.__NH.debugCam = null; });

    // ------------------------------------------------------------ a low street in the Miami quarter
    const spot = await page.evaluate(() => {
        const g = window.__NH, plan = g.world.plan;
        // a junction of avenues 2.0-2.4 m above the sea (the lowest streets of the quarter), nearest Downtown
        const D = g.world.plan.constructor && window.__NH.disasters.districtTable().find((d) => /^Downtown$|Downtown Miami|Brickell/.test(d.name) && d.z > 6600);
        const town = D ? { x: D.x, z: D.z } : { x: -2600, z: 8600 };
        window.__town = town;
        let best = null;
        for (const e of plan.edges) {
            if (e.cls !== 0 && e.cls !== 1) continue;
            const A = plan.nodes[e.a];
            if (!A || A.z < 6700) continue;
            const h = plan.heightAt(A.x, A.z);
            if (h < 2.0 || h > 2.35) continue;
            const s = Math.hypot(A.x - town.x, A.z - town.z);
            if (!best || s < best.s) best = { x: A.x, z: A.z, h, s };
        }
        if (!best) return null;
        g.player.place(best.x + 3, g.world.groundAt(best.x + 3, best.z), best.z, 0);
        g.hour = 11; g.settings.dayMinutes = 12;
        window.__spot = best;
        return best;
    });
    check(!!spot, `a low street in the Miami quarter (${JSON.stringify(spot)})`);
    if (!spot) throw new Error('no spot');
    await run(10, true, 30);        // (the land round the spot is built)
    await run(4);
    const district = await page.evaluate(() => { const g = window.__NH, p = g.playerPos(); return g.world.districtName(p.x, p.z); });
    log(`at ${spot.x.toFixed(0)}, ${spot.z.toFixed(0)} in ${district}, ground ${spot.h.toFixed(2)} m`);

    // ------------------------------------------------------------ calm: what no storm costs
    // (round 23: the draw calls depend on what the camera sees and on what has streamed in: "calm before" and "calm after" are
    // counted with the player and the camera where they were for "calm before", each once the streaming has nothing left to do.
    // Before, the second count was made wherever the storm had left the player, and the first before the city round him had
    // finished loading: 93 then 123, 95 then 47, 41 then 139 in three runs)
    const settle = async () => { for (let k = 0; k < 300; k++) { await run(0, true, 2); if (await page.evaluate(() => { const w = window.__NH.world; return !w.stream || w.stream.idle; })) break; } await page.evaluate(() => { window.__NH.noDraw = true; }); };
    const pose0 = await page.evaluate(() => { const g = window.__NH, P = g.playerPos(); return { px: P.x, py: P.y, pz: P.z, hour: g.hour }; });
    // (the same camera both times: the test's own street view of where the player stood, window.__view)
    const viewPose0 = () => page.evaluate((p) => window.__view(p.px, p.pz, 22, 3), pose0);
    const backToPose0 = async () => { await page.evaluate((p) => { const g = window.__NH; if (g.mode === 'drive') g.exitVehicle(); g.player.place(p.px, p.py, p.pz, 0); g.hour = p.hour; }, pose0); await viewPose0(); await settle(); };
    await viewPose0();
    await settle();
    const calm = await cost('calm before');
    await freeCam();
    const hidden = await page.evaluate(() => { const k = window.__NH.disasters.assets.hurricane; return [k.boards, k.debris, k.boats, k.trees].every((m) => !m.visible && m.count === 0); });
    check(hidden, 'calm: none of the storm\'s meshes is drawn');
    if (doShots) { await view(spot.x, spot.z, 35, 4, -0.1); await shot('0_calm_street'); await freeCam(); }

    // ------------------------------------------------------------ build-up
    const adv = await page.evaluate(() => {
        const g = window.__NH, D = g.disasters;
        D.testNoHurt = true;
        // (the player is not to be knocked out and taken to a hospital on high ground in the middle of the checks)
        if (g.weapons) g.weapons.damagePlayer = () => {};
        const inbox0 = g.phone && g.phone.feed ? (g.phone.feed.list || g.phone.feed.items || []).length : -1;
        const h = D.trigger('hurricane', { buildup: 24, cat: 3, name: 'Marisol', landfall: { x: window.__spot.x, z: window.__spot.z } });
        // (round 12: landfall is a random coast spot unless forced, and the surge is full only within about 1.5 km
        // of it. Forced to the low street, not 'player': the game starts in a car, and playerPos() is the car at
        // the spawn until the landfall stage gets out on the street, kilometres away)
        window.__inbox0 = inbox0;
        return { name: h.name, cat: h.cat, warn: h.warn, sph: h.sph, place: h.place, line: h.line() };
    });
    await run(2);
    const s1 = await page.evaluate(() => {
        const g = window.__NH, h = g.disasters.find('hurricane');
        // the cone on the map: drawn on a canvas of its own (as forecast.js's radar draws it)
        const cv = document.createElement('canvas'); cv.width = 400; cv.height = 400;
        let drew = false;
        try { h.drawMap(cv.getContext('2d'), (x, z) => [200 + (x - h.lx) / 40, 200 + (z - h.lz) / 40], 40); const px = cv.getContext('2d').getImageData(0, 0, 400, 400).data; let n = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 0) n++; drew = n > 2000; } catch (e) { drew = false; }
        const toasts = g.ui.toasts ? g.ui.toasts.map((t) => t.text || '').join(' | ') : '';
        return { alerts: (h.alerts || []).map((a) => a.stage), radio: g.wx.forecast.said.slice(-3), drew, hours: h.hoursToLandfall(), phase: h.phase, toasts };
    });
    log('advisory', JSON.stringify(adv), JSON.stringify(s1));
    check(s1.alerts.includes('advisory') && s1.radio.some((t) => /Marisol/.test(t)), `build-up: the advisory is given (name, category, landfall time) on the radio and the phone (${s1.alerts})`);
    check(s1.drew, 'build-up: the cone of the track is drawn on the map');
    check(s1.hours > 23 && s1.phase === 'warning', `build-up: landfall ${s1.hours.toFixed(1)} game hours away`);
    // to the warning: twelve hours on
    await page.evaluate(() => window.__NH.disasters.find('hurricane').skip(13));
    await run(8, false);
    await run(3, true, 8);
    await run(6, false);
    const s2 = await page.evaluate(() => {
        const g = window.__NH, h = g.disasters.find('hurricane'), p = h.prep, k = g.disasters.assets.hurricane;
        const T = g.traffic;
        const onRoutes = T.agents.filter((a) => a.edge && p.route(a.edge));
        const slow = onRoutes.filter((a) => a.vmax < 6).length;
        // the shops: try to buy water at a shop that sells it
        let water = null;
        try { water = g.stores.buy('seveneleven', 'water', { till: true }); } catch (e) { water = 'error ' + e.message; }
        return { alerts: (h.alerts || []).map((a) => a.stage), hours: +h.hoursToLandfall().toFixed(1), boards: k.boards.count, boardList: p.boards.length, shelf: +p.shelf.toFixed(2), evac: p.evacuating, weatherK: T.weatherK, jam: p.jamTotal, queue: p.queueTotal, onRoutes: onRoutes.length, slow, agents: T.agents.length, water, line: h.line() };
    });
    log('warning stage', JSON.stringify(s2));
    results.buildup = s2;
    check(s2.alerts.includes('watch') && s2.alerts.includes('warning'), `build-up: the watch and the warning with the evacuation order are given (${s2.alerts})`);
    check(s2.boards > 10, `build-up: windows boarded up round the player (${s2.boards} boards)`);
    check(s2.shelf < 0.5, `build-up: the shops' water is selling out (shelves ${Math.round(s2.shelf * 100)} % full)`);
    check(s2.evac && s2.weatherK >= 1.7 && (s2.jam > 0 || s2.slow > 3), `build-up: evacuation traffic jams the routes out (${s2.jam} cars put in a jam, ${s2.slow} of ${s2.onRoutes} on the routes crawling, traffic x${s2.weatherK})`);
    log(`petrol station queues near here: ${s2.queue} cars (none when no station is within 380 m)`);
    // a queue at the nearest petrol station (the player taken there for a moment)
    const q = await page.evaluate(() => {
        const g = window.__NH, p = g.disasters.find('hurricane').prep, P = g.playerPos(), S = g.stores;
        const fuel = p.stations(g).slice().sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0];
        if (!fuel) return { none: true };
        const back = { x: P.x, z: P.z };
        g.player.place(fuel.x, g.world.groundAt(fuel.x, fuel.z), fuel.z, 0);
        const n0 = p.queueTotal; p.queueWhy = ''; p.queueAt(g, fuel);
        const made = p.queueTotal - n0, stopped = p.queues.filter((a) => a.vmax < 0.1).length;
        window.__queueAt = { x: fuel.x, z: fuel.z, back };
        return { station: fuel.name, made, stopped, why: p.queueWhy || '' };
    });
    log('petrol queue', JSON.stringify(q));
    check(!q.none && (q.made >= 3 && q.stopped >= 3), `build-up: a queue of cars at the petrol station (${JSON.stringify(q)})`);
    if (doShots && !q.none) { await run(1.5); await page.evaluate(() => { const g = window.__NH, a = window.__queueAt; g.debugCam = { x: a.x - 25, y: g.world.groundAt(a.x, a.z) + 10, z: a.z - 25, yaw: Math.PI * 0.75, pitch: -0.3 }; }); await shot('2b_petrol_queue'); await freeCam(); }
    if (!q.none) await page.evaluate(() => { const g = window.__NH, b = window.__queueAt.back; g.player.place(b.x, g.world.groundAt(b.x, b.z), b.z, 0); });
    if (doShots) {
        // from the street, a few metres out from a boarded window, looking back at it
        await page.evaluate(() => { const g = window.__NH, p = g.disasters.find('hurricane').prep, P = g.playerPos(); const b = p.boards.slice(0, g.disasters.assets.hurricane.boards.count).sort((x, y) => Math.hypot(x.x - P.x, x.z - P.z) - Math.hypot(y.x - P.x, y.z - P.z))[0]; if (b) g.debugCam = { x: b.x + Math.sin(b.yaw) * 11 + Math.cos(b.yaw) * 5, y: b.y + 0.8, z: b.z + Math.cos(b.yaw) * 11 - Math.sin(b.yaw) * 5, yaw: b.yaw + Math.PI - 0.35, pitch: -0.05 }; });
        await shot('1_buildup_boarded'); await freeCam();
    }
    // the evacuation, from above
    if (doShots) {
        const jamAt = await page.evaluate(() => { const g = window.__NH, p = g.disasters.find('hurricane').prep; const a = p.jam.find((x) => g.traffic.agents.includes(x)) || p.queues[0]; return a ? { x: a.x, z: a.z, yaw: a.yaw } : null; });
        if (jamAt) { await page.evaluate((a) => { window.__NH.debugCam = { x: a.x - Math.sin(a.yaw) * 30 + 14, y: 14 + window.__NH.world.groundAt(a.x, a.z), z: a.z - Math.cos(a.yaw) * 30, yaw: a.yaw + 0.3, pitch: -0.32 }; }, jamAt); await shot('2_evacuation_traffic'); await freeCam(); }
    }
    // the shelves empty by now? (the water is sold out under 12 %)
    await page.evaluate(() => window.__NH.disasters.find('hurricane').skip(2));
    await run(2);
    const shop = await page.evaluate(() => { const g = window.__NH, p = g.disasters.find('hurricane').prep; g.money = 1000; const r = g.stores.buy('seveneleven', 'water', { till: true }); return { shelf: +p.shelf.toFixed(2), bought: r, soldOut: p.soldOut || 0 }; });
    check(shop.shelf < 0.12 && shop.bought === false && shop.soldOut > 0, `build-up: water sold out at the shop (${JSON.stringify(shop)})`);
    // the map, with the cone (the pause menu)
    if (doShots) {
        await page.setViewportSize({ width: 1280, height: 720 });
        await page.evaluate(() => { const g = window.__NH; g.pause(); });
        await page.waitForTimeout(1500);
        await page.evaluate(() => { const g = window.__NH; if (g.drawPauseMap) g.drawPauseMap(); });
        await page.waitForTimeout(500);
        await page.screenshot({ path: path.join(shots, '3_map_cone.jpg'), type: 'jpeg', quality: 82, timeout: 180000 });
        log('shot 3_map_cone.jpg');
        await page.evaluate(() => { const g = window.__NH; g.resume(); });
        await page.waitForTimeout(800);
        await page.evaluate(() => { const g = window.__NH; if (g.state !== 'playing' && g.resume) g.resume(); });
        await page.setViewportSize({ width: 640, height: 360 });
    }
    const buildCost = await cost('build-up (warning)');

    // ------------------------------------------------------------ landfall
    await page.evaluate(() => { const g = window.__NH; g.state = 'playing'; g.disasters.find('hurricane').skip(99); });
    await page.waitForFunction(() => { const h = window.__NH.disasters.find('hurricane'); return h && h.phase === 'active'; }, null, { timeout: 120000 });
    log('landfall');
    // the storm to its peak: the manager's clock four times as fast (the weather is not jumped: rate 4)
    await page.evaluate(() => { window.__NH.disasters.rate = 4; });
    await page.waitForFunction(() => { const h = window.__NH.disasters.find('hurricane'); return !h || (h.phase === 'active' && h.t > h.build + 25) || h.phase !== 'active'; }, null, { timeout: 300000 });
    await page.evaluate(() => { window.__NH.disasters.rate = 1; });
    // (back on the spot, on foot, whatever the wind did)
    await page.evaluate((sp) => { const g = window.__NH; if (g.mode === 'drive') g.exitVehicle(); g.player.place(sp.x + 3, g.world.groundAt(sp.x + 3, sp.z), sp.z, 0); }, spot);
    await run(6);
    const peak = await page.evaluate(() => {
        const g = window.__NH, h = g.disasters.find('hurricane'), w = g.world, plan = w.plan, P = g.playerPos();
        // the water on the roads round the player: depth at road points within 250 m
        const depths = [];
        for (let i = 0; i < 400; i++) {
            const a = i * 2.39996, r = Math.sqrt(i / 400) * 250;
            const nr = plan.nearestRoad(P.x + Math.cos(a) * r, P.z + Math.sin(a) * r, 20);
            if (!nr) continue;
            depths.push(w.waterLevelAt(nr.x, nr.z) - w.groundAt(nr.x, nr.z));
        }
        const wet = depths.filter((d) => d > 0.08), drivable = depths.filter((d) => d > 0.08 && d < 0.6), deep = depths.filter((d) => d >= 0.6);
        const cover = w.weather.cover;
        const slots = cover.outages.filter((o) => o.w > 0).length;
        const fx = h.fx;
        return {
            at: [Math.round(P.x), Math.round(P.z)], mode: g.mode, k: +h.k.toFixed(2), sea: +w.weather.seaRise.toFixed(2), wind: +w.weather.windSpeed.toFixed(1), points: depths.length, wet: wet.length, drivable: drivable.length, deep: deep.length,
            maxDepth: +Math.max(0, ...depths).toFixed(2), power: h.power.map((p) => p.name), cuts: g.disasters.cuts.size, slots, powerCut: w.weather.powerCut,
            lampsPatched: !!w.weather.lampsPatched && w.city.glowMat.vertexShader.includes('uWxOut'),
            boats: fx.boats.length, trees: fx.trees.length, floats: fx.floats.length, lying: fx.lying.length, sheets: h.sheets || 0, strikes: h.strikes || 0, woken: fx.woken, uSurge: w.water.uniforms.uSurge.value,
        };
    });
    log('peak', JSON.stringify(peak));
    results.peak = peak;
    check(peak.sea > 2.2, `landfall: the surge is up (${peak.sea} m over the sea's level)`);
    check(peak.wet >= peak.points * 0.25 && peak.drivable > 0, `landfall: the streets round the player are flooded (${peak.wet} of ${peak.points} road points under water, ${peak.drivable} of them 8-60 cm deep, ${peak.deep} deeper, the deepest ${peak.maxDepth} m)`);
    check(peak.cuts > 0 && peak.slots > 0 && peak.lampsPatched, `landfall: power cut by district (${peak.power.join(', ')}; ${peak.slots} areas dark in the shaders, street lamps read them)`);
    check(peak.strikes > 0, `landfall: lightning (${peak.strikes} strikes)`);
    check(peak.floats > 0, `landfall: light debris floating on the flood (${peak.floats})`);
    check(peak.uSurge === 1, 'landfall: the sea\'s waves are calmed over the flooded land');
    // a car driven through the flood: the player's own car on the flooded street
    const drive = await page.evaluate(async () => {
        const g = window.__NH, w = g.world, P = g.playerPos(), plan = w.plan;
        // a flooded stretch of road near the player, 25-55 cm deep
        let at = null;
        for (let i = 0; i < 600 && !at; i++) {
            const a = i * 2.39996, r = 20 + Math.sqrt(i / 600) * 260;
            const nr = plan.nearestRoad(P.x + Math.cos(a) * r, P.z + Math.sin(a) * r, 15);
            if (!nr) continue;
            const d = w.waterLevelAt(nr.x, nr.z) - w.groundAt(nr.x, nr.z);
            if (d > 0.25 && d < 0.55) at = { x: nr.x, z: nr.z, d, yaw: Math.atan2(plan.nodes[nr.edge.b].x - plan.nodes[nr.edge.a].x, plan.nodes[nr.edge.b].z - plan.nodes[nr.edge.a].z) };
        }
        if (!at) return null;
        const car = g.spawnCar('saloon', at.x, at.z, at.yaw, {});
        car.npc = false;
        g.enterVehicle(car, true);
        car.vel.set(Math.sin(at.yaw) * 14, 0, Math.cos(at.yaw) * 14);
        window.__floodCar = car;
        return at;
    });
    let driveRes = null;
    if (drive) {
        const sp = [];
        for (let i = 0; i < 6; i++) { await run(0.5); sp.push(await page.evaluate(() => { const c = window.__floodCar; c.controls.throttle = 0; return Math.hypot(c.vel.x, c.vel.z); })); }
        // now deep water: lower the car's street under the surge (a metre deep) and drive
        const deep = await page.evaluate(() => {
            const g = window.__NH, c = window.__floodCar, h = g.disasters.find('hurricane');
            const sea0 = g.world.weather.seaRise;
            window.__seaHold = sea0;
            return { stallsBefore: h.stalls || 0, sea0, depth: g.world.waterLevelAt(c.pos.x, c.pos.z) - g.world.groundAt(c.pos.x, c.pos.z) };
        });
        // (hold the surge a metre higher for a few seconds over this car)
        await page.evaluate(() => { const g = window.__NH; const h = g.disasters.find('hurricane'); h.rise += 1.2; h.k = 1; g.world.weather.seaRise += 1.2; });
        for (let i = 0; i < 8; i++) { await page.evaluate(() => { const c = window.__floodCar; c.controls.throttle = 1; }); await run(0.5); }
        const after = await page.evaluate(() => { const g = window.__NH, c = window.__floodCar, h = g.disasters.find('hurricane'); return { stalls: h.stalls || 0, stalled: !!c.stalledByFlood, depth: g.world.waterLevelAt(c.pos.x, c.pos.z) - g.world.groundAt(c.pos.x, c.pos.z), slowed: h.slowed || 0, particles: g.wx.fx.alive }; });
        await page.evaluate(() => { const g = window.__NH; const h = g.disasters.find('hurricane'); h.rise -= 1.2; });
        driveRes = { at: drive, speeds: sp.map((v) => +v.toFixed(1)), deep, after };
        log('car in the flood', JSON.stringify(driveRes));
        check(sp[sp.length - 1] < sp[0] * 0.6 && driveRes.after.slowed > 0.2, `landfall: a car in 25-55 cm of water is slowed by it (${sp.map((v) => v.toFixed(1)).join(' > ')} m/s)`);
        check(driveRes.after.stalled && driveRes.after.stalls > deep.stallsBefore, `landfall: the engine stalls in deep water (${driveRes.after.depth.toFixed(2)} m)`);
        results.drive = driveRes;
    } else check(false, 'landfall: no flooded road 25-55 cm deep near the player to drive through');
    // pictures of landfall: the flooded street, palms bending, at night the power cut
    if (doShots) {
        await page.evaluate(() => { const g = window.__NH; if (g.mode === 'drive') g.exitVehicle(); g.hour = 13; });
        await view(spot.x, spot.z, 35, 4, -0.1); await shot('4_landfall_flooded_street');
        const car = await page.evaluate(() => { const c = window.__floodCar; return c ? { x: c.pos.x, z: c.pos.z } : null; });
        if (car) { await view(car.x, car.z, 12, 2, -0.08); await shot('5_landfall_car_in_flood'); }
        // a fallen tree or a boat, if there is one in the view
        const obj = await page.evaluate(() => { const fx = window.__NH.disasters.find('hurricane').fx; const o = fx.boats[0] || fx.trees[0]; return o ? { x: o.x, y: o.y, z: o.z, boat: !!fx.boats[0] } : null; });
        if (obj) { await view(obj.x, obj.z, 16, 3.5, -0.16); await shot(obj.boat ? '6_surge_boat_on_street' : '6_tree_across_road'); }
        const tr = await page.evaluate(() => { const fx = window.__NH.disasters.find('hurricane').fx; const o = fx.boats[0] && fx.trees[0]; return o ? { x: o.x, z: o.z } : null; });
        if (tr) { await view(tr.x, tr.z, 16, 3.5, -0.16); await shot('6b_tree_across_road'); }
        // palms bending: a tree near the player, from the side
        const tree = await page.evaluate(() => { const g = window.__NH, P = g.playerPos(); let best = null, bd = 1e9; for (const t of g.world.content.trees) { const d = Math.hypot(t.x - P.x, t.z - P.z); if (d < bd && d > 6 && !t._hid) { bd = d; best = t; } } return best ? { x: best.x, z: best.z, y: g.world.groundAt(best.x, best.z) } : null; });
        if (tree) { await view(tree.x, tree.z, 20, 2.5, 0.12); await shot('7_palms_bending'); }
        await page.evaluate(() => { window.__NH.hour = 21.5; });
        await view(spot.x, spot.z, 60, 28, -0.32); await shot('8_power_cut_night');
        await page.evaluate(() => { window.__NH.hour = 13; });
        await freeCam();
    }
    await page.evaluate(() => { const g = window.__NH; if (g.mode === 'drive') g.exitVehicle(); });
    const storm = await cost('storm (landfall)');
    const B = BUDGET[quality] || BUDGET.low;
    check(storm.draws <= B.calls, `landfall: draw calls within the ${quality} budget (${storm.draws} of ${B.calls}; ${storm.draws - calm.draws} more than calm)`);
    check(storm.stormMs < 1.5, `landfall: the storm's own code a frame ${storm.stormMs} ms (95 % ${storm.stormP95} ms)`);
    log(`landfall script ${storm.scriptMs} ms a frame against ${calm.scriptMs} ms calm (budget ${B.scriptMs} ms on a real machine; this one is a software renderer)`);
    // the rest of the storm: more objects come
    await page.evaluate(() => { window.__NH.disasters.rate = 4; });
    await page.waitForFunction(() => { const h = window.__NH.disasters.find('hurricane'); return !h || h.phase === 'aftermath'; }, null, { timeout: 400000 });
    await page.evaluate(() => { window.__NH.disasters.rate = 1; });
    const af0 = await page.evaluate(() => {
        const g = window.__NH, h = g.disasters.find('hurricane');
        if (!h) return null;
        return { sea: +g.world.weather.seaRise.toFixed(2), power: h.power.length, boats: h.fx.boats.length, trees: h.fx.trees.length, lying: h.fx.lying.length, roadTrees: h.roadTrees || 0, boatsWashed: h.boatsWashed || 0, sheets: h.sheets || 0, crews: h.crews || 0, property: h.property, harm: h.harm, stalls: h.stalls || 0 };
    });
    log('aftermath begins', JSON.stringify(af0));
    results.aftermath0 = af0;
    check(af0 && (af0.boatsWashed + af0.roadTrees) > 0, `landfall: the surge and the wind left boats or trees on the roads (${af0 && af0.boatsWashed} boats, ${af0 && af0.roadTrees} trees across roads)`);
    check(af0 && af0.sheets > 0, `landfall: roof sheets and signs torn off and flying (${af0 && af0.sheets})`);
    if (doShots) { const o = await page.evaluate(() => { const h = window.__NH.disasters.find('hurricane'); const l = h && (h.fx.trees[0] || h.fx.boats[0] || h.fx.lying[0]); return l ? { x: l.x, z: l.z } : null; }); if (o) await view(o.x, o.z, 18, 4, -0.18); else await view(spot.x, spot.z, 30, 5, -0.15); await shot('9_aftermath_debris'); await freeCam(); }

    // ------------------------------------------------------------ aftermath: hours of draining
    const drain = [];
    for (let i = 0; i < 5; i++) {
        await page.evaluate(() => { window.__NH.disasters.rate = 3; });
        await run(9);
        drain.push(await page.evaluate(() => { const g = window.__NH, h = g.disasters.find('hurricane'); return h ? { t: +h.t.toFixed(0), sea: +g.world.weather.seaRise.toFixed(2), power: h.power.length, restored: h.restored || 0, left: h.fx.lying.length + h.fx.trees.length + h.fx.boats.length } : { done: true }; }));
    }
    log('draining', JSON.stringify(drain));
    const seas = drain.filter((d) => !d.done).map((d) => d.sea);
    check(seas.length >= 2 && seas[seas.length - 1] < seas[0], `aftermath: the water drains over hours (${seas.join(' > ')} m)`);
    check(drain.some((d) => d.restored > 0) || drain.some((d) => d.done), `aftermath: the power comes back district by district (${drain.map((d) => d.restored ?? 'done').join(', ')})`);
    // to the end
    await page.evaluate(() => { window.__NH.disasters.rate = 12; });
    await page.waitForFunction(() => !window.__NH.disasters.find('hurricane'), null, { timeout: 400000 });
    await page.evaluate(() => { window.__NH.disasters.rate = 1; });
    await run(3);
    const end = await page.evaluate(() => {
        const g = window.__NH, k = g.disasters.assets.hurricane;
        return { history: g.disasters.history.slice(-1)[0], cuts: g.disasters.cuts.size, sea: g.world.weather.seaRise, meshes: [k.boards, k.debris, k.boats, k.trees].map((m) => m.visible || m.count > 0), slots: g.world.weather.cover.outages.filter((o) => o.w > 0).length };
    });
    log('ended', JSON.stringify(end));
    check(end.cuts === 0 && end.slots === 0 && end.sea === 0 && end.meshes.every((v) => !v), 'aftermath: the power is back everywhere, the water gone, nothing of the storm drawn');
    await backToPose0();
    const after = await cost('calm after');
    await freeCam();
    check(after.draws <= calm.draws + 2, `calm again: draw calls back where they were (${calm.draws} before, ${after.draws} after)`);
    check(after.stormMs < 0.25, `calm again: the storm code costs nothing (${after.stormMs} ms a frame)`);
    // property: buy a home in the game, run a short storm, the damage and the insurance
    const prop = await page.evaluate(() => {
        const g = window.__NH, P = g.property;
        if (!P || !P.sites || !P.sites.length) return { none: true };
        const s = P.sites.slice().sort((a, b) => a.price - b.price)[0];
        if (P.give) P.give(s.id); else if (g.properties && g.properties.give) g.properties.give(s.id);
        if (!P.own[s.id]) return { none: true, why: 'could not give' };
        const D = g.disasters;
        const h = D.trigger('hurricane', { buildup: 0, cat: 4, x: s.x, z: s.z, landfall: { x: s.x, z: s.z }, warn: 0.1 });
        g.money = 50000;
        return { site: s.name, price: s.price, money0: g.money };
    });
    if (!prop.none) {
        await page.evaluate(() => { window.__NH.disasters.rate = 12; });
        await page.waitForFunction(() => { const h = window.__NH.disasters.find('hurricane'); return !h || h.phase === 'aftermath'; }, null, { timeout: 400000 });
        const pr = await page.evaluate(() => { const g = window.__NH, h = g.disasters.find('hurricane'); const r = h && h.property; g.disasters.finish(h); g.disasters.rate = 1; return { r, money: g.money }; });
        log('property', JSON.stringify(prop), JSON.stringify(pr));
        results.property = { ...prop, ...pr };
        check(pr.r && pr.r.places.length > 0 && pr.r.paid > 0 && pr.money !== prop.money0, `aftermath: damage to an owned property and the insurance money (${pr.r ? `repairs $${pr.r.repairs}, insurance $${pr.r.paid}` : 'none'})`);
    } else log('property: none to test', JSON.stringify(prop));
    fs.writeFileSync(path.join(shots, `results_${quality}.json`), JSON.stringify(results, null, 1));
} catch (e) {
    problems.push(`test error: ${e.message}`);
    exitCode = 1;
} finally {
    clearTimeout(deadline);
    await browser.close();
}
const real = problems.filter((p) => !/favicon/.test(p));
if (real.length) { console.log('[hurricane] problems:'); for (const p of real) console.log('  - ' + p); exitCode = 1; } else console.log('[hurricane] all checks passed');
process.exit(exitCode);
