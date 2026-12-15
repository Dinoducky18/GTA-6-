// Round 31 collector: the HD pack (EXAMPLE, re-uses existing data only; the "hdlook" worker replaces it).
//   export async function collect({ edition, cap }) -> [{ path, file } | { path, bytes }], best value first
//
// Light and Mini: what the Round 24-30 Look pack held (photographic textures, cut-out sheets, props and trees, detail
// masks, the cars' baked shading), chosen by web/tools/lookpack.mjs planLookPack in the same order of value, under
// look/: look/index.json (the older index: sets, atlases, models, detail, cars) and look/a/..., look/ao/... The game reads
// them through src/assets/lookpack.js exactly as it read the older pack. Needs the converted assets
// (node web/tools/fetch_assets.mjs --profile small, look, lookstd); without them only the cars' shading (in git) goes in.
// Full: the Round 22-30 desktop HD texture pack's files under hdpack/ (web/dist/SBS-HD-Texture-Pack.sbshdpack, written by
// node web/build.mjs --hd --hd-ai --hd-real 110 --hd-pack-file); the desktop app serves them to the HD game as it served
// the older pack (desktop/main.js, desktop/packs.js serveHd).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);
export const TITLE = 'HD pack (example: the older Look pack / HD texture pack contents)';

async function lookItems(cap) {
    const { planLookPack } = await import('../lookpack.mjs');
    let plan;
    try { plan = planLookPack({ cap: cap - 300000 }); } catch (e) {
        // (no converted textures here: only the cars' baked shading, which is in git)
        const dir = path.join(WEB, 'models', 'cars', 'ao');
        if (!fs.existsSync(dir)) { console.log(`  hd: ${e.message}`); return []; }
        console.log(`  hd: the textures are not here (${e.message.split(':')[0]}): the cars' baked shading only`);
        const cars = fs.readdirSync(dir).filter((n) => /^[A-Za-z0-9_-]{1,80}\.ao$/.test(n)).sort();
        const ix = { sets: [], atlases: [], models: [], detail: null, cars: cars.map((n) => n.slice(0, -3)) };
        return [{ path: 'look/index.json', bytes: Buffer.from(JSON.stringify(ix)) }, ...cars.map((n) => ({ path: `look/ao/${n}`, file: path.join(dir, n) }))];
    }
    const { sets = [], atlases = [], models = [], detail = null, cars = [] } = plan.index;
    const ix = { sets, atlases, models, detail, cars };
    return [{ path: 'look/index.json', bytes: Buffer.from(JSON.stringify(ix)) }, ...plan.list.map((x) => ({ path: `look/${x.path}`, file: x.from }))];
}

function hdItems() {
    const src = path.join(WEB, 'dist', 'SBS-HD-Texture-Pack.sbshdpack');
    if (!fs.existsSync(src)) { console.log('  hd: web/dist/SBS-HD-Texture-Pack.sbshdpack is not here (node web/build.mjs --hd --hd-ai --hd-real 110 --hd-pack-file): nothing to add'); return []; }
    const core = require('../../../desktop/hdpack.js');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sbs-hdpack-'));
    const dir = path.join(tmp, 'p');
    return core.installPack(src, dir, null).then((r) => {
        if (!r.ok) { console.log(`  hd: the older HD pack did not pass its checks: ${r.error}`); return []; }
        const items = [];
        const walk = (d, rel) => { for (const n of fs.readdirSync(d).sort()) { const a = path.join(d, n); if (fs.statSync(a).isDirectory()) walk(a, `${rel}${n}/`); else if (n !== 'installed.json') items.push({ path: `hdpack/${rel}${n}`, file: a }); } };
        walk(dir, '');
        return items;
    });
}

export async function collect({ edition, cap }) {
    return edition === 'full' ? hdItems() : lookItems(cap);
}
