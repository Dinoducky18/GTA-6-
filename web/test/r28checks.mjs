// Round 28 (fixes): checks for fixes that no older test covers, in the test build (or NH_HTML).
//
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html node web/test/r28checks.mjs
//
//   reset     "Back on the road" (R) onto a lane where a traffic car stands: the traffic car is taken away first and the
//             reset car stays on its wheels (it used to overlap and be thrown up)
//   pools     at night the traffic's headlight glow lies on the ground under it (within 8 cm), not hanging over the road
//   mended    a burning car mended by "Back on the road" is put out and does not hurt its driver
//   setdown   a soft-body car set down while its engine is at high revs does not drive off (an idle creep under 6 km/h is
//             allowed: it is an automatic in first gear)
// Exit code 1 on a failure.

import { startGame } from './lib/play.mjs';

const G = await startGame({ quality: 'low' });
const { page, problems, wait } = G;
const fails = [];
if (process.env.NH_TRAP) { G.page.on('framenavigated', (f) => console.log('[r28checks] navigated', f.url().slice(-60))); G.page.on('console', (m) => console.log('[console]', m.type(), m.text().slice(0, 200))); }
const log = (...a) => console.log('[r28checks]', ...a);
try {
    // ---- reset onto an occupied lane
    const r1 = await page.evaluate(() => {
        const g = window.__NH, v = g.vehicle, T = g.traffic;
        if (!v || !T || !T.agents.length) return { skip: 'no car or no traffic' };
        const nr = g.world.plan.nearestRoad(v.pos.x, v.pos.z, 800), s = g.laneSpot(nr.edge, nr.t);
        // the nearest traffic car is moved onto the spot the reset will use
        const a = T.agents.slice().sort((p, q) => Math.hypot(p.x - s.x, p.z - s.z) - Math.hypot(q.x - s.x, q.z - s.z))[0];
        a.x = s.x; a.z = s.z;
        g.resetVehicle(true);
        return { moved: true, stillThere: T.agents.includes(a) };
    });
    if (!r1.skip) {
        await wait(60);
        const r2 = await page.evaluate(() => { const g = window.__NH, v = g.vehicle, W = g.world; const up = new v.pos.constructor(0, 1, 0).applyQuaternion(v.quat); return { over: +(v.pos.y - v.cg - W.groundAt(v.pos.x, v.pos.z, v.pos.y + 1)).toFixed(2), tilt: +(Math.acos(Math.min(1, up.y)) * 57.3).toFixed(1), kmh: +(v.speed * 3.6).toFixed(1) }; });
        log('reset onto an occupied lane:', JSON.stringify({ ...r1, ...r2 }));
        if (r1.stillThere) fails.push('reset: the traffic car on the spot was left there');
        if (Math.abs(r2.over) > 0.3 || r2.tilt > 8 || r2.kmh > 5) fails.push(`reset: the car did not stay down (${JSON.stringify(r2)})`);
    } else log('reset: skipped,', r1.skip);
    // ---- headlight pools at night
    await page.evaluate(() => { window.__NH.hour = 22; });
    await wait(90);
    const r3 = await page.evaluate(() => {
        const g = window.__NH, T = g.traffic, m = T.pools, a = m.instanceMatrix.array, W = g.world;
        let worst = 0, n = 0;
        for (let i = 0; i < m.count; i++) { const x = a[i * 16 + 12], y = a[i * 16 + 13], z = a[i * 16 + 14]; const d = y - W.groundAt(x, z, y + 1); if (Math.abs(d) > Math.abs(worst)) worst = d; n++; }
        return { pools: n, worst: +worst.toFixed(3) };
    });
    log('headlight pools:', JSON.stringify(r3));
    if (r3.pools > 0 && Math.abs(r3.worst) > 0.08) fails.push(`pools: a headlight glow is ${r3.worst} m off the ground`);
    // ---- a burning car mended by "Back on the road": the fire is out and the driver is not hurt by it
    const r5 = await page.evaluate(() => {
        const g = window.__NH, v = g.vehicle, F = g.crimes && g.crimes.fire;
        if (!v || !F) return { skip: 'no car or no fire system' };
        g.weapons.health = 100; g.weapons.down = false;
        const lit = F.igniteCar(v, 'test');
        g.resetVehicle(true);
        return { lit, fireAfterReset: !!v.fire };
    });
    if (!r5.skip) {
        await wait(150);
        const r6 = await page.evaluate(() => { const g = window.__NH; return { mode: g.mode, fire: !!(g.vehicle && g.vehicle.fire), health: Math.round(g.weapons.health), down: !!g.weapons.down, nodes: g.crimes.fire.nodes.filter((n) => n.ref === g.vehicle).length }; });
        log('a burning car mended:', JSON.stringify({ ...r5, ...r6 }));
        if (r5.fireAfterReset || r6.fire || r6.nodes || r6.down || r6.health < 90) fails.push(`mended: the mended car still burns or hurts its driver (${JSON.stringify({ ...r5, ...r6 })})`);
    } else log('mended: skipped,', r5.skip);
    // ---- a soft car set down at high revs
    const r4 = await page.evaluate(() => {
        const g = window.__NH, v = g.vehicle;
        if (!v || !v._soft) return { skip: 'the car is not a soft body here' };
        return { soft: true };
    });
    if (!r4.skip) {
        if (process.env.NH_TRAP) await page.evaluate(() => { const g = window.__NH; Error.stackTraceLimit = 40; let cur = g.vehicle; window.__vt = []; Object.defineProperty(g, 'vehicle', { configurable: true, get() { return cur; }, set(x) { if (!x && cur) window.__vt.push(new Error('vehicle=null').stack.split('\n').slice(10, 22).join(' | ')); cur = x; } }); });
        // (on a long straight road first, so that the drive up to high revs hits nothing)
        await page.evaluate(() => {
            const g = window.__NH, v = g.vehicle, plan = g.world.plan;
            let best = null, bl = 0;
            for (const e of plan.edges || []) {
                const A = plan.nodes[e.a], B = plan.nodes[e.b];
                if (!A || !B) continue;
                const L = Math.hypot(B.x - A.x, B.z - A.z), d = Math.hypot((A.x + B.x) / 2 - v.pos.x, (A.z + B.z) / 2 - v.pos.z);
                if (d > 1500 || L < 150) continue;
                const mid = { x: A.x + (B.x - A.x) * 0.15, z: A.z + (B.z - A.z) * 0.15 };
                if (g.world.waterLevelAt(mid.x, mid.z) > g.world.groundAt(mid.x, mid.z) - 0.5) continue;
                if (L - d * 0.05 > bl) { bl = L - d * 0.05; best = { x: mid.x, z: mid.z, yaw: Math.atan2(B.x - A.x, B.z - A.z) }; }
            }
            if (best) { for (const t of g.traffic.agents.slice()) if (Math.hypot(t.x - best.x, t.z - best.z) < 200) g.traffic.remove(t); v.place(best.x, g.world.groundAt(best.x, best.z, v.pos.y + 50), best.z, best.yaw); }
            g.weapons.health = 100;
        });
        await wait(20);
        await page.keyboard.down('KeyW'); await wait(60); await page.keyboard.up('KeyW');
        if (process.env.NH_TRAP) log('trap after W:', JSON.stringify(await page.evaluate(() => [window.__vt, window.__NH.mode, window.__NH.state])));
        const p0 = await page.evaluate(() => { const g = window.__NH, v = g.vehicle; const x = v.pos.x, z = v.pos.z; const rpm = v.rpm; g.resetVehicle(true); return { rpm: Math.round(rpm), x: v.pos.x, z: v.pos.z }; });
        let topKmh = 0;
        for (let k = 0; k < 9; k++) { await wait(10); topKmh = Math.max(topKmh, await page.evaluate(() => window.__NH.vehicle.speed * 3.6)); if (process.env.NH_TRACE) log('  ', JSON.stringify(await page.evaluate((p0) => { const v = window.__NH.vehicle; return { d: +Math.hypot(v.pos.x - p0.x, v.pos.z - p0.z).toFixed(2), kmh: +(v.speed * 3.6).toFixed(1), rpm: Math.round(v.rpm), gear: v.gear, thr: v.controls.throttle, brk: v.controls.brake, hb: v.controls.handbrake }; }, p0))); }
        if (process.env.NH_TRAP) log('trap:', JSON.stringify(await page.evaluate(() => window.__vt)));
        const p1 = await page.evaluate((p0) => { const v = window.__NH.vehicle; return { moved: +Math.hypot(v.pos.x - p0.x, v.pos.z - p0.z).toFixed(2), kmh: +(v.speed * 3.6).toFixed(1) }; }, p0);
        log('set down at', p0.rpm, 'rpm:', JSON.stringify(p1));
        // (an automatic in first gear creeps at idle, under 3 km/h: that is allowed; the fault drove off at about 30)
        log(`  fastest after being set down: ${topKmh.toFixed(1)} km/h`);
        if (topKmh > 6) fails.push(`setdown: the car set down drove off by itself (${topKmh.toFixed(1)} km/h, ${p1.moved} m)`);
    } else log('setdown: skipped,', r4.skip);
} catch (e) {
    fails.push('threw: ' + (e.stack || e));
} finally {
    await G.browser.close();
}
for (const p of problems) if (!/network request/.test(p)) fails.push(p.split('\n')[0]);
if (fails.length) { log('FAILED'); for (const f of fails) log('  - ' + f); process.exit(1); }
log('passed');
