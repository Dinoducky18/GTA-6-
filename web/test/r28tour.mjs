// Round 28 (fixes): a scripted play tour with pictures, for looking at by eye for visual faults.
//
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html node web/test/r28tour.mjs [tag]
//
// Drives a route across the map at road speed (pictures along it), crashes into a building at about 60 km/h, gets out
// and walks, swims, then night with rain, and gets back in. Pictures go to web/test/shots/r28fixes/<tag>/; a line per
// stop says what the game reports there (mode, speed, how high the car sits over the ground, the player's height over
// the ground or water). Nothing is checked for pass/fail except page errors: the pictures are the point.

import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startGame } from './lib/play.mjs';
import { DRIVE } from './lib/drive.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const tag = process.argv[2] || path.basename(process.env.NH_HTML || 'lite').replace(/^SBS-SandboxSimulator-?|\.html$/g, '') || 'full';
const shots = path.join(here, 'shots', 'r28fixes', tag);
fs.mkdirSync(shots, { recursive: true });
const G = await startGame({ shots, quality: process.env.NH_QUALITY || 'low', width: 960, height: 540 });
const { page, problems, wait } = G;
const log = (...a) => console.log('[r28tour]', ...a);
const shot = async (name) => { await page.evaluate(() => { window.__NH.noDraw = false; }); await wait(3); await page.screenshot({ path: path.join(shots, `${name}.jpg`), quality: 82, timeout: 180000 }); };
const where = () => page.evaluate(() => {
    const g = window.__NH, v = g.vehicle, W = g.world;
    const o = { mode: g.mode, hour: +g.hour.toFixed(1) };
    if (v) { o.kmh = Math.round(v.speed * 3.6); o.carOverGround = +(v.pos.y - v.cg - W.groundAt(v.pos.x, v.pos.z, v.pos.y + 1)).toFixed(2); o.damage = +v.damage.toFixed(2); }
    else { const p = g.player.pos; o.overGround = +(p.y - W.groundAt(p.x, p.z, p.y + 1)).toFixed(2); o.water = +(p.y - W.waterLevelAt(p.x, p.z)).toFixed(2); o.swim = !!g.player.swimming; }
    return o;
});
try {
    await page.evaluate(DRIVE);
    // 1. a drive along a route at road speed, a picture every so often
    const route = await page.evaluate(() => { const D = window.__D; D.car(); const v = D.car(), x0 = v.pos.x, z0 = v.pos.z; const pts = D.route((nd, l) => (l < 2500 ? -1 : Math.hypot(nd.x - x0, nd.z - z0)), 4000); D.fixedStep(30); D.record(); if (pts && pts.length > 2) { D.follow(pts); D.on = true; } return pts ? pts.length : 0; });
    log(`route of ${route} points`);
    for (let i = 0; i < 6; i++) {
        await page.evaluate(() => { window.__NH.noDraw = true; });
        await wait(150);
        log(`drive ${i}:`, JSON.stringify(await where()));
        await shot(`1_drive_${i}`);
    }
    await page.evaluate(() => { const D = window.__D; D.on = false; D.done = true; });
    // 2. a crash into a building at about 60 km/h
    const hit = await page.evaluate(() => {
        const g = window.__NH, v = g.vehicle, cols = g.world.colliders;
        const big = cols.list.filter((c) => c.type === 0 && !c.breakable && !c.parked && c.alive && c.y1 - c.y0 > 4 && c.hx > 5 && c.hz > 5)
            .sort((a, b) => Math.hypot(a.x - v.pos.x, a.z - v.pos.z) - Math.hypot(b.x - v.pos.x, b.z - v.pos.z)).slice(0, 60);
        for (const c of big) for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
            const face = dx ? c.hx : c.hz, x = c.x + dx * (face + 14), z = c.z + dz * (face + 14), y = g.world.groundAt(x, z);
            if (g.world.waterLevelAt(x, z) > y - 0.5 || Math.abs(y - g.world.groundAt(c.x + dx * (face + 1), c.z + dz * (face + 1))) > 0.3) continue;
            if (cols.query(x - dx * 6, z - dz * 6, 6).some((o) => o !== c && !o.breakable)) continue;
            const yaw = Math.atan2(-dx, -dz);
            v.place(x, y, z, yaw); v.vel.set(-dx * 16.7, 0, -dz * 16.7);
            g.rig.yaw = yaw;
            return { x, z };
        }
        return null;
    });
    if (hit) {
        await page.evaluate(() => { const g = window.__NH; g.vehicle.controls.throttle = 1; });
        await wait(40);
        log('crash:', JSON.stringify(await where()));
        await shot('2_crash');
    } else log('crash: no building found');
    // 3. out of the car and a walk
    await page.evaluate(() => { const g = window.__NH; if (g.vehicle) { g.vehicle.vel.set(0, 0, 0); g.vehicle.speed = 0; g.exitVehicle(true); } });
    await wait(30);
    await page.keyboard.down('KeyW'); await wait(60); await page.keyboard.up('KeyW');
    log('walk:', JSON.stringify(await where()));
    await shot('3_walk');
    // 4. a swim: into the nearest water
    const wet = await page.evaluate(() => {
        const g = window.__NH, W = g.world, p = g.player.pos;
        for (let r = 20; r < 3000; r += 20) for (let a = 0; a < 16; a++) {
            const x = p.x + Math.cos(a * Math.PI / 8) * r, z = p.z + Math.sin(a * Math.PI / 8) * r;
            if (W.waterLevelAt(x, z) > W.groundAt(x, z) + 2) { g.player.place(x, W.waterLevelAt(x, z), z, 0); return { x, z, r }; }
        }
        return null;
    });
    if (wet) { await wait(60); log('swim:', JSON.stringify(await where())); await shot('4_swim'); } else log('swim: no water within 3 km');
    // 5. night and rain on a street, then back in the car
    await page.evaluate(() => { const g = window.__NH, D = window.__D; D.car(); const s = g.vehicle.pos; D.putOnRoad(s.x + 5, s.z + 5); g.hour = 22; g.settings.weather = 'rain'; if (g.world.weather && g.world.weather.set) g.world.weather.set('rain', true); });
    await wait(60);
    log('night, rain, back in:', JSON.stringify(await where()));
    await shot('5_night_rain');
    await page.evaluate(() => { const g = window.__NH; g.vehicle.controls.throttle = 1; });
    await wait(60);
    log('night drive:', JSON.stringify(await where()));
    await shot('6_night_drive');
} catch (e) {
    problems.push('threw: ' + (e.stack || e));
} finally {
    await G.browser.close();
}
const bad = problems.filter((p) => !/network request/.test(p));
if (bad.length) { log('PROBLEMS:'); for (const p of bad) log('  - ' + p.split('\n')[0]); process.exit(1); }
log('tour done: pictures in ' + path.relative(process.cwd(), shots));
