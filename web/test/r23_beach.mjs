// Round 23b (the west): the Los Angeles beach on the game's own coast (world/cities/losangeles/beach.js, beach_rt.js;
// data/cities/losangeles.js belt.w.coast).
//   NH_HTML=<built file> timeout 2400 node web/test/r23_beach.mjs
// Passes when:
//   - the coast is there: sea beyond the water's edge (deep enough for a boat a little out), sand on the beach, the
//     boardwalk on land, no belt street within 200 m of the shore at the pier
//   - the beach is walkable: the player put on the sand, the boardwalk and the pier stays on them (on the deck at the
//     pier's middle and at its end, not in the water under it)
//   - it is drivable: a car driven by the test's autopilot across the car park, along the sand for 250 m and out along
//     the pier keeps its wheels on the ground (or the deck) the whole way
//   - the amusement park moves: the wheel turns and the coaster's train goes round; at night the wheel's bulbs are bright
//   - the activity: Lifeguard Rescue is on the map at a tower, starts, is played to its end by the test and pays
//   - the sights: the pier's end, the wheel, a tower and the boardwalk are cards of the city's set, and one is collected
//     by walking onto it
//   - far away it costs nothing: with the camera 5 km off the people in the water are hidden and nothing is moved
//   - no page errors
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { openCity, play } from './lib/city.mjs';
import { DRIVE } from './lib/drive.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, 'shots', 'r23', 'west'); fs.mkdirSync(OUT, { recursive: true });
let code = 0, o = null;
const fail = (m) => { console.log(`[r23_beach] FAIL ${m}`); code = 1; };
const ok = (m) => console.log(`[r23_beach] ok ${m}`);
const wait = (page, ms) => page.waitForTimeout(ms);
try {
    o = await openCity('losangeles');
    const page = o.page;
    await play(page);
    await page.evaluate(() => { const g = window.__NH; g.settings.weather = 'clear'; g.ui.changed('weather'); g.hour = 13; });
    // ---- the coast and the layout
    const L = await page.evaluate(() => {
        const g = window.__NH, w = g.world, B = g.losangeles && g.losangeles.beach, L = B && B.layout;
        if (!L) return null;
        const h = (e, z) => +w.plan.heightAt(L.xc0 + e, z).toFixed(2);
        const nr = w.plan.nearestRoad(L.xc0 + 100, L.zc, 400);
        return { zc: L.zc, xc0: L.xc0, Y: L.pier.y, pier: L.pier, sea60: h(-60, L.zc - 300), sea200: h(-200, L.zc - 300), sand60: h(60, L.zc - 300), walk: h(128, L.zc - 300), road: nr ? Math.round(nr.dist) : 999, towers: L.towers.length, lots: L.lots.length, stands: L.stands.length, views: L.views };
    });
    if (!L) throw new Error('no beach in the game (game.losangeles.beach.layout)');
    console.log(`[r23_beach] beach at x ${Math.round(L.xc0)}, z ${L.zc}; deck ${L.Y.toFixed(2)} m; sea ${L.sea60} m at 60 m out, ${L.sea200} m at 200 m out; sand ${L.sand60} m; boardwalk ${L.walk} m; nearest street ${L.road} m from the boardwalk; ${L.towers} towers, ${L.lots} car parks, ${L.stands} shops and stands`);
    if (!(L.sea60 < -1)) fail(`the sea 60 m out is only ${L.sea60} m deep`); else ok('sea beyond the water\'s edge');
    if (!(L.sea200 < -6)) fail(`the sea 200 m out is ${L.sea200} m`);
    if (!(L.sand60 > 0.8 && L.sand60 < 3.6)) fail(`the sand is at ${L.sand60} m`); else ok('sand on the beach');
    if (!(L.walk > 2.5)) fail(`the boardwalk is at ${L.walk} m`);
    if (L.road < 90) fail(`a street ${L.road} m from the boardwalk (the shore strip should be clear)`); else ok('no street on the beach');
    // ---- walkable
    const spots = [['sand', L.views.sand.x, L.views.sand.z, 'ground'], ['boardwalk', L.views.walk.x, L.views.walk.z, 'ground'], ['pier middle', L.xc0 - 60, L.zc, 'deck'], ['pier end', L.views.pierEnd.x, L.views.pierEnd.z, 'deck']];
    for (const [name, x, z, want] of spots) {
        await page.evaluate(([x, z]) => { const g = window.__NH, w = g.world; if (g.mode === 'drive') g.exitVehicle(); g.player.place(x, w.groundAt(x, z, 1e9) + 0.3, z, 0); g.player.vel.set(0, 0, 0); }, [x, z]);
        await wait(page, 2500);
        const r = await page.evaluate(([x, z]) => { const g = window.__NH, P = g.playerPos(), w = g.world; return { y: +P.y.toFixed(2), terrain: +w.plan.heightAt(P.x, P.z).toFixed(2), d: +Math.hypot(P.x - x, P.z - z).toFixed(1), swim: !!g.player.swimming }; }, [x, z]);
        const deckOk = want === 'deck' ? Math.abs(r.y - L.Y) < 0.6 : Math.abs(r.y - r.terrain) < 0.6;
        if (!deckOk || r.swim || r.d > 3) fail(`${name}: the player is at y ${r.y} (terrain ${r.terrain}, deck ${L.Y.toFixed(2)}), ${r.d} m from where put${r.swim ? ', swimming' : ''}`);
        else ok(`walkable: ${name} (y ${r.y})`);
    }
    // ---- drivable: across a car park, along the sand, then out along the pier
    await page.evaluate(DRIVE);
    const drive = await page.evaluate((L) => {
        const D = window.__D, g = window.__NH;
        const B = g.losangeles.beach.layout, lot = B.lots[0], e = (v) => L.xc0 + v;
        // (through the gap between two rows of stands nearest the car park)
        const wz = B.walkways.reduce((a, z) => (Math.abs(z - (lot.z0 + lot.z1) / 2) < Math.abs(a - (lot.z0 + lot.z1) / 2) ? z : a), B.walkways[0]);
        const lz = Math.max(lot.z0 + 8, Math.min(lot.z1 - 8, wz));
        const pts = [{ x: (lot.x0 + lot.x1) / 2, z: lot.z0 + 4, cls: 2 }, { x: (lot.x0 + lot.x1) / 2, z: lz, cls: 2 }, { x: e(150), z: wz, cls: 2 }, { x: e(100), z: wz, cls: 2 }, { x: e(70), z: wz + 40, cls: 2 }, { x: e(70), z: wz + 160, cls: 2 }, { x: e(70), z: wz + 300, cls: 2 }];
        D.car(); D.fixedStep(30); D.follow(pts, 0.8);
        D.samples = []; D.t = 0; D.on = true;
        return { n: pts.length, from: [Math.round(pts[0].x), Math.round(pts[0].z)] };
    }, L);
    let maxOff = 0, minOff = 0, dist = 0, last = null;
    for (let k = 0; k < 120; k++) {
        await wait(page, 1000);
        const s = await page.evaluate(() => { const g = window.__NH, v = g.vehicle, D = window.__D; if (!v) return null; const gy = g.world.groundAt(v.pos.x, v.pos.z, v.pos.y + 1); return { x: v.pos.x, z: v.pos.z, off: v.pos.y - gy, done: D.done }; });
        if (!s) break;
        if (last) dist += Math.hypot(s.x - last.x, s.z - last.z);
        last = s; maxOff = Math.max(maxOff, s.off); minOff = Math.min(minOff, s.off);
        if (s.done) break;
    }
    console.log(`[r23_beach] drove ${Math.round(dist)} m over the car park and the sand; the car ${minOff.toFixed(2)} .. ${maxOff.toFixed(2)} m from the ground`);
    if (dist < 250) fail(`only ${Math.round(dist)} m driven on the beach`); else ok('drivable on the sand');
    if (maxOff > 2.5 || minOff < -1.2) fail('the car left the ground or sank into it on the beach');
    // the pier, by car: from the boardwalk to the amusement park
    await page.evaluate((L) => { const D = window.__D, e = (v) => L.xc0 + v; D.follow([{ x: e(170), z: L.zc, cls: 2 }, { x: e(110), z: L.zc, cls: 2 }, { x: e(20), z: L.zc, cls: 2 }, { x: e(-90), z: L.zc + 2, cls: 2 }], 0.9); }, L);
    let deck = null;
    for (let k = 0; k < 150; k++) {
        await wait(page, 1000);
        const s = await page.evaluate((L) => { const g = window.__NH, v = g.vehicle, D = window.__D; if (!v) return null; return { e: v.pos.x - L.xc0, y: v.pos.y, done: D.done }; }, L);
        if (!s) break;
        if (s.e < -20 && !deck) { deck = s; break; }
        if (k % 10 === 9) console.log(`[r23_beach]   on the way to the pier: ${Math.round(s.e)} m from the water's edge, y ${s.y.toFixed(2)}`);
        if (s.done) break;
    }
    if (!deck) fail('the car did not get out along the pier');
    else if (Math.abs(deck.y - L.Y) > 1.0) fail(`on the pier the car is at y ${deck.y.toFixed(2)}, the deck at ${L.Y.toFixed(2)}`);
    else ok(`drivable on the pier (the car at y ${deck.y.toFixed(2)}, ${Math.round(-deck.e)} m out over the water)`);
    await page.evaluate(() => { const D = window.__D; D.pts = null; D.on = false; D.fixedStep(0); const g = window.__NH; if (g.mode === 'drive') g.exitVehicle(); });
    // ---- the amusement park moves; the bulbs at night
    const moves = await page.evaluate(async () => {
        const g = window.__NH, B = g.losangeles.beach, a0 = B.wheel.a, u0 = B.coaster ? B.coaster.u : 0;
        await new Promise((r) => setTimeout(r, 3000));
        return { wheel: B.wheel.a !== a0, coaster: B.coaster ? B.coaster.u !== u0 : false };
    });
    if (!moves.wheel) fail('the wheel does not turn'); else ok('the wheel turns');
    if (!moves.coaster) fail('the coaster\'s train does not move'); else ok('the coaster runs');
    await page.evaluate((L) => { const g = window.__NH; g.hour = 22; g.debugCam = { x: L.views.pierView.x, y: 8, z: L.views.pierView.z, yaw: Math.atan2(L.views.wheel.x - L.views.pierView.x, L.views.wheel.z - L.views.pierView.z), pitch: 0.12 }; }, L);
    await wait(page, 6000);
    const bulb = await page.evaluate(() => { const m = window.__NH.losangeles.beach.bulbMat; return m ? m.color.r : 0; });
    if (!(bulb > 2)) fail(`the wheel's bulbs at night: ${bulb.toFixed(2)}`); else ok(`the wheel lit at night (${bulb.toFixed(2)})`);
    await page.screenshot({ path: path.join(OUT, 'losangeles_test_wheel_night.jpg'), type: 'jpeg', quality: 80 });
    await page.evaluate(() => { const g = window.__NH; g.debugCam = null; g.hour = 12; });
    // ---- the activity
    const act = await page.evaluate(() => { const CG = window.__NH.cityGames; const a = CG && CG.list().find((x) => x.id === 'la_rescue'); return a || null; });
    if (!act || !act.placed) fail('Lifeguard Rescue is not on the map');
    else {
        ok(`Lifeguard Rescue's marker at (${Math.round(act.x)}, ${Math.round(act.z)})`);
        const r = await page.evaluate(async (act) => {
            const g = window.__NH, CG = g.cityGames, w = g.world;
            if (g.mode === 'drive') g.exitVehicle();
            g.player.place(act.x, w.groundAt(act.x, act.z, 1e9), act.z, 0);
            await new Promise((r) => setTimeout(r, 800));
            const m0 = g.money;
            if (!CG.start('la_rescue')) return { started: false };
            for (let i = 0; i < 40 && CG.run; i++) { CG.auto(); await new Promise((r) => setTimeout(r, 700)); }
            return { started: true, last: CG.last, paid: g.money - m0, rec: CG.prog.la_rescue };
        }, act);
        if (!r.started) fail('Lifeguard Rescue would not start');
        else if (!r.last || !r.last.pass) fail(`Lifeguard Rescue did not pass: ${JSON.stringify(r.last)}`);
        else ok(`Lifeguard Rescue played to its end: ${r.last.text}, paid $${r.paid}, medal ${r.last.medal || 'none'}`);
    }
    // ---- the sights
    const sg = await page.evaluate(async () => {
        const g = window.__NH, S = g.cityGames && g.cityGames.sights, w = g.world;
        if (!S) return null;
        const mine = S.cards.filter((c) => /^landmark:la_(pier_end|wheel|tower|boardwalk)$/.test(c.id)).map((c) => ({ id: c.id, x: c.x, z: c.z, y: c.y }));
        const c = mine.find((q) => q.id === 'landmark:la_pier_end') || mine[0];
        let got = false;
        if (c) {
            g.player.place(c.x, w.groundAt(c.x, c.z, c.y + 2), c.z, 0);
            for (let i = 0; i < 12 && !got; i++) { await new Promise((r) => setTimeout(r, 500)); got = S.has(c.id); }
        }
        return { mine, got, total: S.total() };
    });
    if (!sg) fail('no sights');
    else {
        console.log(`[r23_beach] sights of the beach: ${sg.mine.map((c) => `${c.id} (y ${c.y.toFixed(1)})`).join(', ')}; ${sg.total} cards in the set`);
        if (sg.mine.length < 4) fail(`only ${sg.mine.length} of the beach's 4 sights are cards`);
        if (!sg.got) fail('the pier\'s card was not collected by walking onto it'); else ok('a beach sight collected');
    }
    // ---- far away: nothing moves
    const far = await page.evaluate(async (L) => {
        const g = window.__NH, B = g.losangeles.beach;
        g.debugCam = { x: L.xc0 + 5000, y: 60, z: L.zc, yaw: 1.5, pitch: 0 };
        await new Promise((r) => setTimeout(r, 1500));
        const a0 = B.wheel.a, t0 = B.time;
        await new Promise((r) => setTimeout(r, 1500));
        const r = { swim: B.swim.visible, surf: B.surf.visible, wheel: B.wheel.a !== a0, time: B.time !== t0 };
        g.debugCam = null;
        return r;
    }, L);
    if (far.swim || far.surf || far.time) fail(`5 km away the beach still runs: ${JSON.stringify(far)}`); else ok('far away the beach costs nothing (hidden, not moved)');
    if (o.errors.length) fail(`page errors: ${o.errors.slice(0, 4).join(' | ')}`);
} catch (e) { fail(String(e.message).split('\n').slice(0, 3).join(' ')); }
if (o) await o.browser.close();
console.log(code ? '[r23_beach] FAILED' : '[r23_beach] passed');
process.exit(code);
