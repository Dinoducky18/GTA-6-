// The play-through: the game played the way a person plays it. Playwright drives the built
// file with real key presses, mouse moves and clicks only; nothing here sets the game's
// state (page.evaluate is used to READ what the game shows, never to change it), and a
// screenshot is taken at every step, to be looked at.
//
//   node web/build.mjs && node web/build.mjs --lite
//   node web/test/playthrough.mjs                      the full build, 1280 x 720, the settings the game chose
//   node web/test/playthrough.mjs --build lite         the build without the asset pack
//   node web/test/playthrough.mjs --quality medium     Very low, Low, Medium, High: chosen in the Settings screen
//   node web/test/playthrough.mjs --size 1920x1080
//   node web/test/playthrough.mjs --legs title,foot    only these parts of the route (--list names them)
//   node web/test/playthrough.mjs --free               a browser that refuses to capture the mouse
//
// The mouse: a real browser captures the pointer when Play is clicked, and so does this
// one. In headless Chromium the moves of a captured pointer arrive in pairs that cancel
// out, which a real mouse does not do, so while the pointer is captured the mouse's moves
// are sent as the browser's own "mousemove" events with the movement a real mouse reports;
// keys, buttons, the wheel and every move of a free pointer (menus, the map) are
// Playwright's. With --free the page is opened in a browser that refuses the capture (the
// game then turns the view with the plain mouse, as it does for a player whose browser
// refuses) and every move is Playwright's.
//
// Pictures go to web/test/shots/playthrough/<build>-<quality>-<size>/ (not kept in git); the
// list of what was found is web/test/playthrough.md.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LEGS } from './lib/playthrough_legs.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : def; };
const flag = (name) => args.includes(`--${name}`);
if (flag('list')) { for (const l of LEGS) console.log(`${l.name.padEnd(12)} ${l.what}`); process.exit(0); }

const build = opt('build', 'full');
const quality = opt('quality', 'auto');
const [W, H] = opt('size', '1280x720').split('x').map(Number);
const lock = !flag('free');
const only = opt('legs', '').split(',').filter(Boolean);
const skips = opt('skip', '').split(',').filter(Boolean);       // parts of a leg to leave out (a leg says which it knows: guns has 'wheel')
const html = path.resolve(opt('dist', path.join(here, '..', 'dist')), build === 'lite' ? 'SBS-SandboxSimulator-lite.html' : 'SBS-SandboxSimulator.html');       // (--dist: another folder with the built files)
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs${build === 'lite' ? ' --lite' : ''} first`); process.exit(2); }
const tag = `${build}-${quality}-${W}x${H}${lock ? '' : '-free'}`;
const outDir = path.resolve(opt('out', path.join(here, 'shots', 'playthrough', tag)));
fs.mkdirSync(outDir, { recursive: true });

const t00 = Date.now();
const log = (s) => console.log(`[${String(Math.round((Date.now() - t00) / 1000)).padStart(5)}s] ${s}`);
const failures = [], notes = [], shotList = [];

// ---------------------------------------------------------------- one browser, one page
async function open(ctx) {
    const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
    const context = await browser.newContext({ viewport: { width: W, height: H }, acceptDownloads: true });
    if (!lock) {
        // a browser that refuses to capture the mouse (see the head of this file)
        await context.addInitScript(() => {
            HTMLCanvasElement.prototype.requestPointerLock = function () { return Promise.reject(new DOMException('The mouse is not captured in this browser', 'NotSupportedError')); };
        });
    }
    if (ctx.pad) {
        // a gamepad: Playwright has no way to press one, so the browser's own list of pads
        // (navigator.getGamepads) hands the game a standard pad whose buttons and sticks the
        // leg sets; the game reads it exactly as it reads a real one
        await context.addInitScript(() => {
            const pad = window.__pad = { axes: [0, 0, 0, 0], buttons: new Array(17).fill(0) };
            const obj = { id: 'Play-through pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0, get axes() { return pad.axes.slice(); }, get buttons() { return pad.buttons.map((v) => ({ pressed: v > 0.5, touched: v > 0, value: v })); } };
            navigator.getGamepads = () => [obj, null, null, null];
        });
    }
    if (ctx.storage) await context.addInitScript((items) => { try { if (!localStorage.getItem('__pt_seeded')) { for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v); localStorage.setItem('__pt_seeded', '1'); } } catch (e) { /* none */ } }, ctx.storage);
    const page = await context.newPage();
    // While the pointer is captured, headless Chromium holds it at the window's corner and
    // answers every button event with a move back to that corner: a press anywhere else is
    // followed by a jump of the view that no real mouse makes. So the mouse is parked in the
    // corner before a button or the wheel is used while the game has the pointer.
    {
        const m = page.mouse, down = m.down.bind(m), up = m.up.bind(m), wheel = m.wheel.bind(m), move = m.move.bind(m);
        const park = async () => { if (await page.evaluate(() => !!document.pointerLockElement)) await move(0, 0); };
        m.down = async (o) => { await park(); return down(o); };
        m.up = async (o) => { await park(); return up(o); };
        m.wheel = async (dx, dy) => { await park(); return wheel(dx, dy); };
    }
    ctx.browser = browser; ctx.context = context; ctx.page = page;
    ctx.problems = [];
    const problem = (p) => { ctx.problems.push(p); log(`  PROBLEM ${p}`); };
    page.on('pageerror', (e) => problem(`page error: ${e.message}\n${(e.stack || '').split('\n').slice(0, 6).join('\n')}`));
    page.on('console', (m) => { if (m.type() === 'error') problem(`console error: ${m.text().slice(0, 1500)}`); });
    page.on('crash', () => { ctx.crashed = true; ctx.problems.push('the page crashed (out of memory?)'); });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 600000 });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal}`);
    return page;
}

// ---------------------------------------------------------------- what a leg is given
function makeCtx(leg) {
    const ctx = { W, H, build, quality, lock, leg: leg.name, log, n: 0, pad: !!leg.pad, skips: (n) => skips.includes(n) };
    const dir = path.join(outDir, leg.name);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    ctx.dir = dir;
    // READ what the game shows (never change it)
    ctx.read = (fn, arg) => ctx.page.evaluate(fn, arg);
    ctx.frames = () => ctx.page.evaluate(() => window.__NH.stats.frames);
    // so many frames of the game later (the game's error screen ends the leg at once). One
    // call into the page: while frames take seconds the page answers only between them, so
    // every extra question costs a frame.
    const waitIn = async ({ n, src, arg }) => {
        const g = window.__NH, f0 = g.stats.frames;
        while (g.stats.frames < f0 + n && !g.stopped) await new Promise((r) => setTimeout(r, 15));
        if (g.stopped) return { stopped: (document.getElementById('fatal').innerText || '').slice(0, 600) };
        return { value: src ? (0, eval)(`(${src})`)(arg) : null };
    };
    ctx.wait = async (n = 1) => {
        const r = await ctx.page.evaluate(waitIn, { n, src: null, arg: null });
        if (r.stopped !== undefined) throw new Error(`the game stopped with its error screen: ${r.stopped}`);
    };
    // so many frames later, and then read (a function of the page, given one argument): one call
    ctx.waitRead = async (n, fn, arg) => {
        const r = await ctx.page.evaluate(waitIn, { n, src: fn.toString(), arg: arg === undefined ? null : arg });
        if (r.stopped !== undefined) throw new Error(`the game stopped with its error screen: ${r.stopped}`);
        return r.value;
    };
    ctx.until = async (fn, arg, timeout = 300000) => { try { await ctx.page.waitForFunction(fn, arg, { timeout, polling: 100 }); return true; } catch (e) { return false; } };
    ctx.shot = async (name) => {
        const file = path.join(dir, `${String(++ctx.n).padStart(2, '0')}-${name}.png`);
        // (a menu's panel fades in over a fifth of a second, and a paused game's frames take no time: the picture waits for the fade)
        try { await ctx.page.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.playState === 'running' && a.effect && Number.isFinite(a.effect.getComputedTiming().endTime)).map((a) => a.finished.catch(() => null))), new Promise((r) => setTimeout(r, 1500))]).then(() => null)); } catch (e) { /* the picture is taken as it is */ }
        try { await ctx.page.screenshot({ path: file, timeout: 180000 }); shotList.push(path.relative(outDir, file)); } catch (e) { log(`  (no picture ${name}: ${e.message.split('\n')[0]})`); }
        return file;
    };
    ctx.check = (ok, what) => { if (!ok) { failures.push(`${leg.name}: ${what}`); log(`  FAIL ${what}`); } return !!ok; };
    ctx.note = (what) => { notes.push(`${leg.name}: ${what}`); log(`  note: ${what}`); };
    // ---- the keyboard
    ctx.down = (code) => ctx.page.keyboard.down(code);
    ctx.up = (code) => ctx.page.keyboard.up(code);
    // a key pressed and let go, held for at least one frame of the game
    ctx.tap = async (code, frames = 1) => { await ctx.page.keyboard.down(code); await ctx.wait(frames); await ctx.page.keyboard.up(code); await ctx.wait(1); };
    ctx.hold = async (codes, frames) => { const list = [].concat(codes); for (const c of list) await ctx.page.keyboard.down(c); await ctx.wait(frames); for (const c of list.reverse()) await ctx.page.keyboard.up(c); };
    ctx.holdUntil = async (codes, fn, arg, timeout = 300000) => { const list = [].concat(codes); for (const c of list) await ctx.page.keyboard.down(c); const ok = await ctx.until(fn, arg, timeout); for (const c of list.reverse()) await ctx.page.keyboard.up(c); return ok; };
    // ---- the mouse
    ctx.mx = W / 2; ctx.my = H / 2;
    ctx.locked = () => ctx.page.evaluate(() => !!document.pointerLockElement);
    ctx.moveTo = async (x, y, steps = 4) => { ctx.mx = x; ctx.my = y; await ctx.page.mouse.move(x, y, { steps }); };
    // the mouse moved by so many pixels (turning the view, pointing on a wheel)
    ctx.moveBy = async (dx, dy, steps = 4) => {
        // captured: the browser's own event, with the movement a real mouse reports (one call: is it captured, and the move)
        const sent = await ctx.page.evaluate(({ dx, dy, steps }) => {
            const el = document.pointerLockElement;
            if (!el) return false;
            for (let i = 0; i < steps; i++) el.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, movementX: dx / steps, movementY: dy / steps, clientX: innerWidth / 2, clientY: innerHeight / 2 }));
            return true;
        }, { dx, dy, steps });
        if (sent) return;
        // (kept inside the window: back to the middle first when the edge is near)
        if (ctx.mx + dx < 20 || ctx.mx + dx > W - 20 || ctx.my + dy < 20 || ctx.my + dy > H - 20) { await ctx.page.mouse.move(W / 2, H / 2); ctx.mx = W / 2; ctx.my = H / 2; await ctx.wait(1); }
        ctx.mx += dx; ctx.my += dy;
        await ctx.page.mouse.move(ctx.mx, ctx.my, { steps });
    };
    // A click on a button that ends a screen and gives the pointer back to the game. The
    // mouse is parked in the window's corner at once: headless Chromium holds a captured
    // pointer there, and capturing it anywhere else is answered with a jump to the corner
    // that turns the view (no real mouse does that).
    ctx.clickBack = async (selector) => { await ctx.page.click(selector); await ctx.page.mouse.move(0, 0); ctx.mx = 0; ctx.my = 0; };
    ctx.click = async (button = 'left', frames = 2) => { await ctx.page.mouse.down({ button }); await ctx.wait(frames); await ctx.page.mouse.up({ button }); await ctx.wait(1); };
    ctx.scroll = async (dy) => { await ctx.page.mouse.wheel(0, dy); await ctx.wait(1); };
    // ---- the gamepad (only in a leg that asks for one): a button held or let go, a stick moved
    ctx.padButton = (i, v) => ctx.page.evaluate(({ i, v }) => { window.__pad.buttons[i] = v; }, { i, v });
    ctx.padAxis = (i, v) => ctx.page.evaluate(({ i, v }) => { window.__pad.axes[i] = v; }, { i, v });
    ctx.padTap = async (i, frames = 2) => { await ctx.padButton(i, 1); await ctx.wait(frames); await ctx.padButton(i, 0); await ctx.wait(2); };
    // ---- what is on screen
    ctx.visible = (sel) => ctx.page.evaluate((sel) => { const el = document.querySelector(sel); if (!el) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05 && !el.closest('.hidden'); }, sel);
    ctx.text = (sel) => ctx.page.evaluate((sel) => { const el = document.querySelector(sel); return el ? (el.innerText || el.textContent || '').trim() : null; }, sel);
    // the HUD's texts, for the log
    ctx.hud = () => ctx.page.evaluate(() => {
        const t = (id) => { const el = document.getElementById(id); return el && el.offsetParent !== null && +getComputedStyle(el).opacity > 0.05 ? (el.innerText || '').trim().replace(/\s+/g, ' ') : ''; };
        const g = window.__NH;
        return { state: g.state, mode: g.mode, msg: t('msg'), big: t('bigmsg'), hint: t('hint'), crime: t('crimehint'), subs: t('subs'), mission: t('mission'), toasts: t('toasts'), money: t('money'), stars: document.querySelectorAll('#stars .on').length, wanted: g.police ? g.police.wanted : 0, district: t('district'), clock: t('clock'), nav: t('navline'), weapon: t('wname'), ammo: t('wammo'), vname: t('vname'), radio: t('radio') };
    });
    // where the player is and what they are in
    ctx.where = () => ctx.page.evaluate(() => {
        const g = window.__NH, p = g.playerPos(), v = g.vehicle;
        return { x: +p.x.toFixed(1), y: +p.y.toFixed(1), z: +p.z.toFixed(1), mode: g.mode, yaw: +g.rig.yaw.toFixed(3), pitch: +g.rig.pitch.toFixed(3), speed: v && g.mode === 'drive' ? +(v.speed || v.vel.length()).toFixed(1) : +(Math.hypot(g.player.vel ? g.player.vel.x : 0, g.player.vel ? g.player.vel.z : 0)).toFixed(1), vehicle: v && g.mode === 'drive' ? (v.name || v.kind || v.type) : null, hp: g.player.health !== undefined ? Math.round(g.player.health) : null, hour: +g.hour.toFixed(2) };
    });
    // Elements of the screen that run out of the window or over each other (a person would
    // call it overflowing or overlapping text).
    // (in a window smaller than a person plays in, nothing is said of the layout: the small
    // window is for the legs where the look does not matter)
    ctx.layout = (sels) => (W < 900 ? Promise.resolve({ off: [], over: [], clipped: [] }) : ctx.layoutOf(sels));
    ctx.layoutOf = (sels) => ctx.page.evaluate((sels) => {
        const out = { off: [], over: [], clipped: [] };
        const boxes = [];
        for (const sel of sels) {
            for (const el of document.querySelectorAll(sel)) {
                if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') continue;
                const r = el.getBoundingClientRect();
                if (r.width < 2 || r.height < 2 || +getComputedStyle(el).opacity < 0.05) continue;
                const name = sel + (el.id && !sel.includes(el.id) ? `#${el.id}` : '');
                if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.off.push(`${name} [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`);
                if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflowX !== 'visible' && getComputedStyle(el).overflowX !== 'auto' && getComputedStyle(el).overflowX !== 'scroll' && el.tagName !== 'CANVAS') out.clipped.push(`${name} (${el.scrollWidth} wide in ${el.clientWidth})`);
                boxes.push({ name, r, el });
            }
        }
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
            const a = boxes[i], b = boxes[j];
            if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
            const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
            if (w > 4 && h > 4) out.over.push(`${a.name} over ${b.name} by ${Math.round(w)} x ${Math.round(h)}`);
        }
        return out;
    }, sels);
    return ctx;
}

// From the page's first picture to the game being played: the title screen, the quality
// chosen in Settings as a player would, Play.
async function toPlay(ctx, how = 'play') {
    const { page } = ctx;
    if (quality !== 'auto') {
        await page.click('#titlemenu button[data-act="settings"]');
        await page.waitForSelector('#settings:not(.hidden)');
        await page.click('#settingstabs button[data-tab="Picture"]');
        const sel = page.locator('#settingsform select').first();
        await sel.selectOption(quality);
        await ctx.wait(2);
        // a level the game was not started with: "Restart now" builds the island for it, as the settings say
        const needs = await page.evaluate(() => { const r = document.getElementById('restartrow'); return !!r && !r.classList.contains('hidden') && r.offsetParent !== null; });
        if (needs) {
            log(`  ${quality}: the settings ask for a restart: "Restart now"`);
            await Promise.all([page.waitForNavigation({ timeout: 600000 }).catch(() => null), page.click('#restartrow button')]);
            await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 900000 });
            await ctx.wait(3);
            const got = await page.evaluate(() => ({ quality: window.__NH.settings.quality, state: window.__NH.state, restart: !!window.__NH.ui.restartNeeded }));
            if (got.quality !== quality || got.state !== 'title' || got.restart) { failures.push(`${ctx.leg}: after "Restart now" on the title screen the game is not at ${quality} on its title screen (${JSON.stringify(got)})`); log(`  FAIL after the restart: ${JSON.stringify(got)}`); }
        } else {
            await page.click('#settings button[data-act="back"]');
            await page.waitForSelector('#title:not(.hidden)');
        }
    }
    await page.click(how === 'continue' ? '#btn-continue' : '#btn-play');
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 600000 });
    await ctx.wait(3);
}

// ---------------------------------------------------------------- the legs
const legs = LEGS.filter((l) => (only.length ? only.includes(l.name) : !l.optional));
if (only.length) for (const n of only) if (!LEGS.some((l) => l.name === n)) { console.error(`no leg called ${n} (--list names them)`); process.exit(2); }
log(`play-through: ${tag}, legs: ${legs.map((l) => l.name).join(', ')}`);
const results = [];
for (const leg of legs) {
    const ctx = makeCtx(leg);
    ctx.toPlay = (how) => toPlay(ctx, how);
    ctx.reopen = async (storage) => { try { await ctx.browser.close(); } catch (e) { /* gone */ } if (storage) ctx.storage = storage; await open(ctx); };
    const t0 = Date.now(), before = failures.length;
    log(`== ${leg.name}: ${leg.what}`);
    try {
        await open(ctx);
        await leg.run(ctx);
        // what the game's own performance report says of the leg (read, not changed)
        try { const rep = await ctx.page.evaluate(() => (window.__NH && window.__NH.perf && window.__NH.state !== 'title' ? window.__NH.perfReport() : '')); const lines = rep.split('\n'), m = lines.filter((l) => /^Frames measured|^Picture |^Graphics memory/.test(l)); if (m.length) log(`  ${m.join(' | ')}`); { const gm = lines.findIndex((l) => /^Graphics memory/.test(l)); if (gm >= 0 && /\(OVER\)/.test(lines[gm])) log(`  graphics memory by kind: ${lines.slice(gm + 1, gm + 9).map((l) => l.trim()).join(' | ')}`); } const a = lines.findIndex((l) => /^Average script time/.test(l)); if (a >= 0) log(`  script time by part: ${lines.slice(a + 1, a + 8).map((l) => l.trim()).join(' | ')}`); const k = lines.findIndex((l) => /^Long frames recorded/.test(l)); if (k >= 0) log(`  ${lines.slice(k, k + 5).map((l) => l.trim()).join(' | ')}`); } catch (e) { /* no page */ }
    } catch (e) {
        failures.push(`${leg.name}: stopped: ${e.message.split('\n')[0]}`);
        log(`  STOPPED ${e.stack || e}`);
        try { await ctx.shot('stopped'); } catch (e2) { /* no page */ }
    }
    for (const p of ctx.problems || []) failures.push(`${leg.name}: ${p.split('\n')[0]}`);
    try { await ctx.browser.close(); } catch (e) { /* gone */ }
    results.push({ leg: leg.name, secs: Math.round((Date.now() - t0) / 1000), failed: failures.length - before });
    log(`== ${leg.name} done in ${Math.round((Date.now() - t0) / 1000)} s, ${failures.length - before} failure(s)`);
}
fs.writeFileSync(path.join(outDir, 'result.json'), JSON.stringify({ tag, results, failures, notes, shots: shotList }, null, 1));
log(`pictures: ${outDir}`);
if (notes.length) { console.log('\nNotes:'); for (const n of notes) console.log(`  - ${n}`); }
if (failures.length) { console.log(`\n${failures.length} FAILURE(S):`); for (const f of failures) console.log(`  - ${f}`); process.exit(1); }
console.log('\nplay-through: all checks passed');
