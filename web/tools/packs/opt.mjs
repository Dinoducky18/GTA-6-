// Round 31 (sbs-r31-optimize): the Optimization pack's collector (the shared packs contract: docs/briefs/ROUND31-RULES.md).
//
//   import { collect } from './web/tools/packs/opt.mjs';
//   const files = await collect({ edition: 'full' | 'light' | 'mini', cap });      // [{ path, file }], largest value first
//   node web/tools/packs/opt.mjs [full|light|mini|all]                            // the same, printed (sizes, what each saves)
//
// What is in it: DATA ONLY, numbers the game works out for itself when the pack is not there (world/optdata.js):
//   sky/<city>.bin    the far skyline's list of tall buildings: saves building every chunk of every towered district at
//                     start-up (measured per city below and in docs/reports/REPORT-sbs-r31-optimize.md)
//   bake/<city>.bin   every chunk's baked building light: saves bakeChunk() when a chunk comes on screen while driving
// Per edition, for the map that edition builds (the Full .exe is the HD edition's map; the Mini edition's island is another
// map: its own files). Light and Mini carry Miami alone; another city's files only help there with the Content pack's city
// (Needs Discussion), so they come after Miami's and only while they fit.
//
// The files are made by web/tools/packs/opt_city.mjs (one process per city: the city is fixed when the game's modules
// load) into web/tools/.cache/opt/<edition>/ (git-ignored) and made again when the game's source is newer than them.
//
// No padding: the honest size is a few MB per edition, far under the 395 MB cap. What could fill it with real gain is
// listed in the report (5.0).
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(here, '..', '..');
const CITIES = ['miami', 'newyork', 'atlanta', 'losangeles', 'lasvegas', 'houston', 'chicago', 'sanfrancisco', 'neworleans', 'seattle'];
// the map each pack edition's game builds (core/edition.js: the Full .exe is built --hd)
const MAP_EDITION = { full: 'hd', hd: 'hd', light: 'light', mini: 'mini', lite: 'lite' };
// the cities whose files go in, in order of value
const EDITION_CITIES = { full: CITIES, hd: CITIES, light: CITIES, mini: CITIES, lite: CITIES };
// sources the data depends on: newer than a cached file, it is made again
const DEPENDS = ['world/plan.js', 'world/lots.js', 'world/bakelight.js', 'world/farring.js', 'world/optdata.js', 'world/region.js', 'world/landmarks.js'];

function newestSource() {
    let t = 0;
    for (const f of DEPENDS) { try { t = Math.max(t, fs.statSync(path.join(WEB, 'src', f)).mtimeMs); } catch (e) { /* (a file renamed) */ } }
    for (const d of ['models/cities', 'models/miami']) { try { for (const f of fs.readdirSync(path.join(WEB, d))) t = Math.max(t, fs.statSync(path.join(WEB, d, f)).mtimeMs); } catch (e) { /* none */ } }
    return t;
}

// make (or reuse) one city's files for one map edition; returns its line of numbers or null
export function makeCity(mapEdition, city, outDir) {
    const sky = path.join(outDir, 'sky', `${city}.bin`), bake = path.join(outDir, 'bake', `${city}.bin`), info = path.join(outDir, `${city}.json`);
    const src = newestSource();
    if (fs.existsSync(sky) && fs.existsSync(bake) && fs.existsSync(info) && fs.statSync(info).mtimeMs > src) return JSON.parse(fs.readFileSync(info, 'utf8'));
    const r = spawnSync(process.execPath, ['--max-old-space-size=8000', '--import', pathToFileURL(path.join(WEB, 'test', 'lib', 'three-node.mjs')).href, path.join(here, 'opt_city.mjs'), mapEdition, city, outDir], { encoding: 'utf8', maxBuffer: 1 << 26 });
    const line = (r.stdout || '').trim().split('\n').filter((l) => l.startsWith('{')).pop();
    if (r.status !== 0 || !line) { console.warn(`[opt pack] ${city} (${mapEdition}) not made: ${(r.stderr || '').slice(-400)}`); return null; }
    fs.writeFileSync(info, line);
    return JSON.parse(line);
}

export async function collect({ edition = 'full', cap = 395000000 } = {}) {
    const mapEd = MAP_EDITION[edition] || 'hd';
    const outDir = path.join(WEB, 'tools', '.cache', 'opt', mapEd);
    const items = [];
    for (const city of EDITION_CITIES[edition] || CITIES) {
        const n = makeCity(mapEd, city, outDir);
        if (!n) continue;
        // (value: the start-up time the skyline saves comes first, then the light baked while driving; Miami first)
        // (a map whose tall buildings are all landmarks has nothing for the pack to keep: no file)
        if (n.skyItems > 0) items.push({ path: `sky/${city}.bin`, file: path.join(outDir, 'sky', `${city}.bin`), bytes: n.skyBytes, value: (city === 'miami' ? 1e6 : 0) + n.skyMs * 10, info: n });
        items.push({ path: `bake/${city}.bin`, file: path.join(outDir, 'bake', `${city}.bin`), bytes: n.bakeBytes, value: (city === 'miami' ? 1e6 : 0) + n.bakeMs, info: n });
    }
    items.sort((a, b) => b.value - a.value);
    const out = [];
    let used = 0;
    for (const it of items) {
        if (used + it.bytes > cap) continue;
        used += it.bytes;
        out.push({ path: it.path, file: it.file });
    }
    collect.last = { edition, mapEdition: mapEd, bytes: used, files: out.length, items };
    return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const which = process.argv[2] || 'all';
    const caps = { full: 395000000, light: 23000000, mini: 8000000 };
    for (const ed of which === 'all' ? ['full', 'light', 'mini'] : [which]) {
        const files = await collect({ edition: ed, cap: caps[ed] || 395000000 });
        const L = collect.last;
        console.log(`[opt pack] ${ed} (map: ${L.mapEdition}): ${files.length} files, ${(L.bytes / 1e6).toFixed(2)} MB of ${(caps[ed] / 1e6).toFixed(0)} MB`);
        for (const it of L.items) if (files.some((f) => f.path === it.path)) console.log(`  ${it.path.padEnd(24)} ${(it.bytes / 1e3).toFixed(0).padStart(6)} KB  ${it.path.startsWith('sky') ? `start-up skyline ${it.info.skyMs} ms (${it.info.skyItems} buildings)` : `chunk light ${it.info.bakeMs} ms over ${it.info.chunks} chunks (mean ${it.info.bakeMeanMs} ms, worst ${it.info.bakeWorstMs} ms)`}`);
    }
}
