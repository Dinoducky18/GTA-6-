// The optional soft-body hook inside the game.
//
//   node web/build.mjs && node web/test/softbody_game.mjs
//
// Opens web/dist/SBS-SandboxSimulator.html from file:// in Chromium with settings.softBody on,
// starts a game, and checks that the player's car has been promoted to a soft body
// (stepped in the Blob-URL worker), that it drives under the game's own controls, that a
// crash into a building dents it and reaches the game (damage on the HUD's number), that
// turning the setting off hands the car back to the cheap model where it stands, and that
// nothing errors and nothing is fetched. Pictures go to web/test/shots/softbody/.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator.html');
const shots = path.join(here, 'shots', 'softbody');
fs.mkdirSync(shots, { recursive: true });
if (!fs.existsSync(html)) { console.error('run node web/build.mjs first'); process.exit(2); }

const problems = [];
const deadline = setTimeout(() => { console.error('timed out'); process.exit(3); }, 9 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    await page.addInitScript(() => {
        try {
            localStorage.removeItem('sbs.save.v1');
            localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'low', resScale: 0.6, shadows: false, drawDistance: 700, autoRes: false, weather: 'clear', traffic: 0.3, people: 0.3, softBody: true }));
        } catch (e) { /* storage blocked */ }
    });
    page.on('console', (m) => { if (m.type() === 'error') problems.push('console error: ' + m.text()); });
    page.on('pageerror', (e) => problems.push('page error: ' + e.message));
    page.on('request', (r) => { if (!/^(file|data|blob):/i.test(r.url())) problems.push('network request: ' + r.url()); });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 240000 });
    const frames = () => page.evaluate(() => window.__NH.stats.frames);
    const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 240000 }); };
    await page.click('#titlemenu button[data-act="play"]', { force: true, timeout: 240000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    // (the solver builds the car's kind ahead of the promotion, in pieces: the car is on the cheap model for the first half second or so)
    await page.waitForFunction(() => { const v = window.__NH.vehicle; return v && v._soft && v._soft.handle.ready; }, null, { timeout: 120000 }).catch(() => {});
    await waitFrames(20);
    // nothing is drawn except for the two pictures: the software renderer of a busy test machine takes a fifth of a
    // second and more per frame, and what is checked here is the game's state
    const draw = (on) => page.evaluate((on) => { window.__NH.noDraw = !on; }, on);
    const shot = async (name) => { await draw(true); await waitFrames(3); await page.screenshot({ path: path.join(shots, name) }); await draw(false); };
    await draw(false);
    const st = () => page.evaluate(() => {
        const g = window.__NH, v = g.vehicle, s = g.soft;
        return {
            soft: !!(v && v._soft), mode: s ? s.host.mode : 'none', cars: s ? s.cars.length : 0, cap: s ? s.host.cap : 0, ready: !!(v && v._soft && v._soft.handle.ready),
            speed: v ? v.speed : 0, x: v ? v.pos.x : 0, y: v ? v.pos.y : 0, z: v ? v.pos.z : 0, damage: v ? v.damage : 0, rpm: v ? v.rpm : 0, gear: v ? v.gear : 0,
            us: s ? s.host.stats.usPerSubstep : 0, broken: v && v._soft ? v._soft.handle.broken : 0, kind: v ? v.kind : '', nodes: v && v._soft ? v._soft.handle.nodes : 0, beams: v && v._soft ? v._soft.handle.beams : 0,
            ground: v ? g.world.groundAt(v.pos.x, v.pos.z, v.pos.y) : 0, cg: v ? v.cg : 0,
        };
    });
    let s = await st();
    console.log(`in the game: the player's ${s.kind} is ${s.soft ? 'a soft body' : 'NOT a soft body'} (${s.nodes} nodes, ${s.beams} beams), solver on the ${s.mode}, ${s.cars} soft bodies of ${s.cap} allowed`);
    if (!s.soft || !s.ready) problems.push('the player car was not promoted');
    if (s.mode !== 'worker') problems.push('the solver is not in the worker');
    const y0 = s.y - s.ground - s.cg;
    await shot('game_1_soft_car.png');
    // (round 28: on the longest straight road near the start first: the game starts the player in a different place
    // and facing a different way each time, and 90 frames of throttle from there sometimes ended in the sea or on a
    // kerb, and the player then left a sinking car: the test's own intermittent failures)
    await page.evaluate(() => {
        const g = window.__NH, v = g.vehicle, plan = g.world.plan;
        let best = null, bl = 0;
        for (const e of plan.edges || []) {
            const A = plan.nodes[e.a], B = plan.nodes[e.b];
            if (!A || !B) continue;
            const L = Math.hypot(B.x - A.x, B.z - A.z), d = Math.hypot((A.x + B.x) / 2 - v.pos.x, (A.z + B.z) / 2 - v.pos.z);
            if (d > 1500 || L < 120) continue;
            const mid = { x: A.x + (B.x - A.x) * 0.15, z: A.z + (B.z - A.z) * 0.15 };
            if (g.world.waterLevelAt(mid.x, mid.z) > g.world.groundAt(mid.x, mid.z) - 0.5) continue;
            if (L - d * 0.05 > bl) { bl = L - d * 0.05; best = { x: mid.x, z: mid.z, yaw: Math.atan2(B.x - A.x, B.z - A.z) }; }
        }
        if (best) v.place(best.x, g.world.groundAt(best.x, best.z, v.pos.y + 50), best.z, best.yaw);
    });
    await waitFrames(20);
    // drive with the game's own keys
    await page.keyboard.down('KeyW');
    await waitFrames(90);
    s = await st();
    console.log(`after 90 frames of throttle: ${(s.speed * 3.6).toFixed(0)} km/h, gear ${s.gear}, ${s.rpm.toFixed(0)} rpm, sits ${(100 * (s.y - s.ground - s.cg)).toFixed(1)} cm from the road (at rest ${(100 * y0).toFixed(1)}), solver ${s.us.toFixed(0)} us per sub-step`);
    if (!(s.speed > 2)) problems.push('the soft car does not drive');
    if (Math.abs(s.y - s.ground - s.cg) > 0.25) problems.push('the soft car is not on the road');
    await page.keyboard.up('KeyW');
    // a crash: put the car in front of the nearest building and send it in
    const hit = await page.evaluate(() => {
        const g = window.__NH, v = g.vehicle, cols = g.world.colliders;
        if (!v) return null;
        // a big plain box with nothing on the 9 m in front of one of its faces
        const big = cols.list.filter((c) => c.type === 0 && !c.breakable && !c.parked && c.alive && c.y1 - c.y0 > 4 && c.hx > 5 && c.hz > 5)
            .sort((a, b) => Math.hypot(a.x - v.pos.x, a.z - v.pos.z) - Math.hypot(b.x - v.pos.x, b.z - v.pos.z)).slice(0, 80);
        for (const c of big) {
            for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
                const face = dx ? c.hx : c.hz;
                // (round 28: 5.5 m out, not 9: the ground and walls the worker is given round a body standing still reach
                // about 7 m (softbody_worker.js _sendPatch); from 9 m at 58 km/h the next patch, on this slow software-drawn
                // machine three or four frames late, could arrive after the car was through the wall: the intermittent
                // "went into the wall" of rounds 26 and 27)
                const x = c.x + dx * (face + 5.5), z = c.z + dz * (face + 5.5);
                const y = g.world.groundAt(x, z);
                if (Math.abs(y - g.world.groundAt(c.x + dx * (face + 1), c.z + dz * (face + 1))) > 0.3 || g.world.waterLevelAt(x, z) > y - 0.5) continue;
                let clear = true;
                for (const o of cols.query(x - dx * 4, z - dz * 4, 7)) {
                    if (o === c) continue;
                    const r = (o.r || Math.hypot(o.hx, o.hz)) + 3;
                    for (let t = 0; t <= 8; t++) if (Math.hypot(o.x - (x - dx * t), o.z - (z - dz * t)) < r) clear = false;
                }
                if (!clear) continue;
                const yaw = Math.atan2(-dx, -dz);
                v.place(x, y, z, yaw);
                return { x, z, dx, dz, fx: c.x + dx * face, fz: c.z + dz * face };
            }
        }
        return null;
    });
    if (!hit) problems.push(await page.evaluate(() => !window.__NH.vehicle) ? 'the player is no longer in a car before the crash' : 'no building found to crash into');
    else {
        // the place and its surroundings reach the worker first (a few frames here), then the push
        await waitFrames(6);
        await page.waitForFunction(() => window.__NH.soft.host.pending === 0, null, { timeout: 60000 }).catch(() => {});
        await page.evaluate((hit) => { const g = window.__NH; g.soft.host.kick(g.vehicle._soft.handle, [-hit.dx * 16, 0, -hit.dz * 16]); }, hit);
        // (round 30: "reached the wall" is judged by the closest the car's centre came, not where it ended up: after
        // the hit it rolls back by one to four metres (it rebounds at up to a fifth of its speed, on main too: REPORT-sbs-r30-physics.md),
        // and one run in five ended 3.5-6.8 m out against the 3.5 m limit having plainly hit the wall)
        // (sampled every frame for the first 15, where the hit is: the car can be back out at 12 km/h within 5 frames)
        let closest = Infinity;
        for (let k = 0; k < 29; k++) {
            await waitFrames(k < 15 ? 1 : 5);
            const q = await st(), gq = (q.x - hit.fx) * hit.dx + (q.z - hit.fz) * hit.dz;
            if (gq < closest) closest = gq;
            if (process.env.NH_TRACE) console.log(`  ${k < 15 ? k + 1 : 15 + (k - 14) * 5} frames: ${gq.toFixed(2)} m from the wall, ${(q.speed * 3.6).toFixed(0)} km/h, damage ${q.damage.toFixed(2)}`);
        }
        s = await st();
        const gap = (s.x - hit.fx) * hit.dx + (s.z - hit.fz) * hit.dz;       // the car's centre, measured out from the wall
        console.log(`driven into a building at 58 km/h: now ${(s.speed * 3.6).toFixed(0)} km/h, its centre ${gap.toFixed(2)} m from the wall (closest ${closest.toFixed(2)} m), game damage ${s.damage.toFixed(2)} (of 1.5), ${s.broken} beams broken`);
        if (!(s.damage > 0.15)) problems.push('the crash did not damage the car');
        if (gap < 0.5 || closest < 0.5) problems.push('the car went into the wall');
        if (closest > 3.5) problems.push('the car did not reach the wall');
        await page.keyboard.press('KeyC');
        await waitFrames(4);
        await shot('game_2_after_crash.png');
    }
    // off again: the car goes back to the cheap model where it is
    const off = await page.evaluate(() => { const g = window.__NH; g.settings.softBody = false; return true; });
    await waitFrames(5);
    s = await st();
    console.log(`setting off: soft ${s.soft}, the car stands at ${(100 * (s.y - s.ground - s.cg)).toFixed(1)} cm from the road with damage ${s.damage.toFixed(2)} kept`);
    if (s.soft) problems.push('the car was not demoted');
    await waitFrames(30);
    s = await st();
    if (Math.abs(s.y - s.ground - s.cg) > 0.3) problems.push('the demoted car is not on the road');
} catch (e) {
    problems.push('threw: ' + (e.stack || e));
} finally {
    await browser.close();
    clearTimeout(deadline);
}
if (problems.length) { console.log('PROBLEMS:'); for (const p of problems) console.log('  - ' + p); process.exit(1); }
console.log('soft-body hook ok');
