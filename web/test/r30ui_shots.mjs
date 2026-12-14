// Round 30 (sbs-r30-ui): pictures of the screens web/test/uishots.mjs does not take, and checks of the interface
// rules of this round.
//
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 900 node web/test/r30ui_shots.mjs [width height] [--out dir]
//
// Pictures: the phone, a store's menu, the settings' Accessibility section, the HUD with the largest text, two
// prompts and a subtitle at once, low health with the damage trail, the colour-blind markers, the pause menu's
// key strip with a gamepad. Checks (exit code 1 on a failure):
//   1. two prompts and the subtitles never overlap (their boxes are compared)
//   2. a prompt asked for on every second frame does not flicker (the line stays written)
//   3. the settings' sections are grouped (Graphics, Gameplay, Sound, Controls, Interface) and each says what it is for
//   4. the preset cards change the quality level, and the arrow keys reach them
//   5. Text size changes the root size; the HUD's corner boxes stay inside the window and apart at 720p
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
// --plain: only the pictures that an older build can take as well (the phone, a store, the pause menu, a hurt player
// with a subtitle), none of the checks: for the "before" pictures
const plain = args.includes('--plain');
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const out = path.resolve(opt('out', path.join(here, 'shots', 'r30ui', 'after', `extra_${W}x${H}`)));
fs.mkdirSync(out, { recursive: true });
const deadline = setTimeout(() => { console.error('[r30ui] timed out'); process.exit(3); }, 14 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let code = 0;
const log = (...a) => console.log('[r30ui]', ...a);
const check = (ok, what) => { if (!ok) { code = 1; console.log(`[r30ui] FAIL ${what}`); } else console.log(`[r30ui] ok   ${what}`); };
try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    page.on('pageerror', (e) => { console.error('[r30ui] page error:', e.message); code = 1; });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH.state === 'title', null, { timeout: 400000, polling: 250 });
    await page.waitForFunction(() => !window.__NH.tuner || !window.__NH.tuner.bench, null, { timeout: 180000 }).catch(() => {});
    await page.evaluate(() => { const g = window.__NH; Object.assign(g.settings, { quality: 'low', resScale: 0.6, shadows: false, autoRes: false, weather: 'clear' }); g.ui.changed('all'); g.ui.buildSettings(); if (g.tuner) g.tuner.tick = () => {}; g.noDraw = true; });
    const frames = () => page.evaluate(() => window.__NH.stats.frames);
    const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 300000 }); };
    const shot = async (name) => {
        await page.evaluate(async () => { const g = window.__NH; g.noDraw = false; g.pauseDraw = 3; const f0 = g.stats.frames; await new Promise((r) => { const t = () => (g.stats.frames >= f0 + 2 ? r() : setTimeout(t, 30)); t(); }); });
        await page.screenshot({ path: path.join(out, `${name}.png`), timeout: 120000 });
        await page.evaluate(() => { window.__NH.noDraw = true; });
        log(`${name}.png`);
    };

    // ---- 3, 4: the settings
    if (!plain) {
    await page.evaluate(() => document.querySelector('#titlemenu button[data-act="settings"]').click());
    await page.waitForTimeout(400);
    const groups = await page.evaluate(() => Array.from(document.querySelectorAll('#settingstabs .tabgroup')).map((e) => e.textContent));
    check(['Graphics', 'Gameplay', 'Sound', 'Controls', 'Interface'].every((g) => groups.includes(g)), `the settings are grouped (${groups.join(', ')})`);
    const descs = await page.evaluate(() => { const u = window.__NH.ui, out = []; for (const b of document.querySelectorAll('#settingstabs button')) { u.settingsTab(b.dataset.tab, true); out.push([b.dataset.tab, document.getElementById('settingsdesc').textContent.length]); } u.settingsTab('Picture', true); return out; });
    check(descs.every(([, n]) => n > 20), `every section says what it is for (${descs.filter(([, n]) => n <= 20).map(([t]) => t).join(', ') || 'all'})`);
    const cards = await page.evaluate(() => { document.querySelector('.preset[data-preset="medium"]').click(); const g = window.__NH; return { q: g.settings.quality, on: document.querySelector('.preset.on') && document.querySelector('.preset.on').dataset.preset, focus: document.activeElement && document.activeElement.dataset.preset }; });
    check(cards.q === 'medium' && cards.on === 'medium' && cards.focus === 'medium', `a preset card sets the level and keeps the focus (${JSON.stringify(cards)})`);
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(100);
    const f2 = await page.evaluate(() => document.activeElement && document.activeElement.dataset.preset);
    check(f2 === 'high', `the right arrow moves to the next card (${f2})`);
    await page.evaluate(() => { document.querySelector('.preset[data-preset="low"]').click(); });
    await page.waitForTimeout(300);
    await shot('settings_picture_presets');
    await page.evaluate(() => window.__NH.ui.settingsTab('Accessibility'));
    await page.waitForTimeout(300);
    await shot('settings_accessibility');
    // the pad's glyphs on the key strip
    await page.evaluate(() => document.body.classList.add('pad-active'));
    await page.evaluate(() => window.__NH.ui.settingsTab('Sound'));
    await page.waitForTimeout(300);
    await shot('settings_sound_pad');
    await page.evaluate(() => document.body.classList.remove('pad-active'));
    // ---- 5: text size
    const r1 = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    await page.evaluate(() => { const g = window.__NH; g.settings.uiText = 1.3; g.ui.changed('uiText'); });
    const r2 = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    check(Math.abs(r2 / r1 - 1.3) < 0.02, `Largest text makes the root size 1.3 times (${r1} px -> ${r2} px)`);
    await page.evaluate(() => document.querySelector('#settings button[data-act="back"]').click());
    }

    // ---- play
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 60000 });
    await page.evaluate(() => { const g = window.__NH; g.hour = 15; g.money = 12500; g.input.wantLock = false; });
    await page.keyboard.down('KeyW'); await page.waitForTimeout(2000); await page.keyboard.up('KeyW');
    await page.evaluate(() => { const g = window.__NH, p = g.playerPos(); g.nav.setWaypoint(p.x + 420, p.z - 380, 'Waypoint'); g.police.wanted = 1; });
    await page.waitForTimeout(1200);
    if (!plain) {
    await shot('hud_text_largest');
    const boxes = await page.evaluate(() => {
        const r = (id) => { const e = document.getElementById(id); if (!e || e.offsetParent === null) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
        return { map: r('mapcorner'), speedo: r('vehicle'), top: r('topright'), compass: r('compass'), w: innerWidth, h: innerHeight };
    });
    const inside = (b) => !b || (b.l >= -1 && b.t >= -1 && b.r <= boxes.w + 1 && b.b <= boxes.h + 1);
    const apart = (a, b) => !a || !b || a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t;
    check(inside(boxes.map) && inside(boxes.speedo) && inside(boxes.top), `with the largest text the HUD's corners stay in the window (${JSON.stringify(boxes)})`);
    check(apart(boxes.map, boxes.speedo) && apart(boxes.compass, boxes.top), 'and apart from each other');
    await page.evaluate(() => { const g = window.__NH; g.settings.uiText = 1; g.ui.changed('uiText'); });

    // ---- 1: two prompts and a subtitle at once
    await page.evaluate(() => {
        const g = window.__NH;
        // (asked for on every frame, as the game's systems do: the place's prompt by a system, the crime's by crimes.prompt)
        window.__r30 = { perfName: 'r30 prompts', update() { g.ui.hint('E: start the race (Ocean Drive sprint)'); } };
        g.systems.push(window.__r30);
        window.__r30p = g.crimes.prompt; g.crimes.prompt = function (game) { game.ui.crimeHint('G: siphon petrol from this car'); this.offers.length = 0; };
        g.ui.subtitle('Not that way. Take the bridge, then we lose them in the port.', 30, 'Marta');
        g.police.wanted = 0;
    });
    await waitFrames(4);
    const stack = await page.evaluate(() => {
        const r = (id) => { const b = document.getElementById(id).getBoundingClientRect(); return { t: b.top, b: b.bottom, l: b.left, r: b.right }; };
        return { hint: r('hint'), crime: r('crimehint'), subs: r('subs'), lines: document.getElementById('hud').dataset.prompts };
    });
    const over = (a, b) => !(a.b <= b.t + 0.5 || b.b <= a.t + 0.5);
    // (the moves are 200 ms transitions: wait for them to end)
    await page.waitForTimeout(500);
    const stack2 = await page.evaluate(() => { const r = (id) => { const b = document.getElementById(id).getBoundingClientRect(); return { t: b.top, b: b.bottom }; }; return { hint: r('hint'), crime: r('crimehint'), subs: r('subs') }; });
    check(stack.lines === '3' && !over(stack2.hint, stack2.crime) && !over(stack2.crime, stack2.subs) && !over(stack2.hint, stack2.subs), `two prompts and a subtitle do not overlap (${JSON.stringify(stack2)})`);
    await shot('hud_two_prompts_subtitle');
    await page.evaluate(() => { const g = window.__NH; g.systems.splice(g.systems.indexOf(window.__r30), 1); g.crimes.prompt = window.__r30p; g.ui.subtitle(''); });
    }
    // ---- 2: a prompt asked for on every second frame only
    if (!plain) {
    const flick = await page.evaluate(async () => {
        const g = window.__NH, el = document.getElementById('hint');
        const sys = { perfName: 'r30 test', update() { if (g.stats.frames & 1) g.ui.hint('E: every second frame'); } };
        g.systems.push(sys);
        let empty = 0, n = 0;
        const f0 = g.stats.frames;
        await new Promise((res) => { const t = () => { if (g.stats.frames > f0 + 2) { n++; if (!el.textContent) empty++; } if (g.stats.frames >= f0 + 40) res(); else requestAnimationFrame(t); }; t(); });
        g.systems.splice(g.systems.indexOf(sys), 1);
        return { empty, n };
    });
    check(flick.n > 5 && flick.empty === 0, `a prompt asked for on every second frame stays on screen (${flick.empty} of ${flick.n} looks found it empty)`);
    }
    // ---- low health, the trail, a subtitle in a solid box, colour-blind markers
    await page.evaluate(() => {
        const g = window.__NH, v = g.vehicle; if (v) v.vel.set(0, 0, 0); g.exitVehicle(true);
        const w = g.weapons; w.health = 90; w.armour = 40;
    });
    await waitFrames(3);
    await page.evaluate(() => { const g = window.__NH, w = g.weapons; w.damagePlayer(55, g.player.pos.x + 20, g.player.pos.z + 5); g.settings.subBg = 'solid'; g.settings.subSize = 1.4; g.settings.cbMarkers = true; g.ui.changed('subBg'); g.ui.changed('subSize'); g.ui.changed('cbMarkers'); g.ui.subtitle('You are hurt. Find a hospital or eat something.', 30, 'Marta'); });
    // (a frame takes most of a second here: the trail's transition is looked for on the frame after the hit)
    const trail = await page.evaluate(async () => {
        const g = window.__NH, f0 = g.stats.frames;
        await new Promise((r) => { const t = () => (g.stats.frames > f0 ? r() : requestAnimationFrame(t)); t(); });
        const tr = document.getElementById('hptrail'); if (!tr) return { an: [] };
        const an = tr.getAnimations().map((a) => ({ p: a.transitionProperty, d: a.effect.getTiming().delay }));
        return { an, bar: document.getElementById('hpbar').style.transform };
    });
    if (!plain) check(trail.an.some((a) => a.p === 'transform' && a.d >= 300), `the damage trail drains after a moment (${JSON.stringify(trail)})`);
    await page.waitForTimeout(250);
    await shot('hud_hurt_trail_cb_subtitle');
    await page.evaluate(() => { const g = window.__NH; g.settings.subBg = 'soft'; g.settings.subSize = 1; g.ui.changed('subBg'); g.ui.changed('subSize'); g.ui.subtitle(''); g.weapons.health = 100; });
    // ---- the phone
    await page.keyboard.press('KeyT');
    await page.waitForFunction(() => window.__NH.phone.isOpen, null, { timeout: 30000 });
    await page.waitForTimeout(900);
    await shot('phone');
    await page.keyboard.press('KeyT');
    await page.waitForFunction(() => !window.__NH.phone.isOpen, null, { timeout: 30000 });
    // ---- a store's menu
    const st = await page.evaluate(() => { const g = window.__NH, S = g.stores; if (!S || !S.sites || !S.sites.length) return false; return S.open(S.sites[0]); });
    if (st) { await page.waitForTimeout(600); await shot('store_menu'); await page.evaluate(() => window.__NH.panel.close()); }
    else log('(no store to open in this edition)');
    // ---- the pause menu with the key strip, and the colour-blind map
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__NH.state === 'paused', null, { timeout: 60000 });
    await page.waitForTimeout(600);
    await shot('pause_cb_markers');
    await page.evaluate(() => { const g = window.__NH; g.settings.cbMarkers = false; g.ui.changed('cbMarkers'); });
} catch (e) { console.error('[r30ui] failed:', e.message); code = 1; } finally { await browser.close(); clearTimeout(deadline); }
console.log(code ? '[r30ui] FAILED' : '[r30ui] passed');
process.exit(code);
