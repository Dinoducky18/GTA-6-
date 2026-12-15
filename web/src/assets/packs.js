// Round 31: the optional packs (content, hd, opt, mp). A pack is data only (textures, models, map data, baked tables,
// clips); every feature's code is in the game and switches on, or gets better, when its pack's data is there.
//
//   hasPack(kind)            true when a pack of that kind is installed and readable
//   await packFile(kind, p)  one file of it (an ArrayBuffer), or null when there is no pack or no such file
//
// (sbs-r31-hdlook) A minimal stand-in with exactly the shared API: no pack is ever found. The "packs" branch brings the
// real container (how a pack is chosen, checked and read in the desktop app and the browser) and replaces this file.
// For the tests only: a page that sets window.__SBS_PACKS_TEST = { hd: { '<path>': ArrayBuffer } } before the game starts
// (web/test/r31hd_pack.mjs) is given those files; nothing else ever sets it. (Needs Discussion: the real container keeps a
// way for the tests to hand a pack to a page.)
const T = () => (typeof window !== 'undefined' && window.__SBS_PACKS_TEST) || null;
export function hasPack(kind) { const t = T(); return !!(t && t[kind]); }
export async function packFile(kind, path) { const t = T(); return (t && t[kind] && t[kind][path]) || null; }
