// The minigun: in the catalogue, in every character's hands from the start (also from an old save),
// 100,000 rounds in it, and it fires 50,000 rounds a minute whatever the frame rate: the trigger is a
// real mouse button held down; the rounds are counted against the game's own clock.
//
//   node web/build.mjs --lite && node web/test/minigun.mjs        (NH_SHOTS=dir for pictures)

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
const shots = process.env.NH_SHOTS ? path.resolve(process.env.NH_SHOTS) : '';
if (shots) fs.mkdirSync(shots, { recursive: true });
const log = (...a) => console.log('[minigun]', ...a);
const problems = [];
const check = (ok, what) => { if (!ok) { problems.push(what); log('FAIL', what); } else log('ok  ', what); };
const deadline = setTimeout(() => { console.error('[minigun] timed out'); process.exit(3); }, 40 * 60 * 1000);

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    const ev = (fn, a) => page.evaluate(fn, a);
    await ev(() => { const g = window.__NH; g.player.vel && g.player.vel.set(0, 0, 0); if (g.mode !== 'foot' && g.exitVehicle) g.exitVehicle(true); });
    await page.waitForFunction(() => window.__NH.mode === 'foot', null, { timeout: 120000 }).catch(() => {});

    // (the player is on foot and in control: not swimming, knocked down, in a car sequence or frozen by a crime)
    await page.waitForFunction(() => window.__NH.weapons.armed(), null, { timeout: 180000 }).catch(async () => { log('never armed:', JSON.stringify(await ev(() => { const g = window.__NH, p = g.player; return { state: g.state, mode: g.mode, swim: p.swimming, knock: p.knock, down: g.weapons.down, seq: g.people && g.people.seq.active, freeze: g.crimes && g.crimes.freeze }; }))); });
    const info = await ev(() => {
        const g = window.__NH, L = g.loadouts.map((l) => ({ has: l.has('minigun'), mag: l.item('minigun') && l.item('minigun').mag, ammo: l.ammo.belt }));
        g.weapons.equip('minigun', true);
        return { L, name: g.weapons.stats.name, rpm: g.weapons.stats.rpm, mag: g.weapons.stats.mag, auto: g.weapons.stats.auto, reserve: g.weapons.reserve(), cur: g.loadouts[g.who].current };
    });
    log(JSON.stringify(info));
    check(info.L.every((l) => l.has && l.mag === 100000), 'every character has the minigun with 100,000 rounds in it');
    check(info.rpm === 50000 && info.auto && info.mag === 100000 && info.cur === 'minigun', `50000 rpm, automatic, 100000 in the magazine (${info.rpm}, ${info.mag})`);
    check(info.reserve >= 100000, `and a reserve behind it (${info.reserve})`);

    // hold the trigger for a few seconds of game time and count
    for (const slow of [1, 0.1]) {
        // (the game's own time slowed to a tenth: frames of 20 ms of game time, as at 50 frames a second)
        await ev((k) => { const g = window.__NH; g.timeScale = k === 1 ? 0 : k; }, slow);
        await page.mouse.move(480, 270);
        // (the click that captures the mouse does not fire: as in play, the pointer is captured first, by one click)
        await page.mouse.down(); await page.mouse.up();
        await page.waitForFunction(() => !!document.pointerLockElement || window.__NH.input.lockFailed, null, { timeout: 30000 }).catch(() => {});
        const snap = () => ev(() => { const g = window.__NH; return { t: g.realTime, shots: g.weapons.shots, mag: g.weapons.item().mag, f: g.stats.frames }; });
        const first = await snap();
        await page.mouse.down();
        // (counted from the frame of the first round to a frame while the button is still down: the time the test takes to press and let go is not the gun's)
        await page.waitForFunction((n) => window.__NH.weapons.shots > n, first.shots, { timeout: 600000 });
        const r0 = await snap();
        await page.waitForFunction((t0) => window.__NH.realTime - t0 >= 4, r0.t, { timeout: 600000 });
        log('four seconds in:', JSON.stringify(await ev(() => { const g = window.__NH, w = g.weapons; return { armed: w.armed(), fire: g.input.state.fire, cool: +w.cool.toFixed(3), shots: w.shots }; })));
        const r1 = await snap();
        await page.mouse.up();
        const dt = r1.t - r0.t, n = r1.shots - r0.shots, rpm = n / dt * 60, fps = (r1.f - r0.f) / dt;
        log(`held ${dt.toFixed(2)} s of game time at ${fps.toFixed(1)} frames a second: ${n} rounds, ${rpm.toFixed(0)} a minute, ${r0.mag - r1.mag} out of the magazine`);
        check(rpm > 47000 && rpm < 53000, `about 50,000 rounds a minute at ${fps.toFixed(1)} frames a second (${rpm.toFixed(0)})`);
        check(r0.mag - r1.mag === n, 'the magazine goes down by the rounds fired');
        check(r1.mag > 90000 && r1.mag < 100000, 'never reloads');
        if (shots && slow === 1) { await page.mouse.down(); await ev(() => new Promise((r) => setTimeout(r, 1500))); await page.screenshot({ path: path.join(shots, 'minigun_firing.png') }); await page.mouse.up(); }
    }
    await ev(() => { window.__NH.timeScale = 0; });
    const hud = await ev(() => ({ mag: document.getElementById('wmag').textContent, res: document.getElementById('wres').textContent, name: document.getElementById('wname').textContent, overflow: (() => { const e = document.getElementById('wmag'), p = document.getElementById('weapon'); return e.getBoundingClientRect().right > p.getBoundingClientRect().right + 1; })() }));
    log(JSON.stringify(hud));
    check(/\d{5,6}/.test(hud.mag) && !hud.overflow, 'the magazine count fits the weapon panel');
    if (shots) await page.screenshot({ path: path.join(shots, 'minigun_hud.png') });
    if (problems.length) { console.error('[minigun] FAILED\n  - ' + problems.join('\n  - ')); code = 1; } else log('passed');
} catch (e) { console.error('[minigun] the test itself failed:', e.message); code = 1; }
finally { clearTimeout(deadline); await browser.close(); }
process.exit(code);
