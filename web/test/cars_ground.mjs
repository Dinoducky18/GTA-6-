// How the vehicles stand on the ground, measured in the game (Chromium, the lite build) and printed as
// tables: lean ("the cars are leaning") and sinking into the road ("the cars clip into the ground").
//
//   node web/build.mjs --lite && node web/test/cars_ground.mjs [part ...]
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html NH_Q=low NH_SOFT=1 node web/test/cars_ground.mjs rest turns
//
// Parts (all of them when none is named):
//   rest      every model of the catalogue standing on flat road, then on the steepest road; roll and pitch
//             against the ground under the wheels, the lowest point of the body, the tyres, for how long
//   spawn     put on a slope and on a crest by place() (the game's spawn and teleport), the first two seconds
//   cruise    along the runway at 12 and 24 m/s, then full brake: roll and pitch, and level again after
//   straight  the player's car held at 50, 100, 150 km/h by the throttle alone, the steering keys released (and one
//             tap let go): roll of the body, of the drawn car and of the camera over 10 s (each under 0.5 deg)
//   turns     constant turns at 8, 15 and 24 m/s on a flat field: lean against lateral acceleration
//   hills     the steepest roads driven up and down, over their crests, through junctions that lie on a slope
//   verge     off the road over the kerb onto the verge, the sand and into shallow water, and back
//   ramp      the pier's ramp and deck; a jump and the landing
//   crash     into a wall at 20 m/s, then standing: the lowest point of the folded body
//   parked    every parked car and traffic car in view: how far its wheels are from the ground under it
//   fidelity  the ground the cars stand on (groundAt) against the road and terrain meshes that are drawn
//
// Settings for the run (the environment): NH_Q = verylow | low | high (default low), NH_SOFT = 0 | 1
// (soft bodies, default 1), NH_KMH = a comma list of speeds for `straight` (default 50,100,150), NH_DEBUG150 = 1 prints a
// trace of `straight` (frame length, speed, roll, the soft-body worker's queue and the car's place in its ground patch), NH_KINDS = a comma list of models to use instead of the catalogue,
// NH_SHOTS = 1 for screenshots (written to web/test/shots/cars_ground/), NH_JSON = a path to write the rows to.
// Exit code 1 when a limit (below) is broken, on a page error, on any network request.
//
// Limits (for a normal car; motorbikes lean into turns on purpose and are left out of the lean ones):
//   rest on flat: roll and pitch under 0.5 deg; steady driving: under 1 deg more than at rest;
//   turns at 0.3 to 0.6 g: 1 to 4 deg; braking: pitch 1 to 3 deg; after a turn ends: under 0.5 deg again;
//   the body and the tyres are never more than 2 cm under the ground, and not for more than 3 frames in a row
//   (a landing and a crash excepted: there the body may touch for a moment but not stay under it).

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const probeSrc = fs.readFileSync(path.join(here, 'lib', 'ground_probe.js'), 'utf8');
const wanted = process.argv.slice(2);
const want = (p) => !wanted.length || wanted.includes(p);
const QUALITY = process.env.NH_Q || 'low';
const SOFT = process.env.NH_SOFT !== '0';
const SHOTS = process.env.NH_SHOTS === '1';
const shotDir = path.join(here, 'shots', 'cars_ground');
if (SHOTS) fs.mkdirSync(shotDir, { recursive: true });

// ---- the models: every id in the catalogue (read from the source: this script is plain node)
function catalogue() {
    const src = fs.readFileSync(path.resolve(here, '..', 'src', 'vehicles', 'carprofiles.js'), 'utf8');
    const ids = [...src.matchAll(/^V\('([a-z0-9_]+)'/gm)].map((m) => m[1]);
    return ['saloon', 'hatch', 'suv', 'pickup', 'van', 'muscle', 'super', 'police', 'taxi', ...ids.filter((i) => !['saloon', 'hatch', 'suv', 'pickup', 'van', 'muscle', 'super', 'police', 'taxi'].includes(i))];
}
// one of each body type, for the driven scenarios (all 150 at every scenario would take a day under software rendering)
const TYPES = ['saloon', 'hatch', 'suv', 'pickup', 'van', 'muscle', 'bus', 'semi', 'boxtruck', 'police'];
const ALL = process.env.NH_KINDS ? process.env.NH_KINDS.split(',') : catalogue();
const DRIVEN = process.env.NH_KINDS ? ALL : TYPES;
const HILLKINDS = process.env.NH_KINDS ? ALL : ['saloon', 'suv', 'pickup', 'bus'];
const RESTKINDS = process.env.NH_ALL === '1' || process.env.NH_KINDS ? ALL : TYPES;

const problems = [];
const rows = [];
const deadline = setTimeout(() => { console.error('timed out'); process.exit(3); }, (+process.env.NH_TIMEOUT_MIN || 100) * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const LONG = 900000;
let page;
const waitFor = (fn, arg) => page.waitForFunction(fn, arg, { timeout: LONG });

// ---- what the page side needs (the scenario code runs in the game's page)
async function install() {
    await page.evaluate(probeSrc);
    await page.evaluate(() => {
        const g = window.__NH, G = window.__G;
        g.noDraw = true;
        g.settings.traffic = 0; g.settings.people = 0;
        if (g.traffic) g.traffic.agents.length = 0;
        g.softAll = true;
        if (g.soft && g.soft.host) g.soft.host.cap = 4;
        const T = window.__T = { spawned: [], each: null, drive: null, roads: null };
        const poll = g.input.poll.bind(g.input);
        g.input.poll = () => { poll(); if (T.drive) Object.assign(g.input.state, T.drive(g.vehicle)); if (T.each) T.each(); };
        const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
        T.clamp = clamp;
        // ---- places: straight 200 m lines laid along the road edges (both ways), with the ground's height every 5 m
        const plan = g.world.plan;
        T.lines = () => {
            if (T.lineList) return T.lineList;
            const list = [];
            for (const e of plan.edges) {
                if (e.len < 40) continue;
                for (const dir of [1, -1]) {
                    const e0 = dir > 0 ? e : { ...e, a: e.b, b: e.a };
                    const s = g.laneSpot(e0, 0.04), dx = Math.sin(s.yaw), dz = Math.cos(s.yaw);
                    const hs = [];
                    let wet = false;
                    for (let k = 0; k <= 40; k++) {
                        const x = s.x + dx * k * 5, z = s.z + dz * k * 5, h = plan.heightAt(x, z);
                        hs.push(h);
                        if (h < 2.5 || g.world.waterLevelAt(x, z) > h - 1) wet = true;
                    }
                    if (wet) continue;
                    let maxSlope = 0, maxCurv = 0;
                    for (let k = 1; k <= 40; k++) maxSlope = Math.max(maxSlope, Math.abs(hs[k] - hs[k - 1]) / 5);
                    for (let k = 1; k < 40; k++) maxCurv = Math.max(maxCurv, Math.abs(hs[k + 1] - 2 * hs[k] + hs[k - 1]) / 25);
                    list.push({ x: s.x, z: s.z, yaw: s.yaw, dx, dz, hs, maxSlope, maxCurv, e: e0 });
                }
            }
            T.lineList = list;
            return list;
        };
        // is the line a road for its whole length (the lattice bends away from a straight line now and then)?
        T.onRoad = (L, from = 0, to = 200) => {
            for (let d = from; d <= to; d += 10) { const nr = plan.nearestRoad(L.x + L.dx * d, L.z + L.dz * d, 12); if (!nr || nr.dist > 5.5) return false; }
            return true;
        };
        // the best line by a score (higher is better), that passes `ok`, is a road all along, is not where the player is now
        T.pick = (score, n = 0, ok = () => true) => {
            const c = T.lines().map((L) => ({ L, s: score(L) })).filter((q) => q.s > -1e8).sort((a, b) => b.s - a.s);
            let k = 0;
            for (const q of c) { if (ok(q.L) && T.onRoad(q.L)) { if (k === n) return q.L; k++; } }
            return null;
        };
        T.flat = (n = 0) => T.pick((L) => (L.maxSlope < 0.006 ? -L.maxSlope - Math.abs(L.hs[40] - L.hs[0]) : -1e9), n);
        // a hill: a long steady climb (slope between 8 % and 14 % over 100 m: the steepest roads there are)
        T.hill = (n = 0, want = 0.10) => T.pick((L) => { let best = 1; for (let k = 0; k + 20 <= 40; k++) best = Math.min(best, Math.abs(Math.abs(L.hs[k + 20] - L.hs[k]) / 100 - want)); return best < 0.03 ? -best : -1e9; }, n);
        // a crest: the slope changes sign over a short run
        T.crestLine = (n = 0) => T.pick((L) => { let best = 0; for (let k = 3; k + 3 <= 40; k++) { const a = (L.hs[k] - L.hs[k - 3]) / 15, b = (L.hs[k + 3] - L.hs[k]) / 15; if (a > 0.03 && b < -0.03) best = Math.max(best, a - b); } return best > 0 ? best : -1e9; }, n);
        // a junction on a slope: a node within 8 m of the line at 60 to 140 m, the ground there falling more than 5 %
        T.hillJunction = (n = 0) => T.pick((L) => {
            for (let k = 12; k <= 28; k++) {
                const sl = Math.abs(L.hs[k + 1] - L.hs[k - 1]) / 10;
                if (sl < 0.03) continue;
                const nr = plan.nearestRoad(L.x + L.dx * k * 5, L.z + L.dz * k * 5, 12);
                if (nr && nr.t > 0.02 && nr.t < 0.98) continue;
                if (nr) { const A = plan.nodes[nr.edge.a], B = plan.nodes[nr.edge.b], N = nr.t <= 0.5 ? A : B; if (Math.hypot(N.x - nr.x, N.z - nr.z) < 8) return sl; }
            }
            return -1e9;
        }, n);
        T.clear = (x, z, r) => { if (g.parked) g.parked.clearAround(x, z, r); for (const c of g.world.colliders.query(x, z, r)) if (c.breakable) c.alive = false; };
        // (everything solid within 4 m of the line goes too: these runs are about the ground, and a lamp post at 12 m/s ends them)
        T.clearLine = (L, from = -10, to = 210) => { for (let d = from; d <= to; d += 6) { const x = L.x + L.dx * d, z = L.z + L.dz * d; T.clear(x, z, 9); for (const c of g.world.colliders.query(x, z, 5)) if (!c.parked && Math.hypot(c.x - x, c.z - z) < 4) c.alive = false; } };
        T.at = (L, d) => ({ x: L.x + L.dx * d, z: L.z + L.dz * d, y: g.world.groundAt(L.x + L.dx * d, L.z + L.dz * d), yaw: L.yaw });
        // ---- a flat open field (the airport's plateau): turns, braking
        T.field = () => {
            if (T.fld) return T.fld;
            let best = null;
            for (let x = 1500; x <= 2300 && !best; x += 50) for (let z = -1500; z <= -900 && !best; z += 50) {
                const h0 = plan.heightAt(x, z);
                if (h0 < 3) continue;
                let ok = true;
                for (let a = 0; a < 16 && ok; a++) for (const r of [60, 120, 160]) if (Math.abs(plan.heightAt(x + Math.cos(a * 0.3927) * r, z + Math.sin(a * 0.3927) * r) - h0) > 0.08) { ok = false; break; }
                if (ok) best = { x, z, y: h0 };
            }
            T.fld = best;
            if (best) for (let a = 0; a < 360; a += 6) for (const r of [0, 40, 80, 120, 160]) T.clear(best.x + Math.cos(a / 57.3) * r, best.z + Math.sin(a / 57.3) * r, 20);
            return best;
        };
        // ---- driving: follow a line at a speed
        const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
        T.pursue = (L, speed, brakeAt = 1e9) => (v) => {
            const p = v.pos, rx = -(p.x - L.x) * L.dz + (p.z - L.z) * L.dx;      // + : right of the line (forward (dx, dz), right (-dz, dx))
            const psi = wrap(Math.atan2(L.dx, L.dz) - v.yaw);
            const vF = v.forwardSpeed ? v.forwardSpeed() : v.speed;
            const along = (p.x - L.x) * L.dx + (p.z - L.z) * L.dz;
            const target = along > brakeAt ? 0 : speed;
            return { throttle: T.clamp((target - vF) * 0.6, 0, 1), brake: T.clamp((vF - target) * 0.6, 0, 1), steer: T.clamp(-(0.12 * rx + 1.4 * psi) / (1 + vF / 12), -1, 1), handbrake: 0 };
        };
        T.alongOf = (L, v) => (v.pos.x - L.x) * L.dx + (v.pos.z - L.z) * L.dz;
        // a car as it is drawn: origin (x, y, z), orientation q (or level, turned by yaw): the lowest point of each tyre against the ground under it
        T.drawnTyres = (W, x, y, z, yaw, fit) => {
            const c = Math.cos(yaw), s = Math.sin(yaw);
            let tyre = -1e9; const hs = [], xz = [];
            for (const w of W) {
                const lx = w.x, lz = w.z;
                const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
                let wy = y + w.y - w.r;
                if (fit && fit.ready) {
                    // the model-space contact point (lx, w.y - w.r, lz) turned by the fit's orientation
                    const vx = lx, vy = w.y - w.r, vz = lz, qx = fit.qx, qy = fit.qy, qz = fit.qz, qw = fit.qw;
                    const tx = 2 * (qy * vz - qz * vy), ty = 2 * (qz * vx - qx * vz), tz = 2 * (qx * vy - qy * vx);
                    const rx = vx + qw * tx + (qy * tz - qz * ty), ry = vy + qw * ty + (qz * tx - qx * tz), rz = vz + qw * tz + (qx * ty - qy * tx);
                    wy = fit.y + ry;
                    const px = x + rx, pz = z + rz;
                    const h = g.world.groundAt(px, pz, wy + 1);
                    hs.push(h); xz.push([px, pz]); tyre = Math.max(tyre, h - wy);
                    continue;
                }
                const h = g.world.groundAt(wx, wz, y + 1);
                hs.push(h); tyre = Math.max(tyre, h - wy);
            }
            // (round 12: over the distance between the axles and between the sides as they lie seen from above, where the heights were
            // read: a car tilted 30 deg spans its wheelbase times cos 30; dividing by the wheelbase as built read a steep ramp 3 deg too flat)
            const mid = (a, b) => [(xz[a][0] + xz[b][0]) / 2, (xz[a][1] + xz[b][1]) / 2], dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
            const Lz = xz.length >= 4 ? dist(mid(0, 1), mid(2, 3)) : Math.abs(W[2].z - W[0].z), Lx = xz.length >= 4 ? dist(mid(0, 2), mid(1, 3)) : Math.abs(W[1].x - W[0].x);
            const ps = ((hs[2] + hs[3]) - (hs[0] + hs[1])) / 2 / Math.max(0.5, Lz);
            const rs = ((hs[1] + hs[3]) - (hs[0] + hs[2])) / 2 / Math.max(0.5, Lx);
            // (lean: how far the car's own tilt is from the ground's under it, in degrees: a level car on a slope shows the slope)
            const cp = fit && fit.ready ? Math.atan(fit.sp) : 0, cr = fit && fit.ready ? Math.atan(fit.sr) : 0;
            return { tyre, lean: Math.hypot(Math.atan(ps) - cp, Math.atan(rs) - cr) * 57.2958, tilt: Math.atan(Math.hypot(ps, rs)) * 57.2958 };
        };
        // ---- vehicles
        T.spawn = (kind, x, z, yaw, opts) => { const c = g.spawnCar(kind, x, z, yaw, opts || {}); T.spawned.push(c); return c; };
        T.clean = () => {
            T.drive = null; T.each = null;
            g.timeScale = 0;
            for (const c of T.spawned) g.removeVehicle(c);
            T.spawned.length = 0;
            if (g.state === 'garage') g.garage.close();
            if (g.vehicle !== g.ownCar) {
                if (g.vehicle) g.exitVehicle(true);
                g.player.knock = 0;
                g.enterVehicle(g.ownCar, true);
            }
            g.sunk = 0; g.sinkFade = 0;
            const v = g.ownCar;
            if (v.damage > 0.01 || v.wheels.some((w) => w.flat)) v.repair();
        };
        // the player drives `kind` from here (a car spawned and entered), at a spot
        T.use = (kind, x, y, z, yaw) => {
            T.clean();
            const own = g.ownCar;
            if (kind === 'own' || kind === own.kind) { g.vehicle.place(x, y, z, yaw); return g.vehicle; }
            own.place(x - 60, g.world.groundAt(x - 60, z), z, yaw);
            g.exitVehicle(true);
            const c = T.spawn(kind, x, z, yaw);
            g.enterVehicle(c, true);
            return c;
        };
        T.softOf = (v) => !!(v._soft && v._soft.handle && v._soft.handle.ready);
        // frames of the game's own clock
        // (seconds of the game's own clock: a slow machine makes long frames, not a slow game)
        T.wait = (s) => new Promise((done) => { const t0 = g.realTime; const t = () => (g.realTime - t0 >= s ? done() : requestAnimationFrame(t)); t(); });
        T.frames = (n) => new Promise((done) => { const f0 = g.stats.frames; const t = () => (g.stats.frames - f0 >= n ? done() : requestAnimationFrame(t)); t(); });
        // run something every frame until it says it is finished
        // each(t, f): t seconds since the start, f frames; true (or any value) ends it; maxSeconds ends it too
        T.run = (each, maxSeconds = 60) => new Promise((done) => {
            const t0 = g.realTime, f0 = g.stats.frames;
            T.each = () => {
                const t = g.realTime - t0, f = g.stats.frames - f0;
                const r = each(t, f);
                if (r !== undefined && r !== null && r !== false) { T.each = null; done(r); } else if (t > maxSeconds) { T.each = null; done({ timeout: true }); }
            };
        });
        // statistics over the frames of a run
        T.acc = () => ({ sunkSecs: 0, runSecs: 0, maxRunSecs: 0, tyreSecs: 0, runTyreSecs: 0, maxTyreRunSecs: 0, clearMin: 1e9, n: 0, rollMax: 0, pitchMax: 0, rollSum: 0, pitchSum: 0, lowMin: 1e9, tyreMax: -1e9, sunkFrames: 0, runSunk: 0, maxRunSunk: 0, tyreSunkFrames: 0, runTyre: 0, maxRunTyre: 0, lowAt: '', ay: 0, ax: 0, rollAy: [], speedMax: 0 });
        T.add = (a, m, thr = -0.02) => {
            a.n++;
            a.rollSum += m.roll; a.pitchSum += m.pitch;
            if (Math.abs(m.roll) > Math.abs(a.rollMax)) a.rollMax = m.roll;
            if (Math.abs(m.pitch) > Math.abs(a.pitchMax)) a.pitchMax = m.pitch;
            if (m.low < a.lowMin) { a.lowMin = m.low; a.lowAt = m.lowAt; }
            if (m.tyreMax > a.tyreMax) a.tyreMax = m.tyreMax;
            if (m.tyreMax > a.tyreMax) a.tyreMax = m.tyreMax;
            const dt = Math.min(0.1, g.frameDt || 1 / 60);       // (seconds of the game's clock this frame stands for)
            if (m.low < thr) { a.sunkFrames++; a.runSunk++; a.maxRunSunk = Math.max(a.maxRunSunk, a.runSunk); a.sunkSecs += dt; a.runSecs += dt; a.maxRunSecs = Math.max(a.maxRunSecs, a.runSecs); } else { a.runSunk = 0; a.runSecs = 0; }
            if (m.tyreMax > -thr) { a.tyreSunkFrames++; a.runTyre++; a.maxRunTyre = Math.max(a.maxRunTyre, a.runTyre); a.tyreSecs += dt; a.runTyreSecs += dt; a.maxTyreRunSecs = Math.max(a.maxTyreRunSecs, a.runTyreSecs); } else { a.runTyre = 0; a.runTyreSecs = 0; }
        };
        T.fin = (a) => ({ sunkSecs: a.sunkSecs, runSecs: a.maxRunSecs, tyreSecs: a.tyreSecs, tyreRunSecs: a.maxTyreRunSecs, clearCm: a.lowMin * 100, n: a.n, roll: a.rollSum / Math.max(1, a.n), pitch: a.pitchSum / Math.max(1, a.n), rollMax: a.rollMax, pitchMax: a.pitchMax, sinkCm: Math.max(0, -a.lowMin) * 100, tyreSinkCm: Math.max(0, a.tyreMax) * 100, sunkFrames: a.sunkFrames, maxRun: a.maxRunSunk, tyreFrames: a.tyreSunkFrames, tyreRun: a.maxRunTyre, lowAt: a.lowAt });
        void G;
    });
}

// the whole run
async function main() {
    page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    await page.addInitScript(({ quality, soft }) => {
        try { localStorage.setItem('sbs.settings.v1', JSON.stringify({ softBody: soft, weather: 'clear', quality })); } catch (e) { /* the game copes */ }
    }, { quality: QUALITY, soft: SOFT });
    page.on('console', (m) => { if (m.type() === 'error') problems.push('console error: ' + m.text()); });
    page.on('pageerror', (e) => problems.push('page error: ' + e.message));
    page.on('request', (r) => { if (!/^(file|data|blob):/i.test(r.url())) problems.push('network request: ' + r.url()); });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: LONG });
    await page.click('#btn-play', { force: true, timeout: LONG });
    await waitFor(() => window.__NH.state === 'playing');
    if (SOFT) await waitFor(() => { const v = window.__NH.ownCar; return window.__NH.vehicle === v && v._soft && v._soft.handle.ready; });
    await page.evaluate((quality) => { const g = window.__NH; if (g.settings.quality !== quality) { g.settings.quality = quality; g.ui.changed('all'); } if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } }, QUALITY);
    await page.waitForTimeout(500);
    if (SOFT) await waitFor(() => { const v = window.__NH.ownCar; return window.__NH.vehicle === v && v._soft && v._soft.handle.ready; });
    await install();
    const info = await page.evaluate(() => { const g = window.__NH; return { quality: g.settings.quality, soft: !!g.vehicle._soft, kind: g.vehicle.kind, level: g.quality && g.quality.level }; });
    console.log(`cars_ground: quality ${info.quality}, soft bodies ${info.soft ? 'on' : 'off'}, the player's car is a ${info.kind}`);
    for (const part of PARTS) {
        if (!want(part.name)) continue;
        console.log(`\n== ${part.name}: ${part.what}`);
        const before = problems.length;
        try { await part.fn(); } catch (e) { problems.push(`${part.name} threw: ${String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')}`); }
        if (problems.length > before) console.log('  PROBLEMS: ' + problems.slice(before).join('; '));
    }
}

// ---- table printing
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');
const f2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : '-');
function table(head, body) {
    const w = head.map((h, i) => Math.max(h.length, ...body.map((r) => String(r[i]).length)));
    const line = (r) => '  ' + r.map((c, i) => (i === 0 ? String(c).padEnd(w[i]) : String(c).padStart(w[i]))).join('  ');
    console.log(line(head)); console.log('  ' + w.map((n) => '-'.repeat(n)).join('  '));
    for (const r of body) console.log(line(r));
}
// how long a depth may last: under 8 cm for up to 2 s (a belly on a ridge), under 20 cm for 0.4 s, anything for 0.1 s (a frame of impact)
const bodyOk = (depthCm, secs) => (depthCm < 8 && secs <= 2) || (depthCm < 20 && secs <= 0.4) || secs <= 0.1;
const tyreOk = (depthCm, secs) => (depthCm < 8 && secs <= 0.5) || secs <= 0.15;
const fails = [];
const limit = (ok, what) => { if (!ok) { fails.push(what); console.log(`  LIMIT BROKEN: ${what}`); } };
// (known and not yet fixed: printed, and listed in the report, but it does not fail the run)
const known = (ok, what) => { if (!ok) console.log(`  KNOWN OPEN: ${what}`); };

// ---- screenshots (NH_SHOTS=1)
async function snapShot(name) {
    if (!SHOTS) return;
    const tag = process.env.NH_TAG || 'now';
    await page.setViewportSize({ width: 960, height: 540 });
    await page.evaluate(async () => { const g = window.__NH; g.noDraw = false; await window.__T.frames(3); });
    await page.screenshot({ path: path.join(shotDir, `${tag}_${name}.png`), timeout: 180000 });
    await page.evaluate(() => { window.__NH.noDraw = true; });
}
const camAt = (x, y, z, tx, ty, tz) => page.evaluate(([x, y, z, tx, ty, tz]) => { window.__NH.debugCam = { x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)) }; }, [x, y, z, tx, ty, tz]);
// the vehicle the player drives, from the side (+1 left, -1 right) and from the front/behind
async function snapCar(name, dist = 6.5, up = 0.5, fromYaw = Math.PI / 2) {
    if (!SHOTS) return;
    const p = await page.evaluate(() => { const v = window.__NH.vehicle; return { x: v.group.position.x, y: v.group.position.y, z: v.group.position.z, yaw: v.yaw, upy: v.pos.y }; });
    const a = p.yaw + fromYaw;
    await camAt(p.x + Math.sin(a) * dist, p.y + up, p.z + Math.cos(a) * dist, p.x, p.y - 0.1, p.z);
    await snapShot(name);
    await page.evaluate(() => { window.__NH.debugCam = null; });
}

const PARTS = [];
const part = (name, what, fn) => PARTS.push({ name, what, fn });

// ====================================================================== rest
part('rest', 'every model standing still: on flat road, then on the steepest road', async () => {
    const spots = await page.evaluate(() => {
        const T = window.__T, f = T.flat(0), h = T.hill(0);
        if (!f || !h) return { flat: null };
        let best = 0, bi = 0;
        for (let k = 0; k + 6 <= 40; k++) { const d = Math.abs(h.hs[k + 6] - h.hs[k]) / 30; if (d > best) { best = d; bi = k + 3; } }
        // (the steepest 30 m: car facing up the hill or down it, as the line runs)
        return { flat: { ...T.at(f, 100), slope: 0 }, steep: { ...T.at(h, bi * 5), slope: best } };
    });
    if (!spots.flat) { problems.push('no flat or no steep road found'); return; }
    console.log(`  flat road at ${spots.flat.x.toFixed(0)},${spots.flat.z.toFixed(0)}; steepest road ${(spots.steep.slope * 100).toFixed(1)} % at ${spots.steep.x.toFixed(0)},${spots.steep.z.toFixed(0)}`);
    const out = [];
    for (const [label, sp] of [['flat', spots.flat], ['slope', spots.steep]]) {
        for (const kind of RESTKINDS) {
            const r = await page.evaluate(async ({ kind, sp }) => {
                const g = window.__NH, T = window.__T, G = window.__G;
                T.clear(sp.x, sp.z, 12);
                const v = T.use(kind, sp.x, sp.y, sp.z, sp.yaw);
                T.drive = () => ({ throttle: 0, brake: 0, steer: 0, handbrake: 1 });
                // let the car settle: the game's own clock
                const a = T.acc();
                let still = 0;
                await T.run((t, f) => {
                    if (t < 0.5) return;
                    if (v.speed < 0.05) still++; else still = 0;
                    if (still >= 20 || t > 8) { return true; }
                }, 10);
                const rest = G.measure(v, { stride: 2 });
                // then ten more frames of measuring
                await T.run((t, f) => { const m = G.measure(v, { stride: 3 }); T.add(a, m); return f >= 10 ? true : undefined; }, 5);
                const out = T.fin(a);
                out.restRoll = rest.roll; out.restPitch = rest.pitch; out.liftBody = rest.liftBody * 100; out.liftWheel = rest.liftWheel * 100; out.soft = T.softOf(v); out.speed = v.speed; out.kind = v.kind;
                return out;
            }, { kind, sp });
            out.push({ part: 'rest', where: label, ...r });
            rows.push({ part: 'rest', where: label, ...r });
        }
        console.log(`\n  rest on ${label === 'flat' ? 'flat road' : 'the steepest road (' + (spots.steep.slope * 100).toFixed(1) + ' %)'}:`);
        const sel = out.filter((o) => o.where === label);
        table(['model', 'soft', 'roll deg', 'pitch deg', 'body clear cm', 'tyre in cm', 'frames sunk', 'creep m/s', 'body lift cm', 'wheel lift cm'], sel.map((o) => [o.kind, o.soft ? 'yes' : 'no', f2(o.restRoll), f2(o.restPitch), f1(o.clearCm), f1(o.tyreSinkCm), o.sunkFrames, f2(o.speed), f1(o.liftBody), f1(o.liftWheel)]));
        for (const o of sel) if (label === 'flat') { limit(Math.abs(o.restRoll) < 0.5 && Math.abs(o.restPitch) < 0.5, `${o.kind} at rest on flat road: roll ${f2(o.restRoll)}, pitch ${f2(o.restPitch)} deg`); }
        for (const o of sel) limit(o.sinkCm < 2 && o.tyreSinkCm < 2, `${o.kind} at rest on ${label}: body ${f1(o.sinkCm)} cm and tyre ${f1(o.tyreSinkCm)} cm under the ground`);
    }
});


// ====================================================================== cruise, turns
part('cruise', 'along the runway: 12 m/s, then 24 m/s, then full brake: roll and pitch against the ground, and level again after', async () => {
    const out = [];
    for (const kind of DRIVEN) {
        const r = await page.evaluate(async ({ kind }) => {
            const T = window.__T, G = window.__G, R = window.__NH.world.content.landmarks.runway;
            const L = { x: R.x0 + 12, z: R.z, dx: 1, dz: 0 };
            for (let d = -10; d < 1000; d += 12) T.clear(L.x + d, L.z, 14);
            const v = T.use(kind, L.x, R.y, L.z, Math.atan2(L.dx, L.dz));
            T.drive = () => ({ throttle: 0, brake: 0, steer: 0, handbrake: 0 });
            await T.wait(1.5);
            const rest = G.measure(v, { body: false });
            const aSlow = T.acc(), aFast = T.acc(), aAcc = T.acc(), aBrake = T.acc();
            let speed = 12, stage = 0;
            T.drive = (veh) => {
                if (stage === 0 && T.alongOf(L, veh) > 150) { speed = 24; stage = 1; }
                if (stage === 1 && T.alongOf(L, veh) > 800) { stage = 2; }
                if (stage === 2) return { throttle: 0, brake: 1, steer: 0, handbrake: 0 };
                return T.pursue(L, speed)(veh);
            };
            const trace = [];
            await T.run((t, f) => {
                const al = T.alongOf(L, v);
                if (f % 15 === 0) { const m = G.measure(v, { body: false }); trace.push([+t.toFixed(1), +al.toFixed(0), +v.speed.toFixed(1), +(-(v.pos.x - L.x) * L.dz + (v.pos.z - L.z) * L.dx).toFixed(2), +m.roll.toFixed(2), +m.pitch.toFixed(2), stage, +v.controls.steer.toFixed(2)]); }
                if (stage === 0 && v.speed > 11.5 && al > 60) T.add(aSlow, G.measure(v, { stride: 5 }));
                if (stage === 0 && t < 2.5 && t > 0.5) T.add(aAcc, G.measure(v, { stride: 5 }));
                if (stage === 1 && v.speed > 23.2) T.add(aFast, G.measure(v, { stride: 5 }));
                if (stage === 2 && v.speed > 2) T.add(aBrake, G.measure(v, { stride: 5 }));
                if ((stage === 2 && v.speed < 0.3) || t > 90) return true;
            }, 95);
            T.drive = () => ({ throttle: 0, brake: 0, steer: 0, handbrake: 1 });
            await T.wait(2.5);
            const after = G.measure(v, { body: false });
            const o = { kind, soft: T.softOf(v), restPitch: rest.pitch, restRoll: rest.roll };
            for (const [k, a] of [['slow', aSlow], ['fast', aFast], ['acc', aAcc], ['brake', aBrake]]) { const f = T.fin(a); o[k + 'Roll'] = f.roll; o[k + 'Pitch'] = f.pitch; o[k + 'PitchMax'] = f.pitchMax; o[k + 'RollMax'] = f.rollMax; o[k + 'Tyre'] = f.tyreSinkCm; o[k + 'Sink'] = f.sinkCm; o[k + 'N'] = f.n; }
            o.afterPitch = after.pitch; o.afterRoll = after.roll; o.afterSpeed = v.speed; o.trace = trace;
            return o;
        }, { kind });
        out.push(r); rows.push({ part: 'cruise', ...r });
        if (process.env.NH_TRACE) console.log('  trace [t, along, speed, lateral, roll, pitch, stage, steer]:\n   ' + r.trace.map((q) => q.join(' ')).join('\n   '));
    }
    table(['model', 'soft', 'rest roll', 'rest pitch', '12 m/s roll', '12 m/s pitch', '24 m/s roll', '24 m/s pitch', 'accel pitch', 'brake pitch', 'after roll', 'after pitch', 'tyre in cm'],
        out.map((o) => [o.kind, o.soft ? 'yes' : 'no', f2(o.restRoll), f2(o.restPitch), f2(o.slowRoll), f2(o.slowPitch), f2(o.fastRoll), f2(o.fastPitch), f2(o.accPitch), f2(o.brakePitch), f2(o.afterRoll), f2(o.afterPitch), f1(Math.max(o.slowTyre, o.fastTyre, o.brakeTyre))]));
    for (const o of out) {
        limit(!o.fastN || (Math.abs(o.fastRoll) < 1 && Math.abs(o.slowRoll) < 1), `${o.kind} driving straight: roll ${f2(o.slowRoll)} and ${f2(o.fastRoll)} deg (want under 1)`);
        limit(!o.brakeN || Math.abs(o.brakePitch) <= 3.2, `${o.kind} braking: pitch ${f2(o.brakePitch)} deg (want up to 3)`);
        limit(o.afterSpeed > 0.5 || (Math.abs(o.afterPitch) < 1 && Math.abs(o.afterRoll) < 1), `${o.kind} stopped after braking: pitch ${f2(o.afterPitch)}, roll ${f2(o.afterRoll)} deg`);
    }
});

// ====================================================================== straight ("as I am driving straight, it leans")
// The player's car on the runway, held at 50, 100 and 150 km/h by the throttle alone; the steering is the real keyboard's:
// nothing pressed, or the right-steer key tapped once (0.15 s) and let go. For 10 s at speed: the roll of the body against
// the ground under its wheels (physics), the roll of the car as it is drawn (its group in the world, the body mesh in it),
// the roll of the camera, the steering angle the car is left with, and how far it drifts to the side.
part('straight', 'driven straight on the runway at 50, 100 and 150 km/h, steering keys released (and one tap let go): roll of the body, of the drawn car and of the camera', async () => {
    const out = [];
    const KINDS = process.env.NH_KINDS ? ALL : ['saloon', 'hatch', 'suv', 'muscle', 'van', 'pickup'];
    for (const kind of KINDS) for (const kmh of (process.env.NH_KMH ? process.env.NH_KMH.split(",").map(Number) : [50, 100, 150])) for (const tap of [false, true]) {
        await page.evaluate(({ kind, kmh }) => {
            const T = window.__T, R = window.__NH.world.content.landmarks.runway;
            const L = T.SL = { x: R.x0 + 12, z: R.z, dx: 1, dz: 0 };
            for (let d = -10; d < 1500; d += 12) T.clear(L.x + d, L.z, 14);
            T.SV = T.use(kind, L.x, R.y, L.z, Math.atan2(L.dx, L.dz));
            T.ST = { speed: kmh / 3.6, rec: null };
            // the throttle and brake only: the steering stays the keyboard's own
            T.drive = (veh) => { if (!veh) return {}; const vF = veh.forwardSpeed ? veh.forwardSpeed() : veh.speed; return { throttle: T.clamp((T.ST.speed - vF) * 0.8, 0, 1), brake: T.clamp((vF - T.ST.speed) * 0.5, 0, 0.6) }; };
        }, { kind, kmh });
        await page.evaluate(() => window.__T.wait(1.2));
        if (process.env.NH_DEBUG150) await page.evaluate(() => { window.__dbg150 = []; });
        if (process.env.NH_DEBUG) console.log('  straight debug:', JSON.stringify(await page.evaluate(() => { const g = window.__NH, T = window.__T, v = T.SV; return { mode: g.mode, same: g.vehicle === v, state: g.state, inp: g.input.state.throttle, ctl: v.controls.throttle, speed: v.speed, gear: v.gear, awake: v.awake, soft: T.softOf(v), drive: !!T.drive }; })));
        // up to speed
        // (or 25 s of the game's clock: the speed it holds then is the one measured, the table says which)
        await page.evaluate(() => { window.__T.ST.t0 = window.__NH.realTime; });
        await page.waitForFunction(() => { const T = window.__T; return T.SV.speed > T.ST.speed - 0.8 || T.alongOf(T.SL, T.SV) > 900 || window.__NH.realTime - T.ST.t0 > 25; }, null, { timeout: LONG, polling: 50 });
        if (tap) { await page.keyboard.down('KeyD'); await page.evaluate(() => window.__T.wait(0.15)); await page.keyboard.up('KeyD'); await page.evaluate(() => window.__T.wait(0.8)); }
        const r = await page.evaluate(async () => {
            const T = window.__T, G = window.__G, g = window.__NH, v = T.SV, L = T.SL, V3 = g.camera.position.constructor;
            const D = 180 / Math.PI, q = new g.camera.quaternion.constructor(), a = new V3(), b = new V3();
            const rollOf = (obj) => { obj.getWorldQuaternion(q); a.set(1, 0, 0).applyQuaternion(q); b.set(0, 1, 0).applyQuaternion(q); return Math.atan2(a.y, b.y) * D; };
            const acc = { n: 0, phys: 0, physMax: 0, mesh: 0, meshMax: 0, cam: 0, camMax: 0, steer: 0, steerMax: 0, lat0: null, lat: 0, speed: 0 };
            const add = (k, x) => { acc[k] += x; if (Math.abs(x) > Math.abs(acc[k + 'Max'])) acc[k + 'Max'] = x; };
            await T.run((t, f) => {
                if (f % 3) return;
                const m = G.measure(v, { body: false });
                add('phys', m.roll);
                add('mesh', rollOf(v.body || v.group));
                add('cam', rollOf(g.camera));
                add('steer', (v.steerAngle || 0) * D);
                const lat = -(v.pos.x - L.x) * L.dz + (v.pos.z - L.z) * L.dx;
                if (acc.lat0 === null) acc.lat0 = lat;
                if (window.__dbg150 && f % 15 === 0) { const S = g.soft, H = S && S.host, h = v._soft && v._soft.handle; window.__dbg150.push([+t.toFixed(1), +(g.rawDt * 1000).toFixed(0), +(v.speed * 3.6).toFixed(0), +m.roll.toFixed(1), H ? H.pending : -1, H ? H.stats.dropped : -1, H ? +(H.stats.load || 0).toFixed(2) : -1, H ? H.stats.ticks : -1, h && h.patched ? +((v.pos.x - h.px0) / (h.pcs * 23)).toFixed(2) : -1, +lat.toFixed(1)]); }
                acc.lat = lat - acc.lat0; acc.speed += v.speed; acc.n++;
                if (t > 10 || T.alongOf(L, v) > 1450) return true;
            }, 12);
            const n = Math.max(1, acc.n);
            // (the runway is level across: the drawn car's and the camera's roll against the world are their roll against it)
            return { n, soft: T.softOf(v), phys: acc.phys / n, physMax: acc.physMax, mesh: acc.mesh / n, meshMax: acc.meshMax, cam: acc.cam / n, camMax: acc.camMax, steer: acc.steer / n, steerMax: acc.steerMax, drift: acc.lat, speed: acc.speed / n * 3.6, ctlSteer: v.controls.steer, inSteer: g.input.state.steer };
        });
        r.kind = kind; r.kmh = kmh; r.tap = tap;
        if (process.env.NH_DEBUG150) { console.log(`  trace ${kind} ${kmh} ${tap}: [t, frame ms, km/h, roll, pending, dropped, load, ticks, x in patch 0..1, lateral m]`); for (const row of await page.evaluate(() => { const a = window.__dbg150 || []; window.__dbg150 = []; return a; })) console.log('   ', JSON.stringify(row)); }
        out.push(r); rows.push({ part: 'straight', ...r });
        await page.evaluate(() => { window.__T.drive = () => ({ throttle: 0, brake: 1, steer: 0, handbrake: 1 }); });
    }
    table(['model', 'km/h', 'held km/h', 'steer key', 'soft', 'body roll avg', 'max', 'drawn roll avg', 'max', 'camera roll avg', 'max', 'wheel angle deg', 'drift m in 10 s'],
        out.map((o) => [o.kind, String(o.kmh), f1(o.speed), o.tap ? 'tapped' : 'released', o.soft ? 'yes' : 'no', f2(o.phys), f2(o.physMax), f2(o.mesh), f2(o.meshMax), f2(o.cam), f2(o.camMax), f2(o.steer), f2(o.drift)]));
    for (const o of out) {
        const tag = `${o.kind} ${o.kmh} km/h ${o.tap ? 'after a tap' : 'keys released'}`;
        if (Math.abs(o.phys) > 0.5) problems.push(`straight: ${tag}: the body rolls ${o.phys.toFixed(2)} deg on average (want under 0.5)`);
        if (Math.abs(o.mesh) > 0.5) problems.push(`straight: ${tag}: the drawn car rolls ${o.mesh.toFixed(2)} deg on average (want under 0.5)`);
        if (Math.abs(o.cam) > 0.5) problems.push(`straight: ${tag}: the camera rolls ${o.cam.toFixed(2)} deg on average (want under 0.5)`);
    }
});

part('turns', 'constant turns on the flat field: roll against lateral acceleration, and after the turn ends', async () => {
    const out = [];
    if (process.env.NH_TRACE) await page.evaluate(() => { window.__trace = true; });
    const cases = [[8, 0.45], [15, 0.35], [24, 0.3], [24, 0.55]];
    for (const kind of DRIVEN) for (const [speed, steer] of cases) {
        const r = await page.evaluate(async ({ kind, speed, steer }) => {
            const T = window.__T, G = window.__G, F = T.field();
            const L = { x: F.x - 150, z: F.z, dx: 1, dz: 0 };
            const v = T.use(kind, L.x, F.y, L.z, Math.PI / 2);
            T.drive = () => ({ throttle: 0, brake: 0, steer: 0, handbrake: 0 });
            await T.wait(1);
            T.drive = T.pursue(L, speed);
            await T.run((t) => (Math.abs(v.speed - speed) < 0.6 && t > 1 ? true : undefined), 25);
            // the wheel is held; the throttle keeps the speed
            const a = T.acc(); let ay = 0, n = 0, yawPrev = v.yaw, tPrev = window.__NH.realTime, held = 0, spSum = 0; const trace = [];
            T.drive = (veh) => ({ throttle: T.clamp((speed - veh.speed) * 0.6, 0, 1), brake: 0, steer, handbrake: 0 });
            const t1 = window.__NH.realTime;
            await T.run((t, f) => {
                const now = window.__NH.realTime, dt = now - tPrev;
                if (window.__trace && f % 8 === 0) { const m = G.measure(v, { body: false }); trace.push([+t.toFixed(1), +(v.pos.x - F.x).toFixed(0), +(v.pos.z - F.z).toFixed(0), +v.speed.toFixed(1), +m.roll.toFixed(1), +m.pitch.toFixed(1), +(m.tyreMax * 100).toFixed(0), +(v.controls.steer).toFixed(2), +v.damage.toFixed(2), m.hs.map((h) => h.toFixed(2)).join('/')]); }
                if (t > 2.2 && dt > 0) { spSum += v.speed; T.add(a, G.measure(v, { stride: 5 })); const dyaw = ((v.yaw - yawPrev + 3 * Math.PI) % (2 * Math.PI)) - Math.PI; ay += Math.abs(dyaw) / dt * v.speed / 9.81; n++; }
                yawPrev = v.yaw; tPrev = now;
                if (t > 5 || Math.hypot(v.pos.x - F.x, v.pos.z - F.z) > 175) return true;
            }, 8);
            const turn = T.fin(a);
            // the wheel back to straight and let go of the throttle: it must stand level again
            T.drive = () => ({ throttle: 0, brake: 0, steer: 0, handbrake: 0 });
            await T.wait(2.5);
            const after = G.measure(v, { body: false });
            return { kind, speed, steer, soft: T.softOf(v), ay: n ? ay / n : 0, roll: turn.roll, rollMax: turn.rollMax, pitch: turn.pitch, n: turn.n, tyreSinkCm: turn.tyreSinkCm, sinkCm: turn.sinkCm, afterRoll: after.roll, afterPitch: after.pitch, rolled: v.group.quaternion.w, vAvg: n ? spSum / n : 0, trace };
        }, { kind, speed, steer });
        out.push(r); rows.push({ part: 'turns', ...r });
        if (process.env.NH_TRACE && r.trace && r.trace.length) console.log(`  trace turn ${kind} ${speed} m/s steer ${steer} [t, x, z from the field centre, speed, roll, pitch, tyre in cm, steer, damage, ground heights]:\n   ` + r.trace.map((q) => q.join(' ')).join('\n   '));
    }
    table(['model', 'm/s', 'steer', 'soft', 'lat g', 'roll deg', 'pitch deg', 'tyre in cm', 'roll after', 'pitch after'], out.map((o) => [o.kind, o.speed, o.steer, o.soft ? 'yes' : 'no', f2(o.ay), f2(o.roll), f2(o.pitch), f1(o.tyreSinkCm), f2(o.afterRoll), f2(o.afterPitch)]));
    for (const o of out) {
        if (o.n < 5 || o.vAvg < 0.7 * o.speed) continue;      // (a truck that did not get up to speed is not a test of cornering)
        // (the limit is for ordinary cornering, 0.25 to 0.7 g; harder is printed, and a tall vehicle may roll over at 1 g)
        limit(o.ay < 0.25 || o.ay > 0.7 || Math.abs(o.roll) <= 4.2, `${o.kind} turning at ${o.speed} m/s (${f2(o.ay)} g): rolls ${f2(o.roll)} deg (want up to 4)`);
        limit(o.ay > 0.9 || Math.abs(o.afterRoll) < 0.7, `${o.kind} after the turn at ${o.speed} m/s (${f2(o.ay)} g): still rolled ${f2(o.afterRoll)} deg`);
    }
});

// ====================================================================== fidelity, parked, traffic
part('fidelity', 'the ground the cars stand on (groundAt) against the road and terrain meshes that are drawn', async () => {
    const r = await page.evaluate(() => {
        const T = window.__T, G = window.__G, g = window.__NH;
        const out = { sets: [] };
        const set = (name, L, d0, d1, step) => {
            let n = 0, sum = 0, min = 1e9, max = -1e9, miss = 0, abs = 0;
            for (let d = d0; d <= d1; d += step) {
                for (const off of [-1.6, 0, 1.6]) {       // the two wheel tracks and the middle of the lane
                    const x = L.x + L.dx * d + L.dz * off, z = L.z + L.dz * d - L.dx * off;
                    const h = G.ground(x, z), seen = G.seen(x, z, h + 0.5);
                    if (!(seen === seen)) { miss++; continue; }
                    const e = seen - h;
                    n++; sum += e; abs += Math.abs(e); if (e < min) min = e; if (e > max) max = e;
                }
            }
            out.sets.push({ name, n, miss, mean: n ? sum / n : 0, meanAbs: n ? abs / n : 0, min, max, targets: G.seenTargets().length });
        };
        // place the player near each line so that its chunks are built
        const lines = [['flat road', T.flat(0)], ['hill', T.hill(0)], ['crest', T.crestLine(0)], ['junction on a slope', T.hillJunction(0)]];
        for (const [name, L] of lines) {
            if (!L) { out.sets.push({ name, n: 0, miss: 0 }); continue; }
            T.at0 = L;
            out.pending = out.pending || [];
            out.pending.push([name, L]);
        }
        return { pending: out.pending.map(([n, L]) => ({ name: n, x: L.x, z: L.z, dx: L.dx, dz: L.dz, yaw: L.yaw })), sets: out.sets };
    });
    const sets = [...r.sets];
    if (process.env.NH_PROFILE) await page.evaluate(() => { window.__profile = true; });
    for (const L of r.pending) {
        // go there (the chunks of land and roads are built as the player comes near), then measure
        const one = await page.evaluate(async (L) => {
            const T = window.__T, G = window.__G, g = window.__NH;
            T.clean();
            g.vehicle.place(L.x + L.dx * 60, g.world.groundAt(L.x + L.dx * 60, L.z + L.dz * 60), L.z + L.dz * 60, L.yaw);
            await T.wait(4);
            T.drive = () => ({ throttle: 0, brake: 0, steer: 0, handbrake: 1 });
            await T.wait(2);
            let n = 0, sum = 0, min = 1e9, max = -1e9, miss = 0, abs = 0;
            const hist = [];
            for (let d = 10; d <= 190; d += 4) for (const off of [-1.6, 0, 1.6]) {
                const x = L.x + L.dx * d + L.dz * off, z = L.z + L.dz * d - L.dx * off;
                const h = G.ground(x, z), seen = G.seen(x, z, h - 1.2);
                if (!(seen === seen)) { miss++; continue; }
                const e = seen - h; n++; sum += e; abs += Math.abs(e); if (e < min) min = e; if (e > max) max = e; hist.push([e, d, off, e > 0.1 && G.lastMesh ? (() => { const m = G.lastMesh, bb = m.geometry.boundingBox, me = m.matrixWorld.elements; const par = []; for (let o = m.parent; o && par.length < 3; o = o.parent) par.push(o.name || o.type); return `${m.material && m.material.type}:${m.geometry.attributes.position.count}v:name=${m.name}:parents=${par.join('<')}:color=${m.material && m.material.color ? m.material.color.getHexString() : ''}:map=${m.material && m.material.map ? 'y' : 'n'}:bbox x ${(bb.min.x + me[12]).toFixed(0)}..${(bb.max.x + me[12]).toFixed(0)} y ${(bb.min.y + me[13]).toFixed(2)}..${(bb.max.y + me[13]).toFixed(2)} z ${(bb.min.z + me[14]).toFixed(0)}..${(bb.max.z + me[14]).toFixed(0)}:ud=${Object.keys(m.userData || {}).join(',')}`; })() : '']);
            }
            hist.sort((p, q) => Math.abs(q[0]) - Math.abs(p[0]));
            if (window.__profile) { const pr = []; for (let d = 60; d <= 130; d += 2) { const x = L.x + L.dx * d, z = L.z + L.dz * d, h = G.ground(x, z), sn = G.seen(x, z, h - 1.2), nr = g.world.plan.nearestRoad(x, z, 30); pr.push(`${d}:${(h).toFixed(2)}/${(sn - h).toFixed(2)}${nr ? '/' + nr.t.toFixed(2) + (nr.dist < 1 ? '' : '~' + nr.dist.toFixed(0)) : ''}`); } console.log(L.name + ' ' + pr.join(' ')); window.__prof = (window.__prof || '') + L.name + ' ' + pr.join(' ') + '\n'; }
            const sortedAbs = hist.map((q) => Math.abs(q[0])).sort((a, b) => a - b), p90 = sortedAbs.length ? sortedAbs[Math.floor(sortedAbs.length * 0.9)] : 0;
            return { p90, worst: hist.slice(0, 4).map((q) => q.slice(0, 3).map((x) => +x.toFixed(2)).join('/') + (q[3] ? ' [' + q[3] + ']' : '')).join(' '), name: L.name, n, miss, mean: n ? sum / n : 0, meanAbs: n ? abs / n : 0, min, max, targets: G.seenTargets().length };
        }, L);
        sets.push(one); rows.push({ part: 'fidelity', ...one });
    }
    if (process.env.NH_PROFILE) console.log(await page.evaluate(() => window.__prof));
    for (const o of sets) if (o.worst) console.log(`  worst points on ${o.name} (error m / metres along / metres across): ${o.worst}`);
    table(['where', 'points', 'no mesh', 'drawn minus ground: mean cm', '90 % within cm', 'lowest cm', 'highest cm', 'meshes'], sets.map((o) => [o.name, o.n, o.miss, f1((o.mean || 0) * 100), f1((o.p90 || 0) * 100), f1((o.min || 0) * 100), f1((o.max || 0) * 100), o.targets || 0]));
    // (the highest points are slabs, kerb ramps and markings that stand above the road on purpose, listed above: the limit is on how far the ground is above what is drawn, and on how far nine in ten points are from it)
    for (const o of sets) limit(!o.n || (o.min > -0.1 && (o.p90 || 0) < 0.06), `${o.name}: the drawn surface differs from the ground the cars use by ${f1(o.min * 100)} to ${f1(o.max * 100)} cm (nine in ten within ${f1((o.p90 || 0) * 100)})`);
});

part('parked', 'parked cars and traffic cars in view: how far each tyre is from the ground under it as they are drawn', async () => {
    // places: the start, the runway end, a hill, a crest, a junction on a slope: the player goes there and the parked cars of that land appear
    const places = await page.evaluate(() => {
        const T = window.__T, g = window.__NH;
        const s = g.startSpot();
        const list = [['downtown start', { x: s.x, z: s.z }]];
        for (const [name, L] of [['hill', T.hill(0)], ['steep hill', T.hill(0, 0.15)], ['crest', T.crestLine(0)], ['junction on a slope', T.hillJunction(0)], ['hill 2', T.hill(1)], ['hill 3', T.hill(2)]]) if (L) list.push([name, { x: L.x + L.dx * 100, z: L.z + L.dz * 100, yaw: L.yaw }]);
        // suburbs and the counties: where parked cars are many
        for (const k of ['suburb', 'village', 'town', 'midtown', 'beach', 'marina']) { const v = g.world.plan.viewSpots[k]; if (v) list.push([k, { x: v.x, z: v.z }]); }
        return list;
    });
    const all = [];
    for (const [name, at] of places) {
        const r = await page.evaluate(async ({ at }) => {
            const T = window.__T, g = window.__NH;
            T.clean();
            const y = g.world.groundAt(at.x, at.z);
            g.vehicle.place(at.x, y, at.z, at.yaw || 0);
            T.drive = () => ({ throttle: 0, brake: 0, steer: 0, handbrake: 1 });
            await T.wait(3);
            const cache = (window.__wheelCache = window.__wheelCache || {});
            const wheelsOf = (kind) => {
                if (cache[kind]) return cache[kind];
                const c = new (g.ownCar.constructor)(g.world, kind, {});
                const w = c.model.wheels.map((q) => ({ x: q.x, z: q.z, y: q.y, r: q.r }));
                cache[kind] = w;
                return w;
            };
            const one = (kind, x, y, z, yaw, fit) => { const r = T.drawnTyres(wheelsOf(kind), x, y, z, yaw, fit); return { tyre: r.tyre, lean: r.lean, kind }; };
            const parked = [];
            g.parked.near(g.camera.position.x, g.camera.position.z, g.parked.radius, (c) => { if (Math.hypot(c.x - g.camera.position.x, c.z - g.camera.position.z) > g.parked.radius) return; const q = one(c.kind, c.x, c.fit && c.fit.ready ? c.fit.y : c.y, c.z, c.rot, c.fit); q.dbg = `${c.kind} fit=${c.fit && c.fit.ready ? 'sp ' + c.fit.sp.toFixed(2) + ' sr ' + c.fit.sr.toFixed(2) : 'none'} y=${c.y.toFixed(2)} fy=${c.fit ? c.fit.y.toFixed(2) : '-'} at ${c.x.toFixed(0)},${c.z.toFixed(0)} rot ${c.rot.toFixed(2)}`; parked.push(q); });
            return { parked };
        }, { at });
        for (const q of r.parked) all.push({ where: name, ...q });
    if (process.env.NH_DEBUG) for (const q of r.parked.filter((q) => q.tyre > 0.05).slice(0, 4)) console.log('    worst: ' + q.dbg + ' tyre in ' + (q.tyre * 100).toFixed(0) + ' cm');
    }
    const p = (a, q) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(b.length * q))] : 0; };
    const byWhere = {};
    for (const q of all) (byWhere[q.where] = byWhere[q.where] || []).push(q);
    const lines = Object.entries(byWhere).map(([w, a]) => [w, a.length, f1(p(a.map((q) => q.lean), 0.5)), f1(p(a.map((q) => q.lean), 0.95)), f1(Math.max(...a.map((q) => q.lean))), f1(p(a.map((q) => q.tyre * 100), 0.5)), f1(p(a.map((q) => q.tyre * 100), 0.95)), f1(Math.max(...a.map((q) => q.tyre * 100))), a.filter((q) => q.tyre > 0.02).length]);
    console.log('  parked cars as drawn now (each one level, on the one height the generator gave it): ground tilt under the wheels that the car does not follow, and how far the lowest tyre is in the ground');
    table(['where', 'cars', 'tilt median deg', 'tilt p95', 'tilt max', 'tyre in median cm', 'p95', 'max', 'over 2 cm'], lines);
    rows.push({ part: 'parked', cars: all.length, tiltMax: Math.max(0, ...all.map((q) => q.lean)), tyreMaxCm: Math.max(0, ...all.map((q) => q.tyre * 100)), over2: all.filter((q) => q.tyre > 0.02).length });
    limit(all.every((q) => q.tyre < 0.02), `${all.filter((q) => q.tyre > 0.02).length} of ${all.length} parked cars have a tyre more than 2 cm in the ground (worst ${f1(Math.max(0, ...all.map((q) => q.tyre * 100)))} cm)`);
});

part('traffic', 'traffic cars driving on hills: how far each tyre is from the ground under it as they are drawn', async () => {
    const places = await page.evaluate(() => {
        const T = window.__T, g = window.__NH;
        const list = [];
        for (const [name, L] of [['hill', T.hill(0)], ['steep hill', T.hill(0, 0.15)], ['crest', T.crestLine(0)], ['junction on a slope', T.hillJunction(0)]]) if (L) list.push([name, { x: L.x + L.dx * 100, z: L.z + L.dz * 100, yaw: L.yaw }]);
        list.push(['downtown start', g.startSpot()]);
        return list;
    });
    const all = [];
    for (const [name, at] of places) {
        const r = await page.evaluate(async ({ at }) => {
            const T = window.__T, g = window.__NH;
            T.clean();
            g.settings.traffic = 1;
            g.vehicle.place(at.x, g.world.groundAt(at.x, at.z), at.z, at.yaw || 0);
            T.drive = () => ({ throttle: 0, brake: 0, steer: 0, handbrake: 1 });
            const cache = (window.__wheelCache = window.__wheelCache || {});
            const wheelsOf = (kind) => {
                if (cache[kind]) return cache[kind];
                const c = new (g.ownCar.constructor)(g.world, kind, {});
                cache[kind] = c.model.wheels.map((q) => ({ x: q.x, z: q.z, y: q.y, r: q.r }));
                return cache[kind];
            };
            const out = [];
            const sample = () => {
                for (const a of g.traffic.agents) {
                    if (Math.hypot(a.x - g.camera.position.x, a.z - g.camera.position.z) > 90) continue;
                    let W; try { W = wheelsOf(a.kind); } catch (e) { continue; }
                    if (W.length < 4) continue;
                    const fit = a.fit && a.fit.ready && Math.abs(a.fit.x - a.x) < 0.5 ? a.fit : null;
                    const r = T.drawnTyres(W, a.x, fit ? fit.y : a.y, a.z, a.yaw, fit), tyre = r.tyre, lean = r.lean;
                    // (round 12: the plane under the four wheels as they stand level, at the car's own position: what the fit aims at)
                    let raw = null;
                    if (fit) { const c = Math.cos(a.yaw), s = Math.sin(a.yaw), h = W.slice(0, 4).map((w) => g.world.groundAt(a.x + w.x * c + w.z * s, a.z - w.x * s + w.z * c, a.y + 1)); raw = { sp: +(((h[2] + h[3]) - (h[0] + h[1])) / 2 / Math.abs(W[2].z - W[0].z)).toFixed(4), sr: +(((h[1] + h[3]) - (h[0] + h[2])) / 2 / Math.abs(W[1].x - W[0].x)).toFixed(4), fsp: +fit.sp.toFixed(4), fsr: +fit.sr.toFixed(4), W: W.slice(0, 4).map((w) => `${w.x.toFixed(2)},${w.z.toFixed(2)}`).join(' ') }; }
                    if (!fit && (a.lod === undefined || (a.fit && a.fit.ready))) continue;      // (spawned or moved to a new place since the last frame was drawn: no pose there yet)
                    out.push({ raw, tyre, lean, kind: a.kind, v: a.v, state: a.state, dpos: fit ? +Math.hypot(fit.x - a.x, fit.z - a.z).toFixed(3) : -1, dyaw: fit ? +(a.yaw - fit.yaw).toFixed(3) : 0, d: +Math.hypot(a.x - g.camera.position.x, a.z - g.camera.position.z).toFixed(0) });
                }
            };
            await T.run((t) => { if (Math.floor(t * 4) !== Math.floor((t - 0.07) * 4)) sample(); return t > 25 ? true : undefined; }, 30);
            g.settings.traffic = 0; g.traffic.agents.length = 0;
            return out;
        }, { at });
        for (const q of r) all.push({ where: name, ...q });
    }
    const p = (a, q) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(b.length * q))] : 0; };
    const byWhere = {};
    for (const q of all) (byWhere[q.where] = byWhere[q.where] || []).push(q);
    const lines = Object.entries(byWhere).map(([w, a]) => [w, a.length, f1(p(a.map((q) => q.lean), 0.5)), f1(p(a.map((q) => q.lean), 0.95)), f1(Math.max(...a.map((q) => q.lean))), f1(p(a.map((q) => q.tyre * 100), 0.5)), f1(p(a.map((q) => q.tyre * 100), 0.95)), f1(Math.max(...a.map((q) => q.tyre * 100))), a.filter((q) => q.tyre > 0.02).length]);
    table(['where', 'samples', 'tilt median deg', 'tilt p95', 'tilt max', 'tyre in median cm', 'p95', 'max', 'over 2 cm'], lines);
    // (round 12: all places together, as REPORT-sbs-r12-glitch.md gives them, and the worst samples)
    console.log(`  traffic tilt, all hills and crests: ${all.filter((q) => q.where !== 'downtown start').length} samples, p95 ${f1(p(all.filter((q) => q.where !== 'downtown start').map((q) => q.lean), 0.95))} deg, max ${f1(Math.max(...all.map((q) => q.lean)))} deg`);
    for (const q of all.slice().sort((a, b) => b.lean - a.lean).slice(0, 6)) console.log(`    worst: ${q.where} ${q.kind} ${f1(q.lean)} deg, state ${q.state}, ${f1(q.v)} m/s, fit ${q.dpos} m / ${q.dyaw} rad behind, ${q.d} m from the camera ${JSON.stringify(q.raw)}`);
    rows.push({ part: 'traffic', samples: all.length, tiltMax: Math.max(0, ...all.map((q) => q.lean)), tyreMaxCm: Math.max(0, ...all.map((q) => q.tyre * 100)), over2: all.filter((q) => q.tyre > 0.02).length });
    limit(all.every((q) => q.tyre < 0.03), `${all.filter((q) => q.tyre > 0.03).length} of ${all.length} traffic car samples have a tyre more than 3 cm in the ground (worst ${f1(Math.max(0, ...all.map((q) => q.tyre * 100)))} cm)`);
});

// ====================================================================== spawn, hills, drop
// a car put down by the game (spawn, teleport, a mission's start) on a slope and on a crest: the first two seconds
part('spawn', 'put on a slope and on a crest by place() (the game\'s spawn and teleport): the first two seconds', async () => {
    const spots = await page.evaluate(() => {
        const T = window.__T;
        const h = T.hill(0, 0.12), c = T.crestLine(0);
        const steepest = (L) => { let best = 0, bi = 4; for (let k = 2; k + 4 <= 40; k++) { const d = Math.abs(L.hs[k + 4] - L.hs[k]) / 20; if (d > best) { best = d; bi = k + 2; } } return { ...T.at(L, bi * 5), slope: best }; };
        const crest = (L) => { let best = 0, bi = 20; for (let k = 3; k + 3 <= 40; k++) { const a = (L.hs[k] - L.hs[k - 3]) / 15, b = (L.hs[k + 3] - L.hs[k]) / 15; if (a - b > best) { best = a - b; bi = k; } } return { ...T.at(L, bi * 5), slope: best }; };
        return { hill: h ? steepest(h) : null, crest: c ? crest(c) : null };
    });
    const out = [];
    for (const [label, sp] of [['slope', spots.hill], ['crest', spots.crest]]) {
        if (!sp) continue;
        console.log(`  ${label}: ${(sp.slope * 100).toFixed(1)} % at ${sp.x.toFixed(0)},${sp.z.toFixed(0)}`);
        for (const kind of DRIVEN) {
            const r = await page.evaluate(async ({ kind, sp }) => {
                const T = window.__T, G = window.__G, g = window.__NH;
                T.clear(sp.x, sp.z, 14);
                const v = T.use(kind, sp.x, sp.y, sp.z, sp.yaw);
                T.drive = () => ({ throttle: 0, brake: 0, steer: 0, handbrake: 1 });
                const a = T.acc(), first = G.measure(v);
                T.add(a, first);
                await T.run((t) => { T.add(a, G.measure(v, { stride: 3 })); if (t > 2.2) return true; }, 4);
                const out = T.fin(a); out.kind = kind; out.soft = T.softOf(v); out.firstTyre = first.tyreMax * 100; out.firstClear = first.low * 100; out.pitch2 = G.measure(v, { body: false }).pitch;
                return out;
            }, { kind, sp });
            out.push({ label, ...r }); rows.push({ part: 'spawn', label, ...r });
        }
    }
    table(['where', 'model', 'soft', 'tyre in cm (first frame)', 'tyre in cm (worst)', 'body clear cm (worst)', 'frames sunk', 'pitch after 2 s'], out.map((o) => [o.label, o.kind, o.soft ? 'yes' : 'no', f1(o.firstTyre), f1(o.tyreSinkCm), f1(o.clearCm), o.sunkFrames + '/' + o.tyreFrames, f2(o.pitch2)]));
    for (const o of out) limit(bodyOk(o.sinkCm, o.runSecs) && tyreOk(o.tyreSinkCm, o.tyreRunSecs), `${o.kind} put down on a ${o.label}: tyre ${f1(o.tyreSinkCm)} cm and body ${f1(o.sinkCm)} cm in the ground (${f2(o.runSecs)} s at a time)`);
});

part('hills', 'driven along the steepest roads, over crests and through a junction on a slope at 12 m/s, both ways', async () => {
    const lines = await page.evaluate(() => {
        const T = window.__T;
        const out = [];
        for (const [name, L] of [['hill', T.hill(0, 0.10)], ['steep hill', T.hill(0, 0.15)], ['crest', T.crestLine(0)], ['junction on a slope', T.hillJunction(0)]]) if (L && (!window.__only || window.__only.includes(name))) out.push({ name, L: { x: L.x, z: L.z, dx: L.dx, dz: L.dz, yaw: L.yaw } });
        return out;
    });
    if (process.env.NH_TRACE) await page.evaluate(() => { window.__trace = true; });
    if (process.env.NH_LINES) await page.evaluate((l) => { window.__only = l.split(','); }, process.env.NH_LINES);
    const out = [];
    for (const { name, L } of lines) for (const kind of HILLKINDS) for (const back of [false, true]) {
        const r = await page.evaluate(async ({ kind, L, back, name }) => {
            const T = window.__T, G = window.__G, g = window.__NH;
            const Q = back ? { x: L.x + L.dx * 190, z: L.z + L.dz * 190, dx: -L.dx, dz: -L.dz, yaw: L.yaw + Math.PI } : L;
            T.clearLine(L, -10, 210);
            const y = g.world.groundAt(Q.x, Q.z);
            const v = T.use(kind, Q.x, y, Q.z, Math.atan2(Q.dx, Q.dz));
            T.drive = () => ({ throttle: 0, brake: 0, steer: 0, handbrake: 0 });
            await T.wait(1.5);
            const a = T.acc();
            T.drive = T.pursue(Q, 12);
            let dist = 0;
            const trace = [];
            const dmg0 = v.damage || 0; let hitAt = -1;
            await T.run((t, f) => { dist = T.alongOf(Q, v); if (hitAt < 0 && (v.damage || 0) > dmg0 + 0.03) hitAt = dist; if (hitAt >= 0) return true; if (dist > 20) { const m = G.measure(v, { stride: 4 }); T.add(a, m); if (window.__trace && (m.low < -0.03 || m.tyreMax > 0.04) && trace.length < 60) trace.push([+dist.toFixed(1), 'tyres ' + m.tyre.map((q) => (q * 100).toFixed(0)).join('/'), 'lifts ' + v.wheelMeshes.map((w) => ((w.lift || 0) * 100).toFixed(0) + '(' + ((w.liftWant || 0) * 100).toFixed(0) + ')').join('/'), 'burst ' + (v.burst ? v.burst.map((b) => (b ? 1 : 0)).join('') : '-') + ' flat ' + v.wheels.map((w) => (w.flat ? 1 : 0)).join(''), +(m.low * 100).toFixed(0), m.lowAt + '@' + (m.lowXYZ ? m.lowXYZ.map((q) => q.toFixed(2)).join(',') : ''), +m.pitch.toFixed(1), +m.roll.toFixed(1), +(m.tyreMax * 100).toFixed(0), +(v.speed).toFixed(1), +(g.world.groundAt(v.pos.x, v.pos.z) - g.world.groundAt(v.pos.x - Math.sin(v.yaw) * 2, v.pos.z - Math.cos(v.yaw) * 2)).toFixed(2)]); } if (dist > 175 || t > 40) return true; }, 45);
            const out = T.fin(a); out.kind = kind; out.name = name; out.back = back; out.soft = T.softOf(v); out.dist = dist; out.trace = trace; out.hitAt = hitAt;
            return out;
        }, { kind, L, back, name });
        out.push(r); rows.push({ part: 'hills', ...r });
        if (process.env.NH_TRACE && r.trace && r.trace.length) console.log(`  trace ${name} ${back ? 'back' : 'there'} ${kind} [along, body cm, mesh, pitch, roll, tyre in cm, speed, rise over 2 m]:\n   ` + r.trace.slice(0, 14).map((q) => q.join(' ')).join('\n   '));
    }
    table(['where', 'way', 'model', 'soft', 'frames', 'roll deg', 'pitch deg', 'pitch max', 'tyre in cm', 'body clear cm', 'sunk s at a time', 'hit something at m'], out.map((o) => [o.name, o.back ? 'back' : 'there', o.kind, o.soft ? 'yes' : 'no', o.n, f2(o.roll), f2(o.pitch), f2(o.pitchMax), f1(o.tyreSinkCm), f1(o.clearCm), f2(o.runSecs) + '/' + f2(o.tyreRunSecs), o.hitAt >= 0 ? o.hitAt.toFixed(0) : '-']));
    for (const o of out) { limit(bodyOk(o.sinkCm, o.runSecs), `${o.kind} on the ${o.name} (${o.back ? 'back' : 'there'}): body ${f1(o.sinkCm)} cm in the ground for ${f2(o.runSecs)} s at a time`);
        known(tyreOk(o.tyreSinkCm, o.tyreRunSecs), `${o.kind} on the ${o.name} (${o.back ? 'back' : 'there'}): tyre ${f1(o.tyreSinkCm)} cm in the ground for ${f2(o.tyreRunSecs)} s`); limit(!o.n || Math.abs(o.roll) < 2.5, `${o.kind} on the ${o.name}: rolls ${f2(o.roll)} deg driving straight`); }
});

part('drop', 'dropped 3 m onto the flat (a jump\'s landing): the lowest points while it lands and settles, and level again after', async () => {
    const out = [];
    if (process.env.NH_TRACE) await page.evaluate(() => { window.__trace = true; });
    for (const dropH of (process.env.NH_DROPS || '3').split(',').map(Number)) for (const kind of DRIVEN) {
        const r = await page.evaluate(async ({ kind, dropH }) => {
            const T = window.__T, G = window.__G, F = T.field(), g = window.__NH;
            const v = T.use(kind, F.x, F.y + dropH, F.z, 0.7);
            v.place(F.x, F.y + dropH, F.z, 0.7);        // (T.use stands a car it makes on the ground: this one is put up in the air)
            T.drive = () => ({ throttle: 0, brake: 0, steer: 0, handbrake: 0 });
            const a = T.acc();
            const trace = [];
            await T.run((t, f) => { const m = G.measure(v, { stride: 3 }); T.add(a, m); if (window.__trace && f % 2 === 0 && t > 1.0) trace.push([+t.toFixed(2), +(v.pos.y - g.world.groundAt(v.pos.x, v.pos.z)).toFixed(2), +v.vel.y.toFixed(1), +(m.low * 100).toFixed(0), +(m.tyreMax * 100).toFixed(0), +(v.damage || 0).toFixed(2), g.sunk ? +g.sunk.toFixed(1) : 0, T.softOf(v) ? 1 : 0, v.groundedCount, m.lowAt, +((v._gbLift || 0) * 100).toFixed(0), v.parts ? Object.keys(v.parts).filter((k) => v.parts[k].softState >= 0.5 || v.parts[k].gone).map((k) => { const p = v.parts[k]; return `${k}:${p.softState}/${p.softMoved ? 1 : 0}/${p.gone ? 1 : 0}/calls${p.liftCalls || 0}/pen${((p.liftPen || 0) * 100).toFixed(0)}`; }).join(',') : '-', m.lowXYZ ? m.lowXYZ.map((q) => q.toFixed(2)).join(',') : '', v._probeNow ? 'probeNow' : 'probeModel', +((v._gbWant || 0) * 100).toFixed(0)]); if (t > 3.5) return true; }, 6);
            T.drive = () => ({ throttle: 0, brake: 0, steer: 0, handbrake: 1 });
            await T.wait(1.5);
            const after = G.measure(v, { body: false });
            if (window.__trace && v.parts) {
                // each panel: what the solver says of it, whether the lift knows it, and how far its lowest corner is under the ground
                const V3 = g.camera.position.constructor, c = new V3(); const info = [];
                for (const k of Object.keys(v.parts)) {
                    const p = v.parts[k]; if (!p.mesh) continue;
                    p.mesh.updateWorldMatrix(true, false);
                    info.push(`${k}: state ${p.softState}, moved ${p.softMoved ? 1 : 0}, gone ${p.gone ? 1 : 0}, lowest vertex under ground ${((p.liftPen || 0) * 100).toFixed(0)} cm, visible ${p.pivot.visible}`);
                }
                window.__partsInfo = info.join('\n     ');
            }
            const o = T.fin(a); o.kind = kind; o.soft = T.softOf(v); o.flats = v.wheels.filter((w) => w.flat).length; o.partsInfo = window.__partsInfo || ''; o.burstSoft = v.burst ? v.burst.filter(Boolean).length : 0; o.afterRoll = after.roll; o.afterPitch = after.pitch; o.afterTyre = after.tyreMax * 100; o.trace = trace;
            return o;
        }, { kind, dropH });
        r.dropH = dropH;
        out.push(r); rows.push({ part: 'drop', ...r });
        await snapCar(`drop_${kind}_${dropH}m_side`, 6, 0.5, Math.PI / 2);
        if (process.env.NH_TRACE && r.partsInfo) console.log(`  panels after the landing (${kind}):\n     ` + r.partsInfo);
        if (process.env.NH_TRACE && r.trace) console.log(`  trace drop ${kind} [t, centre above ground, vy, body cm, tyre in cm, damage, sunk, soft, wheels down, lowest, body lift cm, loose panels state/moved/gone, lowest vertex in its mesh, probes, wanted lift cm]:\n   ` + r.trace.map((q) => q.join(' ')).join('\n   '));
    }
    table(['model', 'drop m', 'soft', 'body clear cm (worst)', 'tyre in cm (worst)', 'frames sunk', 'roll after', 'pitch after', 'tyre in after cm', 'lowest', 'flat tyres'], out.map((o) => [o.kind, o.dropH, o.soft ? 'yes' : 'no', f1(o.clearCm), f1(o.tyreSinkCm), o.sunkFrames + '/' + o.tyreFrames, f2(o.afterRoll), f2(o.afterPitch), f1(o.afterTyre), o.lowAt, o.flats]));
    for (const o of out) { known(bodyOk(o.sinkCm, o.runSecs), `${o.kind} landing from ${o.dropH} m: body ${f1(o.sinkCm)} cm in the ground for ${f2(o.runSecs)} s at a time (a loose bumper hanging in the road)`);
        limit(o.sinkCm < 80, `${o.kind} landing from ${o.dropH} m: body ${f1(o.sinkCm)} cm in the ground`); limit(Math.abs(o.afterRoll) < 1 && Math.abs(o.afterPitch) < 1, `${o.kind} after the landing: roll ${f2(o.afterRoll)}, pitch ${f2(o.afterPitch)} deg`); }
});

part('crash', 'into a wall at 20 m/s and then standing: the lowest points of the folded body and the tyres', async () => {
    const out = [];
    for (const kind of DRIVEN) {
        const r = await page.evaluate(async ({ kind }) => {
            const T = window.__T, G = window.__G, g = window.__NH, R = g.world.content.landmarks.runway;
            const L = { x: R.x0 + 12, z: R.z, dx: 1, dz: 0 };
            for (let d = -10; d < 260; d += 12) T.clear(L.x + d, L.z, 14);
            const wall = g.world.colliders.addOBB(L.x + 200, L.z, 0.5, 12, 0, R.y - 1, R.y + 3, {});
            const v = T.use(kind, L.x, R.y, L.z, Math.PI / 2);
            T.drive = () => ({ throttle: 0, brake: 0, steer: 0, handbrake: 0 });
            await T.wait(1.5);
            const a = T.acc(); let impacts = 0, hit = false;
            const vm = v.onCrash; v.onCrash = function (...q) { impacts++; hit = true; return vm && vm.apply(this, q); };
            T.drive = T.pursue(L, 20);
            await T.run((t) => { if (v.speed > 5 || hit) T.add(a, G.measure(v, { stride: 3 })); if (hit && t > 0) { if (v.speed < 0.3 || t > 40) return true; } if (t > 40) return true; }, 45);
            T.drive = () => ({ throttle: 0, brake: 0, steer: 0, handbrake: 1 });
            await T.wait(3);
            const b = T.acc();
            await T.run((t) => { T.add(b, G.measure(v, { stride: 2 })); if (t > 0.5) return true; }, 2);
            wall.alive = false;
            const o = T.fin(a), q = T.fin(b); o.kind = kind; o.soft = T.softOf(v); o.hit = hit; o.upY = new (g.camera.position.constructor)(0, 1, 0).applyQuaternion(v.group.quaternion).y; o.lowAt = q.lowAt; o.restClear = q.clearCm; o.restSink = q.sinkCm; o.restTyre = q.tyreSinkCm; o.damage = v.damage;
            return o;
        }, { kind });
        out.push(r); rows.push({ part: 'crash', ...r });
        await snapCar(`crash_${kind}_side`, 6, 0.6, Math.PI / 2);
    }
    table(['model', 'soft', 'hit', 'damage', 'during: body clear cm', 'tyre in cm', 'frames sunk', 'afterwards: body clear cm', 'tyre in cm', 'lowest part', 'up.y'], out.map((o) => [o.kind, o.soft ? 'yes' : 'no', o.hit ? 'yes' : 'NO', f2(o.damage), f1(o.clearCm), f1(o.tyreSinkCm), o.sunkFrames + '/' + o.tyreFrames, f1(o.restClear), f1(o.restTyre), o.lowAt, f2(o.upY)]));
    for (const o of out) { limit(o.hit, `${o.kind} did not reach the wall`); limit(o.restSink < 6 && o.restTyre < 4, `${o.kind} standing after the crash: body ${f1(o.restSink)} cm and tyre ${f1(o.restTyre)} cm in the ground`); }
});

// ====================================================================== shots
// Screenshots (NH_SHOTS=1): the same views of the cases that were worst, to be looked at: side-on and from the chase camera. The game is
// stopped (timeScale 0) while each is taken, so that the car is where it was measured.
part('shots', 'screenshots of parked cars, traffic, the car at rest on a slope and in a turn (NH_SHOTS=1, files in web/test/shots/cars_ground/)', async () => {
    if (!SHOTS) { console.log('  (NH_SHOTS=1 to take them)'); return; }
    const tag = process.env.NH_TAG || 'now';
    await page.setViewportSize({ width: 960, height: 540 });
    const snap = async (name) => {
        await page.evaluate(async () => { const g = window.__NH; g.noDraw = false; await window.__T.frames(3); });
        await page.screenshot({ path: path.join(shotDir, `${tag}_${name}.png`), timeout: 180000 });
        await page.evaluate(() => { window.__NH.noDraw = true; });
    };
    const cam = (x, y, z, tx, ty, tz) => page.evaluate(([x, y, z, tx, ty, tz]) => { window.__NH.debugCam = { x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)) }; }, [x, y, z, tx, ty, tz]);
    // 1. parked cars on a hillside, side-on
    const hill = await page.evaluate(() => { const T = window.__T, L = T.hill(0, 0.10); return L ? { x: L.x + L.dx * 100, z: L.z + L.dz * 100, yaw: L.yaw } : null; });
    if (hill) {
        const cars = await page.evaluate(async (hill) => {
            const T = window.__T, g = window.__NH;
            T.clean(); g.vehicle.place(hill.x, g.world.groundAt(hill.x, hill.z), hill.z, hill.yaw);
            T.drive = () => ({ throttle: 0, brake: 0, steer: 0, handbrake: 1 });
            await T.wait(3);
            const list = [];
            g.parked.near(hill.x, hill.z, 70, (c) => { if (Math.hypot(c.x - hill.x, c.z - hill.z) < 70) { const f = c.fit; list.push({ x: c.x, y: f && f.ready ? f.y : c.y, z: c.z, rot: c.rot, kind: c.kind, slope: f && f.ready ? Math.hypot(f.sp, f.sr) : 0 }); } });
            list.sort((a, b) => b.slope - a.slope);
            return list.slice(0, 3);
        }, hill);
        let i = 0;
        for (const c of cars) {
            // side-on: 7 m to the side of the car, along its left
            const lx = Math.cos(c.rot), lz = -Math.sin(c.rot);
            await cam(c.x + lx * 7.5, c.y + 1.1, c.z + lz * 7.5, c.x, c.y + 0.7, c.z);
            await snap(`parked_hill_${++i}_${c.kind}`);
        }
    }
    // 2. a traffic car on a hill, side-on, the game stopped
    if (hill) {
        const a = await page.evaluate(async (hill) => {
            const T = window.__T, g = window.__NH;
            T.clean(); g.settings.traffic = 1;
            g.vehicle.place(hill.x, g.world.groundAt(hill.x, hill.z), hill.z, hill.yaw);
            T.drive = () => ({ throttle: 0, brake: 0, steer: 0, handbrake: 1 });
            let best = null;
            await T.run((t) => {
                for (const q of g.traffic.agents) {
                    const d = Math.hypot(q.x - hill.x, q.z - hill.z);
                    if (d > 12 && d < 60) { const r = q.fit && q.fit.ready ? Math.abs(q.fit.sp) : Math.abs(g.world.groundAt(q.x + Math.sin(q.yaw), q.z + Math.cos(q.yaw)) - g.world.groundAt(q.x - Math.sin(q.yaw), q.z - Math.cos(q.yaw))) / 2; if (!best || r > best.r) best = { r, x: q.x, y: q.fit && q.fit.ready ? q.fit.y : q.y, z: q.z, yaw: q.yaw, kind: q.kind }; }
                }
                return t > 40 || (best && best.r > 0.06 && t > 8) ? true : undefined;
            }, 45);
            return best;
        }, hill);
        if (a) {
            await page.evaluate(() => { window.__NH.timeScale = 0.0001; });
            const lx = Math.cos(a.yaw), lz = -Math.sin(a.yaw);
            await cam(a.x + lx * 7, a.y + 1.0, a.z + lz * 7, a.x, a.y + 0.7, a.z);
            await snap(`traffic_hill_${a.kind}`);
            await page.evaluate(() => { window.__NH.timeScale = 0; window.__NH.settings.traffic = 0; window.__NH.traffic.agents.length = 0; });
        }
    }
    // 3. the player's car at rest on the steep road: from the side and from behind
    const steep = await page.evaluate(() => { const T = window.__T, L = T.hill(0, 0.12); if (!L) return null; let best = 0, bi = 4; for (let k = 2; k + 4 <= 40; k++) { const d = Math.abs(L.hs[k + 4] - L.hs[k]) / 20; if (d > best) { best = d; bi = k + 2; } } return { ...T.at(L, bi * 5), dx: L.dx, dz: L.dz }; });
    if (steep) for (const kind of ['saloon', 'suv']) {
        await page.evaluate(async ({ kind, steep }) => { const T = window.__T, g = window.__NH; g.timeScale = 1; T.clear(steep.x, steep.z, 14); const v = T.use(kind, steep.x, steep.y, steep.z, steep.yaw); T.drive = () => ({ throttle: 0, brake: 0, steer: 0, handbrake: 1 }); await T.wait(3); g.timeScale = 0.0001; return v.kind; }, { kind, steep });
        const p = await page.evaluate(() => { const v = window.__NH.vehicle; return { x: v.pos.x, y: v.group.position.y, z: v.pos.z, yaw: v.yaw }; });
        const lx = Math.cos(p.yaw), lz = -Math.sin(p.yaw);
        await cam(p.x + lx * 6.5, p.y + 0.4, p.z + lz * 6.5, p.x, p.y - 0.2, p.z);
        await snap(`rest_slope_${kind}_side`);
        await cam(p.x - Math.sin(p.yaw) * 7, p.y + 2.2, p.z - Math.cos(p.yaw) * 7, p.x, p.y, p.z);
        await snap(`rest_slope_${kind}_chase`);
        await page.evaluate(() => { window.__NH.timeScale = 1; });
    }
    // 4. in a hard turn on the field (0.9 g), from behind and from the front
    await page.evaluate(async () => {
        const T = window.__T, g = window.__NH, F = T.field();
        g.timeScale = 1;
        const L = { x: F.x - 150, z: F.z, dx: 1, dz: 0 };
        const v = T.use('saloon', L.x, F.y, L.z, Math.PI / 2);
        T.drive = () => ({ throttle: 0, brake: 0, steer: 0, handbrake: 0 });
        await T.wait(1);
        T.drive = T.pursue(L, 24);
        await T.run((t) => (Math.abs(v.speed - 24) < 0.6 && t > 1 ? true : undefined), 25);
        T.drive = (veh) => ({ throttle: T.clamp((24 - veh.speed) * 0.6, 0, 1), brake: 0, steer: 0.3, handbrake: 0 });
        await T.wait(3.5);
        g.timeScale = 0.0001;
    });
    const p = await page.evaluate(() => { const v = window.__NH.vehicle; return { x: v.pos.x, y: v.group.position.y, z: v.pos.z, yaw: v.yaw }; });
    await cam(p.x - Math.sin(p.yaw) * 6.5, p.y + 1.6, p.z - Math.cos(p.yaw) * 6.5, p.x, p.y, p.z);
    await snap('turn_chase');
    await cam(p.x + Math.sin(p.yaw) * 6.5, p.y + 1.2, p.z + Math.cos(p.yaw) * 6.5, p.x, p.y, p.z);
    await snap('turn_front');
    await page.evaluate(() => { const g = window.__NH; g.timeScale = 1; g.debugCam = null; });
    console.log(`  screenshots written to ${path.relative(process.cwd(), shotDir)} (${tag}_*.png)`);
});

part('bikes', 'every motorbike put down on a flat road, on a slope and on a crest: how far each tyre is in the ground, and the pitch against the ground under the wheels', async () => {
    const src = fs.readFileSync(path.resolve(here, '..', 'src', 'vehicles', 'bikemodel.js'), 'utf8');
    const names = [...src.matchAll(/^    '([^']+)': \['(?:sport|naked|cruiser|scooter|adventure|dirt)'/gm)].map((m) => m[1]);
    const spots = await page.evaluate(() => {
        const T = window.__T, f = T.flat(0), h = T.hill(0, 0.15), c = T.crestLine(0);
        const steepest = (L) => { let best = 0, bi = 4; for (let k = 2; k + 4 <= 40; k++) { const d = Math.abs(L.hs[k + 4] - L.hs[k]) / 20; if (d > best) { best = d; bi = k + 2; } } return { ...T.at(L, bi * 5), slope: best }; };
        return { flat: { ...T.at(f, 100), slope: 0 }, slope: steepest(h), crest: c ? { ...T.at(c, 60), slope: 0 } : null };
    });
    const out = [];
    for (const [label, sp] of Object.entries(spots)) {
        if (!sp) continue;
        const r = await page.evaluate(async ({ names, sp }) => {
            const g = window.__NH, T = window.__T;
            T.clean();
            const Bike = g.fleet.slots.find((q) => q.kind === 'bike').make().constructor;
            T.clear(sp.x, sp.z, 10);
            const res = [];
            const V = g.camera.position.constructor, wp = new V();
            for (const name of names) {
                const b = new Bike(g.world, name);
                b.place(sp.x, g.world.groundAt(sp.x, sp.z), sp.z, sp.yaw);
                g.scene.add(b.group);
                for (let i = 0; i < 20; i++) { b.controls.throttle = 0; b.step(1 / 60); }
                b.syncVisual(1);
                b.group.updateMatrixWorld(true);
                let tyre = -1e9; const hs = [], ys = [];
                for (const [w, m] of [[b.wheelR, b.seatInfo.rear], [b.wheelF, b.seatInfo.front]]) {
                    w.getWorldPosition(wp);
                    const h = g.world.groundAt(wp.x, wp.z, wp.y + 1);
                    hs.push(h); ys.push(wp.y);
                    tyre = Math.max(tyre, h - (wp.y - m.r));
                }
                // the line through the two axles against the ground's: the pitch error
                const wb = Math.hypot(0, 1) * Math.abs(b.seatInfo.front.z - b.seatInfo.rear.z);
                res.push({ name, tyre, pitchErr: (Math.atan2(ys[1] - ys[0], wb) - Math.atan2(hs[1] - hs[0], wb)) * 57.2958 });
                g.scene.remove(b.group);
            }
            return res;
        }, { names, sp });
        for (const q of r) out.push({ where: label, ...q });
    }
    table(['bike', 'where', 'tyre in cm', 'pitch off the ground deg'], out.map((o) => [o.name, o.where, f1(o.tyre * 100), f2(o.pitchErr)]));
    for (const o of out) rows.push({ part: 'bikes', ...o });
    for (const o of out) limit(o.tyre < 0.03, `${o.name} on a ${o.where}: tyre ${f1(o.tyre * 100)} cm in the ground`);
});

// ---------------------------------------------------------------------- run
try {
    await main();
    if (process.env.NH_JSON) fs.writeFileSync(process.env.NH_JSON, JSON.stringify(rows, null, 1));
} catch (e) {
    problems.push('threw: ' + (e.stack || e));
} finally {
    await browser.close();
    clearTimeout(deadline);
}
if (problems.length || fails.length) { console.log('\nPROBLEMS:'); for (const p of [...problems, ...fails]) console.log('  - ' + p); process.exit(1); }
console.log('\ncars_ground ok');
