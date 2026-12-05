// Round 23: the airports of the cities, in node.js (no browser): the plan and the static content as the game makes them.
//   node web/test/airports.test.mjs [--city atlanta|losangeles]
// For each city with an airport (data/cities/<id>.js `airport`): every runway of its map data is there; the field is level
// along every runway (within 0.3 m) and no street of the plan crosses the fence; nothing stands on a runway or its strip
// (no building, landmark piece, solid box, post, tree, prop or parked car within the runway's half width and 20 m); the
// airport's own buildings stand inside the fence; there are airliners at the stands, a control tower and the departures
// kerb, at a street of the airport that leads to the belt's streets.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (p) => pathToFileURL(path.join(here, '..', 'src', p)).href;
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
if (!process.env.NH_AIR_CHILD) {
    let code = 0;
    for (const id of ['atlanta', 'losangeles']) {
        if (arg('city', '') && arg('city', '') !== id) continue;
        const r = spawnSync(process.execPath, ['--max-old-space-size=8000', '--import', pathToFileURL(path.join(here, 'lib', 'three-node.mjs')).href, fileURLToPath(import.meta.url)], { env: { ...process.env, NH_AIR_CHILD: id }, stdio: 'inherit' });
        if (r.status !== 0) code = 1;
    }
    console.log(code ? '[airports] FAILED' : '[airports] all checks passed');
    process.exit(code);
}
const id = process.env.NH_AIR_CHILD;
globalThis.__NH_FORCE_CITY = id;
let fails = 0;
const check = (ok, m) => { if (!ok) { console.log(`[airports] ${id} FAIL ${m}`); fails++; } };
const P = await import(src('world/plan.js'));
const { populate } = await import(src('world/lots.js'));
const AF = await import(src('world/cities/airfield.js'));
const t0 = Date.now();
const plan = new P.Plan(1); plan.build();
const C = populate(plan, 1, { treeDensity: 1 });
const F = AF.FIELDS[0];
check(!!F, 'no airport field'); if (!F) process.exit(1);
const L = (C.airports || [])[0];
check(!!L, 'the airport was not built'); if (!L) process.exit(1);
console.log(`[airports] ${id}: ${L.name}: ${L.runways.map((r) => `${r.ref} ${Math.round(r.len)} m`).join(', ')}; ${L.stands.length} stands, ${L.terminals.reduce((a, t) => a + t.b.length, 0)} terminal boxes, ${L.garages.length} garages, ${L.hangars.length} hangars; tower ${Math.round(L.tower.h)} m; level ${F.level} m; plan ${((Date.now() - t0) / 1000).toFixed(1)} s`);
check(L.runways.length === F.D.runways.length && L.runways.length >= 4, `${L.runways.length} runways of ${F.D.runways.length}`);
// level along each runway
let worst = 0;
for (const r of L.runways) for (let t = 0; t <= r.len; t += 50) for (const s of [-r.w / 2, 0, r.w / 2]) { const x = r.ax + r.dx * t - r.dz * s, z = r.az + r.dz * t + r.dx * s; worst = Math.max(worst, Math.abs(plan.heightAt(x, z) - F.level)); }
console.log(`[airports] ${id}: the runways are level within ${worst.toFixed(2)} m`);
check(worst < 0.3, 'a runway is not level');
// no street through the fence
let through = 0;
for (const e of plan.edges) { const A = plan.nodes[e.a], B = plan.nodes[e.b]; for (let t = 0; t <= 1; t += 0.25) { const x = A.x + (B.x - A.x) * t, z = A.z + (B.z - A.z) * t; if (F.dist(x, z) > 10) { through++; break; } } }
check(through === 0, `${through} streets inside the fence`);
// nothing on a runway or its strip: the static content and every chunk round the field
const onRunway = (x, z, m = 20) => L.onRunway(x, z, m);
const chunks = [];
for (let cz = Math.floor(F.z0 / 200); cz <= Math.floor(F.z1 / 200); cz++) for (let cx = Math.floor(F.x0 / 200); cx <= Math.floor(F.x1 / 200); cx++) { if (!C.chunkHasLand(cx, cz)) continue; const ch = C.newChunk(cx, cz); for (let k = 0; k < 20000; k++) if (C.stepChunk(ch)) break; chunks.push(ch); }
const bad = {};
const hit = (kind, o, x, z, r = 0) => { if (onRunway(x, z, 20 + r)) { bad[kind] = (bad[kind] || 0) + 1; if (bad[kind] < 3) console.log(`[airports] ${id}    ${kind} at (${Math.round(x)}, ${Math.round(z)})`); } };
for (const S of [C, ...chunks]) {
    for (const b of S.boxes || []) hit('building', b, b.x, b.z, Math.max(b.w, b.d) / 2);
    for (const b of S.plain || []) if (b.h > 0.4) hit('solid piece', b, b.x, b.z, Math.max(b.w, b.d) / 2);
    for (const b of S.cyl || []) hit('post or drum', b, b.x, b.z, b.r);
    for (const t of S.trees || []) hit('tree', t, t.x, t.z);
    for (const p of S.props || []) if (p.type !== 16) hit('prop', p, p.x, p.z);      // (16: the runway's own edge lights)
    for (const p of S.parked || []) hit('parked car', p, p.x, p.z);
}
const nBad = Object.values(bad).reduce((a, b) => a + b, 0);
console.log(`[airports] ${id}: on a runway or its strip: ${nBad ? JSON.stringify(bad) : 'nothing'}`);
check(nBad === 0, 'something stands on a runway');
// the airport's own buildings inside the fence; stands, tower, kerb
for (const list of [L.terminals, L.hangars, L.sheds]) for (const o of list) for (const b of o.b) check(F.dist(b[0], b[1]) > 0, `a building of the airport outside the fence at (${Math.round(b[0])}, ${Math.round(b[1])})`);
check(L.garages.length >= 3, `only ${L.garages.length} parking decks`);
check(L.stands.length >= 20, `only ${L.stands.length} stands`);
check(L.tower && F.dist(L.tower.x, L.tower.z) > 0 && !onRunway(L.tower.x, L.tower.z, 60), 'no control tower clear of the runways inside the fence');
check(L.kerb && L.kerb.road, 'no departures kerb on an airport road');
check(L.links.length >= 1, 'no road of the airport leads to the belt\'s streets');
console.log(fails ? `[airports] ${id} FAILED (${fails})` : `[airports] ${id} passed`);
process.exit(fails ? 1 : 0);
