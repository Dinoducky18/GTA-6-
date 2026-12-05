// A drive through a city (round 21): about 3 km along its streets from where a new game starts.
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html NH_CITY=newyork node web/test/city_tour.mjs [--km 3]
// The player's car is carried along a route of the road plan at 54 km/h (the helper of the round 20
// drives, test/lib/drive.mjs: the game runs at a fixed 30 steps a second of game time, and with software
// drawing only every 5th frame is drawn, --draw 1 for every frame). Twice a second
// of game time the test notes: the ground under the car (never water, never a hole: rays through the
// lower half of the picture must hit ground, road or water that is drawn), the buildings built round
// it, the traffic cars and the people on foot, the district and street. It prints the script time per
// frame (median, 95th percentile, worst) and takes pictures along the way into
// web/test/shots/r21/<city>/tour_<n>.jpg.
// Fails when: the car is ever more than 1.5 m off the ground or over water; more than 2 % of the
// ground rays hit nothing; no buildings, no traffic or no people were seen; a page error.
import path from 'node:path';
import { CITY, openCity, play, info, shotDir } from './lib/city.mjs';
import { DRIVE } from './lib/drive.mjs';

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const KM = +arg('km', 3);
let code = 0, o = null;
const fail = (m) => { console.log(`[city_tour] FAIL ${m}`); code = 1; };
try {
    o = await openCity(CITY);
    const page = o.page;
    await play(page);
    await page.evaluate(DRIVE);
    const start = await info(page);
    const route = await page.evaluate(([km, DRAW]) => {
        const D = window.__D, g = window.__NH;
        D.car();
        const x0 = g.vehicle.pos.x, z0 = g.vehicle.pos.z;
        const pts = D.route((nd, l) => (l < km * 900 ? -1 : Math.hypot(nd.x - x0, nd.z - z0) - Math.abs(l - km * 1000) * 0.5), km * 1100);
        if (!pts) return null;
        D.fixedStep(30); D.record(DRAW); D.rail(pts, 15); D.on = true;
        D.samples = []; D.t = 0;
        D.onFrame = () => {
            D.t += 1 / 30; if (D.t < 0.5) return; D.t = 0;
            const v = g.vehicle; if (!v) return;
            const w = g.world, x = v.pos.x, z = v.pos.z, gy = w.groundAt(x, z, v.pos.y + 1);      // (round 22: the ground at the car's own level, not a deck that passes over it)
            const c = D.groundCheck(600, 7, 4);
            let boxes = 0; const B = w.content.boxes; for (let k = 0; k < B.length; k++) { const b = B[k], dx = b.x - x, dz = b.z - z; if (dx * dx + dz * dz < 250 * 250) boxes++; }
            D.samples.push({ s: Math.round(D.railS), off: +(v.pos.y - gy).toFixed(2), gy: +gy.toFixed(1), water: w.plan.heightAt(x, z) < -0.3 && gy < 0.2, rays: c.rays, holes: c.holes, boxes, cars: g.traffic.agents.length, peds: g.peds.list.length, d: w.districtName(x, z) });
        };
        return { n: pts.length, len: Math.round(pts.length_m) };
    }, [KM, +arg('draw', 5)]);
    if (!route) throw new Error('no route from the start');
    console.log(`[city_tour] ${CITY}: from ${start.district} (${start.x}, ${start.z}), a route of ${route.len} m over ${route.n} points`);
    let shot = 0, lastS = -1e9;
    for (let k = 0; k < 1200; k++) {
        await page.waitForTimeout(1500);
        const st = await page.evaluate(() => ({ done: window.__D.done, s: Math.round(window.__D.railS), state: window.__NH.state }));
        if (st.s - lastS > route.len / 4.2) { lastS = st.s; await page.screenshot({ path: path.join(shotDir(), `tour_${++shot}.jpg`), type: 'jpeg', quality: 80 }); }
        if (st.done || st.state !== 'playing') break;
    }
    const r = await page.evaluate(() => { const D = window.__D; D.on = false; D.onFrame = null; return { samples: D.samples, rows: D.rows, outs: D.outs || 0, repairs: D.repairs || 0, s: Math.round(D.railS) }; });
    const S = r.samples;
    const script = []; for (let i = 0; i < r.rows.length; i += 5) script.push(r.rows[i]);
    script.sort((a, b) => a - b);
    const q = (p) => (script.length ? script[Math.min(script.length - 1, Math.floor(script.length * p))].toFixed(1) : 'n/a');
    const rays = S.reduce((a, s) => a + s.rays, 0), holes = S.reduce((a, s) => a + s.holes, 0);
    const maxOff = Math.max(...S.map((s) => Math.abs(s.off))), wet = S.filter((s) => s.water).length;
    const districts = [...new Set(S.map((s) => s.d))];
    console.log(`[city_tour] driven ${r.s} m in ${S.length} samples; districts: ${districts.join(', ')}`);
    console.log(`[city_tour] ground: car at most ${maxOff.toFixed(2)} m off it, ${wet} samples over water, ${holes} of ${rays} ground rays hit nothing (${(100 * holes / Math.max(1, rays)).toFixed(2)} %)`);
    console.log(`[city_tour] buildings within 250 m: ${Math.min(...S.map((s) => s.boxes))} to ${Math.max(...S.map((s) => s.boxes))}; traffic cars ${Math.min(...S.map((s) => s.cars))} to ${Math.max(...S.map((s) => s.cars))}; people ${Math.min(...S.map((s) => s.peds))} to ${Math.max(...S.map((s) => s.peds))}`);
    console.log(`[city_tour] script time per frame (software drawing, ${script.length} frames): median ${q(0.5)} ms, 95 % ${q(0.95)} ms, worst ${q(1)} ms; thrown out of the car ${r.outs}, repairs ${r.repairs}`);
    if (r.s < route.len * 0.9) fail(`only ${r.s} m of ${route.len} m driven`);
    if (maxOff > 1.5) fail(`the car was ${maxOff.toFixed(2)} m off the ground`);
    if (wet) fail(`${wet} samples over water`);
    if (holes > rays * 0.02) fail('holes in the ground');
    if (Math.max(...S.map((s) => s.boxes)) < 10) fail('no buildings');
    if (Math.max(...S.map((s) => s.cars)) < 1) fail('no traffic');
    if (Math.max(...S.map((s) => s.peds)) < 1) fail('no people');
} catch (e) { console.log(`[city_tour] ${String(e.message).split('\n').slice(0, 3).join(' ')}`); code = 1; }
if (o) { if (o.errors.length) { console.log(`[city_tour] page errors (${o.errors.length}): ${o.errors.slice(0, 6).join(' | ')}`); code = 1; } await o.browser.close(); }
console.log(code ? '[city_tour] FAILED' : '[city_tour] passed');
process.exit(code);
