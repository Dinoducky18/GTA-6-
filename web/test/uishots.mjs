// Pictures of every screen of the interface and of the HUD in play, for looking at.
//
//   node web/test/uishots.mjs [width] [height] [--only name,name] [--out dir] [--flat]
//
// --flat hides the 3D picture (the interface over a plain ground): where the picture is
// drawn in software a 1920 x 1080 frame takes most of a minute, and the layout can be
// judged without it.
//
// Opens the lite build (or NH_HTML) from file://, and saves title, settings (every tab),
// controls, saved games, the HUD driving by day and at night, on foot with a gun, a
// route, the pause menu with the map, the gun shop and the garage to
// web/test/shots/wip_ui/<width>x<height>/ (not kept in git). It fails on a page error.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def; };
const nums = args.filter((a) => /^\d+$/.test(a)).map(Number);
const W = nums[0] || 1280, H = nums[1] || 720;
const scale = Number(opt('dpr', '1'));
const only = opt('only', '') ? opt('only', '').split(',') : null;
const flat = args.includes('--flat');
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
const out = path.resolve(opt('out', path.join(here, 'shots', 'wip_ui', `${W}x${H}${scale !== 1 ? `@${scale}` : ''}${flat ? '_flat' : ''}`)));
fs.mkdirSync(out, { recursive: true });
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
const deadline = setTimeout(() => { console.error('[uishots] timed out'); process.exit(3); }, 9 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let code = 0;
const log = (...a) => console.log('[uishots]', ...a);
try {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: scale });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => { console.error('[uishots] page error:', e.message); code = 1; });
    page.on('console', (m) => { if (m.type() === 'error') { console.error('[uishots] console error:', m.text()); code = 1; } });
    await page.goto(pathToFileURL(html).href);
    if (flat) await page.addStyleTag({ content: '#view{visibility:hidden} #app{background:linear-gradient(160deg,#6a7a8c,#3d4654 55%,#20242e)}' });
    const want = (n) => !only || only.includes(n);
    // Between pictures the 3D scene is not drawn (game.noDraw), so the game's own code
    // runs at full speed; for a picture it is drawn again for two frames.
    const shot = async (name) => {
        if (!want(name)) return;
        if (!flat) await page.evaluate(async () => { const g = window.__NH; if (!g) return; g.noDraw = false; g.pauseDraw = 3; const f0 = g.stats.frames; await new Promise((r) => { const t = () => (g.stats.frames >= f0 + 2 ? r() : setTimeout(t, 30)); t(); }); });
        await page.screenshot({ path: path.join(out, `${name}.png`), timeout: 120000 });
        await page.evaluate(() => { if (window.__NH) window.__NH.noDraw = true; });
        log(`${name}.png`);
    };
    await page.waitForFunction(() => window.__NH_started, null, { timeout: 400000 });
    await page.waitForFunction(() => !window.__NH.tuner || !window.__NH.tuner.bench, null, { timeout: 180000 }).catch(() => {});
    const frames = () => page.evaluate(() => window.__NH.stats.frames);
    const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 300000 }); };
    const dom = (sel) => page.evaluate((s) => { const el = document.querySelector(s); if (!el) throw new Error(`no element ${s}`); el.click(); }, sel);
    await page.evaluate(() => { const g = window.__NH; Object.assign(g.settings, { quality: 'low', resScale: 0.6, shadows: false, autoRes: false, weather: 'clear', uiAnim: true, effects: 'full' }); g.ui.changed('all'); g.ui.buildSettings(); if (g.tuner) g.tuner.tick = () => {}; g.noDraw = true; });
    // the loading screen, as it is half way
    if (want('loading')) { await page.evaluate(() => { const u = window.__NH.ui; u.show('loading'); u.progress(0.62, 'Building the streets'); }); await page.waitForTimeout(900); await shot('loading'); await page.evaluate(() => window.__NH.ui.show('title')); }
    await page.waitForTimeout(1200);
    await waitFrames(2);
    await shot('title');
    await dom('#titlemenu button[data-act="settings"]');
    for (const t of ['Picture', 'Game', 'Sound', 'Controls', 'Interface']) { await page.evaluate((t) => window.__NH.ui.settingsTab(t), t); await page.waitForTimeout(400); await shot(`settings_${t.toLowerCase()}`); }
    await dom('#settings button[data-act="back"]');
    await dom('#titlemenu button[data-act="controls"]');
    await page.waitForTimeout(500);
    await shot('controls');
    await dom('#controls button[data-act="back"]');
    // play
    await dom('#btn-play');
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 60000 });
    // (no mouse capture: headless Chromium grants it and then cannot take a picture)
    await page.evaluate(() => { const g = window.__NH; g.hour = 15; g.money = 12500; g.input.wantLock = false; });
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(2500);
    await shot('hud_drive_day');
    // a waypoint: a route, directions, the compass tick, a notification
    await page.evaluate(() => { const g = window.__NH, p = g.playerPos(); g.nav.setWaypoint(p.x + 420, p.z - 380, 'Waypoint'); g.money += 350; g.police.wanted = 2; g.ui.subtitle('Take the next left, then straight on to the pier.', 30, 'Marta'); g.ui.toast('Mission updated: *meet Marta*', { kind: 'mission' }); g.save(); });
    await page.waitForTimeout(1500);
    await shot('hud_drive_route');
    await page.keyboard.up('KeyW');
    await page.evaluate(() => { const g = window.__NH; g.hour = 22.5; g.police.wanted = 0; g.ui.subtitle(''); });
    await page.waitForTimeout(3500);
    await shot('hud_drive_night');
    // the pause menu and its map
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__NH.state === 'paused', null, { timeout: 60000 });
    await page.waitForTimeout(600); await waitFrames(2);
    await shot('pause_map');
    await dom('#pausemenu button[data-act="save"]');
    await dom('#pausemenu button[data-act="saves"]');
    await page.evaluate(() => { window.__NH.save('slot2', true); window.__NH.saves.render(); });
    await page.waitForTimeout(500);
    await shot('saves');
    await dom('#saves button[data-act="back"]');
    await page.evaluate(() => { const m = window.__NH.ui.maps; m.zoomAt(2.6); });
    await page.waitForTimeout(300);
    await shot('pause_map_zoom');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 60000 });
    // on foot with a rifle, by day
    await page.evaluate(() => {
        const g = window.__NH; g.hour = 11; g.nav.clear();
        const v = g.vehicle; v.vel.set(0, 0, 0); g.exitVehicle(true); g.player.knock = 0;
        const L = g.loadouts[g.who]; L.give('ak47'); L.give('r870'); g.weapons.equip('ak47', true); g.weapons.armour = 60; g.weapons.health = 82;
    });
    await page.mouse.move(W / 2, H / 2);
    await page.mouse.down({ button: 'right' }); await page.waitForTimeout(500); await page.mouse.up({ button: 'right' });
    await page.evaluate(() => { const w = window.__NH.weapons; w.raiseHold = 60; w.bloom = 1.2; });
    await page.waitForTimeout(3000);
    await shot('hud_foot_day');
    await page.evaluate(() => { const g = window.__NH, w = g.weapons; w.hitMark = 5; w.hitLen = 5; w.hitKind = 'kill'; w.health = 22; w.damagePlayer(4, g.player.pos.x + 20, g.player.pos.z + 5); w.damagePlayer(4, g.player.pos.x - 10, g.player.pos.z - 20); g.ui.hint('E: Harbor Arms (guns, ammunition, gunsmith, shooting range)'); });
    await page.waitForTimeout(400);
    await shot('hud_foot_hurt');
    await page.evaluate(() => { const g = window.__NH, w = g.weapons; w.hitMark = 0; w.health = 100; g.hour = 23; w.equip('r870', true); w.raiseHold = 60; });
    await page.waitForTimeout(1500);
    await shot('hud_foot_night');
    // the weapon wheel
    await page.keyboard.down('Tab'); await page.waitForTimeout(600); await shot('wheel'); await page.keyboard.up('Tab'); await waitFrames(2);
    // the gun shop
    await page.evaluate(() => { const g = window.__NH; g.hour = 12; g.gunshop.open(g.gunshop.markers[0]); });
    await page.waitForTimeout(500); await waitFrames(3);
    await shot('gunshop');
    await page.evaluate(() => window.__NH.gunshop.close());
    // the garage
    await page.evaluate(() => { const g = window.__NH; g.enterVehicle(g.ownCar, true); const m = g.activities.markers.find((x) => x.type === 'garage'); g.garage.open(m); });
    await page.waitForTimeout(500); await waitFrames(3);
    await shot('garage');
    await page.evaluate(() => window.__NH.garage.close());
    // the error screen
    if (want('fatal')) { await page.evaluate(() => window.__NH_fatal('SBS - Sandbox Simulator stopped', 'Something went wrong in the game. Reload the page to continue from your last save.', 'Error: an example\n    at example (game.js:1:1)')); await page.waitForTimeout(200); await shot('fatal'); }
} catch (e) { console.error('[uishots] failed:', e.message); code = 1; } finally { await browser.close(); clearTimeout(deadline); }
process.exit(code);
