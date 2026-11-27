// The Everglades (world/everglades/, game/everglades/, world/animals/florida.js), in the
// built game:
//
//   node web/test/everglades.mjs [--html web/dist/SBS-SandboxSimulator-lite.html] [--quality low|high]
//        [--parts drive,airboat,gator,birds,stall,views] [--views marsh,mangrove,...] [--hours 13,19.3,23]
//        [--w 640 --h 360] [--shots 1]
//
//   drive     the Tamiami Trail from the farmland into the swamp at 100 km/h in a car: the
//             road stays under the wheels the whole way, the swamp's districts are crossed
//   airboat   from the dock in an airboat (the player gets in with F), over the sawgrass to a
//             hammock: it moves over water a car could not, it slides in a turn, it cannot
//             back away fast, it slows on dry ground
//   gator     an alligator on a bank reacts when the player walks close (slides into the
//             water), and bites when he comes closer still (health goes down)
//   birds     a flock of roseate spoonbills in the shallows takes off at a gunshot
//   stall     a car driven into a slough stalls (its engine dies) and floats in the canal
//   acts      the tour, a race and the buggy race run gate to gate and paid, a fish caught, the
//             python hunt paying for a python shot and one caught, a hidden package picked up
//   views     pictures (web/test/shots/everglades_<quality>_<view>_<hour>.jpg) of the marsh,
//             the mangroves, a cypress dome, a gator on a bank, flamingos, the airboat, the
//             dock; by day, at dusk and at night; with draw calls and triangles
// Exit code 0 when every check passes. The pictures are to be looked at.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch (e) {
    const { execSync } = await import('node:child_process');
    playwright = require(path.join(execSync('npm root -g').toString().trim(), 'playwright'));
}
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(arg('html', path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html')));
const quality = arg('quality', 'low');
const parts = arg('parts', 'drive,airboat,gator,birds,stall,acts,views').split(',');
const shots = arg('shots', '1') === '1';
const VIEWS = arg('views', 'marsh,mangrove,dome,gator,flamingo,airboat,dock').split(',');
const HOURS = arg('hours', '13,19.3,23').split(',').map(Number);
const W = Number(arg('w', 640)), H = Number(arg('h', 360));
const outDir = path.join(here, 'shots');
fs.mkdirSync(outDir, { recursive: true });

let fails = 0;
const check = (ok, msg) => { console.log(`[everglades] ${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) fails++; };
const log = (m) => console.log(`[everglades] ${m}`);

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc'] });
const kill = setTimeout(() => { console.error('[everglades] timed out'); process.exit(3); }, Number(arg('minutes', 25)) * 60000);
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    const preset = {
        low: { resScale: 0.6, shadows: false, drawDistance: 700 }, medium: { resScale: 0.8, shadows: true, drawDistance: 1000 },
        high: { resScale: 1, shadows: true, drawDistance: 1400 }, ultra: { resScale: 1, shadows: true, drawDistance: 2000 },
    }[quality];
    await page.addInitScript((s) => {
        try {
            s.device = { v: 1, raw: 'test', name: 'test', kind: 'test', cores: 4, memory: 8, base: 3, tier: 3, ms: 5, why: [], chosen: {}, stepped: null };
            s.manual = { quality: true, resScale: true, shadows: true, drawDistance: true, traffic: true, people: true, effects: true, autoRes: true };
            for (const k of ['neonharbor.save.v1', 'sbs.save.v1']) localStorage.removeItem(k);
            for (const k of ['neonharbor.settings.v1', 'sbs.settings.v1']) localStorage.setItem(k, JSON.stringify(s));
        } catch (e) { /* ignore */ }
    }, { quality, ...preset, autoRes: false, weather: 'clear', traffic: 1, people: 1, softBody: false });
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => { if (!/^(file|data|blob):/i.test(r.url())) errors.push(`network request: ${r.url()}`); });
    await page.goto(pathToFileURL(html).href, { timeout: 600000 });
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 900000 });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal}`);
    const waitFrames = async (n) => {
        const f0 = await page.evaluate(() => window.__NH.stats.frames);
        await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 600000 });
    };
    const settle = async () => { for (let k = 0; k < 400; k++) { if (await page.evaluate(() => { const s = window.__NH.world.stream; return !s || s.idle; })) return; await waitFrames(2); } };
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    await waitFrames(2);
    // drawing only when wanted (software rendering); the game steps its own simulation
    await page.evaluate(() => {
        const g = window.__NH;
        window.__NH_draw = false;
        const rr = g.renderer.render.bind(g.renderer);
        g.renderer.render = (...a) => { if (window.__NH_draw) rr(...a); };
        if (g.post && g.post.render) { const pr = g.post.render.bind(g.post); g.post.render = (...a) => { if (window.__NH_draw) pr(...a); }; }
        g.settings.dayMinutes = 100000;
        // (the tuner and the 30 fps floor must not change the quality being looked at; no HUD in the pictures)
        if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; }
        g.settings.autoRes = false;
        if (!g.floorLevel) window.__NH_floorKnobs0 = g.floorK;
        else log && 0;
        const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden';
        g.world.weather.setting = 'clear'; g.world.weather.set('clear', true);
        if (g.crimes && g.crimes.clearWanted) g.crimes.clearWanted();
    });
    const draw = (on) => page.evaluate((on) => { window.__NH_draw = on; }, on);
    const info = await page.evaluate(() => {
        const g = window.__NH, P = g.world.content.everglades;
        return { areas: g.world.plan.countyAreas, swamp: g.world.plan.swampArea, places: P ? Object.keys(P.places) : [], ev: !!g.everglades };
    });
    log(`swamp ${info.swamp} km2; land km2 ${JSON.stringify(info.areas)}; places: ${info.places.join(', ')}`);
    check(info.swamp >= 12, `the swamp is at least 12 km2 (${info.swamp})`);
    check(info.ev, 'game.everglades is installed');
    const frameStats = () => page.evaluate(() => {
        const g = window.__NH, inf = g.renderer.info, fs = window.__NH_frameStats;
        const A = g.animals ? g.animals.stats : {};
        return { calls: fs ? fs.calls : inf.render.calls, tris: fs ? fs.triangles : inf.render.triangles, animals: A.drawn || 0, alive: A.alive || 0, flora: g.everglades && g.everglades.flora ? g.everglades.flora.stats : null };
    });
    const shoot = async (name) => {
        await waitFrames(3); await settle(); await waitFrames(6);
        await draw(true); await waitFrames(3);
        const file = path.join(outDir, `everglades_${quality}_${name}.jpg`);
        if (shots) await page.screenshot({ path: file, type: 'jpeg', quality: 88, timeout: 600000 });
        const st = await frameStats();
        await draw(false);
        log(`view ${name}: draws ${st.calls}, tris ${(st.tris / 1000).toFixed(0)}k, animals drawn ${st.animals} / ${st.alive}${st.flora ? `, sawgrass ${st.flora.near} near ${st.flora.far} far, lily pads ${st.flora.lily}` : ''}`);
        return st;
    };

    // an autopilot at the level of the controls (the input's state after the keys are read):
    // throttle and a steer towards a target, worked out every frame in the page
    await page.evaluate(() => {
        const g = window.__NH, inp = g.input, poll = inp.poll.bind(inp);
        inp.poll = (...a) => {
            const r = poll(...a), AP = window.__AP;
            if (AP) {
                const s = inp.state, v = g.vehicle;
                if (v && AP.to) {
                    const p = v.group.position, want = Math.atan2(AP.to.x - p.x, AP.to.z - p.z);
                    const q = v.group.quaternion, fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y);
                    let d = want - (v.airboat ? v.yaw : Math.atan2(fx, fz)); while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
                    s.steer = Math.max(-1, Math.min(1, -d * (AP.k || 2)));
                }
                if (AP.steer !== undefined) s.steer = AP.steer;
                s.throttle = AP.throttle || 0; s.brake = AP.brake || 0;
            }
            return r;
        };
    });
    const frames = (n) => waitFrames(n);
    const tp = (x, z, foot = true) => page.evaluate(([x, z, foot]) => {
        const g = window.__NH;
        if (foot && g.mode === 'drive') g.exitVehicle(true);
        g.weapons.health = 100; g.weapons.down = false; g.player.knock = 0;
        g.player.place(x, g.world.groundAt(x, z, 50), z, 0);
        g.debugCam = null;
    }, [x, z, foot]);

    // ------------------------------------------------------------------ the Tamiami Trail
    if (parts.includes('drive')) {
        const r0 = await page.evaluate(() => {
            const g = window.__NH, plan = g.world.plan;
            // the trail: the highway edges on its line, from the farmland to Route 9
            const es = plan.edges.filter((e) => !e.ew && e.cls === 4 && Math.abs(plan.nodes[e.a].x - 4815) < 2);
            const zs = es.map((e) => plan.nodes[e.a].z).sort((a, b) => a - b);
            const x = 4815 + 2.2, z = Math.max(zs[0] + 30, -5400);     // (from the farmland, a few hundred metres before the swamp)
            if (g.mode === 'drive') g.exitVehicle(true);
            const car = g.spawnCar('saloon', x, z, 0);
            g.enterVehicle(car, true);
            window.__AP = { throttle: 1, to: { x, z: z + 1e5 } };
            window.__DRV = { car, maxOff: 0, maxV: 0, districts: new Set(), wet: 0, low: 0 };
            return { n: es.length, z0: zs[0], z1: zs[zs.length - 1], len: es.reduce((s, e) => s + e.len, 0) };
        });
        log(`US-41: ${r0.n} pieces of highway, ${Math.round(r0.len)} m, z ${Math.round(r0.z0)} to ${Math.round(r0.z1)}`);
        check(r0.len > 3500, `US-41 is a long straight highway (${Math.round(r0.len)} m)`);
        for (let k = 0; k < 400; k++) {
            const st = await page.evaluate(() => {
                const g = window.__NH, D = window.__DRV, v = D.car, p = v.group.position, plan = g.world.plan;
                window.__AP.to = { x: 4815 + 2.2, z: p.z + 60 };
                window.__AP.throttle = v.speed > 25 ? 0 : 1;          // (100 km/h, the limit)
                if (Math.abs(p.x - 4815) > D.maxOff) { D.maxOff = Math.abs(p.x - 4815); D.offAt = Math.round(p.z); } D.maxV = Math.max(D.maxV, v.speed);
                const d = plan.district(p.x, p.z); if (d !== 255) D.districts.add(window.__NH.world.districtName(p.x, p.z));
                if (v.inWater > 0) D.wet++;
                return { z: p.z, y: p.y, v: v.speed };
            });
            if (st.z > -2900) break;
            await frames(20);
        }
        const r = await page.evaluate(() => { const D = window.__DRV, p = D.car.group.position; window.__AP = null; return { z: p.z, maxOff: D.maxOff, offAt: D.offAt, maxV: D.maxV, districts: [...D.districts], wet: D.wet }; });
        log(`drove to z ${Math.round(r.z)}: off the line at most ${r.maxOff.toFixed(1)} m (at z ${r.offAt}), top speed ${(r.maxV * 3.6).toFixed(0)} km/h, through ${r.districts.join(', ')}`);
        check(r.z > -3000, 'the car drove the Tamiami Trail deep into the swamp (2 km of it)');
        check(r.maxOff < 9, 'it stayed on the road the whole way');
        check(r.districts.includes('Everglades') || r.districts.includes('Big Cypress'), 'it crossed the swamp\'s districts');
        check(r.wet === 0, 'the road stands out of the water (the car never touched it)');
    }

    // ------------------------------------------------------------------ an airboat from the dock to a hammock
    if (parts.includes('airboat')) {
        const d = await page.evaluate(() => { const p = window.__NH.world.content.everglades.places.dock; return { x: p.x, z: p.z, gx: p.gate.x, gz: p.gate.z }; });
        await tp(d.x - 400, d.z);
        await frames(160);       // (the rentals are made as the player comes within 1.5 km)
        await tp(d.gx, d.gz);
        await frames(30);
        const b = await page.evaluate(() => { const g = window.__NH, P = g.player.pos; let best = null, bd = 1e9; for (const v of g.vehicles) if (v.airboat) { const q = v.group.position, dd = Math.hypot(q.x - P.x, q.z - P.z); if (dd < bd) { bd = dd; best = v; } } if (!best) return null; const q = best.group.position; g.player.place(q.x + 2.2, Math.max(0, q.y) + 0.3, q.z, 0); return { d: bd, n: g.vehicles.filter((v) => v.airboat).length }; });
        check(!!b, `airboats wait at the dock (${b ? b.n : 0})`);
        if (b) {
            await frames(3);
            await page.keyboard.press('KeyF');
            await frames(20);
            const inB = await page.evaluate(() => !!(window.__NH.vehicle && window.__NH.vehicle.airboat));
            check(inB, 'F: the player gets into the airboat');
            if (inB) {
                // the nearest hammock that is not across a road
                const tgt = await page.evaluate(() => {
                    const g = window.__NH, plan = g.world.plan, p = g.vehicle.group.position;
                    for (let r = 150; r < 900; r += 10) for (let a = 0; a < 6.28; a += 0.2) {
                        const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, h = plan.heightAt(x, z);
                        if (h < 0.7 || h > 1.4 || plan.swampAt(x, z) < 0.9) continue;
                        let ok = true; for (let t = 0.05; t < 0.85 && ok; t += 0.05) { const hh = plan.heightAt(p.x + (x - p.x) * t, p.z + (z - p.z) * t); if (hh > 1.5) ok = false; }
                        if (ok) return { x, z, r };
                    }
                    return null;
                });
                check(!!tgt, 'a hammock to make for');
                await page.evaluate((tgt) => { window.__AP = { throttle: 1, to: tgt, k: 2.5 }; window.__ABT = { surf: {}, maxV: 0, start: { ...window.__NH.vehicle.group.position }, minD: 1e9 }; }, tgt);
                for (let k = 0; k < 300; k++) {
                    const st = await page.evaluate((tgt) => { const g = window.__NH, v = g.vehicle, R = window.__ABT; if (!v) return null; const p = v.group.position; R.surf[v.surface] = (R.surf[v.surface] || 0) + 1; R.maxV = Math.max(R.maxV, v.speed); const dd = Math.hypot(tgt.x - p.x, tgt.z - p.z); R.minD = Math.min(R.minD, dd); return { d: dd, s: v.surface, v: v.speed }; }, tgt);
                    if (!st || st.d < 14 || (st.s === 'dry' && st.d < 40)) break;
                    await frames(8);
                }
                const r = await page.evaluate(() => { const g = window.__NH, R = window.__ABT, p = g.vehicle.group.position; return { ...R, moved: Math.hypot(p.x - R.start.x, p.z - R.start.z) }; });
                log(`airboat: ${Math.round(r.moved)} m, top ${(r.maxV * 3.6).toFixed(0)} km/h, nearest to the hammock ${r.minD.toFixed(0)} m, over ${JSON.stringify(r.surf)}`);
                check(r.moved > 80 && r.minD < 45, 'it crossed the marsh to the hammock');
                check((r.surf.grass || 0) + (r.surf.water || 0) > 0, 'over the water and the sawgrass');
                check(r.maxV > 7, 'at speed');
                // a hard turn at speed, out on open water: it slides
                await page.evaluate(() => {
                    const g = window.__NH, plan = g.world.plan, v = g.vehicle, p = v.group.position;
                    let best = null;
                    for (let r = 40; r < 900 && !best; r += 10) for (let a = 0; a < 6.28 && !best; a += 0.3) { const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; if (plan.heightAt(x, z) < -0.7 && plan.heightAt(x + Math.cos(a) * 60, z + Math.sin(a) * 60) < -0.7 && plan.swampAt(x, z) > 0.9) best = { x: x + Math.cos(a) * 30, z: z + Math.sin(a) * 30 }; }
                    v.place(best.x, 0, best.z, Math.random() * 6); v.vel.set(Math.sin(v.yaw) * 15, 0, Math.cos(v.yaw) * 15);
                    window.__AP = { throttle: 1, steer: 0 };
                });
                await frames(20);
                const sl = await page.evaluate(async () => {
                    const g = window.__NH, v = g.vehicle; window.__AP = { throttle: 1, steer: 1 };
                    let mx = 0;
                    for (let k = 0; k < 40; k++) { await new Promise((r) => requestAnimationFrame(r)); const f = v.yaw, vs = Math.abs(v.vel.x * Math.cos(f) - v.vel.z * Math.sin(f)); mx = Math.max(mx, vs); }
                    return { side: mx, v: v.speed };
                });
                log(`hard turn: sideways ${sl.side.toFixed(1)} m/s at ${(sl.v * 3.6).toFixed(0)} km/h`);
                check(sl.side > 1.0, 'it slides sideways in a hard turn');
                // no reverse gear: from a standstill, the brake held
                const rv = await page.evaluate(async () => {
                    const g = window.__NH, v = g.vehicle; v.vel.set(0, 0, 0); window.__AP = { throttle: 0, brake: 1, steer: 0 };
                    for (let k = 0; k < 90; k++) await new Promise((r) => requestAnimationFrame(r));
                    return { back: -v.forwardSpeed() };
                });
                log(`reverse: ${rv.back.toFixed(2)} m/s backwards after the brake held from a standstill`);
                check(rv.back < 1.5, 'it cannot reverse quickly');
                await page.evaluate(() => { window.__AP = null; });
            }
        }
    }

    // ------------------------------------------------------------------ an alligator
    if (parts.includes('gator')) {
        const spot = await page.evaluate(() => {
            const g = window.__NH, plan = g.world.plan, p = g.world.content.everglades.places.dock;
            for (let r = 10; r < 900; r += 6) for (let a = 0; a < 6.28; a += 0.25) {
                const x = p.end.x + Math.cos(a) * r, z = p.end.z + Math.sin(a) * r, h = plan.heightAt(x, z);
                if (plan.swampAt(x, z) < 0.95 || h < 0.04 || h > 0.3) continue;
                const deep = [0, 1.6, 3.1, 4.7].map((q) => ({ x: x + Math.cos(q) * 7, z: z + Math.sin(q) * 7 })).find((q) => plan.heightAt(q.x, q.z) < -0.55);
                const dry = [0, 1.6, 3.1, 4.7].map((q) => ({ x: x - Math.cos(q) * 14, z: z - Math.sin(q) * 14 })).find((q) => plan.heightAt(q.x, q.z) > -0.05 && plan.heightAt(q.x, q.z) < 0.6);
                if (deep && dry) return { x, z, dry };
            }
            return null;
        });
        check(!!spot, 'a bank by deep water for the gator test');
        if (spot) {
            await tp(spot.dry.x + (spot.dry.x - spot.x) * 2, spot.dry.z + (spot.dry.z - spot.z) * 2);
            await frames(10);
            await page.evaluate((s) => { const g = window.__NH, A = g.animals; const a = A.spawn('alligator', s.x, s.z, { role: 'bank', r: 10 }); a.state = 'bask'; a.t = 999; window.__G1 = a; }, spot);
            await frames(10);
            // walk up to 10 m: it slides into the water
            const toward = (k) => ({ x: spot.x + (spot.dry.x - spot.x) / 14 * k, z: spot.z + (spot.dry.z - spot.z) / 14 * k });
            for (const k of [24, 18, 14, 11, 10]) { const q = toward(k); await tp(q.x, q.z); await frames(6); }
            await frames(120);
            const s1 = await page.evaluate(() => { const a = window.__G1, g = window.__NH; return { state: a.state, y: a.y, wl: g.world.waterLevelAt(a.x, a.z), ground: g.world.groundAt(a.x, a.z) }; });
            log(`walked up to 10 m: the gator is now "${s1.state}" (${(s1.wl - s1.ground).toFixed(2)} m of water under it)`);
            check(['slide', 'float', 'swim'].includes(s1.state), 'the alligator slid into the water as the player came near');
            // a second one, basking, and the player right beside it: a lunge and a bite
            await page.evaluate((s) => { const g = window.__NH, A = g.animals; const a = A.spawn('alligator', s.x, s.z, { role: 'bank', r: 10 }); a.state = 'bask'; a.t = 999; window.__G2 = a; window.__H0 = g.weapons.health; window.__B0 = A.florida.bites; }, spot);
            const q = toward(2.2); await tp(q.x, q.z);
            await page.evaluate(() => { window.__H0 = window.__NH.weapons.health; window.__B0 = window.__NH.animals.florida.bites; });
            await frames(90);
            const s2 = await page.evaluate(() => { const g = window.__NH; return { h0: window.__H0, h: g.weapons.health, bites: g.animals.florida.bites - window.__B0, state: window.__G2.state }; });
            log(`at 2.2 m: health ${s2.h0} -> ${s2.h}, bites ${s2.bites} (gator "${s2.state}")`);
            check(s2.bites > 0 && s2.h < s2.h0, 'the alligator lunged and bit the player');
            await page.evaluate(() => { const g = window.__NH; g.weapons.health = 100; g.weapons.down = false; });
        }
    }

    // ------------------------------------------------------------------ spoonbills and a gunshot
    if (parts.includes('birds')) {
        const r = await page.evaluate(async () => {
            const g = window.__NH, plan = g.world.plan, A = g.animals, p = g.world.content.everglades.places.dock;
            let at = null;
            for (let r = 30; r < 900 && !at; r += 8) for (let a = 0; a < 6.28 && !at; a += 0.3) { const x = p.end.x + Math.cos(a) * r, z = p.end.z + Math.sin(a) * r, h = plan.heightAt(x, z); if (h > -0.28 && h < -0.04 && plan.swampAt(x, z) > 0.95) at = { x, z }; }
            if (!at) return null;
            if (g.mode === 'drive') g.exitVehicle(true);
            g.player.place(at.x - 60, g.world.groundAt(at.x - 60, at.z, 50), at.z, 0);
            const flock = A.spawn('spoonbill', at.x, at.z, { n: 12, r: 12, role: 'shallows' });
            for (let k = 0; k < 60; k++) await new Promise((r) => requestAnimationFrame(r));
            const before = flock.filter((b) => b.flying).length;
            const f0 = A.florida.flushed || 0;
            // a gunshot where the player stands
            g.weapons.noise({ noise: 110 });
            let most = 0;
            for (let k = 0; k < 90; k++) { await new Promise((r) => requestAnimationFrame(r)); most = Math.max(most, flock.filter((b) => b.flying && b.y > g.world.groundAt(b.x, b.z) + 1).length); }
            return { n: flock.length, before, most, flushed: (A.florida.flushed || 0) - f0 };
        });
        check(!!r, 'shallows for the spoonbills');
        if (r) {
            log(`spoonbills: ${r.n} feeding, ${r.before} in the air before the shot, ${r.most} in the air after it`);
            check(r.before === 0 && r.most >= Math.ceil(r.n * 0.75), 'the flock of spoonbills took off at the gunshot');
        }
    }

    // ------------------------------------------------------------------ a car into a slough
    if (parts.includes('stall')) {
        const spot = await page.evaluate(() => {
            const g = window.__NH, plan = g.world.plan, p = g.world.content.everglades.places.dock;
            // a slough with a bank of mud or sawgrass to drive off from
            for (let r = 30; r < 1500; r += 10) for (let a = 0; a < 6.28; a += 0.2) {
                const x = p.end.x + Math.cos(a) * r, z = p.end.z + Math.sin(a) * r;
                if (plan.swampAt(x, z) < 0.95 || plan.heightAt(x, z) > -1.0) continue;
                for (let b = 0; b < 6.28; b += 0.4) { const sx = x + Math.cos(b) * 35, sz = z + Math.sin(b) * 35, h = plan.heightAt(sx, sz); if (h > -0.12 && h < 0.4) return { x, z, sx, sz }; }
            }
            return null;
        });
        check(!!spot, 'a slough to drive into');
        if (spot) {
            await page.evaluate((s) => {
                const g = window.__NH;
                if (g.mode === 'drive') g.exitVehicle(true);
                const car = g.spawnCar('saloon', s.sx, s.sz, Math.atan2(s.x - s.sx, s.z - s.sz));
                g.enterVehicle(car, true);
                window.__CAR = car; window.__AP = { throttle: 1, to: { x: s.x, z: s.z } };
            }, spot);
            let st = null;
            for (let k = 0; k < 120; k++) { st = await page.evaluate(() => { const c = window.__CAR, g = window.__NH; return { stalled: g.everglades.stalled.has(c), power: c.spec.power, inWater: c.inWater, y: c.group.position.y, x: c.group.position.x, z: c.group.position.z }; }); if (st.stalled) break; await frames(6); }
            log(`car into the slough: stalled ${st.stalled}, power ${st.power}`);
            check(st.stalled && st.power === 0, 'the car driven into the slough stalled');
            // in the deep water of a canal it floats
            const fl = await page.evaluate(async () => {
                const g = window.__NH, plan = g.world.plan, c = window.__CAR, cs = plan.swampCanals;
                const k = cs[Math.floor(cs.length / 2)], x = (k.x0 + k.x1) / 2, z = (k.z0 + k.z1) / 2;
                window.__AP = { throttle: 0 };
                c.place(x, 0.5, z, 0); c.vel.set(0, 0, 0);
                for (let i = 0; i < 150; i++) await new Promise((r) => requestAnimationFrame(r));
                const p = c.group.position;
                return { y: p.y, ground: plan.heightAt(p.x, p.z), wl: g.world.waterLevelAt(p.x, p.z), sunk: g.sunk || 0, inCar: g.vehicle === c };
            });
            log(`in a canal: the car's middle at ${fl.y.toFixed(2)} m, the canal's bed at ${fl.ground.toFixed(2)}, the water at ${fl.wl.toFixed(2)}`);
            check(fl.y > fl.ground + 1.2 && fl.inCar, 'in the deep water of a canal the car floats (and is not taken away at once)');
            await page.evaluate(() => { window.__AP = null; });
        }
    }

    // ------------------------------------------------------------------ the things to do
    if (parts.includes('acts')) {
        const press = async () => { await page.keyboard.press('KeyE'); await frames(3); };
        const info = await page.evaluate(() => { const S = window.__NH.everglades.activities; return { courses: S ? S.list.map((d) => `${d.name}: ${d.course.checkpoints.length} gates, ${Math.round(d.course.length)} m, par ${d.par} s`) : [], packages: S ? S.packages.length : 0 }; });
        log(`courses: ${info.courses.join('; ')}; hidden packages ${info.packages}`);
        check(info.courses.length >= 6, 'the tour, three races, the time trial and the buggy race are on the map');
        check(info.packages === 12, 'twelve hidden packages');
        // each course run by putting the vehicle through its gates (the tour, a race, the buggy race)
        for (const id of ['ev-tour', 'ev-race1', 'ev-buggy']) {
            const r = await page.evaluate(async (id) => {
                const g = window.__NH, S = g.everglades.activities, d = S.courses[id], act = g.activities;
                if (!d) return { ok: false, why: 'missing' };
                if (g.mode === 'drive') g.exitVehicle(true);
                if (d.kind !== 'buggy') {
                    let b = g.vehicles.find((q) => q.airboat && !q.policeUnit);
                    if (!b) { const sl = g.fleet.slots.find((q) => q.name === 'Airboat' && !q.vehicle); g.fleet.spawn(sl); b = sl.vehicle; }
                    g.enterVehicle(b, true);
                    b.place(d.start.x, 0, d.start.z, 0);
                } else g.player.place(d.marker.x, g.world.groundAt(d.marker.x, d.marker.z, 50), d.marker.z, 0);
                for (let k = 0; k < 4; k++) await new Promise((r) => requestAnimationFrame(r));
                return { ok: true, money: g.money };
            }, id);
            if (!r.ok) { check(false, `${id}: ${r.why}`); continue; }
            await press();
            const st = await page.evaluate(() => { const c = window.__NH.activities.current; return c ? c.kind : null; });
            const res = await page.evaluate(async () => {
                const g = window.__NH, act = g.activities, c = act.current;
                if (!c || c.kind !== 'swamp') return { started: false };
                c.time = Math.max(c.time, 0.01);
                const n = c.def.course.checkpoints.length;
                for (let k = 0; k < n + 2 && act.current === c; k++) {
                    const cp = c.def.course.checkpoints[c.idx]; if (!cp) break;
                    const v = g.vehicle; v.place(cp.x, 0, cp.z, 0); if (v.vel) v.vel.set(0, 0, 0); c.time += 2;
                    for (let f = 0; f < 3; f++) await new Promise((r) => requestAnimationFrame(r));
                }
                return { started: true, done: act.current !== c, best: g.progress.races[c.def.id], money: g.money, tours: (g.progress.everglades || {}).tours };
            });
            log(`${id}: started ${st}, finished ${res.done}, money ${r.money} -> ${res.money}${res.best ? `, best ${res.best} s` : ''}`);
            check(res.started && res.done && res.money > r.money, `${id} can be started at its marker and run to the end, and pays`);
        }
        // fishing at the end of the dock
        {
            const m = await page.evaluate(() => { const g = window.__NH; if (g.mode === 'drive') g.exitVehicle(true); const S = g.activities.markers.find((q) => q.type === 'fish'); g.player.place(S.x, g.world.groundAt(S.x, S.z, 50), S.z, 0); return { money: g.money, fish: (g.progress.everglades || {}).fish || 0 }; });
            await frames(4);
            await press();
            let caught = false;
            for (let k = 0; k < 300; k++) {
                const st = await page.evaluate(() => { const c = window.__NH.activities.current; return c ? c.stage : null; });
                if (!st) { caught = true; break; }
                if (st === 'bite' || st === 'reel') await press(); else await frames(4);
            }
            const r = await page.evaluate(() => ({ money: window.__NH.money, fish: (window.__NH.progress.everglades || {}).fish || 0 }));
            log(`fishing: money ${m.money} -> ${r.money}, fish ${m.fish} -> ${r.fish}`);
            check(caught && r.fish > m.fish && r.money > m.money, 'a fish caught off the dock (cast, bite, strike, reel)');
        }
        // the python hunt: started at the visitor centre, one python shot and one caught
        {
            const m = await page.evaluate(() => { const g = window.__NH, S = g.everglades.activities.pythonMarker; g.player.place(S.x, g.world.groundAt(S.x, S.z, 50), S.z, 0); return { money: g.money }; });
            await frames(4);
            await press();
            const r = await page.evaluate(async () => {
                const g = window.__NH, c = g.activities.current;
                if (!c || c.kind !== 'python') return { started: false };
                const n = c.list.length;
                const a = c.list[0]; g.animals.kill(a, 'gun', { x: a.x, y: a.y, z: a.z });
                for (let f = 0; f < 5; f++) await new Promise((r) => requestAnimationFrame(r));
                const b = c.list[0]; g.player.place(b.x + 1, g.world.groundAt(b.x + 1, b.z, 50), b.z, 0);
                for (let f = 0; f < 5; f++) await new Promise((r) => requestAnimationFrame(r));
                return { started: true, n, taken0: c.taken };
            });
            await press();
            const r2 = await page.evaluate(() => { const g = window.__NH, c = g.activities.current; const t = c && c.kind === 'python' ? c.taken : -1; if (c) g.activities.endActivity(); return { taken: t, money: g.money, pythons: (g.progress.everglades || {}).pythons }; });
            log(`python hunt: ${r.n} reported, taken ${r2.taken}, money ${m.money} -> ${r2.money}`);
            check(r.started && r.n >= 3 && r2.taken >= 2 && r2.money > m.money, 'the python hunt pays for a python shot and one caught');
        }
        // a hidden package
        {
            const r = await page.evaluate(async () => {
                const g = window.__NH, S = g.everglades.activities, q = S.packages[0], n0 = (g.progress.everglades || { packages: [] }).packages.length;
                g.player.place(q.x, q.y, q.z, 0);
                for (let f = 0; f < 6; f++) await new Promise((r) => requestAnimationFrame(r));
                return { n0, n: g.progress.everglades.packages.length };
            });
            check(r.n === r.n0 + 1, 'a hidden package is picked up');
        }
    }

    // ------------------------------------------------------------------ views
    if (parts.includes('views')) {
        // (the player waits at the dock: rentals and animals are made round him)
        const d = await page.evaluate(() => { const p = window.__NH.world.content.everglades.places.dock; return { x: p.x, z: p.z }; });
        await tp(d.x, d.z);
        for (const hour of HOURS) for (const v of VIEWS) {
            const setView = () => page.evaluate(([v, hour]) => {
                const g = window.__NH, w = g.world, plan = w.plan, EVG = g.everglades, EV = w.content.everglades, P = EV.places;
                g.hour = hour;
                const cam = (x, z, y, tx, tz, ty) => { g.debugCam = { x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)) }; return true; };
                const H = (x, z) => Math.max(plan.heightAt(x, z), 0);
                const S = window.__EVT || (window.__EVT = {});
                if (v === 'marsh') {
                    // out on the sawgrass near the dock (the shallow prairie, not a slough), looking along it
                    const p = P.dock;
                    for (let r = 20; r < 600; r += 15) for (let a = 0; a < 6.28; a += 0.4) {
                        const x = p.end.x + Math.cos(a) * r, z = p.end.z + Math.sin(a) * r, h = plan.heightAt(x, z);
                        if (h > -0.16 && h < -0.04 && plan.heightAt(x + 60, z + 20) > -0.25 && plan.heightAt(x + 120, z + 40) > -0.25 && plan.swampAt(x, z) > 0.95) return cam(x, z, 2.0, x + 250, z + 80, 0.6);
                    }
                    return cam(p.end.x + 30, p.end.z - 60, 2.2, p.end.x + 260, p.end.z + 40, 1.2);
                }
                if (v === 'mangrove') { const s = plan.viewSpots.mangrove; return cam(s.x - 120, s.z, 9, s.x + 100, s.z + 30, 2); }
                if (v === 'dome') {
                    // the thickest stand of bald cypress near Big Cypress's middle (a dome), from 30 m off
                    const s0 = plan.viewSpots.cypress;
                    if (!S.domeAt) {
                        g.debugCam = { x: s0.x, y: 30, z: s0.z, yaw: 0, pitch: -0.3 };
                        S.domeAt = 1; return 'wait';
                    }
                    const cy = [];
                    for (const ch of w.city.live.values()) for (const t of ch.trees || []) if (t.type === 6 && Math.hypot(t.x - s0.x, t.z - s0.z) < 500) cy.push(t);
                    let best = null, bn = 0;
                    for (const t of cy) { let n = 0; for (const u of cy) if ((u.x - t.x) ** 2 + (u.z - t.z) ** 2 < 625) n++; if (n > bn) { bn = n; best = t; } }
                    if (!best) return cam(s0.x, s0.z, 8, s0.x + 100, s0.z, 3);
                    let cx = best.x - 32, cz = best.z - 14;
                    return cam(cx, cz, 2.6, best.x, best.z, 5);
                }
                if (v === 'gator' || v === 'flamingo') {
                    // a bank by deep water for the gator, open shallows for the flamingos, near the dock
                    const A = g.animals, key = v === 'gator' ? 'alligator' : 'flamingo', p = P.dock;
                    const ok = (x, z) => {
                        const h = plan.heightAt(x, z);
                        if (v === 'gator') return h > 0.03 && h < 0.3 && [0, 1.6, 3.1, 4.7].some((a2) => plan.heightAt(x + Math.cos(a2) * 6, z + Math.sin(a2) * 6) < -0.5);
                        return h > -0.3 && h < -0.04 && EVG.flora.grassAt(x, z, h) < 0.25 && plan.heightAt(x + 8, z) > -0.35 && plan.heightAt(x - 8, z) > -0.35;
                    };
                    let at = null;
                    for (let r = 10; r < 900 && !at; r += 6) for (let a2 = 0; a2 < 6.28 && !at; a2 += 0.25) { const x = p.end.x + Math.cos(a2) * r, z = p.end.z + Math.sin(a2) * r; if (plan.swampAt(x, z) > 0.95 && ok(x, z)) at = { x, z }; }
                    if (!at) return false;
                    S[v] = at;
                    const out = A.spawn(key, at.x, at.z, { n: v === 'gator' ? 1 : 12, r: 10, role: v === 'gator' ? 'bank' : 'shallows' });
                    const a = Array.isArray(out) ? out[0] : out;
                    if (!a) return false;
                    if (v === 'gator') { a.state = 'bask'; a.t = 1e9; }
                    const d = v === 'gator' ? 5.5 : 11;
                    return cam(a.x - d, a.z - d * 0.5, H(a.x, a.z) + (v === 'gator' ? 2.6 : 1.8), a.x, a.z, a.y + 0.25);
                }
                if (v === 'airboat') {
                    let b = g.vehicles.find((q) => q.airboat);
                    if (!b) { const sl = g.fleet.slots.find((q) => q.name === 'Airboat' && !q.vehicle); if (sl) { g.fleet.spawn(sl); b = sl.vehicle; } }
                    if (!b) return false;
                    const p = b.group.position, f = b.yaw || 0;
                    return cam(p.x + Math.sin(f + 2.3) * 8, p.z + Math.cos(f + 2.3) * 8, 4.2, p.x, p.z, 1);
                }
                if (v === 'dock') { const p = P.dock; return cam(p.front.x - 40, p.front.z - 50, 9, p.x + 10, p.z, 3); }
                return false;
            }, [v, hour]);
            let ok = await setView();
            if (ok === 'wait') { await waitFrames(3); await settle(); await waitFrames(30); ok = await setView(); }
            if (!ok) { check(false, `view ${v}: nothing to look at`); continue; }
            await shoot(`${v}_${String(hour).replace('.', 'h')}`);
        }
    }
    if (errors.length) { code = 1; for (const e of errors.slice(0, 8)) console.log(`[everglades] PROBLEM ${e.slice(0, 600)}`); }
} catch (e) {
    code = 1;
    console.error('[everglades] failed:', e.stack || e.message);
} finally {
    clearTimeout(kill);
    await browser.close();
}
if (fails) code = 1;
console.log(`[everglades] ${fails ? fails + ' checks failed' : 'all checks passed'}`);
process.exit(code);
