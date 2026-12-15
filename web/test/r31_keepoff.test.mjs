// Round 31 (hd look): no tree, plant or street furniture on a road (the owner: "trees in the middle of the road").
//
//   node web/test/r31_keepoff.test.mjs [--city atlanta] [--show 5] [--mini] [--before]
//
// Every city (the nine of the map and Miami): the plan is built, then every 200 m chunk with land, as the game builds it
// (world/lots.js: its lots, its streets and the round-30 street dressing, the trees of the open land), and every tree
// and every piece of street furniture of the chunks and of the static content (landmarks, the districts' own places) is
// held against world/keepoff.js: a trunk's or a piece's footprint touching a roadway, a junction, a pavement's walking
// lane, a drive or car park (trees and plants), or a rail line counts. Passes when the count is 0 in every city.
// --mini: the same with the Mini edition's world (its 1 km of Miami; the edition is set before the game's modules are read).
// --before: the rule switched off (the game as it was): how many things stood on a road (it fails, as it should).
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (p) => pathToFileURL(path.join(here, '..', 'src', p)).href;
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true) : def; };
export const CITIES = ['newyork', 'atlanta', 'losangeles', 'lasvegas', 'houston', 'chicago', 'sanfrancisco', 'neworleans', 'seattle', 'miami'];

if (!process.env.NH_KEEP_CHILD) {
    const only = arg('city', '');
    let code = 0; const sum = [];
    for (const id of CITIES) {
        if (only && id !== only) continue;
        if (arg('mini', false) && id !== 'miami') continue;      // (the Mini edition has Miami's 1 km only)
        const r = spawnSync(process.execPath, ['--max-old-space-size=8000', '--import', pathToFileURL(path.join(here, 'lib', 'three-node.mjs')).href, fileURLToPath(import.meta.url), ...process.argv.slice(2)], { env: { ...process.env, NH_KEEP_CHILD: id }, encoding: 'utf8', maxBuffer: 1 << 26 });
        process.stdout.write(r.stdout); process.stderr.write(r.stderr);
        const m = /RESULT (\{.*\})/.exec(r.stdout || ''); if (m) sum.push([id, JSON.parse(m[1])]);
        if (r.status !== 0) code = 1;
    }
    console.log('[keepoff] city            trees    props  on a road  taken out (trees, props)');
    for (const [id, s] of sum) console.log(`[keepoff] ${id.padEnd(12)} ${String(s.trees).padStart(8)} ${String(s.props).padStart(8)}  ${String(s.bad).padStart(9)}  ${s.removedTrees}, ${s.removedProps}`);
    console.log(code ? '[keepoff] FAILED' : '[keepoff] passed: nothing on a road, a walking lane, a drive or a rail line');
    process.exit(code);
}

const id = process.env.NH_KEEP_CHILD;
if (id !== 'miami') globalThis.__NH_FORCE_CITY = id;
if (arg('mini', false)) globalThis.self = { __NH_EDITION: 'mini' };      // (core/edition.js reads self.__NH_EDITION in a worker)
if (arg('before', false)) globalThis.__NH_KEEPOFF_OFF = true;      // (the game as it was before round 31: what the rule takes out)
const t0 = Date.now();
const P = await import(src('world/plan.js'));
const { populate } = await import(src('world/lots.js'));
const K = await import(src('world/keepoff.js'));
const plan = new P.Plan(1);
plan.build();
const C = populate(plan, 1, { treeDensity: 1 });
const keep = K.makeKeepOff(plan, P.ROAD_BY_ID, true);
const counts = {}, list = [];
let trees = 0, props = 0;
const nameOf = (t) => ['lamp', 'bench', 'bin', 'hydrant', 'bus stop', 'mailbox', 'umbrella', 'lifeguard hut', 'bollard', 'cone', 'barrier', 'traffic light', 'billboard', 'phone box', 'turbine', 'windsock', 'road light', 'utility pole', 'wire', 'highway sign', 'A-board', 'planter', 'news box', 'bike rack', 'cafe set', 'produce', 'ice chest', 'barber pole', 'tree pit', 'meter'][t] || `prop ${t}`;
const out = {};
const look = (src, o, r, what, nm) => {
    const c = keep.test(o.x, o.z, o.y, r, what, out);
    if (!c) return;
    const k = `${nm} on a ${K.KEEP_NAMES[c]}${out.layer && c === K.KEEP.PAD ? ' (' + out.layer + ')' : ''} (${src})`; out.layer = null;
    counts[k] = (counts[k] || 0) + 1;
    if (list.length < 4000) list.push({ k, x: Math.round(o.x), z: Math.round(o.z), by: +out.by.toFixed(2), road: out.edge && out.edge.name });
};
const sweep = (ch, src) => {
    for (const t of ch.trees) { trees++; look(src, t, K.treeR(t.s), 'tree', 'a tree'); }
    for (const p of ch.props) {
        const r = K.PROP_R[p.type]; if (r === null || r === undefined) continue;
        props++;
        look(src, p, r, K.PROP_PLANT.has(p.type) ? 'tree' : 'prop', nameOf(p.type));
    }
};
// the static content, then every chunk (pads of a row are known before the row ahead is planted, as the game does it)
keep.addPads(C.pads);
const CH = 200, W = P.WORLD;
const bounds = id === 'miami' ? { x0: W.x0, z0: W.z0, x1: W.x1, z1: W.z1 } : W;
const ci0 = Math.floor(bounds.x0 / CH), ci1 = Math.ceil(bounds.x1 / CH) - 1, cj0 = Math.floor(bounds.z0 / CH), cj1 = Math.ceil(bounds.z1 / CH) - 1;
const buildRow = (cj) => { const row = []; if (cj > cj1) return row; for (let ci = ci0; ci <= ci1; ci++) { if (!C.chunkHasLand(ci, cj)) continue; const ch = C.newChunk(ci, cj); for (let k = 0; k < 20000; k++) if (C.stepChunk(ch)) break; keep.addPads(ch.pads); row.push(ch); } return row; };
let cur = buildRow(cj0), chunks = 0;
for (let cj = cj0; cj <= cj1; cj++) {
    const next = buildRow(cj + 1);
    for (const ch of cur) { if (C.plantChunk) C.plantChunk(ch); chunks++; sweep(ch, 'chunk'); }
    cur = next;
}
sweep(C, 'static');
const bad = Object.values(counts).reduce((a, b) => a + b, 0);
console.log(`[keepoff] ${id}: ${chunks} chunks, ${trees} trees and ${props} pieces of street furniture looked at in ${((Date.now() - t0) / 1000).toFixed(0)} s; ${bad} on a road`);
const show = +arg('show', 3);
for (const k of Object.keys(counts).sort((a, b) => counts[b] - counts[a])) {
    console.log(`[keepoff] ${id} FAIL ${counts[k]} ${k}`);
    for (const f of list.filter((f) => f.k === k).sort((a, b) => b.by - a.by).slice(0, show)) console.log(`[keepoff] ${id}     at (${f.x}, ${f.z}) ${f.by} m in${f.road ? ', ' + f.road : ''}`);
}
if (C.keepOffStats) console.log(`[keepoff] ${id}: taken out by the rule while building: ${C.keepOffStats.trees} trees, ${C.keepOffStats.props} pieces of street furniture`);
console.log(`RESULT ${JSON.stringify({ trees, props, bad, removedTrees: C.keepOffStats ? C.keepOffStats.trees : 0, removedProps: C.keepOffStats ? C.keepOffStats.props : 0 })}`);
process.exit(bad ? 1 : 0);
