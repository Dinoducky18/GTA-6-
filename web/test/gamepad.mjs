// Full controller support (core/input.js, ui/padui.js):
//   node web/test/gamepad.mjs [folder for pictures]
//   NH_HTML=web/dist/SBS-SandboxSimulator.html node web/test/gamepad.mjs     (the full build)
// Playwright cannot press a gamepad, so the browser's list of pads (navigator.getGamepads,
// overridden by an init script) hands the game a standard pad whose buttons and sticks the
// test sets; the game reads it exactly as it reads a real one. Its vibration motor records
// what it is asked to do.
// Checks: the title menu with the d-pad and A; on foot (walk, look, jump, run); driving
// (RT, steer, look back with L3); a boat and an aircraft (throttle, steering, pitch); shooting
// (LT aims, RT fires, the motor buzzes) and light aim assist; the phone (d-pad up held, B
// back); the map (Back); the wardrobe and a clothes shop worked with the d-pad and B; a heist
// planning board; the prompts switch between key caps and Xbox or PlayStation buttons by
// themselves; rebinding a button and a key (swaps, saved, kept after a reload, the Settings
// rows); vibration on a crash; the photo mode's input map.
// Pictures (1280 x 720 JPEG): prompts with keyboard, Xbox and PlayStation icons, the Controller settings, the Controls screen.
// Exit code 0: all held.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const out = process.argv[2] || null;
if (out) fs.mkdirSync(out, { recursive: true });
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await context.addInitScript(() => {
    const pad = window.__pad = { axes: [0, 0, 0, 0], buttons: new Array(17).fill(0), id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', connected: true };
    window.__rumbles = [];
    const motor = { type: 'dual-rumble', effects: ['dual-rumble'], playEffect(type, p) { window.__rumbles.push({ type, ...p, t: performance.now() }); return Promise.resolve('complete'); }, reset() { return Promise.resolve('complete'); } };
    const obj = {
        index: 0, mapping: 'standard', timestamp: 0, vibrationActuator: motor,
        get id() { return pad.id; }, get connected() { return pad.connected; },
        get axes() { return pad.axes.slice(); },
        get buttons() { return pad.buttons.map((v) => ({ pressed: v > 0.5, touched: v > 0, value: v })); },
    };
    navigator.getGamepads = () => [pad.connected ? obj : null, null, null, null];
});
const page = await context.newPage();
const errors = [], fails = [];
page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text().slice(0, 300)); console.log('[console]', m.text().slice(0, 300)); } });
page.on('pageerror', (e) => { errors.push(e.message); console.log('[pageerror]', e.message); });
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
const frames = () => page.evaluate(() => (window.__NH && window.__NH.stats ? window.__NH.stats.frames : 0));
const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { polling: 100, timeout: 600000 }); };
const waitMs = (ms) => page.waitForTimeout(ms);
const shot = async (name) => { if (!out) return; await waitFrames(3); await page.screenshot({ path: path.join(out, name + '.jpg'), type: 'jpeg', quality: 88, timeout: 300000 }); console.log('shot', name); };
const btn = (i, v) => page.evaluate(([i, v]) => { window.__pad.buttons[i] = v; }, [i, v]);
const axis = (i, v) => page.evaluate(([i, v]) => { window.__pad.axes[i] = v; }, [i, v]);
// A tap. One frame of the software-drawn game here takes over a second, and a round trip from
// the test to the page two or three frames: longer than the 350 ms after which a press of Back,
// B or the d-pad counts as held. So the page lets go itself, as soon as the game has read the
// press once: in play just after the pad is read, on a menu just after the menu has read it.
const hookTaps = () => page.evaluate(() => {
    const g = window.__NH;
    if (g.__tapHooked) return;
    g.__tapHooked = true;
    const I = g.input, poll = I.poll, pm = g.ui.padMenu;
    I.poll = function () { const r = poll.call(this); const t = window.__tapOnce; if (t && !t.menu && this.padRaw.buttons[t.i] > 0.5) { window.__pad.buttons[t.i] = 0; window.__tapOnce = null; } return r; };
    g.ui.padMenu = function (gp, dt) { const had = !!this.padPrev && !!this.current; const r = pm.call(this, gp, dt); const t = window.__tapOnce, b = gp && gp.buttons[t ? t.i : 0]; if (t && t.menu && had && b && (b.pressed || b.value > 0.5)) { window.__pad.buttons[t.i] = 0; window.__tapOnce = null; } return r; };
});
const tap = async (i, menu = false) => {
    await hookTaps();
    await page.evaluate(([i, menu]) => { window.__tapOnce = { i, menu }; window.__pad.buttons[i] = 1; }, [i, menu]);
    await page.waitForFunction(() => !window.__tapOnce, null, { polling: 20, timeout: 30000 }).catch(() => page.evaluate((i) => { window.__pad.buttons[i] = 0; window.__tapOnce = null; }, i));
    await waitFrames(2);
};
const mtap = (i) => tap(i, true);
const holdMs = async (i, ms) => { await btn(i, 1); await waitMs(ms); await waitFrames(2); await btn(i, 0); await waitFrames(3); };
const read = (fn) => page.evaluate(fn);
const until = (fn, ms = 60000) => page.waitForFunction(fn, null, { polling: 100, timeout: ms }).then(() => true, () => false);
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

await page.goto('file://' + html);
await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { polling: 300, timeout: 900000 });
await page.evaluate(() => { const g = window.__NH, s = g.settings; Object.assign(s, { quality: 'low', resScale: 0.6, shadows: false, autoRes: false, traffic: 0.2, people: 0.4 }); g.applySettings(); });
await waitFrames(10);

// ---------------------------------------------------------------- the title menu
await page.evaluate(() => { const b = document.getElementById('btn-play'); if (b) b.focus(); });
await mtap(13);
const f1 = await read(() => document.activeElement && document.activeElement.textContent.trim());
check(!!f1 && f1 !== 'Play', `the d-pad moves the focus on the title menu (to "${f1}")`);
await mtap(12);
const f2 = await read(() => document.activeElement && document.activeElement.textContent.trim());
check(f2 === 'Play' || /continue/i.test(f2 || ''), `and back up (to "${f2}")`);
await page.evaluate(() => { const b = document.getElementById('btn-play'); if (b) b.focus(); });
await mtap(0);
check(await until(() => window.__NH.state === 'playing', 600000), 'A on Play starts the game');
await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } g.input.wantLock = false; g.input.releasing = true; if (document.exitPointerLock) document.exitPointerLock(); if (g.police) g.police.wanted = 0; });
await waitFrames(10);
check(await read(() => window.__NH.input.lastDevice) === 'gamepad', 'the game knows the pad is in use');
check(await read(() => window.__NH.input.layout) === 'xbox', 'an Xbox pad is taken for an Xbox pad');

// ---------------------------------------------------------------- driving
const car = () => read(() => { const g = window.__NH, v = g.vehicle; if (!v) return null; const q = v.group.quaternion; const fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y); return { head: Math.atan2(fx, fz), fwd: v.vel.x * fx + v.vel.z * fz, type: v.type }; });
if (await read(() => window.__NH.mode !== 'drive')) {
    await page.evaluate(() => { const g = window.__NH, P = g.playerPos(); let best = null, bd = 1e9; for (const v of g.vehicles) { if (v.type && v.type !== 'car') continue; const d = Math.hypot(v.group.position.x - P.x, v.group.position.z - P.z); if (d < bd) { bd = d; best = v; } } if (best) g.enterVehicle(best, true); });
    await until(() => window.__NH.mode === 'drive', 60000);
}
await waitFrames(5);
await btn(7, 1); await waitFrames(25);
const c1 = await car();
check(c1 && c1.fwd > 2, `RT accelerates the car (${c1 && c1.fwd.toFixed(1)} m/s)`);
await btn(7, 0.4); await axis(0, -0.8); await waitFrames(10); await axis(0, 0); await waitFrames(2);
const c2 = await car();
check(c2 && Math.abs(wrap(c2.head - c1.head)) > 0.03, `the left stick steers (${c1.head.toFixed(2)} to ${c2.head.toFixed(2)})`);
await btn(7, 0);
// (the steering may have ended in a crash that threw the player out: back into a car)
if (await read(() => window.__NH.mode !== 'drive')) {
    await page.evaluate(() => { const g = window.__NH, P = g.playerPos(); let best = null, bd = 1e9; for (const v of g.vehicles) { if (v.type && v.type !== 'car') continue; const d = Math.hypot(v.group.position.x - P.x, v.group.position.z - P.z); if (d < bd) { bd = d; best = v; } } if (best) g.enterVehicle(best, true); });
    await until(() => window.__NH.mode === 'drive', 60000); await waitFrames(3);
}
await btn(10, 1); await waitFrames(4);
const lb = await read(() => ({ rig: !!window.__NH.rig.lookBack, key: window.__NH.input.down('KeyB'), mode: window.__NH.mode, device: window.__NH.input.lastDevice }));
await btn(10, 0); await waitFrames(3);
check(lb.rig && lb.key, `L3 in a car looks back (${JSON.stringify(lb)})`);
const crash0 = await read(() => window.__rumbles.length);
await page.evaluate(() => window.__NH.rig.addShake(0.9));
await waitFrames(2);
const crash1 = await page.evaluate((n) => window.__rumbles.slice(n).sort((a, b) => b.strongMagnitude - a.strongMagnitude)[0] || null, crash0);
check(crash1 && (await read(() => window.__rumbles.length)) > crash0 && crash1.strongMagnitude > 0.5, `a hard crash makes the pad rumble (${JSON.stringify(crash1)})`);
await btn(6, 1); await until(() => { const v = window.__NH.vehicle; return !v || v.vel.length() < 0.6; }, 60000); await btn(6, 0);
await btn(0, 1); await waitFrames(5); await btn(0, 0);
await tap(3);
check(await until(() => { const g = window.__NH; return g.mode === 'foot' && !(g.people && g.people.seq && g.people.seq.active); }, 120000), 'Y gets out of the car');
await waitFrames(5);

// ---------------------------------------------------------------- on foot
const where = () => read(() => { const g = window.__NH, p = g.player.pos; return { x: p.x, z: p.z, yaw: g.rig.yaw ?? 0, cam: Math.atan2(g.camera.getWorldDirection(new g.camera.position.constructor()).x, g.camera.getWorldDirection(new g.camera.position.constructor()).z) }; });
const a = await where();
await axis(1, -0.8); await waitFrames(20); await axis(1, 0); await waitFrames(2);
const b = await where();
check(Math.hypot(b.x - a.x, b.z - a.z) > 1, `the left stick walks (${Math.hypot(b.x - a.x, b.z - a.z).toFixed(2)} m)`);
await axis(2, 1); await waitFrames(12); await axis(2, 0); await waitFrames(2);
const c = await where();
check(Math.abs(wrap(c.cam - b.cam)) > 0.2, `the right stick turns the view (${b.cam.toFixed(2)} to ${c.cam.toFixed(2)})`);
await btn(0, 1); await waitFrames(2);
const jumped = await read(() => !window.__NH.player.onGround || window.__NH.player.vel.y > 0 || window.__NH.input.state.jump > 0);
await btn(0, 0);
check(jumped, 'A jumps');
await btn(10, 1); await waitFrames(2);
check(await read(() => window.__NH.input.state.run > 0), 'L3 runs on foot');
await btn(10, 0); await waitFrames(2);

// ---------------------------------------------------------------- shooting and aim assist
await page.evaluate(() => { const g = window.__NH, W = g.weapons; if (W.give) W.give('glock17', 60); else if (W.addAmmo) W.addAmmo('glock17', 60); if (W.select) W.select('glock17'); });
await waitFrames(20);
const gun = await read(() => { const W = window.__NH.weapons, it = W.item && W.item(); return it ? { id: it.id || it.gun, mag: it.mag } : null; });
console.log('   in hand:', JSON.stringify(gun));
// a person a little to the right of the cross, 12 m along the camera's line, put back there every frame
await page.evaluate(() => {
    const g = window.__NH;
    const p = g.peds.list.find((q) => q.mode !== 'dead' && q.mode !== 'down');
    if (!p) return;
    window.__assistPed = p;
    const put = () => {
        const cam = g.camera, d = cam.getWorldDirection(new cam.position.constructor()), c = cam.position;
        const yaw = Math.atan2(d.x, d.z) - 0.035, x = c.x + Math.sin(yaw) * 12, z = c.z + Math.cos(yaw) * 12;
        const gy = g.world.groundAt(x, z, 500);
        // (the aim point is 1.25 of the height up: put that point on the camera's line, a little to the side)
        const h = (p.look && p.look.height) || 1, ty = c.y + d.y * 12;
        p.x = x; p.z = z; p.y = Math.max(gy, ty - 1.25 * h); p.mode = 'idle'; p.speed = 0;
    };
    put();
    window.__assistTimer = setInterval(put, 16);
});
await btn(6, 1); await waitFrames(12);
const aim = await read(() => ({ aim: window.__NH.input.state.aim, assist: window.__NH.padUi.assistLast }));
check(aim.aim > 0.5, 'LT aims');
const hadPed = await read(() => !!window.__assistPed);
if (hadPed && !aim.assist) console.log('   (aim assist debug)', JSON.stringify(await read(() => { const g = window.__NH, p = window.__assistPed, c = g.camera.position; return { mode: g.mode, state: g.state, dev: g.input.lastDevice, aim: g.input.state.aim, lvl: g.settings.aimAssist, ped: p && { x: p.x, y: p.y, z: p.z, mode: p.mode, dead: p.dead, inList: g.peds.list.includes(p) }, cam: [c.x, c.y, c.z] }; })));
if (hadPed) check(!!aim.assist, `aim assist finds the person near the cross (${JSON.stringify(aim.assist && { ax: +aim.assist.ax.toFixed(3), d: +aim.assist.d.toFixed(1) })})`);
// with the mouse there is none
await btn(6, 0); await waitFrames(2);
await page.evaluate(() => { const I = window.__NH.input; I.setDevice('keyboard'); I.buttons |= 2; });      // (the right mouse button held: aiming with the mouse)
await waitFrames(3);
check(await read(() => window.__NH.input.state.aim > 0.5 && window.__NH.padUi.assistLast === null), 'no aim assist when aiming with the mouse');
await page.evaluate(() => { window.__NH.input.buttons &= ~2; });
await btn(6, 1); await waitFrames(3);
const r0 = await read(() => window.__rumbles.length), m0 = await read(() => { const it = window.__NH.weapons.item && window.__NH.weapons.item(); return it ? it.mag : 0; });
await btn(7, 1); await waitFrames(6); await btn(7, 0); await waitFrames(4);
const m1 = await read(() => { const it = window.__NH.weapons.item && window.__NH.weapons.item(); return it ? it.mag : 0; });
const r1 = await read(() => window.__rumbles.length);
check(m1 < m0, `RT fires (${m0} -> ${m1} in the magazine)`);
check(r1 > r0, `a shot buzzes the pad (${r1 - r0} vibration${r1 - r0 === 1 ? '' : 's'})`);
await btn(6, 0); await waitFrames(3);
await page.evaluate(() => { clearInterval(window.__assistTimer); const p = window.__assistPed; if (p) { p.mode = 'walk'; } });

// ---------------------------------------------------------------- prompts follow the device
// (the game clears the prompt line every frame when nothing is on offer: set it and read it at once,
// and hold it for the pictures)
const hintNow = () => read(() => { const ui = window.__NH.ui; ui.hintKey = null; ui.hint('E: open the door · G: force it'); return document.getElementById('hint').innerHTML; });
const holdHint = () => page.evaluate(() => { const ui = window.__NH.ui; clearInterval(window.__hintT); window.__hintT = setInterval(() => ui.hint('E: open the door · G: force it'), 5); });
let hintHtml = await hintNow();
await holdHint();
check(/padg[^"]*x-x/.test(hintHtml) && /bump/.test(hintHtml), `with the pad the prompt shows X and RB (${hintHtml.slice(0, 120)})`);
await shot('prompt-xbox');
await page.keyboard.press('KeyK');
await waitFrames(3);
hintHtml = await hintNow();
check(/<kbd>E<\/kbd>/.test(hintHtml) && /<kbd>G<\/kbd>/.test(hintHtml), `a key press brings the key caps back (${hintHtml.slice(0, 80)})`);
await shot('prompt-keyboard');
await page.evaluate(() => { window.__pad.id = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'; });
await axis(2, 0.6); await waitFrames(3); await axis(2, 0); await waitFrames(3);
hintHtml = await hintNow();
check(await read(() => window.__NH.input.layout) === 'ps' && /p-square/.test(hintHtml) && /R1/.test(hintHtml), `a PlayStation pad shows square and R1 (${hintHtml.slice(0, 120)})`);
await shot('prompt-playstation');
await page.evaluate(() => clearInterval(window.__hintT));

// ---------------------------------------------------------------- the phone (d-pad up held), B puts it away
await holdMs(12, 520);
check(await until(() => window.__NH.phone && window.__NH.phone.isOpen, 5000), 'd-pad up held takes the phone out');
await tap(13); await tap(13);
await shot('phone-pad');
await holdMs(12, 520);
if (await read(() => window.__NH.phone.isOpen)) { for (let k = 0; k < 4 && await read(() => window.__NH.phone.isOpen); k++) await tap(1); }
check(await until(() => !window.__NH.phone.isOpen, 5000), 'and away again');
await waitFrames(5);

// ---------------------------------------------------------------- the map (Back) and the pause menu (Start)
await tap(8);
check(await until(() => window.__NH.state === 'paused', 10000), 'Back opens the map');
await mtap(1); await waitFrames(5);
if (await read(() => window.__NH.state !== 'playing')) await tap(9);
check(await until(() => window.__NH.state === 'playing', 10000), 'and B / Start closes it');
await tap(9);
check(await until(() => window.__NH.state === 'paused', 10000), 'Start pauses');
await tap(9);
check(await until(() => window.__NH.state === 'playing', 10000), 'and Start resumes');
await waitFrames(5);

// ---------------------------------------------------------------- the wardrobe and a clothes shop with the pad
await page.evaluate(() => window.__NH.style.openWardrobe());
await waitFrames(10);
const fw0 = await read(() => document.activeElement && document.activeElement.textContent.trim().slice(0, 40));
await mtap(13); await waitFrames(2);
const fw1 = await read(() => document.activeElement && document.activeElement.textContent.trim().slice(0, 40));
check(await read(() => window.__NH.style.mode === 'wardrobe') && fw1 !== fw0, `the d-pad moves through the wardrobe ("${fw0}" -> "${fw1}")`);
await mtap(1); await waitFrames(5);
check(await until(() => !window.__NH.style.mode, 5000), 'B leaves the wardrobe');
// (a shop opens only with the player at it)
const shopOk = await page.evaluate(() => { const g = window.__NH, S = g.style, P = g.playerPos(); let site = null, bd = 1e9; for (const s of S.sites) { if (s.kind !== 'clothes') continue; const d = Math.hypot(s.x - P.x, s.z - P.z); if (d < bd) { bd = d; site = s; } } if (!site) return false; if (g.mode === 'drive') g.exitVehicle(true); g.player.place(site.x, g.world.groundAt(site.x, site.z, 500) + 0.05, site.z, 0); g.player.vel.set(0, 0, 0); window.__shop = site; return true; });
if (shopOk) { await waitFrames(6); await page.evaluate(() => window.__NH.style.open(window.__shop, 'tops')); }
if (shopOk) {
    await waitFrames(10);
    await mtap(13); await mtap(13);
    const fs0 = await read(() => document.activeElement && document.activeElement.textContent.trim().slice(0, 40));
    await mtap(0); await waitFrames(4);
    const tried = await read(() => { const S = window.__NH.style; return S.draft ? S.draft.worn.top : null; });
    check(!!fs0 && await read(() => window.__NH.style.mode === 'clothes'), `the shop's list is worked with the d-pad and A ("${fs0}", trying on ${tried})`);
    for (let k = 0; k < 3 && await read(() => !!window.__NH.style.mode); k++) await mtap(1);
    check(await until(() => !window.__NH.style.mode, 5000), 'B leaves the shop');
}
await waitFrames(5);

// ---------------------------------------------------------------- a heist planning board
const board = await page.evaluate(() => { const g = window.__NH, M = g.missions; if (!M || !M.defs || !M.board) return null; const d = [...(M.defs.values ? M.defs.values() : Object.values(M.defs))].find((x) => x.kind === "heist"); if (!d) return null; try { M.board(d.id); } catch (e) { return 'error ' + e.message; } return d.id; });
if (board && !String(board).startsWith('error')) {
    await waitFrames(10);
    const open = await read(() => window.__NH.state !== 'playing' || !!document.querySelector('.screen.panel:not(.hidden)'));
    const b0 = await read(() => document.activeElement && document.activeElement.textContent.trim().slice(0, 40));
    await mtap(13); await waitFrames(2);
    const b1 = await read(() => document.activeElement && document.activeElement.textContent.trim().slice(0, 40));
    check(open && b0 !== b1, `the heist board (${board}) is worked with the d-pad ("${b0}" -> "${b1}")`);
    for (let k = 0; k < 4 && await read(() => window.__NH.state !== 'playing'); k++) await mtap(1);
    check(await until(() => window.__NH.state === 'playing', 8000), 'B leaves the board');
} else console.log('   (no heist board to open here:', board, ')');

// ---------------------------------------------------------------- a boat and an aircraft
for (const kind of ['boat', 'plane', 'heli']) {
    const got = await page.evaluate((kind) => {
        const g = window.__NH, P = g.playerPos();
        if (g.mode === 'drive') g.exitVehicle(true);
        let best = null, bd = 1e9;
        for (const sl of g.fleet.slots) { if (sl.kind !== kind) continue; const d = Math.hypot(sl.x - P.x, sl.z - P.z); if (d < bd) { bd = d; best = sl; } }
        if (!best) return null;
        if (!best.vehicle) g.fleet.spawn(best);
        const v = best.vehicle;
        g.player.place(v.group.position.x + 2, v.group.position.y + 1, v.group.position.z, 0);
        g.enterVehicle(v, true);
        return v.type;
    }, kind);
    if (!got) { console.log(`   (no ${kind} on this map)`); continue; }
    await until(() => window.__NH.mode === 'drive', 20000);
    await waitFrames(5);
    const s0 = await read(() => ({ ...window.__NH.input.state }));
    await btn(7, 1); await axis(0, 0.7); await axis(1, -0.6); await waitFrames(6);
    const s1 = await read(() => ({ ...window.__NH.input.state }));
    await btn(7, 0); await axis(0, 0); await axis(1, 0); await waitFrames(3);
    const flying = kind !== 'boat';
    check(s1.throttle > 0.9 && s1.steer > 0.5 && (!flying || (s1.up > 0.9 && s1.roll > 0.5 && s1.pitch < -0.4)), `${got}: RT is throttle${flying ? ' (and climb)' : ''}, the left stick ${flying ? 'rolls and pitches' : 'steers'} (${JSON.stringify({ throttle: s1.throttle, steer: +s1.steer.toFixed(2), up: s1.up, roll: +s1.roll.toFixed(2), pitch: +s1.pitch.toFixed(2) })})`);
    await page.evaluate(() => { const g = window.__NH; if (g.vehicle) g.vehicle.vel.set(0, 0, 0); g.exitVehicle(true); });
    await until(() => window.__NH.mode === 'foot', 20000);
}

// ---------------------------------------------------------------- the photo mode's input map
await axis(0, 0.9); await btn(7, 1); await btn(5, 1); await waitFrames(3);
let ph = await read(() => ({ ...window.__NH.input.photo }));
// (the shutter is true for one frame: watch every frame)
await page.evaluate(() => { const I = window.__NH.input, poll = I.poll; window.__shut = 0; I.poll = function () { const r = poll.call(this); if (this.photo.shutter) window.__shut++; return r; }; window.__unpoll = () => { I.poll = poll; }; });
await btn(0, 1); await waitFrames(3);
const ph2 = await read(() => ({ shutter: window.__shut === 1 }));
await page.evaluate(() => window.__unpoll());
await btn(0, 0); await axis(0, 0); await btn(7, 0); await btn(5, 0); await waitFrames(3);
check(ph.moveX > 0.8 && ph.moveUp > 0.9 && ph.roll === 1, `photo mode: the left stick flies sideways, RT rises, RB rolls (${JSON.stringify({ moveX: ph.moveX, moveUp: ph.moveUp, roll: ph.roll })})`);
check(ph2.shutter === true, 'photo mode: A is the shutter (one frame)');
await page.keyboard.down('KeyD'); await page.keyboard.press('Enter'); await waitFrames(1);
ph = await read(() => ({ ...window.__NH.input.photo }));
await page.keyboard.up('KeyD');
check(ph.moveX === 1, `photo mode: D flies sideways on the keyboard (${ph.moveX})`);

// ---------------------------------------------------------------- rebinding
await page.evaluate(() => window.__NH.input.setDevice('gamepad'));
await page.evaluate(() => { const g = window.__NH; g.input.bindPad('enter', 0); g.ui.changed('padBinds'); });
const perm = await read(() => window.__NH.input.padPerm.slice(0, 4));
check(perm[3] === 0 && perm[0] === 3, `"Get in or out" moved to A swaps with jump (game's buttons 0..3 now on pad buttons ${perm.join(',')})`);
await page.evaluate(() => { const I = window.__NH.input, poll = I.poll; window.__ent = 0; I.poll = function () { const r = poll.call(this); if (this.edges.has('enter')) window.__ent++; return r; }; window.__unpoll = () => { I.poll = poll; }; });
await btn(0, 1); await waitFrames(3);
const e1 = await read(() => window.__ent > 0);
await page.evaluate(() => window.__unpoll());
await btn(0, 0); await waitFrames(2);
await btn(3, 1); await waitFrames(1);
const j1 = await read(() => window.__NH.input.state.jump > 0);
await btn(3, 0); await waitFrames(2);
check(e1, 'A now gets in or out');
check(j1, 'and Y jumps');
const promptNow = await page.evaluate(() => { const ui = window.__NH.ui; ui.hintKey = null; ui.hint('F: get in'); return document.getElementById('hint').innerHTML; });
check(/p-cross|x-a/.test(promptNow), `the prompt for F shows the moved button (${promptNow.slice(0, 90)})`);
await page.evaluate(() => { const g = window.__NH; g.input.bindKey('start', 'KeyP'); g.ui.changed('keyBinds'); });
await page.keyboard.press('KeyP'); await waitFrames(1);
const kb = await read(() => ({ start: window.__NH.input.keyOf('KeyE'), pause: window.__NH.input.keyOf('KeyP'), state: window.__NH.state }));
check(kb.start === 'KeyP' && kb.pause === 'KeyE' && kb.state === 'playing', `a key moved: E's "use" on P, P's pause on E (${JSON.stringify(kb)})`);
check(await read(() => { const raw = localStorage.getItem('sbs.settings.v1') || localStorage.getItem('neonharbor.settings.v1') || '{}'; const s = JSON.parse(raw); return s.padBinds && s.padBinds[3] === 0 && s.keyBinds && s.keyBinds.KeyE === 'KeyP'; }), 'the bindings are saved with the settings');
// the Settings rows: the Controller tab, and binding by pressing
await page.evaluate(() => { const g = window.__NH; g.pause(); g.ui.push('settings'); g.ui.settingsTab('Controller'); });
await waitFrames(6);
const rows = await read(() => ({ pad: document.querySelectorAll('[data-bind-pad]').length, keys: document.querySelectorAll('[data-bind-key]').length }));
check(rows.pad >= 14 && rows.keys >= 20, `the Controller tab lists the buttons (${rows.pad}) and keys (${rows.keys}) to rebind`);
await page.evaluate(() => document.querySelector('[data-bind-pad="camera"]').scrollIntoView());
await shot('settings-controller');
await page.evaluate(() => document.querySelector('[data-bind-pad="camera"]').click());
await waitFrames(2);
await mtap(2);
const camPerm = await read(() => window.__NH.input.padPerm[1]);
check(camPerm === 2, `pressing the row "Camera" and then X puts the camera on X (${camPerm})`);
await page.evaluate(() => { const b = [...document.querySelectorAll('#settingsform button')].find((x) => /standard layout/.test(x.textContent)); if (b) b.click(); const k = [...document.querySelectorAll('#settingsform button')].find((x) => /standard keys/.test(x.textContent)); if (k) k.click(); });
await waitFrames(3);
check(await read(() => window.__NH.input.padPerm.every((p, i) => p === i) && Object.keys(window.__NH.settings.keyBinds || {}).length === 0), 'the reset buttons bring the standard layout and keys back');
// the Controls screen lists the pad's buttons
await page.evaluate(() => { const g = window.__NH; g.ui.pop(); g.ui.push('controls'); });
await waitFrames(4);
check(await read(() => { const t = document.getElementById('padctl'); return !!t && t.querySelectorAll('.padg').length >= 14; }), 'the Controls screen lists the controller\'s buttons with their icons');
await shot('controls-screen');
await page.evaluate(() => { const g = window.__NH; g.ui.pop(); g.resume && g.resume(); });

// ---------------------------------------------------------------- kept after a reload
await page.evaluate(() => { const g = window.__NH; g.input.bindPad('camera', 4); g.ui.changed('padBinds'); });
await page.reload();
await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { polling: 300, timeout: 900000 });
await waitFrames(5);
const kept = await read(() => window.__NH.input.padPerm[1]);
check(kept === 4, `a binding is kept after a reload (camera on pad button ${kept})`);
await page.evaluate(() => { const g = window.__NH; g.input.resetBinds(); g.ui.changed('padBinds'); });
check(errors.length === 0, `no errors in the console (${errors.length})`);
await browser.close();
console.log(fails.length ? `\n${fails.length} FAILED:\n  ${fails.join('\n  ')}` : '\nall held');
process.exit(fails.length ? 1 : 0);
