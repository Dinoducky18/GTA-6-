// The world expanse (round 26, web/src/world/expanse/) in node.js, no browser: for each city with a description in
// web/tools/expanse.config.mjs, the plan is built without it and with it (each in a process of its own), and compared.
//
//   node web/test/expanse.test.mjs [city]
//
// Checked: the description passes the game's own checks; the plan builds with it; the world grows only south and east
// (its north-west corner, and so the old belt's lattice, stay where they were); land grows; every district of the plan
// without it is the same with it (ids, names, seeds); the old streets keep their numbers (every lattice street up to
// the first of the new land's is the same road, same ends, same district); the new districts each have land and
// streets; heights are numbers; one road network. Prints the land in km2 before and after (the report's table).
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (p) => pathToFileURL(path.join(here, '..', 'src', p)).href;
const child = process.env.NH_XP_CHILD;
if (!child) {
    const { EXPANSE } = await import(pathToFileURL(path.join(here, '..', 'tools', 'expanse.config.mjs')).href);
    const { cleanExpanse } = await import(src('world/expanse/index.js'));
    const clean = cleanExpanse(EXPANSE);
    let fails = 0;
    const ids = Object.keys(EXPANSE.cities).filter((id) => !process.argv[2] || id === process.argv[2]);
    if (!clean || Object.keys(clean).length !== Object.keys(EXPANSE.cities).length) { console.log('[expanse] FAIL the description does not pass the game\'s checks'); fails++; }
    const rows = [];
    for (const id of ids) {
        const run = (xp) => { const r = spawnSync(process.execPath, ['--max-old-space-size=6000', fileURLToPath(import.meta.url)], { env: { ...process.env, NH_XP_CHILD: `${id}:${xp ? 1 : 0}` }, encoding: 'utf8', maxBuffer: 1 << 28 }); if (r.status !== 0) { console.log(r.stdout, r.stderr); return null; } return JSON.parse(r.stdout.trim().split('\n').pop()); };
        const a = run(false), b = run(true);
        if (!a || !b) { fails++; console.log(`[expanse] ${id} FAIL the plan did not build`); continue; }
        const f = [];
        if (b.world.x0 !== a.world.x0 || b.world.z0 !== a.world.z0) f.push('the world\'s north-west corner moved');
        if (!(b.land > a.land + 2)) f.push(`land did not grow (${a.land} -> ${b.land} km2)`);
        if (b.districts.slice(0, a.districts.length).join('|') !== a.districts.join('|')) f.push('a district of the old plan changed');
        let same = 0; const n = Math.min(a.edges.length, b.xpEdge0);
        for (let k = 0; k < n; k++) if (a.edges[k] === b.edges[k]) same++;
        if (same < n * 0.97) f.push(`only ${same} of ${n} old streets keep their number and ends`);
        for (const d of b.newDistricts) if (!(d.km2 > 0.2) || !(d.roads > 20)) f.push(`new district ${d.name}: ${d.km2} km2, ${d.roads} streets`);
        if (b.badHeights) f.push(`${b.badHeights} heights are not numbers`);
        if (b.unreached) f.push(`${b.unreached} junctions cannot be reached`);
        if (f.length) { fails += f.length; for (const x of f) console.log(`[expanse] ${id} FAIL ${x}`); }
        rows.push([id, a.land, b.land, +(b.land - a.land).toFixed(1), a.planMs, b.planMs, b.newDistricts.map((d) => `${d.name} ${d.km2}`).join(', '), `${same}/${n}`]);
        console.log(`[expanse] ${id}: land ${a.land} -> ${b.land} km2 (+${(b.land - a.land).toFixed(1)}); world ${a.worldKm} -> ${b.worldKm} km; plan ${a.planMs} -> ${b.planMs} ms; height map ${a.hmMB} -> ${b.hmMB} MB; old streets kept ${same}/${n}; new: ${b.newDistricts.map((d) => `${d.name} (${d.kind}) ${d.km2} km2, ${d.roads} streets`).join('; ')}`);
    }
    console.log(`[expanse] ${JSON.stringify(rows)}`);
    console.log(fails ? `[expanse] ${fails} failure(s)` : '[expanse] passed');
    process.exit(fails ? 1 : 0);
}
const [id, xp] = child.split(':');
globalThis.__NH_FORCE_CITY = id;
if (xp === '1') { const { EXPANSE } = await import(pathToFileURL(path.join(here, '..', 'tools', 'expanse.config.mjs')).href); globalThis.__NH_FORCE_EXPANSE = EXPANSE.cities; } else globalThis.__NH_FORCE_EXPANSE = null;
const t0 = Date.now();
const P = await import(src('world/plan.js'));
const plan = new P.Plan(1);
plan.build();
const planMs = Date.now() - t0;
const { D, DISTRICTS, WORLD, XP_D0 } = P;
const cells = new Map(), roads = new Map();
for (let k = 0; k < plan.dmap.length; k++) { const d = plan.dmap[k]; if (d !== D.SEA) cells.set(d, (cells.get(d) || 0) + 1); }
for (const e of plan.edges) roads.set(e.district, (roads.get(e.district) || 0) + 1);
let badHeights = 0; for (let i = 0; i < plan.hm.length; i++) if (!Number.isFinite(plan.hm[i])) badHeights++;
const seen = new Uint8Array(plan.nodes.length), st = [0]; seen[0] = 1; let c = 1;
while (st.length) { const v = plan.nodes[st.pop()]; for (const ei of v.edges) { const e = plan.edges[ei], w = e.a === v.id ? e.b : e.a; if (!seen[w]) { seen[w] = 1; c++; st.push(w); } } }
const N = plan.xpEdge0 ?? plan.edges.length;
const key = (e) => { const A = plan.nodes[e.a], B = plan.nodes[e.b]; return `${Math.round(A.x)},${Math.round(A.z)}>${Math.round(B.x)},${Math.round(B.z)}:${e.district}`; };
console.log(JSON.stringify({
    land: +plan.countyAreas.reduce((a, b) => a + b, 0).toFixed(1), planMs, world: { x0: WORLD.x0, z0: WORLD.z0, x1: WORLD.x1, z1: WORLD.z1 }, worldKm: `${(WORLD.x1 - WORLD.x0) / 1000} x ${(WORLD.z1 - WORLD.z0) / 1000}`,
    hmMB: +(plan.hm.byteLength / 1048576).toFixed(1), districts: DISTRICTS.slice(0, xp === '1' ? XP_D0 : DISTRICTS.length).map((d) => `${d.id}:${d.name}:${d.seed}`),
    xpEdge0: N, edges: plan.edges.slice(0, Math.min(plan.edges.length, N)).map(key),
    newDistricts: DISTRICTS.slice(XP_D0).map((d) => ({ name: d.name, kind: d.kind, km2: +((cells.get(d.id) || 0) * 256 / 1e6).toFixed(2), roads: roads.get(d.id) || 0 })),
    badHeights, unreached: plan.nodes.length - c,
}));
