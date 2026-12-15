// Round 31: the collector of the multiplayer pack ('mp'). DATA ONLY: the multiplayer code is in the game itself
// (web/src/net/, web/src/game/multiplayer.js, mpmodes.js, mptraffic.js, mppack.js) and works without this pack.
//
//   export async function collect({ edition, cap }) -> [{ path, bytes }]
//
// What it holds (all original, made for this game; sources in web/tools/packs/mpdata/):
//   emotes.json        28 emotes as key poses (joint angles over time) played by the game's own animator
//   outfits.json       40 lobby outfits (shirt, trousers, shoes, hair colours)
//   liveries.json      24 team liveries for the race grid (car paint and trim)
//   races/<city>.json  40 race circuits per city, baked from that city's own road network (mp_bake_races.mjs);
//                      races/miami_mini.json: 40 inside the Mini edition's island (in every edition: Miami games
//                      race them together)
// Honest size: about 0.33 MB for Full and Light, 0.03 MB for Mini, far under every edition's cap (Full 395,000,000
// bytes, Light 23,000,000, Mini 8,000,000). What could fill it (none of it is in the repository today): motion-captured
// emote clips (CC0 or CC-BY), player character models with textures, sounds. No filler is ever added.
//
// Each item is checked here (JSON, version 1, the shape) so a broken source never reaches a pack; the game checks it
// again when it reads it (game/mppack.js). Items go in by value, most useful first, as long as they fit under `cap`.
// Mini carries only its island's circuits (it plays Miami's island); Light and Full carry those and every city's (Light
// plays the other cities with the Content pack).
//
//   node web/tools/packs/mp.mjs [full|light|mini]      prints what would go in, with sizes

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(here, 'mpdata');
export const CAPS = { full: 395000000, light: 23000000, mini: 8000000 };

const shape = {
    emotes: (j) => j.v === 1 && Array.isArray(j.emotes) && j.emotes.length > 0 && j.emotes.every((e) => typeof e.name === 'string' && Array.isArray(e.joints) && Array.isArray(e.keys) && e.keys.every((k) => Array.isArray(k.v) && k.v.length === e.joints.length)),
    outfits: (j) => j.v === 1 && Array.isArray(j.outfits) && j.outfits.length > 0 && j.outfits.every((o) => typeof o.name === 'string' && ['shirt', 'pants', 'shoes', 'hair'].every((k) => Number.isInteger(o[k]))),
    liveries: (j) => j.v === 1 && Array.isArray(j.liveries) && j.liveries.every((l) => typeof l.name === 'string' && Number.isInteger(l.paint) && Number.isInteger(l.trim)),
    races: (j) => j.v === 1 && Array.isArray(j.races) && j.races.length > 0 && j.races.every((r) => typeof r.name === 'string' && Array.isArray(r.start) && r.start.length === 3 && Array.isArray(r.cp) && r.cp.every((c) => Array.isArray(c) && c.length === 2 && c.every(Number.isFinite))),
};
// most useful first: the emotes (seen and used by everyone), the outfits, the liveries, then the circuits (the home
// city's first)
function items(edition) {
    const list = [{ path: 'emotes.json', check: shape.emotes }, { path: 'outfits.json', check: shape.outfits }, { path: 'liveries.json', check: shape.liveries }];
    const dir = path.join(SRC, 'races');
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
    const races = edition === 'mini' ? files.filter((f) => f === 'miami_mini.json') : ['miami_mini.json', 'miami.json', ...files.filter((f) => f !== 'miami.json' && f !== 'miami_mini.json')].filter((f) => files.includes(f));
    for (const f of races) list.push({ path: `races/${f}`, check: shape.races });
    return list;
}

export async function collect({ edition = 'full', cap } = {}) {
    const limit = cap ?? CAPS[edition] ?? CAPS.mini;
    const out = [];
    let total = 0;
    for (const it of items(edition)) {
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
