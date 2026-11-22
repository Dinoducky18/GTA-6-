// Frame sequences of the animated moments in the real game: getting out of your car,
// getting in, stealing an occupied car, traffic by day and at night. Slow (software
// rendering): about five minutes.
//
//   node web/test/anim.mjs            every sequence
//   node web/test/anim.mjs steal      only that one (exit, getin, steal, traffic, walk)
//
// Pictures go to web/test/shots/seq_*.png. Exit code 1 on any console or page error.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator.html');
const shots = path.join(here, 'shots');
fs.mkdirSync(shots, { recursive: true });
const want = process.argv.slice(2);
const on = (k) => !want.length || want.includes(k);
const problems = [];
const log = (...a) => console.log('[anim]', ...a);
const deadline = setTimeout(() => { console.error('[anim] timed out'); process.exit(3); }, 20 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    await page.addInitScript(() => {
        try {
            localStorage.removeItem('sbs.save.v1');
            localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'low', resScale: 0.7, shadows: false, drawDistance: 500, autoRes: false, weather: 'clear', traffic: 1, people: 1 }));
        } catch (e) { /* ignore */ }
    });
    page.on('console', (m) => { if (m.type() === 'error') { problems.push(`console error: ${m.text()}`); console.error('[anim] console error', m.text().slice(0, 600)); } });
    page.on('pageerror', (e) => { problems.push(`page error: ${e.message}`); console.error('[anim] page error', e.message, (e.stack || '').split('\n').slice(0, 5).join(' | ')); });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal.slice(0, 1500)}`);
    await page.click('#btn-play', { force: true, timeout: 60000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 60000 });
    const frames = () => page.evaluate(() => window.__NH.stats.frames);
    const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 180000 }); };
    const shot = async (name) => { await page.screenshot({ path: path.join(shots, `${name}.png`), timeout: 180000 }); };
    const ev = (fn, arg) => page.evaluate(fn, arg);
    await waitFrames(3);
    // a camera that watches the driver's door of a car from the front left
    const watch = (car = null, dist = 4.6, side = 1) => ev(({ dist, side, useOwn }) => {
        const g = window.__NH, c = useOwn ? g.ownCar : g.__target;
        const p = c.group.position, yaw = c.yaw;
        const lx = Math.cos(yaw), lz = -Math.sin(yaw), fx = Math.sin(yaw), fz = Math.cos(yaw);
        const x = p.x + lx * dist * side + fx * 2.6, z = p.z + lz * dist * side + fz * 2.6, y = p.y + 1.3;
        const tx = p.x + lx * 1.0 * side - fx * 0.2, tz = p.z + lz * 1.0 * side - fz * 0.2;
        g.debugCam = { x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: -0.2 };
        g.hour = 13.5; g.ui.message('', 0.01); g.ui.hint('');
    }, { dist, side, useOwn: car === null });
    // press F and take a picture every other frame until the sequence is over
    const sequence = async (name, max = 60) => {
        await ev(() => { window.__NH.timeScale = 0.2; });
        await page.keyboard.press('KeyF');
        let n = 0;
        for (let i = 0; i < max; i++) {
            await waitFrames(1);
            const st = await ev(() => { const s = window.__NH.people.seq; return { active: s.active, step: s.player ? s.player.i : -1, log: s.log.slice(-2) }; });
            await shot(`seq_${name}_${String(++n).padStart(2, '0')}`);
            if (!st.active) { log(`${name}: ${n} pictures, ${JSON.stringify(st.log)}`); await ev(() => { window.__NH.timeScale = 0; }); return st.log; }
        }
        problems.push(`${name}: the sequence did not finish`);
        return [];
    };
    await ev(() => { const v = window.__NH.vehicle; v.vel.set(0, 0, 0); v.controls.handbrake = 1; window.__NH.police.wanted = 0; });

    if (on('exit') || on('getin')) {
        await watch();
        await waitFrames(2);
        await shot('seq_driver_at_wheel');
        const l1 = await sequence('exit');
        if (!l1.includes('exit:done')) problems.push(`getting out did not finish: ${l1}`);
        const m1 = await ev(() => window.__NH.mode);
        if (m1 !== 'foot') problems.push(`after getting out the mode is ${m1}`);
        const l2 = await sequence('getin');
        if (!l2.includes('enter:done')) problems.push(`getting in did not finish: ${l2}`);
        const m2 = await ev(() => window.__NH.mode);
        if (m2 !== 'drive') problems.push(`after getting in the mode is ${m2}`);
    }

    if (on('steal')) {
        // an occupied car stopped a little way ahead; walk up to it and take it
        await ev(() => {
            const g = window.__NH, own = g.ownCar, p = own.group.position, yaw = own.yaw;
            if (g.mode === 'drive') g.exitVehicle();
            const fx = Math.sin(yaw), fz = Math.cos(yaw);
            const x = p.x + fx * 14, z = p.z + fz * 14;
            g.parked.clearAround(x, z, 8);
            const car = g.spawnCar('saloon', x, z, yaw, { paint: 0xd8dade });
            car.hasDriver = true; car.npc = true; car.controls.handbrake = 1; car.controls.brake = 1; car.npcBrake = true; car.wokeAt = g.realTime;
            g.__target = car;
            const lx = Math.cos(yaw), lz = -Math.sin(yaw);
            g.player.place(x + lx * 3.2 - fx * 2.5, g.world.groundAt(x + lx * 3.2, z + lz * 3.2), z + lz * 3.2 - fz * 2.5, yaw);
            g.police.wanted = 0;
        });
        await watch(true, 5.2);
        await waitFrames(3);
        const l3 = await sequence('steal', 80);
        if (!l3.includes('steal:done')) problems.push(`stealing did not finish: ${l3}`);
        const after = await ev(() => { const g = window.__NH; return { mode: g.mode, mine: g.vehicle === g.__target, driver: g.__target.hasDriver, actors: g.people.actors.size, wanted: g.police.wanted }; });
        log(`after stealing: ${JSON.stringify(after)}`);
        if (after.mode !== 'drive' || !after.mine || after.driver) problems.push(`stealing: ${JSON.stringify(after)}`);
        for (let i = 0; i < 6; i++) { await waitFrames(3); await shot(`seq_steal_after_${i + 1}`); }
    }

    if (on('walk')) {
        // on foot: standing, walking, running, a jump
        await ev(() => { const g = window.__NH; if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); } g.debugCam = null; g.rig.pitch = -0.1; });
        await waitFrames(3); await shot('seq_foot_stand');
        await page.keyboard.down('KeyW'); await waitFrames(4); await shot('seq_foot_walk');
        await page.keyboard.down('ShiftLeft'); await waitFrames(5); await shot('seq_foot_run');
        await page.keyboard.press('Space'); await waitFrames(1); await shot('seq_foot_jump');
        await page.keyboard.up('ShiftLeft'); await page.keyboard.up('KeyW');
    }

    if (on('traffic')) {
        await ev(() => { const g = window.__NH; g.debugCam = null; if (g.mode !== 'drive') g.enterVehicle(g.ownCar, true); g.hour = 13.5; });
        await page.keyboard.down('KeyW');
        await page.waitForTimeout(6000);
        await page.keyboard.up('KeyW');
        await waitFrames(3);
        await shot('traffic_day');
        const st = await ev(() => { const g = window.__NH, i = g.renderer.info.render, t = g.traffic.inst.tris, p = g.parked.inst.tris; return { draws: i.calls, tris: i.triangles, traffic: g.traffic.agents.length, trafficTris: t.slice(), parkedTris: p.slice(), people: g.peds.list.length, boxes: g.people.pool.n, ms: Math.round(g.stats.avgMs), cpu: +g.stats.cpu.toFixed(1) }; });
        log(`busy street: ${JSON.stringify(st)}`);
        await ev(() => { window.__NH.hour = 22; });
        await waitFrames(4);
        await shot('traffic_night');
    }
} catch (e) {
    problems.push(`step failed: ${e.message}`);
} finally {
    await browser.close();
    clearTimeout(deadline);
}
if (problems.length) { console.error('[anim] FAILED'); for (const p of problems.slice(0, 15)) console.error('  - ' + p.slice(0, 500)); process.exit(1); }
log('passed');
