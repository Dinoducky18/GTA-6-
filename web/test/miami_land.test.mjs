// Miami's invented land is built exactly as it was (round 22: the clean-up's rules touch only what stands on a real street map).
//   node --max-old-space-size=8000 --import ./web/test/lib/three-node.mjs web/test/miami_land.test.mjs [<another checkout>]
// Every chunk of Miami more than 300 m outside its real-map quarter is built, and everything on it (buildings, boxes, posts,
// trees, props, parked cars, signs, lights, colliders, kit pieces) and the static content go into one hash. The hash must be
// the one main had before round 22. A round that changes the invented land on purpose puts the new hash here and says so.
const WANT = 'de6645d81fb2be1c893a85354ef7a12cdf58a1f5';
import path from 'node:path'; import { pathToFileURL } from 'node:url'; import crypto from 'node:crypto';
const root = process.argv[2] || path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const src = (p) => pathToFileURL(path.resolve(root, 'web/src', p)).href;
const P = await import(src('world/plan.js')); const { populate } = await import(src('world/lots.js')); const R = await import(src('world/region.js'));
const plan = new P.Plan(1); plan.build(); const C = populate(plan, 1, { treeDensity: 1 });
const h = crypto.createHash('sha1'); let n = 0, items = 0;
const rep = (k, v) => (k === 'hide' || k === 'hideC' || k === 'hideG' || k === 'wires' || k === 'lm' || k === 'onRoad' ? undefined : typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);
const lists = ['boxes', 'plain', 'gables', 'cyl', 'trees', 'props', 'parked', 'signs', 'pools', 'ground', 'cols', 'lights', 'tlights', 'containers', 'pads', 'kit'];
for (const k of lists) { h.update(JSON.stringify(C[k], rep)); items += C[k].length; }
const q = R.REGION;
for (let cj = Math.floor(P.WORLD.z0 / 200); cj < Math.ceil(P.WORLD.z1 / 200); cj++) for (let ci = Math.floor(P.WORLD.x0 / 200); ci < Math.ceil(P.WORLD.x1 / 200); ci++) {
  const x0 = ci * 200, z0 = cj * 200;
  if (x0 + 200 > q.x0 - 300 && x0 < q.x0 + q.w + 300 && z0 + 200 > q.z0 - 300 && z0 < q.z0 + q.h + 300) continue;
  if (!C.chunkHasLand(ci, cj)) continue;
  const ch = C.newChunk(ci, cj); for (let k = 0; k < 20000; k++) if (C.stepChunk(ch)) break; C.plantChunk(ch);
  for (const k of lists) { h.update(JSON.stringify(ch[k], rep)); items += ch[k].length; }
  n++;
}
const got = h.digest('hex');
console.log(`[miami_land] ${n} chunks, ${items} things, hash ${got}`);
console.log(got === WANT ? '[miami_land] passed' : `[miami_land] FAILED: the invented land is not what it was (wanted ${WANT})`);
process.exit(got === WANT ? 0 : 1);
