// Round 23: Atlanta's creeks and the Chattahoochee as water (world/cities/creeks.js, creekwater.js, creekbanks.js).
//   node web/build.mjs --lite && NH_CITY=atlanta node web/test/creeks.mjs
// Passes when: Peachtree, Proctor and Nancy Creek have water in their channels (the water over the channel's floor,
// under the banks); the water is never drawn on a road, and every road that crosses a creek keeps its ground (no hole,
// the road's height where it crosses); the bridge walls stand; the Chattahoochee is open water and a speedboat on it
// floats and runs; no page error. Pictures in web/test/shots/r23/airports/ (atlanta_creek_*.jpg, atlanta_river.jpg).
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openCity, play } from './lib/city.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const SHOTS = path.join(here, 'shots', 'r23', 'airports'); fs.mkdirSync(SHOTS, { recursive: true });
let code = 0, o = null;
const log = (...a) => console.log('[creeks]', ...a);
const fail = (m) => { console.log(`[creeks] FAIL ${m}`); code = 1; };
const look = async (page, cam, wait, name) => {
    await page.evaluate((c) => { const g = window.__NH; g.hour = 12; if (g.mode === 'drive') g.exitVehicle(true); const px = c.x + Math.sin(c.yaw) * 14, pz = c.z + Math.cos(c.yaw) * 14; g.player.place(px, g.world.groundAt(px, pz, 400), pz, 0); g.debugCam = c; if (g.world.focus) g.world.focus(c.x + Math.sin(c.yaw) * 120, c.z + Math.cos(c.yaw) * 120); const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden'; }, cam);
    await page.waitForTimeout(wait);
    await page.screenshot({ path: path.join(SHOTS, `atlanta_${name}.jpg`), quality: 82, type: 'jpeg' });
};
try {
    o = await openCity('atlanta', { width: 1280, height: 720 });
    const page = o.page;
    await play(page);
    const s = await page.evaluate(() => {
        const g = window.__NH, W = g.creeks, plan = g.world.plan;
        if (!W) return null;
        const lines = {};
        // every creek line: its wet samples (water drawn) against the ground and the roads
        let bedOk = 0, bedBad = 0, onRoad = 0, crossings = 0, holes = 0;
        const mods = window.__NH_CREEKS_LINES || null; void mods;
        for (const m of W.group.children) { const name = m.name.slice(6); lines[name] = (lines[name] || 0) + 1; }
        // the lines themselves come from the same module the water was made from
        const L = W.lines || [];
        return { stats: W.stats, lines, n: W.group.children.length };
    });
    if (!s) { fail('no creeks in Atlanta'); throw new Error('stop'); }
    log(`water: ${s.stats.pieces} pieces on ${s.stats.lines} lines, ${(s.stats.metres / 1000).toFixed(1)} km; ${Object.entries(s.lines).map(([k, v]) => `${k} ${v}`).join(', ')}`);
    for (const nm of ['Peachtree Creek', 'Proctor Creek', 'Nancy Creek']) if (!s.lines[nm]) fail(`no water on ${nm}`);
    if (s.stats.metres < 15000) fail('less than 15 km of creek water');
    // ---- each piece of water: over its channel's floor, under its banks; never on a road
    const c = await page.evaluate(() => {
        const g = window.__NH, plan = g.world.plan, W = g.creeks;
        let n = 0, over = 0, banks = 0, road = 0, samples = [];
        const v = new (g.camera.position.constructor)();
        for (const m of W.group.children) {
            const P = m.geometry.attributes.position;
            for (let i = 0; i < P.count; i += 2) {
                const x = (P.getX(i) + P.getX(i + 1)) / 2, z = (P.getZ(i) + P.getZ(i + 1)) / 2, y = P.getY(i);
                n++;
                if (plan.heightAt(x, z) < y - 0.3) over++;
                // the banks: 12 m out on both sides the ground stands over the water
                const dx = P.getX(i) - P.getX(i + 1), dz = P.getZ(i) - P.getZ(i + 1), l = Math.hypot(dx, dz) || 1;
                if (plan.heightAt(x + dx / l * 12, z + dz / l * 12) > y - 0.05 && plan.heightAt(x - dx / l * 12, z - dz / l * 12) > y - 0.05) banks++;
                const nr = plan.nearestRoad(x, z, 20, () => false);
                // (a deck high over the water is not on it: the water runs on under a bridge)
                if (nr && nr.dist < 3 && !nr.edge.span && !nr.edge.bridge) { road++; if (window.__road === undefined) window.__road = { x, z, y, ry: plan.roadHeightOnEdge(nr.edge, nr.x, nr.z), fw: !!nr.edge.fw, span: !!nr.edge.span }; }
                if (samples.length < 6 && i % 40 === 0 && /Peachtree Creek|Proctor|Nancy/.test(m.name)) samples.push({ x, z, y, name: m.name.slice(6) });
            }
        }
        void v;
        // the roads that cross: the road's own height and the ground under it
        const X = W.crossings || [];
        let holes = 0, walls = g.world.content.landmarks.creeks || null;
        for (const q of X) { const e = q.e, A = plan.nodes[e.a], B = plan.nodes[e.b], dx = B.x - A.x, dz = B.z - A.z, t = Math.max(0, Math.min(1, ((q.x - A.x) * dx + (q.z - A.z) * dz) / (dx * dx + dz * dz))); const px = A.x + dx * t, pz = A.z + dz * t; if (Math.abs(g.world.groundAt(px, pz, plan.roadHeightOnEdge(e, px, pz) + 1) - plan.roadHeightOnEdge(e, px, pz)) > 0.6) { holes++; if (!window.__hole) window.__hole = { px, pz, ground: g.world.groundAt(px, pz, plan.roadHeightOnEdge(e, px, pz) + 1), road: plan.roadHeightOnEdge(e, px, pz), fw: !!e.fw, span: !!e.span, tube: !!e.tube, cut: !!e.cut }; } }
        return { n, over, banks, road, holes, crossings: X.length, walls, samples, hole: window.__hole || null, road1: window.__road || null };
    });
    log(`samples ${c.n}: over the floor ${c.over}, under a bank ${c.banks}, on a road ${c.road}; ${c.crossings} roads cross, ${c.holes} with a hole; walls ${JSON.stringify(c.walls)}`);
    if (c.hole) log(`the hole: ${JSON.stringify(c.hole)}`);
    if (c.road1) log(`water on a road: ${JSON.stringify(c.road1)}`);
    if (c.over < c.n * 0.97) fail('the water is not over its channel\'s floor everywhere');
    if (c.banks < c.n * 0.97) fail('the water is not under its banks');
    if (c.road > 0) fail('water drawn on a road');
    if (c.holes > 0) fail('a road that crosses a creek has a hole');
    if (!c.walls || c.walls.walls < 10) fail('too few bridge walls');
    // ---- pictures of two creeks
    for (const [i, p] of c.samples.slice(0, 2).entries()) await look(page, { x: p.x + 26, y: p.y + 7, z: p.z + 26, yaw: Math.atan2(-26, -26), pitch: -0.25 }, 9000, `creek_${i + 1}`);
    // ---- the river and its boat
    const r = await page.evaluate(() => {
        const g = window.__NH, rows = g.creeks.boatRows || [];
        if (!rows.length) return null;
        const row = rows[0], sl = g.airsea && g.airsea.slots.find((s) => s.row.id === row.id);
        g.noDraw = true; g.clock.getDelta = () => 1 / 30;
        const run = (n, each) => { for (let i = 0; i < n; i++) { if (each && each(i) === true) return i; g.frame(); } return n; };
        if (g.mode === 'drive') g.exitVehicle(true);
        g.player.place(row.x + 40, g.world.groundAt(row.x + 40, row.z, 30), row.z, 0);
        run(90, () => !!(sl && sl.vehicle));
        if (sl && !sl.vehicle) g.fleet.spawn(sl);
        const v = sl && sl.vehicle;
        const open = g.fleet.openWater(row.x, row.z);
        if (!v) return { open, boat: false };
        g.enterVehicle(v);
        const K = g.input.keys; K.clear(); K.add('KeyW');
        const y0 = v.pos.y, deep = g.world.plan.heightAt(v.pos.x, v.pos.z); run(150); K.clear(); run(10);
        const res = { open, boat: true, speed: +v.speed.toFixed(1), y: +v.pos.y.toFixed(2), water: +g.world.waterLevelAt(v.pos.x, v.pos.z).toFixed(2), ground: +g.world.plan.heightAt(v.pos.x, v.pos.z).toFixed(2), x: v.pos.x, z: v.pos.z, yaw: v.yaw, y0, deep: +deep.toFixed(2) };
        g.noDraw = false; g.clock.getDelta = undefined; delete g.clock.getDelta;
        return res;
    });
    log(`river: ${JSON.stringify(r)}`);
    if (!r) fail('no boat on the river'); else {
        if (!r.open) fail('the river is not open water');
        if (!r.boat) fail('the boat was not made');
        else { if (!(r.speed > 8)) fail(`the boat did not run (${r.speed} m/s)`); if (Math.abs(r.y - r.water) > 1.2 || r.deep > -2) fail('the boat is not floating on deep water'); }
    }
    if (r && r.boat) await look(page, { x: r.x - Math.sin(r.yaw) * 30 + 8, y: 9, z: r.z - Math.cos(r.yaw) * 30 + 8, yaw: r.yaw, pitch: -0.15 }, 9000, 'river');
    if (o.errors.length) fail(`page errors: ${o.errors.slice(0, 4).join(' | ')}`);
} catch (e) { if (e.message !== 'stop') fail(e.stack || e.message); }
if (o) await o.browser.close();
console.log(code ? '[creeks] FAILED' : '[creeks] passed');
process.exit(code);
