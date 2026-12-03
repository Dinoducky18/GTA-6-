// Round 20 (AI): how the traffic and the people on the street behave, checked in the running game.
//
//   NH_HTML=<file> node web/test/ai_traffic.mjs [--secs 60] [--noworker 1]
//
// A busy signalled junction downtown at noon, the counts of the highest quality (80 cars, 160 people), the player on
// the corner. Checked over `secs` seconds:
//   signals      no car drives into a junction at red
//   overlaps     cars are not found one inside the other
//   flow         the traffic moves; hardly any car is stuck; no car jumps from one place to another
//   lanes        lane changes happen and are eased across (sideways speed under 2.6 m/s)
//   people       walkers are on the pavement; nobody starts across against the lights; walkers step aside for each other
// Then, one after the other:
//   the player's car across a lane     the cars behind stop short of it and honk
//   the player's car head on           the car it comes at brakes and swerves to the kerb
//   a fright (a blast 12 m away)       people near run, some further off duck, and all are calm again within 25 s
//   the player's car on the pavement   the walkers ahead of it get out of the way; none is run down at a walking pace
// Exit code 1 on a failed check or a page error.
import { launch, play, arg, htmlPath, AI_PARTS, TRAFFIC_SCENE } from './lib/ai_scenes.mjs';
import path from 'node:path';

const secs = Number(arg('secs', 60)), noWorker = arg('noworker', '0') === '1';
const browser = await launch();
let failed = 0;
const ok = (cond, what, extra = '') => { console.log(`  ${cond ? 'ok  ' : 'FAIL'}  ${what}${extra ? '  ' + extra : ''}`); if (!cond) failed++; };
try {
    const { page, errors, edition } = await play(browser, { noWorker, caps: 'ultra' });
    await page.evaluate((p) => { window.__AI_PARTS = p; }, AI_PARTS);
    console.log(`[ai_traffic] ${path.basename(htmlPath())} (${edition}), workers ${noWorker ? 'off' : 'allowed'}, ${secs} s`);
    const r = await page.evaluate(TRAFFIC_SCENE, secs);
    console.log(`[ai_traffic] ${r.cars} cars, ${r.peds} people, ${r.frames} frames; mean speed ${r.meanSpeed} m/s, ${(r.movingShare * 100).toFixed(0)} % moving; ${r.entries} cars into junctions; AI ${r.ms.sum} ms a frame; traffic decisions: ${r.threads['traffic decisions'].mode}, a message costs ${r.link.postMs} ms`);
    console.log(`[ai_traffic] counts: ${JSON.stringify(r.counts)}; people: ${JSON.stringify(r.pedCounts)}`);
    ok(r.cars >= (edition === 'mini' ? 8 : 60), 'the street is full', `(${r.cars} cars, ${r.peds} people)`);
    ok(r.entries > (edition === 'mini' ? 8 : 30) && r.red === 0, 'no car drives into a junction at red', `(${r.red} of ${r.entries})`);
    ok(r.overlapPairs <= Math.max(4, r.overlapSamples * 0.005), 'cars are not one inside the other (a coach swinging through a junction may clip the car beside it for a moment)', `(${r.overlapPairs} of ${r.overlapSamples} near pairs looked at, the worst by ${r.overlapWorst.toFixed(2)} m)`);
    ok(r.movingShare > 0.35 && r.meanSpeed > 2, 'the traffic flows', `(${(r.movingShare * 100).toFixed(0)} % moving, ${r.meanSpeed} m/s)`);
    ok(r.stuck <= 3 && r.longStop <= 4, 'hardly any car is stuck', `(${r.stuck} stuck over 15 s, ${r.longStop} standing over 25 s without a light or a queue to wait for)`);
    ok(r.jumps <= 2, 'no car jumps from place to place', `(${r.jumps})`);
    ok(r.counts.laneChanges >= 1 || edition === 'mini', 'lane changes happen', `(${r.counts.laneChanges})`);
    ok(r.maxLat <= 2.6, 'a lane change is eased across', `(fastest sideways ${r.maxLat} m/s)`);
    ok(r.pedSamples > (edition === 'mini' ? 40 : 200) && r.pedOff <= r.pedSamples * 0.01, 'walkers are on the pavement', `(${r.pedOff} of ${r.pedSamples} sightings off it)`);
    ok(r.crossRed === 0, 'nobody starts across against the lights', `(${r.crossRed} of ${r.crossStarts} crossings)`);
    ok(r.pedCounts.sidesteps >= 1 || edition === 'mini', 'walkers step aside for each other', `(${r.pedCounts.sidesteps} sidesteps; ${r.pedClose} of ${r.pedPairs} close passes nearer than 0.3 m)`);

    // ---- the player's car across a lane: the cars behind stop short and honk
    const blockR = await page.evaluate(async () => {
        const g = window.__NH, tr = g.traffic;
        // a car going at a fair speed on a straight, some way from its junction; the player's car is put 26 m ahead of it, across its lane
        let a = null;
        // (the free road ahead of a car, up to 40 m)
        const freeAhead = (q) => { const fx = Math.sin(q.yaw), fz = Math.cos(q.yaw); let best = 40; for (const b of tr.agents) { if (b === q) continue; const al = (b.x - q.x) * fx + (b.z - q.z) * fz; if (al > 0 && al < best && Math.abs(-(b.x - q.x) * fz + (b.z - q.z) * fx) < 3) best = al; } return best; };
        let free = 0;
        for (let tries = 0; tries < 400 && !a; tries++) { for (const q of tr.agents) { if (q.state !== 'lane' || q.v < 4 || q.tier > 1) continue; const f = Math.min(freeAhead(q), q.s1 - q.s - 8); if (f > 17 && f > free) { free = f; a = q; } } if (!a) await window.wait(0.1); }
        if (!a) return { none: 'no car with a clear stretch ahead' };
        const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
        const car = g.ownCar || g.vehicles.find((v) => v.owned) || g.vehicles[0];
        if (!car) return { none: 'no car of the player\'s' };
        if (g.mode !== 'drive') g.enterVehicle(car);
        const ahead = Math.min(26, free - 4), x = a.x + fx * ahead, z = a.z + fz * ahead;
        const h0 = tr.counts.honksAtPlayer, t0 = g.realTime;
        let minGap = 1e9, stopped = false;
        for (let i = 0; i < 80; i++) {
            car.place(x, g.world.groundAt(x, z, 1e9), z, a.yaw + Math.PI / 2); car.vel.set(0, 0, 0);
            await window.wait(0.1);
            for (const q of tr.agents) { const d = Math.hypot(q.x - x, q.z - z); if (d < 12) { const along = Math.abs((q.x - x) * Math.sin(q.yaw) + (q.z - z) * Math.cos(q.yaw)); const gap = along - q.len / 2 - 1.0; if (Math.abs(-(q.x - x) * Math.cos(q.yaw) + (q.z - z) * Math.sin(q.yaw)) < 1.6 && gap < minGap) minGap = gap; if (q.v < 0.3 && d < 12) stopped = true; } }
            if (tr.counts.honksAtPlayer > h0 && g.realTime - t0 > 5) break;
        }
        return { honks: tr.counts.honksAtPlayer - h0, minGap: +minGap.toFixed(2), stopped, woken: g.vehicles.filter((v) => v.bumped).length };
    });
    if (blockR.none) ok(edition === 'mini', 'the player\'s car across a lane: a car to try it on was found', `(${blockR.none})`);
    else {
        ok(blockR.stopped && blockR.minGap > 0.3, 'the cars behind the player\'s car stop short of it', `(nearest bumper ${blockR.minGap} m)`);
        ok(blockR.honks >= 1, 'and honk at it', `(${blockR.honks} honks)`);
    }
    // ---- the player's car head on
    const headR = await page.evaluate(async () => {
        const g = window.__NH, tr = g.traffic;
        const car = g.vehicle || g.ownCar || g.vehicles.find((v) => v.owned) || g.vehicles[0];
        if (!car) return { none: 'no car of the player\'s' };
        if (g.mode !== 'drive') g.enterVehicle(car);
        // (out of the way first, so that the street it was blocking flows again)
        { const n0 = window.downtown(), x = n0.x + 9, z = n0.z + 9; car.place(x, g.world.groundAt(x, z, 1e9), z, 0); car.vel.set(0, 0, 0); car.speed = 0; await window.wait(8); }
        let a = null;
        for (let tries = 0; tries < 600 && !a; tries++) { a = tr.agents.find((q) => q.state === 'lane' && q.v > 3.5 && q.s1 - q.s > 32 && q.tier < 2); if (!a) await window.wait(0.1); }
        if (!a) return { none: 'no car at speed on a straight' };
        const s0 = tr.counts.swerves, v0 = a.v;
        let side = 0, minV = a.v, d = Math.min(24, a.s1 - a.s - 6);
        for (let i = 0; i < 40 && d > 7; i++) {
            const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
            d -= 14 * 0.05;           // coming at it at 14 m/s
            const x = a.x + fx * d, z = a.z + fz * d;
            car.place(x, g.world.groundAt(x, z, 1e9), z, a.yaw + Math.PI); car.vel.set(-fx * 14, 0, -fz * 14); car.speed = 14;
            await window.wait(0.05);
            if (Math.abs(a.side) > Math.abs(side)) side = a.side;
            if (a.v < minV) minV = a.v;
            if (a.tick < 0) break;
        }
        car.vel.set(0, 0, 0);
        const P = g.playerPos(); car.place(P.x + 300, g.world.groundAt(P.x + 300, P.z, 1e9), P.z, 0);
        return { swerves: tr.counts.swerves - s0, side: +side.toFixed(2), v0: +v0.toFixed(1), minV: +minV.toFixed(1) };
    });
    if (headR.none) ok(edition === 'mini', 'the player\'s car head on: a car to try it on was found', `(${headR.none})`);
    else ok(headR.swerves >= 1 && Math.abs(headR.side) > 0.3 && headR.minV < headR.v0 - 1.5, 'a driver the player comes at head on brakes and swerves', `(to the side by ${headR.side} m, from ${headR.v0} to ${headR.minV} m/s)`);

    // ---- a fright
    const scareR = await page.evaluate(async () => {
        const g = window.__NH, pd = g.peds;
        const n0 = window.downtown();
        window.onFoot(n0.x + 9, n0.z + 9);
        await window.wait(10);
        const P = g.playerPos(), c0 = { ...pd.counts };
        const within = pd.list.filter((p) => Math.hypot(p.x - P.x, p.z - P.z) < 40 && (p.mode === 'walk' || p.mode === 'idle' || p.mode === 'wait' || p.mode === 'cross')).length;
        pd.scare({ x: P.x + 12, y: P.y, z: P.z }, 40);
        const flee = pd.list.filter((p) => p.mode === 'flee').length, duck = pd.list.filter((p) => p.duckT > 0).length;
        // (the ones who ran move away from it)
        const runners = pd.list.filter((p) => p.mode === 'flee').map((p) => ({ p, d: Math.hypot(p.x - P.x - 12, p.z - P.z) }));
        await window.wait(2);
        const away = runners.filter((r) => Math.hypot(r.p.x - P.x - 12, r.p.z - P.z) > r.d + 2).length;
        let calmAt = -1;
        for (let t = 2; t < 30; t += 1) { await window.wait(1); if (!pd.list.some((p) => p.mode === 'flee' || p.duckT > 0 || p.cower)) { calmAt = t + 1; break; } }
        return { within, flee, duck, away, runners: runners.length, calmAt, turned: pd.counts.turned - c0.turned };
    });
    ok((scareR.flee >= 1 || scareR.within < 3) && (scareR.duck >= 1 || scareR.within < 8), 'a fright: people near run, some further off duck', `(${scareR.flee} ran, ${scareR.duck} ducked, of ${scareR.within} within 40 m)`);
    ok(scareR.away >= Math.floor(scareR.runners * 0.7), 'the runners get away from it', `(${scareR.away} of ${scareR.runners} further off after 2 s; ${scareR.turned} turned along a wall)`);
    ok(scareR.calmAt > 0 && scareR.calmAt <= 25, 'and everybody is calm again', `(after ${scareR.calmAt} s)`);

    // ---- the player's car on the pavement, at a walking pace
    const walkR = await page.evaluate(async () => {
        const g = window.__NH, pd = g.peds;
        const car = g.ownCar || g.vehicles.find((v) => v.owned) || g.vehicles[0];
        if (!car) return { none: true };
        if (g.mode !== 'drive') g.enterVehicle(car);
        let p = null;
        for (let tries = 0; tries < 200 && !p; tries++) { p = pd.list.find((q) => q.mode === 'walk' && q.d2 < 70 * 70 && q.d2 > 15 * 15 && !q.mission); if (!p) await window.wait(0.1); }
        if (!p) return { none: true };
        const e = p.e, A = g.world.plan.nodes[e.a], B = g.world.plan.nodes[e.b];
        const wx = (B.x - A.x) / e.len * p.dir, wz = (B.z - A.z) / e.len * p.dir;
        // the car comes along the pavement from 11 m ahead of the walker, towards him, at 5 m/s
        const c0 = { ...pd.counts };
        let d = 11, knocked = false, fled = false;
        const sx = p.x, sz = p.z;
        // (its place, speed and heading are set before every frame: between two settings the physics would slow it to
        // under the speed at which a car on the pavement counts as a danger)
        const frame = g.frame.bind(g);
        g.frame = (stamp) => { if (d > -4) { d -= 5 * Math.min(0.1, g.frameDt || 0.016); const x = sx + wx * d, z = sz + wz * d; car.place(x, g.world.groundAt(x, z, 1e9), z, Math.atan2(-wx, -wz)); car.vel.set(-wx * 5, 0, -wz * 5); car.speed = 5; } frame(stamp); };
        for (let i = 0; i < 80 && d > -4; i++) {
            await window.wait(0.05);
            if (p.mode === 'flee') fled = true;
            if (p.mode === 'down' || p.mode === 'dead') knocked = true;
        }
        g.frame = frame;
        car.vel.set(0, 0, 0); car.speed = 0;
        return { fled, knocked, dives: pd.counts.dives - c0.dives, onWalk: !!car._onWalk };
    });
    if (walkR.none) ok(edition === 'mini', 'the player\'s car on the pavement: a walker to try it on was found');
    else ok(walkR.fled && !walkR.knocked && walkR.dives >= 1, 'a walker gets out of the way of a car on the pavement', `(got away: ${walkR.fled}, run down: ${walkR.knocked}, ${walkR.dives} dives)`);
    if (errors.length) { failed++; console.log(`  FAIL  page errors: ${errors.slice(0, 3).join(' | ')}`); }
} catch (e) { console.log('[ai_traffic] failed:', String(e.message).split('\n')[0]); failed++; } finally { await browser.close(); }
console.log(failed ? `[ai_traffic] FAILED (${failed})` : '[ai_traffic] passed');
process.exit(failed ? 1 : 0);
