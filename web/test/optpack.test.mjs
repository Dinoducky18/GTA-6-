// Round 31: the Optimization pack's data (world/optdata.js) without a browser. For one map: the skyline list and every
// chunk's baked light are written the way web/tools/packs/opt.mjs writes them, read back the way the game reads them, and
// must be EXACTLY what the game works out itself; data of another map, or a chunk whose buildings differ, must be refused.
//
//   node --max-old-space-size=8000 --import ./web/test/lib/three-node.mjs web/test/optpack.test.mjs
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (p) => pathToFileURL(path.join(here, '..', 'src', p)).href;
let fails = 0;
const ok = (c, name, detail) => { console.log(`  ${c ? 'ok  ' : 'FAIL'} ${name}${detail !== undefined ? ': ' + detail : ''}`); if (!c) fails++; };
const P = await import(src('world/plan.js'));
const { populate } = await import(src('world/lots.js'));
const { bakeChunk } = await import(src('world/bakelight.js'));
const { lampColour } = await import(src('render/nightlights.js'));
const { skylineChunks } = await import(src('world/farring.js'));
const { prepareLandmarks } = await import(src('world/landmarks.js'));
const O = await import(src('world/optdata.js'));

const plan = new P.Plan(1); plan.build();
const C = populate(plan, 1, { treeDensity: 1 });
prepareLandmarks(C, plan);      // (as world.js does before the land is built: the landmarks' ground is kept free in the chunks)
console.log('[optpack] 1. the far skyline');
let t = performance.now();
const items = skylineChunks(plan, C);
const ms = performance.now() - t;
const buf = O.encodeSky(plan, items);
t = performance.now();
const back = O.decodeSky(buf.buffer, plan);
const msRead = performance.now() - t;
ok(back && back.length === items.length, 'read back, same count', `${items.length} buildings, ${(buf.length / 1024).toFixed(0)} KB`);
const f32 = (v) => Math.fround(v ?? 0);
let diff = 0;
for (let i = 0; i < items.length; i++) for (const k of ['x', 'y0', 'z', 'w', 'h', 'd', 'rot', 'flags', 'bury']) if (f32(items[i][k]) !== f32(back[i][k])) diff++;
for (let i = 0; i < items.length; i++) for (const k of ['style', 'seed', 'tint']) if ((items[i][k] === undefined) !== (back[i][k] === undefined) || (items[i][k] !== undefined && f32(items[i][k]) !== f32(back[i][k]))) diff++;
ok(diff === 0, 'every value the same (to float precision, as the game stores them)', diff);
ok(msRead < ms, 'reading it is quicker than working it out', `${msRead.toFixed(1)} ms vs ${ms.toFixed(0)} ms`);
const other = { nodes: plan.nodes.slice(1), edges: plan.edges };
ok(O.decodeSky(buf.buffer, other) === null, 'another map\'s list is refused');

console.log('[optpack] 2. the baked building light');
const S = C.CHUNK, W = P.WORLD, chunks = [];
for (let cj = Math.floor(W.z0 / S); cj < Math.ceil(W.z1 / S) && chunks.length < 400; cj++) for (let ci = Math.floor(W.x0 / S); ci < Math.ceil(W.x1 / S); ci++) {
    if (!C.chunkHasLand(ci, cj)) continue;
    const ch = C.newChunk(ci, cj); while (!C.stepChunk(ch)); chunks.push({ ci, cj, C: ch });
}
for (const c of chunks) C.plantChunk(c.C);
const withBoxes = chunks.filter((c) => c.C.boxes.length);
let bakeMs = 0;
for (const c of withBoxes) bakeMs += bakeChunk(plan, c.C, lampColour);
const bbuf = O.encodeBake(plan, withBoxes);
const T = O.decodeBake(bbuf.buffer, plan);
ok(!!T, 'the table is read', `${withBoxes.length} chunks, ${(bbuf.length / 1024).toFixed(0)} KB`);
// fresh copies of the same chunks (as the streaming would build them), filled from the table
let same = 0, hits = 0, boxes = 0; t = performance.now();
const fresh = withBoxes.map((c) => { const ch = C.newChunk(c.ci, c.cj); while (!C.stepChunk(ch)); return { ...c, F: ch }; });
for (const c of fresh) C.plantChunk(c.F);
t = performance.now();
for (const c of fresh) if (O.applyBake(T, c.F)) hits++;
const applyMs = performance.now() - t;
for (const c of fresh) for (let i = 0; i < c.C.boxes.length; i++) { boxes++; const a = c.C.boxes[i], b = c.F.boxes[i]; if (b && b._bk && a._bk.every((v, k) => v === b._bk[k]) && a._bkB === b._bkB) same++; }
ok(hits === fresh.length, 'every chunk found and matched', `${hits} of ${fresh.length}`);
ok(same === boxes, 'every building\'s light exactly as bakeChunk makes it', `${same} of ${boxes}`);
ok(applyMs < bakeMs, 'quicker than baking', `${applyMs.toFixed(1)} ms vs ${bakeMs.toFixed(0)} ms`);
const changed = fresh[0].F; changed.boxes[0].x += 3; delete changed._bk;
ok(!O.applyBake(T, changed), 'a chunk whose buildings differ is refused (baked as before)');
ok(O.decodeBake(bbuf.buffer, other) === null, 'another map\'s table is refused');
console.log(fails ? `[optpack] FAILED: ${fails}` : '[optpack] all checks passed');
process.exit(fails ? 1 : 0);
