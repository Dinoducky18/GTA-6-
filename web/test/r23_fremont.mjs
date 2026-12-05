// Round 23b (the west): Fremont Street in Las Vegas (world/cities/lasvegas/fremont.js, fremont_rt.js).
//   NH_HTML=<built file> timeout 2400 node web/test/r23_fremont.mjs
// Passes when:
//   - the street is there, with its fronts, on open ground: no road of the map crosses the street or its fronts
//   - the canopy: drawn near, its program reads no texture, the show changes with the clock, it is bright at night, and
//     at night (High) its lights are among the city-night lights offered under it
//   - closed to cars: in a minute of traffic no car of the traffic is on the street; the player's own car driven at the
//     bollards of the east end does not get onto the street
//   - the zip line: started at the foot of its tower, the player flies along under the canopy (high above the street,
//     going west) and is set down at the west end on the ground
//   - the casino floor: its tables and machines are the casino's (round 21), and a slot machine there is played
//   - at night people stand on the street and a street performer's scene (game/streetlife.js) plays there
//   - far away it costs nothing: with the camera 5 km off the canopy is not drawn and its clock stands still
//   - no page errors
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openCity, play } from './lib/city.mjs';
import { DRIVE } from './lib/drive.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, 'shots', 'r23', 'west'); fs.mkdirSync(OUT, { recursive: true });
let code = 0, o = null;
const fail = (m) => { console.log(`[r23_fremont] FAIL ${m}`); code = 1; };
const ok = (m) => console.log(`[r23_fremont] ok ${m}`);
const wait = (page, ms) => page.waitForTimeout(ms);
try {
    o = await openCity('lasvegas');
    const page = o.page;
    await play(page);
    await page.evaluate(() => { const g = window.__NH; g.settings.weather = 'clear'; g.ui.changed('weather'); Object.assign(g.settings, { quality: 'high' }); try { g.applySettings('quality'); } catch (e) { /* as it is */ } if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    const F = await page.evaluate(() => {
        const g = window.__NH, fr = g.lasvegas && g.lasvegas.fremont;
        if (!fr) return null;
        const s = fr.site, L = fr.layout, plan = g.world.plan;
        // roads over the street and its fronts
        let crossing = 0;
        for (let x = -L.HL; x <= L.HL; x += 8) for (let z = -L.HW - 30; z <= L.HW + 30; z += 6) { const nr = plan.nearestRoad(s.x + x, s.z + z, 12); if (nr && nr.dist < 4) crossing++; }
        const tex = Object.values(fr.mat.uniforms).filter((u) => u.value && u.value.isTexture).length;
        return { x: s.x, z: s.z, y: s.y, HL: L.HL, HW: L.HW, fronts: L.fronts.length, names: L.fronts.map((f) => f.name), crossing, tex, zip: L.zip, casino: L.casino, start: fr.start, views: L.views };
    });
    if (!F) throw new Error('no Fremont Street in the game (game.lasvegas.fremont)');
    console.log(`[r23_fremont] the street at (${Math.round(F.x)}, ${Math.round(F.z)}), ${F.HL * 2} m long; ${F.fronts} fronts: ${F.names.join(', ')}`);
    if (F.crossing) fail(`${F.crossing} points of the street are on a road`); else ok('no road on the street or its fronts');
    if (F.fronts < 12) fail(`only ${F.fronts} casino fronts`);
    if (F.tex) fail(`the canopy's program reads ${F.tex} texture(s)`); else ok('the canopy reads no texture');
    // ---- the canopy by day and at night; its light
    await page.evaluate((F) => { const g = window.__NH; if (g.mode === 'drive') g.exitVehicle(); g.player.place(F.x - 60, g.world.groundAt(F.x - 60, F.z, 1e9), F.z, 0); g.hour = 13; }, F);
    await wait(page, 5000);
    const day = await page.evaluate(() => { const fr = window.__NH.lasvegas.fremont; return { vis: fr.canopy.visible, bright: fr.mat.uniforms.uBright.value, a: fr.mat.uniforms.uA.value }; });
    await page.evaluate(() => { const fr = window.__NH.lasvegas.fremont; fr.time += 36; });
    await wait(page, 1500);
    const next = await page.evaluate(() => window.__NH.lasvegas.fremont.mat.uniforms.uA.value);
    if (!day.vis) fail('the canopy is not drawn from the street'); else ok(`the canopy is drawn (by day at ${day.bright.toFixed(2)})`);
    if (next === day.a) fail('the show does not change'); else ok(`the show changes (${day.a} -> ${next})`);
    await page.evaluate(() => { window.__NH.hour = 22.5; });
    await wait(page, 8000);
    const night = await page.evaluate((F) => {
        const g = window.__NH, fr = g.lasvegas.fremont, cn = g.cityNight;
        const out = { bright: fr.mat.uniforms.uBright.value, emit: fr.emit ? fr.emit.length : 0, cn: !!cn, on: cn ? cn.on : false, offered: 0 };
        if (cn && fr.emit) {
            const C = new Float32Array(13 * 16), D = new Float32Array(16), S = new Int32Array(16).fill(-1);
            const cam = { x: F.x - 60, y: F.y + 2, z: F.z };
            const n = cn.offer(C, D, S, 0, cam, 1, 16);
            for (let i = 0; i < n; i++) if (fr.emit.includes(cn.emitters[S[i]])) out.offered++;
        }
        return out;
    }, F);
    console.log(`[r23_fremont] at night: canopy ${night.bright.toFixed(2)}, ${night.emit} lights of the canopy, city night ${night.on ? 'on' : 'off'}, ${night.offered} of them offered under it`);
    if (!(night.bright > 1)) fail('the canopy is not bright at night');
    if (!night.offered) fail('the canopy does not light the street at night (city-night light path)'); else ok('the canopy lights the street at night');
    // ---- the crowd and the performers
    const crowd = await page.evaluate(async () => {
        const g = window.__NH, fr = g.lasvegas.fremont;
        await new Promise((r) => setTimeout(r, 9000));
        const S = g.streetlife, scenes = S ? S.active.filter((sc) => sc.site.offStreet).map((sc) => `${sc.kind} (${sc.act || ''}, ${sc.members.length} people)`) : [];
        return { n: fr.crowd.length, scenes };
    });
    console.log(`[r23_fremont] at night: ${crowd.n} people out on the street; performers: ${crowd.scenes.join(', ') || 'none'}`);
    if (crowd.n < 12) fail(`only ${crowd.n} people on the street at night`); else ok('a crowd at night');
    if (!crowd.scenes.length) fail('no street performer on the street'); else ok('a street performer plays');
    await page.evaluate((F) => { const g = window.__NH, V = F.views.street; g.debugCam = { x: V.x, y: V.y + 0.5, z: V.z, yaw: Math.PI / 2, pitch: 0.12 }; }, F);
    await wait(page, 3500);
    await page.screenshot({ path: path.join(OUT, 'lasvegas_test_fremont_night.jpg'), type: 'jpeg', quality: 80 });
    await page.evaluate(() => { window.__NH.debugCam = null; });
    // ---- the casino floor
    const cas = await page.evaluate(async (F) => {
        const g = window.__NH, C = g.casino;
        const mine = C.tables.filter((t) => t.site === 'lv_fremont');
        const slot = mine.find((t) => t.kind === 'slots');
        if (!slot) return { n: mine.length };
        g.player.place(slot.x, g.world.groundAt(slot.x, slot.z, slot.y + 2), slot.z, 0);
        await new Promise((r) => setTimeout(r, 1500));
        const near = C.near ? C.near.kind : null, m0 = g.money;
        g.money = Math.max(g.money, 500);
        const r = C.playSlots();
        return { n: mine.length, kinds: [...new Set(mine.map((t) => t.kind))], near, played: !!r };
    }, F);
    if (!cas.n) fail('the casino floor has no tables'); else if (!cas.played || cas.near !== 'slots') fail(`the casino floor: ${JSON.stringify(cas)}`); else ok(`the casino floor: ${cas.n} machines and tables (${cas.kinds.join(', ')}); a slot machine played`);
    // ---- closed to cars
    const traffic = await page.evaluate(async (F) => {
        const g = window.__NH; let seen = 0, max = 0;
        g.player.place(F.x, g.world.groundAt(F.x, F.z, 1e9), F.z, 0); g.hour = 18;
        for (let k = 0; k < 30; k++) {
            await new Promise((r) => setTimeout(r, 2000));
            const A = (g.traffic && g.traffic.agents) || []; max = Math.max(max, A.length);
            for (const a of A) { const p = Number.isFinite(a.x) ? a : (a.pos || (a.group && a.group.position)); if (p && Math.abs(p.x - F.x) < F.HL + 2 && Math.abs(p.z - F.z) < F.HW) seen++; }
        }
        return { seen, max };
    }, F);
    if (traffic.seen) fail(`${traffic.seen} times a car of the traffic was on the street`); else ok(`no traffic on the street (a minute, up to ${traffic.max} cars round)`);
    await page.evaluate(DRIVE);
    await page.evaluate((F) => { const D = window.__D; D.car(); D.fixedStep(30); D.follow([{ x: F.x + F.HL + 30, z: F.z + 1, cls: 1 }, { x: F.x + F.HL + 10, z: F.z + 1, cls: 1 }, { x: F.x, z: F.z + 1, cls: 1 }], 1.0); }, F);
    let deepest = 1e9;
    for (let k = 0; k < 18; k++) { await wait(page, 1000); const x = await page.evaluate(() => { const v = window.__NH.vehicle; return v ? v.pos.x : null; }); if (x !== null) deepest = Math.min(deepest, x); }
    await page.evaluate(() => { const D = window.__D; D.pts = null; D.fixedStep(0); const g = window.__NH; if (g.mode === 'drive') g.exitVehicle(); });
    if (deepest < F.x + F.HL - 3) fail(`the player's car got ${Math.round(F.x + F.HL - deepest)} m onto the street`); else ok(`the player's car is stopped at the end of the street (${(deepest - F.x - F.HL).toFixed(1)} m from its end)`);
    // ---- the zip line
    const zip = await page.evaluate(async (F) => {
        const g = window.__NH, fr = g.lasvegas.fremont, w = g.world;
        if (g.mode === 'drive') g.exitVehicle();
        g.player.place(F.start.x, w.groundAt(F.start.x, F.start.z, 1e9), F.start.z, 0);
        g.money = Math.max(g.money, 100);
        await new Promise((r) => setTimeout(r, 1200));
        g.input.edges.add('start');
        await new Promise((r) => setTimeout(r, 1500));
        const started = !!fr.ride, samples = [];
        for (let k = 0; k < 40 && fr.ride; k++) { await new Promise((r) => setTimeout(r, 1000)); const P = g.playerPos(); samples.push({ x: P.x, y: P.y, g: w.groundAt(P.x, P.z) }); }
        await new Promise((r) => setTimeout(r, 1500));
        const P = g.playerPos();
        return { started, samples, end: { x: P.x, y: P.y, g: w.groundAt(P.x, P.z, P.y + 1) }, rides: fr.done || 0 };
    }, F);
    const mid = zip.samples[Math.floor(zip.samples.length / 2)];
    if (!zip.started) fail('the zip line did not start at its tower');
    else if (!mid || mid.y - mid.g < 8 || !(zip.samples[zip.samples.length - 1].x < zip.samples[0].x - 200)) fail(`the ride: ${JSON.stringify(zip.samples.slice(0, 3))} ...`);
    else if (!zip.rides || Math.abs(zip.end.y - zip.end.g) > 0.8 || zip.end.x > F.x - F.HL + 30) fail(`not set down at the west end: ${JSON.stringify(zip.end)}`);
    else ok(`the zip line: ${zip.samples.length} s, ${Math.round(mid.y - mid.g)} m over the street half way, set down at the west end`);
    // ---- far away
    const far = await page.evaluate(async (F) => {
        const g = window.__NH, fr = g.lasvegas.fremont;
        g.debugCam = { x: F.x + 5000, y: 60, z: F.z + 3000, yaw: 0, pitch: 0 };
        await new Promise((r) => setTimeout(r, 1500));
        const t0 = fr.time; await new Promise((r) => setTimeout(r, 1500));
        const r = { vis: fr.canopy.visible, ran: fr.time !== t0 }; g.debugCam = null; return r;
    }, F);
    if (far.vis || far.ran) fail(`5 km away Fremont Street still runs: ${JSON.stringify(far)}`); else ok('far away Fremont Street costs nothing');
    if (o.errors.length) fail(`page errors: ${o.errors.slice(0, 4).join(' | ')}`);
} catch (e) { fail(String(e.message).split('\n').slice(0, 3).join(' ')); }
if (o) await o.browser.close();
console.log(code ? '[r23_fremont] FAILED' : '[r23_fremont] passed');
process.exit(code);
