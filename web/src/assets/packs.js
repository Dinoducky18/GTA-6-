// Round 31: the optional packs (content, hd, opt, mp). A pack is data only (textures, models, map data, baked tables,
// clips); every feature's code is in the game and switches on, or gets better, when its pack's data is there.
//
//   hasPack(kind)            true when a pack of that kind is installed and readable
//   await packFile(kind, p)  one file of it (an ArrayBuffer), or null when there is no pack or no such file
//
// (sbs-r31-hdlook) A minimal stand-in with exactly the shared API: no pack is ever found. The "packs" branch brings the
// real container (how a pack is chosen, checked and read in the desktop app and the browser) and replaces this file.
export function hasPack(kind) { void kind; return false; }
export async function packFile(kind, path) { void kind; void path; return null; }
