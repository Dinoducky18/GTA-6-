// The interface's checks alone, in a few minutes: the name, the menus, waypoints and
// directions, shooting feedback, the save slots, and a save found again under the new
// storage keys after a reload. They are the same checks the smoke test runs
// (ui_checks.mjs), on the lite build, with the 3D scene not drawn (game.noDraw), so the
// game's own code runs at full speed even where the picture is drawn in software.
//
//   node web/test/uicheck.mjs           (after node web/build.mjs --lite)
//   NH_HTML=web/dist/SBS-SandboxSimulator.html node web/test/uicheck.mjs
//
// It fails on a page error, a console error, a network request, and on any check. It
// touches no storage in a start-up script (see "Saved progress and reloads").

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkName, checkWaypoints, checkShooting, checkSaves } from './ui_checks.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
const problems = [];
const log = (...a) => console.log('[uicheck]', ...a);
const check = (ok, what) => { if (!ok) problems.push(what); };
const T = { log, check };
const deadline = setTimeout(() => { console.error('[uicheck] timed out'); process.exit(3); }, 8 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('request', (r) => { if (!/^(file|data|blob):/i.test(r.url())) problems.push(`network request: ${r.url()}`); });
    const t0 = Date.now();
    const started = async () => {
        await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 240000 });
        const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
        if (fatal) throw new Error(`start-up error screen: ${fatal}`);
        // nothing is drawn from here on; the measuring of the device is left to the smoke test
        await page.evaluate(() => { const g = window.__NH; g.noDraw = true; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    };
    const frames = () => page.evaluate(() => window.__NH.stats.frames);
    const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 120000 }); };
    const dom = (sel) => page.evaluate((s) => { const el = document.querySelector(s); if (!el) throw new Error(`no element ${s}`); el.click(); }, sel);
    await page.goto(pathToFileURL(html).href);
    await started();
    log(`title screen after ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    await checkName(page, T);

    // the settings: tabs, one section at a time; the animation switch
    await dom('#titlemenu button[data-act="settings"]');
    const st = await page.evaluate(() => {
        const g = window.__NH, u = g.ui, out = {};
        out.tabs = Array.from(document.querySelectorAll('#settingstabs button')).map((b) => b.textContent);
        u.settingsTab('Game');
        const rows = Array.from(document.querySelectorAll('#settingsform label')).filter((l) => l.offsetParent !== null).map((l) => l.textContent);
        out.game = rows;
        g.settings.uiAnim = false; u.changed('uiAnim'); out.noanim = document.documentElement.classList.contains('noanim');
        g.settings.uiAnim = 'auto'; u.changed('uiAnim'); out.auto = !document.documentElement.classList.contains('noanim');
        // left and right change a slider that has the focus
        u.settingsTab('Sound');
        const vol = Array.from(document.querySelectorAll('#settingsform label')).find((l) => l.textContent === 'Sound volume').nextElementSibling.querySelector('input');
        vol.focus(); const v0 = g.settings.volume;
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft', bubbles: true }));
        out.slider = [v0, g.settings.volume];
        g.settings.volume = v0;
        return out;
    });
    log(`settings: ${JSON.stringify(st)}`);
    check(st.tabs.slice(0, 5).join() === 'Picture,Game,Sound,Controls,Interface' && (st.tabs.length === 5 || st.tabs[5] === 'Weather') && st.game.includes('Autosave') && !st.game.includes('Picture quality'), `the settings' tabs are wrong (${JSON.stringify(st.tabs)}, ${JSON.stringify(st.game)})`);
    check(st.noanim && st.auto && st.slider[1] < st.slider[0], `the animation switch or the arrow keys on a slider do not work (${JSON.stringify(st)})`);
    await dom('#settings button[data-act="back"]');

    // play, with fixed settings and without the mouse capture
    await dom('#btn-play');
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 60000 });
    await page.evaluate(() => {
        const g = window.__NH;
        Object.assign(g.settings, { quality: 'low', resScale: 0.6, shadows: false, autoRes: false, weather: 'clear', traffic: 1, people: 1, effects: 'full' });
        g.ui.changed('all'); g.ui.buildSettings();
        g.input.wantLock = false; g.hour = 12;
    });
    await waitFrames(20);
    await checkWaypoints(page, T);

    // the HUD: what it shows and that it moves with the game
    const hud = await page.evaluate(async () => {
        const g = window.__NH, out = {};
        const frames = (n) => new Promise((r) => { const f0 = g.stats.frames; const t = () => (g.stats.frames >= f0 + n ? r() : setTimeout(t, 20)); t(); });
        const q = (s) => document.querySelector(s);
        g.money += 250; g.ui.toast('Mission updated: *meet Marta*', { kind: 'mission' }); g.ui.subtitle('We go at dawn.', 5, 'Marta');
        g.police.wanted = 2;
        // (read as soon as they are there: a notification lasts three seconds of the game, and on a loaded machine thirty frames are six)
        for (let i = 0; i < 30; i++) { await frames(1); if (i >= 2 && document.querySelectorAll('#stars .on').length === 2 && document.querySelectorAll('#toasts .toast').length >= 3) break; }
        out.money = q('#money').textContent; out.toasts = Array.from(document.querySelectorAll('#toasts .toast')).map((t) => t.textContent);
        out.stars = document.querySelectorAll('#stars .on').length; out.subs = q('#subs').textContent; out.district = q('#district').textContent; out.heading = q('#heading').textContent;
        out.strip = q('#compassstrip').style.transform; out.hudMs = g.stats.hud;
        const h0 = g.heading; g.debugCam = { x: g.camera.position.x, y: g.camera.position.y, z: g.camera.position.z, yaw: 1.2, pitch: 0 };
        await frames(3);
        out.strip2 = q('#compassstrip').style.transform; g.debugCam = null; void h0;
        g.police.wanted = 0;
        for (let i = 0; i < 30; i++) { await frames(1); if (i >= 2 && document.querySelectorAll('#stars .on').length === 0 && Array.from(document.querySelectorAll('#toasts .toast')).some((t) => /lost you/.test(t.textContent))) break; }
        out.stars0 = document.querySelectorAll('#stars .on').length; out.lost = Array.from(document.querySelectorAll('#toasts .toast')).some((t) => /lost you/.test(t.textContent));
        return out;
    });
    log(`HUD: ${JSON.stringify(hud)}`);
    check(/^\$[\d,]+$/.test(hud.money) && hud.toasts.some((t) => /\+\$250/.test(t)) && hud.toasts.some((t) => /meet Marta/.test(t)) && hud.toasts.some((t) => /Wanted/.test(t)), `money or notifications are missing (${JSON.stringify(hud)})`);
    check(hud.stars === 2 && hud.stars0 === 0 && hud.lost && /Marta/.test(hud.subs) && hud.district.length > 3 && /^[NESW]{1,2}$/.test(hud.heading) && hud.strip !== hud.strip2, `stars, subtitles, the area or the compass are wrong (${JSON.stringify(hud)})`);

    // on foot with a pistol
    await page.evaluate(() => { const g = window.__NH, v = g.vehicle; v.vel.set(0, 0, 0); g.exitVehicle(true); g.player.knock = 0; g.player.vel.set(0, 0, 0); g.weapons.equip('glock17', true); });
    await waitFrames(30);
    await checkShooting(page, T);
    await checkSaves(page, T);

    // a save and the settings put under the keys an earlier version (Neon Harbor) used,
    // the new keys removed: after a reload the game finds them again
    await page.evaluate(() => { window.__NH.money = 12345; });
    await page.evaluate(() => window.__NH.pause());
    await dom('#pausemenu button[data-act="save"]');
    const note = await page.evaluate(() => document.getElementById('pausenote').textContent);
    check(/saved/i.test(note), `Save game shows no result in the pause menu ("${note}")`);
    const perf = await page.evaluate(() => { const b = document.querySelector('#pausemenu button[data-act="perf"]'); return { button: !!b, box: !!document.getElementById('perfreport') }; });
    check(perf.button && perf.box, 'the pause menu lost its performance report');
    const old = await page.evaluate(() => {
        const g = window.__NH;
        g.state = 'stopped'; g.stopped = true;
        const save = localStorage.getItem('sbs.save.v1'), settings = localStorage.getItem('sbs.settings.v1');
        for (const k of Object.keys(localStorage)) if (k.startsWith('sbs.')) localStorage.removeItem(k);
        localStorage.setItem('neonharbor.save.v1', save); localStorage.setItem('neonharbor.settings.v1', settings);
        return { save: (save || '').length, left: Object.keys(localStorage).filter((k) => k.startsWith('sbs.')).length };
    });
    await page.reload({ timeout: 240000 });
    await started();
    await page.waitForFunction(() => window.__NH.state === 'title', null, { timeout: 60000 });
    const mig = await page.evaluate(() => ({ cont: !document.getElementById('btn-continue').classList.contains('hidden'), load: !document.getElementById('btn-load').classList.contains('hidden'), save: (localStorage.getItem('sbs.save.v1') || '').length, mark: localStorage.getItem('sbs.migrated'), quality: window.__NH.settings.quality }));
    log(`old keys: ${JSON.stringify(old)} -> ${JSON.stringify(mig)}`);
    check(old.save > 100 && old.left === 0 && mig.cont && mig.load && mig.save === old.save && mig.mark === '1' && mig.quality === 'low', `a save under the old keys was not found again (${JSON.stringify(old)} -> ${JSON.stringify(mig)})`);
    await dom('#btn-continue');
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 60000 });
    const money = await page.evaluate(() => window.__NH.money);
    check(money === 12345, `the migrated save does not continue with its money (${money})`);
} catch (e) {
    problems.push(`check failed to run: ${e.message}`);
} finally {
    await browser.close();
    clearTimeout(deadline);
}
if (problems.length) { console.error('[uicheck] FAILED'); for (const p of problems) console.error('  - ' + p); process.exit(1); }
log('passed');
process.exit(0);
