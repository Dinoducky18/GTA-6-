// Round 31 (sbs-r31-optimize): the Optimization pack's data, worked out ahead of time so that the game does less while
// it starts and while it plays. DATA ONLY: numbers the game would otherwise compute itself, the same numbers, read from
// the pack instead (no code comes from a pack). Without the pack, or with data that does not match the map the game
// built (a newer game, another city), every item is ignored and the game computes it as it always has.
//
//   sky/<city>.bin    the far skyline (world/farring.js skyline()): the tall buildings of the whole map, found at start-up
//                     by building every chunk of every towered district (0.1 to 0.5 s of the start, more on a slow laptop)
//   bake/<city>.bin   the baked building light of every chunk (world/bakelight.js bakeChunk(): street canyon, inside
//                     corners, ground bounce, nearest lamp): worked out when a chunk comes on screen, while driving
//
// Both carry the map's fingerprint (planPrint) and the bake one, per chunk, the fingerprint of the chunk's buildings and
// lamps (chunkPrint): a chunk whose buildings differ is baked at run time as before.
//
// No browser in this file: web/tools/packs/opt.mjs writes the files with it, the game reads them with it
// (web/test/optpack.test.mjs checks both ends).

export const OPT_VERSION = 2;      // (2: the skyline file holds the chunks' part only)
const SKY_MAGIC = 0x31594b53, BAKE_MAGIC = 0x314b4142;      // 'SKY1', 'BAK1'
const SKY_F = 12;

// The fingerprint of the map: the road plan's size and a sample of its junctions (a change to the generator changes it).
export function planPrint(plan) {
    let h = 2166136261 >>> 0;
    const mix = (v) => { h = Math.imul(h ^ (v | 0), 16777619) >>> 0; };
    const N = plan.nodes || [], E = plan.edges || [];
    mix(N.length); mix(E.length); mix(OPT_VERSION);
    const step = Math.max(1, Math.floor(N.length / 256));
    for (let i = 0; i < N.length; i += step) { mix(Math.round(N[i].x * 8)); mix(Math.round(N[i].z * 8)); }
    return h >>> 0;
}

// The fingerprint of a chunk's buildings and lamps: what bakeChunk reads.
export function chunkPrint(C) {
    let h = 2166136261 >>> 0;
    const mix = (v) => { h = Math.imul(h ^ (v | 0), 16777619) >>> 0; };
    const B = C.boxes || [], L = C.lights || [];
    mix(B.length); mix(L.length);
    for (let i = 0; i < B.length; i++) { const b = B[i]; mix(Math.round(b.x * 16)); mix(Math.round(b.z * 16)); mix(Math.round((b.w || 0) * 16)); mix(Math.round((b.h || 0) * 16)); mix(Math.round((b.rot || 0) * 1000)); }
    for (let i = 0; i < L.length; i++) { mix(Math.round(L[i].x * 16)); mix(Math.round(L[i].z * 16)); }
    return h >>> 0;
}

// ---- the far skyline
export function encodeSky(plan, items) {
    const n = items.length, buf = new ArrayBuffer(16 + n * SKY_F * 4), u = new Uint32Array(buf, 0, 4), f = new Float32Array(buf, 16);
    u[0] = SKY_MAGIC; u[1] = OPT_VERSION; u[2] = n; u[3] = planPrint(plan);
    for (let i = 0; i < n; i++) {
        const b = items[i], o = i * SKY_F;
        f[o] = b.x; f[o + 1] = b.y0; f[o + 2] = b.z; f[o + 3] = b.w; f[o + 4] = b.h; f[o + 5] = b.d; f[o + 6] = b.rot || 0;
        f[o + 7] = b.style ?? NaN; f[o + 8] = b.seed ?? NaN; f[o + 9] = b.flags || 0; f[o + 10] = b.bury || 0; f[o + 11] = b.tint ?? NaN;
    }
    return new Uint8Array(buf);
}
export function decodeSky(buf, plan) {
    if (!buf || buf.byteLength < 16) return null;
    const u = new Uint32Array(buf, 0, 4);
    if (u[0] !== SKY_MAGIC || u[1] !== OPT_VERSION || u[3] !== planPrint(plan) || buf.byteLength !== 16 + u[2] * SKY_F * 4) return null;
    const n = u[2], f = new Float32Array(buf, 16, n * SKY_F), items = new Array(n);
    const opt = (v) => (Number.isNaN(v) ? undefined : v);
    for (let i = 0; i < n; i++) {
        const o = i * SKY_F;
        items[i] = { x: f[o], y0: f[o + 1], z: f[o + 2], w: f[o + 3], h: f[o + 4], d: f[o + 5], rot: f[o + 6], style: opt(f[o + 7]), seed: opt(f[o + 8]), flags: f[o + 9], bury: f[o + 10], tint: opt(f[o + 11]) };
    }
    return items;
}

// ---- the baked building light: chunks = [{ ci, cj, C }] after bakeChunk (each box has _bk[4] and _bkB)
export function encodeBake(plan, chunks) {
    let boxes = 0;
    for (const { C } of chunks) boxes += C.boxes.length;
    const n = chunks.length, buf = new ArrayBuffer(16 + n * 20 + boxes * 20);
    const u = new Uint32Array(buf), i32 = new Int32Array(buf);
    u[0] = BAKE_MAGIC; u[1] = OPT_VERSION; u[2] = n; u[3] = planPrint(plan);
    let at = 4 + n * 5;
    chunks.forEach(({ ci, cj, C }, k) => {
        const o = 4 + k * 5;
        i32[o] = ci; i32[o + 1] = cj; u[o + 2] = C.boxes.length; u[o + 3] = chunkPrint(C); u[o + 4] = at;
        for (const b of C.boxes) { const bk = b._bk || [31 << 6, 31 << 6, 31 << 6, 31 << 6]; u[at] = bk[0]; u[at + 1] = bk[1]; u[at + 2] = bk[2]; u[at + 3] = bk[3]; u[at + 4] = b._bkB || 0; at += 5; }
    });
    return new Uint8Array(buf);
}
// The table the game keeps: chunk key -> { n, print, at } over the file's words
export function decodeBake(buf, plan) {
    if (!buf || buf.byteLength < 16) return null;
    const u = new Uint32Array(buf), i32 = new Int32Array(buf);
    if (u[0] !== BAKE_MAGIC || u[1] !== OPT_VERSION || u[3] !== planPrint(plan)) return null;
    const n = u[2], index = new Map();
    for (let k = 0; k < n; k++) { const o = 4 + k * 5; index.set(`${i32[o]},${i32[o + 1]}`, k); }
    return { u, i32, index };
}
// Put a chunk's baked light from the table; false (nothing changed) when the chunk is not there or differs.
export function applyBake(T, C) {
    if (!T || C.ci === undefined) return false;
    const k = T.index.get(`${C.ci},${C.cj}`);
    if (k === undefined) { OPT.stats.notInPack = (OPT.stats.notInPack || 0) + 1; return false; }      // (a chunk with no buildings when the pack was made)
    const o = 4 + k * 5, B = C.boxes || [];
    if (T.u[o + 2] !== B.length || T.u[o + 3] !== chunkPrint(C)) {
        // (the first few refused, for the tests and the report: which chunk, its buildings and lamps here and in the pack)
        const R = OPT.stats.refused || (OPT.stats.refused = []);
        if (R.length < 8) R.push({ ci: C.ci, cj: C.cj, boxes: B.length, packBoxes: T.u[o + 2], lights: (C.lights || []).length });
        return false;
    }
    let at = T.u[o + 4];
    const u = T.u;
    for (let i = 0; i < B.length; i++) { B[i]._bk = [u[at], u[at + 1], u[at + 2], u[at + 3]]; B[i]._bkB = u[at + 4]; at += 5; }
    return true;
}

// ---- what the game holds (filled once at start-up from the pack: assets/optpack.js)
export const OPT = { sky: null, bake: null, bakeTable: null, plan: null, stats: { skyUsed: false, skyMs: 0, bakeHits: 0, bakeMiss: 0, bakeSavedMs: 0 } };
export function optBakeTable(plan) {
    if (OPT.bakeTable === null && OPT.bake) { OPT.bakeTable = decodeBake(OPT.bake, plan) || false; if (!OPT.bakeTable) OPT.bake = null; }
    return OPT.bakeTable || null;
}
if (typeof window !== 'undefined') window.__NH_OPT = OPT;      // (the tests read what the pack saved: web/test/r31optpack.mjs)
