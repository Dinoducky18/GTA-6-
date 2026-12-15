// Round 31 (sbs-r31-optimize): one city's Optimization pack data, for one edition (run by web/tools/packs/opt.mjs, one
// process per city and edition, because the edition and the city are fixed when the game's modules load).
//
//   node --max-old-space-size=8000 --import ./web/test/lib/three-node.mjs web/tools/packs/opt_city.mjs <edition> <city> <out dir>
//
// Writes <out dir>/sky/<city>.bin and <out dir>/bake/<city>.bin (world/optdata.js says what is in them) and prints one
// line of JSON: the sizes and what the game would spend working the same numbers out (milliseconds, on this machine).
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';

const [edition = 'hd', city = 'miami', outDir = 'web/tools/.cache/opt'] = process.argv.slice(2);
globalThis.self = globalThis.self || {};
globalThis.self.__NH_EDITION = edition;          // (core/edition.js reads it: the Mini edition's world is another map)
if (city !== 'miami') globalThis.__NH_FORCE_CITY = city;
const here = path.dirname(fileURLToPath(import.meta.url));
const src = (p) => pathToFileURL(path.join(here, '..', '..', 'src', p)).href;
const P = await import(src('world/plan.js'));
const { populate } = await import(src('world/lots.js'));
const { bakeChunk } = await import(src('world/bakelight.js'));
const { lampColour } = await import(src('render/nightlights.js'));
const { skylineChunks } = await import(src('world/farring.js'));
const { prepareLandmarks } = await import(src('world/landmarks.js'));
const O = await import(src('world/optdata.js'));
const { CITY } = await import(src('core/city.js'));
if (CITY !== city) { console.error(`asked for ${city}, the modules built ${CITY}`); process.exit(2); }

const plan = new P.Plan(1); plan.build();
const C = populate(plan, 1, { treeDensity: 1 });
prepareLandmarks(C, plan);      // (as world.js does before the land is built: the landmarks' ground is kept free in the chunks)
// the skyline, exactly as the game makes it at start-up (timed: what the pack saves)
let t = performance.now();
const items = skylineChunks(plan, C);
const skyMs = performance.now() - t;
// every chunk with land, built, planted and baked the way the streaming does (the chunks round it built first)
const S = C.CHUNK, W = P.WORLD, chunks = [];
for (let cj = Math.floor(W.z0 / S); cj < Math.ceil(W.z1 / S); cj++) for (let ci = Math.floor(W.x0 / S); ci < Math.ceil(W.x1 / S); ci++) {
    if (!C.chunkHasLand(ci, cj)) continue;
    const ch = C.newChunk(ci, cj); while (!C.stepChunk(ch)); chunks.push({ ci, cj, C: ch });
}
for (const c of chunks) C.plantChunk(c.C);
let bakeMs = 0, worst = 0;
const baked = [];
for (const c of chunks) { if (!c.C.boxes.length) continue; const ms = bakeChunk(plan, c.C, lampColour); bakeMs += ms; worst = Math.max(worst, ms); baked.push(c); }
const sky = O.encodeSky(plan, items), bake = O.encodeBake(plan, baked);
fs.mkdirSync(path.join(outDir, 'sky'), { recursive: true }); fs.mkdirSync(path.join(outDir, 'bake'), { recursive: true });
fs.writeFileSync(path.join(outDir, 'sky', `${city}.bin`), sky);
fs.writeFileSync(path.join(outDir, 'bake', `${city}.bin`), bake);
console.log(JSON.stringify({ edition, city, print: O.planPrint(plan), skyItems: items.length, skyBytes: sky.length, skyMs: Math.round(skyMs), chunks: baked.length, bakeBytes: bake.length, bakeMs: Math.round(bakeMs), bakeWorstMs: +worst.toFixed(1), bakeMeanMs: +(bakeMs / Math.max(1, baked.length)).toFixed(3) }));
