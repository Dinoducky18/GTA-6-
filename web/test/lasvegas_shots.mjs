// Pictures of Las Vegas (round 21) into web/test/shots/r21/lasvegas/: the Strip by day, at dusk and at night, each
// landmark, the casino floors, street scenes, the map screen, the four characters.
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html node web/test/lasvegas_shots.mjs [--only name,name] [--wait 7000]
// A view is a landmark of the city (game.lasvegas.sites) seen from `dist` metres away on the bearing `from` (degrees
// from north, clockwise, 90 = from the east) at `up` metres, at an hour of the day.
import path from 'node:path';
import { createRequire } from 'node:module';
import { HTML, urlOf, waitTitle, play, shotDir } from './lib/city.mjs';

// (the game with fixed High settings, as web/test/counties.mjs sets them: the pictures should not depend on what the
// frame-rate floor of a software renderer takes away)
async function openCity(city) {
    const playwright = createRequire(import.meta.url)('playwright');
    const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon|net::ERR/.test(m.text())) errors.push('console: ' + m.text().slice(0, 300)); });
    // (NH_PLAIN=1: the game's own choice of settings, for the pictures of the four: the test build has no people pack,
    // and at fixed High settings its stand-in figures are not drawn)
    if (!process.env.NH_PLAIN) await page.addInitScript((s) => {
        try {
            s.device = { v: 1, raw: 'test', name: 'test', kind: 'test', cores: 4, memory: 8, base: 3, tier: 3, ms: 5, why: [], chosen: {}, stepped: null };
            s.manual = { quality: true, resScale: true, shadows: true, drawDistance: true, traffic: true, people: true, effects: true, autoRes: true };
            if (!localStorage.getItem('sbs.shots')) { localStorage.setItem('sbs.settings.v1', JSON.stringify(s)); localStorage.setItem('sbs.shots', '1'); }
        } catch (e) { /* as it is */ }
    }, { quality: process.env.NH_QUALITY || 'high', resScale: 1, shadows: true, drawDistance: 1800, autoRes: false, weather: 'clear', traffic: 1, people: 1 });
    await page.goto(urlOf(city));
    await waitTitle(page, 900000);
    return { browser, page, errors };
}

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const only = arg('only', ''), WAIT = +arg('wait', 7000);
const VIEWS = [
    // name, site, dist, from, up, hour, [look-at height]
    ['strip_day', 'skyline', 330, 170, 150, 13, 30], ['strip_dusk', 'skyline', 330, 170, 150, 19.2, 30], ['strip_night', 'skyline', 330, 170, 150, 22.5, 30],
    ['strip_north_night', 'canal', 420, 200, 120, 22.5, 30], ['air_all', 'fountains', 1500, 180, 1000, 13, 0],
    ['pyramid', 'pyramid', 260, 110, 70, 16, 45], ['pyramid_night', 'pyramid', 300, 100, 60, 22.5, 60], ['castle', 'castle', 150, 95, 40, 11, 28], ['skyline', 'skyline', 260, 80, 90, 15, 55],
    ['fountains', 'fountains', 40, 'front', 22, 17, -6, 60], ['fountains_night', 'fountains', 30, 'front', 14, 22, 2, 60], ['irontower', 'irontower', 210, 250, 60, 15, 80], ['irontower_night', 'irontower', 230, 290, 40, 22, 80],
    ['palace', 'palace', 95, 90, 22, 12, 9], ['wheel', 'wheel', 250, 265, 60, 16, 85], ['wheel_night', 'wheel', 250, 250, 40, 22.5, 85], ['volcano', 'volcano', 110, 95, 30, 17, 10], ['volcano_night', 'volcano', 100, 80, 24, 22, 12],
    ['canal', 'canal', 62, 'front', 20, 14, 8], ['canal_night', 'canal', 62, 'front', 16, 22, 8], ['sphere', 'sphere', 240, 250, 70, 15, 40], ['sphere_night', 'sphere', 250, 220, 60, 22.5, 40], ['tower', 'tower', 420, 120, 120, 16, 180], ['tower_night', 'tower', 300, 60, 40, 22.5, 200],
    ['welcome', 'welcome', 16, 180, 4, 12, 5], ['welcome_night', 'welcome', 18, 170, 4, 22, 5], ['chapel', 'chapel1', 26, 'front', 5, 14, 4], ['chapel_night', 'chapel2', 26, 'front', 5, 22, 4], ['pawn', 'pawn1', 28, 'front', 6, 15, 4], ['pawn_night', 'pawn2', 26, 'front', 6, 22, 4],
    ['casino_pyramid', 'pyramid', 34, 'front', 7, 14, 1, 10], ['casino_palace', 'palace', 14, 'front', 6, 14, 2, 0],
    ['desert_edge', 'desert', 3400, 270, 90, 16, 60], ['desert_air', 'desert', 6500, 250, 900, 15, 0], ['mountains', 'fountains', 300, 0, 260, 17, 200],
];
let code = 0, o = null;
try {
    o = await openCity('lasvegas');
    const page = o.page;
    await play(page);
    const sites = await page.evaluate(() => [...window.__NH.lasvegas.sites.values()].map((s) => ({ id: s.id, x: s.x, y: s.y, z: s.z, yaw: s.yaw })));
    console.log(`[lasvegas_shots] ${sites.length} sites: ${sites.map((s) => s.id).join(', ')}`);
    for (const [name, id, dist, from, up, hour, lookY = 10, inside = 0] of VIEWS) {
        if (only && !only.split(',').some((n) => name.startsWith(n))) continue;
        const s = sites.find((q) => q.id === 'lv_' + id || q.id === '_' + id); if (!s) { console.log(`[lasvegas_shots] ${name}: no site ${id}`); code = 1; continue; }
        const b = from === 'front' ? s.yaw : (from * Math.PI / 180), bx = from === 'front' ? Math.sin(s.yaw) : Math.sin(b), bz = from === 'front' ? Math.cos(s.yaw) : -Math.cos(b);
        // (inside: the camera stands that far inside the landmark's front, looking further in)
        const cx = s.x + bx * dist, cz = s.z + bz * dist, tx = s.x + (inside ? -bx * inside : 0), tz = s.z + (inside ? -bz * inside : 0);
        await page.evaluate(([cx, cz, up, tx, tz, ty, hour, sy]) => {
            const g = window.__NH, y = sy + up, d = Math.hypot(tx - cx, tz - cz);
            g.debugCam = { x: cx, y, z: cz, yaw: Math.atan2(tx - cx, tz - cz), pitch: Math.atan2(sy + ty - y, d) };
            g.hour = hour; g.settings.dayMinutes = 100000;
            try { g.world.weather.setting = 'clear'; g.world.weather.set('clear', true); } catch (e) { /* as it is */ }
        }, [cx, cz, up, tx, tz, lookY, hour, s.y]);
        await page.waitForTimeout(WAIT);
        await page.screenshot({ path: path.join(shotDir('lasvegas'), `${name}.jpg`), type: 'jpeg', quality: 82 });
        console.log(`[lasvegas_shots] ${name}`);
    }
    // ---- three street scenes: the camera at head height on the pavement of the Strip, by day, at dusk and at night
    const STREETS = [['street_day', 'fountains', 14, 30, 11], ['street_dusk', 'irontower', 50, 200, 19.3], ['street_night', 'volcano', 44, 160, 22.5], ['street_gateway_night', 'chapel1', 30, 20, 21.5]];
    for (const [name, id, off, bearing, hour] of STREETS) {
        if (only && !only.split(',').some((n) => name.startsWith(n))) continue;
        const s = sites.find((q) => q.id === 'lv_' + id);
        await page.evaluate(([sx, sz, off, bearing, hour]) => {
            const g = window.__NH, nr = g.world.plan.nearestRoad(sx, sz, 200), a = g.world.plan.nodes[nr.edge.a], b = g.world.plan.nodes[nr.edge.b];
            const len = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / len, uz = (b.z - a.z) / len, x = nr.x - uz * 11 + ux * off * 0, z = nr.z + ux * 11;
            const north = uz < 0 ? 1 : -1;
            g.debugCam = { x, y: g.world.groundAt(x, z) + 1.9, z, yaw: Math.atan2(ux * north + (-uz) * -0.25, uz * north + ux * -0.25), pitch: 0.06 };
            g.hour = hour; g.settings.dayMinutes = 100000;
            // (the game's people and traffic gather round the player: put the car beside the camera)
            const v = g.vehicle || g.ownCar; if (v && v.place) { const s2 = g.laneSpot(nr.edge, nr.t); v.place(s2.x - ux * 14 * north, g.world.groundAt(s2.x, s2.z), s2.z - uz * 14 * north, s2.yaw); }
            void bearing;
        }, [s.x, s.z, off, bearing, hour]);
        await page.waitForTimeout(WAIT + 9000);
        await page.screenshot({ path: path.join(shotDir('lasvegas'), `${name}.jpg`), type: 'jpeg', quality: 82 });
        console.log(`[lasvegas_shots] ${name}`);
    }
    // ---- the map screen
    if (!only || only.split(',').includes('map')) {
        await page.evaluate(() => { const g = window.__NH; g.debugCam = null; g.pause(true); });
        await page.waitForTimeout(4000);
        await page.screenshot({ path: path.join(shotDir('lasvegas'), 'map.jpg'), type: 'jpeg', quality: 85 });
        await page.evaluate(() => { const g = window.__NH; g.resume(); });
        await page.waitForTimeout(1000);
        console.log('[lasvegas_shots] map');
    }
    // ---- the four characters: each switched to, seen from the front
    if (!only || only.split(',').includes('chars')) {
        const names = await page.evaluate(() => window.__NH.roster.chars.map((c) => c.def.name));
        for (let i = 0; i < 4; i++) {
            const st = await page.evaluate((i) => { const g = window.__NH, R = g.roster; if (R.cur !== R.chars[i]) R.apply(i); if (g.mode === 'drive') g.exitVehicle(); g.hour = 10.5; g.debugCam = null; return { state: g.state, name: R.cur.def.name }; }, i);
            await page.waitForTimeout(7000);
            // (out of the car, onto the pavement facing the street, the camera in front)
            await page.evaluate(() => { const g = window.__NH; if (g.mode === 'drive') g.exitVehicle(); });
            await page.waitForTimeout(1500);
            await page.waitForTimeout(2500);
            // (the game's own camera stands behind the player: the figure is turned to face it)
            await page.evaluate(() => { const g = window.__NH, P = g.player.pos, C = g.camera.position; g.player.faceYaw = Math.atan2(C.x - P.x, C.z - P.z); });
            await page.waitForTimeout(2500);
            await page.screenshot({ path: path.join(shotDir('lasvegas'), `char_${i + 1}_${st.name.split(' ')[0].toLowerCase()}.jpg`), type: 'jpeg', quality: 85 });
            console.log(`[lasvegas_shots] character ${i + 1}: ${st.name} (${st.state})`);
        }
        console.log(`[lasvegas_shots] the four: ${names.join(', ')}`);
    }
} catch (e) { console.log(`[lasvegas_shots] ${String(e.message).split('\n').slice(0, 3).join(' ')}`); code = 1; }
if (o) { if (o.errors.length) { console.log(`[lasvegas_shots] page errors (${o.errors.length}): ${o.errors.slice(0, 8).join(' | ')}`); code = 1; } await o.browser.close(); }
console.log(code ? '[lasvegas_shots] FAILED' : '[lasvegas_shots] done');
process.exit(code);
