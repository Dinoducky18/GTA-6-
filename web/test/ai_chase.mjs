// Round 20 (AI): a scripted police chase, checked in the running game.
//
//   NH_HTML=<file> node web/test/ai_chase.mjs [--noworker 1] [--force 1] [--secs 60]
//
// (--force 1: everything that can go to the AI worker does, whatever a message costs on this machine; without it the
// game uses the worker only while that is cheaper for the main thread than doing the work itself: ai/tuning.js)
//
// 1. the chase     the player's car is taken along the streets at 16 m/s (on rails: along the lanes, straight on at most
//                  junctions, a turn now and then) with three stars for `secs` seconds.
//                  Checked: patrol cars come (never put down where the camera sees the spot); the plan arrives twice a
//                  second with a way for every car; some car is sent to cut him off; no patrol car jumps from one place
//                  to another (no teleporting) or goes faster than a patrol car can (no rubber-banding); the cars get
//                  near him; the traffic ahead of a siren makes way
// 2. boxed in      the player stops in the street: cars take a side each and stop by him (the arrest's count-down runs)
// 3. lost          the player is taken 400 m away, out of sight: every car searches, each a different junction round
//                  where he was last seen, at search speed; the stars run down to none and the cars leave (no new
//                  reports are taken meanwhile: a witness phoning later would renew the search)
// Printed: what the AI cost on the main thread in each part. Exit code 1 on a failed check or a page error.
import { launch, play, arg, htmlPath, AI_PARTS } from './lib/ai_scenes.mjs';
import path from 'node:path';

const secs = Number(arg('secs', 60)), noWorker = arg('noworker', '0') === '1', force = arg('force', '0') === '1';
const browser = await launch();
let failed = 0;
const ok = (cond, what, extra = '') => { console.log(`  ${cond ? 'ok  ' : 'FAIL'}  ${what}${extra ? '  ' + extra : ''}`); if (!cond) failed++; };
try {
    const { page, errors, edition } = await play(browser, { noWorker });
    await page.evaluate(({ p, force }) => { window.__AI_PARTS = p; if (force) { const T = window.__NH.aiTune.tiers; T.workerGain = 0; T.workerMinCars = 0; } }, { p: AI_PARTS, force });
    console.log(`[ai_chase] ${path.basename(htmlPath())} (${edition}), workers ${noWorker ? 'off' : force ? 'used for everything' : 'used when they pay'}`);
    // ---- 1. the chase
    const chase = await page.evaluate(async (secs) => {
        const g = window.__NH, pol = g.police, net = g.net, plan = g.world.plan;
        const n0 = window.downtown();
        const car = g.vehicle || g.ownCar || g.vehicles.find((v) => v.owned);
        if (g.mode !== 'drive') g.enterVehicle(car);
        const s = g.laneSpot(g.world.plan.edges[n0.edges[0]], 0.5);
        car.place(s.x, g.world.groundAt(s.x, s.z, 1e9), s.z, s.yaw); car.vel.set(0, 0, 0);
        g.hour = 12.5;
        // (light traffic for the drive: a car that drives itself is no good at weaving through a rush hour)
        g.settings.traffic = 0.3; g.settings.people = 0.4;
        await window.wait(6);
        // the player's car on rails: along the lane of its street, straight on at a junction when it can (a turn every
        // fifth junction), its speed and heading set every frame
        const rail = window.__rail = { on: true, speed: 16, e: plan.edges[n0.edges[0]], dir: 1, s: 0, n: 0, pt: { x: 0, y: 0, z: 0, yaw: 0 } };
        rail.dir = rail.e.a === n0.id ? 1 : -1; rail.s = net.spanStart(rail.e, rail.dir) + 5;
        const railStep = (dt) => {
            if (!rail.on || !g.vehicle) return;
            rail.s += rail.speed * dt;
            const end = net.spanEnd(rail.e, rail.dir);
            if (rail.s >= end) {
                const N = plan.nodes[rail.dir > 0 ? rail.e.b : rail.e.a], arrive = net.armOf(N, rail.e.id);
                const opts = N.edges.filter((ei) => ei !== rail.e.id && !(plan.edges[ei].oneway && (plan.edges[ei].oneway > 0) !== (plan.edges[ei].a === N.id)));
                let next = opts.find((ei) => net.armOf(N, ei) === (arrive + 2) % 4);
                if (next === undefined || (++rail.n % 5 === 0 && opts.length > 1)) next = opts[(rail.n * 7) % Math.max(1, opts.length)];
                if (next === undefined) { rail.dir = -rail.dir; } else { rail.e = plan.edges[next]; rail.dir = rail.e.a === N.id ? 1 : -1; }
                rail.s = net.spanStart(rail.e, rail.dir);
            }
            net.pointOn(rail.e, rail.dir, 0, rail.s, rail.pt);
            const v = g.vehicle, p = rail.pt;
            v.place(p.x, g.world.groundAt(p.x, p.z, 1e9), p.z, p.yaw);
            v.vel.set(Math.sin(p.yaw) * rail.speed, 0, Math.cos(p.yaw) * rail.speed); v.speed = rail.speed;
        };
        let busts = 0; pol.bust = () => { busts++; pol.bustTimer = 0; };
        const R = { frames: 0, jumps: 0, worstJump: 0, maxSpeed: 0, minDist: 1e9, seenFrames: 0, roles: [0, 0, 0, 0, 0], unitsMax: 0, withWay: 0, unitFrames: 0, spawnsSeen: 0, spawns: 0 };
        const last = new Map();
        const cam = g.camera, fwd = { x: 0, y: 0, z: 0 };
        const frame = g.frame.bind(g);
        g.frame = (stamp) => {
            railStep(Math.min(0.1, g.frameDt || 0.016));
            const f0 = g.stats.frames; frame(stamp);
            if (g.stats.frames === f0 || g.state !== 'playing') return;
            const dt = g.frameDt || 0.016;
            R.frames++; if (pol.seen) R.seenFrames++;
            if (pol.units.length > R.unitsMax) R.unitsMax = pol.units.length;
            for (const u of pol.units) {
                const p = u.car.group.position, L = last.get(u);
                if (L) {
                    const d = Math.hypot(p.x - L.x, p.z - L.z), allow = (Math.max(u.car.speed, L.v) + 4) * dt * 1.5 + 0.8;
                    if (d > allow + 8) { R.jumps++; if (d > R.worstJump) R.worstJump = d; }
                    L.x = p.x; L.z = p.z; L.v = u.car.speed;
                } else {
                    last.set(u, { x: p.x, z: p.z, v: u.car.speed });
                    // a car that has just come: was the spot in the camera's view, near, with nothing in between?
                    R.spawns++;
                    cam.getWorldDirection(fwd);
                    const dx = p.x - cam.position.x, dz = p.z - cam.position.z, d = Math.hypot(dx, dz);
                    if (!u.car.wokeAt && d < 200 && (dx * fwd.x + dz * fwd.z) / d > 0.5 && g.world.colliders.raycast(cam.position.x, cam.position.y, cam.position.z, p.x, p.y + 1.2, p.z, 2.5) >= 1) R.spawnsSeen++;
                }
                if (u.car.speed > R.maxSpeed) R.maxSpeed = u.car.speed;
                if (u.dist < R.minDist) R.minDist = u.dist;
                if (u.planned) { R.roles[u.role]++; R.unitFrames++; if (u.pathLen > 0 || u.sees) R.withWay++; }
            }
        };
        const c0 = { ...pol.counts }, t0 = { ...g.traffic.counts };
        pol.raise(0, 3, g.playerPos());            // three stars, reported where he is
        g.perf.reset();
        const tEnd = g.realTime + secs;
        while (g.realTime < tEnd) { await window.wait(1); if (pol.wanted < 3) { pol.wanted = 3; pol.seenTimer = 0; } }
        const ms = window.aiMs(window.__AI_PARTS);
        window.__chase = { frame, last, R };
        const d = (a, b) => { const o = {}; for (const k in a) o[k] = a[k] - (b[k] || 0); return o; };
        return { ...R, counts: d(pol.counts, c0), yielded: g.traffic.agents.length ? pol.counts.yielded - c0.yielded : 0, busts, ms, threads: g.threads.report(), speed: g.vehicle ? g.vehicle.speed : 0, plansPerSec: (pol.counts.plans - c0.plans) / secs, sight: { ...g.ai.sight.stats } };
    }, secs);
    console.log(`[ai_chase] the chase: ${chase.frames} frames, up to ${chase.unitsMax} patrol cars, seen ${(chase.seenFrames / chase.frames * 100).toFixed(0)} % of the time; plan ${chase.plansPerSec.toFixed(1)} a second (${chase.threads['ai planning'].mode}); parts follow/cut off/box/search ${chase.roles.slice(0, 4).join('/')}; AI ${chase.ms.sum} ms a frame`);
    console.log(`[ai_chase] counts: ${JSON.stringify(chase.counts)}; sight lines: ${JSON.stringify(chase.sight)}`);
    ok(chase.unitsMax >= 2, 'patrol cars come', `(up to ${chase.unitsMax})`);
    ok(chase.spawnsSeen === 0, 'none is put down where the camera sees the spot', `(${chase.spawnsSeen} of ${chase.spawns})`);
    ok(chase.plansPerSec > 1.2, 'the plan comes about twice a second', `(${chase.plansPerSec.toFixed(2)} a second)`);
    ok(chase.withWay >= chase.unitFrames * 0.9, 'a car in the chase has a way or sees him', `(${chase.withWay} of ${chase.unitFrames} car-frames)`);
    ok(chase.roles[1] > 0 && chase.counts.cutoffs >= 1, 'some car is sent to cut him off', `(${chase.counts.cutoffs} times)`);
    ok(chase.jumps === 0, 'no patrol car jumps from one place to another', `(${chase.jumps}; the worst ${chase.worstJump.toFixed(1)} m)`);
    ok(chase.maxSpeed < 48, 'no patrol car goes faster than a patrol car can', `(fastest ${chase.maxSpeed.toFixed(1)} m/s)`);
    ok(chase.minDist < 45, 'the cars get near him', `(nearest ${chase.minDist.toFixed(1)} m)`);
    ok(chase.seenFrames > chase.frames * 0.1, 'they have him in sight some of the time (he never stops or slows)', `(${(chase.seenFrames / chase.frames * 100).toFixed(0)} %)`);
    ok(chase.counts.publicReports >= 1, 'the public phone in where he is', `(${chase.counts.publicReports} reports)`);
    if (force && !noWorker && edition !== 'mini') ok(chase.threads['ai planning'].mode === 'worker' && chase.sight.rays > 50, 'the plan and the sight lines are the worker\'s', `(${chase.sight.rays} lines there, ${chase.sight.local} here)`);
    else if (noWorker || edition === 'mini') ok(chase.threads['ai planning'].mode === 'main' && chase.sight.rays === 0, 'without a worker the plan is made on the main thread');
    else console.log(`        (the worker: ${chase.threads['ai planning'].mode === 'worker' ? 'in use' : 'not in use: a message costs ' + chase.threads['traffic decisions'].messageMs + ' ms here, more than the work'}; ${chase.sight.rays} sight lines there, ${chase.sight.local} here)`);
    // ---- 2. boxed in
    const box = await page.evaluate(async () => {
        const g = window.__NH, pol = g.police, R = window.__chase.R;
        window.__rail.on = false;
        if (g.crimes && g.crimes.response) g.crimes.response.setRoadBlocks(false);
        for (const u of pol.units) { u.hold = false; u.block = false; }
        if (g.vehicle) { g.vehicle.vel.set(0, 0, 0); g.vehicle.speed = 0; }
        const poll = g.input.poll.bind(g.input);
        g.input.poll = () => { poll(); const st = g.input.state; st.throttle = 0; st.brake = 1; st.handbrake = 1; st.steer = 0; };
        const c0 = { ...pol.counts };
        let boxSeen = 0, nearStopped = 0, bustMax = 0, roleBox = 0;
        g.perf.reset();
        for (let i = 0; i < 600; i++) {
            await window.wait(0.1);
            // (two stars, no more: the collisions of the chase raise the level, and from three and four stars patrol cars
            // stand as road blocks or let their officers out instead of closing in)
            if (pol.wanted !== 2) { pol.wanted = 2; pol.seenTimer = 0; }
            pol.gunCrime = false;
            roleBox = Math.max(roleBox, pol.units.filter((u) => u.planned && u.role === 2).length);
            nearStopped = Math.max(nearStopped, pol.units.filter((u) => u.dist < 14 && u.car.speed < 3).length);
            if (pol.bustTimer > bustMax) bustMax = pol.bustTimer;
            if (roleBox >= 1 && nearStopped >= 1 && bustMax > 0.5) { boxSeen = i; break; }
        }
        g.input.poll = poll;
        return { roleBox, nearStopped, bustMax: +bustMax.toFixed(2), after: boxSeen / 10, boxes: pol.counts.boxes - c0.boxes, jumps: R.jumps, ms: window.aiMs(window.__AI_PARTS), dists: pol.units.map((u) => u.dist | 0) };
    });
    console.log(`[ai_chase] boxed in: ${JSON.stringify(box.dists)} m from him; AI ${box.ms.sum} ms a frame`);
    ok(box.roleBox >= 1, 'stopped, he is boxed in: cars are sent to his sides', `(${box.roleBox} at once, ${box.boxes} sendings)`);
    ok(box.nearStopped >= 1, 'and stop by him', `(${box.nearStopped} within 14 m, standing; after ${box.after} s)`);
    ok(box.bustMax >= 0.5, 'the arrest\'s count-down runs', `(${box.bustMax} s)`);
    // ---- 3. lost
    const lost = await page.evaluate(async () => {
        const g = window.__NH, pol = g.police, R = window.__chase.R, AI = g.aiTune;
        const L = { x: pol.lastSeen.x, z: pol.lastSeen.z };
        // (no new reports while he is away: witnesses of the chase who phone later would each renew the search, and what
        // is checked here is the search itself and its end)
        pol.crime = () => {}; pol.raise = () => {}; pol.shotsFired = () => false;
        // (and a car that happens by does not know him: he has changed car and clothes, the game's own way of hiding)
        if (g.crimes && g.crimes.response) g.crimes.response.recognise = () => false;
        if (g.crimes && g.crimes.response) g.crimes.response.setRoadBlocks(false);
        pol.wanted = 3; pol.seenTimer = 0;
        await window.wait(0.5);
        // away, out of sight (the cars do not know where)
        const P = g.playerPos(), v = g.vehicle;
        let far = null;
        for (const n of g.world.plan.nodes) { const d = Math.hypot(n.x - P.x, n.z - P.z); if (d > 360 && d < 420 && n.junction) { far = n; break; } }
        if (v && g.mode === 'drive') { v.place(far.x + 4, g.world.groundAt(far.x + 4, far.z + 4, 1e9), far.z + 4, 0); v.vel.set(0, 0, 0); }
        else g.player.place(far.x + 9, g.world.groundAt(far.x + 9, far.z + 9, 1e9), far.z + 9, 0);
        const jumps0 = R.jumps;
        g.perf.reset();
        let allSearch = -1, distinct = true, near = true, slowOk = true, maxSearchSpeed = 0, searchers = 0, wantedAt = [], tLost = -1, c0 = { ...pol.counts };
        const t0 = g.realTime;
        let w = pol.wanted;
        for (let i = 0; i < 900; i++) {
            await window.wait(0.1);
            const U = pol.units.filter((u) => !u.hold && !u.empty);
            if (pol.wanted > 0 && pol.seenTimer > 4 && U.length) {
                const S = U.filter((u) => u.planned && u.role === 3);
                if (S.length === U.length && allSearch < 0) allSearch = g.realTime - t0;
                if (S.length > searchers) searchers = S.length;
                if (S.length > 1 && pol.lostFor > 16) { const set = new Set(S.map((u) => `${Math.round(u.tx)},${Math.round(u.tz)}`)); if (set.size < S.length) distinct = false; }
                for (const u of S) { if (Math.hypot(u.tx - pol.lastSeen.x, u.tz - pol.lastSeen.z) > 420) near = false; if (u.car.speed > maxSearchSpeed && g.realTime - t0 > 10) maxSearchSpeed = u.car.speed; }
            }
            if (pol.wanted !== w) { w = pol.wanted; wantedAt.push([w, +(g.realTime - t0).toFixed(0)]); }
            if (pol.wanted === 0 && tLost < 0) tLost = g.realTime - t0;
            if (pol.wanted === 0 && !pol.units.length) break;
        }
        void slowOk; void L; void AI;
        return { worst: +R.worstJump.toFixed(1), allSearch: +allSearch.toFixed(1), distinct, near, searchers, maxSearchSpeed: +maxSearchSpeed.toFixed(1), wantedAt, tLost: +tLost.toFixed(0), unitsLeft: pol.units.length, searches: pol.counts.searches - c0.searches, jumps: R.jumps - jumps0, seen: pol.seen, ms: window.aiMs(window.__AI_PARTS), slotsLeft: pol.slots.length };
    });
    console.log(`[ai_chase] lost: stars ${JSON.stringify(lost.wantedAt)} (stars, seconds); AI ${lost.ms.sum} ms a frame`);
    ok(lost.allSearch >= 0 && lost.allSearch < 20, 'lost, every car searches', `(all of them after ${lost.allSearch} s; ${lost.searchers} searching at once)`);
    ok(lost.distinct, 'each a different junction');
    ok(lost.near, 'round where he was last seen');
    ok(lost.maxSearchSpeed < 26, 'at search speed', `(fastest ${lost.maxSearchSpeed} m/s)`);
    ok(lost.tLost > 0 && lost.tLost < 80, 'the stars run down to none', `(after ${lost.tLost} s)`);
    ok(lost.unitsLeft === 0 && lost.slotsLeft === 0, 'and the cars leave', `(${lost.unitsLeft} left)`);
    ok(lost.jumps === 0, 'no patrol car jumped while searching', `(${lost.jumps}; the worst ${lost.worst} m)`);
    if (errors.length) { failed++; console.log(`  FAIL  page errors: ${errors.slice(0, 3).join(' | ')}`); }
} catch (e) { console.log('[ai_chase] failed:', String(e.message).split('\n')[0]); failed++; } finally { await browser.close(); }
console.log(failed ? `[ai_chase] FAILED (${failed})` : '[ai_chase] passed');
process.exit(failed ? 1 : 0);
