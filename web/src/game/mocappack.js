// Round 31: everyday motions from the Content pack (motion capture from the CMU Graphics Lab Motion Capture Database,
// mocap.cs.cmu.edu: "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with
// funding from NSF EIA-0196217."). Made by web/tools/mocap_clips.mjs, packed by web/tools/packs/content_anim.mjs.
//
// The pack carries DATA only (numbers); all the code is here. Without the pack nothing changes: the game's own walks
// (mocap_data.js) and its hand-made idles and dances are used, as before. With it:
//   anim/cmu/gait.json.gz     more walk and run cycles (slow walks among them): added to the walks (mocapgait.js)
//   anim/cmu/index.json       the list of the sampled clips; anim/cmu/<cat>.bin.gz their frames (16-bit, 30 a second)
//     idle, talk, dance       whole-body clips, played as poses.js clips named 'cmu_<trial>' (feet planted, looped with
//                             a cross-fade), picked by game/people.js for people standing about, talking, dancing
//     gesture, seated         arms, spine and head only, played as upper-body clips: a phone call, a drink, a wave; the
//                             fidgets of someone sitting (laid over the bench's sitting pose)
// MPACK (below) says what came in: MPACK.on, MPACK.idle / talk / dance / gesture / seated (clip names), MPACK.cycles.
// The game asks once, at the start (people.js): loadMocapPack(). The tests hand the files in themselves:
// installMocapFiles({ 'anim/cmu/index.json': ArrayBuffer, ... }).

import { packFile } from '../assets/packs.js';
import { addGaitRows, MOCAP_INFO } from './mocapgait.js';
import { registerSampled } from './poses.js';
import { MINI } from '../core/edition.js';

export const MPACK = { on: false, tried: false, idle: [], talk: [], dance: [], gesture: [], seated: [], cycles: 0, clips: 0, seconds: 0, bytes: 0, error: '' };
const DIR = 'anim/cmu/';
// (Mini: the walks and the idles only, and fewer of them; measured to keep Mini's frame time: REPORT-sbs-r31-ai-anim 6.0)
const MINI_CATS = { idle: 6, dance: 6 };

async function gunzip(buf) {
    const ds = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(ds).arrayBuffer();
}
const text = (buf) => new TextDecoder().decode(new Uint8Array(buf));

// get(path) -> ArrayBuffer or null
async function load(get) {
    const ib = await get(DIR + 'index.json');
    if (!ib) return false;
    const index = JSON.parse(text(ib));
    // the walks
    try {
        const g = await get(DIR + 'gait.json.gz');
        if (g) { MPACK.bytes += g.byteLength; MPACK.cycles = addGaitRows(JSON.parse(text(await gunzip(g)))); }
    } catch (e) { MPACK.error += `walks: ${e.message}; `; }
    // the clips, a file of each kind
    const files = new Map();
    for (const c of index.clips || []) {
        const cap = MINI ? MINI_CATS[c.cat] : Infinity;
        if (!cap || MPACK[c.cat] === undefined || MPACK[c.cat].length >= cap) continue;
        if (!files.has(c.file)) {
            const b = await get(DIR + c.file);
            files.set(c.file, b ? new Int16Array(await gunzip(b)) : null);
            if (b) MPACK.bytes += b.byteLength;
        }
        const data = files.get(c.file);
        if (!data) continue;
        const nc = index.CH.length, end = (c.off + c.frames) * nc;
        if (end > data.length) continue;
        const name = `cmu_${c.n}`;
        if (!registerSampled(name, { tab: data.subarray(c.off * nc, end), frames: c.frames, fps: index.fps, Q: index.Q, CH: index.CH, use: c.use })) continue;
        MPACK[c.cat].push(name);
        MPACK.clips++; MPACK.seconds += c.frames / index.fps;
    }
    MPACK.on = MPACK.clips > 0 || MPACK.cycles > 0;
    MPACK.families = MOCAP_INFO.families;
    if (typeof window !== 'undefined') window.__NH_MPACK = MPACK;
    return MPACK.on;
}

// The pack's motions, once (an error leaves the game as it was without them)
export async function loadMocapPack() {
    if (MPACK.tried) return MPACK.on;
    MPACK.tried = true;
    // (Mini keeps its motion capture in the HD pack, the content pack being full: the content pack first, then the HD pack)
    for (const kind of ['content', 'hd']) {
        try { if (await load((p) => packFile(kind, p))) return true; } catch (e) { MPACK.error += `${kind}: ${e.message} `; }
    }
    return false;
}
// (the tests) the same, from files handed in: { path: ArrayBuffer }
export async function installMocapFiles(files) {
    MPACK.tried = true;
    try { return await load(async (p) => files[p] || null); } catch (e) { MPACK.error += e.message; return false; }
}
if (typeof window !== 'undefined') { window.__NH_MPACK = MPACK; window.__NH_MPACK_INSTALL = installMocapFiles; }      // (the tests)
// One of a kind, by a number 0..1 (null when the pack brought none)
export function mpackPick(cat, k) { const L = MPACK[cat]; return L && L.length ? L[Math.floor(k * L.length) % L.length] : null; }
