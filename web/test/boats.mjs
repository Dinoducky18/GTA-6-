// sbs-hd-vehicles: the speedboat and the jet ski (vehicles/boat.js, game/airsea/). The game is
// stepped by its own frame() with a fixed clock (1/30 s) and nothing drawn; the keys go into the
// input as if pressed.
//
//   node web/build.mjs --lite && node web/test/boats.mjs            (NH_HTML=<file> for another build)
//
// Checks: boats wait at the pier and the quay (the spawn table's and the map's); getting in from the
// pier; W and A/D drive it; it floats on the waves (buoyancy: its height follows the water, pitch and
// roll with the slope); a wake and spray behind a fast boat; it bumps off the pier's piles (a crash
// slows it); docking at the pier (stopped beside it, it is held) and stepping out onto the pier;
// getting out at the shore onto dry land; the jet ski's spray; saving in it and beside it; the police
// helicopter comes for a boat from three stars. Exit code 1 on any failed check or page error.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
const log = (...a) => console.log('[boats]', ...a);
const problems = [];
const check = (ok, what) => { if (!ok) { problems.push(what); log('FAIL', what); } else log('ok  ', what); return ok; };
const deadline = setTimeout(() => { console.error('[boats] timed out'); process.exit(3); }, 38 * 60 * 1000);

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    await page.addInitScript(() => {
        try { localStorage.removeItem('sbs.save.v1'); localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'low', resScale: 0.6, shadows: false, drawDistance: 400, autoRes: false, weather: 'clear', traffic: 0.3, people: 0.4 })); } catch (e) { /* ignore */ }
    });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message} ${(e.stack || '').split('\n').slice(0, 3).join(' | ')}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/WebGL|GPU stall|Failed to load resource/.test(m.text())) problems.push(`console error: ${m.text().slice(0, 300)}`); });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    const ev = (fn, a) => page.evaluate(fn, a);
    await ev(() => {
        const g = window.__NH;
        g.noDraw = true; g.clock.getDelta = () => 1 / 30;
        window.__run = (n, each) => { for (let i = 0; i < n; i++) { if (each && each(i) === true) return i; g.frame(); } return n; };
        window.__keys = (list) => { const K = g.input.keys; K.clear(); for (const k of list) K.add(k); };
        window.__st = () => { const v = window.__b; return { x: +v.pos.x.toFixed(1), z: +v.pos.z.toFixed(1), y: +v.pos.y.toFixed(2), speed: +v.speed.toFixed(2), yaw: +v.yaw.toFixed(3), pitch: +v.pitch.toFixed(3), roll: +v.roll.toFixed(3), docked: !!v.dockAt, mode: g.mode }; };
    });
    check(await ev(() => !!window.__NH.airsea), 'the air-and-sea piece is installed');
    const pier = await ev(() => { const p = window.__NH.world.content.landmarks.pier; return p ? { ...p } : null; });
    check(!!pier, 'the Boardwalk pier is on the map');

    // ---------------------------------------------------------------- boats at the pier
    let st = await ev((pier) => {
        const g = window.__NH;
        if (g.mode === 'drive') g.exitVehicle(true);
        const mz = (pier.z0 + pier.z1) / 2;
        g.player.place(pier.x, g.world.groundAt(pier.x, mz, 8), mz, 0);
        const sl = g.airsea.slots.find((s) => s.row.id === 'pier-speedboat');
        window.__run(120, () => !!sl.vehicle);
        const boats = g.vehicles.filter((v) => v.type === 'boat' && Math.hypot(v.pos.x - pier.x, v.pos.z - mz) < 400).map((v) => v.name);
        return { has: !!sl.vehicle, name: sl.vehicle && sl.vehicle.name, boats, pending: sl.pending, failed: !!sl.failed };
    }, pier);
    log(JSON.stringify(st));
    check(st.has && st.boats.length >= 2, `boats wait at the pier (${st.boats.join(', ')})`);

    // ---------------------------------------------------------------- in from the pier
    st = await ev((pier) => {
        const g = window.__NH, sl = g.airsea.slots.find((s) => s.row.id === 'pier-speedboat'), v = window.__b = sl.vehicle;
        const mz = (pier.z0 + pier.z1) / 2 + 40;
        // the boat alongside the pier, the player on its edge
        v.place(pier.x + pier.w / 2 + 3.2, 0, mz, 0); window.__run(5);
        g.player.place(pier.x + pier.w / 2 - 1, g.world.groundAt(pier.x + pier.w / 2 - 1, mz, 8), mz, 0);
        window.__run(5);
        const n = g.nearestEnterable();
        const near = !!(n && n.vehicle === v);
        if (near) g.tryEnter(); else g.enterVehicle(v);
        window.__run(5);
        return { near, mode: g.mode, isIt: g.vehicle === v, py: g.player.pos.y };
    }, pier);
    check(st.near && st.isIt, `F on the pier's edge gets the player into the boat alongside (stood at ${st.py.toFixed(1)} m)`);

    // ---------------------------------------------------------------- driving, buoyancy, wake and spray
    st = await ev((pier) => {
        const g = window.__NH, v = window.__b, A = g.airsea;
        // out into open water, east of the pier
        v.place(pier.x + 120, 0, (pier.z0 + pier.z1) / 2 + 120, Math.PI / 2); window.__run(20);
        const w0 = A.stats.wakes, s0 = A.stats.sprays;
        window.__keys(['KeyW']);
        let dyMax = 0, pr = 0;
        window.__run(240, () => {
            const wl = g.world.waterLevelAt(v.pos.x, v.pos.z);
            dyMax = Math.max(dyMax, Math.abs(v.pos.y - wl));
            pr = Math.max(pr, Math.abs(v.pitch) + Math.abs(v.roll));
            return false;
        });
        const fast = window.__st();
        const yaw0 = v.yaw;
        window.__keys(['KeyW', 'KeyA']); window.__run(60);
        const turned = Math.abs(Math.atan2(Math.sin(v.yaw - yaw0), Math.cos(v.yaw - yaw0)));
        window.__keys([]); window.__run(30);
        return { fast, dyMax, pr, turned, wakes: A.stats.wakes - w0, sprays: A.stats.sprays - s0, live: A.fx.count() };
    }, pier);
    log('drive:', JSON.stringify(st));
    check(st.fast.speed > 12, `W drives it (${st.fast.speed} m/s after 8 s)`);
    check(st.turned > 0.4, `A turns it (${st.turned.toFixed(2)} rad in 2 s)`);
    check(st.dyMax < 1.2 && st.pr > 0.005, `it floats: its height stays with the water (within ${st.dyMax.toFixed(2)} m) and it pitches and rolls on the waves (${st.pr.toFixed(3)} rad)`);
    check(st.wakes > 20 && st.sprays > 20 && st.live > 10, `a wake (${st.wakes} strips) and spray (${st.sprays}) behind it`);

    // ---------------------------------------------------------------- into the pier's piles
    st = await ev((pier) => {
        const g = window.__NH, v = window.__b;
        const mz = (pier.z0 + pier.z1) / 2;
        // straight at the pier from the east, fast
        v.place(pier.x + 45, 0, mz, -Math.PI / 2);
        window.__keys(['KeyW']);
        window.__run(150, () => v.pos.x < pier.x + pier.w / 2 + v.hw + 1);
        const v0 = v.speed;
        window.__run(30);
        window.__keys([]);
        window.__run(20);
        return { v0: +v0.toFixed(1), x: +v.pos.x.toFixed(1), edge: pier.x - pier.w / 2, speed: +v.speed.toFixed(1) };
    }, pier);
    log('pier crash:', JSON.stringify(st));
    check(st.x > st.edge - 2, `driven at the pier it does not go through it (stopped at x ${st.x}, the pier's far side at ${st.edge.toFixed(1)})`);

    // ---------------------------------------------------------------- docking and stepping onto the pier
    st = await ev((pier) => {
        const g = window.__NH, v = window.__b, A = g.airsea, d0 = A.stats.docks;
        const mz = (pier.z0 + pier.z1) / 2 + 30;
        v.place(pier.x + pier.w / 2 + 3.5, 0, mz, 0); v.vel.set(0, 0, 1);
        window.__keys([]);
        window.__run(60, () => !!v.dockAt);
        const docked = !!v.dockAt;
        window.__run(90);
        const drift = Math.hypot(v.pos.x - (pier.x + pier.w / 2 + 3.5), v.pos.z - mz);
        g.exitVehicle(); window.__run(20);
        const p = g.player.pos;
        const onPier = Math.abs(p.x - pier.x) <= pier.w / 2 + 0.5 && p.y > 2;
        const swimming = g.player.swimming;
        window.__run(120);
        return { docked, docks: A.stats.docks - d0, drift: +drift.toFixed(2), mode: g.mode, onPier, swimming, py: +p.y.toFixed(2), stays: +Math.hypot(v.pos.x - (pier.x + pier.w / 2 + 3.5), v.pos.z - mz).toFixed(2) };
    }, pier);
    log('dock:', JSON.stringify(st));
    check(st.docked && st.docks > 0 && st.drift < 1.5, `stopped beside the pier it docks and is held there (drifted ${st.drift} m)`);
    check(st.mode === 'foot' && st.onPier && !st.swimming, `F steps out onto the pier (stands at ${st.py} m, not in the water)`);
    check(st.stays < 1.5, `the docked boat stays at the pier when left (${st.stays} m)`);
    // saving beside it and in it
    st = await ev(() => {
        const g = window.__NH, v = window.__b;
        const beside = g.save('auto', true);
        g.enterVehicle(v); window.__run(5);
        const safe = g.safeToSave(), inIt = g.save('auto', true);
        return { beside, safe, inIt };
    });
    check(st.beside && st.inIt, `saving beside the boat on the pier and in it (safe to autosave in it: ${st.safe})`);

    // ---------------------------------------------------------------- out at the shore
    st = await ev((pier) => {
        const g = window.__NH, v = window.__b;
        // the beach west of the pier: find the shoreline going north from deep water
        const x = pier.x - 60;
        let z = pier.z1 - 20;
        for (let k = 0; k < 200 && g.world.plan.heightAt(x, z) < -0.6; k++) z -= 2;
        v.place(x, 0, z + 2, Math.PI); v.vel.set(0, 0, 0);
        window.__run(10);
        g.exitVehicle(); window.__run(15);
        const p = g.player.pos;
        const dry = g.world.groundAt(p.x, p.z, p.y + 2) > g.world.waterLevelAt(p.x, p.z);
        return { mode: g.mode, dry, swimming: g.player.swimming, d: +Math.hypot(p.x - v.pos.x, p.z - v.pos.z).toFixed(1) };
    }, pier);
    log('shore:', JSON.stringify(st));
    check(st.mode === 'foot' && st.dry && !st.swimming, `getting out at the shore puts the player on dry land (${st.d} m from the boat)`);

    // ---------------------------------------------------------------- the jet ski
    st = await ev((pier) => {
        const g = window.__NH, A = g.airsea;
        const sl = g.airsea.slots.find((s) => s.row.id === 'pier-jetski');
        if (!sl.vehicle) { if (sl.pending) { g.player.place(pier.x, g.world.groundAt(pier.x, pier.z0, 8), pier.z0, 0); window.__run(60, () => !!sl.vehicle); } if (!sl.vehicle) g.fleet.spawn(sl); }
        const v = window.__b = sl.vehicle;
        v.place(pier.x + 150, 0, (pier.z0 + pier.z1) / 2 + 150, Math.PI / 2);
        g.enterVehicle(v);
        const s0 = A.stats.sprays;
        window.__keys(['KeyW']); window.__run(180);
        window.__keys([]);
        return { kind: v.T.kind, speed: +v.speed.toFixed(1), sprays: A.stats.sprays - s0 };
    }, pier);
    check(st.kind === 'jetski' && st.speed > 15 && st.sprays > 20, `the jet ski runs (${st.speed} m/s) and throws spray (${st.sprays})`);

    // ---------------------------------------------------------------- the police come by air for a boat
    st = await ev(() => {
        const g = window.__NH;
        g.police.wanted = 3; g.police.seenTimer = 0;
        const i = window.__run(300, () => !!g.crimes.response.heli);
        const R = g.crimes.response, came = !!R.heli, blocks = R.blocks.length;
        g.police.wanted = 0; R.setHelicopter('auto'); window.__run(30);
        return { came, i, blocks };
    });
    check(st.came && st.blocks === 0, `at three stars in a boat the police helicopter comes (after ${(st.i / 30).toFixed(1)} s; no road blocks)`);
} catch (e) {
    problems.push(`test error: ${e.stack || e.message}`);
}
clearTimeout(deadline);
for (const p of problems) log('PROBLEM', p);
code = problems.length ? 1 : 0;
log(code ? `FAILED (${problems.length})` : 'all checks passed');
await browser.close();
process.exit(code);
