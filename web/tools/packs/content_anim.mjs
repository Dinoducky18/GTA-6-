// Round 31 collector part: the Content pack's motion capture (the "ai-anim" work). The Content pack's own collector
// (web/tools/packs/content.mjs, the "content" work) takes these in with one line:
//     items.push(...await (await import('./content_anim.mjs')).collect({ edition, cap: <room left> }));
// and it can be run alone to see what it gives:
//     node web/tools/packs/content_anim.mjs [--edition full|light|mini]
//
// export async function collect({ edition, cap }) -> [{ path, file }], best value first, fitted under cap.
// The files are made by web/tools/mocap_clips.mjs into web/models/anim/ (committed: 2.5 MB). In the pack they go under
// anim/cmu/ and are read by web/src/game/mocappack.js. DATA only (gzipped numbers, JSON, a credits text). Nothing is
// padded: the pack part is as big as the motion it really carries (REPORT-sbs-r31-ai-anim 6.0).
//   order   index.json, CREDITS.txt (small, always), gait.json.gz (more walks: the slow walks help the feet most), then
//           idle, talk, gesture, seated, dance (smallest value per byte last)
//   Mini    the walks and the idles and dances only, and the game uses at most 6 of each there (mocappack.js MINI_CATS)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ANIM = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'models', 'anim');
const CAPS = { full: 395_000_000, light: 23_000_000, mini: 8_000_000 };
const ORDER = { full: ['gait.json.gz', 'idle', 'talk', 'gesture', 'seated', 'dance'], light: ['gait.json.gz', 'idle', 'talk', 'gesture', 'seated', 'dance'], mini: ['gait.json.gz', 'idle', 'dance'] };

export async function collect({ edition = 'full', cap } = {}) {
    const ed = edition === 'lite' || edition === 'hd' ? 'full' : edition;
    cap = cap || CAPS[ed] || CAPS.full;
    if (!fs.existsSync(path.join(ANIM, 'index.json'))) { console.log('  content (anim): web/models/anim/ is missing: run node web/tools/mocap_clips.mjs'); return []; }
    const index = JSON.parse(fs.readFileSync(path.join(ANIM, 'index.json'), 'utf8'));
    const out = [];
    let used = 0;
    const add = (name) => {
        const f = path.join(ANIM, name);
        if (!fs.existsSync(f)) return false;
        const n = fs.statSync(f).size;
        if (used + n > cap) { console.log(`  content (anim): ${name} (${(n / 1e6).toFixed(2)} MB) does not fit: left out`); return false; }
        out.push({ path: `anim/cmu/${name}`, file: f }); used += n; return true;
    };
    const kept = new Set();
    for (const k of ORDER[ed] || ORDER.full) {
        if (k.endsWith('.gz')) { add(k); continue; }
        if (add(`${k}.bin.gz`)) kept.add(k);
    }
    // the index lists only what came in (the game reads every clip of a file it finds)
    const idx = { ...index, clips: index.clips.filter((c) => kept.has(c.cat)) };
    const body = Buffer.from(JSON.stringify(idx));
    out.unshift({ path: 'anim/cmu/index.json', bytes: body }, { path: 'anim/cmu/CREDITS.txt', file: path.join(ANIM, 'CREDITS.txt') });
    used += body.length + fs.statSync(path.join(ANIM, 'CREDITS.txt')).size;
    console.log(`  content (anim): ${edition}: ${out.length} files, ${(used / 1e6).toFixed(2)} MB (${idx.clips.length} clips${out.some((o) => o.path.endsWith('gait.json.gz')) ? ' and the extra walks' : ''})`);
    return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const i = process.argv.indexOf('--edition');
    for (const ed of i > 0 ? [process.argv[i + 1]] : ['full', 'light', 'mini']) await collect({ edition: ed });
}
