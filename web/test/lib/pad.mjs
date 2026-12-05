// Shared by the controller tests (gamepad.mjs, gamepad_more.mjs): a browser whose list of pads
// (navigator.getGamepads) hands the game a standard pad that the test presses, and the helpers
// to press it. Playwright cannot press a gamepad, so the page's list is replaced by an init
// script; the game reads it exactly as it reads a real one. The pad's motor records what it is
// asked to do (window.__rumbles).
//   const T = await openPad({ city, out });  T.page, T.check(ok, what), T.tap(i), T.mtap(i), T.hold(i, ms) ...
//   await T.done()   prints the table of checks and exits (1 on any failure or page error)
// Everything waits on the game's own frames and state, not on the clock: one frame of the
// software-drawn game can take a second.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
export const HTML = path.resolve(process.env.NH_HTML || path.join(here, '..', '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
export const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
export const XBOX = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)';
export const PS = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)';

export async function openPad(opts = {}) {
    if (!fs.existsSync(HTML)) { console.error(`${HTML} is missing: node web/build.mjs --lite`); process.exit(2); }
    const name = opts.name || 'gamepad';
    const out = opts.out || null;
    if (out) fs.mkdirSync(out, { recursive: true });
    const playwright = require('playwright');
    const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await context.addInitScript((id) => {
        const pad = window.__pad = { axes: [0, 0, 0, 0], buttons: new Array(17).fill(0), id, connected: true };
        window.__rumbles = [];
        const motor = { type: 'dual-rumble', effects: ['dual-rumble'], playEffect(type, p) { window.__rumbles.push({ type, ...p, t: performance.now() }); return Promise.resolve('complete'); }, reset() { return Promise.resolve('complete'); } };
        const obj = {
            index: 0, mapping: 'standard', timestamp: 0, vibrationActuator: motor,
            get id() { return pad.id; }, get connected() { return pad.connected; },
            get axes() { return pad.axes.slice(); },
            get buttons() { return pad.buttons.map((v) => ({ pressed: v > 0.5, touched: v > 0, value: v })); },
        };
        navigator.getGamepads = () => [pad.connected ? obj : null, null, null, null];
    }, XBOX);
    const page = await context.newPage();
    const errors = [], rows = [];
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon|net::ERR/.test(m.text())) { errors.push(m.text().slice(0, 300)); console.log('[console]', m.text().slice(0, 300)); } });
    page.on('pageerror', (e) => { errors.push(e.message); console.log('[pageerror]', e.message); });
    let part = '';
    const T = { page, browser, errors, rows, out };
    T.part = (p) => { part = p; console.log(`\n-- ${p}`); };
    T.check = (ok, what) => { rows.push({ part, ok: !!ok, what }); console.log(ok ? 'ok  ' : 'FAIL', what); return !!ok; };
    T.note = (what) => { rows.push({ part, ok: null, what }); console.log('    ', what); };
    T.read = (fn, arg) => page.evaluate(fn, arg);
    T.frames = () => page.evaluate(() => (window.__NH && window.__NH.stats ? window.__NH.stats.frames : 0));
    T.waitFrames = async (n) => { const f0 = await T.frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { polling: 50, timeout: 600000 }); };
    T.until = (fn, ms = 60000, arg = null) => page.waitForFunction(fn, arg, { polling: 100, timeout: ms }).then(() => true, () => false);
    T.btn = (i, v) => page.evaluate(([i, v]) => { window.__pad.buttons[i] = v; }, [i, v]);
    T.axis = (i, v) => page.evaluate(([i, v]) => { window.__pad.axes[i] = v; }, [i, v]);
    T.release = () => page.evaluate(() => { window.__pad.buttons.fill(0); window.__pad.axes = [0, 0, 0, 0]; });
    T.shot = async (n) => { if (!out) return; await T.waitFrames(3); await page.screenshot({ path: path.join(out, n + '.jpg'), type: 'jpeg', quality: 88, timeout: 300000 }); console.log('shot', n); };
    // A tap. A round trip from the test to the page takes several of the game's frames: longer
    // than the 350 ms after which a press of Back, B or the d-pad counts as held. So the page lets
    // go itself as soon as the game has read the press once: in play just after the pad is read, on
    // a menu just after the menu has read it. The game's edges are counted on the way (window.__edges).
    T.hook = () => page.evaluate(() => {
        const g = window.__NH;
        if (g.__tapHooked) return;
        g.__tapHooked = true;
        window.__edges = {};
        const I = g.input, poll = I.poll, pm = g.ui.padMenu;
        I.poll = function () {
            const r = poll.call(this);
            for (const e of this.edges) window.__edges[e] = (window.__edges[e] || 0) + 1;
            const t = window.__tapOnce;
            if (t && !t.menu && !t.phone && this.padRaw.buttons[this.padPerm.indexOf(t.i)] > 0.5) { window.__pad.buttons[t.i] = 0; window.__tapOnce = null; }
            return r;
        };
        // (the phone reads the pad itself, after the game has: a tap for it is let go when the phone has read it)
        if (g.phone && g.phone.pad) { const pp = g.phone.pad; g.phone.pad = function (dt, input) { const first = this.padPrev === -1; const r = pp.call(this, dt, input); const t = window.__tapOnce; if (t && t.phone && !first && window.__pad.buttons[t.i] > 0.5) { window.__pad.buttons[t.i] = 0; window.__tapOnce = null; } return r; }; }
        g.ui.padMenu = function (gp, dt) { const had = !!this.padPrev && !!this.current; const r = pm.call(this, gp, dt); const t = window.__tapOnce, b = gp && gp.buttons[t ? t.i : 0]; if (t && t.menu && had && b && (b.pressed || b.value > 0.5)) { window.__pad.buttons[t.i] = 0; window.__tapOnce = null; } return r; };
    });
    T.tap = async (i, menu = false) => {
        await T.hook();
        await page.evaluate(([i, menu]) => { window.__tapOnce = { i, menu: menu === true, phone: menu === 'phone' }; window.__pad.buttons[i] = 1; }, [i, menu]);
        await page.waitForFunction(() => !window.__tapOnce, null, { polling: 20, timeout: 30000 }).catch(() => page.evaluate((i) => { window.__pad.buttons[i] = 0; window.__tapOnce = null; }, i));
        await T.waitFrames(2);
    };
    T.mtap = (i) => T.tap(i, true);
    T.ptap = (i) => T.tap(i, 'phone');
    // a press seen by exactly one animation frame of the page (the binding screen watches the pad there)
    T.rtap = async (i) => { await page.evaluate((i) => new Promise((res) => { window.__pad.buttons[i] = 1; requestAnimationFrame(() => { window.__pad.buttons[i] = 0; requestAnimationFrame(() => res()); }); }), i); await T.waitFrames(2); };
    // a button held until the game says so (or for `frames` of the game), then let go
    T.holdUntil = async (i, fn, ms = 20000, arg = null) => { await T.hook(); await T.btn(i, 1); const ok = await T.until(fn, ms, arg); await T.btn(i, 0); await T.waitFrames(2); return ok; };
    T.holdMs = async (i, ms) => { await T.hook(); await T.btn(i, 1); await page.waitForTimeout(ms); await T.waitFrames(2); await T.btn(i, 0); await T.waitFrames(3); };
    T.edges = () => page.evaluate(() => ({ ...(window.__edges || {}) }));
    T.edge = async (name, since) => ((await T.edges())[name] || 0) - ((since && since[name]) || 0);
    T.focusText = () => page.evaluate(() => { const a = document.activeElement; return a && a !== document.body ? (a.getAttribute('aria-label') || a.textContent || a.id || a.tagName).trim().slice(0, 60) : ''; });
    // the d-pad (or, with key: true, an arrow key) pressed until the focus is on an element that matches
    // the selector (and, when given, whose text matches the pattern), at most n presses
    T.focusIs = (sel, text = '') => page.evaluate(([sel, text]) => { const el = document.activeElement; return !!el && el !== document.body && el.matches(sel) && (!text || new RegExp(text, 'i').test(el.textContent)); }, [sel, text]);
    T.padTo = async (dir, sel, text = '', n = 40, key = false) => {
        const arrow = { 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' }[dir];
        const path = [];
        for (let k = 0; k < n; k++) {
            if (await T.focusIs(sel, text)) return true;
            path.push(await T.focusText());
            if (key) { await page.keyboard.press(arrow); await T.waitFrames(1); } else await T.mtap(dir);
        }
        if (await T.focusIs(sel, text)) return true;
        console.log(`   (the focus went: ${path.concat(await T.focusText()).join(' > ')})`);
        return false;
    };
    T.boot = async (city = '') => {
        await page.goto(pathToFileURL(HTML).href + (city && city !== 'miami' ? `?city=${city}` : ''));
        await page.waitForFunction(() => (window.__NH_started && window.__NH && window.__NH.state === 'title') || (document.getElementById('fatal') && !document.getElementById('fatal').classList.contains('hidden')), null, { polling: 300, timeout: 900000 });
        const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText.slice(0, 400)));
        if (fatal) throw new Error('start-up error screen: ' + fatal);
        await page.evaluate(() => { const g = window.__NH, s = g.settings; Object.assign(s, { quality: 'low', resScale: 0.5, shadows: false, autoRes: false, dynRes: 'off', drawDistance: 350, traffic: 0.2, people: 0.4, slowmo: 'off' }); g.applySettings(); });
        await T.waitFrames(8);
    };
    // into play from the title menu with the pad alone: the d-pad to Play, A
    T.playFromTitle = async () => {
        await page.evaluate(() => { const b = document.getElementById('btn-play'); if (b) b.focus(); });
        await T.mtap(B.A);
        const ok = await T.until(() => window.__NH.state === 'playing', 600000);
        await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } g.input.wantLock = false; g.input.releasing = true; if (document.exitPointerLock) document.exitPointerLock(); if (g.police) g.police.wanted = 0; });
        await T.waitFrames(8);
        await T.hook();
        return ok;
    };
    T.done = async () => {
        T.part('the page');
        T.check(errors.length === 0, `no errors in the console (${errors.length}${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''})`);
        await browser.close();
        const fails = rows.filter((r) => r.ok === false);
        console.log(`\n==== ${name}: ${rows.filter((r) => r.ok).length} passed, ${fails.length} failed`);
        let p = '';
        for (const r of rows) { if (r.part !== p) { p = r.part; console.log(`  [${p}]`); } console.log(`    ${r.ok === null ? 'note' : r.ok ? 'pass' : 'FAIL'}  ${r.what}`); }
        console.log(fails.length ? `\n${fails.length} FAILED:\n  ${fails.map((r) => r.what).join('\n  ')}` : '\nall held');
        process.exit(fails.length ? 1 : 0);
    };
    return T;
}
export const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
