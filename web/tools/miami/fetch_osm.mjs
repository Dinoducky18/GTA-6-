// Fetch the OpenStreetMap data of the Miami quarter in small tiles from the main
// API (api.openstreetmap.org/api/0.6/map), one at a time with a pause between,
// caching every tile on disk (web/tools/miami/cache/, not committed) so that
// nothing is fetched twice. A tile that is refused for size is split in four;
// any other refusal stops the run.
//   node web/tools/miami/fetch_osm.mjs [--pause 1500]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const CACHE = path.join(HERE, 'cache');
export const BBOX = { w: -80.235, e: -80.120, s: 25.745, n: 25.815 };
export const STEP = 0.01;
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const PAUSE = +arg('pause', 1500);

const tileName = (w, s, st) => `t_${w.toFixed(4)}_${s.toFixed(4)}_${st}.osm`;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function get(w, s, e, n) {
  const url = `https://api.openstreetmap.org/api/0.6/map?bbox=${w.toFixed(4)},${s.toFixed(4)},${e.toFixed(4)},${n.toFixed(4)}`;
  const tmp = path.join(CACHE, 'tmp.osm');
  const code = execFileSync('curl', ['-s', '-o', tmp, '-w', '%{http_code}', '-A', 'sbs-mapgen/0.1 (game map generator)', '--max-time', '180', url]).toString().trim();
  return { code: +code, tmp };
}

async function tile(w, s, st, depth = 0) {
  const f = path.join(CACHE, tileName(w, s, st));
  if (fs.existsSync(f)) return 0;
  const { code, tmp } = get(w, s, w + st, s + st);
  await sleep(PAUSE);
  if (code === 200) { fs.renameSync(tmp, f); console.log('ok', path.basename(f), fs.statSync(f).size); return 1; }
  if (code === 400 && depth < 2) {
    console.log('split', w, s, st);
    const h = st / 2; let k = 0;
    for (const [dx, dy] of [[0, 0], [h, 0], [0, h], [h, h]]) k += await tile(w + dx, s + dy, h, depth + 1);
    fs.writeFileSync(f + '.split', ''); return k;
  }
  console.log('refused', code, w, s, st, fs.existsSync(tmp) ? fs.readFileSync(tmp, 'utf8').slice(0, 200) : '');
  process.exit(2);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  fs.mkdirSync(CACHE, { recursive: true });
  let n = 0;
  for (let s = BBOX.s; s < BBOX.n - 1e-9; s += STEP)
    for (let w = BBOX.w; w < BBOX.e - 1e-9; w += STEP) n += await tile(+w.toFixed(4), +s.toFixed(4), STEP);
  console.log('done, fetched', n);
}
