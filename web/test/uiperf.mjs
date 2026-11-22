// Script time of the HUD and of gunfire, measured in the page with performance.now().
// The build machine draws in software, so frame times mean nothing here, but the time
// JavaScript spends in a function compares one build with another.
//
//   node web/test/uiperf.mjs                 (after node web/build.mjs --lite)
//   NH_HTML=path/to/other.html node web/test/uiperf.mjs
//
// The 3D scene is not drawn (game.noDraw), so the run takes a minute or two.
// HUD: game.updateHud() is wrapped and timed over real frames, driving and on foot.
// Shots: weapons.fire() is called thirty times in a row at a vehicle (metal), at a wall
// (concrete) and at the ground, and the effects' update is timed for the frames after.
// It reads nothing from localStorage in a start-up script and never reloads.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(here, '..', 'dist');
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML)
    : [path.join(dist, 'SBS-SandboxSimulator-lite.html'), path.join(dist, 'NeonHarbor-lite.html')].find((f) => fs.existsSync(f));
if (!html || !fs.existsSync(html)) { console.error('missing build: run node web/build.mjs --lite first'); process.exit(2); }
const deadline = setTimeout(() => { console.error('[uiperf] timed out'); process.exit(3); }, 6 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let code = 0;
const log = (...a) => console.log('[uiperf]', ...a);
try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => { console.error('[uiperf] page error', e.message); code = 1; });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started, null, { timeout: 400000 });
    // nothing is drawn from here on, and the device is not measured (the smoke test does that)
    await page.evaluate(() => { const g = window.__NH; g.noDraw = true; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 60000, polling: 200 });
    const frames = () => page.evaluate(() => window.__NH.stats.frames);
    const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 300000 }); };
    await page.evaluate(() => {
        const g = window.__NH;
        g.settings.autoRes = false;
        if (g.tuner) g.tuner.tick = () => {};
        g.noDraw = true;        // the 3D scene is not drawn: the game's own code runs at full speed
        const orig = g.updateHud.bind(g);
        window.__hud = { n: 0, ms: 0, max: 0, all: [] };
        g.updateHud = (dt) => { const t = performance.now(); orig(dt); const d = performance.now() - t; const h = window.__hud; h.n++; h.ms += d; h.all.push(d); if (d > h.max) h.max = d; };
    });
    // (the machine is shared and a frame takes a second here: the median says more than the mean)
    // and so does the mean of the fastest nine tenths: what is left out is the time the machine was elsewhere.
    // (The clock of the page ticks in tenths of a millisecond.)
    const med = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : 0; };
    const q25 = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 4)] : 0; };
    const trim = (a) => { const b = a.slice().sort((x, y) => x - y).slice(0, Math.max(1, Math.floor(a.length * 0.9))); return b.reduce((x, y) => x + y, 0) / b.length; };
    const hud = async (label, n) => {
        await page.evaluate(() => { window.__hud = { n: 0, ms: 0, max: 0, all: [] }; });
        await waitFrames(n);
        const h = await page.evaluate(() => window.__hud);
        log(`HUD ${label}: ${trim(h.all).toFixed(3)} ms a frame (mean of the fastest 90 % of ${h.n} frames; median ${med(h.all).toFixed(2)} ms, mean of all ${(h.ms / h.n).toFixed(3)} ms, worst ${h.max.toFixed(1)} ms)`);
        return h.ms / h.n;
    };
    await waitFrames(6);
    await page.keyboard.down('KeyW');
    await waitFrames(4);
    const drive = await hud('driving', 300);
    await page.keyboard.up('KeyW');
    // the same thing without the cost of drawing a frame in between: the HUD of a car
    // that turns and changes speed, 400 times
    const tight = await page.evaluate(() => {
        const g = window.__NH; let t = 0, worst = 0; const all = [];
        const N = 400;
        for (let i = 0; i < N; i++) {
            g.heading += 0.013;
            const v = g.vehicle;
            if (v && v.vel) { v.vel.x = Math.sin(i * 0.05) * 20; v.vel.z = 12 + i * 0.03; }
            if (v && typeof v.rpm === 'number') v.rpm = 1500 + (i * 37) % 4000;
            const p = g.playerPos(); p.x += 0.2; p.z += 0.15;
            if (i % 50 === 0) g.money += 3;
            const t0 = performance.now(); g.updateHud(0.016); const d = performance.now() - t0;
            t += d; if (d > worst) worst = d; all.push(d);
        }
        return { ms: t / N, worst, all };
    });
    log(`HUD driving, 400 calls in a row with the car moving: ${trim(tight.all).toFixed(3)} ms a call (fastest 90 %; mean of all ${tight.ms.toFixed(3)} ms, worst ${tight.worst.toFixed(1)} ms)`);
    // on foot with a rifle
    await page.evaluate(() => { const g = window.__NH; const v = g.vehicle; if (v) { v.vel.set(0, 0, 0); g.exitVehicle(true); g.player.knock = 0; } const L = g.loadouts[g.who]; if (L.give) L.give('ak47'); g.weapons.equip('ak47', true); });
    await waitFrames(4);
    const foot = await hud('on foot', 300);
    const tightFoot = await page.evaluate(() => {
        const g = window.__NH; let t = 0, worst = 0; const N = 400, all = [];
        for (let i = 0; i < N; i++) {
            g.heading += 0.013; g.weapons.bloom = (i % 20) * 0.1; const p = g.player.pos; p.x += 0.02;
            const t0 = performance.now(); g.updateHud(0.016); const d = performance.now() - t0;
            t += d; if (d > worst) worst = d; all.push(d);
        }
        return { ms: t / N, worst, all };
    });
    log(`HUD on foot, 400 calls in a row, crosshair opening and closing: ${trim(tightFoot.all).toFixed(3)} ms a call (fastest 90 %; mean of all ${tightFoot.ms.toFixed(3)} ms, worst ${tightFoot.worst.toFixed(1)} ms)`);

    // ---- shots: thirty rounds at each kind of surface
    const burst = async (kind) => {
        const r = await page.evaluate(async (kind) => {
            const g = window.__NH, w = g.weapons, p = g.player.pos;
            const H = { ...w.hit };
            const eye = { x: p.x, y: p.y + 1.5, z: p.z };
            let best = null, car = null;
            if (kind === 'metal') {
                // a car put seven metres in front of the player
                const yaw = g.rig.yaw;
                car = g.spawnCar('hatch', p.x + Math.sin(yaw) * 7, p.z + Math.cos(yaw) * 7, yaw + Math.PI / 2, {});
                await new Promise((r) => { const f0 = g.stats.frames; const tick = () => (g.stats.frames >= f0 + 3 ? r() : setTimeout(tick, 30)); tick(); });
            }
            if (kind === 'ground') best = { yaw: g.rig.yaw + 2.2, pitch: -0.5 };
            else {
                for (let k = 0; k < 96 && !best; k++) {
                    const yaw = k * Math.PI * 2 / 96;
                    for (const pitch of [0, 0.12, -0.08, -0.14, -0.2, -0.3, -0.4]) {
                        const dx = Math.sin(yaw) * Math.cos(pitch), dy = Math.sin(pitch), dz = Math.cos(yaw) * Math.cos(pitch);
                        w.cast(eye.x, eye.y, eye.z, dx, dy, dz, 90, H);
                        const ok = kind === 'metal' ? (H.kind === 'vehicle' && H.ref === car && H.y < car.group.position.y + 0.2) : (H.kind === 'static' && H.ref && !H.ref.prop && !H.ref.parked && !H.ref.tree);
                        if (ok && H.t > (kind === 'metal' ? 0.8 : 3)) { best = { yaw, pitch }; break; }
                    }
                }
            }
            if (!best) { if (car) g.removeVehicle(car); return { none: true }; }
            g.rig.yaw = best.yaw; g.rig.pitch = best.pitch;
            await new Promise((r) => { const f0 = g.stats.frames; const tick = () => (g.stats.frames >= f0 + 3 ? r() : setTimeout(tick, 50)); tick(); });
            const it = w.item();
            let t = 0, worst = 0, kinds = {};
            const N = 240, all = [], upd = [];
            w.safe = true;       // no police, no fleeing crowd: only the shot itself
            for (let i = 0; i < N; i++) {
                w.cool = 0; w.reloadT = 0; it.mag = 30; w.bloom = 0;
                const t0 = performance.now(); w.fire(); const d = performance.now() - t0;
                t += d; if (d > worst) worst = d; all.push(d);
                kinds[w.hit.kind] = (kinds[w.hit.kind] || 0) + 1;
            }
            let u = 0;
            for (let i = 0; i < 30; i++) { const t0 = performance.now(); w.fx.update(0.016); const d = performance.now() - t0; u += d; upd.push(d); }
            w.safe = false;
            if (car) g.removeVehicle(car);
            return { shot: t / N, worst, update: u / 30, kinds, all, upd, surf: w.lastSurf || '' };
        }, kind);
        if (r.none) log(`shots at ${kind}: nothing of that kind in reach`);
        else log(`shots at ${kind}: ${trim(r.all).toFixed(3)} ms a shot (fastest 90 % of ${r.all.length}; lower quartile ${q25(r.all).toFixed(2)} ms, median ${med(r.all).toFixed(2)} ms, mean of all ${r.shot.toFixed(3)} ms, worst ${r.worst.toFixed(1)} ms); effects update ${trim(r.upd).toFixed(3)} ms a frame afterwards; hit ${JSON.stringify(r.kinds)}${r.surf ? `, last surface ${r.surf}` : ''}`);
        return r;
    };
    await burst('metal');
    await burst('concrete');
    await burst('ground');
    // ---- the route: setting a waypoint far away, and the frames after it
    const nav = await page.evaluate(() => {
        const g = window.__NH;
        if (!g.nav) return null;
        const P = g.playerPos(), nodes = g.world.plan.nodes;
        let far = nodes[0], fd = 0;
        for (const n of nodes) { const d = Math.hypot(n.x - P.x, n.z - P.z); if (d > fd) { fd = d; far = n; } }
        const t0 = performance.now();
        g.nav.setWaypoint(far.x, far.z, 'Far away', { quiet: true });
        const set = performance.now() - t0;
        let worst = 0, frames = 0, sum = 0;
        for (let i = 0; i < 200; i++) { const t1 = performance.now(); g.nav.update(0.016, g); const d = performance.now() - t1; sum += d; if (d > worst) worst = d; if (g.nav.searching) frames = i + 1; }
        const t2 = performance.now(); const q = g.nav.routeTo(far.x, far.z); const ask = performance.now() - t2;
        const out = { nodes: nodes.length, straight: fd, set, worst, mean: sum / 200, frames, dist: g.nav.distance, pts: g.nav.path.length, ask, q };
        g.nav.clear();
        return out;
    });
    if (nav) log(`route to the far end of the island (${Math.round(nav.straight)} m off, ${nav.nodes} junctions in the plan): setWaypoint ${nav.set.toFixed(2)} ms, then ${nav.frames} more frame(s) of searching; nav.update mean ${nav.mean.toFixed(3)} ms a frame, worst ${nav.worst.toFixed(2)} ms; ${Math.round(nav.dist)} m by road in ${nav.pts} points; routeTo() ${nav.ask.toFixed(2)} ms`);
    void drive; void foot;
} catch (e) { console.error('[uiperf] failed:', e.message); code = 1; } finally { await browser.close(); clearTimeout(deadline); }
process.exit(code);
