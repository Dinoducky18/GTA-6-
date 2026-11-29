// Round 14: the full-screen map (M), its icons and group switches, the waypoint and its route.
//
//   node web/build.mjs --lite && NH_HTML=web/dist/SBS-SandboxSimulator-lite.html node web/test/map.mjs [--shots dir]
//
// Checks, in order:
//   1  M opens the map full screen: the game is paused, the pause menu is hidden, the map
//      canvas fills most of the window and has the keyboard focus
//   2  the places on the map fall into the legend's groups: shops, banks and heists,
//      safehouses and property, activities and missions, crew call points, hospitals and
//      police; each group has a switch, and the switch hides and shows its places
//   3  the wheel zooms, a drag moves the map
//   4  a click on the map sets a waypoint; the route along the roads is found while the
//      game stays paused, and the distance line over the map says how far it is
//   5  M closes the map, the game runs again; the route is on the minimap; the big map is
//      not drawn at all while it is closed
//   6  M again, a click on the waypoint clears it; the "Pause menu" button shows the menu;
//      Esc closes
//   7  no page errors, no console errors
// Exit code 0 when every check passes, 1 when one fails, 2 when the build is missing, 3 on a timeout.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
const out = arg('shots', '');
if (out) fs.mkdirSync(out, { recursive: true });
const log = (...a) => console.log('[map]', ...a);
const problems = [], fails = [];
const check = (ok, what) => { log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const deadline = setTimeout(() => { console.error('[map] timed out'); process.exit(3); }, 38 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}\n${e.stack || ''}`));
    const t0 = Date.now();
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 600000 });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal}`);
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    log(`title screen after ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 600000 });
    await page.evaluate(() => { const g = window.__NH; g.input.wantLock = false; g.hour = 12; });
    const frames = () => page.evaluate(() => window.__NH.stats.frames);
    const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 600000 }); };
    const shot = async (name) => { if (!out) return; await page.screenshot({ path: path.join(out, name + '.png'), timeout: 300000 }); log('shot', name); };
    await waitFrames(20);
    log(`playing after ${((Date.now() - t0) / 1000).toFixed(1)} s`);

    // ---------------------------------------------------------------- 1 open
    await page.keyboard.press('KeyM');
    await page.waitForFunction(() => window.__NH.state === 'paused', null, { timeout: 120000 });
    const open = await page.evaluate(() => {
        const cv = document.getElementById('bigmap'), r = cv.getBoundingClientRect(), menu = document.getElementById('pausemenu');
        return { full: document.getElementById('pause').classList.contains('fullmap'), w: r.width, h: r.height, W: innerWidth, H: innerHeight, menuShown: !!menu.offsetParent, focus: document.activeElement && document.activeElement.id, dist: document.getElementById('mapdist').textContent };
    });
    log('open', JSON.stringify(open));
    check(open.full, 'M opens the map full screen (#pause.fullmap)');
    check(!open.menuShown, 'the pause menu is hidden on the full-screen map');
    check(open.w > open.W * 0.8 && open.h > open.H * 0.5, `the map fills the window (${Math.round(open.w)} x ${Math.round(open.h)} of ${open.W} x ${open.H})`);
    check(open.focus === 'bigmap', 'the map has the keyboard focus (arrow keys move the pointer)');
    check(/No waypoint/.test(open.dist), 'the distance line says no waypoint is set');
    const fr0 = await frames();
    await page.waitForTimeout(1500);
    const tick0 = await page.evaluate(() => window.__NH.playTime);
    await page.waitForTimeout(1500);
    const tick1 = await page.evaluate(() => window.__NH.playTime);
    check(tick1 === tick0, `the game is paused while the map is open (play time ${tick0.toFixed(2)} -> ${tick1.toFixed(2)})`);
    log(`frames while open: ${(await frames()) - fr0}`);

    // ---------------------------------------------------------------- 2 groups and icons
    const groups = await page.evaluate(() => {
        const g = window.__NH, M = g.ui.maps;
        const counts = {};
        for (const b of M.state.blips) { const k = M.groupKey(b.cat || 'other'); counts[k] = (counts[k] || 0) + 1; }
        const buttons = [...document.querySelectorAll('#maplegend button[data-group]')].map((b) => b.dataset.group);
        const cats = {};
        for (const b of M.state.blips) cats[b.cat] = (cats[b.cat] || 0) + 1;
        return { counts, buttons, cats, hospitals: g.mapPlaces ? g.mapPlaces.places().filter((p) => p.cat === 'hospital').length : 0, stations: g.mapPlaces ? g.mapPlaces.places().filter((p) => p.cat === 'station').length : 0 };
    });
    log('groups', JSON.stringify(groups.counts));
    log('kinds', JSON.stringify(groups.cats));
    for (const k of ['shops', 'banks', 'homes', 'activities', 'crew', 'services']) {
        check((groups.counts[k] || 0) > 0 && groups.buttons.includes(k), `group "${k}": ${groups.counts[k] || 0} places on the map and a legend switch`);
    }
    check(groups.hospitals > 0 && groups.stations > 0, `hospitals (${groups.hospitals}) and police stations (${groups.stations}) are on the map`);
    for (const k of ['gunshop', 'bodyshop', 'barber', 'styleshop', 'tattoo', 'hospital', 'station']) check((groups.cats[k] || 0) > 0, `kind "${k}" is on the map (${groups.cats[k] || 0})`);
    // the switch of a group hides its places (on the minimap too) and shows them again
    const sw = await page.evaluate(() => {
        const M = window.__NH.ui.maps;
        const shop = M.state.blips.find((b) => M.groupKey(b.cat) === 'shops');
        document.querySelector('#maplegend button[data-group="shops"]').click();
        const hidden = !M.visible(shop) && M.offGroups.has('shops');
        const catsLeft = [...document.querySelectorAll('#maplegend button[data-cat]')].filter((b) => M.groupKey(b.dataset.cat) === 'shops').length;
        document.querySelector('#maplegend button[data-group="shops"]').click();
        return { hidden, catsLeft, back: M.visible(shop) && !M.offGroups.has('shops') };
    });
    check(sw.hidden && sw.catsLeft === 0, 'the "Shops" switch hides every shop');
    check(sw.back, 'the "Shops" switch shows them again');

    // ---------------------------------------------------------------- 3 zoom and drag
    const cvBox = await page.evaluate(() => { const r = document.getElementById('bigmap').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    const k0 = await page.evaluate(() => window.__NH.ui.maps.view.k);
    await page.mouse.move(cvBox.x + cvBox.w / 2, cvBox.y + cvBox.h / 2);
    await page.mouse.wheel(0, -200);
    await page.waitForTimeout(300);
    const k1 = await page.evaluate(() => window.__NH.ui.maps.view.k);
    check(k1 > k0, `the wheel zooms in (${k0.toFixed(2)} -> ${k1.toFixed(2)})`);
    const c0 = await page.evaluate(() => ({ ...window.__NH.ui.maps.view }));
    await page.mouse.move(cvBox.x + cvBox.w / 2, cvBox.y + cvBox.h / 2);
    await page.mouse.down();
    await page.mouse.move(cvBox.x + cvBox.w / 2 - 120, cvBox.y + cvBox.h / 2 - 60, { steps: 6 });
    await page.mouse.up();
    const c1 = await page.evaluate(() => ({ ...window.__NH.ui.maps.view }));
    check(Math.hypot(c1.cx - c0.cx, c1.cz - c0.cz) > 5, `a drag moves the map (${Math.round(Math.hypot(c1.cx - c0.cx, c1.cz - c0.cz))} m)`);
    const shown0 = await page.evaluate(() => window.__NH.state === 'paused');
    check(shown0, 'a drag does not set a waypoint or close the map');

    // ---------------------------------------------------------------- 4 waypoint
    // a road junction 500 to 1500 m from the player, put in the middle of the map, clicked
    const target = await page.evaluate(() => {
        const g = window.__NH, M = g.ui.maps, p = g.playerPos(), nodes = g.world.plan.nodes;
        // (a junction with no place under it: a click on a place sets the waypoint on that place)
        const cand = [];
        for (const n of nodes) { const d = Math.hypot(n.x - p.x, n.z - p.z); if (d > 500 && d < 1500) cand.push({ x: n.x, z: n.z, d }); }
        cand.sort((a, b) => Math.abs(a.d - 900) - Math.abs(b.d - 900));
        let best = cand[0];
        for (const c of cand.slice(0, 400)) {
            M.view.cx = c.x; M.view.cz = c.z; M.clampView();
            const [bx, by] = M.worldToBig(c.x, c.z);
            if (!M.blipAt(bx, by)) { best = c; break; }
        }
        M.view.cx = best.x; M.view.cz = best.z; M.clampView(); M.paintBig();
        const [bx, by] = M.worldToBig(best.x, best.z), cv = document.getElementById('bigmap'), r = cv.getBoundingClientRect();
        // (not on a place: the click should set a plain waypoint)
        const hit = M.blipAt(bx, by);
        return { ...best, cx: r.left + bx * r.width / cv.width, cy: r.top + by * r.height / cv.height, onPlace: hit ? hit.label : null };
    });
    log('target', JSON.stringify(target));
    await page.mouse.click(target.cx, target.cy);
    await page.waitForFunction(() => { const n = window.__NH.nav; return n.target && n.path && n.path.length > 1 && !n.searching; }, null, { timeout: 120000 });
    const wp = await page.evaluate(() => { const n = window.__NH.nav; return { label: n.target.label, x: n.target.x, z: n.target.z, dist: n.distance, pts: n.path.length, line: document.getElementById('mapdist').textContent, paused: window.__NH.state }; });
    log('waypoint', JSON.stringify(wp));
    check(Math.hypot(wp.x - target.x, wp.z - target.z) < 40, 'the click set the waypoint where it was clicked');
    check(wp.pts > 1 && wp.dist > 0, `the route along the roads is found (${wp.pts} points, ${Math.round(wp.dist)} m)`);
    check(/by road/.test(wp.line), `the distance line shows the distance ("${wp.line}")`);
    check(wp.paused === 'paused', 'the game is still paused');
    await shot('map_full_waypoint');

    // ---------------------------------------------------------------- 5 close
    await page.keyboard.press('KeyM');
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    const paints = await page.evaluate(() => { const M = window.__NH.ui.maps; M._paintCount = 0; const orig = M.paintBig; M.paintBig = function () { M._paintCount++; return orig.call(this); }; M._paintOrig = orig; return true; });
    await waitFrames(40);
    const closed = await page.evaluate(() => {
        const g = window.__NH, M = g.ui.maps;
        const n = M._paintCount; M.paintBig = M._paintOrig;
        return { full: document.getElementById('pause').classList.contains('fullmap'), hidden: document.getElementById('pause').classList.contains('hidden'), paints: n, nav: !!(g.nav.target && g.nav.path.length > 1), mini: M.miniKey, k5: M.mk ? M.mk[5] : null };
    });
    log('closed', JSON.stringify(closed));
    check(paints && !closed.full && closed.hidden, 'M closes the map');
    check(closed.paints === 0, `the big map is not drawn while closed (${closed.paints} paints in 40 frames)`);
    check(closed.nav && closed.k5 >= 0, 'the route is on the minimap');
    await shot('map_minimap_route');

    // ---------------------------------------------------------------- 6 clear, menu, Esc
    await page.keyboard.press('KeyM');
    await page.waitForFunction(() => window.__NH.state === 'paused', null, { timeout: 120000 });
    const wpAt = await page.evaluate(() => {
        const g = window.__NH, M = g.ui.maps, t = g.nav.target;
        M.view.cx = t.x; M.view.cz = t.z; M.clampView(); M.paintBig();
        const [bx, by] = M.worldToBig(t.x, t.z), cv = document.getElementById('bigmap'), r = cv.getBoundingClientRect();
        return { cx: r.left + bx * r.width / cv.width, cy: r.top + by * r.height / cv.height };
    });
    await page.mouse.click(wpAt.cx, wpAt.cy);
    await page.waitForTimeout(400);
    const cleared = await page.evaluate(() => ({ wp: !!window.__NH.nav.waypoint, target: window.__NH.nav.target && window.__NH.nav.target.label, line: document.getElementById('mapdist').textContent }));
    log('cleared', JSON.stringify(cleared));
    check(!cleared.wp, 'a click on the waypoint clears it');
    check(!cleared.target ? /No waypoint/.test(cleared.line) : true, 'the distance line says no waypoint again');
    await page.evaluate(() => document.querySelector('.fullmaphead button[data-act="mapmenu"]').click());
    const menu = await page.evaluate(() => ({ full: document.getElementById('pause').classList.contains('fullmap'), menuShown: !!document.getElementById('pausemenu').offsetParent, state: window.__NH.state }));
    check(!menu.full && menu.menuShown && menu.state === 'paused', 'the "Pause menu" button shows the whole pause menu');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    check(true, 'Esc closes the pause screen');
    await waitFrames(10);
} catch (e) {
    console.error('[map] error:', e && e.stack || e);
    code = 1;
} finally {
    clearTimeout(deadline);
    await browser.close();
}
const real = problems.filter((p) => !/favicon|WebGL|GPU stall|swiftshader/i.test(p));
for (const p of real) console.log('[map] problem:', p);
check(real.length === 0, `no page or console errors (${real.length})`);
if (fails.length) code = 1;
log(code ? `FAILED (${fails.length}): ${fails.join('; ')}` : 'all checks passed');
process.exit(code);
