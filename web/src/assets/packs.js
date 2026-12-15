// Round 31: the optional packs (content, hd, opt, mp). A STAND-IN with the shared API, so that a feature branch can read
// its pack before the "packs" worker's real container is merged: it finds no pack and returns nothing, and every
// feature then runs as it does without its pack. The real module replaces this file with the same two functions.
//
//   hasPack(kind)            -> boolean: is that pack installed
//   await packFile(kind, path) -> ArrayBuffer of that file of the pack, or null
//
// Packs hold data only (never code): what is read here is parsed and checked by the feature that reads it.

export function hasPack(kind) { return false; }      // eslint-disable-line no-unused-vars

export async function packFile(kind, path) { return null; }      // eslint-disable-line no-unused-vars
