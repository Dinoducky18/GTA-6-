// Round 31: the collector of the multiplayer pack ('mp'). DATA ONLY: the multiplayer code is in the game itself
// (web/src/net/, web/src/game/multiplayer.js, mpmodes.js, mptraffic.js, mppack.js) and works without this pack.
//
//   export async function collect({ edition, cap }) -> [{ path, bytes }]
//
// What it holds today (all original, made for this game; sources in web/tools/packs/mpdata/):
//   emotes.json    16 extra emotes as key poses (joint angles over time) played by the game's own animator
//   outfits.json   40 lobby outfits (shirt, trousers, shoes, hair colours)
// Honest size: about 11 KB, far under every edition's cap (Full 395,000,000 bytes, Light 23,000,000, Mini 8,000,000).
// What could fill it (none of it is in the repository today): motion-captured emote clips (CC0 or CC-BY), more player
// character models, multiplayer race circuits baked per city, sounds for emotes and horns. No filler is ever added.
//
// Each item is checked here (JSON, version 1, the shape) so a broken source never reaches a pack; the game checks it
// again when it reads it (game/mppack.js). Items go in by value, most useful first, as long as they fit under `cap`.
//
//   node web/tools/packs/mp.mjs [full|light|mini]      prints what would go in, with sizes

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(here, 'mpdata');
export const CAPS = { full: 395000000, light: 23000000, mini: 8000000 };

// most useful first: the emotes (seen and used by everyone), then the outfits
const ITEMS = [
    { path: 'emotes.json', check: (j) => j.v === 1 && Array.isArray(j.emotes) && j.emotes.length > 0 && j.emotes.every((e) => typeof e.name === 'string' && Array.isArray(e.joints) && Array.isArray(e.keys) && e.keys.every((k) => Array.isArray(k.v) && k.v.length === e.joints.length)) },
    { path: 'outfits.json', check: (j) => j.v === 1 && Array.isArray(j.outfits) && j.outfits.length > 0 && j.outfits.every((o) => typeof o.name === 'string' && ['shirt', 'pants', 'shoes', 'hair'].every((k) => Number.isInteger(o[k]))) },
];

export async function collect({ edition = 'full', cap } = {}) {
    const limit = cap ?? CAPS[edition] ?? CAPS.mini;
    const out = [];
    let total = 0;
    for (const it of ITEMS) {
        const file = path.join(SRC, it.path);
        const bytes = fs.readFileSync(file);
        let j;
        try { j = JSON.parse(bytes.toString('utf8')); } catch (e) { throw new Error(`mp pack: ${it.path} is not JSON: ${e.message}`); }
        if (!it.check(j)) throw new Error(`mp pack: ${it.path} does not have the expected shape`);
        if (total + bytes.length > limit) continue;
        out.push({ path: `mp/${it.path}`, bytes: new Uint8Array(bytes) });      // (integration: the pack container takes files inside a folder only: pack_format.js PATH_RE)
        total += bytes.length;
    }
    return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const ed = process.argv[2] || 'full';
    const items = await collect({ edition: ed, cap: CAPS[ed] });
    let t = 0;
    for (const i of items) { console.log(`${i.path.padEnd(16)} ${String(i.bytes.length).padStart(8)} bytes`); t += i.bytes.length; }
    console.log(`mp pack (${ed}): ${items.length} files, ${t} bytes (cap ${CAPS[ed]})`);
}
