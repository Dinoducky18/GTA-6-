// Round 31: bakes the multiplayer race circuits of the 'mp' pack, from each city's OWN road network (world/plan.js, the
// same plan the game builds, ai/roadnet.js routing). A circuit leaves its start, goes round three to five far points of
// the city's streets and comes back to the start (a loop: start and finish line together), with a checkpoint every 150 m
// or so and the grid's start line in a lane at the start. Nothing is random at play time: the same data on every screen.
//
//   node --max-old-space-size=6000 web/tools/packs/mp_bake_races.mjs [--city id] [--n 40]
//   writes web/tools/packs/mpdata/races/<city>.json (and races/miami_mini.json: the Mini edition's island)
//
// Each city is built in a process of its own (a city is chosen before the game's modules are read).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (p) => pathToFileURL(path.join(here, '..', '..', 'src', p)).href;
const OUT = path.join(here, 'mpdata', 'races');
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const N = Number(arg('n', 40));

if (!process.env.MP_BAKE_CITY) {
    fs.mkdirSync(OUT, { recursive: true });
    const { CITY_IDS } = await import(src('core/city.js'));
    const only = arg('city', '');
    const jobs = [];
    for (const id of CITY_IDS) {
        if (only && id !== only && !(only === 'miami_mini' && id === 'miami')) continue;
        if (id !== 'miami') {
            const def = (await import(src(`data/cities/${id}.js`))).default;
            if (!def.ready || !fs.existsSync(path.join(here, '..', '..', 'models', 'cities', `${id}.bin.gz`))) { console.log(`[mp races] ${id}: not ready, skipped`); continue; }
        }
        if (!only || only === id) jobs.push([id, '']);
        if (id === 'miami' && (!only || only === 'miami_mini')) jobs.push([id, 'mini']);
    }
    let code = 0;
    for (const [id, ed] of jobs) {
        const r = spawnSync(process.execPath, ['--max-old-space-size=6000', '--import', path.join(here, '..', '..', 'test', 'lib', 'three-node.mjs'), fileURLToPath(import.meta.url), '--n', String(N)], { env: { ...process.env, MP_BAKE_CITY: id, MP_BAKE_ED: ed }, stdio: 'inherit' });
        if (r.status !== 0) code = 1;
    }
    process.exit(code);
}

// ---------------------------------------------------------------- one city (a child process)
const id = process.env.MP_BAKE_CITY, ed = process.env.MP_BAKE_ED || '';
globalThis.__NH_FORCE_CITY = id;
if (ed === 'mini') globalThis.window = { __NH_EDITION: 'mini' };
const t0 = Date.now();
const P = await import(src('world/plan.js'));
const { RoadNet } = await import(src('ai/roadnet.js'));
const { ROAD_BY_ID, DISTRICTS } = P;
const mini = ed === 'mini' ? await import(src('core/mini26.js')) : null;
const plan = new P.Plan(1);
plan.build();
const net = new RoadNet(plan);
const nodes = plan.nodes;
// a seeded random, so a bake gives the same circuits again
let seed = 1234567;
const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
const B = mini && mini.MINI26_BOUNDS;
const inside = (n) => !B || (n.x > B.x0 + 60 && n.x < B.x1 - 60 && n.z > B.z0 + 60 && n.z < B.z1 - 60);
// the streets a race may use: not freeways' ramps nor dirt tracks; nodes with at least two roads
const usable = nodes.filter((n) => inside(n) && n.edges && n.edges.length >= 2);
const r2 = (v) => Math.round(v * 10) / 10;

function circuit(k) {
    for (let attempt = 0; attempt < 30; attempt++) {
        const s = usable[Math.floor(rnd() * usable.length)];
        const legs = 3 + Math.floor(rnd() * 3), reach = B ? [250, 900] : [400, 1400];
        let cur = s.id;
        const pts = [], used = new Set([s.id]);
        let ok = true;
        for (let l = 0; l <= legs; l++) {
            let target = -1;
            if (l === legs) target = s.id;
            else for (let q = 0; q < 60; q++) { const n = usable[Math.floor(rnd() * usable.length)]; const d = Math.hypot(n.x - nodes[cur].x, n.z - nodes[cur].z); if (d > reach[0] && d < reach[1] && !used.has(n.id)) { target = n.id; break; } }
            if (target < 0) { ok = false; break; }
            const path = net.route(cur, target);
            if (!path || path.length < 2) { ok = false; break; }
            for (const i of path) { if (!inside(nodes[i])) { ok = false; break; } if (!pts.length || pts[pts.length - 1] !== i) pts.push(i); }
            if (!ok) break;
            used.add(target); cur = target;
        }
        if (!ok || pts.length < 8) continue;
        // the length, and checkpoints every ~150 m (each at a junction of the route)
        let len = 0;
        const cp = [];
        let acc = 0;
        for (let i = 1; i < pts.length; i++) {
            const a = nodes[pts[i - 1]], b = nodes[pts[i]], d = Math.hypot(b.x - a.x, b.z - a.z);
            len += d; acc += d;
            if (acc > 150 || i === pts.length - 1) {
                // (never two checkpoints within 30 m of each other: the finish replaces a gate just before it)
                const L = cp[cp.length - 1];
                if (L && Math.hypot(L[0] - b.x, L[1] - b.z) < 30) { if (i === pts.length - 1) cp[cp.length - 1] = [r2(b.x), r2(b.z)]; continue; }
                cp.push([r2(b.x), r2(b.z)]); acc = 0;
            }
        }
        if (len < (B ? 1200 : 2000) || len > 12000 || cp.length < 6 || cp.length > 160) continue;
        // the start line: on the first road, in its lane, facing along the route
        const a = nodes[pts[0]], b = nodes[pts[1]];
        const e = (a.edges || []).map((ei) => plan.edges[ei] || ei).find((ed) => ed && ((ed.a === a.id && ed.b === b.id) || (ed.b === a.id && ed.a === b.id)));
        const cls = e && ROAD_BY_ID[e.cls];
        const dl = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / dl, dz = (b.z - a.z) / dl;
        const off = cls ? (cls.lanes === 2 ? cls.laneW * 1.5 : cls.laneW * 0.5) : 2;
        const t = Math.min(0.5, 25 / dl);
        const sx = a.x + (b.x - a.x) * t - dz * off, sz = a.z + (b.z - a.z) * t + dx * off;
        const d = plan.district ? plan.district(sx, sz) : -1;
        const where = (DISTRICTS[d] && DISTRICTS[d].name) || 'City';
        return { name: `${String(where).replace(/[^A-Za-z0-9 ]/g, '').slice(0, 11).trim()} Loop ${k + 1}`, start: [r2(sx), r2(sz), Math.round(Math.atan2(dx, dz) * 1000) / 1000], cp, len: Math.round(len), laps: 1 };
    }
    return null;
}
const races = [];
for (let k = 0; k < N; k++) { const c = circuit(k); if (c) races.push(c); }
const file = path.join(OUT, `${id}${ed ? `_${ed}` : ''}.json`);
fs.writeFileSync(file, JSON.stringify({ v: 1, city: id, edition: ed || 'all', about: 'SBS multiplayer race circuits, baked from this city\'s own road network (web/tools/packs/mp_bake_races.mjs).', races }));
console.log(`[mp races] ${id}${ed ? ` (${ed})` : ''}: ${races.length} circuits, ${(races.reduce((a, r) => a + r.len, 0) / 1000).toFixed(0)} km of road, ${races.reduce((a, r) => a + r.cp.length, 0)} checkpoints, ${fs.statSync(file).size} bytes, in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
