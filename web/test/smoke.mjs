// Smoke test for the one-file browser edition.
//
//   node web/test/smoke.mjs                       (after node web/build.mjs; Chromium)
//   xvfb-run -a node web/test/smoke.mjs firefox   (Firefox needs a display for WebGL)
//
// Opens web/dist/SBS-SandboxSimulator.html from file:// in a browser, clicks Play, drives, changes
// camera, gets out and back in, opens the map, draws a gun, opens the weapon wheel, fires,
// reloads, visits the gun shop and the range, and saves screenshots (title, driving by
// day, bonnet camera, eyes camera, at night, in rain, the map, the controls screen, and at
// 1366x768 aiming, the weapon wheel, a firefight, the gunsmith page) to
// web/test/shots/ (web/test/shots/firefox/ for Firefox). It fails on any console error,
// any page error, any network request that is not file:, data: or blob:, the start-up
// error screen, and on these checks:
//   - every indexed mesh in the scene has all its indices below its vertex count
//   - rain changes the picture (a render with the rain mesh against one without)
//   - every race starts facing its first gate, and there are six races
//   - police: being rammed by a patrol car is no crime; ramming one is one star, and a
//     shunt that lasts many physics steps is still one star
//   - changing the quality during play changes the numbers that can change at once
//   - the eyes camera does not draw the player's own figure; the pause menu hides the
//     HUD; M closes the map; Save game shows its result in the pause menu
//   - guns: the catalogue holds fifty guns and each builds with every part it takes; the
//     player starts with the pistol; right mouse aims, left mouse fires, R reloads;
//     nothing fires with the map open or in the shop; Tab opens the weapon wheel (the
//     world slows), the mouse or the right stick picks a class, scrolling steps through
//     its guns, letting go equips; number keys and V; bullets dent cars, crack glass,
//     burst tyres, wound and kill people (blood only with Blood: On), bring stars;
//     people run from gunfire; at three stars the police get out and shoot back, the
//     player is hurt and wakes at the hospital a tenth poorer; Harbor Arms is on the
//     map, sells a gun and seven parts that change its mesh and numbers; the range
//     scores a hit and pays; all of it comes back from the save; old saves load
//   - automatic resolution resizes at the top of a frame; losing the mouse capture
//     pauses; a simulated gamepad is read; a lost graphics context stops the game with
//     a message and no errors
//   - automatic settings: the table of renderer strings (device.test.mjs); the first
//     start detects the device, measures frames and chooses Low on this software
//     renderer, says so on the title screen and saves it; "Detect my device" in the
//     settings works; a setting changed by hand is left alone and survives a reload;
//     low frame rates step the quality down once in ten seconds and never up; a device
//     with only a touch screen is told what it needs
//   - crimes and characters (lib/crime_checks.mjs): each crime can be committed and has
//     its consequence: assault and murder with witnesses who phone and can be stopped,
//     bodies that are found; arson (petrol, lighter, petrol bomb; cars explode, grass,
//     trees and walls burn); armed robbery of a shop and a bank; burglary and the fence;
//     mugging and pickpocketing; vandalism and graffiti; breaking into and hot-wiring a
//     parked car, the chop shop, hit and run; the description the police work from, road
//     blocks with spikes, the helicopter, arrest; the record screen and the shops; the
//     four characters, the wheel, refusals, the flight, the others' routine, meeting
//     one, saving and loading, old saves
//   - sound: the engine runs in its AudioWorklet in the live context, and the sound
//     test opens from the settings
//   - the name: the document and the title screen say SBS - Sandbox Simulator and no
//     screen says the old name; settings and a save stored under the old keys
//     (neonharbor.*) are found again after a reload under the new ones (sbs.*)
//   - waypoints: game.nav has setWaypoint, clear, routeTo and onArrive; a click on the
//     big map sets a waypoint, a route with a distance and a direction follows, a second
//     click clears it; arriving clears it and calls back
//   - saves: three slots and the autosave; save, export, delete (asked first), import,
//     load; a failing store is said in the menu and in play; an autosave waits for a
//     safe moment; Autosave: Off saves nothing by itself
//   - shooting feedback: the crosshair's gap grows when firing and closes again, it
//     tints over a vehicle, a hit marker shows on a hit; metal throws sparks and
//     lights the surface, concrete or brick gives dust and a different mark; a shot
//     from one side marks that side of the screen
//   - weather and disasters (lib/weather_checks.mjs, also run alone by weather.mjs): the
//     simulated weather changes over time and between places; the forecast and the
//     weather radio are there; rain wets the road and lowers the tyres' grip and the
//     road dries again; snow settles and melts; tornado, hurricane, earthquake, flood,
//     wildfire and blizzard each start with a warning, harm a parked car or street
//     furniture, end, and leave nothing behind
//   - buildings (lib/buildings_checks.mjs, also run on its own by buildings.mjs): a
//     building opens when the player comes near and he walks in through its door; the
//     stairs lead to the next floor and the lift to the top; a switch, a seat, a fridge;
//     a locked door is picked, kicked in and broken, and a smashed shop window is a way
//     in; only the rooms that can be seen are drawn; ten buildings visited leave nothing
//     in memory; three kinds of car dealer are on the map, a car on the showroom floor
//     shows its numbers and is bought, kept in the save and sold back; Harbor Arms is
//     a shop to walk round whose racks open the guns' pages; a window is shot out; a
//     car goes through a shop front; charges bring a building down to a ruin that
//     stays one; fire; tills and safes
// Software rendering is slow: the test runs at the "low" quality in a small window and
// judges progress by frames, not by time.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { runDeviceTests } from './device.test.mjs';
import { runWeatherTests } from './weather.test.mjs';
import { weatherChecks } from './lib/weather_checks.mjs';
import { crimeChecks } from './lib/crime_checks.mjs';
import { checkName, checkWaypoints, checkShooting, checkSaves } from './ui_checks.mjs';
import { buildingChecks } from './lib/buildings_checks.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');

const which = (process.argv[2] || process.env.NH_BROWSER || 'chromium').toLowerCase();
if (!['chromium', 'firefox'].includes(which)) { console.error(`unknown browser ${which} (chromium or firefox)`); process.exit(2); }
const here = path.dirname(fileURLToPath(import.meta.url));
// NH_HTML=web/dist/SBS-SandboxSimulator-lite.html tests another build (the lite one has no embedded assets)
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator.html');
const shots = process.env.NH_SHOTS ? path.resolve(process.env.NH_SHOTS) : which === 'chromium' ? path.join(here, 'shots') : path.join(here, 'shots', which);
fs.mkdirSync(shots, { recursive: true });
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs first`); process.exit(2); }

const problems = [];
const log = (...a) => console.log(`[smoke ${which}]`, ...a);
// (NH_DEADLINE_MIN: more time on a machine that is busy with other things)
const deadline = setTimeout(() => { console.error('[smoke] timed out'); process.exit(3); }, (+process.env.NH_DEADLINE_MIN || 55) * 60 * 1000);
{
    // the device classifier's table of renderer strings (no browser needed)
    const d = runDeviceTests();
    for (const f of d.fails) problems.push('device classifier: ' + f);
    log(`device classifier: ${d.count} renderer strings, ${d.fails.length} failures`);
    // the weather simulation over many game days (no browser needed either)
    const w = runWeatherTests();
    for (const f of w.fails) problems.push('weather simulation: ' + f);
    log(`weather simulation: ${w.fails.length} failures`);
}

const launch = which === 'chromium'
    ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] }
    // Firefox only offers WebGL in a headed window here (xvfb-run gives it one)
    : { headless: !process.env.DISPLAY, firefoxUserPrefs: { 'webgl.force-enabled': true, 'media.autoplay.default': 0 }, env: { ...process.env, LIBGL_ALWAYS_SOFTWARE: '1' } };
const browser = await playwright[which].launch(launch);
let exitCode = 0;
const check = (ok, what) => { if (!ok) problems.push(what); };
const T = { log, check };       // what the shared checks of ui_checks.mjs report through
try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    // (A new browser context starts with nothing stored, so this is a true first start
    // and the game detects the device itself. The test must not touch localStorage or
    // sessionStorage in a start-up script: in Chromium a file:// page that touches
    // storage in the first moments after a reload is now and then shown an empty store
    // (the data is back on the next reload), and whichever kind is touched first is the
    // one affected. That, and not the game, was what made "Continue" go missing here.)
    page.on('console', (m) => {
        if (m.type() === 'error') problems.push(`console error: ${m.text()}`);
    });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('request', (r) => {
        const u = r.url();
        if (!/^(file|data|blob):/i.test(u)) problems.push(`network request: ${u}`);
    });
    const t0 = Date.now();
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 240000 });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal}`);
    log(`title screen after ${((Date.now() - t0) / 1000).toFixed(1)} s (renderer: ${await page.evaluate(() => window.__NH_glRenderer)})`);

    const frames = () => page.evaluate(() => window.__NH.stats.frames);
    const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 180000 }); };
    const shot = async (name) => { await page.screenshot({ path: path.join(shots, `${name}.png`), timeout: 180000 }); log(`shot ${name}.png`); };
    const press = async (key, n = 2) => { await page.keyboard.press(key); await waitFrames(n); };

    // ---------------------------------------------------------------- geometry
    const geo = await page.evaluate(() => {
        let meshes = 0; const bad = [];
        window.__NH.scene.traverse((o) => {
            const g = o.geometry;
            if (!g || !g.index || !g.attributes.position) return;
            meshes++;
            const idx = g.index.array, n = g.attributes.position.count;
            let mx = 0;
            for (let i = 0; i < idx.length; i++) if (idx[i] > mx) mx = idx[i];
            if (mx >= n && bad.length < 5) bad.push(`${o.name || o.type}: index ${mx} with ${n} vertices`);
        });
        return { meshes, bad };
    });
    log(`indexed meshes checked: ${geo.meshes}`);
    for (const b of geo.bad) problems.push(`out-of-range index: ${b}`);

    // ---------------------------------------------------------------- automatic settings
    // first start: the title screen says it is tuning, then what it found and chose
    const tuningShown = await page.evaluate(() => window.__NH.tuner.said[0] || '');
    await page.waitForFunction(() => { const d = window.__NH.settings.device; return d && d.ms > 0 && !window.__NH.tuner.bench && /^Detected/.test(document.getElementById('titlenote').textContent); }, null, { timeout: 120000 })
        .catch(() => problems.push('first start: the device was not detected and measured'));
    const det = await page.evaluate(() => {
        const g = window.__NH, s = g.settings;
        let saved = null;
        try { saved = JSON.parse(localStorage.getItem('sbs.settings.v1')); } catch (e) { saved = null; }
        return { device: s.device, quality: s.quality, resScale: s.resScale, shadows: s.shadows, autoRes: s.autoRes, manual: s.manual, note: document.getElementById('titlenote').textContent,
            saved: !!(saved && saved.device && saved.quality === s.quality), touch: !!document.getElementById('touchnote'), built: g.builtQuality.name, restart: g.needsRestart() };
    });
    log(`first start: "${tuningShown}" then: ${det.note}`);
    check(/Tuning the game for your device/.test(tuningShown), `first start: no "Tuning the game for your device..." line ("${tuningShown}")`);
    check(det.device && det.device.kind === 'software' && det.device.tier === 0 && det.device.ms > 0, `first start: this software renderer was not classified as software (${JSON.stringify(det.device)})`);
    check((det.quality === 'low' || det.quality === 'verylow') && det.shadows === false && det.autoRes === true && (det.built === 'low' || det.built === 'verylow') && !det.restart, `first start did not choose Low or Very low (${JSON.stringify({ q: det.quality, sh: det.shadows, ar: det.autoRes, built: det.built })})`);
    check(/^Detected: .*software renderer.*Chosen: (Very low|Low), \d+ % resolution, shadows off/.test(det.note), `first start: the title screen does not say what was detected and chosen ("${det.note}")`);
    check(det.saved, 'first start: the chosen settings were not saved');
    check(Object.keys(det.manual || {}).length === 0, `first start: settings marked as changed by hand (${JSON.stringify(det.manual)})`);
    check(!det.touch, 'the touch-screen note shows on a desktop');

    await waitFrames(3);
    await shot('title');
    await checkName(page, T);

    // "Detect my device" in the settings: measures again and says what it found; a
    // setting changed by hand afterwards is marked and left alone
    await page.click('#titlemenu button[data-act="settings"]', { force: true, timeout: 60000 });
    const before = await page.evaluate(() => {
        const g = window.__NH;
        g.settings.shadows = true; g.settings.manual.shadows = true;          // as if changed by hand before
        return { text: document.getElementById('devicetext').textContent, sound: !!document.getElementById('btn-soundtest') };
    });
    check(/^Detected: /.test(before.text), `Settings do not show what was detected ("${before.text}")`);
    check(before.sound, 'Settings have no sound test button');
    await page.click('#btn-detect', { force: true, timeout: 60000 });
    const during = await page.evaluate(() => document.getElementById('devicetext').textContent);
    await page.waitForFunction(() => !window.__NH.tuner.bench && /^Detected/.test(document.getElementById('devicetext').textContent), null, { timeout: 120000 })
        .catch(() => problems.push('"Detect my device" did not finish'));
    const after = await page.evaluate(() => {
        const g = window.__NH, s = g.settings, out = { shadows: s.shadows, manual: { ...s.manual }, quality: s.quality, ms: s.device.ms, text: document.getElementById('devicetext').textContent };
        // now change the draw distance by hand, the way the slider does
        const labels = Array.from(document.querySelectorAll('#settingsform label'));
        const el = labels.find((l) => l.textContent === 'Draw distance').nextElementSibling.querySelector('input');
        el.value = '900'; el.dispatchEvent(new Event('input', { bubbles: true }));
        out.hand = { drawDistance: s.drawDistance, manual: { ...s.manual } };
        // an automatic choice (as after measuring on another graphics chip) must leave it alone
        g.tuner.choose(s.device.ms);
        out.kept = s.drawDistance;
        out.summary = g.tuner.summary();
        return out;
    });
    log(`Detect my device: "${during}" then ${after.text}`);
    await page.evaluate(() => { document.querySelector('#settings .panelbox').scrollTop = 0; });
    await shot('settings_device');
    // the sound test opens from the settings (its Sound tab) and closes again
    const tabs = await page.evaluate(() => { const u = window.__NH.ui; const t = Array.from(document.querySelectorAll('#settingstabs button')).map((b) => b.textContent); u.settingsTab('Sound'); return { t, hidden: document.getElementById('btn-detect').offsetParent === null, sound: document.getElementById('btn-soundtest').offsetParent !== null }; });
    check(tabs.t.length >= 4 && tabs.hidden && tabs.sound, `the settings' tabs do not show one section at a time (${JSON.stringify(tabs)})`);
    await page.click('#btn-soundtest', { force: true, timeout: 60000 });
    const st = await page.evaluate(() => ({ open: !document.getElementById('soundtest').classList.contains('hidden'), buttons: document.querySelectorAll('#soundtest button').length, audio: window.__NH.audio.ok }));
    check(st.open && st.buttons >= 20 && st.audio, `the sound test did not open from the settings (${JSON.stringify(st)})`);
    await shot('soundtest');
    await page.click('#soundtest .menu button', { force: true, timeout: 60000 });
    const stClosed = await page.evaluate(() => ({ hidden: document.getElementById('soundtest').classList.contains('hidden'), settings: !document.getElementById('settings').classList.contains('hidden'), testing: !!window.__NH.audio.testing, muted: window.__NH.audio.muted }));
    check(stClosed.hidden && stClosed.settings && !stClosed.testing && stClosed.muted, `the sound test did not close back to the settings (${JSON.stringify(stClosed)})`);
    check(/Tuning the game for your device/.test(during), `"Detect my device" shows no tuning line ("${during}")`);
    check(after.shadows === false && Object.keys(after.manual).length === 0 && (after.quality === 'low' || after.quality === 'verylow') && after.ms > 0, `"Detect my device" did not reset the hand-made changes and choose again (${JSON.stringify(after)})`);
    check(after.hand.drawDistance === 900 && after.hand.manual.drawDistance === true, `a change by hand is not marked (${JSON.stringify(after.hand)})`);
    check(after.kept === 900 && /left alone: draw distance/.test(after.summary), `an automatic choice overrode a setting changed by hand (draw distance ${after.kept}; "${after.summary}")`);
    await page.click('#settings button[data-act="back"]', { force: true, timeout: 60000 });
    // the rest of the test runs with fixed settings, set as if by hand
    await page.evaluate(() => {
        const g = window.__NH;
        Object.assign(g.settings, { quality: 'low', resScale: 0.6, shadows: false, autoRes: false, weather: 'clear', traffic: 1, people: 1, effects: 'full' });
        g.ui.changed('all');
        g.ui.buildSettings();
    });

    // ---------------------------------------------------------------- controls screen
    await page.click('#titlemenu button[data-act="controls"]', { force: true, timeout: 60000 });
    await waitFrames(1);
    const ctl = await page.evaluate(() => {
        const box = document.querySelector('#controls .panelbox').getBoundingClientRect();
        const back = document.querySelector('#controls button[data-act="back"]').getBoundingClientRect();
        return { boxBottom: box.bottom, backBottom: back.bottom, vh: window.innerHeight };
    });
    check(ctl.backBottom <= ctl.vh && ctl.backBottom <= ctl.boxBottom + 1, `Controls: the Back button is off screen (${JSON.stringify(ctl)})`);
    await shot('controls');
    await page.click('#controls button[data-act="back"]', { force: true, timeout: 60000 });

    // ---------------------------------------------------------------- play
    await page.click('#btn-play', { force: true, timeout: 60000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 60000 });
    await waitFrames(3);
    const start = await page.evaluate(() => { const v = window.__NH.vehicle; return { x: v.pos.x, z: v.pos.z }; });

    // logic checks that need no rendering
    const logic = await page.evaluate(() => {
        const g = window.__NH, out = {};
        const W = (a) => Math.atan2(Math.sin(a), Math.cos(a));
        out.races = g.activities.races.map((r) => {
            const s = g.laneSpot(r.start.edge, r.start.t), cp = r.checkpoints[0];
            return { name: r.name, off: Math.abs(W(Math.atan2(cp.x - s.x, cp.z - s.z) - s.yaw)) };
        });
        const mine = g.vehicle, cop = { policeCar: true, pos: mine.pos };
        const P = g.police;
        P.wanted = 0; P.copCooldown = 0;
        for (let i = 0; i < 360; i++) g.onCarHit(cop, mine, 6, -6, 0);     // a patrol car shunts the player for 3 s
        out.rammedByCop = P.wanted;
        for (let i = 0; i < 360; i++) g.onCarHit(mine, cop, 8, -8, 0);     // the player rams it for 3 s
        out.ramsCop = P.wanted;
        P.wanted = 0; P.copCooldown = 0; P.units.length = 0;
        const s = g.settings, saved = { ...s };
        Object.assign(s, { quality: 'ultra', resScale: 1, shadows: true, drawDistance: 2000 });
        g.applySettings('quality');
        out.ultra = { name: g.quality.name, traffic: g.traffic.max, peds: g.peds.max, shadow: g.world.sky.sun.shadow.mapSize.x, restart: g.needsRestart() };
        Object.assign(s, saved);
        g.applySettings('quality');
        out.low = { name: g.quality.name, traffic: g.traffic.max, peds: g.peds.max, shadow: g.world.sky.sun.shadow.mapSize.x, restart: g.needsRestart() };
        out.markersAtStart = g.activities.markers.filter((m) => !m.hidden && Math.hypot(m.x - mine.pos.x, m.z - mine.pos.z) < m.r + 6).length;
        g.ui.message('', 0.01);
        return out;
    });
    log(`races: ${logic.races.map((r) => `${r.name} ${r.off.toFixed(2)}`).join(', ')}`);
    check(logic.races.length === 6, `expected 6 races, found ${logic.races.length}`);
    for (const r of logic.races) check(r.off < 0.6, `race ${r.name} does not start facing its first gate (${r.off.toFixed(2)} rad off)`);
    log(`police: rammed by a patrol car -> ${logic.rammedByCop} stars, ramming one -> ${logic.ramsCop}`);
    check(logic.rammedByCop === 0, `being rammed by the police raised the wanted level to ${logic.rammedByCop}`);
    check(logic.ramsCop === 1, `ramming a patrol car for 3 s gave ${logic.ramsCop} stars (expected 1)`);
    log(`quality in play: ultra ${JSON.stringify(logic.ultra)}, back to low ${JSON.stringify(logic.low)}`);
    check(logic.ultra.name === 'ultra' && logic.ultra.traffic === 80 && logic.ultra.peds === 160 && logic.ultra.shadow === 2048 && logic.ultra.restart, 'switching to ultra in play did not apply');
    check(logic.low.name === 'low' && logic.low.traffic === 26 && logic.low.peds === 40 && logic.low.shadow === 1024 && !logic.low.restart, 'switching back to low in play did not apply');
    check(logic.markersAtStart === 0, 'the new game starts on an activity marker');

    // during play: a frame rate that stays low takes the quality down one level, at most
    // once in ten seconds, never up again, and not at all once the player has chosen
    const gov = await page.evaluate(() => {
        const g = window.__NH, t = g.tuner, s = g.settings, keep = JSON.stringify(s), out = {};
        // (the tuner judges the 1 % low of the frame times of each 5 s window: frames are faked through rawDt)
        const raw0 = g.rawDt;
        const run = (seconds, ms) => { const n = Math.round(seconds * 1000 / ms); for (let i = 0; i < n; i++) { g.rawDt = ms / 1000; t.govern(g, ms / 1000); } g.rawDt = raw0; return s.quality; };
        s.manual = {}; s.quality = 'high'; s.autoRes = false; s.traffic = 1; s.people = 1; s.device.stepped = null; s.fpsCap = 60;
        t.playT = 10; t.lowT = 0; t.sinceStep = 99; t.misses = 0; t.winN = 0; t.winT = 0;
        out.a = run(12, 40);           // 25 frames a second for 12 s: two windows missed, not yet
        out.b = run(4, 40);            // the third: one level down
        out.msg = document.getElementById('msg').textContent;
        out.undoButton = !!document.getElementById('btn-undostep');
        out.c = run(8, 40);            // 8 s more: no second step yet
        out.d = run(10, 40);           // three more windows missed: the second
        out.e = run(30, 15);           // 66 frames a second for half a minute: it never goes back up
        t.undoStep();
        out.undo = s.quality; out.undoByHand = s.manual.quality === true;
        out.f = run(30, 40);           // chosen by hand now: left alone
        s.manual = {}; s.quality = 'verylow'; t.sinceStep = 99; t.lowT = 0; t.misses = 0; t.winN = 0; t.winT = 0;
        out.g = [run(16, 40), s.traffic, s.people];    // at the lowest level: traffic and people thinned, once
        t.sinceStep = 99;
        out.h = [run(20, 40), s.traffic, s.people];
        for (const k of Object.keys(s)) delete s[k];
        Object.assign(s, JSON.parse(keep));
        g.ui.changed('weather');       // saves and applies the settings from before
        g.ui.buildSettings();
        g.stats.avgMs = 500; t.lowT = 0; t.sinceStep = 0;
        g.ui.message('', 0.01);
        return out;
    });
    log(`quality steps: ${JSON.stringify(gov)}`);
    check(gov.a === 'high' && gov.b === 'medium' && gov.c === 'medium' && gov.d === 'low', `low frame rate did not step the quality down one level at a time (${JSON.stringify(gov)})`);
    check(/lowered to medium/.test(gov.msg) && gov.undoButton, `stepping down shows no notice or no undo in the settings ("${gov.msg}", undo button ${gov.undoButton})`);
    check(gov.e === 'low', `the quality went back up by itself (${gov.e})`);
    check(gov.undo === 'high' && gov.undoByHand && gov.f === 'high', `the undo did not bring the quality back for good (${JSON.stringify(gov)})`);
    check(gov.g[1] === 0.5 && gov.g[2] === 0.5 && gov.h[1] === 0.5 && gov.h[0] === 'verylow', `at the lowest level the traffic and people were not thinned once (${JSON.stringify([gov.g, gov.h])})`);

    // sound: the live context runs and the engine is in its AudioWorklet
    const snd = await page.evaluate(async () => {
        const a = window.__NH.audio;
        await a.ready;
        await new Promise((r) => setTimeout(r, 300));
        return { ok: a.ok, state: a.ctx.state, engine: a.vehicle.engine.mode, why: a.vehicle.engine.workletError || '', clock: a.ctx.currentTime, rate: a.ctx.sampleRate };
    });
    log(`sound: ${JSON.stringify(snd)}`);
    check(snd.ok && snd.engine === 'worklet', `the engine sound is not running in its AudioWorklet (${JSON.stringify(snd)})`);
    if (which === 'chromium') check(snd.state === 'running' && snd.clock > 0, `the audio context is not running (${JSON.stringify(snd)})`);

    // a gamepad (standard mapping), faked: right trigger, left stick, Y button
    const pad = await page.evaluate(() => {
        const inp = window.__NH.input, real = navigator.getGamepads;
        const btn = (v) => ({ pressed: v > 0.5, value: v });
        const buttons = Array.from({ length: 17 }, () => btn(0));
        buttons[7] = btn(0.8);
        const fake = { connected: true, axes: [-0.7, 0, 0, 0], buttons };
        Object.defineProperty(navigator, 'getGamepads', { value: () => [fake], configurable: true });
        inp.poll();
        const a = { throttle: inp.state.throttle, steer: inp.state.steer, device: inp.lastDevice };
        buttons[3] = btn(1); inp.poll(); a.enterEdge = inp.pressed('enter');
        buttons[3] = btn(0); inp.poll();
        Object.defineProperty(navigator, 'getGamepads', { value: real || (() => []), configurable: true });
        inp.edges.clear(); inp.lastDevice = 'keyboard'; inp.gpPrev = [];
        return a;
    });
    log(`gamepad: ${JSON.stringify(pad)}`);
    check(pad.throttle > 0.7 && pad.steer < -0.5 && pad.enterEdge, `gamepad input not read (${JSON.stringify(pad)})`);

    // automatic resolution: a change is applied at the top of the next frame, never
    // between drawing a frame and showing it (that showed an empty canvas)
    const ar = await page.evaluate(() => {
        const g = window.__NH, c = g.canvas, w = c.width;
        g.settings.autoRes = true; g.stats.avgMs = 100; g.autoResTimer = 3;
        g.measure(0.016, 1);
        const r = { sameAfterMeasure: c.width === w, pending: !!g.pendingResize, w };
        g.settings.autoRes = false;
        return r;
    });
    await waitFrames(1);
    const arAfter = await page.evaluate(() => window.__NH.canvas.width);
    check(ar.sameAfterMeasure && ar.pending && arAfter < ar.w, `automatic resolution resized outside the frame (${JSON.stringify(ar)}, after ${arAfter})`);
    await page.evaluate(() => { const g = window.__NH; g.resScale = g.settings.resScale; g.pendingResize = true; });

    // Esc while the mouse is captured: the browser releases the mouse and keeps the key,
    // so losing the capture must pause the game (simulated: headless has no pointer lock)
    const lockPause = await page.evaluate(() => {
        const g = window.__NH;
        g.input.locked = true;
        document.dispatchEvent(new Event('pointerlockchange'));
        const st = g.state;
        if (st === 'paused') g.resume();
        return st;
    });
    check(lockPause === 'paused', `losing the mouse capture did not pause the game (${lockPause})`);

    // drive: hold W for a few seconds, steer a little
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(3500);
    await waitFrames(4);
    await shot('driving_day');
    // what the game is sending to the loudspeakers right now, tapped behind the limiter:
    // it must be sound (not silence, not full scale, no broken numbers)
    const tap = await page.evaluate(async () => {
        const a = window.__NH.audio, an = a.ctx.createAnalyser();
        an.fftSize = 32768;
        a.clip.connect(an);
        await new Promise((r) => setTimeout(r, 900));
        const d = new Float32Array(an.fftSize);
        an.getFloatTimeDomainData(d);
        a.clip.disconnect(an);
        let peak = 0, sum = 0, bad = 0;
        for (let i = 0; i < d.length; i++) { const v = d[i]; if (!Number.isFinite(v)) bad++; else { peak = Math.max(peak, Math.abs(v)); sum += v * v; } }
        return { peak, rms: Math.sqrt(sum / d.length), bad, rpm: Math.round(window.__NH.vehicle.rpm), speed: window.__NH.vehicle.speed };
    });
    log(`sound while driving at ${tap.rpm} rpm, ${(tap.speed * 3.6).toFixed(0)} km/h: peak ${(20 * Math.log10(tap.peak || 1e-9)).toFixed(1)} dBFS, rms ${(20 * Math.log10(tap.rms || 1e-9)).toFixed(1)} dBFS`);
    check(tap.bad === 0 && tap.rms > 0.003 && tap.peak < 0.95, `the game's sound while driving is silent, broken or at full scale (${JSON.stringify(tap)})`);
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(800);
    await page.keyboard.up('KeyD');
    await page.keyboard.up('KeyW');
    const moved = await page.evaluate((s) => { const v = window.__NH.vehicle; return Math.hypot(v.pos.x - s.x, v.pos.z - s.z); }, start);
    log(`car moved ${moved.toFixed(1)} m`);
    check(moved > 1, `the car did not move when W was held (${moved.toFixed(2)} m)`);

    // bonnet camera, then back to the chase camera
    await press('KeyC', 3);
    await shot('bonnet');
    await press('KeyC');

    // stop, out of the car, the eyes camera, back in
    await page.keyboard.down('KeyS');
    await page.waitForFunction(() => window.__NH.vehicle && window.__NH.vehicle.speed < 3, null, { timeout: 120000 }).catch(() => {});
    await page.keyboard.up('KeyS');
    await page.evaluate(() => { const v = window.__NH.vehicle; v.vel.set(0, 0, 0); });
    await press('KeyF');
    const mode1 = await page.evaluate(() => window.__NH.mode);
    log(`after F: ${mode1}`);
    check(mode1 === 'foot', `F did not get the player out of the car (mode ${mode1})`);
    // getting out is an animation now (door open, stand up, door shut): let it finish
    // (two frames first: the key that started it has been read by then, however busy the machine is)
    const seqDone = async (what) => { await waitFrames(2); return page.waitForFunction(() => !window.__NH.people.seq.active, null, { timeout: 240000 }).catch(() => problems.push(`${what}: the animation did not finish`)); };
    await seqDone('getting out');
    const out1 = await page.evaluate(() => { const g = window.__NH, s = g.people.seq; return { log: s.log.slice(), door: g.ownCar.parts.doorFL.target, dist: g.player.pos.distanceTo(g.ownCar.group.position) }; });
    log(`getting out: ${JSON.stringify(out1)}`);
    check(out1.log.includes('exit:done') && out1.door === 0 && out1.dist < 4, `getting out of the car went wrong (${JSON.stringify(out1)})`);
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(600);
    await page.keyboard.up('KeyW');
    await press('KeyC', 3);
    const eyes = await page.evaluate(() => ({ mode: window.__NH.rig.mode, drawn: !window.__NH.people.playerFig.ghost }));
    check(eyes.mode === 1 && eyes.drawn === false, `the eyes camera still draws the player's figure (${JSON.stringify(eyes)})`);
    await shot('eyes');
    await press('KeyC');
    // back into your own car: walk to the door, open it, sit, shut it
    await page.evaluate(() => { const g = window.__NH, c = g.ownCar, p = c.group.position, y = c.yaw; g.player.place(p.x + Math.cos(y) * 2.2, g.world.groundAt(p.x, p.z), p.z - Math.sin(y) * 2.2, y); });
    // (integration round 30: the animation's own log says whether F started it. On a slow software-drawn page it was seen
    // over already when this was read: mode 'drive' and the log 'enter', 'enter:done'. An instant entry, without the
    // animation, never writes 'enter' to the log, so this still catches it.)
    const log0 = await page.evaluate(() => window.__NH.people.seq.log.length);
    await press('KeyF');
    const started = await page.evaluate((n) => { const s = window.__NH.people.seq; return { active: s.active, mode: window.__NH.mode, log: s.log.slice(s.log.length < n ? 0 : n) }; }, log0);
    check((started.active && started.mode === 'foot') || started.log.includes('enter'), `F beside your car did not start the getting-in animation (${JSON.stringify(started)})`);
    await seqDone('getting in');
    const in1 = await page.evaluate(() => { const g = window.__NH, s = g.people.seq; return { mode: g.mode, own: g.vehicle === g.ownCar, log: s.log.slice(-2), door: g.ownCar.parts.doorFL.target, wanted: g.police.wanted }; });
    log(`getting in: ${JSON.stringify(in1)}`);
    check(in1.mode === 'drive' && in1.own && in1.log.includes('enter:done') && in1.door === 0 && in1.wanted === 0, `getting into your own car went wrong (${JSON.stringify(in1)})`);

    // steal an occupied car: the driver is hauled out and ends up on the road, the player drives it
    await page.keyboard.press('KeyF');
    await seqDone('getting out again');
    await page.evaluate(() => {
        const g = window.__NH, own = g.ownCar, p = own.group.position, yaw = own.yaw;
        const fx = Math.sin(yaw), fz = Math.cos(yaw), lx = Math.cos(yaw), lz = -Math.sin(yaw);
        const x = p.x + fx * 13, z = p.z + fz * 13;
        g.parked.clearAround(x, z, 8);
        const car = g.spawnCar('civic', x, z, yaw, { paint: 0xd8dade });
        car.hasDriver = true; car.npc = true; car.controls.handbrake = 1; car.controls.brake = 1; car.npcBrake = true; car.wokeAt = g.realTime;
        g.__target = car;
        g.player.place(x + lx * 2.6 - fx * 1.5, g.world.groundAt(x, z), z + lz * 2.6 - fz * 1.5, yaw);
        g.police.wanted = 0; g.police.copCooldown = 0;
    });
    await waitFrames(2);
    const driverSeen = await page.evaluate(() => window.__NH.people.drivers.has(window.__NH.__target));
    check(driverSeen, 'the occupied car shows no driver at the wheel');
    await page.keyboard.press('KeyF');
    await seqDone('stealing a car');
    const stolen = await page.evaluate(() => {
        const g = window.__NH, s = g.people.seq, c = g.__target;
        const out = s.log.filter((l) => l.startsWith('driver:out')).map((l) => +l.split(':')[2]);
        return { mode: g.mode, mine: g.vehicle === c, log: s.log.slice(-4), hasDriver: c.hasDriver, driverAtWheel: g.people.drivers.has(c), outside: out, door: c.parts.doorFL.target };
    });
    log(`stealing: ${JSON.stringify(stolen)}`);
    check(stolen.mode === 'drive' && stolen.mine && stolen.log.includes('steal:done') && !stolen.hasDriver && !stolen.driverAtWheel && stolen.door === 0, `stealing an occupied car went wrong (${JSON.stringify(stolen)})`);
    check(stolen.outside.length === 1 && stolen.outside[0] > 1.5 && stolen.outside[0] < 6, `the driver did not end up outside the car (${JSON.stringify(stolen.outside)})`);
    await shot('stolen_car');
    await page.keyboard.press('KeyF');
    await seqDone('getting out of the stolen car');
    const mode2 = await page.evaluate(() => window.__NH.mode);
    log(`out of the stolen car: ${mode2}`);
    check(mode2 === 'foot', `F did not get the player out of the stolen car (mode ${mode2})`);
    await page.evaluate(() => { const g = window.__NH; g.police.wanted = 0; g.police.units.length = 0; g.enterVehicle(g.ownCar, true); });

    // night: move the clock on with the Y key (an hour each press)
    for (let i = 0; i < 7; i++) await page.keyboard.press('KeyY');
    await page.evaluate(() => { window.__NH.hour = 22.0; });
    await waitFrames(4);
    await shot('night');

    // rain at midday, and it must change the picture
    await page.evaluate(() => { const g = window.__NH; g.hour = 13; g.world.weather.setting = 'rain'; g.world.weather.set('rain', true); });
    await waitFrames(4);
    await shot('rain');
    const rain = await page.evaluate(() => {
        const g = window.__NH, r = g.renderer, gl = r.getContext(), mesh = g.world.rain.mesh;
        const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
        const a = new Uint8Array(w * h * 4), b = new Uint8Array(w * h * 4);
        r.render(g.scene, g.camera); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a);
        const was = mesh.visible; mesh.visible = false;
        r.render(g.scene, g.camera); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b);
        mesh.visible = was;
        let diff = 0;
        for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 6) diff++;
        return { diff, share: diff / (w * h), drops: mesh.geometry.instanceCount };
    });
    log(`rain: ${rain.drops} streaks change ${(rain.share * 100).toFixed(2)}% of the pixels`);
    check(rain.share > 0.003, `rain does not change the picture (${rain.diff} pixels, ${rain.drops} streaks)`);

    // the map: Esc pauses and shows it, the HUD is hidden, M closes it
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__NH.state === 'paused', null, { timeout: 60000 });
    await waitFrames(2);
    const hudHidden = await page.evaluate(() => document.getElementById('hud').classList.contains('hidden'));
    check(hudHidden, 'the HUD shows through the pause menu');
    await shot('map');
    await press('KeyM');
    const afterM = await page.evaluate(() => window.__NH.state);
    check(afterM === 'playing', `M did not close the map (state ${afterM})`);

    await checkWaypoints(page, T);

    const stats = await page.evaluate(() => { const g = window.__NH; return { frames: g.stats.frames, frameMs: Math.round(g.stats.avgMs), traffic: g.traffic.agents.length, people: g.peds.list.length, draws: g.renderer.info.render.calls }; });
    log(`stats ${JSON.stringify(stats)}`);

    // ---------------------------------------------------------------- guns
    // (clicks on the shop's buttons go through the DOM: Playwright's own click takes
    // many frames, and a frame is a second or two here)
    const dom = (sel) => page.evaluate((s) => { const el = document.querySelector(s); if (!el) throw new Error(`no element ${s}`); el.click(); }, sel);
    const size = async (w, h) => { await page.setViewportSize({ width: w, height: h }); await waitFrames(2); };
    // (held over two frames: a frame is long here, and a press must be there when it is polled)
    const fireOnce = async () => { await page.mouse.down({ button: 'left' }); await waitFrames(2); await page.mouse.up({ button: 'left' }); await waitFrames(2); };
    // on foot, in daylight; headless Chromium grants the mouse capture and then reports
    // nonsense movement for synthetic events, so the test plays without capture
    await page.evaluate(() => {
        const g = window.__NH;
        if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); }
        g.input.wantLock = false; g.input.clearButtons();
        g.hour = 13; g.world.weather.setting = 'clear'; g.world.weather.set('clear', true);
        g.police.wanted = 0; g.money = 60000;
        g.rig.mode = 0; g.rig.pitch = -0.05;
    });
    await waitFrames(3);
    await page.mouse.move(480, 270);

    // the catalogue: fifty guns, every one builds with every part it takes
    const cat = await page.evaluate(() => {
        const D = __m['data/guns.js'], WD = __m['game/weapondata.js'], GM = __m['game/gunmesh.js'];
        const bad = [], byClass = {};
        const ids = new Set();
        for (const gun of D.GUNS) {
            if (ids.has(gun.id)) bad.push(`${gun.id}: listed twice`);
            ids.add(gun.id);
            byClass[gun.cls] = (byClass[gun.cls] || 0) + 1;
            if (!D.CALIBRES[gun.cal]) bad.push(`${gun.id}: unknown calibre ${gun.cal}`);
            if (!D.CLASSES.some((c) => c.id === gun.cls)) bad.push(`${gun.id}: unknown class ${gun.cls}`);
            const slots = WD.slotsOf(gun);
            const tryOne = (att, what) => {
                try {
                    const st = WD.statsOf(gun, att);
                    for (const k of ['dmg', 'rpm', 'mag', 'reload', 'hip', 'aim', 'recoil', 'range', 'zoom', 'noise', 'ads', 'move']) if (!(st[k] > 0) || !Number.isFinite(st[k])) bad.push(`${gun.id} ${what}: ${k} = ${st[k]}`);
                    const spec = GM.gunParts(gun, att), geo = GM.gunGeometry(spec), p = geo.attributes.position.array;
                    if (p.length < 300) bad.push(`${gun.id} ${what}: a mesh of ${p.length / 3} vertices`);
                    for (let i = 0; i < p.length; i++) if (!Number.isFinite(p[i])) { bad.push(`${gun.id} ${what}: a vertex is not a number`); break; }
                    if (!(spec.muzzle.z > 0.05)) bad.push(`${gun.id} ${what}: no muzzle`);
                    geo.dispose();
                } catch (e) { bad.push(`${gun.id} ${what}: ${e.message}`); }
            };
            tryOne({}, 'factory');
            for (const s of Object.keys(slots)) for (const p of slots[s]) tryOne({ [s]: p }, `${s}=${p}`);
        }
        return { n: D.GUNS.length, byClass, bad };
    });
    log(`catalogue: ${cat.n} guns ${JSON.stringify(cat.byClass)}`);
    check(cat.n >= 50, `the catalogue has ${cat.n} guns (50 expected)`);
    for (const b of cat.bad.slice(0, 8)) problems.push(`catalogue: ${b}`);

    // the pistol is in hand from the start; old saves load
    const g0 = await page.evaluate(() => {
        const g = window.__NH, w = g.weapons, L = g.loadouts[g.who];
        const old = new L.constructor('test').load(undefined), odd = new L.constructor('test').load({ inv: { nosuchgun: { mag: 5 }, glock17: { mag: 999, att: { optic: 'acog' }, have: { optic: ['acog', 'reddot'] } } }, ammo: { '9mm': 1e9, x: 3 }, current: 'nosuchgun', health: 500 });
        return {
            cur: w.current, armed: w.armed(), mag: L.item().mag, res: w.reserve(), panel: !document.getElementById('weapon').classList.contains('hidden'), name: document.getElementById('wname').textContent,
            oldSave: old.current, oddSave: { cur: odd.current, mag: odd.inv.glock17.mag, optic: odd.inv.glock17.att.optic, ammo: odd.ammo['9mm'], hp: odd.health, guns: Object.keys(odd.inv).length },
        };
    });
    log(`on foot: ${JSON.stringify(g0)}`);
    check(g0.cur === 'glock17' && g0.armed && g0.mag === 17 && g0.res > 0 && g0.panel && /glock 17/i.test(g0.name), `the player does not start with a usable pistol (${JSON.stringify(g0)})`);
    check(g0.oldSave === 'glock17', 'a save from before there were guns does not start with the pistol');
    check(g0.oddSave.cur === null && g0.oddSave.mag === 17 && g0.oddSave.optic === 'iron' && g0.oddSave.ammo === 400 && g0.oddSave.hp === 100 && g0.oddSave.guns === 1, `a damaged save is not cleaned up on loading (${JSON.stringify(g0.oddSave)})`);

    // aim (right mouse), fire (left mouse), reload (R)
    await size(1366, 768);
    await page.mouse.move(683, 384);
    await page.mouse.down({ button: 'right' });
    await waitFrames(4);
    const aim = await page.evaluate(() => { const g = window.__NH, w = g.weapons; const c = document.getElementById('crosshair'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let ink = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) ink++; return { aim: w.aim, fov: g.camera.fov, gun: w.gun.visible, ink }; });
    log(`aiming: ${JSON.stringify(aim)}`);
    check(aim.aim > 0.95 && aim.fov < 58 && aim.gun && aim.ink > 20, `right mouse does not aim (${JSON.stringify(aim)})`);
    await shot('aiming');
    await size(960, 540);
    await page.mouse.move(480, 270);
    await fireOnce(); await fireOnce(); await fireOnce();
    const fired = await page.evaluate(() => { const g = window.__NH, w = g.weapons; return { mag: w.item().mag, shots: w.shots, kind: w.hit.kind, pitch: g.rig.pitch }; });
    log(`fired: ${JSON.stringify(fired)}`);
    check(fired.mag === 14 && fired.shots === 3, `three clicks did not fire three rounds (${JSON.stringify(fired)})`);
    await page.mouse.up({ button: 'right' });
    await page.keyboard.press('KeyR');
    await waitFrames(1);
    const rel = await page.evaluate(() => window.__NH.weapons.reloadT);
    await page.waitForFunction(() => window.__NH.weapons.reloadT <= 0, null, { timeout: 120000 });
    const rel2 = await page.evaluate(() => { const w = window.__NH.weapons; return { mag: w.item().mag, res: w.reserve() }; });
    log(`reload: ${rel.toFixed(2)} s to go, then ${JSON.stringify(rel2)}`);
    check(rel > 0 && rel2.mag === 17 && rel2.res === g0.res - 3, `R did not reload (${rel}, ${JSON.stringify(rel2)})`);

    await checkShooting(page, T);

    // nothing fires in a menu or with the map open
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__NH.state === 'paused', null, { timeout: 60000 });
    await page.evaluate(() => { const i = window.__NH.input; i.buttons = 1; });
    await waitFrames(2);
    const paused = await page.evaluate(() => { const w = window.__NH.weapons; return w.shots; });
    await press('KeyM');
    await waitFrames(2);
    const resumed = await page.evaluate(() => { const g = window.__NH; return { state: g.state, shots: g.weapons.shots, buttons: g.input.buttons }; });
    check(paused === 3 && resumed.shots === 3 && resumed.state === 'playing', `a gun fired with the map open (${paused}, ${JSON.stringify(resumed)})`);

    // the weapon wheel: Tab opens it and slows the world, the mouse points at a class,
    // scrolling steps through the guns in it, letting go equips
    await page.evaluate(() => { const L = window.__NH.loadouts[0]; for (const id of ['deagle', 'python', 'mp5', 'p90', 'r870', 'ak47', 'aug', 'g3', 'm249', 'awm']) L.give(id, 2); });
    await size(1366, 768);
    await page.mouse.move(683, 384);
    await page.keyboard.down('Tab');
    await waitFrames(3);
    await page.evaluate(() => { const g = window.__NH; window.__t = [g.playTime, g.realTime]; });
    // towards the sector of the assault rifles (down and a little left with nine classes;
    // the catalogue has grown since, so the direction is worked out from it)
    const rifleAt = await page.evaluate(() => { const C = __m['data/guns.js'].CLASSES, i = C.findIndex((c) => c.id === 'rifle'), a = i * Math.PI * 2 / C.length; return { i, x: Math.sin(a) * 117, y: -Math.cos(a) * 117 }; });
    await page.mouse.move(683 + rifleAt.x, 384 + rifleAt.y, { steps: 4 });
    await waitFrames(2);
    const wh1 = await page.evaluate(() => { const g = window.__NH, w = g.weapons.wheel; return { open: w.open, shown: !document.getElementById('wheel').classList.contains('hidden'), hot: w.hot, sel: w.sel.rifle, slow: +((g.playTime - window.__t[0]) / (g.realTime - window.__t[1])).toFixed(2) }; });
    // (a click chooses the class; then the scroll steps through its models)
    await page.mouse.down(); await waitFrames(2); await page.mouse.up(); await waitFrames(2);
    await page.mouse.wheel(0, 100);
    await waitFrames(2);
    const wh2 = await page.evaluate(() => window.__NH.weapons.wheel.sel.rifle);
    await shot('weapon_wheel');
    await page.keyboard.up('Tab');
    await waitFrames(3);
    const wh3 = await page.evaluate(() => { const g = window.__NH, w = g.weapons; return { cur: w.current, open: w.wheel.open, hidden: document.getElementById('wheel').classList.contains('hidden') }; });
    log(`wheel: ${JSON.stringify(wh1)}, after scrolling ${wh2}, let go: ${JSON.stringify(wh3)}`);
    check(wh1.open && wh1.shown && wh1.hot === rifleAt.i && wh1.slow > 0.05 && wh1.slow < 0.3, `Tab did not open the weapon wheel on the assault rifles (${JSON.stringify(wh1)})`);
    check(wh1.sel !== wh2 && wh3.cur === wh2 && !wh3.open && wh3.hidden, `the wheel did not equip the gun picked (${wh1.sel} -> ${wh2}, ${JSON.stringify(wh3)})`);
    await size(960, 540);
    await page.mouse.move(480, 270);
    // number keys pick a class (again: the next gun in it), V changes the fire mode
    // (which guns: the first and second submachine guns owned, from the catalogue as it is now)
    const smgs = await page.evaluate(() => window.__NH.weapons.L.owned('smg'));
    await press('Digit4'); const k1 = await page.evaluate(() => window.__NH.weapons.current);
    await press('Digit4'); const k2 = await page.evaluate(() => window.__NH.weapons.current);
    await press('Digit6');
    const mode0 = await page.evaluate(() => window.__NH.weapons.stats.mode);
    await press('KeyV');
    const k3 = await page.evaluate(() => { const w = window.__NH.weapons; return { cur: w.current, mode: w.stats.mode, modes: w.gunDef ? w.gunDef.modes : [] }; });
    log(`keys: 4 -> ${k1}, 4 -> ${k2}, 6 and V -> ${JSON.stringify(k3)}`);
    check(k1 === smgs[0] && k2 === smgs[1] && k3.cur === wh2 && (k3.modes.length < 2 || k3.mode !== mode0), `number keys and V do not switch (${k1}, ${k2}, ${JSON.stringify(k3)})`);
    // a simulated gamepad: LB holds the wheel, the right stick points
    const padWheel = await page.evaluate(() => {
        const g = window.__NH, inp = g.input, real = navigator.getGamepads;
        const btn = (v) => ({ pressed: v > 0.5, value: v });
        const buttons = Array.from({ length: 17 }, () => btn(0));
        buttons[4] = btn(1);
        // (the right stick towards the revolvers' sector: worked out from the catalogue, which has grown)
        const C = __m['data/guns.js'].CLASSES, ri = C.findIndex((c) => c.id === 'revolver'), ra = ri * Math.PI * 2 / C.length;
        const fake = { connected: true, axes: [0, 0, Math.sin(ra) * 0.95, -Math.cos(ra) * 0.95], buttons };
        Object.defineProperty(navigator, 'getGamepads', { value: () => [fake], configurable: true });
        inp.lastDevice = 'gamepad'; inp.poll(); g.weapons.begin(0.1, inp);
        const a = { open: g.weapons.wheel.open, hot: g.weapons.wheel.hot, want: ri, sel: g.weapons.wheel.sel.revolver };
        buttons[4] = btn(0); fake.axes[2] = 0; fake.axes[3] = 0; inp.poll(); g.weapons.begin(0.1, inp);
        a.cur = g.weapons.current;
        Object.defineProperty(navigator, 'getGamepads', { value: real || (() => []), configurable: true });
        inp.edges.clear(); inp.lastDevice = 'keyboard'; inp.gpPrev = [];
        return a;
    });
    log(`gamepad wheel: ${JSON.stringify(padWheel)}`);
    check(padWheel.open && padWheel.hot === padWheel.want && padWheel.cur === padWheel.sel, `LB and the right stick do not work the wheel (${JSON.stringify(padWheel)})`);

    // what a bullet does: a car (body, glass, tyre) and two people
    await page.evaluate(() => {
        const g = window.__NH, p = g.player, w = g.weapons;
        g.settings.people = 0; g.settings.traffic = 0; g.police.wanted = 0; g.police.gunCrime = false;
        // (no patrol car drives into the line of fire: the ones already called are sent
        // away, and no more are sent for a while)
        for (const u of g.police.units.slice()) g.removeVehicle(u.car);
        g.police.units.length = 0; g.police.spawnTimer = 9999;
        for (let i = g.peds.list.length - 1; i >= 0; i--) g.peds.remove(i);
        g.traffic.agents.length = 0;
        // (the people stand still to be aimed at: running from the noise is checked afterwards)
        window.__scare = g.peds.scare; g.peds.scare = () => {};
        // a car in a lane (clear of the player's own car), a person in the road in front
        // of it and one behind, the player across the road looking at its side
        const plan = g.world.plan, e = plan.nearestRoad(p.pos.x, p.pos.z, 400).edge, A = plan.nodes[e.a], B = plan.nodes[e.b];
        const oc = g.ownCar.group.position;
        let spot = null;
        for (const t of [0.5, 0.32, 0.68, 0.26, 0.74]) { const s = g.laneSpot(e, t); if (!spot || Math.hypot(s.x - oc.x, s.z - oc.z) > 14) { spot = s; spot.t = t; if (Math.hypot(s.x - oc.x, s.z - oc.z) > 14) break; } }
        const ax = Math.sin(spot.yaw), az = Math.cos(spot.yaw);
        const cx = A.x + (B.x - A.x) * spot.t, cz = A.z + (B.z - A.z) * spot.t;       // the middle of the road there
        const px = 2 * cx - spot.x, pz = 2 * cz - spot.z;                             // the other side of it
        const yaw = Math.atan2(spot.x - px, spot.z - pz);
        p.place(px, g.world.groundAt(px, pz, 500), pz, yaw);
        g.rig.yaw = yaw; g.rig.pitch = 0;
        window.__yaw = yaw; window.__spot = { x: spot.x, z: spot.z, yaw: spot.yaw };
        const car = g.spawnCar('saloon', spot.x, spot.z, spot.yaw, { paint: 0xf0f0f0 });
        car.controls.handbrake = 1; car.npc = true; car.wokeAt = g.realTime;
        window.__car = car;
        window.__peds = [5, -5].map((d) => {
            const q = g.peds.spawnAt(e, 1, spot.t * e.len, 1);
            q.mode = 'idle'; q.idle = 999; q.x = spot.x + ax * d; q.z = spot.z + az * d; q.y = g.world.groundAt(q.x, q.z, 50);
            return q;
        });
        w.equip('glock17', true);
        g.rig.mode = 1;       // through the eyes: the camera is where the gun points
    });
    await waitFrames(3);
    const aimAt = async (what) => {
        for (let k = 0; k < 2; k++) {
            await page.evaluate((what) => {
                const g = window.__NH, c = g.camera.position, car = window.__car;
                let T;
                if (what === 'door') T = { x: car.group.position.x, y: car.group.position.y - 0.25, z: car.group.position.z };
                else if (what === 'glass') T = { x: car.group.position.x, y: car.group.position.y - car.cg + car.spec.H * 0.78, z: car.group.position.z };
                else if (what === 'tyre') {
                    // the front wheel on the side that faces the player
                    let best = null, bd = 1e9;
                    for (const wh of car.wheels) { if (!wh.front) continue; const v = c.clone().set(wh.x, -(car.rl - wh.comp), wh.z).applyQuaternion(car.group.quaternion).add(car.group.position); const d = v.distanceTo(c); if (d < bd) { bd = d; best = v; } }
                    T = { x: best.x, y: best.y, z: best.z };
                }
                else { const q = window.__peds[what === 'body' ? 0 : 1]; T = { x: q.x, y: q.y + (what === 'body' ? 1.1 : 1.68) * q.look.height, z: q.z }; }
                g.rig.yaw = Math.atan2(T.x - c.x, T.z - c.z); g.rig.pitch = Math.atan2(T.y - c.y, Math.hypot(T.x - c.x, T.z - c.z));
            }, what);
            await waitFrames(2);
        }
    };
    await page.mouse.down({ button: 'right' });
    const hits = {};
    for (const what of ['door', 'glass', 'tyre', 'body', 'head']) {
        await aimAt(what);
        const before = await page.evaluate(() => window.__NH.weapons.fx.dc.nextBlood);
        await fireOnce();
        hits[what] = await page.evaluate((before) => {
            const g = window.__NH, w = g.weapons, car = window.__car, q = window.__peds;
            return { kind: w.hit.kind, shots: w.shots, dmg: +car.damage.toFixed(3), flat: car.wheels.some((x) => x.flat), marks: car.group.children.filter((m) => m.material === w.fx.crackMat || m.material === w.fx.holeMat).length, cracks: car.group.children.filter((m) => m.material === w.fx.crackMat).length, body: q[0].mode, head: q[1].mode, limp: !!q[0].limp, wanted: g.police.wanted, blood: w.fx.dc.nextBlood - before };
        }, before);
    }
    log(`hits: ${Object.keys(hits).map((k) => `${k} ${JSON.stringify(hits[k])}`).join('\n      ')}`);
    check(hits.door.kind === 'vehicle' && hits.door.dmg > 0 && hits.door.marks === 1 && hits.door.cracks === 0, `a bullet in a car door leaves no hole (${JSON.stringify(hits.door)})`);
    check(hits.glass.cracks === 1, `a bullet in a car window leaves no crack (${JSON.stringify(hits.glass)})`);
    check(hits.tyre.flat, `a bullet in a tyre does not burst it (${JSON.stringify(hits.tyre)})`);
    check(hits.body.kind === 'ped' && (hits.body.body === 'stagger' || hits.body.body === 'flee') && hits.body.limp && hits.body.wanted >= 2 && hits.body.blood >= 1, `a body shot does not wound, bleed and bring two stars (${JSON.stringify(hits.body)})`);
    check(hits.head.head === 'dead', `a head shot does not kill (${JSON.stringify(hits.head)})`);
    // blood off: the same hit leaves none
    const noBlood = await page.evaluate(() => {
        const g = window.__NH, w = g.weapons, q = window.__peds[0], b = w.fx.dc.nextBlood;
        g.settings.blood = false;
        w.personHit({ ref: q, x: q.x, y: q.y + 1, z: q.z, head: false }, 0, 0, 1, 5, false, false);
        const n = w.fx.dc.nextBlood - b;
        g.settings.blood = true;
        return n;
    });
    check(noBlood === 0, `blood is drawn with Blood: Off (${noBlood} marks)`);
    // gunfire makes people run
    const ran = await page.evaluate(() => {
        const g = window.__NH, p = g.player, w = g.weapons, yaw = window.__yaw;
        g.peds.scare = window.__scare;
        const nr = g.world.plan.nearestRoad(p.pos.x, p.pos.z, 100);
        const q = g.peds.spawnAt(nr.edge, 1, nr.t * nr.edge.len, 1);
        q.mode = 'idle'; q.idle = 999; q.x = p.pos.x - Math.sin(yaw) * 12; q.z = p.pos.z - Math.cos(yaw) * 12;
        w.cool = 0; w.switchT = 0; w.reloadT = 0;
        w.fire();
        return q.mode;
    });
    check(ran === 'flee', `people do not run from gunfire (${ran})`);
    await page.mouse.up({ button: 'right' });
    await page.evaluate(() => { const g = window.__NH, q = window.__peds[1]; g.rig.mode = 0; g.debugCam = { x: q.x + 2.2, y: q.y + 1.5, z: q.z + 2.2, yaw: Math.atan2(-2.2, -2.2), pitch: -0.5 }; });
    await waitFrames(8);
    await shot('blood');
    await page.evaluate(() => { window.__NH.debugCam = null; });

    // three stars and guns: the police pull up, get out and shoot back; the player is hurt
    await size(1366, 768);
    await page.mouse.move(683, 384);
    await page.evaluate(() => {
        const g = window.__NH, pol = g.police, s = window.__spot, ax = Math.sin(s.yaw), az = Math.cos(s.yaw);
        g.rig.yaw = window.__yaw + 0.5; g.rig.pitch = -0.05;
        g.removeVehicle(window.__car);
        pol.wanted = 3; pol.gunCrime = true; pol.spawnTimer = 999;
        for (const u of pol.units.slice()) g.removeVehicle(u.car);
        pol.units.length = 0;
        // two patrol cars in the lane across the road, up and down the street
        for (const d of [15, -17]) pol.addUnit(g.spawnCar('police', s.x + ax * d, s.z + az * d, s.yaw, { paint: 0x111111, finish: 'gloss', tint: 0.6 }));
        g.weapons.equip('ak47', true);
    });
    await page.waitForFunction(() => window.__NH.officers.list.length >= 2, null, { timeout: 180000 }).catch(() => {});
    await page.waitForFunction(() => window.__NH.weapons.health < 100, null, { timeout: 240000 }).catch(() => {});
    const fight = await page.evaluate(() => { const g = window.__NH; return { officers: g.officers.list.map((o) => o.mode), hp: Math.round(g.weapons.health), hold: g.police.units.map((u) => u.hold), vignette: Number(document.getElementById('dmg').style.opacity) }; });
    log(`firefight: ${JSON.stringify(fight)}`);
    check(fight.officers.length >= 2 && fight.hp < 100, `at three stars the police do not get out and shoot back (${JSON.stringify(fight)})`);
    // (patched up, so that the picture is of a fight and not of its end)
    await page.evaluate(() => { const L = window.__NH.loadouts[0]; L.health = 100; L.armour = 100; });
    await page.mouse.down({ button: 'right' });
    for (let k = 0; k < 2; k++) {
        await page.evaluate(() => { const g = window.__NH, o = g.officers.list[0]; if (!o) return; const c = g.camera.position; g.rig.yaw = Math.atan2(o.x - c.x, o.z - c.z); g.rig.pitch = Math.atan2(o.y + 1.25 - c.y, Math.hypot(o.x - c.x, o.z - c.z)); });
        await waitFrames(2);
    }
    await page.evaluate(() => { const g = window.__NH; g.weapons.fx.hold = true; for (const o of g.officers.list) o.fire = 0.05; g.weapons.lastHurt = g.realTime; });
    await page.mouse.down({ button: 'left' }); await waitFrames(2); await page.mouse.up({ button: 'left' });
    await shot('firefight');
    await page.evaluate(() => { window.__NH.weapons.fx.hold = false; });
    await page.mouse.up({ button: 'right' });
    await size(960, 540);
    await page.mouse.move(480, 270);
    // out of health: the hospital, a tenth of the money, the stars gone
    const beforeHosp = await page.evaluate(() => { const g = window.__NH; g.money = 50000; g.loadouts[0].armour = 0; g.weapons.damagePlayer(500); return { down: g.weapons.down, armed: g.weapons.armed() }; });
    await page.waitForFunction(() => !window.__NH.weapons.down, null, { timeout: 180000 });
    await waitFrames(2);
    const hosp = await page.evaluate(() => { const g = window.__NH; return { money: g.money, hp: g.weapons.health, wanted: g.police.wanted, officers: g.officers.list.length, msg: document.getElementById('msg').textContent }; });
    log(`hospital: ${JSON.stringify(beforeHosp)} -> ${JSON.stringify(hosp)}`);
    check(beforeHosp.down && !beforeHosp.armed && hosp.money === 45000 && hosp.hp === 100 && hosp.wanted === 0 && hosp.officers === 0, `running out of health does not end at the hospital (${JSON.stringify(hosp)})`);

    // Harbor Arms: on the map, walked into with E; buy a rifle, fit parts, see them
    const shopInfo = await page.evaluate(() => {
        const g = window.__NH, m = g.gunshop.markers[0];
        // (every gun is given at the start: the rifle is taken back so that buying it can be checked)
        delete g.loadouts[0].inv.m4a1; if (g.loadouts[0].current === 'm4a1') g.loadouts[0].current = 'glock17';
        const blip = g.blips().some((b) => Math.abs(b.x - m.x) < 0.1 && Math.abs(b.z - m.z) < 0.1);
        // the shop is a building now: through its door to the counter (the marker is the dot on the map, at the door)
        // (round 28: on foot first: the steps before can leave the player in a car, and placing a driver beside the counter
        // left him driving, so E did nothing)
        if (g.mode === 'drive') { if (g.vehicle) { g.vehicle.vel.set(0, 0, 0); g.vehicle.speed = 0; } g.exitVehicle(true); }
        const I = g.interiors, o = I.ensure(m.store.id, true);
        I.flush(o);
        const it = o.floors.get(0).uses.find((u) => u.use === 'guncounter');
        g.player.place(it.x + Math.sin(it.rot) * 1.3, it.y + 0.02, it.z + Math.cos(it.rot) * 1.3, it.rot + Math.PI);
        g.rig.yaw = it.rot + Math.PI;
        return { shops: g.gunshop.markers.length, blip, legend: g.activities.legend().includes('Harbor Arms') };
    });
    await waitFrames(30);       // (round 28: the store's room is furnished and its prompt offered over a few frames)
    // (the prompts of places and crimes are one line of their own, #crimehint: crime/crimes.js prompt())
    const hint = await page.evaluate(() => document.getElementById('hint').textContent + ' ' + document.getElementById('crimehint').textContent);
    await press('KeyE', 2);
    const inShop = await page.evaluate(() => ({ state: window.__NH.state, hud: document.getElementById('hud').classList.contains('hidden'), cards: document.querySelectorAll('#shopbody .card').length }));
    log(`gun shop: ${JSON.stringify(shopInfo)}, hint "${hint}", inside ${JSON.stringify(inShop)}`);
    check(shopInfo.shops >= 1 && shopInfo.blip && shopInfo.legend, `Harbor Arms is not on the map (${JSON.stringify(shopInfo)})`);
    check(/Harbor Arms/.test(hint) && inShop.state === 'gunshop' && inShop.hud && inShop.cards >= 8, `E does not open the gun shop (${hint}, ${JSON.stringify(inShop)})`);
    // the trigger does nothing in the shop
    const shopShots = await page.evaluate(() => { const g = window.__NH; g.input.buttons = 1; return g.weapons.shots; });
    await waitFrames(2);
    const shopShots2 = await page.evaluate(() => { const g = window.__NH; g.input.buttons = 0; return g.weapons.shots; });
    check(shopShots2 === shopShots, 'a gun fired inside the shop');
    await dom('#shopbody button[data-do="cls"][data-v="rifle"]');
    await dom('#shopbody button[data-do="sel"][data-v="m4a1"]');
    const m0 = await page.evaluate(() => window.__NH.money);
    await dom('#shopbody button[data-do="buy"]');
    await dom('#shoptabs button[data-v="smith"]');
    const bare = await page.evaluate(() => { const g = window.__NH; return { has: g.loadouts[0].has('m4a1'), spent: null, verts: g.gunshop.preview.geometry.attributes.position.count, st: { zoom: g.weapons.stats.zoom, mag: g.weapons.stats.mag, noise: g.weapons.stats.noise, recoil: g.weapons.stats.recoil, hip: g.weapons.stats.hip } }; });
    for (const [s, p] of [['optic', 'acog'], ['stock', 'magpul'], ['grip', 'vertical'], ['mag', 'drum'], ['laser', 'laser'], ['light', 'light'], ['muzzle', 'suppressor']]) await dom(`#shopbody button[data-slot="${s}"][data-part="${p}"]`);
    await size(1366, 768);
    await waitFrames(2);
    const built = await page.evaluate((m0) => { const g = window.__NH, w = g.weapons; return { spent: m0 - g.money, shots: w.shots, verts: g.gunshop.preview.geometry.attributes.position.count, bars: document.querySelectorAll('#shopbars .bar').length, up: document.querySelectorAll('#shopbars .now.up').length, dn: document.querySelectorAll('#shopbars .now.dn').length, st: { zoom: w.stats.zoom, mag: w.stats.mag, noise: w.stats.noise, recoil: w.stats.recoil, hip: w.stats.hip, scope: w.stats.scope, laser: w.stats.laser, light: w.stats.light } }; }, m0);
    log(`gunsmith: factory ${JSON.stringify(bare)}\n      built ${JSON.stringify(built)}`);
    check(bare.has && built.spent === 2800 + 1400 + 380 + 220 + 900 + 350 + 250 + 800, `buying the rifle and seven parts cost $${built.spent}`);
    check(built.verts > bare.verts + 300, `the attachments do not change the mesh (${bare.verts} -> ${built.verts} vertices)`);
    check(built.st.zoom === 4 && built.st.scope && built.st.mag === 60 && built.st.noise < bare.st.noise * 0.3 && built.st.recoil < bare.st.recoil && built.st.hip < bare.st.hip && built.st.laser && built.st.light, `the attachments do not change the numbers (${JSON.stringify(built.st)})`);
    check(built.bars === 10 && built.up >= 3 && built.dn >= 1, `the gunsmith's bars do not show before and after (${JSON.stringify(built)})`);
    await shot('gunsmith');
    await size(960, 540);
    await dom('#shoptabs button[data-v="ammo"]');
    const ammo0 = await page.evaluate(() => window.__NH.loadouts[0].ammo['556']);
    await dom('#shopbody button[data-do="armour"]');
    await dom('#shopbody button[data-do="ammo"][data-v="556|1"]');
    const stock = await page.evaluate(() => { const L = window.__NH.loadouts[0]; return { armour: L.armour, ammo: L.ammo['556'] }; });
    check(stock.armour === 100 && stock.ammo === ammo0 + 60, `armour and ammunition were not bought (${JSON.stringify(stock)}, ${ammo0} rounds before)`);
    // the range: in from the shop, targets stand up, a hit scores, out again with the prize
    const shotsBefore = await page.evaluate(() => window.__NH.weapons.shots);
    await dom('#shoptabs button[data-v="range"]');
    await dom('#shopbody button[data-do="range"]');
    await page.waitForFunction(() => window.__NH.range.active && window.__NH.player.onGround, null, { timeout: 120000 });
    await page.evaluate(() => { const g = window.__NH, r = g.range; for (const t of r.targets) { t.up = 60; t.hit = false; } r.next = 999; g.rig.mode = 1; g.weapons.equip('m4a1', true); const it = g.loadouts[0].item('m4a1'); it.mode = 1; g.weapons.refresh(); });
    await waitFrames(3);
    await page.mouse.down({ button: 'right' });
    for (let k = 0; k < 2; k++) { await page.evaluate(() => { const g = window.__NH, t = g.range.targets[2], c = g.camera.position; g.rig.yaw = Math.atan2(t.x - c.x, t.z - c.z); g.rig.pitch = Math.atan2(t.y - c.y, Math.hypot(t.x - c.x, t.z - c.z)); }); await waitFrames(2); }
    await shot('range');
    await fireOnce();
    await page.mouse.up({ button: 'right' });
    const rng = await page.evaluate(() => { const g = window.__NH; const r = { score: g.range.score, hits: g.range.hits, kind: g.weapons.hit.kind, wanted: g.police.wanted, district: document.getElementById('district').textContent, money: g.money }; g.range.time = 0.05; g.rig.mode = 0; return r; });
    await page.waitForFunction(() => !window.__NH.range.active, null, { timeout: 120000 });
    await waitFrames(2);
    const out = await page.evaluate(() => { const g = window.__NH; return { money: g.money, best: g.progress.range && g.progress.range.best, y: Math.round(g.player.pos.y), state: g.state, safe: !!g.weapons.safe }; });
    log(`range: ${JSON.stringify(rng)} -> ${JSON.stringify(out)}, ${await page.evaluate(() => window.__NH.weapons.shots) - shotsBefore} shot(s)`);
    check(rng.score > 0 && rng.hits === 1 && rng.wanted === 0 && /range/i.test(rng.district), `a hit on the range does not score (${JSON.stringify(rng)})`);
    check(out.money === rng.money + rng.score && out.best === rng.score && out.y < 100 && !out.safe, `the range does not pay out and let the player go (${JSON.stringify(out)})`);
    await page.evaluate(() => { const g = window.__NH; g.settings.people = 1; g.settings.traffic = 1; });

    // ---------------------------------------------------------------- weather and disasters
    // (lib/weather_checks.mjs: the state changes over time and between places, rain wets
    // the road and lowers grip, snow settles and melts, each of the six disasters starts
    // with a warning, harms a parked car or street furniture, and ends)
    await weatherChecks(page, { check, log, shot: null });

    await checkSaves(page, T);

    // progress is saved: save from the pause menu (the result shows there), reload, Continue
    await page.evaluate(() => { window.__NH.money = 12345; });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__NH.state === 'paused', null, { timeout: 60000 });
    await page.click('#pausemenu button[data-act="save"]', { force: true, timeout: 60000 });
    await page.waitForFunction(() => { try { return !!localStorage.getItem('sbs.save.v1'); } catch (e) { return true; } }, null, { timeout: 60000 })
        .catch(() => problems.push('Save game did not write to localStorage'));
    const note = await page.evaluate(() => document.getElementById('pausenote').textContent);
    check(/saved/i.test(note), `Save game shows no result in the pause menu ("${note}")`);
    // what was saved is put where an earlier version of the game (Neon Harbor) kept it,
    // and the new keys are removed: after the reload the game must find it again
    const oldKeys = await page.evaluate(() => {
        const g = window.__NH;
        g.state = 'stopped'; g.stopped = true;            // (so that closing the page saves nothing new)
        const save = localStorage.getItem('sbs.save.v1'), settings = localStorage.getItem('sbs.settings.v1');
        for (const k of Object.keys(localStorage)) if (k.startsWith('sbs.')) localStorage.removeItem(k);
        localStorage.setItem('neonharbor.save.v1', save); localStorage.setItem('neonharbor.settings.v1', settings);
        return { save: (save || '').length, settings: (settings || '').length, left: Object.keys(localStorage).filter((k) => k.startsWith('sbs.')).length };
    });
    await page.reload({ timeout: 240000 });
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 240000 });
    const canContinue = await page.evaluate(() => !document.getElementById('btn-continue').classList.contains('hidden'));
    const stored = await page.evaluate(() => { try { return (localStorage.getItem('sbs.save.v1') || '').length; } catch (e) { return -1; } });
    log(`after reload: save of ${stored} characters, Continue ${canContinue ? 'shown' : 'hidden'} (saved before the reload: "${note}")`);
    const mig = await page.evaluate(() => ({ mark: localStorage.getItem('sbs.migrated'), settings: (localStorage.getItem('sbs.settings.v1') || '').length, old: (localStorage.getItem('neonharbor.save.v1') || '').length }));
    log(`old keys: ${JSON.stringify(oldKeys)} -> ${JSON.stringify(mig)}`);
    check(oldKeys.save > 100 && oldKeys.left === 0 && stored === oldKeys.save && mig.mark === '1' && mig.settings > 50 && mig.old === oldKeys.save, `a save under the old keys was not migrated (${JSON.stringify(oldKeys)} -> ${stored}, ${JSON.stringify(mig)})`);
    // the second start does not detect again, and the change made by hand is still there
    const kept = await page.evaluate(() => { const g = window.__NH, s = g.settings; return { dd: s.drawDistance, byHand: !!(s.manual && s.manual.drawDistance), quality: s.quality, note: document.getElementById('titlenote').textContent, said: g.tuner.said.length, ms: s.device && s.device.ms }; });
    log(`second start: ${JSON.stringify(kept)}`);
    check(kept.dd === 900 && kept.byHand && kept.quality === 'low', `a setting changed by hand did not survive the reload (${JSON.stringify(kept)})`);
    check(kept.said === 0 && kept.note === '' && kept.ms > 0, `the second start detected the device again (${JSON.stringify(kept)})`);
    if (!canContinue) problems.push('no Continue button after saving and reloading');
    else {
        await page.click('#btn-continue', { force: true, timeout: 60000 });
        await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 60000 });
        const money = await page.evaluate(() => window.__NH.money);
        log(`continued with $${money}`);
        check(money === 12345, `saved money not restored (${money})`);
        const guns = await page.evaluate(() => { const g = window.__NH, L = g.loadouts[g.who], it = L.inv.m4a1; return { n: L.count(), cur: L.current, optic: it && it.att.optic, muzzle: it && it.att.muzzle, have: it && it.have.optic.length, mag: it && it.mag, ammo: L.ammo['556'], armour: L.armour, hp: L.health, mesh: g.weapons.gun.geometry.attributes.position.count, best: g.progress.range && g.progress.range.best }; });
        log(`continued with ${JSON.stringify(guns)}`);
        check(guns.n >= 12 && guns.cur === 'm4a1' && guns.optic === 'acog' && guns.muzzle === 'suppressor' && guns.have === 2 && guns.armour === 100 && guns.ammo > 0 && guns.mesh > 1500 && guns.best > 0, `guns, attachments, ammunition and armour did not come back from the save (${JSON.stringify(guns)})`);
    }

    // crimes and the four characters: one check per crime (it can be committed and has its
    // consequence), the police response, the record, the character wheel, switching,
    // saving and loading (web/test/lib/crime_checks.mjs; on their own: web/test/crimes.mjs)
    if (await page.evaluate(() => window.__NH.state === 'playing')) {
        await page.setViewportSize({ width: 960, height: 540 });
        await waitFrames(2);
        await crimeChecks({ page, check, log, shot, waitFrames, shots: true });
    } else problems.push('crimes and characters: the game was not being played, so they were not checked');

    // buildings: walking in, the stairs, doors and windows, the car dealer, the walk-in gun store, a
    // window shot out, a car through a shop front, a collapse, fire (lib/buildings_checks.mjs)
    if (await page.evaluate(() => window.__NH.state === 'playing')) await buildingChecks(page, { waitFrames, shot, log, check });

    // a lost graphics context: a clear message, the loop stops, no errors
    const lost = await page.evaluate(async () => {
        const g = window.__NH, gl = g.renderer.getContext();
        const ext = gl.getExtension('WEBGL_lose_context');
        if (!ext) return { skipped: true };
        ext.loseContext();
        await new Promise((r) => setTimeout(r, 1500));
        const f0 = g.stats.frames;
        await new Promise((r) => setTimeout(r, 1500));
        return { shown: !document.getElementById('fatal').classList.contains('hidden'), text: document.getElementById('fataltext').textContent, stopped: g.stats.frames === f0 };
    });
    log(`lost context: ${JSON.stringify(lost)}`);
    if (!lost.skipped) check(lost.shown && lost.stopped, `losing the graphics context was not handled (${JSON.stringify(lost)})`);

    // a phone: only a touch screen. The game has no touch controls and must say so.
    if (which === 'chromium') {
        await page.close();
        const phone = await browser.newContext({ viewport: { width: 800, height: 400 }, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36' });
        const pp = await phone.newPage();
        pp.on('console', (m) => { if (m.type() === 'error') problems.push(`console error (phone): ${m.text()}`); });
        pp.on('pageerror', (e) => problems.push(`page error (phone): ${e.message}`));
        await pp.goto(pathToFileURL(html).href);
        await pp.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 240000 });
        const touch = await pp.evaluate(() => { const el = document.getElementById('touchnote'); return { text: el ? el.textContent : '', only: window.__NH && window.__NH.tuner.info.touchOnly, tier: window.__NH && window.__NH.settings.device.base }; });
        log(`touch-only device: ${JSON.stringify(touch)}`);
        check(touch.only && /keyboard and mouse or a gamepad/.test(touch.text) && /no touch controls/.test(touch.text), `a touch-only device is not told what the game needs (${JSON.stringify(touch)})`);
        await phone.close();
    }
} catch (e) {
    problems.push(`test step failed: ${e.message}`);
} finally {
    await browser.close();
    clearTimeout(deadline);
}
if (problems.length) {
    console.error(`[smoke ${which}] FAILED`);
    for (const p of problems) console.error('  - ' + p);
    exitCode = 1;
} else log('passed');
process.exit(exitCode);
