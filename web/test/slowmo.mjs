// Slow-motion moments (game/slowmo.js), tested with the game stepped by its own frame() and
// nothing drawn except for the pictures (lite build, 1280 x 720).
//
//   node web/build.mjs --lite && node web/test/slowmo.mjs        every check
//   node web/test/slowmo.mjs triggers skip                       only the checks named
//   NH_NOSHOTS=1 node web/test/slowmo.mjs                        no pictures
//
// Checks: idle costs nothing and the time scale is 1; each trigger fires once through the
// game's own code (a car blown up, a blast catching several things, a big crash, a jump, the
// last enemy, a long fall, the vault, a road block) and a second one inside the cool-down is
// refused; the cool-down lets the next one through after it; the setting (Off / Rare / Normal /
// Often); the camera is never inside a wall and keeps the action in sight; the time scale
// goes down and comes back to exactly 1; any key skips (but the steering keys do not); never
// with the phone out; the focus meter. Pictures (web/test/shots/r9-cine/). Exit code 1 on any
// failed check, console error or page error.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
const shotDir = path.resolve(here, 'shots', 'r9-cine');
const noShots = !!process.env.NH_NOSHOTS;
if (!noShots) fs.mkdirSync(shotDir, { recursive: true });
const want = process.argv.slice(2);
const log = (...a) => console.log('[slowmo]', ...a);
const deadline = setTimeout(() => { console.error('[slowmo] timed out'); process.exit(3); }, 30 * 60 * 1000);
const errors = [], results = [], checks = [];
const check = (name, what, run) => checks.push({ name, what, run });

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.addInitScript(() => {
    try { localStorage.removeItem('sbs.save.v1'); localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'low', resScale: 0.6, shadows: false, drawDistance: 400, autoRes: false, weather: 'clear', traffic: 0.3, people: 0.5 })); } catch (e) { /* ignore */ }
});
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console error: ${m.text().slice(0, 400)}`); });
page.on('pageerror', (e) => errors.push(`page error: ${e.message} ${(e.stack || '').split('\n').slice(0, 4).join(' | ')}`));
const ev = (fn, arg) => page.evaluate(fn, arg);

async function shot(name, prep) {
    if (noShots) return;
    await ev(() => { window.__NH.noDraw = false; });
    if (prep) await prep();
    await page.screenshot({ path: path.join(shotDir, `${name}.jpg`), type: 'jpeg', quality: 85 });
    await ev(() => { window.__NH.noDraw = true; });
    log(`  picture: shots/r9-cine/${name}.jpg`);
}

// The page's helpers: a clean slate, a moment run to its end, the camera's record.
const helpers = () => ev(() => {
    const g = window.__NH, S = g.slowmo;
    window.__sm = {
        reset() {
            if (S.on) S.end();
            S.endedAt = -1e9; S.fired = {}; S.last = null; S.skipped = 0;
            S.stats = { frames: 0, insideFrames: 0, blockedFrames: 0 };
            g.settings.slowmo = 'normal';
            if (g.missions.current) g.missions.abort();
            if (g.mode === 'drive') g.exitVehicle(true);
            g.weapons.down = false; g.weapons.health = 100; g.player.knock = 0;
            if (g.crimes) g.crimes.clearWanted('', { quiet: true });
            if (g.phone && g.phone.isOpen) g.phone.hide();
            if (g.phone) g.phone.callT = 0;
            g.debugCam = null;
        },
        // frames until the moment is over (at most n); the lowest time scale and the frame times seen
        run(n = 200) {
            let min = 1, k = 0, inside = 0, maxBlocked = 0;
            for (; k < n && S.on; k++) {
                g.frame();
                min = Math.min(min, S.scale);
                if (S.on && S.w > 0.9) { const c = g.camera.position; if (window.__insideSolid(g.world, c.x, c.y, c.z)) inside++; }
            }
            return { frames: k, min, on: S.on, scale: S.scale, frameDt: g.frameDt, rawDt: g.rawDt, inside, stats: { ...S.stats } };
        },
        // a spot on a road in front of the player: the camera looks at it
        ahead(d = 12) {
            const P = g.playerPos(), f = g.camera.getWorldDirection(new g.camera.position.constructor());
            const x = P.x + f.x * d, z = P.z + f.z * d;
            return { x, y: g.world.groundAt(x, z, P.y + 5), z };
        },
        car(kind = 'saloon', d = 12) {
            const a = this.ahead(d);
            const car = g.spawnCar(kind, a.x, a.z, 0, {});
            if (car && car.syncVisual) car.syncVisual(1, 0);
            return car;
        },
    };
});

// ---------------------------------------------------------------------- the checks
check('idle', 'no moment: the time scale is 1, nothing is added to the scene, a frame of watching costs microseconds', async () => {
    const r = await ev(() => {
        const g = window.__NH, S = g.slowmo; window.__sm.reset();
        const kids = g.scene.children.length;
        for (let i = 0; i < 10; i++) g.frame();
        const t0 = performance.now();
        for (let i = 0; i < 20000; i++) { S.tick(1 / 60); }
        const per = (performance.now() - t0) / 20000 * 1000;
        return { scale: S.scale, on: S.on, dt: g.frameDt, raw: g.rawDt, kids, kids2: g.scene.children.length, per, setting: g.settings.slowmo, blur: !!document.getElementById('slowmoblur'), mine: g.scene.getObjectByName('slowmo') ? 1 : 0 };
    });
    log(`  idle: scale ${r.scale}, frame ${r.dt.toFixed(4)} s of ${r.raw.toFixed(4)} s, ${r.per.toFixed(2)} µs a tick, setting ${r.setting}, scene objects ${r.kids} -> ${r.kids2}`);
    if (r.scale !== 1 || r.on) return 'a moment is on with nothing happening';
    if (Math.abs(r.dt - r.raw) > 1e-6) return 'the frame time is changed while idle';
    if (r.setting !== 'normal') return `the default setting is ${r.setting}`;
    if (r.mine || r.blur) return 'something was added before any moment';
    if (r.per > 20) return `a tick costs ${r.per.toFixed(1)} µs`;
    return null;
});

// each trigger, through the game's own code where there is one
const TRIG = {
    carBlast: () => { const g = window.__NH, car = window.__sm.car('saloon', 14); car.fire = { t: 0, fuse: 99, by: 'player', gen: 0 }; g.crimes.fire.explode(car); return car; },
    blast: () => { const g = window.__NH, a = window.__sm.ahead(16); const c1 = g.spawnCar('saloon', a.x + 2, a.z, 0, {}), c2 = g.spawnCar('hatch', a.x - 2, a.z + 1, 0, {}); g.destruction.blast(a.x, a.y + 0.5, a.z, 800, 8, { byPlayer: true }); return [c1, c2]; },
    crash: () => {
        const g = window.__NH, car = window.__sm.car('muscle', 8);
        g.enterVehicle(car, true);
        const fw = (v, s) => { const y = v.yaw || 0; v.vel.set(Math.sin(y) * s, v.vel.y, Math.cos(y) * s); };
        for (let i = 0; i < 4; i++) { fw(car, 32); g.frame(); }
        fw(car, 2); g.frame(); g.frame();
        return car;
    },
    jump: () => {
        const g = window.__NH, car = window.__sm.car('muscle', 8);
        g.enterVehicle(car, true);
        const y = car.yaw || 0;
        car.pos.y += 7; car.vel.set(Math.sin(y) * 22, 3, Math.cos(y) * 22);
        for (let i = 0; i < 30 && !g.slowmo.on; i++) { car.vel.x = Math.sin(y) * 22; car.vel.z = Math.cos(y) * 22; g.frame(); }
        return car;
    },
    lastEnemy: () => {
        const g = window.__NH, M = g.missions, a = window.__sm.ahead(10);
        const hs = [0, 1, 2].map((k) => M.hostiles.add(a.x + k - 1, a.z, { accuracy: 0, hp: 60 }));
        for (let i = 0; i < 4; i++) g.frame();
        for (const h of hs) { M.hostiles.kill(h); g.frame(); g.frame(); }
        return hs;
    },
    fall: () => {
        const g = window.__NH, P = g.player.pos, a = window.__sm.ahead(3);
        g.player.place(a.x, a.y + 30, a.z, g.rig.yaw);
        for (let i = 0; i < 90 && !g.slowmo.on; i++) g.frame();
        return null;
    },
    vault: () => { const g = window.__NH, a = window.__sm.ahead(8); return g.slowmo.event('vault', a, {}); },
    roadblock: () => {
        const g = window.__NH, R = g.crimes.response, car = window.__sm.car('muscle', 6);
        g.enterVehicle(car, true);
        const p = car.group.position, y = car.yaw || 0;
        const fake = { x: p.x + Math.sin(y) * 4, z: p.z + Math.cos(y) * 4, sx: p.x, sz: p.z, ex: 1, ez: 0, half: 4, cars: [], strip: { visible: false }, t: 0, test: true };
        R.blocks.push(fake);
        for (let i = 0; i < 6 && !g.slowmo.on; i++) { car.vel.set(Math.sin(y) * 20, car.vel.y, Math.cos(y) * 20); g.frame(); }
        R.blocks.splice(R.blocks.indexOf(fake), 1);
        return car;
    },
};
check('triggers', 'each trigger fires once through the game\'s code; a second one in the cool-down is refused; the time scale comes back to exactly 1', async () => {
    const fails = [];
    for (const kind of Object.keys(TRIG)) {
        const r = await ev(async ({ kind, src }) => {
            const g = window.__NH, S = g.slowmo; window.__sm.reset();
            for (let i = 0; i < 3; i++) g.frame();
            const made = (0, eval)(`(${src})`)();
            const fired = S.fired[kind] || 0, other = Object.keys(S.fired).filter((k) => k !== kind), last = S.last;
            const run = window.__sm.run(260);
            // again at once: the cool-down
            const again = S.event(kind, g.playerPos(), { byPlayer: true, caught: 5 });
            // clean up the cars
            const list = Array.isArray(made) ? made : made && made.group ? [made] : [];
            if (g.mode === 'drive') g.exitVehicle(true);
            for (const c of list) if (c && g.vehicles.includes(c)) g.removeVehicle(c);
            return { fired, other, last, run, again };
        }, { kind, src: TRIG[kind].toString() });
        log(`  ${kind}: fired ${r.fired}${r.other.length ? ` (also ${r.other.join(', ')})` : ''}${r.last && !r.last.ok ? ` [last: ${r.last.kind} ${r.last.why}]` : ''}, ${r.run.frames} frames, lowest scale ${r.run.min.toFixed(2)}, after: scale ${r.run.scale}, frame ${r.run.frameDt.toFixed(4)}/${r.run.rawDt.toFixed(4)}; again: ${r.again}`);
        if (r.fired !== 1) fails.push(`${kind} fired ${r.fired} times`);
        else {
            if (r.run.on) fails.push(`${kind} did not end`);
            if (r.run.scale !== 1 || Math.abs(r.run.frameDt - r.run.rawDt) > 1e-6) fails.push(`${kind}: time scale ${r.run.scale} after`);
            if (r.run.min > 0.35) fails.push(`${kind}: never slower than ${r.run.min.toFixed(2)}`);
            if (r.again !== 'cooldown') fails.push(`${kind}: a second one was ${r.again}`);
        }
    }
    return fails.length ? fails.join('; ') : null;
});

check('cooldown', 'the cool-down: refused at 19 s on Normal, allowed at 21 s; Often 12 s, Rare 45 s', async () => {
    const r = await ev(() => {
        const g = window.__NH, S = g.slowmo, M = window.__sm; M.reset();
        const a = M.ahead(10), out = {};
        for (const [lv, at] of [['normal', 19], ['normal', 21], ['often', 11], ['often', 13], ['rare', 44], ['rare', 46]]) {
            g.settings.slowmo = lv; S.endedAt = S.clock - at;
            const why = S.refusal('vault', a, {});
            out[`${lv}@${at}`] = why || 'ok';
        }
        return out;
    });
    log(`  ${JSON.stringify(r)}`);
    const exp = { 'normal@19': 'cooldown', 'normal@21': 'ok', 'often@11': 'cooldown', 'often@13': 'ok', 'rare@44': 'cooldown', 'rare@46': 'ok' };
    const bad = Object.keys(exp).filter((k) => r[k] !== exp[k]);
    return bad.length ? `wrong: ${bad.map((k) => `${k} ${r[k]}`).join(', ')}` : null;
});

check('setting', 'Off: nothing; Rare: only the big moments; Normal and Often: all; the settings menu has the row', async () => {
    const r = await ev(() => {
        const g = window.__NH, S = g.slowmo, M = window.__sm; M.reset();
        const a = M.ahead(10), P = g.playerPos(), out = {};
        for (const lv of ['off', 'rare', 'normal', 'often']) {
            g.settings.slowmo = lv;
            out[lv] = ['carBlast', 'crash', 'jump', 'vault', 'lastEnemy'].map((k) => { S.endedAt = -1e9; return S.refusal(k, k === 'crash' || k === 'jump' ? P : a, { byPlayer: true }) || 'ok'; });
        }
        g.settings.slowmo = 'normal';
        // the menu
        g.ui.buildSettings && g.ui.buildSettings();
        const labels = [...document.querySelectorAll('label')].map((l) => l.textContent);
        return { out, row: labels.includes('Slow-motion moments') };
    });
    log(`  ${JSON.stringify(r.out)}; menu row: ${r.row}`);
    if (r.out.off.some((x) => x !== 'off')) return 'Off let one through';
    if (r.out.rare[1] !== 'rare' || r.out.rare[2] !== 'rare' || r.out.rare[0] !== 'ok' || r.out.rare[3] !== 'ok') return `Rare: ${r.out.rare}`;
    if (r.out.normal.some((x) => x !== 'ok') || r.out.often.some((x) => x !== 'ok')) return 'Normal or Often refused one';
    if (!r.row) return 'no row in the settings menu';
    return null;
});

check('camera', 'next to buildings, the camera is never inside a wall and the action stays in sight', async () => {
    const r = await ev(() => {
        const g = window.__NH, S = g.slowmo, M = window.__sm; M.reset();
        const cols = g.world.colliders, P = g.playerPos();
        // big walls near the player (buildings), and a spot just outside each
        const spots = [];
        const near = [];
        for (const r of [150, 300, 600]) { for (const c of cols.query(P.x, P.z, r)) if (!near.includes(c)) near.push(c); if (near.length > 200) break; }
        for (const c of near) {
            if (!c.alive || c.type !== 0 || c.hx < 3 || c.hz < 3 || c.y1 - c.y0 < 5 || c.parked || c.prop) continue;
            for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const x = c.x + dx * (c.hx + 1.6), z = c.z + dz * (c.hz + 1.6);
                if (window.__insideSolid(g.world, x, g.world.groundAt(x, z, 50) + 1.5, z)) continue;
                spots.push({ x, z });
                break;
            }
            if (spots.length >= 6) break;
        }
        let inside = 0, frames = 0, blocked = 0, ran = 0;
        for (const s of spots) {
            S.endedAt = -1e9;
            const y = g.world.groundAt(s.x, s.z, 50);
            // the player near it and looking at it (the camera rig places itself first)
            g.player.place(s.x + 6, y, s.z + 6, 0); for (let i = 0; i < 4; i++) g.frame();
            g.debugCam = null;
            for (const kind of ['carBlast', 'lastEnemy', 'vault']) {
                S.endedAt = -1e9;
                S.start(kind, { x: s.x, y, z: s.z }, {});
                const run = M.run(220);
                inside += run.inside; frames += run.stats.frames; blocked += run.stats.blockedFrames; ran++;
            }
        }
        return { spots: spots.length, ran, inside, frames, blocked, statInside: S.stats.insideFrames };
    });
    log(`  ${r.spots} spots by buildings, ${r.ran} moments, ${r.frames} camera frames: inside a wall ${r.inside}, action hidden ${r.blocked}`);
    if (r.ran < 6) return `only ${r.ran} moments by buildings`;
    if (r.inside > 0) return `the camera was inside a wall in ${r.inside} frames`;
    if (r.blocked > r.frames * 0.05) return `the action was hidden in ${r.blocked} of ${r.frames} frames`;
    return null;
});

check('skip', 'any key ends a moment early; the steering keys do not; never with the phone out or in a menu', async () => {
    const r = await ev(() => {
        const g = window.__NH, S = g.slowmo, M = window.__sm; M.reset();
        const a = M.ahead(10);
        S.start('vault', a, {});
        for (let i = 0; i < 12; i++) g.frame();
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w' }));
        const afterW = S.on;
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w' }));
        const t0 = S.t;
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e' }));
        let k = 0; for (; k < 60 && S.on; k++) g.frame();
        const skipped = { frames: k, on: S.on, scale: S.scale, t0, secs: KINDS_SECS() };
        function KINDS_SECS() { return 2.6; }
        // a jump of the player across the map ends it at once
        S.endedAt = -1e9; S.start('vault', a, {}); g.frame(); g.frame();
        const P0 = g.playerPos(); g.player.place(P0.x + 200, g.world.groundAt(P0.x + 200, P0.z, 50), P0.z, 0); g.frame();
        const teleported = S.on; g.player.place(P0.x, P0.y, P0.z, 0); g.frame();
        // the phone
        S.endedAt = -1e9;
        g.phone.show && g.phone.show();
        const phone = S.refusal('vault', a, {});
        g.phone.hide && g.phone.hide();
        g.phone.callT = 0;
        // a menu
        g.pause(); const menu = S.refusal('vault', a, {}); g.resume();
        return { afterW, skipped, phone, menu, count: S.skipped, teleported };
    });
    log(`  W kept it: ${r.afterW}; E ended it in ${r.skipped.frames} frames (at ${r.skipped.t0.toFixed(2)} s of 2.6 s); phone: ${r.phone}; menu: ${r.menu}`);
    if (!r.afterW) return 'W (steering) ended the moment';
    if (r.skipped.on || r.skipped.frames > 15) return `the key did not end it (${r.skipped.frames} frames)`;
    if (r.skipped.scale !== 1) return 'the time scale did not come back';
    if (r.teleported) return 'a jump of the player across the map did not end the moment';
    if (r.phone !== 'phone') return `with the phone out: ${r.phone}`;
    if (r.menu !== 'menu') return `in a menu: ${r.menu}`;
    return null;
});

check('focus', 'focus while aiming: 40 % speed while the middle button is held, the meter drains and fills again', async () => {
    const r = await ev(() => {
        const g = window.__NH, S = g.slowmo, M = window.__sm; M.reset();
        const W = g.weapons;
        const aim0 = Object.getOwnPropertyDescriptor(W, 'aim');
        let held = 0;
        const fake = () => { W.aim = 1; };
        S.focus.meter = 1; S.focus.held = true;
        fake(); const s1 = S.tick(1 / 30);
        for (let i = 0; i < 100; i++) { fake(); S.tick(1 / 30); }
        const m1 = S.focus.meter, s2 = S.scale;
        for (let i = 0; i < 60; i++) { fake(); S.tick(1 / 30); }
        const empty = S.scale;
        S.focus.held = false;
        for (let i = 0; i < 90; i++) { fake(); S.tick(1 / 30); }
        const m2 = S.focus.meter, s3 = S.scale;
        W.aim = 0; S.tick(1 / 30);
        void aim0; void held;
        const el = document.getElementById('focusmeter');
        return { s1, m1, s2, empty, m2, s3, label: el ? el.textContent : '' };
    });
    log(`  ${JSON.stringify(r)}`);
    if (Math.abs(r.s1 - 0.4) > 0.01) return `focus scale ${r.s1}`;
    if (!(r.m1 < 0.4 && r.m1 > 0.2)) return `the meter after 3.3 s: ${r.m1}`;
    if (r.empty !== 1) return 'focus went on with an empty meter';
    if (r.s3 !== 1 || !(r.m2 > 0.15)) return 'the meter did not fill again';
    if (!/FOCUS/.test(r.label)) return 'no labelled meter';
    return null;
});

check('pictures', 'pictures of a moment (1280 x 720)', async () => {
    if (noShots) return null;
    await ev(() => { const g = window.__NH, M = window.__sm; M.reset(); });
    // a car blown up
    await ev(() => {
        const g = window.__NH, S = g.slowmo, M = window.__sm;
        g.hour = 17.5;
        const car = M.car('saloon', 13); car.fire = { t: 0, fuse: 99, by: 'player', gen: 0 };
        g.crimes.fire.explode(car);
        for (let i = 0; i < 18; i++) g.frame();
        window.__shotCar = car;
    });
    await shot('slowmo-carblast', () => ev(() => { const g = window.__NH; for (let i = 0; i < 3; i++) g.frame(); }));
    await ev(() => { const g = window.__NH, S = window.__NH.slowmo; window.__sm.run(260); if (window.__shotCar && g.vehicles.includes(window.__shotCar)) g.removeVehicle(window.__shotCar); });
    // a jump
    await ev(() => {
        const g = window.__NH, S = g.slowmo, M = window.__sm; M.reset();
        const car = M.car('muscle', 8); g.enterVehicle(car, true);
        const y = car.yaw || 0; car.pos.y += 6; car.vel.set(Math.sin(y) * 22, 3, Math.cos(y) * 22);
        for (let i = 0; i < 40 && !(S.on && S.w > 0.8); i++) { car.vel.x = Math.sin(y) * 22; car.vel.z = Math.cos(y) * 22; g.frame(); }
        window.__shotCar = car;
    });
    await shot('slowmo-jump', () => ev(() => { const g = window.__NH; for (let i = 0; i < 3; i++) g.frame(); }));
    await ev(() => { const g = window.__NH; window.__sm.run(260); if (g.mode === 'drive') g.exitVehicle(true); if (window.__shotCar && g.vehicles.includes(window.__shotCar)) g.removeVehicle(window.__shotCar); });
    return null;
});

// ---------------------------------------------------------------------- run
try {
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
    const fatal = await ev(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal.slice(0, 1500)}`);
    await ev(() => {
        const g = window.__NH;
        if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; }
        Object.assign(g.settings, { quality: 'low', resScale: 0.6, shadows: false, drawDistance: 400, autoRes: false, weather: 'clear', traffic: 0.3, people: 0.5, softBody: false, disasters: 'off' });
        g.applySettings();
        g.noDraw = true; g.clock.getDelta = () => 1 / 30;
        document.getElementById('btn-play').click();
    });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    await ev(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } if (g.floor) g.floor.tick = () => {}; for (let i = 0; i < 3; i++) g.frame(); });
    // the wall test of the module itself, for the page's helpers
    await ev(() => {
        window.__insideSolid = (world, x, y, z) => {
            const list = world.colliders.query(x, z, 1.2);
            for (const c of list) {
                if (!c.alive || c.y1 < y - 0.1 || c.y0 > y + 0.1 || c.breakable || c.parked || c.y1 - c.y0 < 1.2) continue;
                if (c.type === 1) { if ((x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r) return true; continue; }
                if (c.type === 2) { const dx = x - c.x, dz = z - c.z, lx = dx * c.cos + dz * c.sin, lz = -dx * c.sin + dz * c.cos; if (Math.abs(lx) < c.hx && Math.abs(lz) < c.hz) return true; continue; }
                if (Math.abs(x - c.x) < c.hx && Math.abs(z - c.z) < c.hz) return true;
            }
            return false;
        };
    });
    await helpers();
    for (const c of checks) {
        if (want.length && !want.some((w) => c.name.includes(w))) continue;
        const t0 = Date.now();
        let fail = null;
        try { fail = await c.run(); } catch (e) { fail = `the check itself failed: ${e.message.split('\n')[0]}`; }
        results.push({ name: c.name, fail });
        log(`${fail ? 'FAIL' : 'ok  '} ${c.name} (${((Date.now() - t0) / 1000).toFixed(0)} s)${fail ? `: ${fail}` : ''}`);
    }
} catch (e) {
    errors.push(`run: ${e.message}`);
}
await browser.close();
clearTimeout(deadline);
const failed = results.filter((r) => r.fail);
for (const e of errors.slice(0, 10)) log(e);
log(`${results.length - failed.length} of ${results.length} checks passed${errors.length ? `, ${errors.length} errors` : ''}`);
process.exit(failed.length || errors.length ? 1 : 0);
