// Round 31 collector: the Content pack (EXAMPLE, re-uses existing data only; the "content" worker replaces it).
//   export async function collect({ edition, cap }) -> [{ path, file } | { path, bytes }], best value first
//
// Light and Mini: what the Round 24-30 Content pack held, so nothing is lost when players move to the new packs:
//   1. city/<id>.bin.gz   the other nine cities' map data (web/models/cities/, in git), the cities Light and Mini can travel to
//   2. people/<name>      the realistic people (web/assets/people/ and web/models/people/; the meshes gzipped), when they
//                         were fetched (node web/tools/fetch_assets.mjs --profile standard) and fit
// The game reads these through src/assets/lookpack.js (lookFromPacks in src/assets/packs.js) exactly as it read the older pack.
// Full: carries every city and the people itself, so this example has nothing to add (the content worker fills it).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONTENT_CITIES } from '../../src/assets/lookpack_format.js';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const TITLE = 'Content pack (example: the other cities and the people)';

export async function collect({ edition, cap }) {
    if (edition === 'full') { console.log('  content: the Full edition already carries every city and the people: nothing to add yet (the content worker fills this pack)'); return []; }
    const items = [];
    let used = 0;
    for (const id of CONTENT_CITIES) {
        const f = path.join(WEB, 'models', 'cities', `${id}.bin.gz`);
        if (fs.existsSync(f)) { items.push({ path: `city/${id}.bin.gz`, file: f }); used += fs.statSync(f).size; }
    }
    // the people, all or nothing (the game needs people.json and the meshes together)
    try {
        const { planContentPack } = await import('../lookpack.mjs');
        const ppl = planContentPack({ parts: ['people'], cap: 1e9, gzipBin: true });
        const bytes = ppl.list.reduce((n, x) => n + x.bytes, 0);
        if (used + bytes + 400000 <= cap) for (const x of ppl.list) items.push({ path: x.path, file: x.from });
        else console.log(`  content: the people (${(bytes / 1e6).toFixed(1)} MB) do not fit beside the cities in ${(cap / 1e6).toFixed(0)} MB: left out`);
    } catch (e) { console.log(`  content: no people (${e.message.split(':')[0]})`); }
    return items;
}
