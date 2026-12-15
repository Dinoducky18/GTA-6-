// Round 31: the optional packs, as the game sees them (STAND-IN, docs/briefs/ROUND31-RULES.md).
//
// The real module comes with the "packs" work (branch sbs-r31-packs); this file has exactly its reading API so the
// code that uses it merges with it unchanged: when the two meet, the real file is kept and this one goes.
//     import { packFile, hasPack } from '../assets/packs.js';
//     if (hasPack('content')) { const buf = await packFile('content', 'anim/cmu/index.json'); ... }   // ArrayBuffer or null
// Without any pack (always, with this stand-in): false and null.

export function hasPack(kind) { void kind; return false; }
export async function packFile(kind, path) { void kind; void path; return null; }
