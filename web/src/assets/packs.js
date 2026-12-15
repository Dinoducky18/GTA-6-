// The optional packs (round 31): content, hd, opt, mp. Each is DATA ONLY (maps, missions, textures, models ...);
// every feature's code is in the game and switches on when its pack's data is there.
//
//   await packFile(kind, path)   the file's bytes (an ArrayBuffer), or null when the pack or the file is not there
//   hasPack(kind)                true when that pack is installed
//
// STAND-IN: this is the minimal version with exactly that API, written by the content worker so its code can be
// built and merged before the packs worker's container lands. It has no packs: every answer is null / false. The
// packs worker's real module replaces this file as it is.
export async function packFile(kind, path) { void kind; void path; return null; }
export function hasPack(kind) { void kind; return false; }
