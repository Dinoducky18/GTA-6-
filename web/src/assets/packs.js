// Round 31: the optional packs (content, hd, opt, mp), read by the game. THIS FILE IS A STAND-IN written by the optimize
// branch so that its code builds and runs before the packs branch is merged: the packs branch's module (the real
// container: where a pack is found, how it is opened) replaces it, with exactly this API:
//
//   hasPack(kind)            true when that pack is installed
//   await packFile(kind, p)  the file at path p inside the pack (an ArrayBuffer), or null
//
// A pack is data only, never code. With no pack the game runs as before.
//
// (Tests only: a page may put files in globalThis.__NH_PACK_FILES = { opt: { 'path': ArrayBuffer | Uint8Array } } before the game
// starts, to measure a feature with and without its pack's data. (Needs Discussion): the real module should keep that hook.)

const hook = () => (typeof globalThis !== 'undefined' && globalThis.__NH_PACK_FILES) || null;

export function hasPack(kind) {
    const h = hook();
    return !!(h && h[kind]);
}

export async function packFile(kind, path) {
    const h = hook(), p = h && h[kind];
    const f = p && p[path];
    if (!f) return null;
    if (f instanceof ArrayBuffer) return f;
    if (ArrayBuffer.isView(f)) return f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength);
    return null;
}
