// Round 23 (polish): a wanted car that has stopped out of the patrol cars' sight is phoned in by the people round it
// (ai/police.js: the public's still reports; ai/tuning.js publicStill*), and the cars then go to that spot (ai/director.js:
// the plan takes it as where he is for a few seconds) instead of searching where he was last seen.
//
//   NH_HTML=<built file> [NH_CITY=newyork|atlanta|losangeles|lasvegas] node web/test/r23police.mjs
//
// The player's car stands at a busy junction with two stars; the patrol cars cannot recognise him (as if he had changed
// car), so nothing is seen, only reported (two passers-by are kept on the pavement by him: the streets round a wanted car
// empty quickly). 1. Where they last saw him is set 450 m away: nobody phones (he got well away
// first). 2. Then 150 m away: within 30 s the public phone in a still report, the report is where he stands, and a patrol
// car comes within 40 m of him within 60 s. Exit code 1 on a failure.
import { launch, play } from './lib/ai_scenes.mjs';

let failed = 0;
const ok = (c, what, extra = '') => { console.log(`  ${c ? 'ok  ' : 'FAIL'}  ${what}${extra ? '  ' + extra : ''}`); if (!c) failed++; };
const browser = await launch();
try {
    const { page, errors } = await play(browser);
    console.log(`[r23police] city ${process.env.NH_CITY || 'miami'}`);
    const r = await page.evaluate(async () => {
        const g = window.__NH, pol = g.police;
        const n0 = window.downtown();
        const car = g.vehicle || g.ownCar || g.vehicles.find((v) => v.owned);
        if (g.mode !== 'drive') g.enterVehicle(car);
        const s = g.laneSpot(g.world.plan.edges[n0.edges[0]], 0.5);
        car.place(s.x, g.world.groundAt(s.x, s.z, 1e9), s.z, s.yaw); car.vel.set(0, 0, 0);
        g.hour = 12.5;
        // (light traffic, as ai_chase.mjs has it: the patrol cars are not held in a rush hour's queues)
        g.settings.traffic = 0.3; g.settings.people = 0.6;
        const poll = g.input.poll.bind(g.input);
        g.input.poll = () => { poll(); const st = g.input.state; st.throttle = 0; st.brake = 1; st.handbrake = 1; st.steer = 0; };
        if (g.crimes && g.crimes.response) { g.crimes.response.recognise = () => false; g.crimes.response.setRoadBlocks(false); }
        await window.wait(4);
        const P = g.playerPos();
        const start = { peds: g.ai.pedsNear(P.x, P.z, 35), cars: g.ai.carsNear(P.x, P.z, 56), allPeds: g.peds.list.length, allCars: g.traffic.agents.length };
        pol.raise(0, 2, P);
        const hold = setInterval(() => { if (pol.wanted !== 2) pol.wanted = 2; pol.seenTimer = 0; pol.gunCrime = false; }, 50);
        const away = (d) => { const a = 0.7; pol.lastSeen.set(P.x + Math.cos(a) * d, P.y, P.z + Math.sin(a) * d); pol.lostFor = 20; pol.lastVel.set(0, 0, 0); pol.publicStill = 0; };
        // 1. well away: nobody phones
        await window.wait(1);
        away(450);
        const c1 = pol.counts.stillReports;
        await window.wait(12);
        const far = { reports: pol.counts.stillReports - c1, units: pol.units.length };
        // 2. nearer: the people phone, the cars come
        away(150);
        const c2 = pol.counts.stillReports;
        let tReport = -1, tNear = -1, nearest = 1e9, at = null, seen = 0;
        // (two passers-by on the pavement near him: the streets round a wanted car empty quickly, and what is checked here is that
        // people who do see it standing phone in)
        const passers = () => { const L = g.peds.list.filter((p) => !p.gone && p.mode !== 'dead'); for (let i = 0; i < 2 && i < L.length; i++) { const p = L[i]; p.x = P.x + 8 + i * 4; p.z = P.z + 6; } };
        const pass = setInterval(passers, 400);
        const t0 = g.realTime;
        while (g.realTime - t0 < 60) {
            await window.wait(0.2);
            if (pol.seen) seen++;
            if (window.__trace === undefined) window.__trace = []; if (Math.round((g.realTime - t0) * 5) % 15 === 0) window.__trace.push([Math.round(g.realTime - t0), g.ai.pedsNear(P.x, P.z, 35), g.ai.carsNear(P.x, P.z, 56), g.peds.list.filter((p) => Math.hypot(p.x - P.x, p.z - P.z) < 70).length, g.traffic.agents.filter((a) => Math.hypot(a.x - P.x, a.z - P.z) < 90).length, +pol.stillTally, +pol.lostFor.toFixed(0)]);
            if (tReport < 0 && pol.counts.stillReports > c2) { tReport = g.realTime - t0; at = Math.hypot(pol.lastSeen.x - P.x, pol.lastSeen.z - P.z); }
            for (const u of pol.units) { const p = u.car.group.position, d = Math.hypot(p.x - P.x, p.z - P.z); if (d < nearest) nearest = d; }
            if (tNear < 0 && nearest < 40) tNear = g.realTime - t0;
            if (tNear >= 0 && tReport >= 0) break;
        }
        clearInterval(hold); clearInterval(pass);
        const ai = g.ai, PT = g.aiTune.police; let np = ai.pedsNear(P.x, P.z, PT.publicRange), nc = ai.carsNear(P.x, P.z, PT.publicRange * PT.publicCarRange);
        const diag = { units: pol.units.map((u) => `${u.role}${u.planned ? "" : "u"}${u.hold ? "H" : ""}${u.pursue === false ? "C" : ""} ${Math.round(u.dist)}m ${u.car.speed.toFixed(0)} ${u.wp}/${u.pathLen} t${Math.round(Math.hypot(u.tx - P.x, u.tz - P.z))}`).join("; "), pinT: +pol.pinT.toFixed(1), mode: g.mode, still: +pol.publicStill.toFixed(1), lost: +pol.lostFor.toFixed(1), peds: np, cars: nc, speed: g.vehicle ? +g.vehicle.speed.toFixed(2) : -1, d: +Math.hypot(pol.lastSeen.x - P.x, pol.lastSeen.z - P.z).toFixed(0), publicT: pol.publicT };
        return { trace: window.__trace.slice(0, 12), start, diag, far, tReport: +tReport.toFixed(1), at: at === null ? -1 : +at.toFixed(1), tNear: +tNear.toFixed(1), nearest: +nearest.toFixed(0), units: pol.units.length, reports: pol.counts.stillReports - c2, seen };
    });
    console.log(`[r23police] ${JSON.stringify(r)}`);
    ok(r.far.reports === 0, 'stopped 450 m from where they last saw him: nobody phones him in', `(${r.far.reports} reports, ${r.far.units} patrol cars about)`);
    ok(r.tReport >= 0 && r.tReport < 30, 'stopped 150 m from it: the people round him phone in', `(after ${r.tReport} s)`);
    ok(r.at >= 0 && r.at < 3, 'the report is where he stands', `(${r.at} m off)`);
    ok(r.tNear >= 0, 'a patrol car comes within 40 m of him within a minute', `(after ${r.tNear} s; nearest ${r.nearest} m)`);
    if (errors.length) { failed++; console.log(`  FAIL  page errors: ${errors.slice(0, 3).join(' | ')}`); }
} catch (e) { console.log('[r23police] failed:', String(e.message).split('\n')[0]); failed++; } finally { await browser.close(); }
console.log(failed ? `[r23police] FAILED (${failed})` : '[r23police] passed');
process.exit(failed ? 1 : 0);
