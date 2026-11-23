// The service jobs and the street encounters as they look and play: each is taken
// through its steps with the keys a player uses where that matters (F to get into the
// service vehicle, E to start, S and W and A to back up and drive, E to hook, the mouse
// button for the water) and a picture is taken at each moment worth looking at
// (web/test/shots/jobs_*.png): the truck at its base, the car on the hook in a corner,
// the patient on the stretcher, the flames and the water jet, the fare getting in...
// While the towed car is driven round a corner the hook's error, the towed car's turn
// per frame and any overlap with the truck are measured.
//
//   node web/build.mjs --lite
//   node web/test/jobs.mjs                  every check
//   node web/test/jobs.mjs tow fire         only the checks whose names contain one of these
//   NH_HTML=some/other.html node web/test/jobs.mjs
//
// The game is stepped at a sixtieth of a second with nothing drawn between the pictures.
// Exit code 1 if a check fails or the page reports an error.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
const shots = process.env.NH_SHOTS ? path.resolve(process.env.NH_SHOTS) : path.join(here, 'shots');
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
fs.mkdirSync(shots, { recursive: true });
const want = process.argv.slice(2);
const log = (...a) => console.log('[jobs]', ...a);
const deadline = setTimeout(() => { console.error('[jobs] timed out'); process.exit(3); }, 40 * 60 * 1000);
const errors = [], results = [];
const checks = [];
const check = (name, run) => checks.push({ name, run });
const wanted = (c) => !want.length || want.some((w) => c.name.toLowerCase().includes(w.toLowerCase()));

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
await page.addInitScript(() => {
    try {
        for (const k of Object.keys(localStorage)) if (k.startsWith('sbs.save')) localStorage.removeItem(k);
        localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'low', resScale: 1, shadows: false, drawDistance: 500, autoRes: false, weather: 'clear', traffic: 1, people: 1, autosave: 0, softBody: false }));
    } catch (e) { /* ignore */ }
});
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console error: ${m.text().slice(0, 400)}`); });
page.on('pageerror', (e) => { errors.push(`page error: ${e.message} ${(e.stack || '').split('\n').slice(0, 4).join(' | ')}`); });
const ev = (fn, arg) => page.evaluate(fn, arg);

// ---------------------------------------------------------------------- helpers
// (between steps the game stands still: the page's own loop goes on calling frames, at a ten-millionth of the speed)
const FROZEN = 1e-7;
const step = (n = 1) => ev(({ n, FROZEN }) => { const g = window.__NH; g.timeScale = 0; for (let i = 0; i < n; i++) g.frame(); g.timeScale = FROZEN; }, { n, FROZEN });
const stepUntil = (fn, max = 1500, arg = null) => ev(({ src, max, arg }) => {
    const g = window.__NH, f = (0, eval)(`(${src})`);
    g.timeScale = 0;
    try {
        for (let i = 0; i < max; i++) { if (f(g, arg)) return i; g.frame(); }
        return f(g, arg) ? max : -1;
    } finally { g.timeScale = 1e-7; }
}, { src: fn.toString(), max, arg });
const key = async (code, frames = 3) => { await page.keyboard.down(code); await step(frames); await page.keyboard.up(code); await step(2); };
// a picture: the camera `dist` metres from a point at an angle round it (or the game's own camera)
const shot = async (name, cam = null, hud = true) => {
    await ev(({ cam, hud }) => {
        const g = window.__NH;
        if (cam) { const a = cam.a || 0, d = cam.d || 12, h = cam.h || 4; const x = cam.x + Math.sin(a) * d, z = cam.z + Math.cos(a) * d, y = (cam.y ?? g.world.groundAt(cam.x, cam.z)) + h; g.debugCam = { x, y, z, yaw: Math.atan2(cam.x - x, cam.z - z), pitch: Math.atan2((cam.y ?? g.world.groundAt(cam.x, cam.z)) + (cam.up ?? 1) - y, d) }; }
        g.noDraw = false; g.timeScale = 1e-7; g.ui.showHud(hud);
        if (g.ui.e && g.ui.e.big) { g.ui.e.big.style.opacity = 0; g.ui.e.big.classList.remove('show'); g.ui.bigTimer = 0; }      // (the title would hide the middle of the picture)
        if (g.weapons && g.weapons.fx) g.weapons.fx.hold = true;
    }, { cam, hud });
    const f0 = await ev(() => window.__NH.stats.frames);
    await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + 3, { timeout: 300000 });
    await page.screenshot({ path: path.join(shots, `jobs_${name}.png`), timeout: 300000 });
    await ev((own) => { const g = window.__NH; g.noDraw = true; g.timeScale = 1e-7; if (!own) g.debugCam = null; g.ui.showHud(true); if (g.weapons && g.weapons.fx) g.weapons.fx.hold = false; }, !cam);
};
const fresh = async () => {
    await ev(() => {
        const g = window.__NH;
        if (g.state !== 'playing') g.state = 'playing';
        g.debugCam = null;
        g.startGame(false);
        g.input.wantLock = false; g.input.clearButtons(); g.input.keys.clear(); g.input.edges.clear();
        g.hour = 13; g.police.wanted = 0; g.money = 1000;
        if (g.encounters) g.encounters.gapUntil = 0;
        const v = g.vehicle; v.vel.set(0, 0, 0); v.controls.handbrake = 1;
        window.__O = { x: g.playerPos().x, z: g.playerPos().z };
    });
    await step(3);
};
// The base of a job nearest the start: the player's car is put at its marker, and the
// service vehicle appears. Returns what the page knows about it.
const toBase = async (job, wantSite = true) => {
    const r = await ev(({ job, wantSite }) => {
        const g = window.__NH, J = g.jobs, O = window.__O;
        let sl = null, bd = 1e12;
        for (const s of J.slots) { if (s.job !== job || (wantSite && !s.site)) continue; const d = (s.x - O.x) ** 2 + (s.z - O.z) ** 2; if (d < bd) { bd = d; sl = s; } }
        if (!sl) return null;
        window.__sl = sl;
        const at = sl.at || sl, v = g.vehicle;
        v.place(at.x, g.world.groundAt(at.x, at.z), at.z, sl.yaw); v.vel.set(0, 0, 0);
        g.activities.map.nearT = 0;
        return { x: sl.x, z: sl.z, yaw: sl.yaw, name: sl.name, site: sl.site ? { x: sl.site.x, z: sl.site.z, name: sl.site.name } : null };
    }, { job, wantSite });
    if (!r) return null;
    // (the real car's body is grown in a worker: the page has to be let breathe for its answer to arrive)
    let n = -1;
    for (let k = 0; k < 60 && n < 0; k++) { n = await stepUntil((g) => window.__sl.vehicle && g.vehicles.includes(window.__sl.vehicle), 30); if (n < 0) await page.waitForTimeout(200); }
    r.appeared = n >= 0;
    return r;
};
// On foot beside the driver's door of the base's vehicle, then F: the real way in.
const getIn = async () => {
    await ev(() => {
        const g = window.__NH, v = window.__sl.vehicle;
        if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); }
        const q = v.group.quaternion, left = new (g.player.pos.constructor)(1, 0, 0).applyQuaternion(q);
        const x = v.group.position.x + left.x * (v.hw + 1.6), z = v.group.position.z + left.z * (v.hw + 1.6);
        if (g.people && g.people.seq && g.people.seq.player) g.people.seq.player.finish(true);
        g.player.place(x, g.world.groundAt(x, z, 1e9), z, 0);
    });
    await step(5);
    await key('KeyF', 3);
    const n = await stepUntil((g) => g.mode === 'drive' && g.vehicle === window.__sl.vehicle && !(g.people.seq && g.people.seq.active), 1500);
    return n >= 0;
};
const state = () => ev(() => {
    const g = window.__NH, c = g.activities.current;
    return { mode: g.mode, hint: g.ui.hintText || '', kind: c ? c.kind : null, job: c ? c.job : null, stage: c && c.run ? c.run.stage : c ? c.stage || c.state : null, done: c ? c.done : 0, level: c ? c.level : 0, money: g.money, mission: (document.getElementById('mission') || { innerText: '' }).innerText.replace(/\s+/g, ' ').slice(0, 160), wanted: g.police.wanted };
});
const endAll = () => ev(() => { const g = window.__NH; if (g.activities.current) g.activities.endActivity(); g.encounters.gapUntil = 0; g.debugCam = null; g.input.buttons = 0; });
const fail = (msg) => msg;

// ---------------------------------------------------------------------- the checks
check('tow', async () => {
    await fresh();
    const b = await toBase('tow');
    if (!b || !b.appeared) return fail('no tow truck at the tow yard');
    await shot('tow_1_base', { x: b.x, z: b.z, a: b.yaw + 2.2, d: 13, h: 4 });
    // E at the marker in the player's own car: told to take the truck
    await key('KeyE');
    const s0 = await state();
    if (s0.kind) return fail('the shift started in the player\'s own car');
    if (!await getIn()) return fail('F did not put the player into the tow truck');
    const s1 = await state();
    if (!/E: start a tow shift/.test(s1.hint)) return fail(`no key shown in the truck (hint "${s1.hint}")`);
    await key('KeyE');
    const s2 = await state();
    if (s2.job !== 'tow') return fail('E did not start the shift');
    // to the call: the truck is put 60 m off, the broken-down car appears; then four metres ahead of its nose
    await ev(() => { const g = window.__NH, c = g.activities.current, v = g.vehicle, sp = c.run.spot; v.place(sp.x + 60, g.world.groundAt(sp.x + 60, sp.z), sp.z, 0); v.vel.set(0, 0, 0); });
    if (await stepUntil((g) => !!g.activities.current.run.bd, 600) < 0) return fail('no broken-down car at the call');
    await ev(() => {
        const g = window.__NH, bd = g.activities.current.run.bd, v = g.vehicle;
        const f = new (v.pos.constructor)(0, 0, 1).applyQuaternion(bd.group.quaternion);
        const d = bd.hl + v.hl + 4.5;
        v.place(bd.group.position.x + f.x * d, g.world.groundAt(bd.group.position.x + f.x * d, bd.group.position.z + f.z * d), bd.group.position.z + f.z * d, Math.atan2(f.x, f.z)); v.vel.set(0, 0, 0);
        window.__bd = bd;
    });
    await step(30);
    await shot('tow_2_breakdown', await ev(() => { const p = window.__bd.group.position; return { x: p.x, z: p.z, a: window.__NH.vehicle.yaw + 1.9, d: 12, h: 3.5 }; }));
    // backed up with the S key until the game offers the hook
    await page.keyboard.down('KeyS');
    const backed = await stepUntil((g) => /hook it up/.test(g.ui.hintText || ''), 900);
    await page.keyboard.up('KeyS');
    if (backed < 0) return fail(`backing up never offered the hook (hint "${(await state()).hint}")`);
    await page.keyboard.down('Space'); await step(20); await page.keyboard.up('Space');
    await key('KeyE');
    if (!await ev(() => window.__NH.jobs.hitch.car === window.__bd)) return fail('E did not hook the car');
    await step(70);
    await shot('tow_3_hooked', await ev(() => { const g = window.__NH, p = window.__bd.group.position; return { x: (p.x + g.vehicle.group.position.x) / 2, z: (p.z + g.vehicle.group.position.z) / 2, a: g.vehicle.yaw + 1.6, d: 11, h: 2.2 }; }));
    // driven off and round a corner with W and A held: what the hook does is measured every frame
    await ev(() => {
        const g = window.__NH, H = g.jobs.hitch, bd = window.__bd, v = g.vehicle;
        H.maxGapErr = 0;
        window.__m = { jerk: 0, clip: 0, n: 0, last: null, maxAng: 0, v0: 0, drift: 0 };
        const up = g.jobs.update.bind(g.jobs);
        const f = new (v.pos.constructor)();
        const box = (c) => { f.set(0, 0, 1).applyQuaternion(c.group.quaternion); const l = Math.hypot(f.x, f.z) || 1; return { x: c.group.position.x, z: c.group.position.z, fx: f.x / l, fz: f.z / l, hl: c.hl, hw: c.hw }; };
        const sat = (A, B) => { const dx = A.x - B.x, dz = A.z - B.z; for (let k = 0; k < 4; k++) { const x = k === 0 ? A.fx : k === 1 ? -A.fz : k === 2 ? B.fx : -B.fz, z = k === 0 ? A.fz : k === 1 ? A.fx : k === 2 ? B.fz : B.fx; const ra = A.hl * Math.abs(A.fx * x + A.fz * z) + A.hw * Math.abs(-A.fz * x + A.fx * z), rb = B.hl * Math.abs(B.fx * x + B.fz * z) + B.hw * Math.abs(-B.fz * x + B.fx * z); if (ra + rb - Math.abs(dx * x + dz * z) <= 0) return false; } return true; };
        g.jobs.update = (dt, game) => {
            up(dt, game);
            const M = window.__m;
            if (H.car !== bd) return;
            f.set(0, 0, 1).applyQuaternion(bd.group.quaternion);
            const yaw = Math.atan2(f.x, f.z);
            if (M.last !== null) { const d = Math.abs(Math.atan2(Math.sin(yaw - M.last), Math.cos(yaw - M.last))); if (d > M.jerk) M.jerk = d; }
            M.last = yaw; M.n++;
            if (sat(box(v), box(bd))) M.clip++;
            M.maxAng = Math.max(M.maxAng, Math.abs(H.angle));
        };
    });
    await page.keyboard.down('KeyW');
    await step(150);
    await page.keyboard.down('KeyA');
    await step(110);
    await shot('tow_4_corner', await ev(() => { const g = window.__NH, p = window.__bd.group.position; return { x: (p.x + g.vehicle.group.position.x) / 2, z: (p.z + g.vehicle.group.position.z) / 2, a: g.vehicle.yaw + 2.4, d: 12, h: 6 }; }));
    await step(100);
    await page.keyboard.up('KeyA');
    await page.keyboard.down('KeyD');
    await step(120);
    await page.keyboard.up('KeyD');
    await step(60);
    await page.keyboard.up('KeyW');
    await shot('tow_5_after', await ev(() => { const g = window.__NH, p = window.__bd.group.position; return { x: (p.x + g.vehicle.group.position.x) / 2, z: (p.z + g.vehicle.group.position.z) / 2, a: g.vehicle.yaw - 2.2, d: 12, h: 3 }; }));
    const m = await ev(() => { const g = window.__NH, M = window.__m, H = g.jobs.hitch; return { jerk: M.jerk, clip: M.clip, n: M.n, maxAng: M.maxAng, gap: H.maxGapErr, speed: g.vehicle.speed, lifted: window.__bd.group.position.y - g.world.groundAt(window.__bd.group.position.x, window.__bd.group.position.z), hooked: H.car === window.__bd, dmg: window.__bd.damage }; });
    // to the yard, E sets it down
    await ev(() => { const g = window.__NH, c = g.activities.current, v = g.vehicle, t = c.target; v.place(t.x, g.world.groundAt(t.x, t.z), t.z, v.yaw); v.vel.set(0, 0, 0); });
    await step(20);
    const s3 = await state();
    await key('KeyE');
    await step(20);
    const s4 = await state();
    await shot('tow_6_delivered', await ev(() => { const p = window.__bd.group.position; return { x: p.x, z: p.z, a: 1, d: 11, h: 3 }; }));
    await endAll();
    const note = `driven ${m.n} frames with the car on the hook: hook off the lifted axle by ${m.gap.toFixed(3)} m at most, sharpest turn of the towed car in one frame ${m.jerk.toFixed(4)} rad, ${m.clip} frames overlapping the truck, widest angle ${m.maxAng.toFixed(2)} rad, body ${m.lifted.toFixed(2)} m off the road; at the yard "${s3.hint}"; level ${s4.level}, $${s4.money - s2.money}`;
    log('tow:', note);
    if (!m.hooked) return fail(`the car came off the hook on the way: ${note}`);
    if (m.clip > 0 || m.gap > 0.12 || m.jerk > 0.1) return fail(`the towed car clipped or shook: ${note}`);
    if (!/set it down/.test(s3.hint) || s4.level !== 2 || s4.money <= s2.money) return fail(`not delivered: ${note}`);
    return null;
});

check('paramedic', async () => {
    await fresh();
    const b = await toBase('ambulance', false);
    if (!b || !b.appeared) return fail('no ambulance at its base');
    await shot('amb_1_base', { x: b.x, z: b.z, a: b.yaw + 2.2, d: 12, h: 4 });
    if (!await getIn()) return fail('F did not put the player into the ambulance');
    await key('KeyE');
    if ((await state()).job !== 'ambulance') return fail(`E did not start the shift (hint "${(await state()).hint}")`);
    // the ambulance thirty metres up the road from the call: the patient lies on the pavement
    const p = await ev(() => {
        const g = window.__NH, c = g.activities.current, p = c.run.p, v = g.vehicle, sp = c.run.spot, ux = Math.sin(sp.yaw), uz = Math.cos(sp.yaw);
        v.place(sp.x - ux * 30, g.world.groundAt(sp.x - ux * 30, sp.z - uz * 30), sp.z - uz * 30, sp.yaw); v.vel.set(0, 0, 0);
        return { x: p.x, z: p.z, mode: p.mode, yaw: sp.yaw };
    });
    await step(90);
    const lying = await ev(() => { const p = window.__NH.activities.current.run.p; return { mode: p.mode, down: p.down }; });
    await shot('amb_2_patient', { x: p.x, z: p.z, a: p.yaw + Math.PI, d: 6, h: 3.5, up: 0.2 });
    // driven up with W, stopped beside the patient with the brake
    await ev(() => { const g = window.__NH, c = g.activities.current, v = g.vehicle, sp = c.run.spot, ux = Math.sin(sp.yaw), uz = Math.cos(sp.yaw); v.place(sp.x + ux * 3, g.world.groundAt(sp.x + ux * 3, sp.z + uz * 3), sp.z + uz * 3, sp.yaw); v.vel.set(ux * 2.5, 0, uz * 2.5); });
    await page.keyboard.down('Space');
    const started = await stepUntil((g) => g.activities.current.run.stage === 'load', 400);
    await page.keyboard.up('Space');
    if (started < 0) return fail('stopping by the patient did not start the loading');
    // the game's own camera steps to the side for the loading: three pictures of it
    await step(45);
    await shot('amb_3_lifted', null);
    await step(75);
    await shot('amb_4_carried', null);
    await step(55);
    await shot('amb_5_slid_in', null);
    const cut = await ev(() => { const g = window.__NH, run = g.activities.current.run; return { cam: !!g.debugCam, side: run.camSide, st: g.jobs.stretcher.visible, actor: !!run.actor, y: g.jobs.stretcher.position.y - g.world.groundAt(g.jobs.stretcher.position.x, g.jobs.stretcher.position.z) }; });
    if (await stepUntil((g) => g.activities.current.run.stage === 'ride', 600) < 0) return fail('the patient never got aboard');
    // a rough ride: a crash on the way costs health
    const h0 = await ev(() => window.__NH.activities.current.run.health);
    await page.keyboard.down('KeyW'); await step(240); await page.keyboard.up('KeyW');
    const h1 = await ev(() => { const g = window.__NH; g.vehicle.crash(g.vehicle.pos.x, g.vehicle.pos.y, g.vehicle.pos.z, 1, 0, 14); return g.activities.current.run.health; });
    await step(5);
    const h2 = await ev(() => window.__NH.activities.current.run.health);
    await shot('amb_6_ride', null);
    const m0 = (await state()).money;
    await ev(() => { const g = window.__NH, c = g.activities.current, v = g.vehicle, t = c.target; v.place(t.x, g.world.groundAt(t.x, t.z), t.z, v.yaw); v.vel.set(0, 0, 0); });
    await stepUntil((g) => g.activities.current && g.activities.current.done >= 1, 300);
    const s = await state();
    await endAll();
    log(`paramedic: patient ${p.mode}; health ${h0.toFixed(0)} -> ${h1.toFixed(0)} after four seconds of driving -> ${h2.toFixed(0)} after a crash; level ${s.level}, +$${s.money - m0}`);
    log(`paramedic: the patient ${lying.mode} (${lying.down.toFixed(2)}); the loading: side camera ${cut.cam} (side ${cut.side}), stretcher shown ${cut.st}, ${cut.y.toFixed(2)} m up, patient on it ${cut.actor}`);
    if (lying.mode !== 'down' || lying.down < 0.9) return fail('the patient was not lying down');
    if (!cut.st || !cut.actor) return fail('no stretcher with the patient on it during the loading');
    if (!(h2 < h1 - 5)) return fail('a crash did not hurt the patient');
    if (s.level !== 2 || s.money <= m0) return fail('the patient was not delivered');
    return null;
});

check('fire', async () => {
    await fresh();
    const b = await toBase('fire');
    if (!b || !b.appeared) return fail('no fire engine at its base');
    await shot('fire_1_base', { x: b.x, z: b.z, a: b.yaw + 2.2, d: 14, h: 5 });
    if (!await getIn()) return fail('F did not put the player into the fire engine');
    await key('KeyE');
    if ((await state()).job !== 'fire') return fail('E did not start the shift');
    const seen = [];
    await page.keyboard.down('Space');          // (the handbrake held, as anyone would on a hill)
    for (let round = 0; round < 3; round++) {
        const A = await ev(() => {
            const g = window.__NH, c = g.activities.current, run = c.run, A = run.at, v = g.vehicle;
            let ex = run.spot.x, ez = run.spot.z;
            if (A.type !== 'building') { ex = run.spot.x + Math.sin(run.spot.yaw) * 20; ez = run.spot.z + Math.cos(run.spot.yaw) * 20; }
            v.place(ex, g.world.groundAt(ex, ez), ez, Math.atan2(A.x - ex, A.z - ez)); v.vel.set(0, 0, 0);
            c.limit += 200;
            return { type: A.type, x: A.x, z: A.z, ex, ez };
        });
        if (await stepUntil((g) => g.activities.current.run.lit && g.activities.current.run.n > 0, 400) < 0) return fail(`${A.type}: nothing burns`);
        await step(240);
        const n0 = await ev(() => window.__NH.activities.current.run.count());
        const camA = Math.atan2(A.ex - A.x, A.ez - A.z) + 0.7;
        await shot(`fire_${round + 2}_${A.type}_burning`, { x: A.x, z: A.z, a: camA, d: 17, h: 5, up: 1.5 });
        // left alone it spreads
        const spread = await stepUntil((g, n0) => g.activities.current.run.count() > n0, 1500, n0);
        const n1 = await ev(() => window.__NH.activities.current.run.count());
        // the mouse button held, the camera on the fire
        await ev((A) => { const g = window.__NH, vp = g.vehicle.group.position; g.debugCam = { x: vp.x, y: vp.y + 3, z: vp.z, yaw: Math.atan2(A.x - vp.x, A.z - vp.z), pitch: 0 }; }, A);
        await page.mouse.move(480, 300);
        await page.mouse.down(); await step(3); await page.mouse.up(); await step(2);      // (the first click only takes the mouse)
        await page.mouse.down();
        await step(30);
        let fire = await ev(() => window.__NH.input.state.fire);
        if (!fire) { await ev(() => { const g = window.__NH; g.input.buttons |= 1; g.input.fireBlocked = false; }); await step(3); fire = await ev(() => window.__NH.input.state.fire); seen.push('(the mouse button was set by the test: the page would not take the click)'); }
        await step(40);
        // (the picture from the side, the water in the air)
        await ev(() => { window.__NH.weapons.fx.hold = true; });
        await shot(`fire_${round + 2}_${A.type}_water`, { x: (A.x + A.ex) / 2, z: (A.z + A.ez) / 2, a: camA + 0.9, d: 19, h: 6, up: 2 });
        // spot after spot: the camera turned on each until it is out
        const out = await ev(async (A) => {
            const g = window.__NH, J = g.jobs; g.timeScale = 0; const F = g.crimes.fire, c = g.activities.current, level = c.done, v = g.vehicle;
            const nodes = () => F.nodes.filter((n) => n.by === 'job' && Math.abs(n.x - A.x) < 70 && Math.abs(n.z - A.z) < 70);
            let frames = 0, turn = 0, missed = 0;
            const sp = c.run.spot, ux = Math.sin(sp.yaw), uz = Math.cos(sp.yaw);
            while (c.done === level && g.activities.current === c && frames < 9000) {
                const list = nodes();
                if (!list.length) { g.frame(); frames++; continue; }
                const n = list[turn % list.length], vp = v.group.position, d = Math.hypot(n.x - vp.x, n.z - vp.z);
                let best = 0, bd = 1e9;
                for (let pch = -0.9; pch <= 0.5; pch += 0.07) {
                    g.debugCam = { x: vp.x, y: vp.y + 3, z: vp.z, yaw: Math.atan2(n.x - vp.x, n.z - vp.z), pitch: pch };
                    g.frame(); frames++;
                    if (J.jet.has) { const e = Math.hypot(J.jet.hit.x - n.x, J.jet.hit.z - n.z); if (e < bd) { bd = e; best = pch; } }
                }
                g.debugCam = { x: vp.x, y: vp.y + 3, z: vp.z, yaw: Math.atan2(n.x - vp.x, n.z - vp.z), pitch: best };
                for (let k = 0; k < 200 && F.nodes.includes(n) && c.done === level; k++) { g.frame(); frames++; }
                if (F.nodes.includes(n)) {
                    // not reached from here: the next spot, and after a few the engine moves along the road (as a player would)
                    turn++; missed++;
                    if (missed % 3 === 0) { const far = A.type === 'building' ? 8 : 14, k = ((missed / 3) % 2 ? 1 : -1) * (far + 6 * Math.floor(missed / 6)), x = sp.x + ux * k, z = sp.z + uz * k; v.place(x, g.world.groundAt(x, z), z, Math.atan2(A.x - x, A.z - z)); v.vel.set(0, 0, 0); }
                }
            }
            return { ok: c.done === level + 1, frames };
        }, A);
        await step(0);
        await page.mouse.up();
        await ev(() => { const g = window.__NH; g.input.buttons = 0; g.debugCam = null; });
        seen.push(`${A.type}: ${n0} spots burning, ${n1} after being left alone${spread < 0 ? ' (DID NOT SPREAD)' : ''}, out after ${(out.frames / 60).toFixed(0)} s of water`);
        if (!fire) return fail('the fire button did not spray');
        if (spread < 0) return fail(`${A.type}: the fire did not spread when left`);
        if (!out.ok) return fail(`${A.type}: the fire would not go out (${seen.join('; ')})`);
        await step(10);
    }
    await page.keyboard.up('Space');
    const s = await state();
    await endAll();
    log(`fire: ${seen.join('; ')}; level ${s.level}`);
    return null;
});

check('taxi', async () => {
    await fresh();
    const b = await toBase('taxi', false);
    if (!b || !b.appeared) return fail('no taxi at the rank');
    await shot('taxi_1_rank', { x: b.x, z: b.z, a: b.yaw + 2.2, d: 10, h: 3.5 });
    if (!await getIn()) return fail('F did not put the player into the taxi');
    await key('KeyE');
    if ((await state()).job !== 'taxi') return fail(`E did not start the shift (hint "${(await state()).hint}")`);
    const sp = await ev(() => { const g = window.__NH, c = g.activities.current, sp = c.run.spot, v = g.vehicle; v.place(sp.x, g.world.groundAt(sp.x, sp.z), sp.z, sp.yaw); v.vel.set(0, 0, 0); return { x: sp.x, z: sp.z, yaw: sp.yaw }; });
    await step(8);
    await shot('taxi_2_fare_waiting', { x: sp.x, z: sp.z, a: sp.yaw + Math.PI / 2 + 0.5, d: 9, h: 2.5 });
    if (await stepUntil((g) => g.activities.current.run.stage === 'board', 300) < 0) return fail('the fare did not come to the car');
    await step(100);
    await shot('taxi_3_walking_up', { x: sp.x, z: sp.z, a: sp.yaw - Math.PI / 2 + 0.6, d: 7, h: 2.2 });
    await step(110);
    await shot('taxi_4_getting_in', { x: sp.x, z: sp.z, a: sp.yaw - Math.PI / 2 + 0.6, d: 6, h: 2 });
    if (await stepUntil((g) => g.activities.current.run.stage === 'ride', 1500) < 0) return fail('the fare never sat down');
    const seated = await ev(() => !!window.__NH.people.seq.passenger);
    const sub = await ev(() => (document.getElementById('subtitle') || { innerText: '' }).innerText);
    await shot('taxi_5_named_place', { x: sp.x, z: sp.z, a: sp.yaw - Math.PI / 2 + 0.3, d: 5, h: 1.6 });
    // a smooth ride and a rough one: the bar falls with a crash
    const r0 = await ev(() => window.__NH.activities.current.run.smooth);
    await ev(() => { const g = window.__NH; g.vehicle.crash(g.vehicle.pos.x, g.vehicle.pos.y, g.vehicle.pos.z, 1, 0, 12); });
    await step(5);
    const r1 = await ev(() => window.__NH.activities.current.run.smooth);
    const m0 = (await state()).money;
    await ev(() => { const g = window.__NH, c = g.activities.current, v = g.vehicle, t = c.target; v.place(t.x, g.world.groundAt(t.x, t.z), t.z, t.yaw || 0); v.vel.set(0, 0, 0); });
    await stepUntil((g) => g.activities.current && g.activities.current.done >= 1, 300);
    await step(120);
    await shot('taxi_6_getting_out', await ev(() => { const g = window.__NH, p = g.vehicle.group.position; return { x: p.x, z: p.z, a: g.vehicle.yaw - Math.PI / 2 + 0.5, d: 7, h: 2.2 }; }));
    const s = await state();
    await endAll();
    log(`taxi: seated ${seated}; said "${sub}"; ride ${r0.toFixed(0)} -> ${r1.toFixed(0)} after a crash; level ${s.level}, +$${s.money - m0}`);
    if (!seated) return fail('the fare was not in the seat');
    if (!(r1 < r0)) return fail('a crash did not spoil the ride');
    if (s.level !== 2 || s.money <= m0) return fail('the fare did not pay');
    return null;
});

check('rubbish', async () => {
    await fresh();
    const b = await toBase('rubbish');
    if (!b || !b.appeared) return fail('no refuse truck at the depot');
    if (!await getIn()) return fail('F did not put the player into the refuse truck');
    await key('KeyE');
    if ((await state()).job !== 'rubbish') return fail(`E did not start the round (hint "${(await state()).hint}")`);
    const st = await ev(() => { const g = window.__NH, c = g.activities.current, s = c.run.stops[0], v = g.vehicle; v.place(s.x, g.world.groundAt(s.x, s.z), s.z, v.yaw); v.vel.set(0, 0, 0); return { x: s.bx, z: s.bz, n: c.run.stops.length, sacks: g.jobs.sacks.count }; });
    await step(3);
    await shot('rubbish_1_sacks', { x: st.x, z: st.z, a: await ev(() => window.__NH.vehicle.yaw + Math.PI), d: 7, h: 4, up: 0.3 });
    const r = await ev(async () => {
        const g = window.__NH; g.timeScale = 0; const c = g.activities.current, run = c.run, v = g.vehicle;
        for (let k = 0; k < run.stops.length && g.activities.current === c && c.done === 0; k++) { const s = run.stops[k]; v.place(s.x, g.world.groundAt(s.x, s.z), s.z, v.yaw); v.vel.set(0, 0, 0); for (let i = 0; i < 400 && run.idx === k; i++) g.frame(); }
        const sacks = g.jobs.sacks.count, m0 = g.money;
        const t = c.target; v.place(t.x, g.world.groundAt(t.x, t.z), t.z, v.yaw); v.vel.set(0, 0, 0);
        for (let i = 0; i < 200 && c.done === 0; i++) g.frame();
        return { sacks, done: c.done, paid: g.money - m0 };
    });
    await step(0);
    await endAll();
    log(`rubbish: ${st.n} stops, ${st.sacks} sacks at the kerb, ${r.sacks} left after the round, level done ${r.done}, +$${r.paid}`);
    if (st.sacks < st.n * 3 || r.sacks !== 0 || r.done !== 1 || r.paid <= 0) return fail('the round did not go through');
    return null;
});

check('bus', async () => {
    await fresh();
    const b = await toBase('bus');
    if (!b || !b.appeared) return fail('no bus at the depot');
    await shot('bus_1_depot', { x: b.x, z: b.z, a: b.yaw + 2.2, d: 15, h: 5 });
    if (!await getIn()) return fail('F did not put the player into the bus');
    await key('KeyE');
    if ((await state()).job !== 'bus') return fail(`E did not start the route (hint "${(await state()).hint}")`);
    const st = await ev(() => { const g = window.__NH, c = g.activities.current, s = c.run.stops[0], v = g.vehicle; v.place(s.x + 30, g.world.groundAt(s.x + 30, s.z), s.z, 0); v.vel.set(0, 0, 0); return { x: s.x, z: s.z }; });
    await step(10);
    await ev(() => { const g = window.__NH, c = g.activities.current, s = c.run.stops[0], v = g.vehicle, e = s.edge, N = g.world.plan.nodes, yaw = Math.atan2(N[e.b].x - N[e.a].x, N[e.b].z - N[e.a].z); v.place(s.x, g.world.groundAt(s.x, s.z), s.z, yaw); v.vel.set(0, 0, 0); });
    await stepUntil((g) => !!g.activities.current.run.boarding, 200);
    await step(40);
    await shot('bus_2_boarding', { x: st.x, z: st.z, a: await ev(() => window.__NH.vehicle.yaw - Math.PI / 2 + 0.5), d: 11, h: 3 });
    const r = await ev(async () => {
        const g = window.__NH; g.timeScale = 0; const c = g.activities.current, run = c.run, v = g.vehicle, m0 = g.money;
        let waited = 0;
        for (let k = run.idx; k < run.stops.length && g.activities.current === c && c.done === 0; k++) {
            const s = run.stops[k];
            if (k > run.idx || !run.boarding) { v.place(s.x + 30, g.world.groundAt(s.x + 30, s.z), s.z, 0); v.vel.set(0, 0, 0); for (let i = 0; i < 10; i++) g.frame(); v.place(s.x, g.world.groundAt(s.x, s.z), s.z, 0); v.vel.set(0, 0, 0); }
            waited += (s.wait || []).length;
            for (let i = 0; i < 900 && run.idx === k && c.done === 0; i++) g.frame();
        }
        return { done: c.done, paid: g.money - m0, waited, fares: run.fares };
    });
    await step(0);
    await endAll();
    log(`bus: ${r.waited} people waiting at the stops, level done ${r.done}, +$${r.paid}`);
    if (r.done !== 1 || r.paid <= 0 || r.waited < 2) return fail('the route did not go through');
    return null;
});

check('police', async () => {
    await fresh();
    const b = await toBase('police', false);
    if (!b || !b.appeared) return fail('no patrol car at the police station');
    if (!await getIn()) return fail('F did not put the player into the patrol car');
    const w = await state();
    await key('KeyE');
    if ((await state()).job !== 'police') return fail(`E did not start the patrol (hint "${w.hint}", wanted ${w.wanted})`);
    if (await stepUntil((g) => g.activities.current.run.stage === 'chase', 900) < 0) return fail('no offender turned up');
    await stepUntil((g) => g.activities.current.run.pur.car.speed > 8, 600);
    // behind it, and a picture; then rammed with the W key held
    await ev(() => { const g = window.__NH, q = g.activities.current.run.pur.car, v = g.vehicle, f = new (v.pos.constructor)(0, 0, 1).applyQuaternion(q.group.quaternion); const x = q.group.position.x - f.x * 13, z = q.group.position.z - f.z * 13; v.place(x, g.world.groundAt(x, z), z, Math.atan2(f.x, f.z)); v.vel.copy(q.vel); window.__q = q; });
    await step(10);
    await shot('police_1_offender', null);
    const r = await ev(async () => {
        const g = window.__NH; g.timeScale = 0; const c = g.activities.current, q = window.__q, v = g.vehicle, f = new (v.pos.constructor)(), m0 = g.money;
        const p0 = { x: q.group.position.x, z: q.group.position.z };
        let fastest = 0, frames = 0;
        // rammed from behind again and again (the patrol car put on its tail at speed), as a player would
        while (c.done === 0 && g.activities.current === c && frames < 7000) {
            f.set(0, 0, 1).applyQuaternion(q.group.quaternion);
            const x = q.group.position.x - f.x * (q.hl + v.hl + 0.5), z = q.group.position.z - f.z * (q.hl + v.hl + 0.5);
            v.place(x, g.world.groundAt(x, z), z, Math.atan2(f.x, f.z));
            v.vel.set(f.x * (q.speed + 11), 0, f.z * (q.speed + 11));
            for (let i = 0; i < 14; i++) { g.frame(); frames++; fastest = Math.max(fastest, q.speed); }
        }
        return { done: c.done, paid: g.money - m0, fastest, went: Math.hypot(q.group.position.x - p0.x, q.group.position.z - p0.z), how: c.run.pur.how, dmg: q.damage, wanted: g.police.wanted };
    });
    await step(30);
    await shot('police_2_stopped', await ev(() => { const p = window.__q.group.position; return { x: p.x, z: p.z, a: 1, d: 10, h: 3 }; }));
    await endAll();
    log(`police: the offender reached ${(r.fastest * 3.6).toFixed(0)} km/h, went ${r.went.toFixed(0)} m, stopped (${r.how}, damage ${r.dmg.toFixed(2)}); level done ${r.done}, +$${r.paid}, wanted ${r.wanted}`);
    if (r.done !== 1 || r.paid <= 0) return fail('the offender was not stopped');
    return null;
});

// encounters: started at their place as the game starts them, a picture of each
const encounter = (kind, foot, pics) => check(kind, async () => {
    await fresh();
    const s = await ev(({ kind, foot }) => {
        const g = window.__NH, O = window.__O, map = g.activities.map;
        let best = null, bd = 1e12;
        for (const s of map.sites) { if (s.kind !== kind) continue; const d = (s.x - O.x) ** 2 + (s.z - O.z) ** 2; if (d < bd) { bd = d; best = s; } }
        if (!best) return null;
        window.__s = best;
        if (foot) { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); g.player.place(best.x + 2.5, g.world.groundAt(best.x + 2.5, best.z + 2, 1e9), best.z + 2, 0); }
        else { const v = g.vehicle; v.place(best.x, g.world.groundAt(best.x, best.z), best.z - 30, 0); v.vel.set(0, 0, 0); }
        return { x: best.x, z: best.z, name: best.name };
    }, { kind, foot });
    if (!s) return null;
    await step(40);
    const ok = await ev(() => { const g = window.__NH; g.encounters.gapUntil = 0; return g.encounters.start(window.__s); });
    if (!ok) return fail(`${s.name} did not start`);
    return pics(s);
});
encounter('chase', false, async () => {
    await stepUntil((g) => g.activities.current && g.activities.current.pur.car.speed > 8, 600);
    await step(120);
    await shot('enc_chase', await ev(() => { const g = window.__NH, c = g.activities.current, p = c.pur.car.group.position; return { x: p.x, z: p.z, a: c.pur.car.yaw + 0.5, d: 16, h: 6 }; }));
    const r = await ev(() => { const g = window.__NH, c = g.activities.current; return { units: c.patrols.units.length, speed: c.pur.car.speed, sirens: c.patrols.units.filter((u) => u.car.siren).length, near: c.patrols.units.map((u) => Math.round(u.car.group.position.distanceTo(c.pur.car.group.position))) }; });
    await endAll();
    log(`chase: the getaway car at ${(r.speed * 3.6).toFixed(0)} km/h, ${r.units} patrol car(s) ${r.near.join(' and ')} m behind it, sirens on ${r.sirens}`);
    return r.units > 0 && r.speed > 5 ? null : fail('no real chase');
});
encounter('robbery', true, async () => {
    await step(25);
    await ev(() => { const g = window.__NH, r = g.activities.current.robber, P = g.player.pos; g.rig.yaw = Math.atan2(r.x - P.x, r.z - P.z); g.rig.pitch = -0.1; });
    await step(6);
    await shot('enc_robbery_1', null);
    await ev(() => { const g = window.__NH, c = g.activities.current; g.peds.shoved(c.robber, 1, 0); });
    await stepUntil((g) => g.activities.current.state === 'ground', 300);
    await step(20);
    await shot('enc_robbery_2_bag', await ev(() => { const b = window.__NH.activities.current.bag; return { x: b.x, z: b.z, a: 1, d: 5, h: 2, up: 0.2 }; }));
    const st = await ev(() => window.__NH.activities.current.state);
    await endAll();
    return st === 'ground' ? null : fail('the robber did not drop the bag');
});
encounter('lift', false, async () => {
    await ev(() => { const g = window.__NH, c = g.activities.current, v = g.vehicle; v.place(c.p.x + 3, g.world.groundAt(c.p.x + 3, c.p.z), c.p.z, 0); v.vel.set(0, 0, 0); });
    await stepUntil((g) => g.activities.current.stage === 'board', 200);
    await step(130);
    await shot('enc_lift_getting_in', await ev(() => { const g = window.__NH, p = g.vehicle.group.position; return { x: p.x, z: p.z, a: g.vehicle.yaw - Math.PI / 2 + 0.5, d: 6.5, h: 2 }; }));
    const ok = await stepUntil((g) => g.activities.current && g.activities.current.stage === 'ride', 1500);
    await endAll();
    return ok >= 0 ? null : fail('the hitch-hiker never got in');
});
encounter('breakdown', false, async () => {
    await step(30);
    await shot('enc_breakdown', await ev(() => { const g = window.__NH, p = g.activities.current.bd.group.position; return { x: p.x, z: p.z, a: g.activities.current.bd.yaw + 0.7, d: 9, h: 3 }; }));
    await endAll();
    return null;
});
encounter('drunk', false, async () => {
    await stepUntil((g) => g.activities.current && g.activities.current.pur.car.speed > 4, 600);
    // how far it wanders across the road while it drives
    const r = await ev(() => {
        const g = window.__NH, c = g.activities.current, q = c.pur.car;
        let minS = 1, maxS = -1;
        g.timeScale = 0;
        for (let i = 0; i < 600; i++) { g.frame(); minS = Math.min(minS, q.controls.steer); maxS = Math.max(maxS, q.controls.steer); }
        g.timeScale = 1e-7;
        return { minS, maxS, speed: q.speed };
    });
    await shot('enc_drunk', await ev(() => { const g = window.__NH, c = g.activities.current, p = c.pur.car.group.position; return { x: p.x, z: p.z, a: c.pur.car.yaw + 0.4, d: 13, h: 6 }; }));
    await endAll();
    log(`drunk: ${(r.speed * 3.6).toFixed(0)} km/h, steering between ${r.minS.toFixed(2)} and ${r.maxS.toFixed(2)}`);
    return r.maxS - r.minS > 0.5 ? null : fail('the drunk driver drove straight');
});
encounter('fight', true, async () => {
    await ev(() => { const g = window.__NH, s = window.__s, P = g.player.pos; g.rig.yaw = Math.atan2(s.x - P.x, s.z - P.z); g.rig.pitch = -0.15; });
    await step(60);
    await shot('enc_fight', null);
    await endAll();
    return null;
});
encounter('lostdog', true, async () => {
    await ev(() => { const g = window.__NH, d = g.activities.current.dog, P = g.player.pos; g.rig.yaw = Math.atan2(d.x - P.x, d.z - P.z); g.rig.pitch = -0.2; });
    await step(40);
    await ev(() => { const g = window.__NH, d = g.activities.current.dog, P = g.player.pos; g.rig.yaw = Math.atan2(d.x - P.x, d.z - P.z); });
    await step(4);
    await shot('enc_lostdog', null);
    await endAll();
    return null;
});
encounter('loose', true, async () => {
    await ev(() => { const g = window.__NH, a = g.activities.current.a, P = g.player.pos; g.rig.yaw = Math.atan2(a.x - P.x, a.z - P.z); g.rig.pitch = -0.2; });
    await step(40);
    await ev(() => { const g = window.__NH, a = g.activities.current.a, P = g.player.pos; g.rig.yaw = Math.atan2(a.x - P.x, a.z - P.z); });
    await step(4);
    await shot('enc_loose', null);
    await endAll();
    return null;
});
check('rampage', async () => {
    await fresh();
    const s = await ev(() => {
        const g = window.__NH, O = window.__O, map = g.activities.map;
        let best = null, bd = 1e12;
        for (const s of map.sites) { if (s.kind !== 'rampage') continue; const d = (s.x - O.x) ** 2 + (s.z - O.z) ** 2; if (d < bd) { bd = d; best = s; } }
        if (!best) return null;
        g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); g.player.place(best.x, g.world.groundAt(best.x, best.z, 1e9), best.z, 0); map.nearT = 0;
        return { x: best.x, z: best.z };
    });
    if (!s) return null;
    await step(10);
    await key('KeyE');
    if ((await state()).kind !== 'rampage') return fail(`E did not start the rampage (hint "${(await state()).hint}")`);
    await stepUntil((g) => g.activities.current.gang.length >= 3, 400);
    await step(200);
    await ev(() => { window.__NH.weapons.L.health = 100; });
    await shot('rampage_gang', null);
    const r = await ev(() => { const g = window.__NH, c = g.activities.current; return { way: c.way, gang: c.gang.length, marks: g.jobs.marks.mesh.count }; });
    await endAll();
    log(`rampage (${r.way}): ${r.gang} of the gang out, ${r.marks} marked`);
    return r.gang >= 3 && r.marks >= 1 ? null : fail('no marked gang');
});

// What the piece costs: draw calls (the scene drawn at a city street, Low), the script
// time of the jobs' frame, and the shader programs before and after everything was played.
check('cost', async () => {
    await fresh();
    const calls = async (frames = 5) => {
        await ev(() => { const g = window.__NH; g.noDraw = false; g.timeScale = 1e-7; });
        const f0 = await ev(() => window.__NH.stats.frames);
        await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + 3, { timeout: 300000 });
        let n = 0;
        for (let k = 0; k < frames; k++) {
            const f1 = await ev(() => window.__NH.stats.frames);
            await page.waitForFunction((f) => window.__NH.stats.frames >= f, f1 + 1, { timeout: 300000 });
            n += await ev(() => (window.__NH_frameStats || window.__NH.renderer.info.render).calls);
        }
        await ev(() => { const g = window.__NH; g.noDraw = true; });
        return n / frames;
    };
    const time = (what) => ev((what) => {
        const g = window.__NH, J = g.jobs, a = g.activities;
        g.timeScale = 0;
        const t0 = performance.now();
        let n = 0;
        if (what === 'jobs') { for (let k = 0; k < 3000; k++) J.update(1 / 60, g); n = 3000; }
        else if (what === 'slots') { for (let k = 0; k < 300; k++) J.updateSlots(); n = 300; }
        else if (what === 'blips') { const out = []; for (let k = 0; k < 300; k++) { out.length = 0; J.blips(out); } n = 300; }
        else { for (let k = 0; k < 1500; k++) { if (a.current && a.current.update) a.current.update(1 / 60); J.update(1 / 60, g); } n = 1500; }
        const ms = (performance.now() - t0) / n;
        g.timeScale = 1e-7;
        return ms;
    }, what);
    const progs = () => ev(() => window.__NH.renderer.info.programs.length);
    const out = {};
    out.progs0 = await progs();
    out.idleMs = await time('jobs');
    out.slotsMs = await time('slots');
    out.blipsMs = await time('blips');
    out.slots = await ev(() => window.__NH.jobs.slots.length);
    // a service vehicle standing at its base
    const b = await toBase('tow');
    if (!b || !b.appeared) return fail('no tow truck');
    await step(30);
    out.withTruck = await calls();
    await ev(() => { window.__sl.vehicle.group.visible = false; });
    out.withoutTruck = await calls();
    await ev(() => { window.__sl.vehicle.group.visible = true; });
    // a tow shift with a car on the hook
    await ev(() => { const g = window.__NH, v = window.__sl.vehicle; g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); if (g.people.seq.player) g.people.seq.player.finish(true); g.enterVehicle(v, true); v.awake = true; });
    await step(40);
    await key('KeyE');
    await ev(() => { const g = window.__NH, c = g.activities.current, v = g.vehicle, sp = c.run.spot; v.place(sp.x + 60, g.world.groundAt(sp.x + 60, sp.z), sp.z, 0); v.vel.set(0, 0, 0); });
    if (await stepUntil((g) => !!g.activities.current.run.bd, 600) < 0) return fail('no broken-down car');
    await ev(() => { const g = window.__NH, bd = g.activities.current.run.bd, v = g.vehicle, f = new (v.pos.constructor)(0, 0, 1).applyQuaternion(bd.group.quaternion), d = bd.hl + v.hl + 1.2; v.place(bd.group.position.x + f.x * d, g.world.groundAt(bd.group.position.x, bd.group.position.z), bd.group.position.z + f.z * d, Math.atan2(f.x, f.z)); v.vel.set(0, 0, 0); });
    await step(10);
    await key('KeyE');
    await step(80);
    out.hooked = await ev(() => !!window.__NH.jobs.hitch.car);
    out.towMs = await time('shift');
    out.withHitch = await calls();
    await ev(() => { const H = window.__NH.jobs.hitch; H.arm.visible = false; H.bar.visible = false; });
    out.withoutHitch = await calls();
    await endAll();
    // a fire with the water on it
    const fb = await toBase('fire');
    if (fb && fb.appeared) {
        await ev(() => { const g = window.__NH, v = window.__sl.vehicle; g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); if (g.people.seq.player) g.people.seq.player.finish(true); g.enterVehicle(v, true); v.awake = true; });
        await step(40);
        await key('KeyE');
        const A = await ev(() => { const g = window.__NH, c = g.activities.current, run = c.run, A = run.at, v = g.vehicle; const ex = run.spot.x + (A.type === 'building' ? 0 : Math.sin(run.spot.yaw) * 20), ez = run.spot.z + (A.type === 'building' ? 0 : Math.cos(run.spot.yaw) * 20); v.place(ex, g.world.groundAt(ex, ez), ez, Math.atan2(A.x - ex, A.z - ez)); v.vel.set(0, 0, 0); c.limit += 300; return { x: A.x, z: A.z }; });
        await stepUntil((g) => g.activities.current.run.lit && g.activities.current.run.n > 0, 400);
        await step(120);
        await ev((A) => { const g = window.__NH, vp = g.vehicle.group.position; g.debugCam = { x: vp.x, y: vp.y + 3, z: vp.z, yaw: Math.atan2(A.x - vp.x, A.z - vp.z), pitch: 0.05 }; g.input.buttons |= 1; g.input.fireBlocked = false; }, A);
        await step(60);
        out.fireMs = await time('shift');
        out.fireCalls = await calls();
        await ev(() => { const g = window.__NH; g.input.buttons = 0; g.debugCam = null; const F = g.crimes.fire; for (const n of F.nodes) if (n.by === 'job') n.fuel = 0; });
        await step(30);
        out.afterFireCalls = await calls();
        await endAll();
    }
    out.progs1 = await progs();
    log(`cost: shader programs ${out.progs0} before, ${out.progs1} after a tow shift and a fire call`);
    log(`cost: ${out.slots} bases; jobs.update with nothing on ${out.idleMs.toFixed(4)} ms a frame; the bases looked over (once a second) ${out.slotsMs.toFixed(3)} ms; their blips (ten times a second) ${out.blipsMs.toFixed(3)} ms`);
    log(`cost: frame draw calls with the tow truck at its base ${out.withTruck.toFixed(1)}, without it ${out.withoutTruck.toFixed(1)}`);
    log(`cost: towing (hooked ${out.hooked}): shift and jobs ${out.towMs.toFixed(4)} ms a frame; draw calls with the lift ${out.withHitch.toFixed(1)}, without ${out.withoutHitch.toFixed(1)}`);
    if (out.fireMs !== undefined) log(`cost: a fire with the cannon on it: shift and jobs ${out.fireMs.toFixed(4)} ms a frame; draw calls ${out.fireCalls.toFixed(1)}, with the fire out and the water off ${out.afterFireCalls.toFixed(1)}`);
    if (out.progs1 !== out.progs0) return fail(`shader programs were compiled in play: ${out.progs0} -> ${out.progs1}`);
    return null;
});

// ---------------------------------------------------------------------- run
let code = 0;
try {
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
    const fatal = await ev(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal}`);
    await ev(() => { const g = window.__NH; Object.assign(g.settings, { softBody: false, autosave: 0 }); g.noDraw = true; g.clock.getDelta = () => 1 / 60; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } document.getElementById('btn-play').click(); });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    // (the page's own loop is stopped: the checks step the game themselves)
    await ev(() => { const g = window.__NH; g.input.wantLock = false; g.timeScale = 1e-7; });
    for (const c of checks.filter(wanted)) {
        const t0 = Date.now();
        let res;
        try { res = await c.run(); } catch (e) {
            res = `threw: ${String(e && e.stack || e).slice(0, 500)}`;
            try { res += ` | ${JSON.stringify(await ev(() => { const g = window.__NH; return { state: g.state, mode: g.mode, health: g.weapons.health, down: !!g.weapons.down, wanted: g.police.wanted, cur: g.activities.current && g.activities.current.kind, msg: document.getElementById('msg').textContent, big: (g.ui.e.big || {}).textContent }; }))}`; } catch (e2) { /* the page is gone */ }
        }
        results.push({ name: c.name, res });
        log(`${res ? 'FAIL' : 'ok  '} ${c.name}${res ? `: ${res}` : ''} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
        try { await endAll(); await page.keyboard.up('KeyW'); await page.keyboard.up('KeyA'); await page.keyboard.up('KeyS'); await page.mouse.up(); } catch (e) { /* next */ }
    }
} catch (e) { console.error('[jobs]', e); code = 1; }
for (const e of errors.slice(0, 12)) log('problem:', e);
if (errors.length || results.some((r) => r.res)) code = 1;
log(code ? 'FAILED' : 'all checks pass');
clearTimeout(deadline);
await browser.close();
process.exit(code);
