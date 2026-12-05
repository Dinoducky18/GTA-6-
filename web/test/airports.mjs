// Round 23: a city's airport in the game's page (world/cities/airport/).
//   node web/build.mjs --lite && NH_CITY=atlanta|losangeles node web/test/airports.mjs
// Passes when: the airport is there with every runway of its map data and parked airliners; the first flight point
// is its departures kerb, with its runway; aircraft land and take off on the schedule (on the runways, wheels on the
// runway when rolling, climbing away); the departure scene is a take-off from the runway and the arrival scene a
// landing on it, each under 8 s, and both can be skipped; standing on a runway brings the airport police; a small
// plane and a helicopter wait on the general aviation apron; no page error. Pictures in web/test/shots/r23/airports/.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CITY, openCity, play } from './lib/city.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const SHOTS = path.join(here, 'shots', 'r23', 'airports'); fs.mkdirSync(SHOTS, { recursive: true });
let code = 0, o = null;
const log = (...a) => console.log('[airports]', CITY, ...a);
const fail = (m) => { console.log(`[airports] ${CITY} FAIL ${m}`); code = 1; };
const shot = async (page, name) => { await page.screenshot({ path: path.join(SHOTS, `${CITY}_${name}.jpg`), quality: 82, type: 'jpeg' }); };
// a still camera of the test's own (the game draws from it while debugCam is set)
const look = async (page, cam, wait = 2500, at = null) => {
    await page.evaluate(([c, at]) => { const g = window.__NH; g.hour = 13; g.debugCam = c; const f = at || { x: c.x + Math.sin(c.yaw) * 300, z: c.z + Math.cos(c.yaw) * 300 }; if (g.world.focus) g.world.focus(f.x, f.z); const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden'; }, [cam, at]);
    await page.waitForTimeout(wait);
};
const unlook = (page) => page.evaluate(() => { const g = window.__NH; g.debugCam = null; const hud = document.getElementById('hud'); if (hud) hud.style.visibility = ''; });
try {
    o = await openCity(CITY, { width: 1280, height: 720 });
    const page = o.page;
    await play(page);
    // ---- what is there
    const s = await page.evaluate(() => {
        const g = window.__NH, A = g.airport, T = g.travel;
        if (!A) return null;
        const L = A.L, p0 = g.cities.points[0];
        return {
            name: L.name, runways: L.runways.map((r) => ({ ref: r.ref, len: Math.round(r.len) })), dataRunways: A.F.D.runways.length, stands: L.stands.length, gates: L.gates.length, links: L.links.length,
            parked: A.parked ? A.parked.length : 0, fence: A.fenceCount, tris: A.ground.geometry.attributes.position.count / 3, level: A.F.level,
            p0: p0 && { name: p0.name, x: Math.round(p0.x), z: Math.round(p0.z), runway: !!p0.runway, kerb: Math.hypot(p0.x - L.kerb.x, p0.z - L.kerb.z) < 1 }, craft: T && T.craftAt(p0),
            spawns: (g.fleet && g.fleet.rows ? g.fleet.rows : []).length, landmark: !!A.landmark, mover: !!A.train, kerb: L.kerb, hub: L.hub, tower: L.tower, ga: L.ga,
            box: { x0: A.F.x0, x1: A.F.x1, z0: A.F.z0, z1: A.F.z1 }, run0: L.runways[0], district: g.world.districtName(L.runways[0].cx, L.runways[0].cz),
        };
    });
    if (!s) { fail('no airport in this city'); throw new Error('stop'); }
    log(`${s.name}: ${s.runways.map((r) => `${r.ref} ${r.len} m`).join(', ')}; ${s.stands} airliners parked, ${s.gates} gates, ${s.links} links to the belt's streets, ${s.fence} fence posts, ${s.tris} ground triangles; level ${s.level} m; district ${s.district}`);
    log(`flight point 1: ${JSON.stringify(s.p0)}; landmark ${s.landmark}; people mover train ${s.mover}`);
    if (s.runways.length !== s.dataRunways || s.runways.length < 4) fail(`${s.runways.length} runways (the map has ${s.dataRunways})`);
    if (s.stands < 20) fail(`only ${s.stands} airliners at the gates`);
    if (!s.p0 || !s.p0.runway || !s.p0.kerb || s.p0.name !== s.name) fail('the first flight point is not the airport\'s kerb with its runway');
    if (CITY === 'losangeles' && !s.landmark) fail('no landmark in the middle of the terminals');
    // ---- pictures: the field from above, a runway's end, the terminals, the landmark
    const r = s.run0;
    await look(page, { x: s.hub.x - 1400, y: s.level + 900, z: s.hub.z + 1800, yaw: Math.atan2(1400, -1800), pitch: -0.42 }, 16000, s.hub);
    await shot(page, 'field');
    await look(page, { x: r.bx + r.dx * 40 - r.dz * 30, y: s.level + 14, z: r.bz + r.dz * 40 + r.dx * 30, yaw: Math.atan2(-r.dx, -r.dz) + 0.25, pitch: -0.12 }, 10000);
    await shot(page, 'runway_end');
    await look(page, { x: s.kerb.x + Math.sin(s.kerb.yaw) * -120, y: s.level + 40, z: s.kerb.z + Math.cos(s.kerb.yaw) * -120, yaw: s.kerb.yaw, pitch: -0.18 }, 10000);
    await shot(page, 'terminal');
    await look(page, { x: s.tower.x + 260, y: s.level + 70, z: s.tower.z + 260, yaw: Math.atan2(-260, -260), pitch: -0.12 }, 8000);
    await shot(page, 'tower');
    if (s.landmark) {
        const hb = await page.evaluate(() => window.__NH.airport.landmarkAt);
        await look(page, { x: hb.x + 110, y: s.level + 30, z: hb.z + 110, yaw: Math.atan2(-110, -110), pitch: 0.02 }, 8000);
        await shot(page, 'landmark');
    }
    await unlook(page);
    // ---- the schedule: six minutes of the airport's own clock, sampled
    const fl = await page.evaluate(() => {
        const A = window.__NH.airport, cam = window.__NH.camera, keep = cam.position.clone();
        cam.position.set(A.cx, 300, A.cz);
        const out = { rolledOff: 0, high: 0, samples: 0, lowOutside: 0 };
        for (let i = 0; i < 3600; i++) {
            A.update(0.1);
            for (const m of A.movers) {
                if (!m.on || !m.g.visible) continue;
                out.samples++;
                const p = m.g.position, h = p.y - A.F.level, r = m.r;
                // across the runway's line
                const ax = p.x - r.ax, az = p.z - r.az, along = ax * r.dx + az * r.dz, off = Math.abs(-ax * r.dz + az * r.dx);
                if (h < 1 && (off > r.w / 2 || along < -50 || along > r.len + 50)) out.rolledOff++;
                if (h > 300) out.high++;
                if (h < 20 && (along < -400 || along > r.len + 400)) out.lowOutside++;
            }
        }
        cam.position.copy(keep);
        return { ...out, ...A.stats };
    });
    log(`schedule over 360 s: ${fl.landings} landings, ${fl.takeoffs} take-offs, ${fl.samples} samples, ${fl.rolledOff} on the ground off a runway, ${fl.lowOutside} low outside the field`);
    if (fl.landings < 3 || fl.takeoffs < 3) fail('the aircraft did not land and take off on the schedule');
    if (fl.rolledOff || fl.lowOutside) fail('an aircraft was on the ground off a runway, or low outside the field');
    // a picture of a flight on its way
    {
        const p = await page.evaluate(() => { const A = window.__NH.airport; for (let i = 0; i < 1200; i++) { A.update(0.1); const m = A.movers.find((q) => q.on && q.kind === 'arrive' && q.u > -900 && q.u < 300); if (m) return { x: m.g.position.x, y: m.g.position.y, z: m.g.position.z, dx: m.r.dx, dz: m.r.dz, w: m.r.w }; } return null; });
        if (p) { await look(page, { x: p.x - p.dz * 160 - p.dx * 260, y: s.level + 10, z: p.z + p.dx * 160 - p.dz * 260, yaw: Math.atan2(p.x - (p.x - p.dz * 160 - p.dx * 260), p.z - (p.z + p.dx * 160 - p.dz * 260)), pitch: Math.atan2(p.y - s.level - 10, 300) }, 1200); await shot(page, 'landing'); await unlook(page); }
    }
    // ---- the flight scenes from the runway: a departure watched to its end, an arrival skipped
    for (const kind of ['depart', 'arrive']) {
        const t0 = Date.now();
        await page.evaluate((k) => { const g = window.__NH, T = g.travel, p = g.cities.points[0]; window.__scene = null; T.scene.play({ kind: k, point: p, craft: T.craftAt(p), title: 'test', sub: '', done: (full) => { window.__scene = { full }; } }); }, kind);
        let mid = null, maxT = 0, onRunway = 0, n = 0;
        for (let i = 0; i < 120; i++) {
            const q = await page.evaluate(() => { const S = window.__NH.travel.scene; if (!S.on) return null; const c = S.craft.position, r = S.rw; const ax = c.x - r.ax, az = c.z - r.az; return { t: S.t, craft: S.craftKind, h: c.y - r.y, off: Math.abs(-ax * r.dz + az * r.dx), along: ax * r.dx + az * r.dz, len: r.len, w: r.w }; });
            if (!q) break;
            n++; maxT = Math.max(maxT, q.t);
            if (q.off < q.w / 2 && q.along > 0 && q.along < q.len) onRunway++;
            if (!mid && q.t > (kind === 'depart' ? 3.5 : 4.6)) { mid = q; await shot(page, `scene_${kind}`); }
            if (kind === 'arrive' && q.t > 5.2) { await page.keyboard.press('Enter'); }
            await page.waitForTimeout(80);
        }
        const done = await page.evaluate(() => window.__scene);
        log(`${kind} scene: ${mid ? mid.craft : '?'} on the runway in ${onRunway} of ${n} samples; ran ${maxT.toFixed(1)} s (${((Date.now() - t0) / 1000).toFixed(1)} s of page time); ended ${JSON.stringify(done)}`);
        if (!mid || mid.craft !== 'liner') fail(`${kind}: not an airliner on the runway`);
        if (onRunway < n * 0.6) fail(`${kind}: the airliner was off the runway`);
        if (maxT > 8) fail(`${kind}: longer than 8 s`);
        if (!done) fail(`${kind}: the scene did not end`);
        if (kind === 'arrive' && done && done.full) fail('arrive: Enter did not skip the scene');
        await page.waitForTimeout(400);
    }
    // ---- the airside: standing in the middle of a runway brings the police
    const ps = await page.evaluate(() => {
        const g = window.__NH, A = g.airport, r = A.L.runways[0], x = r.cx, z = r.cz;
        if (g.mode === 'drive') g.exitVehicle();
        g.player.place(x, g.world.groundAt(x, z, 300), z, 0);
        const before = g.police ? g.police.wanted : 0;
        for (let i = 0; i < 20; i++) A.watch(0.25);
        const after = g.police ? g.police.wanted : 0;
        // and on the kerb: no police
        A.warned = false; A.airside = 0; if (g.crimes && g.crimes.clearWanted) g.crimes.clearWanted('test', {});
        g.player.place(A.L.kerb.x, g.world.groundAt(A.L.kerb.x, A.L.kerb.z, 300), A.L.kerb.z, 0);
        for (let i = 0; i < 20; i++) A.watch(0.25);
        return { before, after, kerb: g.police ? g.police.wanted : 0, ground: +(g.player.pos.y - A.F.level).toFixed(2) };
    });
    log(`airside: wanted ${ps.before} -> ${ps.after} on the runway; ${ps.kerb} at the kerb`);
    if (!(ps.after >= 1)) fail('nobody came for the player on the runway');
    if (ps.kerb > 0) fail('the police came for the player at the kerb');
    // ---- the small plane and the helicopter
    const ga = await page.evaluate(() => { const A = window.__NH.airport; return A.gaRows ? A.gaRows.map((r) => r.kind) : []; });
    log(`general aviation apron: ${ga.join(', ')}`);
    if (!ga.includes('plane') || !ga.includes('heli')) fail('no small plane and helicopter on the general aviation apron');
    // the picture at the kerb, in play
    await page.evaluate(() => { const g = window.__NH, k = g.airport.L.kerb; g.player.place(k.x, g.world.groundAt(k.x, k.z, 300), k.z, k.yaw + Math.PI); });
    await page.waitForTimeout(2500);
    await shot(page, 'kerb_play');
    if (o.errors.length) fail(`page errors: ${o.errors.slice(0, 4).join(' | ')}`);
} catch (e) { if (e.message !== 'stop') fail(e.stack || e.message); }
if (o) await o.browser.close();
console.log(code ? `[airports] ${CITY} FAILED` : `[airports] ${CITY} passed`);
process.exit(code);
