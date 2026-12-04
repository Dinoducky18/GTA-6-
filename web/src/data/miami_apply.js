// Puts the Miami names (data/miami.js) into the texts the game shows: the missions and
// the story, the cast, the people's lines, the phone's lines, the radio DJs. Imported
// first by game/game.js, so every module reads the texts after they are put right. Only
// strings change (never a key or an id): old saves load as before.
//
// installMiami(game) does the same at the start of a game for the names other systems
// make while the map is built (the places' names, the races, the things to do).

import '../world/plan.js';      // (round 21: in another city the plan gives the renamer that city's names: before any text is read)
import { miamify, miamifyData, CITY, cityRunName, inOtherCity } from './miami.js';
import { MISSIONS, HEISTS } from '../game/missions/data.js';
import { ACTS, ENDINGS, STORY_MISSIONS, OUTROS, TRUST_CHOICE } from '../game/missions/campaign.js';
import { CAST, SPECIALISTS } from '../game/missions/cast.js';
import * as NPC from '../game/dialogue_npc.js';
import * as PHONE from '../game/dialogue_phone.js';
import { SONG_STATIONS } from '../audio/songs.js';
import { STATIONS } from '../audio/radio.js';

const seen = new WeakSet();
for (const d of [MISSIONS, HEISTS, ACTS, ENDINGS, STORY_MISSIONS, OUTROS, TRUST_CHOICE, CAST, SPECIALISTS]) miamifyData(d, seen);
for (const m of [NPC, PHONE]) for (const k of Object.keys(m)) if (m[k] && typeof m[k] === 'object') miamifyData(m[k], seen);
// the DJs: the city's name put right, and one original Miami line each
const MIAMI_DJ = [
    `Sun on the bay, traffic on I-95, and this one for everybody on the MacArthur Causeway.`,
    `Live from ${CITY}: Ocean Drive is lit up and so is the music.`,
    `From Calle Ocho to Brickell, keep the windows down. It is warm out there.`,
    `Hello ${CITY}. South Beach is busy, the Turnpike is not. Your call.`,
];
let k = 0;
for (const list of [SONG_STATIONS, STATIONS]) for (const st of list || []) {
    if (!st || !Array.isArray(st.dj)) continue;
    for (let i = 0; i < st.dj.length; i++) st.dj[i] = miamify(st.dj[i]);
    if (!inOtherCity()) st.dj.push(MIAMI_DJ[k++ % MIAMI_DJ.length]);      // (round 21: the Miami line only in Miami; another city's hosts take its own, data/cities/<id>.js radio)
}

export function installMiami(game) {
    // (round 21: in another city what the world named is already the city's own; only "Miami" itself is put right)
    const ren = inOtherCity() ? cityRunName : miamify;
    const fix = (o) => { if (o && typeof o.name === 'string') o.name = ren(o.name); if (o && typeof o.label === 'string') o.label = ren(o.label); if (o && o.blip && o.blip !== o) fix(o.blip); };
    const spots = game.world && game.world.content && game.world.content.spots;
    if (spots) for (const list of Object.values(spots)) if (Array.isArray(list)) list.forEach(fix);
    const A = game.activities;
    if (A) {
        for (const list of [A.races, A.markers, A.map && A.map.sites]) if (Array.isArray(list)) list.forEach(fix);
        if (A.races && A.races instanceof Map) for (const r of A.races.values()) fix(r);
    }
    if (game.places) { game.places.list.forEach(fix); game.places.onPlace.push(fix); }
    for (const sys of [game.bodyshop && game.bodyshop.shops, game.crimes && game.crimes.places && game.crimes.places.stores]) if (Array.isArray(sys)) sys.forEach(fix);
}
