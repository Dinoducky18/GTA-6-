// A city's plants (round 21): which tree stands where the game's rules ask for one. The rules were
// written for Miami (palms along the avenues, sabals and mangroves by the water); a city says in its
// module (data/cities/<id>.js `biome.trees`) what grows there instead, and every tree the world
// plants goes through treeHere() once, as it is planted (world/lots.js tree()).
//   'tropical'   as Miami: nothing changes
//   'temperate'  broadleaf street trees and oaks; a few pines; no palms, no mangroves, no cactus
//   'desert'     palms only where they are planted (as they are), the rest cactus and scrub pines
//   'dry'        (southern California, Texas) palms stay, mangroves and bald cypress become oaks
// A city may also give its own table: biome.treeMap = { PALM: 'BROAD', ... } (names of world/lots.js TREE).
import { CITYMAP, CITY_DEF } from '../../data/cities/index.js';

const T = { BROAD: 0, PINE: 1, PALM: 2, CYPRESS: 3, CACTUS: 4, MANGROVE: 5, BALDCYPRESS: 6, SABAL: 7, LIVEOAK: 8 };
const TABLES = {
    tropical: null,
    temperate: { PALM: 'BROAD', SABAL: 'BROAD', MANGROVE: 'LIVEOAK', BALDCYPRESS: 'BROAD', CACTUS: 'PINE', CYPRESS: 'PINE' },
    desert: { BROAD: 'PALM', MANGROVE: 'CACTUS', BALDCYPRESS: 'CACTUS', LIVEOAK: 'PINE', SABAL: 'PALM', CYPRESS: 'CACTUS' },
    dry: { MANGROVE: 'LIVEOAK', BALDCYPRESS: 'LIVEOAK', SABAL: 'PALM' },
};
const map = new Uint8Array(16);
for (let i = 0; i < map.length; i++) map[i] = i;
if (CITYMAP) {
    const b = CITY_DEF.biome || {}, tab = b.treeMap || TABLES[b.trees || 'temperate'];
    if (tab) for (const [from, to] of Object.entries(tab)) if (T[from] !== undefined && T[to] !== undefined) map[T[from]] = T[to];
}
export const treeHere = CITYMAP ? (type) => map[type] : (type) => type;
